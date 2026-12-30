// 실행: node --test src/utils/backlogFilter.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  filterBacklogTasks,
  getMemoSnippet,
  groupTasksByCategory,
  normalizeKeyword,
} from './backlogFilter.js'

const TASKS = [
  { id: '1', title: 'API 문서 정리', memo: null, category: '회사', createdAt: 3 },
  { id: '2', title: '책 읽기', memo: '3장 api 설계 부분', category: '공부', createdAt: 2 },
  { id: '3', title: '빨래', memo: null, category: '없어진 카테고리', createdAt: 1 },
  { id: '4', title: '회의록', memo: null, category: '회사', createdAt: 1 },
]
const CATEGORIES = [
  { name: '일상', emoji: '🌅' },
  { name: '공부', emoji: '📚' },
  { name: '회사', emoji: '🏢' },
]
const ids = (tasks) => tasks.map((t) => t.id)

test('제목과 메모에서 대소문자 구분 없이 찾는다', () => {
  assert.deepEqual(ids(filterBacklogTasks(TASKS, { keyword: normalizeKeyword(' API ') })), ['1', '2'])
})

test('검색어와 카테고리를 함께 적용한다', () => {
  assert.deepEqual(ids(filterBacklogTasks(TASKS, { keyword: 'api', category: '공부' })), ['2'])
})

test('건드린 할 일은 조건에 맞지 않아도 남긴다', () => {
  const kept = filterBacklogTasks(TASKS, { keyword: 'api', category: '공부', keptIds: new Set(['3']) })
  assert.deepEqual(ids(kept), ['2', '3'])
})

test('기본 카테고리를 앞에, 목록에 없는 카테고리를 뒤에 두고 오래된 순으로 묶는다', () => {
  const groups = groupTasksByCategory(TASKS, CATEGORIES, '회사')
  assert.deepEqual(
    groups.map((g) => [g.name, g.emoji, ids(g.tasks)]),
    [
      ['회사', '🏢', ['4', '1']],
      ['공부', '📚', ['2']],
      ['없어진 카테고리', '📝', ['3']],
    ],
  )
})

test('메모에서만 찾았을 때 메모 일부를 보여 준다', () => {
  assert.equal(getMemoSnippet(TASKS[1], 'api'), '3장 api 설계 부분')
  assert.equal(getMemoSnippet(TASKS[0], 'api'), null)
  const long = { title: '제목', memo: `${'가'.repeat(30)}\n찾기 ${'나'.repeat(30)}` }
  assert.equal(getMemoSnippet(long, '찾기'), `…${'가'.repeat(19)} 찾기 ${'나'.repeat(19)}…`)
})
