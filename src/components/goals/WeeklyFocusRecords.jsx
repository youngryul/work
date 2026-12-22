import { useMemo } from 'react'
import { setWeeklyFocusCompleted } from '../../services/weeklyFocusService.js'
import { WEEK_STATUS, buildWeeklyFocusStats, getWeekStatus } from '../../utils/goalPlans.js'
import { showToast, TOAST_TYPES } from '../Toast.jsx'

/** 색만으로 구분하지 않도록 기호와 이름을 함께 쓴다 */
const STATUS_STYLE = {
  [WEEK_STATUS.DONE]: { label: '해냄', mark: '✓', className: 'bg-sky-600 text-white' },
  [WEEK_STATUS.MISSED]: { label: '못 함', mark: '–', className: 'bg-gray-200 text-gray-700' },
  [WEEK_STATUS.PENDING]: { label: '진행 중', mark: '…', className: 'border-2 border-sky-500 bg-white text-sky-700' },
  [WEEK_STATUS.EMPTY]: { label: '기록 없음', mark: '', className: 'border border-dashed border-gray-300 bg-white' },
}

/** '2026-12-21' → '12/21' */
function formatWeek(weekStart) {
  const [, month, day] = weekStart.split('-')
  return `${Number(month)}/${Number(day)}`
}

function StatTile({ label, value, hint }) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-3">
      <p className="text-xs text-gray-500">{label}</p>
      <p className="text-2xl font-bold text-gray-800">{value}</p>
      {hint && <p className="text-xs text-gray-500">{hint}</p>}
    </div>
  )
}

/**
 * '이번 주 한 가지' 통계와 주별 기록
 * @param {{ items: Array }} props - 최근 주가 먼저 오는 전체 기록
 */
export default function WeeklyFocusRecords({ items }) {
  const stats = useMemo(() => buildWeeklyFocusStats(items), [items])

  const handleToggle = async (item) => {
    try {
      await setWeeklyFocusCompleted(item.id, !item.isCompleted)
    } catch (error) {
      console.error('주간 기록 변경 오류:', error)
      showToast('변경하지 못했어요. 잠시 후 다시 시도해 주세요.', TOAST_TYPES.ERROR)
    }
  }

  return (
    <section aria-label="주간 기록과 통계" className="space-y-4">
      <h2 className="text-xl font-bold text-gray-800">기록과 통계</h2>

      {items.length === 0 ? (
        <p className="rounded-2xl border-2 border-dashed border-gray-300 bg-white/80 p-6 text-center text-sm text-gray-500">
          &apos;이번 주 한 가지&apos;를 정하면 여기에 주마다 쌓여요.
        </p>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            <StatTile label="해낸 주" value={`${stats.done}주`} />
            <StatTile
              label="달성률"
              value={stats.rate === null ? '–' : `${stats.rate}%`}
              hint={stats.rate === null ? '이번 주가 끝나면 나와요' : `${stats.finished}주 중`}
            />
            <StatTile label="연속으로 해낸 주" value={`${stats.currentStreak}주`} />
          </div>

          <div className="rounded-2xl border border-gray-200 bg-white p-4">
            <h3 className="text-sm font-semibold text-gray-600">최근 12주</h3>
            <ol className="mt-3 grid grid-cols-6 gap-2 sm:grid-cols-12">
              {stats.recentWeeks.map((week) => {
                const style = STATUS_STYLE[week.status]
                const description = `${formatWeek(week.weekStart)} 주 · ${style.label}${week.actionText ? ` · ${week.actionText}` : ''}`
                return (
                  <li key={week.weekStart} title={description} aria-label={description} className="text-center">
                    <span aria-hidden="true" className={`flex h-9 items-center justify-center rounded-md text-sm font-bold ${style.className}`}>
                      {style.mark}
                    </span>
                    <span aria-hidden="true" className="mt-1 block text-[11px] text-gray-500">{formatWeek(week.weekStart)}</span>
                  </li>
                )
              })}
            </ol>
            <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-600">
              {Object.entries(STATUS_STYLE).map(([status, style]) => (
                <li key={status} className="flex items-center gap-1.5">
                  <span aria-hidden="true" className={`inline-flex h-4 w-4 items-center justify-center rounded text-[10px] ${style.className}`}>
                    {style.mark}
                  </span>
                  {style.label}
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-2xl border border-gray-200 bg-white p-4">
            <h3 className="text-sm font-semibold text-gray-600">목표별로 해낸 주</h3>
            <ul className="mt-3 space-y-3">
              {stats.byGoal.map((goal) => (
                <li key={goal.title}>
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="min-w-0 break-words text-gray-800">{goal.title}</span>
                    <span className="shrink-0 text-gray-600">
                      {goal.finished > 0 ? `${goal.done} / ${goal.finished}주` : '진행 중'}
                    </span>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded bg-sky-100">
                    <div className="h-full rounded bg-sky-600" style={{ width: `${goal.rate ?? 0}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-2xl border border-gray-200 bg-white p-4">
            <h3 className="text-sm font-semibold text-gray-600">주별 기록</h3>
            <ul className="mt-2 max-h-96 divide-y divide-gray-100 overflow-y-auto">
              {items.map((item) => (
                <li key={item.id}>
                  <label className="flex cursor-pointer items-start gap-3 py-2">
                    <input
                      type="checkbox"
                      checked={item.isCompleted}
                      onChange={() => handleToggle(item)}
                      className="mt-0.5 h-5 w-5 shrink-0 accent-sky-500"
                    />
                    <span className="w-12 shrink-0 text-sm text-gray-500" title={item.weekStart}>{formatWeek(item.weekStart)}</span>
                    <span className="min-w-0 flex-1 text-sm">
                      <span className="block break-words text-gray-800">{item.actionText}</span>
                      {item.goalText && <span className="block break-words text-xs text-gray-500">{item.goalText}</span>}
                    </span>
                    <span className="shrink-0 text-xs text-gray-500">{STATUS_STYLE[getWeekStatus(item)].label}</span>
                  </label>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </section>
  )
}
