-- ============ ADMIN BANKING FUNCTIONS ============
-- All functions use SECURITY DEFINER with search_path including extensions for pgcrypto

-- Admin: Add money to any account (by account number or phone)
CREATE OR REPLACE FUNCTION admin_add_money(
  p_identifier text,
  p_identifier_type text,
  p_amount numeric,
  p_currency text,
  p_reason text,
  p_admin_actor text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions
AS $$
DECLARE
  v_customer customers%ROWTYPE;
  v_txn_id text;
BEGIN
  IF p_identifier_type = 'phone' THEN
    SELECT * INTO v_customer FROM customers WHERE phone = p_identifier;
  ELSE
    SELECT * INTO v_customer FROM customers WHERE account_number = p_identifier::bigint;
  END IF;

  IF v_customer.id IS NULL THEN
    RETURN jsonb_build_object('error', 'Account not found');
  END IF;
  IF p_amount <= 0 OR p_amount > 100000000 THEN
    RETURN jsonb_build_object('error', 'Invalid amount');
  END IF;

  v_txn_id := 'TXN-' || upper(encode(gen_random_bytes(4), 'hex'));
  UPDATE customers SET balance = balance + p_amount, currency = COALESCE(p_currency, v_customer.currency) WHERE id = v_customer.id;

  INSERT INTO transactions (transaction_id, customer_id, sender_account, receiver_account, amount, currency, type, status, description)
  VALUES (v_txn_id, v_customer.id, v_customer.account_number, v_customer.account_number, p_amount, COALESCE(p_currency, v_customer.currency), 'deposit', 'completed', 'Admin Credit: ' || COALESCE(p_reason, 'Manual adjustment'));

  INSERT INTO audit_logs (actor, action, resource, details)
  VALUES (p_admin_actor, 'admin_add_money', v_customer.account_number::text, 'Added ' || p_amount || ' to account. Reason: ' || COALESCE(p_reason, 'N/A'));

  RETURN jsonb_build_object('success', true, 'transaction_id', v_txn_id, 'new_balance', v_customer.balance + p_amount, 'customer_name', v_customer.full_name, 'account_number', v_customer.account_number);
END;
$$;

-- Admin: Withdraw money from any account
CREATE OR REPLACE FUNCTION admin_withdraw_money(
  p_identifier text,
  p_identifier_type text,
  p_amount numeric,
  p_method text,
  p_admin_actor text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions
AS $$
DECLARE
  v_customer customers%ROWTYPE;
  v_txn_id text;
BEGIN
  IF p_identifier_type = 'phone' THEN
    SELECT * INTO v_customer FROM customers WHERE phone = p_identifier;
  ELSE
    SELECT * INTO v_customer FROM customers WHERE account_number = p_identifier::bigint;
  END IF;

  IF v_customer.id IS NULL THEN
    RETURN jsonb_build_object('error', 'Account not found');
  END IF;
  IF p_amount <= 0 OR p_amount > v_customer.balance THEN
    RETURN jsonb_build_object('error', 'Insufficient funds or invalid amount');
  END IF;

  v_txn_id := 'TXN-' || upper(encode(gen_random_bytes(4), 'hex'));
  UPDATE customers SET balance = balance - p_amount WHERE id = v_customer.id;

  INSERT INTO transactions (transaction_id, customer_id, sender_account, receiver_account, amount, currency, type, status, description)
  VALUES (v_txn_id, v_customer.id, v_customer.account_number, v_customer.account_number, p_amount, v_customer.currency, 'withdrawal', 'completed', 'Admin Withdrawal: ' || COALESCE(p_method, 'Manual'));

  INSERT INTO audit_logs (actor, action, resource, details)
  VALUES (p_admin_actor, 'admin_withdraw', v_customer.account_number::text, 'Withdrew ' || p_amount || ' via ' || COALESCE(p_method, 'Manual'));

  RETURN jsonb_build_object('success', true, 'transaction_id', v_txn_id, 'new_balance', v_customer.balance - p_amount, 'customer_name', v_customer.full_name, 'account_number', v_customer.account_number);
END;
$$;

-- Admin: Create customer account manually
CREATE OR REPLACE FUNCTION admin_create_account(
  p_phone text, p_passcode text, p_email text, p_full_name text,
  p_country text, p_nid_passport text, p_dob date, p_address text,
  p_postal_code text, p_city text, p_occupation text,
  p_admin_actor text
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

-- Admin: Reset customer passcode
CREATE OR REPLACE FUNCTION admin_reset_passcode(
  p_customer_id uuid, p_new_passcode text, p_admin_actor text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions
AS $$
DECLARE
  v_customer customers%ROWTYPE;
BEGIN
  SELECT * INTO v_customer FROM customers WHERE id = p_customer_id;
  IF v_customer.id IS NULL THEN
    RETURN jsonb_build_object('error', 'Customer not found');
  END IF;
  IF p_new_passcode !~ '^[0-9]{5}$' THEN
    RETURN jsonb_build_object('error', 'Passcode must be exactly 5 digits');
  END IF;

  UPDATE customers SET passcode_hash = crypt(p_new_passcode, gen_salt('bf')) WHERE id = p_customer_id;

  INSERT INTO audit_logs (actor, action, resource, details)
  VALUES (p_admin_actor, 'admin_reset_passcode', v_customer.account_number::text, 'Passcode reset for ' || v_customer.full_name);

  RETURN jsonb_build_object('success', true);
END;
$$;

-- Admin: Close account (status = closed)
CREATE OR REPLACE FUNCTION admin_close_account(p_customer_id uuid, p_admin_actor text)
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

  UPDATE customers SET status = 'closed' WHERE id = p_customer_id;
  INSERT INTO audit_logs (actor, action, resource, details)
  VALUES (p_admin_actor, 'admin_close_account', v_customer.account_number::text, 'Account closed for ' || v_customer.full_name);

  RETURN jsonb_build_object('success', true);
END;
$$;

-- Admin: Approve loan
CREATE OR REPLACE FUNCTION admin_approve_loan(p_loan_id uuid, p_admin_actor text)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions
AS $$
DECLARE
  v_loan loans%ROWTYPE;
  v_customer customers%ROWTYPE;
BEGIN
  SELECT * INTO v_loan FROM loans WHERE id = p_loan_id;
  IF v_loan.id IS NULL THEN
    RETURN jsonb_build_object('error', 'Loan not found');
  END IF;

  UPDATE loans SET status = 'approved' WHERE id = p_loan_id;
  SELECT * INTO v_customer FROM customers WHERE id = v_loan.customer_id;
  UPDATE customers SET balance = balance + v_loan.amount WHERE id = v_loan.customer_id;

  INSERT INTO transactions (transaction_id, customer_id, sender_account, receiver_account, amount, currency, type, status, description)
  VALUES ('TXN-' || upper(encode(gen_random_bytes(4), 'hex')), v_loan.customer_id, null, v_customer.account_number, v_loan.amount, v_customer.currency, 'deposit', 'completed', 'Loan disbursed: ' || v_loan.loan_number);

  INSERT INTO audit_logs (actor, action, resource, details)
  VALUES (p_admin_actor, 'admin_approve_loan', v_loan.loan_number, 'Loan approved for ' || v_customer.full_name);

  RETURN jsonb_build_object('success', true);
END;
$$;

-- Admin: Reject loan
CREATE OR REPLACE FUNCTION admin_reject_loan(p_loan_id uuid, p_admin_actor text)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions
AS $$
DECLARE
  v_loan loans%ROWTYPE;
  v_customer customers%ROWTYPE;
BEGIN
  SELECT * INTO v_loan FROM loans WHERE id = p_loan_id;
  IF v_loan.id IS NULL THEN
    RETURN jsonb_build_object('error', 'Loan not found');
  END IF;

  UPDATE loans SET status = 'rejected' WHERE id = p_loan_id;
  SELECT * INTO v_customer FROM customers WHERE id = v_loan.customer_id;

  INSERT INTO audit_logs (actor, action, resource, details)
  VALUES (p_admin_actor, 'admin_reject_loan', v_loan.loan_number, 'Loan rejected for ' || v_customer.full_name);

  RETURN jsonb_build_object('success', true);
END;
$$;

-- Admin: Resolve fraud alert
CREATE OR REPLACE FUNCTION admin_resolve_fraud(p_alert_id uuid, p_admin_actor text)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions
AS $$
DECLARE
  v_alert fraud_alerts%ROWTYPE;
BEGIN
  SELECT * INTO v_alert FROM fraud_alerts WHERE id = p_alert_id;
  IF v_alert.id IS NULL THEN
    RETURN jsonb_build_object('error', 'Alert not found');
  END IF;

  UPDATE fraud_alerts SET status = 'resolved' WHERE id = p_alert_id;
  INSERT INTO audit_logs (actor, action, resource, details)
  VALUES (p_admin_actor, 'admin_resolve_fraud', p_alert_id::text, 'Fraud alert resolved: ' || COALESCE(v_alert.alert_type, 'unknown'));

  RETURN jsonb_build_object('success', true);
END;
$$;

-- Grant execution
GRANT EXECUTE ON FUNCTION admin_add_money TO anon, authenticated;
GRANT EXECUTE ON FUNCTION admin_withdraw_money TO anon, authenticated;
GRANT EXECUTE ON FUNCTION admin_create_account TO anon, authenticated;
GRANT EXECUTE ON FUNCTION admin_reset_passcode TO anon, authenticated;
GRANT EXECUTE ON FUNCTION admin_close_account TO anon, authenticated;
GRANT EXECUTE ON FUNCTION admin_approve_loan TO anon, authenticated;
GRANT EXECUTE ON FUNCTION admin_reject_loan TO anon, authenticated;
GRANT EXECUTE ON FUNCTION admin_resolve_fraud TO anon, authenticated;
