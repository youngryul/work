-- 포실이펫(pet-api Edge Function)용 젤리 지급 함수
-- Supabase SQL Editor에서 실행 (여러 번 실행해도 안전)
--
-- award_jelly 는 auth.uid() 로 사용자를 정하므로, 연결 키로 들어오는 서버(service_role)는 쓸 수 없다.
-- 본문을 award_jelly_for_user(p_user_id, ...) 로 옮기고 award_jelly 는 auth.uid() 를 넘겨 호출만 한다.
-- 지급 사유·중복 방지·여행 거리 반영 규칙이 한 곳에만 있게 하기 위함.
-- 기존 award_jelly 정의: supabase-farm-trip.sql

CREATE OR REPLACE FUNCTION public.award_jelly_for_user(
  p_user_id uuid,
  p_amount integer,
  p_reason text,
  p_idempotency_key text
)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_balance INTEGER;
  v_inserted BOOLEAN := false;
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION '로그인이 필요합니다.';
  END IF;

  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION '지급 젤리는 1 이상이어야 합니다.';
  END IF;

  IF p_reason NOT IN (
    'task_complete',
    'diary_write',
    'weight_record',
    'weight_goal_reached',
    'farm_refund',
    'five_year_answer',
    'habit_tracker_first_today',
    'recipe_create',
    'step_milestone',
    'farm_crop_request',
    'study_timer'
  ) THEN
    RAISE EXCEPTION '유효하지 않은 지급 사유입니다.';
  END IF;

  IF p_idempotency_key IS NULL OR trim(p_idempotency_key) = '' THEN
    RAISE EXCEPTION 'idempotency_key가 필요합니다.';
  END IF;

  INSERT INTO user_jelly (user_id, balance)
  VALUES (p_user_id, 0)
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO jelly_rewards_log (user_id, amount, reason, idempotency_key)
  VALUES (p_user_id, p_amount, p_reason, trim(p_idempotency_key))
  ON CONFLICT (user_id, idempotency_key) DO NOTHING
  RETURNING true INTO v_inserted;

  IF NOT COALESCE(v_inserted, false) THEN
    SELECT balance INTO v_balance FROM user_jelly WHERE user_id = p_user_id;
    RETURN json_build_object(
      'balance', COALESCE(v_balance, 0),
      'awarded', 0,
      'alreadyAwarded', true
    );
  END IF;

  UPDATE user_jelly
  SET balance = balance + p_amount,
      updated_at = NOW()
  WHERE user_id = p_user_id
  RETURNING balance INTO v_balance;

  -- 여행 처리 오류가 젤리 지급을 막지 않도록 분리한다
  BEGIN
    PERFORM advance_farm_trip(p_user_id, p_reason, p_amount);
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING '여행 거리 반영 실패: %', SQLERRM;
  END;

  RETURN json_build_object(
    'balance', v_balance,
    'awarded', p_amount,
    'alreadyAwarded', false
  );
END;
$function$;

-- 클라이언트용: 로그인한 본인에게만 지급 (시그니처·반환값은 그대로)
CREATE OR REPLACE FUNCTION public.award_jelly(p_amount integer, p_reason text, p_idempotency_key text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  RETURN award_jelly_for_user(auth.uid(), p_amount, p_reason, p_idempotency_key);
END;
$function$;

-- 다른 사용자에게 지급할 수 있는 함수이므로 서버(service_role)만 실행 가능
REVOKE ALL ON FUNCTION public.award_jelly_for_user(uuid, integer, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.award_jelly_for_user(uuid, integer, text, text) TO service_role;
