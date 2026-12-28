import { useEffect, useState } from 'react'
import { MOBILE_TAB_ITEMS } from '../constants/navigationMenu.js'
import { isMainMenuItemAllowed } from '../constants/roleMenuPermissions.js'
import { useRoleMenuPermissions } from '../hooks/useRoleMenuPermissions.js'
import { useAuth } from '../contexts/AuthContext.jsx'

const TEXT_INPUT_SELECTOR =
  'textarea, [contenteditable="true"], input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=file]):not([type=range])'

/**
 * 모바일 하단 탭 (768px 미만에서만 표시, '더보기'는 전체 메뉴를 연다)
 * @param {{ currentView: string, onViewChange: (view: string) => void, onOpenMenu: () => void }} props
 */
export default function BottomTabBar({ currentView, onViewChange, onOpenMenu }) {
  const { userRole } = useAuth()
  const { permissions } = useRoleMenuPermissions(userRole)
  const [isTyping, setIsTyping] = useState(false)

  const allowedMenuIds = new Set(permissions?.allowedMenuIds ?? [])
  const items = MOBILE_TAB_ITEMS.filter((item) => isMainMenuItemAllowed(item.id, allowedMenuIds, item))
  const isOtherView = !items.some((item) => item.id === currentView)

  // 키보드가 올라오면 탭이 입력창을 가리므로 숨긴다
  useEffect(() => {
    const update = () => setIsTyping(Boolean(document.activeElement?.matches(TEXT_INPUT_SELECTOR)))
    const updateAfterBlur = () => setTimeout(update, 0)
    document.addEventListener('focusin', update)
    document.addEventListener('focusout', updateAfterBlur)
    return () => {
      document.removeEventListener('focusin', update)
      document.removeEventListener('focusout', updateAfterBlur)
    }
  }, [])

  // 화면 아래 떠 있는 버튼을 탭 위로 올리는 표시 (index.css)
  useEffect(() => {
    document.body.classList.add('has-bottom-tabs')
    return () => document.body.classList.remove('has-bottom-tabs')
  }, [])

  const tabClass = (isActive) =>
    `flex flex-1 flex-col items-center justify-center gap-0.5 text-xs ${
      isActive ? 'text-green-700 font-bold' : 'text-gray-500'
    }`

  return (
    <nav
      aria-label="주요 메뉴"
      className={`${isTyping ? 'hidden' : 'flex'} md:hidden fixed inset-x-0 bottom-0 z-30 h-16 border-t border-gray-200 bg-white/95 backdrop-blur-sm`}
    >
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          onClick={() => onViewChange(item.id)}
          aria-current={currentView === item.id ? 'page' : undefined}
          className={tabClass(currentView === item.id)}
        >
          <span className="text-xl leading-none" aria-hidden="true">{item.icon}</span>
          {item.tabLabel}
        </button>
      ))}
      <button type="button" onClick={onOpenMenu} className={tabClass(isOtherView)}>
        <span className="text-xl leading-none" aria-hidden="true">☰</span>
        더보기
      </button>
    </nav>
  )
}
