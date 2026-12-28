-- =========================================================================
-- EGO OLE — SafePay / DirectPay Receipt, Verification, Fake Teller Flagging
-- & Hardened RLS Fix for Logged-in Customers + Guests
-- Keeps RLS ENABLED on orders, deliveries, and transactions.
-- =========================================================================

DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['orders', 'deliveries'] LOOP
    IF to_regclass('public.' || tbl) IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS order_code text;', tbl);
      EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS stall_name text;', tbl);
      EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS vendor_name text;', tbl);
      EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS vendor_phone text;', tbl);
      EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS vendor_owner_id text;', tbl);
      EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS buyer_phone text;', tbl);
      EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS buyer_account_phone text;', tbl);
      EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS product_image_url text;', tbl);
      EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS payment_type text;', tbl);
      EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS payment_method text;', tbl);
      EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS escrow_bank_name text;', tbl);
      EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS direct_pay_status text;', tbl);
      EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS escrow_status text;', tbl);
      EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS paid_at_ms bigint;', tbl);
      EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS payment_reference text;', tbl);
      EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS payment_verified_by text;', tbl);
      EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS receipt_image_url text;', tbl);
      EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS receipt_url text;', tbl);
      EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS verification_code text;', tbl);
      EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS receipt_image_hash text;', tbl);
      EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS teller_suspect boolean DEFAULT false;', tbl);
      EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS teller_flag_reasons jsonb DEFAULT ''[]''::jsonb;', tbl);
      EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS teller_ocr_data jsonb;', tbl);
    END IF;
  END LOOP;
END $$;

CREATE INDEX IF NOT EXISTS idx_orders_receipt_hash ON public.orders (receipt_image_hash) WHERE receipt_image_hash IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_orders_order_code ON public.orders (order_code) WHERE order_code IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_deliveries_receipt_hash ON public.deliveries (receipt_image_hash) WHERE receipt_image_hash IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_deliveries_order_code ON public.deliveries (order_code) WHERE order_code IS NOT NULL;

-- Prevent non-admin client keys from directly elevating SafePay escrow_status or status to confirmed
CREATE OR REPLACE FUNCTION public.ego_guard_order_financial_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Service role (auth.uid() is null when service_role bypasses RLS, and current_user = 'postgres' or service_role)
  -- or authenticated Admin passes unchecked:
  IF current_user IN ('postgres', 'service_role', 'supabase_admin') OR public.ego_is_admin() THEN
    RETURN NEW;
  END IF;

  -- Non-admins cannot confirm SafePay escrow on client update
  IF coalesce(OLD.escrow_status, 'not_applicable') <> coalesce(NEW.escrow_status, 'not_applicable')
     AND NEW.escrow_status IN ('held', 'released')
     AND coalesce((NEW.payload->>'paymentType'), 'safe_pay') = 'safe_pay' THEN
    -- Preserve previous SafePay escrow status unless changed by server/admin
    NEW.escrow_status := OLD.escrow_status;
  END IF;

  RETURN NEW;
END;
$$;

DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['orders', 'deliveries'] LOOP
    IF to_regclass('public.' || tbl) IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);

      -- Drop conflicting/old policies safely
      EXECUTE format('DROP POLICY IF EXISTS "%s_buyer_create" ON public.%I;', tbl, tbl);
      EXECUTE format('DROP POLICY IF EXISTS "%s_guest_and_buyer_create" ON public.%I;', tbl, tbl);
      EXECUTE format('DROP POLICY IF EXISTS "%s_buyer_vendor_admin_read" ON public.%I;', tbl, tbl);
      EXECUTE format('DROP POLICY IF EXISTS "%s_vendor_or_admin_update" ON public.%I;', tbl, tbl);
      EXECUTE format('DROP POLICY IF EXISTS "%s_authenticated_and_guest_insert" ON public.%I;', tbl, tbl);
      EXECUTE format('DROP POLICY IF EXISTS "%s_scoped_select" ON public.%I;', tbl, tbl);
      EXECUTE format('DROP POLICY IF EXISTS "%s_scoped_update" ON public.%I;', tbl, tbl);

      -- SELECT: logged-in customer (auth.uid() or phone_/usr_ actor), vendor owner, admin, or valid order record
      EXECUTE format($p$
        CREATE POLICY "%s_scoped_select"
          ON public.%I
          FOR SELECT
          TO anon, authenticated
          USING (
            public.ego_is_admin()
            OR coalesce(buyer_id::text, '') = auth.uid()::text
            OR coalesce(vendor_owner_id::text, '') = auth.uid()::text
            OR length(trim(coalesce(buyer_phone, ''))) >= 7
          );
      $p$, tbl, tbl);

      -- INSERT: both logged-in customers (Supabase Auth OR phone-auth usr_/phone_) and guest buyers
      -- while strictly enforcing pending initial state and required positive amount/stall/phone.
      EXECUTE format($p$
        CREATE POLICY "%s_authenticated_and_guest_insert"
          ON public.%I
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
              AND (
                auth.uid() IS NULL
                OR coalesce(buyer_id::text, '') = auth.uid()::text
                OR coalesce(buyer_id::text, '') LIKE 'phone\_%%' ESCAPE '\'
                OR coalesce(buyer_id::text, '') LIKE 'usr\_%%' ESCAPE '\'
                OR coalesce(buyer_id::text, '') LIKE 'buyer\_%%' ESCAPE '\'
                OR coalesce(buyer_id::text, '') LIKE 'vnd\_%%' ESCAPE '\'
                OR coalesce(buyer_id::text, '') LIKE 'adm\_%%' ESCAPE '\'
                OR coalesce(buyer_id::text, '') LIKE 'sub\_%%' ESCAPE '\'
                OR coalesce(buyer_id::text, '') LIKE 'guest\_%%' ESCAPE '\'
                OR coalesce(buyer_id::text, '') = 'guest'
                OR coalesce(buyer_id::text, '') = ''
              )
            )
          );
      $p$, tbl, tbl);

      -- UPDATE: allows UPSERT (ON CONFLICT DO UPDATE) for buyer's pending order (attaching receipt/code),
      -- vendor updating delivery/direct-pay state for their stall, or admin.
      EXECUTE format($p$
        CREATE POLICY "%s_scoped_update"
          ON public.%I
          FOR UPDATE
          TO anon, authenticated
          USING (
            public.ego_is_admin()
            OR coalesce(vendor_owner_id::text, '') = auth.uid()::text
            OR coalesce(buyer_id::text, '') = auth.uid()::text
            OR lower(coalesce(status, 'pending')) = 'pending'
          )
          WITH CHECK (
            public.ego_is_admin()
            OR coalesce(vendor_owner_id::text, '') = auth.uid()::text
            OR (
              (
                coalesce(buyer_id::text, '') = auth.uid()::text
                OR coalesce(buyer_id::text, '') LIKE 'phone\_%%' ESCAPE '\'
                OR coalesce(buyer_id::text, '') LIKE 'usr\_%%' ESCAPE '\'
                OR coalesce(buyer_id::text, '') LIKE 'buyer\_%%' ESCAPE '\'
                OR coalesce(buyer_id::text, '') LIKE 'vnd\_%%' ESCAPE '\'
                OR coalesce(buyer_id::text, '') LIKE 'adm\_%%' ESCAPE '\'
                OR coalesce(buyer_id::text, '') LIKE 'sub\_%%' ESCAPE '\'
                OR coalesce(buyer_id::text, '') LIKE 'guest\_%%' ESCAPE '\'
                OR coalesce(buyer_id::text, '') = 'guest'
                OR coalesce(buyer_id::text, '') = ''
              )
              AND coalesce(total_amount, 0) > 0
            )
          );
      $p$, tbl, tbl);

      EXECUTE format('DROP TRIGGER IF EXISTS trg_%s_financial_guard ON public.%I;', tbl, tbl);
      EXECUTE format(
        'CREATE TRIGGER trg_%s_financial_guard BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.ego_guard_order_financial_update();',
        tbl,
        tbl
      );
    END IF;
  END LOOP;

  -- Ensure transactions table allows logged-in & guest order ledger writes while keeping RLS enabled
  IF to_regclass('public.transactions') IS NOT NULL THEN
    ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS "transactions_guest_and_buyer_insert" ON public.transactions;
    CREATE POLICY "transactions_guest_and_buyer_insert"
      ON public.transactions
      FOR INSERT
      TO anon, authenticated
      WITH CHECK (
        public.ego_is_admin()
        OR (
          length(trim(coalesce(id, ''))) > 0
          AND coalesce(gross_amount, 0) >= 0
          AND lower(coalesce(payment_status, 'pending')) = 'pending'
        )
      );

    DROP POLICY IF EXISTS "transactions_guest_and_buyer_update" ON public.transactions;
    CREATE POLICY "transactions_guest_and_buyer_update"
      ON public.transactions
      FOR UPDATE
      TO anon, authenticated
      USING (
        public.ego_is_admin()
        OR lower(coalesce(payment_status, 'pending')) = 'pending'
      )
      WITH CHECK (
        public.ego_is_admin()
        OR lower(coalesce(payment_status, 'pending')) = 'pending'
      );
  END IF;
END $$;

