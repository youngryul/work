/**
 * 기록을 월 → 주로 묶는다 (최신순)
 * 달을 걸친 주는 나누지 않고, 그 주의 가장 최근 기록이 있는 달에 한 번만 둔다.
 * @param {Array<{ logDate: string }>} logs - 최신 날짜순
 * @param {(periodType: 'weekly'|'monthly', dateKey: string) => { start: string, end: string }} getPeriodRange
 */
export function groupLogsByWeek(logs, getPeriodRange) {
  const months = []
  let week = null
  for (const log of logs) {
    const monthRange = getPeriodRange('monthly', log.logDate)
    let month = months[months.length - 1]
    if (month?.start !== monthRange.start) {
      month = { ...monthRange, weeks: [], count: 0 }
      months.push(month)
    }
    month.count++

    const weekRange = getPeriodRange('weekly', log.logDate)
    if (week?.start !== weekRange.start) {
      week = { ...weekRange, days: [], count: 0, projects: [] }
      month.weeks.push(week)
    }
    week.count++
    if (log.project && !week.projects.includes(log.project)) week.projects.push(log.project)

    let day = week.days[week.days.length - 1]
    if (day?.date !== log.logDate) {
      day = { date: log.logDate, logs: [] }
      week.days.push(day)
    }
    day.logs.push(log)
  }
  return months
}
