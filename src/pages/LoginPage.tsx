import { useState, useEffect } from 'react';
import { Building2, Lock, Shield, ArrowLeft, CheckCircle2, AlertCircle } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { playLoginBeep } from '@/lib/beep';
import type { Customer } from '@/lib/types';

interface LoginPageProps {
  onNavigate: (page: string) => void;
}

export default function LoginPage({ onNavigate }: LoginPageProps) {
  const { login } = useAuth();
  const [phone, setPhone] = useState('');
  const [passcode, setPasscode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [maintenanceMode, setMaintenanceMode] = useState(false);

  useEffect(() => {
    supabase.from('system_settings').select('value').eq('key', 'maintenance_mode').single()
      .then(({ data }) => {
        if (data?.value === 'true') setMaintenanceMode(true);
      });
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    if (!phone || passcode.length < 4) {
      setError('Please enter your phone number and passcode');
      setLoading(false);
      return;
    }

    try {
      if (maintenanceMode) {
        const { data: adminCheck } = await supabase
          .from('customers')
          .select('is_admin')
          .eq('phone', phone)
          .eq('is_admin', true)
          .maybeSingle();
        if (!adminCheck) {
          throw new Error('System is under maintenance. Only administrators can log in at this time. Please try again later.');
        }
      }
      const browser = navigator.userAgent;
      const { data, error: rpcError } = await supabase.rpc('verify_login', {
        p_phone: phone,
        p_passcode: passcode,
        p_ip: 'client',
        p_country: 'unknown',
        p_browser: browser.slice(0, 100),
        p_device: navigator.platform || 'unknown',
      });

      if (rpcError) throw rpcError;
      if (data?.error) throw new Error(data.error);

      const customer = data.customer as Customer;
      playLoginBeep();
      login(customer);
      onNavigate(customer.is_admin ? 'admin' : 'dashboard');
    } catch (err: any) {
      setError(err.message || 'Login failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 text-black font-sans flex flex-col">
      <header className="bg-white border-b border-gray-200">
        <div className="max-w-3xl mx-auto px-4 py-3 flex items-center justify-between">
          <button onClick={() => onNavigate('home')} className="flex items-center gap-2.5">
            <div className="w-9 h-9 bg-[#0a1628] flex items-center justify-center rounded-sm">
              <Building2 className="w-5 h-5 text-white" />
            </div>
            <span className="font-bold text-sm">Bank of United</span>
          </button>
          <button onClick={() => onNavigate('register')} className="text-sm text-gray-600 hover:text-black">
            New here? <span className="font-semibold text-[#1a3a5c]">Open Account</span>
          </button>
        </div>
      </header>

      <div className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md">
          <div className="text-center mb-8">
            <div className="w-14 h-14 bg-[#0a1628] flex items-center justify-center rounded-sm mx-auto mb-4">
              <Lock className="w-7 h-7 text-white" />
            </div>
            <h1 className="text-2xl font-bold mb-1">Online Banking Sign In</h1>
            <p className="text-sm text-gray-500">Enter your phone number and passcode</p>
          </div>

          <div className="bg-white border border-gray-200 rounded-sm shadow-sm p-8">
            {maintenanceMode && (
              <div className="mb-4 px-4 py-3 bg-yellow-50 border border-yellow-300 rounded-sm text-sm text-yellow-800 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                System is under maintenance. Only administrators can log in.
              </div>
            )}
            {error && (
              <div className="mb-4 px-4 py-3 bg-red-50 border border-red-200 rounded-sm text-sm text-red-700">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <label className="block text-sm font-semibold mb-1.5">Phone Number</label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/[^0-9]/g, ''))}
                  placeholder="Enter your registered phone number"
                  className="w-full px-3 py-2.5 border border-gray-300 rounded-sm text-sm focus:outline-none focus:border-[#1a3a5c]"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold mb-1.5">Passcode</label>
                <input
                  type="password"
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value.slice(0, 20))}
                  placeholder="Enter your passcode"
                  maxLength={20}
                  className="w-full px-3 py-2.5 border border-gray-300 rounded-sm text-sm focus:outline-none focus:border-[#1a3a5c]"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 bg-[#0a1628] text-white font-semibold rounded-sm hover:bg-[#1a3a5c] disabled:opacity-50 transition-colors"
              >
                {loading ? 'Verifying...' : 'Sign In Securely'}
              </button>
            </form>

            <div className="mt-6 pt-6 border-t border-gray-100 text-center">
              <p className="text-xs text-gray-500">Don't have an account?</p>
              <button
                onClick={() => onNavigate('register')}
                className="text-sm font-semibold text-[#1a3a5c] mt-1"
              >
                Open a new account
              </button>
            </div>
          </div>

          <div className="flex items-center justify-center gap-4 mt-6 text-xs text-gray-400">
            <span className="flex items-center gap-1"><Lock className="w-3 h-3" /> 256-bit Encrypted</span>
            <span className="flex items-center gap-1"><Shield className="w-3 h-3" /> Secure Session</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function RegisterSuccessPage({ accountNumber, onNavigate }: { accountNumber: string; onNavigate: (page: string) => void }) {
  return (
    <div className="min-h-screen bg-gray-50 text-black font-sans flex flex-col">
      <header className="bg-white border-b border-gray-200">
        <div className="max-w-3xl mx-auto px-4 py-3 flex items-center gap-2.5">
          <div className="w-9 h-9 bg-[#0a1628] flex items-center justify-center rounded-sm">
            <Building2 className="w-5 h-5 text-white" />
          </div>
          <span className="font-bold text-sm">Bank of United</span>
        </div>
      </header>

      <div className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md text-center">
          <div className="w-16 h-16 bg-green-600 flex items-center justify-center rounded-full mx-auto mb-6">
            <CheckCircle2 className="w-10 h-10 text-white" />
          </div>
          <h1 className="text-2xl font-bold mb-2">Account Created Successfully</h1>
          <p className="text-sm text-gray-500 mb-6">Your Bank of United account is ready to use.</p>

          <div className="bg-white border border-gray-200 rounded-sm p-6 mb-6">
            <p className="text-xs text-gray-500 uppercase tracking-wider mb-2">Your Account Number</p>
            <p className="text-3xl font-bold tracking-wider text-[#0a1628]">{accountNumber}</p>
            <p className="text-xs text-gray-400 mt-3">Please save this number. You will need it for transfers and banking services.</p>
          </div>

          <button
            onClick={() => onNavigate('login')}
            className="px-6 py-3 bg-[#0a1628] text-white font-semibold rounded-sm hover:bg-[#1a3a5c] flex items-center gap-2 mx-auto"
          >
            Sign In to Your Account
            <ArrowLeft className="w-4 h-4 rotate-180" />
          </button>
        </div>
      </div>
    </div>
  );
}
