import { useState, useEffect } from 'react';
import { Building2, ArrowLeft, ArrowRight, Check, Shield, Lock, AlertCircle } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { COUNTRIES } from '@/lib/countries';
import { useSecurityVerification } from '@/lib/security';
import SecurityOverlay from '@/components/SecurityOverlay';
import { getDeviceInfo, checkVPN, type DeviceInfo } from '@/lib/deviceInfo';
import { downloadReceipt, type ReceiptData } from '@/lib/receipt';

interface RegisterPageProps {
  onNavigate: (page: string) => void;
  onRegisterSuccess: (accountNumber: string) => void;
}

const STEPS = ['Country', 'Identity', 'Contact', 'Passcode', 'Review'];

export default function RegisterPage({ onNavigate, onRegisterSuccess }: RegisterPageProps) {
  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [deviceInfo, setDeviceInfo] = useState<DeviceInfo | null>(null);
  const [vpnBlocked, setVpnBlocked] = useState(false);
  const [receiptOffer, setReceiptOffer] = useState<ReceiptData | null>(null);

  const { state: secState, verify, reset, steps: secSteps } = useSecurityVerification();

  useEffect(() => {
    supabase.from('system_settings').select('value').eq('key', 'maintenance_mode').single()
      .then(({ data }) => { if (data?.value === 'true') setMaintenanceMode(true); });
    getDeviceInfo().then(setDeviceInfo);
    checkVPN().then((v) => { if (v.isVPN || v.isProxy) setVpnBlocked(true); });
  }, []);

  const [form, setForm] = useState({
    country: '',
    phone: '',
    full_name: '',
    dob: '',
    nid_passport: '',
    email: '',
    address: '',
    postal_code: '',
    city: '',
    occupation: '',
    passcode: '',
    passcodeConfirm: '',
  });

  const update = (key: string, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setError('');
  };

  const selectedCountry = COUNTRIES.find((c) => c.name === form.country);

  const validateStep = (): boolean => {
    setError('');
    if (step === 0) {
      if (!form.country) { setError('Please select your country'); return false; }
      if (!form.phone || form.phone.length < 6) { setError('Please enter a valid phone number'); return false; }
    }
    if (step === 1) {
      if (!form.full_name) { setError('Please enter your full name'); return false; }
      if (!form.dob) { setError('Please enter your date of birth'); return false; }
      if (!form.nid_passport) { setError('Please enter your National ID or Passport number'); return false; }
    }
    if (step === 2) {
      if (!form.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) { setError('Please enter a valid email address'); return false; }
      if (!form.address) { setError('Please enter your address'); return false; }
      if (!form.city) { setError('Please enter your city'); return false; }
      if (!form.postal_code) { setError('Please enter your postal code'); return false; }
      if (!form.occupation) { setError('Please enter your occupation'); return false; }
    }
    if (step === 3) {
      if (form.passcode.length < 4) { setError('Passcode must be at least 4 characters'); return false; }
      if (form.passcode !== form.passcodeConfirm) { setError('Passcodes do not match'); return false; }
    }
    if (step === 4) {
      if (!agreed) { setError('Please accept the terms to continue'); return false; }
    }
    return true;
  };

  const next = () => {
    if (!validateStep()) return;
    if (step < 4) setStep(step + 1);
  };

  const back = () => {
    setError('');
    if (step > 0) setStep(step - 1);
  };

  const submit = async () => {
    if (!validateStep()) return;
    if (maintenanceMode) { setError('System is under maintenance. New account creation is temporarily unavailable.'); return; }
    if (vpnBlocked) { setError('For your account security, VPN or Proxy connections are not permitted.'); return; }
    setLoading(true);
    setError('');

    await verify();
    try {
      const { data, error: rpcError } = await supabase.rpc('register_customer', {
        p_phone: form.phone,
        p_passcode: form.passcode,
        p_email: form.email,
        p_full_name: form.full_name,
        p_country: form.country,
        p_nid_passport: form.nid_passport,
        p_dob: form.dob,
        p_address: form.address,
        p_postal_code: form.postal_code,
        p_city: form.city,
        p_occupation: form.occupation,
      });

      if (rpcError) throw rpcError;
      if (data?.error) throw new Error(data.error);

      const accountNumber = String(data.account_number);
      const receipt: ReceiptData = {
        receiptId: `RCP-${Date.now()}`,
        transactionId: `REG-${accountNumber}`,
        date: new Date().toLocaleString(),
        customerName: form.full_name,
        accountNumber,
        transactionType: 'Account Creation',
        amount: '—',
        balance: '0.00',
        deviceInfo,
        securityStatus: 'Verified — 5-Step Security Process Complete',
      };
      try {
        await supabase.from('security_events').insert({
          phone: form.phone, event_type: 'account_creation',
          ip: deviceInfo?.ip, device: deviceInfo ? `${deviceInfo.deviceType} — ${deviceInfo.os}` : null,
          browser: deviceInfo?.browser, network_type: deviceInfo?.networkType,
          location: deviceInfo ? `${deviceInfo.city}, ${deviceInfo.country}` : null, status: 'success',
        });
      } catch { /* non-critical */ }
      setReceiptOffer(receipt);
      onRegisterSuccess(accountNumber);
    } catch (err: any) {
      setError(err.message || 'Registration failed. Please try again.');
    } finally {
      setLoading(false);
      reset();
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 text-black font-sans">
      <SecurityOverlay active={secState.active} step={secState.step} steps={secSteps} />

      {receiptOffer && (
        <div className="fixed inset-0 bg-black/50 z-[95] flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-white rounded-sm max-w-md w-full p-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 bg-green-100 rounded-full flex items-center justify-center">
                <Check className="w-6 h-6 text-green-600" />
              </div>
              <div>
                <h3 className="font-bold text-sm">Account Created Successfully</h3>
                <p className="text-xs text-gray-500">Security verified — receipt ready</p>
              </div>
            </div>
            <div className="bg-gray-50 border border-gray-200 rounded-sm p-4 mb-4 text-sm space-y-1">
              <div className="flex justify-between"><span className="text-gray-500">Type:</span><span className="font-medium">Account Creation</span></div>
              <div className="flex justify-between"><span className="text-gray-500">Account #:</span><span className="font-mono text-xs">{receiptOffer.accountNumber}</span></div>
              <div className="flex justify-between"><span className="text-gray-500">Receipt ID:</span><span className="font-mono text-xs">{receiptOffer.receiptId}</span></div>
            </div>
            <div className="flex gap-3">
              <button onClick={() => { downloadReceipt(receiptOffer); setReceiptOffer(null); }} className="flex-1 py-2.5 bg-[#0a1628] text-white text-sm font-semibold rounded-sm hover:bg-[#1a3a5c] flex items-center justify-center gap-2">
                <ArrowRight className="w-4 h-4" /> Download Now
              </button>
              <button onClick={() => setReceiptOffer(null)} className="flex-1 py-2.5 border border-gray-300 text-gray-600 text-sm font-medium rounded-sm hover:bg-gray-50">
                Download Later
              </button>
            </div>
          </div>
        </div>
      )}

      {maintenanceMode && (
        <div className="bg-yellow-50 border-b border-yellow-300 px-4 py-2 text-sm text-yellow-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          System is under maintenance. New account creation is temporarily unavailable.
        </div>
      )}

      {vpnBlocked && (
        <div className="bg-red-50 border-b border-red-200 px-4 py-2 text-sm text-red-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          VPN/Proxy detected. Account creation is not permitted on VPN connections.
        </div>
      )}

      {/* Header */}
      <header className="bg-white border-b border-gray-200">
        <div className="max-w-3xl mx-auto px-4 py-3 flex items-center justify-between">
          <button onClick={() => onNavigate('home')} className="flex items-center gap-2.5">
            <div className="w-9 h-9 bg-[#0a1628] flex items-center justify-center rounded-sm">
              <Building2 className="w-5 h-5 text-white" />
            </div>
            <span className="font-bold text-sm">Bank of United</span>
          </button>
          <button onClick={() => onNavigate('login')} className="text-sm text-gray-600 hover:text-black">
            Already have an account? <span className="font-semibold text-[#1a3a5c]">Sign In</span>
          </button>
        </div>
      </header>

      <div className="max-w-2xl mx-auto px-4 py-10">
        <div className="text-center mb-8">
          <h1 className="text-2xl font-bold mb-1">Open Your Account</h1>
          <p className="text-sm text-gray-500">Join Bank of United in minutes — no email verification required</p>
        </div>

        {/* Progress */}
        <div className="flex items-center justify-between mb-8 max-w-md mx-auto">
          {STEPS.map((label, i) => (
            <div key={i} className="flex items-center flex-1 last:flex-none">
              <div className="flex flex-col items-center">
                <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold border-2 transition-colors ${
                  i < step ? 'bg-[#0a1628] text-white border-[#0a1628]' :
                  i === step ? 'bg-white text-[#0a1628] border-[#0a1628]' :
                  'bg-white text-gray-400 border-gray-300'
                }`}>
                  {i < step ? <Check className="w-4 h-4" /> : i + 1}
                </div>
                <span className={`text-[10px] mt-1 ${i <= step ? 'text-black font-medium' : 'text-gray-400'}`}>{label}</span>
              </div>
              {i < STEPS.length - 1 && (
                <div className={`flex-1 h-0.5 mx-1 ${i < step ? 'bg-[#0a1628]' : 'bg-gray-200'}`} />
              )}
            </div>
          ))}
        </div>

        {/* Form Card */}
        <div className="bg-white border border-gray-200 rounded-sm shadow-sm p-8">
          {error && (
            <div className="mb-4 px-4 py-3 bg-red-50 border border-red-200 rounded-sm text-sm text-red-700">
              {error}
            </div>
          )}

          {/* Step 0: Country & Phone */}
          {step === 0 && (
            <div className="space-y-5">
              <div>
                <label className="block text-sm font-semibold mb-1.5">Country of Residence</label>
                <select
                  value={form.country}
                  onChange={(e) => update('country', e.target.value)}
                  className="w-full px-3 py-2.5 border border-gray-300 rounded-sm text-sm focus:outline-none focus:border-[#1a3a5c] bg-white"
                >
                  <option value="">Select your country</option>
                  {COUNTRIES.map((c) => (
                    <option key={c.code} value={c.name}>{c.name}</option>
                  ))}
                </select>
                <p className="text-xs text-gray-400 mt-1">Available in 150+ countries worldwide</p>
              </div>
              <div>
                <label className="block text-sm font-semibold mb-1.5">Phone Number</label>
                <div className="flex">
                  <span className="inline-flex items-center px-3 border border-r-0 border-gray-300 bg-gray-50 rounded-l-sm text-sm text-gray-600">
                    {selectedCountry?.dialCode || '+--'}
                  </span>
                  <input
                    type="tel"
                    value={form.phone}
                    onChange={(e) => update('phone', e.target.value.replace(/[^0-9]/g, ''))}
                    placeholder="Enter your phone number"
                    className="flex-1 px-3 py-2.5 border border-gray-300 rounded-r-sm text-sm focus:outline-none focus:border-[#1a3a5c]"
                  />
                </div>
                <p className="text-xs text-gray-400 mt-1">You will use this phone number to sign in</p>
              </div>
            </div>
          )}

          {/* Step 1: Identity */}
          {step === 1 && (
            <div className="space-y-5">
              <div>
                <label className="block text-sm font-semibold mb-1.5">Full Legal Name</label>
                <input
                  type="text"
                  value={form.full_name}
                  onChange={(e) => update('full_name', e.target.value)}
                  placeholder="As shown on your ID"
                  className="w-full px-3 py-2.5 border border-gray-300 rounded-sm text-sm focus:outline-none focus:border-[#1a3a5c]"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold mb-1.5">Date of Birth</label>
                <input
                  type="date"
                  value={form.dob}
                  onChange={(e) => update('dob', e.target.value)}
                  className="w-full px-3 py-2.5 border border-gray-300 rounded-sm text-sm focus:outline-none focus:border-[#1a3a5c]"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold mb-1.5">National ID / Passport Number</label>
                <input
                  type="text"
                  value={form.nid_passport}
                  onChange={(e) => update('nid_passport', e.target.value)}
                  placeholder="Enter your National ID or Passport number"
                  className="w-full px-3 py-2.5 border border-gray-300 rounded-sm text-sm focus:outline-none focus:border-[#1a3a5c]"
                />
                <p className="text-xs text-gray-400 mt-1">Required for KYC verification</p>
              </div>
            </div>
          )}

          {/* Step 2: Contact */}
          {step === 2 && (
            <div className="space-y-5">
              <div>
                <label className="block text-sm font-semibold mb-1.5">Email Address</label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => update('email', e.target.value)}
                  placeholder="your.email@gmail.com"
                  className="w-full px-3 py-2.5 border border-gray-300 rounded-sm text-sm focus:outline-none focus:border-[#1a3a5c]"
                />
                <p className="text-xs text-gray-400 mt-1">No verification needed — just for records</p>
              </div>
              <div>
                <label className="block text-sm font-semibold mb-1.5">Street Address</label>
                <input
                  type="text"
                  value={form.address}
                  onChange={(e) => update('address', e.target.value)}
                  placeholder="Enter your street address"
                  className="w-full px-3 py-2.5 border border-gray-300 rounded-sm text-sm focus:outline-none focus:border-[#1a3a5c]"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold mb-1.5">City</label>
                  <input
                    type="text"
                    value={form.city}
                    onChange={(e) => update('city', e.target.value)}
                    placeholder="City"
                    className="w-full px-3 py-2.5 border border-gray-300 rounded-sm text-sm focus:outline-none focus:border-[#1a3a5c]"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold mb-1.5">Postal Code</label>
                  <input
                    type="text"
                    value={form.postal_code}
                    onChange={(e) => update('postal_code', e.target.value)}
                    placeholder="Postal / ZIP"
                    className="w-full px-3 py-2.5 border border-gray-300 rounded-sm text-sm focus:outline-none focus:border-[#1a3a5c]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-semibold mb-1.5">Occupation</label>
                <input
                  type="text"
                  value={form.occupation}
                  onChange={(e) => update('occupation', e.target.value)}
                  placeholder="e.g. Software Engineer"
                  className="w-full px-3 py-2.5 border border-gray-300 rounded-sm text-sm focus:outline-none focus:border-[#1a3a5c]"
                />
              </div>
            </div>
          )}

          {/* Step 3: Passcode */}
          {step === 3 && (
            <div className="space-y-5">
              <div className="bg-blue-50 border border-blue-200 rounded-sm p-4 flex items-start gap-3">
                <Lock className="w-5 h-5 text-[#1a3a5c] mt-0.5 flex-shrink-0" />
                <div>
                  <p className="text-sm font-semibold text-[#1a3a5c]">Create Your Passcode</p>
                  <p className="text-xs text-gray-600 mt-1">This passcode will be used to sign in to your account. Use at least 4 characters.</p>
                </div>
              </div>
              <div>
                <label className="block text-sm font-semibold mb-1.5">Passcode</label>
                <input
                  type="password"
                  value={form.passcode}
                  onChange={(e) => update('passcode', e.target.value.slice(0, 20))}
                  placeholder="Create a passcode"
                  maxLength={20}
                  className="w-full px-3 py-2.5 border border-gray-300 rounded-sm text-sm focus:outline-none focus:border-[#1a3a5c]"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold mb-1.5">Confirm Passcode</label>
                <input
                  type="password"
                  value={form.passcodeConfirm}
                  onChange={(e) => update('passcodeConfirm', e.target.value.slice(0, 20))}
                  placeholder="Confirm your passcode"
                  maxLength={20}
                  className="w-full px-3 py-2.5 border border-gray-300 rounded-sm text-sm focus:outline-none focus:border-[#1a3a5c]"
                />
              </div>
            </div>
          )}

          {/* Step 4: Review */}
          {step === 4 && (
            <div className="space-y-5">
              <h3 className="font-bold text-sm">Review Your Information</h3>
              <div className="border border-gray-200 rounded-sm divide-y divide-gray-100">
                {[
                  ['Country', form.country],
                  ['Phone', form.phone],
                  ['Full Name', form.full_name],
                  ['Date of Birth', form.dob],
                  ['National ID / Passport', form.nid_passport],
                  ['Email', form.email],
                  ['Address', `${form.address}, ${form.city}, ${form.postal_code}`],
                  ['Occupation', form.occupation],
                  ['Passcode', '••••••'],
                ].map(([label, value]) => (
                  <div key={label} className="flex justify-between px-4 py-2.5 text-sm">
                    <span className="text-gray-500">{label}</span>
                    <span className="font-medium text-right">{value}</span>
                  </div>
                ))}
              </div>
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={agreed}
                  onChange={(e) => setAgreed(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-[#0a1628]"
                />
                <span className="text-xs text-gray-600 leading-relaxed">
                  I agree to the <span className="text-[#1a3a5c] font-medium">Terms & Conditions</span>,{' '}
                  <span className="text-[#1a3a5c] font-medium">Privacy Policy</span>, and{' '}
                  <span className="text-[#1a3a5c] font-medium">Banking Agreement</span> of Bank of United.
                  I confirm that the information provided is accurate and complete.
                </span>
              </label>
            </div>
          )}

          {/* Navigation */}
          <div className="flex justify-between mt-8">
            <button
              onClick={back}
              disabled={step === 0}
              className="px-5 py-2.5 text-sm font-medium border border-gray-300 rounded-sm hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5"
            >
              <ArrowLeft className="w-4 h-4" />
              Back
            </button>
            {step < 4 ? (
              <button
                onClick={next}
                className="px-6 py-2.5 text-sm font-semibold bg-[#0a1628] text-white rounded-sm hover:bg-[#1a3a5c] flex items-center gap-1.5"
              >
                Continue
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                onClick={submit}
                disabled={loading}
                className="px-6 py-2.5 text-sm font-semibold bg-[#0a1628] text-white rounded-sm hover:bg-[#1a3a5c] disabled:opacity-50"
              >
                {loading ? 'Security Verification...' : 'Open My Account'}
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center justify-center gap-4 mt-6 text-xs text-gray-400">
          <span className="flex items-center gap-1"><Lock className="w-3 h-3" /> 256-bit Encrypted</span>
          <span className="flex items-center gap-1"><Shield className="w-3 h-3" /> PCI-DSS Compliant</span>
        </div>
      </div>
    </div>
  );
}
