-- 포실이 MCP: 연결 키별 일기 읽기 허용
-- 기본값은 꺼짐. 이미 발급된 키와 다른 사용자의 키도 직접 켜기 전에는 일기를 읽을 수 없다.
-- 실행: Supabase SQL Editor (여러 번 실행해도 안전). 웹·함수 배포보다 먼저 실행한다.

ALTER TABLE mcp_connections
  ADD COLUMN IF NOT EXISTS allow_diary boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN mcp_connections.allow_diary IS '이 키로 연결한 Claude 가 일기를 읽을 수 있는지 (기본 꺼짐)';

-- 일기 읽기 허용 켜기/끄기 (본인의 사용 중인 키만)
CREATE OR REPLACE FUNCTION set_mcp_diary_access(p_id uuid, p_allow boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION '로그인이 필요합니다.';
  END IF;

  UPDATE mcp_connections
  SET allow_diary = coalesce(p_allow, false)
  WHERE id = p_id AND user_id = auth.uid() AND revoked_at IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION '설정할 키를 찾을 수 없습니다.';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION set_mcp_diary_access(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION set_mcp_diary_access(uuid, boolean) TO authenticated;
