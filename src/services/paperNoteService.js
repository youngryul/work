import { supabase } from '../config/supabase.js'

/**
 * 논문 노트 서비스
 * paper_notes 테이블 CRUD + 문헌 조사용 반복 등장 집계
 */

/** 목록·색인 표에 필요한 컬럼 (긴 본문 sections는 제외) */
const LIST_COLUMNS =
  'id, title, authors, venue, pub_year, url, read_stage, read_dates, next_action, paper_type, research_topic, relevance, clarity, summary, cited_papers, key_authors, notebook_id, text_source, paragraph_count, translated_at, read_position, read_progress, bookmark_idx, ipad_page, ipad_max_page, ipad_page_count, ipad_read_at, updated_at, created_at'

/** 화면 필드명(camelCase) → DB 컬럼명 */
const FIELD_TO_COLUMN = {
  title: 'title',
  authors: 'authors',
  venue: 'venue',
  pubYear: 'pub_year',
  url: 'url',
  readStage: 'read_stage',
  readDates: 'read_dates',
  nextAction: 'next_action',
  paperType: 'paper_type',
  researchTopic: 'research_topic',
  relevance: 'relevance',
  clarity: 'clarity',
  summary: 'summary',
  citedPapers: 'cited_papers',
  keyAuthors: 'key_authors',
  sections: 'sections',
  readPosition: 'read_position',
  readProgress: 'read_progress',
  bookmarkIdx: 'bookmark_idx',
}

/**
 * 논문 보기 화면을 새 탭으로 여는 주소 (App이 ?view=paper-notes 를 읽어 화면을 연다)
 * @param {string} paperNoteId
 * @returns {string}
 */
export function buildPaperReaderUrl(paperNoteId) {
  const params = new URLSearchParams({ view: 'paper-notes', paper: paperNoteId, reader: '1' })
  return `${window.location.origin}${window.location.pathname}?${params}`
}

/**
 * 논문 노트 목록 (최근 수정 순)
 * @returns {Promise<Array>}
 */
export async function fetchPaperNotes() {
  const { data, error } = await supabase
    .from('paper_notes')
    .select(LIST_COLUMNS)
    .order('updated_at', { ascending: false })

  if (error) {
    console.error('논문 노트 목록 조회 오류:', error)
    throw new Error(`논문 노트를 불러오지 못했습니다: ${error.message}`)
  }
  return data ?? []
}

/**
 * 논문 노트 단건 (본문 포함)
 * @param {string} id
 * @returns {Promise<Object>}
 */
export async function fetchPaperNote(id) {
  const { data, error } = await supabase.from('paper_notes').select('*').eq('id', id).single()

  if (error) {
    console.error('논문 노트 조회 오류:', error)
    throw new Error(`논문 노트를 불러오지 못했습니다: ${error.message}`)
  }
  return data
}

/**
 * 새 논문 노트
 * @param {{ title?: string, researchTopic?: string }} [params]
 * @returns {Promise<Object>}
 */
export async function createPaperNote({ title = '', researchTopic = '' } = {}) {
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) throw new Error('로그인이 필요합니다.')

  const { data, error } = await supabase
    .from('paper_notes')
    .insert({ user_id: user.id, title, research_topic: researchTopic })
    .select()
    .single()

  if (error) {
    console.error('논문 노트 생성 오류:', error)
    throw new Error(`논문 노트를 만들지 못했습니다: ${error.message}`)
  }
  return data
}

/**
 * 논문 노트 수정 (바뀐 필드만)
 * @param {string} id
 * @param {Record<string, any>} changes camelCase 필드
 * @returns {Promise<Object>}
 */
export async function updatePaperNote(id, changes) {
  /** @type {Record<string, any>} */
  const payload = {}
  for (const [field, value] of Object.entries(changes)) {
    const column = FIELD_TO_COLUMN[field]
    if (column) payload[column] = value
  }
  if (Object.keys(payload).length === 0) return null

  const { data, error } = await supabase
    .from('paper_notes')
    .update(payload)
    .eq('id', id)
    .select(LIST_COLUMNS)
    .single()

  if (error) {
    console.error('논문 노트 수정 오류:', error)
    throw new Error(`저장하지 못했습니다: ${error.message}`)
  }
  return data
}

/**
 * 논문 노트 삭제
 * @param {string} id
 */
