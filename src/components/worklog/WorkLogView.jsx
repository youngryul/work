import { useCallback, useEffect, useMemo, useState } from 'react'
import ViewPageTitle from '../ViewPageTitle.jsx'
import MarkdownViewer from '../MarkdownViewer.jsx'
import WorkLogEntryModal from './WorkLogEntryModal.jsx'
import WorkLogDigestCard from './WorkLogDigestCard.jsx'
import { showToast, TOAST_TYPES } from '../Toast.jsx'
import {
  WORK_LOG_KINDS,
  WORK_LOG_SOURCES,
  createWorkLog,
  deleteWorkLog,
  formatPeriodLabel,
  generateDigest,
  getDigest,
  getPeriodRange,
  listDailyDigestDates,
  listWorkLogs,
  parseDateKey,
  shiftPeriod,
  toDateKey,
  updateWorkLog,
} from '../../services/workLogService.js'

const PERIOD_TABS = [
  { id: 'daily', label: '매일' },
  { id: 'weekly', label: '주간 요약' },
  { id: 'monthly', label: '월간 요약' },
]
const KIND_FILTERS = [
  { id: 'all', label: '전체' },
  { id: 'work', label: `${WORK_LOG_KINDS.work.icon} 업무` },
  { id: 'study', label: `${WORK_LOG_KINDS.study.icon} 공부` },
]
const STORAGE_KEY = 'workLogPeriodType'
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']

/**
 * 기록 카드 — 매일 탭은 본문 전체, 주간·월간은 접어서 보여 준다
 */
