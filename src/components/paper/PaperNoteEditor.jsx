import { isNativeApp } from '../../utils/platform.js'
import { useState, useEffect, useRef, useCallback } from 'react'
import { fetchPaperNote, updatePaperNote, buildPaperReaderUrl } from '../../services/paperNoteService.js'
import PaperPdfPanel from './PaperPdfPanel.jsx'
import {
  PAPER_READ_STAGES,
  PAPER_NEXT_ACTIONS,
  PAPER_TYPES,
  PAPER_FIGURE_CHECKS,
  PAPER_NOTE_SECTIONS,
  PAPER_READING_GUIDE,
} from '../../constants/paperNotes.js'

/** 입력이 멈춘 뒤 자동 저장까지 대기 시간 (ms) */
const AUTOSAVE_DELAY_MS = 800

const inputClass =
  'w-full text-sm border border-gray-200 rounded-lg px-3 py-2 bg-white focus:outline-none focus:ring-1 focus:ring-indigo-300'

/** 오늘 날짜 (로컬 기준 YYYY-MM-DD) */
function todayString() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/**
 * DB 행 → 편집용 상태
 * @param {Object} row
 */
function rowToDraft(row) {
  return {
    title: row.title ?? '',
    authors: row.authors ?? '',
    venue: row.venue ?? '',
    pubYear: row.pub_year ?? '',
    url: row.url ?? '',
    readStage: row.read_stage ?? 0,
    readDates: row.read_dates ?? {},
    nextAction: row.next_action ?? '',
    paperType: row.paper_type ?? '',
    researchTopic: row.research_topic ?? '',
    relevance: row.relevance ?? 0,
    clarity: row.clarity ?? 0,
    summary: row.summary ?? '',
    citedPapers: row.cited_papers ?? '',
    keyAuthors: row.key_authors ?? '',
    sections: row.sections ?? {},
    // 서버(PDF 가져오기·연결 해제)에서만 바뀌므로 자동 저장 대상이 아니다
    notebookId: row.notebook_id ?? null,
    // 읽기 화면에서만 바뀌는 값 (표시용)
    paragraphCount: row.paragraph_count ?? 0,
    readProgress: row.read_progress ?? 0,
    translatedAt: row.translated_at ?? null,
    ipadMaxPage: row.ipad_max_page ?? null,
    ipadPageCount: row.ipad_page_count ?? null,
  }
}

/**
 * 편집 값 → DB에 보낼 값 (빈 선택값은 null)
 * @param {string} field
 * @param {any} value
 */
function normalizeForSave(field, value) {
  if (field === 'pubYear') {
    const year = parseInt(value, 10)
    return Number.isFinite(year) ? year : null
  }
  if (field === 'nextAction' || field === 'paperType') return value || null
  return value
}

/**
 * 별점 입력 (0 = 미평가, 같은 별을 다시 누르면 0으로)
 * @param {{ value: number, onChange: (v: number) => void, label: string }} props
 */
function StarRating({ value, onChange, label }) {
  return (
    <div className="flex items-center gap-0.5" role="radiogroup" aria-label={label}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          onClick={() => onChange(value === n ? 0 : n)}
          className={`text-lg leading-none ${n <= value ? 'text-amber-400' : 'text-gray-200 hover:text-amber-200'}`}
          aria-label={`${label} ${n}점`}
        >
          ★
        </button>
      ))}
    </div>
  )
}

/**
 * 내용에 맞춰 높이가 늘어나는 textarea
 * @param {{ value: string, onChange: (v: string) => void, rows?: number, placeholder?: string }} props
 */
function AutoTextarea({ value, onChange, rows = 2, placeholder }) {
  const ref = useRef(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [value])
  return (
    <textarea
      ref={ref}
      value={value}
      rows={rows}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      className={`${inputClass} resize-none leading-relaxed`}
    />
  )
}

/**
 * 논문 노트 편집 화면 (자동 저장)
 * @param {{ noteId: string, topics: string[], onBack: () => void, onSaved: (row: Object) => void, onOpenReader: () => void }} props
 */
