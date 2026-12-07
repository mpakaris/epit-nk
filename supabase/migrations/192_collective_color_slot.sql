-- Assign each collective a permanent color slot so the UI can show
-- a unique, stable color per collective regardless of UUID hash collisions.

ALTER TABLE public.collectives
  ADD COLUMN IF NOT EXISTS color_slot SMALLINT;

-- Backfill existing collectives: sequential slot per owner by creation order.
WITH ranked AS (
  SELECT
    c.id,
    (ROW_NUMBER() OVER (
      PARTITION BY cm.user_id
      ORDER BY c.created_at, c.id
    ) - 1)::SMALLINT AS slot
  FROM public.collectives c
  JOIN public.collective_members cm
    ON cm.collective_id = c.id AND cm.role = 'owner'
)
UPDATE public.collectives c
SET color_slot = r.slot
FROM ranked r
WHERE c.id = r.id AND c.color_slot IS NULL;
