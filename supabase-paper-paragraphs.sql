-- 논문 노트 2단계: 본문 문단(원문·번역) + 읽기 진행률
-- supabase-paper-notes.sql 다음에 실행 (Supabase SQL Editor)

-- 논문 본문 문단 — 한 번 추출·번역한 결과를 저장해 다시 쓴다
CREATE TABLE IF NOT EXISTS paper_paragraphs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  paper_note_id uuid NOT NULL REFERENCES paper_notes(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  idx integer NOT NULL,                    -- 문단 순서 (0부터) — 읽은 위치·책갈피 기준
  kind text NOT NULL DEFAULT 'paragraph' CHECK (kind IN ('heading', 'paragraph')),
  page integer,                            -- PDF 쪽 번호 (1부터, PDF에서 추출했을 때만) — iPad 필기와 맞춰 보기용
  original text NOT NULL,
  translated text,                         -- NULL = 아직 번역 안 됨
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (paper_note_id, idx)
);

ALTER TABLE paper_paragraphs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "paper_paragraphs: 본인만 CRUD" ON paper_paragraphs;
CREATE POLICY "paper_paragraphs: 본인만 CRUD" ON paper_paragraphs
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_paper_paragraphs_note ON paper_paragraphs(paper_note_id, idx);

-- 논문 노트: 본문 출처·문단 수·읽기 위치
ALTER TABLE paper_notes
  ADD COLUMN IF NOT EXISTS text_source text CHECK (text_source IN ('arxiv_html', 'pdf')),
  ADD COLUMN IF NOT EXISTS paragraph_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS translated_at timestamptz,          -- 전체 번역을 마친 시각 (토큰 차감 기준)
  ADD COLUMN IF NOT EXISTS read_position integer NOT NULL DEFAULT 0,   -- 마지막으로 보던 문단 idx
  ADD COLUMN IF NOT EXISTS read_progress smallint NOT NULL DEFAULT 0
    CHECK (read_progress BETWEEN 0 AND 100),                   -- 가장 멀리 읽은 위치 (%)
  ADD COLUMN IF NOT EXISTS bookmark_idx integer;               -- '여기까지 읽음' 책갈피 문단 idx
