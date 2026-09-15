import { useState, useEffect, useCallback, useRef } from 'react';
import {
  Building2, LayoutDashboard, ArrowRight, ArrowDownLeft, ArrowUpRight, Shield,
  CreditCard, TrendingUp, LogOut, Wallet, Landmark, FileText, User,
  CheckCircle2, X, ChevronRight, Clock, AlertCircle, Wifi, MapPin,
  Monitor, Globe, ShieldAlert, Download, Bell
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { playLogoutBeep } from '@/lib/beep';
import { useSecurityVerification } from '@/lib/security';
import { getDeviceInfo, checkVPN, type DeviceInfo } from '@/lib/deviceInfo';
import { downloadReceipt, type ReceiptData } from '@/lib/receipt';
import SecurityOverlay from '@/components/SecurityOverlay';
import NotificationPopup from '@/components/NotificationPopup';
import type { Transaction, InsurancePolicy, Loan, Card } from '@/lib/types';

interface CustomerDashboardProps {
  onNavigate: (page: string) => void;
}

type Tab = 'overview' | 'transfer' | 'deposit' | 'withdraw' | 'insurance' | 'loans' | 'cards' | 'transactions' | 'profile' | 'notifications';

export default function CustomerDashboard({ onNavigate }: CustomerDashboardProps) {
  const { customer, logout } = useAuth();
  const [tab, setTab] = useState<Tab>('overview');
  const [balance, setBalance] = useState(customer?.balance || 0);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [cards, setCards] = useState<Card[]>([]);
  const [policies, setPolicies] = useState<InsurancePolicy[]>([]);
  const [loans, setLoans] = useState<Loan[]>([]);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);
  const [deviceInfo, setDeviceInfo] = useState<DeviceInfo | null>(null);
  const [vpnBlocked, setVpnBlocked] = useState(false);
  const [vpnReason, setVpnReason] = useState('');
  const [maintenanceActive, setMaintenanceActive] = useState(false);
  const [receiptOffer, setReceiptOffer] = useState<ReceiptData | null>(null);
  const [notifications, setNotifications] = useState<any[]>([]);

  const { state: secState, verify, reset, steps: secSteps } = useSecurityVerification();

  const refreshCustomer = useCallback(async () => {
    if (!customer) return;
    const { data } = await supabase.from('customers').select('balance').eq('id', customer.id).single();
    if (data) setBalance(data.balance);
  }, [customer]);

  const loadData = useCallback(async () => {
    if (!customer) return;
    const [txRes, cardRes, polRes, loanRes, notifRes] = await Promise.all([
      supabase.from('transactions').select('*').or(`customer_id.eq.${customer.id},sender_account.eq.${customer.account_number},receiver_account.eq.${customer.account_number}`).order('created_at', { ascending: false }).limit(50),
      supabase.from('cards').select('*').eq('customer_id', customer.id),
      supabase.from('insurance_policies').select('*').eq('customer_id', customer.id).order('created_at', { ascending: false }),
      supabase.from('loans').select('*').eq('customer_id', customer.id).order('created_at', { ascending: false }),
      supabase.from('notifications').select('*').or(`target.eq.all,target_phone.eq.${customer.phone}`).order('created_at', { ascending: false }).limit(20),
    ]);
    setTransactions(txRes.data || []);
    setCards(cardRes.data || []);
    setPolicies(polRes.data || []);
    setLoans(loanRes.data || []);
    setNotifications(notifRes.data || []);
  }, [customer]);

  useEffect(() => {
    loadData();
    refreshCustomer();
    getDeviceInfo().then(setDeviceInfo);
    checkVPN().then((v) => {
      if (v.isVPN || v.isProxy) {
        setVpnBlocked(true);
        setVpnReason(v.reason);
      }
    });
    supabase.from('system_settings').select('value').eq('key', 'maintenance_mode').single()
      .then(({ data }) => {
        if (data?.value === 'true') setMaintenanceActive(true);
      });
  }, [loadData, refreshCustomer]);

  const showToast = (type: 'success' | 'error', msg: string) => {
    setToast({ type, msg });
    setTimeout(() => setToast(null), 4000);
  };

  const handleLogout = () => {
    playLogoutBeep();
    logout();
    onNavigate('home');
  };

  const runSecureAction = async (
    actionName: string,
    action: () => Promise<any>,
    receiptInfo: { amount?: string; balance?: string; transactionId?: string }
  ): Promise<any> => {
    if (vpnBlocked) {
      showToast('error', `For your account security, VPN or Proxy connections are not permitted.`);
      return null;
    }
    if (maintenanceActive) {
      showToast('error', 'System is under maintenance. Please try again later.');
      return null;
    }

    await verify();
    try {
      const result = await action();
      if (result?.error) throw new Error(result.error);

      const receiptData: ReceiptData = {
        receiptId: `RCP-${Date.now()}`,
        transactionId: receiptInfo.transactionId || result?.transaction_id || `TXN-${Date.now()}`,
        date: new Date().toLocaleString(),
        customerName: customer!.full_name,
        accountNumber: customer!.account_number,
        transactionType: actionName,
        amount: receiptInfo.amount || '—',
        balance: receiptInfo.balance || (result?.new_balance ? `${customer!.currency} ${Number(result.new_balance).toLocaleString('en-US', { minimumFractionDigits: 2 })}` : '—'),
        deviceInfo,
        securityStatus: 'Verified — 5-Step Security Process Complete',
      };

      try {
        await supabase.from('security_events').insert({
          customer_id: customer!.id,
          phone: customer!.phone,
          event_type: actionName,
          ip: deviceInfo?.ip,
          device: deviceInfo ? `${deviceInfo.deviceType} — ${deviceInfo.os}` : null,
          browser: deviceInfo?.browser,
          network_type: deviceInfo?.networkType,
          location: deviceInfo ? `${deviceInfo.city}, ${deviceInfo.country}` : null,
          status: 'success',
        });
      } catch { /* non-critical */ }

      setReceiptOffer(receiptData);
      return result;
    } catch (err: any) {
      showToast('error', err.message || `${actionName} failed`);
      return null;
    } finally {
      reset();
    }
  };

  if (!customer) return null;

  const navItems: { id: Tab; label: string; icon: any; badge?: number }[] = [
    { id: 'overview', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'transfer', label: 'Transfer Money', icon: ArrowRight },
    { id: 'deposit', label: 'Deposit', icon: ArrowDownLeft },
    { id: 'withdraw', label: 'Withdraw', icon: ArrowUpRight },
    { id: 'cards', label: 'My Cards', icon: CreditCard },
    { id: 'insurance', label: 'Insurance', icon: Shield },
    { id: 'loans', label: 'Loans', icon: TrendingUp },
    { id: 'transactions', label: 'Transactions', icon: FileText },
    { id: 'notifications', label: 'Notifications', icon: Bell, badge: notifications.length },
    { id: 'profile', label: 'Profile', icon: User },
  ];

  return (
    <div className="min-h-screen bg-gray-50 text-black font-sans flex">
      <SecurityOverlay active={secState.active} step={secState.step} steps={secSteps} />

      {/* Receipt Download Modal */}
      {receiptOffer && (
        <div className="fixed inset-0 bg-black/50 z-[95] flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-white rounded-sm max-w-md w-full p-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 bg-green-100 rounded-full flex items-center justify-center">
                <CheckCircle2 className="w-6 h-6 text-green-600" />
              </div>
              <div>
                <h3 className="font-bold text-sm">Transaction Complete</h3>
                <p className="text-xs text-gray-500">Security verified — receipt ready</p>
              </div>
            </div>
            <div className="bg-gray-50 border border-gray-200 rounded-sm p-4 mb-4 text-sm space-y-1">
              <div className="flex justify-between"><span className="text-gray-500">Type:</span><span className="font-medium">{receiptOffer.transactionType}</span></div>
              <div className="flex justify-between"><span className="text-gray-500">Amount:</span><span className="font-medium">{receiptOffer.amount}</span></div>
              <div className="flex justify-between"><span className="text-gray-500">Receipt ID:</span><span className="font-mono text-xs">{receiptOffer.receiptId}</span></div>
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => { downloadReceipt(receiptOffer); setReceiptOffer(null); }}
                className="flex-1 py-2.5 bg-[#0a1628] text-white text-sm font-semibold rounded-sm hover:bg-[#1a3a5c] flex items-center justify-center gap-2"
              >
                <Download className="w-4 h-4" /> Download Now
              </button>
              <button
                onClick={() => setReceiptOffer(null)}
                className="flex-1 py-2.5 border border-gray-300 text-gray-600 text-sm font-medium rounded-sm hover:bg-gray-50"
              >
                Download Later
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VPN Warning */}
      {vpnBlocked && (
        <div className="fixed top-0 left-0 right-0 bg-red-600 text-white text-center py-2 text-sm z-[80] flex items-center justify-center gap-2">
          <ShieldAlert className="w-4 h-4" />
          VPN/Proxy detected: {vpnReason}. Sensitive financial actions are blocked.
        </div>
      )}

      {/* Maintenance Warning */}
      {maintenanceActive && (
        <div className="fixed top-0 left-0 right-0 bg-yellow-500 text-black text-center py-2 text-sm z-[80] font-medium">
          System is under maintenance. Some features may be unavailable.
        </div>
      )}

      {/* Sidebar */}
      <aside className="w-60 bg-[#0a1628] text-white flex flex-col fixed h-full">
        <div className="p-4 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 bg-white/10 flex items-center justify-center rounded-sm">
              <Building2 className="w-5 h-5 text-white" />
            </div>
            <div>
              <p className="font-bold text-sm leading-none">Bank of United</p>
              <p className="text-[10px] text-gray-400 mt-0.5">Online Banking</p>
            </div>
          </div>
        </div>

        <div className="p-4 border-b border-white/10">
          <p className="text-xs text-gray-400">Welcome</p>
          <p className="font-semibold text-sm truncate">{customer.full_name}</p>
          <p className="text-xs text-gray-400 mt-1">Account: {customer.account_number}</p>
        </div>

        <nav className="flex-1 py-2 overflow-y-auto">
          {navItems.map((item) => (
            <button
              key={item.id}
              onClick={() => setTab(item.id)}
              className={`w-full flex items-center gap-3 px-4 py-2.5 text-sm transition-colors ${
                tab === item.id ? 'bg-white/10 text-white font-medium border-l-2 border-white' : 'text-gray-400 hover:text-white hover:bg-white/5'
              }`}
            >
              <item.icon className="w-4 h-4" />
              {item.label}
              {item.badge ? <span className="ml-auto px-1.5 py-0.5 text-[10px] bg-red-500/30 text-red-200 rounded-sm">{item.badge}</span> : null}
            </button>
          ))}
        </nav>

        <div className="p-4 border-t border-white/10">
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-gray-400 hover:text-white hover:bg-white/5 transition-colors"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 ml-60">
        <header className="bg-white border-b border-gray-200 px-6 py-3 flex items-center justify-between">
          <div>
            <h2 className="font-bold text-sm capitalize">{navItems.find(n => n.id === tab)?.label || 'Dashboard'}</h2>
            <p className="text-xs text-gray-500">{new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</p>
          </div>
          <div className="flex items-center gap-4">
            <div className="text-right">
              <p className="text-xs text-gray-500">Available Balance</p>
              <p className="font-bold text-sm">{customer.currency} {balance.toLocaleString('en-US', { minimumFractionDigits: 2 })}</p>
            </div>
            <div className="w-9 h-9 bg-[#0a1628] text-white flex items-center justify-center rounded-full text-sm font-bold">
              {customer.full_name.charAt(0).toUpperCase()}
            </div>
          </div>
        </header>

        <div className="p-6 max-w-5xl">
          {toast && (
            <div className={`mb-4 px-4 py-3 rounded-sm text-sm flex items-center gap-2 ${
              toast.type === 'success' ? 'bg-green-50 border border-green-200 text-green-700' : 'bg-red-50 border border-red-200 text-red-700'
            }`}>
              {toast.type === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
              {toast.msg}
            </div>
          )}

          {/* Overview Tab */}
          {tab === 'overview' && (
            <div className="space-y-6">
              <div className="grid md:grid-cols-3 gap-4">
                <div className="bg-[#0a1628] text-white rounded-sm p-6">
                  <p className="text-xs text-gray-400 uppercase tracking-wider mb-2">Total Balance</p>
                  <p className="text-3xl font-bold">{customer.currency} {balance.toLocaleString('en-US', { minimumFractionDigits: 2 })}</p>
                  <div className="mt-4 pt-4 border-t border-white/10 flex justify-between text-xs">
                    <span className="text-gray-400">Account: {customer.account_number}</span>
                    <span className="text-gray-400">{customer.currency}</span>
                  </div>
                </div>
                <div className="bg-white border border-gray-200 rounded-sm p-6">
                  <div className="flex items-center gap-2 mb-2">
                    <Shield className="w-4 h-4 text-[#1a3a5c]" />
                    <p className="text-xs text-gray-500 uppercase tracking-wider">KYC Status</p>
                  </div>
                  <p className="text-lg font-bold capitalize">{customer.kyc_status}</p>
                  <p className="text-xs text-gray-400 mt-2">Account Status: <span className="capitalize">{customer.status}</span></p>
                </div>
                <div className="bg-white border border-gray-200 rounded-sm p-6">
                  <div className="flex items-center gap-2 mb-2">
                    <CreditCard className="w-4 h-4 text-[#1a3a5c]" />
                    <p className="text-xs text-gray-500 uppercase tracking-wider">Active Cards</p>
                  </div>
                  <p className="text-lg font-bold">{cards.length}</p>
                  <p className="text-xs text-gray-400 mt-2">{policies.length} Insurance Policies</p>
                </div>
              </div>

              {/* Device Security Info */}
              <div className="bg-white border border-gray-200 rounded-sm p-6">
                <h3 className="font-bold text-sm mb-4 flex items-center gap-2"><ShieldAlert className="w-4 h-4 text-[#1a3a5c]" /> Your Device & Network Security</h3>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div className="flex items-center gap-2">
                    <Globe className="w-4 h-4 text-gray-400" />
                    <div>
                      <p className="text-[10px] text-gray-400 uppercase">IP Address</p>
                      <p className="text-sm font-medium">{deviceInfo?.ip || 'Loading...'}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Wifi className="w-4 h-4 text-gray-400" />
                    <div>
                      <p className="text-[10px] text-gray-400 uppercase">Network</p>
                      <p className="text-sm font-medium">{deviceInfo?.networkType || 'Loading...'}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Monitor className="w-4 h-4 text-gray-400" />
                    <div>
                      <p className="text-[10px] text-gray-400 uppercase">Device</p>
                      <p className="text-sm font-medium">{deviceInfo ? `${deviceInfo.deviceType} — ${deviceInfo.os}` : 'Loading...'}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-gray-400" />
                    <div>
                      <p className="text-[10px] text-gray-400 uppercase">Location</p>
                      <p className="text-sm font-medium">{deviceInfo ? `${deviceInfo.city}, ${deviceInfo.country}` : 'Loading...'}</p>
                    </div>
                  </div>
                </div>
                <div className="mt-4 pt-4 border-t border-gray-100 flex items-center gap-4 text-xs text-gray-500">
                  <span>Browser: <strong className="text-gray-700">{deviceInfo?.browser || '—'}</strong></span>
                  <span>Login: <strong className="text-gray-700">{deviceInfo ? new Date(deviceInfo.loginTime).toLocaleString() : '—'}</strong></span>
                  <span>Last Login: <strong className="text-gray-700">{customer.last_login_at ? new Date(customer.last_login_at).toLocaleString() : 'First login'}</strong></span>
                </div>
                {vpnBlocked && (
                  <div className="mt-3 px-3 py-2 bg-red-50 border border-red-200 rounded-sm text-xs text-red-700 flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4" /> VPN/Proxy detected — financial actions blocked
                  </div>
                )}
              </div>

              <div>
                <h3 className="font-bold text-sm mb-3">Quick Actions</h3>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  {[
                    { id: 'transfer' as Tab, label: 'Transfer', icon: ArrowRight },
                    { id: 'deposit' as Tab, label: 'Deposit', icon: ArrowDownLeft },
                    { id: 'withdraw' as Tab, label: 'Withdraw', icon: ArrowUpRight },
                    { id: 'cards' as Tab, label: 'My Cards', icon: CreditCard },
                  ].map((action) => (
                    <button
                      key={action.id}
                      onClick={() => setTab(action.id)}
                      className="bg-white border border-gray-200 rounded-sm p-4 hover:shadow-md transition-shadow text-left"
                    >
                      <div className="w-9 h-9 bg-[#0a1628] flex items-center justify-center rounded-sm mb-3">
                        <action.icon className="w-4 h-4 text-white" />
                      </div>
                      <p className="font-semibold text-sm">{action.label}</p>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex justify-between items-center mb-3">
                  <h3 className="font-bold text-sm">Recent Transactions</h3>
                  <button onClick={() => setTab('transactions')} className="text-xs text-[#1a3a5c] font-medium flex items-center gap-1">
                    View All <ChevronRight className="w-3 h-3" />
                  </button>
                </div>
                <div className="bg-white border border-gray-200 rounded-sm overflow-hidden">
                  {transactions.length === 0 ? (
                    <div className="p-8 text-center text-sm text-gray-400">No transactions yet. Make your first deposit to get started.</div>
                  ) : (
                    <table className="w-full text-sm">
                      <thead className="bg-gray-50 border-b border-gray-200">
                        <tr className="text-left text-xs text-gray-500 uppercase tracking-wider">
                          <th className="px-4 py-3 font-medium">Transaction ID</th>
                          <th className="px-4 py-3 font-medium">Type</th>
                          <th className="px-4 py-3 font-medium">Amount</th>
                          <th className="px-4 py-3 font-medium">Date</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {transactions.slice(0, 6).map((tx) => (
                          <tr key={tx.id} className="hover:bg-gray-50">
                            <td className="px-4 py-3 font-mono text-xs">{tx.transaction_id}</td>
                            <td className="px-4 py-3 capitalize">{tx.type}</td>
                            <td className={`px-4 py-3 font-semibold ${tx.type === 'deposit' || (tx.type === 'transfer' && tx.receiver_account === customer.account_number) ? 'text-green-700' : 'text-red-700'}`}>
                              {tx.type === 'deposit' || (tx.type === 'transfer' && tx.receiver_account === customer.account_number) ? '+' : '-'}{tx.currency} {tx.amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                            </td>
                            <td className="px-4 py-3 text-xs text-gray-500">{new Date(tx.created_at).toLocaleDateString()}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === 'transfer' && <TransferTab customer={customer} balance={balance} deviceInfo={deviceInfo} vpnBlocked={vpnBlocked} maintenanceActive={maintenanceActive} verify={verify} secState={secState} secSteps={secSteps} reset={reset} onSuccess={(msg, receipt) => { showToast('success', msg); setReceiptOffer(receipt); refreshCustomer(); loadData(); }} onError={(msg) => showToast('error', msg)} />}

          {tab === 'deposit' && <DepositTab customer={customer} deviceInfo={deviceInfo} vpnBlocked={vpnBlocked} maintenanceActive={maintenanceActive} verify={verify} secState={secState} secSteps={secSteps} reset={reset} onSuccess={(msg, receipt) => { showToast('success', msg); setReceiptOffer(receipt); refreshCustomer(); loadData(); }} onError={(msg) => showToast('error', msg)} />}

          {tab === 'withdraw' && <WithdrawTab customer={customer} balance={balance} deviceInfo={deviceInfo} vpnBlocked={vpnBlocked} maintenanceActive={maintenanceActive} verify={verify} secState={secState} secSteps={secSteps} reset={reset} onSuccess={(msg, receipt) => { showToast('success', msg); setReceiptOffer(receipt); refreshCustomer(); loadData(); }} onError={(msg) => showToast('error', msg)} />}

          {tab === 'cards' && <CardsTab cards={cards} customerName={customer.full_name} onSuccess={(msg) => { showToast('success', msg); loadData(); }} onError={(msg) => showToast('error', msg)} />}

          {tab === 'insurance' && <InsuranceTab customer={customer} policies={policies} deviceInfo={deviceInfo} vpnBlocked={vpnBlocked} maintenanceActive={maintenanceActive} verify={verify} secState={secState} secSteps={secSteps} reset={reset} onSuccess={(msg, receipt) => { showToast('success', msg); setReceiptOffer(receipt); loadData(); }} onError={(msg) => showToast('error', msg)} />}

          {tab === 'loans' && <LoansTab customer={customer} loans={loans} deviceInfo={deviceInfo} vpnBlocked={vpnBlocked} maintenanceActive={maintenanceActive} verify={verify} secState={secState} secSteps={secSteps} reset={reset} onSuccess={(msg, receipt) => { showToast('success', msg); setReceiptOffer(receipt); loadData(); }} onError={(msg) => showToast('error', msg)} />}

          {tab === 'transactions' && (
            <div className="bg-white border border-gray-200 rounded-sm overflow-hidden">
              <div className="px-4 py-3 border-b border-gray-200">
                <h3 className="font-bold text-sm">All Transactions</h3>
              </div>
              {transactions.length === 0 ? (
                <div className="p-8 text-center text-sm text-gray-400">No transactions yet.</div>
              ) : (
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 border-b border-gray-200">
                    <tr className="text-left text-xs text-gray-500 uppercase tracking-wider">
                      <th className="px-4 py-3 font-medium">Transaction ID</th>
                      <th className="px-4 py-3 font-medium">Type</th>
                      <th className="px-4 py-3 font-medium">From</th>
                      <th className="px-4 py-3 font-medium">To</th>
                      <th className="px-4 py-3 font-medium">Amount</th>
                      <th className="px-4 py-3 font-medium">Fee</th>
                      <th className="px-4 py-3 font-medium">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {transactions.map((tx) => (
                      <tr key={tx.id} className="hover:bg-gray-50">
                        <td className="px-4 py-3 font-mono text-xs">{tx.transaction_id}</td>
                        <td className="px-4 py-3 capitalize">{tx.type}</td>
                        <td className="px-4 py-3 text-xs">{tx.sender_account || '—'}</td>
                        <td className="px-4 py-3 text-xs">{tx.receiver_account || '—'}</td>
                        <td className={`px-4 py-3 font-semibold ${tx.type === 'deposit' || (tx.type === 'transfer' && tx.receiver_account === customer.account_number) ? 'text-green-700' : 'text-red-700'}`}>
                          {tx.type === 'deposit' || (tx.type === 'transfer' && tx.receiver_account === customer.account_number) ? '+' : '-'}{tx.currency} {tx.amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                        </td>
                        <td className="px-4 py-3 text-xs">{tx.fee > 0 ? `${tx.currency} ${tx.fee}` : '—'}</td>
                        <td className="px-4 py-3 text-xs text-gray-500">{new Date(tx.created_at).toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {tab === 'notifications' && (
            <div className="space-y-3">
              {notifications.length === 0 ? (
                <div className="bg-white border border-gray-200 rounded-sm p-8 text-center text-sm text-gray-400">No notifications yet.</div>
              ) : (
                notifications.map((n) => (
                  <div key={n.id} className="bg-white border border-gray-200 rounded-sm p-4">
                    <div className="flex items-start justify-between mb-2">
                      <div>
                        <p className="font-semibold text-sm">{n.title}</p>
                        <p className="text-xs text-gray-500">{new Date(n.created_at).toLocaleString()}</p>
                      </div>
                      {n.priority === 'urgent' && <span className="px-2 py-0.5 text-xs bg-red-100 text-red-700 rounded-sm">Urgent</span>}
                    </div>
                    <p className="text-sm text-gray-600">{n.message}</p>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'profile' && (
            <div className="bg-white border border-gray-200 rounded-sm p-6">
              <h3 className="font-bold text-sm mb-4">Account Profile</h3>
              <div className="grid md:grid-cols-2 gap-x-8 gap-y-4">
                {[
                  ['Full Name', customer.full_name],
                  ['Account Number', customer.account_number],
                  ['Phone', customer.phone],
                  ['Email', customer.email],
                  ['Country', customer.country],
                  ['National ID / Passport', customer.nid_passport],
                  ['City', customer.city || '—'],
                  ['Occupation', customer.occupation || '—'],
                  ['Currency', customer.currency],
                  ['KYC Status', customer.kyc_status],
                  ['Account Status', customer.status],
                  ['Member Since', new Date(customer.created_at).toLocaleDateString()],
                ].map(([label, value]) => (
                  <div key={label} className="border-b border-gray-100 pb-2">
                    <p className="text-xs text-gray-500 uppercase tracking-wider">{label}</p>
                    <p className="text-sm font-medium mt-0.5 capitalize">{String(value)}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </main>

      <NotificationPopup customerPhone={customer.phone} />
    </div>
  );
}

// ============ Shared types for secure tabs ============
interface SecureTabProps {
  customer: any;
  deviceInfo: DeviceInfo | null;
  vpnBlocked: boolean;
  maintenanceActive: boolean;
  verify: () => Promise<void>;
  secState: any;
  secSteps: string[];
  reset: () => void;
  onSuccess: (msg: string, receipt: ReceiptData) => void;
  onError: (msg: string) => void;
}

function buildReceipt(customer: any, actionName: string, amount: string, balance: string, txId: string, deviceInfo: DeviceInfo | null): ReceiptData {
  return {
    receiptId: `RCP-${Date.now()}`,
    transactionId: txId,
    date: new Date().toLocaleString(),
    customerName: customer.full_name,
    accountNumber: customer.account_number,
    transactionType: actionName,
    amount,
    balance,
    deviceInfo,
    securityStatus: 'Verified — 5-Step Security Process Complete',
  };
}

// ============ Transfer Tab ============
function TransferTab({ customer, balance, deviceInfo, vpnBlocked, maintenanceActive, verify, secState, secSteps, reset, onSuccess, onError }: SecureTabProps & { balance: number }) {
  const [transferType, setTransferType] = useState<'account' | 'phone'>('account');
  const [recipient, setRecipient] = useState('');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (vpnBlocked) { onError('VPN/Proxy connections are not permitted for financial actions.'); return; }
    if (maintenanceActive) { onError('System is under maintenance.'); return; }
    setLoading(true);
    await verify();
    try {
      const { data, error } = await supabase.rpc('transfer_money', {
        p_customer_id: customer.id,
        p_amount: parseFloat(amount),
        p_recipient_identifier: recipient,
        p_transfer_type: transferType,
        p_description: description || null,
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      const receipt = buildReceipt(customer, 'Transfer', `${customer.currency} ${parseFloat(amount).toLocaleString('en-US', { minimumFractionDigits: 2 })}`, `${customer.currency} ${Number(data.new_balance).toLocaleString('en-US', { minimumFractionDigits: 2 })}`, data.transaction_id, deviceInfo);
      onSuccess(`Transfer successful! Transaction ID: ${data.transaction_id}${data.fee > 0 ? ` (Fee: ${customer.currency} ${data.fee})` : ''}`, receipt);
      setRecipient(''); setAmount(''); setDescription('');
    } catch (err: any) {
      onError(err.message || 'Transfer failed');
    } finally {
      setLoading(false);
      reset();
    }
  };

  return (
    <>
      <SecurityOverlay active={secState.active} step={secState.step} steps={secSteps} />
      <div className="bg-white border border-gray-200 rounded-sm p-6 max-w-xl">
        <h3 className="font-bold text-sm mb-4">Transfer Money</h3>
        <div className="flex gap-2 mb-4">
          <button onClick={() => setTransferType('account')} className={`flex-1 py-2.5 text-sm font-medium border rounded-sm ${transferType === 'account' ? 'bg-[#0a1628] text-white border-[#0a1628]' : 'border-gray-300 text-gray-600'}`}>
            By Account Number
          </button>
          <button onClick={() => setTransferType('phone')} className={`flex-1 py-2.5 text-sm font-medium border rounded-sm ${transferType === 'phone' ? 'bg-[#0a1628] text-white border-[#0a1628]' : 'border-gray-300 text-gray-600'}`}>
            By Phone Number
          </button>
        </div>
        <form onSubmit={submit} className="space-y-4">
          <div>
            <label className="block text-sm font-semibold mb-1.5">Recipient {transferType === 'account' ? 'Account Number' : 'Phone Number'}</label>
            <input type="text" value={recipient} onChange={(e) => setRecipient(e.target.value.replace(/[^0-9]/g, ''))} placeholder={transferType === 'account' ? '10-digit account number' : 'Phone number'} className="w-full px-3 py-2.5 border border-gray-300 rounded-sm text-sm focus:outline-none focus:border-[#1a3a5c]" />
          </div>
          <div>
            <label className="block text-sm font-semibold mb-1.5">Amount ({customer.currency})</label>
            <input type="number" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" className="w-full px-3 py-2.5 border border-gray-300 rounded-sm text-sm focus:outline-none focus:border-[#1a3a5c]" />
            <p className="text-xs text-gray-400 mt-1">Available: {customer.currency} {balance.toLocaleString('en-US', { minimumFractionDigits: 2 })}</p>
          </div>
          <div>
            <label className="block text-sm font-semibold mb-1.5">Description (optional)</label>
            <input type="text" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What's this for?" className="w-full px-3 py-2.5 border border-gray-300 rounded-sm text-sm focus:outline-none focus:border-[#1a3a5c]" />
          </div>
          <div className="bg-blue-50 border border-blue-200 rounded-sm p-3 text-xs text-gray-600">
            International transfers (different countries) include a 1% fee. Your account: {customer.account_number}
          </div>
          <button type="submit" disabled={loading} className="w-full py-3 bg-[#0a1628] text-white font-semibold rounded-sm hover:bg-[#1a3a5c] disabled:opacity-50">
            {loading ? 'Processing...' : 'Transfer Money'}
          </button>
        </form>
      </div>
    </>
  );
}

// ============ Deposit Tab ============
function DepositTab({ customer, deviceInfo, vpnBlocked, maintenanceActive, verify, secState, secSteps, reset, onSuccess, onError }: SecureTabProps) {
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('Bank Deposit');
  const [loading, setLoading] = useState(false);
  const methods = ['Bank Deposit', 'Card', 'Mobile Banking', 'International Wire', 'Cash Branch Deposit'];

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (vpnBlocked) { onError('VPN/Proxy connections are not permitted.'); return; }
    if (maintenanceActive) { onError('System is under maintenance.'); return; }
    setLoading(true);
    await verify();
    try {
      const { data, error } = await supabase.rpc('deposit_money', {
        p_customer_id: customer.id,
        p_amount: parseFloat(amount),
        p_method: method,
        p_description: null,
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      const receipt = buildReceipt(customer, 'Deposit', `${customer.currency} ${parseFloat(amount).toLocaleString('en-US', { minimumFractionDigits: 2 })}`, `${customer.currency} ${Number(data.new_balance).toLocaleString('en-US', { minimumFractionDigits: 2 })}`, data.transaction_id, deviceInfo);
      onSuccess(`Deposit successful! New balance: ${customer.currency} ${Number(data.new_balance).toLocaleString('en-US', { minimumFractionDigits: 2 })}`, receipt);
      setAmount('');
    } catch (err: any) {
      onError(err.message || 'Deposit failed');
    } finally {
      setLoading(false);
      reset();
    }
  };

  return (
    <>
      <SecurityOverlay active={secState.active} step={secState.step} steps={secSteps} />
      <div className="bg-white border border-gray-200 rounded-sm p-6 max-w-xl">
        <h3 className="font-bold text-sm mb-4">Deposit Money</h3>
        <form onSubmit={submit} className="space-y-4">
          <div>
            <label className="block text-sm font-semibold mb-1.5">Amount ({customer.currency})</label>
            <input type="number" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" className="w-full px-3 py-2.5 border border-gray-300 rounded-sm text-sm focus:outline-none focus:border-[#1a3a5c]" />
          </div>
          <div>
            <label className="block text-sm font-semibold mb-1.5">Deposit Method</label>
            <select value={method} onChange={(e) => setMethod(e.target.value)} className="w-full px-3 py-2.5 border border-gray-300 rounded-sm text-sm bg-white focus:outline-none focus:border-[#1a3a5c]">
              {methods.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </div>
          <button type="submit" disabled={loading} className="w-full py-3 bg-[#0a1628] text-white font-semibold rounded-sm hover:bg-[#1a3a5c] disabled:opacity-50">
            {loading ? 'Processing...' : 'Deposit Money'}
          </button>
        </form>
      </div>
    </>
  );
}

// ============ Withdraw Tab ============
function WithdrawTab({ customer, balance, deviceInfo, vpnBlocked, maintenanceActive, verify, secState, secSteps, reset, onSuccess, onError }: SecureTabProps & { balance: number }) {
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('ATM');
  const [loading, setLoading] = useState(false);
  const methods = ['ATM', 'Bank Transfer', 'Card', 'International Withdrawal'];

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (vpnBlocked) { onError('VPN/Proxy connections are not permitted.'); return; }
    if (maintenanceActive) { onError('System is under maintenance.'); return; }
    setLoading(true);
    await verify();
    try {
      const { data, error } = await supabase.rpc('withdraw_money', {
        p_customer_id: customer.id,
        p_amount: parseFloat(amount),
        p_method: method,
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      const receipt = buildReceipt(customer, 'Withdrawal', `${customer.currency} ${parseFloat(amount).toLocaleString('en-US', { minimumFractionDigits: 2 })}`, `${customer.currency} ${Number(data.new_balance).toLocaleString('en-US', { minimumFractionDigits: 2 })}`, data.transaction_id, deviceInfo);
      onSuccess(`Withdrawal successful! New balance: ${customer.currency} ${Number(data.new_balance).toLocaleString('en-US', { minimumFractionDigits: 2 })}`, receipt);
      setAmount('');
    } catch (err: any) {
      onError(err.message || 'Withdrawal failed');
    } finally {
      setLoading(false);
      reset();
    }
  };

  return (
    <>
      <SecurityOverlay active={secState.active} step={secState.step} steps={secSteps} />
      <div className="bg-white border border-gray-200 rounded-sm p-6 max-w-xl">
        <h3 className="font-bold text-sm mb-4">Withdraw Money</h3>
        <form onSubmit={submit} className="space-y-4">
          <div>
            <label className="block text-sm font-semibold mb-1.5">Amount ({customer.currency})</label>
            <input type="number" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" className="w-full px-3 py-2.5 border border-gray-300 rounded-sm text-sm focus:outline-none focus:border-[#1a3a5c]" />
            <p className="text-xs text-gray-400 mt-1">Available: {customer.currency} {balance.toLocaleString('en-US', { minimumFractionDigits: 2 })}</p>
          </div>
          <div>
            <label className="block text-sm font-semibold mb-1.5">Withdrawal Method</label>
            <select value={method} onChange={(e) => setMethod(e.target.value)} className="w-full px-3 py-2.5 border border-gray-300 rounded-sm text-sm bg-white focus:outline-none focus:border-[#1a3a5c]">
              {methods.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </div>
          <button type="submit" disabled={loading} className="w-full py-3 bg-[#0a1628] text-white font-semibold rounded-sm hover:bg-[#1a3a5c] disabled:opacity-50">
            {loading ? 'Processing...' : 'Withdraw Money'}
          </button>
        </form>
      </div>
    </>
  );
}

// ============ Cards Tab ============
function CardsTab({ cards, customerName, onSuccess, onError }: {
  cards: Card[]; customerName: string; onSuccess: (msg: string) => void; onError: (msg: string) => void;
}) {
  const [loadingId, setLoadingId] = useState<string | null>(null);

  const toggleFreeze = async (cardId: string) => {
    setLoadingId(cardId);
    try {
      const { data, error } = await supabase.rpc('toggle_card_freeze', { p_card_id: cardId, p_customer_id: cards[0]?.customer_id });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      onSuccess(`Card ${data.status === 'frozen' ? 'frozen' : 'unfrozen'} successfully`);
    } catch (err: any) {
      onError(err.message || 'Failed to toggle card');
    } finally {
      setLoadingId(null);
    }
  };

  if (cards.length === 0) {
    return <div className="bg-white border border-gray-200 rounded-sm p-8 text-center text-sm text-gray-400">No cards yet. A debit card is automatically created when you open your account.</div>;
  }

  return (
    <div className="space-y-4">
      {cards.map((card) => (
        <div key={card.id} className="bg-white border border-gray-200 rounded-sm p-6">
          <div className="flex flex-col md:flex-row gap-6">
            <div className={`w-full md:w-80 h-48 rounded-sm p-5 flex flex-col justify-between ${card.status === 'frozen' ? 'bg-gray-400' : 'bg-gradient-to-br from-[#0a1628] to-[#1a3a5c]'} text-white`}>
              <div className="flex justify-between items-start">
                <div>
                  <p className="text-xs text-gray-300 uppercase tracking-wider">Bank of United</p>
                  <p className="text-xs text-gray-300 capitalize mt-1">{card.card_type} Card</p>
                </div>
                <div className="w-10 h-7 bg-yellow-400/80 rounded-sm" />
              </div>
              <div>
                <p className="font-mono text-lg tracking-wider">{card.card_number.replace(/(.{4})/g, '$1 ')}</p>
                <div className="flex justify-between mt-3 text-xs">
                  <div>
                    <p className="text-gray-300 text-[10px] uppercase">Cardholder</p>
                    <p className="font-medium">{card.cardholder_name}</p>
                  </div>
                  <div>
                    <p className="text-gray-300 text-[10px] uppercase">Expires</p>
                    <p className="font-medium">{card.expiry}</p>
                  </div>
                </div>
              </div>
            </div>
            <div className="flex-1">
              <div className="flex items-center gap-2 mb-3">
                <span className={`px-2 py-0.5 text-xs font-medium rounded-sm ${card.status === 'active' ? 'bg-green-100 text-green-700' : 'bg-gray-200 text-gray-600'}`}>
                  {card.status === 'active' ? 'Active' : 'Frozen'}
                </span>
                <span className="text-xs text-gray-500">Limit: ${card.spending_limit.toLocaleString()}</span>
              </div>
              <p className="text-sm text-gray-600 mb-4">Card Number: <span className="font-mono">{card.card_number}</span></p>
              <button
                onClick={() => toggleFreeze(card.id)}
                disabled={loadingId === card.id}
                className={`px-4 py-2 text-sm font-medium rounded-sm border transition-colors ${
                  card.status === 'active'
                    ? 'border-red-300 text-red-700 hover:bg-red-50'
                    : 'border-green-300 text-green-700 hover:bg-green-50'
                } disabled:opacity-50`}
              >
                {loadingId === card.id ? 'Processing...' : card.status === 'active' ? 'Freeze Card' : 'Unfreeze Card'}
              </button>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

// ============ Insurance Tab ============
function InsuranceTab({ customer, policies, deviceInfo, vpnBlocked, maintenanceActive, verify, secState, secSteps, reset, onSuccess, onError }: SecureTabProps & { policies: InsurancePolicy[] }) {
  const [type, setType] = useState('Life');
  const [coverage, setCoverage] = useState('50000');
  const [loading, setLoading] = useState(false);
  const types = ['Life', 'Health', 'Travel', 'Vehicle', 'Home', 'Business'];

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (vpnBlocked) { onError('VPN/Proxy connections are not permitted.'); return; }
    if (maintenanceActive) { onError('System is under maintenance.'); return; }
    setLoading(true);
    await verify();
    try {
      const { data, error } = await supabase.rpc('apply_insurance', {
        p_customer_id: customer.id,
        p_insurance_type: type.toLowerCase(),
        p_coverage_amount: parseFloat(coverage),
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      const receipt = buildReceipt(customer, 'Insurance Purchase', `$${parseFloat(coverage).toLocaleString()}`, `Premium: $${Number(data.premium).toLocaleString('en-US', { minimumFractionDigits: 2 })}/yr`, data.policy_number, deviceInfo);
      onSuccess(`Insurance policy created! Policy: ${data.policy_number} | Premium: $${Number(data.premium).toLocaleString('en-US', { minimumFractionDigits: 2 })}/year`, receipt);
      setCoverage('50000');
    } catch (err: any) {
      onError(err.message || 'Failed to purchase insurance');
    } finally {
      setLoading(false);
      reset();
    }
  };

  return (
    <>
      <SecurityOverlay active={secState.active} step={secState.step} steps={secSteps} />
      <div className="space-y-6">
        <div className="bg-white border border-gray-200 rounded-sm p-6 max-w-xl">
          <h3 className="font-bold text-sm mb-4">Purchase Insurance</h3>
          <form onSubmit={submit} className="space-y-4">
            <div>
              <label className="block text-sm font-semibold mb-1.5">Insurance Type</label>
              <select value={type} onChange={(e) => setType(e.target.value)} className="w-full px-3 py-2.5 border border-gray-300 rounded-sm text-sm bg-white focus:outline-none focus:border-[#1a3a5c]">
                {types.map((t) => <option key={t} value={t}>{t} Insurance</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-semibold mb-1.5">Coverage Amount ($)</label>
              <input type="number" step="1000" value={coverage} onChange={(e) => setCoverage(e.target.value)} className="w-full px-3 py-2.5 border border-gray-300 rounded-sm text-sm focus:outline-none focus:border-[#1a3a5c]" />
              <p className="text-xs text-gray-400 mt-1">Annual premium: 2% of coverage amount</p>
            </div>
            <button type="submit" disabled={loading} className="w-full py-3 bg-[#0a1628] text-white font-semibold rounded-sm hover:bg-[#1a3a5c] disabled:opacity-50">
              {loading ? 'Processing...' : 'Purchase Policy'}
            </button>
          </form>
        </div>
        {policies.length > 0 && (
          <div>
            <h3 className="font-bold text-sm mb-3">Your Policies</h3>
            <div className="grid md:grid-cols-2 gap-4">
              {policies.map((p) => (
                <div key={p.id} className="bg-white border border-gray-200 rounded-sm p-4">
                  <div className="flex justify-between items-start mb-2">
                    <div>
                      <p className="font-semibold text-sm capitalize">{p.insurance_type} Insurance</p>
                      <p className="text-xs text-gray-500 font-mono">{p.policy_number}</p>
                    </div>
                    <span className="px-2 py-0.5 text-xs font-medium rounded-sm bg-green-100 text-green-700 capitalize">{p.status}</span>
                  </div>
                  <div className="flex justify-between text-xs text-gray-500 pt-2 border-t border-gray-100">
                    <span>Coverage: ${p.coverage_amount.toLocaleString()}</span>
                    <span>Premium: ${p.premium.toLocaleString()}/yr</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </>
  );
}

// ============ Loans Tab ============
function LoansTab({ customer, loans, deviceInfo, vpnBlocked, maintenanceActive, verify, secState, secSteps, reset, onSuccess, onError }: SecureTabProps & { loans: Loan[] }) {
  const [type, setType] = useState('Personal');
  const [amount, setAmount] = useState('50000');
  const [term, setTerm] = useState('36');
  const [loading, setLoading] = useState(false);
  const types = ['Personal', 'Home', 'Auto', 'Business', 'Education'];
  const rates: Record<string, number> = { Personal: 8.5, Home: 4.5, Auto: 6.0, Business: 7.5, Education: 5.5 };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (vpnBlocked) { onError('VPN/Proxy connections are not permitted.'); return; }
    if (maintenanceActive) { onError('System is under maintenance.'); return; }
    setLoading(true);
    await verify();
    try {
      const { data, error } = await supabase.rpc('apply_loan', {
        p_customer_id: customer.id,
        p_loan_type: type.toLowerCase(),
        p_amount: parseFloat(amount),
        p_term_months: parseInt(term),
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      const receipt = buildReceipt(customer, 'Loan Application', `$${parseFloat(amount).toLocaleString()}`, `Rate: ${data.interest_rate}% APR`, data.loan_number, deviceInfo);
      onSuccess(`Loan application submitted! Loan: ${data.loan_number} | Rate: ${data.interest_rate}% APR`, receipt);
      setAmount('50000'); setTerm('36');
    } catch (err: any) {
      onError(err.message || 'Failed to apply for loan');
    } finally {
      setLoading(false);
      reset();
    }
  };

  const principal = parseFloat(amount) || 0;
  const rate = rates[type] / 100 / 12;
  const months = parseInt(term) || 1;
  const emi = rate > 0 ? principal * rate * Math.pow(1 + rate, months) / (Math.pow(1 + rate, months) - 1) : principal / months;

  return (
    <>
      <SecurityOverlay active={secState.active} step={secState.step} steps={secSteps} />
      <div className="space-y-6">
        <div className="bg-white border border-gray-200 rounded-sm p-6 max-w-xl">
          <h3 className="font-bold text-sm mb-4">Apply for a Loan</h3>
          <form onSubmit={submit} className="space-y-4">
            <div>
              <label className="block text-sm font-semibold mb-1.5">Loan Type</label>
              <select value={type} onChange={(e) => setType(e.target.value)} className="w-full px-3 py-2.5 border border-gray-300 rounded-sm text-sm bg-white focus:outline-none focus:border-[#1a3a5c]">
                {types.map((t) => <option key={t} value={t}>{t} Loan ({rates[t]}% APR)</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-semibold mb-1.5">Loan Amount ($)</label>
              <input type="number" step="1000" value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full px-3 py-2.5 border border-gray-300 rounded-sm text-sm focus:outline-none focus:border-[#1a3a5c]" />
            </div>
            <div>
              <label className="block text-sm font-semibold mb-1.5">Term (months)</label>
              <input type="number" step="6" value={term} onChange={(e) => setTerm(e.target.value)} className="w-full px-3 py-2.5 border border-gray-300 rounded-sm text-sm focus:outline-none focus:border-[#1a3a5c]" />
            </div>
            <div className="bg-blue-50 border border-blue-200 rounded-sm p-3 text-sm">
              <div className="flex justify-between"><span className="text-gray-600">Interest Rate:</span><span className="font-semibold">{rates[type]}% APR</span></div>
              <div className="flex justify-between mt-1"><span className="text-gray-600">Monthly EMI:</span><span className="font-semibold">${emi.toLocaleString('en-US', { minimumFractionDigits: 2 })}</span></div>
              <div className="flex justify-between mt-1"><span className="text-gray-600">Total Payable:</span><span className="font-semibold">${(emi * months).toLocaleString('en-US', { minimumFractionDigits: 2 })}</span></div>
            </div>
            <button type="submit" disabled={loading} className="w-full py-3 bg-[#0a1628] text-white font-semibold rounded-sm hover:bg-[#1a3a5c] disabled:opacity-50">
              {loading ? 'Processing...' : 'Submit Application'}
            </button>
          </form>
        </div>
        {loans.length > 0 && (
          <div>
            <h3 className="font-bold text-sm mb-3">Your Loans</h3>
            <div className="bg-white border border-gray-200 rounded-sm overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr className="text-left text-xs text-gray-500 uppercase tracking-wider">
                    <th className="px-4 py-3 font-medium">Loan Number</th>
                    <th className="px-4 py-3 font-medium">Type</th>
                    <th className="px-4 py-3 font-medium">Amount</th>
                    <th className="px-4 py-3 font-medium">Rate</th>
                    <th className="px-4 py-3 font-medium">Term</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {loans.map((l) => (
                    <tr key={l.id} className="hover:bg-gray-50">
                      <td className="px-4 py-3 font-mono text-xs">{l.loan_number}</td>
                      <td className="px-4 py-3 capitalize">{l.loan_type}</td>
                      <td className="px-4 py-3 font-semibold">${l.amount.toLocaleString()}</td>
                      <td className="px-4 py-3">{l.interest_rate}%</td>
                      <td className="px-4 py-3">{l.term_months} months</td>
                      <td className="px-4 py-3"><span className="px-2 py-0.5 text-xs font-medium rounded-sm bg-yellow-100 text-yellow-700 capitalize">{l.status}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
