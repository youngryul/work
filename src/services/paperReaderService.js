import { supabase } from '../config/supabase.js'
import { getOpenAIProxyToken, OPENAI_CHAT_COMPLETIONS_URL } from './openaiProxy.js'
import {
  assertSufficientTokensForPaperTranslation,
  consumeTokensForPaperTranslation,
} from './aiTokenService.js'

/**
 * 논문 읽기 서비스
 * - 본문 추출: Edge Function(paper-extract)이 문단을 paper_paragraphs에 저장
 * - 번역: 브라우저가 openai-proxy로 문단 묶음씩 요청하고 결과를 바로 저장 (중간에 멈춰도 이어서 번역)
 * - 읽기 위치: paper_notes.read_position / read_progress / bookmark_idx
 */

const TRANSLATION_MODEL = 'gpt-4o-mini'
/** 한 번 요청에 넣을 원문 글자 수 — 한국어 결과가 프록시 출력 상한(4000토큰)을 넘지 않게 */
const BATCH_MAX_CHARS = 2500
const BATCH_MAX_ITEMS = 20
/** 동시에 보내는 번역 요청 수 */
const TRANSLATION_CONCURRENCY = 2

const TRANSLATION_SYSTEM_PROMPT = `너는 학술 논문 전문 번역가다. 영어 논문 문단을 자연스럽고 정확한 한국어로 번역한다.
규칙:
- 입력은 JSON {"items":[{"i":번호,"t":"원문"}]} 이다. 모든 항목을 번역해 {"items":[{"i":번호,"ko":"번역"}]} JSON으로만 답한다.
- 수식($...$), 인용 번호([12], (Smith et al., 2020)), 코드, 모델·데이터셋 이름은 원문 그대로 둔다.
- 전문 용어는 한국어로 옮기되 처음 나올 때 괄호에 영어를 함께 쓴다. 예: 주의 메커니즘(attention mechanism)
- 섹션 제목은 짧게 번역하고 번호는 유지한다.
- 요약하거나 빠뜨리지 말고 문장 단위로 충실하게 번역한다. 문체는 '~다' 체로 통일한다.`

/**
 * Edge Function 오류 메시지 꺼내기
 * @param {any} error
 */
async function readFunctionError(error) {
  try {
    const body = await error?.context?.json?.()
    if (body?.error) return body.error
  } catch {
    // 기본 메시지 사용
  }
  return error?.message || '본문을 가져오지 못했습니다.'
}

/**
 * 논문 본문 추출 (기존 문단·번역·읽기 위치는 초기화됨)
 * @param {string} paperNoteId
 * @returns {Promise<{ source: 'arxiv_html' | 'pdf', paragraphCount: number }>}
 */
export async function extractPaperText(paperNoteId) {
  const { data, error } = await supabase.functions.invoke('paper-extract', { body: { paperNoteId } })
  if (error) throw new Error(await readFunctionError(error))
  return data
}

/**
 * 문단 목록 (순서대로)
 * @param {string} paperNoteId
 * @returns {Promise<Array<{ id: string, paper_note_id: string, user_id: string, idx: number, kind: string, page: number | null, original: string, translated: string | null }>>}
 */
export async function fetchParagraphs(paperNoteId) {
  const rows = []
  // Supabase 기본 조회 상한(1000행)을 넘는 논문을 위해 나눠서 읽는다
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from('paper_paragraphs')
      .select('id, paper_note_id, user_id, idx, kind, page, original, translated')
      .eq('paper_note_id', paperNoteId)
      .order('idx', { ascending: true })
      .range(from, from + 999)
    if (error) {
      console.error('논문 문단 조회 오류:', error)
      throw new Error(`본문을 불러오지 못했습니다: ${error.message}`)
    }
    rows.push(...(data ?? []))
    if (!data || data.length < 1000) break
  }
  return rows
}

/**
 * 번역할 문단을 요청 단위로 묶는다
 * @param {Array} paragraphs
 * @returns {Array<Array>}
 */
