import { shiftDateKey } from './sobriety.js'

/** 단계별 복습 간격(일). 마지막 단계는 35일마다 계속 반복한다 */
export const REVIEW_INTERVALS = [1, 3, 7, 16, 35]
/** 하루에 복습할 질문 수 */
export const DAILY_REVIEW_LIMIT = 3
/** 이 단계(7일 차)부터는 떠올리기에 더해 생각을 넓히는 질문을 한다 */
const DEEP_STEP = 2
const DEEP_PROMPT_TYPES = ['improve', 'apply', 'limit']

export const REVIEW_PROMPTS = {
  recall: { label: '떠올리기', text: '원래 기록을 보지 말고, 기억나는 대로 내 말로 써 보세요.' },
  improve: { label: '더 나은 방식', text: '핵심을 떠올려 보고, 지금 다시 한다면 무엇을 다르게 할지 써 보세요.' },
  apply: { label: '써먹기', text: '핵심을 떠올려 보고, 지금 하는 일 어디에 써먹을 수 있을지 써 보세요.' },
  limit: { label: '한계 찾기', text: '핵심을 떠올려 보고, 이 방식이 안 통하는 경우는 언제일지 써 보세요.' },
}

export const REVIEW_RESULTS = {
  good: { label: '기억났어요', icon: '😀' },
  fuzzy: { label: '가물가물', icon: '🤔' },
  forgot: { label: '잊었어요', icon: '😵' },
}

/**
 * 이번 복습에서 물을 질문 종류
 * @param {number} step
 * @param {Array<{ promptType: string }>} reviews - 이 질문의 지난 답
 */
export function getPromptType(step, reviews) {
  if (step < DEEP_STEP) return 'recall'
  const deepCount = reviews.filter((r) => r.promptType !== 'recall').length
  return DEEP_PROMPT_TYPES[deepCount % DEEP_PROMPT_TYPES.length]
}

/**
 * 복습 결과에 따른 다음 단계와 복습일
 * @param {number} step
 * @param {'good'|'fuzzy'|'forgot'} result
 * @param {string} today - YYYY-MM-DD
 * @returns {{ step: number, dueDate: string }}
 */
export function getNextReview(step, result, today) {
  let next = step
  if (result === 'good') next = Math.min(step + 1, REVIEW_INTERVALS.length - 1)
  if (result === 'forgot') next = 0
  return { step: next, dueDate: shiftDateKey(today, REVIEW_INTERVALS[next]) }
}