function WorkLogCard({ log, collapsed, onEdit }) {
  const [open, setOpen] = useState(!collapsed)
  const kind = WORK_LOG_KINDS[log.kind] ?? WORK_LOG_KINDS.work

  useEffect(() => setOpen(!collapsed), [collapsed])

  return (
    <article className="bg-white rounded-xl border border-gray-200 px-4 py-3">
      <div className="flex items-start gap-2">
        <span className={`shrink-0 text-xs px-2 py-0.5 rounded-full border ${kind.badge}`}>
          {kind.icon} {kind.label}
        </span>
        <button type="button" onClick={() => setOpen((v) => !v)} className="flex-1 text-left">
          <h3 className="font-semibold text-gray-800 leading-snug">{log.title}</h3>
        </button>
        <button type="button" onClick={onEdit} className="shrink-0 text-xs text-gray-400 hover:text-gray-700">
          수정
        </button>
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-gray-400">
        <span>{WORK_LOG_SOURCES[log.source] ?? log.source}</span>
        {log.tags.map((t) => (
          <span key={t} className="px-1.5 py-0.5 rounded bg-gray-100 text-gray-500">
            #{t}
          </span>
        ))}
      </div>
      {open && (
        <div className="mt-3 text-sm">
          {log.summary && <MarkdownViewer content={log.summary} />}
          {log.links.length > 0 && (
            <ul className="mt-2 space-y-1">
              {log.links.map((l) => (
                <li key={l.url}>
                  <a href={l.url} target="_blank" rel="noreferrer" className="text-sky-600 hover:underline text-sm">
                    🔗 {l.label || l.url}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </article>
  )
}

/**
 * 업무일지 화면 (업무 + 개인 공부)
 * - 매일: 그날 기록 + AI 정리
 * - 주간 요약 / 월간 요약: 기간 기록을 날짜별로 묶어 보고, 기간 AI 정리
 */
export default function WorkLogView() {
  const [periodType, setPeriodType] = useState(() => localStorage.getItem(STORAGE_KEY) || 'daily')
  const [anchorDate, setAnchorDate] = useState(() => toDateKey(new Date()))
  const [kindFilter, setKindFilter] = useState('all')
  const [logs, setLogs] = useState([])
  const [digest, setDigest] = useState(null)
  const [dailyDigestDates, setDailyDigestDates] = useState([])
  const [loading, setLoading] = useState(false)
  const [generating, setGenerating] = useState(false)
  // 모달: null(닫힘) | { log: 기록 | null }
  const [modal, setModal] = useState(null)

  const { start, end } = useMemo(() => getPeriodRange(periodType, anchorDate), [periodType, anchorDate])
  const periodLabel = formatPeriodLabel(periodType, start, end)
  const today = toDateKey(new Date())
  const isCurrent = start <= today && today <= end

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [nextLogs, nextDigest, dates] = await Promise.all([
        listWorkLogs(start, end),
        getDigest(periodType, start),
        periodType === 'daily' ? Promise.resolve([]) : listDailyDigestDates(start, end),
      ])
      setLogs(nextLogs)
      setDigest(nextDigest)
      setDailyDigestDates(dates)
    } catch (e) {
      console.error('업무일지 조회 실패:', e)
      showToast('업무일지를 불러오지 못했어요. 테이블(supabase-work-logs.sql)이 있는지 확인해 주세요.', TOAST_TYPES.ERROR)
    } finally {
      setLoading(false)
    }
  }, [periodType, start, end])

  useEffect(() => {
    load()
  }, [load])

  const changePeriodType = (type) => {
    setPeriodType(type)
    localStorage.setItem(STORAGE_KEY, type)
  }

  const handleGenerate = async () => {
    setGenerating(true)
    try {
      setDigest(await generateDigest(periodType, start, end))
      showToast('정리했어요.', TOAST_TYPES.SUCCESS)
    } catch (e) {
      showToast(e.message || '정리에 실패했어요.', TOAST_TYPES.ERROR)
    } finally {
      setGenerating(false)
    }
  }

  const handleSave = async (input) => {
    try {
      if (modal?.log) await updateWorkLog(modal.log.id, input)
      else await createWorkLog(input)
      setModal(null)
      await load()
    } catch (e) {
      showToast(e.message || '저장에 실패했어요.', TOAST_TYPES.ERROR)
    }
  }

  const handleDelete = async () => {
    try {
      await deleteWorkLog(modal.log.id)
      setModal(null)
      await load()
    } catch (e) {
      showToast(e.message || '삭제에 실패했어요.', TOAST_TYPES.ERROR)
    }
  }

  const filteredLogs = kindFilter === 'all' ? logs : logs.filter((l) => l.kind === kindFilter)
  const counts = { work: logs.filter((l) => l.kind === 'work').length, study: logs.filter((l) => l.kind === 'study').length }

  // 주간·월간: 날짜별로 묶기
  const logsByDate = useMemo(() => {
    const map = new Map()
    filteredLogs.forEach((l) => {
      if (!map.has(l.logDate)) map.set(l.logDate, [])
      map.get(l.logDate).push(l)
    })
    return [...map.entries()]
  }, [filteredLogs])

  const formatDayHeader = (key) => {
    const d = parseDateKey(key)
    return `${d.getMonth() + 1}월 ${d.getDate()}일 (${WEEKDAYS[d.getDay()]})`
  }

  return (
    <div className="max-w-6xl mx-auto">
      <ViewPageTitle icon="🗂️" title="업무일지">
        <p className="text-gray-500 text-sm">
          Claude와 정리한 업무와 개인 공부를 모아 매일·주간·월간으로 요약하고, 다음에 공부하거나 생각해 볼 방향을 제안해요.
        </p>
      </ViewPageTitle>

      {/* 기간 종류 + 이동 */}
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <div className="flex rounded-lg border border-gray-300 overflow-hidden bg-white">
          {PERIOD_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => changePeriodType(t.id)}
              className={`px-4 py-2 text-sm font-medium transition-colors ${
                periodType === t.id ? 'bg-gray-800 text-white' : 'text-gray-600 hover:bg-gray-50'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setAnchorDate((d) => shiftPeriod(periodType, d, -1))}
            className="w-9 h-9 rounded-lg border border-gray-300 bg-white text-gray-600 hover:bg-gray-50"
            aria-label="이전"
          >
            ◀
          </button>
          <span className="px-3 text-base font-semibold text-gray-800 min-w-[12rem] text-center">{periodLabel}</span>
          <button
            type="button"
            onClick={() => setAnchorDate((d) => shiftPeriod(periodType, d, 1))}
            className="w-9 h-9 rounded-lg border border-gray-300 bg-white text-gray-600 hover:bg-gray-50"
            aria-label="다음"
          >
            ▶
          </button>
          {!isCurrent && (
            <button
              type="button"
              onClick={() => setAnchorDate(today)}
              className="ml-1 px-3 h-9 rounded-lg border border-gray-300 bg-white text-sm text-gray-600 hover:bg-gray-50"
            >
              오늘
            </button>
          )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        {/* 기록 목록 */}
        <section className="space-y-3 order-2 lg:order-1">
          <div className="flex flex-wrap items-center gap-2">
            {KIND_FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setKindFilter(f.id)}
                className={`px-3 py-1.5 rounded-full text-sm border transition-colors ${
                  kindFilter === f.id ? 'bg-gray-800 text-white border-gray-800' : 'bg-white text-gray-600 border-gray-300'
                }`}
              >
                {f.label}
                {f.id !== 'all' && <span className="ml-1 opacity-70">{counts[f.id]}</span>}
              </button>
            ))}
            <div className="flex-1" />
            <button
              type="button"
              onClick={() => setModal({ log: null })}
              className="px-3 py-1.5 rounded-lg bg-white border border-gray-300 text-sm text-gray-700 hover:bg-gray-50"
            >
              + 기록 추가
            </button>
          </div>

          {loading ? (
            <p className="text-sm text-gray-400 py-6 text-center">불러오는 중…</p>
          ) : filteredLogs.length === 0 ? (
            <p className="text-sm text-gray-400 py-6 text-center bg-white rounded-xl border border-dashed border-gray-200">
              기록이 없어요.
            </p>
          ) : periodType === 'daily' ? (
            filteredLogs.map((log) => (
              <WorkLogCard key={log.id} log={log} collapsed={false} onEdit={() => setModal({ log })} />
            ))
          ) : (
            logsByDate.map(([dateKey, dayLogs]) => (
              <div key={dateKey} className="space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    setAnchorDate(dateKey)
                    changePeriodType('daily')
                  }}
                  className="flex items-center gap-2 text-sm font-semibold text-gray-600 hover:text-gray-900"
                  title="이 날 보기"
                >
                  {formatDayHeader(dateKey)}
                  {dailyDigestDates.includes(dateKey) && (
                    <span className="text-[11px] font-normal px-1.5 py-0.5 rounded bg-amber-50 text-amber-700">정리됨</span>
                  )}
                </button>
                {dayLogs.map((log) => (
                  <WorkLogCard key={log.id} log={log} collapsed onEdit={() => setModal({ log })} />
                ))}
              </div>
            ))
          )}
        </section>

        {/* AI 정리 */}
        <div className="order-1 lg:order-2 lg:sticky lg:top-4 self-start w-full">
          <WorkLogDigestCard
            key={`${periodType}-${start}`}
            periodType={periodType}
            periodLabel={periodLabel}
            digest={digest}
            logCount={logs.length}
            generating={generating}
            onGenerate={handleGenerate}
          />
        </div>
      </div>

      {modal && (
        <WorkLogEntryModal
          initial={modal.log}
          defaultDate={periodType === 'daily' ? start : isCurrent ? today : start}
          onSave={handleSave}
          onDelete={modal.log ? handleDelete : undefined}
          onClose={() => setModal(null)}
        />
      )}
    </div>
  )
}