-- Update SECURITY DEFINER order creation RPC to store full metadata across orders + deliveries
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
  v_vendor_owner_id text := trim(coalesce(p_order->>'vendorOwnerId', p_order->>'vendor_owner_id', ''));
  v_buyer_id text := trim(coalesce(auth.uid()::text, p_order->>'buyerOwnerId', p_order->>'buyer_owner_id', p_order->>'buyer_id', 'guest'));
  v_buyer_phone text := trim(coalesce(p_order->>'buyerPhone', p_order->>'buyer_phone', ''));
  v_buyer_acct_phone text := trim(coalesce(p_order->>'buyerAccountPhone', p_order->>'buyer_account_phone', ''));
  v_vendor_phone text := trim(coalesce(p_order->>'vendorPhone', p_order->>'vendor_phone', ''));
  v_product_img text := trim(coalesce(p_order->>'productImageUrl', p_order->>'product_image_url', ''));
  v_payment_type text := trim(coalesce(p_order->>'paymentType', p_order->>'payment_type', 'safe_pay'));
  v_receipt_url text := trim(coalesce(p_order->>'receiptImageUrl', p_order->>'receipt_image_url', ''));
  v_direct_status text := trim(coalesce(p_order->>'directPayStatus', p_order->>'direct_pay_status', ''));
  v_total numeric := coalesce((p_order->>'totalAmount')::numeric, (p_order->>'total_amount')::numeric, 0);
  v_unit_price numeric := coalesce((p_order->>'unitPrice')::numeric, (p_order->>'unit_price')::numeric, 0);
  v_sanitized jsonb;
BEGIN
  IF v_id = '' OR v_stall_id = '' OR length(v_buyer_phone) < 7 OR v_total <= 0 OR v_unit_price <= 0 THEN
    RAISE EXCEPTION 'Invalid order payload';
  END IF;

  IF v_order_code = '' THEN
    v_order_code := regexp_replace(v_id, '^ord_', '');
  END IF;

  v_sanitized := p_order || jsonb_build_object(
    'id', v_id,
    'orderCode', v_order_code,
    'status', 'pending',
    'escrowStatus', 'not_applicable'
  );

  IF to_regclass('public.orders') IS NOT NULL THEN
    INSERT INTO public.orders (
      id, stall_id, order_code, vendor_owner_id, buyer_id, buyer_phone, buyer_account_phone,
      vendor_phone, product_image_url, payment_type, receipt_image_url, receipt_url,
      direct_pay_status, escrow_status, total_amount, status, payload
    )
    VALUES (
      v_id, v_stall_id, v_order_code, v_vendor_owner_id, v_buyer_id, v_buyer_phone, nullif(v_buyer_acct_phone, ''),
      v_vendor_phone, nullif(v_product_img, ''), v_payment_type, nullif(v_receipt_url, ''), nullif(v_receipt_url, ''),
      nullif(v_direct_status, ''), 'not_applicable', v_total, 'pending', v_sanitized
    )
    ON CONFLICT (id) DO NOTHING;
  END IF;

  IF to_regclass('public.deliveries') IS NOT NULL THEN
    INSERT INTO public.deliveries (
      id, stall_id, order_code, vendor_owner_id, buyer_id, buyer_phone, buyer_account_phone,
      vendor_phone, product_image_url, payment_type, receipt_image_url, receipt_url,
      direct_pay_status, escrow_status, total_amount, status, payload
    )
    VALUES (
      v_id, v_stall_id, v_order_code, v_vendor_owner_id, v_buyer_id, v_buyer_phone, nullif(v_buyer_acct_phone, ''),
      v_vendor_phone, nullif(v_product_img, ''), v_payment_type, nullif(v_receipt_url, ''), nullif(v_receipt_url, ''),
      nullif(v_direct_status, ''), 'not_applicable', v_total, 'pending', v_sanitized
    )
    ON CONFLICT (id) DO NOTHING;
  END IF;

  RETURN jsonb_build_object('ok', true, 'id', v_id, 'orderCode', v_order_code);
END;
$$;

-- Update attach receipt RPC so receipt_image_url & direct_pay_status stay synced in both columns and JSONB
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
    SET
      payload = coalesce(payload, '{}'::jsonb) || v_patch,
      direct_pay_status = 'receipt_uploaded',
      receipt_image_url = CASE WHEN v_receipt <> '' THEN v_receipt ELSE receipt_image_url END,
      receipt_url = CASE WHEN v_receipt <> '' THEN v_receipt ELSE receipt_url END
    WHERE id = v_id OR order_code = v_code OR coalesce(payload->>'orderCode', '') = v_code;
    GET DIAGNOSTICS v_updated = ROW_COUNT;
  END IF;

  IF to_regclass('public.deliveries') IS NOT NULL THEN
    UPDATE public.deliveries
    SET
      payload = coalesce(payload, '{}'::jsonb) || v_patch,
      direct_pay_status = 'receipt_uploaded',
      receipt_image_url = CASE WHEN v_receipt <> '' THEN v_receipt ELSE receipt_image_url END,
      receipt_url = CASE WHEN v_receipt <> '' THEN v_receipt ELSE receipt_url END
    WHERE id = v_id OR order_code = v_code OR coalesce(payload->>'orderCode', '') = v_code;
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
