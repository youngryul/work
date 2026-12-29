import { useCallback, useEffect, useState } from 'react'
import MarkdownViewer from '../MarkdownViewer.jsx'
import StudyAnswerHistory from './StudyAnswerHistory.jsx'
import { showToast, TOAST_TYPES } from '../Toast.jsx'
import { getTodayReviews, prepareRecentStudyCards, saveReview } from '../../services/studyNoteService.js'
import { addReviewTaskWithToast } from '../../utils/addReviewTask.js'
import { REVIEW_INTERVALS, REVIEW_PROMPTS, REVIEW_RESULTS, getPromptType } from '../../utils/studyReview.js'

/**
 * 질문 하나 복습 — 먼저 떠올려 쓰고, 원래 기록과 비교한 뒤 얼마나 기억났는지 고른다
 * @param {{ card: Object, onSaved: () => void }} props
 */
function ReviewQuestion({ card, onSaved }) {
  const [answer, setAnswer] = useState('')
  const [isRevealed, setIsRevealed] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const prompt = REVIEW_PROMPTS[getPromptType(card.step, card.reviews)]

  const handleResult = async (result) => {
    setIsSaving(true)
    try {
      const next = await saveReview(card, { answer, result })
      showToast(`저장했어요. ${REVIEW_INTERVALS[next.step]}일 뒤에 다시 물어볼게요.`, TOAST_TYPES.SUCCESS)
      onSaved()
    } catch (error) {
      console.error('복습 저장 오류:', error)
      showToast('저장하지 못했어요. 잠시 후 다시 시도해 주세요.', TOAST_TYPES.ERROR)
      setIsSaving(false)
    }
  }

  return (
    <div className="mt-2 space-y-3">
      <div>
        <p className="break-words text-lg font-semibold text-gray-800">{card.question}</p>
        <p className="mt-1 text-sm text-emerald-800">
          <span className="font-semibold">{prompt.label}</span> · {prompt.text}
        </p>
      </div>

      {!isRevealed ? (
        <>
          <textarea
            value={answer}
            onChange={(event) => setAnswer(event.target.value)}
            rows={4}
            aria-label="떠올린 내용"
            placeholder="완벽하지 않아도 괜찮아요. 떠오르는 만큼 써 보세요."
            className="w-full rounded-xl border border-emerald-200 bg-white px-3 py-2 text-base text-gray-800 focus:border-emerald-400 focus:outline-none"
          />
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setIsRevealed(true)}
              className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              {answer.trim() ? '원래 기록과 비교하기' : '모르겠어요, 기록 보기'}
            </button>
          </div>
        </>
      ) : (
        <>
          {answer.trim() && (
            <div className="rounded-lg border border-emerald-200 bg-white px-3 py-2">
              <p className="text-[11px] font-semibold text-emerald-700">지금 내 답</p>
              <p className="mt-1 whitespace-pre-wrap break-words text-sm text-gray-800">{answer}</p>
            </div>
          )}
          <StudyAnswerHistory reviews={card.reviews} />
          <div className="max-h-80 overflow-y-auto rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm">
            <p className="mb-1 text-[11px] font-semibold text-gray-500">원래 기록 · {card.log.title}</p>
            <MarkdownViewer content={card.log.summary || '본문이 비어 있어요.'} />
          </div>
          <div role="group" aria-label="얼마나 기억났나요?" className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-gray-600">얼마나 기억났나요?</span>
            {Object.entries(REVIEW_RESULTS).map(([key, { label, icon }]) => (
              <button
                key={key}
                type="button"
                disabled={isSaving}
                onClick={() => handleResult(key)}
                className="rounded-full border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
              >
                {icon} {label}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

/**
 * 오늘의 복습 카드 — 오늘 화면과 공부 노트 상단에서 함께 사용
 * @param {{
 *   autoPrepare?: boolean,     // 최근 공부 기록의 복습 질문을 뒤에서 만들어 둔다
 *   showEmpty?: boolean,       // 복습할 것이 없어도 카드를 보여준다
 *   onReviewed?: () => void,   // 답을 저장한 뒤
 *   className?: string,
 * }} props
 */
export default function StudyReviewCard({ autoPrepare = false, showEmpty = false, onReviewed, className = '' }) {
  const [today, setToday] = useState(null)
  // 이 화면에서 복습을 했으면 끝난 뒤에도 마무리 문구를 보여준다
  const [hasReviewed, setHasReviewed] = useState(false)
  const [isAddingTask, setIsAddingTask] = useState(false)

  const load = useCallback(async () => {
    try {
      setToday(await getTodayReviews())
    } catch (error) {
      // 마이그레이션 전이거나 조회 실패: 카드를 띄우지 않는다
      console.warn('오늘의 복습 조회 실패 (supabase-study-reviews.sql 확인 필요):', error.message)
    }
  }, [])

  const isEmpty = !today || today.cards.length === 0

  useEffect(() => {
    load()
  }, [load])

  // 켜 둔 채 날짜가 바뀌면 다시 볼 때 불러온다 (답을 쓰는 중에는 건드리지 않는다)
  useEffect(() => {
    if (!isEmpty) return undefined
    const handleVisible = () => {
      if (document.visibilityState === 'visible') load()
    }
    document.addEventListener('visibilitychange', handleVisible)
    return () => document.removeEventListener('visibilitychange', handleVisible)
  }, [isEmpty, load])

  useEffect(() => {
    if (!autoPrepare) return
    prepareRecentStudyCards().catch((error) => {
      console.warn('복습 질문 자동 생성 실패:', error.message)
    })
  }, [autoPrepare])

  if (!today || (isEmpty && !showEmpty && !hasReviewed)) return null

  const handleSaved = () => {
    setHasReviewed(true)
    setToday((prev) => ({ cards: prev.cards.slice(1), doneCount: prev.doneCount + 1 }))
    onReviewed?.()
  }

  const handleAddTask = async () => {
    setIsAddingTask(true)
    await addReviewTaskWithToast()
    setIsAddingTask(false)
  }

  const [card] = today.cards
  return (
    <section
      aria-label="오늘의 복습"
      className={`rounded-2xl border-2 border-emerald-200 bg-emerald-50/95 p-4 text-left shadow-sm font-sans ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="whitespace-nowrap text-sm font-semibold text-emerald-700">🧠 오늘의 복습</h2>
        {card && (
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleAddTask}
              disabled={isAddingTask}
              className="whitespace-nowrap rounded-full border border-emerald-300 bg-white px-3 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
            >
              + 오늘 할 일로 등록
            </button>
            <span className="whitespace-nowrap text-xs text-emerald-700">
              {today.doneCount + 1} / {today.doneCount + today.cards.length}
            </span>
          </div>
        )}
      </div>
      {card ? (
        <ReviewQuestion key={card.id} card={card} onSaved={handleSaved} />
      ) : (
        <p className="mt-2 text-sm text-gray-600">
          {today.doneCount > 0 ? `오늘 복습 ${today.doneCount}개를 마쳤어요.` : '오늘 복습할 질문이 없어요.'}
        </p>
      )}
    </section>
  )
}
