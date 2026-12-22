import { useCallback, useEffect, useState } from 'react'
import ViewPageTitle from '../ViewPageTitle.jsx'
import { showToast, TOAST_TYPES } from '../Toast.jsx'
import { useAuth } from '../../contexts/AuthContext.jsx'
import { listMemos, MEMO_COLORS, subscribeMemos } from '../../services/memoService.js'

/** 여러 변경이 한꺼번에 와도 한 번만 다시 불러오도록 기다리는 시간 (ms) */
const REFETCH_DELAY_MS = 400

function formatTime(iso) {
  return new Date(iso).toLocaleString('ko-KR', { dateStyle: 'medium', timeStyle: 'short' })
}

function MemoCard({ memo }) {
  const color = MEMO_COLORS[memo.color]

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(memo.content)
      showToast('메모를 복사했어요.', TOAST_TYPES.SUCCESS)
    } catch {
      showToast('복사하지 못했어요. 글을 직접 선택해 주세요.', TOAST_TYPES.ERROR)
    }
  }

  return (
    <li
      className="mb-4 break-inside-avoid overflow-hidden rounded-lg text-gray-800 shadow-sm"
      style={{ backgroundColor: color.paper }}
    >
      <div
        className="flex items-center justify-between gap-2 px-3 py-1.5 text-xs text-gray-600"
        style={{ backgroundColor: color.head }}
      >
        <time dateTime={memo.updatedAt}>{formatTime(memo.updatedAt)}</time>
        {/* 휴지통 메모는 펫이 내용을 다시 보내지 않으므로 여기서 복사해 되살린다 */}
        <button type="button" onClick={copy} className="rounded px-2 py-0.5 hover:bg-black/10">
          복사
        </button>
      </div>
      <p className="max-h-96 overflow-y-auto whitespace-pre-wrap break-words px-3 py-3 text-sm leading-relaxed">
        {memo.content.trim() || <span className="text-gray-500">(빈 메모)</span>}
      </p>
    </li>
  )
}

/**
 * 메모 (웹은 보기 전용 — 쓰기는 포실이펫에서)
 */
export default function MemoView() {
  const { user } = useAuth()
  const userId = user?.id
  const [memos, setMemos] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [searchText, setSearchText] = useState('')
  const [color, setColor] = useState(null)
  const [showTrash, setShowTrash] = useState(false)

  const load = useCallback(async () => {
    try {
      setMemos(await listMemos())
      setError(null)
    } catch (e) {
      console.error('메모 조회 실패:', e)
      setError('메모를 불러오지 못했어요.')
    } finally {
      setLoading(false)
    }
  }, [])

  // 처음 열 때, 펫에서 메모가 바뀔 때, 탭으로 돌아올 때 불러오기
  useEffect(() => {
    if (!userId) return undefined
    load()
    let timer = null
    const reload = () => {
      clearTimeout(timer)
      timer = setTimeout(load, REFETCH_DELAY_MS)
    }
    const unsubscribe = subscribeMemos(userId, reload)
    window.addEventListener('focus', reload)
    return () => {
      clearTimeout(timer)
      unsubscribe()
      window.removeEventListener('focus', reload)
    }
  }, [userId, load])

  const keyword = searchText.trim().toLowerCase()
  const filtering = Boolean(keyword || color)
  const shown = memos.filter(
    (m) =>
      Boolean(m.deletedAt) === showTrash &&
      (!color || m.color === color) &&
      (!keyword || m.content.toLowerCase().includes(keyword))
  )

  let emptyText = '아직 메모가 없어요. 포실이펫의 📝 버튼으로 첫 메모를 적어 보세요.'
  if (filtering) emptyText = '찾는 메모가 없어요.'
  else if (showTrash) emptyText = '휴지통이 비어 있어요.'

  return (
    <div className="mx-auto max-w-6xl px-4">
      <ViewPageTitle icon="🗒️" title="메모">
        <p className="text-sm text-gray-500">포실이펫에서 쓴 메모가 자동으로 모여요. 고치기와 삭제는 포실이펫에서 할 수 있어요.</p>
      </ViewPageTitle>

      <div className="mb-6 flex flex-wrap items-center gap-3">
        <input
          type="search"
          value={searchText}
          onChange={(e) => setSearchText(e.target.value)}
          placeholder="메모 검색"
          aria-label="메모 검색"
          className="min-w-[12rem] flex-1 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-800"
        />
        <div className="flex items-center gap-2" role="group" aria-label="색으로 거르기">
          {Object.entries(MEMO_COLORS).map(([id, c]) => (
            <button
              key={id}
              type="button"
              title={c.label}
              aria-label={c.label}
              aria-pressed={color === id}
              onClick={() => setColor(color === id ? null : id)}
              className={`h-6 w-6 rounded-full border border-black/20 ${color === id ? 'ring-2 ring-gray-700 ring-offset-1' : ''}`}
              style={{ backgroundColor: c.head }}
            />
          ))}
        </div>
        <button
          type="button"
          aria-pressed={showTrash}
          onClick={() => setShowTrash(!showTrash)}
          className={`rounded-lg border px-3 py-2 text-sm ${showTrash ? 'border-gray-700 bg-gray-700 text-white' : 'border-gray-300 bg-white text-gray-600'}`}
        >
          🗑️ 휴지통
        </button>
      </div>

      {error && (
        <p className="mb-4 text-sm text-red-600" role="alert">
          {error}{' '}
          <button type="button" onClick={load} className="underline">
            다시 시도
          </button>
        </p>
      )}
      {loading ? (
        <p className="py-16 text-center text-sm text-gray-500">불러오는 중...</p>
      ) : shown.length === 0 ? (
        !error && <p className="py-16 text-center text-sm text-gray-500">{emptyText}</p>
      ) : (
        <ul className="columns-1 gap-4 sm:columns-2 lg:columns-3">
          {shown.map((memo) => (
            <MemoCard key={memo.id} memo={memo} />
          ))}
        </ul>
      )}
    </div>
  )
}
