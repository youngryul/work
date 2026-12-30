import { pgTable, uuid, text, boolean, bigint, timestamp, numeric, primaryKey, integer, smallint, jsonb, date, doublePrecision, unique } from 'drizzle-orm/pg-core'

/**
 * categories 테이블 스키마 정의
 */
export const categories = pgTable('categories', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull().unique(),
  emoji: text('emoji').notNull(),
})

/**
 * tasks 테이블 스키마 정의
 * 
 * PostgreSQL은 따옴표로 감싸지 않은 컬럼명을 소문자로 변환하므로,
 * Supabase와의 호환성을 위해 소문자 컬럼명을 사용합니다.
 */
export const tasks = pgTable('tasks', {
  id: uuid('id').defaultRandom().primaryKey(),
  title: text('title').notNull(),
  completed: boolean('completed').default(false).notNull(),
  isToday: boolean('istoday').default(false).notNull(),
  category: text('category').default('작업').notNull(),
  createdAt: bigint('createdat', { mode: 'number' }).notNull(),
  completedAt: bigint('completedat', { mode: 'number' }),
  movedToTodayAt: bigint('movedtotodayat', { mode: 'number' }),
  memo: text('memo'),
  scheduledDate: text('scheduled_date'), // YYYY-MM-DD 형식, 해당 날짜에 오늘 할일로 자동 이동
  handwritingImageUrl: text('handwriting_image_url'), // iOS 앱에서 손글씨로 작성한 경우 손글씨 이미지 URL
  timeSlot: text('time_slot'), // 'morning' | 'afternoon' | 'evening' | NULL(미지정)
  isKey: boolean('is_key').default(false).notNull(), // 오늘의 핵심 할 일
  postponeCount: integer('postpone_count').default(0).notNull(), // 끝내지 못하고 백로그로 돌아간 횟수
})

/**
 * annual_review 테이블 스키마 정의
 * 연간 회고록 데이터 저장
 */
export const annualReview = pgTable('annual_review', {
  id: uuid('id').defaultRandom().primaryKey(),
  year: text('year').notNull(),
  reviewData: text('reviewdata').notNull(), // JSON 문자열로 저장
  completedDays: text('completeddays').notNull(), // JSON 배열 문자열로 저장
  createdAt: bigint('createdat', { mode: 'number' }).notNull(),
  updatedAt: bigint('updatedat', { mode: 'number' }).notNull(),
})

/**
 * project_records 테이블 스키마 정의
 * 프로젝트 기록 데이터 저장
 */
export const projectRecords = pgTable('project_records', {
  id: uuid('id').defaultRandom().primaryKey(),
  projectName: text('projectname').notNull(),
  type: text('type').notNull(), // MEETING, DECISION, ISSUE, IDEA, RETROSPECT
  date: text('date').notNull(), // YYYY-MM-DD 형식
  title: text('title').notNull(),
  background: text('background'), // Markdown
  discussion: text('discussion'), // Markdown
  problem: text('problem'), // Markdown
  decision: text('decision'), // JSON 문자열 (Decision 객체)
  actionItems: text('actionitems'), // JSON 문자열 (ActionItem[] 배열)
  isMain: boolean('is_main').default(false).notNull(), // 프로젝트별 메인 기록 여부
  createdAt: timestamp('createdat').defaultNow().notNull(),
  updatedAt: timestamp('updatedat').defaultNow().notNull(),
})

/**
 * diaries 테이블 스키마 정의
 * 일기 데이터 저장 (AI 이미지 포함)
 */
/**
 * user_jelly 테이블 — 사용자 젤리 잔액
 */
export const userJelly = pgTable('user_jelly', {
  userId: uuid('user_id').primaryKey(),
  balance: bigint('balance', { mode: 'number' }).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
})

/**
 * gacha_characters 테이블 — 가챠 포실이 캐릭터
 */
export const gachaCharacters = pgTable('gacha_characters', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull(),
  grade: text('grade').notNull(),
  imageUrl: text('image_url').notNull(),
  dropWeight: bigint('drop_weight', { mode: 'number' }).notNull(),
  isActive: boolean('is_active').default(true).notNull(),
  isCrop: boolean('is_crop').default(false).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
})

/**
 * user_gacha_pulls 테이블 — 사용자 가챠 뽑기 기록
 */
export const userGachaPulls = pgTable('user_gacha_pulls', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull(),
  characterId: uuid('character_id').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
})

/**
 * user_stock_watchlist — 사용자 주식 관심 종목
 */
export const userStockWatchlist = pgTable('user_stock_watchlist', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull(),
  symbol: text('symbol').notNull(),
  displayName: text('display_name').notNull(),
  exchange: text('exchange'),
  sortOrder: bigint('sort_order', { mode: 'number' }).default(0).notNull(),
  holdingsQuantity: numeric('holdings_quantity'),
  averagePrice: numeric('average_price'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
})

/**
 * weight_records — 사용자 몸무게 일별 기록
 */
