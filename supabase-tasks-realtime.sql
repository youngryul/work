-- 오늘 할 일 Realtime 반영 (포실이펫에서 완료한 할 일이 웹에 바로 보이도록)
-- Supabase SQL Editor에서 실행
-- RLS가 Realtime에도 적용되므로 사용자는 본인 행 변경만 받음

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'tasks'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.tasks;
  END IF;
END $$;
