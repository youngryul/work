-- 이번 주 한 가지 (오늘 할 일 화면 · 월요일 주간 리뷰)
-- Supabase SQL Editor에서 실행 (여러 번 실행해도 안전)

-- ---------------------------------------------------------------------------
-- 테이블: 한 주에 한 줄
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.weekly_focus (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users (id) ON DELETE CASCADE,
  -- 그 주 월요일 (월을 걸친 주도 한 줄로 다루려고 월·주차 대신 날짜로 저장)
  week_start DATE NOT NULL,
  -- 이번 주에 할 행동 한 가지
  action_text TEXT NOT NULL CHECK (char_length(btrim(action_text)) BETWEEN 1 AND 100),
  -- 이 행동이 향하는 분기 목표 (선택)
  goal_text TEXT CHECK (goal_text IS NULL OR char_length(goal_text) <= 100),
  is_completed BOOLEAN NOT NULL DEFAULT FALSE,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, week_start)
);

COMMENT ON TABLE public.weekly_focus IS '이번 주 한 가지 (주마다 행동 하나)';

-- ---------------------------------------------------------------------------
-- RLS: 본인 기록만 조회·추가·수정
-- ---------------------------------------------------------------------------

ALTER TABLE public.weekly_focus ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS weekly_focus_select ON public.weekly_focus;
CREATE POLICY weekly_focus_select ON public.weekly_focus
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS weekly_focus_insert ON public.weekly_focus;
CREATE POLICY weekly_focus_insert ON public.weekly_focus
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS weekly_focus_update ON public.weekly_focus;
CREATE POLICY weekly_focus_update ON public.weekly_focus
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
