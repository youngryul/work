/**
 * 앱으로 돌아오는 인증 링크.
 * AndroidManifest.xml의 custom_url_scheme, Supabase Redirect URLs 설정과 같아야 한다.
 * (맥 앱이 쓰는 potatobuddy:// 와 겹치지 않게 따로 둔다)
 */
export const NATIVE_AUTH_SCHEME = 'com.youngryul.potatobuddy'
export const NATIVE_CALLBACK_URL = `${NATIVE_AUTH_SCHEME}://auth/callback`
export const NATIVE_RECOVERY_URL = `${NATIVE_AUTH_SCHEME}://auth/recovery`

/** 마지막으로 처리한 인증 링크 저장 키 (앱이 다시 켜져도 같은 코드를 두 번 쓰지 않게) */
export const HANDLED_AUTH_URL_STORAGE_KEY = 'handledAuthUrl'

/** 앱 하루 알림 (로컬 알림이라 기기마다 따로 저장) */
export const APP_REMINDERS = [
  {
    key: 'todo',
    notificationId: 1001,
    label: '할 일 알림',
    title: '오늘 할 일을 확인해 볼까요?',
    body: '포실이가 오늘 할 일을 챙겨 뒀어요.',
    defaultTime: '09:00',
  },
  {
    key: 'diary',
    notificationId: 1002,
    label: '일기 알림',
    title: '오늘 하루는 어땠나요?',
    body: '포실이와 함께 일기를 남겨 보세요.',
    defaultTime: '21:00',
  },
  {
    key: 'study',
    notificationId: 1003,
    label: '복습 알림',
    title: '공부한 것을 떠올려 볼까요?',
    body: '하루를 시작하기 전에 복습 질문에 답해 보세요.',
    defaultTime: '08:30',
    actionTypeId: 'STUDY_REVIEW',
  },
]
/** 복습 알림에 붙는 '오늘 할 일로 등록' 버튼 */
export const ADD_REVIEW_TASK_ACTION_ID = 'add-review-task'
export const APP_REMINDER_ACTION_TYPES = [
  {
    id: 'STUDY_REVIEW',
    // foreground: 앱이 열려야 할 일을 저장할 수 있다 (iOS)
    actions: [{ id: ADD_REVIEW_TASK_ACTION_ID, title: '오늘 할 일로 등록', foreground: true }],
  },
]
export const APP_REMINDER_STORAGE_KEY = 'appReminderSettings'
