-- 업무일지 기록별 AI 정리
-- 기록 카드마다 "AI로 정리" 버튼으로 만든 결과를 그 기록에 함께 저장한다.
-- 형식: { "summary": "...", "review": "...", "suggestions": [{ "type": "study"|"think", "title": "...", "reason": "..." }],
--         "sourceHash": "기록 내용 해시 (내용이 바뀌었는지 비교)", "generatedAt": "ISO 시각" }
-- 주간·월간 요약은 계속 work_log_digests 를 쓴다. (매일 정리는 더 이상 만들지 않음)
-- supabase-work-logs.sql, supabase-work-logs-project.sql 을 먼저 실행한 뒤 실행하세요.

ALTER TABLE work_logs ADD COLUMN IF NOT EXISTS ai_review jsonb;
