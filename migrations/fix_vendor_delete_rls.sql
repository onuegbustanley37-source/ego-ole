-- EGO OLE: Admin DELETE RLS Policies for products, stalls, and vendors
-- Idempotent: safe to run multiple times in the Supabase SQL Editor.
-- Allows authenticated admins to permanently delete in order: products -> stalls -> vendors.

-- Ensure ego_is_admin() checks profiles role OR admins table OR the owner email in JWT
CREATE OR REPLACE FUNCTION public.ego_is_admin()
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
AS $$
DECLARE
  is_adm boolean := false;
  jwt_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
BEGIN
  IF jwt_email = 'onuegbustanley37@gmail.com' THEN
    RETURN true;
  END IF;

  IF to_regclass('public.profiles') IS NOT NULL AND auth.uid() IS NOT NULL THEN
    SELECT EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND lower(coalesce(p.role, '')) IN ('admin', 'owner', 'superadmin')
    ) INTO is_adm;
    IF is_adm THEN
      RETURN true;
    END IF;
  END IF;

  IF to_regclass('public.admins') IS NOT NULL AND jwt_email <> '' THEN
    BEGIN
      EXECUTE 'SELECT EXISTS (SELECT 1 FROM public.admins a WHERE lower(coalesce(a.email, '''')) = $1)'
        INTO is_adm
        USING jwt_email;
      IF is_adm THEN
        RETURN true;
      END IF;
    EXCEPTION WHEN undefined_column THEN
      NULL;
    END;
  END IF;

  RETURN false;
END;
$$;

DO $$
BEGIN
  -- 1) products: allow admin DELETE
  IF to_regclass('public.products') IS NOT NULL THEN
    ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS "products_admin_delete" ON public.products;
    CREATE POLICY "products_admin_delete"
      ON public.products
      FOR DELETE
      USING (public.ego_is_admin());
  END IF;

  -- 2) stalls: allow admin DELETE
  IF to_regclass('public.stalls') IS NOT NULL THEN
    ALTER TABLE public.stalls ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS "stalls_admin_delete" ON public.stalls;
    CREATE POLICY "stalls_admin_delete"
      ON public.stalls
      FOR DELETE
      USING (public.ego_is_admin());
  END IF;

  -- 3) vendors: allow admin DELETE
  IF to_regclass('public.vendors') IS NOT NULL THEN
    ALTER TABLE public.vendors ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS "vendors_admin_delete" ON public.vendors;
    CREATE POLICY "vendors_admin_delete"
      ON public.vendors
      FOR DELETE
      USING (public.ego_is_admin());
  END IF;
END $$;
