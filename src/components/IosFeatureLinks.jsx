import { openNativeScreen } from '../services/iosNativeService.js'
import { notifyJellyUpdated } from '../utils/jellyEvents.js'
import { showToast, TOAST_TYPES } from './Toast.jsx'

const FEATURES = [
  { screen: 'steps', label: '걸음', icon: '🚶' },
  { screen: 'dday', label: '디데이', icon: '📆' },
  { screen: 'notebooks', label: '필기 노트', icon: '✍️' },
]

/**
 * iOS 앱에만 있는 네이티브 화면 바로가기
 */
export default function IosFeatureLinks() {
  const handleOpen = async (screen) => {
    try {
      await openNativeScreen(screen)
      // 걸음 화면에서 젤리를 받았을 수 있다
      if (screen === 'steps') notifyJellyUpdated()
    } catch (error) {
      console.error('네이티브 화면 열기 오류:', error)
      showToast('화면을 열지 못했어요. 다시 시도해 주세요.', TOAST_TYPES.ERROR)
    }
  }

  return (
    <nav aria-label="아이폰 기능" className="flex flex-wrap gap-2 px-4 pt-4">
      {FEATURES.map(({ screen, label, icon }) => (
        <button
          key={screen}
          type="button"
          onClick={() => handleOpen(screen)}
          className="min-h-[44px] rounded-full bg-white/90 px-4 text-sm font-semibold text-gray-700 shadow-sm active:bg-gray-100"
        >
          {icon} {label}
        </button>
      ))}
    </nav>
  )
}
