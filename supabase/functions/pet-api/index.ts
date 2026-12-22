// Supabase Edge Function: 포실이펫(데스크톱 펫) REST API
// 펫을 누르면 오늘 할 일을 보여 주고, 완료 체크와 뽀모도로 타이머 기록을 포실이에 저장한다.
// - 인증: 포실이 연결 키 psl_... (Claude 연결과 같은 키, 설계: BACKLOG_MCP_KEYS_DESIGN.md)
//   · Authorization: Bearer psl_... 헤더만 받는다 (펫은 헤더를 넣을 수 있으므로 URL 키는 받지 않음)
// - 엔드포인트 (기본 경로: /functions/v1/pet-api)
//   · GET  /me                    연결 확인 (키가 맞는지, 오늘 날짜)
//   · GET  /today                 오늘 할 일 목록
//   · POST /tasks/:id/complete    완료/완료 취소 { completed?: boolean } (기본 true)
//   · POST /study-sessions        타이머 기록 { durationSeconds, taskId?, category?, source?, clientId? }
//   · PUT  /memos/:id             메모 저장 { content, color?, createdAt?, updatedAt? } (같은 id 는 덮어씀)
//   · DELETE /memos/:id           메모를 휴지통으로 (30일 뒤 완전 삭제)
//     메모 '읽기'는 일부러 두지 않는다: 같은 키를 Claude 연결에도 쓰므로 키만으로 메모를 읽을 수 없게 한다
// - SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY 는 Edge Function 에 기본 제공됨
// - DB 준비: supabase-pet-api.sql (award_jelly_for_user), supabase-memos.sql (memos)
// - 배포: supabase functions deploy pet-api --no-verify-jwt
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.0'
import { type Caller, consume, minuteBucket, readKey, resolveCaller, sha256Hex, todayKst } from '../_shared/posiliKey.ts'

const API_VERSION = 1
const SYSTEM_CATEGORY_DAILY = '일상'
const SYSTEM_CATEGORY_DAILY_EMOJI = '🌅'
const DEFAULT_CATEGORY_EMOJI = '📝'

/** 키 하나당 펫 API 호출 분당 한도 (MCP 도구 한도와 따로 센다) */
const PET_CALLS_PER_MINUTE = 60
/** 타이머 기록 한 번의 최대 길이 (4시간) */
const MAX_SESSION_SECONDS = 4 * 60 * 60
/** 웹·앱 뽀모도로와 같은 source 값 → 통계·달력에서 함께 집계 (source 를 안 보내는 옛 펫의 기본값) */
const POMODORO_SOURCE = 'pomodoro'
/** 펫이 고를 수 있는 source. study-timer 는 웹 포실이 타이머와 같아서 할 일 달력에도 쌓인다 */
const ALLOWED_SOURCES = [POMODORO_SOURCE, 'study-timer']
/** 웹 타이머 카테고리 (src/constants/studyTimerCategories.js 와 맞춘다) */
const STUDY_CATEGORIES = ['book', 'study', 'exercise', 'coding']
const DEFAULT_STUDY_CATEGORY = 'study'

/** 젤리 보상 (src/constants/jellyRewards.js 와 맞춘다) */
const JELLY_TASK_COMPLETE = 1
const JELLY_STUDY_INTERVAL_SECONDS = 600

/** 메모 색 (supabase-memos.sql 의 CHECK, 펫 src/memo/types.ts 와 맞춘다) */
const MEMO_COLORS = ['yellow', 'green', 'pink', 'purple', 'blue', 'gray']
const DEFAULT_MEMO_COLOR = 'yellow'
/** 메모 한 장의 최대 글자 수 */
const MAX_MEMO_LENGTH = 20000
/** 휴지통 메모를 완전히 지우기까지의 기간 */
const MEMO_TRASH_DAYS = 30

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
}

const supabase = createClient(
  Deno.env.get('SUPABASE_URL') ?? '',
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
)

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** 응답 본문에 담아 돌려줄 오류 */
class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message)
  }
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8' },
  })
}

