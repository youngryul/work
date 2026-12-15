import { supabase } from '../config/supabase.js'
import { getCurrentUserId } from '../utils/authHelper.js'
import { getOpenAIProxyToken, OPENAI_CHAT_COMPLETIONS_URL } from './openaiProxy.js'
import {
  assertSufficientTokensForReviewInterview,
  consumeTokensForReviewInterview,
} from './aiTokenService.js'
import { fetchYearEndReviewStats } from './yearEndReviewService.js'
import { saveMonthlyDiarySummary } from './diarySummaryService.js'
import {
  DAY_SECTIONS,
  PREV_CHECK_STATUS,
  REVIEW_INTERVIEW_HISTORY_LIMIT,
  REVIEW_INTERVIEW_MAX_TOKENS,
  REVIEW_INTERVIEW_MODEL,
  REVIEW_INTERVIEW_SYSTEM_PROMPT,
  REVIEW_QUESTION_BANK,
  REVIEW_SECTION_TITLES,
  getReviewSectionFields,
} from '../constants/annualReview.js'

/**
 * 연간 회고 AI 인터뷰 서비스
 * 1년치 기록을 짧은 "근거 요약"으로 압축해 AI에게 넘기고,
 * AI가 질문 + 칸별 초안(drafts)을 돌려주면 사용자가 골라서 반영한다.
 */

/** 월별 요약 최대 글자 수 (토큰 절약) */
const MONTH_SUMMARY_MAX_CHARS = 450
/** 월별 요약이 없을 때 뽑을 일기 발췌 수 */
const MONTH_SNIPPET_COUNT = 6
const SNIPPET_MAX_CHARS = 70

const clip = (text, max) => {
  const t = String(text || '').replace(/\s+/g, ' ').trim()
  return t.length > max ? `${t.slice(0, max)}…` : t
}

/** 월 요약에 넣을 일기 한 편 최대 글자 수 / 한 달 전체 최대 글자 수 */
const SUMMARY_DIARY_MAX_CHARS = 600
const SUMMARY_MONTH_MAX_CHARS = 12000
/** 월 요약 동시 생성 수 */
const SUMMARY_CONCURRENCY = 3

const MONTH_EVIDENCE_SUMMARY_SYSTEM = `너는 사용자의 한 달치 일기를 연간 회고의 "근거 자료"로 정리하는 기록 정리가다.
편지나 격려가 아니라, 나중에 회고할 때 기억을 되살릴 수 있는 사실 위주 요약을 쓴다.

다음 순서로 한국어 평문(마크다운 없이)으로 쓴다. 전체 500~700자.
1. 주요 사건: 날짜(M/D)와 함께 3~6개. 장소·사람·활동 등 구체적인 단어를 살린다.
2. 감정 흐름: 한 달 동안 기분이 어떻게 변했는지, 계기가 된 일.
3. 반복된 패턴: 자주 나온 고민·습관·컨디션 신호 (예: 야근 뒤 운동을 건너뜀).
4. 결정·전환점: 스스로 내린 선택이나 달라진 점. 없으면 "없음".

규칙: 일기에 없는 사실·날짜를 지어내지 않는다. 평가나 조언은 쓰지 않는다.`

/**
 * 한 달치 일기를 회고 근거용으로 요약 (AI)
 * @param {number} year
 * @param {number} month
 * @param {Array<{ date: string, content: string, emotion?: string|null }>} diaries
 * @returns {Promise<string>}
 */
async function summarizeMonthDiaries(year, month, diaries) {
  const apiKey = await getOpenAIProxyToken()

  // 일기가 많아도 요청이 너무 커지지 않게 편당·월 전체 길이를 자른다
  let total = 0
  const body = []
  for (const d of diaries) {
    const day = `${Number(d.date.slice(5, 7))}/${Number(d.date.slice(8, 10))}`
    const line = `[${day}${d.emotion ? ` · ${d.emotion}` : ''}] ${clip(d.content, SUMMARY_DIARY_MAX_CHARS)}`
    if (total + line.length > SUMMARY_MONTH_MAX_CHARS) break
    body.push(line)
    total += line.length
  }

  const response = await fetch(OPENAI_CHAT_COMPLETIONS_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: REVIEW_INTERVIEW_MODEL,
      messages: [
        { role: 'system', content: MONTH_EVIDENCE_SUMMARY_SYSTEM },
        {
          role: 'user',
          content: `${year}년 ${month}월 일기 ${diaries.length}편입니다.\n\n${body.join('\n\n')}`,
        },
      ],
      max_tokens: 900,
      temperature: 0.3,
    }),
  })

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}))
    throw new Error(errorData.error?.message || `${month}월 일기 요약에 실패했습니다.`)
  }
  const data = await response.json()
  const text = data.choices?.[0]?.message?.content?.trim()
  if (!text) throw new Error(`${month}월 일기 요약이 비어 있습니다.`)
  return text
}

