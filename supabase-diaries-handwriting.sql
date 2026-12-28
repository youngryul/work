-- 손글씨 일기: iOS 앱에서 애플 펜슬(또는 손가락)로 쓴 일기의 파일 경로
-- (content에는 손글씨 인식 결과가 저장되어 AI 그림·목록에 그대로 쓰인다)
-- 파일은 비공개 notebooks 버킷의 {user_id}/diary/ 아래에 둔다 (supabase-notebooks.sql이 먼저 적용돼 있어야 함)
-- Supabase SQL Editor에서 실행
ALTER TABLE diaries
  ADD COLUMN IF NOT EXISTS handwriting_drawing_path text,
  ADD COLUMN IF NOT EXISTS handwriting_preview_path text;

COMMENT ON COLUMN diaries.handwriting_drawing_path IS 'PencilKit 획 데이터 Storage 경로 (이어 쓰기용)';
COMMENT ON COLUMN diaries.handwriting_preview_path IS '손글씨 일기 이미지(JPEG) Storage 경로 (보기용)';
