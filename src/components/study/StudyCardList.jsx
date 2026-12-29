import { useState } from 'react'
import StudyAnswerHistory from './StudyAnswerHistory.jsx'
import { showToast, TOAST_TYPES } from '../Toast.jsx'
import {
  MAX_QUESTION_LENGTH,
  addStudyCard,
  deleteStudyCard,
  generateStudyCards,
  updateStudyCard,
} from '../../services/studyNoteService.js'

function QuestionForm({ initial = '', submitLabel, disabled, onSubmit, onCancel }) {
  const [text, setText] = useState(initial)
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        if (text.trim()) onSubmit(text)
      }}
      className="flex flex-wrap gap-2"
    >
      <input
        type="text"
        value={text}
        onChange={(event) => setText(event.target.value)}
        maxLength={MAX_QUESTION_LENGTH}
        placeholder="나중에 나에게 물어볼 질문"
        aria-label="복습 질문"
        autoFocus
        className="flex-1 min-w-[12rem] rounded-lg border border-gray-300 px-3 py-1.5 text-sm"
      />
      <button
        type="submit"
        disabled={disabled || !text.trim()}
        className="rounded-lg bg-gray-800 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-40"
      >
        {submitLabel}
      </button>
      <button type="button" onClick={onCancel} className="px-2 text-xs text-gray-500 hover:text-gray-800">
        취소
      </button>
    </form>
  )
}

/**
 * 공부 기록 하나의 복습 질문 목록 (추가·수정·쉬기·삭제 + 답의 변화)
 * @param {{
 *   log: Object,
 *   cards: Object[],
 *   preparing: boolean,              // 자동으로 질문을 만드는 중 (중복 생성 방지)
 *   onChanged: () => Promise<void>,
 * }} props
 */
export default function StudyCardList({ log, cards, preparing, onChanged }) {
  const [isBusy, setIsBusy] = useState(false)
  const [isGenerating, setIsGenerating] = useState(false)
  const [isAdding, setIsAdding] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState(null)

  /** 저장 작업 공통 처리 (중복 클릭 방지 + 실패 안내) */
  const run = async (work) => {
    setIsBusy(true)
    try {
      await work()
      await onChanged()
      setIsAdding(false)
      setEditingId(null)
      setConfirmDeleteId(null)
    } catch (error) {
      console.error('복습 질문 처리 오류:', error)
      showToast(error.message || '저장하지 못했어요.', TOAST_TYPES.ERROR)
    } finally {
      setIsBusy(false)
    }
  }

  const handleGenerate = async () => {
    setIsGenerating(true)
    await run(() => generateStudyCards(log))
    setIsGenerating(false)
  }

  const linkClass = 'text-xs text-gray-500 hover:text-gray-800 disabled:opacity-50'

  return (
    <div className="mt-4 rounded-lg border border-emerald-100 bg-emerald-50/50 px-3 py-3 space-y-3">
      <div className="flex items-center gap-3">
        <h4 className="flex-1 text-sm font-semibold text-emerald-800">🧠 복습 질문</h4>
        {cards.length === 0 && (
          <button
            type="button"
            onClick={handleGenerate}
            disabled={isBusy || preparing}
            className="rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            {isGenerating || preparing ? '만드는 중…' : '✨ AI로 만들기'}
          </button>
        )}
        <button type="button" onClick={() => setIsAdding(true)} className={linkClass}>
          + 직접 추가
        </button>
      </div>

      {cards.length === 0 && !isAdding && (
        <p className="text-xs text-gray-500">질문을 만들면 내일부터 1·3·7·16·35일 간격으로 다시 물어봐요.</p>
      )}

      {cards.map((card) => (
        <div key={card.id} className="space-y-2 border-t border-emerald-100 pt-3">
          {editingId === card.id ? (
            <QuestionForm
              initial={card.question}
              submitLabel="저장"
              disabled={isBusy}
              onSubmit={(question) => run(() => updateStudyCard(card.id, { question }))}
              onCancel={() => setEditingId(null)}
            />
          ) : (
            <p className={`break-words text-sm font-medium ${card.isPaused ? 'text-gray-400' : 'text-gray-800'}`}>
              {card.question}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs text-emerald-700">
              {card.isPaused ? '쉬는 중' : `다음 복습 ${card.dueDate}`} · 복습 {card.reviews.length}번
            </span>
            <button type="button" disabled={isBusy} onClick={() => setEditingId(card.id)} className={linkClass}>
              수정
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => run(() => updateStudyCard(card.id, { isPaused: !card.isPaused }))}
              className={linkClass}
            >
              {card.isPaused ? '다시 복습하기' : '쉬기'}
            </button>
            {confirmDeleteId === card.id ? (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => run(() => deleteStudyCard(card.id))}
                className="text-xs font-semibold text-red-500 hover:text-red-700 disabled:opacity-50"
              >
                답까지 정말 삭제
              </button>
            ) : (
              <button type="button" disabled={isBusy} onClick={() => setConfirmDeleteId(card.id)} className={linkClass}>
                삭제
              </button>
            )}
          </div>
          <StudyAnswerHistory reviews={card.reviews} />
        </div>
      ))}

      {isAdding && (
        <QuestionForm
          submitLabel="추가"
          disabled={isBusy}
          onSubmit={(question) => run(() => addStudyCard(log.id, question))}
          onCancel={() => setIsAdding(false)}
        />
      )}
    </div>
  )
}
