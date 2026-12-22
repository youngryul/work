/**
 * 메모 서비스 (포실이펫 포스트잇)
 * 메모는 포실이펫에서 쓰고 pet-api 가 저장한다. 웹은 보기만 한다 (RLS 도 조회만 허용).
 * 테이블·RLS: supabase-memos.sql
 */
import { supabase } from '../config/supabase.js'
import { getCurrentUserId } from '../utils/authHelper.js'

/** 메모 색 (펫 src/styles.css 와 같은 색) */
export const MEMO_COLORS = {
  yellow: { label: '노랑', paper: '#fff7c7', head: '#fbeb93' },
  green: { label: '초록', paper: '#e3f6dc', head: '#c4e8b8' },
  pink: { label: '분홍', paper: '#ffe4ee', head: '#fbc6d9' },
  purple: { label: '보라', paper: '#eee6fd', head: '#d9c9f8' },
  blue: { label: '파랑', paper: '#dff1fd', head: '#bde0f7' },
  gray: { label: '회색', paper: '#f1f2f4', head: '#dcdfe4' },
}

/** 한 번에 불러오는 메모 수 (넘으면 오래된 것부터 빠짐) */
const MAX_MEMOS = 1000

/** 휴지통 메모까지 최근에 고친 순으로 */
export async function listMemos() {
  const userId = await getCurrentUserId()
  if (!userId) throw new Error('로그인이 필요합니다.')
  const { data, error } = await supabase
    .from('memos')
    .select('id, content, color, updated_at, deleted_at')
    .eq('user_id', userId)
    .order('updated_at', { ascending: false })
    .limit(MAX_MEMOS)
  if (error) throw error
  return (data || []).map((row) => ({
    id: row.id,
    content: row.content || '',
    color: MEMO_COLORS[row.color] ? row.color : 'yellow',
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at,
  }))
}

/**
 * 내 메모가 바뀔 때마다 알려 준다. 정리 함수를 돌려준다
 * @param {string} userId
 * @param {() => void} onChange
 */
export function subscribeMemos(userId, onChange) {
  const channel = supabase
    .channel(`memos-${userId}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'memos', filter: `user_id=eq.${userId}` },
      onChange
    )
    .subscribe()
  return () => supabase.removeChannel(channel)
}