export const weightRecords = pgTable('weight_records', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull(),
  recordDate: text('record_date').notNull(),
  weightKg: numeric('weight_kg').notNull(),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
})

/**
 * weight_goals — 사용자 목표 몸무게
 */
export const weightGoals = pgTable('weight_goals', {
  userId: uuid('user_id').primaryKey(),
  targetWeightKg: numeric('target_weight_kg').notNull(),
  targetDate: text('target_date'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
})

/**
 * fridge_items — 냉장고 재고 (냉장실 / 냉동고 / 실온)
 */
export const fridgeItems = pgTable('fridge_items', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull(),
  zone: text('zone').notNull(),
  name: text('name').notNull(),
  quantity: integer('quantity').notNull().default(1),
  status: text('status').notNull().default('active'),
  registeredAt: text('registered_at').notNull(),
  expiresAt: text('expires_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
})

/**
 * recipe_ingredient_catalog — 레시피 재료 카탈로그 (공용 + 유저 커스텀)
 */
export const recipeIngredientCatalog = pgTable('recipe_ingredient_catalog', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id'),
  name: text('name').notNull(),
  category: text('category').notNull(),
  emoji: text('emoji').notNull(),
  imageUrl: text('image_url'),
  sortOrder: integer('sort_order').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
})

/**
 * recipes — 레시피
 */
export const recipes = pgTable('recipes', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull(),
  title: text('title').notNull(),
  instructions: text('instructions').notNull(),
  imageUrl: text('image_url'),
  imagePrompt: text('image_prompt'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
})

/**
 * recipe_ingredients — 레시피에 포함된 재료
 */
export const recipeIngredients = pgTable('recipe_ingredients', {
  id: uuid('id').defaultRandom().primaryKey(),
  recipeId: uuid('recipe_id').notNull(),
  catalogId: uuid('catalog_id'),
  customName: text('custom_name'),
  quantity: integer('quantity').notNull(),
  note: text('note'),
  sortOrder: integer('sort_order').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
})

/**
 * user_farm_progress — 포실이 농장 성장 진행
 */
export const userFarmProgress = pgTable('user_farm_progress', {
  userId: uuid('user_id').primaryKey(),
  stage: bigint('stage', { mode: 'number' }).notNull(),
  xp: bigint('xp', { mode: 'number' }).notNull(),
  farmUnlocked: boolean('farm_unlocked').notNull(),
  activeCharacterId: uuid('active_character_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
})

/**
 * user_farm_inventory — 농장 인벤토리 (씨앗 등)
 */
export const userFarmInventory = pgTable('user_farm_inventory', {
  userId: uuid('user_id').primaryKey(),
  seedCount: bigint('seed_count', { mode: 'number' }).notNull(),
  welcomeSeedGranted: boolean('welcome_seed_granted').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
})

/**
 * user_farm_stage_seed_grants — 단계 성장 씨앗 지급 이력 (3~10단계)
 */
export const userFarmStageSeedGrants = pgTable(
  'user_farm_stage_seed_grants',
  {
    userId: uuid('user_id').notNull(),
    stage: bigint('stage', { mode: 'number' }).notNull(),
    grantedAt: timestamp('granted_at').defaultNow().notNull(),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.userId, table.stage] }),
  }),
)

/**
 * farm_field_crops — 농장 밭 작물 (5×4 격자)
 */
export const farmFieldCrops = pgTable('farm_field_crops', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull(),
  cellRow: bigint('cell_row', { mode: 'number' }).notNull(),
  cellCol: bigint('cell_col', { mode: 'number' }).notNull(),
  stage: bigint('stage', { mode: 'number' }).notNull(),
  xp: bigint('xp', { mode: 'number' }).notNull(),
  cropGachaCharacterId: uuid('crop_gacha_character_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
})

/**
 * farm_warehouse_stock — 수확 작물 창고
 */
export const farmWarehouseStock = pgTable(
  'farm_warehouse_stock',
  {
    userId: uuid('user_id').notNull(),
    cropGachaCharacterId: uuid('crop_gacha_character_id').notNull(),
    quantity: integer('quantity').notNull().default(0),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.userId, table.cropGachaCharacterId] }),
  }),
)

/**
 * farm_crop_requests — 캐릭터 작물 요청 이벤트
 */
export const farmCropRequests = pgTable('farm_crop_requests', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull(),
  requesterCharacterId: uuid('requester_character_id').notNull(),
  cropGachaCharacterId: uuid('crop_gacha_character_id').notNull(),
  maxQuantity: integer('max_quantity').notNull(),
  status: text('status').notNull().default('pending'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  completedAt: timestamp('completed_at'),
})

/**
 * toeic_vocab_day_completions — 토익 단어 Day 완료 횟수
 */
export const toeicVocabDayCompletions = pgTable('toeic_vocab_day_completions', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull(),
  dayNumber: integer('day_number').notNull(),
  completionCount: integer('completion_count').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
})

/**
 * toeic_vocab_challenge_goals — 토익 단어 챌린지 목표
 */
