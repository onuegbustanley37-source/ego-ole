-- EGO OLE: Strict Public Store Visibility Columns Migration (Idempotent)
-- Ensures public.stalls stores explicit approval_status and is_active columns.
-- Public visibility rule: approval_status = 'approved' AND is_active = true.
-- Does NOT delete or modify existing stall content.

ALTER TABLE IF EXISTS public.stalls
  ADD COLUMN IF NOT EXISTS approval_status text,
  ADD COLUMN IF NOT EXISTS is_active boolean,
  ADD COLUMN IF NOT EXISTS rejection_reason text NOT NULL DEFAULT '';

-- Backfill existing stalls cleanly without exposing pending/suspended/rejected stores:
UPDATE public.stalls
SET
  approval_status = CASE
    WHEN lower(coalesce(approval_status, '')) IN ('approved', 'pending', 'rejected')
      THEN lower(approval_status)
    WHEN lower(coalesce(status, '')) = 'active' THEN 'approved'
    ELSE 'pending'
  END,
  is_active = CASE
    WHEN is_active IS NOT NULL THEN is_active
    WHEN lower(coalesce(status, '')) = 'active'
      AND lower(coalesce(approval_status, 'approved')) NOT IN ('pending', 'rejected')
      THEN true
    ELSE false
  END
WHERE approval_status IS NULL OR is_active IS NULL;

ALTER TABLE IF EXISTS public.stalls
  ALTER COLUMN approval_status SET DEFAULT 'pending',
  ALTER COLUMN approval_status SET NOT NULL,
  ALTER COLUMN is_active SET DEFAULT false,
  ALTER COLUMN is_active SET NOT NULL;

-- Index for fast public marketplace queries (approval_status = 'approved' AND is_active = true)
CREATE INDEX IF NOT EXISTS idx_stalls_public_visibility
  ON public.stalls (approval_status, is_active);
