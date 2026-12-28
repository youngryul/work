import { isNativeApp } from './platform.js'
import { shareBlobNative } from '../services/nativeFileService.js'

/**
 * URL에서 이미지 비트맵 로드
 * @param {string} imageUrl
 * @returns {Promise<ImageBitmap>}
 */
export async function loadImageBitmap(imageUrl) {
  const response = await fetch(imageUrl)
  if (!response.ok) {
    throw new Error('이미지를 불러올 수 없습니다.')
  }
  const blob = await response.blob()
  return createImageBitmap(blob)
}

/**
 * 이미지 저장. 앱 WebView는 파일 다운로드가 안 돼 공유 시트를 연다.
 * (앱에서 시트를 닫으면 AbortError)
 * @param {Blob} blob
 * @param {string} fileName
 */
export async function downloadImageBlob(blob, fileName) {
  if (isNativeApp()) {
    await shareBlobNative(blob, fileName)
    return
  }
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = fileName
  anchor.click()
  URL.revokeObjectURL(url)
}
