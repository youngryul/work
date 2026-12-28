import { LocalNotifications } from '@capacitor/local-notifications'
import { APP_REMINDERS, APP_REMINDER_STORAGE_KEY } from '../constants/nativeApp.js'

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
      notifications: enabled.map(({ key, notificationId, title, body }) => {
        const [hour, minute] = settings[key].time.split(':').map(Number)
        return { id: notificationId, title, body, schedule: { on: { hour, minute } } }
      }),
    })
  }

  localStorage.setItem(APP_REMINDER_STORAGE_KEY, JSON.stringify(settings))
}
