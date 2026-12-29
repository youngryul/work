/**
 * 업무일지·공부 노트 기록 서비스
 * - 업무(kind = 'work')는 업무일지, 공부(kind = 'study')는 공부 노트 화면에서 본다 (복습은 studyNoteService.js)
 * - work_logs: 원본 기록. 웹에서 직접 쓰거나 Claude(MCP add_worklog)가 대화를 정리해 남긴다
 *   · ai_review: 기록마다 "AI로 정리" 버튼으로 만든 정리 (요약 + 점검 + 공부·생각할 방향성)
 * - work_log_digests: 주간·월간 요약
 * 테이블·RLS: supabase-work-logs.sql, supabase-work-logs-project.sql, supabase-work-logs-ai-review.sql
 */
import { supabase } from '../config/supabase.js'
import { getCurrentUserId } from '../utils/authHelper.js'
import { getOpenAIProxyToken, OPENAI_CHAT_COMPLETIONS_URL } from './openaiProxy.js'
import { createTask } from './taskService.js'
import { getCategories, getDefaultCategory } from './categoryService.js'

export const WORK_LOG_KINDS = {
  work: { label: '업무', icon: '💼', badge: 'bg-sky-50 text-sky-700 border-sky-200' },
  study: { label: '공부', icon: '📚', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
}

export const WORK_LOG_SOURCES = {
  web: '직접 작성',
  claude_ai: 'Claude',
  claude_code: 'Claude Code',
}

export const SUGGESTION_TYPES = {
  study: { label: '더 공부해 볼 것', icon: '📖' },
  think: { label: '생각해 볼 방향', icon: '🧭' },
}

/** 새 기록 기본 본문 (MCP 와 같은 형식) */
export const WORK_LOG_TEMPLATE = '## 한 일\n- \n\n## 결정·알게 된 것\n- \n\n## 다음 할 일\n- '

/** 프로젝트를 정하지 않은 기록을 묶는 키 */
export const NO_PROJECT = '__none__'

const AI_MODEL = 'gpt-4o-mini'
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']
/** 한 번에 불러오는 기록 수 (개인 기록 규모 기준, 넘으면 오래된 것부터 빠짐) */
const MAX_LOGS = 2000

// ===== 날짜·기간 =====

/** Date → YYYY-MM-DD (로컬) */
export function toDateKey(date) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** YYYY-MM-DD → 로컬 Date */
export function parseDateKey(key) {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d)
}

/** 날짜에 일 수 더하기 */
export function addDaysToKey(key, days) {
  const d = parseDateKey(key)
  d.setDate(d.getDate() + days)
  return toDateKey(d)
}

/**
 * 기준 날짜가 속한 주(월요일 시작) 또는 달
 * @param {'weekly'|'monthly'} periodType
 * @param {string} dateKey
 * @returns {{ start: string, end: string }}
 */
export function getPeriodRange(periodType, dateKey) {
  const d = parseDateKey(dateKey)
  if (periodType === 'weekly') {
    const diffToMonday = (d.getDay() + 6) % 7
    const start = new Date(d)
    start.setDate(d.getDate() - diffToMonday)
    const end = new Date(start)
    end.setDate(start.getDate() + 6)
    return { start: toDateKey(start), end: toDateKey(end) }
  }
  const start = new Date(d.getFullYear(), d.getMonth(), 1)
  const end = new Date(d.getFullYear(), d.getMonth() + 1, 0)
  return { start: toDateKey(start), end: toDateKey(end) }
}

/** 화면 표시용 기간 라벨 */
export function formatPeriodLabel(periodType, start, end) {
  const s = parseDateKey(start)
  if (periodType === 'monthly') return `${s.getFullYear()}년 ${s.getMonth() + 1}월`
  const e = parseDateKey(end)
  return `${s.getMonth() + 1}월 ${s.getDate()}일 ~ ${e.getMonth() + 1}월 ${e.getDate()}일`
}

/** 날짜 헤더 라벨 (12월 15일 (화)) */
export function formatDayLabel(key) {
  const d = parseDateKey(key)
  return `${d.getMonth() + 1}월 ${d.getDate()}일 (${WEEKDAYS[d.getDay()]})`
}

// ===== 원본 기록 =====

/** 기록 내용 해시 — AI 정리 뒤 내용이 바뀌었는지 비교용 (암호용 아님) */
export function hashLogContent(log) {
  const text = `${log.kind}|${log.project || ''}|${log.title}|${log.summary}`
  let h = 5381
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0
  return String(h >>> 0)
}

