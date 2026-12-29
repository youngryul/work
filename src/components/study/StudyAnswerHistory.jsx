import { useState } from 'react'
import { REVIEW_PROMPTS, REVIEW_RESULTS } from '../../utils/studyReview.js'

function AnswerBox({ title, review }) {
  return (
    <div className="min-w-0 rounded-lg border border-gray-200 bg-white px-3 py-2">
      <p className="text-[11px] text-gray-500">
        {title && <span className="font-semibold text-gray-700">{title} · </span>}
        {review.reviewedOn} · {REVIEW_PROMPTS[review.promptType].label} · {REVIEW_RESULTS[review.result].icon}{' '}
        {REVIEW_RESULTS[review.result].label}
      </p>
      <p className="mt-1 whitespace-pre-wrap break-words text-sm text-gray-800">
        {review.answer || <span className="text-gray-400">답을 쓰지 않았어요.</span>}
      </p>
    </div>
  )
}

/**
 * 한 질문에 쓴 답의 변화 — 처음과 최근 답을 나란히 두고, 나머지는 펼쳐서 본다
 * @param {{ reviews: Array<{ id: string, reviewedOn: string, promptType: string, answer: string, result: string }> }} props - 오래된 순
 */
export default function StudyAnswerHistory({ reviews }) {
  const [showAll, setShowAll] = useState(false)
  if (reviews.length === 0) return null

  const first = reviews[0]
  const last = reviews[reviews.length - 1]
  return (
    <div className="space-y-2">
      {showAll ? (
        reviews.map((review) => <AnswerBox key={review.id} review={review} />)
      ) : (
        <div className="grid gap-2 sm:grid-cols-2">
          <AnswerBox title="처음 생각" review={first} />
          {last !== first && <AnswerBox title="최근 생각" review={last} />}
        </div>
      )}
      {reviews.length > 2 && (
        <button
          type="button"
          onClick={() => setShowAll((v) => !v)}
          className="text-xs text-gray-500 hover:text-gray-800"
        >
          {showAll ? '처음과 최근만 보기' : `답 ${reviews.length}개 모두 보기`}
        </button>
      )}
    </div>
  )
}
