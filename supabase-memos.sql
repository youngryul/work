-- 메모 (포실이펫 포스트잇)
-- 포실이펫에서 쓴 메모를 pet-api 가 저장하고, 웹 '메모' 화면에서는 보기만 한다.
-- Supabase SQL Editor에서 실행 (여러 번 실행해도 안전)

CREATE TABLE IF NOT EXISTS public.memos (
  -- 펫이 만든 uuid. pet-api 는 service role 로 RLS 를 우회하므로,
  -- 다른 사용자의 같은 id 를 덮어쓰지 못하게 기본 키에 user_id 를 함께 넣는다
  id uuid NOT NULL,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  content text NOT NULL DEFAULT '' CHECK (char_length(content) <= 20000),
  color text NOT NULL DEFAULT 'yellow'
    CHECK (color IN ('yellow', 'green', 'pink', 'purple', 'blue', 'gray')),
  created_at timestamptz NOT NULL DEFAULT now(),
  -- 펫에서 마지막으로 고친 시각 (서버에 도착한 시각이 아님)
  updated_at timestamptz NOT NULL DEFAULT now(),
  -- 휴지통에 넣은 시각. 30일이 지나면 pet-api 가 다음 삭제 요청 때 완전히 지운다
  deleted_at timestamptz,
  PRIMARY KEY (user_id, id)
);

COMMENT ON TABLE public.memos IS '포실이펫 메모 (웹은 보기 전용)';

CREATE INDEX IF NOT EXISTS idx_memos_user_updated ON public.memos(user_id, updated_at DESC);

-- RLS: 본인 메모 조회만 허용 (쓰기는 pet-api 의 service role 만)
ALTER TABLE public.memos ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "memos: select own" ON public.memos;
CREATE POLICY "memos: select own" ON public.memos
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));

-- Realtime: 펫에서 쓴 메모가 웹에 바로 보이도록
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'memos'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.memos;
  END IF;
END $$;
