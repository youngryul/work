import { useState, useEffect, useCallback, useMemo } from 'react'
import { fetchLinkedNotebook } from '../../services/paperNoteService.js'
import { createNotebookSignedUrls } from '../../services/notebookService.js'

/**
 * 논문 보기 화면 옆 패널: 지금 쪽의 iPad 필기 (필기가 없으면 원본 PDF)
 * - 필기한 쪽은 iPad 앱이 올린 미리보기(PDF + 필기 합성 이미지)를 보여준다
 * - 필기 안 한 쪽은 브라우저 PDF 뷰어로 해당 쪽을 연다 (#page=N)
 * @param {{
 *   notebookId: string | null,
 *   page: number,
 *   following: boolean,
 *   onPageChange: (page: number) => void,
 *   onFollow: () => void,
 *   ipadPage: number | null,
 * }} props
 */
export default function PaperSidePanel({ notebookId, page, following, onPageChange, onFollow, ipadPage }) {
  const [notebook, setNotebook] = useState(null)
  const [urlMap, setUrlMap] = useState({})
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    if (!notebookId) return
    setLoading(true)
    setError('')
    try {
      const data = await fetchLinkedNotebook(notebookId)
      setNotebook(data)
      if (data) setUrlMap(await createNotebookSignedUrls([data.pdf_path, ...data.pages.map((p) => p.preview_path)]))
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }, [notebookId])

  useEffect(() => {
    load()
  }, [load])

  // PDF 쪽 번호(1부터) → 필기 페이지
  const pageByNumber = useMemo(() => {
    const map = new Map()
    for (const p of notebook?.pages ?? []) {
      if (p.pdf_page_index != null) map.set(p.pdf_page_index + 1, p)
    }
    return map
  }, [notebook])

  const pageCount = pageByNumber.size
  const drawnPages = useMemo(
    () => [...pageByNumber.entries()].filter(([, p]) => p.preview_path).map(([n]) => n),
    [pageByNumber],
  )

  if (!notebookId) {
    return (
      <div className="border border-dashed border-gray-200 rounded-xl bg-white px-5 py-10 text-center text-xs text-gray-400 leading-relaxed">
        편집 화면의 「PDF · iPad 필기」에서 PDF를 가져오면
        <br />
        여기에 iPad 필기와 원본 PDF가 함께 보여요.
      </div>
    )
  }
  if (loading && !notebook) return <div className="py-10 text-center text-xs text-gray-400">불러오는 중...</div>
  if (!notebook) return <div className="py-10 text-center text-xs text-gray-400">{error || '필기 노트를 찾을 수 없어요.'}</div>

  const current = Math.min(Math.max(page, 1), Math.max(pageCount, 1))
  const pageRow = pageByNumber.get(current)
  const previewUrl = pageRow?.preview_path ? urlMap[pageRow.preview_path] : null
  const pdfUrl = notebook.pdf_path ? urlMap[notebook.pdf_path] : null

  return (
    <div className="bg-white border border-gray-100 rounded-xl overflow-hidden flex flex-col h-[calc(100vh-9rem)]">
      {/* 쪽 이동 */}
      <div className="flex items-center gap-1.5 px-3 py-2 border-b border-gray-100 text-xs">
        <button
          onClick={() => onPageChange(current - 1)}
          disabled={current <= 1}
          className="px-2 py-0.5 rounded border border-gray-200 text-gray-500 disabled:opacity-30"
          aria-label="이전 쪽"
        >
          ◀
        </button>
        <span className="text-gray-700 font-medium tabular-nums">
          p.{current} / {pageCount}
        </span>
        <button
          onClick={() => onPageChange(current + 1)}
          disabled={current >= pageCount}
          className="px-2 py-0.5 rounded border border-gray-200 text-gray-500 disabled:opacity-30"
          aria-label="다음 쪽"
        >
          ▶
        </button>
        {previewUrl ? (
          <span className="rounded-full bg-indigo-50 text-indigo-600 px-2 py-0.5">✍️ 필기</span>
        ) : (
          <span className="rounded-full bg-gray-100 text-gray-400 px-2 py-0.5">원본 PDF</span>
        )}
        <button onClick={load} disabled={loading} className="ml-auto text-gray-400 hover:text-gray-600 disabled:opacity-40" title="iPad 필기 새로고침">
          {loading ? '…' : '↻'}
        </button>
        {pdfUrl && (
          <a href={`${pdfUrl}#page=${current}`} target="_blank" rel="noopener noreferrer" className="text-indigo-500 hover:text-indigo-700" title="원본 PDF를 새 탭으로">
            ↗
          </a>
        )}
      </div>

      {/* 따라가기 · 빠른 이동 */}
      <div className="flex items-center gap-2 px-3 py-1.5 border-b border-gray-50 text-[11px] text-gray-400 flex-wrap">
        {following ? (
          <span>읽는 문단을 따라 쪽이 바뀌어요</span>
        ) : (
          <button onClick={onFollow} className="text-indigo-500 hover:underline">읽는 문단 따라가기</button>
        )}
        {ipadPage && ipadPage !== current && (
          <button onClick={() => onPageChange(ipadPage)} className="text-amber-600 hover:underline">
            iPad에서 보던 p.{ipadPage}
          </button>
        )}
        {drawnPages.length > 0 && (
          <span className="ml-auto">
            필기한 쪽:{' '}
            {drawnPages.slice(0, 12).map((n) => (
              <button key={n} onClick={() => onPageChange(n)} className={`ml-1 ${n === current ? 'text-indigo-600 font-semibold' : 'hover:text-gray-600'}`}>
                {n}
              </button>
            ))}
            {drawnPages.length > 12 && ' …'}
          </span>
        )}
      </div>

      {/* 본문: 필기 이미지 또는 PDF */}
      <div className="flex-1 min-h-0 bg-gray-50">
        {previewUrl ? (
          <div className="h-full overflow-auto">
            <img src={previewUrl} alt={`p.${current} iPad 필기`} className="w-full" />
          </div>
        ) : pdfUrl ? (
          // 필기가 없는 쪽은 원본 PDF를 그 쪽으로 연다
          // 쪽이 바뀌면 key로 다시 만들어 이동시킨다 (해시만 바꾸면 이동하지 않는 브라우저가 있음)
          <iframe key={current} src={`${pdfUrl}#page=${current}&view=FitH`} title={`p.${current} PDF`} className="w-full h-full border-0 bg-white" />
        ) : (
          <p className="py-10 px-4 text-center text-xs text-gray-400">PDF 주소를 만들지 못했어요. ↻를 눌러 다시 시도해 주세요.</p>
        )}
      </div>
    </div>
  )
}
