/**
 * 포실이펫(데스크톱 펫) 관련 상수
 * 펫 앱 저장소: github.com/youngryul/claudePet, 서버: supabase/functions/pet-api
 */

/** 펫 앱 이름 */
export const POSILY_PET_NAME = '포실이펫'

const RELEASES_URL = 'https://github.com/youngryul/claudePet/releases'

/**
 * 최신 설치 파일 직접 링크
 * 펫 릴리스 워크플로가 버전과 상관없이 같은 이름으로 올린다 (claudePet .github/workflows/release.yml).
 * 릴리스를 Publish 해야 latest 링크에 잡힌다.
 */
export const POSILY_PET_DOWNLOAD_URLS = {
  windows: `${RELEASES_URL}/latest/download/PosiliPet-windows-setup.exe`,
  mac: `${RELEASES_URL}/latest/download/PosiliPet-macos.dmg`,
}

/** 모든 버전·설치 파일 목록 페이지 */
export const POSILY_PET_RELEASES_URL = `${RELEASES_URL}/latest`

/**
 * 지금 기기에 맞는 설치 파일 (Mac 이면 dmg, 그 밖에는 Windows 설치 파일)
 * @returns {{ os: 'windows' | 'mac', url: string }}
 */
export function getPosilyPetDownload() {
  const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent
  const os = /Mac|iPhone|iPad/.test(ua) ? 'mac' : 'windows'
  return { os, url: POSILY_PET_DOWNLOAD_URLS[os] }
}

/** 펫 연결용 키 이름 기본값 */
export const POSILY_PET_KEY_LABEL = '포실이펫'
