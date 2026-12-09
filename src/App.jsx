import { useState, useEffect } from 'react'
import { AuthProvider, useAuth } from './contexts/AuthContext.jsx'
import { recordUserActivity } from './services/userActivityService.js'
import LandingPage from './components/LandingPage.jsx'
import LoginForm from './components/LoginForm.jsx'
import ResetPasswordView from './components/ResetPasswordView.jsx'
import TodayView from './components/TodayView.jsx'
import BacklogView from './components/BacklogView.jsx'
import TodoCalendarView from './components/TodoCalendarView.jsx'
import ScheduleCalendarView from './components/ScheduleCalendarView.jsx'
import GraduateTimetableView from './components/GraduateTimetableView.jsx'
import GraduateNotesView from './components/Graduate/GraduateNotesView.jsx'
import NotebookView from './components/notebook/NotebookView.jsx'
import PaperNotesView from './components/paper/PaperNotesView.jsx'
import CalendarView from './components/CalendarView.jsx'
import AnnualReviewView from './components/AnnualReviewView.jsx'
import Review2026View from './components/Review2026View.jsx'
import RecordMainView from './components/RecordMainView.jsx'
import RecordForm from './components/RecordForm.jsx'
import MonthlyGoalHabitView, {
  OPEN_MONTHLY_REFLECTION_KEY,
  OPEN_MONTHLY_REFLECTION_EVENT,
} from './components/goals/MonthlyGoalHabitView.jsx'
import MonthlyGoalReminderModal from './components/goals/MonthlyGoalReminderModal.jsx'
import { markMonthlyGoalReminderShown } from './services/monthlyGoalReminderService.js'
import BucketlistView from './components/bucketlist/BucketlistView.jsx'
import ReadingView from './components/reading/ReadingView.jsx'
import TravelView from './components/travel/TravelView.jsx'
import DomesticTravelView from './components/travel/DomesticTravelView.jsx'
import TravelItineraryView from './components/travel/TravelItineraryView.jsx'
import TravelAlbumView from './components/travel/TravelAlbumView.jsx'
import SummerClockView from './components/SummerClockView.jsx'
import PomodoroView from './components/PomodoroView.jsx'
import StudyTimerView from './components/StudyTimerView.jsx'
import FiveYearQuestionView from './components/FiveYearQuestionView.jsx'
import CategorySettingsModal from './components/CategorySettingsModal.jsx'
import FoodCalorieCalculator from './components/FoodCalorieCalculator.jsx'
import WeightTrackingView from './components/weight/WeightTrackingView.jsx'
import CongratulatoryMoneyView from './components/CongratulatoryMoneyView.jsx'
import LedgerView from './components/ledger/LedgerView.jsx'
import SideIncomeView from './components/SideIncomeView.jsx'
import OfficetelPurchaseView from './components/officetel/OfficetelPurchaseView.jsx'
import FridgeInventoryView from './components/FridgeInventoryView.jsx'
import RecipeView from './components/recipe/RecipeView.jsx'
import ToeicVocabView from './components/ToeicVocabView.jsx'
import AnnouncementView from './components/AnnouncementView.jsx'
import FeedbackView from './components/feedback/FeedbackView.jsx'
import SettingsView from './components/SettingsView.jsx'
import AdminDashboard from './components/admin/AdminDashboard.jsx'
import NonogramView from './components/NonogramView.jsx'
import SudokuView from './components/SudokuView.jsx'
import StockWatchView from './components/stock/StockWatchView.jsx'
import GachaView from './components/gacha/GachaView.jsx'
import FarmView from './components/farm/FarmView.jsx'
import FarmFieldView from './components/farm/FarmFieldView.jsx'
import ShopView from './components/shop/ShopView.jsx'
import MyPageView from './components/gacha/MyPageView.jsx'
import RoutineView from './components/RoutineView.jsx'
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
import { useNotifications } from './hooks/useNotifications.js'
import { markWeeklyReminderShown, markMonthlyReminderShown, isFirstDayOfMonth, getLastMonthInfo } from './utils/summaryReminder.js'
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

