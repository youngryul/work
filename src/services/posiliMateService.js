import { supabase } from '../config/supabase.js'
import { getOpenAIProxyToken, OPENAI_CHAT_COMPLETIONS_URL } from './openaiProxy.js'
import {
  assertSufficientTokensForBacklogAssistant,
  consumeTokensForBacklogAssistant,
} from './aiTokenService.js'
import { getBacklogTasks, getCompletedTasksSince, getTodayTasks } from './taskService.js'
import { formatStudyDuration, getStudySessionsSince } from './studyTimeService.js'
import { getCurrentUserId } from '../utils/authHelper.js'
import {
  POSILI_DAILY_LINES,
  POSILI_MATE_AI_MAX_TITLES,
  POSILI_MATE_AI_MAX_TOKENS,
  POSILI_MATE_AI_MODEL,
  POSILI_MATE_OVERLOAD_MIN,
  POSILI_MATE_POSTPONE_NAG_COUNT,
  POSILI_MATE_SEEN_STORAGE_PREFIX,
  POSILI_MATE_STALE_DAYS,
  POSILI_MATE_STALE_NAG_COUNT,
  POSILI_MATE_TABLE,
  POSILI_MATE_TYPES,
  POSILI_MATE_WEEKDAY_LABELS,
  POSILI_WEEKLY_AI_SYSTEM_PROMPT,
  POSILI_WEEKLY_LINES,
} from '../constants/posiliMate.js'

const DAY_MS = 24 * 60 * 60 * 1000

/**
 * @typedef {'praise' | 'nag' | 'info'} PosiliLineTone
 * @typedef {{ tone: PosiliLineTone, text: string }} PosiliLine
 */

/**
 * @typedef {Object} PosiliMateReport
 * @property {'daily' | 'weekly'} type
 * @property {string} periodKey
 * @property {Object} stats - 앱이 계산한 통계 (DB 에 그대로 저장)
 * @property {Object | null} aiComment - 주간 리뷰 AI 코칭 결과
 */

/* ───────────────────────── 날짜 도우미 ───────────────────────── */

/**
 * 로컬 날짜 → 'YYYY-MM-DD'
 * @param {Date} date
 */
export function toDateKey(date) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** 그 날 0시 (로컬) */
function startOfDay(date) {
  const next = new Date(date)
  next.setHours(0, 0, 0, 0)
  return next
}

/** n일 더한 날짜 (자정 기준, 서머타임 영향 없게 setDate 사용) */
function addDays(date, days) {
  const next = new Date(date)
  next.setDate(next.getDate() + days)
  return next
}

/** 그 주 월요일 0시 */
function startOfWeek(date) {
  const day = startOfDay(date)
  const diff = (day.getDay() + 6) % 7 // 월=0 … 일=6
  return addDays(day, -diff)
}

/** 'M월 D일 (요일)' 짧은 표기 */
export function formatMateDateLabel(dateKey) {
  const [y, m, d] = dateKey.split('-').map(Number)
  const date = new Date(y, m - 1, d)
  return `${m}월 ${d}일 (${POSILI_MATE_WEEKDAY_LABELS[date.getDay()].slice(0, 1)})`
}

/* ───────────────────────── 대사 도우미 ───────────────────────── */

/** {key} 자리표시자 채우기 */
function fillTemplate(template, vars = {}) {
  return template.replace(/\{(\w+)\}/g, (_, key) => (vars[key] ?? `{${key}}`))
}

/** 문자열 → 양의 정수 해시 (같은 날 같은 대사를 고르기 위한 시드) */
function hashSeed(text) {
  let hash = 0
  for (let i = 0; i < text.length; i += 1) {
    hash = (hash * 31 + text.charCodeAt(i)) >>> 0
  }
  return hash
}

/** 대사 풀에서 시드로 하나 고르기 */
function pickLine(pool, seed) {
  if (!pool?.length) return ''
  return pool[seed % pool.length]
}

/** 제목이 길면 잘라서 말풍선이 넘치지 않게 */
function shortTitle(title, max = 20) {
  const text = String(title || '').trim()
  return text.length > max ? `${text.slice(0, max)}…` : text
}

