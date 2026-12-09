/** 일기 작성 모드 */
export const DIARY_MODE = {
  /** 이미지 생성 없이 글만 저장 */
  NORMAL: 'normal',
  /** AI 대문 그림 1컷 생성 */
  AI_COVER: 'ai_cover',
  /** 사진 첨부 (첨부하면 바로 자동 저장) */
  PHOTO: 'photo',
}

/** 첨부 사진 최대 장수 */
export const PHOTO_ATTACH_MAX = 10

/** (레거시) 예전 AI 4컷 장면 수 — 기존 4컷 일기 보기용 */
export const AI_FOUR_CUT_SCENE_COUNT = 4

/** 달력 대문 후보 최대 장수 (레거시 AI 4컷 장면 4 + 스트립 1 + 첨부 사진 10) */
export const DIARY_COVER_CANDIDATE_MAX = 15
