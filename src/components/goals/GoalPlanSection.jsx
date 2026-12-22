import { useState } from 'react'
import { deleteGoalPlan, setGoalPlanDone } from '../../services/goalPlanService.js'
import {
  GOAL_PLAN_KIND,
  GOAL_PLAN_KIND_LABEL,
  formatPeriod,
  getQuarter,
  parseWeeklyActions,
} from '../../utils/goalPlans.js'
import { showToast, TOAST_TYPES } from '../Toast.jsx'
import GoalPlanForm from './GoalPlanForm.jsx'

const KIND_ORDER = Object.values(GOAL_PLAN_KIND)

/** 계획을 기간별로 묶는다 (목록이 이미 기간순이라 순서 유지) */
function groupByPeriod(plans) {
  const groups = new Map()
  for (const plan of plans) {
    const period = formatPeriod(plan)
    groups.set(period, [...(groups.get(period) || []), plan])
  }
  return [...groups].map(([period, list]) => ({
    period,
    plans: list.sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind)),
  }))
}

/**
 * 목표 계획 목록 (기준 · 분기 목표 · 안 할 것)
 * @param {{ plans: Array }} props
 */
export default function GoalPlanSection({ plans }) {
  /** undefined: 닫힘, null: 새 계획, 객체: 수정 중 */
  const [editing, setEditing] = useState(undefined)
  const currentPeriod = formatPeriod(getQuarter())

  const run = async (work) => {
    try {
      await work()
    } catch (error) {
      console.error('목표 계획 변경 오류:', error)
      showToast('변경하지 못했어요. 잠시 후 다시 시도해 주세요.', TOAST_TYPES.ERROR)
    }
  }

  const handleDelete = (plan) => {
    if (!window.confirm(`'${plan.title}' 계획을 삭제할까요? 이미 적은 주간 기록은 남아요.`)) return
    run(() => deleteGoalPlan(plan.id))
  }

  return (
    <section aria-label="목표 계획" className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xl font-bold text-gray-800">목표 계획</h2>
        {editing === undefined && (
          <button
            type="button"
            onClick={() => setEditing(null)}
            className="rounded-xl bg-sky-500 px-3 py-1.5 text-sm font-semibold text-white hover:bg-sky-600"
          >
            + 계획 추가
          </button>
        )}
      </div>

      {editing === null && <GoalPlanForm plan={null} onClose={() => setEditing(undefined)} />}

      {plans.length === 0 && editing === undefined && (
        <p className="rounded-2xl border-2 border-dashed border-gray-300 bg-white/80 p-6 text-center text-sm text-gray-500">
          이번 분기에 집중할 목표 하나부터 적어 보세요. &apos;이번 주 한 가지&apos;에서 골라 쓸 수 있어요.
        </p>
      )}

      {groupByPeriod(plans).map(({ period, plans: periodPlans }) => (
        <div key={period} className="rounded-2xl border border-gray-200 bg-white p-4">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-gray-600">
            {period}
            {period === currentPeriod && (
              <span className="rounded-full bg-sky-100 px-2 py-0.5 text-xs text-sky-700">지금</span>
            )}
          </h3>
          <ul className="mt-2 divide-y divide-gray-100">
            {periodPlans.map((plan) => {
              if (editing?.id === plan.id) {
                return (
                  <li key={plan.id} className="py-3">
                    <GoalPlanForm plan={plan} onClose={() => setEditing(undefined)} />
                  </li>
                )
              }
              const canFinish = plan.kind === GOAL_PLAN_KIND.FOCUS || plan.kind === GOAL_PLAN_KIND.GOAL
              const actions = canFinish ? parseWeeklyActions(plan.weeklyActions) : []
              return (
                <li key={plan.id} className="flex items-start gap-3 py-3">
                  {canFinish && (
                    <input
                      type="checkbox"
                      checked={plan.isDone}
                      onChange={() => run(() => setGoalPlanDone(plan.id, !plan.isDone))}
                      aria-label={`${plan.title} 달성`}
                      className="mt-1 h-5 w-5 shrink-0 accent-sky-500"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-sky-700">{GOAL_PLAN_KIND_LABEL[plan.kind]}</p>
                    <p className={`break-words text-base font-semibold ${plan.isDone ? 'text-gray-400 line-through' : 'text-gray-800'}`}>
                      {plan.title}
                    </p>
                    {actions.length > 0 && (
                      <ul className="mt-1 list-inside list-disc text-sm text-gray-600">
                        {actions.map((action) => (
                          <li key={action} className="break-words">{action}</li>
                        ))}
                      </ul>
                    )}
                    {plan.note && <p className="mt-1 whitespace-pre-line break-words text-xs text-gray-500">{plan.note}</p>}
                  </div>
                  <div className="flex shrink-0 text-xs">
                    <button type="button" onClick={() => setEditing(plan)} className="px-2 py-1 text-sky-600 hover:text-sky-800">
                      수정
                    </button>
                    <button type="button" onClick={() => handleDelete(plan)} className="px-2 py-1 text-gray-400 hover:text-red-600">
                      삭제
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </section>
  )
}
