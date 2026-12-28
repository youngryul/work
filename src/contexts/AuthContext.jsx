import { createContext, useContext, useState, useEffect, useCallback } from 'react'
import { supabase } from '../config/supabase.js'
import {
  onAuthStateChange,
  signIn,
  signUp,
  signOut,
  signInWithGoogle,
  migrateExistingData,
  resetPasswordForEmail,
  updatePassword,
} from '../services/authService.js'
import { listenAuthDeepLinks } from '../services/nativeAuthService.js'
import { getNativeSession, syncSessionToNative } from '../services/iosNativeService.js'
import { isIosApp, isNativeApp } from '../utils/platform.js'
import { showToast, TOAST_TYPES } from '../components/Toast.jsx'
import { getUserRole } from '../services/userRoleService.js'
import {
  syncAuthUserId,
  getUserFromPersistedSession,
  refreshAuthSessionInBackground,
} from '../utils/authHelper.js'

const AUTH_LOADING_TIMEOUT_MS = 3000

const AuthContext = createContext(null)

/**
 * onAuthStateChange 콜백 안에서 supabase.auth 호출 시 데드락이 날 수 있어
 * 부가 작업은 마이크로태스크로 분리합니다.
 * @param {Function} fn
 */
function runAfterAuthCallback(fn) {
  queueMicrotask(() => {
    fn().catch(() => {})
  })
}

/**
 * 인증 컨텍스트 프로바이더
 */
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [userRole, setUserRole] = useState('regular')
  const [adsEnabled, setAdsEnabled] = useState(true)
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(false)

  const applyAuthUser = useCallback((u) => {
    syncAuthUserId(u?.id ?? null)
    setUser(u ?? null)
  }, [])

  const fetchRole = useCallback(async (u) => {
    if (!u?.id) {
      setUserRole('regular')
      return
    }
    const role = await getUserRole(u.id)
    setUserRole(role)
  }, [])

  const fetchAdPreference = useCallback(async (u) => {
    if (!u?.id) {
      setAdsEnabled(true)
      return
    }
    try {
      const { data, error } = await supabase
        .from('user_ad_settings')
        .select('ads_enabled')
        .eq('user_id', u.id)
        .maybeSingle()

      if (error) {
        setAdsEnabled(true)
        return
      }
      setAdsEnabled(data ? Boolean(data.ads_enabled) : true)
    } catch {
      setAdsEnabled(true)
    }
  }, [])

  const runUserSideEffects = useCallback(
    (u) => {
      runAfterAuthCallback(async () => {
        await fetchRole(u)
        await fetchAdPreference(u)
      })
    },
    [fetchAdPreference, fetchRole],
  )

  const refreshAdsPreference = useCallback(async () => {
    await fetchAdPreference(user)
  }, [user, fetchAdPreference])

  useEffect(() => {
    let mounted = true

    const finishLoading = () => {
      if (mounted) setLoading(false)
    }

    // 1) localStorage에서 즉시 복원 → 무한 로딩 방지
    const persistedUser = getUserFromPersistedSession()
    if (persistedUser) {
      applyAuthUser(persistedUser)
      finishLoading()
      runUserSideEffects(persistedUser)
    }

    // 2) 최대 대기 시간 후에는 반드시 로딩 종료
    const loadingTimeout = setTimeout(finishLoading, AUTH_LOADING_TIMEOUT_MS)

    // 3) 단일 auth 리스너 (콜백 내부에서 await / getSession 호출 금지)
    const { data: { subscription } } = onAuthStateChange((event, session) => {
      if (!mounted) return
      const u = session?.user ?? null
      applyAuthUser(u)
      finishLoading()
      runUserSideEffects(u)
      syncSessionToNative(event, session)

      // 비밀번호 재설정 링크로 진입 시 새 비밀번호 설정 화면으로 전환
      if (event === 'PASSWORD_RECOVERY') {
        setIsPasswordRecovery(true)
      }

      // Google OAuth 등 외부 로그인 직후에도 기존 null user_id 데이터 이전
      if (event === 'SIGNED_IN' && u?.id) {
        runAfterAuthCallback(async () => {
          try {
            await migrateExistingData()
          } catch {
            // 마이그레이션 실패는 로그인 자체를 막지 않음
          }
        })
      }
    })

    return () => {
      mounted = false
      clearTimeout(loadingTimeout)
      subscription.unsubscribe()
    }
  }, [applyAuthUser, runUserSideEffects])

  // iOS 앱: 기존 Swift 앱에서 업데이트한 첫 실행이면 그 로그인을 이어받는다
  useEffect(() => {
    if (!isIosApp() || getUserFromPersistedSession()) return
    getNativeSession()
      .then((session) => {
        if (!session) return undefined
        return supabase.auth.setSession({
          access_token: session.accessToken,
          refresh_token: session.refreshToken,
        })
      })
      .catch((error) => console.error('기존 iOS 로그인 이어받기 오류:', error))
  }, [])

  // 모바일 앱: Google 로그인·이메일 링크에서 앱으로 돌아온 주소 처리
  useEffect(() => {
    if (!isNativeApp()) return undefined
    return listenAuthDeepLinks({
      onRecovery: () => setIsPasswordRecovery(true),
      onError: () => showToast('로그인을 마치지 못했어요. 다시 시도해 주세요.', TOAST_TYPES.ERROR),
    })
  }, [])

  // 탭 복귀 시 세션 갱신 (auth 콜백 밖에서 실행 → 데드락 없음)
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return
      refreshAuthSessionInBackground()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [])

  /** 로그아웃 후 UI 상태를 확실히 비웁니다 (세션 없음 오류 포함). */
  const handleSignOut = useCallback(async () => {
    try {
      await signOut()
    } finally {
      applyAuthUser(null)
      setUserRole('regular')
      setAdsEnabled(true)
      setIsPasswordRecovery(false)
    }
  }, [applyAuthUser])

  const value = {
    user,
    loading,
    userRole,
    adsEnabled,
    refreshAdsPreference,
    isAdmin: userRole === 'admin',
    isSuperuser: userRole === 'superuser',
    signIn,
    signUp,
    signInWithGoogle,
    signOut: handleSignOut,
    isPasswordRecovery,
    clearPasswordRecovery: () => setIsPasswordRecovery(false),
    resetPasswordForEmail,
    updatePassword,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

/**
 * 인증 컨텍스트 훅
 */
export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider')
  }
  return context
}
