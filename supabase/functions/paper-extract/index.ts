// Supabase Edge Function: 논문 본문을 문단 단위로 추출해 paper_paragraphs에 저장
// 번역은 브라우저가 openai-proxy로 문단 묶음씩 요청한다 (이 함수는 추출만 한다).
// 본문 출처 우선순위
//   1) arXiv HTML (arxiv.org/html/{id}) — 문단·제목 구조가 정확하고 수식은 LaTeX(alttext)로 남는다
//   2) 연결된 필기 노트의 PDF (notebooks 버킷) — 줄 단위 텍스트를 문단으로 추정해서 묶는다
//   3) arXiv PDF (필기 노트가 없을 때)
// - 인증: 로그인한 사용자의 access token. DB·Storage 작업도 그 토큰으로 해서 RLS가 적용된다.
// - 요청: JSON { paperNoteId }
// - 배포: supabase functions deploy paper-extract   (JWT 검증 켠 상태로 배포)
import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.39.0'
import { DOMParser, type Element, type Node } from 'https://deno.land/x/deno_dom@v0.1.45/deno-dom-wasm.ts'
import { extractText, getDocumentProxy } from 'npm:unpdf@0.12.1'

const NOTEBOOK_BUCKET = 'notebooks'
/** 문단 수 상한 (논문 한 편에 충분하고, 번역 비용이 커지지 않게) */
const MAX_PARAGRAPHS = 1500
/** 한 문단 최대 길이 — 넘으면 문장 경계에서 나눈다 (번역 요청 크기 제한) */
const MAX_PARAGRAPH_CHARS = 1500
const FETCH_TIMEOUT_MS = 30_000
const MAX_PDF_BYTES = 50 * 1024 * 1024

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

type Paragraph = { kind: 'heading' | 'paragraph'; page: number | null; original: string }

class UserError extends Error {
  status: number
  constructor(message: string, status = 400) {
    super(message)
    this.status = status
  }
}

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

/** 링크에서 arXiv 논문 id (버전 포함 가능) 추출 */
function arxivIdFromUrl(raw: string): string | null {
  try {
    const url = new URL(raw.trim())
    const host = url.hostname.replace(/^www\./, '')
    if (host !== 'arxiv.org' && host !== 'export.arxiv.org') return null
    const match = url.pathname.match(/^\/(?:abs|html|pdf)\/(.+?)(?:\.pdf)?\/?$/)
    return match ? match[1] : null
  } catch {
    return null
  }
}

const normalizeSpace = (text: string) => text.replace(/\s+/g, ' ').trim()

