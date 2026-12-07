-- 논문 노트 (3단계 읽기법 기반)
-- 양식: 문제 / 방법 / 평가 방식 / 내 연구에 쓸 점 / 한계 + 5C(유형·맥락·타당성·기여·명료성)
-- 목록·색인에 쓰는 값은 컬럼으로, 긴 본문은 sections(jsonb)에 저장한다.
-- Supabase SQL Editor에서 실행

CREATE TABLE IF NOT EXISTS paper_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL DEFAULT '',
  authors text NOT NULL DEFAULT '',
  venue text NOT NULL DEFAULT '',          -- 학회·저널
  pub_year integer,                         -- 발표 연도
  url text NOT NULL DEFAULT '',
  -- 완료한 읽기 단계 (0 = 아직 안 읽음, 1~3 = 해당 차수까지 완료)
  read_stage smallint NOT NULL DEFAULT 0 CHECK (read_stage BETWEEN 0 AND 3),
  -- 차수별 읽은 날짜 { "1": "YYYY-MM-DD", "2": ..., "3": ... }
  read_dates jsonb NOT NULL DEFAULT '{}',
  -- 다음 할 일: continue(계속) | background(배경 공부 후 재도전) | drop(내려놓기)
  next_action text CHECK (next_action IN ('continue', 'background', 'drop')),
  -- 유형(Category): measurement(측정 연구) | analysis(기존 시스템 분석) | prototype(프로토타입) | survey(서베이) | other
  paper_type text CHECK (paper_type IN ('measurement', 'analysis', 'prototype', 'survey', 'other')),
  -- 내 연구 이름 (예: 'AGORA') — 여러 연구를 구분·필터링하는 용도
  research_topic text NOT NULL DEFAULT '',
  -- 내 연구 관련도 (0 = 미평가, 1~5)
  relevance smallint NOT NULL DEFAULT 0 CHECK (relevance BETWEEN 0 AND 5),
  -- 명료성(Clarity) 별점 (0 = 미평가, 1~5)
  clarity smallint NOT NULL DEFAULT 0 CHECK (clarity BETWEEN 0 AND 5),
  summary text NOT NULL DEFAULT '',         -- 한 줄 요약
  -- 문헌 조사용 색인: 반복 인용되는 논문·저자 찾기 (줄바꿈 또는 쉼표로 구분)
  cited_papers text NOT NULL DEFAULT '',
  key_authors text NOT NULL DEFAULT '',
  -- 섹션 본문 { problem, method, contributions, theory, evaluation, evidence, use_direct, use_adapt,
  --             follow_up, limits_stated, assumptions, weaknesses, related, terms, questions, clarity_note,
  --             figure_check: { axis, error_bars, significant } }
  sections jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- RLS: 본인만 CRUD
ALTER TABLE paper_notes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "paper_notes: 본인만 CRUD" ON paper_notes;
CREATE POLICY "paper_notes: 본인만 CRUD" ON paper_notes
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- 인덱스
CREATE INDEX IF NOT EXISTS idx_paper_notes_user ON paper_notes(user_id, updated_at DESC);

-- updated_at 자동 갱신 (함수는 다른 마이그레이션과 동일)
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS paper_notes_updated_at ON paper_notes;
CREATE TRIGGER paper_notes_updated_at
  BEFORE UPDATE ON paper_notes
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();
