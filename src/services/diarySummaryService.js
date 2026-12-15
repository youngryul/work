/**
 * 일기 요약 서비스 (주간·월간 일기 정리)
 * 예전 workReportService.js 에서 업무일지 부분을 걷어내고 일기 부분만 남긴 파일.
 * 업무일지는 workLogService.js 를 사용한다.
 */
import { getOpenAIProxyToken, OPENAI_CHAT_COMPLETIONS_URL } from './openaiProxy.js'
import { supabase } from '../config/supabase.js'
import { getCurrentUserId } from '../utils/authHelper.js'

/**
 * 주의 시작일 계산 (일요일)
 */
export function getWeekStart(date) {
  const d = new Date(date)
  d.setHours(0, 0, 0, 0) // 시간을 00:00:00으로 설정
  const day = d.getDay()
  const diff = d.getDate() - day
  const weekStart = new Date(d)
  weekStart.setDate(diff)
  return weekStart
}

/**
 * 주의 종료일 계산 (토요일)
 */
export function getWeekEnd(date) {
  const weekStart = getWeekStart(date)
  const weekEnd = new Date(weekStart)
  weekEnd.setDate(weekStart.getDate() + 6)
  weekEnd.setHours(23, 59, 59, 999) // 시간을 23:59:59로 설정
  return weekEnd
}

/**
 * 주간 일기가 있는 주 목록 조회 (일기 1개 이상인 주)
 * @param {number} year - 연도
 * @returns {Promise<Array<Object>>} 주 정보 배열 [{ weekStart, weekEnd, diaryCount, diaries }]
 */
export async function getWeeksWithDiaries(year) {
  const userId = await getCurrentUserId()
  if (!userId) {
    return []
  }

  try {
    const startDate = `${year}-01-01`
    const endDate = `${year}-12-31`

    const { getDiariesByMonth } = await import('./diaryService.js')
    
    // 해당 연도의 모든 일기 조회
    const allDiaries = []
    for (let month = 1; month <= 12; month++) {
      const diaries = await getDiariesByMonth(year, month)
      allDiaries.push(...diaries)
    }

    if (allDiaries.length === 0) {
      return []
    }

    // 주별로 그룹화
    const weeksMap = new Map()
    
    allDiaries.forEach((diary) => {
      const date = new Date(diary.date)
      const weekStart = getWeekStart(date)
      const weekEnd = getWeekEnd(date)
      const weekKey = weekStart.toISOString().split('T')[0]

      if (!weeksMap.has(weekKey)) {
        weeksMap.set(weekKey, {
          weekStart: weekKey,
          weekEnd: weekEnd.toISOString().split('T')[0],
          diaryCount: 0,
          diaries: []
        })
      }
      
      const week = weeksMap.get(weekKey)
      week.diaryCount++
      week.diaries.push(diary)
    })

    // 주 시작일 기준으로 정렬
    return Array.from(weeksMap.values()).sort((a, b) => 
      a.weekStart.localeCompare(b.weekStart)
    )
  } catch (error) {
    console.error('주간 일기 조회 실패:', error)
    throw error
  }
}

/**
 * 주간 일기 정리 생성
 * @param {string} weekStart - 주 시작일 (YYYY-MM-DD)
 * @param {string} weekEnd - 주 종료일 (YYYY-MM-DD)
 * @param {Array<Object>} diaries - 해당 주의 일기 배열
 * @returns {Promise<string>} AI가 생성한 주간 일기 정리
 */
