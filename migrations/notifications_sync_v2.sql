-- EGO OLE Cross-Device Notification Sync Migration v2
-- Idempotent: safe to run multiple times in Supabase SQL Editor.

-- 1) Ensure public.notifications has targeted routing & cross-device read columns
ALTER TABLE IF EXISTS public.notifications
  ADD COLUMN IF NOT EXISTS related_id text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS target_role text NOT NULL DEFAULT 'all',
  ADD COLUMN IF NOT EXISTS target_user_id text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS target_phone text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS is_read boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS read_by_user_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS link_url text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS created_by text NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_notifications_target_role_user
  ON public.notifications (target_role, target_user_id, created_at_ms DESC);

CREATE INDEX IF NOT EXISTS idx_notifications_related_id
  ON public.notifications (related_id);

CREATE INDEX IF NOT EXISTS idx_notifications_dedupe_key
  ON public.notifications (dedupe_key);

-- 2) Normalized per-user read-receipt table so marking read on one device syncs across ALL devices
CREATE TABLE IF NOT EXISTS public.notification_reads (
  id text PRIMARY KEY,
  notification_id text NOT NULL,
  user_key text NOT NULL,
  is_read boolean NOT NULL DEFAULT true,
  read_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_notification_reads_unique
  ON public.notification_reads (notification_id, user_key);

CREATE INDEX IF NOT EXISTS idx_notification_reads_user_key
  ON public.notification_reads (user_key, read_at DESC);

ALTER TABLE public.notification_reads ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "notification_reads_access" ON public.notification_reads;
CREATE POLICY "notification_reads_access"
  ON public.notification_reads
  FOR ALL
  USING (true)
  WITH CHECK (true);

-- 3) Enable Realtime replication on notifications + notification_reads
DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['notifications', 'notification_reads']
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
        NULL;
      END;
    END IF;
  END LOOP;
END $$;
