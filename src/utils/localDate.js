/**
 * 로컬 시간 기준 날짜 YYYY-MM-DD (기본값: 오늘)
 * toISOString()은 UTC 날짜라 한국 시간 오전 9시 전에는 어제가 되므로 이 함수를 쓴다.
 * @param {Date} [date]
 * @returns {string}
 */
export function getLocalDateString(date = new Date()) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}
