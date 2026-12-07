import { useState, useEffect, useMemo, useCallback } from 'react'
import ViewPageTitle from '../ViewPageTitle.jsx'
import PaperNoteEditor from './PaperNoteEditor.jsx'
import PaperReader from './PaperReader.jsx'
import {
  fetchPaperNotes,
  createPaperNote,
  deletePaperNote,
  countRepeatedEntries,
} from '../../services/paperNoteService.js'
import {
  PAPER_READ_STAGES,
  PAPER_TYPES,
  PAPER_NEXT_ACTIONS,
  PAPER_TOPIC_FILTER_STORAGE_KEY,
} from '../../constants/paperNotes.js'

/** 전체 연구 필터 값 */
const ALL_TOPICS = '__all__'

const labelOf = (list, value) => list.find((item) => item.value === value)?.label ?? ''

/** 주소의 논문 보기 파라미터 */
function readUrlParams() {
  const params = new URLSearchParams(window.location.search)
  if (params.get('view') !== 'paper-notes') return { paper: null, reader: false }
  return { paper: params.get('paper'), reader: params.get('reader') === '1' }
}

/** localStorage는 사생활 보호 모드 등에서 실패할 수 있어 감싼다 */
function readStoredTopic() {
  try {
    return localStorage.getItem(PAPER_TOPIC_FILTER_STORAGE_KEY) ?? ALL_TOPICS
  } catch {
    return ALL_TOPICS
  }
}

/**
 * 관련도 별 표시
 * @param {{ value: number }} props
 */
function Stars({ value }) {
  if (!value) return <span className="text-gray-300">-</span>
  return <span className="text-amber-400 tracking-tight">{'★'.repeat(value)}<span className="text-gray-200">{'★'.repeat(5 - value)}</span></span>
}

/**
 * 1·2·3차 읽은 날짜 (기록된 차수만, MM.DD)
 * @param {{ dates?: Record<string, string> }} props
 */
function ReadDates({ dates }) {
  const items = [1, 2, 3].filter((stage) => dates?.[stage])
  if (items.length === 0) return null
  return (
    <p className="text-xs text-gray-400 mt-0.5 truncate">
      {items.map((stage) => `${stage}차 ${dates[stage].slice(5).replace('-', '.')}`).join(' · ')}
    </p>
  )
}

/**
 * 반복 등장 항목 카드 (문헌 조사 2단계)
 * @param {{ title: string, items: Array<{ name: string, count: number }>, empty: string }} props
 */