export default function PaperNoteEditor({ noteId, topics, onBack, onSaved, onOpenReader }) {
  const [draft, setDraft] = useState(null)
  const [loadError, setLoadError] = useState('')
  // idle | pending | saving | saved | error
  const [saveState, setSaveState] = useState('idle')
  const [showGuide, setShowGuide] = useState(true)

  // 아직 저장하지 않은 변경 필드 (여러 번 입력해도 한 번에 저장)
  const pendingRef = useRef({})
  const timerRef = useRef(null)
  const onSavedRef = useRef(onSaved)
  onSavedRef.current = onSaved

  useEffect(() => {
    let cancelled = false
    setDraft(null)
    setLoadError('')
    fetchPaperNote(noteId)
      .then((row) => {
        if (!cancelled) setDraft(rowToDraft(row))
      })
      .catch((e) => {
        if (!cancelled) setLoadError(e.message)
      })
    return () => {
      cancelled = true
    }
  }, [noteId])

  /** 쌓인 변경을 저장 */
  const flush = useCallback(async () => {
    clearTimeout(timerRef.current)
    const changes = pendingRef.current
    if (Object.keys(changes).length === 0) return
    pendingRef.current = {}
    setSaveState('saving')
    try {
      const row = await updatePaperNote(noteId, changes)
      if (row) onSavedRef.current?.(row)
      // 저장 중에 새로 입력한 게 있으면 pending 유지
      setSaveState(Object.keys(pendingRef.current).length > 0 ? 'pending' : 'saved')
    } catch (e) {
      console.error(e)
      // 실패한 변경은 다시 쌓아 두고 다음 저장 때 재시도
      pendingRef.current = { ...changes, ...pendingRef.current }
      setSaveState('error')
    }
  }, [noteId])

  // 화면을 떠날 때 남은 변경 저장
  useEffect(() => () => {
    flush()
  }, [flush])

  /**
   * 필드 변경 → 상태 반영 + 자동 저장 예약
   * @param {string} field
   * @param {any} value
   */
  const setField = (field, value) => {
    setDraft((prev) => ({ ...prev, [field]: value }))
    pendingRef.current[field] = normalizeForSave(field, value)
    setSaveState('pending')
    clearTimeout(timerRef.current)
    timerRef.current = setTimeout(flush, AUTOSAVE_DELAY_MS)
  }

  /** sections(jsonb) 안의 값 변경 — 객체 전체를 저장한다 */
  const setSection = (key, value) => {
    setField('sections', { ...draft.sections, [key]: value })
  }

  const setFigureCheck = (key, checked) => {
    setSection('figure_check', { ...(draft.sections.figure_check ?? {}), [key]: checked })
  }

  /** 읽기 단계 선택 — 처음 완료한 차수면 오늘 날짜를 자동 기록 */
  const handleStageChange = (stage) => {
    setField('readStage', stage)
    if (stage > 0 && !draft.readDates[stage]) {
      setField('readDates', { ...draft.readDates, [stage]: todayString() })
    }
  }

  /** 차수별 날짜 직접 수정 (비우면 삭제) */
  const setReadDate = (stage, value) => {
    const next = { ...draft.readDates }
    if (value) next[stage] = value
    else delete next[stage]
    setField('readDates', next)
  }

  /** 필기 노트가 연결·해제되면 화면과 목록 행을 갱신 */
  const handleNotebookChange = async (notebookId) => {
    setDraft((prev) => ({ ...prev, notebookId }))
    try {
      onSavedRef.current?.(await fetchPaperNote(noteId))
    } catch (e) {
      console.error(e)
    }
  }

  const handleBack = async () => {
    await flush()
    onBack()
  }

  if (loadError) {
    return (
      <div className="py-16 text-center text-sm text-red-500">
        {loadError}
        <div className="mt-3">
          <button onClick={onBack} className="text-indigo-600 text-sm">← 목록으로</button>
        </div>
      </div>
    )
  }
  if (!draft) {
    return <div className="py-16 text-center text-sm text-gray-400">불러오는 중...</div>
  }

  // 지금 진행 중인 차수 (완료 단계 + 1, 최대 3)
  const currentStage = Math.min(draft.readStage + 1, 3)
  const saveLabel = {
    idle: '',
    pending: '입력 중…',
    saving: '저장 중…',
    saved: '저장됨',
    error: '저장 실패 — 다시 입력하면 재시도',
  }[saveState]

  return (
    <div className="pb-16">
      {/* 상단 바 */}
      <div className="flex items-center gap-3 pb-4">
        <button onClick={handleBack} className="text-sm text-indigo-600 hover:text-indigo-800">
          ← 목록
        </button>
        <span className={`text-xs ${saveState === 'error' ? 'text-red-500' : 'text-gray-400'}`}>{saveLabel}</span>
        <button
          onClick={() => setShowGuide((v) => !v)}
          className="ml-auto text-xs border border-gray-200 rounded-full px-3 py-1 text-gray-500 hover:bg-gray-50"
        >
          {showGuide ? '읽기 가이드 숨기기' : '읽기 가이드 보기'}
        </button>
      </div>

      <div className="flex flex-col lg:flex-row gap-6">
        <div className="flex-1 min-w-0 space-y-5">
          {/* 제목·서지 정보 */}
          <div className="bg-white border border-gray-100 rounded-xl p-5 space-y-3">
            <input
              value={draft.title}
              onChange={(e) => setField('title', e.target.value)}
              placeholder="논문 제목"
              className="w-full text-xl font-semibold text-gray-800 border-0 border-b border-gray-100 pb-2 focus:outline-none focus:border-indigo-300"
            />
            <div className="grid grid-cols-1 gap-3">
              <div className="flex gap-2 min-w-0">
                <input value={draft.url} onChange={(e) => setField('url', e.target.value)} placeholder="링크 (arXiv, DOI 등)" className={`${inputClass} min-w-0`} />
                {/^https?:\/\//.test(draft.url) && (
                  <a
                    href={draft.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="shrink-0 text-sm text-indigo-600 border border-indigo-100 rounded-lg px-3 py-2 hover:bg-indigo-50"
                  >
                    열기
                  </a>
                )}
              </div>
            </div>
          </div>

          {/* PDF · iPad 필기 */}
          <PaperPdfPanel
            paperNoteId={noteId}
            notebookId={draft.notebookId}
            url={draft.url}
            beforeImport={flush}
            onNotebookChange={handleNotebookChange}
          />

          {/* 번역 · 읽기 */}
          <section className="bg-white border border-gray-100 rounded-xl p-5 flex items-center gap-4 flex-wrap">
            <div className="min-w-0 flex-1">
              <h3 className="text-base font-semibold text-gray-800">번역 · 읽기</h3>
              <p className="text-xs text-gray-400 mt-0.5">
                {draft.paragraphCount === 0
                  ? '본문을 문단별로 가져와 한국어로 번역하고, 어디까지 읽었는지 기록해요'
                  : `문단 ${draft.paragraphCount}개 · ${draft.translatedAt ? '번역 완료' : '번역 중'} · ${draft.readProgress}% 읽음`}
              </p>
              {draft.paragraphCount > 0 && (
                <div className="h-1.5 bg-gray-100 rounded-full mt-2 overflow-hidden max-w-xs">
                  <div className="h-full bg-indigo-500" style={{ width: `${draft.readProgress}%` }} />
                </div>
              )}
              {draft.ipadMaxPage && (
                <p className="text-xs text-amber-700 mt-1.5">
                  📓 iPad에서 p.{draft.ipadMaxPage}/{draft.ipadPageCount ?? '?'}까지 봤어요
                </p>
              )}
            </div>
            {!isNativeApp() && <button
              onClick={async () => {
                await flush()
                window.open(buildPaperReaderUrl(noteId), '_blank', 'noopener')
              }}
              className="text-sm rounded-lg px-3 py-2 border border-gray-200 text-gray-600 hover:bg-gray-50 shrink-0"
              title="논문 보기 화면을 새 탭으로 열기"
            >
              새 탭 ↗
            </button>}
            <button
              onClick={async () => {
                await flush()
                onOpenReader()
              }}
              className="text-sm rounded-lg px-4 py-2 bg-indigo-600 text-white hover:bg-indigo-700 shrink-0"
            >
              {draft.paragraphCount === 0 ? '읽기 화면 열기' : draft.readProgress > 0 ? '이어 읽기' : '읽기 시작'}
            </button>
          </section>

          {/* 진행 상태 · 분류 */}
          <div className="bg-white border border-gray-100 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <p className="text-xs text-gray-400 mb-1.5">읽기 단계</p>
              <div className="flex flex-wrap gap-1.5">
                {PAPER_READ_STAGES.map((s) => (
                  <button
                    key={s.value}
                    onClick={() => handleStageChange(s.value)}
                    className={`text-sm rounded-full px-3 py-1 border transition-colors ${
                      draft.readStage === s.value
                        ? 'bg-indigo-600 border-indigo-600 text-white'
                        : 'border-gray-200 text-gray-500 hover:bg-gray-50'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
              {/* 차수별 읽은 날짜 (단계를 고르면 자동 기록, 직접 수정 가능) */}
              <div className="grid grid-cols-3 gap-2 mt-3">
                {[1, 2, 3].map((stage) => (
                  <label key={stage} className="block min-w-0">
                    <span className="text-[11px] text-gray-400">{stage}차 읽은 날</span>
                    <input
                      type="date"
                      value={draft.readDates[stage] ?? ''}
                      onChange={(e) => setReadDate(stage, e.target.value)}
                      className={`${inputClass} min-w-0 mt-0.5 px-2 py-1.5`}
                    />
                  </label>
                ))}
              </div>
            </div>
            <label className="block">
              <span className="text-xs text-gray-400">다음 할 일</span>
              <select value={draft.nextAction} onChange={(e) => setField('nextAction', e.target.value)} className={`${inputClass} mt-1`}>
                <option value="">선택 안 함</option>
                {PAPER_NEXT_ACTIONS.map((a) => (
                  <option key={a.value} value={a.value}>{a.label}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-xs text-gray-400">유형 (Category)</span>
              <select value={draft.paperType} onChange={(e) => setField('paperType', e.target.value)} className={`${inputClass} mt-1`}>
                <option value="">선택 안 함</option>
                {PAPER_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-xs text-gray-400">내 연구</span>
              <input
                value={draft.researchTopic}
                onChange={(e) => setField('researchTopic', e.target.value)}
                placeholder="예: AGORA"
                list="paper-note-topics"
                className={`${inputClass} mt-1`}
              />
              <datalist id="paper-note-topics">
                {topics.map((t) => (
                  <option key={t} value={t} />
                ))}
              </datalist>
            </label>
            <div>
              <span className="text-xs text-gray-400">내 연구 관련도</span>
              <div className="mt-2">
                <StarRating value={draft.relevance} onChange={(v) => setField('relevance', v)} label="관련도" />
              </div>
            </div>
          </div>

          {/* 한 줄 요약 */}
          <div className="bg-indigo-50/60 border border-indigo-100 rounded-xl p-5">
            <p className="text-sm font-semibold text-indigo-900">한 줄 요약</p>
            <p className="text-xs text-indigo-400 mb-2">2차가 끝나면 남에게 설명하듯 한 문장으로</p>
            <AutoTextarea value={draft.summary} onChange={(v) => setField('summary', v)} rows={2} />
          </div>

          {/* 섹션: 문제 / 방법 / 평가 / 내 연구 / 한계 / 맥락 */}
          {PAPER_NOTE_SECTIONS.map((section) => {
            const isLater = section.stage > currentStage
            return (
              <section
                key={section.id}
                className={`bg-white border rounded-xl p-5 transition-opacity ${
                  section.stage === currentStage ? 'border-indigo-200' : 'border-gray-100'
                } ${isLater ? 'opacity-60 focus-within:opacity-100' : ''}`}
              >
                <div className="flex items-baseline gap-2 mb-3 flex-wrap">
                  <h3 className="text-base font-semibold text-gray-800">
                    {section.number}. {section.title}
                  </h3>
                  <span className="text-xs text-gray-400">{section.stageHint}</span>
                  {section.c5 && (
                    <span className="ml-auto text-[11px] rounded-full bg-gray-100 text-gray-500 px-2 py-0.5">5C · {section.c5}</span>
                  )}
                </div>
                <div className="space-y-3">
                  {section.fields.map((f) => (
                    <label key={f.key} className="block">
                      <span className="text-xs text-gray-500">{f.label}</span>
                      <div className="mt-1">
                        <AutoTextarea value={draft.sections[f.key] ?? ''} onChange={(v) => setSection(f.key, v)} rows={f.rows} />
                      </div>
                    </label>
                  ))}
                  {section.figureCheck && (
                    <div>
                      <span className="text-xs text-gray-500">그림·표 점검</span>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 mt-1">
                        {PAPER_FIGURE_CHECKS.map((c) => (
                          <label key={c.key} className="flex items-center gap-1.5 text-sm text-gray-600">
                            <input
                              type="checkbox"
                              checked={Boolean(draft.sections.figure_check?.[c.key])}
                              onChange={(e) => setFigureCheck(c.key, e.target.checked)}
                              className="accent-indigo-600"
                            />
                            {c.label}
                          </label>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </section>
            )
          })}

          {/* 문헌 조사 색인 */}
          <section className="bg-white border border-gray-100 rounded-xl p-5">
            <div className="flex items-baseline gap-2 mb-3">
              <h3 className="text-base font-semibold text-gray-800">문헌 조사 색인</h3>
              <span className="text-xs text-gray-400">줄바꿈이나 쉼표로 구분 — 여러 노트에 반복 등장하면 목록에서 알려줘요</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block">
                <span className="text-xs text-gray-500">인용한 핵심 논문</span>
                <div className="mt-1">
                  <AutoTextarea value={draft.citedPapers} onChange={(v) => setField('citedPapers', v)} rows={3} />
                </div>
              </label>
              <label className="block">
                <span className="text-xs text-gray-500">주요 저자</span>
                <div className="mt-1">
                  <AutoTextarea value={draft.keyAuthors} onChange={(v) => setField('keyAuthors', v)} rows={3} />
                </div>
              </label>
            </div>
          </section>

          {/* 명료성 */}
          <section className="bg-white border border-gray-100 rounded-xl p-5">
            <div className="flex items-center gap-3 mb-2">
              <h3 className="text-base font-semibold text-gray-800">명료성</h3>
              <span className="text-[11px] rounded-full bg-gray-100 text-gray-500 px-2 py-0.5">5C · Clarity</span>
              <StarRating value={draft.clarity} onChange={(v) => setField('clarity', v)} label="명료성" />
            </div>
            <AutoTextarea
              value={draft.sections.clarity_note ?? ''}
              onChange={(v) => setSection('clarity_note', v)}
              rows={1}
              placeholder="잘 쓰인 글인가? 짧은 코멘트"
            />
          </section>
        </div>

        {/* 읽기 가이드 */}
        {showGuide && (
          <aside className="lg:w-72 lg:shrink-0">
            <div className="lg:sticky lg:top-4 space-y-3">
              {PAPER_READING_GUIDE.map((g) => {
                const done = draft.readStage >= g.stage
                const active = g.stage === currentStage && !done
                return (
                  <div
                    key={g.stage}
                    className={`rounded-xl border p-4 ${
                      active ? 'border-indigo-200 bg-indigo-50/50' : 'border-gray-100 bg-white'
                    } ${done ? 'opacity-60' : ''}`}
                  >
                    <div className="flex items-baseline gap-2">
                      <p className="text-sm font-semibold text-gray-800">{done ? '✓ ' : ''}{g.title}</p>
                      <span className="text-[11px] text-gray-400">{g.time}</span>
                    </div>
                    {(active || !done) && (
                      <>
                        <ul className="mt-2 space-y-1">
                          {g.todos.map((t) => (
                            <li key={t} className="text-xs text-gray-600 flex gap-1.5">
                              <span className="text-gray-300">•</span>
                              {t}
                            </li>
                          ))}
                        </ul>
                        <p className="mt-2 text-xs text-indigo-700">{g.goal}</p>
                      </>
                    )}
                  </div>
                )
              })}
              <div className="rounded-xl border border-gray-100 bg-white p-4">
                <p className="text-sm font-semibold text-gray-800">끝나면 답할 5C</p>
                <ul className="mt-2 space-y-1 text-xs text-gray-600">
                  <li><b>Category</b> 유형 — 측정·분석·프로토타입?</li>
                  <li><b>Context</b> 맥락 — 어떤 논문·이론과 연결?</li>
                  <li><b>Correctness</b> 타당성 — 가정이 타당한가?</li>
                  <li><b>Contributions</b> 기여 — 주요 기여는?</li>
                  <li><b>Clarity</b> 명료성 — 잘 쓰인 글인가?</li>
                </ul>
              </div>
            </div>
          </aside>
        )}
      </div>
    </div>
  )
}
