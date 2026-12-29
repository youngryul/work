/**
 * 공부 노트 복습 서비스
 * - 공부 기록 원본은 업무일지와 같은 work_logs (kind = 'study')
 * - study_cards: 기록마다 만든 복습 질문 / study_reviews: 복습할 때마다 쓴 답
 * 테이블·RLS: supabase-study-reviews.sql
 */
import { supabase } from '../config/supabase.js'
import { getCurrentUserId } from '../utils/authHelper.js'
import { getLocalDateString } from '../utils/localDate.js'
import { shiftDateKey } from '../utils/sobriety.js'
import { DAILY_REVIEW_LIMIT, REVIEW_INTERVALS, getNextReview, getPromptType } from '../utils/studyReview.js'
import { getCategories, getDefaultCategory } from './categoryService.js'
import { createTask, getBacklogTasks, getTodayTasks, moveToToday } from './taskService.js'
import { requestAiJson } from './workLogService.js'

/** 최근 며칠 안에 남긴 기록까지 질문을 자동으로 만들지 (예전 기록은 화면에서 직접) */
const AUTO_PREPARE_DAYS = 7
/** 한 번에 자동으로 질문을 만들 기록 수 */
const AUTO_PREPARE_LIMIT = 3
const MAX_QUESTIONS = 3
export const MAX_QUESTION_LENGTH = 300

/** 복습을 할 일로 등록할 때 쓰는 제목 (이 제목으로 중복을 막는다) */
const REVIEW_TASK_TITLE = '공부 노트 복습하기'

const CARD_COLUMNS = '*, study_reviews(id, reviewed_on, prompt_type, answer, result)'

const QUESTION_SYSTEM_PROMPT = `당신은 사용자가 공부한 것을 오래 기억하도록 돕는 학습 코치입니다.
공부 기록을 읽고 나중에 스스로 떠올려 답할 복습 질문을 만들어 아래 JSON 하나만 출력합니다.

{ "questions": ["질문", "질문"] }

규칙:
- 질문은 1~3개. 가장 중요한 개념부터, 내용이 짧으면 1개만 만든다.
- 기록 안에서 답을 확인할 수 있는 것만 묻는다. 기록에 없는 내용은 묻지 않는다.
- '왜', '어떻게', '무엇이 다른가'처럼 자기 말로 설명해야 하는 질문으로 쓴다. 예/아니오나 단순 암기 질문은 피한다.
- 몇 주 뒤에 질문만 봐도 무엇을 묻는지 알 수 있게 주제를 넣는다. 질문 안에 답을 넣지 않는다.
- 한국어 한 문장으로 짧게 쓴다.`

async function requireUserId() {
  const userId = await getCurrentUserId()
  if (!userId) throw new Error('로그인이 필요합니다.')
  return userId
}

function normalizeCard(row) {
  const reviews = (row.study_reviews || [])
    .map((r) => ({
      id: r.id,
      reviewedOn: r.reviewed_on,
      promptType: r.prompt_type,
      answer: r.answer || '',
      result: r.result,
    }))
    .sort((a, b) => a.reviewedOn.localeCompare(b.reviewedOn))
  return {
    id: row.id,
    logId: row.log_id,
    question: row.question,
    step: row.step,
    dueDate: row.due_date,
    isPaused: row.is_paused,
    reviews,
    log: row.work_logs ? { title: row.work_logs.title, summary: row.work_logs.summary || '' } : null,
  }
}

/** 전체 복습 질문 (지난 답 포함) → Map(기록 id → 질문 목록) */
export async function listStudyCardsByLog() {
  const userId = await requireUserId()
  const { data, error } = await supabase
    .from('study_cards')
    .select(CARD_COLUMNS)
    .eq('user_id', userId)
    .order('created_at')
  if (error) throw error
  const map = new Map()
  for (const card of (data || []).map(normalizeCard)) {
    if (!map.has(card.logId)) map.set(card.logId, [])
    map.get(card.logId).push(card)
  }
  return map
}

/**
 * 오늘 복습할 질문 (하루 최대 3개에서 오늘 이미 한 만큼 뺀다)
 * @returns {Promise<{ cards: Object[], doneCount: number }>}
 */
export async function getTodayReviews() {
  const userId = await requireUserId()
  const today = getLocalDateString()
  const { count, error: countError } = await supabase
    .from('study_reviews')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('reviewed_on', today)
  if (countError) throw countError

  const doneCount = count ?? 0
  if (doneCount >= DAILY_REVIEW_LIMIT) return { cards: [], doneCount }

  const { data, error } = await supabase
    .from('study_cards')
    .select(`${CARD_COLUMNS}, work_logs!inner(title, summary, kind)`)
    .eq('user_id', userId)
    .eq('is_paused', false)
    .eq('work_logs.kind', 'study')
    .lte('due_date', today)
    .order('due_date')
    .order('created_at')
    .limit(DAILY_REVIEW_LIMIT - doneCount)
  if (error) throw error
  return { cards: (data || []).map(normalizeCard), doneCount }
}

/**
 * 복습 답을 남기고 다음 복습일을 정한다
 * 답을 먼저 저장하므로 중간에 실패해도 다시 누르면 같은 날 기록에 이어 저장된다.
 * @param {Object} card
 * @param {{ answer: string, result: 'good'|'fuzzy'|'forgot' }} input
 * @returns {Promise<{ step: number, dueDate: string }>}
 */
