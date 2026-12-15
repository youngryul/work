import { useState } from 'react'
import MarkdownViewer from '../MarkdownViewer.jsx'
import { SUGGESTION_TYPES, addSuggestionToBacklog } from '../../services/workLogService.js'
import { showToast, TOAST_TYPES } from '../Toast.jsx'

const PERIOD_TITLE = { daily: '오늘의 정리', weekly: '이번 주 정리', monthly: '이번 달 정리' }

/**
 * 기간 AI 정리 카드 — 요약 / 점검 / 공부·생각할 방향성
 * @param {{
 *   periodType: 'daily'|'weekly'|'monthly',
 *   periodLabel: string,
 *   digest: Object | null,
 *   logCount: number,            // 지금 기간의 기록 수 (정리 이후 새 기록이 생겼는지 비교)
 *   generating: boolean,
 *   onGenerate: () => void,
 * }} props
 */
export default function WorkLogDigestCard({ periodType, periodLabel, digest, logCount, generating, onGenerate }) {
  const [tab, setTab] = useState('summary')
  // 백로그로 보낸 제안 (같은 화면에서 두 번 보내지 않도록)
  const [sentTitles, setSentTitles] = useState(() => new Set())

  const stale = digest && digest.logCount !== logCount

  const handleSend = async (suggestion) => {
    try {
      await addSuggestionToBacklog(suggestion, periodLabel)
      setSentTitles((prev) => new Set(prev).add(suggestion.title))
      showToast('백로그에 추가했어요.', TOAST_TYPES.SUCCESS)
    } catch (e) {
      showToast(e.message || '백로그 추가에 실패했어요.', TOAST_TYPES.ERROR)
    }
  }

  return (
    <section className="bg-white rounded-xl border border-gray-200 shadow-sm">
      <header className="flex items-center justify-between gap-2 px-5 pt-4 pb-3 border-b border-gray-100">
        <div>
          <h2 className="text-lg font-bold text-gray-800">✨ {PERIOD_TITLE[periodType]}</h2>
          {stale && <p className="text-xs text-amber-600 mt-0.5">정리한 뒤 기록이 바뀌었어요. 다시 정리해 보세요.</p>}
        </div>
        <button
          type="button"
          onClick={onGenerate}
          disabled={generating}
          className="px-4 py-2 rounded-lg bg-gray-800 text-white text-sm font-medium hover:bg-gray-900 disabled:opacity-50 whitespace-nowrap"
        >
          {generating ? '정리 중…' : digest ? '다시 정리' : 'AI로 정리하기'}
        </button>
      </header>

      {!digest ? (
        <p className="px-5 py-8 text-sm text-gray-500 text-center leading-relaxed">
          {logCount > 0
            ? '기록을 읽고 요약, 점검, 더 공부해 볼 것과 생각해 볼 방향을 정리해 드려요.'
            : periodType === 'daily'
              ? '아직 기록이 없어요. Claude에게 "오늘 업무 포실이에 정리해줘"라고 하거나 직접 기록을 추가해 보세요.'
              : '이 기간에는 기록이 없어요.'}
        </p>
      ) : (
        <div className="px-5 py-4">
          <div className="flex gap-1 mb-4">
            {[
              ['summary', '요약'],
              ['review', '점검'],
              ['suggestions', `방향성 ${digest.suggestions.length}`],
            ].map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`px-3 py-1.5 rounded-full text-sm transition-colors ${
                  tab === key ? 'bg-gray-800 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {tab === 'summary' && <MarkdownViewer content={digest.summary || '요약이 비어 있어요.'} />}
          {tab === 'review' && <MarkdownViewer content={digest.review || '점검 내용이 비어 있어요.'} />}
          {tab === 'suggestions' && (
            <div className="space-y-5">
              {Object.entries(SUGGESTION_TYPES).map(([type, info]) => {
                const items = digest.suggestions.filter((s) => s.type === type)
                if (items.length === 0) return null
                return (
                  <div key={type}>
                    <h3 className="text-sm font-semibold text-gray-700 mb-2">
                      {info.icon} {info.label}
                    </h3>
                    <ul className="space-y-2">
                      {items.map((s) => {
                        const sent = sentTitles.has(s.title)
                        return (
                          <li key={s.title} className="rounded-lg border border-gray-100 bg-gray-50 px-3 py-2.5">
                            <div className="flex items-start gap-2">
                              <p className="flex-1 text-sm font-medium text-gray-800">{s.title}</p>
                              <button
                                type="button"
                                onClick={() => handleSend(s)}
                                disabled={sent}
                                className="shrink-0 text-xs px-2 py-1 rounded-md border border-gray-300 text-gray-600 hover:bg-white disabled:opacity-50"
                              >
                                {sent ? '추가됨' : '+ 백로그'}
                              </button>
                            </div>
                            {s.reason && <p className="mt-1 text-xs text-gray-500 leading-relaxed">{s.reason}</p>}
                          </li>
                        )
                      })}
                    </ul>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}
    </section>
  )
}
