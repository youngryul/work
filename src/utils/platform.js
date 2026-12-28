import { Capacitor } from '@capacitor/core'

/** 앱에 번들된 화면이 서버 API를 부를 때 쓰는 기본 배포 주소 */
const DEFAULT_APP_URL = 'https://work-sable-one.vercel.app'

/**
 * Capacitor 앱(안드로이드·iOS) 안에서 실행 중인지
 * @returns {boolean}
 */
export function isNativeApp() {
  return Capacitor.isNativePlatform()
}

/**
 * 배포된 웹 주소 (끝 슬래시 없음)
 * @returns {string}
 */
export function getWebBaseUrl() {
  return (import.meta.env.VITE_APP_URL || DEFAULT_APP_URL).replace(/\/+$/, '')
}

/**
 * Vercel 함수 주소. 웹은 상대 경로 그대로, 앱은 배포 주소를 붙인다.
 * (앱 화면의 origin은 localhost라 상대 경로로는 서버에 닿지 않는다)
 * @param {string} path - '/api/...' 형식
 * @returns {string}
 */
export function apiUrl(path) {
  return isNativeApp() ? `${getWebBaseUrl()}${path}` : path
}

/**
 * iOS 앱 안에서 실행 중인지 (네이티브 필기·걸음·위젯 연결이 있는 앱)
 * @returns {boolean}
 */
export function isIosApp() {
  return Capacitor.getPlatform() === 'ios'
}
