// 실행: node --test src/constants/roleMenuPermissions.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import { isMenuEnabled, toggleMenuWithChildren } from './roleMenuPermissions.js'

const GAMES = ['games', 'nonogram', 'sudoku']
const sorted = (set) => [...set].sort()

test('상위 메뉴를 끄면 하위도 꺼지고, 켜면 하위도 켜진다', () => {
  const on = new Set(['today', ...GAMES])
  const off = toggleMenuWithChildren('games', on)
  assert.deepEqual(sorted(off), ['today'])
  assert.deepEqual(sorted(toggleMenuWithChildren('games', off)), sorted(on))
  assert.equal(on.size, 4) // 원본은 바꾸지 않는다
})

test('하위 메뉴를 바꾸면 상위 메뉴가 따라간다', () => {
  const one = toggleMenuWithChildren('sudoku', new Set(GAMES))
  assert.deepEqual(sorted(one), ['games', 'nonogram'])
  const none = toggleMenuWithChildren('nonogram', one)
  assert.deepEqual(sorted(none), [])
  assert.deepEqual(sorted(toggleMenuWithChildren('sudoku', none)), ['games', 'sudoku'])
})

test('어긋나게 저장된 권한도 실제 표시대로 보고 바꾼다', () => {
  assert.equal(isMenuEnabled('games', new Set(['games'])), false)
  assert.equal(isMenuEnabled('games', new Set(['sudoku'])), true)
  assert.deepEqual(sorted(toggleMenuWithChildren('games', new Set(['games']))), GAMES)
  assert.deepEqual(sorted(toggleMenuWithChildren('games', new Set(['sudoku']))), [])
})

test('하위가 없는 메뉴는 자기만 바뀐다', () => {
  assert.deepEqual(sorted(toggleMenuWithChildren('food-calorie', new Set(['today']))), ['food-calorie', 'today'])
})
