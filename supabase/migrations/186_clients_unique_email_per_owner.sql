-- Prevent duplicate clients with the same email under the same owner.
-- Only applies to non-deleted clients with a non-null email.
--
-- PREREQUISITE: soft-delete any existing duplicate client records first,
-- e.g.:  UPDATE clients SET deleted_at = now()
--        WHERE id = '<duplicate_id>';
-- Then run this migration.

CREATE UNIQUE INDEX IF NOT EXISTS clients_owner_email_uniq
  ON public.clients (owner_id, lower(email))
  WHERE deleted_at IS NULL AND email IS NOT NULL;
