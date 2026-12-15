/**
 * 업무일지 서비스 (업무 + 개인 공부)
 * - work_logs: 원본 기록. 웹에서 직접 쓰거나 Claude(MCP add_worklog)가 대화를 정리해 남긴다
 * - work_log_digests: 매일·주간·월간 AI 정리 (요약 + 점검 + 공부·생각할 방향성)
 * 테이블·RLS: supabase-work-logs.sql
 */
import { supabase } from '../config/supabase.js'
import { getCurrentUserId } from '../utils/authHelper.js'
import { getOpenAIProxyToken, OPENAI_CHAT_COMPLETIONS_URL } from './openaiProxy.js'
import { getCompletedTasksByDate, createTask } from './taskService.js'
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

const DIGEST_MODEL = 'gpt-4o-mini'
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']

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
 * 기준 날짜가 속한 기간 (주는 월요일 시작 — 업무 주 기준)
 * @param {'daily'|'weekly'|'monthly'} periodType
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
  if (periodType === 'monthly') {
    const start = new Date(d.getFullYear(), d.getMonth(), 1)
    const end = new Date(d.getFullYear(), d.getMonth() + 1, 0)
    return { start: toDateKey(start), end: toDateKey(end) }
  }
  return { start: dateKey, end: dateKey }
}

/** 기간을 앞뒤로 옮긴 기준 날짜 */
export function shiftPeriod(periodType, dateKey, step) {
  if (periodType === 'weekly') return addDaysToKey(dateKey, 7 * step)
  if (periodType === 'monthly') {
    const d = parseDateKey(dateKey)
    return toDateKey(new Date(d.getFullYear(), d.getMonth() + step, 1))
  }
  return addDaysToKey(dateKey, step)
}

/** 화면 표시용 기간 라벨 */
export function formatPeriodLabel(periodType, start, end) {
  const s = parseDateKey(start)
  if (periodType === 'monthly') return `${s.getFullYear()}년 ${s.getMonth() + 1}월`
  if (periodType === 'weekly') {
    const e = parseDateKey(end)
    return `${s.getMonth() + 1}월 ${s.getDate()}일 (월) ~ ${e.getMonth() + 1}월 ${e.getDate()}일 (일)`
  }
  return `${s.getFullYear()}년 ${s.getMonth() + 1}월 ${s.getDate()}일 (${WEEKDAYS[s.getDay()]})`
}

// ===== 원본 기록 CRUD =====

