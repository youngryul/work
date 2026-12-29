import { useCallback, useEffect, useMemo, useState } from 'react'
import ViewPageTitle from '../ViewPageTitle.jsx'
import WorkLogCard from './WorkLogCard.jsx'
import WorkLogEntryModal from './WorkLogEntryModal.jsx'
import WorkLogPeriodSummary from './WorkLogPeriodSummary.jsx'
import { showToast, TOAST_TYPES } from '../Toast.jsx'
import {
  NO_PROJECT,
  createWorkLog,
  deleteWorkLog,
  digestKey,
  formatDayLabel,
  formatPeriodLabel,
  generateEntryReview,
  generatePeriodDigest,
  getPeriodRange,
  listPeriodDigests,
  listWorkLogs,
  toDateKey,
  updateWorkLog,
} from '../../services/workLogService.js'
import { groupLogsByWeek } from '../../utils/workLogWeeks.js'

const GROUP_MODES = [
  { id: 'date', label: '📅 주별' },
  { id: 'project', label: '📁 프로젝트별' },
]
const GROUP_STORAGE_KEY = 'workLogGroupMode'
/** 주·프로젝트 묶음 패널 — 포실이 테마처럼 배경 이미지가 있어도 머리글이 읽히도록 반투명 흰 바탕 */
const GROUP_PANEL_CLASS = 'rounded-2xl bg-white/85 backdrop-blur-md border border-white/70 shadow-sm p-4'

/** Set 상태에 값 넣기·빼기 */
function toggleInSet(set, value, on) {
  const next = new Set(set)
  if (on) next.add(value)
  else next.delete(value)
  return next
}

/**
 * 업무일지 — 업무 기록만 본다 (공부 기록은 공부 노트 화면)
 * - 주별: 주마다 패널을 나누고 이번 주만 펼쳐 둔다. 월·주 헤더에서 월간·주간 요약을 바로 만든다
 * - 프로젝트별: 프로젝트마다 묶어서 본다
 * - 기록마다 "AI로 정리" 버튼 (요약 + 점검 + 공부·생각할 방향성)
 */
