// Supabase Edge Function: 논문 PDF 가져오기 → iPad 필기 노트 만들기
// 논문 노트의 링크(또는 직접 올린 PDF)로 필기 노트를 만들고 논문 노트에 연결한다.
// iOS 앱의 PDF 가져오기(NotebookListView.importPDF)와 같은 구조로 만들어서 iPad 앱이 그대로 연다.
//   - Storage: notebooks 버킷 `{user_id}/{notebook_id}/source.pdf`
//   - notebook_pages: 쪽마다 paper_type = 'pdf', pdf_page_index = 0부터
// - 인증: 로그인한 사용자의 access token. DB·Storage 작업도 그 토큰으로 해서 RLS가 그대로 적용된다.
// - 요청: JSON { paperNoteId, url } 또는 multipart/form-data { paperNoteId, file }
// - 배포: supabase functions deploy paper-pdf-import   (JWT 검증 켠 상태로 배포)
import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.39.0'
import { PDFDocument } from 'npm:pdf-lib@1.17.1'

const NOTEBOOK_BUCKET = 'notebooks'
/** notebooks 버킷 파일 크기 제한과 같게 */
const MAX_PDF_BYTES = 50 * 1024 * 1024
/** iOS 앱과 같은 최대 쪽수 */
const MAX_PDF_PAGES = 300
const FETCH_TIMEOUT_MS = 30_000
const MAX_REDIRECTS = 5

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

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

/**
 * 논문 페이지 주소 → PDF 주소 (알려진 사이트만 변환, 나머지는 그대로)
 * - arXiv: /abs/2401.00001, /html/2401.00001v2 → /pdf/2401.00001
 * - OpenReview: /forum?id=XXX → /pdf?id=XXX
 */
function resolvePdfUrl(raw: string): URL {
  let url: URL
  try {
    url = new URL(raw.trim())
  } catch {
    throw new UserError('링크 형식이 올바르지 않아요.')
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new UserError('http(s) 링크만 가져올 수 있어요.')
  }

  const host = url.hostname.replace(/^www\./, '')
  if (host === 'arxiv.org' || host === 'export.arxiv.org') {
    const match = url.pathname.match(/^\/(?:abs|html|pdf)\/(.+?)(?:\.pdf)?\/?$/)
    if (match) return new URL(`https://arxiv.org/pdf/${match[1]}`)
  }
  if (host === 'openreview.net' && url.pathname === '/forum' && url.searchParams.get('id')) {
    return new URL(`https://openreview.net/pdf?id=${encodeURIComponent(url.searchParams.get('id')!)}`)
  }
  return url
}

/** 내부망 주소로의 요청 차단 (SSRF 방지) */
function assertPublicHost(url: URL) {
  const host = url.hostname.toLowerCase()
  const blockedName =
    host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')
  // IPv6 리터럴은 쓸 일이 없어 모두 막는다
  const isIpv6 = host.includes(':') || host.startsWith('[')
  const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/)
  let privateIpv4 = false
  if (ipv4) {
    const [a, b] = [Number(ipv4[1]), Number(ipv4[2])]
    privateIpv4 =
      a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224
  }
  if (blockedName || isIpv6 || privateIpv4) throw new UserError('가져올 수 없는 주소예요.')
}

/** 응답 본문을 크기 제한을 지키며 읽는다 */
async function readLimited(response: Response): Promise<Uint8Array> {
  const declared = Number(response.headers.get('content-length') ?? 0)
  if (declared > MAX_PDF_BYTES) throw new UserError('PDF가 50MB보다 커서 가져올 수 없어요.')

  const reader = response.body?.getReader()
  if (!reader) throw new UserError('PDF를 받지 못했어요.')
  const chunks: Uint8Array[] = []
  let total = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > MAX_PDF_BYTES) {
      await reader.cancel()
      throw new UserError('PDF가 50MB보다 커서 가져올 수 없어요.')
    }
    chunks.push(value)
  }
  const bytes = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  return bytes
}