function normalizeLog(row) {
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
 * 기간 안의 기록 (날짜·작성 순)
 * @param {string} from - YYYY-MM-DD
 * @param {string} to - YYYY-MM-DD
 */
export async function listWorkLogs(from, to) {
  const userId = await requireUserId()
  const { data, error } = await supabase
    .from('work_logs')
    .select('*')
    .eq('user_id', userId)
    .gte('log_date', from)
    .lte('log_date', to)
    .order('log_date', { ascending: true })
    .order('created_at', { ascending: true })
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

/** 프로젝트 없음 필터 값 */
export const NO_PROJECT = '__none__'

/**
 * 프로젝트 목록 (기록 수·업무/공부 수·첫/마지막 기록일), 마지막 기록일 최신순
 * 프로젝트를 정하지 않은 기록은 NO_PROJECT 로 묶는다
 */
export async function listWorkLogProjects() {
  const userId = await requireUserId()
  const { data, error } = await supabase
    .from('work_logs')
    .select('project, kind, log_date')
    .eq('user_id', userId)
    .order('log_date', { ascending: false })
    .limit(5000)
  if (error) throw error
  const map = new Map()
  for (const row of data || []) {
    const key = row.project || NO_PROJECT
    if (!map.has(key)) map.set(key, { name: key, count: 0, work: 0, study: 0, firstDate: row.log_date, lastDate: row.log_date })
    const p = map.get(key)
    p.count++
    p[row.kind === 'study' ? 'study' : 'work']++
    p.firstDate = row.log_date // 최신순이라 마지막에 남는 값이 가장 오래된 날짜
  }
  // 프로젝트 없음은 맨 뒤로
  return [...map.values()].sort((a, b) =>
    a.name === NO_PROJECT ? 1 : b.name === NO_PROJECT ? -1 : b.lastDate.localeCompare(a.lastDate),
  )
}

/** 프로젝트 하나의 전체 기록 (최신순) */
export async function listWorkLogsByProject(project) {
  const userId = await requireUserId()
  let query = supabase.from('work_logs').select('*').eq('user_id', userId)
  query = project === NO_PROJECT ? query.is('project', null) : query.eq('project', project)
  const { data, error } = await query.order('log_date', { ascending: false }).order('created_at', { ascending: false })
  if (error) throw error
  return (data || []).map(normalizeLog)
}

// ===== AI 정리 =====

function normalizeDigest(row) {
  if (!row) return null
  return {
    id: row.id,
    periodType: row.period_type,
    periodStart: row.period_start,
    periodEnd: row.period_end,
    summary: row.summary || '',
    review: row.review || '',
    suggestions: Array.isArray(row.suggestions) ? row.suggestions : [],
    logCount: row.log_count ?? 0,
    updatedAt: row.updated_at,
  }
}

/** 기간 정리 1건 조회 */
export async function getDigest(periodType, periodStart) {
  const userId = await requireUserId()
  const { data, error } = await supabase
    .from('work_log_digests')
    .select('*')
    .eq('user_id', userId)
    .eq('period_type', periodType)
    .eq('period_start', periodStart)
    .maybeSingle()
  if (error) throw error
  return normalizeDigest(data)
}

/** 기간 안에서 시작하는 하위 정리 목록 (주간 → 매일 정리, 월간 → 주간 정리) */
async function listDigestsInRange(periodType, from, to) {
  const userId = await requireUserId()
  const { data, error } = await supabase
    .from('work_log_digests')
    .select('*')
    .eq('user_id', userId)
    .eq('period_type', periodType)
    .gte('period_start', from)
    .lte('period_start', to)
    .order('period_start', { ascending: true })
  if (error) throw error
  return (data || []).map(normalizeDigest)
}

/** 정리가 있는 날짜 목록 (매일 탭 표시용) */
export async function listDailyDigestDates(from, to) {
  return (await listDigestsInRange('daily', from, to)).map((d) => d.periodStart)
}

const PERIOD_NAME = { daily: '하루', weekly: '한 주', monthly: '한 달' }

const DIGEST_SYSTEM_PROMPT = `당신은 사용자의 업무일지를 정리해 주는 성장 코치입니다.
사용자는 회사 업무(work)와 개인적으로 공부한 것(study)을 함께 기록합니다. 기록은 주로 Claude와 나눈 대화를 정리한 것입니다.
주어진 기간의 기록을 읽고 아래 JSON 하나만 출력합니다.

{
  "summary": "마크다운. '### 💼 업무'와 '### 📚 공부' 소제목 아래에 무엇을 했는지 핵심만 불릿으로. 프로젝트가 있으면 불릿 앞에 **[프로젝트]** 를 붙여 프로젝트별로 묶는다. 기록이 없는 쪽 소제목은 생략. 주간·월간이면 흐름(무엇이 진행되고 무엇이 끝났는지)이 보이게.",
  "review": "마크다운. '**잘한 점**', '**빠졌거나 흐릿한 점**', '**반복되는 패턴**' 세 부분. 기록에 근거해서만 말하고 2~3줄씩. 결정의 근거가 빠졌거나 '다음 할 일'이 이어지지 않은 곳을 짚어 준다.",
  "suggestions": [
    { "type": "study", "title": "더 공부해 볼 것 (실행 가능한 한 줄)", "reason": "기록의 어떤 내용 때문에 필요한지 한두 문장" },
    { "type": "think", "title": "생각해 볼 질문이나 방향 (한 줄)", "reason": "왜 지금 이걸 생각해 보면 좋은지 한두 문장" }
  ]
}

규칙:
- suggestions 는 study 2~3개, think 1~2개. 기록과 직접 연결된 것만. 일반론('꾸준히 공부하세요') 금지.
- 업무에서 배운 것을 개인 공부로, 공부한 것을 업무에 적용하는 연결고리가 보이면 꼭 짚어 준다.
- 하위 정리(매일·주간 정리)가 주어지면 그 흐름을 이어서 본다. 이미 제안된 공부를 했는지도 확인한다.
- 한국어로, '~했어요' 체로 담백하게 쓴다.`

function formatLogForPrompt(log) {
  const links = log.links.length ? `\n링크: ${log.links.map((l) => l.label || l.url).join(', ')}` : ''
  const tags = log.tags.length ? ` #${log.tags.join(' #')}` : ''
  const project = log.project ? ` (프로젝트: ${log.project})` : ''
  return `#### ${log.logDate} [${log.kind}]${project} ${log.title}${tags}\n${log.summary}${links}`
}

/**
 * 기간 정리 만들기 (만들고 바로 저장)
 * - 매일: 그날 기록 + 그날 완료한 할 일
 * - 주간: 그 주 기록 + 매일 정리
 * - 월간: 그 달 기록(제목만) + 주간 정리
 * @param {'daily'|'weekly'|'monthly'} periodType
 * @param {string} start
 * @param {string} end
 */
export async function generateDigest(periodType, start, end) {
  const userId = await requireUserId()
  const logs = await listWorkLogs(start, end)

  const sections = []
  if (periodType === 'monthly') {
    // 한 달 치 본문은 길어서 제목만 넣고, 내용은 주간 정리로 본다
    if (logs.length) {
      sections.push(`## 이 달의 기록 ${logs.length}건 (제목)\n${logs.map((l) => `- ${l.logDate} [${l.kind}]${l.project ? ` (${l.project})` : ''} ${l.title}`).join('\n')}`)
    }
    const weeklies = await listDigestsInRange('weekly', addDaysToKey(start, -6), end)
    if (weeklies.length) {
      sections.push(
        `## 주간 정리\n${weeklies
          .map((w) => `### ${w.periodStart} 주\n${w.summary}\n제안했던 것: ${w.suggestions.map((s) => s.title).join(' / ')}`)
          .join('\n\n')}`,
      )
    }
  } else {
    if (logs.length) sections.push(`## 기록 ${logs.length}건\n${logs.map(formatLogForPrompt).join('\n\n')}`)
    if (periodType === 'weekly') {
      const dailies = await listDigestsInRange('daily', start, end)
      if (dailies.length) {
        sections.push(`## 매일 정리\n${dailies.map((d) => `### ${d.periodStart}\n${d.summary}`).join('\n\n')}`)
      }
    } else {
      const done = await getCompletedTasksByDate(start).catch(() => [])
      if (done.length) {
        sections.push(`## 이날 완료한 할 일\n${done.map((t) => `- [${t.category}] ${t.title}`).join('\n')}`)
      }
    }
  }

  if (logs.length === 0 && sections.length === 0) {
    throw new Error(`이 ${PERIOD_NAME[periodType]} 동안 정리할 기록이 없어요. 먼저 기록을 남겨 주세요.`)
  }

  const label = formatPeriodLabel(periodType, start, end)
  const apiKey = await getOpenAIProxyToken()
  const response = await fetch(OPENAI_CHAT_COMPLETIONS_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model: DIGEST_MODEL,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: DIGEST_SYSTEM_PROMPT },
        { role: 'user', content: `기간: ${label} (${PERIOD_NAME[periodType]} 정리)\n\n${sections.join('\n\n')}` },
      ],
      max_tokens: periodType === 'daily' ? 1500 : 2500,
      temperature: 0.5,
    }),
  })
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}))
    throw new Error(errorData.error?.message || '업무일지 정리에 실패했어요.')
  }
  const data = await response.json()
  const choice = data.choices?.[0]
  if (choice?.finish_reason === 'length') throw new Error('AI 응답이 길어서 끊겼어요. 다시 시도해 주세요.')

  let parsed
  try {
    parsed = JSON.parse(choice?.message?.content || '{}')
  } catch {
    throw new Error('AI 응답을 읽지 못했어요. 다시 시도해 주세요.')
  }
  const suggestions = (Array.isArray(parsed.suggestions) ? parsed.suggestions : [])
    .filter((s) => s && typeof s.title === 'string' && s.title.trim())
    .map((s) => ({
      type: s.type === 'think' ? 'think' : 'study',
      title: s.title.trim(),
      reason: typeof s.reason === 'string' ? s.reason.trim() : '',
    }))
    .slice(0, 6)

  const { data: saved, error } = await supabase
    .from('work_log_digests')
    .upsert(
      {
        user_id: userId,
        period_type: periodType,
        period_start: start,
        period_end: end,
        summary: typeof parsed.summary === 'string' ? parsed.summary.trim() : '',
        review: typeof parsed.review === 'string' ? parsed.review.trim() : '',
        suggestions,
        log_count: logs.length,
      },
      { onConflict: 'user_id,period_type,period_start' },
    )
    .select()
    .single()
  if (error) throw error
  return normalizeDigest(saved)
}

/**
 * 제안을 백로그 할 일로 보내기
 * 공부 제안은 '공부' 카테고리가 있으면 그리로, 없으면 기본 카테고리
 */
export async function addSuggestionToBacklog(suggestion, periodLabel) {
  const categories = await getCategories()
  const names = categories.map((c) => c.name)
  const category =
    suggestion.type === 'study' && names.includes('공부') ? '공부' : await getDefaultCategory()
  const memo = [suggestion.reason, `출처: 업무일지 ${periodLabel} 정리`].filter(Boolean).join('\n\n')
  return createTask(suggestion.title, category, false, { memo })
}
