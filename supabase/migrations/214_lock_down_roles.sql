-- Migration 214: close privilege escalation through signup metadata and direct table access.
--
-- Before applying, save the live definitions for comparison:
--   SELECT pg_get_functiondef('public.handle_new_user'::regproc);
--   SELECT * FROM pg_policies WHERE schemaname = 'public';
-- Apply this BEFORE deploying the matching admin routes. It changes no existing rows.
-- It does not undo past abuse: check profiles.role by hand.

BEGIN;
SET LOCAL lock_timeout = '5s';

-- 1. New accounts are always plain users with no collective.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_display_name      TEXT;
  v_gdpr_consented_at TIMESTAMPTZ;
  v_trial_days        INTEGER := 14;
  v_gets_trial        BOOLEAN := FALSE;
  v_inclusive_id      UUID;
BEGIN
  v_display_name := COALESCE(
    NEW.raw_user_meta_data->>'display_name',
    NEW.raw_user_meta_data->>'full_name',
    NEW.raw_user_meta_data->>'name',
    split_part(NEW.email, '@', 1)
  );
  -- role and collective_id are never read from metadata: the signup client controls it.
  -- Admin routes set them afterwards with the service role.
  BEGIN
    v_gdpr_consented_at := NULLIF(NEW.raw_user_meta_data->>'gdpr_consented_at', '')::TIMESTAMPTZ;
  EXCEPTION WHEN OTHERS THEN
    v_gdpr_consented_at := NULL;
  END;

  BEGIN
    SELECT value::INTEGER INTO v_trial_days
    FROM public.pricing_config WHERE key = 'trial_days';
  EXCEPTION WHEN OTHERS THEN
    v_trial_days := 14;
  END;
  v_trial_days := COALESCE(v_trial_days, 14);

  -- Claim the email slot for trial dedup
  INSERT INTO public.trial_emails (email, user_id, trial_started_at)
  VALUES (NEW.email, NEW.id, NOW())
  ON CONFLICT (email) DO NOTHING;

  v_gets_trial := EXISTS (
    SELECT 1 FROM public.trial_emails WHERE email = NEW.email AND user_id = NEW.id
  );

  -- Create profile
  INSERT INTO public.profiles (
    id, display_name, role, email,
    must_change_password, gdpr_consented_at, active_collective_id,
    subscription_tier, trial_started_at, trial_ends_at
  )
  VALUES (
    NEW.id,
    v_display_name,
    'user',
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'must_change_password' = 'true', FALSE),
    v_gdpr_consented_at,
    NULL,
    CASE WHEN v_gets_trial THEN 'trial' ELSE 'free' END,
    CASE WHEN v_gets_trial THEN NOW()                ELSE NULL END,
    CASE WHEN v_gets_trial THEN NOW() + (v_trial_days || ' days')::INTERVAL ELSE NULL END
  )
  ON CONFLICT (id) DO UPDATE SET
    display_name         = EXCLUDED.display_name,
    email                = EXCLUDED.email,
    must_change_password = EXCLUDED.must_change_password,
    gdpr_consented_at    = COALESCE(profiles.gdpr_consented_at, EXCLUDED.gdpr_consented_at);

  -- Create inclusive collective for trial users (seed docs created at onboarding)
  IF v_gets_trial THEN
    v_inclusive_id := gen_random_uuid();
    INSERT INTO public.collectives (id, name, is_inclusive, status, collective_tier, subscription_status)
    VALUES (v_inclusive_id, v_display_name || ' Csapata', TRUE, 'active', 'xs', 'active');
    INSERT INTO public.collective_members (collective_id, user_id, role, status)
    VALUES (v_inclusive_id, NEW.id, 'owner', 'active');
  END IF;

  RETURN NEW;

EXCEPTION WHEN OTHERS THEN
  RAISE LOG 'handle_new_user failed for %: %', NEW.email, SQLERRM;
  RETURN NEW;
END;
$$;

-- 2. Tables that hold roles, billing or tokens: deny direct access.
DO $do$
DECLARE
  t TEXT;
  p RECORD;
BEGIN
  FOREACH t IN ARRAY ARRAY['profiles', 'subscriptions', 'collective_invitations', 'trial_emails',
                           'pricing_config', 'wa_ai_rates', 'wa_ai_rate_history'] LOOP
    CONTINUE WHEN to_regclass('public.' || t) IS NULL;
    FOR p IN SELECT policyname FROM pg_policies
             WHERE schemaname = 'public' AND tablename = t AND permissive = 'PERMISSIVE' LOOP
      EXECUTE format('DROP POLICY %I ON public.%I', p.policyname, t);
    END LOOP;
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS "deny_all_direct_access" ON public.%I', t);
    EXECUTE format('CREATE POLICY "deny_all_direct_access" ON public.%I AS RESTRICTIVE '
                   'FOR ALL TO anon, authenticated USING (false)', t);
  END LOOP;
END $do$;

-- 3. Re-run the revoke of migration 135 for tables created since, and for future ones.
--    service_role (used by the API) is not touched.
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated;

COMMIT;
