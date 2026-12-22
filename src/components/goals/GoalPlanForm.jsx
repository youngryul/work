import { useState } from 'react'
import { saveGoalPlan } from '../../services/goalPlanService.js'
import { GOAL_PLAN_KIND, GOAL_PLAN_KIND_LABEL, getQuarter } from '../../utils/goalPlans.js'
import { WEEKLY_FOCUS_MAX_LENGTH } from '../../utils/weeklyFocus.js'
import { showToast, TOAST_TYPES } from '../Toast.jsx'

const FIELD_CLASS =
  'w-full rounded-xl border border-sky-200 bg-white px-3 py-2 text-base text-gray-800 focus:border-sky-400 focus:outline-none'

/**
 * 목표 계획 추가·수정 폼
 * @param {{ plan: Object | null, onClose: () => void }} props - plan이 null이면 새 계획
 */
export default function GoalPlanForm({ plan, onClose }) {
  const [form, setForm] = useState(
    () => plan || { kind: GOAL_PLAN_KIND.FOCUS, ...getQuarter(), title: '', weeklyActions: '', note: '' },
  )
  const [isSaving, setIsSaving] = useState(false)

  const setField = (key, value) => setForm((previous) => ({ ...previous, [key]: value }))
  const hasActions = form.kind === GOAL_PLAN_KIND.FOCUS || form.kind === GOAL_PLAN_KIND.GOAL
  const thisYear = new Date().getFullYear()
  const years = [...new Set([thisYear, thisYear + 1, form.year])].sort()

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (!form.title.trim() || isSaving) return
    setIsSaving(true)
    try {
      await saveGoalPlan(form, plan)
      onClose()
    } catch (error) {
      console.error('목표 계획 저장 오류:', error)
      showToast('저장하지 못했어요. 잠시 후 다시 시도해 주세요.', TOAST_TYPES.ERROR)
      setIsSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3 rounded-2xl border-2 border-sky-200 bg-sky-50 p-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <label className="text-sm text-gray-600">
          종류
          <select value={form.kind} onChange={(event) => setField('kind', event.target.value)} className={FIELD_CLASS}>
            {Object.entries(GOAL_PLAN_KIND_LABEL).map(([kind, label]) => (
              <option key={kind} value={kind}>{label}</option>
            ))}
          </select>
        </label>
        <label className="text-sm text-gray-600">
          연도
          <select value={form.year} onChange={(event) => setField('year', Number(event.target.value))} className={FIELD_CLASS}>
            {years.map((year) => (
              <option key={year} value={year}>{year}년</option>
            ))}
          </select>
        </label>
        <label className="text-sm text-gray-600">
          기간
          <select
            value={form.quarter || ''}
            onChange={(event) => setField('quarter', Number(event.target.value) || null)}
            className={FIELD_CLASS}
          >
            <option value="">한 해 내내</option>
            {[1, 2, 3, 4].map((quarter) => (
              <option key={quarter} value={quarter}>{quarter}분기</option>
            ))}
          </select>
        </label>
      </div>
      <label className="block text-sm text-gray-600">
        내용
        <input
          type="text"
          value={form.title}
          onChange={(event) => setField('title', event.target.value)}
          maxLength={WEEKLY_FOCUS_MAX_LENGTH}
          placeholder="예: 제품 1개로 유료 판매 3건"
          className={FIELD_CLASS}
          autoFocus
        />
      </label>
      {hasActions && (
        <label className="block text-sm text-gray-600">
          한 주에 끝낼 수 있는 작은 행동 (한 줄에 하나)
          <textarea
            value={form.weeklyActions}
            onChange={(event) => setField('weeklyActions', event.target.value)}
            maxLength={1000}
            rows={3}
            placeholder={'제품 개선 1개 하기\n릴스 1개 올리기'}
            className={FIELD_CLASS}
          />
          <span className="text-xs text-gray-500">여기 적은 행동을 &apos;이번 주 한 가지&apos;에서 골라 쓸 수 있어요.</span>
        </label>
      )}
      <label className="block text-sm text-gray-600">
        메모 (선택)
        <textarea
          value={form.note}
          onChange={(event) => setField('note', event.target.value)}
          maxLength={500}
          rows={2}
          className={FIELD_CLASS}
        />
      </label>
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onClose} className="rounded-xl px-3 py-2 text-sm text-gray-500 hover:text-gray-700">
          취소
        </button>
        <button
          type="submit"
          disabled={isSaving || !form.title.trim()}
          className="rounded-xl bg-sky-500 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-600 disabled:cursor-not-allowed disabled:bg-gray-300"
        >
          저장
        </button>
      </div>
    </form>
  )
}
