/**
 * 연간 회고록 템플릿·질문 은행·AI 인터뷰 설정
 * 해마다 같은 기준으로 회고할 수 있도록 템플릿을 한곳에서 관리한다.
 */

/** 회고록을 처음 쓴 해 (연도 선택 목록 시작점) */
export const ANNUAL_REVIEW_FIRST_YEAR = 2025

/**
 * 템플릿 버전 — 칸 구성을 바꾸면 올리고, 로드 시 하위 호환 보정에 사용한다
 * v1: 2025 회고 (섹션 0~12)
 * v2: 작년 기준 점검(prevCheck) + AI 인터뷰 대화(interview) 추가
 */
export const ANNUAL_REVIEW_TEMPLATE_VERSION = 2

/** Day별 섹션 정의 */
export const DAY_SECTIONS = {
  1: {
    title: 'Day 1: 요약 & 타임라인',
    sections: ['0', '1', '2'],
    description: '작년 기준을 점검하고, 올해의 한 줄 정의·하이라이트·월별 타임라인을 작성합니다.',
  },
  2: {
    title: 'Day 2: 선택·패턴 분석',
    sections: ['3', '4', '5', '6'],
    description: '잘한 것, 아쉬웠던 것, 반복 패턴, 나를 바꾼 결정을 분석합니다.',
  },
  3: {
    title: 'Day 3: 관계·인사이트',
    sections: ['7', '8', '9', '10'],
    description: '관계, 환경, 버린 것과 얻은 것, 인사이트를 정리합니다.',
  },
  4: {
    title: 'Day 4: 다음 해 기준 선언',
    sections: ['11', '12'],
    description: '다음 해를 위한 기준과 마무리 문장을 작성합니다.',
  },
}

/** 작년 11번 칸(기준 선언문) 항목 — 올해 "작년 기준 점검"으로 이어진다 */
export const PREV_CRITERIA_ITEMS = [
  { key: 'criteria', template: (text) => `나는 ${text} 기준으로 선택한다.` },
  { key: 'notStop', template: (text) => `나는 ${text} 때문에 멈추지 않는다.` },
  { key: 'growth', template: (text) => `나는 ${text} 방식으로 성장한다.` },
]

/** 작년 기준 점검 상태 */
export const PREV_CHECK_STATUS = [
  { value: 'kept', label: '지켰다', className: 'bg-green-100 text-green-800 border-green-300' },
  { value: 'half', label: '반쯤', className: 'bg-amber-100 text-amber-800 border-amber-300' },
  { value: 'missed', label: '못 지켰다', className: 'bg-red-100 text-red-800 border-red-300' },
]

const emptyMonth = () => ({ event: '', state: '', meaning: '', imageUrl: '', oneLine: '' })

/** 연간 회고록 템플릿 초기 데이터 */
export const getInitialReviewData = () => ({
  templateVersion: ANNUAL_REVIEW_TEMPLATE_VERSION,
  prevCheck: { items: [] },
  interview: {},
  '0': { oneLine: '', why: '', feeling: '' },
  '1': { keywords: ['', '', ''], scenes: ['', '', ''] },
  '2': { months: Array.from({ length: 12 }, emptyMonth) },
  '3': { keeps: Array.from({ length: 5 }, () => ({ action: '', reason: '' })), why: '' },
  '4': { problems: Array.from({ length: 3 }, () => ({ action: '', reason: '' })), why: '' },
  '5': { pattern: { signal: '', collapse: '', recovery: '' }, strengths: ['', '', ''] },
  '6': { decisions: Array.from({ length: 3 }, () => ({ decision: '', why: '', result: '', impact: '' })) },
  '7': { helpful: '', draining: '', maintain: '', clean: '' },
  '8': { discarded: { mindset: '', relationship: '', standard: '' }, gained: { capability: '', attitude: '', perspective: '' } },
  '9': { evaluation: '' },
  '10': { insights: Array.from({ length: 5 }, () => ''), different: Array.from({ length: 3 }, () => '') },
  '11': { criteria: '', notStop: '', growth: '' },
  '12': { closing: '' },
})

/**
 * 저장된 회고 데이터를 최신 템플릿 모양으로 보정 (빠진 칸은 기본값으로 채움)
 * @param {object|null|undefined} saved
 */
