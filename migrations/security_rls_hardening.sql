-- EGO OLE Security & RLS Hardening Migration
-- Idempotent: safe to run multiple times in Supabase SQL Editor.
-- Protects vendors, buyers, and admins without breaking active catalog browsing.

-- 1) Security Audit, Bank Change History & Fake Payment Report Tables
CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
  id text PRIMARY KEY,
  actor_id text NOT NULL,
  actor_name text NOT NULL,
  actor_role text NOT NULL CHECK (actor_role IN ('admin', 'owner', 'vendor')),
  action text NOT NULL,
  target_type text NOT NULL,
  target_id text NOT NULL DEFAULT '',
  summary text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.bank_change_logs (
  id text PRIMARY KEY,
  vendor_id text NOT NULL,
  vendor_name text NOT NULL,
  stall_id text,
  changed_by_id text NOT NULL,
  changed_by_name text NOT NULL,
  changed_by_role text NOT NULL CHECK (changed_by_role IN ('vendor', 'admin', 'owner')),
  old_bank jsonb,
  new_bank jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.fake_payment_reports (
  id text PRIMARY KEY,
  order_id text NOT NULL,
  order_code text NOT NULL,
  stall_id text NOT NULL DEFAULT '',
  stall_name text NOT NULL DEFAULT '',
  vendor_id text NOT NULL DEFAULT '',
  vendor_name text NOT NULL DEFAULT '',
  buyer_name text NOT NULL DEFAULT '',
  buyer_phone text NOT NULL DEFAULT '',
  amount numeric(14, 2) NOT NULL DEFAULT 0,
  reason text NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved')),
  resolved_by text,
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_created_at ON public.admin_audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_bank_change_logs_vendor_id ON public.bank_change_logs (vendor_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_fake_payment_reports_status ON public.fake_payment_reports (status, created_at DESC);

-- 2) Helper: check if the current Supabase authenticated user is an Admin
CREATE OR REPLACE FUNCTION public.ego_is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND lower(coalesce(p.role, '')) IN ('admin', 'owner', 'superadmin')
  );
$$;

-- 3) Enable Row Level Security on new security log tables
ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bank_change_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fake_payment_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "admin_audit_logs_admin_read" ON public.admin_audit_logs;
CREATE POLICY "admin_audit_logs_admin_read"
  ON public.admin_audit_logs
  FOR SELECT
  USING (public.ego_is_admin());

DROP POLICY IF EXISTS "admin_audit_logs_admin_insert" ON public.admin_audit_logs;
CREATE POLICY "admin_audit_logs_admin_insert"
  ON public.admin_audit_logs
  FOR INSERT
  WITH CHECK (public.ego_is_admin());

DROP POLICY IF EXISTS "bank_change_logs_admin_or_vendor_read" ON public.bank_change_logs;
CREATE POLICY "bank_change_logs_admin_or_vendor_read"
  ON public.bank_change_logs
  FOR SELECT
  USING (public.ego_is_admin() OR vendor_id = auth.uid()::text);

DROP POLICY IF EXISTS "bank_change_logs_admin_or_vendor_insert" ON public.bank_change_logs;
CREATE POLICY "bank_change_logs_admin_or_vendor_insert"
  ON public.bank_change_logs
  FOR INSERT
  WITH CHECK (public.ego_is_admin() OR vendor_id = auth.uid()::text);

DROP POLICY IF EXISTS "fake_payment_reports_admin_or_vendor_read" ON public.fake_payment_reports;
CREATE POLICY "fake_payment_reports_admin_or_vendor_read"
  ON public.fake_payment_reports
  FOR SELECT
  USING (public.ego_is_admin() OR vendor_id = auth.uid()::text);

DROP POLICY IF EXISTS "fake_payment_reports_vendor_insert" ON public.fake_payment_reports;
CREATE POLICY "fake_payment_reports_vendor_insert"
  ON public.fake_payment_reports
  FOR INSERT
  WITH CHECK (public.ego_is_admin() OR vendor_id = auth.uid()::text);

