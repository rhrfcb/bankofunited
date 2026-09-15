-- Fix: pgcrypto is in the "extensions" schema, so functions with search_path=public
-- can't find gen_salt/crypt. We rebuild all functions to use extensions.gen_salt/crypt
-- explicitly, and also add "extensions" to search_path.

-- Register a new customer
CREATE OR REPLACE FUNCTION register_customer(
  p_phone text, p_passcode text, p_email text, p_full_name text,
  p_country text, p_nid_passport text, p_dob date, p_address text,
  p_postal_code text, p_city text, p_occupation text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions
AS $$
DECLARE
  v_account_number bigint;
  v_customer_id uuid;
  v_card_number text;
  v_exists int;
BEGIN
  IF p_passcode !~ '^[0-9]{5}$' THEN
    RETURN jsonb_build_object('error', 'Passcode must be exactly 5 digits');
  END IF;

  SELECT 1 INTO v_exists FROM customers WHERE phone = p_phone LIMIT 1;
  IF v_exists IS NOT NULL THEN
    RETURN jsonb_build_object('error', 'An account with this phone number already exists');
  END IF;

  SELECT 1 INTO v_exists FROM customers WHERE email = p_email LIMIT 1;
  IF v_exists IS NOT NULL THEN
    RETURN jsonb_build_object('error', 'An account with this email already exists');
  END IF;

  v_account_number := floor(random() * 9000000000 + 1000000000)::bigint;
  WHILE EXISTS (SELECT 1 FROM customers WHERE account_number = v_account_number) LOOP
    v_account_number := floor(random() * 9000000000 + 1000000000)::bigint;
  END LOOP;

  INSERT INTO customers (
    account_number, phone, email, passcode_hash, full_name, country,
    nid_passport, dob, address, postal_code, city, occupation, balance, status, kyc_status, is_admin
  ) VALUES (
    v_account_number, p_phone, p_email, crypt(p_passcode, gen_salt('bf')),
    p_full_name, p_country, p_nid_passport, p_dob, p_address, p_postal_code,
    p_city, p_occupation, 0, 'active', 'pending', false
  ) RETURNING id INTO v_customer_id;

  v_card_number := '4' || lpad(floor(random() * 999999999999999)::text, 15, '0');
  INSERT INTO cards (card_number, customer_id, card_type, cardholder_name, expiry, status, spending_limit)
  VALUES (v_card_number, v_customer_id, 'debit', p_full_name, '08/30', 'active', 5000);

  INSERT INTO audit_logs (actor, action, resource, details)
  VALUES (p_phone, 'registration', v_account_number::text, 'New customer registered');

  RETURN jsonb_build_object(
    'success', true,
    'customer_id', v_customer_id,
    'account_number', v_account_number
  );
END;
$$;

-- Verify login (never returns passcode_hash)
CREATE OR REPLACE FUNCTION verify_login(
  p_phone text, p_passcode text, p_ip text, p_country text, p_browser text, p_device text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions
AS $$
DECLARE
  v_id uuid;
  v_account_number bigint;
  v_phone text;
  v_email text;
  v_full_name text;
  v_country text;
  v_balance numeric(18,2);
  v_currency text;
  v_status text;
  v_kyc_status text;
  v_is_admin boolean;
  v_created_at timestamptz;
  v_last_login_at timestamptz;
  v_passcode_hash text;
  v_failed_count int;
BEGIN
  SELECT id, account_number, phone, email, full_name, country, balance,
         currency, status, kyc_status, is_admin, created_at, last_login_at,
         passcode_hash
  INTO v_id, v_account_number, v_phone, v_email, v_full_name, v_country, v_balance,
       v_currency, v_status, v_kyc_status, v_is_admin, v_created_at, v_last_login_at,
       v_passcode_hash
  FROM customers WHERE phone = p_phone LIMIT 1;

  IF v_id IS NULL THEN
    INSERT INTO login_logs (phone, ip, country, browser, device, success)
    VALUES (p_phone, p_ip, p_country, p_browser, p_device, false);
    RETURN jsonb_build_object('error', 'Invalid phone number or passcode');
  END IF;

  IF v_status = 'frozen' THEN
    INSERT INTO login_logs (phone, customer_id, ip, country, browser, device, success)
    VALUES (p_phone, v_id, p_ip, p_country, p_browser, p_device, false);
    RETURN jsonb_build_object('error', 'Account is frozen. Please contact support.');
  END IF;

  IF v_passcode_hash = crypt(p_passcode, v_passcode_hash) THEN
    UPDATE customers SET last_login_at = now() WHERE id = v_id;
    INSERT INTO login_logs (phone, customer_id, ip, country, browser, device, success)
    VALUES (p_phone, v_id, p_ip, p_country, p_browser, p_device, true);
    INSERT INTO audit_logs (actor, action, resource, details)
    VALUES (p_phone, 'login', v_account_number::text, 'Successful login');
    RETURN jsonb_build_object(
      'success', true,
      'customer', jsonb_build_object(
        'id', v_id,
        'account_number', v_account_number,
        'phone', v_phone,
        'email', v_email,
        'full_name', v_full_name,
        'country', v_country,
        'balance', v_balance,
        'currency', v_currency,
        'status', v_status,
        'kyc_status', v_kyc_status,
        'is_admin', v_is_admin,
        'created_at', v_created_at,
        'last_login_at', v_last_login_at
      )
    );
  ELSE
    SELECT count(*) INTO v_failed_count FROM login_logs
    WHERE phone = p_phone AND success = false AND created_at > now() - interval '1 hour';
    INSERT INTO login_logs (phone, customer_id, ip, country, browser, device, success)
    VALUES (p_phone, v_id, p_ip, p_country, p_browser, p_device, false);
    IF v_failed_count >= 5 THEN
      INSERT INTO fraud_alerts (customer_id, alert_type, risk_level, description)
      VALUES (v_id, 'multiple_failed_logins', 'high',
        'Multiple failed login attempts detected');
      UPDATE customers SET status = 'frozen' WHERE id = v_id;
      RETURN jsonb_build_object('error', 'Account locked due to repeated failed attempts. Contact support.');
    END IF;
    RETURN jsonb_build_object('error', 'Invalid phone number or passcode');
  END IF;
END;
$$;

-- Re-grant execution
GRANT EXECUTE ON FUNCTION register_customer TO anon, authenticated;
GRANT EXECUTE ON FUNCTION verify_login TO anon, authenticated;
