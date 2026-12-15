-- 업무일지 (업무 + 개인 공부) 테이블
-- 1) work_logs        : 원본 기록. 하루에 여러 건 (Claude 대화 정리, 직접 작성 등)
-- 2) work_log_digests : 매일·주간·월간 AI 정리 (요약 + 점검 + 공부·생각할 방향성)
-- 기존 work_reports / weekly_work_reports / monthly_work_reports 는 화면에서 더 이상 쓰지 않는다.
-- (데이터 보존을 위해 이 파일에서 삭제하지 않음. 필요 없으면 맨 아래 주석을 직접 실행)

-- ===== 1) 원본 기록 =====
CREATE TABLE IF NOT EXISTS work_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  log_date date NOT NULL DEFAULT CURRENT_DATE,
  kind text NOT NULL DEFAULT 'work' CHECK (kind IN ('work', 'study')),  -- 업무 / 개인 공부
  title text NOT NULL,
  summary text NOT NULL DEFAULT '',          -- 마크다운 (한 일 / 결정·알게 된 것 / 다음 할 일)
  links jsonb NOT NULL DEFAULT '[]',         -- [{ "label": "상세 설계", "url": "https://..." }]
  tags text[] NOT NULL DEFAULT '{}',
  source text NOT NULL DEFAULT 'web' CHECK (source IN ('web', 'claude_ai', 'claude_code')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE work_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "work_logs: 본인만 CRUD" ON work_logs;
CREATE POLICY "work_logs: 본인만 CRUD" ON work_logs
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_work_logs_user_date ON work_logs(user_id, log_date DESC);
CREATE INDEX IF NOT EXISTS idx_work_logs_tags ON work_logs USING gin(tags);

-- ===== 2) 기간별 AI 정리 =====
CREATE TABLE IF NOT EXISTS work_log_digests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  period_type text NOT NULL CHECK (period_type IN ('daily', 'weekly', 'monthly')),
  period_start date NOT NULL,
  period_end date NOT NULL,
  summary text NOT NULL DEFAULT '',          -- 마크다운 요약
  review text NOT NULL DEFAULT '',           -- 마크다운 점검 (잘한 점 / 빠진 점 / 반복되는 패턴)
  suggestions jsonb NOT NULL DEFAULT '[]',   -- [{ "type": "study"|"think", "title": "...", "reason": "..." }]
  log_count int NOT NULL DEFAULT 0,          -- 정리할 때 읽은 기록 수 (새 기록이 생겼는지 비교용)
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, period_type, period_start)
);

ALTER TABLE work_log_digests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "work_log_digests: 본인만 CRUD" ON work_log_digests;
CREATE POLICY "work_log_digests: 본인만 CRUD" ON work_log_digests
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- ===== updated_at 자동 갱신 =====
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS work_logs_updated_at ON work_logs;
CREATE TRIGGER work_logs_updated_at
  BEFORE UPDATE ON work_logs
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS work_log_digests_updated_at ON work_log_digests;
CREATE TRIGGER work_log_digests_updated_at
  BEFORE UPDATE ON work_log_digests
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ===== (선택) 기존 업무일지 테이블 정리 =====
-- 예전 데이터가 필요 없다고 확인한 뒤에만 직접 실행하세요. 되돌릴 수 없습니다.
-- DROP TABLE IF EXISTS work_reports;
-- DROP TABLE IF EXISTS weekly_work_reports;
-- DROP TABLE IF EXISTS monthly_work_reports;
