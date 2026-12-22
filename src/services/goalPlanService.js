/**
 * 목표 계획 서비스 (goal_plans 테이블)
 */
import { supabase } from '../config/supabase.js'
import { getCurrentUserId } from '../utils/authHelper.js'
import { renameWeeklyFocusGoal } from './weeklyFocusService.js'

const TABLE = 'goal_plans'
const COLUMNS = 'id, kind, year, quarter, title, weekly_actions, note, is_done'

/** 목표 화면과 '이번 주 한 가지' 카드가 함께 갱신되도록 알리는 이벤트 */
export const GOAL_PLANS_CHANGED_EVENT = 'goalPlansChanged'

function parseGoalPlan(row) {
  return {
    id: row.id,
    kind: row.kind,
    year: row.year,
    quarter: row.quarter,
    title: row.title,
    weeklyActions: row.weekly_actions,
    note: row.note,
    isDone: row.is_done,
  }
}

function notifyChanged() {
  window.dispatchEvent(new Event(GOAL_PLANS_CHANGED_EVENT))
}

async function requireUserId() {
  const userId = await getCurrentUserId()
  if (!userId) throw new Error('로그인이 필요합니다.')
  return userId
}

/** @returns {Promise<Array>} 기간순 계획 목록 */
export async function getGoalPlans() {
  const userId = await getCurrentUserId()
  if (!userId) return []

  const { data, error } = await supabase
    .from(TABLE)
    .select(COLUMNS)
    .eq('user_id', userId)
    .order('year')
    .order('quarter', { nullsFirst: true })
    .order('created_at')

  if (error) throw error
  return (data || []).map(parseGoalPlan)
}

/**
 * 계획 추가 또는 수정 (previous가 있으면 수정)
 * 제목을 바꾸면 그 목표로 적은 주간 기록도 같은 이름으로 맞춰 통계가 갈라지지 않게 한다.
 * @param {Object} plan
 * @param {Object | null} [previous]
 */
export async function saveGoalPlan(plan, previous = null) {
  const userId = await requireUserId()
  const values = {
    kind: plan.kind,
    year: plan.year,
    quarter: plan.quarter || null,
    title: plan.title.trim(),
    weekly_actions: plan.weeklyActions.trim(),
    note: plan.note.trim(),
  }

  const { error } = previous
    ? await supabase.from(TABLE).update(values).eq('id', previous.id).eq('user_id', userId)
    : await supabase.from(TABLE).insert({ ...values, user_id: userId })
  if (error) throw error

  if (previous && previous.title !== values.title) await renameWeeklyFocusGoal(previous.title, values.title)
  notifyChanged()
}

/** 목표 달성 여부 변경 */
export async function setGoalPlanDone(id, isDone) {
  const userId = await requireUserId()
  const { error } = await supabase.from(TABLE).update({ is_done: isDone }).eq('id', id).eq('user_id', userId)
  if (error) throw error
  notifyChanged()
}

/** 계획 삭제 (이미 적은 주간 기록은 남는다) */
export async function deleteGoalPlan(id) {
  const userId = await requireUserId()
  const { error } = await supabase.from(TABLE).delete().eq('id', id).eq('user_id', userId)
  if (error) throw error
  notifyChanged()
}
