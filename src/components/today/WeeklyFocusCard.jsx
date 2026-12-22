import { useCallback, useEffect, useState } from 'react'
import {
  WEEKLY_FOCUS_CHANGED_EVENT,
  getWeeklyFocusBoard,
  saveWeeklyFocus,
  setWeeklyFocusCompleted,
} from '../../services/weeklyFocusService.js'
import { GOAL_PLANS_CHANGED_EVENT, getGoalPlans } from '../../services/goalPlanService.js'
import { GOAL_PLAN_KIND, parseWeeklyActions, pickGuidePlans } from '../../utils/goalPlans.js'
import { WEEKLY_FOCUS_MAX_LENGTH } from '../../utils/weeklyFocus.js'
import { showToast, TOAST_TYPES } from '../Toast.jsx'

function getChipClass(isSelected) {
  return `max-w-full break-words rounded-2xl border px-3 py-1.5 text-left text-xs font-semibold ${
    isSelected ? 'border-sky-500 bg-sky-100 text-sky-800' : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
  }`
}

/**
 * '이번 주 한 가지' 카드 — 오늘 할 일 상단·월요일 주간 리뷰·목표 화면에서 함께 사용
 * 이번 주 행동이 없으면 지난주 결과를 확인하고 새로 고른다.
 * 목표 메뉴에 계획이 있으면 '목표 고르기 → 작은 행동 고르기'로 안내한다.
 * @param {{ className?: string }} props
 */
export default function WeeklyFocusCard({ className = '' }) {
  const [board, setBoard] = useState(null)
  /** 목표 메뉴에 적어 둔 이번 분기 목표 */
  const [guidePlans, setGuidePlans] = useState([])
  const [isCustomGoal, setIsCustomGoal] = useState(false)
  const [isEditing, setIsEditing] = useState(false)
  const [actionText, setActionText] = useState('')
  /** null이면 아직 손대지 않은 상태 → 기본 목표(지난주 또는 집중 목표)를 보여준다 */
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

  const loadPlans = useCallback(async () => {
    try {
      setGuidePlans(pickGuidePlans(await getGoalPlans()))
    } catch (error) {
      // 계획을 못 불러와도 직접 적어서 정할 수 있다
      console.warn('목표 계획 조회 실패 (supabase-goal-plans.sql 확인 필요):', error.message)
    }
  }, [])

  useEffect(() => {
    loadBoard()
    loadPlans()
    // 앱을 켜 둔 채 주가 바뀌어도 다시 볼 때 새 주로 갱신
    const handleVisible = () => {
      if (document.visibilityState !== 'visible') return
      loadBoard()
      loadPlans()
    }
    window.addEventListener(GOAL_PLANS_CHANGED_EVENT, loadPlans)
    window.addEventListener(WEEKLY_FOCUS_CHANGED_EVENT, loadBoard)
    document.addEventListener('visibilitychange', handleVisible)
    return () => {
      window.removeEventListener(GOAL_PLANS_CHANGED_EVENT, loadPlans)
      window.removeEventListener(WEEKLY_FOCUS_CHANGED_EVENT, loadBoard)
      document.removeEventListener('visibilitychange', handleVisible)
    }
  }, [loadBoard, loadPlans])

  if (!board) return null

  const { weekStart, current, last, missedTwice } = board
  const showForm = !current || isEditing
  // 지난주 목표가 이번 분기 계획에 없으면(분기가 바뀜·달성함) 첫 번째 계획을 권한다
  const lastGoal = last?.goalText || ''
  const defaultGoal =
    guidePlans.length === 0 || guidePlans.some((plan) => plan.title === lastGoal) ? lastGoal : guidePlans[0].title
  const goalValue = goalText ?? defaultGoal
  const selectedPlan = guidePlans.find((plan) => plan.title === goalValue) || null
  const suggestedActions = parseWeeklyActions(selectedPlan?.weeklyActions)
  const showGoalInput = guidePlans.length === 0 || isCustomGoal || (goalValue !== '' && !selectedPlan)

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
    setIsCustomGoal(false)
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

  const selectPlan = (plan) => {
    setGoalText(plan.title)
    setIsCustomGoal(false)
  }

  const startCustomGoal = () => {
    setGoalText('')
    setIsCustomGoal(true)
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
            {guidePlans.length > 0 && (
              <div role="group" aria-label="목표 고르기">
                <p className="text-xs font-semibold text-gray-600">1. 어떤 목표로 갈까요?</p>
                <div className="mt-1 flex flex-wrap gap-2">
                  {guidePlans.map((plan) => (
                    <button
                      key={plan.id}
                      type="button"
                      onClick={() => selectPlan(plan)}
                      aria-pressed={plan === selectedPlan}
                      className={getChipClass(plan === selectedPlan)}
                    >
                      {plan.kind === GOAL_PLAN_KIND.FOCUS && '⭐ '}
                      {plan.title}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={startCustomGoal}
                    aria-pressed={showGoalInput}
                    className={getChipClass(showGoalInput)}
                  >
                    직접 적기
                  </button>
                </div>
              </div>
            )}
            {showGoalInput && (
              <input
                type="text"
                value={goalValue}
                onChange={(event) => setGoalText(event.target.value)}
                maxLength={WEEKLY_FOCUS_MAX_LENGTH}
                placeholder="어떤 목표를 위한 건가요? (선택)"
                aria-label="연결된 목표 (선택)"
                className="w-full rounded-xl border border-sky-100 bg-white px-3 py-2 text-sm text-gray-700 focus:border-sky-400 focus:outline-none"
              />
            )}
            {guidePlans.length > 0 && (
              <p className="pt-1 text-xs font-semibold text-gray-600">2. 이번 주에 끝낼 수 있는 작은 행동 하나는요?</p>
            )}
            {suggestedActions.length > 0 && (
              <div role="group" aria-label="추천 행동" className="flex flex-wrap gap-2">
                {suggestedActions.map((action) => (
                  <button
                    key={action}
                    type="button"
                    onClick={() => setActionText(action)}
                    aria-pressed={action === actionText}
                    className={getChipClass(action === actionText)}
                  >
                    {action}
                  </button>
                ))}
              </div>
            )}
            <input
              type="text"
              value={actionText}
              onChange={(event) => setActionText(event.target.value)}
              maxLength={WEEKLY_FOCUS_MAX_LENGTH}
              placeholder="이번 주에 꼭 할 행동 하나"
              aria-label="이번 주에 할 행동"
              className="w-full rounded-xl border border-sky-200 bg-white px-3 py-2 text-base text-gray-800 focus:border-sky-400 focus:outline-none"
            />
            {guidePlans.length === 0 && (
              <p className="text-xs text-gray-500">목표 메뉴에 계획을 적어 두면 여기서 골라 쓸 수 있어요.</p>
            )}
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
