import { useCallback, useEffect, useMemo, useState } from 'react'
import ViewPageTitle from '../ViewPageTitle.jsx'
import WorkLogCard from '../worklog/WorkLogCard.jsx'
import WorkLogEntryModal from '../worklog/WorkLogEntryModal.jsx'
import StudyCardList from './StudyCardList.jsx'
import StudyReviewCard from './StudyReviewCard.jsx'
import { showToast, TOAST_TYPES } from '../Toast.jsx'
import {
  createWorkLog,
  deleteWorkLog,
  generateEntryReview,
  listWorkLogs,
  updateWorkLog,
} from '../../services/workLogService.js'
import { listStudyCardsByLog, prepareRecentStudyCards } from '../../services/studyNoteService.js'
import { getLocalDateString } from '../../utils/localDate.js'

const NO_CARDS = []

/** 카드 제목 아래에 보일 복습 상태 */
function getReviewStatus(cards) {
  if (cards.length === 0) return '복습 질문 없음'
  const dueDates = cards.filter((c) => !c.isPaused).map((c) => c.dueDate)
  if (dueDates.length === 0) return `복습 질문 ${cards.length}개 · 쉬는 중`
  return `복습 질문 ${cards.length}개 · 다음 ${dueDates.sort()[0]}`
}

/**
 * 공부 노트 — 공부 기록을 모아 보고, 질문에 답하며 복습한다
 * 기록 원본은 업무일지와 같은 work_logs (kind = 'study')
 */
export default function StudyNotesView() {
  const [logs, setLogs] = useState([])
  const [cardsByLog, setCardsByLog] = useState(() => new Map())
  const [loading, setLoading] = useState(true)
  const [preparing, setPreparing] = useState(false)
  const [generatingLogIds, setGeneratingLogIds] = useState(() => new Set())
  // 모달: null(닫힘) | { log: 기록 | null }
  const [modal, setModal] = useState(null)

  const loadCards = useCallback(async () => {
    setCardsByLog(await listStudyCardsByLog())
  }, [])

  const load = useCallback(async () => {
    try {
      setLogs(await listWorkLogs('study'))
      await loadCards()
    } catch (e) {
      console.error('공부 노트 조회 실패:', e)
      showToast('공부 노트를 불러오지 못했어요. supabase-study-reviews.sql 을 실행했는지 확인해 주세요.', TOAST_TYPES.ERROR)
    } finally {
      setLoading(false)
    }
  }, [loadCards])

  /** 새 기록의 복습 질문을 뒤에서 만든다 (실패해도 기록은 그대로 두고 버튼으로 다시 만들 수 있다) */
  const prepare = useCallback(async () => {
    setPreparing(true)
    try {
      if ((await prepareRecentStudyCards()) > 0) await loadCards()
    } catch (e) {
      console.warn('복습 질문 자동 생성 실패:', e.message)
    } finally {
      setPreparing(false)
    }
  }, [loadCards])

  useEffect(() => {
    load()
    prepare()
  }, [load, prepare])

  const projectOptions = useMemo(
    () => [...new Set(logs.map((l) => l.project).filter(Boolean))].sort((a, b) => a.localeCompare(b)),
    [logs],
  )

  const handleEntryReview = async (log) => {
    setGeneratingLogIds((prev) => new Set(prev).add(log.id))
    try {
      const updated = await generateEntryReview(log, logs)
      setLogs((prev) => prev.map((l) => (l.id === updated.id ? updated : l)))
    } catch (e) {
      showToast(e.message || 'AI 정리에 실패했어요.', TOAST_TYPES.ERROR)
    } finally {
      setGeneratingLogIds((prev) => {
        const next = new Set(prev)
        next.delete(log.id)
        return next
      })
    }
  }

  const handleSave = async (input) => {
    try {
      if (modal?.log) await updateWorkLog(modal.log.id, input)
      else await createWorkLog(input)
      await load()
      setModal(null)
      if (input.kind === 'work') showToast('업무일지에 저장했어요.', TOAST_TYPES.SUCCESS)
      else prepare()
    } catch (e) {
      showToast(e.message || '저장에 실패했어요.', TOAST_TYPES.ERROR)
    }
  }

  const handleDelete = async () => {
    try {
      await deleteWorkLog(modal.log.id)
      setLogs((prev) => prev.filter((l) => l.id !== modal.log.id))
      setModal(null)
    } catch (e) {
      showToast(e.message || '삭제에 실패했어요.', TOAST_TYPES.ERROR)
    }
  }

  return (
    <div className="max-w-4xl mx-auto">
      <ViewPageTitle icon="🧠" title="공부 노트">
        <p className="text-gray-500 text-sm">공부한 것을 질문으로 다시 떠올리고, 생각이 어떻게 달라지는지 봐요.</p>
      </ViewPageTitle>

      <StudyReviewCard showEmpty onReviewed={() => loadCards().catch(() => {})} className="mb-6" />

      <div className="mb-4 flex items-center gap-3 rounded-xl bg-white/85 backdrop-blur-md px-4 py-2">
        <h2 className="text-lg font-bold text-gray-800">공부 기록</h2>
        <span className="text-sm text-gray-400">{logs.length}건</span>
        {preparing && <span className="text-xs text-emerald-700">복습 질문을 확인하는 중…</span>}
        <div className="flex-1" />
        <button
          type="button"
          onClick={() => setModal({ log: null })}
          className="px-4 py-2 rounded-lg bg-gray-800 text-white text-sm font-medium hover:bg-gray-900"
        >
          + 기록 추가
        </button>
      </div>

      {loading ? (
        <p className="text-sm text-gray-500 py-10 text-center rounded-2xl bg-white/85 backdrop-blur-md">불러오는 중…</p>
      ) : logs.length === 0 ? (
        <p className="text-sm text-gray-500 py-12 px-6 text-center bg-white rounded-xl border border-dashed border-gray-200 leading-relaxed">
          아직 공부 기록이 없어요. Claude에게 "오늘 공부한 거 포실이에 기록해줘"라고 하거나 직접 추가해 보세요.
        </p>
      ) : (
        <div className="space-y-2">
          {logs.map((log) => {
            const cards = cardsByLog.get(log.id) ?? NO_CARDS
            return (
              <WorkLogCard
                key={log.id}
                log={log}
                showDate
                statusText={getReviewStatus(cards)}
                generating={generatingLogIds.has(log.id)}
                onGenerate={() => handleEntryReview(log)}
                onEdit={() => setModal({ log })}
              >
                <StudyCardList log={log} cards={cards} preparing={preparing} onChanged={loadCards} />
              </WorkLogCard>
            )
          })}
        </div>
      )}

      {modal && (
        <WorkLogEntryModal
          initial={modal.log}
          defaultDate={getLocalDateString()}
          defaultKind="study"
          deleteNotice="복습 질문과 그동안 쓴 답도 함께 지워져요."
          projectOptions={projectOptions}
          onSave={handleSave}
          onDelete={modal.log ? handleDelete : undefined}
          onClose={() => setModal(null)}
        />
      )}
    </div>
  )
}
