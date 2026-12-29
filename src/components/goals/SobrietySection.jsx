/**
 * 금주 구역 (목표 화면 아래쪽) — 날짜마다 '안 마심·마심'을 기록한다
 */
import { useEffect, useMemo, useState } from 'react'
import { deleteSobrietyDay, getSobrietyDays, saveSobrietyDay } from '../../services/sobrietyService.js'
import { getLocalDateString } from '../../utils/localDate.js'
import { SOBRIETY_STATUS, buildMonthDateKeys, countSobrietyMonth, getSobrietyStreak } from '../../utils/sobriety.js'
import { showToast, TOAST_TYPES } from '../Toast.jsx'

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']
const MEMO_MAX_LENGTH = 100
const MOVE_BUTTON_CLASS = 'rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-sm hover:bg-gray-50'

/** 색만으로 구분하지 않도록 기호와 이름을 함께 쓴다 */
const STATUS_STYLE = {
  [SOBRIETY_STATUS.SOBER]: { label: '안 마심', mark: '●', className: 'bg-sky-600 text-white' },
  [SOBRIETY_STATUS.DRANK]: { label: '마심', mark: '✕', className: 'bg-gray-200 text-gray-700' },
}
const EMPTY_STYLE = { label: '기록 없음', mark: '·', className: 'border border-dashed border-gray-300 bg-white text-gray-600' }

/** '2026-12-29' → '12/29(화)' */
function formatDay(dateKey) {
  const [year, month, day] = dateKey.split('-').map(Number)
  return `${month}/${day}(${WEEKDAYS[new Date(year, month - 1, day).getDay()]})`
}

function StatTile({ label, value }) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-3">
      <p className="text-xs text-gray-500">{label}</p>
      <p className="text-xl font-bold text-gray-800 sm:text-2xl">{value}</p>
    </div>
  )
}

/** 고른 날짜의 기록 입력 */
function DayEditor({ date, isToday, record, isSaving, onSave, onClear }) {
  const [memo, setMemo] = useState(record?.memo ?? '')
  const isDrank = record?.status === SOBRIETY_STATUS.DRANK

  const choiceClass = (status) =>
    `rounded-xl border-2 px-4 py-3 text-sm font-semibold disabled:opacity-60 ${
      record?.status === status
        ? 'border-sky-600 bg-sky-50 text-sky-800'
        : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
    }`

  const handleMemoSubmit = (event) => {
    event.preventDefault()
    onSave(SOBRIETY_STATUS.DRANK, memo)
  }

  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-4">
      <div className="flex min-h-[1.75rem] items-center justify-between gap-2">
        <h3 className="font-semibold text-gray-800">
          {isToday ? `오늘 ${formatDay(date)}` : formatDay(date)}, 술 안 마셨나요?
        </h3>
        {record && (
          <button
            type="button"
            onClick={onClear}
            disabled={isSaving}
            className="shrink-0 text-xs text-gray-500 underline hover:text-gray-700 disabled:opacity-60"
          >
            기록 지우기
          </button>
        )}
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <button
          type="button"
          aria-pressed={record?.status === SOBRIETY_STATUS.SOBER}
          disabled={isSaving}
          onClick={() => onSave(SOBRIETY_STATUS.SOBER, '')}
          className={choiceClass(SOBRIETY_STATUS.SOBER)}
        >
          안 마셨어요
        </button>
        <button
          type="button"
          aria-pressed={isDrank}
          disabled={isSaving}
          onClick={() => onSave(SOBRIETY_STATUS.DRANK, memo)}
          className={choiceClass(SOBRIETY_STATUS.DRANK)}
        >
          마셨어요
        </button>
      </div>

      {isDrank && (
        <form onSubmit={handleMemoSubmit} className="mt-3 flex gap-2">
          <input
            type="text"
            value={memo}
            onChange={(event) => setMemo(event.target.value)}
            maxLength={MEMO_MAX_LENGTH}
            placeholder="메모 (선택) 예: 회식"
            aria-label="마신 날 메모"
            className="min-w-0 flex-1 rounded-lg border border-gray-300 px-3 py-2 text-base focus:border-sky-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={isSaving || memo.trim() === record.memo}
            className="shrink-0 rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
          >
            저장
          </button>
        </form>
      )}
    </div>
  )
}