export async function generateWeeklyDiarySummary(weekStart, weekEnd, diaries) {
  const userId = await getCurrentUserId()
  if (!userId) {
    throw new Error('로그인이 필요합니다.')
  }

  const apiKey = await getOpenAIProxyToken()

  if (!diaries || diaries.length === 0) {
    throw new Error('일기가 없습니다.')
  }

  // 날짜 포맷팅
  const [startYear, startMonth, startDay] = weekStart.split('-').map(Number)
  const [endYear, endMonth, endDay] = weekEnd.split('-').map(Number)
  const formattedWeek = `${startYear}년 ${startMonth}월 ${startDay}일 ~ ${endYear}년 ${endMonth}월 ${endDay}일`

  // 일기 요약
  const diariesSummary = diaries.map((d) => {
    const [year, month, day] = d.date.split('-').map(Number)
    return `## ${year}년 ${month}월 ${day}일\n${d.content}`
  }).join('\n\n---\n\n')

  try {
    const response = await fetch(OPENAI_CHAT_COMPLETIONS_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        messages: [
          {
            role: 'system',
            content: `당신은 전문적인 일기 정리 작성자입니다. 사용자가 제공한 한 주간의 일기들을 종합하여 주간 일기 정리를 작성합니다.

요구사항:
1. 한 주간의 일기들을 종합하여 주간 일기 정리 작성
2. 감정의 흐름과 변화를 분석
3. 주요 사건과 경험을 요약
4. 주간 감정 패턴과 특징을 분석하여 인사이트 제공
5. 따뜻하고 공감하는 톤으로 작성
6. 마크다운 형식을 사용하여 가독성 향상
7. 다음 주를 위한 격려와 조언 포함

형식:
- 제목: [주간 기간] 주간 일기 정리
- 주간 주요 경험 요약
- 감정의 흐름과 변화
- 주간 총평 및 인사이트
- 다음 주를 위한 다짐`
          },
          {
            role: 'user',
            content: `다음은 ${formattedWeek} 주간의 일기들입니다. 이를 바탕으로 주간 일기 정리를 작성해주세요.

${diariesSummary}

총 ${diaries.length}개의 일기가 있습니다.`
          }
        ],
        max_tokens: 2000,
        temperature: 0.7,
      }),
    })

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}))
      console.error('OpenAI API 오류:', errorData)
      throw new Error(`주간 일기 정리 생성 실패: ${errorData.error?.message || '알 수 없는 오류'}`)
    }

    const data = await response.json()
    return data.choices[0].message.content.trim()
  } catch (error) {
    console.error('주간 일기 정리 생성 오류:', error)
    throw error
  }
}

/**
 * 월간 일기 정리 생성 (편지 형식)
 * @param {number} year - 연도
 * @param {number} month - 월 (1-12)
 * @param {Array<Object>} diaries - 해당 월의 일기 배열
 * @returns {Promise<string>} AI가 생성한 월간 일기 정리 (편지 형식)
 */
export async function generateMonthlyDiarySummary(year, month, diaries) {
  const userId = await getCurrentUserId()
  if (!userId) {
    throw new Error('로그인이 필요합니다.')
  }

  const apiKey = await getOpenAIProxyToken()

  if (!diaries || diaries.length === 0) {
    throw new Error(`${year}년 ${month}월에는 일기가 없습니다.`)
  }

  // 일기 요약
  const diariesSummary = diaries.map((d) => {
    const [y, m, day] = d.date.split('-').map(Number)
    return `## ${y}년 ${m}월 ${day}일\n${d.content}`
  }).join('\n\n---\n\n')

  try {
    const response = await fetch(OPENAI_CHAT_COMPLETIONS_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        messages: [
          {
            role: 'system',
            content: `당신은 따뜻하고 친근한 편지 작가입니다. 사용자가 제공한 한 달간의 일기들을 바탕으로 월간 일기 정리를 편지 형식으로 작성합니다.

요구사항:
1. 한 달간의 일기들을 종합하여 월간 일기 정리를 편지 형식으로 작성
2. "안녕하세요, [이름]님" 또는 "안녕, [이름]아" 같은 친근한 인사로 시작
3. 한 달간의 주요 경험과 감정을 요약
4. 한 달간의 감정 패턴과 특징을 분석하여 인사이트 제공
5. 따뜻하고 격려하는 톤으로 작성
6. 마크다운 형식을 사용하여 가독성 향상
7. 다음 달을 위한 격려와 조언 포함
8. "다음 달에도 화이팅!" 같은 마무리 문구 포함

형식:
- 편지 인사
- 한 달간의 주요 경험 요약
- 감정의 흐름과 변화
- 한 달간의 총평 및 인사이트
- 다음 달을 위한 격려와 조언
- 편지 마무리`
          },
          {
            role: 'user',
            content: `다음은 ${year}년 ${month}월의 일기들입니다. 이를 바탕으로 월간 일기 정리를 편지 형식으로 작성해주세요.

${diariesSummary}

총 ${diaries.length}개의 일기가 있습니다.`
          }
        ],
        max_tokens: 2500,
        temperature: 0.8,
      }),
    })

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}))
      console.error('OpenAI API 오류:', errorData)
      throw new Error(`월간 일기 정리 생성 실패: ${errorData.error?.message || '알 수 없는 오류'}`)
    }

    const data = await response.json()
    return data.choices[0].message.content.trim()
  } catch (error) {
    console.error('월간 일기 정리 생성 오류:', error)
    throw error
  }
}

/**
 * 주간 일기 정리 저장
 * @param {string} weekStart - 주 시작일 (YYYY-MM-DD)
 * @param {string} weekEnd - 주 종료일 (YYYY-MM-DD)
 * @param {string} summaryContent - 주간 일기 정리 내용
 * @returns {Promise<Object>} 저장된 주간 일기 정리
 */