/** 링크에서 PDF 다운로드 (리다이렉트마다 주소를 다시 검사) */
async function downloadPdf(startUrl: URL): Promise<Uint8Array> {
  let url = startUrl
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    assertPublicHost(url)
    let response: Response
    try {
      response = await fetch(url, {
        redirect: 'manual',
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; PaperNoteImporter/1.0)', Accept: 'application/pdf,*/*' },
      })
    } catch {
      throw new UserError('링크에 접속하지 못했어요. 잠시 뒤 다시 시도하거나 PDF를 직접 올려 주세요.')
    }

    if (response.status >= 300 && response.status < 400 && response.headers.get('location')) {
      url = new URL(response.headers.get('location')!, url)
      continue
    }
    if (response.status === 401 || response.status === 403) {
      throw new UserError('로그인이 필요한 사이트라 가져올 수 없어요. PDF를 직접 올려 주세요.')
    }
    if (!response.ok) throw new UserError(`PDF를 받지 못했어요 (HTTP ${response.status}).`)
    return await readLimited(response)
  }
  throw new UserError('리다이렉트가 너무 많아요.')
}

/** PDF인지 확인하고 쪽수 반환 */
async function inspectPdf(bytes: Uint8Array): Promise<number> {
  // 파일 앞부분에 %PDF 시그니처가 있어야 한다 (앞에 공백·BOM이 붙는 경우가 있어 1KB 안에서 찾음)
  const head = new TextDecoder('latin1').decode(bytes.subarray(0, 1024))
  if (!head.includes('%PDF')) {
    throw new UserError('PDF 파일이 아니에요. 논문 PDF 링크를 넣거나 PDF를 직접 올려 주세요.')
  }
  let doc: PDFDocument
  try {
    doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false })
  } catch {
    throw new UserError('PDF를 열 수 없어요.')
  }
  if (doc.isEncrypted) throw new UserError('암호가 걸린 PDF는 가져올 수 없어요.')
  const pageCount = doc.getPageCount()
  if (pageCount === 0) throw new UserError('쪽이 없는 PDF예요.')
  if (pageCount > MAX_PDF_PAGES) throw new UserError(`PDF는 ${MAX_PDF_PAGES}쪽까지 가져올 수 있어요.`)
  return pageCount
}

/** 필기 노트 만들기 — 중간에 실패하면 만든 것을 지운다 */
async function createNotebookFromPdf(
  db: SupabaseClient,
  userId: string,
  title: string,
  bytes: Uint8Array,
  pageCount: number,
) {
  const { data: notebook, error: notebookError } = await db
    .from('notebooks')
    .insert({ user_id: userId, title, cover_color: 'sky', paper_type: 'lined' })
    .select('id')
    .single()
  if (notebookError) throw new Error(`필기 노트 생성 실패: ${notebookError.message}`)

  const pdfPath = `${userId}/${notebook.id}/source.pdf`
  try {
    const { error: uploadError } = await db.storage
      .from(NOTEBOOK_BUCKET)
      .upload(pdfPath, bytes, { contentType: 'application/pdf', upsert: true })
    if (uploadError) throw new Error(`PDF 업로드 실패: ${uploadError.message}`)

    const { error: updateError } = await db.from('notebooks').update({ pdf_path: pdfPath }).eq('id', notebook.id)
    if (updateError) throw new Error(`필기 노트 수정 실패: ${updateError.message}`)

    const pages = Array.from({ length: pageCount }, (_, index) => ({
      notebook_id: notebook.id,
      user_id: userId,
      page_order: index + 1,
      paper_type: 'pdf',
      pdf_page_index: index,
    }))
    const { error: pagesError } = await db.from('notebook_pages').insert(pages)
    if (pagesError) throw new Error(`페이지 생성 실패: ${pagesError.message}`)
  } catch (error) {
    await db.storage.from(NOTEBOOK_BUCKET).remove([pdfPath])
    await db.from('notebooks').delete().eq('id', notebook.id)
    throw error
  }
  return { id: notebook.id as string, pdfPath }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json(405, { error: 'Method Not Allowed' })

  const authorization = req.headers.get('Authorization') ?? ''
  // 사용자 토큰으로 만든 클라이언트 — 모든 DB·Storage 작업에 RLS가 적용된다
  const db = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_ANON_KEY') ?? '', {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false },
  })

  try {
    const token = authorization.replace(/^Bearer\s+/i, '')
    const { data: userData, error: userError } = await db.auth.getUser(token)
    if (userError || !userData?.user) throw new UserError('로그인이 필요합니다.', 401)
    const userId = userData.user.id

    // 요청 해석 (링크 또는 파일)
    let paperNoteId = ''
    let bytes: Uint8Array
    let fallbackTitle = ''
    const contentType = req.headers.get('content-type') ?? ''
    if (contentType.includes('multipart/form-data')) {
      const form = await req.formData()
      paperNoteId = String(form.get('paperNoteId') ?? '')
      const file = form.get('file')
      if (!(file instanceof File)) throw new UserError('PDF 파일을 골라 주세요.')
      if (file.size > MAX_PDF_BYTES) throw new UserError('PDF가 50MB보다 커서 가져올 수 없어요.')
      bytes = new Uint8Array(await file.arrayBuffer())
      fallbackTitle = file.name.replace(/\.pdf$/i, '')
    } else {
      const body = await req.json().catch(() => ({}))
      paperNoteId = String(body.paperNoteId ?? '')
      if (!body.url) throw new UserError('논문 링크를 먼저 입력해 주세요.')
      bytes = await downloadPdf(resolvePdfUrl(String(body.url)))
    }
    if (!paperNoteId) throw new UserError('논문 노트를 찾을 수 없어요.')

    // 논문 노트 확인 (RLS로 본인 것만 조회됨)
    const { data: note, error: noteError } = await db
      .from('paper_notes')
      .select('id, title, notebook_id')
      .eq('id', paperNoteId)
      .maybeSingle()
    if (noteError) throw new Error(noteError.message)
    if (!note) throw new UserError('논문 노트를 찾을 수 없어요.', 404)
    if (note.notebook_id) throw new UserError('이미 필기 노트가 연결돼 있어요. 연결을 해제한 뒤 다시 시도해 주세요.', 409)

    const pageCount = await inspectPdf(bytes)
    const title = (note.title || fallbackTitle || '논문 PDF').slice(0, 200)
    const notebook = await createNotebookFromPdf(db, userId, title, bytes, pageCount)

    const { error: linkError } = await db.from('paper_notes').update({ notebook_id: notebook.id }).eq('id', paperNoteId)
    if (linkError) throw new Error(`논문 노트 연결 실패: ${linkError.message}`)

    return json(200, { notebookId: notebook.id, pdfPath: notebook.pdfPath, pageCount })
  } catch (error) {
    if (error instanceof UserError) return json(error.status, { error: error.message })
    console.error('paper-pdf-import 오류:', error)
    return json(500, { error: 'PDF를 가져오는 중 문제가 생겼어요.' })
  }
})
