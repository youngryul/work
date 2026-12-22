/**
 * 목표 계획·'이번 주 한 가지' 통계 계산 유틸
 */
import { WEEKLY_FOCUS_MAX_LENGTH, getWeekStartKey } from './weeklyFocus.js'

export const GOAL_PLAN_KIND = {
  PRINCIPLE: 'principle',
  FOCUS: 'focus',
  GOAL: 'goal',
  AVOID: 'avoid',
}

export const GOAL_PLAN_KIND_LABEL = {
  [GOAL_PLAN_KIND.PRINCIPLE]: '올해의 기준',
  [GOAL_PLAN_KIND.FOCUS]: '집중 목표',
  [GOAL_PLAN_KIND.GOAL]: '함께 챙길 목표',
  [GOAL_PLAN_KIND.AVOID]: '안 할 것',
}

export const WEEK_STATUS = {
  DONE: 'done',
  MISSED: 'missed',
  PENDING: 'pending', // 이번 주: 아직 끝나지 않음
  EMPTY: 'empty',
}

/** 목표를 적지 않은 주를 묶는 이름 */
export const NO_GOAL_LABEL = '목표 없이 정한 행동'

/**
 * @param {Date} [date]
 * @returns {{ year: number, quarter: number }}
 */
export function getQuarter(date = new Date()) {
  return { year: date.getFullYear(), quarter: Math.floor(date.getMonth() / 3) + 1 }
}

/** 기간 이름 (분기가 없으면 한 해 내내) */
export function formatPeriod({ year, quarter }) {
  return quarter ? `${year}년 ${quarter}분기` : `${year}년 내내`
}

/** 줄바꿈으로 적은 행동 → 목록 (행동 칸 글자 수에 맞춤) */
export function parseWeeklyActions(text) {
  return (text || '')
    .split('\n')
    .map((line) => line.trim().slice(0, WEEKLY_FOCUS_MAX_LENGTH))
    .filter(Boolean)
}

/**
 * '이번 주 한 가지'에서 고를 목표: 이번 분기 → 없으면 다음 분기 (집중 목표 먼저)
 * @param {Array} plans
 * @param {Date} [date]
 */
export function pickGuidePlans(plans, date = new Date()) {
  const now = getQuarter(date)
  const next = now.quarter === 4 ? { year: now.year + 1, quarter: 1 } : { year: now.year, quarter: now.quarter + 1 }
  const active = plans.filter(
    (plan) => !plan.isDone && (plan.kind === GOAL_PLAN_KIND.FOCUS || plan.kind === GOAL_PLAN_KIND.GOAL),
  )
  const inPeriod = (period) =>
    active
      .filter((plan) => plan.year === period.year && (!plan.quarter || plan.quarter === period.quarter))
      .sort((a, b) => (b.kind === GOAL_PLAN_KIND.FOCUS) - (a.kind === GOAL_PLAN_KIND.FOCUS))
  const current = inPeriod(now)
  return current.length > 0 ? current : inPeriod(next)
}

/** 한 주 기록의 상태 (이번 주 미완료는 실패가 아니라 진행 중) */
export function getWeekStatus(item, date = new Date()) {
  if (!item) return WEEK_STATUS.EMPTY
  if (item.isCompleted) return WEEK_STATUS.DONE
  return item.weekStart >= getWeekStartKey(date) ? WEEK_STATUS.PENDING : WEEK_STATUS.MISSED
}

/**
 * 주간 기록 통계
 * - 달성률은 끝난 주(해냄·못 함)만 계산하고, 기록 없는 주는 연속 기록을 끊는다
 * @param {Array<{ weekStart: string, goalText: string, isCompleted: boolean }>} items
 * @param {Date} [date]
 * @param {number} [recentCount] - 최근 몇 주를 칸으로 보여줄지
 */
export function buildWeeklyFocusStats(items, date = new Date(), recentCount = 12) {
  const byWeek = new Map(items.map((item) => [item.weekStart, item]))
  const statusAt = (offset) => getWeekStatus(byWeek.get(getWeekStartKey(date, offset)), date)

  const recentWeeks = Array.from({ length: recentCount }, (_, index) => {
    const offset = index - recentCount + 1
    const weekStart = getWeekStartKey(date, offset)
    return { weekStart, status: statusAt(offset), actionText: byWeek.get(weekStart)?.actionText || '' }
  })

  // 이번 주를 아직 못 했으면 지난주부터 이어 센다
  let currentStreak = 0
  for (let offset = statusAt(0) === WEEK_STATUS.DONE ? 0 : -1; statusAt(offset) === WEEK_STATUS.DONE; offset -= 1) {
    currentStreak += 1
  }

  const count = (list) => {
    const done = list.filter((item) => item.isCompleted).length
    const missed = list.filter((item) => getWeekStatus(item, date) === WEEK_STATUS.MISSED).length
    const finished = done + missed
    return { done, finished, rate: finished > 0 ? Math.round((done / finished) * 100) : null }
  }

  const groups = new Map()
  for (const item of items) {
    const title = item.goalText || NO_GOAL_LABEL
    groups.set(title, [...(groups.get(title) || []), item])
  }
  const byGoal = [...groups]
    .map(([title, list]) => ({ title, ...count(list) }))
    .sort((a, b) => b.done - a.done || b.finished - a.finished)

  return { ...count(items), currentStreak, recentWeeks, byGoal }
}
