-- Fix admin_create_account to accept alphanumeric passcodes (4-20 chars)
CREATE OR REPLACE FUNCTION admin_create_account(
  p_phone text, p_passcode text, p_email text, p_full_name text,
  p_country text, p_nid_passport text, p_dob date, p_address text,
  p_postal_code text, p_city text, p_occupation text, p_admin_actor text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions
AS $$
DECLARE
  v_account_number bigint;
  v_customer_id uuid;
  v_card_number text;
  v_exists int;
BEGIN
  IF length(p_passcode) < 4 OR length(p_passcode) > 20 THEN
    RETURN jsonb_build_object('error', 'Passcode must be between 4 and 20 characters');
  END IF;

  SELECT 1 INTO v_exists FROM customers WHERE phone = p_phone LIMIT 1;
  IF v_exists IS NOT NULL THEN
    RETURN jsonb_build_object('error', 'Phone number already registered');
  END IF;

  SELECT 1 INTO v_exists FROM customers WHERE email = p_email LIMIT 1;
  IF v_exists IS NOT NULL THEN
    RETURN jsonb_build_object('error', 'Email already registered');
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
  VALUES (p_admin_actor, 'admin_create_account', v_account_number::text, 'Created account for ' || p_full_name);

  RETURN jsonb_build_object('success', true, 'account_number', v_account_number, 'customer_name', p_full_name);
END;
$$;

GRANT EXECUTE ON FUNCTION admin_create_account TO anon, authenticated;