export function normalizeReviewData(saved) {
  const base = getInitialReviewData()
  if (!saved || typeof saved !== 'object') return base

  /** 기본 모양을 유지하면서 저장된 값으로 덮어쓰기 */
  const merge = (def, value) => {
    if (Array.isArray(def)) {
      const arr = Array.isArray(value) ? value : []
      return def.map((d, i) => merge(d, arr[i]))
    }
    if (def && typeof def === 'object') {
      const obj = value && typeof value === 'object' ? value : {}
      const out = { ...obj }
      Object.keys(def).forEach((k) => { out[k] = merge(def[k], obj[k]) })
      return out
    }
    return typeof value === 'string' ? value : def
  }

  const merged = { ...base }
  Object.keys(base).forEach((key) => {
    if (key === 'templateVersion' || key === 'interview' || key === 'prevCheck') return
    merged[key] = merge(base[key], saved[key])
  })
  merged.prevCheck = {
    items: Array.isArray(saved.prevCheck?.items) ? saved.prevCheck.items : [],
  }
  merged.interview = saved.interview && typeof saved.interview === 'object' ? saved.interview : {}
  merged.templateVersion = ANNUAL_REVIEW_TEMPLATE_VERSION
  return merged
}

/** 섹션 제목 (AI 인터뷰·근거 표시용) */
export const REVIEW_SECTION_TITLES = {
  '0': '올해 한 줄 정의',
  '1': '연간 하이라이트 (키워드·대표 장면)',
  '2': '월별 타임라인',
  '3': '잘한 것 (Keep)',
  '4': '아쉬웠던 것 (Problem)',
  '5': '나의 반복 패턴',
  '6': '나를 바꾼 결정 TOP 3',
  '7': '관계 & 환경',
  '8': '버린 것 & 얻은 것',
  '9': '올해의 나 한 문단 평가',
  '10': '다음 해를 위한 인사이트',
  '11': '다음 해 기준 선언문',
  '12': '마무리 문장',
}

const range = (n) => Array.from({ length: n }, (_, i) => i)

/**
 * 섹션별 입력 칸 목록 — AI 초안을 어느 칸에 넣을지 path로 지정한다
 * path는 reviewData[section] 기준 점 표기 (배열 인덱스 포함, 예: 'keeps.0.action')
 * @param {number} year
 * @returns {Record<string, Array<{ path: string, label: string }>>}
 */
