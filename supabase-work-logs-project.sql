-- 업무일지 프로젝트별 보기
-- work_logs 에 프로젝트(업무 묶음) 이름을 추가한다. 비워 두면 '프로젝트 없음'으로 본다.
-- 태그(여러 개, 주제어)와 달리 프로젝트는 기록 하나에 하나만 둔다. (예: 'VOC 재현 AI', '포실이', 'AGORA 논문')
-- supabase-work-logs.sql 을 먼저 실행한 뒤 실행하세요.

ALTER TABLE work_logs ADD COLUMN IF NOT EXISTS project text;

-- 프로젝트별 타임라인 조회용
CREATE INDEX IF NOT EXISTS idx_work_logs_user_project ON work_logs(user_id, project, log_date DESC);
