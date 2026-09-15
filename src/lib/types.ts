export interface Customer {
  id: string;
  account_number: number;
  phone: string;
  email: string;
  full_name: string;
  country: string;
  nid_passport: string;
  dob: string | null;
  address: string | null;
  postal_code: string | null;
  city: string | null;
  occupation: string | null;
  balance: number;
  currency: string;
  status: 'active' | 'frozen' | 'suspended' | 'closed';
  kyc_status: 'pending' | 'verified' | 'rejected';
  is_admin: boolean;
  created_at: string;
  last_login_at: string | null;
}

export interface Transaction {
  id: string;
  transaction_id: string;
  sender_account: number | null;
  receiver_account: number | null;
  customer_id: string | null;
  amount: number;
  currency: string;
  type: 'deposit' | 'withdrawal' | 'transfer';
  status: string;
  description: string | null;
  fee: number;
  created_at: string;
}

export interface InsurancePolicy {
  id: string;
  policy_number: string;
  customer_id: string;
  insurance_type: string;
  coverage_amount: number;
  premium: number;
  status: string;
  created_at: string;
}

export interface Loan {
  id: string;
  loan_number: string;
  customer_id: string;
  loan_type: string;
  amount: number;
  interest_rate: number;
  term_months: number;
  status: string;
  created_at: string;
}

export interface Card {
  id: string;
  card_number: string;
  customer_id: string;
  card_type: string;
  cardholder_name: string;
  expiry: string;
  status: 'active' | 'frozen';
  spending_limit: number;
  created_at: string;
}

export interface LoginLog {
  id: string;
  phone: string;
  customer_id: string | null;
  ip: string | null;
  country: string | null;
  browser: string | null;
  device: string | null;
  success: boolean;
  created_at: string;
}

export interface AuditLog {
  id: string;
  actor: string;
  action: string;
  resource: string | null;
  details: string | null;
  created_at: string;
}

export interface FraudAlert {
  id: string;
  customer_id: string | null;
  alert_type: string;
  risk_level: 'low' | 'medium' | 'high' | 'critical';
  description: string | null;
  status: string;
  created_at: string;
}
