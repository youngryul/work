-- 논문 노트 ↔ 필기 노트(iPad) 연결
-- 논문 링크의 PDF로 만든 필기 노트를 가리킨다. 필기 노트를 지우면 연결만 끊긴다.
-- supabase-notebooks.sql, supabase-paper-notes.sql 다음에 실행 (Supabase SQL Editor)

ALTER TABLE paper_notes
  ADD COLUMN IF NOT EXISTS notebook_id uuid REFERENCES notebooks(id) ON DELETE SET NULL;