/** /functions/v1/pet-api/today → ['today'] */
function routeSegments(req: Request): string[] {
  const parts = new URL(req.url).pathname.split('/').filter(Boolean)
  const base = parts.indexOf('pet-api')
  return base >= 0 ? parts.slice(base + 1) : parts
}

async function readJson(req: Request): Promise<Record<string, unknown>> {
  const text = await req.text()
  if (!text.trim()) return {}
  try {
    const body = JSON.parse(text)
    return body && typeof body === 'object' ? body : {}
  } catch {
    throw new ApiError(400, 'bad_json', '요청 본문이 올바른 JSON 이 아닙니다.')
  }
}

/** 젤리 지급. 실패해도 본 작업은 성공으로 두고 0 을 돌려준다 */
async function awardJelly(userId: string, amount: number, reason: string, key: string): Promise<number> {
  if (amount <= 0) return 0
  const { data, error } = await supabase.rpc('award_jelly_for_user', {
    p_user_id: userId,
    p_amount: amount,
    p_reason: reason,
    p_idempotency_key: key,
  })
  if (error) {
    console.error('젤리 지급 실패:', error.message)
    return 0
  }
  return Number(data?.awarded) || 0
}

// ===== 핸들러 =====

async function getToday(caller: Caller) {
  const [tasksResult, categoriesResult] = await Promise.all([
    supabase
      .from('tasks')
      .select('id, title, category, completed, completedat, memo, time_slot, is_key')
      .eq('user_id', caller.userId)
      .eq('istoday', true)
      .order('priority', { ascending: true })
      .order('createdat', { ascending: true }),
    supabase.from('categories').select('name, emoji').eq('user_id', caller.userId),
  ])
  if (tasksResult.error) throw new Error(`오늘 할 일 조회 실패: ${tasksResult.error.message}`)
  if (categoriesResult.error) throw new Error(`카테고리 조회 실패: ${categoriesResult.error.message}`)

  const emojiByName = new Map<string, string>(
    (categoriesResult.data ?? []).map((c: { name: string; emoji: string }) => [c.name, c.emoji]),
  )
  if (!emojiByName.has(SYSTEM_CATEGORY_DAILY)) emojiByName.set(SYSTEM_CATEGORY_DAILY, SYSTEM_CATEGORY_DAILY_EMOJI)

  const tasks = (tasksResult.data ?? []).map(
    (t: {
      id: string
      title: string
      category: string
      completed: boolean
      completedat: number | null
      memo: string | null
      time_slot: string | null
      is_key: boolean | null
    }) => ({
      id: t.id,
      title: t.title,
      category: t.category,
      categoryEmoji: emojiByName.get(t.category) ?? DEFAULT_CATEGORY_EMOJI,
      completed: t.completed,
      completedAt: t.completedat,
      // 펫 팝오버는 작으므로 메모는 미리보기만
      memoPreview: t.memo ? t.memo.replace(/\s+/g, ' ').slice(0, 80) : null,
      timeSlot: t.time_slot,
      isKey: !!t.is_key,
    }),
  )

  return { date: todayKst(), tasks }
}

async function setTaskCompleted(caller: Caller, taskId: string, body: Record<string, unknown>) {
  if (!UUID_RE.test(taskId)) throw new ApiError(400, 'bad_task_id', '할 일 id 형식이 잘못되었습니다.')
  const completed = body.completed === undefined ? true : body.completed === true

  const completedAt = completed ? Date.now() : null
  const { data, error } = await supabase
    .from('tasks')
    .update({ completed, completedat: completedAt })
    .eq('user_id', caller.userId)
    .eq('id', taskId)
    .select('id, title, completed, completedat')
    .maybeSingle()
  if (error) throw new Error(`할 일 수정 실패: ${error.message}`)
  if (!data) throw new ApiError(404, 'task_not_found', '해당 할 일을 찾을 수 없습니다.')

  // 웹과 같은 중복 방지 키 (task:<id>:<completedAt>)
  const jellyAwarded = completed
    ? await awardJelly(caller.userId, JELLY_TASK_COMPLETE, 'task_complete', `task:${taskId}:${completedAt}`)
    : 0

  return {
    task: { id: data.id, title: data.title, completed: data.completed, completedAt: data.completedat },
    jellyAwarded,
  }
}

