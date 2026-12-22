import { useMemo, useState } from 'react'
import PosiliAvatar from './PosiliAvatar.jsx'
import WeeklyFocusCard from '../today/WeeklyFocusCard.jsx'
import { usePosiliLoadout } from '../../hooks/usePosiliLoadout.js'
import { useAiTokenInfo } from '../../hooks/useAiTokenInfo.js'
import {
  POSILI_MATE_CHARACTER_IMAGE,
  POSILI_MATE_TYPES,
  POSILI_MATE_WEEKDAY_LABELS,
} from '../../constants/posiliMate.js'
import {
  buildDailyLines,
  buildWeeklyRuleReview,
  formatMateDateLabel,
  requestWeeklyAiCoaching,
} from '../../services/posiliMateService.js'
import { formatStudyDuration } from '../../services/studyTimeService.js'

/** 말풍선 톤별 색 */
const TONE_STYLES = {
  praise: 'bg-emerald-50 border-emerald-100 text-emerald-900',
  nag: 'bg-amber-50 border-amber-100 text-amber-900',
  info: 'bg-sky-50 border-sky-100 text-sky-900',
}

/** 순서대로 하나씩 나타나는 효과 */
function staggerStyle(index) {
  return { animationDelay: `${index * 120}ms`, animationFillMode: 'both' }
}

/**
 * 포실이 말풍선
 * @param {{ tone: 'praise' | 'nag' | 'info', text: string, index: number }} props
 */
function SpeechBubble({ tone, text, index }) {
  return (
    <div
      className={`animate-fade-in rounded-2xl rounded-tl-sm border px-3.5 py-2.5 text-left text-sm leading-relaxed font-sans ${TONE_STYLES[tone] || TONE_STYLES.info}`}
      style={staggerStyle(index)}
    >
      {text}
    </div>
  )
}

/**
 * 숫자 요약 칸
 * @param {{ label: string, value: string, sub?: string }} props
 */
function StatCell({ label, value, sub }) {
  return (
    <div className="rounded-2xl border border-gray-100 bg-gray-50 px-2 py-3">
      <p className="text-[11px] text-gray-500 font-sans">{label}</p>
      <p className="text-base font-bold text-gray-800 font-sans">{value}</p>
      {sub && <p className="text-[10px] text-gray-400 font-sans">{sub}</p>}
    </div>
  )
}

/**
 * 주간 리뷰 섹션 (칭찬 / 개선점 / 제안)
 * @param {{ title: string, emoji: string, items: string[], tone: 'praise' | 'nag' | 'info', startIndex: number }} props
 */
function ReviewSection({ title, emoji, items, tone, startIndex }) {
  if (!items?.length) return null
  return (
    <section className="text-left">
      <h3 className="mb-1.5 text-xs font-bold text-gray-500 font-sans">
        {emoji} {title}
      </h3>
      <div className="space-y-1.5">
        {items.map((text, i) => (
          <SpeechBubble key={`${title}-${i}`} tone={tone} text={text} index={startIndex + i} />
        ))}
      </div>
    </section>
  )
}

/** 요일별 완료 막대 (월~일 순) */
function WeekdayBars({ counts }) {
  const order = [1, 2, 3, 4, 5, 6, 0]
  const max = Math.max(1, ...counts)
  return (
    <div className="flex h-16 items-end justify-between gap-1.5 px-1">
      {order.map((day) => (
        <div key={day} className="flex flex-1 flex-col items-center gap-1">
          <div className="flex w-full flex-1 items-end">
            <div
              className={`w-full rounded-t-md ${counts[day] ? 'bg-sky-300' : 'bg-gray-100'}`}
              style={{ height: `${Math.max(8, (counts[day] / max) * 100)}%` }}
              title={`${POSILI_MATE_WEEKDAY_LABELS[day]} ${counts[day]}개`}
            />
          </div>
          <span className="text-[10px] text-gray-400 font-sans">{POSILI_MATE_WEEKDAY_LABELS[day].slice(0, 1)}</span>
        </div>
      ))}
    </div>
  )
}

/**
 * 포실이 메이트 팝업 — 매일 브리핑(전날 요약 + 잔소리) / 월요일 주간 리뷰
 * @param {Object} props
 * @param {import('../../services/posiliMateService.js').PosiliMateReport | null} props.report
 * @param {boolean} props.isOpen
 * @param {(report: Object) => void} props.onClose - 닫을 때 (최신 리포트 전달: AI 코칭 결과 포함)
 * @param {(viewId: string) => void} props.onNavigate - 오늘/백로그 화면으로 이동
 */
