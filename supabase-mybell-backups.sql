-- 마이벨 서버 백업 (Supabase 대시보드 → SQL Editor에서 실행)
--
-- id와 data는 브라우저에서 백업 코드로 만든 값이다. 코드 원문은 서버로 보내지 않는다.
-- 테이블 직접 접근은 막고 아래 두 RPC로만 읽고 쓴다.
-- 백업 코드가 짧아 추측에 약하므로, 없는 코드 조회·새 코드 등록은 IP당 10분에 30회로 제한한다.

CREATE TABLE IF NOT EXISTS public.mybell_backups (
  id text PRIMARY KEY CHECK (id ~ '^[0-9a-f]{64}$'),
  data text NOT NULL CHECK (char_length(data) <= 2000000),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.mybell_backup_attempts (
  client text NOT NULL,
  attempted_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS mybell_backup_attempts_client_idx
  ON public.mybell_backup_attempts (client, attempted_at);

-- 정책을 만들지 않으므로 anon/authenticated는 테이블을 직접 읽거나 쓸 수 없다.
ALTER TABLE public.mybell_backups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mybell_backup_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.mybell_backups FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.mybell_backup_attempts FROM PUBLIC, anon, authenticated;

-- 요청자 IP의 해시. 같은 요청자의 동시 요청은 잠금으로 줄 세워 제한 우회를 막는다.
CREATE OR REPLACE FUNCTION public.mybell_backup_client()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_headers json := NULLIF(current_setting('request.headers', true), '')::json;
  v_client text;
BEGIN
  v_client := encode(sha256(convert_to(COALESCE(
    v_headers ->> 'cf-connecting-ip',
    split_part(v_headers ->> 'x-forwarded-for', ',', 1),
    'unknown'
  ), 'UTF8')), 'hex');
  PERFORM pg_advisory_xact_lock(hashtextextended(v_client, 0));
  DELETE FROM public.mybell_backup_attempts
  WHERE attempted_at < now() - interval '10 minutes';
  RETURN v_client;
END;
$$;

-- 반환: {"status": "ok", "data", "updated_at"} | {"status": "not_found"} | {"status": "limited"}
CREATE OR REPLACE FUNCTION public.load_mybell_backup(p_id text)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_client text := public.mybell_backup_client();
  v_row public.mybell_backups%ROWTYPE;
BEGIN
  IF (SELECT count(*) FROM public.mybell_backup_attempts WHERE client = v_client) >= 30 THEN
    RETURN json_build_object('status', 'limited');
  END IF;

  SELECT * INTO v_row FROM public.mybell_backups WHERE id = p_id;
  IF NOT FOUND THEN
    INSERT INTO public.mybell_backup_attempts (client) VALUES (v_client);
    RETURN json_build_object('status', 'not_found');
  END IF;

  RETURN json_build_object('status', 'ok', 'data', v_row.data, 'updated_at', v_row.updated_at);
END;
$$;

-- p_previous_id: 이 브라우저가 쓰던 코드의 id (없으면 NULL)
--   p_id와 같으면 덮어쓰고, 다르면 새 코드로 옮기면서 이전 백업을 지운다.
-- 반환: 'ok' | 'taken' (이미 사용 중인 코드) | 'limited'
CREATE OR REPLACE FUNCTION public.save_mybell_backup(p_id text, p_data text, p_previous_id text DEFAULT NULL)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_client text := public.mybell_backup_client();
BEGIN
  IF (SELECT count(*) FROM public.mybell_backup_attempts WHERE client = v_client) >= 30 THEN
    RETURN 'limited';
  END IF;

  IF p_id = p_previous_id THEN
    UPDATE public.mybell_backups SET data = p_data, updated_at = now() WHERE id = p_id;
    IF FOUND THEN
      RETURN 'ok';
    END IF;
  END IF;

  INSERT INTO public.mybell_backup_attempts (client) VALUES (v_client);
  INSERT INTO public.mybell_backups (id, data) VALUES (p_id, p_data)
  ON CONFLICT (id) DO NOTHING;
  IF NOT FOUND THEN
    RETURN 'taken';
  END IF;

  DELETE FROM public.mybell_backups WHERE id = p_previous_id AND id <> p_id;
  RETURN 'ok';
END;
$$;

REVOKE ALL ON FUNCTION public.mybell_backup_client() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.load_mybell_backup(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.save_mybell_backup(text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.load_mybell_backup(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_mybell_backup(text, text, text) TO anon, authenticated;
