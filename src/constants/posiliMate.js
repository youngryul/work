/**
 * 포실이 메이트 (매일 브리핑 · 월요일 주간 리뷰) 상수
 * 매일 브리핑은 AI 없이 아래 대사 풀에서 골라 만들고,
 * 주간 리뷰는 규칙 기반 대사를 기본으로 보여주되 사용자가 원하면 AI 코칭을 1회 받는다.
 */

/** 리포트 종류 (posili_mate_reports.report_type) */
export const POSILI_MATE_TYPES = {
  DAILY: 'daily',
  WEEKLY: 'weekly',
}

/** 리포트 테이블 (supabase-posili-mate-reports.sql) */
export const POSILI_MATE_TABLE = 'posili_mate_reports'

/** 테이블이 아직 없을 때 "봤음" 기록을 대신 남길 localStorage 키 접두사 */
export const POSILI_MATE_SEEN_STORAGE_PREFIX = 'posiliMateSeen'

/** 포실이 기본 이미지 */
export const POSILI_MATE_CHARACTER_IMAGE = '/images/포실이.png'

/** 이만큼 미룬 할 일은 잔소리 대상 */
export const POSILI_MATE_POSTPONE_NAG_COUNT = 3

/** 백로그에 이 일수 이상 머문 할 일은 "묵은 할 일" */
export const POSILI_MATE_STALE_DAYS = 14

/** 묵은 할 일이 이 개수 이상이면 잔소리 */
export const POSILI_MATE_STALE_NAG_COUNT = 5

/** 오늘 남은 할 일이 이 개수를 넘으면 과부하 잔소리 (어제 완료 수의 2배와 비교해 큰 값 사용) */
export const POSILI_MATE_OVERLOAD_MIN = 8

/** 주간 리뷰 AI 코칭에 보낼 완료 할 일 제목 최대 개수 */
export const POSILI_MATE_AI_MAX_TITLES = 15

/** 주간 리뷰 AI 코칭 모델·응답 길이 */
export const POSILI_MATE_AI_MODEL = 'gpt-4o-mini'
export const POSILI_MATE_AI_MAX_TOKENS = 1200

/** 0(일)~6(토) 요일 이름 */
export const POSILI_MATE_WEEKDAY_LABELS = ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일']

/**
 * 매일 브리핑 대사 풀 — {count}, {title}, {weekday} 같은 자리표시자를 채워 쓴다
 * 같은 날에는 같은 대사가 나오도록 날짜로 고른다 (새로고침해도 바뀌지 않게)
 */
export const POSILI_DAILY_LINES = {
  greeting: [
    '좋은 아침! 포실이가 어제를 정리해 왔어 📋',
    '왔구나! 어제 한 일부터 같이 보자 🐾',
    '오늘도 출근 완료! 포실이 비서가 브리핑할게 ✍️',
  ],
  yesterdayZero: [
    '어제는 완료한 게 하나도 없네… 쉬는 날이었으면 괜찮아! 오늘은 딱 하나만 해보자 🥺',
    '어제는 체크가 0개야. 포실이 조금 서운한데? 오늘은 제일 쉬운 것부터 시작하자!',
  ],
  yesterdayFew: [
    '어제 {count}개 해냈어. 적어도 멈추지 않은 게 중요해 👍',
    '어제 {count}개 완료! 작은 걸음도 걸음이야. 오늘은 하나만 더 해볼까?',
  ],
  yesterdayGood: [
    '어제 {count}개나 끝냈어! 이 페이스 아주 좋아 ✨',
    '어제 {count}개 완료! 포실이가 꼬리 흔드는 중이야 🐶',
  ],
  yesterdayGreat: [
    '어제 무려 {count}개! 오늘은 포실이가 박수부터 칠게 👏👏',
    '{count}개라니… 어제의 너 정말 대단했어 🔥 무리는 하지 말고!',
  ],
  beatDayBefore: [
    '그저께보다 {diff}개 더 했어. 점점 올라가는 중이야 📈',
  ],
  postponed: [
    "'{title}' 벌써 {count}번째 미뤘어! 너무 크면 쪼개서 첫 단계만 해보자 ✂️",
    "'{title}'… {count}번 미룬 거 포실이는 다 보고 있어 👀 오늘 5분만 손대볼까?",
  ],
  staleBacklog: [
    '백로그에 2주 넘게 묵은 할 일이 {count}개야. 안 할 건 과감히 정리하는 것도 실력이야 🧹',
    '2주 넘은 할 일이 {count}개 쌓였어. 오늘 하나라도 해치우거나 지워보자!',
  ],
  todayEmpty: [
    '오늘 할 일이 아직 비어 있어! 백로그에서 2~3개만 골라 오자 📥',
  ],
  todayOverloaded: [
    '오늘 남은 할 일이 {count}개야. 평소보다 많아! 꼭 해야 할 것만 남기고 나머지는 백로그로 보내자 🙅',
  ],
  todayReady: [
    '오늘은 {count}개 남았어. 제일 귀찮은 것부터 먼저 끝내면 하루가 가벼워져 💪',
    '남은 할 일 {count}개! 포실이가 옆에서 지켜볼게 👀',
  ],
  todayAllDone: [
    '오늘 할 일은 벌써 다 끝냈네? 여유 있으면 백로그에서 하나 더 데려와 볼까 😎',
  ],
}