export default function WorkLogView() {
  const [groupMode, setGroupMode] = useState(() => localStorage.getItem(GROUP_STORAGE_KEY) || 'date')
  const [logs, setLogs] = useState([])
  const [digests, setDigests] = useState(() => new Map())
  const [loading, setLoading] = useState(true)
  // 진행 중인 AI 작업: 기록 id / 요약 키
  const [generatingLogIds, setGeneratingLogIds] = useState(() => new Set())
  const [generatingPeriods, setGeneratingPeriods] = useState(() => new Set())
  // 펼친 요약 패널 (digestKey)
  const [openSummaries, setOpenSummaries] = useState(() => new Set())
  // 직접 펼치거나 접은 주 (주 시작일 → 펼침 여부). 없으면 이번 주만 펼친다
  const [weekOverrides, setWeekOverrides] = useState(() => new Map())
  // 접은 프로젝트
  const [collapsedProjects, setCollapsedProjects] = useState(() => new Set())
  // 프로젝트 배지를 눌러 이동할 프로젝트 (렌더 후 스크롤)
  const [focusProject, setFocusProject] = useState(null)
  // 모달: null(닫힘) | { log: 기록 | null, project?: string }
  const [modal, setModal] = useState(null)

  const today = toDateKey(new Date())

  const load = useCallback(async () => {
    try {
      const [nextLogs, nextDigests] = await Promise.all([listWorkLogs('work'), listPeriodDigests()])
      setLogs(nextLogs)
      setDigests(nextDigests)
    } catch (e) {
      console.error('업무일지 조회 실패:', e)
      showToast('업무일지를 불러오지 못했어요. 업무일지 SQL 파일을 모두 실행했는지 확인해 주세요.', TOAST_TYPES.ERROR)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const changeGroupMode = (mode) => {
    setGroupMode(mode)
    localStorage.setItem(GROUP_STORAGE_KEY, mode)
  }

  /** 카드의 프로젝트 배지 → 프로젝트별 보기에서 그 프로젝트로 */
  const openProject = (name) => {
    setCollapsedProjects((prev) => toggleInSet(prev, name, false))
    changeGroupMode('project')
    setFocusProject(name)
  }

  useEffect(() => {
    if (!focusProject || groupMode !== 'project') return
    document.getElementById(`worklog-project-${focusProject}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    setFocusProject(null)
  }, [focusProject, groupMode])

  // ===== AI =====

  const handleEntryReview = async (log) => {
    setGeneratingLogIds((prev) => toggleInSet(prev, log.id, true))
    try {
      const updated = await generateEntryReview(log, logs)
      setLogs((prev) => prev.map((l) => (l.id === updated.id ? updated : l)))
    } catch (e) {
      showToast(e.message || 'AI 정리에 실패했어요.', TOAST_TYPES.ERROR)
    } finally {
      setGeneratingLogIds((prev) => toggleInSet(prev, log.id, false))
    }
  }

  const handlePeriodDigest = async (periodType, start, end) => {
    const key = digestKey(periodType, start)
    setGeneratingPeriods((prev) => toggleInSet(prev, key, true))
    try {
      const digest = await generatePeriodDigest(periodType, start, end, logs, digests)
      setDigests((prev) => new Map(prev).set(key, digest))
    } catch (e) {
      showToast(e.message || '요약에 실패했어요.', TOAST_TYPES.ERROR)
    } finally {
      setGeneratingPeriods((prev) => toggleInSet(prev, key, false))
    }
  }

  // ===== 기록 추가·수정·삭제 =====

  const handleSave = async (input) => {
    try {
      if (modal?.log) await updateWorkLog(modal.log.id, input)
      else await createWorkLog(input)
      // 날짜·프로젝트가 바뀌면 묶음 순서가 달라지므로 다시 불러온다
      await load()
      // 저장한 기록이 접힌 주에 숨지 않게 펼친다
      setWeekOverrides((prev) => new Map(prev).set(getPeriodRange('weekly', input.logDate).start, true))
      setModal(null)
      if (input.kind === 'study') showToast('공부 노트에 저장했어요.', TOAST_TYPES.SUCCESS)
    } catch (e) {
      showToast(e.message || '저장에 실패했어요.', TOAST_TYPES.ERROR)
    }
  }

  const handleDelete = async () => {
    try {
      await deleteWorkLog(modal.log.id)
      setLogs((prev) => prev.filter((l) => l.id !== modal.log.id))
      setModal(null)
    } catch (e) {
      showToast(e.message || '삭제에 실패했어요.', TOAST_TYPES.ERROR)
    }
  }

  // ===== 묶기 =====

  /** 요약과 비교할 기간 기록 수 */
  const countInRange = useCallback(
    (start, end) => logs.filter((l) => l.logDate >= start && l.logDate <= end).length,
    [logs],
  )

  const monthGroups = useMemo(() => groupLogsByWeek(logs, getPeriodRange), [logs])

  // 프로젝트별: 최근 기록이 있는 프로젝트부터, 프로젝트 없음은 맨 뒤
  const projectGroups = useMemo(() => {
    const map = new Map()
    for (const log of logs) {
      const key = log.project || NO_PROJECT
      if (!map.has(key)) map.set(key, { name: key, logs: [] })
      map.get(key).logs.push(log)
    }
    return [...map.values()].sort((a, b) =>
      a.name === NO_PROJECT ? 1 : b.name === NO_PROJECT ? -1 : b.logs[0].logDate.localeCompare(a.logs[0].logDate),
    )
  }, [logs])

  const projectOptions = useMemo(
    () => [...new Set(logs.map((l) => l.project).filter(Boolean))].sort((a, b) => a.localeCompare(b)),
    [logs],
  )

  // ===== 렌더 =====

  const renderCard = (log, { showDate = false, showProject = true } = {}) => (
    <WorkLogCard
      key={log.id}
      log={log}
      showDate={showDate}
      showProject={showProject}
      generating={generatingLogIds.has(log.id)}
      onGenerate={() => handleEntryReview(log)}
      onEdit={() => setModal({ log })}
      onProjectClick={openProject}
    />
  )

  /** 월·주 헤더의 요약 버튼 + 펼친 요약 패널 */
  const renderSummaryToggle = (periodType, start, end) => {
    const key = digestKey(periodType, start)
    const has = digests.has(key)
    const isOpen = openSummaries.has(key)
    return (
      <button
        type="button"
        onClick={() => setOpenSummaries((prev) => toggleInSet(prev, key, !isOpen))}
        className={`shrink-0 text-xs px-2.5 py-1 rounded-md border transition-colors ${
          isOpen
            ? 'bg-indigo-600 text-white border-indigo-600'
            : has
              ? 'bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100'
              : 'bg-white text-gray-600 border-gray-300 hover:bg-gray-50'
        }`}
      >
        📊 {periodType === 'weekly' ? '주간 요약' : '월간 요약'}
        {has && !isOpen ? ' ✓' : ''}
      </button>
    )
  }

  const renderSummaryPanel = (periodType, start, end) => {
    const key = digestKey(periodType, start)
    if (!openSummaries.has(key)) return null
    return (
      <WorkLogPeriodSummary
        periodType={periodType}
        periodLabel={formatPeriodLabel(periodType, start, end)}
        digest={digests.get(key) ?? null}
        logCount={countInRange(start, end)}
        generating={generatingPeriods.has(key)}
        onGenerate={() => handlePeriodDigest(periodType, start, end)}
        onClose={() => setOpenSummaries((prev) => toggleInSet(prev, key, false))}
      />
    )
  }

  const renderWeek = (week) => {
    const isThisWeek = week.start <= today && today <= week.end
    const isOpen = weekOverrides.get(week.start) ?? isThisWeek
    return (
      <section key={week.start} className={`${GROUP_PANEL_CLASS} space-y-3`}>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setWeekOverrides((prev) => new Map(prev).set(week.start, !isOpen))}
            aria-expanded={isOpen}
            className="flex flex-1 min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-left"
          >
            <span className="text-gray-400 text-xs w-3">{isOpen ? '▼' : '▶'}</span>
            <h3 className="font-semibold text-gray-800">{formatPeriodLabel('weekly', week.start, week.end)}</h3>
            {isThisWeek && <span className="text-[11px] px-1.5 py-0.5 rounded bg-gray-800 text-white">이번 주</span>}
            <span className="text-xs text-gray-400">{week.count}건</span>
            {!isOpen && week.projects.length > 0 && (
              <span className="min-w-0 truncate text-xs text-violet-700">
                📁 {week.projects.slice(0, 3).join(', ')}
                {week.projects.length > 3 && ` 외 ${week.projects.length - 3}개`}
              </span>
            )}
          </button>
          {renderSummaryToggle('weekly', week.start, week.end)}
        </div>
        {renderSummaryPanel('weekly', week.start, week.end)}

        {isOpen &&
          week.days.map((day) => (
            <div key={day.date} className="space-y-2">
              <p className={`text-xs font-medium ${day.date === today ? 'text-gray-900' : 'text-gray-500'}`}>
                {formatDayLabel(day.date)}
                {day.date === today && ' · 오늘'}
              </p>
              {day.logs.map((log) => renderCard(log))}
            </div>
          ))}
      </section>
    )
  }

  const renderWeekView = () =>
    monthGroups.map((month) => (
      <div key={month.start} className="space-y-3">
        <div className="flex items-center gap-3 rounded-xl bg-white/85 backdrop-blur-md px-4 py-2">
          <h2 className="text-lg font-bold text-gray-800">{formatPeriodLabel('monthly', month.start, month.end)}</h2>
          <span className="text-sm text-gray-400">{month.count}건</span>
          <div className="flex-1" />
          {renderSummaryToggle('monthly', month.start, month.end)}
        </div>
        {renderSummaryPanel('monthly', month.start, month.end)}
        {month.weeks.length === 0 && (
          <p className="rounded-xl bg-white/85 px-4 py-3 text-xs text-gray-500">이 달 기록은 다음 달 첫 주에 함께 있어요.</p>
        )}
        {month.weeks.map(renderWeek)}
      </div>
    ))

  const renderProjectView = () =>
    projectGroups.map((project) => {
      const collapsed = collapsedProjects.has(project.name)
      const isNone = project.name === NO_PROJECT
      const last = project.logs[0].logDate
      const first = project.logs[project.logs.length - 1].logDate
      return (
        <section
          key={project.name}
          id={`worklog-project-${project.name}`}
          className={`${GROUP_PANEL_CLASS} space-y-3 scroll-mt-4`}
        >
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pb-2 border-b border-gray-200">
            <button
              type="button"
              onClick={() => setCollapsedProjects((prev) => toggleInSet(prev, project.name, !collapsed))}
              className="flex items-center gap-2 text-left"
            >
              <span className="text-gray-400 text-xs w-3">{collapsed ? '▶' : '▼'}</span>
              <h2 className={`text-lg font-bold ${isNone ? 'text-gray-400' : 'text-gray-800'}`}>
                📁 {isNone ? '프로젝트 없음' : project.name}
              </h2>
            </button>
            <span className="text-xs text-gray-400">
              {project.logs.length}건 · {first === last ? last : `${first} ~ ${last}`}
            </span>
            <div className="flex-1" />
            {!isNone && (
              <button
                type="button"
                onClick={() => setModal({ log: null, project: project.name })}
                className="text-xs px-2.5 py-1 rounded-md border border-gray-300 text-gray-600 hover:bg-gray-50"
              >
                + 이 프로젝트에 기록
              </button>
            )}
          </div>
          {!collapsed && (
            <div className="space-y-2 pl-5">{project.logs.map((log) => renderCard(log, { showDate: true, showProject: false }))}</div>
          )}
        </section>
      )
    })

  return (
    <div className="max-w-4xl mx-auto">
      <ViewPageTitle icon="🗂️" title="업무일지">
        <p className="text-gray-500 text-sm">
          Claude와 정리한 업무를 주별로 봐요. 공부한 것은 공부 노트에 모여요.
        </p>
      </ViewPageTitle>

      {/* 묶는 방식 · 추가 */}
      <div className="flex flex-wrap items-center gap-3 mb-6">
        <div className="flex rounded-lg border border-gray-300 overflow-hidden bg-white">
          {GROUP_MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => changeGroupMode(m.id)}
              className={`px-4 py-2 text-sm font-medium transition-colors ${
                groupMode === m.id ? 'bg-gray-800 text-white' : 'text-gray-600 hover:bg-gray-50'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
        <div className="flex-1" />
        <button
          type="button"
          onClick={() => setModal({ log: null })}
          className="px-4 py-2 rounded-lg bg-gray-800 text-white text-sm font-medium hover:bg-gray-900"
        >
          + 기록 추가
        </button>
      </div>

      {loading ? (
        <p className="text-sm text-gray-500 py-10 text-center rounded-2xl bg-white/85 backdrop-blur-md">불러오는 중…</p>
      ) : logs.length === 0 ? (
        <p className="text-sm text-gray-500 py-12 px-6 text-center bg-white rounded-xl border border-dashed border-gray-200 leading-relaxed">
          아직 기록이 없어요. Claude에게 "오늘 업무 포실이 업무일지에 정리해줘"라고 하거나 직접 기록을 추가해 보세요.
        </p>
      ) : (
        <div className="space-y-8">{groupMode === 'project' ? renderProjectView() : renderWeekView()}</div>
      )}

      {modal && (
        <WorkLogEntryModal
          initial={modal.log}
          defaultDate={today}
          defaultProject={modal.project ?? ''}
          projectOptions={projectOptions}
          onSave={handleSave}
          onDelete={modal.log ? handleDelete : undefined}
          onClose={() => setModal(null)}
        />
      )}
    </div>
  )
}