export async function deletePaperNote(id) {
  const { error } = await supabase.from('paper_notes').delete().eq('id', id)
  if (error) {
    console.error('논문 노트 삭제 오류:', error)
    throw new Error(`삭제하지 못했습니다: ${error.message}`)
  }
}

/**
 * Edge Function 오류 응답에서 사용자에게 보여줄 메시지 꺼내기
 * @param {any} error functions.invoke 의 error
 * @returns {Promise<string>}
 */
async function readFunctionError(error) {
  try {
    const body = await error?.context?.json?.()
    if (body?.error) return body.error
  } catch {
    // 본문이 JSON이 아니면 기본 메시지
  }
  return error?.message || 'PDF를 가져오지 못했습니다.'
}

/**
 * 논문 PDF로 iPad 필기 노트를 만들고 논문 노트에 연결 (Edge Function: paper-pdf-import)
 * 링크(url) 또는 파일(file) 중 하나를 넘긴다.
 * @param {{ paperNoteId: string, url?: string, file?: File }} params
 * @returns {Promise<{ notebookId: string, pdfPath: string, pageCount: number }>}
 */
export async function importPaperPdf({ paperNoteId, url, file }) {
  let body
  if (file) {
    body = new FormData()
    body.append('paperNoteId', paperNoteId)
    body.append('file', file)
  } else {
    body = { paperNoteId, url }
  }

  const { data, error } = await supabase.functions.invoke('paper-pdf-import', { body })
  if (error) {
    const message = await readFunctionError(error)
    console.error('논문 PDF 가져오기 오류:', message)
    throw new Error(message)
  }
  return data
}

/**
 * 연결된 필기 노트와 페이지 (필기한 쪽 미리보기용)
 * @param {string} notebookId
 * @returns {Promise<{ id: string, title: string, pdf_path: string | null, pages: Array } | null>}
 */
export async function fetchLinkedNotebook(notebookId) {
  const { data, error } = await supabase
    .from('notebooks')
    .select('id, title, pdf_path, updated_at, notebook_pages(id, page_order, pdf_page_index, preview_path, updated_at)')
    .eq('id', notebookId)
    .maybeSingle()

  if (error) {
    console.error('연결된 필기 노트 조회 오류:', error)
    throw new Error(`필기 노트를 불러오지 못했습니다: ${error.message}`)
  }
  if (!data) return null
  const pages = [...(data.notebook_pages ?? [])].sort((a, b) => a.page_order - b.page_order)
  return { ...data, pages }
}

/**
 * 필기 노트 연결 해제 (필기 노트 자체는 남겨 둔다)
 * @param {string} paperNoteId
 * @returns {Promise<Object>}
 */
export async function unlinkPaperNotebook(paperNoteId) {
  const { data, error } = await supabase
    .from('paper_notes')
    .update({ notebook_id: null })
    .eq('id', paperNoteId)
    .select(LIST_COLUMNS)
    .single()

  if (error) {
    console.error('필기 노트 연결 해제 오류:', error)
    throw new Error(`연결을 해제하지 못했습니다: ${error.message}`)
  }
  return data
}

/**
 * 줄바꿈·쉼표·세미콜론으로 구분된 목록을 정규화된 항목 배열로
 * @param {string} text
 * @returns {string[]}
 */
function splitEntries(text) {
  return (text ?? '')
    .split(/[\n,;]+/)
    .map((s) => s.trim())
    .filter(Boolean)
}

/**
 * 여러 노트에서 2번 이상 등장한 항목 집계 (문헌 조사 2단계: 핵심 논문·연구자 찾기)
 * 같은 노트 안의 중복은 1번으로 센다. 대소문자·공백 차이는 같은 항목으로 본다.
 * @param {Array} notes
 * @param {'cited_papers' | 'key_authors'} column
 * @param {number} [limit]
 * @returns {Array<{ name: string, count: number }>}
 */
export function countRepeatedEntries(notes, column, limit = 10) {
  /** @type {Map<string, { name: string, count: number }>} */
  const counter = new Map()
  for (const note of notes) {
    const seen = new Set()
    for (const entry of splitEntries(note[column])) {
      const key = entry.toLowerCase().replace(/\s+/g, ' ')
      if (seen.has(key)) continue
      seen.add(key)
      const prev = counter.get(key)
      counter.set(key, { name: prev?.name ?? entry, count: (prev?.count ?? 0) + 1 })
    }
  }
  return [...counter.values()]
    .filter((item) => item.count >= 2)
    .sort((a, b) => b.count - a.count)
    .slice(0, limit)
}
