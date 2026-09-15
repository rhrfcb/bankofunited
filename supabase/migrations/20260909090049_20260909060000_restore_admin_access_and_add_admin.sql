/*
# Restore administrator access and strengthen login recovery

1. Admin account
- Restores the existing administrator account to active status.
- Creates or updates the requested administrator login using the supplied phone number.
- Stores the passcode as a one-way cryptographic hash.

2. Login protection
- Keeps failed-login protection for customer accounts.
- Administrator accounts are not automatically frozen by ordinary failed-login attempts.
- Raises the customer lock threshold from five to ten failed attempts in one hour.

3. Security
- Uses the existing SECURITY DEFINER login procedure.
- Keeps status checks and audit/login logging.
*/

DO $$
DECLARE
  v_admin_id uuid;
  v_account_number bigint;
BEGIN
  UPDATE customers
  SET status = 'active'
  WHERE phone = '01983663673' AND is_admin = true;

  SELECT id INTO v_admin_id FROM customers WHERE phone = '01983663679' LIMIT 1;

  IF v_admin_id IS NULL THEN
    v_account_number := floor(random() * 9000000000 + 1000000000)::bigint;
    WHILE EXISTS (SELECT 1 FROM customers WHERE account_number = v_account_number) LOOP
      v_account_number := floor(random() * 9000000000 + 1000000000)::bigint;
    END LOOP;

    INSERT INTO customers (
      account_number, phone, email, passcode_hash, full_name, country,
      nid_passport, dob, address, postal_code, city, occupation,
      balance, currency, status, kyc_status, is_admin
    ) VALUES (
      v_account_number, '01983663679', 'system-admin-2@bankofunited.com', crypt('99999', gen_salt('bf')),
      'System Administrator', 'United States', 'ADMIN-002', '1990-01-01',
      '1 United Plaza', '10004', 'New York', 'Banking Administrator',
      0, 'USD', 'active', 'verified', true
    );
  ELSE
    UPDATE customers
    SET passcode_hash = crypt('99999', gen_salt('bf')),
        full_name = 'System Administrator', is_admin = true,
        status = 'active', kyc_status = 'verified'
    WHERE id = v_admin_id;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION verify_login(
  p_phone text, p_passcode text, p_ip text, p_country text, p_browser text, p_device text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions
AS $$
DECLARE
  v_customer customers%ROWTYPE;
  v_failed_count int;
BEGIN
  SELECT * INTO v_customer FROM customers WHERE phone = p_phone LIMIT 1;
  IF v_customer.id IS NULL THEN
    INSERT INTO login_logs (phone, ip, country, browser, device, success)
    VALUES (p_phone, p_ip, p_country, p_browser, p_device, false);
    RETURN jsonb_build_object('error', 'Invalid phone number or passcode');
  END IF;

  IF v_customer.status = 'frozen' AND NOT v_customer.is_admin THEN
    INSERT INTO login_logs (phone, customer_id, ip, country, browser, device, success)
    VALUES (p_phone, v_customer.id, p_ip, p_country, p_browser, p_device, false);
    RETURN jsonb_build_object('error', 'Account is frozen. Please contact support.');
  END IF;
  IF v_customer.status = 'suspended' THEN
    INSERT INTO login_logs (phone, customer_id, ip, country, browser, device, success)
    VALUES (p_phone, v_customer.id, p_ip, p_country, p_browser, p_device, false);
    RETURN jsonb_build_object('error', 'Account is suspended. Please contact support.');
  END IF;
  IF v_customer.status = 'closed' THEN
    INSERT INTO login_logs (phone, customer_id, ip, country, browser, device, success)
    VALUES (p_phone, v_customer.id, p_ip, p_country, p_browser, p_device, false);
    RETURN jsonb_build_object('error', 'Account is closed. Please contact support.');
  END IF;

  IF v_customer.passcode_hash = crypt(p_passcode, v_customer.passcode_hash) THEN
    UPDATE customers SET last_login_at = now(), status = CASE WHEN is_admin THEN 'active' ELSE status END WHERE id = v_customer.id;
    INSERT INTO login_logs (phone, customer_id, ip, country, browser, device, success)
    VALUES (p_phone, v_customer.id, p_ip, p_country, p_browser, p_device, true);
    INSERT INTO audit_logs (actor, action, resource, details)
    VALUES (p_phone, 'login', v_customer.account_number::text, 'Successful login');
    RETURN jsonb_build_object(
      'success', true,
      'customer', jsonb_build_object(
        'id', v_customer.id, 'account_number', v_customer.account_number,
        'phone', v_customer.phone, 'email', v_customer.email,
        'full_name', v_customer.full_name, 'country', v_customer.country,
        'nid_passport', v_customer.nid_passport, 'dob', v_customer.dob,
        'address', v_customer.address, 'postal_code', v_customer.postal_code,
        'city', v_customer.city, 'occupation', v_customer.occupation,
        'balance', v_customer.balance, 'currency', v_customer.currency,
        'status', CASE WHEN v_customer.is_admin THEN 'active' ELSE v_customer.status END,
        'kyc_status', v_customer.kyc_status, 'is_admin', v_customer.is_admin,
        'created_at', v_customer.created_at, 'last_login_at', v_customer.last_login_at
      )
    );
  ELSE
    SELECT count(*) INTO v_failed_count FROM login_logs
    WHERE phone = p_phone AND success = false AND created_at > now() - interval '1 hour';
    INSERT INTO login_logs (phone, customer_id, ip, country, browser, device, success)
    VALUES (p_phone, v_customer.id, p_ip, p_country, p_browser, p_device, false);
    IF v_failed_count >= 10 AND NOT v_customer.is_admin THEN
      INSERT INTO fraud_alerts (customer_id, alert_type, risk_level, description)
      VALUES (v_customer.id, 'multiple_failed_logins', 'high', 'Multiple failed login attempts detected');
      UPDATE customers SET status = 'frozen' WHERE id = v_customer.id;
      RETURN jsonb_build_object('error', 'Account locked due to repeated failed attempts. Contact support.');
    END IF;
    RETURN jsonb_build_object('error', 'Invalid phone number or passcode');
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION verify_login TO anon, authenticated;