async function addStudySession(caller: Caller, body: Record<string, unknown>) {
  const seconds = Math.floor(Number(body.durationSeconds) || 0)
  if (seconds <= 0) throw new ApiError(400, 'bad_duration', '기록할 시간이 없습니다.')
  if (seconds > MAX_SESSION_SECONDS) {
    throw new ApiError(400, 'bad_duration', `한 번에 최대 ${MAX_SESSION_SECONDS / 3600}시간까지 기록할 수 있습니다.`)
  }

  const category = STUDY_CATEGORIES.includes(String(body.category)) ? String(body.category) : DEFAULT_STUDY_CATEGORY
  const source = ALLOWED_SOURCES.includes(String(body.source)) ? String(body.source) : POMODORO_SOURCE

  // 할 일과 연결된 기록이면 내 할 일인지 확인하고 제목을 함께 남긴다
  let taskId: string | null = null
  let taskTitle: string | null = null
  if (body.taskId) {
    const id = String(body.taskId)
    if (!UUID_RE.test(id)) throw new ApiError(400, 'bad_task_id', '할 일 id 형식이 잘못되었습니다.')
    const { data: task, error } = await supabase
      .from('tasks')
      .select('id, title')
      .eq('user_id', caller.userId)
      .eq('id', id)
      .maybeSingle()
    if (error) throw new Error(`할 일 조회 실패: ${error.message}`)
    if (!task) throw new ApiError(404, 'task_not_found', '해당 할 일을 찾을 수 없습니다.')
    taskId = task.id
    taskTitle = task.title
  }

  // 펫이 네트워크 오류로 같은 기록을 다시 보내도 한 번만 저장되도록 clientId 로 막는다
  if (body.clientId) {
    const clientId = String(body.clientId)
    if (!UUID_RE.test(clientId)) throw new ApiError(400, 'bad_client_id', 'clientId 는 uuid 여야 합니다.')
    if (!(await consume(supabase, caller, `pet:session:${clientId}`, 1, 1))) {
      throw new ApiError(409, 'duplicate_session', '이미 저장된 기록입니다.')
    }
  }

  const { data, error } = await supabase
    .from('study_sessions')
    .insert({
      user_id: caller.userId,
      study_date: todayKst(),
      duration_seconds: seconds,
      source,
      category,
      ...(taskId ? { task_id: taskId, task_title: taskTitle } : {}),
    })
    .select('id, study_date, duration_seconds, category, task_id, task_title')
    .single()
  if (error) throw new Error(`타이머 기록 실패: ${error.message}`)

  // 웹과 같은 규칙: 10분당 1개, 세션당 한 번 (study_session:<id>)
  const jellyAwarded = await awardJelly(
    caller.userId,
    Math.floor(seconds / JELLY_STUDY_INTERVAL_SECONDS),
    'study_timer',
    `study_session:${data.id}`,
  )

  return {
    session: {
      id: data.id,
      date: data.study_date,
      durationSeconds: data.duration_seconds,
      category: data.category,
      taskId: data.task_id ?? null,
      taskTitle: data.task_title ?? null,
    },
    jellyAwarded,
  }
}

/**
 * 계정 구분값. 펫이 키를 다른 계정 것으로 바꿨을 때 이전 메모를 새 계정에 올리지 않게 한다.
 * 사용자 id 를 그대로 내보내지 않고 해시로 준다 (같은 계정이면 키를 새로 발급해도 같다).
 */
async function accountIdOf(caller: Caller): Promise<string> {
  return (await sha256Hex(`pet-account:${caller.userId}`)).slice(0, 32)
}

/** 펫이 보낸 시각(ms) → ISO. 없거나 이상하거나 미래면 지금 */
function clientTime(value: unknown): string {
  const now = Date.now()
  const ms = Number(value)
  return new Date(Number.isFinite(ms) && ms > 0 ? Math.min(ms, now) : now).toISOString()
}

