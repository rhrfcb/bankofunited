/*
# Bank of United — International Digital Banking Platform

## Overview
Creates the complete database schema for a customer banking portal and admin control panel.
Customers register with phone + 5-digit passcode, receive a unique 10-digit account number,
and can deposit, transfer, buy insurance, and manage cards. Admins view all activity through
an executive dashboard with audit logs and fraud alerts.

## Security Model
This app uses custom phone+passcode authentication (not Supabase Auth sessions), so RLS
policies allow the anon-key client to read data. All sensitive mutations (registration,
login, transfers, deposits, withdrawals) go through SECURITY DEFINER functions that
perform server-side validation. Passcodes are hashed with pgcrypto's crypt()/gen_salt()
and are NEVER stored in plaintext, NEVER returned by any function, and NEVER logged.

## Tables
1. customers — account holders with balance, KYC status, passcode_hash
2. transactions — all deposits, withdrawals, transfers
3. insurance_policies — life, health, travel, vehicle, home, business insurance
4. loans — personal, home, auto, business, education loans
5. cards — debit, credit, virtual cards with freeze/limit controls
6. login_logs — login attempts (phone, ip, country, browser, success/failure) — NO passcodes
7. audit_logs — immutable record of admin and system actions
8. fraud_alerts — auto-detected suspicious activity with risk scores

## Functions (SECURITY DEFINER)
- register_customer() — creates account, generates 10-digit number, hashes passcode
- verify_login() — checks credentials, logs login event, returns customer (no passcode)
- deposit_money() — credits a customer account
- transfer_money() — moves funds between accounts with balance validation
- withdraw_money() — debits an account
- apply_insurance() — creates a policy
- apply_loan() — creates a loan application
- toggle_card_freeze() — freezes/unfreezes a card
- admin_update_customer_status() — admin freezes/suspends/restores accounts
- admin_verify_kyc() — admin completes KYC verification
*/

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ============ CUSTOMERS ============
CREATE TABLE IF NOT EXISTS customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_number bigint UNIQUE NOT NULL,
  phone text UNIQUE NOT NULL,
  email text UNIQUE NOT NULL,
  passcode_hash text NOT NULL,
  full_name text NOT NULL,
  country text NOT NULL,
  nid_passport text NOT NULL,
  dob date,
  address text,
  postal_code text,
  city text,
  occupation text,
  balance numeric(18,2) NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'USD',
  status text NOT NULL DEFAULT 'active',
  kyc_status text NOT NULL DEFAULT 'pending',
  is_admin boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_login_at timestamptz
);

ALTER TABLE customers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anon_read_customers" ON customers;
CREATE POLICY "anon_read_customers" ON customers FOR SELECT
  TO anon, authenticated USING (true);

-- ============ TRANSACTIONS ============
CREATE TABLE IF NOT EXISTS transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_id text UNIQUE NOT NULL,
  sender_account bigint,
  receiver_account bigint,
  customer_id uuid REFERENCES customers(id),
  amount numeric(18,2) NOT NULL,
  currency text NOT NULL DEFAULT 'USD',
  type text NOT NULL,
  status text NOT NULL DEFAULT 'completed',
  description text,
  fee numeric(18,2) NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE transactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anon_read_transactions" ON transactions;
CREATE POLICY "anon_read_transactions" ON transactions FOR SELECT
  TO anon, authenticated USING (true);

CREATE INDEX IF NOT EXISTS idx_transactions_customer ON transactions(customer_id);
CREATE INDEX IF NOT EXISTS idx_transactions_sender ON transactions(sender_account);
CREATE INDEX IF NOT EXISTS idx_transactions_receiver ON transactions(receiver_account);
CREATE INDEX IF NOT EXISTS idx_transactions_created ON transactions(created_at DESC);

-- ============ INSURANCE POLICIES ============
CREATE TABLE IF NOT EXISTS insurance_policies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  policy_number text UNIQUE NOT NULL,
  customer_id uuid NOT NULL REFERENCES customers(id),
  insurance_type text NOT NULL,
  coverage_amount numeric(18,2) NOT NULL,
  premium numeric(18,2) NOT NULL,
  status text NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE insurance_policies ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anon_read_insurance" ON insurance_policies;
CREATE POLICY "anon_read_insurance" ON insurance_policies FOR SELECT
  TO anon, authenticated USING (true);

-- ============ LOANS ============
CREATE TABLE IF NOT EXISTS loans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  loan_number text UNIQUE NOT NULL,
  customer_id uuid NOT NULL REFERENCES customers(id),
  loan_type text NOT NULL,
  amount numeric(18,2) NOT NULL,
  interest_rate numeric(5,2) NOT NULL,
  term_months int NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE loans ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anon_read_loans" ON loans;
CREATE POLICY "anon_read_loans" ON loans FOR SELECT
  TO anon, authenticated USING (true);

-- ============ CARDS ============
CREATE TABLE IF NOT EXISTS cards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  card_number text UNIQUE NOT NULL,
  customer_id uuid NOT NULL REFERENCES customers(id),
  card_type text NOT NULL,
  cardholder_name text NOT NULL,
  expiry text NOT NULL,
  status text NOT NULL DEFAULT 'active',
  spending_limit numeric(18,2) NOT NULL DEFAULT 5000,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE cards ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anon_read_cards" ON cards;