function RepeatedCard({ title, items, empty }) {
  return (
    <div className="bg-white border border-gray-100 rounded-xl p-4">
      <p className="text-sm font-semibold text-gray-800 mb-2">{title}</p>
      {items.length === 0 ? (
        <p className="text-xs text-gray-400">{empty}</p>
      ) : (
        <ul className="space-y-1">
          {items.map((item) => (
            <li key={item.name} className="flex items-center gap-2 text-sm text-gray-700">
              <span className="truncate">{item.name}</span>
              <span className="ml-auto shrink-0 text-xs rounded-full bg-indigo-50 text-indigo-700 px-2 py-0.5">{item.count}편</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/**
 * 논문 노트 메인 화면 (색인 표 + 편집)
 */
export default function PaperNotesView() {
  const [notes, setNotes] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  // 새 탭 주소(?view=paper-notes&paper=ID&reader=1)로 들어오면 그 논문을 바로 연다
  const [openId, setOpenId] = useState(() => readUrlParams().paper)
  // 편집 화면에서 연 읽기 화면 (뒤로 가면 편집 화면으로)
  const [readerOpen, setReaderOpen] = useState(() => Boolean(readUrlParams().paper && readUrlParams().reader))

  // 보고 있는 논문을 주소에 남겨 새로고침해도 같은 화면이 열리게 한다
  useEffect(() => {
    const url = new URL(window.location.href)
    if (openId) {
      url.searchParams.set('view', 'paper-notes')
      url.searchParams.set('paper', openId)
      if (readerOpen) url.searchParams.set('reader', '1')
      else url.searchParams.delete('reader')
    } else {
      url.searchParams.delete('view')
      url.searchParams.delete('paper')
      url.searchParams.delete('reader')
    }
    if (url.href !== window.location.href) window.history.replaceState({}, '', url.href)
  }, [openId, readerOpen])

  // 다른 메뉴로 나가면 주소의 논문 파라미터를 지운다
  useEffect(
    () => () => {
      const url = new URL(window.location.href)
      if (!url.searchParams.has('paper')) return
      ;['view', 'paper', 'reader'].forEach((key) => url.searchParams.delete(key))
      window.history.replaceState({}, '', url.href)
    },
    [],
  )
  const [creating, setCreating] = useState(false)
  const [deletingId, setDeletingId] = useState(null)

  const [topicFilter, setTopicFilter] = useState(readStoredTopic)
  const [stageFilter, setStageFilter] = useState('all')
  const [query, setQuery] = useState('')

  const loadNotes = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setNotes(await fetchPaperNotes())
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadNotes()
  }, [loadNotes])

  // 지금까지 입력한 내 연구 이름 목록
  const topics = useMemo(
    () => [...new Set(notes.map((n) => n.research_topic.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ko')),
    [notes],
  )

  // 저장된 연구 필터가 더 이상 없으면 전체로
  const effectiveTopic = topicFilter === ALL_TOPICS || topics.includes(topicFilter) ? topicFilter : ALL_TOPICS

  const changeTopic = (value) => {
    setTopicFilter(value)
    try {
      localStorage.setItem(PAPER_TOPIC_FILTER_STORAGE_KEY, value)
    } catch {
      // 저장 실패해도 필터는 동작
    }
  }

  // 연구 필터만 적용 (반복 등장 집계는 선택한 연구 범위 안에서)
  const topicNotes = useMemo(
    () => (effectiveTopic === ALL_TOPICS ? notes : notes.filter((n) => n.research_topic.trim() === effectiveTopic)),
    [notes, effectiveTopic],
  )

  const visibleNotes = useMemo(() => {
    const keyword = query.trim().toLowerCase()
    return topicNotes.filter((n) => {
      if (stageFilter !== 'all' && n.read_stage !== Number(stageFilter)) return false
      if (!keyword) return true
      return [n.title, n.authors, n.venue, n.summary, n.key_authors].some((v) => (v ?? '').toLowerCase().includes(keyword))
    })
  }, [topicNotes, stageFilter, query])

  const repeatedPapers = useMemo(() => countRepeatedEntries(topicNotes, 'cited_papers'), [topicNotes])
  const repeatedAuthors = useMemo(() => countRepeatedEntries(topicNotes, 'key_authors'), [topicNotes])

  const stageCounts = useMemo(() => {
    const counts = [0, 0, 0, 0]
    for (const n of topicNotes) counts[n.read_stage] += 1
    return counts
  }, [topicNotes])

  const handleCreate = async () => {
    if (creating) return
    setCreating(true)
    try {
      // 연구 필터를 고른 상태면 그 연구로 미리 채운다
      const row = await createPaperNote({ researchTopic: effectiveTopic === ALL_TOPICS ? '' : effectiveTopic })
      setNotes((prev) => [row, ...prev])
      setOpenId(row.id)
    } catch (e) {
      alert(e.message)
    } finally {
      setCreating(false)
    }
  }

  const handleDelete = async (id) => {
    try {
      await deletePaperNote(id)
      setNotes((prev) => prev.filter((n) => n.id !== id))
    } catch (e) {
      alert(e.message)
    } finally {
      setDeletingId(null)
    }
  }

  // 편집 화면에서 저장되면 목록 행도 갱신 (최근 수정 순 유지)
  const handleSaved = useCallback((row) => {
    setNotes((prev) => [row, ...prev.filter((n) => n.id !== row.id)])
  }, [])

  if (openId && readerOpen) {
    return (
      <div className="max-w-6xl mx-auto p-6">
        <PaperReader noteId={openId} onBack={() => setReaderOpen(false)} onSaved={handleSaved} />
      </div>
    )
  }

  if (openId) {
    return (
      <div className="max-w-6xl mx-auto p-6">
        <PaperNoteEditor
          noteId={openId}
          topics={topics}
          onBack={() => setOpenId(null)}
          onSaved={handleSaved}
          onOpenReader={() => setReaderOpen(true)}
        />
      </div>
    )
  }

  return (
    <div className="max-w-6xl mx-auto p-6">
      <ViewPageTitle icon="📄" title="논문 노트">
        <p className="text-sm text-gray-500">1차 조감도 → 2차 내용 파악 → 3차 깊은 이해. 단계마다 채울 칸이 정해져 있어요.</p>
      </ViewPageTitle>

      {/* 필터 바 */}
      <div className="flex flex-wrap items-center gap-2 pb-4">
        <select
          value={effectiveTopic}
          onChange={(e) => changeTopic(e.target.value)}
          className="text-sm border border-gray-200 rounded-full px-3 py-1.5 bg-white focus:outline-none focus:ring-1 focus:ring-indigo-300"
          aria-label="내 연구 필터"
        >
          <option value={ALL_TOPICS}>모든 연구</option>
          {topics.map((t) => (
            <option key={t} value={t}>{t}</option>
          ))}
        </select>
        <div className="flex gap-1">
          <button
            onClick={() => setStageFilter('all')}
            className={`text-xs rounded-full px-3 py-1.5 border ${stageFilter === 'all' ? 'bg-gray-800 border-gray-800 text-white' : 'border-gray-200 text-gray-500 bg-white'}`}
          >
            전체 {topicNotes.length}
          </button>
          {PAPER_READ_STAGES.map((s) => (
            <button
              key={s.value}
              onClick={() => setStageFilter(String(s.value))}
              className={`text-xs rounded-full px-3 py-1.5 border ${stageFilter === String(s.value) ? 'bg-gray-800 border-gray-800 text-white' : 'border-gray-200 text-gray-500 bg-white'}`}
            >
              {s.short} {stageCounts[s.value]}
            </button>
          ))}
        </div>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="제목·저자·학회 검색"
          className="text-sm border border-gray-200 rounded-full px-3 py-1.5 bg-white focus:outline-none focus:ring-1 focus:ring-indigo-300 flex-1 min-w-[160px]"
        />
        <button
          onClick={handleCreate}
          disabled={creating}
          className="text-sm font-medium rounded-full px-4 py-1.5 bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50"
        >
          {creating ? '만드는 중…' : '+ 새 논문'}
        </button>
      </div>

      {error && <p className="text-sm text-red-500 pb-3">{error}</p>}

      {/* 색인 표 */}
      <div className="bg-white border border-gray-100 rounded-xl overflow-hidden">
        {loading ? (
          <p className="py-16 text-center text-sm text-gray-400">불러오는 중...</p>
        ) : visibleNotes.length === 0 ? (
          <p className="py-16 text-center text-sm text-gray-400">
            {notes.length === 0 ? '첫 논문을 추가해 보세요.' : '조건에 맞는 논문이 없습니다.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-gray-400 border-b border-gray-100">
                  <th className="px-4 py-2.5 font-medium">논문</th>
                  <th className="px-3 py-2.5 font-medium whitespace-nowrap">단계</th>
                  <th className="px-3 py-2.5 font-medium whitespace-nowrap hidden md:table-cell">유형</th>
                  <th className="px-3 py-2.5 font-medium whitespace-nowrap">관련도</th>
                  <th className="px-3 py-2.5 font-medium whitespace-nowrap hidden md:table-cell">내 연구</th>
                  <th className="px-3 py-2.5 font-medium whitespace-nowrap hidden lg:table-cell">학회·연도</th>
                  <th className="w-12" />
                </tr>
              </thead>
              <tbody>
                {visibleNotes.map((n) => {
                  const stage = PAPER_READ_STAGES[n.read_stage] ?? PAPER_READ_STAGES[0]
                  return (
                    <tr
                      key={n.id}
                      onClick={() => setOpenId(n.id)}
                      className="group border-b border-gray-50 last:border-0 hover:bg-indigo-50/40 cursor-pointer"
                    >
                      <td className="px-4 py-3 max-w-md">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <p className={`truncate ${n.title ? 'text-gray-800 font-medium' : 'text-gray-400 italic'}`}>
                            {n.title || '제목 없음'}
                          </p>
                          {/^https?:\/\//.test(n.url) && (
                            <a
                              href={n.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="shrink-0 text-xs text-indigo-500 hover:text-indigo-700"
                              title={n.url}
                              aria-label="논문 링크 열기"
                            >
                              🔗
                            </a>
                          )}
                          {n.notebook_id && (
                            <span className="shrink-0 text-xs" title="iPad 필기 노트 연결됨" aria-label="필기 노트 연결됨">📓</span>
                          )}
                        </div>
                        <ReadDates dates={n.read_dates} />
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <span className={`text-xs rounded-full px-2 py-0.5 ${stage.badge}`}>{stage.short}</span>
                        {n.paragraph_count > 0 && (
                          <span className="ml-1 text-[11px] text-indigo-500" title="웹 읽기 화면에서 가장 멀리 읽은 위치">{n.read_progress}%</span>
                        )}
                        {n.ipad_max_page && (
                          <span className="block text-[11px] text-amber-600 mt-0.5" title="iPad 필기 노트에서 가장 멀리 본 쪽">
                            iPad p.{n.ipad_max_page}/{n.ipad_page_count ?? '?'}
                          </span>
                        )}
                        {n.next_action && (
                          <span className="block text-[11px] text-gray-400 mt-0.5">{labelOf(PAPER_NEXT_ACTIONS, n.next_action)}</span>
                        )}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap text-gray-500 hidden md:table-cell">{labelOf(PAPER_TYPES, n.paper_type) || '-'}</td>
                      <td className="px-3 py-3 whitespace-nowrap"><Stars value={n.relevance} /></td>
                      <td className="px-3 py-3 whitespace-nowrap text-gray-500 hidden md:table-cell">{n.research_topic || '-'}</td>
                      <td className="px-3 py-3 whitespace-nowrap text-gray-500 hidden lg:table-cell">
                        {[n.venue, n.pub_year].filter(Boolean).join(' · ') || '-'}
                      </td>
                      <td className="px-2 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                        {deletingId === n.id ? (
                          <span className="flex gap-1 justify-end">
                            <button onClick={() => handleDelete(n.id)} className="text-xs text-red-500 hover:text-red-700">삭제</button>
                            <button onClick={() => setDeletingId(null)} className="text-xs text-gray-400">취소</button>
                          </span>
                        ) : (
                          <button
                            onClick={() => setDeletingId(n.id)}
                            className="opacity-0 group-hover:opacity-100 text-gray-300 hover:text-red-400 px-1"
                            title="삭제"
                            aria-label="삭제"
                          >
                            ×
                          </button>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 문헌 조사: 반복 등장 */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-6">
        <RepeatedCard
          title="반복 인용되는 논문"
          items={repeatedPapers}
          empty="노트의 '인용한 핵심 논문'에 2편 이상 겹치면 여기에 떠요. 다음에 읽을 후보입니다."
        />
        <RepeatedCard
          title="반복 등장하는 저자"
          items={repeatedAuthors}
          empty="노트의 '주요 저자'에 2편 이상 겹치면 여기에 떠요. 이 저자들의 발표처가 최상위 학회입니다."
        />
      </div>
    </div>
  )
}
