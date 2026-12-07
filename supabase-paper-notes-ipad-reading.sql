-- 논문 노트: iPad 필기 노트에서 읽은 쪽 기록
-- iPad 앱이 논문 PDF로 만든 필기 노트를 넘길 때마다 저장한다. 웹 논문 보기 화면에 웹 진행률과 함께 보여준다.
-- supabase-paper-notes-notebook.sql 다음에 실행 (Supabase SQL Editor)

ALTER TABLE paper_notes
  ADD COLUMN IF NOT EXISTS ipad_page integer,          -- 마지막으로 본 PDF 쪽 (1부터)
  ADD COLUMN IF NOT EXISTS ipad_max_page integer,      -- 가장 멀리 본 PDF 쪽
  ADD COLUMN IF NOT EXISTS ipad_page_count integer,    -- PDF 전체 쪽수
  ADD COLUMN IF NOT EXISTS ipad_read_at timestamptz;   -- 마지막으로 iPad에서 본 시각
