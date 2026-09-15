-- Fix: allow anon role to write to system_settings
-- (app uses custom auth, not Supabase Auth, so client runs as anon)

DROP POLICY IF EXISTS "admin_write_settings" ON system_settings;

CREATE POLICY "write_settings_all" ON system_settings
  FOR ALL
  TO anon, authenticated
  USING (true) WITH CHECK (true);