async function saveMemo(caller: Caller, memoId: string, body: Record<string, unknown>) {
  if (!UUID_RE.test(memoId)) throw new ApiError(400, 'bad_memo_id', '메모 id 형식이 잘못되었습니다.')
  if (typeof body.content !== 'string') throw new ApiError(400, 'bad_content', '메모 내용이 없습니다.')
  // Postgres text 에는 NUL 문자를 넣을 수 없다
  const content = body.content.replaceAll('\u0000', '')
  if (content.length > MAX_MEMO_LENGTH) {
    throw new ApiError(400, 'bad_content', `메모는 ${MAX_MEMO_LENGTH}자까지 저장할 수 있습니다.`)
  }
  const color = MEMO_COLORS.includes(String(body.color)) ? String(body.color) : DEFAULT_MEMO_COLOR

  // deleted_at 은 건드리지 않는다: 늦게 도착한 저장 요청이 지운 메모를 되살리지 않게
  const { error } = await supabase.from('memos').upsert(
    {
      id: memoId,
      user_id: caller.userId,
      content,
      color,
      created_at: clientTime(body.createdAt),
      updated_at: clientTime(body.updatedAt),
    },
    { onConflict: 'user_id,id' },
  )
  if (error) throw new Error(`메모 저장 실패: ${error.message}`)
  return { ok: true }
}

async function deleteMemo(caller: Caller, memoId: string) {
  if (!UUID_RE.test(memoId)) throw new ApiError(400, 'bad_memo_id', '메모 id 형식이 잘못되었습니다.')

  // 이미 휴지통에 있거나 서버에 없는 메모도 성공으로 본다 (펫이 다시 보내도 안전)
  const { error } = await supabase
    .from('memos')
    .update({ deleted_at: new Date().toISOString() })
    .eq('user_id', caller.userId)
    .eq('id', memoId)
    .is('deleted_at', null)
  if (error) throw new Error(`메모 삭제 실패: ${error.message}`)

  // 오래된 휴지통 비우기. 실패해도 다음 삭제 때 다시 지우면 된다
  const cutoff = new Date(Date.now() - MEMO_TRASH_DAYS * 24 * 60 * 60 * 1000).toISOString()
  const { error: purgeError } = await supabase
    .from('memos')
    .delete()
    .eq('user_id', caller.userId)
    .lt('deleted_at', cutoff)
  if (purgeError) console.error('휴지통 비우기 실패:', purgeError.message)

  return { ok: true }
}

async function route(req: Request, caller: Caller): Promise<unknown> {
  const [first, second, third] = routeSegments(req)

  if (req.method === 'GET' && first === 'me' && !second) {
    return { ok: true, apiVersion: API_VERSION, date: todayKst(), accountId: await accountIdOf(caller) }
  }
  if (req.method === 'GET' && first === 'today' && !second) {
    return await getToday(caller)
  }
  if (req.method === 'POST' && first === 'tasks' && second && third === 'complete') {
    return await setTaskCompleted(caller, second, await readJson(req))
  }
  if (req.method === 'POST' && first === 'study-sessions' && !second) {
    return await addStudySession(caller, await readJson(req))
  }
  if (req.method === 'PUT' && first === 'memos' && second && !third) {
    return await saveMemo(caller, second, await readJson(req))
  }
  if (req.method === 'DELETE' && first === 'memos' && second && !third) {
    return await deleteMemo(caller, second)
  }
  throw new ApiError(404, 'not_found', `지원하지 않는 요청입니다: ${req.method} /${[first, second, third].filter(Boolean).join('/')}`)
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  try {
    const caller = await resolveCaller(supabase, readKey(req, false))
    if (!caller) {
      return json({ error: { code: 'invalid_key', message: '연결 키가 올바르지 않거나 폐기되었습니다.' } }, 401)
    }

    if (!(await consume(supabase, caller, minuteBucket('pet'), 1, PET_CALLS_PER_MINUTE))) {
      return json({ error: { code: 'rate_limited', message: '요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.' } }, 429)
    }

    return json(await route(req, caller))
  } catch (e) {
    if (e instanceof ApiError) return json({ error: { code: e.code, message: e.message } }, e.status)
    console.error('pet-api 오류:', (e as Error).message)
    return json({ error: { code: 'server_error', message: (e as Error).message } }, 500)
  }
})