export const toeicVocabChallengeGoals = pgTable('toeic_vocab_challenge_goals', {
  userId: uuid('user_id').primaryKey(),
  goal: text('goal').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
})

/**
 * toeic_vocab_catalog — 토익 노랭이 단어 카탈로그 (공통)
 */
export const toeicVocabCatalog = pgTable('toeic_vocab_catalog', {
  sortOrder: integer('sort_order').primaryKey(),
  en: text('en').notNull(),
  ko: text('ko').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
})

/**
 * toeic_my_vocab_words — 나만의 단어장
 */
export const toeicMyVocabWords = pgTable('toeic_my_vocab_words', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull(),
  en: text('en').notNull(),
  ko: text('ko').notNull(),
  checks: integer('checks').default(0).notNull(),
  sortOrder: integer('sort_order').default(0).notNull(),
  createdAt: bigint('created_at', { mode: 'number' }).notNull(),
})

/**
 * study_sessions — 포실이 시계 공부 세션
 */
export const studySessions = pgTable('study_sessions', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull(),
  studyDate: text('study_date').notNull(),
  durationSeconds: integer('duration_seconds').notNull(),
  source: text('source').notNull().default('summer-clock'),
  category: text('category').notNull().default('study'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  taskId: uuid('task_id'), // 뽀모도로로 집중한 할 일
  taskTitle: text('task_title'), // 기록 당시 할 일 제목
})

/**
 * menstrual_cycle_settings — 생리 주기 설정
 */
export const menstrualCycleSettings = pgTable('menstrual_cycle_settings', {
  userId: uuid('user_id').primaryKey(),
  cycleLength: integer('cycle_length').notNull(),
  periodLength: integer('period_length').notNull(),
  isEnabled: boolean('is_enabled').notNull(),
  onboardingCompleted: boolean('onboarding_completed').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
})

/**
 * menstrual_period_records — 생리 기간 기록
 */
export const menstrualPeriodRecords = pgTable('menstrual_period_records', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull(),
  startDate: text('start_date').notNull(),
  endDate: text('end_date').notNull(),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
})

/**
 * daily_routines — 매일 오늘 할일로 자동 추가되는 루틴
 */
export const dailyRoutines = pgTable('daily_routines', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull(),
  title: text('title').notNull(),
  category: text('category').notNull().default('작업'),
  isEnabled: boolean('is_enabled').default(true).notNull(),
  lastAppliedDate: text('last_applied_date'),
  createdAt: bigint('created_at', { mode: 'number' }).notNull(),
  sortOrder: integer('sort_order').default(0).notNull(),
  repeatWeekdays: text('repeat_weekdays'), // 반복 요일 CSV (0=일..6=토), 비어 있으면 매일
  timeSlot: text('time_slot'), // 오늘 할일로 추가될 때의 기본 시간대
})

export const diaries = pgTable('diaries', {
  id: uuid('id').defaultRandom().primaryKey(),
  date: text('date').notNull().unique(), // YYYY-MM-DD 형식
  content: text('content').notNull(),
  imageUrl: text('image_url'), // 생성된 이미지 URL
  imagePrompt: text('image_prompt'), // 사용된 프롬프트
  emotion: text('emotion'), // 감정 분석 결과
  fourCutUrl: text('four_cut_url'), // AI 4컷 스트립 이미지 URL
  fourCutSceneUrls: text('four_cut_scene_urls'), // jsonb 배열 (AI 4컷 개별 장면 URL)
  photoFourCutUrl: text('photo_four_cut_url'), // (미사용) 이전 사진 4컷 스트립 URL — 사진은 attached_images로만 관리
  coverImageUrl: text('cover_image_url'), // 달력 대문 이미지 URL
  handwritingDrawingPath: text('handwriting_drawing_path'), // 손글씨 획 원본 경로 (비공개 notebooks 버킷)
  handwritingPreviewPath: text('handwriting_preview_path'), // 손글씨 이미지 경로 (비공개 notebooks 버킷)
  createdAt: timestamp('createdat').defaultNow().notNull(),
  updatedAt: timestamp('updatedat').defaultNow().notNull(),
})

/**
 * ledger_categories — 가계부 카테고리 (지출/수입)
 */
export const ledgerCategories = pgTable('ledger_categories', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull(),
  name: text('name').notNull(),
  type: text('type').notNull(), // EXPENSE | INCOME
  parentCategoryId: uuid('parent_category_id'),
  fixedCostYn: boolean('fixed_cost_yn').default(false).notNull(),
  displayOrder: integer('display_order').default(0).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
})

/**
 * ledger_accounts — 가계부 계좌/자산/부채
 */
export const ledgerAccounts = pgTable('ledger_accounts', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull(),
  name: text('name').notNull(),
  type: text('type').notNull(), // CASH | BANK(적금) | CARD | INVESTMENT | LOAN
  currency: text('currency').default('KRW').notNull(), // KRW | USD | JPY | EUR | CNY
  balance: numeric('balance').default('0').notNull(),
  displayOrder: integer('display_order').default(0).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
})

/**
 * ledger_transactions — 가계부 거래
 */
