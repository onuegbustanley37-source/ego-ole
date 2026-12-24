-- =========================================================================
-- EGO OLE — Step 1: Financial Records & Ledger Migration (Idempotent SQL)
-- Moves planPayments, vendorRequests, vendorKycRecords, notifications
-- to Supabase and adds transactions / payouts ledger with duplicate
-- paystack_reference protection.
-- Does NOT delete or modify existing vendors, stalls, or products.
-- =========================================================================

-- 1) Vendor Plan Payments (replaces localStorage planPayments)
CREATE TABLE IF NOT EXISTS public.plan_payments (
  id text PRIMARY KEY,
  vendor_id text NOT NULL,
  vendor_name text NOT NULL DEFAULT '',
  plan_id text NOT NULL,
  plan_name text NOT NULL DEFAULT '',
  amount numeric(14, 2) NOT NULL DEFAULT 0,
  method text NOT NULL DEFAULT 'bank_transfer' CHECK (method IN ('bank_transfer', 'paystack')),
  sender_name text NOT NULL DEFAULT '',
  reference text NOT NULL DEFAULT '',
  paystack_reference text,
  proof_image text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  duration_hours integer NOT NULL DEFAULT 24,
  product_limit integer NOT NULL DEFAULT 1,
  reviewed_by text,
  owner_id text NOT NULL DEFAULT '',
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_plan_payments_vendor_id
  ON public.plan_payments (vendor_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_plan_payments_status
  ON public.plan_payments (status, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_plan_payments_unique_reference
  ON public.plan_payments (lower(trim(reference)))
  WHERE reference IS NOT NULL AND trim(reference) <> '';
CREATE UNIQUE INDEX IF NOT EXISTS idx_plan_payments_unique_paystack_ref
  ON public.plan_payments (lower(trim(paystack_reference)))
  WHERE paystack_reference IS NOT NULL AND trim(paystack_reference) <> '';

-- 2) Vendor Onboarding Requests (replaces localStorage vendorRequests)
CREATE TABLE IF NOT EXISTS public.vendor_requests (
  id text PRIMARY KEY,
  name text NOT NULL DEFAULT '',
  phone text NOT NULL DEFAULT '',
  market_or_stall text NOT NULL DEFAULT '',
  what_they_sell text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  vendor_id text NOT NULL DEFAULT '',
  reviewed_by text,
  owner_id text NOT NULL DEFAULT '',
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_vendor_requests_status
  ON public.vendor_requests (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_vendor_requests_vendor_id
  ON public.vendor_requests (vendor_id);

-- 3) Vendor KYC Records (replaces localStorage vendorKycRecords)
CREATE TABLE IF NOT EXISTS public.vendor_kyc (
  id text PRIMARY KEY,
  vendor_id text NOT NULL UNIQUE,
  stall_id text,
  vendor_name text NOT NULL DEFAULT '',
  stall_name text,
  phone text NOT NULL DEFAULT '',
  nin_last4 text NOT NULL DEFAULT '',
  shop_photo_url text NOT NULL DEFAULT '',
  phone_verified boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('unverified', 'pending', 'verified', 'rejected')),
  submitted_at_ms bigint NOT NULL DEFAULT 0,
  reviewed_at_ms bigint,
  reviewed_by text,
  review_note text,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_vendor_kyc_status
  ON public.vendor_kyc (status, submitted_at_ms DESC);

-- 4) Shared In-App Notifications (replaces localStorage localNotifications)
CREATE TABLE IF NOT EXISTS public.notifications (
  id text PRIMARY KEY,
  type text NOT NULL DEFAULT 'admin_broadcast',
  title text NOT NULL DEFAULT '',
  message text NOT NULL DEFAULT '',
  whatsapp_message text NOT NULL DEFAULT '',
  vendor_id text NOT NULL DEFAULT '',
  vendor_name text NOT NULL DEFAULT '',
  vendor_photo text NOT NULL DEFAULT '',
  vendor_phone text NOT NULL DEFAULT '',
  stall_id text NOT NULL DEFAULT '',
  stall_slug text NOT NULL DEFAULT '',
  stall_location text NOT NULL DEFAULT '',
  market_id text NOT NULL DEFAULT '',
  market_name text NOT NULL DEFAULT '',
  market_day text NOT NULL DEFAULT 'All',
  stall_item_id text NOT NULL DEFAULT '',
  product_name text NOT NULL DEFAULT '',
  product_photo text NOT NULL DEFAULT '',
  old_price numeric(14, 2) NOT NULL DEFAULT 0,
  new_price numeric(14, 2) NOT NULL DEFAULT 0,
  target_audience text NOT NULL DEFAULT 'all',
  send_app boolean NOT NULL DEFAULT true,
  send_whatsapp boolean NOT NULL DEFAULT false,
  app_sent_count integer NOT NULL DEFAULT 1,
  whatsapp_sent_count integer NOT NULL DEFAULT 0,
  grouped_update_count integer NOT NULL DEFAULT 1,
  dedupe_key text NOT NULL DEFAULT '',
  created_at_ms bigint NOT NULL DEFAULT 0,
  owner_id text NOT NULL DEFAULT '',
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notifications_created_at_ms
  ON public.notifications (created_at_ms DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_vendor_id
  ON public.notifications (vendor_id, created_at_ms DESC);

-- 5) Transactions Ledger (core financial record for orders & plan payments)
CREATE TABLE IF NOT EXISTS public.transactions (
  id text PRIMARY KEY,
  order_id text NOT NULL,
  paystack_reference text,
  customer text NOT NULL DEFAULT '',
  vendor_id text NOT NULL DEFAULT '',
  gross_amount numeric(14, 2) NOT NULL DEFAULT 0,
  delivery_fee numeric(14, 2) NOT NULL DEFAULT 0,
  commission_3_percent numeric(14, 2) NOT NULL DEFAULT 0,
  net_vendor_earning numeric(14, 2) NOT NULL DEFAULT 0,
  payment_status text NOT NULL DEFAULT 'pending'
    CHECK (payment_status IN ('pending', 'held_escrow', 'paid', 'failed', 'cancelled', 'refunded')),
  payout_status text NOT NULL DEFAULT 'pending'
    CHECK (payout_status IN ('pending', 'on_hold', 'released', 'not_applicable', 'cancelled')),
  refund_status text NOT NULL DEFAULT 'none'
    CHECK (refund_status IN ('none', 'requested', 'refunded', 'cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  payload jsonb NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_transactions_order_id
  ON public.transactions (order_id);
CREATE INDEX IF NOT EXISTS idx_transactions_vendor_id
  ON public.transactions (vendor_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_transactions_payment_status
  ON public.transactions (payment_status, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_transactions_unique_paystack_ref
  ON public.transactions (lower(trim(paystack_reference)))
  WHERE paystack_reference IS NOT NULL AND trim(paystack_reference) <> '';

-- 6) Vendor Payouts Ledger
CREATE TABLE IF NOT EXISTS public.payouts (
  id text PRIMARY KEY,
  transaction_id text REFERENCES public.transactions (id) ON DELETE SET NULL,
  order_id text NOT NULL,
  paystack_reference text,
  vendor_id text NOT NULL DEFAULT '',
  customer text NOT NULL DEFAULT '',
  gross_amount numeric(14, 2) NOT NULL DEFAULT 0,
  delivery_fee numeric(14, 2) NOT NULL DEFAULT 0,
  commission_3_percent numeric(14, 2) NOT NULL DEFAULT 0,
  net_vendor_earning numeric(14, 2) NOT NULL DEFAULT 0,
  payout_status text NOT NULL DEFAULT 'pending'
    CHECK (payout_status IN ('pending', 'on_hold', 'released', 'not_applicable', 'cancelled')),
  refund_status text NOT NULL DEFAULT 'none'
    CHECK (refund_status IN ('none', 'requested', 'refunded', 'cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  payload jsonb NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_payouts_vendor_id
  ON public.payouts (vendor_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_payouts_unique_paystack_ref
  ON public.payouts (lower(trim(paystack_reference)))
  WHERE paystack_reference IS NOT NULL AND trim(paystack_reference) <> '';

-- 7) Enable Realtime replication (safe idempotent block)
DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'plan_payments',
    'vendor_requests',
    'vendor_kyc',
    'notifications',
    'transactions',
    'payouts'
  ]
  LOOP
    IF NOT EXISTS (
      SELECT 1
      FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = tbl
    ) THEN
      BEGIN
        EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', tbl);
      EXCEPTION WHEN OTHERS THEN
        -- ignore if publication does not exist or table already added
        NULL;
      END;
    END IF;
  END LOOP;
END $$;

-- 8) Row Level Security policies
-- Note: Review/tighten policies with Supabase Auth JWT claims before Paystack live launch.
ALTER TABLE public.plan_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vendor_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vendor_kyc ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payouts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "plan_payments_access" ON public.plan_payments;
CREATE POLICY "plan_payments_access" ON public.plan_payments
  FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "vendor_requests_access" ON public.vendor_requests;
CREATE POLICY "vendor_requests_access" ON public.vendor_requests
  FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "vendor_kyc_access" ON public.vendor_kyc;
CREATE POLICY "vendor_kyc_access" ON public.vendor_kyc
  FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "notifications_access" ON public.notifications;
CREATE POLICY "notifications_access" ON public.notifications
  FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "transactions_access" ON public.transactions;
CREATE POLICY "transactions_access" ON public.transactions
  FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "payouts_access" ON public.payouts;
CREATE POLICY "payouts_access" ON public.payouts
  FOR ALL USING (true) WITH CHECK (true);
