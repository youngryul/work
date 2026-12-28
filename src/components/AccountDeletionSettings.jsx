import { useState } from 'react'
import { useAuth } from '../contexts/AuthContext.jsx'
import { deleteMyAccount } from '../services/authService.js'
import { showToast, TOAST_TYPES } from './Toast.jsx'

const CONFIRM_TEXT = '탈퇴'

/**
 * 회원 탈퇴 (스토어 심사 요건이라 모바일 앱에서만 표시)
 */
export default function AccountDeletionSettings() {
  const { signOut } = useAuth()
  const [confirmText, setConfirmText] = useState('')
  const [isDeleting, setIsDeleting] = useState(false)

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (confirmText.trim() !== CONFIRM_TEXT || isDeleting) return
    setIsDeleting(true)
    try {
      await deleteMyAccount()
    } catch (error) {
      console.error('회원 탈퇴 오류:', error)
      showToast('탈퇴하지 못했어요. 잠시 뒤 다시 시도해 주세요.', TOAST_TYPES.ERROR)
      setIsDeleting(false)
      return
    }
    // 계정은 이미 지워졌으므로 로그아웃 요청이 실패해도 화면은 비워진다
    await signOut().catch(() => {})
  }

  return (
    <form onSubmit={handleSubmit} className="rounded-xl border border-red-200 bg-white p-6">
      <h2 className="mb-2 text-xl font-bold text-red-700">회원 탈퇴</h2>
      <p className="mb-4 text-base text-gray-700">
        할 일, 일기, 기록 등 모든 데이터와 계정이 삭제되며 되돌릴 수 없어요.
      </p>
      <label htmlFor="delete-account-confirm" className="mb-2 block text-sm text-gray-600">
        계속하려면 ‘{CONFIRM_TEXT}’를 입력해 주세요.
      </label>
      <div className="flex gap-2">
        <input
          id="delete-account-confirm"
          type="text"
          value={confirmText}
          onChange={(e) => setConfirmText(e.target.value)}
          autoComplete="off"
          className="min-w-0 flex-1 rounded-lg border border-gray-300 px-3 py-2 text-base"
        />
        <button
          type="submit"
          disabled={confirmText.trim() !== CONFIRM_TEXT || isDeleting}
          className="rounded-lg bg-red-600 px-4 py-2 font-semibold text-white disabled:opacity-40"
        >
          {isDeleting ? '탈퇴 처리 중…' : '탈퇴하기'}
        </button>
      </div>
    </form>
  )
}