/* ───────────────────────── 통계 도우미 ───────────────────────── */

/** 백로그에서 가장 많이 미룬 할 일 (미룸 기준 이상만) */
function pickTopPostponed(backlog, limit) {
  return backlog
    .filter((task) => task.postponeCount >= POSILI_MATE_POSTPONE_NAG_COUNT)
    .sort((a, b) => b.postponeCount - a.postponeCount)
    .slice(0, limit)
    .map((task) => ({ title: task.title, count: task.postponeCount }))
}

/** 백로그에 오래 머문 할 일 개수 */
function countStale(backlog, now) {
  const limit = now - POSILI_MATE_STALE_DAYS * DAY_MS
  return backlog.filter((task) => Number(task.createdAt) > 0 && Number(task.createdAt) < limit).length
}

/** [from, to) 구간에 완료된 할 일 */
function completedBetween(tasks, from, to) {
  return tasks.filter((task) => {
    const at = Number(task.completedAt)
    return at >= from && at < to
  })
}

/* ───────────────────────── 매일 브리핑 ───────────────────────── */

/**
 * 전날 완료·오늘 할 일·백로그 상태로 매일 브리핑 통계 계산
 * @param {Date} [nowDate]
 * @returns {Promise<Object | null>} 쓸 데이터가 전혀 없으면 null (신규 사용자 등)
 */
export async function buildDailyStats(nowDate = new Date()) {
  const todayStart = startOfDay(nowDate)
  const yesterdayStart = addDays(todayStart, -1)
  const dayBeforeStart = addDays(todayStart, -2)

  const [completed, todayTasks, backlog] = await Promise.all([
    getCompletedTasksSince(dayBeforeStart.getTime()),
    getTodayTasks(),
    getBacklogTasks(),
  ])

  const yesterdayDone = completedBetween(completed, yesterdayStart.getTime(), todayStart.getTime())
  const dayBeforeDone = completedBetween(completed, dayBeforeStart.getTime(), yesterdayStart.getTime())
  const todayPending = todayTasks.filter((task) => !task.completed)

  const hasAnyData = completed.length > 0 || todayTasks.length > 0 || backlog.length > 0
  if (!hasAnyData) return null

  return {
    dateKey: toDateKey(todayStart),
    yesterdayKey: toDateKey(yesterdayStart),
    yesterdayCompleted: yesterdayDone.length,
    yesterdayTitles: yesterdayDone.slice(0, 5).map((task) => task.title),
    dayBeforeCompleted: dayBeforeDone.length,
    todayTotal: todayTasks.length,
    todayPending: todayPending.length,
    backlogTotal: backlog.length,
    staleCount: countStale(backlog, nowDate.getTime()),
    topPostponed: pickTopPostponed(backlog, 1)[0] || null,
  }
}

/**
 * 매일 브리핑 통계 → 포실이 대사 (AI 없이 규칙으로 생성, 같은 날엔 같은 대사)
 * @param {Object} stats
 * @returns {PosiliLine[]}
 */
