import { useState } from 'react'
import MarkdownEditor from '../MarkdownEditor.jsx'
import { WORK_LOG_KINDS, WORK_LOG_TEMPLATE } from '../../services/workLogService.js'

/**
 * 업무일지·공부 노트 기록 작성·수정 모달
 * @param {{
 *   initial: Object | null,      // 수정할 기록 (없으면 새 기록)
 *   defaultDate: string,         // 새 기록 날짜
 *   defaultKind?: 'work'|'study', // 새 기록 종류
 *   deleteNotice?: string,       // 삭제 확인 때 보일 안내
 *   defaultProject?: string,     // 새 기록 프로젝트 (프로젝트별 탭에서 추가할 때)
 *   projectOptions?: string[],   // 자동완성용 기존 프로젝트 이름
 *   onSave: (input: Object) => Promise<void>,
 *   onDelete?: () => Promise<void>,
 *   onClose: () => void,
 * }} props
 */
export default function WorkLogEntryModal({
  initial,
  defaultDate,
  defaultKind = 'work',
  deleteNotice,
  defaultProject = '',
  projectOptions = [],
  onSave,
  onDelete,
  onClose,
}) {
  const [logDate, setLogDate] = useState(initial?.logDate ?? defaultDate)
  const [kind, setKind] = useState(initial?.kind ?? defaultKind)
  const [title, setTitle] = useState(initial?.title ?? '')
  const [project, setProject] = useState(initial?.project ?? defaultProject)
  const [summary, setSummary] = useState(initial?.summary ?? WORK_LOG_TEMPLATE)
  const [links, setLinks] = useState(initial?.links?.length ? initial.links : [{ label: '', url: '' }])
  const [tagsText, setTagsText] = useState((initial?.tags ?? []).join(', '))
  const [saving, setSaving] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const updateLink = (index, field, value) => {
    setLinks((prev) => prev.map((l, i) => (i === index ? { ...l, [field]: value } : l)))
  }

  const handleSave = async () => {
    setSaving(true)
    try {
      await onSave({
        logDate,
        kind,
        title,
        project,
        summary,
        links,
        tags: tagsText.split(','),
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-40 p-4" onClick={onClose}>
      <div
        className="bg-white rounded-xl shadow-xl w-full max-w-3xl max-h-[90vh] overflow-y-auto p-6 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-2xl font-bold text-gray-800">{initial ? '기록 수정' : '기록 추가'}</h2>

        <div className="flex flex-wrap items-center gap-3">
          <input
            type="date"
            value={logDate}
            onChange={(e) => setLogDate(e.target.value)}
            className="px-3 py-2 border border-gray-300 rounded-lg text-sm"
          />
          <div className="flex rounded-lg border border-gray-300 overflow-hidden">
            {Object.entries(WORK_LOG_KINDS).map(([key, info]) => (
              <button
                key={key}
                type="button"
                onClick={() => setKind(key)}
                className={`px-4 py-2 text-sm font-medium transition-colors ${
                  kind === key ? 'bg-gray-800 text-white' : 'bg-white text-gray-600 hover:bg-gray-50'
                }`}
              >
                {info.icon} {info.label}
              </button>
            ))}
          </div>
          <input
            type="text"
            value={project}
            onChange={(e) => setProject(e.target.value)}
            list="work-log-project-options"
            placeholder="프로젝트 (선택, 예: VOC 재현 AI)"
            className="flex-1 min-w-[12rem] px-3 py-2 border border-gray-300 rounded-lg text-sm"
          />
          <datalist id="work-log-project-options">
            {projectOptions.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
        </div>

        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="한 줄 제목 (예: VOC 재현 AI 설계)"
          className="w-full px-3 py-2 border border-gray-300 rounded-lg text-base"
          autoFocus={!initial}
        />

        <MarkdownEditor value={summary} onChange={setSummary} placeholder="한 일 / 결정·알게 된 것 / 다음 할 일" />

        <div className="space-y-2">
          <p className="text-sm font-semibold text-gray-700">문서·링크</p>
          {links.map((link, i) => (
            <div key={i} className="flex gap-2">
              <input
                type="text"
                value={link.label}
                onChange={(e) => updateLink(i, 'label', e.target.value)}
                placeholder="이름"
                className="w-1/3 px-3 py-1.5 border border-gray-300 rounded-lg text-sm"
              />
              <input
                type="url"
                value={link.url}
                onChange={(e) => updateLink(i, 'url', e.target.value)}
                placeholder="https://"
                className="flex-1 px-3 py-1.5 border border-gray-300 rounded-lg text-sm"
              />
              <button
                type="button"
                onClick={() => setLinks((prev) => prev.filter((_, idx) => idx !== i))}
                className="px-2 text-gray-400 hover:text-red-500"
                aria-label="링크 삭제"
              >
                ✕
              </button>
            </div>
          ))}
          <button
            type="button"
            onClick={() => setLinks((prev) => [...prev, { label: '', url: '' }])}
            className="text-sm text-sky-600 hover:underline"
          >
            + 링크 추가
          </button>
        </div>

        <div>
          <p className="text-sm font-semibold text-gray-700 mb-1">태그</p>
          <input
            type="text"
            value={tagsText}
            onChange={(e) => setTagsText(e.target.value)}
            placeholder="쉼표로 구분 (예: VOC, Loki)"
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
          />
        </div>

        <div className="flex items-center gap-2 pt-2">
          {onDelete &&
            (confirmDelete ? (
              <button
                type="button"
                onClick={onDelete}
                className="px-4 py-2 rounded-lg bg-red-500 text-white text-sm font-medium hover:bg-red-600"
              >
                정말 삭제
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="px-4 py-2 rounded-lg border border-red-200 text-red-500 text-sm hover:bg-red-50"
              >
                삭제
              </button>
            ))}
          <p className="flex-1 text-xs text-red-500">{confirmDelete && deleteNotice}</p>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-gray-300 text-gray-700 text-sm hover:bg-gray-50"
          >
            취소
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || !title.trim()}
            className="px-5 py-2 rounded-lg bg-gray-800 text-white text-sm font-medium hover:bg-gray-900 disabled:opacity-40"
          >
            {saving ? '저장 중…' : '저장'}
          </button>
        </div>
      </div>
    </div>
  )
}
