import { useCallback, useEffect, useState } from 'react'
import {
  WEEKLY_FOCUS_CHANGED_EVENT,
  getWeeklyFocusBoard,
  saveWeeklyFocus,
  setWeeklyFocusCompleted,
} from '../../services/weeklyFocusService.js'
import { WEEKLY_FOCUS_MAX_LENGTH } from '../../utils/weeklyFocus.js'
import { showToast, TOAST_TYPES } from '../Toast.jsx'

/**
 * '이번 주 한 가지' 카드 — 오늘 할 일 상단과 월요일 주간 리뷰에서 함께 사용
 * 이번 주 행동이 없으면 지난주 결과를 확인하고 새로 고르는 입력 칸을 보여준다.
 * @param {{ className?: string }} props
 */
export default function WeeklyFocusCard({ className = '' }) {
  const [board, setBoard] = useState(null)
  const [isEditing, setIsEditing] = useState(false)
  const [actionText, setActionText] = useState('')
  /** null이면 아직 손대지 않은 상태 → 지난주 목표를 기본값으로 보여준다 */
  const [goalText, setGoalText] = useState(null)
  const [isSaving, setIsSaving] = useState(false)

  const loadBoard = useCallback(async () => {
    try {
      setBoard(await getWeeklyFocusBoard())
    } catch (error) {
      // 마이그레이션 전이거나 조회 실패: 카드를 띄우지 않고 할 일 화면은 그대로 쓴다
      console.warn('이번 주 한 가지 조회 실패 (supabase-weekly-focus.sql 확인 필요):', error.message)
    }
  }, [])

  useEffect(() => {
    loadBoard()
    // 앱을 켜 둔 채 주가 바뀌어도 다시 볼 때 새 주로 갱신
    const handleVisible = () => {
      if (document.visibilityState === 'visible') loadBoard()
    }
    window.addEventListener(WEEKLY_FOCUS_CHANGED_EVENT, loadBoard)
    document.addEventListener('visibilitychange', handleVisible)
    return () => {
      window.removeEventListener(WEEKLY_FOCUS_CHANGED_EVENT, loadBoard)
      document.removeEventListener('visibilitychange', handleVisible)
    }
  }, [loadBoard])

  if (!board) return null

  const { weekStart, current, last, missedTwice } = board
  const showForm = !current || isEditing
  const goalValue = goalText ?? (current || last)?.goalText ?? ''

  /** 저장 작업 공통 처리 (중복 클릭 방지 + 실패 안내) */
  const runSave = async (work) => {
    setIsSaving(true)
    try {
      await work()
      return true
    } catch (error) {
      console.error('이번 주 한 가지 저장 오류:', error)
      showToast('저장하지 못했어요. 잠시 후 다시 시도해 주세요.', TOAST_TYPES.ERROR)
      return false
    } finally {
      setIsSaving(false)
    }
  }

  const closeForm = () => {
    setIsEditing(false)
    setActionText('')
    setGoalText(null)
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (!actionText.trim() || isSaving) return
    const saved = await runSave(() => saveWeeklyFocus({ weekStart, actionText, goalText: goalValue }))
    if (saved) closeForm()
  }

  const startEditing = () => {
    setActionText(current.actionText)
    setGoalText(current.goalText)
    setIsEditing(true)
  }

  const toggleCompleted = (focus) => runSave(() => setWeeklyFocusCompleted(focus.id, !focus.isCompleted))

  return (
    <section
      aria-label="이번 주 한 가지"
      className={`rounded-2xl border-2 border-sky-200 bg-sky-50/95 p-4 text-left shadow-sm font-sans ${className}`}
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-sky-700">🎯 이번 주 한 가지</h2>
        {current && !isEditing && (
          <button
            type="button"
            onClick={startEditing}
            className="px-2 py-1 text-xs text-sky-600 hover:text-sky-800"
          >
            바꾸기
          </button>
        )}
      </div>

      {!showForm && (
        <label className="mt-2 flex cursor-pointer items-start gap-3">
          <input
            type="checkbox"
            checked={current.isCompleted}
            disabled={isSaving}
            onChange={() => toggleCompleted(current)}
            className="mt-1 h-5 w-5 shrink-0 accent-sky-500"
          />
          <span className="min-w-0">
            <span
              className={`block break-words text-lg font-semibold ${
                current.isCompleted ? 'text-gray-400 line-through' : 'text-gray-800'
              }`}
            >
              {current.actionText}
            </span>
            {current.goalText && (
              <span className="mt-0.5 block break-words text-xs text-gray-500">목표: {current.goalText}</span>
            )}
          </span>
        </label>
      )}

      {showForm && (
        <>
          {!current && last && (
            <div className="mt-2 rounded-xl bg-white/80 px-3 py-2 text-sm text-gray-700">
              <p className="break-words">지난주: {last.actionText}</p>
              <div className="mt-1.5 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => toggleCompleted(last)}
                  aria-pressed={last.isCompleted}
                  className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                    last.isCompleted
                      ? 'border-emerald-300 bg-emerald-100 text-emerald-800'
                      : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
                  }`}
                >
                  {last.isCompleted ? '✅ 해냈어요' : '해냈으면 누르기'}
                </button>
                <button
                  type="button"
                  onClick={() => setActionText(last.actionText)}
                  className="rounded-full border border-gray-200 bg-white px-3 py-1 text-xs font-semibold text-gray-600 hover:bg-gray-50"
                >
                  이번 주에도 하기
                </button>
              </div>
              {missedTwice && (
                <p className="mt-2 text-xs text-amber-700">2주째 어려웠네요. 이번엔 크기를 절반으로 줄여 볼까요?</p>
              )}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-2 space-y-2">
            <input
              type="text"
              value={actionText}
              onChange={(event) => setActionText(event.target.value)}
              maxLength={WEEKLY_FOCUS_MAX_LENGTH}
              placeholder="이번 주에 꼭 할 행동 하나"
              aria-label="이번 주에 할 행동"
              className="w-full rounded-xl border border-sky-200 bg-white px-3 py-2 text-base text-gray-800 focus:border-sky-400 focus:outline-none"
            />
            <input
              type="text"
              value={goalValue}
              onChange={(event) => setGoalText(event.target.value)}
              maxLength={WEEKLY_FOCUS_MAX_LENGTH}
              placeholder="어떤 목표를 위한 건가요? (선택)"
              aria-label="연결된 목표 (선택)"
              className="w-full rounded-xl border border-sky-100 bg-white px-3 py-2 text-sm text-gray-700 focus:border-sky-400 focus:outline-none"
            />
            <div className="flex justify-end gap-2">
              {isEditing && (
                <button
                  type="button"
                  onClick={closeForm}
                  className="rounded-xl px-3 py-2 text-sm text-gray-500 hover:text-gray-700"
                >
                  취소
                </button>
              )}
              <button
                type="submit"
                disabled={isSaving || !actionText.trim()}
                className="rounded-xl bg-sky-500 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-600 disabled:cursor-not-allowed disabled:bg-gray-300"
              >
                {isEditing ? '저장' : '이걸로 정하기'}
              </button>
            </div>
          </form>
        </>
      )}
    </section>
  )
}