/** 그 달이 이미 끝났는지 (끝난 달만 요약을 저장해 두고, 진행 중인 달은 매번 새로 요약) */
function isMonthFinished(year, month, now = new Date()) {
  return new Date(year, month, 1) <= now
}

/** 배열에서 고르게 n개 뽑기 */
function pickEvenly(list, n) {
  if (list.length <= n) return list
  const step = list.length / n
  return Array.from({ length: n }, (_, i) => list[Math.floor(i * step)])
}

/** 경로 문자열로 값 읽기 ('keeps.0.action') */
export function getByPath(obj, path) {
  return path.split('.').reduce((acc, key) => (acc == null ? undefined : acc[key]), obj)
}

/** 경로 문자열로 값 쓰기 (불변 복사) */
export function setByPath(obj, path, value) {
  const [head, ...rest] = path.split('.')
  const container = Array.isArray(obj) ? [...obj] : { ...(obj || {}) }
  container[head] = rest.length === 0
    ? value
    : setByPath(obj?.[head] ?? (/^\d+$/.test(rest[0]) ? [] : {}), rest.join('.'), value)
  return container
}

/**
 * 1년치 근거 자료를 텍스트로 압축
 * - 월별 일기 요약이 있으면 사용, 없으면 AI가 그 달 일기를 요약 (끝난 달은 저장해 다음부터 재사용)
 * - 요약에 실패한 달은 일기 첫 문장을 고르게 발췌
 * - 할 일·집중 시간·일기 통계
 * @param {number} year
 * @param {{ onProgress?: (info: { done: number, total: number, month: number }) => void }} [options]
 * @returns {Promise<{ monthlyText: string, statsText: string, diaryCount: number }>}
 */
export async function buildReviewEvidence(year, options = {}) {
  const userId = await getCurrentUserId()
  if (!userId) throw new Error('로그인이 필요합니다.')

  const [summaryRes, diaryRes, stats] = await Promise.all([
    supabase
      .from('monthly_diary_summaries')
      .select('month, summary_content')
      .eq('user_id', userId)
      .eq('year', year),
    supabase
      .from('diaries')
      .select('date, content, emotion')
      .eq('user_id', userId)
      .gte('date', `${year}-01-01`)
      .lte('date', `${year}-12-31`)
      .order('date', { ascending: true }),
    fetchYearEndReviewStats(year, userId).catch((err) => {
      console.warn('연간 통계 조회 실패 (근거에서 제외):', err)
      return null
    }),
  ])

  const summaries = {}
  ;(summaryRes.data || []).forEach((row) => {
    if (row.summary_content) summaries[Number(row.month)] = row.summary_content
  })

  const diariesByMonth = {}
  ;(diaryRes.data || []).forEach((row) => {
    const month = Number(String(row.date).slice(5, 7))
    ;(diariesByMonth[month] ||= []).push(row)
  })

  // 요약이 없는 달(일기는 있는 달)을 AI로 요약
  const monthsToSummarize = Object.keys(diariesByMonth)
    .map(Number)
    .filter((m) => !summaries[m] && diariesByMonth[m].length > 0)
    .sort((a, b) => a - b)
  let done = 0
  if (monthsToSummarize.length > 0) {
    options.onProgress?.({ done, total: monthsToSummarize.length, month: monthsToSummarize[0] })
  }
  const queue = [...monthsToSummarize]
  const worker = async () => {
    while (queue.length > 0) {
      const m = queue.shift()
      try {
        const text = await summarizeMonthDiaries(year, m, diariesByMonth[m])
        summaries[m] = text
        if (isMonthFinished(year, m)) {
          await saveMonthlyDiarySummary(year, m, text).catch((err) => {
            console.warn(`${m}월 요약 저장 실패 (이번 대화에서만 사용):`, err)
          })
        }
      } catch (err) {
        console.warn(`${m}월 일기 요약 실패, 발췌로 대신함:`, err)
      } finally {
        done += 1
        options.onProgress?.({ done, total: monthsToSummarize.length, month: m })
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(SUMMARY_CONCURRENCY, queue.length) }, worker))

  const monthLines = []
  for (let m = 1; m <= 12; m += 1) {
    const diaries = diariesByMonth[m] || []
    if (summaries[m]) {
      monthLines.push(`- ${m}월 (일기 ${diaries.length}편) 요약: ${clip(summaries[m], MONTH_SUMMARY_MAX_CHARS)}`)
    } else if (diaries.length > 0) {
      const snippets = pickEvenly(diaries, MONTH_SNIPPET_COUNT).map((d) => {
        const day = `${Number(d.date.slice(5, 7))}/${Number(d.date.slice(8, 10))}`
        const emotion = d.emotion ? `(${d.emotion})` : ''
        return `${day}${emotion} "${clip(d.content, SNIPPET_MAX_CHARS)}"`
      })
      monthLines.push(`- ${m}월 (일기 ${diaries.length}편) 발췌: ${snippets.join(' / ')}`)
    } else {
      monthLines.push(`- ${m}월: 기록 없음`)
    }
  }

  const statsLines = []
  if (stats) {
    statsLines.push(`기록한 날 ${stats.activeDays}일, 최장 연속 ${stats.longestStreak}일`)
    if (stats.tasks) {
      const cats = (stats.tasks.topCategories || []).map((c) => `${c.name} ${c.count}`).join(', ')
      statsLines.push(`완료한 할 일 ${stats.tasks.total}개${cats ? ` (많은 카테고리: ${cats})` : ''}`
        + `${stats.tasks.bestMonth?.value ? `, 가장 많이 한 달 ${stats.tasks.bestMonth.month}월` : ''}`)
    }
    if (stats.time?.totalSeconds) {
      const hours = Math.round(stats.time.totalSeconds / 3600)
      const cats = (stats.time.categories || []).slice(0, 3).map((c) => `${c.label} ${c.percent}%`).join(', ')
      statsLines.push(`집중 시간 ${hours}시간${cats ? ` (${cats})` : ''}`)
    }
    if (stats.diary) {
      const emotions = (stats.diary.topEmotions || []).map((e) => `${e.name} ${e.count}`).join(', ')
      statsLines.push(`일기 ${stats.diary.count}편${emotions ? ` (자주 쓴 감정: ${emotions})` : ''}`)
    }
  }

  return {
    monthlyText: monthLines.join('\n'),
    statsText: statsLines.join('\n') || '통계 없음',
    diaryCount: (diaryRes.data || []).length,
  }
}

