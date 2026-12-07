/**
 * 논문 노트 상수
 * 3단계 읽기법(조감도 → 내용 파악 → 깊은 이해)과 5C를 노트 양식에 맞춰 정리한다.
 */

/** 읽기 단계 (read_stage = 완료한 차수) */
export const PAPER_READ_STAGES = [
  { value: 0, label: '읽기 전', short: '전', badge: 'bg-gray-100 text-gray-500' },
  { value: 1, label: '1차 완료', short: '1차', badge: 'bg-amber-50 text-amber-700' },
  { value: 2, label: '2차 완료', short: '2차', badge: 'bg-sky-50 text-sky-700' },
  { value: 3, label: '3차 완료', short: '3차', badge: 'bg-emerald-50 text-emerald-700' },
]

/** 다음 할 일 (2차에서 막혔을 때의 세 가지 선택지 포함) */
export const PAPER_NEXT_ACTIONS = [
  { value: 'continue', label: '계속 읽기' },
  { value: 'background', label: '배경 공부 후 재도전' },
  { value: 'drop', label: '내려놓기' },
]

/** 유형 (5C — Category) */
export const PAPER_TYPES = [
  { value: 'measurement', label: '측정 연구' },
  { value: 'analysis', label: '기존 시스템 분석' },
  { value: 'prototype', label: '프로토타입 소개' },
  { value: 'survey', label: '서베이' },
  { value: 'other', label: '기타' },
]

/** 그림·도표 점검 항목 (2차 읽기) */
export const PAPER_FIGURE_CHECKS = [
  { key: 'axis', label: '축 라벨이 제대로 있음' },
  { key: 'error_bars', label: '오차 막대가 있음' },
  { key: 'significant', label: '통계적으로 의미 있는 결론' },
]

/**
 * 노트 섹션 (문제 / 방법 / 평가 방식 / 내 연구에 쓸 점 / 한계 / 맥락)
 * stage: 이 섹션을 주로 채우는 읽기 차수 — 화면에서 "지금 채울 칸"을 강조하는 데 쓴다.
 * c5: 연결되는 5C 항목
 */
export const PAPER_NOTE_SECTIONS = [
  {
    id: 'problem',
    number: 1,
    title: '문제',
    stage: 1,
    stageHint: '1차 · 제목·초록·서론·결론',
    fields: [
      { key: 'problem', label: '무엇을 풀려고 하나? 왜 기존 방법으로는 안 되나?', rows: 3 },
    ],
  },
  {
    id: 'method',
    number: 2,
    title: '방법',
    stage: 2,
    stageHint: '1차에 뼈대, 2차에 채움',
    c5: 'Contributions',
    fields: [
      { key: 'method', label: '핵심 아이디어', rows: 3 },
      { key: 'contributions', label: '주요 기여 1~3개', rows: 3 },
      { key: 'theory', label: '이론적 기반 (수식을 훑어보고)', rows: 2 },
    ],
  },
  {
    id: 'evaluation',
    number: 3,
    title: '평가 방식',
    stage: 2,
    stageHint: '2차 · 그림·표를 자세히',
    fields: [
      { key: 'evaluation', label: '데이터셋 / 비교 대상(baseline) / 지표', rows: 3 },
      { key: 'evidence', label: '결과가 주장을 실제로 뒷받침하나?', rows: 2 },
    ],
    figureCheck: true,
  },
  {
    id: 'research',
    number: 4,
    title: '내 연구에 쓸 점',
    stage: 3,
    stageHint: '2차에 후보, 3차에 확정',
    fields: [
      { key: 'use_direct', label: '바로 가져다 쓸 수 있는 것', rows: 2 },
      { key: 'use_adapt', label: '바꿔서 써야 하는 것', rows: 2 },
      { key: 'follow_up', label: '후속 연구 아이디어', rows: 2 },
    ],
  },
  {
    id: 'limits',
    number: 5,
    title: '한계',
    stage: 3,
    stageHint: '3차 · 머릿속에서 재구현',
    c5: 'Correctness',
    fields: [
      { key: 'limits_stated', label: '저자가 직접 밝힌 한계', rows: 2 },
      { key: 'assumptions', label: '내가 찾은 숨은 가정', rows: 2 },
      { key: 'weaknesses', label: '실험·분석의 약점 / 빠진 관련 연구', rows: 2 },
    ],
  },
  {
    id: 'context',
    number: 6,
    title: '맥락 · 참고문헌',
    stage: 2,
    stageHint: '읽으면서 수시로',
    c5: 'Context',
    fields: [
      { key: 'related', label: '연결되는 논문 (이미 읽음 ✓ / 읽을 것 ☆)', rows: 3 },
      { key: 'terms', label: '모르는 용어', rows: 2 },
      { key: 'questions', label: '저자에게 묻고 싶은 질문', rows: 2 },
    ],
  },
]

/** 읽기 차수별 할 일 (편집 화면 가이드) */
export const PAPER_READING_GUIDE = [
  {
    stage: 1,
    title: '1차 · 조감도',
    time: '5~10분',
    todos: [
      '제목·초록·서론을 주의 깊게 읽기',
      '섹션·하위 섹션 제목만 보고 본문은 건너뛰기',
      '수식은 훑어보며 이론적 기반 파악',
      '결론 읽기',
      '참고문헌을 훑으며 이미 읽은 것 확인',
    ],
    goal: '5C 중 유형·맥락·기여를 대략 답하고, 계속 읽을지 정하기',
  },
  {
    stage: 2,
    title: '2차 · 내용 파악',
    time: '최대 1시간',
    todos: [
      '증명 같은 세부는 건너뛰고 꼼꼼히 읽으며 요점 메모',
      '그림·도표의 축 라벨·오차 막대 확인',
      '아직 안 읽은 중요한 참고문헌 표시',
      '모르는 용어·저자에게 물을 질문 적기',
    ],
    goal: '주장과 근거를 남에게 요약해 줄 수 있으면 완료 (한 줄 요약 작성)',
  },
  {
    stage: 3,
    title: '3차 · 깊은 이해',
    time: '초보 4~5시간 / 숙련 약 1시간',
    todos: [
      '같은 가정을 두고 머릿속에서 재구현한 뒤 원문과 비교',
      '모든 문장의 가정을 찾아내고 의심하기',
      '나라면 어떻게 표현할지 생각하기',
      '후속 연구 아이디어 메모',
    ],
    goal: '강점·약점, 숨은 가정, 빠진 인용, 실험 문제를 짚을 수 있으면 완료',
  },
]

/** 마지막으로 고른 내 연구 필터 (localStorage) */
export const PAPER_TOPIC_FILTER_STORAGE_KEY = 'paperNotes.topicFilter'
