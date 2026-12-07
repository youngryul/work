import { useState, useEffect, useRef, useCallback } from 'react'
import { importPaperPdf, fetchLinkedNotebook, unlinkPaperNotebook } from '../../services/paperNoteService.js'
import { createNotebookSignedUrls } from '../../services/notebookService.js'

/**
 * 논문 PDF · iPad 필기 패널
 * - 연결 전: 링크에서 PDF 가져오기 / PDF 파일 올리기 → 필기 노트 생성
 * - 연결 후: 원본 PDF 열기, 필기한 쪽 미리보기, 연결 해제
 * @param {{
 *   paperNoteId: string,
 *   notebookId: string | null,
 *   url: string,
 *   beforeImport: () => Promise<void>,
 *   onNotebookChange: (notebookId: string | null) => void,
 * }} props
 */
export default function PaperPdfPanel({ paperNoteId, notebookId, url, beforeImport, onNotebookChange }) {
  const [notebook, setNotebook] = useState(null)
  const [urlMap, setUrlMap] = useState({})
  const [loading, setLoading] = useState(false)
  // 'url' | 'file' | 'unlink' | null
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState('')
  const [confirmUnlink, setConfirmUnlink] = useState(false)
  const fileInputRef = useRef(null)

  const loadNotebook = useCallback(async () => {
    if (!notebookId) {
      setNotebook(null)
      return
    }
    setLoading(true)
    setError('')
    try {
      const data = await fetchLinkedNotebook(notebookId)
      setNotebook(data)
      if (data) {
        // 서명 URL은 1시간 유효 — 패널을 열 때마다 새로 받는다
        setUrlMap(await createNotebookSignedUrls([data.pdf_path, ...data.pages.map((p) => p.preview_path)]))
      }
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }, [notebookId])

  useEffect(() => {
    loadNotebook()
  }, [loadNotebook])

  /** @param {{ url?: string, file?: File }} source */
  const runImport = async (source) => {
    setBusy(source.file ? 'file' : 'url')
    setError('')
    try {
      // 입력 중인 제목·링크를 먼저 저장 (필기 노트 제목으로 쓰임)
      await beforeImport()
      const result = await importPaperPdf({ paperNoteId, ...source })
      onNotebookChange(result.notebookId)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(null)
    }
  }

  const handleFile = (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (file.type && file.type !== 'application/pdf') {
      setError('PDF 파일만 올릴 수 있어요.')
      return
    }
    runImport({ file })
  }

  const handleUnlink = async () => {
    setBusy('unlink')
    setError('')
    try {
      await unlinkPaperNotebook(paperNoteId)
      setConfirmUnlink(false)
      onNotebookChange(null)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(null)
    }
  }

  const hasUrl = /^https?:\/\//.test(url.trim())
  const drawnPages = notebook?.pages.filter((p) => p.preview_path) ?? []
  const pdfUrl = notebook?.pdf_path ? urlMap[notebook.pdf_path] : null

  return (
    <section className="bg-white border border-gray-100 rounded-xl p-5">
      <div className="flex items-baseline gap-2 mb-3 flex-wrap">
        <h3 className="text-base font-semibold text-gray-800">PDF · iPad 필기</h3>
        <span className="text-xs text-gray-400">PDF로 필기 노트를 만들면 iPad 포실이 앱에서 그 위에 필기할 수 있어요</span>
      </div>

      {!notebookId ? (
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => runImport({ url })}
            disabled={!hasUrl || busy !== null}
            className="text-sm rounded-lg px-4 py-2 bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-40"
            title={hasUrl ? '' : '위 링크 칸에 논문 주소를 먼저 넣어 주세요'}
          >
            {busy === 'url' ? 'PDF 가져오는 중…' : '링크에서 PDF 가져오기'}
          </button>
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={busy !== null}
            className="text-sm rounded-lg px-4 py-2 border border-gray-200 text-gray-600 hover:bg-gray-50 disabled:opacity-40"
          >
            {busy === 'file' ? '올리는 중…' : 'PDF 파일 올리기'}
          </button>
          <input ref={fileInputRef} type="file" accept="application/pdf,.pdf" onChange={handleFile} className="hidden" />
          <p className="w-full text-xs text-gray-400">
            arXiv·OpenReview 페이지 주소는 PDF 주소로 자동으로 바꿔요. 로그인이 필요한 학회 사이트는 PDF를 내려받아 직접 올려 주세요.
          </p>
        </div>
      ) : loading && !notebook ? (
        <p className="text-sm text-gray-400">불러오는 중...</p>
      ) : !notebook ? (
        <p className="text-sm text-gray-400">연결된 필기 노트를 찾을 수 없어요.</p>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-gray-700">
              📓 <b>{notebook.title || '제목 없음'}</b>
              <span className="text-gray-400"> · {notebook.pages.length}쪽 · 필기한 쪽 {drawnPages.length}</span>
            </span>
            <div className="ml-auto flex gap-1.5">
              {pdfUrl && (
                <a
                  href={pdfUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs rounded-full px-3 py-1 border border-indigo-100 text-indigo-600 hover:bg-indigo-50"
                >
                  원본 PDF 열기
                </a>
              )}
              <button
                onClick={loadNotebook}
                disabled={loading}
                className="text-xs rounded-full px-3 py-1 border border-gray-200 text-gray-500 hover:bg-gray-50 disabled:opacity-40"
              >
                {loading ? '새로고침 중…' : '필기 새로고침'}
              </button>
              {confirmUnlink ? (
                <>
                  <button onClick={handleUnlink} disabled={busy !== null} className="text-xs text-red-500 px-2">
                    연결 해제
                  </button>
                  <button onClick={() => setConfirmUnlink(false)} className="text-xs text-gray-400 px-1">
                    취소
                  </button>
                </>
              ) : (
                <button onClick={() => setConfirmUnlink(true)} className="text-xs text-gray-400 hover:text-red-400 px-2">
                  연결 해제
                </button>
              )}
            </div>
          </div>
          {confirmUnlink && (
            <p className="text-xs text-gray-400">연결만 끊기고 필기 노트와 필기는 필기 노트 메뉴에 그대로 남아요.</p>
          )}

          {drawnPages.length === 0 ? (
            <p className="text-xs text-gray-400 border border-dashed border-gray-200 rounded-lg px-4 py-6 text-center">
              iPad 포실이 앱 › 필기 노트에서 「{notebook.title || '제목 없음'}」을 열어 필기해 보세요. 필기한 쪽이 여기에 나타나요.
            </p>
          ) : (
            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2">
              {drawnPages.map((page) => {
                const src = urlMap[page.preview_path]
                return (
                  <a
                    key={page.id}
                    href={src}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block border border-gray-100 rounded-lg overflow-hidden bg-gray-50 hover:border-indigo-200"
                    title={`${(page.pdf_page_index ?? 0) + 1}쪽 크게 보기`}
                  >
                    {src ? (
                      <img src={src} alt={`${(page.pdf_page_index ?? 0) + 1}쪽 필기`} className="w-full aspect-[3/4] object-cover object-top" loading="lazy" />
                    ) : (
                      <div className="aspect-[3/4]" />
                    )}
                    <p className="text-[11px] text-gray-400 text-center py-0.5">{(page.pdf_page_index ?? 0) + 1}쪽</p>
                  </a>
                )
              })}
            </div>
          )}
        </div>
      )}

      {error && <p className="text-sm text-red-500 mt-3">{error}</p>}
    </section>
  )
}
