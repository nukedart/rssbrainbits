-- ── Security hardening ────────────────────────────────────────
-- Admin and plan checks must use app_metadata (service role only).
-- user_metadata is editable by the signed-in user and must never grant anything.
--
-- AFTER running this, grant yourself admin again, then sign out and back in:
--   UPDATE auth.users
--   SET raw_app_meta_data = raw_app_meta_data || '{"is_admin": true}'
--   WHERE email = 'your@email.com';
--
-- Plans now come only from app_metadata. Review who has a plan set in user_metadata
-- and copy it across ONLY for accounts you know are genuine:
--   SELECT email, raw_user_meta_data->>'plan' AS user_plan, raw_app_meta_data->>'plan' AS app_plan
--   FROM auth.users WHERE raw_user_meta_data ? 'plan';

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT coalesce((auth.jwt() -> 'app_metadata' ->> 'is_admin') = 'true', false);
$$;

DROP POLICY IF EXISTS "admin_read_all" ON public.analytics_events;
CREATE POLICY "admin_read_all" ON public.analytics_events
  FOR SELECT USING (public.is_admin());

DROP POLICY IF EXISTS "admin_read_subscription_events" ON public.subscription_events;
CREATE POLICY "admin_read_subscription_events" ON public.subscription_events
  FOR SELECT USING (public.is_admin());

DROP POLICY IF EXISTS "admin_insert_config" ON public.app_config;
DROP POLICY IF EXISTS "admin_update_config" ON public.app_config;
DROP POLICY IF EXISTS "admin_delete_config" ON public.app_config;
CREATE POLICY "admin_insert_config" ON public.app_config
  FOR INSERT WITH CHECK (public.is_admin());
CREATE POLICY "admin_update_config" ON public.app_config
  FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "admin_delete_config" ON public.app_config
  FOR DELETE USING (public.is_admin());

DROP POLICY IF EXISTS "admin_all_secrets" ON public.app_secrets;
CREATE POLICY "admin_all_secrets" ON public.app_secrets
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- ── ai_usage: users may read their row, not edit or reset it ──
DROP POLICY IF EXISTS "admin_read_ai_usage" ON public.ai_usage;
CREATE POLICY "admin_read_ai_usage" ON public.ai_usage
  FOR SELECT USING (public.is_admin());
DROP POLICY IF EXISTS "ai_usage_self" ON public.ai_usage;
CREATE POLICY "ai_usage_self" ON public.ai_usage
  FOR SELECT USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.increment_ai_usage(p_user_id UUID, p_date DATE)
RETURNS INTEGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE new_count INTEGER;
BEGIN
  IF auth.uid() IS NULL OR p_user_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'not allowed';
  END IF;
  INSERT INTO public.ai_usage AS u (user_id, date, count)
    VALUES (p_user_id, p_date, 1)
    ON CONFLICT (user_id, date) DO UPDATE SET count = u.count + 1
    RETURNING u.count INTO new_count;
  RETURN new_count;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.increment_ai_usage(UUID, DATE) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.increment_ai_usage(UUID, DATE) TO authenticated;

-- ── Server-side AI ceiling (abuse protection, not the product limit) ──
-- Shared by the summarize Edge Function and the Worker. No policies: only the function writes.
CREATE TABLE IF NOT EXISTS public.ai_quota (
  user_id UUID    NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  date    DATE    NOT NULL,
  count   INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, date)
);
ALTER TABLE public.ai_quota ENABLE ROW LEVEL SECURITY;

-- Counts one AI call for the caller. Returns false once a daily ceiling is reached.
-- Every call counts toward the overall ceiling; free accounts also get 5 summaries a day.
ALTER TABLE public.ai_quota ADD COLUMN IF NOT EXISTS summaries INTEGER NOT NULL DEFAULT 0;

DROP FUNCTION IF EXISTS public.consume_ai_quota();
CREATE OR REPLACE FUNCTION public.consume_ai_quota(p_summary BOOLEAN DEFAULT false)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  pro  BOOLEAN := coalesce(auth.jwt() -> 'app_metadata' ->> 'plan' = 'pro', false);
  cap  INTEGER := CASE WHEN pro THEN 500 ELSE 100 END;
  scap INTEGER := CASE WHEN pro THEN 500 ELSE 5 END;   -- keep in step with src/lib/plan.js
  s    INTEGER := CASE WHEN p_summary THEN 1 ELSE 0 END;
  used INTEGER;
BEGIN
  IF auth.uid() IS NULL THEN RETURN false; END IF;
  INSERT INTO public.ai_quota AS q (user_id, date, count, summaries)
    VALUES (auth.uid(), (now() AT TIME ZONE 'utc')::date, 1, s)
    ON CONFLICT (user_id, date) DO UPDATE SET count = q.count + 1, summaries = q.summaries + s
      WHERE q.count < cap AND q.summaries + s <= scap
    RETURNING q.count INTO used;
  RETURN used IS NOT NULL;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.consume_ai_quota(BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.consume_ai_quota(BOOLEAN) TO authenticated;

-- ── Free-plan row limits (were enforced only in the browser) ──
-- Blocks new rows only; anything already over a limit is left alone.
-- The service role and the SQL editor (no auth.uid()) are not limited.
CREATE OR REPLACE FUNCTION public.enforce_free_limit()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  cap  INTEGER := TG_ARGV[0]::integer;   -- keep in step with src/lib/plan.js
  used INTEGER;
BEGIN
  IF auth.uid() IS NULL OR coalesce(auth.jwt() -> 'app_metadata' ->> 'plan' = 'pro', false) THEN
    RETURN NEW;
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext(TG_TABLE_NAME || NEW.user_id::text));
  EXECUTE format('SELECT count(*) FROM public.%I WHERE user_id = $1', TG_TABLE_NAME)
    INTO used USING NEW.user_id;
  IF used >= cap THEN
    RAISE EXCEPTION 'Free plan limit reached (%). Upgrade to Pro to add more.', cap;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS free_limit ON public.feeds;
CREATE TRIGGER free_limit BEFORE INSERT ON public.feeds
  FOR EACH ROW EXECUTE FUNCTION public.enforce_free_limit('10');
DROP TRIGGER IF EXISTS free_limit ON public.feed_folders;
CREATE TRIGGER free_limit BEFORE INSERT ON public.feed_folders
  FOR EACH ROW EXECUTE FUNCTION public.enforce_free_limit('2');
DROP TRIGGER IF EXISTS free_limit ON public.smart_feeds;
CREATE TRIGGER free_limit BEFORE INSERT ON public.smart_feeds
  FOR EACH ROW EXECUTE FUNCTION public.enforce_free_limit('3');
