import { useEffect, useMemo, useState } from 'react'
import WorkLogCard from './WorkLogCard.jsx'
import { NO_PROJECT, listWorkLogsByProject } from '../../services/workLogService.js'
import { showToast, TOAST_TYPES } from '../Toast.jsx'

/** 프로젝트 이름 표시 (프로젝트 없음 포함) */
export function projectLabel(name) {
  return name === NO_PROJECT ? '프로젝트 없음' : name
}

/**
 * 프로젝트별 보기 — 왼쪽 프로젝트 목록, 오른쪽 선택한 프로젝트의 전체 기록 (월별 타임라인)
 * @param {{
 *   projects: Array<{ name: string, count: number, work: number, study: number, firstDate: string, lastDate: string }>,
 *   selected: string | null,
 *   onSelect: (name: string) => void,
 *   kindFilter: 'all'|'work'|'study',
 *   reloadKey: number,                  // 기록이 바뀌면 다시 불러오기
 *   onEdit: (log: Object) => void,
 *   onAdd: () => void,
 * }} props
 */
export default function WorkLogProjectPanel({ projects, selected, onSelect, kindFilter, reloadKey, onEdit, onAdd }) {
  const [logs, setLogs] = useState([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!selected) {
      setLogs([])
      return
    }
    let cancelled = false
    setLoading(true)
    listWorkLogsByProject(selected)
      .then((rows) => !cancelled && setLogs(rows))
      .catch((e) => {
        console.error('프로젝트 기록 조회 실패:', e)
        showToast('프로젝트 기록을 불러오지 못했어요.', TOAST_TYPES.ERROR)
      })
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
    }
  }, [selected, reloadKey])

  // 월별로 묶기 (최신 월이 위)
  const byMonth = useMemo(() => {
    const filtered = kindFilter === 'all' ? logs : logs.filter((l) => l.kind === kindFilter)
    const map = new Map()
    filtered.forEach((l) => {
      const key = l.logDate.slice(0, 7)
      if (!map.has(key)) map.set(key, [])
      map.get(key).push(l)
    })
    return [...map.entries()]
  }, [logs, kindFilter])

  const current = projects.find((p) => p.name === selected)

  if (projects.length === 0) {
    return (
      <p className="text-sm text-gray-400 py-10 text-center bg-white rounded-xl border border-dashed border-gray-200">
        아직 기록이 없어요. 기록을 남길 때 프로젝트를 정하면 여기서 업무별로 모아 볼 수 있어요.
      </p>
    )
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[16rem_minmax(0,1fr)]">
      {/* 프로젝트 목록 */}
      <nav className="space-y-1 lg:sticky lg:top-4 self-start">
        {projects.map((p) => (
          <button
            key={p.name}
            type="button"
            onClick={() => onSelect(p.name)}
            className={`w-full text-left rounded-lg px-3 py-2 border transition-colors ${
              selected === p.name ? 'bg-gray-800 text-white border-gray-800' : 'bg-white border-gray-200 hover:bg-gray-50'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className={`font-medium truncate ${p.name === NO_PROJECT && selected !== p.name ? 'text-gray-400' : ''}`}>
                📁 {projectLabel(p.name)}
              </span>
              <span className={`text-xs ${selected === p.name ? 'text-gray-300' : 'text-gray-400'}`}>{p.count}</span>
            </div>
            <p className={`text-[11px] mt-0.5 ${selected === p.name ? 'text-gray-300' : 'text-gray-400'}`}>
              마지막 {p.lastDate}
            </p>
          </button>
        ))}
      </nav>

      {/* 선택한 프로젝트 타임라인 */}
      <section className="space-y-4">
        {current && (
          <div className="bg-white rounded-xl border border-gray-200 px-5 py-4 flex flex-wrap items-center gap-x-6 gap-y-2">
            <h2 className="text-xl font-bold text-gray-800 flex-1 min-w-[10rem]">📁 {projectLabel(current.name)}</h2>
            <dl className="flex gap-5 text-sm">
              <div>
                <dt className="text-xs text-gray-400">기간</dt>
                <dd className="text-gray-700">
                  {current.firstDate} ~ {current.lastDate}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-gray-400">💼 업무</dt>
                <dd className="text-gray-700">{current.work}건</dd>
              </div>
              <div>
                <dt className="text-xs text-gray-400">📚 공부</dt>
                <dd className="text-gray-700">{current.study}건</dd>
              </div>
            </dl>
            {current.name !== NO_PROJECT && (
              <button
                type="button"
                onClick={onAdd}
                className="px-3 py-1.5 rounded-lg bg-white border border-gray-300 text-sm text-gray-700 hover:bg-gray-50"
              >
                + 이 프로젝트에 기록
              </button>
            )}
          </div>
        )}

        {loading ? (
          <p className="text-sm text-gray-400 py-6 text-center">불러오는 중…</p>
        ) : byMonth.length === 0 ? (
          <p className="text-sm text-gray-400 py-6 text-center">기록이 없어요.</p>
        ) : (
          byMonth.map(([month, monthLogs]) => {
            const [y, m] = month.split('-').map(Number)
            return (
              <div key={month} className="space-y-2">
                <h3 className="text-sm font-semibold text-gray-600">
                  {y}년 {m}월 <span className="font-normal text-gray-400">· {monthLogs.length}건</span>
                </h3>
                {monthLogs.map((log) => (
                  <WorkLogCard key={log.id} log={log} collapsed showDate onEdit={() => onEdit(log)} />
                ))}
              </div>
            )
          })
        )}
      </section>
    </div>
  )
}
