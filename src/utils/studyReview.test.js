// 실행: node --test src/utils/studyReview.test.js
process.env.TZ = 'Asia/Seoul'

import test from 'node:test'
import assert from 'node:assert/strict'
import { getNextReview, getPromptType } from './studyReview.js'

test('계속 기억하면 3·7·16·35일로 늘고 35일에서 반복한다', () => {
  let step = 0
  const dates = []
  for (let i = 0; i < 5; i++) {
    const next = getNextReview(step, 'good', '2026-12-29')
    step = next.step
    dates.push(next.dueDate)
  }
  assert.deepEqual(dates, ['2027-01-01', '2027-01-05', '2027-01-14', '2027-02-02', '2027-02-02'])
})

test('가물가물이면 같은 간격, 잊었으면 1일로 돌아간다', () => {
  assert.deepEqual(getNextReview(2, 'fuzzy', '2026-12-29'), { step: 2, dueDate: '2027-01-05' })
  assert.deepEqual(getNextReview(4, 'forgot', '2026-12-31'), { step: 0, dueDate: '2027-01-01' })
})

test('7일 차부터 생각을 넓히는 질문이 돌아가며 나온다', () => {
  const past = (...types) => types.map((promptType) => ({ promptType }))
  assert.equal(getPromptType(1, past('recall')), 'recall')
  assert.equal(getPromptType(2, past('recall', 'recall')), 'improve')
  assert.equal(getPromptType(3, past('recall', 'improve')), 'apply')
  assert.equal(getPromptType(4, past('improve', 'apply')), 'limit')
  assert.equal(getPromptType(4, past('improve', 'apply', 'limit')), 'improve')
})
