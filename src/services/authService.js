import { supabase } from '../config/supabase.js'
import { isNativeApp } from '../utils/platform.js'
import { NATIVE_CALLBACK_URL, NATIVE_RECOVERY_URL } from '../constants/nativeApp.js'
import { openLoginBrowser } from './nativeAuthService.js'
import { clearNativeSession } from './iosNativeService.js'
import {
  syncAuthUserId,
  getUserFromPersistedSession,
  getCurrentUserIdSync,
} from '../utils/authHelper.js'

/**
 * 기존 데이터를 현재 사용자에게 할당
 */
export async function migrateExistingData() {
  try {
    const userId = getCurrentUserIdSync()
    if (!userId) {
      throw new Error('로그인이 필요합니다.')
    }

    const { data: existingTasks } = await supabase
      .from('tasks')
      .select('id')
      .is('user_id', null)
      .limit(1)

    if (existingTasks && existingTasks.length > 0) {
      const { error } = await supabase.rpc('assign_existing_data_to_user', {
        target_user_id: userId,
      })

      if (error) {
        console.error('데이터 마이그레이션 오류:', error)
        throw error
      }

      return { migrated: true }
    }

    return { migrated: false }
  } catch (error) {
    console.error('데이터 마이그레이션 실패:', error)
    throw error
  }
}

/**
 * 이메일/비밀번호로 회원가입
 */
export async function signUp(email, password) {
  try {
    const redirectTo = isNativeApp()
      ? NATIVE_CALLBACK_URL
      : import.meta.env.VITE_APP_URL || 'https://work-sable-one.vercel.app/'

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: redirectTo,
      },
    })

    if (error) throw error

    if (data.user) {
      syncAuthUserId(data.user.id)
      try {
        await migrateExistingData()
      } catch (migrationError) {
        console.warn('데이터 마이그레이션 실패:', migrationError)
      }
    }

    return data
  } catch (error) {
    console.error('회원가입 오류:', error)
    throw error
  }
}

/**
 * 이메일/비밀번호로 로그인
 */
export async function signIn(email, password) {
  try {
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    })

    if (error) throw error

    if (data.user) {
      syncAuthUserId(data.user.id)
    }

    try {
      await migrateExistingData()
    } catch (migrationError) {
      console.warn('데이터 마이그레이션 실패:', migrationError)
    }

    return data
  } catch (error) {
    console.error('로그인 오류:', error)
    throw error
  }
}

/**
 * Google OAuth 로그인 (Supabase Auth)
 * 브라우저가 Google → Supabase → redirectTo 로 돌아옵니다.
 */
export async function signInWithGoogle() {
  try {
    const base = (
      import.meta.env.VITE_APP_URL ||
      (typeof window !== 'undefined' ? window.location.origin : '') ||
      'https://work-sable-one.vercel.app'
    ).replace(/\/$/, '')

    const search =
      typeof window !== 'undefined'
        ? new URLSearchParams(window.location.search)
        : new URLSearchParams()
    const webRedirectTo =
      search.get('redirectTo') === 'potatobuddy'
        ? `${base}/?redirectTo=potatobuddy`
        : `${base}/`
    const redirectTo = isNativeApp() ? NATIVE_CALLBACK_URL : webRedirectTo

    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo,
        skipBrowserRedirect: isNativeApp(),
        queryParams: {
          access_type: 'offline',
          prompt: 'select_account',
        },
      },
    })

    if (error) throw error
    if (isNativeApp()) await openLoginBrowser(data.url)
    return data
  } catch (error) {
    console.error('Google 로그인 오류:', error)
    throw error
  }
}

/**
 * 비밀번호 재설정 이메일 발송
 * 이메일의 링크를 클릭하면 앱으로 돌아와 PASSWORD_RECOVERY 이벤트가 발생합니다.
 */
export async function resetPasswordForEmail(email) {
  try {
    const redirectTo = isNativeApp()
      ? NATIVE_RECOVERY_URL
      : import.meta.env.VITE_APP_URL || 'https://work-sable-one.vercel.app/'

    const { data, error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo,
    })

    if (error) throw error
    return data
  } catch (error) {
    console.error('비밀번호 재설정 이메일 발송 오류:', error)
    throw error
  }
}

/**
 * 새 비밀번호로 변경 (비밀번호 재설정 링크로 진입한 복구 세션에서 호출)
 */
export async function updatePassword(newPassword) {
  try {
    const { data, error } = await supabase.auth.updateUser({ password: newPassword })
    if (error) throw error
    return data
  } catch (error) {
    console.error('비밀번호 변경 오류:', error)
    throw error
  }
}

/**
 * AuthSessionMissingError 여부 (세션이 이미 없는 경우)
 * @param {unknown} error
 * @returns {boolean}
 */
function isAuthSessionMissingError(error) {
  if (!error || typeof error !== 'object') return false
  const name = 'name' in error ? String(error.name) : ''
  const message = 'message' in error ? String(error.message) : ''
  return (
    name === 'AuthSessionMissingError' ||
    message.includes('Auth session missing')
  )
}

/**
 * 로그아웃
 * 세션이 이미 만료·삭제된 경우에도 로컬 상태는 비우고 성공으로 처리합니다.
 */
export async function signOut() {
  try {
    const { error } = await supabase.auth.signOut({ scope: 'local' })
    if (error && !isAuthSessionMissingError(error)) {
      throw error
    }
  } catch (error) {
    if (!isAuthSessionMissingError(error)) {
      console.error('로그아웃 오류:', error)
      throw error
    }
  } finally {
    syncAuthUserId(null)
    // 네이티브 세션이 남으면 다음 실행 때 다시 로그인되므로 함께 지운다
    await clearNativeSession().catch((error) => console.error('iOS 로그아웃 오류:', error))
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.removeItem('sb-auth-token')
      }
    } catch {
      // localStorage 접근 실패는 무시
    }
  }
}

/**
 * 회원 탈퇴: 내 데이터와 계정을 지운다 (supabase-delete-account.sql). 되돌릴 수 없다.
 */
export async function deleteMyAccount() {
  const { error } = await supabase.rpc('delete_my_account')
  if (error) throw error
}

/**
 * 현재 사용자 정보 (동기 복원 우선, 네트워크 호출 없음)
 */
export function getCurrentUser() {
  const persisted = getUserFromPersistedSession()
  if (persisted) {
    syncAuthUserId(persisted.id)
    return Promise.resolve(persisted)
  }
  return Promise.resolve(null)
}

/**
 * 인증 상태 변경 감지
 */
export function onAuthStateChange(callback) {
  return supabase.auth.onAuthStateChange(callback)
}