/** 주간 리뷰 규칙 기반 대사 풀 */
export const POSILI_WEEKLY_LINES = {
  headlineUp: '지난주 {count}개 완료! 그 전 주보다 {diff}개 늘었어 📈',
  headlineDown: '지난주 {count}개 완료. 그 전 주보다 {diff}개 줄었어… 이번 주에 만회하자!',
  headlineSame: '지난주 {count}개 완료! 꾸준함이 제일 무서운 거 알지? 💪',
  headlineZero: '지난주는 완료 기록이 없어. 이번 주는 포실이랑 다시 시작해 보자 🌱',
  praiseActiveDays: '일주일 중 {count}일이나 할 일을 끝냈어. 꾸준함 최고! 🏅',
  praiseUp: '완료 수가 지지난주보다 {diff}개 늘었어. 성장 중이야 🌱',
  praiseKeyTasks: '핵심 할 일을 {count}개 끝냈어. 중요한 걸 먼저 챙긴 거 칭찬해 ⭐',
  praiseStudy: '집중 시간이 총 {duration}이야. 진짜 열심히 했다 📚',
  praiseBestDay: '{weekday}에 {count}개로 제일 불타올랐어 🔥',
  praiseNetDown: '새로 생긴 할 일보다 {diff}개 더 끝내서 백로그가 줄었어 🧹',
  improveDown: '완료 수가 지지난주보다 {diff}개 줄었어. 바빴던 거라면 괜찮아, 이번 주에 리듬만 되찾자',
  improveFewDays: '할 일을 끝낸 날이 {count}일뿐이야. 하루 1개라도 매일 하는 습관을 만들어 보자',
  improvePostponed: "'{title}'를 {count}번 미뤘어. 쪼개거나, 날짜를 박아두거나, 안 할 거면 지우자",
  improveStale: '2주 넘게 묵은 할 일이 {count}개야. 이번 주에 한 번 정리 시간을 갖자',
  improveNetUp: '끝낸 것보다 새로 생긴 할 일이 {diff}개 더 많아. 백로그가 불어나는 중이야 ⚠️',
  suggestBestDay: '{weekday}에 컨디션이 좋았으니 이번 주 중요한 일은 {weekday}에 배치해 봐',
  suggestPostponed: "가장 많이 미룬 '{title}'는 이번 주 월요일에 첫 단계만 해보자",
  suggestStale: '금요일에 10분만 백로그 정리 시간을 잡아보자',
  suggestDaily: '매일 아침 오늘 할 일을 3개만 골라서 시작해 보자',
  suggestKeep: '지금 리듬 그대로 유지! 이번 주도 포실이가 응원할게',
  closing: '이번 주도 포실이가 옆에서 잔소리하며 도와줄게! 화이팅 🐾',
}

/**
 * 주간 리뷰 AI 코칭 시스템 프롬프트
 * 통계(JSON)와 할 일 제목 일부를 받아 포실이 말투로 칭찬·개선점·제안을 만든다
 */
export const POSILI_WEEKLY_AI_SYSTEM_PROMPT = `너는 사용자의 할 일 관리 앱에 사는 귀여운 강아지 캐릭터 "포실이"야.
사용자의 비서이자 메이트로서 지난주 할 일 기록을 리뷰해 줘.

말투 규칙:
- 친근한 반말, 다정하지만 해야 할 말은 하는 "잔소리하는 비서" 느낌
- 문장마다 이모지는 최대 1개
- 통계에 없는 사실을 지어내지 말 것. 숫자는 주어진 값만 사용
- 할 일 제목을 언급할 때는 작은따옴표로 감쌀 것

반드시 아래 JSON 형식으로만 답해:
{
  "headline": "지난주를 한 문장으로 요약 (40자 이내)",
  "praises": ["구체적인 칭찬 (60자 이내)", "..."],
  "improvements": ["구체적인 개선점·잔소리 (60자 이내)", "..."],
  "suggestions": ["이번 주에 바로 할 수 있는 행동 제안 (60자 이내)", "..."],
  "closing": "응원 한마디 (40자 이내)"
}
praises 2~3개, improvements 1~3개, suggestions 정확히 3개.
기록이 거의 없으면 칭찬은 시도한 점 위주로, 제안은 아주 작은 시작으로 해 줘.`