export function buildDailyLines(stats) {
  const seed = hashSeed(stats.dateKey)
  const lines = []
  const L = POSILI_DAILY_LINES

  lines.push({ tone: 'info', text: pickLine(L.greeting, seed) })

  // 어제 결과 (칭찬 또는 아쉬움)
  const done = stats.yesterdayCompleted
  if (done === 0) {
    lines.push({ tone: 'nag', text: pickLine(L.yesterdayZero, seed + 1) })
  } else {
    const pool = done >= 6 ? L.yesterdayGreat : done >= 3 ? L.yesterdayGood : L.yesterdayFew
    lines.push({ tone: 'praise', text: fillTemplate(pickLine(pool, seed + 1), { count: done }) })
    const diff = done - stats.dayBeforeCompleted
    if (stats.dayBeforeCompleted > 0 && diff > 0) {
      lines.push({ tone: 'praise', text: fillTemplate(pickLine(L.beatDayBefore, seed + 2), { diff }) })
    }
  }

  // 잔소리: 많이 미룬 할 일 → 묵은 백로그 순
  if (stats.topPostponed) {
    lines.push({
      tone: 'nag',
      text: fillTemplate(pickLine(L.postponed, seed + 3), {
        title: shortTitle(stats.topPostponed.title),
        count: stats.topPostponed.count,
      }),
    })
  } else if (stats.staleCount >= POSILI_MATE_STALE_NAG_COUNT) {
    lines.push({ tone: 'nag', text: fillTemplate(pickLine(L.staleBacklog, seed + 3), { count: stats.staleCount }) })
  }

  // 오늘 상태
  const overloadLimit = Math.max(POSILI_MATE_OVERLOAD_MIN, done * 2)
  if (stats.todayTotal === 0) {
    lines.push({ tone: 'nag', text: pickLine(L.todayEmpty, seed + 4) })
  } else if (stats.todayPending === 0) {
    lines.push({ tone: 'praise', text: pickLine(L.todayAllDone, seed + 4) })
  } else if (stats.todayPending > overloadLimit) {
    lines.push({ tone: 'nag', text: fillTemplate(pickLine(L.todayOverloaded, seed + 4), { count: stats.todayPending }) })
  } else {
    lines.push({ tone: 'info', text: fillTemplate(pickLine(L.todayReady, seed + 4), { count: stats.todayPending }) })
  }

  return lines
}

/* ───────────────────────── 주간 리뷰 ───────────────────────── */

/**
 * 지난주(월~일) 기록과 그 전 주를 비교한 주간 리뷰 통계
 * @param {Date} [nowDate]
 * @returns {Promise<Object | null>} 두 주 모두 기록이 없고 백로그도 비어 있으면 null
 */
export async function buildWeeklyStats(nowDate = new Date()) {
  const thisWeekStart = startOfWeek(nowDate)
  const lastWeekStart = addDays(thisWeekStart, -7)
  const prevWeekStart = addDays(thisWeekStart, -14)
  const from = lastWeekStart.getTime()
  const to = thisWeekStart.getTime()

  const [completed, backlog, todayTasks, sessions] = await Promise.all([
    getCompletedTasksSince(prevWeekStart.getTime()),
    getBacklogTasks(),
    getTodayTasks(),
    // 집중 기록은 보조 데이터라 실패해도 리뷰는 계속
    getStudySessionsSince(prevWeekStart.getTime()).catch(() => []),
  ])

  const lastWeekDone = completedBetween(completed, from, to)
  const prevWeekDone = completedBetween(completed, prevWeekStart.getTime(), from)

  if (lastWeekDone.length === 0 && prevWeekDone.length === 0 && backlog.length === 0) return null

  // 요일별 완료 수 (0=일 … 6=토)
  const weekdayCounts = Array(7).fill(0)
  const activeDayKeys = new Set()
  const categoryCounts = new Map()
  lastWeekDone.forEach((task) => {
    const date = new Date(Number(task.completedAt))
    weekdayCounts[date.getDay()] += 1
    activeDayKeys.add(toDateKey(date))
    const category = task.category || '미분류'
    categoryCounts.set(category, (categoryCounts.get(category) || 0) + 1)
  })
  const bestCount = Math.max(...weekdayCounts)
  const bestWeekday = bestCount > 0 ? weekdayCounts.indexOf(bestCount) : null

  // 지난주에 새로 만든 할 일 수 (완료·백로그·오늘 할 일 모두에서 생성 시각으로 판단)
  const seen = new Set()
  let created = 0
  ;[...completed, ...backlog, ...todayTasks].forEach((task) => {
    if (seen.has(task.id)) return
    seen.add(task.id)
    const at = Number(task.createdAt)
    if (at >= from && at < to) created += 1
  })

  const sumSeconds = (start, end) =>
    sessions
      .filter((session) => session.recordedAt >= start && session.recordedAt < end)
      .reduce((sum, session) => sum + session.durationSeconds, 0)

  return {
    weekStartKey: toDateKey(lastWeekStart),
    weekEndKey: toDateKey(addDays(thisWeekStart, -1)),
    completed: lastWeekDone.length,
    prevCompleted: prevWeekDone.length,
    activeDays: activeDayKeys.size,
    weekdayCounts,
    bestWeekday,
    bestWeekdayCount: bestCount,
    topCategories: [...categoryCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([category, count]) => ({ category, count })),
    keyCompleted: lastWeekDone.filter((task) => task.isKey).length,
    studySeconds: sumSeconds(from, to),
    prevStudySeconds: sumSeconds(prevWeekStart.getTime(), from),
    created,
    backlogTotal: backlog.length,
    staleCount: countStale(backlog, nowDate.getTime()),
    topPostponed: pickTopPostponed(backlog, 3),
    completedTitles: lastWeekDone.slice(0, POSILI_MATE_AI_MAX_TITLES).map((task) => task.title),
  }
}