export const ledgerTransactions = pgTable('ledger_transactions', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull(),
  type: text('type').notNull(), // EXPENSE | INCOME | TRANSFER | INVESTMENT
  amount: numeric('amount').notNull(),
  categoryId: uuid('category_id'),
  accountId: uuid('account_id'),
  toAccountId: uuid('to_account_id'),
  paymentMethod: text('payment_method'),
  transactionDate: text('transaction_date').notNull(), // YYYY-MM-DD
  memo: text('memo'),
  fixedCostYn: boolean('fixed_cost_yn').default(false).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
})

/**
 * ledger_investments — 투자 자산
 */
export const ledgerInvestments = pgTable('ledger_investments', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull(),
  assetName: text('asset_name').notNull(),
  assetType: text('asset_type').notNull(),
  currency: text('currency').default('KRW').notNull(), // KRW | USD (해외주식 기록 통화)
  sourceSymbol: text('source_symbol'), // 주식 워치리스트 심볼 연동 키
  quantity: numeric('quantity').default('0'),
  avgPrice: numeric('avg_price').default('0'),
  currentPrice: numeric('current_price').default('0'),
  investedAmount: numeric('invested_amount').default('0').notNull(),
  currentValue: numeric('current_value').default('0').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
})

/**
 * ledger_net_worth_snapshots — 월별 순자산 스냅샷 (그래프용 예약)
 */
export const ledgerNetWorthSnapshots = pgTable('ledger_net_worth_snapshots', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull(),
  snapshotDate: text('snapshot_date').notNull(), // YYYY-MM-DD
  totalAssets: numeric('total_assets').default('0').notNull(),
  totalLiabilities: numeric('total_liabilities').default('0').notNull(),
  netWorth: numeric('net_worth').default('0').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
})

/**
 * user_activity — 최근 접속·사용 메뉴
 */
export const userActivity = pgTable('user_activity', {
  userId: uuid('user_id').primaryKey(),
  lastSeenAt: timestamp('last_seen_at').defaultNow().notNull(),
  lastView: text('last_view').default('').notNull(),
  usedViews: text('used_views').array().default([]).notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
})

/**
 * archived_projects — 프로젝트 기록에서 보관한 프로젝트명
 */
export const archivedProjects = pgTable(
  'archived_projects',
  {
    userId: uuid('user_id').notNull(),
    projectName: text('project_name').notNull(),
    archivedAt: timestamp('archived_at').defaultNow().notNull(),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.userId, table.projectName] }),
  }),
)

/**
 * travel_albums — 여행 폴라로이드 앨범
 */
export const travelAlbums = pgTable('travel_albums', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull(),
  title: text('title').notNull(),
  countryCode: text('country_code'),
  tripId: uuid('trip_id'),
  startDate: text('start_date'),
  endDate: text('end_date'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
})


/**
 * graduate_notes — 대학원 과목별 예습/강의/복습 기록
 */
export const graduateNotes = pgTable('graduate_notes', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull(),
  semesterId: text('semester_id').notNull(),
  subjectName: text('subject_name').notNull(),
  category: text('category').notNull(),
  title: text('title').notNull().default(''),
  content: jsonb('content').notNull().default([]),
  noteDate: date('note_date').notNull().defaultNow(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
})

/**
 * diary_drafts — 저장 전 일기 임시 글 (기기 간 공유, 날짜마다 한 줄)
 * UNIQUE (user_id, date), RLS 정책은 supabase-diary-drafts.sql 참고
 */
export const diaryDrafts = pgTable('diary_drafts', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull(),
  date: date('date').notNull(),
  content: text('content').notNull(),
  base: text('base').notNull().default(''), // 고치기 시작할 때 저장돼 있던 일기
  rev: text('rev').notNull(), // 고칠 때마다 바뀌는 판 번호
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
})

/**
 * graduate_grades — 대학원 과목별 성적 (줄이 없으면 미입력)
 * UNIQUE (user_id, semester_id, subject_name), CHECK·RLS 정책은 supabase-graduate-grades.sql 참고
 */
export const graduateGrades = pgTable('graduate_grades', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull(),
  semesterId: text('semester_id').notNull(),
  subjectName: text('subject_name').notNull(),
  grade: text('grade').notNull(), // 'A+' ~ 'F' | 'P' | 'NP'
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
})

/**
 * paper_notes — 논문 노트 (3단계 읽기법 · 5C)
 * 색인용 값은 컬럼, 긴 본문은 sections(jsonb)에 저장
 */