export default function PosiliMateModal({ report, isOpen, onClose, onNavigate }) {
  const { loadout } = usePosiliLoadout()
  const { balance: tokenBalance, backlogAssistantCost } = useAiTokenInfo()
  const [aiComment, setAiComment] = useState(report?.aiComment || null)
  const [aiLoading, setAiLoading] = useState(false)
  const [aiError, setAiError] = useState('')

  const isWeekly = report?.type === POSILI_MATE_TYPES.WEEKLY
  const stats = report?.stats

  const dailyLines = useMemo(() => (stats && !isWeekly ? buildDailyLines(stats) : []), [stats, isWeekly])
  const ruleReview = useMemo(() => (stats && isWeekly ? buildWeeklyRuleReview(stats) : null), [stats, isWeekly])

  if (!isOpen || !report || !stats) return null

  const review = isWeekly ? aiComment || ruleReview : null
  const hasEnoughTokens = (tokenBalance ?? 0) >= (backlogAssistantCost ?? 1)

  const close = () => onClose?.({ ...report, aiComment })
  const goTo = (viewId) => {
    close()
    onNavigate?.(viewId)
  }

  const handleAiCoaching = async () => {
    setAiLoading(true)
    setAiError('')
    try {
      const { aiComment: next } = await requestWeeklyAiCoaching({ ...report, aiComment })
      setAiComment(next)
    } catch (error) {
      setAiError(error.message || '포실이 코칭을 받지 못했어요.')
    } finally {
      setAiLoading(false)
    }
  }

  const completedDiff = isWeekly ? stats.completed - stats.prevCompleted : 0

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4" onClick={close}>
      <div
        className="relative flex max-h-[90vh] w-full max-w-md flex-col rounded-3xl bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={isWeekly ? '포실이 주간 리뷰' : '포실이 오늘의 브리핑'}
      >
        <button
          onClick={close}
          className="absolute right-3 top-3 z-10 text-2xl leading-none text-gray-300 hover:text-gray-500"
          aria-label="닫기"
        >
          ×
        </button>

        {/* 머리: 포실이 + 제목 */}
        <div className="flex items-center gap-3 px-5 pt-5 pb-3">
          <PosiliAvatar
            characterImageUrl={POSILI_MATE_CHARACTER_IMAGE}
            loadout={loadout}
            sizeClassName="w-20 h-20 shrink-0"
            characterMotionClassName="weight-posily-bounce"
          />
          <div className="min-w-0 text-left">
            <p className="text-xs font-semibold text-sky-500 font-sans">
              {isWeekly ? '포실이 주간 리뷰' : '포실이 오늘의 브리핑'}
            </p>
            <h2 className="text-lg font-bold text-gray-800 font-sans">
              {isWeekly
                ? `${formatMateDateLabel(stats.weekStartKey)} ~ ${formatMateDateLabel(stats.weekEndKey)}`
                : `${formatMateDateLabel(stats.yesterdayKey)} 돌아보기`}
            </h2>
            {isWeekly && review?.headline && (
              <p className="mt-0.5 text-sm text-gray-600 font-sans">{review.headline}</p>
            )}
          </div>
        </div>

        {/* 본문 (길면 스크롤) */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 pb-4">
          {!isWeekly && (
            <>
              <div className="grid grid-cols-3 gap-2 text-center">
                <StatCell label="어제 완료" value={`${stats.yesterdayCompleted}개`} sub={`그저께 ${stats.dayBeforeCompleted}개`} />
                <StatCell label="오늘 남은 일" value={`${stats.todayPending}개`} sub={`전체 ${stats.todayTotal}개`} />
                <StatCell label="백로그" value={`${stats.backlogTotal}개`} sub={`2주+ ${stats.staleCount}개`} />
              </div>

              {stats.yesterdayTitles?.length > 0 && (
                <div className="rounded-2xl border border-gray-100 px-3.5 py-2.5 text-left">
                  <p className="mb-1 text-xs font-bold text-gray-500 font-sans">✅ 어제 끝낸 일</p>
                  <ul className="space-y-0.5 text-sm text-gray-700 font-sans">
                    {stats.yesterdayTitles.map((title, i) => (
                      <li key={`${title}-${i}`} className="truncate">· {title}</li>
                    ))}
                    {stats.yesterdayCompleted > stats.yesterdayTitles.length && (
                      <li className="text-xs text-gray-400">외 {stats.yesterdayCompleted - stats.yesterdayTitles.length}개</li>
                    )}
                  </ul>
                </div>
              )}

              <div className="space-y-1.5">
                {dailyLines.map((line, i) => (
                  <SpeechBubble key={i} tone={line.tone} text={line.text} index={i} />
                ))}
              </div>
            </>
          )}

          {isWeekly && review && (
            <>
              <div className="grid grid-cols-3 gap-2 text-center">
                <StatCell
                  label="완료"
                  value={`${stats.completed}개`}
                  sub={completedDiff === 0 ? '지지난주와 같음' : `지지난주 대비 ${completedDiff > 0 ? '+' : ''}${completedDiff}`}
                />
                <StatCell label="완료한 날" value={`${stats.activeDays}일`} sub="7일 중" />
                <StatCell label="집중 시간" value={formatStudyDuration(stats.studySeconds)} sub={`새 할 일 ${stats.created}개`} />
              </div>

              <div className="rounded-2xl border border-gray-100 px-3 pt-3 pb-2">
                <WeekdayBars counts={stats.weekdayCounts} />
                {stats.topCategories?.length > 0 && (
                  <p className="mt-2 truncate text-left text-[11px] text-gray-500 font-sans">
                    많이 한 카테고리: {stats.topCategories.map((c) => `${c.category} ${c.count}`).join(' · ')}
                  </p>
                )}
              </div>

              <ReviewSection title="칭찬해" emoji="👏" items={review.praises} tone="praise" startIndex={0} />
              <ReviewSection title="이건 좀 아쉬워" emoji="🧐" items={review.improvements} tone="nag" startIndex={3} />
              <ReviewSection title="이번 주엔 이렇게 해보자" emoji="🗓️" items={review.suggestions} tone="info" startIndex={6} />
              {review.closing && <p className="text-center text-sm text-gray-600 font-sans">{review.closing}</p>}

              {/* 리뷰를 보고 바로 이번 주 행동 하나 고르기 */}
              <WeeklyFocusCard />

              {/* AI 코칭: 자동으로 토큰을 쓰지 않도록 버튼을 눌렀을 때만 */}
              {!aiComment && (
                <div className="rounded-2xl border border-dashed border-sky-200 bg-sky-50/60 px-3.5 py-3 text-center">
                  <p className="text-xs text-gray-600 font-sans">
                    포실이가 지난주 할 일 목록까지 꼼꼼히 보고 맞춤 코칭을 해줄 수 있어요.
                  </p>
                  <button
                    onClick={handleAiCoaching}
                    disabled={aiLoading || !hasEnoughTokens}
                    className="mt-2 rounded-xl bg-sky-500 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-sky-600 disabled:cursor-not-allowed disabled:bg-gray-300 font-sans"
                  >
                    {aiLoading ? '포실이가 기록 읽는 중…' : '🐾 포실이 맞춤 코칭 받기'}
                  </button>
                  <p className="mt-1 text-[11px] text-gray-400 font-sans">
                    AI 토큰 {backlogAssistantCost}개 · 보유 {tokenBalance ?? '-'}개
                  </p>
                  {aiError && <p className="mt-1 text-xs text-red-500 font-sans">{aiError}</p>}
                </div>
              )}
              {aiComment && (
                <p className="text-center text-[11px] text-sky-500 font-sans">✨ 포실이 맞춤 코칭으로 작성된 리뷰예요</p>
              )}
            </>
          )}
        </div>

        {/* 하단 행동 버튼 */}
        <div className="flex gap-2 border-t border-gray-100 px-5 py-3">
          <button
            onClick={() => goTo('backlog')}
            className="flex-1 rounded-xl border border-gray-200 py-2.5 text-sm font-semibold text-gray-600 transition-colors hover:bg-gray-50 font-sans"
          >
            📋 백로그 보기
          </button>
          <button
            onClick={() => goTo('today')}
            className="flex-1 rounded-xl bg-sky-400 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-500 font-sans"
          >
            {isWeekly ? '이번 주 시작하기' : '오늘 할 일 하러 가기'}
          </button>
        </div>
      </div>
    </div>
  )
}