/**
 * 주간 리뷰 통계 → 규칙 기반 리뷰 (AI 코칭을 받기 전 기본 내용)
 * @param {Object} stats
 * @returns {{ headline: string, praises: string[], improvements: string[], suggestions: string[], closing: string }}
 */
export function buildWeeklyRuleReview(stats) {
  const W = POSILI_WEEKLY_LINES
  const diff = stats.completed - stats.prevCompleted
  const bestWeekdayLabel = stats.bestWeekday !== null ? POSILI_MATE_WEEKDAY_LABELS[stats.bestWeekday] : ''
  const topPostponed = stats.topPostponed?.[0] || null
  const net = stats.completed - stats.created

  let headline
  if (stats.completed === 0) headline = W.headlineZero
  else if (diff > 0) headline = fillTemplate(W.headlineUp, { count: stats.completed, diff })
  else if (diff < 0) headline = fillTemplate(W.headlineDown, { count: stats.completed, diff: -diff })
  else headline = fillTemplate(W.headlineSame, { count: stats.completed })

  const praises = []
  if (diff > 0 && stats.prevCompleted > 0) praises.push(fillTemplate(W.praiseUp, { diff }))
  if (stats.activeDays >= 5) praises.push(fillTemplate(W.praiseActiveDays, { count: stats.activeDays }))
  if (stats.keyCompleted > 0) praises.push(fillTemplate(W.praiseKeyTasks, { count: stats.keyCompleted }))
  if (stats.studySeconds >= 3600) {
    praises.push(fillTemplate(W.praiseStudy, { duration: formatStudyDuration(stats.studySeconds) }))
  }
  if (net > 0 && stats.created > 0) praises.push(fillTemplate(W.praiseNetDown, { diff: net }))
  if (praises.length < 2 && stats.bestWeekday !== null) {
    praises.push(fillTemplate(W.praiseBestDay, { weekday: bestWeekdayLabel, count: stats.bestWeekdayCount }))
  }

  const improvements = []
  if (diff < 0) improvements.push(fillTemplate(W.improveDown, { diff: -diff }))
  if (stats.activeDays <= 2) improvements.push(fillTemplate(W.improveFewDays, { count: stats.activeDays }))
  if (topPostponed) {
    improvements.push(fillTemplate(W.improvePostponed, { title: shortTitle(topPostponed.title), count: topPostponed.count }))
  }
  if (stats.staleCount >= POSILI_MATE_STALE_NAG_COUNT) {
    improvements.push(fillTemplate(W.improveStale, { count: stats.staleCount }))
  }
  if (net < 0) improvements.push(fillTemplate(W.improveNetUp, { diff: -net }))

  const suggestions = []
  if (stats.bestWeekday !== null && stats.bestWeekdayCount >= 2) {
    suggestions.push(fillTemplate(W.suggestBestDay, { weekday: bestWeekdayLabel }))
  }
  if (topPostponed) suggestions.push(fillTemplate(W.suggestPostponed, { title: shortTitle(topPostponed.title) }))
  if (stats.staleCount >= POSILI_MATE_STALE_NAG_COUNT) suggestions.push(W.suggestStale)
  if (stats.activeDays <= 4) suggestions.push(W.suggestDaily)
  if (!suggestions.length) suggestions.push(W.suggestKeep)

  return {
    headline,
    praises: praises.slice(0, 3),
    improvements: improvements.slice(0, 3),
    suggestions: suggestions.slice(0, 3),
    closing: W.closing,
  }
}