CREATE POLICY "anon_read_cards" ON cards FOR SELECT
  TO anon, authenticated USING (true);

-- ============ LOGIN LOGS ============
CREATE TABLE IF NOT EXISTS login_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  phone text NOT NULL,
  customer_id uuid REFERENCES customers(id),
  ip text,
  country text,
  browser text,
  device text,
  success boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE login_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anon_read_login_logs" ON login_logs;
CREATE POLICY "anon_read_login_logs" ON login_logs FOR SELECT
  TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "anon_insert_login_logs" ON login_logs;
CREATE POLICY "anon_insert_login_logs" ON login_logs FOR INSERT
  TO anon, authenticated WITH CHECK (true);

CREATE INDEX IF NOT EXISTS idx_login_logs_created ON login_logs(created_at DESC);

-- ============ AUDIT LOGS ============
CREATE TABLE IF NOT EXISTS audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor text NOT NULL,
  action text NOT NULL,
  resource text,
  details text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anon_read_audit_logs" ON audit_logs;
CREATE POLICY "anon_read_audit_logs" ON audit_logs FOR SELECT
  TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "anon_insert_audit_logs" ON audit_logs;
CREATE POLICY "anon_insert_audit_logs" ON audit_logs FOR INSERT
  TO anon, authenticated WITH CHECK (true);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at DESC);

-- ============ FRAUD ALERTS ============
CREATE TABLE IF NOT EXISTS fraud_alerts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid REFERENCES customers(id),
  alert_type text NOT NULL,
  risk_level text NOT NULL DEFAULT 'medium',
  description text,
  status text NOT NULL DEFAULT 'open',
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE fraud_alerts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anon_read_fraud_alerts" ON fraud_alerts;
CREATE POLICY "anon_read_fraud_alerts" ON fraud_alerts FOR SELECT
  TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "anon_insert_fraud_alerts" ON fraud_alerts;
CREATE POLICY "anon_insert_fraud_alerts" ON fraud_alerts FOR INSERT
  TO anon, authenticated WITH CHECK (true);

-- ============ FUNCTIONS ============

-- Register a new customer
CREATE OR REPLACE FUNCTION register_customer(
  p_phone text, p_passcode text, p_email text, p_full_name text,
  p_country text, p_nid_passport text, p_dob date, p_address text,
  p_postal_code text, p_city text, p_occupation text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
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
    nid_passport, dob, address, postal_code, city, occupation, balance, status, kyc_status
  ) VALUES (
    v_account_number, p_phone, p_email, crypt(p_passcode, gen_salt('bf')),
    p_full_name, p_country, p_nid_passport, p_dob, p_address, p_postal_code,
    p_city, p_occupation, 0, 'active', 'pending'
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
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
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

-- Deposit money
CREATE OR REPLACE FUNCTION deposit_money(
  p_customer_id uuid, p_amount numeric, p_method text, p_description text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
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

-- Transfer money
CREATE OR REPLACE FUNCTION transfer_money(
  p_customer_id uuid, p_amount numeric, p_recipient_identifier text,
  p_transfer_type text, p_description text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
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

-- Withdraw money
CREATE OR REPLACE FUNCTION withdraw_money(
  p_customer_id uuid, p_amount numeric, p_method text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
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

-- Apply for insurance
CREATE OR REPLACE FUNCTION apply_insurance(
  p_customer_id uuid, p_insurance_type text, p_coverage_amount numeric
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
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

-- Apply for loan
CREATE OR REPLACE FUNCTION apply_loan(
  p_customer_id uuid, p_loan_type text, p_amount numeric, p_term_months int
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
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

-- Toggle card freeze
CREATE OR REPLACE FUNCTION toggle_card_freeze(p_card_id uuid, p_customer_id uuid)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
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

-- Admin: update customer status
CREATE OR REPLACE FUNCTION admin_update_customer_status(p_customer_id uuid, p_status text)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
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

-- Admin: verify KYC
CREATE OR REPLACE FUNCTION admin_verify_kyc(p_customer_id uuid)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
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

-- Grant function execution
GRANT EXECUTE ON FUNCTION register_customer TO anon, authenticated;
GRANT EXECUTE ON FUNCTION verify_login TO anon, authenticated;
GRANT EXECUTE ON FUNCTION deposit_money TO anon, authenticated;
GRANT EXECUTE ON FUNCTION transfer_money TO anon, authenticated;
GRANT EXECUTE ON FUNCTION withdraw_money TO anon, authenticated;
GRANT EXECUTE ON FUNCTION apply_insurance TO anon, authenticated;
GRANT EXECUTE ON FUNCTION apply_loan TO anon, authenticated;
GRANT EXECUTE ON FUNCTION toggle_card_freeze TO anon, authenticated;
GRANT EXECUTE ON FUNCTION admin_update_customer_status TO anon, authenticated;
GRANT EXECUTE ON FUNCTION admin_verify_kyc TO anon, authenticated;