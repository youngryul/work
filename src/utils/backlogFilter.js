/** 카테고리 목록에 없는(삭제된) 카테고리에 쓰는 이모지 */
export const FALLBACK_CATEGORY_EMOJI = '📝'

/** 메모에서 찾은 부분 앞뒤로 보여 줄 글자 수 */
const MEMO_SNIPPET_PADDING = 20

/**
 * 비교용 검색어 (앞뒤 공백 제거, 소문자)
 * @param {string} text
 * @returns {string}
 */
export function normalizeKeyword(text) {
  return (text ?? '').trim().toLowerCase()
}

/**
 * 제목이나 메모에 검색어가 있는지 확인
 * @param {{ title?: string, memo?: string | null }} task
 * @param {string} keyword - normalizeKeyword 결과
 * @returns {boolean}
 */
export function matchesKeyword(task, keyword) {
  if (!keyword) return true
  return [task.title, task.memo].some((text) => (text ?? '').toLowerCase().includes(keyword))
}

/**
 * 검색어와 카테고리로 거르기
 * @param {Array<Object>} tasks
 * @param {{ keyword?: string, category?: string | null, keptIds?: Set<string> }} filter
 *   keptIds - 거르는 중에 고치거나 추가해서 조건과 무관하게 남겨 둘 할 일
 * @returns {Array<Object>}
 */
export function filterBacklogTasks(tasks, { keyword = '', category = null, keptIds = new Set() }) {
  return tasks.filter(
    (task) =>
      keptIds.has(task.id) ||
      ((!category || task.category === category) && matchesKeyword(task, keyword)),
  )
}

/**
 * 카테고리별로 묶기 (기본 카테고리 → 카테고리 목록 순 → 목록에 없는 카테고리, 묶음 안은 오래된 순)
 * @param {Array<Object>} tasks
 * @param {Array<{ name: string, emoji: string }>} categories
 * @param {string} defaultCategory
 * @returns {Array<{ name: string, emoji: string, tasks: Array<Object> }>} 할 일이 있는 묶음만
 */
export function groupTasksByCategory(tasks, categories, defaultCategory) {
  const tasksByName = new Map()
  for (const task of tasks) {
    if (!tasksByName.has(task.category)) tasksByName.set(task.category, [])
    tasksByName.get(task.category).push(task)
  }

  const emojiByName = new Map(categories.map((c) => [c.name, c.emoji]))
  const names = new Set([defaultCategory, ...emojiByName.keys(), ...tasksByName.keys()])

  return [...names]
    .filter((name) => tasksByName.has(name))
    .map((name) => ({
      name,
      emoji: emojiByName.get(name) ?? FALLBACK_CATEGORY_EMOJI,
      tasks: tasksByName.get(name).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0)),
    }))
}

/**
 * 제목에는 없고 메모에만 검색어가 있을 때 보여 줄 메모 일부
 * @param {{ title?: string, memo?: string | null }} task
 * @param {string} keyword - normalizeKeyword 결과
 * @returns {string | null}
 */
export function getMemoSnippet(task, keyword) {
  if (!keyword || (task.title ?? '').toLowerCase().includes(keyword)) return null
  const memo = (task.memo ?? '').replace(/\s+/g, ' ')
  const index = memo.toLowerCase().indexOf(keyword.replace(/\s+/g, ' '))
  if (index < 0) return null

  const start = Math.max(0, index - MEMO_SNIPPET_PADDING)
  const end = Math.min(memo.length, index + keyword.length + MEMO_SNIPPET_PADDING)
  return `${start > 0 ? '…' : ''}${memo.slice(start, end).trim()}${end < memo.length ? '…' : ''}`
}