export async function saveWeeklyDiarySummary(weekStart, weekEnd, summaryContent) {
  const userId = await getCurrentUserId()
  if (!userId) {
    throw new Error('로그인이 필요합니다.')
  }

  try {
    const year = new Date(weekStart).getFullYear()
    
    // 기존 주간 일기 정리 확인
    const existing = await getWeeklyDiarySummary(weekStart, weekEnd)
    
    if (existing) {
      // 업데이트
      const { data, error } = await supabase
        .from('weekly_diary_summaries')
        .update({
          summary_content: summaryContent,
          updated_at: new Date().toISOString(),
        })
        .eq('week_start', weekStart)
        .eq('week_end', weekEnd)
        .eq('user_id', userId)
        .select()
        .single()

      if (error) {
        console.error('주간 일기 정리 업데이트 오류:', error)
        throw error
      }

      return data
    } else {
      // 생성
      const { data, error } = await supabase
        .from('weekly_diary_summaries')
        .insert({
          week_start: weekStart,
          week_end: weekEnd,
          year: year,
          summary_content: summaryContent,
          user_id: userId,
        })
        .select()
        .single()

      if (error) {
        console.error('주간 일기 정리 생성 오류:', error)
        throw error
      }

      return data
    }
  } catch (error) {
    console.error('주간 일기 정리 저장 실패:', error)
    throw error
  }
}

/**
 * 주간 일기 정리 조회
 * @param {string} weekStart - 주 시작일 (YYYY-MM-DD)
 * @param {string} weekEnd - 주 종료일 (YYYY-MM-DD)
 * @returns {Promise<Object|null>} 주간 일기 정리 또는 null
 */
export async function getWeeklyDiarySummary(weekStart, weekEnd) {
  const userId = await getCurrentUserId()
  if (!userId) {
    return null
  }

  try {
    const { data, error } = await supabase
      .from('weekly_diary_summaries')
      .select('*')
      .eq('week_start', weekStart)
      .eq('week_end', weekEnd)
      .eq('user_id', userId)
      .maybeSingle()

    if (error) {
      console.error('주간 일기 정리 조회 오류:', error)
      throw error
    }

    return data ? {
      ...data,
      weekStart: data.week_start,
      weekEnd: data.week_end,
      summaryContent: data.summary_content,
    } : null
  } catch (error) {
    console.error('주간 일기 정리 조회 실패:', error)
    throw error
  }
}

/**
 * 월간 일기 정리 저장
 * @param {number} year - 연도
 * @param {number} month - 월 (1-12)
 * @param {string} summaryContent - 월간 일기 정리 내용
 * @returns {Promise<Object>} 저장된 월간 일기 정리
 */
export async function saveMonthlyDiarySummary(year, month, summaryContent) {
  const userId = await getCurrentUserId()
  if (!userId) {
    throw new Error('로그인이 필요합니다.')
  }

  try {
    // 기존 월간 일기 정리 확인
    const existing = await getMonthlyDiarySummary(year, month)
    
    if (existing) {
      // 업데이트
      const { data, error } = await supabase
        .from('monthly_diary_summaries')
        .update({
          summary_content: summaryContent,
          updated_at: new Date().toISOString(),
        })
        .eq('year', year)
        .eq('month', month)
        .eq('user_id', userId)
        .select()
        .single()

      if (error) {
        console.error('월간 일기 정리 업데이트 오류:', error)
        throw error
      }

      return data
    } else {
      // 생성
      const { data, error } = await supabase
        .from('monthly_diary_summaries')
        .insert({
          year: year,
          month: month,
          summary_content: summaryContent,
          user_id: userId,
        })
        .select()
        .single()

      if (error) {
        console.error('월간 일기 정리 생성 오류:', error)
        throw error
      }

      return data
    }
  } catch (error) {
    console.error('월간 일기 정리 저장 실패:', error)
    throw error
  }
}

/**
 * 월간 일기 정리 조회
 * @param {number} year - 연도
 * @param {number} month - 월 (1-12)
 * @returns {Promise<Object|null>} 월간 일기 정리 또는 null
 */
export async function getMonthlyDiarySummary(year, month) {
  const userId = await getCurrentUserId()
  if (!userId) {
    return null
  }

  try {
    const { data, error } = await supabase
      .from('monthly_diary_summaries')
      .select('*')
      .eq('year', year)
      .eq('month', month)
      .eq('user_id', userId)
      .maybeSingle()

    if (error) {
      console.error('월간 일기 정리 조회 오류:', error)
      throw error
    }

    return data ? {
      ...data,
      summaryContent: data.summary_content,
    } : null
  } catch (error) {
    console.error('월간 일기 정리 조회 실패:', error)
    throw error
  }
}
