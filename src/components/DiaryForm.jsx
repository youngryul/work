import { useState, useEffect, useRef } from 'react'
import { format } from 'date-fns'
import { ko } from 'date-fns/locale'
import { useAiTokenInfo } from '../hooks/useAiTokenInfo.js'
import {
  saveDiary,
  saveDiaryAttachedImages,
  getDiaryByDate,
  updateDiaryCoverImage,
} from '../services/diaryService.js'
import { uploadImage } from '../services/imageService.js'
import { createNotebookSignedUrls } from '../services/notebookService.js'
import { openDiaryHandwriting } from '../services/iosNativeService.js'
import { isIosApp } from '../utils/platform.js'
import { DRAFT_STATUS, createDiaryDraftSession } from '../services/diaryDraftService.js'
import { notifyJellyUpdated } from '../utils/jellyEvents.js'
import { markDiaryReminderShown } from '../services/diaryReminderService.js'
import { useAuth } from '../contexts/AuthContext.jsx'
import AiTokenBalanceBadge from './AiTokenBalanceBadge.jsx'
import TokenDepositRequestModal from './TokenDepositRequestModal.jsx'
import FourCutDispenserModal from './FourCutDispenserModal.jsx'
import { showToast, TOAST_TYPES } from './Toast.jsx'
import { getDiaryEmotionLabel } from '../constants/diaryEmotions.js'
import { AI_DIARY_COVER_TOKEN_COST } from '../constants/aiTokenSettings.js'
import { DIARY_MODE, PHOTO_ATTACH_MAX } from '../constants/diaryModes.js'

/** AI 대문 그림 생성 단계별 안내 문구 */
const COVER_PHASE_LABEL = {
  planning: '일기를 한 장면으로 요약하는 중',
  drawing: '포실이가 그림 그리는 중',
  saving: '그림 저장하는 중',
}

/** 임시 저장 상태 안내 문구 */
const DRAFT_STATUS_LABEL = {
  [DRAFT_STATUS.LOCAL]: '이 기기에 임시 저장됨 · 저장을 눌러야 일기에 반영돼요.',
  [DRAFT_STATUS.SYNCED]: '임시 저장됨 · 다른 기기에서도 이어 쓸 수 있어요. 저장을 눌러야 일기에 반영돼요.',
  [DRAFT_STATUS.DIVERGED]: '다른 기기에서도 이 일기를 쓰고 있어 이 기기에만 임시 저장했어요. 다시 열면 두 글을 합쳐 보여 드려요.',
}

/**
 * 일기 작성/수정 폼 컴포넌트
 * @param {string} selectedDate - 선택된 날짜 (YYYY-MM-DD)
 * @param {Function} [onDateChange] - 날짜 변경 핸들러
 * @param {Function} onSave - 저장 완료 핸들러
 * @param {Function} onCancel - 취소 핸들러
 * @param {boolean} isModal - 모달 안에서 사용되는지 여부
 * @param {boolean} embedded - 상위 화면에서 토큰 배지를 표시하는 경우
 * @param {unknown} tokenRefreshDep - 토큰 배지 새로고침 트리거
 * @param {Function} [onOpenDepositModal] - 토큰 부족 시 상위에서 입금 모달 열기
 */