function normalizeSuggestions(list) {
  return (Array.isArray(list) ? list : [])
    .filter((s) => s && typeof s.title === 'string' && s.title.trim())
    .map((s) => ({
      type: s.type === 'think' ? 'think' : 'study',
      title: s.title.trim(),
      reason: typeof s.reason === 'string' ? s.reason.trim() : '',
    }))
    .slice(0, 6)
}

function normalizeLog(row) {
  const ai = row.ai_review
  return {
    id: row.id,
    logDate: row.log_date,
    kind: row.kind,
    title: row.title,
    summary: row.summary || '',
    links: Array.isArray(row.links) ? row.links : [],
    tags: Array.isArray(row.tags) ? row.tags : [],
    project: row.project || null,
    source: row.source,
    aiReview: ai
      ? {
          summary: ai.summary || '',
          review: ai.review || '',
          suggestions: normalizeSuggestions(ai.suggestions),
          sourceHash: ai.sourceHash || '',
          generatedAt: ai.generatedAt || null,
        }
      : null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

async function requireUserId() {
  const userId = await getCurrentUserId()
  if (!userId) throw new Error('로그인이 필요합니다.')
  return userId
}

/**
 * 한 종류의 전체 기록 (최신 날짜·최근 작성 순)
 * @param {'work'|'study'} kind
 */
export async function listWorkLogs(kind) {
  const userId = await requireUserId()
  const { data, error } = await supabase
    .from('work_logs')
    .select('*')
    .eq('user_id', userId)
    .eq('kind', kind)
    .order('log_date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(MAX_LOGS)
  if (error) throw error
  return (data || []).map(normalizeLog)
}

/** 입력값 정리 (빈 링크·중복 태그 제거) */
function toLogRow(input) {
  return {
    log_date: input.logDate,
    kind: input.kind === 'study' ? 'study' : 'work',
    title: (input.title || '').trim(),
    summary: (input.summary || '').trim(),
    links: (input.links || [])
      .map((l) => ({ label: (l.label || '').trim(), url: (l.url || '').trim() }))
      .filter((l) => l.url),
    tags: [...new Set((input.tags || []).map((t) => t.trim().replace(/^#/, '')).filter(Boolean))],
    project: (input.project || '').trim().slice(0, 50) || null,
  }
}

export async function createWorkLog(input) {
  const userId = await requireUserId()
  const row = toLogRow(input)
  if (!row.title) throw new Error('제목을 입력해 주세요.')
  const { data, error } = await supabase
    .from('work_logs')
    .insert({ ...row, user_id: userId, source: 'web' })
    .select()
    .single()
  if (error) throw error
  return normalizeLog(data)
}

export async function updateWorkLog(id, input) {
  const userId = await requireUserId()
  const row = toLogRow(input)
  if (!row.title) throw new Error('제목을 입력해 주세요.')
  const { data, error } = await supabase
    .from('work_logs')
    .update(row)
    .eq('id', id)
    .eq('user_id', userId)
    .select()
    .single()
  if (error) throw error
  return normalizeLog(data)
}

export async function deleteWorkLog(id) {
  const userId = await requireUserId()
  const { error } = await supabase.from('work_logs').delete().eq('id', id).eq('user_id', userId)
  if (error) throw error
}

// ===== AI 공통 =====

const COMMON_RULES = `규칙:
- suggestions 는 study 2~3개, think 1~2개. 기록과 직접 연결된 것만. 일반론('꾸준히 공부하세요') 금지.
- 업무에서 배운 것을 개인 공부로, 공부한 것을 업무에 적용하는 연결고리가 보이면 꼭 짚어 준다.
- 기록에 없는 사실을 지어내지 않는다.
- 한국어로, '~했어요' 체로 담백하게 쓴다.`

const JSON_SHAPE = `{
  "summary": "...",
  "review": "마크다운. '**잘한 점**', '**빠졌거나 흐릿한 점**', '**반복되는 패턴**' 세 부분, 각 2~3줄. 결정의 근거가 빠졌거나 '다음 할 일'이 이어지지 않은 곳을 짚어 준다.",
  "suggestions": [
    { "type": "study", "title": "더 공부해 볼 것 (실행 가능한 한 줄)", "reason": "기록의 어떤 내용 때문에 필요한지 한두 문장" },
    { "type": "think", "title": "생각해 볼 질문이나 방향 (한 줄)", "reason": "왜 지금 이걸 생각해 보면 좋은지 한두 문장" }
  ]
}`

const ENTRY_SYSTEM_PROMPT = `당신은 사용자의 업무일지를 정리해 주는 성장 코치입니다.
사용자는 회사 업무(work)와 개인적으로 공부한 것(study)을 함께 기록합니다. 기록은 주로 Claude와 나눈 대화를 정리한 것입니다.
기록 하나를 읽고 아래 JSON 하나만 출력합니다. summary 는 이 기록의 핵심을 3~5개 불릿으로 정리한 마크다운입니다.
같은 프로젝트의 이전 기록이 주어지면 흐름을 이어서 보고, 지난번 '다음 할 일'이 이번에 이어졌는지 review 에서 짚어 줍니다.

${JSON_SHAPE}

${COMMON_RULES}`

const PERIOD_SYSTEM_PROMPT = `당신은 사용자의 업무일지를 정리해 주는 성장 코치입니다.
사용자는 회사 업무(work)와 개인적으로 공부한 것(study)을 함께 기록합니다.
주어진 기간의 기록을 읽고 아래 JSON 하나만 출력합니다.
summary 는 '### 💼 업무'와 '### 📚 공부' 소제목 아래에 핵심만 불릿으로 쓴 마크다운입니다. 프로젝트가 있으면 불릿 앞에 **[프로젝트]** 를 붙여 묶고,
무엇이 진행되고 무엇이 끝났는지 흐름이 보이게 씁니다. 기록이 없는 쪽 소제목은 생략합니다.
기록별 정리나 주간 요약이 주어지면 그 흐름을 이어서 보고, 이미 제안된 공부를 했는지도 확인합니다.

${JSON_SHAPE}

${COMMON_RULES}`

function formatLogForPrompt(log, { withBody = true } = {}) {
  const tags = log.tags.length ? ` #${log.tags.join(' #')}` : ''
  const project = log.project ? ` (프로젝트: ${log.project})` : ''
  const head = `#### ${log.logDate} [${log.kind}]${project} ${log.title}${tags}`
  if (!withBody) return head
  const links = log.links.length ? `\n링크: ${log.links.map((l) => l.label || l.url).join(', ')}` : ''
  return `${head}\n${log.summary}${links}`
}

/** OpenAI 프록시로 JSON 응답 요청 */
export async function requestAiJson(systemPrompt, userContent, maxTokens) {
  const apiKey = await getOpenAIProxyToken()
  const response = await fetch(OPENAI_CHAT_COMPLETIONS_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model: AI_MODEL,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userContent },
      ],
      max_tokens: maxTokens,
      temperature: 0.5,
    }),
  })
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}))
    throw new Error(errorData.error?.message || 'AI 요청에 실패했어요.')
  }
  const data = await response.json()
  const choice = data.choices?.[0]
  if (choice?.finish_reason === 'length') throw new Error('AI 응답이 길어서 끊겼어요. 다시 시도해 주세요.')
  try {
    return JSON.parse(choice?.message?.content || '{}')
  } catch {
    throw new Error('AI 응답을 읽지 못했어요. 다시 시도해 주세요.')
  }
}

