-- =========================================================================
-- EGO OLE? — Fix push_logs foreign key constraint error (Option 1)
-- Run once in Supabase SQL Editor if you also want to remove the strict FK
-- constraint at the database level.
-- Safe & idempotent: does NOT affect OneSignal, sw.js, or push_subscriptions.
-- =========================================================================

ALTER TABLE IF EXISTS public.push_logs
  ALTER COLUMN message_id DROP NOT NULL;

ALTER TABLE IF EXISTS public.push_logs
  DROP CONSTRAINT IF EXISTS push_logs_message_id_fkey;

-- Optional: ensure template_id column exists so tpl_01..tpl_31 are always queryable
ALTER TABLE IF EXISTS public.push_logs
  ADD COLUMN IF NOT EXISTS template_id text;
