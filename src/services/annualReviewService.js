import { supabase } from '../config/supabase.js'
import { getCurrentUserId } from '../utils/authHelper.js'
import { createTask, getBacklogTasks } from './taskService.js'
import { DAY_SECTIONS } from '../constants/annualReview.js'
import { SYSTEM_CATEGORY_DAILY } from '../constants/categories.js'

/**
 * 연간 회고록 데이터 조회
 * @param {string} year - 연도 (예: '2025')
 * @returns {Promise<Object|null>} 회고록 데이터
 */
export async function getAnnualReview(year = '2025') {
  const userId = await getCurrentUserId()
  if (!userId) {
    return null
  }

  const { data, error } = await supabase
    .from('annual_review')
    .select('*')
    .eq('user_id', userId)
    .eq('year', year)
    .maybeSingle()

  if (error) {
    console.error('회고록 조회 오류:', error)
    return null
  }

  if (!data) {
    return null
  }

  try {
    return {
      id: data.id,
      year: data.year,
      reviewData: JSON.parse(data.reviewdata),
      completedDays: JSON.parse(data.completeddays),
      createdAt: data.createdat,
      updatedAt: data.updatedat,
    }
  } catch (parseError) {
    console.error('회고록 데이터 파싱 오류:', parseError)
    return null
  }
}

/**
 * 연간 회고록 데이터 저장
 * @param {string} year - 연도 (예: '2025')
 * @param {Object} reviewData - 회고록 데이터
 * @param {Array<number>} completedDays - 완료된 Day 배열
 * @returns {Promise<Object|null>} 저장된 회고록 데이터
 */
export async function saveAnnualReview(year = '2025', reviewData, completedDays) {
  const userId = await getCurrentUserId()
  if (!userId) {
    throw new Error('로그인이 필요합니다.')
  }

  try {
    // 기존 데이터 확인
    const existing = await getAnnualReview(year)

    const reviewDataJson = JSON.stringify(reviewData)
    const completedDaysJson = JSON.stringify(completedDays)
    const now = Date.now()

    if (existing) {
      // 업데이트
      const { data, error } = await supabase
        .from('annual_review')
        .update({
          reviewdata: reviewDataJson,
          completeddays: completedDaysJson,
          updatedat: now,
        })
        .eq('id', existing.id)
        .eq('user_id', userId)
        .select()
        .single()

      if (error) {
        console.error('회고록 업데이트 오류:', error)
        throw error
      }

      return {
        id: data.id,
        year: data.year,
        reviewData: JSON.parse(data.reviewdata),
        completedDays: JSON.parse(data.completeddays),
        createdAt: data.createdat,
        updatedAt: data.updatedat,
      }
    } else {
      // 생성
      const { data, error } = await supabase
        .from('annual_review')
        .insert({
          year,
          reviewdata: reviewDataJson,
          completeddays: completedDaysJson,
          createdat: now,
          updatedat: now,
          user_id: userId,
        })
        .select()
        .single()

      if (error) {
        console.error('회고록 생성 오류:', error)
        throw error
      }

      return {
        id: data.id,
        year: data.year,
        reviewData: JSON.parse(data.reviewdata),
        completedDays: JSON.parse(data.completeddays),
        createdAt: data.createdat,
        updatedAt: data.updatedat,
      }
    }
  } catch (error) {
    console.error('회고록 저장 오류:', error)
    throw error
  }
}




/**
 * 연간 회고 4단계를 백로그 할 일로 등록 (이미 있는 제목·완료한 단계는 건너뜀)
 * 예: "📘 2026 회고 1단계: 요약 & 타임라인"
 * @param {number} year
 * @returns {Promise<{ created: number, skipped: number }>}
 */
export async function addAnnualReviewStepsToBacklog(year) {
  const [backlog, review] = await Promise.all([
    getBacklogTasks(),
    getAnnualReview(String(year)),
  ])
  const existingTitles = new Set(backlog.map((task) => task.title))
  const completedDays = new Set(review?.completedDays || [])

  let created = 0
  let skipped = 0
  for (const [dayKey, info] of Object.entries(DAY_SECTIONS)) {
    const day = Number(dayKey)
    const stepName = info.title.replace(/^Day \d+:\s*/, '')
    const title = `📘 ${year} 회고 ${day}단계: ${stepName}`
    if (completedDays.has(day) || existingTitles.has(title)) {
      skipped += 1
      continue
    }
    await createTask(title, SYSTEM_CATEGORY_DAILY, false, {
      memo: `${info.description}\n연간 회고 화면에서 "이영률 AI와 회고 채우기"로 대화하며 채워 보세요.`,
    })
    created += 1
  }
  return { created, skipped }
}
