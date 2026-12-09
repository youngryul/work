import { useEffect, useState } from 'react'
import { PREV_CRITERIA_ITEMS } from '../constants/annualReview.js'
import { addAnnualReviewStepsToBacklog } from '../services/annualReviewService.js'
import { showToast, TOAST_TYPES } from './Toast.jsx'

/**
 * 연간 회고 알림 팝업 (12월 ~ 1월, 연도별 한 번)
 * - "회고 시작하기": 회고 화면으로 이동
 * - "닫기": 올해는 다시 안 뜸
 * - "더 이상 안 보기": 앞으로 해마다 안 뜸
 *
 * @param {{
 *   isOpen: boolean,
 *   year: number,
 *   completedDays: number,
 *   prevReviewData: object|null,
 *   onStart: () => void,
 *   onClose: () => void,
 *   onNeverShow: () => void,
 * }} props
 */
export default function AnnualReviewReminderModal({
  isOpen,
  year,
  completedDays = 0,
  prevReviewData,
  onStart,
  onClose,
  onNeverShow,
}) {
  // 백로그 등록 상태: idle → adding → done
  const [backlogState, setBacklogState] = useState('idle')

  useEffect(() => {
    if (isOpen) setBacklogState('idle')
  }, [isOpen, year])

  /** 남은 회고 단계를 백로그 할 일로 등록 */
  const handleAddToBacklog = async () => {
    if (backlogState !== 'idle') return
    setBacklogState('adding')
    try {
      const { created } = await addAnnualReviewStepsToBacklog(year)
      setBacklogState('done')
      showToast(
        created > 0
          ? `백로그에 회고 ${created}단계를 등록했어요.`
          : '등록할 단계가 없어요. (이미 백로그에 있거나 완료한 단계)',
        TOAST_TYPES.SUCCESS,
      )
    } catch (error) {
      console.error('회고 단계 백로그 등록 실패:', error)
      setBacklogState('idle')
      showToast(error.message || '백로그 등록에 실패했습니다.', TOAST_TYPES.ERROR)
    }
  }

  useEffect(() => {
    if (!isOpen) return undefined
    const handleKey = (e) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [isOpen, onClose])

  if (!isOpen) return null

  // 작년 회고에 적은 기준 선언문 (있으면 미리 보여주며 동기 부여)
  const prevCriteria = PREV_CRITERIA_ITEMS
    .map(({ key, template }) => {
      const text = prevReviewData?.['11']?.[key]?.trim()
      return text ? template(text) : null
    })
    .filter(Boolean)

  const isInProgress = completedDays > 0

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="annual-review-reminder-title"
        className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-gradient-to-br from-violet-500 to-green-400 px-6 py-6 text-white">
          <p className="text-sm font-semibold text-white/85 font-sans">📘 연간 회고</p>
          <h2 id="annual-review-reminder-title" className="mt-1 text-2xl font-extrabold font-sans">
            {isInProgress
              ? `${year} 회고, 이어서 써볼까요?`
              : `${year} 회고를 시작할 때예요`}
          </h2>
          <p className="mt-2 text-sm text-white/90 font-sans">
            {isInProgress
              ? `4일 중 ${completedDays}일을 마쳤어요. 남은 칸은 이영률 AI가 일기를 근거로 같이 채워 줄게요.`
              : `하루 한 덩어리씩 4일이면 끝나요. 이영률 AI가 1년치 일기를 근거로 질문하며 같이 채워 줄게요.`}
          </p>
        </div>

        <div className="space-y-4 px-6 py-5">
          {prevCriteria.length > 0 ? (
            <div className="rounded-xl bg-violet-50 p-4">
              <p className="mb-2 text-sm font-semibold text-violet-900 font-sans">
                {year - 1}년의 내가 세운 기준
              </p>
              <ul className="space-y-1">
                {prevCriteria.map((text) => (
                  <li key={text} className="text-sm text-violet-800 font-sans">“{text}”</li>
                ))}
              </ul>
              <p className="mt-2 text-xs text-violet-700 font-sans">올해 얼마나 지켰는지 Day 1에서 점검해요.</p>
            </div>
          ) : (
            <p className="text-sm text-gray-600 font-sans">
              올해 Day 4에서 {year + 1}년 기준을 세우면, 내년 회고 첫 화면에서 그 기준을 점검하게 돼요.
            </p>
          )}

          <button
            type="button"
            onClick={onStart}
            className="w-full rounded-xl bg-violet-500 py-3 text-base font-bold text-white shadow-md hover:bg-violet-600 font-sans"
          >
            {isInProgress ? '이어서 쓰기' : '회고 시작하기'}
          </button>
          <button
            type="button"
            onClick={handleAddToBacklog}
            disabled={backlogState !== 'idle'}
            className="w-full rounded-xl border-2 border-violet-200 bg-white py-2.5 text-sm font-semibold text-violet-700 hover:bg-violet-50 disabled:cursor-default disabled:opacity-70 font-sans"
          >
            {backlogState === 'adding'
              ? '백로그에 등록하는 중...'
              : backlogState === 'done'
                ? '✓ 백로그에 단계별로 등록했어요'
                : '📋 백로그에 단계별로 등록하기 (1~4단계)'}
          </button>
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={onNeverShow}
              className="text-xs text-gray-400 underline hover:text-gray-600 font-sans"
            >
              더 이상 안 보기
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-100 font-sans"
            >
              닫기
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