/** 요약 + 점검 + 방향성 정리 요청 */
async function requestAiReview(systemPrompt, userContent, maxTokens) {
  const parsed = await requestAiJson(systemPrompt, userContent, maxTokens)
  return {
    summary: typeof parsed.summary === 'string' ? parsed.summary.trim() : '',
    review: typeof parsed.review === 'string' ? parsed.review.trim() : '',
    suggestions: normalizeSuggestions(parsed.suggestions),
  }
}

// ===== 기록별 AI 정리 =====

/**
 * 기록 하나를 AI로 정리하고 그 기록에 저장
 * @param {Object} log - 정리할 기록
 * @param {Object[]} allLogs - 전체 기록 (같은 프로젝트 이전 기록을 맥락으로 넣는다)
 * @returns {Promise<Object>} ai_review 가 채워진 기록
 */
export async function generateEntryReview(log, allLogs = []) {
  const userId = await requireUserId()
  const previous = log.project
    ? allLogs
        .filter((l) => l.id !== log.id && l.project === log.project && l.logDate <= log.logDate)
        .slice(0, 5)
    : []

  const sections = [`## 정리할 기록\n${formatLogForPrompt(log)}`]
  if (previous.length) {
    sections.push(`## 같은 프로젝트의 이전 기록 (최신순)\n${previous.map((l) => formatLogForPrompt(l)).join('\n\n')}`)
  }
  const result = await requestAiReview(ENTRY_SYSTEM_PROMPT, sections.join('\n\n'), 1500)
  const aiReview = { ...result, sourceHash: hashLogContent(log), generatedAt: new Date().toISOString() }

  const { data, error } = await supabase
    .from('work_logs')
    .update({ ai_review: aiReview })
    .eq('id', log.id)
    .eq('user_id', userId)
    .select()
    .single()
  if (error) throw error
  return normalizeLog(data)
}

