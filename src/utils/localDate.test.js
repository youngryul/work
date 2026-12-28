// 실행: node --test src/utils/localDate.test.js
process.env.TZ = 'Asia/Seoul'

import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { getLocalDateString } from './localDate.js'

test('한국 시간 오전 8시 30분에도 오늘 날짜가 나온다', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-01T08:30:00+09:00') })
  assert.equal(new Date().toISOString().slice(0, 10), '2026-02-28') // 예전 방식은 어제
  assert.equal(getLocalDateString(), '2026-03-01')
})

test('자정과 오전 9시 전후에도 날짜가 맞다', () => {
  assert.equal(getLocalDateString(new Date('2026-12-31T23:59:59+09:00')), '2026-12-31')
  assert.equal(getLocalDateString(new Date('2027-01-01T00:00:00+09:00')), '2027-01-01')
  assert.equal(getLocalDateString(new Date('2027-01-01T09:00:00+09:00')), '2027-01-01')
})

test('src 에 오늘 날짜를 UTC로 구하는 코드가 없다', () => {
  const srcDir = fileURLToPath(new URL('..', import.meta.url))
  const utcToday = /new Date\(\)\.toISOString\(\)\.(split\('T'\)|slice\(0, 10\))/
  const offenders = readdirSync(srcDir, { recursive: true })
    .filter((file) => /\.jsx?$/.test(file) && !/\.test\.js$/.test(file))
    .filter((file) => utcToday.test(readFileSync(join(srcDir, file), 'utf8')))
  assert.deepEqual(offenders, [])
})
