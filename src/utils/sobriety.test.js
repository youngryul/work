// 실행: node --test src/utils/sobriety.test.js
process.env.TZ = 'Asia/Seoul'

import test from 'node:test'
import assert from 'node:assert/strict'
import { buildMonthDateKeys, countSobrietyMonth, getSobrietyStreak, shiftDateKey } from './sobriety.js'

const sober = (...dates) => dates.map((date) => ({ date, status: 'sober' }))
const drank = (date) => ({ date, status: 'drank' })

test('기록이 없으면 연속은 0이다', () => {
  assert.deepEqual(getSobrietyStreak([], '2026-12-29'), { current: 0, best: 0 })
})

test('달과 해가 바뀌어도 연속이 이어진다', () => {
  const records = sober('2027-01-02', '2026-12-31', '2027-01-01', '2026-12-30')
  assert.deepEqual(getSobrietyStreak(records, '2027-01-02'), { current: 4, best: 4 })
})

test('오늘 기록 전이면 어제까지의 연속을 센다', () => {
  assert.equal(getSobrietyStreak(sober('2026-12-27', '2026-12-28'), '2026-12-29').current, 2)
  assert.equal(getSobrietyStreak(sober('2026-12-26', '2026-12-27'), '2026-12-29').current, 0)
})

test('오늘 마셨으면 현재 연속은 0이고 최장은 남는다', () => {
  const records = [...sober('2026-12-27', '2026-12-28'), drank('2026-12-29')]
  assert.deepEqual(getSobrietyStreak(records, '2026-12-29'), { current: 0, best: 2 })
})

test('마신 날과 기록 없는 날에서 끊긴다', () => {
  const records = [
    ...sober('2026-12-20', '2026-12-21', '2026-12-22', '2026-12-24', '2026-12-25', '2026-12-27'),
    drank('2026-12-23'),
  ]
  assert.deepEqual(getSobrietyStreak(records, '2026-12-27'), { current: 1, best: 3 })
})

test('날짜 이동과 월 달력 칸이 맞다', () => {
  assert.equal(shiftDateKey('2028-02-28', 1), '2028-02-29')
  assert.equal(shiftDateKey('2027-01-01', -1), '2026-12-31')
  const cells = buildMonthDateKeys(2026, 12) // 12월 1일은 화요일
  assert.deepEqual(cells.slice(0, 3), [null, null, '2026-12-01'])
  assert.equal(cells.at(-1), '2026-12-31')
})

test('보고 있는 달의 기록만 센다', () => {
  const records = [...sober('2026-11-30', '2026-12-01', '2026-12-02'), drank('2026-12-03')]
  assert.deepEqual(countSobrietyMonth(records, 2026, 12), { sober: 2, drank: 1 })
})