// ===== 주간·월간 요약 =====

function normalizeDigest(row) {
  return {
    periodType: row.period_type,
    periodStart: row.period_start,
    periodEnd: row.period_end,
    summary: row.summary || '',
    review: row.review || '',
    suggestions: normalizeSuggestions(row.suggestions),
    logCount: row.log_count ?? 0,
    updatedAt: row.updated_at,
  }
}

/** 키: `${periodType}:${periodStart}` */
export function digestKey(periodType, periodStart) {
  return `${periodType}:${periodStart}`
}

/** 주간·월간 요약 전체 → Map(digestKey → 요약) */
export async function listPeriodDigests() {
  const userId = await requireUserId()
  const { data, error } = await supabase
    .from('work_log_digests')
    .select('*')
    .eq('user_id', userId)
    .in('period_type', ['weekly', 'monthly'])
  if (error) throw error
  const map = new Map()
  for (const row of data || []) map.set(digestKey(row.period_type, row.period_start), normalizeDigest(row))
  return map
}

/**
 * 주간·월간 요약 만들기 (만들고 바로 저장)
 * - 주간: 그 주 기록 본문 + 기록별 AI 정리 요약
 * - 월간: 그 달 기록 제목 + 그 달과 겹치는 주간 요약
 * @param {'weekly'|'monthly'} periodType
 * @param {string} start
 * @param {string} end
 * @param {Object[]} allLogs - 전체 기록
 * @param {Map} digests - listPeriodDigests 결과 (월간에서 주간 요약을 쓴다)
 */
export async function generatePeriodDigest(periodType, start, end, allLogs, digests) {
  const userId = await requireUserId()
  // 오래된 것부터 읽어야 흐름이 보인다
  const logs = allLogs.filter((l) => l.logDate >= start && l.logDate <= end).reverse()
  if (logs.length === 0) throw new Error('이 기간에는 정리할 기록이 없어요.')

  const sections = []
  if (periodType === 'monthly') {
    sections.push(`## 이 달의 기록 ${logs.length}건 (제목)\n${logs.map((l) => `- ${formatLogForPrompt(l, { withBody: false }).replace(/^#### /, '')}`).join('\n')}`)
    const weeklies = [...digests.values()]
      .filter((d) => d.periodType === 'weekly' && d.periodEnd >= start && d.periodStart <= end)
      .sort((a, b) => a.periodStart.localeCompare(b.periodStart))
    if (weeklies.length) {
      sections.push(
        `## 주간 요약\n${weeklies
          .map((w) => `### ${w.periodStart} 주\n${w.summary}\n제안했던 것: ${w.suggestions.map((s) => s.title).join(' / ')}`)
          .join('\n\n')}`,
      )
    }
  } else {
    sections.push(`## 기록 ${logs.length}건\n${logs.map((l) => formatLogForPrompt(l)).join('\n\n')}`)
    const reviewed = logs.filter((l) => l.aiReview?.suggestions?.length)
    if (reviewed.length) {
      sections.push(
        `## 기록별 정리에서 제안했던 것\n${reviewed
          .map((l) => `- ${l.title}: ${l.aiReview.suggestions.map((s) => s.title).join(' / ')}`)
          .join('\n')}`,
      )
    }
  }

  const label = formatPeriodLabel(periodType, start, end)
  const result = await requestAiReview(
    PERIOD_SYSTEM_PROMPT,
    `기간: ${label} (${periodType === 'weekly' ? '주간' : '월간'} 요약)\n\n${sections.join('\n\n')}`,
    2500,
  )

  const { data, error } = await supabase
    .from('work_log_digests')
    .upsert(
      {
        user_id: userId,
        period_type: periodType,
        period_start: start,
        period_end: end,
        ...result,
        log_count: logs.length,
      },
      { onConflict: 'user_id,period_type,period_start' },
    )
    .select()
    .single()
  if (error) throw error
  return normalizeDigest(data)
}

/**
 * 제안을 백로그 할 일로 보내기
 * 공부 제안은 '공부' 카테고리가 있으면 그리로, 없으면 기본 카테고리
 */
export async function addSuggestionToBacklog(suggestion, sourceLabel) {
  const categories = await getCategories()
  const names = categories.map((c) => c.name)
  const category =
    suggestion.type === 'study' && names.includes('공부') ? '공부' : await getDefaultCategory()
  const memo = [suggestion.reason, `출처: 업무일지 ${sourceLabel}`].filter(Boolean).join('\n\n')
  return createTask(suggestion.title, category, false, { memo })
}