/**
 * 작년 회고에서 이어받을 내용 (기준 선언·패턴·다르게 할 것)
 * @param {object|null} prevReview - getAnnualReview 결과의 reviewData
 * @param {Array<{ key: string, text: string, status: string, note: string }>} prevCheckItems
 */
function buildPrevReviewText(prevReview, prevCheckItems) {
  if (!prevReview) return '작년 회고 없음'
  const lines = []
  const s11 = prevReview['11'] || {}
  if (s11.criteria) lines.push(`기준 선언: 나는 ${s11.criteria} 기준으로 선택한다.`)
  if (s11.notStop) lines.push(`기준 선언: 나는 ${s11.notStop} 때문에 멈추지 않는다.`)
  if (s11.growth) lines.push(`기준 선언: 나는 ${s11.growth} 방식으로 성장한다.`)
  const pattern = prevReview['5']?.pattern || {}
  if (pattern.signal) lines.push(`작년 흔들림 신호: ${clip(pattern.signal, 120)}`)
  if (pattern.recovery) lines.push(`작년 회복 방식: ${clip(pattern.recovery, 120)}`)
  const different = (prevReview['10']?.different || []).filter(Boolean)
  if (different.length) lines.push(`작년에 "내년엔 다르게" 하겠다던 것: ${different.map((d) => clip(d, 80)).join(' / ')}`)
  const oneLine = prevReview['0']?.oneLine
  if (oneLine) lines.push(`작년 한 줄 정의: ${clip(oneLine, 80)}`)

  const statusLabel = Object.fromEntries(PREV_CHECK_STATUS.map((s) => [s.value, s.label]))
  const checks = (prevCheckItems || []).filter((item) => item.status || item.note)
  if (checks.length) {
    lines.push('올해 사용자가 스스로 점검한 결과:')
    checks.forEach((item) => {
      lines.push(`  · "${clip(item.text, 60)}" → ${statusLabel[item.status] || '미정'}${item.note ? ` (${clip(item.note, 100)})` : ''}`)
    })
  }
  return lines.length ? lines.join('\n') : '작년 회고는 있지만 채워진 내용이 거의 없음'
}

/**
 * 이번 Day의 칸 목록과 현재 값
 * @param {number} year
 * @param {number} day
 * @param {object} reviewData
 */
