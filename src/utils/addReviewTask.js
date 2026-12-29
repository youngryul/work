import { showToast, TOAST_TYPES } from '../components/Toast.jsx'
import { addReviewToTodayTasks } from '../services/studyNoteService.js'

const RESULT_MESSAGES = {
  added: '복습을 오늘 할 일에 등록했어요.',
  exists: '이미 오늘 할 일에 있어요.',
  empty: '오늘 복습할 질문이 없어서 등록하지 않았어요.',
}

/** 복습을 오늘 할 일로 등록하고 결과를 알려준다 (복습 카드·휴대폰 알림에서 함께 사용) */
export async function addReviewTaskWithToast() {
  try {
    const result = await addReviewToTodayTasks()
    showToast(RESULT_MESSAGES[result], result === 'added' ? TOAST_TYPES.SUCCESS : TOAST_TYPES.INFO)
  } catch (error) {
    console.error('복습 할 일 등록 오류:', error)
    showToast('오늘 할 일로 등록하지 못했어요. 잠시 후 다시 시도해 주세요.', TOAST_TYPES.ERROR)
  }
}
