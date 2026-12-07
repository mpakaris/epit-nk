-- Migration 189: payment robustness
-- 1. Unique partial index — prevents duplicate inclusive collective per owner
--    (race condition when grantPremium fires multiple times simultaneously)
CREATE UNIQUE INDEX IF NOT EXISTS idx_collectives_inclusive_per_owner
  ON collectives (owner_id)
  WHERE is_inclusive = true AND deleted_at IS NULL;

-- 2. Clean up stale ch_ (checkout ID) rows from subscriptions table.
--    checkout.completed was incorrectly storing the checkout ID as creem_subscription_id.
--    These are placeholder rows superseded by the sub_ row from subscription.active.
--    Safe to delete: if the user has a matching sub_ row, the ch_ row is redundant.
DELETE FROM subscriptions s
WHERE s.creem_subscription_id LIKE 'ch_%'
  AND EXISTS (
    SELECT 1 FROM subscriptions s2
    WHERE s2.user_id = s.user_id
      AND s2.product_family = s.product_family
      AND s2.creem_subscription_id LIKE 'sub_%'
      AND s2.status IN ('active', 'trialing', 'scheduled_cancel')
  );
