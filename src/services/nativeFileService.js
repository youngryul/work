import { Filesystem, Directory } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'

/**
 * @param {Blob} blob
 * @returns {Promise<string>} data: 접두어를 뺀 base64
 */
function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',')[1])
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

/**
 * 앱 공유 시트로 파일을 보낸다. (시트에서 갤러리·파일 저장도 고를 수 있다)
 * 사용자가 시트를 닫으면 웹 공유와 같은 AbortError를 던진다.
 * @param {Blob} blob
 * @param {string} fileName
 * @param {string} [title]
 */
export async function shareBlobNative(blob, fileName, title) {
  const { uri } = await Filesystem.writeFile({
    path: fileName,
    data: await blobToBase64(blob),
    directory: Directory.Cache,
  })
  try {
    await Share.share({ title, files: [uri] })
  } catch (error) {
    if (/cancell?ed/i.test(error?.message || '')) {
      throw new DOMException('공유를 취소했습니다.', 'AbortError')
    }
    throw error
  }
}