function buildBatches(paragraphs) {
  const batches = []
  let current = []
  let chars = 0
  for (const p of paragraphs) {
    if (current.length > 0 && (chars + p.original.length > BATCH_MAX_CHARS || current.length >= BATCH_MAX_ITEMS)) {
      batches.push(current)
      current = []
      chars = 0
    }
    current.push(p)
    chars += p.original.length
  }
  if (current.length > 0) batches.push(current)
  return batches
}

/**
 * 문단 묶음 하나 번역 → 저장
 * @param {Array} batch
 * @param {AbortSignal} [signal]
 * @returns {Promise<Array>} 번역이 채워진 행
 */
async function translateBatch(batch, signal) {
  const token = await getOpenAIProxyToken()
  const response = await fetch(OPENAI_CHAT_COMPLETIONS_URL, {
    method: 'POST',
    signal,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      model: TRANSLATION_MODEL,
      response_format: { type: 'json_object' },
      temperature: 0.2,
      max_tokens: 4000,
      messages: [
        { role: 'system', content: TRANSLATION_SYSTEM_PROMPT },
        { role: 'user', content: JSON.stringify({ items: batch.map((p) => ({ i: p.idx, t: p.original })) }) },
      ],
    }),
  })
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}))
    throw new Error(errorData.error?.message || '번역 요청에 실패했습니다.')
  }

  const data = await response.json()
  let items = []
  try {
    items = JSON.parse(data.choices?.[0]?.message?.content ?? '{}').items ?? []
  } catch {
    throw new Error('번역 결과를 읽지 못했습니다. 다시 시도해 주세요.')
  }
  /** @type {Map<number, string>} */
  const byIdx = new Map(items.filter((it) => typeof it?.ko === 'string').map((it) => [Number(it.i), it.ko.trim()]))

  // 빠진 항목은 저장하지 않고 다음 '이어서 번역' 때 다시 시도
  const translatedRows = batch
    .filter((p) => byIdx.get(p.idx))
    .map((p) => ({ ...p, translated: byIdx.get(p.idx) }))
  if (translatedRows.length === 0) throw new Error('번역 결과가 비어 있습니다.')

  const { error } = await supabase.from('paper_paragraphs').upsert(translatedRows, { onConflict: 'id' })
  if (error) throw new Error(`번역을 저장하지 못했습니다: ${error.message}`)
  return translatedRows
}

/**
 * 아직 번역 안 된 문단을 모두 번역 (이어서 번역 가능)
 * 전체 번역을 처음 마치면 토큰을 한 번 차감하고 translated_at을 기록한다.
 * @param {{
 *   paperNoteId: string,
 *   paragraphs: Array,
 *   alreadyCharged: boolean,
 *   onBatchDone: (rows: Array) => void,
 *   signal?: AbortSignal,
 * }} params
 * @returns {Promise<{ completed: boolean, translatedAt: string | null }>}
 */
export async function translateRemaining({ paperNoteId, paragraphs, alreadyCharged, onBatchDone, signal }) {
  if (!alreadyCharged) await assertSufficientTokensForPaperTranslation()

  const queue = buildBatches(paragraphs.filter((p) => !p.translated))
  let failure = null
  let missing = 0

  const worker = async () => {
    while (queue.length > 0 && !failure && !signal?.aborted) {
      const batch = queue.shift()
      try {
        const rows = await translateBatch(batch, signal)
        missing += batch.length - rows.length
        onBatchDone(rows)
      } catch (e) {
        if (signal?.aborted) return
        failure = e
      }
    }
  }
  await Promise.all(Array.from({ length: TRANSLATION_CONCURRENCY }, worker))

  if (signal?.aborted) return { completed: false, translatedAt: null }
  if (failure) throw failure
  if (missing > 0) {
    throw new Error(`문단 ${missing}개가 번역되지 않았습니다. '이어서 번역'을 눌러 다시 시도해 주세요.`)
  }

  if (alreadyCharged) return { completed: true, translatedAt: null }
  await consumeTokensForPaperTranslation()
  const translatedAt = new Date().toISOString()
  const { error } = await supabase.from('paper_notes').update({ translated_at: translatedAt }).eq('id', paperNoteId)
  if (error) console.error('번역 완료 시각 저장 오류:', error)
  return { completed: true, translatedAt }
}
