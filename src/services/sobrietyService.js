/**
 * 금주 체크 서비스 (sobriety_days 테이블, 하루에 한 줄)
 */
import { supabase } from '../config/supabase.js'
import { getCurrentUserId } from '../utils/authHelper.js'
import { getLocalDateString } from '../utils/localDate.js'
import { SOBRIETY_STATUS } from '../utils/sobriety.js'
import { awardJellyForSoberDay } from './jellyService.js'

const TABLE = 'sobriety_days'
const COLUMNS = 'date, status, memo'

/** Supabase가 한 번에 돌려주는 최대 줄 수 */
const PAGE_SIZE = 1000

function parseSobrietyDay(row) {
  return { date: row.date, status: row.status, memo: row.memo || '' }
}

/**
 * 전체 금주 기록 (최근 날짜 먼저). 최장 연속을 구하려고 모두 불러온다.
 * @returns {Promise<Array<{ date: string, status: string, memo: string }>>}
 */
export async function getSobrietyDays() {
  const userId = await getCurrentUserId()
  if (!userId) return []

  const rows = []
  for (;;) {
    const { data, error } = await supabase
      .from(TABLE)
      .select(COLUMNS)
      .eq('user_id', userId)
      .order('date', { ascending: false })
      .range(rows.length, rows.length + PAGE_SIZE - 1)

    if (error) throw error
    rows.push(...data)
    if (data.length < PAGE_SIZE) return rows.map(parseSobrietyDay)
  }
}

/**
 * 하루 기록 저장 (이미 있으면 바꾼다). 메모는 마신 날에만 남긴다.
 * @param {{ date: string, status: string, memo?: string }} day
 * @returns {Promise<{ day: { date: string, status: string, memo: string }, jellyAwarded: number }>}
 */
export async function saveSobrietyDay({ date, status, memo = '' }) {
  const userId = await getCurrentUserId()
  if (!userId) throw new Error('로그인이 필요합니다.')

  const { data, error } = await supabase
    .from(TABLE)
    .upsert(
      {
        user_id: userId,
        date,
        status,
        memo: status === SOBRIETY_STATUS.DRANK ? memo.trim() || null : null,
      },
      { onConflict: 'user_id,date' },
    )
    .select(COLUMNS)
    .single()

  if (error) throw error

  let jellyAwarded = 0
  if (status === SOBRIETY_STATUS.SOBER) {
    try {
      const result = await awardJellyForSoberDay(date, date === getLocalDateString())
      jellyAwarded = result?.awarded ?? 0
    } catch (jellyError) {
      // 젤리 지급에 실패해도 기록은 저장된 상태다
      console.error('젤리 지급 실패:', jellyError)
    }
  }

  return { day: parseSobrietyDay(data), jellyAwarded }
}

/**
 * 하루 기록 지우기 (기록 없음으로 되돌린다)
 * @param {string} date
 */
export async function deleteSobrietyDay(date) {
  const userId = await getCurrentUserId()
  if (!userId) throw new Error('로그인이 필요합니다.')

  const { error } = await supabase.from(TABLE).delete().eq('user_id', userId).eq('date', date)
  if (error) throw error
}
