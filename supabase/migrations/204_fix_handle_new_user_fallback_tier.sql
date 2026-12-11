-- Migration 204: Fix handle_new_user trigger fallback subscription tier
--
-- Bug: migration 168 set the fallback tier (for emails blocked by trial_emails dedup)
-- to 'basic'. Migration 202 introduced the 3-tier model where 'basic' = paid 3,999 Ft/month.
-- The fallback should be 'free' (the free unpaid tier), not 'basic' (paid).
--
-- This affects users who register with an email that already exists in trial_emails
-- (i.e. the email was used to start a trial before). They were incorrectly getting
-- subscription_tier = 'basic' (paid) instead of 'free' (unpaid).
--
-- Fix: replace ELSE 'basic' with ELSE 'free' in the trigger's subscription_tier assignment.

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_display_name      TEXT;
  v_role              TEXT;
  v_collective_id     UUID;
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
  v_role              := COALESCE(NEW.raw_user_meta_data->>'role', 'user');
  v_collective_id     := NULLIF(NEW.raw_user_meta_data->>'collective_id', '')::UUID;
  v_gdpr_consented_at := NULLIF(NEW.raw_user_meta_data->>'gdpr_consented_at', '')::TIMESTAMPTZ;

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

  v_gets_trial := v_role = 'user' AND EXISTS (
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
    v_role,
    NEW.email,
    COALESCE((NEW.raw_user_meta_data->>'must_change_password')::boolean, FALSE),
    v_gdpr_consented_at,
    v_collective_id,
    CASE WHEN v_gets_trial THEN 'trial' ELSE 'free' END,
    CASE WHEN v_gets_trial THEN NOW()                ELSE NULL END,
    CASE WHEN v_gets_trial THEN NOW() + (v_trial_days || ' days')::INTERVAL ELSE NULL END
  )
  ON CONFLICT (id) DO UPDATE SET
    display_name         = EXCLUDED.display_name,
    role                 = EXCLUDED.role,
    email                = EXCLUDED.email,
    must_change_password = EXCLUDED.must_change_password,
    gdpr_consented_at    = COALESCE(profiles.gdpr_consented_at, EXCLUDED.gdpr_consented_at),
    active_collective_id = COALESCE(profiles.active_collective_id, EXCLUDED.active_collective_id);

  -- Create inclusive collective for trial users (seed docs created at onboarding)
  IF v_gets_trial AND v_role = 'user' THEN
    v_inclusive_id := gen_random_uuid();
    INSERT INTO public.collectives (id, name, is_inclusive, status, collective_tier, subscription_status)
    VALUES (v_inclusive_id, v_display_name || ' Csapata', TRUE, 'active', 'xs', 'active');
    INSERT INTO public.collective_members (collective_id, user_id, role, status)
    VALUES (v_inclusive_id, NEW.id, 'owner', 'active');
  END IF;

  -- Join collective if invited via metadata link
  IF v_collective_id IS NOT NULL AND v_role != 'superadmin' THEN
    INSERT INTO public.collective_members (collective_id, user_id, role, status)
    VALUES (v_collective_id, NEW.id, 'contributor', 'active')
    ON CONFLICT (collective_id, user_id) DO NOTHING;
  END IF;

  RETURN NEW;

EXCEPTION WHEN OTHERS THEN
  RAISE LOG 'handle_new_user failed for %: %', NEW.email, SQLERRM;
  RETURN NEW;
END;
$$;
