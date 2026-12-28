import { useState } from 'react'
import { APP_REMINDERS } from '../constants/nativeApp.js'
import { getAppReminderSettings, saveAppReminderSettings } from '../services/appReminderService.js'
import { showToast, TOAST_TYPES } from './Toast.jsx'

/**
 * 앱 하루 알림 설정 (모바일 앱에서만 표시)
 */
export default function AppReminderSettings() {
  const [settings, setSettings] = useState(getAppReminderSettings)
  const [isSaving, setIsSaving] = useState(false)

  const update = async (key, patch) => {
    const previous = settings
    const next = { ...settings, [key]: { ...settings[key], ...patch } }
    setSettings(next)
    setIsSaving(true)
    try {
      await saveAppReminderSettings(next)
    } catch (error) {
      console.error('앱 알림 저장 오류:', error)
      setSettings(previous)
      showToast(error?.message || '알림을 저장하지 못했습니다.', TOAST_TYPES.ERROR)
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div className="bg-white rounded-lg shadow-md p-6 border border-gray-200">
      <h2 className="text-2xl font-bold text-gray-800 mb-6">휴대폰 알림</h2>
      <div className="space-y-4">
        {APP_REMINDERS.map(({ key, label }) => (
          <div key={key} className="flex items-center gap-3 p-4 bg-gray-50 rounded-lg">
            <label className="flex flex-1 items-center gap-3 text-lg font-semibold text-gray-800">
              <input
                type="checkbox"
                className="w-5 h-5 accent-green-600"
                checked={settings[key].enabled}
                disabled={isSaving}
                onChange={(e) => update(key, { enabled: e.target.checked })}
              />
              {label}
            </label>
            <input
              type="time"
              aria-label={`${label} 시간`}
              value={settings[key].time}
              disabled={isSaving || !settings[key].enabled}
              onChange={(e) => e.target.value && update(key, { time: e.target.value })}
              className="border border-gray-300 rounded-lg px-3 py-2 disabled:opacity-50"
            />
          </div>
        ))}
      </div>
    </div>
  )
}
