-- =========================================================================
-- EGO OLE? — Auto Push Settings + Push Logs FK Fix (Idempotent SQL)
-- Does NOT affect OneSignal App ID, Site URL, sw.js, or push_subscriptions.
-- =========================================================================

-- 1. Create auto_push_settings table for Admin Auto Push Control Panel
CREATE TABLE IF NOT EXISTS public.auto_push_settings (
  id text PRIMARY KEY,
  master_enabled boolean NOT NULL DEFAULT true,
  new_vendor_enabled boolean NOT NULL DEFAULT true,
  new_product_enabled boolean NOT NULL DEFAULT true,
  price_drop_enabled boolean NOT NULL DEFAULT true,
  new_stall_enabled boolean NOT NULL DEFAULT true,
  vendor_promo_enabled boolean NOT NULL DEFAULT true,
  new_service_enabled boolean NOT NULL DEFAULT true,
  morning_enabled boolean NOT NULL DEFAULT true,
  morning_time text NOT NULL DEFAULT '07:00',
  afternoon_enabled boolean NOT NULL DEFAULT true,
  afternoon_time text NOT NULL DEFAULT '13:00',
  night_enabled boolean NOT NULL DEFAULT true,
  night_time text NOT NULL DEFAULT '19:00',
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Seed default row safely
INSERT INTO public.auto_push_settings (id)
VALUES ('default')
ON CONFLICT (id) DO NOTHING;

-- 2. Fix push_logs foreign key constraint so logs always save cleanly
ALTER TABLE IF EXISTS public.push_logs
  ALTER COLUMN message_id DROP NOT NULL;

ALTER TABLE IF EXISTS public.push_logs
  DROP CONSTRAINT IF EXISTS push_logs_message_id_fkey;

ALTER TABLE IF EXISTS public.push_logs
  ADD COLUMN IF NOT EXISTS template_id text;

-- 3. Optional push_sent flag on products/stalls/vendors for DB-level dedupe
ALTER TABLE IF EXISTS public.products
  ADD COLUMN IF NOT EXISTS push_sent boolean DEFAULT false;

ALTER TABLE IF EXISTS public.stalls
  ADD COLUMN IF NOT EXISTS push_sent boolean DEFAULT false;

ALTER TABLE IF EXISTS public.vendors
  ADD COLUMN IF NOT EXISTS push_sent boolean DEFAULT false;
