import { supabase } from '../config/supabase.js'
import {
  assertSufficientTokensForDiaryCover,
  consumeTokensForDiaryCover,
} from './aiTokenService.js'
import { generateDiaryCoverImage } from './freeImageService.js'
import { uploadImageFromUrl } from './imageService.js'
import { getCurrentUserId } from '../utils/authHelper.js'
import { awardJellyForDiaryWrite } from './jellyService.js'
import { DIARY_COVER_CANDIDATE_MAX, DIARY_MODE } from '../constants/diaryModes.js'
import { AI_DIARY_COVER_TOKEN_COST } from '../constants/aiTokenSettings.js'

/**
 * 일기 서비스
 * Supabase를 통한 일기 CRUD 작업 및 AI 이미지 생성
 */

function parseSceneUrls(value) {
  if (!value) return []
  if (Array.isArray(value)) return value.filter(Boolean)
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value)
      return Array.isArray(parsed) ? parsed.filter(Boolean) : []
    } catch {
      return []
    }
  }
  return []
}

function normalizeDiaryRow(data) {
  if (!data) return null
  return {
    ...data,
    imageUrl: data.image_url,
    imagePrompt: data.image_prompt,
    emotion: data.emotion,
    attachedImages: data.attached_images || [],
    fourCutUrl: data.four_cut_url || null,
    fourCutSceneUrls: parseSceneUrls(data.four_cut_scene_urls),
    coverImageUrl: data.cover_image_url || null,
    handwritingPreviewPath: data.handwriting_preview_path || null,
  }
}

/**
 * 달력 대문 후보 (AI 대문 그림 + 첨부 사진, 레거시 4컷 장면·스트립 포함)
 * @param {object|null} diary
 * @returns {string[]}
 */
export function getDiaryCoverCandidates(diary) {
  if (!diary) return []
  const urls = []
  const push = (url) => {
    if (url && !urls.includes(url) && urls.length < DIARY_COVER_CANDIDATE_MAX) {
      urls.push(url)
    }
  }
  ;(diary.fourCutSceneUrls || []).forEach(push)
  push(diary.fourCutUrl)
  ;(diary.attachedImages || []).forEach(push)
  push(diary.imageUrl)
  return urls
}

/**
 * 달력 썸네일 URL
 * @param {object|null} diary
 * @returns {string|null}
 */
export function getDiaryThumbUrl(diary) {
  if (!diary) return null
  return diary.coverImageUrl
    || diary.imageUrl
    || diary.fourCutSceneUrls?.[0]
    || diary.fourCutUrl
    || diary.attachedImages?.[0]
    || null
}

/**
 * 일기 저장
 * @param {string} date
 * @param {string} content
 * @param {boolean} _regenerateImage - 미사용 (mode로 대체)
 * @param {Array<string>} attachedImages - 첨부 사진
 * @param {{
 *   skipImageGeneration?: boolean,
 *   mode?: string,
 *   onCoverProgress?: (info: { phase: 'planning'|'drawing'|'saving' }) => void,
 * }} [options]
 */
