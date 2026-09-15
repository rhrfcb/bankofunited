-- Fix: allow anon role to insert notifications
-- (app uses custom auth, not Supabase Auth, so admin client runs as anon)

DROP POLICY IF EXISTS "admin_insert_notifications" ON notifications;

CREATE POLICY "insert_notifications_all" ON notifications
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);

DROP POLICY IF EXISTS "admin_delete_notifications" ON notifications;

CREATE POLICY "delete_notifications_all" ON notifications
  FOR DELETE
  TO anon, authenticated
  USING (true);
