-- Migration 233: a deleted account's sign-in row stays in auth.users (banned), so it is the list of
-- addresses that may not register again. This lets the server ask whether an address is on it.
-- To take an address off the list, remove or change that auth user by hand.

CREATE OR REPLACE FUNCTION public.deleted_account_id(p_email text)
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT u.id FROM auth.users u JOIN public.profiles p ON p.id = u.id
  WHERE p.deleted_at IS NOT NULL AND lower(u.email) = lower(trim(p_email))
  LIMIT 1
$$;

REVOKE ALL ON FUNCTION public.deleted_account_id(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.deleted_account_id(text) TO service_role;
NOTIFY pgrst, 'reload schema';
