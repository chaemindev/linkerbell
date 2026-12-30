-- 마이벨 공유 코드 (Supabase 대시보드 → SQL Editor에서 실행)
--
-- 전제: `supabase-mybell-backups.sql` 실행 후 이 파일을 실행하세요. (횟수 제한을 함께 쓴다)
-- 저장 코드와 별개의 테이블이라 공유 코드로는 저장본을 읽거나 바꿀 수 없다.
-- 한 번 만든 공유는 수정할 수 없고 30일 뒤 만료된다.

CREATE TABLE IF NOT EXISTS public.mybell_shares (
  id text PRIMARY KEY CHECK (id ~ '^[0-9a-f]{64}$'),
  data text NOT NULL CHECK (char_length(data) <= 2000000),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 정책을 만들지 않으므로 anon/authenticated는 아래 두 RPC로만 접근할 수 있다.
ALTER TABLE public.mybell_shares ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.mybell_shares FROM PUBLIC, anon, authenticated;

-- 반환: 'ok' | 'taken' (이미 사용 중인 코드) | 'limited'
CREATE OR REPLACE FUNCTION public.create_mybell_share(p_id text, p_data text)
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

  DELETE FROM public.mybell_shares WHERE created_at < now() - interval '30 days';
  INSERT INTO public.mybell_backup_attempts (client) VALUES (v_client);
  INSERT INTO public.mybell_shares (id, data) VALUES (p_id, p_data)
  ON CONFLICT (id) DO NOTHING;
  IF NOT FOUND THEN
    RETURN 'taken';
  END IF;
  RETURN 'ok';
END;
$$;

-- 반환: {"status": "ok", "data"} | {"status": "not_found"} | {"status": "limited"}
CREATE OR REPLACE FUNCTION public.load_mybell_share(p_id text)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_client text := public.mybell_backup_client();
  v_data text;
BEGIN
  IF (SELECT count(*) FROM public.mybell_backup_attempts WHERE client = v_client) >= 30 THEN
    RETURN json_build_object('status', 'limited');
  END IF;

  SELECT data INTO v_data FROM public.mybell_shares
  WHERE id = p_id AND created_at >= now() - interval '30 days';
  IF NOT FOUND THEN
    INSERT INTO public.mybell_backup_attempts (client) VALUES (v_client);
    RETURN json_build_object('status', 'not_found');
  END IF;

  RETURN json_build_object('status', 'ok', 'data', v_data);
END;
$$;

REVOKE ALL ON FUNCTION public.create_mybell_share(text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.load_mybell_share(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_mybell_share(text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.load_mybell_share(text) TO anon, authenticated;
