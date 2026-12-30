import { useState, useEffect, useRef } from 'react'
import { getBacklogTasks, createTask, moveToToday } from '../services/taskService.js'
import { getTimeSlotInfo } from '../constants/timeSlots.js'
import { getCategories, getDefaultCategory } from '../services/categoryService.js'
import {
  FALLBACK_CATEGORY_EMOJI,
  filterBacklogTasks,
  getMemoSnippet,
  groupTasksByCategory,
  normalizeKeyword,
} from '../utils/backlogFilter.js'
import TaskItem from './TaskItem.jsx'
import CategorySelector from './CategorySelector.jsx'
import CategoryManager from './CategoryManager.jsx'
import { MENU_ICON_PATHS } from '../constants/navigationMenu.js'
import { showToast, TOAST_TYPES } from './Toast.jsx'
import ViewPageTitle from './ViewPageTitle.jsx'
import BacklogAssistantChat from './backlog/BacklogAssistantChat.jsx'
import BacklogFilterBar from './backlog/BacklogFilterBar.jsx'
import BacklogHealthCheckModal from './backlog/BacklogHealthCheckModal.jsx'

/**
 * 백로그 화면 컴포넌트
 * @param {{ shouldFocusInput?: boolean, onInputFocused?: () => void }} props - iOS 잠금화면 추가 버튼으로 열면 입력칸에 커서를 둔다
 */