export default function DiaryForm({
  selectedDate,
  onDateChange,
  onSave,
  onCancel,
  isModal = false,
  embedded = false,
  tokenRefreshDep,
  onOpenDepositModal,
}) {
  const { user } = useAuth()
  const [content, setContent] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState(null)
  const [existingDiary, setExistingDiary] = useState(null)
  const [loadedDate, setLoadedDate] = useState(null) // 불러오기에 성공한 날짜
  const [isLoadFailed, setIsLoadFailed] = useState(false)
  const loadIdRef = useRef(0) // 날짜를 바꾼 뒤 늦게 온 이전 응답을 버리기 위한 번호
  const [isDraftRestored, setIsDraftRestored] = useState(false) // 임시 글을 불러와 보여 주는 중인지
  const [isDraftFailed, setIsDraftFailed] = useState(false) // 임시 저장 실패 (저장 공간 부족 등)
  // 임시 글을 쓰는 사이 저장된 일기가 바뀐 경우, 어느 쪽을 쓸지 고를 때까지 보관
  const [draftStatus, setDraftStatus] = useState(DRAFT_STATUS.LOCAL)
  const draftSessionRef = useRef(null) // 선택한 날짜의 임시 글 세션
  const [conflictDraft, setConflictDraft] = useState(null)
  const hasTypedRef = useRef(false)
  const [diaryEmotion, setDiaryEmotion] = useState(null) // 저장 후 감정
  const [attachedImages, setAttachedImages] = useState([]) // 첨부된 이미지 URL 목록
  const [uploadingImages, setUploadingImages] = useState({}) // 업로드 중인 이미지 상태
  const [isSavingPhotos, setIsSavingPhotos] = useState(false) // 첨부 사진 자동 저장 중
  // 연속 업로드·삭제 시 최신 목록을 기준으로 저장하기 위한 ref
  const attachedImagesRef = useRef([])
  const fileInputRef = useRef(null)
  const [showDepositModal, setShowDepositModal] = useState(false)
  const [isSavingWithoutImage, setIsSavingWithoutImage] = useState(false)
  const [coverPhase, setCoverPhase] = useState(null) // AI 대문 그림 생성 단계
  const [showFourCutModal, setShowFourCutModal] = useState(false) // 레거시 4컷 보기
  const [isCreatingAiCover, setIsCreatingAiCover] = useState(false)
  const [isUpdatingCover, setIsUpdatingCover] = useState(false)
  const [isHandwritingOpen, setIsHandwritingOpen] = useState(false) // iOS 손글씨 화면이 열려 있는지
  const [handwritingUrl, setHandwritingUrl] = useState(null) // 손글씨 이미지 서명 URL

  const { balance: tokenBalance, generationCost } = useAiTokenInfo(
    tokenRefreshDep ?? selectedDate,
  )

  const aiCoverCost = AI_DIARY_COVER_TOKEN_COST

  // 선택한 날짜의 일기를 불러온 뒤에만 저장할 수 있다 (원래 일기를 덮어쓰지 않도록)
  const isDiaryLoaded = Boolean(selectedDate) && loadedDate === selectedDate
  const isDiaryReady = isDiaryLoaded && !conflictDraft
  const savedContent = existingDiary?.content ?? ''
  // 기기에도 서버에도 보관하지 못한 상태
  const isDraftLost = isDraftFailed && draftStatus !== DRAFT_STATUS.SYNCED
  const hasUnsavedText = isDiaryReady && content !== savedContent && Boolean(content.trim())

  /** @param {object|null} diary */
  const applyDiary = (diary) => {
    setContent(diary?.content ?? '')
    setExistingDiary(diary)
    setAttachedImages(diary?.attachedImages || [])
    attachedImagesRef.current = diary?.attachedImages || []
    setDiaryEmotion(getDiaryEmotionLabel(diary?.emotion) ?? null)
    setIsDraftRestored(false)
    setConflictDraft(null)
  }

  /** 불러온 일기 위에 임시 글을 되살린다 */
  const restoreDraft = (diary, draft) => {
    if (!draft) return
    const saved = diary?.content ?? ''
    if (draft.content === saved) {
      draftSessionRef.current?.discard()
    } else if (draft.base === saved) {
      setContent(draft.content)
      setIsDraftRestored(true)
    } else {
      setConflictDraft(draft)
    }
  }

  /** 글을 고칠 때마다 바로 임시 저장한다 (어떤 경로로 나가도 글이 남도록) */
  const handleContentChange = (nextContent) => {
    setContent(nextContent)
    hasTypedRef.current = true
    setIsDraftFailed(!draftSessionRef.current?.write(nextContent, savedContent))
  }

  const handleDiscardDraft = () => {
    if (!window.confirm('저장하지 않은 글을 지울까요? 되돌릴 수 없어요.')) return
    draftSessionRef.current?.discard()
    setContent(savedContent)
    setIsDraftRestored(false)
    setConflictDraft(null)
  }

  /** 저장된 일기 대신 임시 글을 이어 쓴다 */
  const handleUseConflictDraft = () => {
    draftSessionRef.current?.write(conflictDraft.content, savedContent)
    setContent(conflictDraft.content)
    setIsDraftRestored(true)
    setConflictDraft(null)
  }

  // 기존 일기 로드
  useEffect(() => {
    if (!selectedDate) return
    setError(null)
    setShowFourCutModal(false)
    setCoverPhase(null)
    applyDiary(null) // 이전 날짜의 글·사진이 남지 않도록 비운다
    const session = user?.id
      ? createDiaryDraftSession(user.id, selectedDate, setDraftStatus)
      : null
    draftSessionRef.current = session
    loadExistingDiary()

    // 앱을 내리거나 탭을 옮기면 기다리지 않고 바로 올린다
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') session?.flush()
    }
    document.addEventListener('visibilitychange', handleVisibilityChange)

    hasTypedRef.current = false
    setIsDraftFailed(false)
    return () => {
      // 날짜를 바꾸거나 화면을 나갈 때 저장하지 않은 글이 남아 있으면 알려 준다
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      session?.close()
      if (hasTypedRef.current && session?.hasDraft()) {
        showToast('쓰던 일기를 임시 저장했어요. 그 날짜를 다시 열면 이어 쓸 수 있어요.', TOAST_TYPES.INFO)
      }
    }
  }, [selectedDate])

  const loadExistingDiary = async () => {
    loadIdRef.current += 1
    const loadId = loadIdRef.current
    setLoadedDate(null)
    setIsLoadFailed(false)
    try {
      const [diary, draft] = await Promise.all([
        getDiaryByDate(selectedDate),
        draftSessionRef.current?.load(),
      ])
      if (loadId !== loadIdRef.current) return
      applyDiary(diary)
      restoreDraft(diary, draft)
      setLoadedDate(selectedDate)
    } catch (error) {
      console.error('일기 로드 실패:', error)
      if (loadId === loadIdRef.current) setIsLoadFailed(true)
    }
  }

  // 손글씨 이미지는 비공개 버킷에 있어 서명 URL로 보여준다
  const handwritingPreviewPath = existingDiary?.handwritingPreviewPath ?? null
  useEffect(() => {
    setHandwritingUrl(null)
    if (!handwritingPreviewPath) return undefined
    let isCancelled = false
    createNotebookSignedUrls([handwritingPreviewPath]).then((urls) => {
      if (!isCancelled) setHandwritingUrl(urls[handwritingPreviewPath] ?? null)
    })
    return () => {
      isCancelled = true
    }
  }, [handwritingPreviewPath])

  /** iOS 앱: 애플 펜슬로 쓰는 화면 열기 (저장은 네이티브에서 끝난다) */
  const handleOpenHandwriting = async () => {
    setIsHandwritingOpen(true)
    try {
      const result = await openDiaryHandwriting({ date: selectedDate, content })
      if (!result.saved) return
      setContent(result.content)
      draftSessionRef.current?.discard() // 쓰던 글은 손글씨 화면에 넘겨 함께 저장됐다
      await loadExistingDiary()
      notifyJellyUpdated()
      showToast('손글씨 일기가 저장되었습니다.', TOAST_TYPES.SUCCESS)
    } catch (error) {
      console.error('손글씨 화면 열기 오류:', error)
      showToast('손글씨 화면을 열지 못했어요. 다시 시도해 주세요.', TOAST_TYPES.ERROR)
    } finally {
      setIsHandwritingOpen(false)
    }
  }

  const hasInsufficientTokensForAiCover =
    tokenBalance !== null && tokenBalance < aiCoverCost

  const openDepositModal = () => {
    if (onOpenDepositModal) {
      onOpenDepositModal()
      return
    }
    setShowDepositModal(true)
  }

  const isTokenError = (message) =>
    typeof message === 'string' && (message.includes('토큰') || message.includes('token'))

  const runAfterDiarySaved = async (
    saved,
    { withImage = true, closeAfter = true } = {},
  ) => {
    if (saved?.emotion) setDiaryEmotion(getDiaryEmotionLabel(saved.emotion) ?? null)

    const consumed = saved?.tokensConsumedCount || (saved?.tokensConsumed ? 1 : 0)
    const tokensUsed = saved?.tokensUsed > 0
      ? saved.tokensUsed
      : (consumed > 0 ? generationCost * consumed : 0)
    const saveMsg = tokensUsed > 0
      ? `일기가 저장되었습니다. (${tokensUsed}토큰 사용)`
      : withImage
        ? '일기가 저장되었습니다.'
        : '일기가 저장되었습니다. (이미지 없음)'

    showToast(saveMsg, TOAST_TYPES.SUCCESS)
    setShowDepositModal(false)

    const today = new Date()
    const yesterday = new Date(today)
    yesterday.setDate(yesterday.getDate() - 1)
    const yesterdayDateString = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`

    if (selectedDate === yesterdayDateString) {
      try {
        await markDiaryReminderShown(user?.id)
        setTimeout(() => {
          window.dispatchEvent(new CustomEvent('refreshNotifications'))
        }, 500)
      } catch (err) {
        console.error('리마인더 기록 실패:', err)
      }
    }

    if (closeAfter) {
      onSave?.()
    }
  }

  /** 텍스트만 저장 (첨부 사진·AI 그림 데이터 유지) */
  const saveTextOnly = async () => {
    return saveDiary(selectedDate, content, false, attachedImagesRef.current, {
      skipImageGeneration: true,
      mode: DIARY_MODE.NORMAL,
    })
  }

  /** 글만 저장하고 종료 */
  const handleSaveWithoutImage = async () => {
    if (!isDiaryReady) return
    if (!content.trim()) {
      showToast('일기 내용을 입력해주세요.', TOAST_TYPES.ERROR)
      return
    }

    setIsSavingWithoutImage(true)
    setError(null)

    const draftSession = draftSessionRef.current // 저장 중 날짜가 바뀌어도 이 날짜를 정리한다
    try {
      const saved = await saveTextOnly()
      draftSession?.settle(saved.content)
      setExistingDiary(saved)
      await runAfterDiarySaved(saved, { withImage: false, closeAfter: true })
    } catch (err) {
      console.error('일기 저장 실패:', err)
      const message = err.message || '일기 저장에 실패했습니다.'
      setError(message)
      showToast(message, TOAST_TYPES.ERROR)
    } finally {
      setIsSavingWithoutImage(false)
    }
  }

  /** AI 대문 그림(1컷) 생성 후 저장 (첨부 사진은 그대로 유지) */
  const handleSaveAiCover = async () => {
    if (!isDiaryReady) return
    if (!content.trim()) {
      showToast('일기 내용을 입력해주세요.', TOAST_TYPES.ERROR)
      return
    }

    if (hasInsufficientTokensForAiCover) {
      openDepositModal()
      return
    }

    setIsLoading(true)
    setError(null)
    setIsCreatingAiCover(true)
    setCoverPhase('planning')

    const draftSession = draftSessionRef.current // 저장 중 날짜가 바뀌어도 이 날짜를 정리한다
    try {
      const saved = await saveDiary(selectedDate, content, false, attachedImagesRef.current, {
        mode: DIARY_MODE.AI_COVER,
        onCoverProgress: ({ phase }) => setCoverPhase(phase),
      })
      draftSession?.settle(saved.content)
      setExistingDiary(saved)
      // 그림이 완성되면 이미 저장된 상태이므로 바로 달력으로 돌아가 대문 그림을 보여 준다
      await runAfterDiarySaved(saved, { closeAfter: true })
    } catch (error) {
      console.error('일기 저장 실패:', error)
      const message = error.message || '일기 저장에 실패했습니다.'
      setError(message)
      if (isTokenError(message)) {
        openDepositModal()
      } else {
        showToast(message, TOAST_TYPES.ERROR)
      }
    } finally {
      setIsLoading(false)
      setIsCreatingAiCover(false)
      setCoverPhase(null)
    }
  }

  const handleSelectCover = async (imageUrl) => {
    if (!selectedDate || !imageUrl || isUpdatingCover) return
    if (existingDiary?.coverImageUrl === imageUrl) return

    setIsUpdatingCover(true)
    try {
      const updated = await updateDiaryCoverImage(selectedDate, imageUrl)
      setExistingDiary(updated)
      showToast('달력 대문 사진을 변경했습니다.', TOAST_TYPES.SUCCESS)
    } catch (error) {
      console.error('대문 이미지 변경 실패:', error)
      showToast(error.message || '대문 이미지 변경에 실패했습니다.', TOAST_TYPES.ERROR)
    } finally {
      setIsUpdatingCover(false)
    }
  }

  /**
   * 첨부 사진 목록을 바로 DB에 저장 (사진 추가·삭제 시 자동 저장)
   * @param {string[]} nextImages
   */
  const persistAttachedImages = async (nextImages) => {
    if (!content.trim()) {
      showToast('먼저 일기 글을 작성해 주세요.', TOAST_TYPES.ERROR)
      return
    }

    const previousImages = attachedImagesRef.current
    attachedImagesRef.current = nextImages
    setAttachedImages(nextImages)
    setIsSavingPhotos(true)

    const draftSession = draftSessionRef.current // 저장 중 날짜가 바뀌어도 이 날짜를 정리한다
    try {
      const saved = await saveDiaryAttachedImages(selectedDate, content, nextImages)
      draftSession?.settle(saved.content)
      setExistingDiary(saved)
      showToast('사진이 저장되었습니다.', TOAST_TYPES.SUCCESS)
    } catch (error) {
      console.error('첨부 사진 저장 실패:', error)
      attachedImagesRef.current = previousImages
      setAttachedImages(previousImages)
      showToast(error.message || '사진 저장에 실패했습니다.', TOAST_TYPES.ERROR)
    } finally {
      setIsSavingPhotos(false)
    }
  }

  /**
   * 이미지 파일들을 업로드한 뒤 첨부 목록에 추가하고 자동 저장
   * @param {File[]} files
   */
  const addPhotoFiles = async (files) => {
    if (files.length === 0 || !isDiaryReady) return

    const loadId = loadIdRef.current
    const room = PHOTO_ATTACH_MAX - attachedImagesRef.current.length
    if (room <= 0) {
      showToast(`사진은 최대 ${PHOTO_ATTACH_MAX}장까지 첨부할 수 있습니다.`, TOAST_TYPES.ERROR)
      return
    }
    if (files.length > room) {
      showToast(`사진은 최대 ${PHOTO_ATTACH_MAX}장까지 첨부할 수 있어 ${room}장만 추가합니다.`, TOAST_TYPES.ERROR)
    }

    const uploadedUrls = []
    for (const file of files.slice(0, room)) {
      const fileId = `${Date.now()}-${Math.random().toString(36).substring(2)}`
      setUploadingImages(prev => ({ ...prev, [fileId]: true }))

      try {
        uploadedUrls.push(await uploadImage(file, 'diaries'))
      } catch (error) {
        console.error('이미지 업로드 실패:', error)
        showToast(`이미지 업로드 실패: ${error.message || '알 수 없는 오류'}`, TOAST_TYPES.ERROR)
      } finally {
        setUploadingImages(prev => {
          const newState = { ...prev }
          delete newState[fileId]
          return newState
        })
      }
    }

    // 업로드 중 날짜가 바뀌면 첨부 목록도 다른 날짜 것이므로 저장하지 않는다
    if (loadId !== loadIdRef.current) {
      showToast('날짜가 바뀌어 사진을 저장하지 않았어요. 다시 첨부해 주세요.', TOAST_TYPES.ERROR)
      return
    }

    if (uploadedUrls.length > 0) {
      await persistAttachedImages(
        [...attachedImagesRef.current, ...uploadedUrls].slice(0, PHOTO_ATTACH_MAX),
      )
    }
  }

  /**
   * 파일 선택 핸들러
   */
  const handleFileUpload = async (e) => {
    const files = Array.from(e.target.files || [])
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
    await addPhotoFiles(files)
  }

  /**
   * 일기 칸에 이미지를 붙여넣으면 사진으로 첨부 (텍스트 붙여넣기는 그대로)
   */
  const handlePaste = async (e) => {
    const files = Array.from(e.clipboardData?.items || [])
      .filter((item) => item.type.startsWith('image/'))
      .map((item) => item.getAsFile())
      .filter(Boolean)
    if (files.length === 0) return

    e.preventDefault()
    await addPhotoFiles(files)
  }

  /**
   * 첨부 사진 삭제 (자동 저장)
   */
  const handleRemoveImage = async (index) => {
    await persistAttachedImages(attachedImagesRef.current.filter((_, i) => i !== index))
  }

  const formatDate = (dateString) => {
    try {
      return format(new Date(dateString + 'T00:00:00'), 'yyyy년 MM월 dd일 (EEE)', { locale: ko })
    } catch {
      return dateString
    }
  }

  const handleDateInputChange = (e) => {
    const nextDate = e.target.value
    if (!nextDate || !onDateChange) return
    onDateChange(nextDate)
  }

  const datePicker = (
    <div className="flex flex-wrap items-center gap-3">
      <input
        type="date"
        value={selectedDate || ''}
        onChange={handleDateInputChange}
        disabled={!onDateChange}
        className="px-3 py-2 border-2 border-green-200 rounded-lg focus:outline-none focus:border-green-400 font-sans text-base disabled:bg-gray-50 disabled:text-gray-500"
        aria-label="일기 날짜 선택"
      />
      <p className="text-base text-gray-600 font-sans">
        {selectedDate && formatDate(selectedDate)}
      </p>
    </div>
  )

  // 예전에 만든 4컷 일기(레거시)는 장면들을 그대로 보여준다
  const fourCutScenes = existingDiary?.fourCutSceneUrls || []
  const savedPhotos = existingDiary?.attachedImages || []
  const hasLegacyFourCut = Boolean(existingDiary?.fourCutUrl) || fourCutScenes.length > 0
  // AI 대문 그림: image_url 중 첨부 사진이 아닌 것
  const aiCoverUrl = !hasLegacyFourCut
    && existingDiary?.imageUrl
    && !savedPhotos.includes(existingDiary.imageUrl)
    ? existingDiary.imageUrl
    : null
  const hasAiImage = hasLegacyFourCut || Boolean(aiCoverUrl)
  const currentCoverUrl =
    existingDiary?.coverImageUrl
    || aiCoverUrl
    || fourCutScenes[0]
    || savedPhotos[0]
    || null

  /**
   * 대문 사진 선택 그리드
   * @param {string} title
   * @param {string[]} urls
   * @param {Array<{ label: string, onClick: () => void }>} [actions]
   */
  const renderCoverPicker = (title, urls, actions = []) => urls.length > 0 && (
    <div>
      <div className="mb-2 flex items-center justify-between gap-2">
        <h4 className="text-sm font-medium text-gray-600 font-sans">
          {title} ({urls.length}장)
        </h4>
        <div className="flex gap-2">
          {actions.map((action) => (
            <button
              key={action.label}
              type="button"
              onClick={action.onClick}
              className="rounded-lg bg-stone-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-stone-700"
            >
              {action.label}
            </button>
          ))}
        </div>
      </div>
      <p className="mb-3 text-xs text-gray-500 font-sans">
        달력에 보일 대표 사진을 골라 주세요.
      </p>
      <div className="grid grid-cols-4 gap-2">
        {urls.map((url, index) => {
          const isSelected = currentCoverUrl === url
          return (
            <button
              key={`${url}-${index}`}
              type="button"
              disabled={isUpdatingCover}
              onClick={() => handleSelectCover(url)}
              className={`relative overflow-hidden rounded-lg border-2 transition-all ${
                isSelected
                  ? 'border-green-500 ring-2 ring-green-300'
                  : 'border-gray-200 hover:border-green-300'
              } disabled:opacity-60`}
            >
              <img
                src={url}
                alt={`${index + 1}번째 사진`}
                className="h-24 w-full object-cover"
              />
              {isSelected && (
                <span className="absolute bottom-1 left-1 rounded bg-green-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                  대문
                </span>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )

  const legacyFourCutBoothAction = existingDiary?.fourCutUrl
    ? { label: '예전 4컷 보기', onClick: () => setShowFourCutModal(true) }
    : null

  const legacyFourCutPicker = renderCoverPicker(
    '예전 AI 4컷 장면',
    fourCutScenes,
    [legacyFourCutBoothAction].filter(Boolean),
  )

  const isAiCoverSelected = Boolean(aiCoverUrl) && currentCoverUrl === aiCoverUrl

  const isBusy = !isDiaryReady || isLoading || isSavingWithoutImage || isCreatingAiCover
  const isUploadingPhotos = Object.keys(uploadingImages).length > 0

  /** 사진 첨부 영역: 첨부하면 자동 저장, 클릭해서 대표 사진 선택 */
  const photoSection = (
    <section className="rounded-xl border-2 border-green-100 bg-white/70 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-semibold text-gray-700 font-sans">
          📷 사진 <span className="text-xs font-normal text-gray-500">{attachedImages.length}/{PHOTO_ATTACH_MAX}장</span>
        </h3>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          disabled={!isDiaryReady}
          onChange={handleFileUpload}
          className="hidden"
          id="diary-image-upload"
        />
        <label
          htmlFor="diary-image-upload"
          className={`px-3 py-1.5 rounded-lg text-sm font-medium font-sans transition-colors ${
            content.trim()
              ? 'bg-green-100 text-green-700 hover:bg-green-200 cursor-pointer'
              : 'bg-gray-100 text-gray-400 cursor-not-allowed pointer-events-none'
          }`}
        >
          사진 추가
        </label>
      </div>
      <p className="text-xs text-gray-500 font-sans">
        {content.trim()
          ? '첨부하면 바로 저장됩니다. 일기 칸에 Ctrl+V로 붙여넣어도 돼요. 사진을 누르면 대표 사진으로 지정됩니다.'
          : '일기 글을 먼저 쓰면 사진을 첨부할 수 있어요.'}
      </p>
      {(isUploadingPhotos || isSavingPhotos) && (
        <div className="flex items-center gap-2 text-sm text-gray-600 font-sans">
          <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-green-400"></div>
          <span>{isUploadingPhotos ? '사진 업로드 중...' : '저장 중...'}</span>
        </div>
      )}
      {attachedImages.length > 0 && (
        <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
          {attachedImages.map((imageUrl, index) => {
            const isCover = currentCoverUrl === imageUrl
            return (
              <div key={`${imageUrl}-${index}`} className="relative group">
                <button
                  type="button"
                  disabled={isUpdatingCover || isSavingPhotos}
                  onClick={() => handleSelectCover(imageUrl)}
                  className={`block w-full overflow-hidden rounded-lg border-2 transition-all ${
                    isCover
                      ? 'border-green-500 ring-2 ring-green-300'
                      : 'border-gray-200 hover:border-green-300'
                  } disabled:opacity-60`}
                  title="대표 사진으로 지정"
                >
                  <img
                    src={imageUrl}
                    alt={`첨부 사진 ${index + 1}`}
                    className="w-full h-24 object-cover"
                  />
                </button>
                {isCover && (
                  <span className="absolute bottom-1 left-1 rounded bg-green-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                    대표
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => handleRemoveImage(index)}
                  disabled={isSavingPhotos}
                  className="absolute top-1 right-1 w-6 h-6 bg-red-500 text-white rounded-full hover:bg-red-600 transition-colors text-xs font-bold opacity-100 sm:opacity-0 sm:group-hover:opacity-100 disabled:opacity-50"
                  title="삭제"
                >
                  ×
                </button>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )

  /** AI 대문 그림 영역: 생성 버튼·진행 상태·그림(대문 지정) */
  const aiCoverSection = (
    <section className="rounded-xl border-2 border-amber-100 bg-white/70 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-semibold text-gray-700 font-sans">🎨 AI 대문 그림</h3>
        <button
          type="button"
          onClick={handleSaveAiCover}
          disabled={isBusy || !content.trim() || hasInsufficientTokensForAiCover}
          className="px-3 py-1.5 bg-green-400 text-white rounded-lg hover:bg-green-500 transition-colors text-sm font-medium font-sans disabled:opacity-50"
        >
          {isCreatingAiCover
            ? '생성 중...'
            : hasAiImage
              ? `다시 그리기 (${aiCoverCost}토큰)`
              : `그리기 (${aiCoverCost}토큰)`}
        </button>
      </div>
      <p className="text-xs text-amber-800 font-sans">
        일기 하루를 한 장면으로 요약해 그림 1장으로 만들고, 달력 대문으로 사용합니다.
      </p>

      {isCreatingAiCover && (
        <div className="flex items-center gap-2 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-900 font-sans">
          <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-green-500" />
          <span>{COVER_PHASE_LABEL[coverPhase] || 'AI 그림 생성 중'}...</span>
        </div>
      )}

      {aiCoverUrl && (
        <button
          type="button"
          disabled={isUpdatingCover || isCreatingAiCover}
          onClick={() => handleSelectCover(aiCoverUrl)}
          className={`relative block w-full overflow-hidden rounded-lg border-2 transition-all ${
            isAiCoverSelected
              ? 'border-green-500 ring-2 ring-green-300'
              : 'border-gray-200 hover:border-green-300'
          } disabled:opacity-60`}
          title="대문으로 지정"
        >
          <img
            src={aiCoverUrl}
            alt="AI 대문 그림"
            className="aspect-square w-full object-cover"
          />
          <span
            className={`absolute bottom-2 left-2 rounded px-2 py-0.5 text-xs font-semibold text-white ${
              isAiCoverSelected ? 'bg-green-600' : 'bg-stone-700/80'
            }`}
          >
            {isAiCoverSelected ? '대문' : '눌러서 대문으로'}
          </span>
        </button>
      )}

      {hasInsufficientTokensForAiCover && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 font-sans">
          <p className="font-semibold">토큰이 부족합니다. (필요 {aiCoverCost}개)</p>
          <button
            type="button"
            onClick={openDepositModal}
            className="mt-1 text-sm font-semibold text-amber-700 underline hover:text-amber-900"
          >
            토큰 충전 신청하기 →
          </button>
        </div>
      )}

      {legacyFourCutPicker}

      {diaryEmotion && (
        <p className="text-sm text-gray-500 font-sans">
          오늘의 감정: <span className="font-semibold text-green-600">{diaryEmotion}</span>
        </p>
      )}
    </section>
  )

  const formHeader = (
    <div className="mb-6">
      <h1 className="text-3xl font-bold text-gray-800 mb-2 font-sans">
        {existingDiary ? '일기 수정' : '일기 작성'}
      </h1>
      {datePicker}
    </div>
  )

  // 불러오지 못한 날짜는 입력 칸 대신 '다시 시도'만 보여 준다
  const loadFailedContent = (
    <>
      {formHeader}
      <div role="alert" className="rounded-lg border-2 border-red-200 bg-red-50 p-6 text-center font-sans">
        <p className="text-base font-semibold text-red-700">일기를 불러오지 못했어요.</p>
        <p className="mt-1 text-sm text-red-700">
          원래 일기를 덮어쓰지 않도록 저장을 막아 두었어요. 연결을 확인하고 다시 시도해 주세요.
        </p>
        <div className="mt-4 flex justify-center gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="px-6 py-2 border-2 border-green-200 rounded-lg bg-white text-gray-700 hover:bg-green-50 transition-colors text-base font-medium"
          >
            취소
          </button>
          <button
            type="button"
            onClick={loadExistingDiary}
            className="px-6 py-2 bg-green-400 text-white rounded-lg hover:bg-green-500 transition-colors text-base font-medium"
          >
            다시 시도
          </button>
        </div>
      </div>
    </>
  )

  const formContent = isLoadFailed ? loadFailedContent : (
    <>
      {formHeader}

      <div className="space-y-5">
        <div>
          <div className="mb-2 flex items-center justify-between gap-2">
            <label className="block text-base font-medium text-gray-700 font-sans">
              오늘의 일기
            </label>
            {isIosApp() && (
              <button
                type="button"
                onClick={handleOpenHandwriting}
                disabled={isHandwritingOpen || isBusy || isSavingPhotos || isUploadingPhotos}
                className="min-h-[44px] rounded-lg bg-green-100 px-4 text-sm font-medium text-green-700 active:bg-green-200 disabled:opacity-50 font-sans"
              >
                ✍️ {handwritingPreviewPath ? '손글씨 이어 쓰기' : '손글씨로 쓰기'}
              </button>
            )}
          </div>
          {conflictDraft && (
            <div role="alert" className="mb-3 rounded-lg border-2 border-amber-300 bg-amber-50 p-4 font-sans">
              <p className="text-sm font-semibold text-amber-900">
                저장하지 않은 글이 있는데, 그 사이 저장된 일기가 바뀌었어요. 어느 글을 쓸지 골라 주세요.
              </p>
              <p className="mt-2 text-xs text-amber-800">저장하지 않은 글 (아래 칸은 저장된 일기)</p>
              <p className="mt-1 max-h-48 overflow-y-auto whitespace-pre-wrap rounded bg-white p-3 text-sm text-gray-800">
                {conflictDraft.content}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleUseConflictDraft}
                  className="rounded-lg bg-amber-500 px-3 py-2 text-sm font-semibold text-white hover:bg-amber-600"
                >
                  저장하지 않은 글 이어 쓰기
                </button>
                <button
                  type="button"
                  onClick={handleDiscardDraft}
                  className="rounded-lg border-2 border-amber-300 bg-white px-3 py-2 text-sm font-semibold text-amber-800 hover:bg-amber-100"
                >
                  저장된 일기 쓰기
                </button>
              </div>
            </div>
          )}
          {isDraftRestored && hasUnsavedText && (
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border-2 border-amber-200 bg-amber-50 px-4 py-2 font-sans">
              <p className="text-sm text-amber-900">저장하지 않은 글을 불러왔어요.</p>
              <button
                type="button"
                onClick={handleDiscardDraft}
                disabled={isBusy || isSavingPhotos || isUploadingPhotos}
                className="text-sm font-semibold text-amber-700 underline hover:text-amber-900 disabled:opacity-50"
              >
                {existingDiary ? '저장된 글로 되돌리기' : '지우고 새로 쓰기'}
              </button>
            </div>
          )}
          <textarea
            value={content}
            onChange={(e) => handleContentChange(e.target.value)}
            onPaste={handlePaste}
            disabled={!isDiaryReady}
            placeholder={isDiaryLoaded ? '오늘 하루를 기록해보세요...' : '일기를 불러오는 중...'}
            className="w-full h-72 p-4 border-2 border-green-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-400 text-base bg-white font-sans resize-none"
          />
          {hasUnsavedText && (
            <p className={`mt-1 text-xs font-sans ${isDraftLost ? 'text-red-600' : 'text-gray-500'}`}>
              {isDraftLost
                ? '임시 저장을 하지 못했어요. 나가기 전에 저장을 눌러 주세요.'
                : DRAFT_STATUS_LABEL[draftStatus]}
            </p>
          )}
          {handwritingUrl && (
            <img
              src={handwritingUrl}
              alt="손글씨 일기"
              className="mt-3 w-full rounded-lg border-2 border-green-200 bg-white"
            />
          )}
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {photoSection}
          {aiCoverSection}
        </div>

        {error && (
          <div className="p-4 bg-red-50 border-2 border-red-200 rounded-lg">
            <p className="text-sm text-red-700 font-sans">{error}</p>
          </div>
        )}

        <div className="flex flex-wrap gap-3 justify-end pt-4 border-t-2 border-green-200">
          <button
            type="button"
            onClick={onCancel}
            className="px-6 py-2 border-2 border-green-200 rounded-lg text-gray-700 hover:bg-green-50 transition-colors text-base font-medium shadow-md font-sans"
          >
            취소
          </button>
          <button
            type="button"
            onClick={handleSaveWithoutImage}
            disabled={isBusy || isSavingPhotos || isUploadingPhotos || !content.trim()}
            className="px-6 py-2 bg-green-400 text-white rounded-lg hover:bg-green-500 transition-colors text-base font-medium shadow-md font-sans disabled:opacity-50"
          >
            {isSavingWithoutImage ? '저장 중...' : '저장'}
          </button>
        </div>
      </div>
    </>
  )


  const depositModal = !onOpenDepositModal && (
    <TokenDepositRequestModal
      isOpen={showDepositModal}
      onClose={() => setShowDepositModal(false)}
      tokenBalance={tokenBalance}
      generationCost={generationCost}
    />
  )

  // 레거시 4컷 일기 보기 전용
  const fourCutModal = hasLegacyFourCut && (
    <FourCutDispenserModal
      isOpen={showFourCutModal}
      sceneUrls={fourCutScenes}
      fourCutUrl={existingDiary?.fourCutUrl || null}
      isGenerating={false}
      progress={null}
      dateLabel={selectedDate || ''}
      onClose={() => setShowFourCutModal(false)}
    />
  )

  // 모달 안에서 사용되는 경우
  if (isModal) {
    return (
      <>
        {formContent}
        {depositModal}
        {fourCutModal}
      </>
    )
  }

  // 일반 화면에서 사용되는 경우
  if (embedded) {
    return (
      <>
        <div className="bg-white/80 backdrop-blur-sm rounded-lg shadow-md border-2 border-green-200 p-6">
          {formContent}
        </div>
        {depositModal}
        {fourCutModal}
      </>
    )
  }

  return (
    <div className="relative max-w-4xl mx-auto p-6 pt-14">
      <AiTokenBalanceBadge
        refreshDep={tokenRefreshDep ?? selectedDate}
        onBalanceClick={openDepositModal}
      />
      <div className="bg-white/80 backdrop-blur-sm rounded-lg shadow-md border-2 border-green-200 p-6">
        {formContent}
      </div>
      {depositModal}
      {fourCutModal}
    </div>
  )
}