export default function SobrietySection() {
  const todayKey = getLocalDateString()
  const [selectedDate, setSelectedDate] = useState(todayKey)
  const [{ year, month }, setYearMonth] = useState(() => {
    const [currentYear, currentMonth] = todayKey.split('-').map(Number)
    return { year: currentYear, month: currentMonth }
  })
  const [records, setRecords] = useState(null) // null이면 아직 불러오는 중
  const [hasError, setHasError] = useState(false)
  const [isSaving, setIsSaving] = useState(false)

  useEffect(() => {
    let isActive = true
    getSobrietyDays()
      .then((items) => isActive && setRecords(items))
      .catch((error) => {
        console.error('금주 기록 조회 오류:', error)
        if (isActive) setHasError(true)
      })
    return () => {
      isActive = false
    }
  }, [])

  const recordByDate = useMemo(() => new Map((records || []).map((record) => [record.date, record])), [records])
  const streak = useMemo(() => getSobrietyStreak(records || [], todayKey), [records, todayKey])
  const monthCount = useMemo(() => countSobrietyMonth(records || [], year, month), [records, year, month])
  const isCurrentMonth = todayKey.startsWith(`${year}-${String(month).padStart(2, '0')}-`)

  const moveMonth = (delta) => {
    const date = new Date(year, month - 1 + delta, 1)
    setYearMonth({ year: date.getFullYear(), month: date.getMonth() + 1 })
  }

  const handleSave = async (status, memo) => {
    setIsSaving(true)
    try {
      const { day, jellyAwarded } = await saveSobrietyDay({ date: selectedDate, status, memo })
      setRecords((previous) => [day, ...previous.filter((record) => record.date !== day.date)])
      if (jellyAwarded > 0) showToast(`술 안 마신 날 기록! 젤리 +${jellyAwarded}`, TOAST_TYPES.SUCCESS)
    } catch (error) {
      console.error('금주 기록 저장 오류:', error)
      showToast('저장하지 못했어요. 잠시 후 다시 시도해 주세요.', TOAST_TYPES.ERROR)
    } finally {
      setIsSaving(false)
    }
  }

  const handleClear = async () => {
    setIsSaving(true)
    try {
      await deleteSobrietyDay(selectedDate)
      setRecords((previous) => previous.filter((record) => record.date !== selectedDate))
    } catch (error) {
      console.error('금주 기록 삭제 오류:', error)
      showToast('지우지 못했어요. 잠시 후 다시 시도해 주세요.', TOAST_TYPES.ERROR)
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <section aria-label="금주" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-bold text-gray-800">금주</h2>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => moveMonth(-1)} aria-label="이전 달" className={MOVE_BUTTON_CLASS}>◀</button>
          <span className="text-sm font-semibold text-gray-700">{year}년 {month}월</span>
          <button
            type="button"
            onClick={() => moveMonth(1)}
            disabled={isCurrentMonth}
            aria-label="다음 달"
            className={`${MOVE_BUTTON_CLASS} disabled:opacity-40`}
          >
            ▶
          </button>
        </div>
      </div>

      {hasError && (
        <p role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          금주 기록을 불러오지 못했어요. 새로고침해도 같으면 설정(SQL)이 적용됐는지 확인해 주세요.
        </p>
      )}

      {records && (
        <>
          <DayEditor
            key={selectedDate}
            date={selectedDate}
            isToday={selectedDate === todayKey}
            record={recordByDate.get(selectedDate)}
            isSaving={isSaving}
            onSave={handleSave}
            onClear={handleClear}
          />

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
            <StatTile label="연속" value={`${streak.current}일`} />
            <StatTile label="최장" value={`${streak.best}일`} />
            <StatTile label={`${month}월 안 마신 날`} value={`${monthCount.sober}일`} />
            <StatTile label={`${month}월 마신 날`} value={`${monthCount.drank}일`} />
          </div>

          <div className="rounded-2xl border border-gray-200 bg-white p-4">
            <div aria-hidden="true" className="grid grid-cols-7 gap-1 text-center text-xs text-gray-500">
              {WEEKDAYS.map((weekday) => (
                <span key={weekday}>{weekday}</span>
              ))}
            </div>
            <div className="mt-2 grid grid-cols-7 gap-1">
              {buildMonthDateKeys(year, month).map((date, index) => {
                if (!date) return <span key={`blank-${index}`} aria-hidden="true" />
                const record = recordByDate.get(date)
                const style = STATUS_STYLE[record?.status] ?? EMPTY_STYLE
                const description = `${formatDay(date)} ${style.label}${record?.memo ? ` · ${record.memo}` : ''}`
                return (
                  <button
                    key={date}
                    type="button"
                    onClick={() => setSelectedDate(date)}
                    disabled={date > todayKey || isSaving}
                    aria-pressed={date === selectedDate}
                    aria-label={description}
                    title={description}
                    className={`flex h-12 flex-col items-center justify-center rounded-md text-sm disabled:cursor-not-allowed ${style.className} ${
                      date > todayKey ? 'opacity-40' : ''
                    } ${date === selectedDate ? 'ring-2 ring-sky-400 ring-offset-1' : ''}`}
                  >
                    <span className={date === todayKey ? 'font-bold underline' : ''}>{Number(date.slice(-2))}</span>
                    <span aria-hidden="true" className="text-[10px] leading-none">{style.mark}</span>
                  </button>
                )
              })}
            </div>
            <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-600">
              {[...Object.values(STATUS_STYLE), EMPTY_STYLE].map((style) => (
                <li key={style.label} className="flex items-center gap-1.5">
                  <span aria-hidden="true" className={`inline-flex h-4 w-4 items-center justify-center rounded text-[10px] ${style.className}`}>
                    {style.mark}
                  </span>
                  {style.label}
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </section>
  )
}