export default function BacklogView({ shouldFocusInput = false, onInputFocused }) {
  const [tasks, setTasks] = useState([])
  const [newTaskTitle, setNewTaskTitle] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('회사') // 기본값 먼저 설정
  const [isLoading, setIsLoading] = useState(true)
  const [defaultCategory, setDefaultCategory] = useState('회사') // 기본값 먼저 설정
  const [categories, setCategories] = useState([])
  const [searchText, setSearchText] = useState('')
  /** 카테고리 필터 (null 이면 전체). 할 일이 사라진 것처럼 보이지 않게 저장하지 않는다 */
  const [categoryFilter, setCategoryFilter] = useState(null)
  /** 거르는 중에 고치거나 추가한 할 일 ID (필터를 바꿀 때까지 목록에 유지) */
  const [keptTaskIds, setKeptTaskIds] = useState(() => new Set())
  /** 완료 애니메이션 중인 할 일 ID (목록에 유지) */
  const [completingTaskIds, setCompletingTaskIds] = useState(() => new Set())
  /** 백로그 점검 모달 열림 여부 (점검은 모달 안 버튼을 눌러야만 실행) */
  const [isHealthCheckOpen, setIsHealthCheckOpen] = useState(false)
  /** 상단 고정 헤더(공지 배너/모바일 헤더) 높이 — 입력 폼을 그 바로 아래에 고정하기 위함 */
  const [stickyHeaderOffset, setStickyHeaderOffset] = useState(0)
  /** 맨 위로 버튼 표시 여부 */
  const [showScrollTop, setShowScrollTop] = useState(false)

  /**
   * App 의 sticky 헤더 높이 추적 (공지 유무·화면 크기에 따라 달라짐)
   * 헤더들은 모두 top-0 에 겹쳐 붙으므로 합이 아닌 최댓값을 사용
   */
  useEffect(() => {
    const headers = Array.from(document.querySelectorAll('[data-sticky-header]'))
    const measure = () => {
      const maxHeight = headers.reduce(
        (max, el) => Math.max(max, el.getBoundingClientRect().height),
        0,
      )
      setStickyHeaderOffset(maxHeight)
    }
    measure()
    const observer = new ResizeObserver(measure)
    headers.forEach((el) => observer.observe(el))
    return () => observer.disconnect()
  }, [])

  /**
   * 일정 이상 스크롤하면 맨 위로 버튼 표시
   */
  useEffect(() => {
    const handleScroll = () => setShowScrollTop(window.scrollY > 400)
    handleScroll()
    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  /**
   * 기본 카테고리 로드 (비동기로 처리하여 UI 블로킹 방지)
   */
  useEffect(() => {
    const loadDefaultCategory = async () => {
      try {
        const defaultCat = await getDefaultCategory()
        setSelectedCategory(defaultCat)
        setDefaultCategory(defaultCat)
      } catch (error) {
        console.error('기본 카테고리 로드 오류:', error)
        // 오류 발생 시 기본값 유지
      }
    }
    loadDefaultCategory()
    
    const loadCategories = async () => {
      try {
        setCategories(await getCategories())
      } catch (error) {
        console.error('카테고리 로드 오류:', error)
      }
    }
    loadCategories()

    // 카테고리 변경 이벤트 리스너
    const handleCategoryChange = () => {
      loadDefaultCategory()
      loadCategories()
    }
    window.addEventListener('categoryChanged', handleCategoryChange)
    return () => {
      window.removeEventListener('categoryChanged', handleCategoryChange)
    }
  }, [])

  /**
   * 백로그 목록 로드
   */
  const loadTasks = async () => {
    setIsLoading(true)
    try {
      const backlogTasks = await getBacklogTasks()
      setTasks(backlogTasks)
    } catch (error) {
      console.error('백로그 로드 오류:', error)
    } finally {
      setIsLoading(false)
    }
  }

  /**
   * 카테고리 변경 시 목록 새로고침
   */
  const handleCategoryChange = () => {
    loadTasks()
  }

  useEffect(() => {
    loadTasks()
  }, [])

  const newTaskInputRef = useRef(null)
  useEffect(() => {
    if (!shouldFocusInput) return
    newTaskInputRef.current?.focus()
    onInputFocused?.()
  }, [shouldFocusInput, onInputFocused])

  const handleSearchChange = (text) => {
    setSearchText(text)
    setKeptTaskIds(new Set())
  }

  /**
   * 카테고리 칩 선택 (추가 폼의 카테고리도 맞춘다)
   */
  const handleCategoryFilterChange = (category) => {
    setCategoryFilter(category)
    setKeptTaskIds(new Set())
    // 삭제된 카테고리는 추가 폼에서 고를 수 없으므로 폼을 그대로 둔다
    if (categories.some((c) => c.name === category)) setSelectedCategory(category)
  }

  const handleResetFilter = () => {
    setSearchText('')
    handleCategoryFilterChange(null)
  }

  /** 필터를 바꿀 때까지 목록에 남겨 둔다 */
  const keepTaskShown = (taskId) => setKeptTaskIds((prev) => new Set(prev).add(taskId))

  /**
   * 할 일 추가
   */
  const handleAddTask = async (e) => {
    e.preventDefault()
    if (newTaskTitle.trim() === '') return

    try {
      const newTask = await createTask(newTaskTitle, selectedCategory, false)
      setTasks([newTask, ...tasks])
      keepTaskShown(newTask.id)
      setNewTaskTitle('')
      // 선택한 카테고리 유지 (기본 카테고리로 리셋하지 않음)
    } catch (error) {
      showToast(error.message || '할 일 추가에 실패했습니다.', TOAST_TYPES.ERROR)
    }
  }

  /**
   * 오늘 할 일로 이동
   */
  const handleMoveToToday = async (taskId, timeSlot) => {
    try {
      await moveToToday(taskId, { timeSlot })
      setTasks(tasks.filter((t) => t.id !== taskId))
      showToast(
        timeSlot
          ? `오늘 ${getTimeSlotInfo(timeSlot).label} 할 일로 이동했습니다!`
          : '오늘 할 일로 이동했습니다!',
        TOAST_TYPES.SUCCESS,
      )
    } catch (error) {
      showToast(error.message || '이동에 실패했습니다.', TOAST_TYPES.ERROR)
    }
  }

  /**
   * 완료 애니메이션 시작
   */
  const handleCompleteAnimationStart = (taskId) => {
    setCompletingTaskIds((prev) => new Set(prev).add(taskId))
  }

  /**
   * 할 일 업데이트 (애니메이션 종료 후 완료 상태 반영)
   */
  const handleTaskUpdate = (updatedTask) => {
    // 저장이 끝나기 전에 필터를 바꿔 이미 안 보이는 할 일은 새 필터에 끼워 넣지 않는다
    if (shownTaskIdsRef.current.has(updatedTask.id)) keepTaskShown(updatedTask.id)
    setCompletingTaskIds((prev) => {
      const next = new Set(prev)
      next.delete(updatedTask.id)
      return next
    })
    setTasks((prev) =>
      prev.map((t) => (t.id === updatedTask.id ? updatedTask : t)),
    )
  }

  /**
   * 할 일 삭제
   */
  const handleTaskDelete = (taskId) => {
    setTasks(tasks.filter((t) => t.id !== taskId))
  }


  /** 미완료 + 완료 애니메이션 중인 할 일만 표시 */
  const visibleTasks = tasks.filter(
    (task) => !task.completed || completingTaskIds.has(task.id),
  )

  const keyword = normalizeKeyword(searchText)
  const isFiltering = Boolean(keyword || categoryFilter)
  const searchedTasks = filterBacklogTasks(visibleTasks, { keyword, keptIds: keptTaskIds })
  const shownTasks = filterBacklogTasks(visibleTasks, {
    keyword,
    category: categoryFilter,
    keptIds: keptTaskIds,
  })
  const groups = groupTasksByCategory(shownTasks, categories, defaultCategory)

  /** 늦게 끝난 저장이 지금 화면 기준으로 판단하도록 최신 목록을 담아 둔다 */
  const shownTaskIdsRef = useRef(new Set())
  useEffect(() => {
    shownTaskIdsRef.current = new Set(shownTasks.map((task) => task.id))
  })

  const chips = groupTasksByCategory(visibleTasks, categories, defaultCategory).map(
    ({ name, emoji }) => ({
      name,
      emoji,
      count: searchedTasks.filter((task) => task.category === name).length,
    }),
  )
  // 고른 카테고리의 할 일을 모두 끝내도 선택 상태가 보이게 칩을 남긴다
  if (categoryFilter && !chips.some((chip) => chip.name === categoryFilter)) {
    chips.push({
      name: categoryFilter,
      emoji: categories.find((c) => c.name === categoryFilter)?.emoji ?? FALLBACK_CATEGORY_EMOJI,
      count: 0,
    })
  }

  /** 기본 카테고리와 나머지가 모두 있을 때만 좌우로 나누고, 아니면 묶음마다 넓게 보여 준다 */
  const isSplitLayout =
    !categoryFilter && groups.length > 1 && groups[0].name === defaultCategory

  const renderGroup = (group) => (
    <section key={group.name}>
      <h2 className="text-2xl font-handwriting text-gray-700 mb-3">
        {group.emoji} {group.name}{' '}
        <span className="text-lg text-gray-500">{group.tasks.length}</span>
      </h2>
      <div
        className={isSplitLayout ? 'space-y-3' : 'grid grid-cols-1 md:grid-cols-2 gap-3 items-start'}
      >
        {group.tasks.map((task) => {
          const memoSnippet = getMemoSnippet(task, keyword)
          return (
            <div key={task.id} className="min-w-0">
              <TaskItem
                task={task}
                categoryEmoji={group.emoji}
                onUpdate={handleTaskUpdate}
                onCompleteAnimationStart={handleCompleteAnimationStart}
                onDelete={handleTaskDelete}
                onMoveToToday={(timeSlot) => handleMoveToToday(task.id, timeSlot)}
              />
              {memoSnippet && (
                <p className="mt-1 truncate px-4 text-sm font-sans text-gray-600">
                  메모: {memoSnippet}
                </p>
              )}
            </div>
          )
        })}
      </div>
    </section>
  )

  return (
    <div className="max-w-6xl mx-auto p-6">
      <BacklogAssistantChat onTasksCreated={loadTasks} />
      <BacklogHealthCheckModal
        open={isHealthCheckOpen}
        onClose={() => setIsHealthCheckOpen(false)}
        backlogTasks={tasks.filter((task) => !task.completed)}
        onTasksChanged={loadTasks}
      />
      <ViewPageTitle iconSrc={MENU_ICON_PATHS.backlog} title="백로그">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xl text-white">
            {visibleTasks.length > 0
              ? isFiltering
                ? `${visibleTasks.length}개 중 ${shownTasks.length}개`
                : `총 ${visibleTasks.length}개의 할 일`
              : '백로그가 비어있어요'}
          </p>
          <button
            type="button"
            onClick={() => setIsHealthCheckOpen(true)}
            className="px-4 py-2 rounded-xl bg-green-600 text-white text-base font-semibold hover:bg-green-700 shadow-sm transition-colors"
            title="AI 로 병목 할일과 나에게 맞는 요일·시간대를 점검해요"
          >
            🩺 백로그 점검
          </button>
        </div>
      </ViewPageTitle>

      {/* 카테고리 관리 */}
      <CategoryManager 
        onCategoryChange={handleCategoryChange}
        onCategorySelect={setSelectedCategory}
      />

      {/* 할 일 추가 폼 (스크롤해도 상단 헤더 아래에 고정) */}
      <form
        onSubmit={handleAddTask}
        className="sticky z-20 mb-6 -mx-2 px-2 py-2 rounded-xl bg-white/90 backdrop-blur-sm"
        style={{ top: stickyHeaderOffset }}
      >
        <div className="flex flex-wrap md:flex-nowrap gap-2 items-center">
          <div className="w-full md:w-auto">
            <CategorySelector
              selectedCategory={selectedCategory}
              onChange={setSelectedCategory}
              allowDailyCategory
            />
          </div>
          <input
            ref={newTaskInputRef}
            type="text"
            value={newTaskTitle}
            onChange={(e) => setNewTaskTitle(e.target.value)}
            placeholder="새 할 일을 입력하세요..."
            className="flex-1 min-w-0 px-4 py-3 text-base border-2 border-green-200 rounded-lg focus:outline-none focus:border-green-400 shadow-sm font-sans"
            // 휴대폰에서는 화면을 열 때마다 키보드가 올라오지 않게 한다
            autoFocus={window.matchMedia('(hover: hover)').matches}
          />
          <button
            type="submit"
            className="px-6 py-3 bg-green-400 text-white rounded-lg hover:bg-green-500 transition-colors duration-200 text-2xl font-semibold shadow-sm whitespace-nowrap"
          >
            추가
          </button>
        </div>
      </form>

      {(visibleTasks.length > 0 || isFiltering) && (
        <BacklogFilterBar
          searchText={searchText}
          onSearchChange={handleSearchChange}
          chips={chips}
          totalCount={searchedTasks.length}
          selectedCategory={categoryFilter}
          onCategoryChange={handleCategoryFilterChange}
        />
      )}

      {/* 할 일 목록 */}
      {isLoading ? (
        <div className="text-center py-8 text-gray-500 text-xl">로딩 중...</div>
      ) : visibleTasks.length === 0 ? (
        <div className="text-center py-12 text-gray-400 text-xl">
          백로그가 비어있어요. 위에서 추가해보세요! ✨
        </div>
      ) : shownTasks.length === 0 ? (
        <div className="text-center py-12 text-gray-500 text-xl">
          <p>찾는 할 일이 없어요</p>
          <button
            type="button"
            onClick={handleResetFilter}
            className="mt-4 px-4 py-2 rounded-lg border-2 border-green-200 bg-white text-base font-sans text-gray-700 hover:bg-green-50 transition-colors"
          >
            검색·필터 지우기
          </button>
        </div>
      ) : isSplitLayout ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* 왼쪽: 기본 카테고리 */}
          <div className="min-w-0 overflow-visible">{renderGroup(groups[0])}</div>
          {/* 오른쪽: 나머지 카테고리 */}
          <div className="min-w-0 space-y-6 overflow-visible">{groups.slice(1).map(renderGroup)}</div>
        </div>
      ) : (
        <div className="space-y-6">{groups.map(renderGroup)}</div>
      )}

      {/* 맨 위로 버튼 (AI 비서 버튼 왼쪽) */}
      {showScrollTop && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className="fixed bottom-6 right-24 z-40 w-14 h-14 rounded-full bg-white border-2 border-green-300 text-green-600 shadow-lg hover:bg-green-50 transition-colors flex items-center justify-center text-2xl font-bold"
          title="맨 위로"
          aria-label="맨 위로"
        >
          ↑
        </button>
      )}
    </div>
  )
}

