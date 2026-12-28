import { isNativeApp } from '../../utils/platform.js'
import { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { extractPaperText, fetchParagraphs, translateRemaining } from '../../services/paperReaderService.js'
import { fetchPaperNote, updatePaperNote, buildPaperReaderUrl } from '../../services/paperNoteService.js'
import { PAPER_TRANSLATION_TOKEN_COST } from '../../constants/aiTokenSettings.js'
import PaperSidePanel from './PaperSidePanel.jsx'

const SIDE_PANEL_STORAGE_KEY = 'paperReader.sidePanel'

function readStoredSidePanel() {
  try {
    return localStorage.getItem(SIDE_PANEL_STORAGE_KEY) !== 'off'
  } catch {
    return true
  }
}

/**
 * 마지막으로 본 시각을 '방금 전 / 3시간 전 / 12.07' 처럼
 * @param {string | null} iso
 */
function formatSeenAt(iso) {
  if (!iso) return ''
  const diffMin = Math.floor((Date.now() - new Date(iso).getTime()) / 60000)
  if (diffMin < 1) return '방금 전'
  if (diffMin < 60) return `${diffMin}분 전`
  if (diffMin < 60 * 24) return `${Math.floor(diffMin / 60)}시간 전`
  const d = new Date(iso)
  return `${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`
}

/** 보기 모드 */
const VIEW_MODES = [
  { id: 'ko', label: '번역' },
  { id: 'both', label: '나란히' },
  { id: 'en', label: '원문' },
]
const VIEW_MODE_STORAGE_KEY = 'paperReader.viewMode'
/** 스크롤이 멈춘 뒤 읽기 위치 저장까지 대기 (ms) */
const POSITION_SAVE_DELAY_MS = 1500

function readStoredViewMode() {
  try {
    const value = localStorage.getItem(VIEW_MODE_STORAGE_KEY)
    return VIEW_MODES.some((m) => m.id === value) ? value : 'ko'
  } catch {
    return 'ko'
  }
}

const SOURCE_LABELS = { arxiv_html: 'arXiv HTML', pdf: 'PDF' }

/**
 * 논문 읽기 화면 — 원문/번역 보기, 이어서 번역, 읽은 위치·책갈피 자동 저장
 * @param {{ noteId: string, onBack: () => void, onSaved: (row: Object) => void }} props
 */
export default function PaperReader({ noteId, onBack, onSaved }) {
  const [note, setNote] = useState(null)
  const [paragraphs, setParagraphs] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [extracting, setExtracting] = useState(false)
  const [confirmReextract, setConfirmReextract] = useState(false)
  const [translating, setTranslating] = useState(false)
  const [viewMode, setViewMode] = useState(readStoredViewMode)
  const [currentIdx, setCurrentIdx] = useState(0)
  // 옆 패널 (iPad 필기 · PDF)
  const [sidePanelOn, setSidePanelOn] = useState(readStoredSidePanel)
  const [sidePage, setSidePage] = useState(1)
  // true면 읽는 문단의 쪽을 따라 옆 패널 쪽이 바뀐다 (직접 넘기면 꺼짐)
  const [followParagraph, setFollowParagraph] = useState(true)

  const abortRef = useRef(null)
  const paragraphRefs = useRef(new Map())
  const restoredRef = useRef(false)
  const saveTimerRef = useRef(null)
  const pendingPositionRef = useRef(null)
  const onSavedRef = useRef(onSaved)
  onSavedRef.current = onSaved

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [row, rows] = await Promise.all([fetchPaperNote(noteId), fetchParagraphs(noteId)])
      setNote(row)
      setParagraphs(rows)
      setCurrentIdx(row.read_position ?? 0)
      // 쪽 정보가 있는 문단이면 그 쪽, 아니면 iPad에서 보던 쪽부터
      setSidePage(rows[row.read_position ?? 0]?.page ?? row.ipad_page ?? 1)
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }, [noteId])

  useEffect(() => {
    load()
  }, [load])

  // ───────── 읽기 위치 저장 ─────────

  const flushPosition = useCallback(async () => {
    clearTimeout(saveTimerRef.current)
    const changes = pendingPositionRef.current
    if (!changes) return
    pendingPositionRef.current = null
    try {
      const row = await updatePaperNote(noteId, changes)
      if (row) onSavedRef.current?.(row)
    } catch (e) {
      console.error('읽기 위치 저장 실패:', e)
    }
  }, [noteId])

  /** @param {Record<string, any>} changes */
  const queueSave = useCallback(
    (changes) => {
      pendingPositionRef.current = { ...pendingPositionRef.current, ...changes }
      clearTimeout(saveTimerRef.current)
      saveTimerRef.current = setTimeout(flushPosition, POSITION_SAVE_DELAY_MS)
    },
    [flushPosition],
  )

  // 화면을 떠날 때: 남은 위치 저장 + 진행 중인 번역 중단
  useEffect(
    () => () => {
      flushPosition()
      abortRef.current?.abort()
    },
    [flushPosition],
  )

  // 화면 맨 위에 걸친 문단을 '지금 읽는 문단'으로 본다
  useEffect(() => {
    if (paragraphs.length === 0) return
    const visible = new Set()
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const idx = Number(entry.target.dataset.idx)
          if (entry.isIntersecting) visible.add(idx)
          else visible.delete(idx)
        }
        if (visible.size > 0) setCurrentIdx(Math.min(...visible))
      },
      // 화면 위쪽 40% 영역에 들어온 문단만 센다
      { rootMargin: '0px 0px -60% 0px' },
    )
    paragraphRefs.current.forEach((el) => observer.observe(el))
    return () => observer.disconnect()
  }, [paragraphs.length, viewMode])

  // 처음 열 때 마지막 위치로 이동
  useEffect(() => {
    if (restoredRef.current || !note || paragraphs.length === 0) return
    restoredRef.current = true
    const target = paragraphRefs.current.get(note.read_position ?? 0)
    if (target && note.read_position > 0) target.scrollIntoView({ block: 'start' })
  }, [note, paragraphs.length])

  // 위치가 바뀌면 저장 예약 (가장 멀리 읽은 %는 줄어들지 않음)
  useEffect(() => {
    if (!note || paragraphs.length === 0 || !restoredRef.current) return
    if (currentIdx === note.read_position && pendingPositionRef.current === null) return
    const percent = Math.round(((currentIdx + 1) / paragraphs.length) * 100)
    const readProgress = Math.max(note.read_progress ?? 0, percent)
    setNote((prev) => ({ ...prev, read_position: currentIdx, read_progress: readProgress }))
    queueSave({ readPosition: currentIdx, readProgress })
  }, [currentIdx]) // eslint-disable-line react-hooks/exhaustive-deps

  // 읽는 문단이 바뀌면 옆 패널도 그 문단의 PDF 쪽으로
  useEffect(() => {
    if (!followParagraph) return
    const page = paragraphs[currentIdx]?.page
    if (page) setSidePage(page)
  }, [currentIdx, followParagraph, paragraphs])

  /** 옆 패널 쪽 직접 이동 (문단 따라가기 끔) */
  const goToSidePage = (page) => {
    setFollowParagraph(false)
    setSidePage(Math.max(1, page))
  }

  const toggleSidePanel = () => {
    setSidePanelOn((on) => {
      try {
        localStorage.setItem(SIDE_PANEL_STORAGE_KEY, on ? 'off' : 'on')
      } catch {
        // 저장 실패해도 토글은 동작
      }
      return !on
    })
  }

  const openInNewTab = async () => {
    await flushPosition()
    window.open(buildPaperReaderUrl(noteId), '_blank', 'noopener')
  }

  const toggleBookmark = (idx) => {
    const bookmarkIdx = note.bookmark_idx === idx ? null : idx
    setNote((prev) => ({ ...prev, bookmark_idx: bookmarkIdx }))
    queueSave({ bookmarkIdx })
    flushPosition()
  }

  const scrollToIdx = (idx) => paragraphRefs.current.get(idx)?.scrollIntoView({ behavior: 'smooth', block: 'start' })

  // ───────── 본문 추출 · 번역 ─────────

  const handleExtract = async () => {
    setExtracting(true)
    setError('')
    setConfirmReextract(false)
    try {
      await extractPaperText(noteId)
      restoredRef.current = false
      await load()
      onSavedRef.current?.(await fetchPaperNote(noteId))
    } catch (e) {
      setError(e.message)
    } finally {
      setExtracting(false)
    }
  }

  const handleTranslate = async () => {
    const controller = new AbortController()
    abortRef.current = controller
    setTranslating(true)
    setError('')
    try {
      const result = await translateRemaining({
        paperNoteId: noteId,
        paragraphs,
        alreadyCharged: Boolean(note.translated_at),
        signal: controller.signal,
        onBatchDone: (rows) => {
          const byId = new Map(rows.map((r) => [r.id, r.translated]))
          setParagraphs((prev) => prev.map((p) => (byId.has(p.id) ? { ...p, translated: byId.get(p.id) } : p)))
        },
      })
      if (result.translatedAt) {
        setNote((prev) => ({ ...prev, translated_at: result.translatedAt }))
        onSavedRef.current?.(await fetchPaperNote(noteId))
      }
    } catch (e) {
      setError(e.message)
    } finally {
      setTranslating(false)
      abortRef.current = null
    }
  }

  const changeViewMode = (mode) => {
    setViewMode(mode)
    try {
      localStorage.setItem(VIEW_MODE_STORAGE_KEY, mode)
    } catch {
      // 저장 실패해도 보기는 바뀜
    }
  }

  const translatedCount = useMemo(() => paragraphs.filter((p) => p.translated).length, [paragraphs])
  const allTranslated = paragraphs.length > 0 && translatedCount === paragraphs.length

  const handleBack = async () => {
    abortRef.current?.abort()
    await flushPosition()
    onBack()
  }

  // ───────── 화면 ─────────

  if (loading && !note) return <div className="py-16 text-center text-sm text-gray-400">불러오는 중...</div>

  const percentHere = paragraphs.length ? Math.round(((currentIdx + 1) / paragraphs.length) * 100) : 0

  return (
    <div className="pb-24">
      {/* 상단 고정 바 */}
      <div className="sticky top-0 z-10 -mx-2 px-2 pt-2 pb-3 bg-white/95 backdrop-blur border-b border-gray-100">
        <div className="flex items-center gap-2 flex-wrap">
          <button onClick={handleBack} className="text-sm text-indigo-600 hover:text-indigo-800 shrink-0">
            ← 노트
          </button>
          <p className="text-sm font-medium text-gray-800 truncate min-w-0 flex-1">{note?.title || '제목 없음'}</p>
          <button
            onClick={toggleSidePanel}
            className={`hidden md:block text-xs rounded-full px-3 py-1 border shrink-0 ${sidePanelOn ? 'border-indigo-200 text-indigo-600 bg-indigo-50' : 'border-gray-200 text-gray-500'}`}
          >
            ✍️ 필기 패널
          </button>
          {!isNativeApp() && (
            <button
              onClick={openInNewTab}
              className="text-xs rounded-full px-3 py-1 border border-gray-200 text-gray-500 hover:bg-gray-50 shrink-0"
              title="이 논문 보기 화면을 새 탭으로 열기"
            >
              새 탭 ↗
            </button>
          )}
          {paragraphs.length > 0 && (
            <div className="flex rounded-full border border-gray-200 overflow-hidden shrink-0">
              {VIEW_MODES.map((m) => (
                <button
                  key={m.id}
                  onClick={() => changeViewMode(m.id)}
                  className={`text-xs px-3 py-1 ${viewMode === m.id ? 'bg-gray-800 text-white' : 'text-gray-500 bg-white'} ${m.id === 'both' ? 'hidden md:block' : ''}`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* iPad에서 읽은 쪽 (필기 노트에서 넘긴 쪽) */}
        {note?.ipad_max_page && (
          <div className="flex items-center gap-2 mt-2 text-[11px] text-amber-700">
            <span>
              📓 iPad p.{note.ipad_page}/{note.ipad_page_count ?? '?'} · 최대 p.{note.ipad_max_page}
              {note.ipad_page_count ? ` (${Math.round((note.ipad_max_page / note.ipad_page_count) * 100)}%)` : ''}
            </span>
            <span className="text-gray-400">{formatSeenAt(note.ipad_read_at)}</span>
            {note.notebook_id && (
              <button onClick={() => goToSidePage(note.ipad_page)} className="hidden md:inline text-amber-600 hover:underline">
                그 쪽 보기
              </button>
            )}
          </div>
        )}

        {paragraphs.length > 0 && (
          <>
            {/* 진행률 막대: 진한 색 = 지금 위치, 연한 색 = 가장 멀리 읽은 곳 */}
            <div className="relative h-1.5 bg-gray-100 rounded-full mt-3 overflow-hidden">
              <div className="absolute inset-y-0 left-0 bg-indigo-100" style={{ width: `${note?.read_progress ?? 0}%` }} />
              <div className="absolute inset-y-0 left-0 bg-indigo-500" style={{ width: `${percentHere}%` }} />
            </div>
            <div className="flex items-center gap-3 mt-1.5 text-[11px] text-gray-400 flex-wrap">
              <span>웹 지금 {percentHere}% · 최대 {note?.read_progress ?? 0}%</span>
              {note?.bookmark_idx != null && (
                <button onClick={() => scrollToIdx(note.bookmark_idx)} className="text-amber-600 hover:underline">
                  📍 책갈피로 이동
                </button>
              )}
              <span className="ml-auto">
                번역 {translatedCount}/{paragraphs.length}
                {note?.text_source && ` · ${SOURCE_LABELS[note.text_source] ?? note.text_source}에서 추출`}
              </span>
              {translating ? (
                <button onClick={() => abortRef.current?.abort()} className="text-red-500 hover:underline">
                  번역 멈추기
                </button>
              ) : (
                !allTranslated && (
                  <button onClick={handleTranslate} className="text-indigo-600 font-medium hover:underline">
                    {translatedCount === 0 ? '번역 시작' : '이어서 번역'}
                    {!note?.translated_at && ` (완료 시 ${PAPER_TRANSLATION_TOKEN_COST}토큰)`}
                  </button>
                )
              )}
            </div>
            {translating && (
              <div className="h-1 bg-gray-100 rounded-full mt-2 overflow-hidden">
                <div
                  className="h-full bg-emerald-400 transition-all"
                  style={{ width: `${Math.round((translatedCount / paragraphs.length) * 100)}%` }}
                />
              </div>
            )}
          </>
        )}
      </div>

      {error && <p className="text-sm text-red-500 mt-3">{error}</p>}

      <div className={sidePanelOn ? 'md:grid md:grid-cols-[minmax(0,1fr)_320px] lg:grid-cols-[minmax(0,1fr)_400px] xl:grid-cols-[minmax(0,1fr)_460px] md:gap-5' : ''}>
      <div className="min-w-0">
      {/* 본문이 아직 없을 때 */}
      {paragraphs.length === 0 ? (
        <div className="mt-8 border border-dashed border-gray-200 rounded-xl bg-white px-6 py-12 text-center">
          <p className="text-sm text-gray-700 font-medium">논문 본문을 문단별로 가져와 번역해요</p>
          <p className="text-xs text-gray-400 mt-2 leading-relaxed">
            arXiv 논문은 HTML 버전에서 정확하게 가져오고, 그 밖의 논문은 「PDF · iPad 필기」에서 가져온 PDF를 읽어요.
            <br />
            PDF에서 가져오면 수식·표가 깨질 수 있어요. 그림은 원본 PDF로 확인해 주세요.
          </p>
          <button
            onClick={handleExtract}
            disabled={extracting}
            className="mt-5 text-sm rounded-lg px-5 py-2 bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {extracting ? '본문 가져오는 중…' : '본문 가져오기'}
          </button>
        </div>
      ) : (
        // 앱 테마 배경(어두운 색 등) 위에서도 글씨가 보이도록 본문 뒤에 흰 배경을 깐다
        <article
          className={`mt-6 mx-auto bg-white text-gray-800 rounded-xl border border-gray-100 shadow-sm px-5 py-6 md:px-8 md:py-8 ${viewMode === 'both' ? 'max-w-none' : 'max-w-3xl'}`}
        >
          {paragraphs.map((p) => {
            const isHeading = p.kind === 'heading'
            const isBookmark = note?.bookmark_idx === p.idx
            const ko = p.translated
            return (
              <div
                key={p.id}
                data-idx={p.idx}
                ref={(el) => {
                  if (el) paragraphRefs.current.set(p.idx, el)
                  else paragraphRefs.current.delete(p.idx)
                }}
                className={`group relative scroll-mt-32 ${isHeading ? 'mt-8 mb-3' : 'mb-4'}`}
              >
                <div className={viewMode === 'both' ? 'grid grid-cols-1 md:grid-cols-2 gap-2 md:gap-6' : ''}>
                  {viewMode === 'both' ? (
                    <>
                      <ParagraphText text={p.original} heading={isHeading} lang="en" />
                      <ParagraphText text={ko} heading={isHeading} lang="ko" />
                    </>
                  ) : viewMode === 'ko' ? (
                    // 번역 보기는 번역만 — 아직 번역 안 된 문단은 '번역 전'으로 표시
                    <ParagraphText text={ko} heading={isHeading} lang="ko" />
                  ) : (
                    <ParagraphText text={p.original} heading={isHeading} lang="en" />
                  )}
                </div>

                {/* 쪽 번호 · 책갈피 버튼 */}
                <div className="flex items-center gap-2 mt-1 text-[11px] text-gray-300">
                  {p.page && (
                    <button onClick={() => goToSidePage(p.page)} className="hover:text-indigo-500" title="옆 패널에서 이 쪽 보기">
                      p.{p.page}
                    </button>
                  )}
                  <button
                    onClick={() => toggleBookmark(p.idx)}
                    className={`${isBookmark ? 'text-amber-600' : 'opacity-0 group-hover:opacity-100 hover:text-amber-500'} transition-opacity`}
                  >
                    {isBookmark ? '📍 여기까지 읽음 (해제)' : '📍 여기까지 읽음'}
                  </button>
                </div>
                {isBookmark && <div className="h-px bg-amber-300 mt-2" />}
              </div>
            )
          })}

          {/* 다시 가져오기 */}
          <div className="mt-12 pt-6 border-t border-gray-100 text-center">
            {confirmReextract ? (
              <p className="text-xs text-gray-500">
                번역과 읽은 위치가 모두 지워지고 처음부터 다시 가져와요.{' '}
                <button onClick={handleExtract} disabled={extracting} className="text-red-500 font-medium">
                  {extracting ? '가져오는 중…' : '다시 가져오기'}
                </button>{' '}
                <button onClick={() => setConfirmReextract(false)} className="text-gray-400">
                  취소
                </button>
              </p>
            ) : (
              <button onClick={() => setConfirmReextract(true)} className="text-xs text-gray-400 hover:text-gray-600">
                본문이 이상하게 나뉘었나요? 본문 다시 가져오기
              </button>
            )}
          </div>
        </article>
      )}
      </div>

      {/* 옆 패널: 지금 쪽의 iPad 필기 · PDF (넓은 화면에서만) */}
      {sidePanelOn && (
        <aside className="hidden md:block">
          <div className="sticky top-32 mt-6">
            <PaperSidePanel
              notebookId={note?.notebook_id ?? null}
              page={sidePage}
              following={followParagraph}
              onPageChange={goToSidePage}
              onFollow={() => setFollowParagraph(true)}
              ipadPage={note?.ipad_page ?? null}
            />
          </div>
        </aside>
      )}
      </div>
    </div>
  )
}

/**
 * 문단 하나 (제목이면 굵게)
 * @param {{ text: string | null, heading: boolean, lang: 'ko' | 'en', dim?: boolean }} props
 */
function ParagraphText({ text, heading, lang, dim = false }) {
  if (!text) {
    return <p className="text-sm text-gray-300 italic">번역 전</p>
  }
  if (heading) {
    return (
      <h3 lang={lang} className={`text-lg font-semibold ${dim ? 'text-gray-400' : 'text-gray-900'}`}>
        {text}
      </h3>
    )
  }
  return (
    <p
      lang={lang}
      className={`leading-8 whitespace-pre-wrap break-words ${lang === 'ko' ? 'text-[15px]' : 'text-[15px] font-serif'} ${dim ? 'text-gray-400' : 'text-gray-800'}`}
    >
      {text}
    </p>
  )
}
