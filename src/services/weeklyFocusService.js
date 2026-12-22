/**
 * '이번 주 한 가지' 서비스 (weekly_focus 테이블, 한 주에 한 줄)
 */
import { supabase } from '../config/supabase.js'
import { getCurrentUserId } from '../utils/authHelper.js'
import { buildWeeklyFocusBoard, getWeekStartKey } from '../utils/weeklyFocus.js'

const TABLE = 'weekly_focus'
const COLUMNS = 'id, week_start, action_text, goal_text, is_completed'

/** 오늘 화면 카드와 주간 리뷰 카드가 서로 갱신되도록 알리는 이벤트 */
export const WEEKLY_FOCUS_CHANGED_EVENT = 'weeklyFocusChanged'

function parseWeeklyFocus(row) {
  return {
    id: row.id,
    weekStart: row.week_start,
    actionText: row.action_text,
    goalText: row.goal_text || '',
    isCompleted: row.is_completed,
  }
}

function notifyChanged() {
  window.dispatchEvent(new Event(WEEKLY_FOCUS_CHANGED_EVENT))
}

/**
 * 이번 주·지난주·지지난주 기록 조회
 * @param {Date} [date]
 * @returns {Promise<ReturnType<typeof buildWeeklyFocusBoard> | null>} 로그인 전이면 null
 */
export async function getWeeklyFocusBoard(date = new Date()) {
  const userId = await getCurrentUserId()
  if (!userId) return null

  const { data, error } = await supabase
    .from(TABLE)
    .select(COLUMNS)
    .eq('user_id', userId)
    .gte('week_start', getWeekStartKey(date, -2))
    .lte('week_start', getWeekStartKey(date))

  if (error) throw error
  return buildWeeklyFocusBoard((data || []).map(parseWeeklyFocus), date)
}

/** 전체 주간 기록 (최근 주 먼저) */
export async function getWeeklyFocusHistory() {
  const userId = await getCurrentUserId()
  if (!userId) return []

  const { data, error } = await supabase
    .from(TABLE)
    .select(COLUMNS)
    .eq('user_id', userId)
    .order('week_start', { ascending: false })

  if (error) throw error
  return (data || []).map(parseWeeklyFocus)
}

/** 목표 이름이 바뀌면 그 목표로 적은 기록도 맞춘다 */
export async function renameWeeklyFocusGoal(previousTitle, nextTitle) {
  const userId = await getCurrentUserId()
  if (!userId) throw new Error('로그인이 필요합니다.')

  const { error } = await supabase
    .from(TABLE)
    .update({ goal_text: nextTitle })
    .eq('user_id', userId)
    .eq('goal_text', previousTitle)

  if (error) throw error
  notifyChanged()
}

/**
 * 한 주의 행동 저장 (이미 있으면 내용만 바꾸고 완료 여부는 유지)
 * @param {{ weekStart: string, actionText: string, goalText?: string }} focus
 */
export async function saveWeeklyFocus({ weekStart, actionText, goalText = '' }) {
  const userId = await getCurrentUserId()
  if (!userId) throw new Error('로그인이 필요합니다.')

  const { error } = await supabase.from(TABLE).upsert(
    {
      user_id: userId,
      week_start: weekStart,
      action_text: actionText.trim(),
      goal_text: goalText.trim() || null,
    },
    { onConflict: 'user_id,week_start' },
  )

  if (error) throw error
  notifyChanged()
}

/**
 * 완료 여부 변경
 * @param {string} id
 * @param {boolean} isCompleted
 */
export async function setWeeklyFocusCompleted(id, isCompleted) {
  const userId = await getCurrentUserId()
  if (!userId) throw new Error('로그인이 필요합니다.')

  const { error } = await supabase
    .from(TABLE)
    .update({ is_completed: isCompleted, completed_at: isCompleted ? new Date().toISOString() : null })
    .eq('id', id)
    .eq('user_id', userId)

  if (error) throw error
  notifyChanged()
}