export async function saveReview(card, { answer, result }) {
  const userId = await requireUserId()
  const today = getLocalDateString()
  const { error: reviewError } = await supabase.from('study_reviews').upsert(
    {
      user_id: userId,
      card_id: card.id,
      reviewed_on: today,
      prompt_type: getPromptType(card.step, card.reviews),
      answer: answer.trim(),
      result,
    },
    { onConflict: 'card_id,reviewed_on' },
  )
  if (reviewError) throw reviewError

  const next = getNextReview(card.step, result, today)
  const { error } = await supabase
    .from('study_cards')
    .update({ step: next.step, due_date: next.dueDate })
    .eq('id', card.id)
    .eq('user_id', userId)
  if (error) throw error
  return next
}

/**
 * 오늘의 복습을 오늘 할 일로 등록한다
 * 이미 오늘 할 일에 있으면 그대로 두고, 전에 못 끝내 백로그로 간 것이 있으면 다시 가져온다.
 * @returns {Promise<'added'|'exists'|'empty'>} empty: 오늘 복습할 질문이 없음
 */
export async function addReviewToTodayTasks() {
  const { cards } = await getTodayReviews()
  if (cards.length === 0) return 'empty'

  const isReviewTask = (task) => task.title === REVIEW_TASK_TITLE
  const [todayTasks, backlogTasks] = await Promise.all([getTodayTasks(), getBacklogTasks()])
  if (todayTasks.some(isReviewTask)) return 'exists'

  const postponed = backlogTasks.find(isReviewTask)
  if (postponed) {
    await moveToToday(postponed.id)
    return 'added'
  }
  const hasStudyCategory = (await getCategories()).some((c) => c.name === '공부')
  await createTask(REVIEW_TASK_TITLE, hasStudyCategory ? '공부' : await getDefaultCategory(), true)
  window.dispatchEvent(new CustomEvent('refreshTodayTasks'))
  return 'added'
}

// ===== 질문 추가·수정·삭제 =====

async function insertCards(userId, logId, questions) {
  const dueDate = shiftDateKey(getLocalDateString(), REVIEW_INTERVALS[0])
  const { error } = await supabase
    .from('study_cards')
    .insert(questions.map((question) => ({ user_id: userId, log_id: logId, question, due_date: dueDate })))
  if (error) throw error
}

export async function addStudyCard(logId, question) {
  await insertCards(await requireUserId(), logId, [question.trim()])
}

/** @param {{ question?: string, isPaused?: boolean }} patch */
export async function updateStudyCard(id, patch) {
  const userId = await requireUserId()
  const row = {}
  if (patch.question !== undefined) row.question = patch.question.trim()
  if (patch.isPaused !== undefined) row.is_paused = patch.isPaused
  const { error } = await supabase.from('study_cards').update(row).eq('id', id).eq('user_id', userId)
  if (error) throw error
}

export async function deleteStudyCard(id) {
  const userId = await requireUserId()
  const { error } = await supabase.from('study_cards').delete().eq('id', id).eq('user_id', userId)
  if (error) throw error
}

// ===== AI 질문 만들기 =====

/**
 * 기록 하나의 복습 질문을 AI로 만들어 저장
 * @param {{ id: string, title: string, summary: string }} log
 */
export async function generateStudyCards(log) {
  const userId = await requireUserId()
  const parsed = await requestAiJson(QUESTION_SYSTEM_PROMPT, `# ${log.title}\n\n${log.summary}`, 600)
  const questions = (Array.isArray(parsed.questions) ? parsed.questions : [])
    .filter((q) => typeof q === 'string' && q.trim())
    .map((q) => q.trim().slice(0, MAX_QUESTION_LENGTH))
    .slice(0, MAX_QUESTIONS)
  if (questions.length === 0) throw new Error('복습 질문을 만들지 못했어요. 다시 시도해 주세요.')
  await insertCards(userId, log.id, questions)
}

/** 아직 아무도 맡지 않은 기록이면 표시하고 true (여러 화면·기기에서 동시에 만들지 않게) */
async function claimPreparation(userId, logId) {
  const { data, error } = await supabase
    .from('work_logs')
    .update({ review_prepared_at: new Date().toISOString() })
    .eq('id', logId)
    .eq('user_id', userId)
    .is('review_prepared_at', null)
    .select('id')
  if (error) throw error
  return data.length > 0
}

/**
 * 최근 공부 기록(Claude 로 남긴 것 포함) 중 질문이 없는 것의 질문을 자동으로 만든다
 * @returns {Promise<number>} 질문을 만든 기록 수
 */
export async function prepareRecentStudyCards() {
  const userId = await requireUserId()
  const since = new Date()
  since.setDate(since.getDate() - AUTO_PREPARE_DAYS)
  const { data, error } = await supabase
    .from('work_logs')
    .select('id, title, summary, study_cards(id)')
    .eq('user_id', userId)
    .eq('kind', 'study')
    .is('review_prepared_at', null)
    .gte('created_at', since.toISOString())
    .order('created_at', { ascending: false })
    .limit(AUTO_PREPARE_LIMIT)
  if (error) throw error

  let prepared = 0
  for (const log of data || []) {
    if (!(await claimPreparation(userId, log.id))) continue
    // 질문을 직접 넣어 둔 기록은 그대로 둔다
    if (log.study_cards.length > 0) continue
    try {
      await generateStudyCards(log)
      prepared++
    } catch (e) {
      // 다음에 화면을 열 때 다시 만들도록 표시를 되돌린다
      await supabase.from('work_logs').update({ review_prepared_at: null }).eq('id', log.id).eq('user_id', userId)
      throw e
    }
  }
  return prepared
}