/* ───────────────────────── 저장·조회 ───────────────────────── */

function seenStorageKey(userId, type, periodKey) {
  return `${POSILI_MATE_SEEN_STORAGE_PREFIX}:${userId}:${type}:${periodKey}`
}

/**
 * 저장된 리포트 조회 (테이블이 없거나 오류면 null)
 * @returns {Promise<{ stats: Object, ai_comment: Object | null, seen_at: string | null } | null>}
 */
async function fetchSavedReport(userId, type, periodKey) {
  const { data, error } = await supabase
    .from(POSILI_MATE_TABLE)
    .select('stats, ai_comment, seen_at')
    .eq('user_id', userId)
    .eq('report_type', type)
    .eq('period_key', periodKey)
    .maybeSingle()

  if (error) {
    console.warn('포실이 메이트 리포트 조회 실패 (마이그레이션 확인 필요):', error.message)
    return null
  }
  return data
}

/**
 * 리포트 저장 (통계·AI 코칭·확인 시각)
 * @param {PosiliMateReport} report
 * @param {{ seen?: boolean }} [options]
 */
async function saveReport(userId, report, { seen = false } = {}) {
  const row = {
    user_id: userId,
    report_type: report.type,
    period_key: report.periodKey,
    stats: report.stats,
    ai_comment: report.aiComment ?? null,
  }
  if (seen) row.seen_at = new Date().toISOString()

  const { error } = await supabase
    .from(POSILI_MATE_TABLE)
    .upsert(row, { onConflict: 'user_id,report_type,period_key' })

  if (error) {
    console.warn('포실이 메이트 리포트 저장 실패 (마이그레이션 확인 필요):', error.message)
    return false
  }
  return true
}

/**
 * 오늘 보여줄 포실이 메이트 리포트 (월요일 = 주간 리뷰, 그 외 = 매일 브리핑)
 * 이미 확인한 리포트면 null
 * @param {Date} [nowDate]
 * @returns {Promise<PosiliMateReport | null>}
 */
export async function getPendingPosiliMateReport(nowDate = new Date()) {
  const userId = await getCurrentUserId()
  if (!userId) return null

  const type = nowDate.getDay() === 1 ? POSILI_MATE_TYPES.WEEKLY : POSILI_MATE_TYPES.DAILY
  const periodKey = toDateKey(nowDate)

  // 테이블이 없을 때를 대비한 localStorage 기록도 함께 확인
  if (localStorage.getItem(seenStorageKey(userId, type, periodKey))) return null

  const saved = await fetchSavedReport(userId, type, periodKey)
  if (saved?.seen_at) return null
  // AI 코칭을 받고 닫기 전에 새로고침한 경우: 저장된 내용을 그대로 다시 보여준다
  if (saved?.stats && Object.keys(saved.stats).length) {
    return { type, periodKey, stats: saved.stats, aiComment: saved.ai_comment || null }
  }

  const stats = type === POSILI_MATE_TYPES.WEEKLY ? await buildWeeklyStats(nowDate) : await buildDailyStats(nowDate)
  if (!stats) return null

  return { type, periodKey, stats, aiComment: null }
}

/**
 * 미리보기용 리포트 (확인 여부와 무관하게 새로 계산, 콘솔 테스트용)
 * @param {'daily' | 'weekly'} type
 * @returns {Promise<PosiliMateReport | null>}
 */
export async function buildPosiliMatePreview(type = POSILI_MATE_TYPES.DAILY) {
  const nowDate = new Date()
  const stats = type === POSILI_MATE_TYPES.WEEKLY ? await buildWeeklyStats(nowDate) : await buildDailyStats(nowDate)
  if (!stats) return null
  return { type, periodKey: toDateKey(nowDate), stats, aiComment: null }
}

/**
 * 리포트 확인 처리 (다시 표시하지 않음)
 * @param {PosiliMateReport} report
 */
export async function markPosiliMateReportSeen(report) {
  const userId = await getCurrentUserId()
  if (!userId || !report) return
  const saved = await saveReport(userId, report, { seen: true })
  if (!saved) {
    // 테이블이 없으면 이 기기에서라도 다시 뜨지 않게
    try {
      localStorage.setItem(seenStorageKey(userId, report.type, report.periodKey), '1')
    } catch {
      // 저장 공간 문제는 무시
    }
  }
}

