import { useState } from 'react'
import MarkdownViewer from '../MarkdownViewer.jsx'
import { SUGGESTION_TYPES, addSuggestionToBacklog } from '../../services/workLogService.js'
import { showToast, TOAST_TYPES } from '../Toast.jsx'

/**
 * AI 정리 결과 — 요약 / 점검 / 방향성(제안 → 백로그 보내기)
 * 기록별 정리와 주간·월간 요약에서 함께 쓴다.
 * @param {{
 *   result: { summary: string, review: string, suggestions: Array<{ type: string, title: string, reason: string }> },
 *   sourceLabel: string,     // 백로그 메모에 남길 출처 (예: '12월 15일 VOC 재현 AI 설계 정리')
 * }} props
 */
export default function WorkLogAiResult({ result, sourceLabel }) {
  const [tab, setTab] = useState('summary')
  // 백로그로 보낸 제안 (같은 화면에서 두 번 보내지 않도록)
  const [sentTitles, setSentTitles] = useState(() => new Set())

  const handleSend = async (suggestion) => {
    try {
      await addSuggestionToBacklog(suggestion, sourceLabel)
      setSentTitles((prev) => new Set(prev).add(suggestion.title))
      showToast('백로그에 추가했어요.', TOAST_TYPES.SUCCESS)
    } catch (e) {
      showToast(e.message || '백로그 추가에 실패했어요.', TOAST_TYPES.ERROR)
    }
  }

  return (
    <div>
      <div className="flex gap-1 mb-3">
        {[
          ['summary', '요약'],
          ['review', '점검'],
          ['suggestions', `방향성 ${result.suggestions.length}`],
        ].map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`px-3 py-1 rounded-full text-xs transition-colors ${
              tab === key ? 'bg-gray-800 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'summary' && <MarkdownViewer content={result.summary || '요약이 비어 있어요.'} />}
      {tab === 'review' && <MarkdownViewer content={result.review || '점검 내용이 비어 있어요.'} />}
      {tab === 'suggestions' && (
        <div className="space-y-4">
          {Object.entries(SUGGESTION_TYPES).map(([type, info]) => {
            const items = result.suggestions.filter((s) => s.type === type)
            if (items.length === 0) return null
            return (
              <div key={type}>
                <h4 className="text-sm font-semibold text-gray-700 mb-2">
                  {info.icon} {info.label}
                </h4>
                <ul className="space-y-2">
                  {items.map((s) => {
                    const sent = sentTitles.has(s.title)
                    return (
                      <li key={s.title} className="rounded-lg border border-gray-100 bg-white px-3 py-2.5">
                        <div className="flex items-start gap-2">
                          <p className="flex-1 text-sm font-medium text-gray-800">{s.title}</p>
                          <button
                            type="button"
                            onClick={() => handleSend(s)}
                            disabled={sent}
                            className="shrink-0 text-xs px-2 py-1 rounded-md border border-gray-300 text-gray-600 hover:bg-gray-50 disabled:opacity-50"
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
  )
}
