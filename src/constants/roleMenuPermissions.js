import { EXTERNAL_LINKS, NAVIGATION_MENU_ITEMS } from './navigationMenu.js'

/** 역할 키 */
export const USER_ROLES = ['admin', 'superuser', 'regular']

/** 역할 표시명 */
export const USER_ROLE_LABELS = {
  admin: '관리자',
  superuser: '슈퍼유저',
  regular: '일반',
}

/**
 * 설정 가능한 모든 메뉴 id 수집 (부모·자식·푸터·외부링크)
 * @returns {string[]}
 */
export function collectAllConfigurableMenuIds() {
  const ids = new Set()
  NAVIGATION_MENU_ITEMS.forEach((item) => {
    ids.add(item.id)
    item.children?.forEach((child) => ids.add(child.id))
  })
  EXTERNAL_LINKS.forEach((link) => ids.add(link.id))
  return [...ids]
}

/**
 * 메뉴 id → 라벨 맵
 * @returns {Record<string, string>}
 */
export function buildMenuLabelMap() {
  /** @type {Record<string, string>} */
  const map = {}
  NAVIGATION_MENU_ITEMS.forEach((item) => {
    map[item.id] = item.label
    item.children?.forEach((child) => {
      map[child.id] = `${item.label} › ${child.label}`
    })
  })
  EXTERNAL_LINKS.forEach((link) => {
    map[link.id] = link.label
  })
  map.admin = '관리자 대시보드'
  return map
}

/** 관리자·슈퍼유저 기본: 사이드바에 노출 가능한 전체 메뉴 */
const FULL_MAIN_MENU_IDS = NAVIGATION_MENU_ITEMS.filter(
  (item) => !['announcements', 'feedback', 'my-page', 'settings'].includes(item.id),
).flatMap((item) => {
  const ids = [item.id]
  if (item.children) ids.push(...item.children.map((c) => c.id))
  return ids
})

const DEFAULT_FOOTER_MENU_IDS = ['announcements', 'feedback', 'my-page', 'settings']
const DEFAULT_EXTERNAL_LINK_IDS = EXTERNAL_LINKS.map((l) => l.id)

/**
 * 역할별 기본 메뉴 권한 (현재 앱 동작 기준)
 * @type {Record<string, { allowedMenuIds: string[], allowedFooterMenuIds: string[], allowedExternalLinkIds: string[], showAdminMenu: boolean }>}
 */
export const DEFAULT_ROLE_MENU_PERMISSIONS = {
  regular: {
    allowedMenuIds: [
      'today',
      'backlog',
      'routines',
      'todo-calendar',
      'diary-calendar',
      'memos',
      'gacha',
      'farm',
      'farm-field',
      'shop',
      'stocks',
    ],
    allowedFooterMenuIds: [...DEFAULT_FOOTER_MENU_IDS],
    allowedExternalLinkIds: [],
    showAdminMenu: false,
  },
  superuser: {
    allowedMenuIds: [...FULL_MAIN_MENU_IDS],
    allowedFooterMenuIds: [...DEFAULT_FOOTER_MENU_IDS],
    allowedExternalLinkIds: [...DEFAULT_EXTERNAL_LINK_IDS],
    showAdminMenu: false,
  },
  admin: {
    allowedMenuIds: [...FULL_MAIN_MENU_IDS],
    allowedFooterMenuIds: [...DEFAULT_FOOTER_MENU_IDS],
    allowedExternalLinkIds: [...DEFAULT_EXTERNAL_LINK_IDS],
    showAdminMenu: true,
  },
}

/**
 * 관리자 UI용 메뉴 그룹
 */
export const ROLE_MENU_CONFIG_GROUPS = [
  {
    title: '일상',
    menuIds: [
      'today',
      'backlog',
      'routines',
      'todo-calendar',
      'diary-calendar',
      'schedule-calendar',
      'graduate-menu',
      'graduate-timetable',
      'graduate-notes',
      'paper-notes',
      'summer-clock',
      'pomodoro',
      'study-timer',
    ],
  },
  {
    title: '기록',
    menuIds: [
      'memos',
      'work-log',
      'study-notes',
      'records',
      'notebooks',
      'habit-tracker',
      'bucketlist',
      'reading',
      'five-year-questions',
      'food-calorie',
      'weight-tracking',
      'congratulatory-money',
      'ledger',
      'side-income',
      'officetel-purchase',
      'fridge-inventory',
      'recipes',
      'toeic-vocab',
      'stocks',
      'travel-menu',
      'travel',
      'domestic-travel',
      'travel-itinerary',
      'travel-album',
      'review',
    ],
  },
  {
    title: '포실이',
    menuIds: ['farm', 'farm-field', 'gacha', 'shop', 'games', 'nonogram', 'sudoku'],
  },
  {
    title: '하단 메뉴',
    menuIds: DEFAULT_FOOTER_MENU_IDS,
    footer: true,
  },
  {
    title: '외부 링크',
    menuIds: DEFAULT_EXTERNAL_LINK_IDS,
    external: true,
  },
  {
    title: '관리',
    menuIds: ['admin'],
    adminOnly: true,
  },
]

/**
 * @param {string} role
 * @returns {typeof DEFAULT_ROLE_MENU_PERMISSIONS.regular}
 */
export function getDefaultPermissionsForRole(role) {
  return (
    DEFAULT_ROLE_MENU_PERMISSIONS[role] ?? DEFAULT_ROLE_MENU_PERMISSIONS.regular
  )
}

/**
 * 사이드바 상단 메뉴 노출 여부 (관리자 메뉴 설정의 역할별 권한으로만 정한다)
 * 하위 메뉴가 있으면 보이는 하위 메뉴가 있을 때만 노출해 빈 메뉴가 남지 않게 한다
 * @param {string} itemId
 * @param {Set<string>} allowedMenuIds
 * @param {{ children?: Array<{ id: string }> }} [item]
 */
export function isMainMenuItemAllowed(itemId, allowedMenuIds, item) {
  if (item?.children?.length) {
    return item.children.some((child) => allowedMenuIds.has(child.id))
  }
  return allowedMenuIds.has(itemId)
}

/**
 * 관리자 설정에서 메뉴가 켜진 것으로 보일지 여부 (상위 메뉴는 켜진 하위 메뉴가 있으면 켜짐)
 * @param {string} menuId
 * @param {Set<string>} allowedMenuIds
 */
export function isMenuEnabled(menuId, allowedMenuIds) {
  const item = NAVIGATION_MENU_ITEMS.find((menu) => menu.id === menuId)
  return isMainMenuItemAllowed(menuId, allowedMenuIds, item)
}

/**
 * 메뉴 켜기/끄기. 상위 메뉴는 하위 메뉴를 모두 함께 바꾸고, 하위 메뉴는 상위 메뉴를 맞춘다
 * @param {string} menuId
 * @param {Set<string>} allowedMenuIds
 * @returns {Set<string>} 바뀐 권한 (원본은 그대로)
 */
export function toggleMenuWithChildren(menuId, allowedMenuIds) {
  const next = new Set(allowedMenuIds)
  const setEnabled = (id, enabled) => (enabled ? next.add(id) : next.delete(id))
  const enabled = !isMenuEnabled(menuId, allowedMenuIds)

  setEnabled(menuId, enabled)
  NAVIGATION_MENU_ITEMS.forEach((item) => {
    if (item.id === menuId) item.children?.forEach((child) => setEnabled(child.id, enabled))
    if (item.children?.some((child) => child.id === menuId)) {
      setEnabled(item.id, isMainMenuItemAllowed(item.id, next, item))
    }
  })
  return next
}