DROP POLICY IF EXISTS "fake_payment_reports_admin_update" ON public.fake_payment_reports;
CREATE POLICY "fake_payment_reports_admin_update"
  ON public.fake_payment_reports
  FOR UPDATE
  USING (public.ego_is_admin())
  WITH CHECK (public.ego_is_admin());

-- 4) Guard existing marketplace tables (only applied if each table exists)
DO $$
BEGIN
  IF to_regclass('public.stalls') IS NOT NULL THEN
    ALTER TABLE public.stalls ENABLE ROW LEVEL SECURITY;

    DROP POLICY IF EXISTS "stalls_public_read_active" ON public.stalls;
    CREATE POLICY "stalls_public_read_active"
      ON public.stalls
      FOR SELECT
      USING (
        public.ego_is_admin()
        OR coalesce(owner_id::text, '') = auth.uid()::text
        OR lower(coalesce(status, 'active')) IN ('active', 'approved')
      );

    DROP POLICY IF EXISTS "stalls_owner_or_admin_update" ON public.stalls;
    CREATE POLICY "stalls_owner_or_admin_update"
      ON public.stalls
      FOR UPDATE
      USING (public.ego_is_admin() OR coalesce(owner_id::text, '') = auth.uid()::text)
      WITH CHECK (public.ego_is_admin() OR coalesce(owner_id::text, '') = auth.uid()::text);

    DROP POLICY IF EXISTS "stalls_admin_delete" ON public.stalls;
    CREATE POLICY "stalls_admin_delete"
      ON public.stalls
      FOR DELETE
      USING (public.ego_is_admin());
  END IF;

  IF to_regclass('public.products') IS NOT NULL THEN
    ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;

    DROP POLICY IF EXISTS "products_public_read_active" ON public.products;
    CREATE POLICY "products_public_read_active"
      ON public.products
      FOR SELECT
      USING (
        public.ego_is_admin()
        OR coalesce(vendor_id::text, '') = auth.uid()::text
        OR lower(coalesce(status, 'active')) IN ('active', 'approved')
      );

    DROP POLICY IF EXISTS "products_vendor_or_admin_write" ON public.products;
    CREATE POLICY "products_vendor_or_admin_write"
      ON public.products
      FOR ALL
      USING (public.ego_is_admin() OR coalesce(vendor_id::text, '') = auth.uid()::text)
      WITH CHECK (public.ego_is_admin() OR coalesce(vendor_id::text, '') = auth.uid()::text);
  END IF;

  IF to_regclass('public.orders') IS NOT NULL THEN
    ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;

    DROP POLICY IF EXISTS "orders_buyer_vendor_admin_read" ON public.orders;
    CREATE POLICY "orders_buyer_vendor_admin_read"
      ON public.orders
      FOR SELECT
      USING (
        public.ego_is_admin()
        OR coalesce(buyer_id::text, '') = auth.uid()::text
        OR coalesce(vendor_owner_id::text, '') = auth.uid()::text
      );

    DROP POLICY IF EXISTS "orders_buyer_create" ON public.orders;
    CREATE POLICY "orders_buyer_create"
      ON public.orders
      FOR INSERT
      WITH CHECK (
        public.ego_is_admin()
        OR coalesce(buyer_id::text, '') = auth.uid()::text
      );

    DROP POLICY IF EXISTS "orders_vendor_or_admin_update" ON public.orders;
    CREATE POLICY "orders_vendor_or_admin_update"
      ON public.orders
      FOR UPDATE
      USING (
        public.ego_is_admin()
        OR coalesce(vendor_owner_id::text, '') = auth.uid()::text
      )
      WITH CHECK (
        public.ego_is_admin()
        OR coalesce(vendor_owner_id::text, '') = auth.uid()::text
      );
  END IF;
END $$;
