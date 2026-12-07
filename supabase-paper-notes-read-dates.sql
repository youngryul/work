-- 논문 노트: 1·2·3차 읽은 날짜
-- 형식: { "1": "2026-12-07", "2": "2026-12-09", "3": "..." }
-- supabase-paper-notes.sql을 이미 실행했다면 이 파일만 실행 (Supabase SQL Editor)

ALTER TABLE paper_notes ADD COLUMN IF NOT EXISTS read_dates jsonb NOT NULL DEFAULT '{}';