/* ───────────────────────── 주간 AI 코칭 ───────────────────────── */

/** AI 응답의 문자열 배열 정리 */
function normalizeStringList(value, max) {
  if (!Array.isArray(value)) return []
  return value
    .map((item) => String(item ?? '').trim())
    .filter(Boolean)
    .slice(0, max)
}

/**
 * 주간 리뷰 AI 코칭 요청 (사용자가 버튼을 눌렀을 때만, 백로그 어시스턴트 토큰 사용)
 * 결과는 리포트에 저장해서 다시 열어도 재생성하지 않는다
 * @param {PosiliMateReport} report
 * @returns {Promise<{ aiComment: Object, remainingBalance: number }>}
 */
export async function requestWeeklyAiCoaching(report) {
  const userId = await getCurrentUserId()
  if (!userId) throw new Error('로그인이 필요합니다.')
  if (report?.type !== POSILI_MATE_TYPES.WEEKLY) throw new Error('주간 리뷰에서만 사용할 수 있어요.')

  const apiKey = await getOpenAIProxyToken()
  await assertSufficientTokensForBacklogAssistant()

  const { stats } = report
  const statsForAi = {
    기간: `${stats.weekStartKey} ~ ${stats.weekEndKey}`,
    완료: stats.completed,
    지지난주완료: stats.prevCompleted,
    완료한날수: stats.activeDays,
    요일별완료: Object.fromEntries(POSILI_MATE_WEEKDAY_LABELS.map((label, i) => [label, stats.weekdayCounts[i]])),
    카테고리상위: stats.topCategories,
    핵심할일완료: stats.keyCompleted,
    집중시간: formatStudyDuration(stats.studySeconds),
    지지난주집중시간: formatStudyDuration(stats.prevStudySeconds),
    새로만든할일: stats.created,
    백로그전체: stats.backlogTotal,
    두주이상묵은할일: stats.staleCount,
    많이미룬할일: stats.topPostponed,
  }
  const userContent = [
    'stats:',
    JSON.stringify(statsForAi),
    '',
    `지난주 완료한 할 일 (최대 ${POSILI_MATE_AI_MAX_TITLES}개):`,
    ...(stats.completedTitles?.length ? stats.completedTitles.map((title) => `- ${title}`) : ['- (없음)']),
  ].join('\n')

  const response = await fetch(OPENAI_CHAT_COMPLETIONS_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: POSILI_MATE_AI_MODEL,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: POSILI_WEEKLY_AI_SYSTEM_PROMPT },
        { role: 'user', content: userContent },
      ],
      max_tokens: POSILI_MATE_AI_MAX_TOKENS,
      // 캐릭터 말투라 약간의 변화는 허용
      temperature: 0.7,
    }),
  })

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}))
    throw new Error(errorData.error?.message || '포실이 코칭을 받지 못했어요.')
  }

  const data = await response.json()
  const content = data.choices?.[0]?.message?.content
  if (!content) throw new Error('AI 응답이 비어 있습니다.')

  let parsed
  try {
    parsed = JSON.parse(content)
  } catch {
    throw new Error('AI 응답을 읽지 못했어요. 다시 시도해 주세요.')
  }

  const aiComment = {
    headline: String(parsed.headline || '').trim(),
    praises: normalizeStringList(parsed.praises, 3),
    improvements: normalizeStringList(parsed.improvements, 3),
    suggestions: normalizeStringList(parsed.suggestions, 3),
    closing: String(parsed.closing || '').trim(),
  }
  if (!aiComment.headline && !aiComment.praises.length && !aiComment.suggestions.length) {
    throw new Error('코칭 내용을 만들지 못했어요. 다시 시도해 주세요.')
  }

  // 결과가 정상일 때만 토큰 차감
  const remainingBalance = await consumeTokensForBacklogAssistant()
  await saveReport(userId, { ...report, aiComment })

  return { aiComment, remainingBalance }
}
