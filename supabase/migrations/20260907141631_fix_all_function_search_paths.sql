-- Fix: All banking functions need extensions schema in search_path for gen_random_bytes
CREATE OR REPLACE FUNCTION transfer_money(
  p_customer_id uuid, p_amount numeric, p_recipient_identifier text,
  p_transfer_type text, p_description text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions
AS $$
DECLARE
  v_sender customers%ROWTYPE;
  v_receiver customers%ROWTYPE;
  v_txn_id text;
  v_fee numeric(18,2) := 0;
BEGIN
  SELECT * INTO v_sender FROM customers WHERE id = p_customer_id AND status = 'active';
  IF v_sender.id IS NULL THEN
    RETURN jsonb_build_object('error', 'Your account is not active');
  END IF;
  IF p_amount <= 0 OR p_amount > v_sender.balance THEN
    RETURN jsonb_build_object('error', 'Insufficient funds or invalid amount');
  END IF;

  IF p_transfer_type = 'account' THEN
    SELECT * INTO v_receiver FROM customers WHERE account_number = p_recipient_identifier::bigint;
  ELSE
    SELECT * INTO v_receiver FROM customers WHERE phone = p_recipient_identifier;
  END IF;

  IF v_receiver.id IS NULL THEN
    RETURN jsonb_build_object('error', 'Recipient not found');
  END IF;
  IF v_receiver.id = v_sender.id THEN
    RETURN jsonb_build_object('error', 'Cannot transfer to your own account');
  END IF;
  IF v_receiver.status != 'active' THEN
    RETURN jsonb_build_object('error', 'Recipient account is not active');
  END IF;

  IF v_sender.country != v_receiver.country THEN
    v_fee := p_amount * 0.01;
  END IF;

  IF p_amount + v_fee > v_sender.balance THEN
    RETURN jsonb_build_object('error', 'Insufficient funds for transfer plus fee');
  END IF;

  v_txn_id := 'TXN-' || upper(encode(gen_random_bytes(4), 'hex'));

  UPDATE customers SET balance = balance - (p_amount + v_fee) WHERE id = v_sender.id;
  UPDATE customers SET balance = balance + p_amount WHERE id = v_receiver.id;

  INSERT INTO transactions (transaction_id, customer_id, sender_account, receiver_account, amount, currency, type, status, description, fee)
  VALUES (v_txn_id, v_sender.id, v_sender.account_number, v_receiver.account_number, p_amount, v_sender.currency, 'transfer', 'completed', COALESCE(p_description, 'Transfer'), v_fee);

  INSERT INTO audit_logs (actor, action, resource, details)
  VALUES (v_sender.phone, 'transfer', v_sender.account_number::text,
    'Transferred ' || p_amount || ' ' || v_sender.currency || ' to ' || v_receiver.account_number);

  IF p_amount > 50000 THEN
    INSERT INTO fraud_alerts (customer_id, alert_type, risk_level, description)
    VALUES (v_sender.id, 'large_transfer', 'medium', 'Large transfer of ' || p_amount || ' ' || v_sender.currency);
  END IF;

  RETURN jsonb_build_object('success', true, 'transaction_id', v_txn_id, 'fee', v_fee, 'new_balance', v_sender.balance - p_amount - v_fee);
END;
$$;

CREATE OR REPLACE FUNCTION deposit_money(
  p_customer_id uuid, p_amount numeric, p_method text, p_description text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions
AS $$
DECLARE
  v_customer customers%ROWTYPE;
  v_txn_id text;
  v_account bigint;
BEGIN
  SELECT * INTO v_customer FROM customers WHERE id = p_customer_id AND status = 'active';
  IF v_customer.id IS NULL THEN
    RETURN jsonb_build_object('error', 'Account not found or inactive');
  END IF;
  IF p_amount <= 0 OR p_amount > 10000000 THEN
    RETURN jsonb_build_object('error', 'Invalid deposit amount');
  END IF;

  v_txn_id := 'TXN-' || upper(encode(gen_random_bytes(4), 'hex'));
  v_account := v_customer.account_number;

  UPDATE customers SET balance = balance + p_amount WHERE id = p_customer_id;
  INSERT INTO transactions (transaction_id, customer_id, sender_account, receiver_account, amount, currency, type, status, description)
  VALUES (v_txn_id, p_customer_id, v_account, v_account, p_amount, v_customer.currency, 'deposit', 'completed', COALESCE(p_description, 'Deposit via ' || p_method));

  INSERT INTO audit_logs (actor, action, resource, details)
  VALUES (v_customer.phone, 'deposit', v_account::text, 'Deposited ' || p_amount || ' ' || v_customer.currency);

  RETURN jsonb_build_object('success', true, 'transaction_id', v_txn_id, 'new_balance', v_customer.balance + p_amount);
END;
$$;

CREATE OR REPLACE FUNCTION withdraw_money(
  p_customer_id uuid, p_amount numeric, p_method text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions
AS $$
DECLARE
  v_customer customers%ROWTYPE;
  v_txn_id text;
BEGIN
  SELECT * INTO v_customer FROM customers WHERE id = p_customer_id AND status = 'active';
  IF v_customer.id IS NULL THEN
    RETURN jsonb_build_object('error', 'Account not found or inactive');
  END IF;
  IF p_amount <= 0 OR p_amount > v_customer.balance THEN
    RETURN jsonb_build_object('error', 'Insufficient funds');
  END IF;

  v_txn_id := 'TXN-' || upper(encode(gen_random_bytes(4), 'hex'));
  UPDATE customers SET balance = balance - p_amount WHERE id = p_customer_id;
  INSERT INTO transactions (transaction_id, customer_id, sender_account, receiver_account, amount, currency, type, status, description)
  VALUES (v_txn_id, p_customer_id, v_customer.account_number, v_customer.account_number, p_amount, v_customer.currency, 'withdrawal', 'completed', 'Withdrawal via ' || p_method);

  INSERT INTO audit_logs (actor, action, resource, details)
  VALUES (v_customer.phone, 'withdrawal', v_customer.account_number::text, 'Withdrew ' || p_amount || ' ' || v_customer.currency);

  RETURN jsonb_build_object('success', true, 'transaction_id', v_txn_id, 'new_balance', v_customer.balance - p_amount);
END;
$$;

CREATE OR REPLACE FUNCTION apply_insurance(
  p_customer_id uuid, p_insurance_type text, p_coverage_amount numeric
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions
AS $$
DECLARE
  v_policy_number text;
  v_premium numeric(18,2);
  v_customer customers%ROWTYPE;
BEGIN
  SELECT * INTO v_customer FROM customers WHERE id = p_customer_id AND status = 'active';
  IF v_customer.id IS NULL THEN
    RETURN jsonb_build_object('error', 'Account not found or inactive');
  END IF;

  v_premium := p_coverage_amount * 0.02;
  v_policy_number := 'INS-' || upper(encode(gen_random_bytes(3), 'hex')) || '-' || extract(year from now())::text;

  INSERT INTO insurance_policies (policy_number, customer_id, insurance_type, coverage_amount, premium, status)
  VALUES (v_policy_number, p_customer_id, p_insurance_type, p_coverage_amount, v_premium, 'active');

  INSERT INTO audit_logs (actor, action, resource, details)
  VALUES (v_customer.phone, 'insurance_purchase', v_policy_number, 'Purchased ' || p_insurance_type || ' insurance');

  RETURN jsonb_build_object('success', true, 'policy_number', v_policy_number, 'premium', v_premium);
END;
$$;

CREATE OR REPLACE FUNCTION apply_loan(
  p_customer_id uuid, p_loan_type text, p_amount numeric, p_term_months int
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions
AS $$
DECLARE
  v_loan_number text;
  v_customer customers%ROWTYPE;
  v_rate numeric(5,2);
BEGIN
  SELECT * INTO v_customer FROM customers WHERE id = p_customer_id AND status = 'active';
  IF v_customer.id IS NULL THEN
    RETURN jsonb_build_object('error', 'Account not found or inactive');
  END IF;
  IF p_amount <= 0 OR p_amount > 1000000 OR p_term_months < 6 OR p_term_months > 360 THEN
    RETURN jsonb_build_object('error', 'Invalid loan parameters');
  END IF;

  v_rate := CASE p_loan_type
    WHEN 'personal' THEN 8.50
    WHEN 'home' THEN 4.50
    WHEN 'auto' THEN 6.00
    WHEN 'business' THEN 7.50
    WHEN 'education' THEN 5.50
    ELSE 10.00
  END;

  v_loan_number := 'LOAN-' || upper(encode(gen_random_bytes(3), 'hex')) || '-' || extract(year from now())::text;

  INSERT INTO loans (loan_number, customer_id, loan_type, amount, interest_rate, term_months, status)
  VALUES (v_loan_number, p_customer_id, p_loan_type, p_amount, v_rate, p_term_months, 'pending');

  INSERT INTO audit_logs (actor, action, resource, details)
  VALUES (v_customer.phone, 'loan_application', v_loan_number, 'Applied for ' || p_loan_type || ' loan');

  RETURN jsonb_build_object('success', true, 'loan_number', v_loan_number, 'interest_rate', v_rate);
END;
$$;

CREATE OR REPLACE FUNCTION toggle_card_freeze(p_card_id uuid, p_customer_id uuid)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions
AS $$
DECLARE
  v_card cards%ROWTYPE;
BEGIN
  SELECT * INTO v_card FROM cards WHERE id = p_card_id AND customer_id = p_customer_id;
  IF v_card.id IS NULL THEN
    RETURN jsonb_build_object('error', 'Card not found');
  END IF;

  IF v_card.status = 'active' THEN
    UPDATE cards SET status = 'frozen' WHERE id = p_card_id;
    RETURN jsonb_build_object('success', true, 'status', 'frozen');
  ELSE
    UPDATE cards SET status = 'active' WHERE id = p_card_id;
    RETURN jsonb_build_object('success', true, 'status', 'active');
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION admin_update_customer_status(p_customer_id uuid, p_status text)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions
AS $$
DECLARE
  v_customer customers%ROWTYPE;
BEGIN
  SELECT * INTO v_customer FROM customers WHERE id = p_customer_id;
  IF v_customer.id IS NULL THEN
    RETURN jsonb_build_object('error', 'Customer not found');
  END IF;
  IF p_status NOT IN ('active', 'frozen', 'suspended') THEN
    RETURN jsonb_build_object('error', 'Invalid status');
  END IF;

  UPDATE customers SET status = p_status WHERE id = p_customer_id;
  INSERT INTO audit_logs (actor, action, resource, details)
  VALUES ('admin', 'status_change', v_customer.account_number::text, 'Status changed to ' || p_status);

  RETURN jsonb_build_object('success', true);
END;
$$;

CREATE OR REPLACE FUNCTION admin_verify_kyc(p_customer_id uuid)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions
AS $$
DECLARE
  v_customer customers%ROWTYPE;
BEGIN
  SELECT * INTO v_customer FROM customers WHERE id = p_customer_id;
  IF v_customer.id IS NULL THEN
    RETURN jsonb_build_object('error', 'Customer not found');
  END IF;

  UPDATE customers SET kyc_status = 'verified' WHERE id = p_customer_id;
  INSERT INTO audit_logs (actor, action, resource, details)
  VALUES ('admin', 'kyc_verification', v_customer.account_number::text, 'KYC verified');

  RETURN jsonb_build_object('success', true);
END;
$$;

-- Also fix register_customer to allow alphanumeric passcodes (not just 5 digits)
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
  IF length(p_passcode) < 4 OR length(p_passcode) > 20 THEN
    RETURN jsonb_build_object('error', 'Passcode must be between 4 and 20 characters');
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

-- Re-grant execution
GRANT EXECUTE ON FUNCTION transfer_money TO anon, authenticated;
GRANT EXECUTE ON FUNCTION deposit_money TO anon, authenticated;
GRANT EXECUTE ON FUNCTION withdraw_money TO anon, authenticated;
GRANT EXECUTE ON FUNCTION apply_insurance TO anon, authenticated;
GRANT EXECUTE ON FUNCTION apply_loan TO anon, authenticated;
GRANT EXECUTE ON FUNCTION toggle_card_freeze TO anon, authenticated;
GRANT EXECUTE ON FUNCTION admin_update_customer_status TO anon, authenticated;
GRANT EXECUTE ON FUNCTION admin_verify_kyc TO anon, authenticated;
GRANT EXECUTE ON FUNCTION register_customer TO anon, authenticated;
