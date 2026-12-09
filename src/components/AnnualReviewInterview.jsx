import { useEffect, useRef, useState } from 'react'
import { showToast, TOAST_TYPES } from './Toast.jsx'
import {
  buildReviewEvidence,
  getByPath,
  sendReviewInterviewMessage,
} from '../services/annualReviewInterviewService.js'
import { REVIEW_INTERVIEW_START_MESSAGE } from '../constants/annualReview.js'
import { REVIEW_INTERVIEW_TOKEN_COST } from '../constants/aiTokenSettings.js'

/**
 * 이영률 AI와 대화하며 연간 회고 채우기
 * - AI가 1년치 기록을 근거로 질문하고, 답변을 바탕으로 칸별 초안을 제안한다
 * - 초안은 "반영"을 눌러야 회고록에 들어간다
 * - 대화 기록은 회고 데이터(reviewData.interview[day])에 함께 저장된다
 *
 * @param {{
 *   year: number,
 *   day: number,
 *   reviewData: object,
 *   prevReview: object|null,
 *   onMessagesChange: (messages: Array<object>) => void,
 *   onApplyDraft: (draft: object, nextMessages: Array<object>) => void,
 * }} props
 */
export default function AnnualReviewInterview({
  year,
  day,
  reviewData,
  prevReview,
  onMessagesChange,
  onApplyDraft,
}) {
  const messages = reviewData.interview?.[day] || []
  const [isOpen, setIsOpen] = useState(true)
  const [input, setInput] = useState('')
  const [isSending, setIsSending] = useState(false)
  const [pendingUserText, setPendingUserText] = useState(null)
  // 요약 없는 달을 AI가 요약하는 진행 상황 { done, total }
  const [summaryProgress, setSummaryProgress] = useState(null)
  // 근거 자료는 연도별로 한 번만 만든다
  const evidenceRef = useRef({ year: null, data: null })
  const listRef = useRef(null)

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight
    }
  }, [messages.length, pendingUserText, isSending])

  const loadEvidence = async () => {
    if (evidenceRef.current.year === year && evidenceRef.current.data) {
      return evidenceRef.current.data
    }
    try {
      const data = await buildReviewEvidence(year, {
        onProgress: ({ done, total }) => setSummaryProgress({ done, total }),
      })
      evidenceRef.current = { year, data }
      return data
    } finally {
      setSummaryProgress(null)
    }
  }

  /**
   * @param {string} text - 사용자 메시지
   * @param {{ hidden?: boolean }} [options] - hidden이면 화면에 안 보이는 시작 메시지
   */
  const send = async (text, { hidden = false } = {}) => {
    const trimmed = text.trim()
    if (!trimmed || isSending) return

    const userMessage = { role: 'user', content: trimmed, ...(hidden ? { hidden: true } : {}) }
    const withUser = [...messages, userMessage]
    setIsSending(true)
    if (!hidden) {
      setPendingUserText(trimmed)
      setInput('')
    }

    try {
      const evidence = await loadEvidence()
      const result = await sendReviewInterviewMessage({
        year,
        day,
        reviewData,
        prevReview,
        evidence,
        messages: withUser.map(({ role, content }) => ({ role, content })),
      })
      onMessagesChange([
        ...withUser,
        { role: 'assistant', content: result.reply, drafts: result.drafts },
      ])
    } catch (error) {
      console.error('회고 인터뷰 실패:', error)
      if (!hidden) setInput(trimmed)
      showToast(error.message || 'AI 응답에 실패했습니다.', TOAST_TYPES.ERROR)
    } finally {
      setIsSending(false)
      setPendingUserText(null)
    }
  }

  const handleApply = (messageIndex, draft) => {
    const nextMessages = messages.map((m, i) => (
      i === messageIndex
        ? { ...m, drafts: m.drafts.map((d) => (d.id === draft.id ? { ...d, applied: true } : d)) }
        : m
    ))
    onApplyDraft(draft, nextMessages)
    showToast('회고록에 반영했어요.', TOAST_TYPES.SUCCESS)
  }

  const handleReset = () => {
    if (isSending) return
    if (!window.confirm('이 Day의 AI 대화를 지울까요? (회고록에 반영한 내용은 그대로 남아요)')) return
    onMessagesChange([])
  }

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      send(input)
    }
  }

  const visibleMessages = messages
    .map((m, index) => ({ ...m, index }))
    .filter((m) => !m.hidden)

  return (
    <section className="mb-8 rounded-xl border-2 border-violet-200 bg-violet-50/60">
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left"
      >
        <div>
          <h2 className="text-lg font-bold text-violet-900 font-sans">🤖 이영률 AI와 회고 채우기</h2>
          <p className="text-sm text-violet-700 font-sans">
            1년치 일기·기록을 근거로 질문하고, 답하면 칸에 넣을 초안을 만들어 줘요. (답변마다 {REVIEW_INTERVIEW_TOKEN_COST}토큰)
          </p>
        </div>
        <span className="text-violet-700">{isOpen ? '▲' : '▼'}</span>
      </button>

      {isOpen && (
        <div className="border-t border-violet-200 px-4 pb-4 pt-3">
          {messages.length === 0 && !isSending ? (
            <div className="py-4 text-center">
              <button
                type="button"
                onClick={() => send(REVIEW_INTERVIEW_START_MESSAGE, { hidden: true })}
                className="rounded-lg bg-violet-500 px-5 py-2.5 text-base font-semibold text-white shadow-md hover:bg-violet-600 font-sans"
              >
                인터뷰 시작하기
              </button>
              <p className="mt-2 text-xs text-violet-700 font-sans">
                작년 회고·월별 일기·통계를 읽고 첫 질문을 드릴게요. 요약이 없는 달은 AI가 먼저 정리해 저장해요.
              </p>
            </div>
          ) : (
            <>
              <div ref={listRef} className="max-h-[28rem] space-y-3 overflow-y-auto pr-1">
                {visibleMessages.map((m) => (
                  <div key={m.index} className={m.role === 'user' ? 'flex justify-end' : 'flex justify-start'}>
                    <div className={`max-w-[85%] space-y-2 ${m.role === 'user' ? 'items-end' : ''}`}>
                      <div
                        className={`whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-[15px] leading-relaxed font-sans ${
                          m.role === 'user'
                            ? 'bg-violet-500 text-white rounded-br-sm'
                            : 'bg-white text-gray-800 border border-violet-100 rounded-bl-sm'
                        }`}
                      >
                        {m.content}
                      </div>
                      {m.role === 'assistant' && m.drafts?.length > 0 && (
                        <div className="space-y-2">
                          {m.drafts.map((draft) => {
                            const current = getByPath(reviewData[draft.section], draft.path)
                            return (
                              <div
                                key={draft.id}
                                className="rounded-lg border border-amber-200 bg-amber-50 p-3"
                              >
                                <p className="mb-1 text-xs font-semibold text-amber-800 font-sans">
                                  ✍️ 초안 · {draft.label}
                                </p>
                                <p className="whitespace-pre-wrap text-sm text-gray-800 font-sans">{draft.value}</p>
                                <div className="mt-2 flex items-center justify-between gap-2">
                                  <span className="text-xs text-gray-500 font-sans">
                                    {draft.applied
                                      ? ''
                                      : current
                                        ? '이미 적힌 내용을 바꿔요'
                                        : '빈 칸에 들어가요'}
                                  </span>
                                  <button
                                    type="button"
                                    disabled={draft.applied}
                                    onClick={() => handleApply(m.index, draft)}
                                    className="rounded-md bg-amber-500 px-3 py-1 text-xs font-semibold text-white hover:bg-amber-600 disabled:bg-green-500 font-sans"
                                  >
                                    {draft.applied ? '✓ 반영됨' : '반영'}
                                  </button>
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
                {pendingUserText && (
                  <div className="flex justify-end">
                    <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-sm bg-violet-400 px-4 py-2.5 text-[15px] text-white font-sans">
                      {pendingUserText}
                    </div>
                  </div>
                )}
                {isSending && (
                  <div className="flex items-center gap-2 text-sm text-violet-700 font-sans">
                    <div className="h-4 w-4 animate-spin rounded-full border-b-2 border-violet-500" />
                    <span>
                      {summaryProgress
                        ? `요약이 없는 달의 일기를 정리하는 중 (${summaryProgress.done}/${summaryProgress.total})... 처음 한 번만 걸려요`
                        : messages.length === 0 || !evidenceRef.current.data
                          ? '1년치 기록을 읽는 중...'
                          : '생각하는 중...'}
                    </span>
                  </div>
                )}
              </div>

              <div className="mt-3 flex gap-2">
                <textarea
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  disabled={isSending}
                  rows={2}
                  placeholder="떠오르는 대로 답해 주세요 (Enter 전송, Shift+Enter 줄바꿈)"
                  className="flex-1 resize-none rounded-lg border-2 border-violet-200 bg-white p-3 text-base focus:border-violet-400 focus:outline-none font-sans"
                />
                <button
                  type="button"
                  onClick={() => send(input)}
                  disabled={isSending || !input.trim()}
                  className="rounded-lg bg-violet-500 px-4 text-base font-semibold text-white hover:bg-violet-600 disabled:opacity-50 font-sans"
                >
                  보내기
                </button>
              </div>
              <div className="mt-2 flex justify-end">
                <button
                  type="button"
                  onClick={handleReset}
                  disabled={isSending}
                  className="text-xs text-gray-500 underline hover:text-gray-700 font-sans"
                >
                  대화 새로 시작
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  )
}