/** 긴 문단을 문장 경계에서 나눈다 */
function splitLong(p: Paragraph): Paragraph[] {
  if (p.original.length <= MAX_PARAGRAPH_CHARS) return [p]
  const sentences = p.original.match(/[^.!?]+[.!?]+["')\]]*\s*|[^.!?]+$/g) ?? [p.original]
  const parts: Paragraph[] = []
  let buffer = ''
  for (const sentence of sentences) {
    if (buffer && buffer.length + sentence.length > MAX_PARAGRAPH_CHARS) {
      parts.push({ ...p, original: buffer.trim() })
      buffer = ''
    }
    buffer += sentence
  }
  if (buffer.trim()) parts.push({ ...p, original: buffer.trim() })
  // 문장 하나가 너무 긴 경우(수식 덩어리 등)는 글자 수로 자른다
  return parts.flatMap((part) => {
    if (part.original.length <= MAX_PARAGRAPH_CHARS * 1.5) return [part]
    const chunks: Paragraph[] = []
    for (let i = 0; i < part.original.length; i += MAX_PARAGRAPH_CHARS) {
      chunks.push({ ...part, original: part.original.slice(i, i + MAX_PARAGRAPH_CHARS) })
    }
    return chunks
  })
}

// ───────────── arXiv HTML ─────────────

/** 요소의 글자 — 수식은 $LaTeX$, 각주·인용 번호 장식은 뺀다 */
function textOf(node: Node): string {
  if (node.nodeType === 3) return node.textContent ?? ''
  if (node.nodeType !== 1) return ''
  const el = node as unknown as Element
  if (el.tagName === 'MATH') {
    const alt = el.getAttribute('alttext')
    return alt ? ` $${alt}$ ` : el.textContent ?? ''
  }
  const className = el.getAttribute('class') ?? ''
  if (/\bltx_note\b|\bltx_tag_note\b/.test(className)) return ''
  let text = ''
  for (const child of Array.from(el.childNodes)) text += textOf(child as Node)
  return text
}

async function extractFromArxivHtml(arxivId: string): Promise<Paragraph[] | null> {
  let response: Response
  try {
    response = await fetch(`https://arxiv.org/html/${arxivId}`, {
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; PaperNoteReader/1.0)' },
    })
  } catch {
    return null
  }
  // HTML 버전이 없는 논문(오래된 논문, 변환 실패)은 404 또는 안내 페이지
  if (!response.ok) return null
  const html = await response.text()
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const article = doc?.querySelector('article.ltx_document') ?? doc?.querySelector('article')
  if (!article) return null

  const paragraphs: Paragraph[] = []
  // 문서 순서대로: 초록·섹션 제목·본문 문단·그림 설명 (참고문헌은 제외)
  const nodes = article.querySelectorAll(
    '.ltx_abstract h6, .ltx_abstract p.ltx_p, h2.ltx_title, h3.ltx_title, h4.ltx_title, div.ltx_para p.ltx_p, figcaption',
  )
  for (const node of Array.from(nodes)) {
    const el = node as unknown as Element
    if (el.closest('.ltx_bibliography')) continue
    const text = normalizeSpace(textOf(el as unknown as Node))
    if (!text) continue
    const isHeading = /^H[2-6]$/.test(el.tagName)
    paragraphs.push({ kind: isHeading ? 'heading' : 'paragraph', page: null, original: text })
  }
  // 문단이 거의 없으면 변환이 깨진 것으로 보고 PDF로 넘어간다
  return paragraphs.filter((p) => p.kind === 'paragraph').length >= 5 ? paragraphs : null
}

// ───────────── PDF ─────────────

/** 제목처럼 보이는 줄: 짧고, 마침표로 끝나지 않고, 번호로 시작하거나 대부분 대문자 */
function looksLikeHeading(line: string): boolean {
  if (line.length > 80 || line.length < 3 || /[.,;:]$/.test(line)) return false
  if (/^(abstract|introduction|related work|background|method(s|ology)?|experiments?|results|discussion|conclusions?|acknowledg(e)?ments?|appendix)\b/i.test(line)) return true
  return /^(\d+(\.\d+)*|[IVX]+|[A-Z])\.?\s+[A-Z][A-Za-z0-9 ,:'&()-]{2,}$/.test(line)
}

const isReferencesHeading = (line: string) => /^(\d+\.?\s*)?(references|bibliography)$/i.test(line.trim())

/**
 * 쪽별 텍스트 → 문단
 * 줄 길이가 평소보다 짧고 문장 부호로 끝나면 문단이 끝난 것으로 본다.
 */
function paragraphsFromPdfPages(pages: string[]): Paragraph[] {
  const allLines = pages.flatMap((t) => t.split('\n').map((l) => l.trim()).filter(Boolean))
  const lengths = allLines.map((l) => l.length).sort((a, b) => a - b)
  const typical = lengths[Math.floor(lengths.length * 0.75)] ?? 80

  const paragraphs: Paragraph[] = []
  let buffer = ''
  let bufferPage = 1
  const push = () => {
    const text = normalizeSpace(buffer)
    if (text.length >= 2) paragraphs.push({ kind: 'paragraph', page: bufferPage, original: text })
    buffer = ''
  }

  for (let pageIndex = 0; pageIndex < pages.length; pageIndex++) {
    const lines = pages[pageIndex].split('\n').map((l) => l.trim()).filter(Boolean)
    for (const line of lines) {
      if (isReferencesHeading(line)) {
        push()
        return paragraphs
      }
      // 쪽 번호만 있는 줄은 건너뛴다
      if (/^\d{1,3}$/.test(line)) continue
      if (looksLikeHeading(line)) {
        push()
        paragraphs.push({ kind: 'heading', page: pageIndex + 1, original: line })
        continue
      }
      if (!buffer) bufferPage = pageIndex + 1
      // 줄 끝 하이픈으로 끊긴 단어 잇기
      buffer = buffer.endsWith('-') ? buffer.slice(0, -1) + line : buffer ? `${buffer} ${line}` : line
      if (/[.!?:]["')\]]?$/.test(line) && line.length < typical * 0.8) push()
    }
  }
  push()
  return paragraphs
}

async function extractFromPdf(bytes: Uint8Array): Promise<Paragraph[]> {
  let pages: string[]
  try {
    const pdf = await getDocumentProxy(bytes)
    const { text } = await extractText(pdf, { mergePages: false })
    pages = Array.isArray(text) ? text : [text]
  } catch {
    throw new UserError('PDF에서 글자를 읽지 못했어요.')
  }
  const paragraphs = paragraphsFromPdfPages(pages)
  if (paragraphs.filter((p) => p.kind === 'paragraph').length === 0) {
    throw new UserError('PDF에서 본문을 찾지 못했어요. 스캔한 이미지 PDF는 번역할 수 없어요.')
  }
  return paragraphs
}

async function downloadArxivPdf(arxivId: string): Promise<Uint8Array> {
  const response = await fetch(`https://arxiv.org/pdf/${arxivId}`, {
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; PaperNoteReader/1.0)' },
  }).catch(() => null)
  if (!response?.ok) throw new UserError('arXiv에서 PDF를 받지 못했어요.')
  const buffer = new Uint8Array(await response.arrayBuffer())
  if (buffer.byteLength > MAX_PDF_BYTES) throw new UserError('PDF가 너무 커요.')
  return buffer
}

async function loadNotebookPdf(db: SupabaseClient, notebookId: string): Promise<Uint8Array | null> {
  const { data: notebook } = await db.from('notebooks').select('pdf_path').eq('id', notebookId).maybeSingle()
  if (!notebook?.pdf_path) return null
  const { data, error } = await db.storage.from(NOTEBOOK_BUCKET).download(notebook.pdf_path)
  if (error || !data) return null
  return new Uint8Array(await data.arrayBuffer())
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json(405, { error: 'Method Not Allowed' })

  const authorization = req.headers.get('Authorization') ?? ''
  const db = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_ANON_KEY') ?? '', {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false },
  })

  try {
    const token = authorization.replace(/^Bearer\s+/i, '')
    const { data: userData, error: userError } = await db.auth.getUser(token)
    if (userError || !userData?.user) throw new UserError('로그인이 필요합니다.', 401)
    const userId = userData.user.id

    const body = await req.json().catch(() => ({}))
    const paperNoteId = String(body.paperNoteId ?? '')
    if (!paperNoteId) throw new UserError('논문 노트를 찾을 수 없어요.')

    const { data: note, error: noteError } = await db
      .from('paper_notes')
      .select('id, url, notebook_id')
      .eq('id', paperNoteId)
      .maybeSingle()
    if (noteError) throw new Error(noteError.message)
    if (!note) throw new UserError('논문 노트를 찾을 수 없어요.', 404)

    const arxivId = arxivIdFromUrl(note.url ?? '')
    let paragraphs: Paragraph[] | null = null
    let source: 'arxiv_html' | 'pdf' = 'pdf'

    if (arxivId) {
      paragraphs = await extractFromArxivHtml(arxivId)
      if (paragraphs) source = 'arxiv_html'
    }
    if (!paragraphs) {
      const pdfBytes =
        (note.notebook_id ? await loadNotebookPdf(db, note.notebook_id) : null) ??
        (arxivId ? await downloadArxivPdf(arxivId) : null)
      if (!pdfBytes) {
        throw new UserError('읽을 본문이 없어요. 위 「PDF · iPad 필기」에서 PDF를 먼저 가져와 주세요.')
      }
      paragraphs = await extractFromPdf(pdfBytes)
    }

    const rows = paragraphs
      .flatMap(splitLong)
      .slice(0, MAX_PARAGRAPHS)
      .map((p, idx) => ({ paper_note_id: paperNoteId, user_id: userId, idx, kind: p.kind, page: p.page, original: p.original }))

    // 다시 추출하면 이전 문단·번역·읽기 위치를 새로 시작한다
    const { error: deleteError } = await db.from('paper_paragraphs').delete().eq('paper_note_id', paperNoteId)
    if (deleteError) throw new Error(deleteError.message)
    for (let i = 0; i < rows.length; i += 500) {
      const { error: insertError } = await db.from('paper_paragraphs').insert(rows.slice(i, i + 500))
      if (insertError) throw new Error(insertError.message)
    }
    const { error: updateError } = await db
      .from('paper_notes')
      .update({
        text_source: source,
        paragraph_count: rows.length,
        translated_at: null,
        read_position: 0,
        read_progress: 0,
        bookmark_idx: null,
      })
      .eq('id', paperNoteId)
    if (updateError) throw new Error(updateError.message)

    return json(200, { source, paragraphCount: rows.length })
  } catch (error) {
    if (error instanceof UserError) return json(error.status, { error: error.message })
    console.error('paper-extract 오류:', error)
    return json(500, { error: '본문을 추출하는 중 문제가 생겼어요.' })
  }
})
