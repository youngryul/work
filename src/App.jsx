import { useState, useEffect, lazy, Suspense } from 'react'
import { AuthProvider, useAuth } from './contexts/AuthContext.jsx'
import { recordUserActivity } from './services/userActivityService.js'
import LandingPage from './components/LandingPage.jsx'
import LoginForm from './components/LoginForm.jsx'
import ResetPasswordView from './components/ResetPasswordView.jsx'
import TodayView from './components/TodayView.jsx'
import CategorySettingsModal from './components/CategorySettingsModal.jsx'
import BottomTabBar from './components/BottomTabBar.jsx'
import { useNativeBackButton } from './hooks/useNativeBackButton.js'
import IosFeatureLinks from './components/IosFeatureLinks.jsx'
import NavigationSidebar from './components/NavigationSidebar.jsx'
import NotificationCenter from './components/NotificationCenter.jsx'
import AnnouncementBanner from './components/AnnouncementBanner.jsx'
import ToastContainer from './components/Toast.jsx'
import JellyBalanceBadge from './components/JellyBalanceBadge.jsx'
import DiaryCalendarBalanceBar from './components/DiaryCalendarBalanceBar.jsx'
import TokenDepositRequestModal from './components/TokenDepositRequestModal.jsx'
import ExcelThemeHeader from './components/ExcelThemeHeader.jsx'
import AdSenseBanner from './components/AdSenseBanner.jsx'
import MonthlyStatsPopupModal from './components/MonthlyStatsPopupModal.jsx'
import YearEndReviewModal from './components/YearEndReviewModal.jsx'
import AnnualReviewReminderModal from './components/AnnualReviewReminderModal.jsx'
import { getAnnualReview } from './services/annualReviewService.js'
import {
  ANNUAL_REVIEW_REMINDER_OFF_KEY,
  getAnnualReviewReminderSeenKey,
  getAnnualReviewReminderYear,
} from './constants/annualReview.js'
import PosiliMateModal from './components/posili/PosiliMateModal.jsx'
import {
  getPendingPosiliMateReport,
  markPosiliMateReportSeen,
  buildPosiliMatePreview,
} from './services/posiliMateService.js'
import {
  getYearEndReviewTargetYear,
  getYearEndReviewSeenKey,
  fetchYearEndReviewStats,
} from './services/yearEndReviewService.js'
import { listenNativeNavigation } from './services/iosNativeService.js'
import { listenStudyReminder } from './services/appReminderService.js'
import { addReviewTaskWithToast } from './utils/addReviewTask.js'
import { isIosApp } from './utils/platform.js'
import { useNotifications } from './hooks/useNotifications.js'
import { isFirstDayOfMonth, getLastMonthInfo } from './utils/summaryReminder.js'
import { markBacklogStaleReminderShown } from './services/backlogStaleReminderService.js'
import {
  hasSeenMonthlyStatsPopup,
  markMonthlyStatsPopupSeen,
  fetchMonthlyStatsSummary,
} from './services/monthlyStatsPopupService.js'
import { applyDailyRoutinesToToday } from './services/routineService.js'
import { getThemeWrapperClass, APP_THEMES, POSILY_BACKGROUND_IMAGE } from './constants/appThemes.js'
import { useAiTokenInfo } from './hooks/useAiTokenInfo.js'
import { RECIPE_IMAGE_GENERATION_TOKEN_COST } from './constants/aiTokenSettings.js'
import { JELLY_UPDATED_EVENT } from './utils/jellyEvents.js'
import { showToast, TOAST_TYPES } from './components/Toast.jsx'