export const paperNotes = pgTable('paper_notes', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull(),
  title: text('title').notNull().default(''),
  authors: text('authors').notNull().default(''),
  venue: text('venue').notNull().default(''),
  pubYear: integer('pub_year'),
  url: text('url').notNull().default(''),
  readStage: integer('read_stage').notNull().default(0),
  readDates: jsonb('read_dates').notNull().default({}),
  nextAction: text('next_action'),
  paperType: text('paper_type'),
  researchTopic: text('research_topic').notNull().default(''),
  relevance: integer('relevance').notNull().default(0),
  clarity: integer('clarity').notNull().default(0),
  summary: text('summary').notNull().default(''),
  citedPapers: text('cited_papers').notNull().default(''),
  keyAuthors: text('key_authors').notNull().default(''),
  sections: jsonb('sections').notNull().default({}),
  // 논문 PDF로 만든 필기 노트 (supabase-paper-notes-notebook.sql)
  notebookId: uuid('notebook_id'),
  // 본문 번역·읽기 진행률 (supabase-paper-paragraphs.sql)
  textSource: text('text_source'),
  paragraphCount: integer('paragraph_count').notNull().default(0),
  translatedAt: timestamp('translated_at'),
  readPosition: integer('read_position').notNull().default(0),
  readProgress: integer('read_progress').notNull().default(0),
  bookmarkIdx: integer('bookmark_idx'),
  // iPad 필기 노트에서 읽은 쪽 (supabase-paper-notes-ipad-reading.sql)
  ipadPage: integer('ipad_page'),
  ipadMaxPage: integer('ipad_max_page'),
  ipadPageCount: integer('ipad_page_count'),
  ipadReadAt: timestamp('ipad_read_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
})

/**
 * paper_paragraphs — 논문 본문 문단 (원문·번역)
 */
export const paperParagraphs = pgTable('paper_paragraphs', {
  id: uuid('id').defaultRandom().primaryKey(),
  paperNoteId: uuid('paper_note_id').notNull(),
  userId: uuid('user_id').notNull(),
  idx: integer('idx').notNull(),
  kind: text('kind').notNull().default('paragraph'),
  page: integer('page'),
  original: text('original').notNull(),
  translated: text('translated'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
})

/**
 * officetel_purchase_records — 오피스텔 매매 기록 (매매가, 매물 정보)
 */
export const officetelPurchaseRecords = pgTable('officetel_purchase_records', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull(),
  propertyName: text('property_name').notNull(),
  address: text('address'),
  purchaseDate: date('purchase_date'),
  salePrice: numeric('sale_price').default('0').notNull(),
  memo: text('memo'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
})

/**
 * officetel_purchase_payers — 오피스텔 매매 분담 내역 (누가 얼마 냈는지)
 */
export const officetelPurchasePayers = pgTable('officetel_purchase_payers', {
  id: uuid('id').defaultRandom().primaryKey(),
  purchaseId: uuid('purchase_id').notNull(),
  userId: uuid('user_id').notNull(),
  payerName: text('payer_name').notNull(),
  amount: numeric('amount').default('0').notNull(),
  memo: text('memo'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
})

/**
 * officetel_purchase_costs — 오피스텔 매매 기타 비용 (중개수수료(복비), 법무사비 등)
 */
export const officetelPurchaseCosts = pgTable('officetel_purchase_costs', {
  id: uuid('id').defaultRandom().primaryKey(),
  purchaseId: uuid('purchase_id').notNull(),
  userId: uuid('user_id').notNull(),
  category: text('category').notNull(),
  amount: numeric('amount').default('0').notNull(),
  memo: text('memo'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
})

/**
 * officetel_tenants — 오피스텔 임차인 (계약기간, 보증금, 월세)
 */
export const officetelTenants = pgTable('officetel_tenants', {
  id: uuid('id').defaultRandom().primaryKey(),
  purchaseId: uuid('purchase_id').notNull(),
  userId: uuid('user_id').notNull(),
  tenantName: text('tenant_name').notNull(),
  contractStartDate: date('contract_start_date').notNull(),
  contractEndDate: date('contract_end_date').notNull(),
  deposit: numeric('deposit').default('0').notNull(),
  monthlyRent: numeric('monthly_rent').default('0').notNull(),
  memo: text('memo'),
  email: text('email'),
  // 사업자등록증 파일 (비공개 버킷 officetel-documents 내 경로 / 원본 파일명)
  businessLicensePath: text('business_license_path'),
  businessLicenseName: text('business_license_name'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
})

/**
 * officetel_tenant_deposit_shares — 임차인 보증금을 누가 얼마 가져갔는지
 */
export const officetelTenantDepositShares = pgTable('officetel_tenant_deposit_shares', {
  id: uuid('id').defaultRandom().primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  userId: uuid('user_id').notNull(),
  holderName: text('holder_name').notNull(),
  amount: numeric('amount').default('0').notNull(),
  memo: text('memo'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
})

/**
 * monthly_stats_popups — 매월 1일 지난 달 통계(타이머·할일) 팝업 표시 이력
 * 한 번 표시된 달(period_month)은 다시 표시하지 않기 위한 기록용
 */
export const monthlyStatsPopups = pgTable('monthly_stats_popups', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull(),
  periodMonth: text('period_month').notNull(), // 'YYYY-MM' (통계 대상이 된 지난 달)
  shownAt: timestamp('shown_at').defaultNow().notNull(),
})

/**
 * officetel_tenant_rent_payments — 임차인 월별 월세 수령 체크 (체크된 달만 행 존재)
 */
export const officetelTenantRentPayments = pgTable('officetel_tenant_rent_payments', {
  id: uuid('id').defaultRandom().primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  userId: uuid('user_id').notNull(),
  payMonth: text('pay_month').notNull(), // 'YYYY-MM'
  paidDate: date('paid_date'),
  memo: text('memo'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
})

/**
 * side_incomes — 부수입 (월급 이외 수입) 내역
 */
export const sideIncomes = pgTable('side_incomes', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull(),
  incomeDate: date('income_date').defaultNow().notNull(),
  title: text('title').notNull(),
  amount: bigint('amount', { mode: 'number' }).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
})

/**
 * feedbacks — 사용자 피드백 (기능 제안·버그 제보 등, 관리자만 전체 조회)
 */
export const feedbacks = pgTable('feedbacks', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull(),
  userEmail: text('user_email'),
  category: text('category').notNull(), // feature | bug | improvement | other
  title: text('title').notNull(),
  content: text('content').notNull(),
  status: text('status').default('pending').notNull(), // pending | reviewing | done | rejected
  adminReply: text('admin_reply'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
})

/**
 * notebooks — 필기 노트 (iOS PencilKit 필기, 웹은 보기 전용)
 */
export const notebooks = pgTable('notebooks', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull(),
  title: text('title').notNull().default(''),
  coverColor: text('cover_color').notNull().default('green'),
  paperType: text('paper_type').notNull().default('lined'), // blank | lined | grid | dot
  pdfPath: text('pdf_path'), // PDF로 만든 노트의 원본 경로 (notebooks 버킷)
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
})

/**
 * notebook_pages — 필기 노트 페이지
 */
export const notebookPages = pgTable('notebook_pages', {
  id: uuid('id').defaultRandom().primaryKey(),
  notebookId: uuid('notebook_id').notNull(),
  userId: uuid('user_id').notNull(),
  pageOrder: doublePrecision('page_order').notNull().default(0),
  paperType: text('paper_type').notNull().default('lined'), // blank | lined | grid | dot | pdf
  pdfPageIndex: integer('pdf_page_index'),
  drawingPath: text('drawing_path'), // PKDrawing 데이터 경로
  previewPath: text('preview_path'), // 미리보기 JPEG 경로
  images: jsonb('images').notNull().default([]), // [{ id, path, x, y, width, height }]
  recognizedText: text('recognized_text').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
})

/**
 * mcp_connections — 포실이 MCP 사용자별 연결 키 (원문 대신 SHA-256 해시 저장)
 * 발급·폐기는 DB 함수 issue_mcp_key / revoke_mcp_key 로만 한다 (supabase-mcp-connections.sql)
 */
export const mcpConnections = pgTable('mcp_connections', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull(),
  label: text('label').notNull().default(''),
  keyHash: text('key_hash').notNull().unique(),
  keyPrefix: text('key_prefix').notNull(), // 표시용 앞부분 (예: psl_1a2b3c4d)
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
  revokedAt: timestamp('revoked_at', { withTimezone: true }), // null 이면 사용 중
  allowDiary: boolean('allow_diary').default(false).notNull(), // 일기 읽기 허용 (supabase-mcp-diary-access.sql)
})

/**
 * mcp_rate_counters — MCP 연결 키별 사용 한도 카운터 (서버 전용)
 */
export const mcpRateCounters = pgTable(
  'mcp_rate_counters',
  {
    connectionId: uuid('connection_id').notNull(),
    bucket: text('bucket').notNull(), // 'm:YYYY-MM-DDTHH:MM' (분) / 'd:YYYY-MM-DD:tasks' (일)
    count: integer('count').notNull().default(0),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.connectionId, table.bucket] }),
  }),
)

