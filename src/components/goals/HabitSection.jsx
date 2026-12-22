/**
 * 습관 트래커 구역 (목표 화면 아래쪽) — 달마다 1일~말일 체크
 */
import { useCallback, useEffect, useState } from 'react'
import { deleteHabitTracker, getHabitTrackers } from '../../services/goalService.js'
import { showToast, TOAST_TYPES } from '../Toast.jsx'
import HabitTracker from './HabitTracker.jsx'
import HabitTrackerForm from './HabitTrackerForm.jsx'
import HabitTrackerSummary from './HabitTrackerSummary.jsx'

const MOVE_BUTTON_CLASS = 'rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-sm hover:bg-gray-50'

export default function HabitSection() {
  const today = new Date()
  const [{ year, month }, setYearMonth] = useState({ year: today.getFullYear(), month: today.getMonth() + 1 })
  const [trackers, setTrackers] = useState([])
  const [showForm, setShowForm] = useState(false)
  const [showLastMonthSummary, setShowLastMonthSummary] = useState(false)

  const loadTrackers = useCallback(async () => {
    try {
      setTrackers(await getHabitTrackers(year, month))
    } catch (error) {
      console.error('습관 로드 실패:', error)
      showToast('습관을 불러오지 못했어요.', TOAST_TYPES.ERROR)
    }
  }, [year, month])

  useEffect(() => {
    loadTrackers()
  }, [loadTrackers])

  // 매달 1일에는 지난달 습관 종합판을 한 번 보여준다
  useEffect(() => {
    if (today.getDate() !== 1) return
    const key = `habitTrackerSummary_${today.getFullYear()}_${today.getMonth() + 1}`
    try {
      if (!localStorage.getItem(key)) {
        setShowLastMonthSummary(true)
        localStorage.setItem(key, 'true')
      }
    } catch {
      // ignore
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const moveMonth = (delta) => {
    const date = new Date(year, month - 1 + delta, 1)
    setTrackers([])
    setYearMonth({ year: date.getFullYear(), month: date.getMonth() + 1 })
  }

  const handleDelete = async (tracker) => {
    if (!window.confirm(`'${tracker.title}' 습관을 삭제할까요? 체크한 기록도 함께 지워져요.`)) return
    try {
      await deleteHabitTracker(tracker.id)
      await loadTrackers()
    } catch (error) {
      console.error('습관 삭제 실패:', error)
      showToast('삭제에 실패했어요.', TOAST_TYPES.ERROR)
    }
  }

  return (
    <section aria-label="습관" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-bold text-gray-800">습관</h2>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => moveMonth(-1)} aria-label="이전 달" className={MOVE_BUTTON_CLASS}>◀</button>
          <span className="text-sm font-semibold text-gray-700">{year}년 {month}월</span>
          <button type="button" onClick={() => moveMonth(1)} aria-label="다음 달" className={MOVE_BUTTON_CLASS}>▶</button>
          <button type="button" onClick={() => setShowForm(true)} className={`${MOVE_BUTTON_CLASS} text-sky-700`}>
            + 습관 추가
          </button>
        </div>
      </div>

      {trackers.length === 0 ? (
        <p className="text-sm text-gray-500">매일 이어가고 싶은 것이 있을 때만 추가해도 괜찮아요.</p>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {trackers.map((tracker) => (
            <div key={tracker.id} className="relative w-full min-w-0">
              <HabitTracker tracker={tracker} year={year} month={month} onUpdate={loadTrackers} />
              <button
                type="button"
                onClick={() => handleDelete(tracker)}
                className="absolute right-2 top-2 z-20 flex h-6 w-6 items-center justify-center rounded-full bg-red-500/90 text-xs font-bold text-white shadow-md hover:bg-red-600"
                title="삭제"
                aria-label={`${tracker.title} 습관 삭제`}
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}

      {showForm && (
        <HabitTrackerForm
          year={year}
          month={month}
          onSave={() => {
            setShowForm(false)
            loadTrackers()
          }}
          onCancel={() => setShowForm(false)}
        />
      )}
      {showLastMonthSummary && (
        <HabitTrackerSummary
          currentYear={today.getFullYear()}
          currentMonth={today.getMonth() + 1}
          onClose={() => setShowLastMonthSummary(false)}
        />
      )}
    </section>
  )
}
