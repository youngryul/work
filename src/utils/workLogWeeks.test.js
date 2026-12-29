// 실행: node --test src/utils/workLogWeeks.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import { groupLogsByWeek } from './workLogWeeks.js'

// 2026-12-28(월) ~ 2027-01-03(일) 이 달을 걸친 주
const WEEK_STARTS = ['2026-12-28', '2026-12-21']
const range = (type, key) =>
  type === 'monthly' ? { start: `${key.slice(0, 7)}-01`, end: '' } : { start: WEEK_STARTS.find((s) => s <= key), end: '' }

test('달을 걸친 주는 최근 달에 한 번만 나온다', () => {
  const logs = [
    { logDate: '2027-01-02', project: 'A' },
    { logDate: '2026-12-30', project: 'B' },
    { logDate: '2026-12-30', project: 'A' },
    { logDate: '2026-12-22', project: null },
  ]
  const months = groupLogsByWeek(logs, range)
  assert.deepEqual(
    months.map((m) => [m.start, m.count, m.weeks.map((w) => [w.start, w.count, w.projects])]),
    [
      ['2027-01-01', 1, [['2026-12-28', 3, ['A', 'B']]]],
      ['2026-12-01', 3, [['2026-12-21', 1, []]]],
    ],
  )
  assert.deepEqual(months[0].weeks[0].days.map((d) => [d.date, d.logs.length]), [['2027-01-02', 1], ['2026-12-30', 2]])
})

test('기록이 없으면 빈 목록이다', () => {
  assert.deepEqual(groupLogsByWeek([], range), [])
})
