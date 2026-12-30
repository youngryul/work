-- 일기 임시 글 (저장하지 않은 글을 다른 기기에서도 이어 쓰기)
-- Supabase SQL Editor에서 실행 (여러 번 실행해도 안전)

-- ---------------------------------------------------------------------------
-- 테이블: 날짜마다 한 줄. 일기를 저장하거나 임시 글을 버리면 지운다
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.diary_drafts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users (id) ON DELETE CASCADE,
  date DATE NOT NULL,
  content TEXT NOT NULL,
  -- 글을 고치기 시작할 때 저장돼 있던 일기 (그 사이 일기가 바뀌었는지 판단)
  base TEXT NOT NULL DEFAULT '',
  -- 고칠 때마다 바뀌는 판 번호 (다른 기기가 쓴 글을 덮어쓰지 않도록 비교)
  rev TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, date)
);

COMMENT ON TABLE public.diary_drafts IS '일기 임시 글 (저장 전, 기기 간 공유)';

-- ---------------------------------------------------------------------------
-- RLS: 본인 임시 글만 조회·추가·수정·삭제
-- ---------------------------------------------------------------------------

ALTER TABLE public.diary_drafts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS diary_drafts_select ON public.diary_drafts;
CREATE POLICY diary_drafts_select ON public.diary_drafts
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS diary_drafts_insert ON public.diary_drafts;
CREATE POLICY diary_drafts_insert ON public.diary_drafts
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS diary_drafts_update ON public.diary_drafts;
CREATE POLICY diary_drafts_update ON public.diary_drafts
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS diary_drafts_delete ON public.diary_drafts;
CREATE POLICY diary_drafts_delete ON public.diary_drafts
  FOR DELETE USING (auth.uid() = user_id);
