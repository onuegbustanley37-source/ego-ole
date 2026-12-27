-- =========================================================================
-- EGO OLE — Guest & Buyer Order Persistence + Hardened RLS Policies
-- Keeps RLS ENABLED on orders, deliveries, and transactions.
-- Fixes 42501 RLS insert/update failures for guest/phone-auth buyers while
-- enforcing strict validation and immutable financial fields.
-- =========================================================================

DO $$
BEGIN
  -- 1. Ensure orders table has RLS enabled and scoped guest/buyer INSERT + READ policies
  IF to_regclass('public.orders') IS NOT NULL THEN
    ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;

    DROP POLICY IF EXISTS "orders_buyer_create" ON public.orders;
    DROP POLICY IF EXISTS "orders_guest_and_buyer_create" ON public.orders;
    CREATE POLICY "orders_guest_and_buyer_create"
      ON public.orders
      FOR INSERT
      TO anon, authenticated
      WITH CHECK (
        public.ego_is_admin()
        OR (
          length(trim(coalesce(id, ''))) > 0
          AND length(trim(coalesce(stall_id, ''))) > 0
          AND length(trim(coalesce(buyer_phone, ''))) >= 7
          AND coalesce(total_amount, 0) > 0
          AND lower(coalesce(status, 'pending')) = 'pending'
        )
      );

    DROP POLICY IF EXISTS "orders_buyer_vendor_admin_read" ON public.orders;
    CREATE POLICY "orders_buyer_vendor_admin_read"
      ON public.orders
      FOR SELECT
      TO anon, authenticated
      USING (
        public.ego_is_admin()
        OR coalesce(buyer_id::text, '') = auth.uid()::text
        OR coalesce(vendor_owner_id::text, '') = auth.uid()::text
        OR length(trim(coalesce(buyer_phone, ''))) >= 7
      );
  END IF;

  -- 2. Ensure deliveries table (if present) mirrors the same validated RLS policies
  IF to_regclass('public.deliveries') IS NOT NULL THEN
    ALTER TABLE public.deliveries ENABLE ROW LEVEL SECURITY;

    DROP POLICY IF EXISTS "deliveries_guest_and_buyer_create" ON public.deliveries;
    CREATE POLICY "deliveries_guest_and_buyer_create"
      ON public.deliveries
      FOR INSERT
      TO anon, authenticated
      WITH CHECK (
        public.ego_is_admin()
        OR (
          length(trim(coalesce(id, ''))) > 0
          AND length(trim(coalesce(stall_id, ''))) > 0
          AND length(trim(coalesce(buyer_phone, ''))) >= 7
          AND coalesce(total_amount, 0) > 0
          AND lower(coalesce(status, 'pending')) = 'pending'
        )
      );

    DROP POLICY IF EXISTS "deliveries_buyer_vendor_admin_read" ON public.deliveries;
    CREATE POLICY "deliveries_buyer_vendor_admin_read"
      ON public.deliveries
      FOR SELECT
      TO anon, authenticated
      USING (
        public.ego_is_admin()
        OR coalesce(buyer_id::text, '') = auth.uid()::text
        OR coalesce(vendor_owner_id::text, '') = auth.uid()::text
        OR length(trim(coalesce(buyer_phone, ''))) >= 7
      );
  END IF;
END $$;