/**
 * farm_trip_courses — 포실이 여행 코스
 */
export const farmTripCourses = pgTable('farm_trip_courses', {
  courseKey: text('course_key').primaryKey(),
  title: text('title').notNull(),
  emoji: text('emoji').notNull(),
  description: text('description').notNull(),
  bonusLabel: text('bonus_label').notNull(),
  bonusReasons: text('bonus_reasons').array().notNull().default([]),
  totalKm: integer('total_km').notNull(),
  rewardSeedCount: integer('reward_seed_count').notNull().default(0),
  badgeImageUrl: text('badge_image_url'),
  isActive: boolean('is_active').notNull().default(true),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
})

/**
 * farm_trip_stops — 여행 코스 경유지 (도착 시 엽서 지급)
 */
export const farmTripStops = pgTable('farm_trip_stops', {
  id: uuid('id').defaultRandom().primaryKey(),
  courseKey: text('course_key').notNull(),
  seq: integer('seq').notNull(),
  name: text('name').notNull(),
  emoji: text('emoji').notNull(),
  kmAt: integer('km_at').notNull(),
  message: text('message').notNull(),
  imageUrl: text('image_url'),
})

/**
 * user_farm_trips — 사용자별 여행 진행
 */
export const userFarmTrips = pgTable('user_farm_trips', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull(),
  courseKey: text('course_key').notNull(),
  status: text('status').notNull().default('traveling'),
  distanceKm: integer('distance_km').notNull().default(0),
  distanceToday: integer('distance_today').notNull().default(0),
  distanceDay: date('distance_day'),
  startedAt: timestamp('started_at').defaultNow().notNull(),
  arrivedAt: timestamp('arrived_at'),
  claimedAt: timestamp('claimed_at'),
})

