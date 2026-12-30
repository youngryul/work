/**
 * 백로그 검색창과 카테고리 칩
 * @param {Object} props
 * @param {string} props.searchText - 검색어
 * @param {(text: string) => void} props.onSearchChange
 * @param {Array<{ name: string, emoji: string, count: number }>} props.chips - 카테고리 칩 (개수는 검색 결과 기준)
 * @param {number} props.totalCount - '전체' 칩에 표시할 개수
 * @param {string | null} props.selectedCategory - 고른 카테고리 (null 이면 전체)
 * @param {(category: string | null) => void} props.onCategoryChange
 */
export default function BacklogFilterBar({
  searchText,
  onSearchChange,
  chips,
  totalCount,
  selectedCategory,
  onCategoryChange,
}) {
  const chipClass = (isSelected) =>
    `flex-shrink-0 whitespace-nowrap rounded-full border-2 px-4 py-2 text-base font-sans transition-colors ${
      isSelected
        ? 'border-green-600 bg-green-600 text-white'
        : 'border-green-200 bg-white text-gray-700 hover:bg-green-50'
    }`

  return (
    <div className="mb-6 space-y-3">
      <input
        type="search"
        value={searchText}
        onChange={(e) => onSearchChange(e.target.value)}
        placeholder="할 일·메모 검색"
        aria-label="할 일·메모 검색"
        className="w-full rounded-lg border-2 border-green-200 bg-white px-4 py-3 text-base font-sans shadow-sm focus:border-green-400 focus:outline-none"
      />
      {/* 휴대폰에서는 한 줄로 두고 옆으로 넘긴다 */}
      <div
        className="flex gap-2 overflow-x-auto pb-1 md:flex-wrap md:overflow-visible"
        role="group"
        aria-label="카테고리로 거르기"
      >
        <button
          type="button"
          aria-pressed={selectedCategory === null}
          onClick={() => onCategoryChange(null)}
          className={chipClass(selectedCategory === null)}
        >
          전체 {totalCount}
        </button>
        {chips.map((chip) => (
          <button
            key={chip.name}
            type="button"
            aria-pressed={selectedCategory === chip.name}
            onClick={() => onCategoryChange(selectedCategory === chip.name ? null : chip.name)}
            className={chipClass(selectedCategory === chip.name)}
          >
            {chip.emoji} {chip.name} {chip.count}
          </button>
        ))}
      </div>
    </div>
  )
}
