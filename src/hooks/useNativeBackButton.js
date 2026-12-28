import { useEffect, useRef } from 'react'
import { App } from '@capacitor/app'
import { isNativeApp } from '../utils/platform.js'

/** 타이머가 돌고 있을 수 있어, 뒤로 가기로 닫지 않고 앱만 내리는 화면 */
const KEEP_RUNNING_VIEWS = new Set(['pomodoro', 'study-timer'])

/**
 * 화면 전체를 덮는 모달이 열려 있는지
 * @returns {boolean}
 */
function hasOpenModal() {
  return [...document.querySelectorAll('.fixed.inset-0')].some(
    (element) =>
      element.getClientRects().length > 0 && getComputedStyle(element).pointerEvents !== 'none',
  )
}

/**
 * 안드로이드 뒤로 가기: 사이드바 닫기 → 모달 → 오늘 화면 → 앱 내리기
 * @param {{ currentView: string, setCurrentView: (view: string) => void, sidebarOpen: boolean, closeSidebar: () => void }} params
 */
export function useNativeBackButton(params) {
  const paramsRef = useRef(params)
  paramsRef.current = params

  useEffect(() => {
    if (!isNativeApp()) return undefined

    const listener = App.addListener('backButton', () => {
      const { currentView, setCurrentView, sidebarOpen, closeSidebar } = paramsRef.current
      if (sidebarOpen) {
        closeSidebar()
      } else if (KEEP_RUNNING_VIEWS.has(currentView)) {
        App.minimizeApp()
      } else if (currentView === 'summer-clock') {
        setCurrentView('today')
      } else if (hasOpenModal()) {
        // 작성 중인 내용을 잃지 않도록 화면은 옮기지 않고, Esc를 받는 모달만 닫는다
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
      } else if (currentView !== 'today') {
        setCurrentView('today')
      } else {
        App.minimizeApp()
      }
    })

    return () => {
      listener.then((handle) => handle.remove())
    }
  }, [])
}