/**
 * user_farm_postcards — 사용자가 받은 여행 엽서
 */
export const userFarmPostcards = pgTable(
  'user_farm_postcards',
  {
    userId: uuid('user_id').notNull(),
    stopId: uuid('stop_id').notNull(),
    acquiredAt: timestamp('acquired_at').defaultNow().notNull(),
    seenAt: timestamp('seen_at'),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.userId, table.stopId] }),
  }),
)

/**
 * decor_items — 포실이 꾸미기 아이템 (RLS·RPC: supabase-posili-decor.sql)
 */
export const decorItems = pgTable('decor_items', {
  id: uuid('id').defaultRandom().primaryKey(),
  slot: text('slot').notNull(),
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  imageUrl: text('image_url').notNull(),
  rarity: text('rarity').notNull().default('common'),
  priceJelly: integer('price_jelly').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
})

/**
 * user_decor_items — 사용자가 가진 꾸미기 아이템
 */
export const userDecorItems = pgTable(
  'user_decor_items',
  {
    userId: uuid('user_id').notNull(),
    itemId: uuid('item_id').notNull(),
    acquiredVia: text('acquired_via').notNull().default('jelly'),
    jellySpent: integer('jelly_spent').notNull().default(0),
    acquiredAt: timestamp('acquired_at').defaultNow().notNull(),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.userId, table.itemId] }),
  }),
)

/**
 * user_posili_loadout — 부위별 착용 중인 꾸미기 아이템
 */
export const userPosiliLoadout = pgTable(
  'user_posili_loadout',
  {
    userId: uuid('user_id').notNull(),
    slot: text('slot').notNull(),
    itemId: uuid('item_id').notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.userId, table.slot] }),
  }),
)

/**
 * (웹 화면에서 뺀) 습관 트래커 · 옛 월별 목표 (Drizzle 미관리, SQL 파일로 관리)
 * - monthly_goals, habit_trackers, habit_tracker_days, user_preferences 는
 *   Supabase에서 직접 만든 테이블이라 이 파일에 정의하지 않는다.
 *   (여기 정의하면 db:push가 기존 테이블을 다시 맞추려 할 수 있음)
 * - 변경 내역: supabase-monthly-goal-habit.sql
 *   · monthly_goals.yearly_goal_id → NULL 허용 (연간 목표 연결 선택 사항)
 *   · user_preferences.notification_monthly_goal_enabled boolean DEFAULT true
 * - "습관 트래커 필요" 여부는 habit_trackers.monthly_goal_id 연결 여부로 판단한다.
 */

/**
 * backlog_health_checks — 백로그 점검 기록 (지표 추이·병목 해소 비교용)
 * RLS 정책은 supabase-backlog-health-checks.sql 참고
 */
export const backlogHealthChecks = pgTable('backlog_health_checks', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull(),
  checkedAt: timestamp('checked_at', { withTimezone: true }).defaultNow().notNull(),
  metrics: jsonb('metrics').notNull().default({}),
  summary: text('summary').notNull().default(''),
  bottleneckTaskIds: uuid('bottleneck_task_ids').array().notNull().default([]),
})

/**
 * posili_mate_reports — 포실이 메이트 매일 브리핑·월요일 주간 리뷰 기록
 * UNIQUE (user_id, report_type, period_key), RLS 정책은 supabase-posili-mate-reports.sql 참고
 */
export const posiliMateReports = pgTable('posili_mate_reports', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull(),
  reportType: text('report_type').notNull(), // 'daily' | 'weekly'
  periodKey: text('period_key').notNull(), // 'YYYY-MM-DD'
  stats: jsonb('stats').notNull().default({}),
  aiComment: jsonb('ai_comment'),
  seenAt: timestamp('seen_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
})

/**
 * weekly_focus — 이번 주 한 가지 (한 주에 한 줄, week_start = 그 주 월요일)
 * UNIQUE (user_id, week_start), RLS 정책은 supabase-weekly-focus.sql 참고
 */
export const weeklyFocus = pgTable('weekly_focus', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull(),
  weekStart: date('week_start').notNull(),
  actionText: text('action_text').notNull(),
  goalText: text('goal_text'), // 이 행동이 향하는 목표 (선택)
  isCompleted: boolean('is_completed').notNull().default(false),
  completedAt: timestamp('completed_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
})

/**
 * sobriety_days — 금주 체크 (하루에 한 줄, 줄이 없으면 기록 없음)
 * UNIQUE (user_id, date), CHECK·RLS 정책은 supabase-sobriety-days.sql 참고
 */