export async function saveDiary(
  date,
  content,
  _regenerateImage = false,
  attachedImages = [],
  options = {},
) {
  const {
    skipImageGeneration = false,
    mode = DIARY_MODE.NORMAL,
    onCoverProgress,
  } = options
  const userId = await getCurrentUserId()
  if (!userId) {
    throw new Error('로그인이 필요합니다.')
  }

  try {
    const existing = await getDiaryByDate(date)

    let imageUrl = existing?.imageUrl || existing?.image_url || null
    let imagePrompt = existing?.imagePrompt || existing?.image_prompt || null
    let remainingBalance = null
    let emotion = null
    let fourCutUrl = existing?.fourCutUrl || existing?.four_cut_url || null
    let fourCutSceneUrls = existing?.fourCutSceneUrls || []
    let coverImageUrl = existing?.coverImageUrl || existing?.cover_image_url || null
    let tokensConsumedCount = 0
    let tokensUsed = 0

    // 새 AI 대문 그림을 만들면 예전 4컷 데이터는 비운다 (구 그림과 새 그림이 섞여 보이지 않도록)
    let clearLegacyFourCut = false

    if (mode === DIARY_MODE.AI_COVER && !skipImageGeneration) {
      await assertSufficientTokensForDiaryCover()

      const cover = await generateDiaryCoverImage(content, {
        onProgress: ({ phase }) => onCoverProgress?.({ phase }),
      })

      onCoverProgress?.({ phase: 'saving' })
      let permanentUrl = cover.imageUrl
      try {
        // Edge Function이 WebP로 생성하므로 확장자도 맞춘다
        const uploaded = await uploadImageFromUrl(
          cover.imageUrl,
          'diaries',
          `${date}-cover-${Date.now()}.webp`,
        )
        if (uploaded) permanentUrl = uploaded
      } catch {
        // 업로드 실패 시 임시 URL 유지
      }

      // 대문이 없거나 이전 AI 그림(4컷 포함)이었다면 새 그림으로 교체 (첨부 사진을 대문으로 골랐다면 유지)
      const previousAiUrls = [...(existing?.fourCutSceneUrls || []), existing?.fourCutUrl, existing?.imageUrl]
      if (!coverImageUrl || previousAiUrls.includes(coverImageUrl)) {
        coverImageUrl = permanentUrl
      }

      emotion = cover.emotion
      imagePrompt = cover.prompt
      imageUrl = permanentUrl
      fourCutUrl = null
      fourCutSceneUrls = []
      clearLegacyFourCut = true

      remainingBalance = await consumeTokensForDiaryCover()
      tokensConsumedCount = 1
      tokensUsed = AI_DIARY_COVER_TOKEN_COST
    }

    const upsertData = {
      date,
      content,
      user_id: userId,
      attached_images: attachedImages && attachedImages.length > 0 ? attachedImages : [],
      updated_at: new Date().toISOString(),
    }

    if (imageUrl !== null) upsertData.image_url = imageUrl
    if (imagePrompt !== null) upsertData.image_prompt = imagePrompt
    if (emotion !== null) upsertData.emotion = emotion
    if (fourCutUrl !== null || clearLegacyFourCut) upsertData.four_cut_url = fourCutUrl
    if (fourCutSceneUrls) upsertData.four_cut_scene_urls = fourCutSceneUrls
    if (coverImageUrl !== null) upsertData.cover_image_url = coverImageUrl

    const { data, error } = await supabase
      .from('diaries')
      .upsert(upsertData, {
        onConflict: 'date,user_id',
      })
      .select()
      .single()

    if (error) {
      console.error('일기 저장 오류:', error)
      throw error
    }

    let jellyAwarded = 0
    try {
      const jellyResult = await awardJellyForDiaryWrite(date)
      jellyAwarded = jellyResult?.awarded ?? 0
    } catch (jellyError) {
      console.error('젤리 지급 실패:', jellyError)
    }

    return {
      ...normalizeDiaryRow(data),
      remainingBalance,
      tokensConsumed: tokensConsumedCount > 0,
      tokensConsumedCount,
      tokensUsed,
      jellyAwarded,
    }
  } catch (error) {
    console.error('일기 저장 실패:', error)
    throw error
  }
}

/**
 * 첨부 사진 자동 저장 (사진을 추가·삭제할 때마다 호출)
 * 대표 사진이 없거나 삭제된 사진이었다면 남은 후보 중 첫 장으로 바꾼다.
 * @param {string} date
 * @param {string} content
 * @param {string[]} attachedImages
 */
