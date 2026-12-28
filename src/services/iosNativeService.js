import { registerPlugin } from '@capacitor/core'
import { isIosApp } from '../utils/platform.js'

/** ios/App/App/PotatoNativePlugin.swift */
const PotatoNative = registerPlugin('PotatoNative')

const REFRESH_TOKEN_PATH = '/auth/v1/token?grant_type=refresh_token'

/**
 * supabase-js용 fetch. 토큰 갱신 요청만 네이티브에 맡긴다.
 * refresh token은 한 번 쓰면 바뀌는데, 워치는 웹 화면이 없을 때도 갱신을 요청한다.
 * 웹과 네이티브가 따로 갱신하면 로그아웃될 수 있어 네이티브 한 곳에서만 갱신한다.
 * @type {typeof fetch}
 */
export async function fetchWithNativeRefresh(input, init) {
  if (!String(input?.url ?? input).includes(REFRESH_TOKEN_PATH)) return fetch(input, init)

  const { refresh_token: refreshToken } = JSON.parse(init.body)
  // 네이티브 통신 실패는 예외로 전달돼 supabase-js가 네트워크 오류처럼 다시 시도한다
  const { status, body } = await PotatoNative.refreshSession({ refreshToken })
  return new Response(body, { status, headers: { 'Content-Type': 'application/json' } })
}

/**
 * 웹 로그인 상태를 네이티브(위젯·워치·필기)에 알린다.
 * @param {string} event - supabase 인증 이벤트
 * @param {import('@supabase/supabase-js').Session | null} session
 */
export async function syncSessionToNative(event, session) {
  if (!isIosApp()) return
  try {
    if (session) {
      await PotatoNative.setSession({
        accessToken: session.access_token,
        refreshToken: session.refresh_token,
        userId: session.user.id,
      })
    } else if (event === 'SIGNED_OUT') {
      // 첫 실행(INITIAL_SESSION)에 세션이 없는 것은 로그아웃이 아니다. 기존 앱 세션을 지우면 안 된다
      await PotatoNative.clearSession()
    }
  } catch (error) {
    console.error('iOS 세션 연결 오류:', error)
  }
}

/** 네이티브에 저장된 세션을 지운다 (로그아웃) */
export async function clearNativeSession() {
  if (isIosApp()) await PotatoNative.clearSession()
}

/**
 * 네이티브에 남아 있는 세션 (기존 Swift 앱에서 업데이트한 첫 실행)
 * @returns {Promise<{ accessToken: string, refreshToken: string } | null>}
 */
export async function getNativeSession() {
  if (!isIosApp()) return null
  const session = await PotatoNative.getSession()
  return session?.refreshToken ? session : null
}

/**
 * 네이티브 화면을 전체 화면으로 열고, 닫힐 때까지 기다린다.
 * @param {'notebooks' | 'steps' | 'dday'} screen
 */
export async function openNativeScreen(screen) {
  await PotatoNative.openScreen({ screen })
}

/**
 * 손글씨 일기 화면을 열고, 닫힐 때까지 기다린다. 저장은 네이티브에서 끝난다.
 * @param {{ date: string, content: string }} diary - content는 작성 중인 글
 * @returns {Promise<{ saved: boolean, content?: string }>}
 */
export async function openDiaryHandwriting({ date, content }) {
  return PotatoNative.openDiaryHandwriting({ date, content })
}

/**
 * 위젯·제어 센터 버튼에서 온 화면 열기 요청을 감시한다.
 * @param {(request: { view: string, add: boolean }) => void} onNavigate
 * @returns {() => void} 해제 함수
 */
export function listenNativeNavigation(onNavigate) {
  if (!isIosApp()) return () => {}
  const listener = PotatoNative.addListener('navigate', onNavigate)
  return () => {
    listener.then((handle) => handle.remove())
  }
}

/**
 * 잠금화면 타이머 현황을 갱신한다. 실패해도 타이머는 계속 동작한다.
 * @param {{ isRunning: boolean, elapsedSeconds: number, category: string }} timer
 */
export function syncStudyTimerActivity(timer) {
  if (isIosApp()) PotatoNative.syncStudyTimer(timer).catch(() => {})
}

/** 잠금화면 타이머 현황을 내린다. */
export function endStudyTimerActivity() {
  if (isIosApp()) PotatoNative.endStudyTimer().catch(() => {})
}