export const sobrietyDays = pgTable('sobriety_days', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull(),
  date: date('date').notNull(),
  status: text('status').notNull(), // 'sober' | 'drank'
  memo: text('memo'), // 마신 날의 짧은 메모 (선택)
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
})

/**
 * goal_plans — 목표 계획 (기준·분기 목표·안 할 것), '이번 주 한 가지' 가이드에 사용
 * CHECK·RLS 정책은 supabase-goal-plans.sql 참고
 */
export const goalPlans = pgTable('goal_plans', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull(),
  kind: text('kind').notNull(), // principle | focus | goal | avoid
  year: smallint('year').notNull(),
  quarter: smallint('quarter'), // NULL이면 한 해 내내
  title: text('title').notNull(),
  weeklyActions: text('weekly_actions').notNull().default(''), // 한 줄에 하나
  note: text('note').notNull().default(''),
  isDone: boolean('is_done').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
})

/**
 * memos — 포실이펫 메모 (웹은 보기 전용, 쓰기는 pet-api)
 * PRIMARY KEY (user_id, id), RLS·CHECK 는 supabase-memos.sql 참고
 */
export const memos = pgTable(
  'memos',
  {
    id: uuid('id').notNull(), // 펫이 만든 uuid
    userId: uuid('user_id').notNull(),
    content: text('content').notNull().default(''),
    color: text('color').notNull().default('yellow'), // yellow | green | pink | purple | blue | gray
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }), // 휴지통에 넣은 시각
  },
  (table) => ({
    pk: primaryKey({ columns: [table.userId, table.id] }),
  })
)

/**
 * work_logs — 업무일지 원본 기록 (업무 + 개인 공부, 하루 여러 건)
 * RLS·인덱스는 supabase-work-logs.sql 참고
 */
export const workLogs = pgTable('work_logs', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull(),
  logDate: date('log_date').defaultNow().notNull(),
  kind: text('kind').notNull().default('work'), // 'work' | 'study'
  title: text('title').notNull(),
  summary: text('summary').notNull().default(''),
  links: jsonb('links').notNull().default([]), // [{ label, url }]
  tags: text('tags').array().notNull().default([]),
  project: text('project'), // 프로젝트(업무 묶음) 이름, 없으면 null (supabase-work-logs-project.sql)
  aiReview: jsonb('ai_review'), // 예전 기록별 AI 정리. 지금은 쓰지 않고 데이터만 보존 (supabase-work-logs-ai-review.sql)
  reviewPreparedAt: timestamp('review_prepared_at', { withTimezone: true }), // 복습 질문 자동 생성 시각 (supabase-study-reviews.sql)
  source: text('source').notNull().default('web'), // 'web' | 'claude_ai' | 'claude_code'
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
})

/**
 * work_log_digests — 업무일지 매일·주간·월간 AI 정리 (요약 + 점검 + 방향성 제안)
 * UNIQUE (user_id, period_type, period_start), RLS 는 supabase-work-logs.sql 참고
 */
export const workLogDigests = pgTable(
  'work_log_digests',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id').notNull(),
    periodType: text('period_type').notNull(), // 'daily' | 'weekly' | 'monthly'
    periodStart: date('period_start').notNull(),
    periodEnd: date('period_end').notNull(),
    summary: text('summary').notNull().default(''),
    review: text('review').notNull().default(''),
    suggestions: jsonb('suggestions').notNull().default([]), // [{ type: 'study'|'think', title, reason }]
    logCount: integer('log_count').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    periodUnique: unique('work_log_digests_user_id_period_type_period_start_key').on(
      t.userId,
      t.periodType,
      t.periodStart,
    ),
  }),
)

/**
 * study_cards — 공부 기록마다 만든 복습 질문과 다음 복습일
 * RLS·CHECK·인덱스는 supabase-study-reviews.sql 참고
 */
export const studyCards = pgTable('study_cards', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull(),
  logId: uuid('log_id')
    .notNull()
    .references(() => workLogs.id, { onDelete: 'cascade' }),
  question: text('question').notNull(),
  step: smallint('step').notNull().default(0), // 0~4 → 1·3·7·16·35일 간격
  dueDate: date('due_date').notNull(),
  isPaused: boolean('is_paused').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
})

/**
 * study_reviews — 복습할 때마다 쓴 답 (질문마다 하루 한 번, 날짜별로 쌓는다)
 * RLS·CHECK·인덱스는 supabase-study-reviews.sql 참고
 */
export const studyReviews = pgTable(
  'study_reviews',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id').notNull(),
    cardId: uuid('card_id')
      .notNull()
      .references(() => studyCards.id, { onDelete: 'cascade' }),
    reviewedOn: date('reviewed_on').notNull(),
    promptType: text('prompt_type').notNull(), // 'recall' | 'improve' | 'apply' | 'limit'
    answer: text('answer').notNull().default(''),
    result: text('result').notNull(), // 'good' | 'fuzzy' | 'forgot'
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    cardDayUnique: unique('study_reviews_card_id_reviewed_on_key').on(t.cardId, t.reviewedOn),
  }),
)