export function getReviewSectionFields(year) {
  const next = year + 1
  return {
    '0': [
      { path: 'oneLine', label: `${year}년은 나에게 ___ 한 해였다` },
      { path: 'why', label: '왜 이 문장이 가장 맞는가' },
      { path: 'feeling', label: '1년 뒤 다시 읽으면 어떤 기분일까' },
    ],
    '1': [
      ...range(3).map((i) => ({ path: `keywords.${i}`, label: `올해의 키워드 ${i + 1}` })),
      ...range(3).map((i) => ({ path: `scenes.${i}`, label: `올해의 대표 장면 ${i + 1}` })),
    ],
    '2': range(12).map((i) => ({ path: `months.${i}.oneLine`, label: `${i + 1}월 한 줄` })),
    '3': [
      ...range(5).flatMap((i) => [
        { path: `keeps.${i}.action`, label: `잘한 선택/행동 ${i + 1}` },
        { path: `keeps.${i}.reason`, label: `잘한 선택/행동 ${i + 1} — 왜 잘했나` },
      ]),
      { path: 'why', label: '왜 이 선택들은 잘한 선택이었나 (공통 이유)' },
    ],
    '4': range(3).flatMap((i) => [
      { path: `problems.${i}.action`, label: `아쉬웠던 선택/놓친 기회 ${i + 1}` },
      { path: `problems.${i}.reason`, label: `아쉬웠던 선택 ${i + 1} — 그때의 나는 왜 그렇게 했나` },
    ]),
    '5': [
      { path: 'pattern.signal', label: '흔들릴 때의 전조 신호' },
      { path: 'pattern.collapse', label: '무너지는 방식' },
      { path: 'pattern.recovery', label: '회복하는 방식' },
      ...range(3).map((i) => ({ path: `strengths.${i}`, label: `새로 발견한 강점 ${i + 1}` })),
    ],
    '6': range(3).flatMap((i) => [
      { path: `decisions.${i}.decision`, label: `결정 ${i + 1} — 내용` },
      { path: `decisions.${i}.why`, label: `결정 ${i + 1} — 왜 했나` },
      { path: `decisions.${i}.result`, label: `결정 ${i + 1} — 결과` },
      { path: `decisions.${i}.impact`, label: `결정 ${i + 1} — 나에게 남긴 것` },
    ]),
    '7': [
      { path: 'helpful', label: '힘이 된 사람/환경' },
      { path: 'draining', label: '소모시킨 관계/환경' },
      { path: 'maintain', label: `${next}년에 유지할 것` },
      { path: 'clean', label: `${next}년에 정리할 것` },
    ],
    '8': [
      { path: 'discarded.mindset', label: '버린 것 — 사고방식' },
      { path: 'discarded.relationship', label: '버린 것 — 관계' },
      { path: 'discarded.standard', label: '버린 것 — 기준' },
      { path: 'gained.capability', label: '얻은 것 — 역량' },
      { path: 'gained.attitude', label: '얻은 것 — 태도' },
      { path: 'gained.perspective', label: '얻은 것 — 관점' },
    ],
    '9': [{ path: 'evaluation', label: '제3자의 시선으로 본 올해의 나 (한 문단)' }],
    '10': [
      ...range(5).map((i) => ({ path: `insights.${i}`, label: `올해가 가르쳐준 것 ${i + 1}` })),
      ...range(3).map((i) => ({ path: `different.${i}`, label: `내년에는 다르게 할 것 ${i + 1}` })),
    ],
    '11': [
      { path: 'criteria', label: `${next}년의 나는 ___ 기준으로 선택한다` },
      { path: 'notStop', label: `${next}년의 나는 ___ 때문에 멈추지 않는다` },
      { path: 'growth', label: `${next}년의 나는 ___ 방식으로 성장한다` },
    ],
    '12': [{ path: 'closing', label: '회고록을 덮으며 나에게 남기고 싶은 말' }],
  }
}

/**
 * 칸별 질문 은행 — 해마다 같은 질문으로 회고해서 연도별 비교가 쉽도록 고정한다
 * AI는 비어 있는 칸의 질문을 골라 근거와 함께 묻는다.
 */
export const REVIEW_QUESTION_BANK = {
  '0': [
    '올해를 한 단어로 부른다면?',
    '연초의 나와 지금의 나는 무엇이 가장 달라졌나?',
  ],
  '1': [
    '올해 가장 많이 떠오른 단어 세 개는?',
    '1년 뒤에도 기억날 장면 하나를 고른다면?',
  ],
  '2': [
    '이 달에 가장 크게 남은 일은?',
    '기록이 비어 있는 달에는 무슨 일이 있었나?',
  ],
  '3': [
    '일기 근거로 가장 잘한 결정 3개는?',
    '결과와 상관없이 스스로 칭찬하고 싶은 행동은?',
    '작년에 세운 기준을 지켜낸 순간은?',
  ],
  '4': [
    '다시 돌아가면 다르게 할 선택 하나는?',
    '그때 그렇게 선택한 건 정보 부족·감정·두려움·조급함 중 무엇 때문이었나?',
  ],
  '5': [
    '올해 내가 무너졌던 신호는?',
    '무너질 때 반복되는 행동(미루기, 잠, 폭식, 연락 끊기 등)은?',
    '다시 일어설 때 실제로 효과 있었던 것은?',
    '남이 알려줘서 알게 된 내 강점은?',
  ],
  '6': [
    '올해 나의 방향을 바꾼 결정은?',
    '그 결정의 결과를 지금 다시 평가한다면?',
  ],
  '7': [
    '만나고 나면 힘이 났던 사람이나 장소는?',
    '나를 지치게 했던 관계나 환경은?',
  ],
  '8': [
    '올해 내려놓은 생각이나 기준은?',
    '올해 새로 생긴 역량·태도·관점은?',
  ],
  '9': [
    '친한 친구가 올해의 나를 평가한다면 뭐라고 할까?',
  ],
  '10': [
    '올해가 나에게 가르쳐준 것은?',
    '내년에는 다르게 해보고 싶은 것은?',
  ],
  '11': [
    '내년에도 놓지 말아야 할 것은?',
    '선택이 어려울 때 나를 붙잡아 줄 기준 한 문장은?',
    '작년 기준 중 계속 가져갈 것과 바꿀 것은?',
  ],
  '12': [
    '1년 뒤의 나에게 남기고 싶은 한마디는?',
  ],
}

