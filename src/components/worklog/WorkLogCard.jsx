import { useState } from 'react'
import MarkdownViewer from '../MarkdownViewer.jsx'
import { WORK_LOG_KINDS, WORK_LOG_SOURCES, formatDayLabel } from '../../services/workLogService.js'

/**
 * 업무일지 기록 카드 — 제목을 누르면 본문이 펼쳐진다
 * @param {{
 *   log: Object,
 *   showDate?: boolean,                 // 프로젝트별 보기처럼 날짜가 섞일 때 날짜 표시
 *   showProject?: boolean,              // 주별 보기에서 프로젝트 배지 표시
 *   onEdit: () => void,
 *   onProjectClick?: (project: string) => void,
 *   statusText?: string,                // 제목 아래에 덧붙일 상태 (공부 노트의 복습 일정)
 *   children?: import('react').ReactNode, // 펼쳤을 때 본문 아래에 보일 내용 (공부 노트의 복습 질문)
 * }} props
 */
export default function WorkLogCard({
  log,
  showDate = false,
  showProject = true,
  onEdit,
  onProjectClick,
  statusText,
  children,
}) {
  const [open, setOpen] = useState(false)
  const kind = WORK_LOG_KINDS[log.kind] ?? WORK_LOG_KINDS.work

  return (
    <article className="bg-white rounded-xl border border-gray-200 px-4 py-3">
      <div className="flex items-start gap-2">
        <span className={`shrink-0 text-xs px-2 py-0.5 rounded-full border ${kind.badge}`}>
          {kind.icon} {kind.label}
        </span>
        <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex-1 text-left">
          <h3 className="font-semibold text-gray-800 leading-snug">{log.title}</h3>
        </button>
        <button type="button" onClick={onEdit} className="shrink-0 text-xs text-gray-400 hover:text-gray-700 pt-1">
          수정
        </button>
      </div>

      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-gray-400">
        {showDate && <span className="text-gray-500">{formatDayLabel(log.logDate)}</span>}
        {showProject && log.project && (
          <button
            type="button"
            onClick={() => onProjectClick?.(log.project)}
            disabled={!onProjectClick}
            className="px-1.5 py-0.5 rounded bg-violet-50 text-violet-700 hover:bg-violet-100 disabled:hover:bg-violet-50"
            title={onProjectClick ? '이 프로젝트 모아 보기' : undefined}
          >
            📁 {log.project}
          </button>
        )}
        {statusText && <span className="text-emerald-700">{statusText}</span>}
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
          {children}
        </div>
      )}
    </article>
  )
}
