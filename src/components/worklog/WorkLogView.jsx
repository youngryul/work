import { useCallback, useEffect, useMemo, useState } from 'react'
import ViewPageTitle from '../ViewPageTitle.jsx'
import WorkLogCard from './WorkLogCard.jsx'
import WorkLogEntryModal from './WorkLogEntryModal.jsx'
import WorkLogDigestCard from './WorkLogDigestCard.jsx'
import WorkLogProjectPanel from './WorkLogProjectPanel.jsx'
import { showToast, TOAST_TYPES } from '../Toast.jsx'
import {
  NO_PROJECT,
  WORK_LOG_KINDS,
  createWorkLog,
  deleteWorkLog,
  formatPeriodLabel,
  generateDigest,
  getDigest,
  getPeriodRange,
  listDailyDigestDates,
  listWorkLogProjects,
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
  { id: 'project', label: '📁 프로젝트별' },
]
const KIND_FILTERS = [
  { id: 'all', label: '전체' },
  { id: 'work', label: `${WORK_LOG_KINDS.work.icon} 업무` },
  { id: 'study', label: `${WORK_LOG_KINDS.study.icon} 공부` },
]
const STORAGE_KEY = 'workLogPeriodType'
const PROJECT_STORAGE_KEY = 'workLogSelectedProject'
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']

/**
 * 업무일지 화면 (업무 + 개인 공부)
 * - 매일: 그날 기록 + AI 정리
 * - 주간 요약 / 월간 요약: 기간 기록을 날짜별로 묶어 보고, 기간 AI 정리
 * - 프로젝트별: 프로젝트(업무 묶음)마다 전체 기록을 월별 타임라인으로
 */