/** 없어진 화면 id → 대신 열 화면 (localStorage에 예전 화면이 저장돼 있을 때) */
const REMOVED_VIEW_REDIRECTS = {
  goals: 'habit-tracker', // 2026 목표 → 월별 목표·습관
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
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false) // 데스크톱 사이드바 접힘 상태
  const [review2026Tab, setReview2026Tab] = useState(null) // 2026 회고록 탭 상태
  const [review2026Params, setReview2026Params] = useState(null) // 2026 회고록 파라미터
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
    weeklySummaryReminder,
    monthlySummaryReminder,
    purchaseRequestReminder,
    backlogStaleReminder,
    monthlyGoalReminder,
    setWeeklySummaryReminder,
    setMonthlySummaryReminder,
    setPurchaseRequestReminder,
    setBacklogStaleReminder,
    setMonthlyGoalReminder,
    refreshNotifications,
  } = useNotifications()
  // 월별 목표 점검 모달 (알림 센터에서 "진행 상황 보기"로 열림)
  const [monthlyGoalReminderModal, setMonthlyGoalReminderModal] = useState({ isOpen: false, payload: null })

  /** 월별 목표 점검 알림 확인 처리 후 알림 목록에서 내림 */
  const dismissMonthlyGoalReminder = async () => {
    try {
      await markMonthlyGoalReminderShown(user?.id)
    } catch (error) {
      console.error('리마인더 기록 실패:', error)
    }
    setMonthlyGoalReminder({ isOpen: false, payload: null })
  }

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

  // 2026 회고록 네비게이션 이벤트 리스너 및 전역 함수 설정
  useEffect(() => {
    const handleNavigate = (event) => {
      setCurrentView('review-2026')
      setReview2026Tab(event.detail.tab)
      setReview2026Params(event.detail)
    }
    
    // 전역 함수 설정 (다른 컴포넌트에서 직접 호출 가능)
    window.setCurrentView = setCurrentView
    window.setReview2026Tab = setReview2026Tab
    window.setReview2026Params = setReview2026Params
    window.openCategorySettings = () => setShowCategorySettingsModal(true)
    
    // 알림 테스트 함수 설정
    window.showTestNotification = (type = 'weekly') => {
      switch (type) {
        case 'weekly':
          setWeeklySummaryReminder({
            isOpen: true,
            period: '2024년 1월 1주차',
            weekStart: '2024-01-01',
            weekEnd: '2024-01-07',
          })
          break
        case 'monthly':
          setMonthlySummaryReminder({
            isOpen: true,
            period: '2024년 1월',
            year: 2024,
            month: 1,
          })
          break
        default:
          console.log('사용 가능한 타입: weekly, monthly')
      }
    }
    
    // 알림 상태 새로고침 이벤트 리스너
    const handleRefreshNotifications = () => {
      refreshNotifications()
    }
    
    window.addEventListener('navigateToReview2026', handleNavigate)
    window.addEventListener('refreshNotifications', handleRefreshNotifications)
    return () => {
      window.removeEventListener('navigateToReview2026', handleNavigate)
      window.removeEventListener('refreshNotifications', handleRefreshNotifications)
      delete window.setCurrentView
      delete window.setReview2026Tab
      delete window.setReview2026Params
      delete window.showTestNotification
    }
  }, [setWeeklySummaryReminder, setMonthlySummaryReminder, refreshNotifications])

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
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed(!sidebarCollapsed)}
      />

      {/* 메인 컨텐츠 영역 */}
      <div className={`min-h-screen transition-all duration-300 ${sidebarCollapsed ? 'md:ml-14' : 'md:ml-52'}`}>
        {/* 모바일 헤더 (햄버거 메뉴) */}
        <header
          data-sticky-header
          className={`md:hidden sticky top-0 z-50 ${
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
        <main className="py-8">
        {currentView === 'today' && <TodayView appTheme={appTheme} />}
        {currentView === 'backlog' && <BacklogView />}
        {currentView === 'routines' && <RoutineView />}
        {currentView === 'todo-calendar' && <TodoCalendarView />}
        {currentView === 'schedule-calendar' && <ScheduleCalendarView />}
        {currentView === 'graduate-timetable' && <GraduateTimetableView />}
        {currentView === 'graduate-notes' && <GraduateNotesView />}
        {currentView === 'paper-notes' && <PaperNotesView />}
        {currentView === 'notebooks' && <NotebookView />}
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
        {currentView === 'review-2026' && (
          <Review2026View 
            initialTab={review2026Tab}
            initialParams={review2026Params}
          />
        )}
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
        {currentView === 'habit-tracker' && <MonthlyGoalHabitView />}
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
        <AdSenseBanner />
        </main>
      </div>

      {currentView === 'summer-clock' && (
        <SummerClockView onClose={() => setCurrentView('today')} />
      )}
      {currentView === 'pomodoro' && (
        <PomodoroView onClose={() => setCurrentView('today')} />
      )}
      {currentView === 'study-timer' && (
        <StudyTimerView onClose={() => setCurrentView('today')} />
      )}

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
        weeklySummaryReminder={weeklySummaryReminder}
        monthlySummaryReminder={monthlySummaryReminder}
        purchaseRequestReminder={purchaseRequestReminder}
        backlogStaleReminder={backlogStaleReminder}
        monthlyGoalReminder={monthlyGoalReminder}
        onMonthlyGoalOpen={async () => {
          setMonthlyGoalReminderModal({ isOpen: true, payload: monthlyGoalReminder.payload })
          await dismissMonthlyGoalReminder()
        }}
        onMonthlyGoalClose={dismissMonthlyGoalReminder}
        onWeeklySummaryGenerate={async () => {
          // 2026 회고록 페이지로 이동하고 주간 탭 열기
          window.dispatchEvent(new CustomEvent('navigateToReview2026', { 
            detail: { 
              tab: 'weekly-work', 
              weekStart: weeklySummaryReminder.weekStart, 
              weekEnd: weeklySummaryReminder.weekEnd 
            }
          }))
          // 리마인더 표시 기록 (NotificationCenter에서도 호출하지만, 확실하게 하기 위해)
          try {
            await markWeeklyReminderShown(user?.id)
          } catch (error) {
            console.error('리마인더 기록 실패:', error)
          }
          setWeeklySummaryReminder({ isOpen: false, period: '', weekStart: null, weekEnd: null })
          // 알림 상태 새로고침
          setTimeout(() => {
            refreshNotifications()
          }, 500)
        }}
        onMonthlySummaryGenerate={async () => {
          // 2026 회고록 페이지로 이동하고 월간 탭 열기
          window.dispatchEvent(new CustomEvent('navigateToReview2026', { 
            detail: { 
              tab: 'monthly-diary', 
              year: monthlySummaryReminder.year, 
              month: monthlySummaryReminder.month 
            }
          }))
          // 리마인더 표시 기록 (NotificationCenter에서도 호출하지만, 확실하게 하기 위해)
          try {
            await markMonthlyReminderShown(user?.id)
          } catch (error) {
            console.error('리마인더 기록 실패:', error)
          }
          setMonthlySummaryReminder({ isOpen: false, period: '', year: null, month: null })
          // 알림 상태 새로고침
          setTimeout(() => {
            refreshNotifications()
          }, 500)
        }}
        onWeeklySummaryClose={async () => {
          // 나중에 버튼 클릭 시에도 DB에 기록
          try {
            await markWeeklyReminderShown(user?.id)
          } catch (error) {
            console.error('리마인더 기록 실패:', error)
          }
          setWeeklySummaryReminder({ isOpen: false, period: '', weekStart: null, weekEnd: null })
          // 알림 상태 새로고침
          setTimeout(() => {
            refreshNotifications()
          }, 500)
        }}
        onMonthlySummaryClose={async () => {
          // 나중에 버튼 클릭 시에도 DB에 기록
          try {
            await markMonthlyReminderShown(user?.id)
          } catch (error) {
            console.error('리마인더 기록 실패:', error)
          }
          setMonthlySummaryReminder({ isOpen: false, period: '', year: null, month: null })
          // 알림 상태 새로고침
          setTimeout(() => {
            refreshNotifications()
          }, 500)
        }}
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

      {/* 월별 목표 10일 점검 모달 */}
      <MonthlyGoalReminderModal
        isOpen={monthlyGoalReminderModal.isOpen}
        reminder={monthlyGoalReminderModal.payload}
        onClose={() => setMonthlyGoalReminderModal({ isOpen: false, payload: null })}
        onGoToGoals={() => {
          setMonthlyGoalReminderModal({ isOpen: false, payload: null })
          setCurrentView('habit-tracker')
        }}
        onWriteReflection={() => {
          const { year, month } = monthlyGoalReminderModal.payload
          // 화면이 새로 열리면 sessionStorage로, 이미 열려 있으면 이벤트로 회고를 펼친다
          try {
            sessionStorage.setItem(OPEN_MONTHLY_REFLECTION_KEY, JSON.stringify({ year, month }))
          } catch {
            // ignore
          }
          window.dispatchEvent(new CustomEvent(OPEN_MONTHLY_REFLECTION_EVENT, { detail: { year, month } }))
          setMonthlyGoalReminderModal({ isOpen: false, payload: null })
          setCurrentView('habit-tracker')
        }}
      />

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
