-- 공부 노트 복습 (떠올리기 질문 + 답 기록)
-- 1) study_cards   : 공부 기록(work_logs, kind = 'study')마다 만든 복습 질문과 다음 복습일
-- 2) study_reviews : 복습할 때마다 쓴 답. 덮어쓰지 않고 쌓아서 생각의 변화를 본다
-- supabase-work-logs.sql 을 먼저 실행한 뒤 Supabase SQL Editor에서 실행 (여러 번 실행해도 안전)

-- 질문 자동 생성을 시도한 시각 (여러 기기에서 같은 기록의 질문을 두 번 만들지 않게 한다)
ALTER TABLE public.work_logs ADD COLUMN IF NOT EXISTS review_prepared_at TIMESTAMPTZ;

-- ---------------------------------------------------------------------------
-- 복습 질문
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.study_cards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users (id) ON DELETE CASCADE,
  log_id UUID NOT NULL REFERENCES public.work_logs (id) ON DELETE CASCADE,
  question TEXT NOT NULL CHECK (char_length(btrim(question)) BETWEEN 1 AND 300),
  -- 복습 단계: 0~4 → 1·3·7·16·35일 간격 (src/utils/studyReview.js)
  step SMALLINT NOT NULL DEFAULT 0 CHECK (step BETWEEN 0 AND 4),
  -- 다음 복습일 (사용자 기기의 현지 날짜)
  due_date DATE NOT NULL,
  -- 쉬는 질문은 복습에 나오지 않는다
  is_paused BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_study_cards_user_due ON public.study_cards (user_id, due_date);
CREATE INDEX IF NOT EXISTS idx_study_cards_log ON public.study_cards (log_id);

-- ---------------------------------------------------------------------------
-- 복습 답 (질문마다 하루 한 번)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.study_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users (id) ON DELETE CASCADE,
  card_id UUID NOT NULL REFERENCES public.study_cards (id) ON DELETE CASCADE,
  reviewed_on DATE NOT NULL,
  -- recall: 떠올리기, improve: 다르게 한다면, apply: 써먹을 곳, limit: 안 통하는 경우
  prompt_type TEXT NOT NULL CHECK (prompt_type IN ('recall', 'improve', 'apply', 'limit')),
  answer TEXT NOT NULL DEFAULT '',
  result TEXT NOT NULL CHECK (result IN ('good', 'fuzzy', 'forgot')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (card_id, reviewed_on)
);

CREATE INDEX IF NOT EXISTS idx_study_reviews_user_date ON public.study_reviews (user_id, reviewed_on DESC);

-- ---------------------------------------------------------------------------
-- RLS: 본인만 CRUD
-- ---------------------------------------------------------------------------

ALTER TABLE public.study_cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_reviews ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "study_cards: 본인만 CRUD" ON public.study_cards;
CREATE POLICY "study_cards: 본인만 CRUD" ON public.study_cards
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "study_reviews: 본인만 CRUD" ON public.study_reviews;
CREATE POLICY "study_reviews: 본인만 CRUD" ON public.study_reviews
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
