import { LocalNotifications } from '@capacitor/local-notifications'
import {
  ADD_REVIEW_TASK_ACTION_ID,
  APP_REMINDERS,
  APP_REMINDER_ACTION_TYPES,
  APP_REMINDER_STORAGE_KEY,
} from '../constants/nativeApp.js'
import { isNativeApp } from '../utils/platform.js'

/**
 * @typedef {Record<string, { enabled: boolean, time: string }>} AppReminderSettings
 */

/**
 * 이 기기에 저장된 하루 알림 설정
 * @returns {AppReminderSettings}
 */
export function getAppReminderSettings() {
  let saved = {}
  try {
    saved = JSON.parse(localStorage.getItem(APP_REMINDER_STORAGE_KEY) || '{}') || {}
  } catch {
    // 저장값이 깨졌으면 기본값을 쓴다
  }
  return Object.fromEntries(
    APP_REMINDERS.map(({ key, defaultTime }) => [
      key,
      { enabled: Boolean(saved[key]?.enabled), time: saved[key]?.time || defaultTime },
    ]),
  )
}

/**
 * 설정에 맞춰 알림을 다시 예약하고 저장한다.
 * @param {AppReminderSettings} settings
 */
export async function saveAppReminderSettings(settings) {
  const enabled = APP_REMINDERS.filter(({ key }) => settings[key].enabled)

  if (enabled.length > 0) {
    const { display } = await LocalNotifications.requestPermissions()
    if (display !== 'granted') {
      throw new Error('휴대폰 설정에서 포실이 알림을 허용해 주세요.')
    }
  }

  await LocalNotifications.cancel({
    notifications: APP_REMINDERS.map(({ notificationId }) => ({ id: notificationId })),
  })

  if (enabled.length > 0) {
    await LocalNotifications.schedule({
      notifications: enabled.map(({ key, notificationId, title, body, actionTypeId }) => {
        const [hour, minute] = settings[key].time.split(':').map(Number)
        return { id: notificationId, title, body, actionTypeId, schedule: { on: { hour, minute } } }
      }),
    })
  }

  localStorage.setItem(APP_REMINDER_STORAGE_KEY, JSON.stringify(settings))
}

/**
 * 복습 알림을 누른 것을 감시한다. (앱이 꺼져 있을 때 누른 것도 앱이 켜진 뒤 전달된다)
 * @param {(request: { addTask: boolean }) => void} onOpen - addTask: '오늘 할 일로 등록' 버튼을 눌렀는지
 * @returns {() => void} 해제 함수
 */
export function listenStudyReminder(onOpen) {
  if (!isNativeApp()) return () => {}
  const studyId = APP_REMINDERS.find(({ key }) => key === 'study').notificationId
  LocalNotifications.registerActionTypes({ types: APP_REMINDER_ACTION_TYPES }).catch((error) => {
    console.error('알림 버튼 등록 오류:', error)
  })
  const listener = LocalNotifications.addListener('localNotificationActionPerformed', ({ actionId, notification }) => {
    if (notification.id === studyId) onOpen({ addTask: actionId === ADD_REVIEW_TASK_ACTION_ID })
  })
  return () => {
    listener.then((handle) => handle.remove())
  }
}
