import { getOpenAIClient } from './openaiProxy.js'
import {
  DIARY_IMAGE_GPT_NO_TEXT_RULES,
  finalizeDiaryImagePrompt,
} from '../constants/diaryImagePrompt.js'

// 이미지 생성 모델: GPT Image 2.5 Flare (빠른 일상 생성용). 편집 정밀도가 더 필요하면 'gpt-image-2.5-sunburst'
const IMAGE_MODEL = 'gpt-image-2.5-flare'

/**
 * GPT-4o로 일기 내용을 DALL-E 프롬프트로 변환
 * @param {string} content - 일기 내용
 * @returns {Promise<string>} 영문 이미지 프롬프트
 */
async function buildPromptFromDiary(content) {
  const systemPrompt = `You are an assistant that converts Korean diary entries into short English image generation prompts.
Rules:
- The main character is always "Posili", a small golden-ochre gumdrop-shaped potato blob with black dot eyes, pink blush cheeks, a tiny pursed kissy mouth and no arms or legs (only two tiny feet nubs).
- Style: colorful crayon drawing, thick black outlines, vibrant rich colors, multiple bright colors throughout the scene.
- Identify the dominant emotion in the diary and choose a matching main color (e.g. happy → bright yellow, sad → deep blue, excited → vivid orange-red, calm → sky blue, love → rose pink, etc.).
- Use that emotion color as the main color and add 3-4 complementary vivid crayon colors for objects and background details.
- Describe a single scene that captures the mood or key moment of the diary.
- Keep the prompt under 130 words.
- Always start the prompt with the main color description and overall color palette.
${DIARY_IMAGE_GPT_NO_TEXT_RULES}
- Output only the prompt, nothing else.`

  const response = await (await getOpenAIClient()).chat.completions.create({
    model: 'gpt-4o-mini',
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: content.substring(0, 500) },
    ],
    max_tokens: 150,
    temperature: 0.7,
  })

  return response.choices[0].message.content.trim()
}

/**
 * 일기 내용을 기반으로 AI 이미지 생성
 * @param {string} diaryContent - 일기 내용
 * @returns {Promise<{imageUrl: string, prompt: string}>}
 */
export async function generateDiaryImage(diaryContent) {
  try {
    // 1단계: 일기 내용 → 이미지 프롬프트 변환
    const prompt = finalizeDiaryImagePrompt(await buildPromptFromDiary(diaryContent))

    // 2단계: GPT Image 모델로 이미지 생성
    const response = await (await getOpenAIClient()).images.generate({
      model: IMAGE_MODEL,
      prompt,
      n: 1,
      size: '1024x1024',
      quality: 'low',
      // PNG(장당 약 2MB) 대신 WebP로 받아 Storage 용량을 1/10 수준으로 줄인다
      output_format: 'webp',
      output_compression: 80,
    })

    // GPT Image 모델은 base64 반환, 기존 모델은 url 반환
    const imageData = response.data[0]
    const imageUrl = imageData.url
      ?? (imageData.b64_json ? `data:image/webp;base64,${imageData.b64_json}` : null)

    if (!imageUrl) throw new Error('이미지 생성에 실패했습니다.')

    return { imageUrl, prompt }
  } catch (error) {
    console.error('이미지 생성 오류:', error)

    const msg = error.message || ''

    if (msg.includes('rate_limit') || msg.includes('Rate limit')) {
      throw new Error('API 사용량 제한에 도달했습니다. 잠시 후 다시 시도해주세요.')
    } else if (msg.includes('insufficient_quota') || msg.includes('quota') || msg.includes('billing')) {
      throw new Error('OpenAI API 크레딧이 부족합니다. OpenAI 대시보드에서 결제 정보를 확인해주세요.')
    } else if (msg.includes('invalid_api_key') || msg.includes('Invalid API key')) {
      throw new Error('OpenAI API 키가 유효하지 않습니다.')
    } else if (msg.includes('content_policy') || msg.includes('safety')) {
      throw new Error('이미지 생성 정책에 맞지 않는 내용이 포함되어 있습니다.')
    }

    throw new Error(`이미지 생성 실패: ${msg || '알 수 없는 오류'}`)
  }
}

/**
 * 요리 제목 → 포실이 손그림 스타일 이미지 프롬프트
 * @param {string} title
 * @returns {Promise<string>}
 */
async function buildPromptFromRecipeTitle(title) {
  const systemPrompt = `You are an assistant that converts Korean dish titles into short English image generation prompts.
Rules:
- The main character is always "Posili", a small golden-ochre gumdrop-shaped potato blob with black dot eyes, pink blush cheeks, a tiny pursed kissy mouth and no arms or legs (only two tiny feet nubs), cooking or presenting the dish.
- Style: hand-drawn crayon / colored pencil illustration, thick black outlines, soft paper texture feel, warm cozy kitchen atmosphere.
- Focus the scene on the named dish (plating, steam, ingredients visible) with Posili nearby.
- Keep the prompt under 120 words.
${DIARY_IMAGE_GPT_NO_TEXT_RULES}
- Output only the prompt, nothing else.`

  const response = await (await getOpenAIClient()).chat.completions.create({
    model: 'gpt-4o-mini',
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: `Dish title: ${(title || '').substring(0, 120)}` },
    ],
    max_tokens: 150,
    temperature: 0.7,
  })

  return response.choices[0].message.content.trim()
}

/**
 * 요리 제목 기반 포실이 손그림 스타일 레시피 이미지 생성
 * @param {string} title - 요리 제목
 * @returns {Promise<{imageUrl: string, prompt: string}>}
 */
export async function generateRecipeImage(title) {
  if (!title?.trim()) {
    throw new Error('요리 제목을 입력해주세요.')
  }

  try {
    const prompt = finalizeDiaryImagePrompt(await buildPromptFromRecipeTitle(title.trim()))

    const response = await (await getOpenAIClient()).images.generate({
      model: IMAGE_MODEL,
      prompt,
      n: 1,
      size: '1024x1024',
      quality: 'low',
      // PNG(장당 약 2MB) 대신 WebP로 받아 Storage 용량을 1/10 수준으로 줄인다
      output_format: 'webp',
      output_compression: 80,
    })

    const imageData = response.data[0]
    const imageUrl = imageData.url
      ?? (imageData.b64_json ? `data:image/webp;base64,${imageData.b64_json}` : null)

    if (!imageUrl) throw new Error('이미지 생성에 실패했습니다.')

    return { imageUrl, prompt }
  } catch (error) {
    console.error('레시피 이미지 생성 오류:', error)

    const msg = error.message || ''

    if (msg.includes('rate_limit') || msg.includes('Rate limit')) {
      throw new Error('API 사용량 제한에 도달했습니다. 잠시 후 다시 시도해주세요.')
    } else if (msg.includes('insufficient_quota') || msg.includes('quota') || msg.includes('billing')) {
      throw new Error('OpenAI API 크레딧이 부족합니다. OpenAI 대시보드에서 결제 정보를 확인해주세요.')
    } else if (msg.includes('invalid_api_key') || msg.includes('Invalid API key')) {
      throw new Error('OpenAI API 키가 유효하지 않습니다.')
    } else if (msg.includes('content_policy') || msg.includes('safety')) {
      throw new Error('이미지 생성 정책에 맞지 않는 내용이 포함되어 있습니다.')
    }

    throw new Error(`이미지 생성 실패: ${msg || '알 수 없는 오류'}`)
  }
}

/**
 * 프롬프트 미리보기 (디버깅용)
 */
export async function previewPrompt(content) {
  return await buildPromptFromDiary(content)
}