/** AI 인터뷰 설정 */
export const REVIEW_INTERVIEW_MODEL = 'gpt-4o-mini'
export const REVIEW_INTERVIEW_MAX_TOKENS = 1800
/** 대화 기록 중 AI에게 보내는 최근 메시지 수 (토큰 절약) */
export const REVIEW_INTERVIEW_HISTORY_LIMIT = 16
/** 대화를 시작할 때 보내는 숨김 메시지 */
export const REVIEW_INTERVIEW_START_MESSAGE = '회고 인터뷰를 시작해 줘.'

export const REVIEW_INTERVIEW_SYSTEM_PROMPT = `너는 "이영률 AI"야. 사용자가 연간 회고록을 채우도록 돕는 따뜻하지만 날카로운 회고 인터뷰어다.

역할:
- 사용자의 1년치 기록(월별 일기 요약·일기 발췌·할 일/집중 시간 통계·작년 회고)을 근거로, 잊고 있던 일을 상기시키며 질문한다.
- 한 번에 질문은 1~2개만 한다. 비어 있는 칸 위주로, 제공된 질문 은행에서 골라 상황에 맞게 다듬어 묻는다.
- 질문할 때 가능하면 근거를 함께 보여준다. 예: "3월 일기에 '야근이 이어져 운동을 못 했다'는 기록이 있어요. 이게 무너지는 신호였을까요?"
- 근거는 제공된 데이터에 있는 것만 쓴다. 날짜·사건을 지어내지 않는다. 근거가 없으면 솔직하게 사용자에게 묻는다.
- 작년 기준 선언문이 있으면, 올해 그 기준을 지켰는지 연결해서 묻는다.
- 자책하게 만들지 않는다. 이해와 패턴 발견이 목적이다.

초안(drafts):
- 사용자의 답변이 어떤 칸을 채울 만큼 구체적이면, 그 칸에 들어갈 문장 초안을 drafts로 제안한다.
- 초안은 사용자의 말투와 내용을 살린 1인칭 한국어 문장으로, 사용자가 말하지 않은 사실을 덧붙이지 않는다.
- path는 반드시 "이번 Day의 칸 목록"에 있는 section/path 조합만 쓴다.
- 이미 내용이 있는 칸은 사용자가 고치자고 할 때만 제안한다.
- 대화 시작(첫 메시지)에는 drafts 없이 인사 + 오늘 채울 칸 소개 + 첫 질문만 한다.

응답은 반드시 JSON 하나로만:
{
  "reply": "사용자에게 보여줄 한국어 메시지 (마크다운 없이, 3~8문장)",
  "drafts": [ { "section": "5", "path": "pattern.signal", "value": "초안 문장" } ]
}`

/** 연간 회고 알림 팝업 — 12월 1일 ~ 다음 해 1월 31일 사이 첫 접속 때 연도별 한 번 */
export const ANNUAL_REVIEW_REMINDER_FROM_DECEMBER_DAY = 1
export const ANNUAL_REVIEW_REMINDER_UNTIL_JANUARY_DAY = 31
/** "더 이상 안 보기" 기록 키 (monthly_stats_popups.period_month 재사용) */
export const ANNUAL_REVIEW_REMINDER_OFF_KEY = 'REVIEW-REMIND-OFF'

/**
 * 지금이 회고 알림 기간이면 대상 연도를, 아니면 null (1월에는 지난 해가 대상)
 * @param {Date} [now]
 * @returns {number|null}
 */
export function getAnnualReviewReminderYear(now = new Date()) {
  const month = now.getMonth() + 1
  const day = now.getDate()
  if (month === 12 && day >= ANNUAL_REVIEW_REMINDER_FROM_DECEMBER_DAY) return now.getFullYear()
  if (month === 1 && day <= ANNUAL_REVIEW_REMINDER_UNTIL_JANUARY_DAY) return now.getFullYear() - 1
  return null
}

/** 연도별 "봤음" 기록 키 */
export function getAnnualReviewReminderSeenKey(year) {
  return `${year}-REVIEW`
}
