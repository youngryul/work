import { App } from '@capacitor/app'
import { Browser } from '@capacitor/browser'
import { supabase } from '../config/supabase.js'
import {
  HANDLED_AUTH_URL_STORAGE_KEY,
  NATIVE_AUTH_SCHEME,
  NATIVE_RECOVERY_URL,
} from '../constants/nativeApp.js'

/**
 * 외부 브라우저에서 Google 로그인을 연다. (Google은 앱 내 WebView 로그인을 막는다)
 * @param {string} url - Supabase가 만든 로그인 주소
 */
export async function openLoginBrowser(url) {
  await Browser.open({ url })
}

/**
 * 로그인·이메일 인증·비밀번호 재설정 뒤 앱 링크로 돌아온 주소를 세션으로 바꾼다.
 * @param {string} url
 * @returns {Promise<{ isRecovery: boolean } | null>} 인증 링크가 아니면 null
 */
async function completeAuthFromUrl(url) {
  if (!url?.startsWith(`${NATIVE_AUTH_SCHEME}://auth/`)) return null

  // 안드로이드에서는 닫을 창이 없을 수 있어 실패를 무시한다
  await Browser.close().catch(() => {})

  // 사용자 지정 스킴은 WebView마다 URL 해석이 달라 쿼리만 직접 잘라 읽는다
  const query = url.split('?')[1]?.split('#')[0] ?? ''
  const params = new URLSearchParams(query)
  const errorMessage = params.get('error_description') || params.get('error')
  if (errorMessage) throw new Error(errorMessage)

  const code = params.get('code')
  if (!code) throw new Error('로그인 정보를 받지 못했습니다.')

  const { error } = await supabase.auth.exchangeCodeForSession(code)
  if (error) throw error
  return { isRecovery: url.startsWith(NATIVE_RECOVERY_URL) }
}

/**
 * 앱 링크 복귀를 감시한다. 앱이 꺼진 상태에서 링크로 켜진 경우도 처리한다.
 * @param {{ onRecovery: () => void, onError: (error: Error) => void }} handlers
 * @returns {() => void} 해제 함수
 */
export function listenAuthDeepLinks({ onRecovery, onError }) {
  const handleUrl = async (url) => {
    // 인증 코드는 한 번만 쓸 수 있다. 앱이 다시 켜지면 예전 링크가 또 올 수 있어 무시한다
    if (!url || localStorage.getItem(HANDLED_AUTH_URL_STORAGE_KEY) === url) return
    localStorage.setItem(HANDLED_AUTH_URL_STORAGE_KEY, url)
    try {
      const result = await completeAuthFromUrl(url)
      if (result?.isRecovery) onRecovery()
    } catch (error) {
      console.error('앱 링크 로그인 오류:', error)
      onError(error)
    }
  }

  const listener = App.addListener('appUrlOpen', ({ url }) => handleUrl(url))
  App.getLaunchUrl().then((launch) => handleUrl(launch?.url))

  return () => {
    listener.then((handle) => handle.remove())
  }
}
