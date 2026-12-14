// 포실이 연결 키(psl_...) 공용 모듈
// backlog-mcp(Claude 연결)와 pet-api(포실이펫)가 같은 키·같은 사용 한도를 쓴다.
// 설계: BACKLOG_MCP_KEYS_DESIGN.md
import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.39.0'

/** 연결 키 접두사 */
export const KEY_PREFIX = 'psl_'
/** last_used_at 갱신 간격 (매 요청마다 쓰지 않도록) */
const LAST_USED_UPDATE_INTERVAL_MS = 5 * 60 * 1000

/** 요청한 사용자 정보. connectionId 가 없으면 기존 단일 키 (한도 미적용) */
export type Caller = { userId: string; connectionId: string | null }

/** 전환 기간용 기존 단일 키 (두 시크릿을 지우면 꺼짐) */
export type LegacyKey = { userId: string; accessKey: string }

export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

/**
 * Authorization: Bearer 헤더 → 없으면 ?key= 쿼리
 * @param allowQueryKey - false 면 URL 쿼리 키를 받지 않는다 (헤더를 넣을 수 있는 클라이언트 전용 API)
 */
export function readKey(req: Request, allowQueryKey = true): string {
  const auth = req.headers.get('authorization') ?? ''
  const bearer = auth.match(/^Bearer\s+(.+)$/i)?.[1]?.trim()
  if (bearer?.startsWith(KEY_PREFIX)) return bearer
  if (!allowQueryKey) return ''
  return new URL(req.url).searchParams.get('key')?.trim() ?? ''
}

/** 키로 사용자 찾기. 없거나 폐기된 키면 null */
export async function resolveCaller(
  supabase: SupabaseClient,
  key: string,
  legacy?: LegacyKey,
): Promise<Caller | null> {
  if (!key) return null

  if (key.startsWith(KEY_PREFIX)) {
    const { data, error } = await supabase
      .from('mcp_connections')
      .select('id, user_id, last_used_at')
      .eq('key_hash', await sha256Hex(key))
      .is('revoked_at', null)
      .maybeSingle()
    if (error) throw new Error(`연결 키 확인 실패: ${error.message}`)
    if (!data) return null

    const lastUsed = data.last_used_at ? new Date(data.last_used_at).getTime() : 0
    if (Date.now() - lastUsed > LAST_USED_UPDATE_INTERVAL_MS) {
      // 마지막 사용 시각은 응답을 기다리지 않고 갱신
      supabase
        .from('mcp_connections')
        .update({ last_used_at: new Date().toISOString() })
        .eq('id', data.id)
        .then(({ error: updateError }) => {
          if (updateError) console.error('last_used_at 갱신 실패:', updateError.message)
        })
    }
    return { userId: data.user_id, connectionId: data.id }
  }

  if (legacy?.accessKey && legacy.userId && key === legacy.accessKey) {
    return { userId: legacy.userId, connectionId: null }
  }
  return null
}

/** 한도 안이면 amount 만큼 쓰고 true. 기존 단일 키는 한도 없음 */
export async function consume(
  supabase: SupabaseClient,
  caller: Caller,
  bucket: string,
  amount: number,
  limit: number,
): Promise<boolean> {
  if (!caller.connectionId) return true
  const { data, error } = await supabase.rpc('mcp_consume', {
    p_connection_id: caller.connectionId,
    p_bucket: bucket,
    p_amount: amount,
    p_limit: limit,
  })
  if (error) throw new Error(`사용 한도 확인 실패: ${error.message}`)
  return data === true
}

/** 분 단위 사용 한도 버킷. prefix 로 기능별 한도를 나눌 수 있다 */
export function minuteBucket(prefix = 'm'): string {
  return `${prefix}:${new Date().toISOString().slice(0, 16)}`
}

/** 한국 시간 기준 날짜 YYYY-MM-DD */
export function todayKst(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(new Date())
}
