import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import type { Customer } from '@/lib/types';
import { supabase } from '@/lib/supabase';

interface AuthContextValue {
  customer: Customer | null;
  isAdmin: boolean;
  login: (customer: Customer) => void;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const STORAGE_KEY = 'bou_customer';
const ADMIN_KEY = 'bou_admin';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const restoreSession = async () => {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (!stored) {
        return;
      }

      try {
        const savedCustomer = JSON.parse(stored) as Customer;
        const { data, error } = await supabase
          .from('customers')
          .select('*')
          .eq('id', savedCustomer.id)
          .maybeSingle();

        if (cancelled) return;
        if (error || !data || data.status !== 'active') {
          localStorage.removeItem(STORAGE_KEY);
          localStorage.removeItem(ADMIN_KEY);
          setCustomer(null);
          setIsAdmin(false);
          return;
        }

        setCustomer(data as Customer);
        setIsAdmin(data.is_admin);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
        localStorage.setItem(ADMIN_KEY, data.is_admin ? 'true' : 'false');
      } catch {
        localStorage.removeItem(STORAGE_KEY);
        localStorage.removeItem(ADMIN_KEY);
      }
    };

    restoreSession();
    return () => {
      cancelled = true;
    };
  }, []);

  const login = (cust: Customer) => {
    setCustomer(cust);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cust));
    if (cust.is_admin) {
      setIsAdmin(true);
      localStorage.setItem(ADMIN_KEY, 'true');
    }
  };

  const logout = () => {
    setCustomer(null);
    setIsAdmin(false);
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(ADMIN_KEY);
  };

  return (
    <AuthContext.Provider value={{ customer, isAdmin, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
