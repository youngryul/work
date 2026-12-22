import { useState, useEffect, useCallback } from 'react'
import { useAuth } from '../contexts/AuthContext.jsx'
import { getNotificationSettings } from '../services/notificationSettingsService.js'
import { getPendingTokenPurchaseRequestCount } from '../services/aiTokenPurchaseService.js'
import {
  fetchBacklogStaleReminderPayload,
  hasBacklogStaleReminderToday,
} from '../services/backlogStaleReminderService.js'

/**
 * 알림 상태를 관리하는 커스텀 훅
 */
export function useNotifications() {
  const { user, userRole } = useAuth()
  const canUseNotifications = userRole === 'admin' || userRole === 'superuser'
  const [purchaseRequestReminder, setPurchaseRequestReminder] = useState({
    isOpen: false,
    count: 0,
  })
  const [backlogStaleReminder, setBacklogStaleReminder] = useState({
    isOpen: false,
    tasks: [],
    message: '',
  })
  const [isLoading, setIsLoading] = useState(true)

  const checkNotifications = useCallback(async () => {
    if (!user || !canUseNotifications) {
      setPurchaseRequestReminder({ isOpen: false, count: 0 })
      setBacklogStaleReminder({ isOpen: false, tasks: [], message: '' })
      setIsLoading(false)
      return
    }

    setIsLoading(true)
    try {
      if (!user?.id) {
        setIsLoading(false)
        return
      }

      const notificationSettings = await getNotificationSettings()

      const alreadyShownBacklogStale = await hasBacklogStaleReminderToday(user.id)
      if (notificationSettings.backlogStaleEnabled && !alreadyShownBacklogStale) {
        const { tasks, message } = await fetchBacklogStaleReminderPayload()
        if (tasks.length > 0) {
          setBacklogStaleReminder({ isOpen: true, tasks, message })
        } else {
          setBacklogStaleReminder({ isOpen: false, tasks: [], message: '' })
        }
      } else {
        setBacklogStaleReminder({ isOpen: false, tasks: [], message: '' })
      }

      if (userRole === 'admin') {
        const pendingPurchaseCount = await getPendingTokenPurchaseRequestCount()
        setPurchaseRequestReminder({
          isOpen: pendingPurchaseCount > 0,
          count: pendingPurchaseCount,
        })
      } else {
        setPurchaseRequestReminder({ isOpen: false, count: 0 })
      }
    } catch (error) {
      console.error('알림 확인 오류:', error)
    } finally {
      setIsLoading(false)
    }
  }, [user, canUseNotifications, userRole])

  useEffect(() => {
    if (!user || !canUseNotifications) {
      setPurchaseRequestReminder({ isOpen: false, count: 0 })
      setBacklogStaleReminder({ isOpen: false, tasks: [], message: '' })
      setIsLoading(false)
      return
    }

    checkNotifications()
    const interval = setInterval(checkNotifications, 5 * 60 * 1000)
    return () => clearInterval(interval)
  }, [user?.id, canUseNotifications, checkNotifications])

  return {
    purchaseRequestReminder,
    backlogStaleReminder,
    isLoading,
    setPurchaseRequestReminder,
    setBacklogStaleReminder,
    refreshNotifications: checkNotifications,
  }
}
