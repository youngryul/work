/**
 * '이번 주 한 가지' 계산 유틸 (한 주 = 월요일 ~ 일요일, 로컬 날짜 기준)
 */

/** 행동·목표 최대 글자 수 (DB CHECK와 같은 값) */
export const WEEKLY_FOCUS_MAX_LENGTH = 100

/**
 * 그 날짜가 속한 주의 월요일 'YYYY-MM-DD'
 * @param {Date} [date]
 * @param {number} [weekOffset] - -1이면 지난주, -2면 지지난주
 * @returns {string}
 */
export function getWeekStartKey(date = new Date(), weekOffset = 0) {
  const daysFromMonday = (date.getDay() + 6) % 7 // 월=0 … 일=6
  const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate() - daysFromMonday + weekOffset * 7)
  const month = String(monday.getMonth() + 1).padStart(2, '0')
  const day = String(monday.getDate()).padStart(2, '0')
  return `${monday.getFullYear()}-${month}-${day}`
}

/**
 * 최근 3주 기록 → 카드에 필요한 상태
 * @param {Array<{ weekStart: string, isCompleted: boolean }>} items
 * @param {Date} [date]
 * @returns {{ weekStart: string, current: Object | null, last: Object | null, missedTwice: boolean }}
 */
export function buildWeeklyFocusBoard(items, date = new Date()) {
  const find = (offset) => items.find((item) => item.weekStart === getWeekStartKey(date, offset)) || null
  const last = find(-1)
  const beforeLast = find(-2)
  return {
    weekStart: getWeekStartKey(date),
    current: find(0),
    last,
    // 2주 연속 못 했으면 행동을 더 작게 줄이도록 권한다
    missedTwice: Boolean(last && beforeLast && !last.isCompleted && !beforeLast.isCompleted),
  }
}
