-- 포실이 메이트 리포트 (매일 브리핑 · 월요일 주간 리뷰)
-- Supabase SQL Editor에서 실행 (여러 번 실행해도 안전)

-- ---------------------------------------------------------------------------
-- 테이블
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.posili_mate_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users (id) ON DELETE CASCADE,
  -- 'daily' (전날 요약) | 'weekly' (지난주 리뷰)
  report_type TEXT NOT NULL CHECK (report_type IN ('daily', 'weekly')),
  -- daily: 브리핑한 날 'YYYY-MM-DD' / weekly: 리뷰를 보여준 월요일 'YYYY-MM-DD'
  period_key TEXT NOT NULL,
  -- 앱이 계산한 통계 (다시 볼 때 같은 내용을 보여주기 위해 저장)
  stats JSONB NOT NULL DEFAULT '{}'::jsonb,
  -- 주간 리뷰에서 사용자가 요청했을 때만 채워지는 AI 코칭 결과
  ai_comment JSONB,
  -- 팝업을 닫은 시각 (NULL 이면 아직 확인 안 함 → 다음 접속 때 다시 표시)
  seen_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, report_type, period_key)
);

COMMENT ON TABLE public.posili_mate_reports IS '포실이 메이트 매일 브리핑·주간 리뷰 기록';

CREATE INDEX IF NOT EXISTS posili_mate_reports_user_type_idx
  ON public.posili_mate_reports (user_id, report_type, period_key DESC);

-- ---------------------------------------------------------------------------
-- RLS: 본인 기록만 조회·추가·수정
-- ---------------------------------------------------------------------------

ALTER TABLE public.posili_mate_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS posili_mate_reports_select ON public.posili_mate_reports;
CREATE POLICY posili_mate_reports_select ON public.posili_mate_reports
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS posili_mate_reports_insert ON public.posili_mate_reports;
CREATE POLICY posili_mate_reports_insert ON public.posili_mate_reports
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS posili_mate_reports_update ON public.posili_mate_reports;
CREATE POLICY posili_mate_reports_update ON public.posili_mate_reports
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
