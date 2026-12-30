-- 대학원 성적 (시간표 화면)
-- Supabase SQL Editor에서 실행 (여러 번 실행해도 안전)

-- ---------------------------------------------------------------------------
-- 테이블: 학기·과목마다 한 줄. 줄이 없으면 '미입력'
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.graduate_grades (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users (id) ON DELETE CASCADE,
  -- 예: '2026-2'
  semester_id TEXT NOT NULL,
  -- 예: '세계문학탐구' (graduate_notes와 같은 과목명)
  subject_name TEXT NOT NULL,
  grade TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, semester_id, subject_name)
);

-- 등급 목록 (테이블이 이미 있어도 다시 실행하면 최신 목록으로 바뀐다)
ALTER TABLE public.graduate_grades DROP CONSTRAINT IF EXISTS graduate_grades_grade_check;
ALTER TABLE public.graduate_grades ADD CONSTRAINT graduate_grades_grade_check
  CHECK (grade IN (
    'A+', 'A0', 'A-', 'B+', 'B0', 'B-', 'C+', 'C0', 'C-', 'D+', 'D0', 'D-', 'F', 'P', 'NP'
  ));

COMMENT ON TABLE public.graduate_grades IS '대학원 과목별 성적';

-- ---------------------------------------------------------------------------
-- RLS: 본인 성적만 조회·추가·수정·삭제
-- ---------------------------------------------------------------------------

ALTER TABLE public.graduate_grades ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS graduate_grades_select ON public.graduate_grades;
CREATE POLICY graduate_grades_select ON public.graduate_grades
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS graduate_grades_insert ON public.graduate_grades;
CREATE POLICY graduate_grades_insert ON public.graduate_grades
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS graduate_grades_update ON public.graduate_grades;
CREATE POLICY graduate_grades_update ON public.graduate_grades
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS graduate_grades_delete ON public.graduate_grades;
CREATE POLICY graduate_grades_delete ON public.graduate_grades
  FOR DELETE USING (auth.uid() = user_id);