// 첫 화면(오늘)을 뺀 나머지 화면은 처음 열 때 불러와 첫 로딩을 줄인다
const BacklogView = lazy(() => import('./components/BacklogView.jsx'))
const TodoCalendarView = lazy(() => import('./components/TodoCalendarView.jsx'))
const ScheduleCalendarView = lazy(() => import('./components/ScheduleCalendarView.jsx'))
const GraduateTimetableView = lazy(() => import('./components/GraduateTimetableView.jsx'))
const GraduateNotesView = lazy(() => import('./components/Graduate/GraduateNotesView.jsx'))
const NotebookView = lazy(() => import('./components/notebook/NotebookView.jsx'))
const MemoView = lazy(() => import('./components/memo/MemoView.jsx'))
const PaperNotesView = lazy(() => import('./components/paper/PaperNotesView.jsx'))
const CalendarView = lazy(() => import('./components/CalendarView.jsx'))
const AnnualReviewView = lazy(() => import('./components/AnnualReviewView.jsx'))
const RecordMainView = lazy(() => import('./components/RecordMainView.jsx'))
const WorkLogView = lazy(() => import('./components/worklog/WorkLogView.jsx'))
const StudyNotesView = lazy(() => import('./components/study/StudyNotesView.jsx'))
const RecordForm = lazy(() => import('./components/RecordForm.jsx'))
const GoalView = lazy(() => import('./components/goals/GoalView.jsx'))
const BucketlistView = lazy(() => import('./components/bucketlist/BucketlistView.jsx'))
const ReadingView = lazy(() => import('./components/reading/ReadingView.jsx'))
const TravelView = lazy(() => import('./components/travel/TravelView.jsx'))
const DomesticTravelView = lazy(() => import('./components/travel/DomesticTravelView.jsx'))
const TravelItineraryView = lazy(() => import('./components/travel/TravelItineraryView.jsx'))
const TravelAlbumView = lazy(() => import('./components/travel/TravelAlbumView.jsx'))
const SummerClockView = lazy(() => import('./components/SummerClockView.jsx'))
const PomodoroView = lazy(() => import('./components/PomodoroView.jsx'))
const StudyTimerView = lazy(() => import('./components/StudyTimerView.jsx'))
const FiveYearQuestionView = lazy(() => import('./components/FiveYearQuestionView.jsx'))
const FoodCalorieCalculator = lazy(() => import('./components/FoodCalorieCalculator.jsx'))
const WeightTrackingView = lazy(() => import('./components/weight/WeightTrackingView.jsx'))
const CongratulatoryMoneyView = lazy(() => import('./components/CongratulatoryMoneyView.jsx'))
const LedgerView = lazy(() => import('./components/ledger/LedgerView.jsx'))
const SideIncomeView = lazy(() => import('./components/SideIncomeView.jsx'))
const OfficetelPurchaseView = lazy(() => import('./components/officetel/OfficetelPurchaseView.jsx'))
const FridgeInventoryView = lazy(() => import('./components/FridgeInventoryView.jsx'))
const RecipeView = lazy(() => import('./components/recipe/RecipeView.jsx'))
const ToeicVocabView = lazy(() => import('./components/ToeicVocabView.jsx'))
const AnnouncementView = lazy(() => import('./components/AnnouncementView.jsx'))
const FeedbackView = lazy(() => import('./components/feedback/FeedbackView.jsx'))
const SettingsView = lazy(() => import('./components/SettingsView.jsx'))
const AdminDashboard = lazy(() => import('./components/admin/AdminDashboard.jsx'))
const NonogramView = lazy(() => import('./components/NonogramView.jsx'))
const SudokuView = lazy(() => import('./components/SudokuView.jsx'))
const StockWatchView = lazy(() => import('./components/stock/StockWatchView.jsx'))
const GachaView = lazy(() => import('./components/gacha/GachaView.jsx'))
const FarmView = lazy(() => import('./components/farm/FarmView.jsx'))
const FarmFieldView = lazy(() => import('./components/farm/FarmFieldView.jsx'))
const ShopView = lazy(() => import('./components/shop/ShopView.jsx'))
const MyPageView = lazy(() => import('./components/gacha/MyPageView.jsx'))
const RoutineView = lazy(() => import('./components/RoutineView.jsx'))

/** 화면 코드를 불러오는 동안 표시 */
const VIEW_LOADING = <div className="py-12 text-center text-gray-500">불러오는 중...</div>

/** 없어진 화면 id → 대신 열 화면 (localStorage에 예전 화면이 저장돼 있을 때) */
const REMOVED_VIEW_REDIRECTS = {
  goals: 'habit-tracker', // 2026 목표 → 목표
  'review-2026': 'review', // 주간·월간 정리(구 2026 회고) → 연간 회고
}

/**
 * 저장된 마지막 화면 id를 현재 존재하는 화면 id로 바꾼다.
 * @param {string|null} savedView
 * @returns {string|null}
 */
function resolveSavedView(savedView) {
  return REMOVED_VIEW_REDIRECTS[savedView] || savedView
}

/**
 * 메인 앱 컨텐츠 컴포넌트 (인증 필요)
 */
