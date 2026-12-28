-- Migration 241: clients are never shared (GDPR), so the sharing table goes.
-- No CASCADE: an unknown dependency should make this fail.
DROP TABLE IF EXISTS public.client_collective_shares;
NOTIFY pgrst, 'reload schema';