export async function saveDiaryAttachedImages(date, content, attachedImages) {
  const userId = await getCurrentUserId()
  if (!userId) {
    throw new Error('로그인이 필요합니다.')
  }

  const existing = await getDiaryByDate(date)
  const images = attachedImages || []
  const candidates = getDiaryCoverCandidates({ ...(existing || {}), attachedImages: images })
  const currentCover = existing?.coverImageUrl || null
  const coverImageUrl = currentCover && candidates.includes(currentCover)
    ? currentCover
    : (candidates[0] || null)

  const { data, error } = await supabase
    .from('diaries')
    .upsert({
      date,
      content,
      user_id: userId,
      attached_images: images,
      cover_image_url: coverImageUrl,
      updated_at: new Date().toISOString(),
    }, {
      onConflict: 'date,user_id',
    })
    .select()
    .single()

  if (error) {
    console.error('첨부 사진 저장 오류:', error)
    throw error
  }

  // 젤리는 날짜당 1회만 지급됨
  try {
    await awardJellyForDiaryWrite(date)
  } catch (jellyError) {
    console.error('젤리 지급 실패:', jellyError)
  }

  return normalizeDiaryRow(data)
}

/**
 * 달력 대문 이미지 변경
 * @param {string} date
 * @param {string} coverImageUrl
 */
export async function updateDiaryCoverImage(date, coverImageUrl) {
  const userId = await getCurrentUserId()
  if (!userId) {
    throw new Error('로그인이 필요합니다.')
  }
  if (!coverImageUrl) {
    throw new Error('대문 이미지를 선택해주세요.')
  }

  const { data, error } = await supabase
    .from('diaries')
    .update({
      cover_image_url: coverImageUrl,
      updated_at: new Date().toISOString(),
    })
    .eq('date', date)
    .eq('user_id', userId)
    .select()
    .single()

  if (error) {
    console.error('대문 이미지 변경 오류:', error)
    throw error
  }

  return normalizeDiaryRow(data)
}

export async function getDiaryByDate(date) {
  const userId = await getCurrentUserId()
  if (!userId) {
    return null
  }

  try {
    const { data, error } = await supabase
      .from('diaries')
      .select('*')
      .eq('date', date)
      .eq('user_id', userId)
      // 일기가 없는 날은 정상 상황이므로 maybeSingle 사용 (single은 0행이면 406 응답을 남긴다)
      .maybeSingle()

    if (error) {
      throw error
    }
    if (!data) {
      return null
    }

    return normalizeDiaryRow(data)
  } catch (error) {
    console.error('일기 조회 오류:', error)
    throw error
  }
}

export async function getDiariesByMonth(year, month) {
  const userId = await getCurrentUserId()
  if (!userId) {
    return []
  }

  try {
    const lastDay = new Date(year, month, 0).getDate()
    const startDate = `${year}-${String(month).padStart(2, '0')}-01`
    const endDate = `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`

    const { data, error } = await supabase
      .from('diaries')
      .select('*')
      .eq('user_id', userId)
      .gte('date', startDate)
      .lte('date', endDate)
      .order('date', { ascending: true })

    if (error) {
      throw error
    }

    return (data || []).map(normalizeDiaryRow)
  } catch (error) {
    console.error('월별 일기 조회 오류:', error)
    throw error
  }
}

/**
 * 오늘 이전에 쓴 일기 날짜 목록 (랜덤 일기용)
 * @param {string} today YYYY-MM-DD
 * @returns {Promise<string[]>}
 */
export async function getPastDiaryDates(today) {
  const userId = await getCurrentUserId()
  if (!userId) return []

  const { data, error } = await supabase
    .from('diaries')
    .select('date')
    .eq('user_id', userId)
    .lt('date', today)
    .order('date', { ascending: false })

  if (error) {
    console.error('과거 일기 날짜 조회 오류:', error)
    throw error
  }

  return (data || []).map((row) => row.date)
}

export async function deleteDiary(date) {
  const userId = await getCurrentUserId()
  if (!userId) {
    throw new Error('로그인이 필요합니다.')
  }

  try {
    const { error } = await supabase
      .from('diaries')
      .delete()
      .eq('date', date)
      .eq('user_id', userId)

    if (error) {
      throw error
    }
  } catch (error) {
    console.error('일기 삭제 오류:', error)
    throw error
  }
}