export default function WorkLogView() {
  // 'daily' | 'weekly' | 'monthly' | 'project'
  const [viewMode, setViewMode] = useState(() => localStorage.getItem(STORAGE_KEY) || 'daily')
  const [anchorDate, setAnchorDate] = useState(() => toDateKey(new Date()))
  const [kindFilter, setKindFilter] = useState('all')
  const [logs, setLogs] = useState([])
  const [digest, setDigest] = useState(null)
  const [dailyDigestDates, setDailyDigestDates] = useState([])
  const [projects, setProjects] = useState([])
  const [selectedProject, setSelectedProject] = useState(() => localStorage.getItem(PROJECT_STORAGE_KEY))
  // 기록이 바뀔 때마다 올려서 프로젝트 타임라인을 다시 불러온다
  const [reloadKey, setReloadKey] = useState(0)
  const [loading, setLoading] = useState(false)
  const [generating, setGenerating] = useState(false)
  // 모달: null(닫힘) | { log: 기록 | null, project?: string }
  const [modal, setModal] = useState(null)

  const isProjectMode = viewMode === 'project'
  // 기간 계산은 프로젝트 탭에서도 '기록 추가' 기본 날짜 등에 쓰이므로 daily 로 대신 계산
  const periodType = isProjectMode ? 'daily' : viewMode
  const { start, end } = useMemo(() => getPeriodRange(periodType, anchorDate), [periodType, anchorDate])
  const periodLabel = formatPeriodLabel(periodType, start, end)
  const today = toDateKey(new Date())
  const isCurrent = start <= today && today <= end

  const loadProjects = useCallback(async () => {
    try {
      setProjects(await listWorkLogProjects())
    } catch (e) {
      console.error('프로젝트 목록 조회 실패:', e)
    }
  }, [])

  const loadPeriod = useCallback(async () => {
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
    if (!isProjectMode) loadPeriod()
  }, [isProjectMode, loadPeriod])

  // 프로젝트 목록은 모달 자동완성에도 쓰여서 처음 한 번 불러 둔다
  useEffect(() => {
    loadProjects()
  }, [loadProjects])

  // 프로젝트 탭에서 선택이 없거나 사라진 프로젝트면 첫 프로젝트를 고른다
  useEffect(() => {
    if (!isProjectMode || projects.length === 0) return
    if (!selectedProject || !projects.some((p) => p.name === selectedProject)) {
      selectProject(projects[0].name)
    }
  }, [isProjectMode, projects, selectedProject])

  const changeViewMode = (mode) => {
    setViewMode(mode)
    localStorage.setItem(STORAGE_KEY, mode)
  }

  function selectProject(name) {
    setSelectedProject(name)
    localStorage.setItem(PROJECT_STORAGE_KEY, name)
  }

  /** 카드의 프로젝트 배지를 누르면 프로젝트별 탭으로 */
  const openProject = (name) => {
    selectProject(name)
    changeViewMode('project')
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

  /** 기록 추가·수정·삭제 뒤 화면 갱신 */
  const refreshAfterChange = async () => {
    setModal(null)
    setReloadKey((k) => k + 1)
    await Promise.all([loadProjects(), isProjectMode ? null : loadPeriod()])
  }

  const handleSave = async (input) => {
    try {
      if (modal?.log) await updateWorkLog(modal.log.id, input)
      else await createWorkLog(input)
      await refreshAfterChange()
    } catch (e) {
      showToast(e.message || '저장에 실패했어요.', TOAST_TYPES.ERROR)
    }
  }

  const handleDelete = async () => {
    try {
      await deleteWorkLog(modal.log.id)
      await refreshAfterChange()
    } catch (e) {
      showToast(e.message || '삭제에 실패했어요.', TOAST_TYPES.ERROR)
    }
  }

  const filteredLogs = kindFilter === 'all' ? logs : logs.filter((l) => l.kind === kindFilter)
  const counts = isProjectMode
    ? (() => {
        const p = projects.find((x) => x.name === selectedProject)
        return { work: p?.work ?? 0, study: p?.study ?? 0 }
      })()
    : { work: logs.filter((l) => l.kind === 'work').length, study: logs.filter((l) => l.kind === 'study').length }

  // 주간·월간: 날짜별로 묶기
  const logsByDate = useMemo(() => {
    const map = new Map()
    filteredLogs.forEach((l) => {
      if (!map.has(l.logDate)) map.set(l.logDate, [])
      map.get(l.logDate).push(l)
    })
    return [...map.entries()]
  }, [filteredLogs])

  const projectOptions = projects.filter((p) => p.name !== NO_PROJECT).map((p) => p.name)

  const formatDayHeader = (key) => {
    const d = parseDateKey(key)
    return `${d.getMonth() + 1}월 ${d.getDate()}일 (${WEEKDAYS[d.getDay()]})`
  }

  const kindFilterChips = (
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
    </div>
  )

  return (
    <div className="max-w-6xl mx-auto">
      <ViewPageTitle icon="🗂️" title="업무일지">
        <p className="text-gray-500 text-sm">
          Claude와 정리한 업무와 개인 공부를 모아 매일·주간·월간으로 요약하고, 다음에 공부하거나 생각해 볼 방향을 제안해요.
          프로젝트별로 모아 업무 흐름도 볼 수 있어요.
        </p>
      </ViewPageTitle>

      {/* 보기 종류 + 기간 이동 */}
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <div className="flex flex-wrap rounded-lg border border-gray-300 overflow-hidden bg-white">
          {PERIOD_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => changeViewMode(t.id)}
              className={`px-4 py-2 text-sm font-medium transition-colors ${
                viewMode === t.id ? 'bg-gray-800 text-white' : 'text-gray-600 hover:bg-gray-50'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        {isProjectMode ? (
          kindFilterChips
        ) : (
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
        )}
      </div>

      {isProjectMode ? (
        <WorkLogProjectPanel
          projects={projects}
          selected={selectedProject}
          onSelect={selectProject}
          kindFilter={kindFilter}
          reloadKey={reloadKey}
          onEdit={(log) => setModal({ log })}
          onAdd={() => setModal({ log: null, project: selectedProject })}
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
          {/* 기록 목록 */}
          <section className="space-y-3 order-2 lg:order-1">
            <div className="flex flex-wrap items-center gap-2">
              {kindFilterChips}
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
                <WorkLogCard
                  key={log.id}
                  log={log}
                  collapsed={false}
                  onEdit={() => setModal({ log })}
                  onProjectClick={openProject}
                />
              ))
            ) : (
              logsByDate.map(([dateKey, dayLogs]) => (
                <div key={dateKey} className="space-y-2">
                  <button
                    type="button"
                    onClick={() => {
                      setAnchorDate(dateKey)
                      changeViewMode('daily')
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
                    <WorkLogCard
                      key={log.id}
                      log={log}
                      collapsed
                      onEdit={() => setModal({ log })}
                      onProjectClick={openProject}
                    />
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
      )}

      {modal && (
        <WorkLogEntryModal
          initial={modal.log}
          defaultDate={isProjectMode || periodType === 'daily' ? (isProjectMode ? today : start) : isCurrent ? today : start}
          defaultProject={modal.project && modal.project !== NO_PROJECT ? modal.project : ''}
          projectOptions={projectOptions}
          onSave={handleSave}
          onDelete={modal.log ? handleDelete : undefined}
          onClose={() => setModal(null)}
        />
      )}
    </div>
  )
}
