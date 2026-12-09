/**
 * 감정 일기 이미지 생성 서비스
 * Supabase Edge Function을 통해 OpenAI 모델을 사용하여 감정 기반 이미지 생성
 */
const POSILI_STYLE_FALLBACK =
  'Consistent art style: colorful crayon colored-pencil illustration, thick black outlines, soft paper texture. Main character is always the same Posili — a golden-ochre gumdrop-shaped potato blob with black dot eyes, pink blush cheeks, a tiny pursed kissy mouth, no arms or legs (only two tiny feet nubs), consistent in every image.'

/**
 * Edge Function 공통 호출
 * @param {Record<string, unknown>} body
 */
async function callGenerateImageFunction(body) {
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
  if (!supabaseUrl) {
    throw new Error('Supabase URL이 설정되지 않았습니다. .env 파일에 VITE_SUPABASE_URL을 추가해주세요.')
  }

  const functionName = 'generate-image-huggingface'
  const functionUrl = `${supabaseUrl}/functions/v1/${functionName}`

  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY
  if (!anonKey) {
    throw new Error('Supabase Anon Key가 설정되지 않았습니다. .env 파일에 VITE_SUPABASE_ANON_KEY를 추가해주세요.')
  }

  const response = await fetch(functionUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${anonKey}`,
    },
    body: JSON.stringify(body),
  })

  if (!response.ok) {
    const errorText = await response.text()
    let errorData
    try {
      errorData = JSON.parse(errorText)
    } catch {
      errorData = { error: errorText || response.statusText }
    }

    if (response.status === 404) {
      throw new Error(
        `Edge Function '${functionName}'이 배포되지 않았습니다. ` +
          `Supabase 대시보드 > Edge Functions에서 '${functionName}' 함수를 생성하고 배포해주세요.`,
      )
    }

    throw new Error(errorData.error || `HTTP ${response.status}: ${response.statusText}`)
  }

  return response.json()
}

function mapImageError(error) {
  const errorMessage = error.message || error.toString() || ''

  if (errorMessage.includes('배포되지 않았습니다') || errorMessage.includes('not found') || errorMessage.includes('404')) {
    return new Error(
      `Edge Function이 배포되지 않았습니다. ` +
        `Supabase 대시보드 > Edge Functions에서 'generate-image-huggingface' 함수를 생성하고 배포해주세요.`,
    )
  }

  if (errorMessage.includes('rate_limit') || errorMessage.includes('Rate limit') || errorMessage.includes('사용량 제한')) {
    return new Error('API 사용량 제한에 도달했습니다. 잠시 후 다시 시도해주세요.')
  }
  if (errorMessage.includes('quota') || errorMessage.includes('Quota') || errorMessage.includes('할당량')) {
    return new Error('무료 할당량을 초과했습니다. 내일 다시 시도해주세요.')
  }
  if (errorMessage.includes('model is currently loading') || errorMessage.includes('로딩 중')) {
    return new Error('모델이 로딩 중입니다. 30초 후 다시 시도해주세요.')
  }

  return new Error(`이미지 생성 실패: ${errorMessage || '알 수 없는 오류'}`)
}

/**
 * Supabase Edge Function을 통해 감정 분석 기반 이미지 생성
 * @param {string} diaryContent - 일기 내용
 * @param {{ sceneHint?: string, imagePrompt?: string }} [options]
 * @returns {Promise<{imageUrl: string, prompt: string, emotion?: string, scene?: string}>}
 */
export async function generateDiaryImageFree(diaryContent, options = {}) {
  try {
    let data
    if (options.imagePrompt) {
      data = await callGenerateImageFunction({ imagePrompt: options.imagePrompt })
    } else {
      const contentWithHint = options.sceneHint
        ? `${diaryContent}\n\n[Image focus: ${options.sceneHint}]`
        : diaryContent
      data = await callGenerateImageFunction({ diaryContent: contentWithHint })
    }

    if (!data || !data.imageUrl) {
      throw new Error(data?.error || '이미지 생성 실패: 응답 데이터가 올바르지 않습니다.')
    }

    return {
      imageUrl: data.imageUrl,
      prompt: data.prompt,
      emotion: data.emotion,
      scene: data.scene,
    }
  } catch (error) {
    console.error('무료 이미지 생성 오류:', error)
    throw mapImageError(error)
  }
}

/**
 * 일기 전체를 대문 1컷 장면으로 요약 계획
 * @param {string} diaryContent
 * @returns {Promise<{ emotion: string|null, storyline: string|null, styleLock: string, scene: object }>}
 */
export async function planDiaryCover(diaryContent) {
  try {
    const data = await callGenerateImageFunction({
      action: 'plan_cover',
      diaryContent,
    })
    if (!data?.scene) {
      throw new Error(data?.error || '대문 그림 계획을 만들지 못했습니다.')
    }
    return {
      emotion: data.emotion || null,
      storyline: data.storyline || null,
      styleLock: data.styleLock || POSILI_STYLE_FALLBACK,
      scene: data.scene,
    }
  } catch (error) {
    console.error('대문 그림 계획 오류:', error)
    throw mapImageError(error)
  }
}

/** 값이 있을 때만 "라벨: 값." 문장을 만든다 */
function optionalLine(label, value) {
  const text = typeof value === 'string' ? value.trim() : ''
  return text ? `${label}: ${text}.` : null
}

/**
 * 대문 1컷용 최종 이미지 프롬프트
 * @param {{ styleLock: string, storyline?: string|null, scene: object }} plan
 */
function buildCoverPrompt(plan) {
  const scene = plan.scene || {}
  return [
    plan.styleLock || POSILI_STYLE_FALLBACK,
    'A single cover illustration that sums up the whole day of a diary — the front page of the day in a calendar.',
    optionalLine('The day in one sentence', plan.storyline),
    `Key moment shown: ${scene.summary || 'Posili living the key moment of the day'}.`,
    `Setting: ${scene.setting || 'everyday place'}.`,
    `Posili: ${scene.action || 'Posili in the key moment'}.`,
    optionalLine('Posili body language', scene.posiliPose),
    optionalLine('Posili facial expression (same face design, only the emotion changes)', scene.expression),
    optionalLine('Camera', scene.camera),
    optionalLine('Key props and companions', scene.props),
    optionalLine('Small background clues of the other events of the day', scene.dayClues),
    optionalLine('Crayon motion effects', scene.motionCues),
    optionalLine('Mood and lighting', scene.mood),
    'Posili is the large, clear focal point near the center; background details support the story without clutter.',
    'Bold simple silhouette and strong color contrast so the picture still reads as a small square thumbnail.',
    'Do not default to food, meals, books, or studying unless the diary explicitly requires it.',
    'One unified scene: no collage, no split panels, no comic strip, no borders.',
  ]
    .filter(Boolean)
    .join(' ')
}

/**
 * 일기 내용으로 대문용 AI 그림 1장 생성
 * 1) 일기 전체를 한 장면으로 요약 2) 그림체 잠금 3) 이미지 1장 생성
 * 계획 단계가 실패하면 일기 원문으로 바로 생성하는 경로로 폴백한다.
 * @param {string} diaryContent
 * @param {{ onProgress?: (info: { phase: 'planning'|'drawing' }) => void }} [options]
 * @returns {Promise<{ imageUrl: string, prompt: string, emotion: string|null, plan: object|null }>}
 */
export async function generateDiaryCoverImage(diaryContent, options = {}) {
  let plan = null
  options.onProgress?.({ phase: 'planning' })

  try {
    plan = await planDiaryCover(diaryContent)
  } catch (err) {
    console.warn('대문 그림 계획 실패, 일기 원문으로 생성:', err)
  }

  options.onProgress?.({ phase: 'drawing' })

  const imagePrompt = plan ? buildCoverPrompt(plan) : null
  const result = imagePrompt
    ? await generateDiaryImageFree(diaryContent, { imagePrompt })
    : await generateDiaryImageFree(diaryContent, {
      sceneHint: 'one cover illustration that summarizes the whole day, Posili as the clear focal point',
    })

  return {
    imageUrl: result.imageUrl,
    prompt: result.prompt || imagePrompt || '',
    emotion: plan?.emotion || result.emotion || null,
    plan,
  }
}
