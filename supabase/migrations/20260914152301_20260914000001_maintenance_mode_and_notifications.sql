-- Maintenance mode settings table
CREATE TABLE IF NOT EXISTS system_settings (
  key text PRIMARY KEY,
  value text NOT NULL,
  updated_at timestamptz DEFAULT now(),
  updated_by text
);

ALTER TABLE system_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "read_settings_anon" ON system_settings FOR SELECT
  TO anon, authenticated USING (true);

CREATE POLICY "admin_write_settings" ON system_settings FOR ALL
  TO authenticated USING (true) WITH CHECK (true);

INSERT INTO system_settings (key, value) VALUES ('maintenance_mode', 'false')
ON CONFLICT (key) DO NOTHING;

-- Notifications table
CREATE TABLE IF NOT EXISTS notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  message text NOT NULL,
  target text DEFAULT 'all',
  target_phone text,
  priority text DEFAULT 'normal',
  created_at timestamptz DEFAULT now(),
  expires_at timestamptz
);

ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "read_notifications_all" ON notifications FOR SELECT
  TO anon, authenticated USING (true);

CREATE POLICY "admin_insert_notifications" ON notifications FOR INSERT
  TO authenticated WITH CHECK (true);

CREATE POLICY "admin_delete_notifications" ON notifications FOR DELETE
  TO authenticated USING (true);

-- Security events table for live monitoring
CREATE TABLE IF NOT EXISTS security_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid REFERENCES customers(id),
  phone text,
  event_type text NOT NULL,
  ip text,
  device text,
  browser text,
  network_type text,
  is_vpn boolean DEFAULT false,
  vpn_reason text,
  location text,
  status text DEFAULT 'info',
  created_at timestamptz DEFAULT now()
);

ALTER TABLE security_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "read_security_events_admin" ON security_events FOR SELECT
  TO authenticated USING (true);

CREATE POLICY "insert_security_events_all" ON security_events FOR INSERT
  TO anon, authenticated WITH CHECK (true);

-- Enable realtime on notifications and security_events
ALTER TABLE notifications REPLICA IDENTITY FULL;
ALTER TABLE security_events REPLICA IDENTITY FULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'notifications'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE notifications;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'security_events'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE security_events;
  END IF;
END $$;