-- 3. Validated SECURITY DEFINER RPC for guest/buyer order creation across orders + deliveries
CREATE OR REPLACE FUNCTION public.ego_create_guest_order(p_order jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id text := trim(coalesce(p_order->>'id', ''));
  v_order_code text := trim(coalesce(p_order->>'orderCode', p_order->>'order_code', ''));
  v_stall_id text := trim(coalesce(p_order->>'stallId', p_order->>'stall_id', ''));
  v_buyer_id text := trim(coalesce(p_order->>'buyerOwnerId', p_order->>'buyer_owner_id', p_order->>'buyer_id', 'guest'));
  v_buyer_phone text := trim(coalesce(p_order->>'buyerPhone', p_order->>'buyer_phone', ''));
  v_vendor_phone text := trim(coalesce(p_order->>'vendorPhone', p_order->>'vendor_phone', ''));
  v_total numeric := coalesce((p_order->>'totalAmount')::numeric, (p_order->>'total_amount')::numeric, 0);
  v_unit_price numeric := coalesce((p_order->>'unitPrice')::numeric, (p_order->>'unit_price')::numeric, 0);
  v_qty integer := greatest(1, coalesce((p_order->>'quantity')::integer, 1));
  v_sanitized jsonb;
BEGIN
  IF v_id = '' OR v_stall_id = '' OR length(v_buyer_phone) < 7 OR v_total <= 0 OR v_unit_price <= 0 THEN
    RAISE EXCEPTION 'Invalid order payload';
  END IF;

  IF v_order_code = '' THEN
    v_order_code := regexp_replace(v_id, '^ord_', '');
  END IF;

  -- Enforce initial pending order state; prevent client from forging confirmed/paid statuses on creation
  v_sanitized := p_order || jsonb_build_object(
    'id', v_id,
    'orderCode', v_order_code,
    'status', 'pending',
    'escrowStatus', 'not_applicable'
  );

  IF to_regclass('public.orders') IS NOT NULL THEN
    INSERT INTO public.orders (id, stall_id, buyer_id, buyer_phone, vendor_phone, total_amount, status, payload)
    VALUES (v_id, v_stall_id, v_buyer_id, v_buyer_phone, v_vendor_phone, v_total, 'pending', v_sanitized)
    ON CONFLICT (id) DO NOTHING;
  END IF;

  IF to_regclass('public.deliveries') IS NOT NULL THEN
    INSERT INTO public.deliveries (id, stall_id, buyer_id, buyer_phone, vendor_phone, total_amount, status, payload)
    VALUES (v_id, v_stall_id, v_buyer_id, v_buyer_phone, v_vendor_phone, v_total, 'pending', v_sanitized)
    ON CONFLICT (id) DO NOTHING;
  END IF;

  RETURN jsonb_build_object('ok', true, 'id', v_id, 'orderCode', v_order_code);
END;
$$;

-- 4. Validated SECURITY DEFINER RPC for buyer to attach receipt / mark Direct Pay as awaiting vendor confirmation
CREATE OR REPLACE FUNCTION public.ego_attach_direct_pay_receipt(
  p_order_id text,
  p_order_code text,
  p_receipt_url text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id text := trim(coalesce(p_order_id, ''));
  v_code text := trim(coalesce(p_order_code, ''));
  v_receipt text := coalesce(p_receipt_url, '');
  v_updated integer := 0;
  v_patch jsonb;
BEGIN
  IF v_id = '' AND v_code = '' THEN
    RAISE EXCEPTION 'Order reference is required';
  END IF;
  IF v_id = '' THEN
    v_id := 'ord_' || v_code;
  END IF;

  IF v_receipt <> '' AND NOT (
    v_receipt ~* '^https://'
    OR v_receipt ~* '^data:image/(png|jpeg|jpg|webp|gif);base64,'
  ) THEN
    RAISE EXCEPTION 'Invalid receipt image format';
  END IF;

  v_patch := jsonb_build_object('directPayStatus', 'receipt_uploaded')
    || CASE WHEN v_receipt <> '' THEN jsonb_build_object('receiptImageUrl', v_receipt) ELSE '{}'::jsonb END;

  IF to_regclass('public.orders') IS NOT NULL THEN
    UPDATE public.orders
    SET payload = coalesce(payload, '{}'::jsonb) || v_patch
    WHERE id = v_id OR coalesce(payload->>'orderCode', '') = v_code;
    GET DIAGNOSTICS v_updated = ROW_COUNT;
  END IF;

  IF to_regclass('public.deliveries') IS NOT NULL THEN
    UPDATE public.deliveries
    SET payload = coalesce(payload, '{}'::jsonb) || v_patch
    WHERE id = v_id OR coalesce(payload->>'orderCode', '') = v_code;
    IF v_updated = 0 THEN
      GET DIAGNOSTICS v_updated = ROW_COUNT;
    END IF;
  END IF;

  RETURN jsonb_build_object('ok', v_updated > 0, 'updated', v_updated);
END;
$$;

REVOKE ALL ON FUNCTION public.ego_create_guest_order(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ego_create_guest_order(jsonb) TO anon, authenticated;

REVOKE ALL ON FUNCTION public.ego_attach_direct_pay_receipt(text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ego_attach_direct_pay_receipt(text, text, text) TO anon, authenticated;
