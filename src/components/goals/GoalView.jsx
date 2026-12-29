/**
 * 목표 화면
 * 이번 주 한 가지 → 목표 계획 → 주간 기록·통계 → 금주 순서로 보여준다.
 */
import { useCallback, useEffect, useState } from 'react'
import { GOAL_PLANS_CHANGED_EVENT, getGoalPlans } from '../../services/goalPlanService.js'
import { WEEKLY_FOCUS_CHANGED_EVENT, getWeeklyFocusHistory } from '../../services/weeklyFocusService.js'
import WeeklyFocusCard from '../today/WeeklyFocusCard.jsx'
import ViewPageTitle from '../ViewPageTitle.jsx'
import GoalPlanSection from './GoalPlanSection.jsx'
import SobrietySection from './SobrietySection.jsx'
import WeeklyFocusRecords from './WeeklyFocusRecords.jsx'

/**
 * 목록을 불러오고 변경 이벤트가 오면 다시 불러온다.
 * @returns {{ items: Array | null, hasError: boolean }} items가 null이면 아직 불러오는 중
 */
function useLiveList(load, eventName) {
  const [state, setState] = useState({ items: null, hasError: false })

  const refresh = useCallback(async () => {
    try {
      setState({ items: await load(), hasError: false })
    } catch (error) {
      console.error('목표 화면 조회 오류:', error)
      setState((previous) => ({ ...previous, hasError: true }))
    }
  }, [load])

  useEffect(() => {
    refresh()
    window.addEventListener(eventName, refresh)
    return () => window.removeEventListener(eventName, refresh)
  }, [refresh, eventName])

  return state
}

export default function GoalView() {
  const plans = useLiveList(getGoalPlans, GOAL_PLANS_CHANGED_EVENT)
  const history = useLiveList(getWeeklyFocusHistory, WEEKLY_FOCUS_CHANGED_EVENT)

  return (
    <div className="mx-auto max-w-4xl space-y-8 p-4 font-sans sm:p-6">
      <ViewPageTitle icon="🎯" title="목표">
        <p className="text-base text-gray-600">큰 목표는 여기에 적고, 매주 하나씩만 해 봐요.</p>
      </ViewPageTitle>

      {(plans.hasError || history.hasError) && (
        <p role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          일부 내용을 불러오지 못했어요. 새로고침해도 같으면 설정(SQL)이 적용됐는지 확인해 주세요.
        </p>
      )}

      <WeeklyFocusCard />
      {plans.items && <GoalPlanSection plans={plans.items} />}
      {history.items && <WeeklyFocusRecords items={history.items} />}
      <SobrietySection />
    </div>
  )
}
