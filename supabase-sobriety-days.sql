-- 금주 체크 (목표 화면)
-- Supabase SQL Editor에서 실행 (여러 번 실행해도 안전)

-- ---------------------------------------------------------------------------
-- 테이블: 하루에 한 줄. 줄이 없으면 '기록 없음'
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.sobriety_days (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users (id) ON DELETE CASCADE,
  -- 사용자 기기의 현지 날짜
  date DATE NOT NULL,
  -- sober: 안 마심, drank: 마심
  status TEXT NOT NULL CHECK (status IN ('sober', 'drank')),
  -- 마신 날의 짧은 메모 (선택)
  memo TEXT CHECK (memo IS NULL OR char_length(memo) <= 100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, date)
);

COMMENT ON TABLE public.sobriety_days IS '금주 체크 (날짜마다 안 마심·마심)';

-- ---------------------------------------------------------------------------
-- RLS: 본인 기록만 조회·추가·수정·삭제
-- ---------------------------------------------------------------------------

ALTER TABLE public.sobriety_days ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS sobriety_days_select ON public.sobriety_days;
CREATE POLICY sobriety_days_select ON public.sobriety_days
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS sobriety_days_insert ON public.sobriety_days;
CREATE POLICY sobriety_days_insert ON public.sobriety_days
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS sobriety_days_update ON public.sobriety_days;
CREATE POLICY sobriety_days_update ON public.sobriety_days
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS sobriety_days_delete ON public.sobriety_days;
CREATE POLICY sobriety_days_delete ON public.sobriety_days
  FOR DELETE USING (auth.uid() = user_id);