function buildDayFieldsText(year, day, reviewData) {
  const fields = getReviewSectionFields(year)
  return DAY_SECTIONS[day].sections.map((section) => {
    const rows = fields[section].map(({ path, label }) => {
      const value = getByPath(reviewData[section], path)
      return `  - section "${section}" path "${path}" | ${label} = ${value ? `"${clip(value, 120)}"` : '(비어 있음)'}`
    })
    const questions = (REVIEW_QUESTION_BANK[section] || []).map((q) => `    · ${q}`).join('\n')
    return `[${section}] ${REVIEW_SECTION_TITLES[section]}\n${rows.join('\n')}\n  질문 은행:\n${questions}`
  }).join('\n\n')
}

/** 이번 Day에서 쓸 수 있는 section/path 집합 */
function allowedFieldMap(year, day) {
  const fields = getReviewSectionFields(year)
  const map = new Map()
  DAY_SECTIONS[day].sections.forEach((section) => {
    fields[section].forEach((f) => map.set(`${section}|${f.path}`, f.label))
  })
  return map
}

function parseInterviewJson(content) {
  try {
    return JSON.parse(content)
  } catch {
    const match = content.match(/\{[\s\S]*\}/)
    if (match) {
      try {
        return JSON.parse(match[0])
      } catch {
        // 아래에서 원문을 reply로 사용
      }
    }
    return { reply: content, drafts: [] }
  }
}

/**
 * @typedef {Object} ReviewInterviewDraft
 * @property {string} id
 * @property {string} section
 * @property {string} path
 * @property {string} label
 * @property {string} value
 */

/**
 * AI 인터뷰 메시지 전송
 * @param {{
 *   year: number,
 *   day: number,
 *   reviewData: object,
 *   prevReview: object|null,
 *   evidence: { monthlyText: string, statsText: string },
 *   messages: Array<{ role: 'user'|'assistant', content: string }>,
 * }} params
 * @returns {Promise<{ reply: string, drafts: ReviewInterviewDraft[], remainingBalance: number }>}
 */
export async function sendReviewInterviewMessage({
  year,
  day,
  reviewData,
  prevReview,
  evidence,
  messages,
}) {
  const apiKey = await getOpenAIProxyToken()
  await assertSufficientTokensForReviewInterview()

  const contextPrompt = [
    `회고 대상 연도: ${year}년 (다음 해: ${year + 1}년)`,
    `오늘 진행할 단계: ${DAY_SECTIONS[day].title} — ${DAY_SECTIONS[day].description}`,
    '',
    '## 작년 회고에서 이어받은 것',
    buildPrevReviewText(prevReview, reviewData.prevCheck?.items),
    '',
    `## ${year}년 월별 기록 (근거)`,
    evidence.monthlyText,
    '',
    `## ${year}년 통계`,
    evidence.statsText,
    '',
    '## 이번 Day의 칸 목록 (drafts는 이 section/path만 사용)',
    buildDayFieldsText(year, day, reviewData),
  ].join('\n')

  const history = messages.slice(-REVIEW_INTERVIEW_HISTORY_LIMIT)

  const response = await fetch(OPENAI_CHAT_COMPLETIONS_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: REVIEW_INTERVIEW_MODEL,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: REVIEW_INTERVIEW_SYSTEM_PROMPT },
        { role: 'user', content: `다음은 사용자의 회고 자료입니다.\n\n${contextPrompt}` },
        ...history.map((m) => ({ role: m.role, content: m.content })),
      ],
      max_tokens: REVIEW_INTERVIEW_MAX_TOKENS,
      temperature: 0.7,
    }),
  })

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}))
    throw new Error(errorData.error?.message || 'AI 응답 생성에 실패했습니다.')
  }

  const data = await response.json()
  const content = data.choices?.[0]?.message?.content
  if (!content) throw new Error('AI 응답이 비어 있습니다.')

  const parsed = parseInterviewJson(content)
  const allowed = allowedFieldMap(year, day)
  const drafts = (Array.isArray(parsed.drafts) ? parsed.drafts : [])
    .map((d) => ({
      section: String(d?.section ?? ''),
      path: String(d?.path ?? ''),
      value: typeof d?.value === 'string' ? d.value.trim() : '',
    }))
    // 이번 Day에 없는 칸이나 빈 초안은 버린다 (AI가 경로를 지어내는 경우 대비)
    .filter((d) => d.value && allowed.has(`${d.section}|${d.path}`))
    .map((d, i) => ({
      ...d,
      id: `${Date.now()}-${i}`,
      label: `${REVIEW_SECTION_TITLES[d.section]} · ${allowed.get(`${d.section}|${d.path}`)}`,
    }))

  const remainingBalance = await consumeTokensForReviewInterview()

  return {
    reply: String(parsed.reply || '').trim() || '조금 더 이야기해 주실래요?',
    drafts,
    remainingBalance,
  }
}