function AppContent() {
  const { user, loading, isAdmin, isSuperuser, isPasswordRecovery } = useAuth()
  const canUseNotifications = isAdmin || isSuperuser
  const [showLogin, setShowLogin] = useState(() => {
    const params = new URLSearchParams(window.location.search)
    return params.get('forceLogin') === '1'
  }) // 랜딩 → 로그인 전환
  const [appTheme, setAppTheme] = useState(() => localStorage.getItem('appTheme') || 'posily')

  // 로그인 성공 시 showLogin 초기화
  useEffect(() => {
    if (user) setShowLogin(false)
  }, [user])

  // 이미 로그인된 상태에서 맥앱 redirectTo 처리
  useEffect(() => {
    if (!user || loading) return
    const params = new URLSearchParams(window.location.search)
    if (params.get('redirectTo') !== 'potatobuddy') return

    const redirectToMac = async () => {
      const { supabase } = await import('./config/supabase.js')
      const { data } = await supabase.auth.getSession()
      const token = data?.session?.access_token
      const userId = data?.session?.user?.id
      if (token && userId) {
        window.location.href = `potatobuddy://auth?access_token=${encodeURIComponent(token)}&user_id=${encodeURIComponent(userId)}`
      }
    }
    redirectToMac()
  }, [user, loading])

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (params.get('forceLogin') !== '1' || !window.__TAURI_INTERNALS__) {
      return
    }

    ;(async () => {
      try {
        const [{ getCurrentWindow }, { LogicalSize }] = await Promise.all([
          import('@tauri-apps/api/window'),
          import('@tauri-apps/api/dpi'),
        ])
        const appWindow = getCurrentWindow()
        await appWindow.setDecorations(true)
        await appWindow.setResizable(true)
        await appWindow.setAlwaysOnTop(false)
        await appWindow.setSize(new LogicalSize(1200, 820))
        await appWindow.center()
      } catch (error) {
        console.error('로그인 창 크기 전환 실패:', error)
      }
    })()
  }, [])

  useEffect(() => {
    localStorage.setItem('appTheme', appTheme)
    document.body.setAttribute('data-theme', appTheme)
  }, [appTheme])

  // localStorage에서 마지막으로 본 화면 불러오기
  const [currentView, setCurrentView] = useState(() => {
    return resolveSavedView(localStorage.getItem('lastView')) || 'today'
  })
  const [diaryCalendarKey, setDiaryCalendarKey] = useState(0)
  const [diaryOpenDate, setDiaryOpenDate] = useState(null)
  const [diaryDepositModalOpen, setDiaryDepositModalOpen] = useState(false)
  const showJellyTokenBalanceBar =
    currentView === 'diary-calendar' || currentView === 'recipes'
  const tokenBalanceRefreshDep =
    currentView === 'diary-calendar'
      ? diaryCalendarKey
      : currentView === 'recipes'
        ? 'recipes'
        : null
  const { balance: headerTokenBalance, generationCost: headerGenerationCost } = useAiTokenInfo(
    showJellyTokenBalanceBar ? tokenBalanceRefreshDep : null,
  )

  useEffect(() => {
    if (!showJellyTokenBalanceBar) {
      setDiaryDepositModalOpen(false)
      setDiaryOpenDate(null)
    }
  }, [showJellyTokenBalanceBar])

  useEffect(() => {
    if (currentView !== 'diary-calendar') {
      setDiaryOpenDate(null)
    }
  }, [currentView])

  // 다른 화면(1년 전 오늘 카드 등)에서 특정 날짜 일기 열기
  useEffect(() => {
    const handleOpenDiaryDate = (event) => {
      const date = event.detail?.date
      if (!date) return
      setCurrentView('diary-calendar')
      setDiaryOpenDate(date)
    }
    window.addEventListener('openDiaryDate', handleOpenDiaryDate)
    return () => window.removeEventListener('openDiaryDate', handleOpenDiaryDate)
  }, [])

  // 공유 링크 (?view=diary-calendar&date=YYYY-MM-DD) 처리
  useEffect(() => {
    if (!user) return

    const params = new URLSearchParams(window.location.search)
    const view = params.get('view')
    const date = params.get('date')

    if (view === 'diary-calendar') {
      setCurrentView('diary-calendar')
      if (date) setDiaryOpenDate(date)
    }

    // 논문 보기 새 탭 (?view=paper-notes&paper=ID&reader=1) — 논문 id는 PaperNotesView가 읽고 주소를 관리한다
    if (view === 'paper-notes') {
      setCurrentView('paper-notes')
      return
    }

    if (view || date) {
      const cleanUrl = window.location.pathname + window.location.hash
      window.history.replaceState({}, '', cleanUrl)
    }
  }, [user])

  const jellyTokenBalanceBar = (
    <DiaryCalendarBalanceBar
      refreshDep={tokenBalanceRefreshDep}
      onDepositClick={() => setDiaryDepositModalOpen(true)}
      tokenMinRequired={
        currentView === 'recipes' ? RECIPE_IMAGE_GENERATION_TOKEN_COST : undefined
      }
    />
  )

  // 배경 이미지: posily 테마이면 모든 화면에 적용
  useEffect(() => {
    const showBg = appTheme === APP_THEMES.POSILY
    document.body.style.backgroundImage = showBg ? `url(${POSILY_BACKGROUND_IMAGE})` : ''
    document.body.style.backgroundSize = showBg ? 'cover' : ''
    document.body.style.backgroundPosition = showBg ? 'center' : ''
    document.body.style.backgroundAttachment = showBg ? 'fixed' : ''
  }, [appTheme])

  // 젤리 획득 토스트
  useEffect(() => {
    const handleJellyUpdate = (event) => {
      const awarded = event.detail?.awarded
      if (typeof awarded === 'number' && awarded > 0) {
        showToast(`+${awarded} 젤리를 받았어요!`, TOAST_TYPES.SUCCESS)
      }
    }
    window.addEventListener(JELLY_UPDATED_EVENT, handleJellyUpdate)
    return () => window.removeEventListener(JELLY_UPDATED_EVENT, handleJellyUpdate)
  }, [])

  const [recordView, setRecordView] = useState('main') // 'main' | 'form'
  const [editingRecord, setEditingRecord] = useState(null)
  const [sidebarOpen, setSidebarOpen] = useState(false) // 모바일 사이드바 상태
  // 데스크톱 사이드바 접힘 상태 (기기별로 기억)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(
    () => localStorage.getItem('sidebarCollapsed') === 'true',
  )
  // 모바일 서랍에는 펼치기 버튼이 없으므로, 서랍을 열면 접힘과 관계없이 메뉴 이름까지 보여 준다
  const isSidebarCollapsed = sidebarCollapsed && !sidebarOpen
  useEffect(() => {
    localStorage.setItem('sidebarCollapsed', String(sidebarCollapsed))
  }, [sidebarCollapsed])
  useNativeBackButton({
    currentView,
    setCurrentView,
    sidebarOpen,
    closeSidebar: () => setSidebarOpen(false),
  })
  const [showCategorySettingsModal, setShowCategorySettingsModal] = useState(false) // 카테고리 설정 모달 표시 여부

  // 연말정산(올해 돌아보기) 팝업 상태
  const [yearEndReview, setYearEndReview] = useState({
    isOpen: false,
    stats: null,
    markSeenOnClose: false,
  })

  // 연간 회고 알림 팝업 상태 (12월 ~ 1월, 연도별 한 번 / 더 이상 안 보기)
  const [reviewReminder, setReviewReminder] = useState({
    isOpen: false,
    year: null,
    completedDays: 0,
    prevReviewData: null,
    markSeenOnClose: false,
  })

  // 매월 1일 지난 달 통계(타이머·할일) 회고 팝업 상태
  const [monthlyStatsPopup, setMonthlyStatsPopup] = useState({
    isOpen: false,
    periodMonth: '',
    period: '',
    totalSeconds: 0,
    totalCompletedTasks: 0,
  })

  // 포실이 메이트 팝업 (월요일 = 주간 리뷰, 그 외 = 매일 브리핑)
  // markSeenOnClose: 콘솔 미리보기일 때는 봤음 기록을 남기지 않음
  const [posiliMate, setPosiliMate] = useState({ report: null, markSeenOnClose: false })

  // 알림 상태 관리
  const {
    purchaseRequestReminder,
    backlogStaleReminder,
    setPurchaseRequestReminder,
    setBacklogStaleReminder,
    refreshNotifications,
  } = useNotifications()
  // 새 기록 작성
  const handleNewRecord = () => {
    setEditingRecord(null)
    setRecordView('form')
  }

  // 저장 완료
  const handleSaveComplete = () => {
    setRecordView('main')
    setEditingRecord(null)
  }

  // 취소
  const handleCancel = () => {
    setRecordView('main')
    setEditingRecord(null)
  }

  // currentView가 변경될 때마다 localStorage에 저장하고 사용 메뉴를 기록
  useEffect(() => {
    if (user && !loading && currentView) {
      localStorage.setItem('lastView', currentView)
      recordUserActivity(currentView)
    }
  }, [currentView, user, loading])

  // 로그인 시 localStorage에 저장된 마지막 화면 복원 (없으면 'today')
  useEffect(() => {
    if (user && !loading) {
      const savedView = resolveSavedView(localStorage.getItem('lastView'))
      if (savedView) {
        setCurrentView(savedView)
      }
    }
  }, [user, loading])

  // iOS 위젯·잠금화면 버튼으로 들어오면 해당 화면을 연다 (로그인 전 요청은 네이티브가 보관한다)
  const userId = user?.id
  const [shouldFocusBacklogInput, setShouldFocusBacklogInput] = useState(false)
  useEffect(() => {
    if (!userId || loading) return undefined
    return listenNativeNavigation(({ view, add }) => {
      setCurrentView(view)
      if (add) setShouldFocusBacklogInput(true)
    })
  }, [userId, loading])

  // 휴대폰 복습 알림을 누르면 오늘 화면을 열고, 알림의 등록 버튼이면 오늘 할 일로도 등록한다
  useEffect(() => {
    if (!userId || loading) return undefined
    return listenStudyReminder(({ addTask }) => {
      setCurrentView('today')
      if (addTask) addReviewTaskWithToast()
    })
  }, [userId, loading])

  // 전역 함수 설정 (다른 컴포넌트에서 직접 호출 가능) 및 알림 새로고침 이벤트 리스너
  useEffect(() => {
    window.setCurrentView = setCurrentView
    window.openCategorySettings = () => setShowCategorySettingsModal(true)

    const handleRefreshNotifications = () => {
      refreshNotifications()
    }

    window.addEventListener('refreshNotifications', handleRefreshNotifications)
    return () => {
      window.removeEventListener('refreshNotifications', handleRefreshNotifications)
      delete window.setCurrentView
    }
  }, [refreshNotifications])

  // 연말정산 팝업: 12/15 ~ 1/15 사이 첫 접속 때 한 번만 자동 표시
  useEffect(() => {
    if (!user?.id || loading) return

    let cancelled = false
    ;(async () => {
      try {
        const year = getYearEndReviewTargetYear()
        if (!year) return

        const alreadySeen = await hasSeenMonthlyStatsPopup(getYearEndReviewSeenKey(year), user.id)
        if (alreadySeen || cancelled) return

        const stats = await fetchYearEndReviewStats(year, user.id)
        // 올해 기록이 하나도 없으면 띄우지 않음
        if (cancelled || !stats || stats.activeDays === 0) return

        setYearEndReview({ isOpen: true, stats, markSeenOnClose: true })
      } catch (error) {
        console.error('연말정산 팝업 확인 오류:', error)
      }
    })()

    // 기간 외 미리보기용: 콘솔에서 window.showTestYearEndReview(2026) 호출 (봤음 기록은 남기지 않음)
    window.showTestYearEndReview = async (year = new Date().getFullYear()) => {
      const stats = await fetchYearEndReviewStats(year, user.id)
      if (stats) setYearEndReview({ isOpen: true, stats, markSeenOnClose: false })
      return stats
    }

    return () => {
      cancelled = true
      delete window.showTestYearEndReview
    }
  }, [user?.id, loading])

  // 연간 회고 알림: 12/1 ~ 1/31 사이 첫 접속 때 연도별 한 번만 (더 이상 안 보기면 영영 안 뜸)
  useEffect(() => {
    if (!user?.id || loading) return

    /** 대상 연도 회고 진행 상황·작년 기준을 읽어 팝업 열기 */
    const openReminder = async (year, markSeenOnClose) => {
      const [current, prev] = await Promise.all([
        getAnnualReview(String(year)),
        getAnnualReview(String(year - 1)),
      ])
      const completedDays = current?.completedDays?.length || 0
      // 4일을 모두 마쳤으면 알릴 필요 없음 (미리보기는 예외)
      if (markSeenOnClose && completedDays >= 4) return
      setReviewReminder({
        isOpen: true,
        year,
        completedDays,
        prevReviewData: prev?.reviewData || null,
        markSeenOnClose,
      })
    }

    let cancelled = false
    ;(async () => {
      try {
        const year = getAnnualReviewReminderYear()
        if (!year) return

        const [turnedOff, alreadySeen] = await Promise.all([
          hasSeenMonthlyStatsPopup(ANNUAL_REVIEW_REMINDER_OFF_KEY, user.id),
          hasSeenMonthlyStatsPopup(getAnnualReviewReminderSeenKey(year), user.id),
        ])
        if (cancelled || turnedOff || alreadySeen) return

        await openReminder(year, true)
      } catch (error) {
        console.error('연간 회고 알림 확인 오류:', error)
      }
    })()

    // 기간 외 미리보기용: 콘솔에서 window.showTestAnnualReviewReminder(2026) 호출 (봤음 기록은 남기지 않음)
    window.showTestAnnualReviewReminder = (year = new Date().getFullYear()) => openReminder(year, false)

    return () => {
      cancelled = true
      delete window.showTestAnnualReviewReminder
    }
  }, [user?.id, loading])

  /** 연간 회고 알림 닫기 — 연도별 "봤음" 또는 "더 이상 안 보기" 기록 */
  const closeReviewReminder = async ({ neverShow = false } = {}) => {
    const { year, markSeenOnClose } = reviewReminder
    setReviewReminder((prev) => ({ ...prev, isOpen: false }))
    try {
      if (neverShow) {
        // 미리보기에서도 "더 이상 안 보기"는 사용자가 직접 고른 것이므로 기록한다
        await markMonthlyStatsPopupSeen(ANNUAL_REVIEW_REMINDER_OFF_KEY)
      } else if (markSeenOnClose && year) {
        await markMonthlyStatsPopupSeen(getAnnualReviewReminderSeenKey(year))
      }
    } catch (error) {
      console.error('연간 회고 알림 기록 실패:', error)
    }
  }

  // 매월 1일, 지난 달 타이머·할일 통계 회고 팝업 확인 (한 번 본 달은 다시 표시하지 않음)
  useEffect(() => {
    if (!user?.id || loading) return

    let cancelled = false
    ;(async () => {
      try {
        if (!isFirstDayOfMonth()) return
        const { year, month, period } = getLastMonthInfo()
        const periodMonth = `${year}-${String(month).padStart(2, '0')}`

        const alreadySeen = await hasSeenMonthlyStatsPopup(periodMonth, user.id)
        if (alreadySeen || cancelled) return

        const { totalSeconds, totalCompletedTasks } = await fetchMonthlyStatsSummary(year, month)
        if (cancelled) return

        setMonthlyStatsPopup({
          isOpen: true,
          periodMonth,
          period,
          totalSeconds,
          totalCompletedTasks,
        })
      } catch (error) {
        console.error('월간 통계 팝업 확인 오류:', error)
      }
    })()

    window.showTestMonthlyStatsPopup = () => {
      const { year, month, period } = getLastMonthInfo()
      setMonthlyStatsPopup({
        isOpen: true,
        periodMonth: `${year}-${String(month).padStart(2, '0')}`,
        period,
        totalSeconds: 12345,
        totalCompletedTasks: 42,
      })
    }

    return () => {
      cancelled = true
      delete window.showTestMonthlyStatsPopup
    }
  }, [user?.id, loading])

  // 포실이 메이트: 하루 첫 접속 때 매일 브리핑(월요일은 주간 리뷰)을 한 번 표시
  useEffect(() => {
    if (!user?.id || loading) return

    let cancelled = false
    ;(async () => {
      try {
        const report = await getPendingPosiliMateReport()
        if (!cancelled && report) setPosiliMate({ report, markSeenOnClose: true })
      } catch (error) {
        console.error('포실이 메이트 확인 오류:', error)
      }
    })()

    // 미리보기: 콘솔에서 window.showTestPosiliMate('daily' | 'weekly') 호출 (봤음 기록은 남기지 않음)
    window.showTestPosiliMate = async (type = 'daily') => {
      const report = await buildPosiliMatePreview(type)
      if (report) setPosiliMate({ report, markSeenOnClose: false })
      return report
    }

    return () => {
      cancelled = true
      delete window.showTestPosiliMate
    }
  }, [user?.id, loading])

  useEffect(() => {
    if (!user?.id || loading) return
    applyDailyRoutinesToToday()
      .then((count) => {
        if (count > 0) {
          window.dispatchEvent(new CustomEvent('refreshTodayTasks'))
        }
      })
      .catch((error) => {
        console.error('루틴 자동 반영 오류:', error)
      })
  }, [user?.id, loading])

  // 로딩 중
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2 border-green-700 mb-4"></div>
          <p className="text-gray-600 font-sans">로딩 중...</p>
        </div>
      </div>
    )
  }

  // 비밀번호 재설정 링크로 진입: 로그인 여부와 무관하게 새 비밀번호 설정 화면 우선 표시
  if (isPasswordRecovery) {
    return <ResetPasswordView />
  }

  // 비로그인: 랜딩 → 로그인 폼
  if (!user) {
    if (showLogin) return <LoginForm />
    return <LandingPage onLogin={() => setShowLogin(true)} />
  }

  // 로그인한 경우 메인 앱 표시
  return (
    <div className={getThemeWrapperClass(appTheme)}>
      {/* 사이드바 네비게이션 */}
      <NavigationSidebar
        currentView={currentView}
        onViewChange={setCurrentView}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        collapsed={isSidebarCollapsed}
        onToggleCollapse={() => {
          setSidebarCollapsed(!isSidebarCollapsed)
          setSidebarOpen(false)
        }}
      />

      {/* 메인 컨텐츠 영역 */}
      <div className={`min-h-screen transition-all duration-300 ${isSidebarCollapsed ? 'md:ml-14' : 'md:ml-52'}`}>
        {/* 모바일 헤더 (햄버거 메뉴) */}
        <header
          data-sticky-header
          className={`md:hidden sticky top-0 z-[35] ${
            appTheme === APP_THEMES.EXCEL
              ? 'bg-[#217346] text-white shadow-sm'
              : 'bg-white/80 backdrop-blur-sm shadow-sm'
          }`}
        >
          <div className="px-4 py-3 flex items-center justify-between gap-3">
            <button
              onClick={() => setSidebarOpen(true)}
              className={`text-2xl ${
                appTheme === APP_THEMES.EXCEL
                  ? 'text-white hover:text-white/80'
                  : 'text-gray-600 hover:text-gray-800'
              }`}
            >
              ☰
            </button>
            {showJellyTokenBalanceBar ? jellyTokenBalanceBar : <JellyBalanceBadge inline />}
          </div>
        </header>

        {/* 엑셀 테마 상단 UI */}
        {appTheme === APP_THEMES.EXCEL && (
          <ExcelThemeHeader currentView={currentView} />
        )}

        {/* 공지사항 + 젤리 (데스크톱) */}
        <div data-sticky-header className="sticky top-0 z-30">
          <AnnouncementBanner />
          <div className="hidden md:flex justify-end px-4 py-2">
            {showJellyTokenBalanceBar ? jellyTokenBalanceBar : <JellyBalanceBadge inline />}
          </div>
        </div>

        {showJellyTokenBalanceBar && (
          <TokenDepositRequestModal
            isOpen={diaryDepositModalOpen}
            onClose={() => setDiaryDepositModalOpen(false)}
            tokenBalance={headerTokenBalance}
            generationCost={
              currentView === 'recipes'
                ? RECIPE_IMAGE_GENERATION_TOKEN_COST
                : headerGenerationCost
            }
          />
        )}

        {/* 메인 컨텐츠 */}
        <main className="pt-8 pb-24 md:pb-8">
        <Suspense fallback={VIEW_LOADING}>
        {currentView === 'today' && isIosApp() && <IosFeatureLinks />}
        {currentView === 'today' && <TodayView appTheme={appTheme} />}
        {currentView === 'backlog' && (
          <BacklogView
            shouldFocusInput={shouldFocusBacklogInput}
            onInputFocused={() => setShouldFocusBacklogInput(false)}
          />
        )}
        {currentView === 'routines' && <RoutineView />}
        {currentView === 'todo-calendar' && <TodoCalendarView />}
        {currentView === 'schedule-calendar' && <ScheduleCalendarView />}
        {currentView === 'graduate-timetable' && <GraduateTimetableView />}
        {currentView === 'graduate-notes' && <GraduateNotesView />}
        {currentView === 'paper-notes' && <PaperNotesView />}
        {currentView === 'notebooks' && <NotebookView />}
        {currentView === 'memos' && <MemoView />}
        {currentView === 'diary-calendar' && (
          <CalendarView
            calendarKey={diaryCalendarKey}
            onCalendarKeyChange={setDiaryCalendarKey}
            onOpenDepositModal={() => setDiaryDepositModalOpen(true)}
            initialOpenDate={diaryOpenDate}
          />
        )}
        {currentView === 'gacha' && <GachaView />}
        {currentView === 'farm' && <FarmView />}
        {currentView === 'farm-field' && <FarmFieldView />}
        {currentView === 'shop' && <ShopView />}
        {currentView === 'stocks' && <StockWatchView />}
        {currentView === 'my-page' && <MyPageView />}
        {currentView === 'review' && <AnnualReviewView />}
        {currentView === 'work-log' && <WorkLogView />}
        {currentView === 'study-notes' && <StudyNotesView />}
        {currentView === 'records' && (
          <>
            {recordView === 'main' && (
              <RecordMainView
                onNewRecord={handleNewRecord}
              />
            )}
            {recordView === 'form' && (
              <RecordForm
                initialRecord={editingRecord}
                onSave={handleSaveComplete}
                onCancel={handleCancel}
              />
            )}
          </>
        )}
        {currentView === 'habit-tracker' && <GoalView />}
        {currentView === 'bucketlist' && <BucketlistView />}
        {currentView === 'reading' && <ReadingView />}
        {currentView === 'travel' && <TravelView />}
        {currentView === 'domestic-travel' && <DomesticTravelView />}
        {currentView === 'travel-itinerary' && <TravelItineraryView />}
        {currentView === 'travel-album' && <TravelAlbumView />}
        {currentView === 'five-year-questions' && <FiveYearQuestionView />}
        {currentView === 'food-calorie' && <FoodCalorieCalculator />}
        {currentView === 'weight-tracking' && <WeightTrackingView />}
        {currentView === 'congratulatory-money' && <CongratulatoryMoneyView />}
        {currentView === 'ledger' && <LedgerView />}
        {currentView === 'side-income' && <SideIncomeView />}
        {currentView === 'officetel-purchase' && <OfficetelPurchaseView />}
        {currentView === 'fridge-inventory' && <FridgeInventoryView />}
        {currentView === 'recipes' && <RecipeView />}
        {currentView === 'toeic-vocab' && <ToeicVocabView />}
        {currentView === 'settings' && (
          <SettingsView
            currentTheme={appTheme}
            onThemeChange={setAppTheme}
          />
        )}
        {currentView === 'announcements' && <AnnouncementView />}
        {currentView === 'feedback' && <FeedbackView />}
        {currentView === 'nonogram' && <NonogramView />}
        {currentView === 'sudoku' && <SudokuView />}
        {currentView === 'admin' && <AdminDashboard />}
        </Suspense>
        <AdSenseBanner />
        </main>
      </div>

      <BottomTabBar
        currentView={currentView}
        onViewChange={setCurrentView}
        onOpenMenu={() => setSidebarOpen(true)}
      />

      <Suspense fallback={null}>
      {currentView === 'summer-clock' && (
        <SummerClockView onClose={() => setCurrentView('today')} />
      )}
      {currentView === 'pomodoro' && (
        <PomodoroView onClose={() => setCurrentView('today')} />
      )}
      {currentView === 'study-timer' && (
        <StudyTimerView onClose={() => setCurrentView('today')} />
      )}
      </Suspense>

      {/* 매월 1일 지난 달 통계 회고 팝업 (모든 사용자 공통) */}
      <MonthlyStatsPopupModal
        isOpen={monthlyStatsPopup.isOpen}
        period={monthlyStatsPopup.period}
        totalSeconds={monthlyStatsPopup.totalSeconds}
        totalCompletedTasks={monthlyStatsPopup.totalCompletedTasks}
        onClose={async () => {
          setMonthlyStatsPopup((prev) => ({ ...prev, isOpen: false }))
          try {
            await markMonthlyStatsPopupSeen(monthlyStatsPopup.periodMonth)
          } catch (error) {
            console.error('월간 통계 팝업 기록 실패:', error)
          }
        }}
      />

      {/* 연말정산 팝업 (12/15 ~ 1/15 기간 한정) */}
      <YearEndReviewModal
        isOpen={yearEndReview.isOpen}
        stats={yearEndReview.stats}
        onClose={async () => {
          const { stats, markSeenOnClose } = yearEndReview
          setYearEndReview((prev) => ({ ...prev, isOpen: false }))
          if (!markSeenOnClose || !stats) return
          try {
            await markMonthlyStatsPopupSeen(getYearEndReviewSeenKey(stats.year))
          } catch (error) {
            console.error('연말정산 팝업 기록 실패:', error)
          }
        }}
      />

      {/* 연간 회고 알림 — 연말정산·월간 통계 팝업이 닫힌 뒤에 표시 */}
      <AnnualReviewReminderModal
        isOpen={reviewReminder.isOpen && !monthlyStatsPopup.isOpen && !yearEndReview.isOpen}
        year={reviewReminder.year}
        completedDays={reviewReminder.completedDays}
        prevReviewData={reviewReminder.prevReviewData}
        onStart={() => {
          closeReviewReminder()
          setCurrentView('review')
        }}
        onClose={() => closeReviewReminder()}
        onNeverShow={() => closeReviewReminder({ neverShow: true })}
      />

      {/* 포실이 메이트 (매일 브리핑 · 월요일 주간 리뷰) — 연말정산·월간 통계·연간 회고 알림이 닫힌 뒤에 차례로 표시 */}
      {posiliMate.report && (
        <PosiliMateModal
          key={`${posiliMate.report.type}-${posiliMate.report.periodKey}`}
          report={posiliMate.report}
          isOpen={!monthlyStatsPopup.isOpen && !yearEndReview.isOpen && !reviewReminder.isOpen}
          onNavigate={setCurrentView}
          onClose={async (latestReport) => {
            const { markSeenOnClose } = posiliMate
            setPosiliMate({ report: null, markSeenOnClose: false })
            if (!markSeenOnClose) return
            try {
              await markPosiliMateReportSeen(latestReport)
            } catch (error) {
              console.error('포실이 메이트 기록 실패:', error)
            }
          }}
        />
      )}

      {/* 알림 센터 (모든 페이지에서 표시) */}
      {canUseNotifications && (
      <NotificationCenter
        purchaseRequestReminder={purchaseRequestReminder}
        backlogStaleReminder={backlogStaleReminder}
        onPurchaseRequestOpen={() => {
          setCurrentView('admin')
          setPurchaseRequestReminder({ isOpen: false, count: 0 })
        }}
        onPurchaseRequestClose={() => {
          setPurchaseRequestReminder({ isOpen: false, count: 0 })
          setTimeout(() => {
            refreshNotifications()
          }, 500)
        }}
        onBacklogStaleOpen={async () => {
          try {
            await markBacklogStaleReminderShown(user?.id)
          } catch (error) {
            console.error('리마인더 기록 실패:', error)
          }
          setBacklogStaleReminder({ isOpen: false, tasks: [], message: '' })
          setCurrentView('backlog')
          setTimeout(() => {
            refreshNotifications()
          }, 500)
        }}
        onBacklogStaleClose={async () => {
          try {
            await markBacklogStaleReminderShown(user?.id)
          } catch (error) {
            console.error('리마인더 기록 실패:', error)
          }
          setBacklogStaleReminder({ isOpen: false, tasks: [], message: '' })
          setTimeout(() => {
            refreshNotifications()
          }, 500)
        }}
      />
      )}

      {/* 카테고리 설정 모달 */}
      <CategorySettingsModal
        isOpen={showCategorySettingsModal}
        onClose={() => setShowCategorySettingsModal(false)}
      />

      {/* 토스트 메시지 컨테이너 */}
      <ToastContainer />

    </div>
  )
}

/**
 * 메인 앱 컴포넌트 (인증 프로바이더로 감싸기)
 */
function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  )
}

export default App
