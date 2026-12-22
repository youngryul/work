/**
 * 습관 트래커 진행률 계산 유틸
 */
import { getDaysInMonth } from '../constants/habitTracker.js'

/**
 * 해당 월에서 오늘까지 지난 날 수 (지난달이면 전체, 미래 달이면 0)
 * @param {number} year
 * @param {number} month - 1~12
 * @param {Date} [today]
 * @returns {number}
 */
export function getElapsedDays(year, month, today = new Date()) {
  const totalDays = getDaysInMonth(year, month)
  const ty = today.getFullYear()
  const tm = today.getMonth() + 1
  if (year < ty || (year === ty && month < tm)) return totalDays
  if (year > ty || (year === ty && month > tm)) return 0
  return Math.min(today.getDate(), totalDays)
}

/**
 * 체크된 날짜 집합 (1~31)
 * @param {Array<{day:number,isCompleted:boolean}>} days
 * @returns {Set<number>}
 */
function getCheckedDaySet(days = []) {
  return new Set(days.filter((d) => d.isCompleted).map((d) => d.day))
}

/**
 * 연속 달성 스트릭 (해당 월 안에서만 계산)
 * - current: 오늘(또는 아직 오늘 체크 전이면 어제)부터 거꾸로 이어진 연속 일수
 * - best: 이번 달 최장 연속 일수
 * @param {Array} days - tracker.days
 * @param {number} year
 * @param {number} month
 * @param {Date} [today]
 * @returns {{ current: number, best: number }}
 */
export function getHabitStreak(days, year, month, today = new Date()) {
  const checked = getCheckedDaySet(days)
  const elapsed = getElapsedDays(year, month, today)

  let best = 0
  let run = 0
  for (let day = 1; day <= elapsed; day += 1) {
    run = checked.has(day) ? run + 1 : 0
    best = Math.max(best, run)
  }

  // 오늘 아직 체크 안 했으면 어제까지의 연속도 '진행 중'으로 인정
  let cursor = checked.has(elapsed) ? elapsed : elapsed - 1
  let current = 0
  while (cursor >= 1 && checked.has(cursor)) {
    current += 1
    cursor -= 1
  }

  return { current, best }
}

/**
 * 습관 진행 상황
 * - checkedDays: 오늘까지 체크한 날 수
 * - elapsedDays: 오늘까지 지난 날 수 (= 매일 하면 기대되는 체크 수)
 * - paceRate: 오늘까지 기준 실천율 (체크 / 지난 날)
 * - monthRate: 한 달 전체 기준 달성률 (체크 / 말일)
 * @param {Object} tracker - { days }
 * @param {number} year
 * @param {number} month
 * @param {Date} [today]
 */
export function getHabitProgress(tracker, year, month, today = new Date()) {
  const totalDays = getDaysInMonth(year, month)
  const elapsedDays = getElapsedDays(year, month, today)
  const checked = getCheckedDaySet(tracker?.days)
  const checkedDays = [...checked].filter((day) => day <= elapsedDays).length

  return {
    totalDays,
    elapsedDays,
    checkedDays,
    paceRate: elapsedDays > 0 ? Math.round((checkedDays / elapsedDays) * 100) : 0,
    monthRate: totalDays > 0 ? Math.round((checkedDays / totalDays) * 100) : 0,
  }
}

/**
 * 페이스 상태 라벨 (실천율 기준)
 * @param {number} paceRate - 0~100
 * @returns {{ label: string, tone: 'good'|'ok'|'low' }}
 */
export function getPaceStatus(paceRate) {
  if (paceRate >= 80) return { label: '순항 중', tone: 'good' }
  if (paceRate >= 50) return { label: '조금만 더', tone: 'ok' }
  return { label: '다시 시동 걸기', tone: 'low' }
}
