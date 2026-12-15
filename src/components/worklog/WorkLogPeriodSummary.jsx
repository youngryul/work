import WorkLogAiResult from './WorkLogAiResult.jsx'

const PERIOD_NAME = { weekly: '주간 요약', monthly: '월간 요약' }

/**
 * 주·월 헤더 아래에 펼쳐지는 요약 패널
 * @param {{
 *   periodType: 'weekly'|'monthly',
 *   periodLabel: string,
 *   digest: Object | null,
 *   logCount: number,          // 지금 그 기간의 기록 수 (요약 뒤 기록이 늘었는지 비교)
 *   generating: boolean,
 *   onGenerate: () => void,
 *   onClose: () => void,
 * }} props
 */
export default function WorkLogPeriodSummary({ periodType, periodLabel, digest, logCount, generating, onGenerate, onClose }) {
  const stale = digest && digest.logCount !== logCount

  return (
    <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <div>
          <p className="text-sm font-semibold text-indigo-900">
            📊 {periodLabel} {PERIOD_NAME[periodType]}
          </p>
          {stale && <p className="text-[11px] text-amber-600">요약한 뒤 기록이 바뀌었어요. 다시 요약해 보세요.</p>}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onGenerate}
            disabled={generating}
            className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-medium hover:bg-indigo-700 disabled:opacity-50"
          >
            {generating ? '요약 중…' : digest ? '다시 요약' : `AI로 ${PERIOD_NAME[periodType]}`}
          </button>
          <button type="button" onClick={onClose} className="text-xs text-gray-400 hover:text-gray-700">
            접기
          </button>
        </div>
      </div>
      {digest ? (
        <WorkLogAiResult key={digest.updatedAt} result={digest} sourceLabel={`${periodLabel} ${PERIOD_NAME[periodType]}`} />
      ) : (
        <p className="text-sm text-gray-500 py-2">
          {generating
            ? '기록을 모아 요약하는 중이에요…'
            : `이 기간 기록 ${logCount}건을 모아 요약, 점검, 더 공부해 볼 것과 생각해 볼 방향을 정리해 드려요.`}
        </p>
      )}
    </div>
  )
}
