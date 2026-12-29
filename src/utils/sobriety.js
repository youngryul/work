/**
 * 금주 체크 계산 유틸
 */
import { getLocalDateString } from './localDate.js'

/** 하루 상태. 기록이 없는 날은 줄 자체가 없다 */
export const SOBRIETY_STATUS = {
  SOBER: 'sober',
  DRANK: 'drank',
}

/**
 * 'YYYY-MM-DD'에서 며칠 옮긴 날짜
 * @param {string} dateKey
 * @param {number} days
 * @returns {string}
 */
export function shiftDateKey(dateKey, days) {
  const [year, month, day] = dateKey.split('-').map(Number)
  return getLocalDateString(new Date(year, month - 1, day + days))
}

/**
 * 한 달 달력 칸 (앞쪽 빈 칸은 null)
 * @param {number} year
 * @param {number} month - 1~12
 * @returns {Array<string | null>} 날짜 키 목록
 */
export function buildMonthDateKeys(year, month) {
  const leadingBlanks = new Date(year, month - 1, 1).getDay()
  const totalDays = new Date(year, month, 0).getDate()
  return [
    ...Array(leadingBlanks).fill(null),
    ...Array.from({ length: totalDays }, (_, index) => getLocalDateString(new Date(year, month - 1, index + 1))),
  ]
}

/**
 * 연속 금주 일수. 마신 날이나 기록 없는 날에서 끊기고, 달이 바뀌어도 이어진다.
 * 오늘 기록이 아직 없으면 어제까지의 연속을 센다.
 * @param {Array<{ date: string, status: string }>} records
 * @param {string} todayKey
 * @returns {{ current: number, best: number }}
 */
export function getSobrietyStreak(records, todayKey) {
  const recorded = new Set(records.map((record) => record.date))
  const soberDates = records
    .filter((record) => record.status === SOBRIETY_STATUS.SOBER && record.date <= todayKey)
    .map((record) => record.date)
    .sort()

  let best = 0
  let run = 0
  let previous = null
  for (const date of soberDates) {
    run = previous && shiftDateKey(previous, 1) === date ? run + 1 : 1
    best = Math.max(best, run)
    previous = date
  }

  // 마지막 연속 구간이 오늘(미기록이면 어제)까지 닿아 있어야 진행 중이다
  const lastExpected = recorded.has(todayKey) ? todayKey : shiftDateKey(todayKey, -1)
  return { current: previous === lastExpected ? run : 0, best }
}

/**
 * 한 달의 안 마신 날·마신 날 수
 * @param {Array<{ date: string, status: string }>} records
 * @param {number} year
 * @param {number} month - 1~12
 * @returns {{ sober: number, drank: number }}
 */
export function countSobrietyMonth(records, year, month) {
  const prefix = `${year}-${String(month).padStart(2, '0')}-`
  const inMonth = records.filter((record) => record.date.startsWith(prefix))
  const sober = inMonth.filter((record) => record.status === SOBRIETY_STATUS.SOBER).length
  return { sober, drank: inMonth.length - sober }
}
