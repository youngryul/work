-- 목표 계획 (목표 화면 · '이번 주 한 가지' 가이드)
-- Supabase SQL Editor에서 실행 (여러 번 실행해도 안전)

CREATE TABLE IF NOT EXISTS public.goal_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users (id) ON DELETE CASCADE,
  -- principle: 한 해의 기준 문장, focus: 분기 집중 목표, goal: 함께 챙길 목표, avoid: 안 할 것
  kind TEXT NOT NULL CHECK (kind IN ('principle', 'focus', 'goal', 'avoid')),
  year SMALLINT NOT NULL CHECK (year BETWEEN 2000 AND 2100),
  -- NULL이면 한 해 내내
  quarter SMALLINT CHECK (quarter BETWEEN 1 AND 4),
  -- weekly_focus.goal_text에 그대로 복사되므로 같은 100자 제한
  title TEXT NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 100),
  -- 매주 해 볼 작은 행동 (한 줄에 하나) → '이번 주 한 가지'에서 추천
  weekly_actions TEXT NOT NULL DEFAULT '' CHECK (char_length(weekly_actions) <= 1000),
  note TEXT NOT NULL DEFAULT '' CHECK (char_length(note) <= 500),
  is_done BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

COMMENT ON TABLE public.goal_plans IS '목표 계획 (기준·분기 목표·안 할 것)';

CREATE INDEX IF NOT EXISTS goal_plans_user_period_idx ON public.goal_plans (user_id, year, quarter);

-- RLS: 본인 계획만
ALTER TABLE public.goal_plans ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS goal_plans_all ON public.goal_plans;
CREATE POLICY goal_plans_all ON public.goal_plans
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
