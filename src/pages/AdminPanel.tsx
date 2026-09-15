import { useState, useEffect, useCallback } from 'react';
import {
  Building2, LayoutDashboard, Users, FileText, Shield, AlertTriangle,
  LogOut, TrendingUp, TrendingDown, Wallet, Search, CheckCircle2,
  XCircle, Snowflake, ShieldCheck, ChevronRight, CreditCard, Landmark,
  Globe, BarChart3, Bell, Settings, Database, Server, Activity,
  Plus, ArrowDownLeft, ArrowUpRight, KeyRound, UserPlus, FileBarChart,
  Lock, Cpu, Wifi, HardDrive, RefreshCw, X, Eye, Download, ShieldAlert, Send
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { playLogoutBeep } from '@/lib/beep';
import { useSecurityVerification } from '@/lib/security';
import { getDeviceInfo, checkVPN, type DeviceInfo } from '@/lib/deviceInfo';
import { downloadReceipt, type ReceiptData } from '@/lib/receipt';
import SecurityOverlay from '@/components/SecurityOverlay';
import { COUNTRIES } from '@/lib/countries';
import type { Customer, Transaction, FraudAlert, AuditLog, LoginLog, Loan, Card, InsurancePolicy } from '@/lib/types';

interface AdminPanelProps {
  onNavigate: (page: string) => void;
}

type AdminTab =
  | 'dashboard' | 'customers' | 'create-account' | 'add-money' | 'deposit'
  | 'withdraw' | 'transactions' | 'cards' | 'loans' | 'insurance'
  | 'fraud' | 'audit' | 'logins' | 'compliance' | 'reports'
  | 'treasury' | 'notifications' | 'settings' | 'security';

export default function AdminPanel({ onNavigate }: AdminPanelProps) {
  const { customer, logout } = useAuth();
  const [tab, setTab] = useState<AdminTab>('dashboard');
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [fraudAlerts, setFraudAlerts] = useState<FraudAlert[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [loginLogs, setLoginLogs] = useState<LoginLog[]>([]);
  const [loans, setLoans] = useState<Loan[]>([]);
  const [allCards, setAllCards] = useState<Card[]>([]);
  const [policies, setPolicies] = useState<InsurancePolicy[]>([]);
  const [search, setSearch] = useState('');
  const [toast, setToast] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [showResetModal, setShowResetModal] = useState<Customer | null>(null);
  const [resetPasscode, setResetPasscode] = useState('');
  const [showCustomerModal, setShowCustomerModal] = useState(false);
  const [securityEvents, setSecurityEvents] = useState<any[]>([]);
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [showMaintenanceModal, setShowMaintenanceModal] = useState(false);
  const [maintenanceCode, setMaintenanceCode] = useState('');
  const [notifTitle, setNotifTitle] = useState('');
  const [notifMessage, setNotifMessage] = useState('');
  const [notifTarget, setNotifTarget] = useState('all');
  const [notifPhone, setNotifPhone] = useState('');
  const [notifPriority, setNotifPriority] = useState('normal');
  const [adminDeviceInfo, setAdminDeviceInfo] = useState<DeviceInfo | null>(null);
  const [adminVpn, setAdminVpn] = useState(false);
  const [adminVpnReason, setAdminVpnReason] = useState('');
  const [adminReceiptOffer, setAdminReceiptOffer] = useState<ReceiptData | null>(null);

  const { state: secState, verify, reset, steps: secSteps } = useSecurityVerification();

  const showToast = (type: 'success' | 'error', msg: string) => {
    setToast({ type, msg });
    setTimeout(() => setToast(null), 4000);
  };

  const loadData = useCallback(async () => {
    const [custRes, txRes, fraudRes, auditRes, loginRes, loanRes, cardRes, polRes] = await Promise.all([
      supabase.from('customers').select('*').order('created_at', { ascending: false }),
      supabase.from('transactions').select('*').order('created_at', { ascending: false }).limit(200),
      supabase.from('fraud_alerts').select('*').order('created_at', { ascending: false }),
      supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(200),
      supabase.from('login_logs').select('*').order('created_at', { ascending: false }).limit(100),
      supabase.from('loans').select('*').order('created_at', { ascending: false }),
      supabase.from('cards').select('*').order('created_at', { ascending: false }),
      supabase.from('insurance_policies').select('*').order('created_at', { ascending: false }),
    ]);
    setCustomers(custRes.data || []);
    setTransactions(txRes.data || []);
    setFraudAlerts(fraudRes.data || []);
    setAuditLogs(auditRes.data || []);
    setLoginLogs(loginRes.data || []);
    setLoans(loanRes.data || []);
    setAllCards(cardRes.data || []);
    setPolicies(polRes.data || []);
    const secRes = await supabase.from('security_events').select('*').order('created_at', { ascending: false }).limit(100);
    setSecurityEvents(secRes.data || []);
    const maintRes = await supabase.from('system_settings').select('value').eq('key', 'maintenance_mode').single();
    if (maintRes.data?.value === 'true') setMaintenanceMode(true);
  }, []);

  useEffect(() => {
    loadData();
    getDeviceInfo().then(setAdminDeviceInfo);
    checkVPN().then((v) => {
      if (v.isVPN || v.isProxy) { setAdminVpn(true); setAdminVpnReason(v.reason); }
    });
    const channel = supabase.channel('admin-security')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'security_events' }, () => loadData())
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications' }, () => loadData())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [loadData]);

  const sendNotification = async () => {
    if (!notifTitle || !notifMessage) { showToast('error', 'Title and message are required'); return; }
    setActionLoading('send-notif');
    try {
      const { error } = await supabase.from('notifications').insert({
        title: notifTitle,
        message: notifMessage,
        target: notifTarget,
        target_phone: notifTarget === 'specific' ? notifPhone : null,
        priority: notifPriority,
      });
      if (error) throw error;
      await supabase.from('audit_logs').insert({ actor: adminActor, action: 'admin_message', resource: notifTarget, details: notifTitle + ': ' + notifMessage.slice(0, 80) });
      showToast('success', 'Notification sent successfully');
      setNotifTitle(''); setNotifMessage(''); setNotifPhone('');
    } catch (err: any) {
      showToast('error', err.message || 'Failed to send notification');
    } finally {
      setActionLoading(null);
    }
  };

  const toggleMaintenance = async () => {
    if (maintenanceCode !== '9999') { showToast('error', 'Invalid maintenance code. Use 9999.'); return; }
    const newVal = !maintenanceMode;
    setActionLoading('maintenance');
    try {
      const { error } = await supabase.from('system_settings').upsert({
        key: 'maintenance_mode',
        value: String(newVal),
        updated_by: adminActor,
      });
      if (error) throw error;
      await supabase.from('audit_logs').insert({ actor: adminActor, action: newVal ? 'maintenance_enabled' : 'maintenance_disabled', resource: 'system', details: newVal ? 'Maintenance mode activated' : 'Maintenance mode deactivated' });
      setMaintenanceMode(newVal);
      setShowMaintenanceModal(false);
      setMaintenanceCode('');
      showToast('success', `Maintenance mode ${newVal ? 'enabled — customers are now frozen' : 'disabled — system is live'}`);
    } catch (err: any) {
      showToast('error', err.message || 'Failed to toggle maintenance');
    } finally {
      setActionLoading(null);
    }
  };

  const runAdminSecureAction = async (actionName: string, action: () => Promise<any>, amount?: string): Promise<any> => {
    if (adminVpn) { showToast('error', 'VPN detected — admin financial actions blocked'); return null; }
    await verify();
    try {
      const result = await action();
      if (result?.error) throw new Error(result.error);
      const receipt: ReceiptData = {
        receiptId: `RCP-${Date.now()}`,
        transactionId: result?.transaction_id || `ADM-${Date.now()}`,
        date: new Date().toLocaleString(),
        customerName: customer!.full_name,
        accountNumber: customer!.account_number,
        transactionType: actionName,
        amount: amount || '—',
        balance: result?.new_balance ? `${Number(result.new_balance).toLocaleString('en-US', { minimumFractionDigits: 2 })}` : '—',
        deviceInfo: adminDeviceInfo,
        securityStatus: 'Verified — Admin 5-Step Security Process',
      };
      try {
        await supabase.from('security_events').insert({
          phone: customer!.phone, event_type: actionName,
          ip: adminDeviceInfo?.ip, device: adminDeviceInfo ? `${adminDeviceInfo.deviceType} — ${adminDeviceInfo.os}` : null,
          browser: adminDeviceInfo?.browser, network_type: adminDeviceInfo?.networkType,
          location: adminDeviceInfo ? `${adminDeviceInfo.city}, ${adminDeviceInfo.country}` : null, status: 'success',
        });
      } catch { /* non-critical */ }
      setAdminReceiptOffer(receipt);
      return result;
    } catch (err: any) {
      showToast('error', err.message || `${actionName} failed`);
      return null;
    } finally {
      reset();
    }
  };

  const handleLogout = () => { playLogoutBeep(); logout(); onNavigate('home'); };

  const adminActor = customer?.phone || 'admin';

  const updateStatus = async (customerId: string, status: string) => {
    setActionLoading(customerId + status);
    try {
      const { data, error } = await supabase.rpc('admin_update_customer_status', {
        p_customer_id: customerId, p_status: status,
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      showToast('success', `Account status updated to ${status}`);
      loadData();
    } catch (err: any) {
      showToast('error', err.message || 'Failed to update status');
    } finally {
      setActionLoading(null);
    }
  };

  const verifyKyc = async (customerId: string) => {
    setActionLoading(customerId + 'kyc');
    try {
      const { data, error } = await supabase.rpc('admin_verify_kyc', { p_customer_id: customerId });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      showToast('success', 'KYC verified successfully');
      loadData();
    } catch (err: any) {
      showToast('error', err.message || 'Failed to verify KYC');
    } finally {
      setActionLoading(null);
    }
  };

  const closeAccount = async (customerId: string) => {
    setActionLoading(customerId + 'close');
    try {
      const { data, error } = await supabase.rpc('admin_close_account', {
        p_customer_id: customerId, p_admin_actor: adminActor,
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      showToast('success', 'Account closed successfully');
      loadData();
    } catch (err: any) {
      showToast('error', err.message || 'Failed to close account');
    } finally {
      setActionLoading(null);
    }
  };

  const doResetPasscode = async () => {
    if (!showResetModal || resetPasscode.length < 4) {
      showToast('error', 'Passcode must be at least 4 characters');
      return;
    }
    setActionLoading(showResetModal.id + 'reset');
    try {
      const { data, error } = await supabase.rpc('admin_reset_passcode', {
        p_customer_id: showResetModal.id,
        p_new_passcode: resetPasscode,
        p_admin_actor: adminActor,
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      showToast('success', `Passcode reset for ${showResetModal.full_name}`);
      setShowResetModal(null);
      setResetPasscode('');
      loadData();
    } catch (err: any) {
      showToast('error', err.message || 'Failed to reset passcode');
    } finally {
      setActionLoading(null);
    }
  };

  const approveLoan = async (loanId: string) => {
    setActionLoading(loanId + 'approve');
    try {
      const { data, error } = await supabase.rpc('admin_approve_loan', {
        p_loan_id: loanId, p_admin_actor: adminActor,
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      showToast('success', 'Loan approved and funds disbursed');
      loadData();
    } catch (err: any) {
      showToast('error', err.message || 'Failed to approve loan');
    } finally {
      setActionLoading(null);
    }
  };

  const rejectLoan = async (loanId: string) => {
    setActionLoading(loanId + 'reject');
    try {
      const { data, error } = await supabase.rpc('admin_reject_loan', {
        p_loan_id: loanId, p_admin_actor: adminActor,
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      showToast('success', 'Loan rejected');
      loadData();
    } catch (err: any) {
      showToast('error', err.message || 'Failed to reject loan');
    } finally {
      setActionLoading(null);
    }
  };

  const resolveFraud = async (alertId: string) => {
    setActionLoading(alertId + 'resolve');
    try {
      const { data, error } = await supabase.rpc('admin_resolve_fraud', {
        p_alert_id: alertId, p_admin_actor: adminActor,
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      showToast('success', 'Fraud alert resolved');
      loadData();
    } catch (err: any) {
      showToast('error', err.message || 'Failed to resolve alert');
    } finally {
      setActionLoading(null);
    }
  };

  if (!customer) return null;

  const totalDeposits = transactions.filter(t => t.type === 'deposit').reduce((s, t) => s + Number(t.amount), 0);
  const totalWithdrawals = transactions.filter(t => t.type === 'withdrawal').reduce((s, t) => s + Number(t.amount), 0);
  const totalTransfers = transactions.filter(t => t.type === 'transfer').reduce((s, t) => s + Number(t.amount), 0);
  const totalBalance = customers.reduce((s, c) => s + Number(c.balance), 0);
  const activeUsers = customers.filter(c => c.status === 'active').length;
  const pendingKyc = customers.filter(c => c.kyc_status === 'pending').length;
  const openAlerts = fraudAlerts.filter(a => a.status === 'open').length;
  const pendingLoans = loans.filter(l => l.status === 'pending').length;

  const filteredCustomers = customers.filter(c =>
    !search ||
    c.full_name.toLowerCase().includes(search.toLowerCase()) ||
    c.phone.includes(search) ||
    String(c.account_number).includes(search) ||
    c.email.toLowerCase().includes(search.toLowerCase())
  );

  const navSections: { section: string; items: { id: AdminTab; label: string; icon: any; badge?: number }[] }[] = [
    {
      section: 'Executive',
      items: [
        { id: 'dashboard', label: 'Command Dashboard', icon: LayoutDashboard },
        { id: 'reports', label: 'Reports & Analytics', icon: BarChart3 },
      ],
    },
    {
      section: 'Customer Operations',
      items: [
        { id: 'customers', label: 'Customer Management', icon: Users, badge: customers.length },
        { id: 'create-account', label: 'Create Account', icon: UserPlus },
        { id: 'add-money', label: 'Add Money', icon: Plus },
        { id: 'deposit', label: 'Deposit Money', icon: ArrowDownLeft },
        { id: 'withdraw', label: 'Withdraw Money', icon: ArrowUpRight },
      ],
    },
    {
      section: 'Banking Services',
      items: [
        { id: 'transactions', label: 'Transactions', icon: FileText, badge: transactions.length },
        { id: 'cards', label: 'Card Management', icon: CreditCard, badge: allCards.length },
        { id: 'loans', label: 'Loan Center', icon: Landmark, badge: pendingLoans },
        { id: 'insurance', label: 'Insurance Center', icon: Shield, badge: policies.length },
      ],
    },
    {
      section: 'Risk & Compliance',
      items: [
        { id: 'fraud', label: 'Fraud Center', icon: AlertTriangle, badge: openAlerts },
        { id: 'compliance', label: 'KYC & Compliance', icon: ShieldCheck, badge: pendingKyc },
        { id: 'audit', label: 'Audit Logs', icon: FileBarChart },
        { id: 'logins', label: 'Login History', icon: Lock },
      ],
    },
    {
      section: 'System',
      items: [
        { id: 'treasury', label: 'Treasury & FX', icon: Globe },
        { id: 'security', label: 'Live Security', icon: ShieldAlert, badge: securityEvents.filter(e => e.is_vpn).length },
        { id: 'notifications', label: 'Notifications', icon: Bell },
        { id: 'settings', label: 'System Settings', icon: Settings },
      ],
    },
  ];

  return (
    <div className="min-h-screen bg-gray-50 text-black font-sans flex">
      <SecurityOverlay active={secState.active} step={secState.step} steps={secSteps} />

      {/* Admin Receipt Modal */}
      {adminReceiptOffer && (
        <div className="fixed inset-0 bg-black/50 z-[95] flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-white rounded-sm max-w-md w-full p-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 bg-green-100 rounded-full flex items-center justify-center">
                <CheckCircle2 className="w-6 h-6 text-green-600" />
              </div>
              <div>
                <h3 className="font-bold text-sm">Admin Action Complete</h3>
                <p className="text-xs text-gray-500">Security verified — receipt ready</p>
              </div>
            </div>
            <div className="bg-gray-50 border border-gray-200 rounded-sm p-4 mb-4 text-sm space-y-1">
              <div className="flex justify-between"><span className="text-gray-500">Type:</span><span className="font-medium">{adminReceiptOffer.transactionType}</span></div>
              <div className="flex justify-between"><span className="text-gray-500">Amount:</span><span className="font-medium">{adminReceiptOffer.amount}</span></div>
              <div className="flex justify-between"><span className="text-gray-500">Receipt ID:</span><span className="font-mono text-xs">{adminReceiptOffer.receiptId}</span></div>
            </div>
            <div className="flex gap-3">
              <button onClick={() => { downloadReceipt(adminReceiptOffer); setAdminReceiptOffer(null); }} className="flex-1 py-2.5 bg-[#0a1628] text-white text-sm font-semibold rounded-sm hover:bg-[#1a3a5c] flex items-center justify-center gap-2">
                <Download className="w-4 h-4" /> Download Now
              </button>
              <button onClick={() => setAdminReceiptOffer(null)} className="flex-1 py-2.5 border border-gray-300 text-gray-600 text-sm font-medium rounded-sm hover:bg-gray-50">
                Download Later
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VPN Warning */}
      {adminVpn && (
        <div className="fixed top-0 left-0 right-0 bg-red-600 text-white text-center py-2 text-sm z-[80] flex items-center justify-center gap-2">
          <ShieldAlert className="w-4 h-4" /> VPN/Proxy detected: {adminVpnReason}. Financial actions blocked.
        </div>
      )}

      {/* Maintenance Mode Modal */}
      {showMaintenanceModal && (
        <div className="fixed inset-0 bg-black/50 z-[95] flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-white rounded-sm max-w-md w-full p-6">
            <div className="flex items-center gap-3 mb-4">
              <div className={`w-10 h-10 rounded-full flex items-center justify-center ${maintenanceMode ? 'bg-green-100' : 'bg-yellow-100'}`}>
                <Settings className={`w-6 h-6 ${maintenanceMode ? 'text-green-600' : 'text-yellow-600'}`} />
              </div>
              <div>
                <h3 className="font-bold text-sm">{maintenanceMode ? 'Disable Maintenance Mode' : 'Activate Maintenance Mode'}</h3>
                <p className="text-xs text-gray-500">{maintenanceMode ? 'This will restore customer access.' : 'This will freeze all customer activity.'}</p>
              </div>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-sm font-semibold mb-1.5">Enter 4-Digit Maintenance Code</label>
                <input type="password" maxLength={4} value={maintenanceCode} onChange={(e) => setMaintenanceCode(e.target.value.replace(/[^0-9]/g, ''))} placeholder="••••" className="w-full px-3 py-2.5 border border-gray-300 rounded-sm text-sm font-mono text-center text-2xl tracking-widest focus:outline-none focus:border-[#1a3a5c]" />
              </div>
              <div className="bg-yellow-50 border border-yellow-200 rounded-sm p-3 text-xs text-yellow-700">
                {maintenanceMode ? 'Customers will be able to log in and perform transactions again.' : 'Customers will be unable to log in, register, or perform any financial actions. Admin access remains unaffected.'}
              </div>
              <div className="flex gap-3">
                <button onClick={toggleMaintenance} disabled={actionLoading === 'maintenance'} className="flex-1 py-2.5 bg-[#0a1628] text-white text-sm font-semibold rounded-sm hover:bg-[#1a3a5c] disabled:opacity-50">
                  {actionLoading === 'maintenance' ? 'Processing...' : 'Confirm'}
                </button>
                <button onClick={() => { setShowMaintenanceModal(false); setMaintenanceCode(''); }} className="flex-1 py-2.5 border border-gray-300 text-gray-600 text-sm font-medium rounded-sm hover:bg-gray-50">
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Sidebar */}
      <aside className="w-64 bg-[#0a1628] text-white flex flex-col fixed h-full overflow-y-auto">
        <div className="p-4 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 bg-white/10 flex items-center justify-center rounded-sm">
              <Building2 className="w-5 h-5 text-white" />
            </div>
            <div>
              <p className="font-bold text-sm leading-none">Bank of United</p>
              <p className="text-[10px] text-gray-400 mt-0.5">Global Command Center</p>
            </div>
          </div>
        </div>

        <div className="p-4 border-b border-white/10">
          <p className="text-xs text-gray-400">Administrator</p>
          <p className="font-semibold text-sm">{customer.full_name}</p>
          <div className="flex items-center gap-2 mt-1">
            <span className="px-2 py-0.5 text-[10px] bg-red-500/20 text-red-300 rounded-sm font-medium">SUPER ADMIN</span>
            <span className="text-[10px] text-gray-400">Since 1850</span>
          </div>
        </div>

        <nav className="flex-1 py-2">
          {navSections.map((section) => (
            <div key={section.section} className="mb-1">
              <p className="px-4 py-1.5 text-[10px] text-gray-500 uppercase tracking-wider font-semibold">{section.section}</p>
              {section.items.map((item) => (
                <button
                  key={item.id}
                  onClick={() => setTab(item.id)}
                  className={`w-full flex items-center gap-3 px-4 py-2 text-sm transition-colors ${
                    tab === item.id ? 'bg-white/10 text-white font-medium border-l-2 border-white' : 'text-gray-400 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <item.icon className="w-4 h-4 flex-shrink-0" />
                  <span className="flex-1 text-left text-xs">{item.label}</span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span className="text-[10px] bg-white/10 px-1.5 py-0.5 rounded-sm">{item.badge}</span>
                  )}
                </button>
              ))}
            </div>
          ))}
        </nav>

        <div className="p-4 border-t border-white/10">
          <button onClick={handleLogout} className="w-full flex items-center gap-3 px-4 py-2 text-sm text-gray-400 hover:text-white hover:bg-white/5">
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main */}
      <main className="flex-1 ml-64">
        {/* Live Status Bar */}
        <div className="bg-[#0a1628] text-white text-xs">
          <div className="px-6 py-1.5 flex items-center gap-4 overflow-x-auto">
            <span className="flex items-center gap-1.5 whitespace-nowrap"><span className="w-2 h-2 bg-green-400 rounded-full animate-pulse" /> Website: Online</span>
            <span className="flex items-center gap-1.5 whitespace-nowrap"><Activity className="w-3 h-3 text-green-400" /> Banking: Operational</span>
            <span className="flex items-center gap-1.5 whitespace-nowrap"><Server className="w-3 h-3 text-green-400" /> API: Active</span>
            <span className="flex items-center gap-1.5 whitespace-nowrap"><Database className="w-3 h-3 text-green-400" /> Database: Healthy</span>
            <span className="flex items-center gap-1.5 whitespace-nowrap"><Wifi className="w-3 h-3 text-green-400" /> SWIFT: Online</span>
            <span className="flex items-center gap-1.5 whitespace-nowrap"><CreditCard className="w-3 h-3 text-green-400" /> Cards: Running</span>
            <span className="flex items-center gap-1.5 whitespace-nowrap"><Lock className="w-3 h-3 text-green-400" /> Security: Protected</span>
            <span className="flex items-center gap-1.5 whitespace-nowrap ml-auto"><HardDrive className="w-3 h-3 text-green-400" /> Uptime: 99.99%</span>
            <span className="flex items-center gap-1.5 whitespace-nowrap"><Cpu className="w-3 h-3 text-green-400" /> Server Load: 24%</span>
          </div>
        </div>

        {/* Header */}
        <header className="bg-white border-b border-gray-200 px-6 py-3 flex items-center justify-between">
          <div>
            <h2 className="font-bold text-sm">{navSections.flatMap(s => s.items).find(n => n.id === tab)?.label || 'Dashboard'}</h2>
            <p className="text-xs text-gray-500">Bank of United Global Banking Command Center · Since 1850</p>
          </div>
          <div className="flex items-center gap-3">
            <button onClick={() => loadData()} className="p-2 hover:bg-gray-100 rounded-sm" title="Refresh">
              <RefreshCw className="w-4 h-4 text-gray-500" />
            </button>
            <div className="text-right">
              <p className="text-xs text-gray-500">{new Date().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}</p>
              <p className="text-xs font-medium">{new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}</p>
            </div>
            <div className="w-9 h-9 bg-[#0a1628] text-white flex items-center justify-center rounded-full text-sm font-bold">
              {customer.full_name.charAt(0).toUpperCase()}
            </div>
          </div>
        </header>

        <div className="p-6">
          {toast && (
            <div className={`mb-4 px-4 py-3 rounded-sm text-sm flex items-center gap-2 ${
              toast.type === 'success' ? 'bg-green-50 border border-green-200 text-green-700' : 'bg-red-50 border border-red-200 text-red-700'
            }`}>
              {toast.type === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
              {toast.msg}
            </div>
          )}

          {/* ===== DASHBOARD ===== */}
          {tab === 'dashboard' && (
            <div className="space-y-6">
              {/* Executive KPI Cards */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {[
                  { label: 'Total Customers', value: customers.length, icon: Users, color: 'text-blue-700', bg: 'bg-blue-50' },
                  { label: 'Total Assets', value: `$${totalBalance.toLocaleString('en-US', { minimumFractionDigits: 2 })}`, icon: Wallet, color: 'text-[#1a3a5c]', bg: 'bg-blue-50' },
                  { label: "Today's Transfers", value: transactions.length, icon: Activity, color: 'text-green-700', bg: 'bg-green-50' },
                  { label: 'Fraud Alerts', value: openAlerts, icon: AlertTriangle, color: 'text-red-700', bg: 'bg-red-50' },
                ].map((s, i) => (
                  <div key={i} className="bg-white border border-gray-200 rounded-sm p-5">
                    <div className="flex items-center justify-between mb-3">
                      <p className="text-xs text-gray-500 uppercase tracking-wider">{s.label}</p>
                      <div className={`w-8 h-8 ${s.bg} flex items-center justify-center rounded-sm`}>
                        <s.icon className={`w-4 h-4 ${s.color}`} />
                      </div>
                    </div>
                    <p className="text-2xl font-bold">{s.value}</p>
                  </div>
                ))}
              </div>

              {/* Secondary KPIs */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {[
                  { label: 'Total Deposits', value: `$${totalDeposits.toLocaleString('en-US', { minimumFractionDigits: 0 })}`, icon: TrendingUp, color: 'text-green-700' },
                  { label: 'Total Withdrawals', value: `$${totalWithdrawals.toLocaleString('en-US', { minimumFractionDigits: 0 })}`, icon: TrendingDown, color: 'text-red-700' },
                  { label: 'Total Transfers', value: `$${totalTransfers.toLocaleString('en-US', { minimumFractionDigits: 0 })}`, icon: ArrowUpRight, color: 'text-blue-700' },
                  { label: 'Pending Loans', value: pendingLoans, icon: Landmark, color: 'text-yellow-700' },
                ].map((s, i) => (
                  <div key={i} className="bg-white border border-gray-200 rounded-sm p-5">
                    <div className="flex items-center justify-between mb-2">
                      <p className="text-xs text-gray-500 uppercase tracking-wider">{s.label}</p>
                      <s.icon className={`w-4 h-4 ${s.color}`} />
                    </div>
                    <p className="text-xl font-bold">{s.value}</p>
                  </div>
                ))}
              </div>

              {/* Live Activity & Quick Panels */}
              <div className="grid md:grid-cols-3 gap-4">
                {/* Recent Transactions */}
                <div className="bg-white border border-gray-200 rounded-sm p-4">
                  <h3 className="font-bold text-sm mb-3 flex items-center gap-2"><Activity className="w-4 h-4 text-[#1a3a5c]" /> Live Transactions</h3>
                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {transactions.slice(0, 8).map((tx) => (
                      <div key={tx.id} className="flex justify-between items-center text-xs py-2 border-b border-gray-100 last:border-0">
                        <div>
                          <p className="font-mono">{tx.transaction_id}</p>
                          <p className="text-gray-500 capitalize">{tx.type} · {tx.currency}</p>
                        </div>
                        <p className={`font-semibold ${tx.type === 'deposit' ? 'text-green-700' : tx.type === 'withdrawal' ? 'text-red-700' : 'text-blue-700'}`}>
                          ${Number(tx.amount).toLocaleString('en-US', { minimumFractionDigits: 0 })}
                        </p>
                      </div>
                    ))}
                    {transactions.length === 0 && <p className="text-xs text-gray-400 text-center py-4">No transactions yet</p>}
                  </div>
                </div>

                {/* Fraud Alerts */}
                <div className="bg-white border border-gray-200 rounded-sm p-4">
                  <h3 className="font-bold text-sm mb-3 flex items-center gap-2"><AlertTriangle className="w-4 h-4 text-red-600" /> Fraud Alerts</h3>
                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {fraudAlerts.slice(0, 8).map((alert) => (
                      <div key={alert.id} className="flex justify-between items-center text-xs py-2 border-b border-gray-100 last:border-0">
                        <div>
                          <p className="font-medium capitalize">{alert.alert_type.replace(/_/g, ' ')}</p>
                          <p className="text-gray-500">{alert.risk_level} risk · {alert.status}</p>
                        </div>
                        <span className={`px-2 py-0.5 rounded-sm text-[10px] font-medium ${
                          alert.risk_level === 'high' ? 'bg-red-100 text-red-700' :
                          alert.risk_level === 'medium' ? 'bg-yellow-100 text-yellow-700' : 'bg-green-100 text-green-700'
                        }`}>{alert.risk_level}</span>
                      </div>
                    ))}
                    {fraudAlerts.length === 0 && <p className="text-xs text-gray-400 text-center py-4">No alerts. System secure.</p>}
                  </div>
                </div>

                {/* Audit Activity */}
                <div className="bg-white border border-gray-200 rounded-sm p-4">
                  <h3 className="font-bold text-sm mb-3 flex items-center gap-2"><FileBarChart className="w-4 h-4 text-[#1a3a5c]" /> Audit Activity</h3>
                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {auditLogs.slice(0, 8).map((log) => (
                      <div key={log.id} className="flex justify-between items-center text-xs py-2 border-b border-gray-100 last:border-0">
                        <div>
                          <p className="font-medium capitalize">{log.action.replace(/_/g, ' ')}</p>
                          <p className="text-gray-500">{log.actor}</p>
                        </div>
                        <p className="text-gray-400">{new Date(log.created_at).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}</p>
                      </div>
                    ))}
                    {auditLogs.length === 0 && <p className="text-xs text-gray-400 text-center py-4">No activity yet</p>}
                  </div>
                </div>
              </div>

              {/* System Health */}
              <div className="bg-white border border-gray-200 rounded-sm p-5">
                <h3 className="font-bold text-sm mb-4 flex items-center gap-2"><Server className="w-4 h-4 text-[#1a3a5c]" /> System Health Monitor</h3>
                <div className="grid grid-cols-2 md:grid-cols-6 gap-4">
                  {[
                    { label: 'Website', status: 'Online', icon: Globe },
                    { label: 'API Gateway', status: 'Active', icon: Server },
                    { label: 'Database', status: 'Healthy', icon: Database },
                    { label: 'SWIFT Network', status: 'Online', icon: Wifi },
                    { label: 'Card System', status: 'Running', icon: CreditCard },
                    { label: 'Security', status: 'Protected', icon: Lock },
                  ].map((s, i) => (
                    <div key={i} className="text-center">
                      <s.icon className="w-6 h-6 text-green-600 mx-auto mb-2" />
                      <p className="text-xs font-semibold">{s.label}</p>
                      <p className="text-xs text-green-600 flex items-center justify-center gap-1 mt-0.5">
                        <span className="w-1.5 h-1.5 bg-green-400 rounded-full" /> {s.status}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ===== CUSTOMER MANAGEMENT ===== */}
          {tab === 'customers' && (
            <div className="space-y-4">
              <div className="flex gap-3">
                <div className="relative flex-1 max-w-md">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search by name, phone, account number, or email..."
                    className="w-full pl-9 pr-3 py-2.5 border border-gray-300 rounded-sm text-sm focus:outline-none focus:border-[#1a3a5c]"
                  />
                </div>
                <button onClick={() => setTab('create-account')} className="px-4 py-2.5 bg-[#0a1628] text-white text-sm font-medium rounded-sm hover:bg-[#1a3a5c] flex items-center gap-2">
                  <UserPlus className="w-4 h-4" /> Create Account
                </button>
              </div>

              <div className="bg-white border border-gray-200 rounded-sm overflow-hidden">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 border-b border-gray-200">
                    <tr className="text-left text-xs text-gray-500 uppercase tracking-wider">
                      <th className="px-4 py-3 font-medium">Account No.</th>
                      <th className="px-4 py-3 font-medium">Name</th>
                      <th className="px-4 py-3 font-medium">Phone</th>
                      <th className="px-4 py-3 font-medium">Country</th>
                      <th className="px-4 py-3 font-medium">Balance</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-4 py-3 font-medium">KYC</th>
                      <th className="px-4 py-3 font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {filteredCustomers.map((c) => (
                      <tr key={c.id} className="hover:bg-gray-50">
                        <td className="px-4 py-3 font-mono text-xs">{c.account_number}</td>
                        <td className="px-4 py-3 font-medium">{c.full_name}</td>
                        <td className="px-4 py-3 text-xs">{c.phone}</td>
                        <td className="px-4 py-3 text-xs">{c.country}</td>
                        <td className="px-4 py-3 font-semibold">{c.currency} {Number(c.balance).toLocaleString('en-US', { minimumFractionDigits: 2 })}</td>
                        <td className="px-4 py-3">
                          <span className={`px-2 py-0.5 text-xs font-medium rounded-sm capitalize ${
                            c.status === 'active' ? 'bg-green-100 text-green-700' :
                            c.status === 'frozen' ? 'bg-blue-100 text-blue-700' :
                            c.status === 'closed' ? 'bg-gray-200 text-gray-600' : 'bg-red-100 text-red-700'
                          }`}>{c.status}</span>
                        </td>
                        <td className="px-4 py-3">
                          <span className={`px-2 py-0.5 text-xs font-medium rounded-sm capitalize ${
                            c.kyc_status === 'verified' ? 'bg-green-100 text-green-700' :
                            c.kyc_status === 'pending' ? 'bg-yellow-100 text-yellow-700' : 'bg-red-100 text-red-700'
                          }`}>{c.kyc_status}</span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-1">
                            <button onClick={() => { setSelectedCustomer(c); setShowCustomerModal(true); }} title="View Profile" className="p-1.5 hover:bg-blue-50 rounded-sm text-blue-700">
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <button onClick={() => setShowResetModal(c)} title="Reset Passcode" className="p-1.5 hover:bg-yellow-50 rounded-sm text-yellow-700">
                              <KeyRound className="w-3.5 h-3.5" />
                            </button>
                            {c.kyc_status === 'pending' && (
                              <button onClick={() => verifyKyc(c.id)} disabled={actionLoading === c.id + 'kyc'} title="Verify KYC" className="p-1.5 hover:bg-green-50 rounded-sm text-green-700 disabled:opacity-50">
                                <ShieldCheck className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {c.status !== 'frozen' && c.status !== 'closed' && (
                              <button onClick={() => updateStatus(c.id, 'frozen')} disabled={actionLoading === c.id + 'frozen'} title="Freeze" className="p-1.5 hover:bg-blue-50 rounded-sm text-blue-700 disabled:opacity-50">
                                <Snowflake className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {c.status !== 'suspended' && c.status !== 'closed' && (
                              <button onClick={() => updateStatus(c.id, 'suspended')} disabled={actionLoading === c.id + 'suspended'} title="Suspend" className="p-1.5 hover:bg-red-50 rounded-sm text-red-700 disabled:opacity-50">
                                <XCircle className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {c.status !== 'active' && c.status !== 'closed' && (
                              <button onClick={() => updateStatus(c.id, 'active')} disabled={actionLoading === c.id + 'active'} title="Activate" className="p-1.5 hover:bg-green-50 rounded-sm text-green-700 disabled:opacity-50">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {c.status !== 'closed' && (
                              <button onClick={() => closeAccount(c.id)} disabled={actionLoading === c.id + 'close'} title="Close Account" className="p-1.5 hover:bg-gray-100 rounded-sm text-gray-600 disabled:opacity-50">
                                <X className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                    {filteredCustomers.length === 0 && (
                      <tr><td colSpan={8} className="px-4 py-8 text-center text-gray-400 text-sm">No customers found</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ===== CREATE ACCOUNT ===== */}
          {tab === 'create-account' && <CreateAccountForm adminActor={adminActor} onSuccess={(msg) => { showToast('success', msg); loadData(); }} onError={(msg) => showToast('error', msg)} />}

          {/* ===== ADD MONEY ===== */}
          {tab === 'add-money' && <AddMoneyForm adminActor={adminActor} onSuccess={(msg) => { showToast('success', msg); loadData(); }} onError={(msg) => showToast('error', msg)} />}

          {/* ===== DEPOSIT ===== */}
          {tab === 'deposit' && <AdminDepositForm adminActor={adminActor} onSuccess={(msg) => { showToast('success', msg); loadData(); }} onError={(msg) => showToast('error', msg)} />}

          {/* ===== WITHDRAW ===== */}
          {tab === 'withdraw' && <AdminWithdrawForm adminActor={adminActor} onSuccess={(msg) => { showToast('success', msg); loadData(); }} onError={(msg) => showToast('error', msg)} />}

          {/* ===== TRANSACTIONS ===== */}
          {tab === 'transactions' && (
            <div className="bg-white border border-gray-200 rounded-sm overflow-hidden">
              <div className="px-4 py-3 border-b border-gray-200 flex items-center justify-between">
                <h3 className="font-bold text-sm">All Transactions</h3>
                <button className="text-xs text-[#1a3a5c] font-medium flex items-center gap-1"><Download className="w-3.5 h-3.5" /> Export CSV</button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 border-b border-gray-200">
                    <tr className="text-left text-xs text-gray-500 uppercase tracking-wider">
                      <th className="px-4 py-3 font-medium">Transaction ID</th>
                      <th className="px-4 py-3 font-medium">Type</th>
                      <th className="px-4 py-3 font-medium">From</th>
                      <th className="px-4 py-3 font-medium">To</th>
                      <th className="px-4 py-3 font-medium">Amount</th>
                      <th className="px-4 py-3 font-medium">Fee</th>
                      <th className="px-4 py-3 font-medium">Status</th>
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
                        <td className="px-4 py-3 font-semibold">{tx.currency} {Number(tx.amount).toLocaleString('en-US', { minimumFractionDigits: 2 })}</td>
                        <td className="px-4 py-3 text-xs">{tx.fee > 0 ? `${tx.currency} ${Number(tx.fee)}` : '—'}</td>
                        <td className="px-4 py-3"><span className="px-2 py-0.5 text-xs font-medium rounded-sm bg-green-100 text-green-700 capitalize">{tx.status}</span></td>
                        <td className="px-4 py-3 text-xs text-gray-500">{new Date(tx.created_at).toLocaleString()}</td>
                      </tr>
                    ))}
                    {transactions.length === 0 && <tr><td colSpan={8} className="px-4 py-8 text-center text-gray-400 text-sm">No transactions yet</td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ===== CARDS ===== */}
          {tab === 'cards' && (
            <div className="bg-white border border-gray-200 rounded-sm overflow-hidden">
              <div className="px-4 py-3 border-b border-gray-200"><h3 className="font-bold text-sm">All Cards</h3></div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 border-b border-gray-200">
                    <tr className="text-left text-xs text-gray-500 uppercase tracking-wider">
                      <th className="px-4 py-3 font-medium">Card Number</th>
                      <th className="px-4 py-3 font-medium">Cardholder</th>
                      <th className="px-4 py-3 font-medium">Type</th>
                      <th className="px-4 py-3 font-medium">Expiry</th>
                      <th className="px-4 py-3 font-medium">Limit</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {allCards.map((card) => {
                      const cust = customers.find(c => c.id === card.customer_id);
                      return (
                        <tr key={card.id} className="hover:bg-gray-50">
                          <td className="px-4 py-3 font-mono text-xs">{card.card_number}</td>
                          <td className="px-4 py-3">{card.cardholder_name}</td>
                          <td className="px-4 py-3 capitalize">{card.card_type}</td>
                          <td className="px-4 py-3 text-xs">{card.expiry}</td>
                          <td className="px-4 py-3">${Number(card.spending_limit).toLocaleString()}</td>
                          <td className="px-4 py-3">
                            <span className={`px-2 py-0.5 text-xs font-medium rounded-sm capitalize ${card.status === 'active' ? 'bg-green-100 text-green-700' : 'bg-gray-200 text-gray-600'}`}>{card.status}</span>
                          </td>
                        </tr>
                      );
                    })}
                    {allCards.length === 0 && <tr><td colSpan={6} className="px-4 py-8 text-center text-gray-400 text-sm">No cards issued</td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ===== LOANS ===== */}
          {tab === 'loans' && (
            <div className="bg-white border border-gray-200 rounded-sm overflow-hidden">
              <div className="px-4 py-3 border-b border-gray-200"><h3 className="font-bold text-sm">Loan Applications</h3></div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 border-b border-gray-200">
                    <tr className="text-left text-xs text-gray-500 uppercase tracking-wider">
                      <th className="px-4 py-3 font-medium">Loan No.</th>
                      <th className="px-4 py-3 font-medium">Customer</th>
                      <th className="px-4 py-3 font-medium">Type</th>
                      <th className="px-4 py-3 font-medium">Amount</th>
                      <th className="px-4 py-3 font-medium">Rate</th>
                      <th className="px-4 py-3 font-medium">Term</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-4 py-3 font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {loans.map((l) => {
                      const cust = customers.find(c => c.id === l.customer_id);
                      return (
                        <tr key={l.id} className="hover:bg-gray-50">
                          <td className="px-4 py-3 font-mono text-xs">{l.loan_number}</td>
                          <td className="px-4 py-3">{cust?.full_name || 'Unknown'}</td>
                          <td className="px-4 py-3 capitalize">{l.loan_type}</td>
                          <td className="px-4 py-3 font-semibold">${Number(l.amount).toLocaleString()}</td>
                          <td className="px-4 py-3">{l.interest_rate}%</td>
                          <td className="px-4 py-3">{l.term_months} months</td>
                          <td className="px-4 py-3">
                            <span className={`px-2 py-0.5 text-xs font-medium rounded-sm capitalize ${
                              l.status === 'approved' ? 'bg-green-100 text-green-700' :
                              l.status === 'rejected' ? 'bg-red-100 text-red-700' : 'bg-yellow-100 text-yellow-700'
                            }`}>{l.status}</span>
                          </td>
                          <td className="px-4 py-3">
                            {l.status === 'pending' && (
                              <div className="flex gap-1">
                                <button onClick={() => approveLoan(l.id)} disabled={actionLoading === l.id + 'approve'} className="p-1.5 hover:bg-green-50 rounded-sm text-green-700 disabled:opacity-50" title="Approve">
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                </button>
                                <button onClick={() => rejectLoan(l.id)} disabled={actionLoading === l.id + 'reject'} className="p-1.5 hover:bg-red-50 rounded-sm text-red-700 disabled:opacity-50" title="Reject">
                                  <XCircle className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                    {loans.length === 0 && <tr><td colSpan={8} className="px-4 py-8 text-center text-gray-400 text-sm">No loan applications</td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ===== INSURANCE ===== */}
          {tab === 'insurance' && (
            <div className="bg-white border border-gray-200 rounded-sm overflow-hidden">
              <div className="px-4 py-3 border-b border-gray-200"><h3 className="font-bold text-sm">Insurance Policies</h3></div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 border-b border-gray-200">
                    <tr className="text-left text-xs text-gray-500 uppercase tracking-wider">
                      <th className="px-4 py-3 font-medium">Policy No.</th>
                      <th className="px-4 py-3 font-medium">Customer</th>
                      <th className="px-4 py-3 font-medium">Type</th>
                      <th className="px-4 py-3 font-medium">Coverage</th>
                      <th className="px-4 py-3 font-medium">Premium</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-4 py-3 font-medium">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {policies.map((p) => {
                      const cust = customers.find(c => c.id === p.customer_id);
                      return (
                        <tr key={p.id} className="hover:bg-gray-50">
                          <td className="px-4 py-3 font-mono text-xs">{p.policy_number}</td>
                          <td className="px-4 py-3">{cust?.full_name || 'Unknown'}</td>
                          <td className="px-4 py-3 capitalize">{p.insurance_type}</td>
                          <td className="px-4 py-3 font-semibold">${Number(p.coverage_amount).toLocaleString()}</td>
                          <td className="px-4 py-3">${Number(p.premium).toLocaleString()}/yr</td>
                          <td className="px-4 py-3"><span className="px-2 py-0.5 text-xs font-medium rounded-sm bg-green-100 text-green-700 capitalize">{p.status}</span></td>
                          <td className="px-4 py-3 text-xs text-gray-500">{new Date(p.created_at).toLocaleDateString()}</td>
                        </tr>
                      );
                    })}
                    {policies.length === 0 && <tr><td colSpan={7} className="px-4 py-8 text-center text-gray-400 text-sm">No insurance policies</td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ===== FRAUD CENTER ===== */}
          {tab === 'fraud' && (
            <div className="space-y-3">
              {fraudAlerts.length === 0 ? (
                <div className="bg-white border border-gray-200 rounded-sm p-8 text-center text-sm text-gray-400">No fraud alerts. System is secure.</div>
              ) : (
                fraudAlerts.map((alert) => (
                  <div key={alert.id} className="bg-white border border-gray-200 rounded-sm p-4 flex items-start gap-4">
                    <div className={`w-10 h-10 flex items-center justify-center rounded-sm ${
                      alert.risk_level === 'high' ? 'bg-red-100' :
                      alert.risk_level === 'medium' ? 'bg-yellow-100' :
                      alert.risk_level === 'critical' ? 'bg-red-200' : 'bg-green-100'
                    }`}>
                      <AlertTriangle className={`w-5 h-5 ${
                        alert.risk_level === 'high' ? 'text-red-700' :
                        alert.risk_level === 'medium' ? 'text-yellow-700' :
                        alert.risk_level === 'critical' ? 'text-red-800' : 'text-green-700'
                      }`} />
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <p className="font-semibold text-sm capitalize">{alert.alert_type.replace(/_/g, ' ')}</p>
                        <span className={`px-2 py-0.5 text-xs font-medium rounded-sm capitalize ${
                          alert.risk_level === 'high' ? 'bg-red-100 text-red-700' :
                          alert.risk_level === 'medium' ? 'bg-yellow-100 text-yellow-700' :
                          alert.risk_level === 'critical' ? 'bg-red-200 text-red-800' : 'bg-green-100 text-green-700'
                        }`}>{alert.risk_level} risk</span>
                        <span className="px-2 py-0.5 text-xs font-medium rounded-sm bg-gray-100 text-gray-600 capitalize">{alert.status}</span>
                      </div>
                      <p className="text-sm text-gray-600">{alert.description}</p>
                      <p className="text-xs text-gray-400 mt-1">{new Date(alert.created_at).toLocaleString()}</p>
                    </div>
                    {alert.status === 'open' && (
                      <button onClick={() => resolveFraud(alert.id)} disabled={actionLoading === alert.id + 'resolve'} className="px-3 py-1.5 text-xs font-medium border border-gray-300 rounded-sm hover:bg-gray-50 disabled:opacity-50">
                        Resolve
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {/* ===== COMPLIANCE / KYC ===== */}
          {tab === 'compliance' && (
            <div className="space-y-4">
              <div className="bg-white border border-gray-200 rounded-sm p-5">
                <h3 className="font-bold text-sm mb-4 flex items-center gap-2"><ShieldCheck className="w-4 h-4 text-[#1a3a5c]" /> KYC Verification Queue</h3>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
                  <div className="text-center p-3 border border-gray-200 rounded-sm"><p className="text-2xl font-bold text-yellow-700">{pendingKyc}</p><p className="text-xs text-gray-500">Pending</p></div>
                  <div className="text-center p-3 border border-gray-200 rounded-sm"><p className="text-2xl font-bold text-green-700">{customers.filter(c => c.kyc_status === 'verified').length}</p><p className="text-xs text-gray-500">Verified</p></div>
                  <div className="text-center p-3 border border-gray-200 rounded-sm"><p className="text-2xl font-bold text-green-700">{customers.filter(c => c.status === 'active').length}</p><p className="text-xs text-gray-500">Active Accounts</p></div>
                  <div className="text-center p-3 border border-gray-200 rounded-sm"><p className="text-2xl font-bold text-red-700">{fraudAlerts.filter(a => a.status === 'open').length}</p><p className="text-xs text-gray-500">Open Alerts</p></div>
                </div>
                <div className="space-y-2">
                  {customers.filter(c => c.kyc_status === 'pending').map((c) => (
                    <div key={c.id} className="flex items-center justify-between p-3 border border-gray-200 rounded-sm">
                      <div>
                        <p className="text-sm font-medium">{c.full_name}</p>
                        <p className="text-xs text-gray-500">Account: {c.account_number} · NID: {c.nid_passport} · {c.country}</p>
                      </div>
                      <button onClick={() => verifyKyc(c.id)} disabled={actionLoading === c.id + 'kyc'} className="px-3 py-1.5 text-xs font-medium bg-green-600 text-white rounded-sm hover:bg-green-700 disabled:opacity-50">
                        Verify KYC
                      </button>
                    </div>
                  ))}
                  {pendingKyc === 0 && <p className="text-sm text-gray-400 text-center py-4">All customers verified.</p>}
                </div>
              </div>

              <div className="bg-white border border-gray-200 rounded-sm p-5">
                <h3 className="font-bold text-sm mb-3">Compliance Standards</h3>
                <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                  {['KYC', 'AML', 'GDPR', 'PCI-DSS', 'ISO 27001'].map((std) => (
                    <div key={std} className="text-center p-3 border border-gray-200 rounded-sm">
                      <ShieldCheck className="w-5 h-5 text-green-600 mx-auto mb-1" />
                      <p className="text-xs font-semibold">{std}</p>
                      <p className="text-[10px] text-green-600">Compliant</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ===== AUDIT LOGS ===== */}
          {tab === 'audit' && (
            <div className="bg-white border border-gray-200 rounded-sm overflow-hidden">
              <div className="px-4 py-3 border-b border-gray-200"><h3 className="font-bold text-sm">Audit Trail — Immutable Record</h3></div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 border-b border-gray-200">
                    <tr className="text-left text-xs text-gray-500 uppercase tracking-wider">
                      <th className="px-4 py-3 font-medium">Actor</th>
                      <th className="px-4 py-3 font-medium">Action</th>
                      <th className="px-4 py-3 font-medium">Resource</th>
                      <th className="px-4 py-3 font-medium">Details</th>
                      <th className="px-4 py-3 font-medium">Timestamp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {auditLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-gray-50">
                        <td className="px-4 py-3 text-xs font-medium">{log.actor}</td>
                        <td className="px-4 py-3 capitalize text-xs">{log.action.replace(/_/g, ' ')}</td>
                        <td className="px-4 py-3 text-xs font-mono">{log.resource || '—'}</td>
                        <td className="px-4 py-3 text-xs text-gray-600">{log.details || '—'}</td>
                        <td className="px-4 py-3 text-xs text-gray-500">{new Date(log.created_at).toLocaleString()}</td>
                      </tr>
                    ))}
                    {auditLogs.length === 0 && <tr><td colSpan={5} className="px-4 py-8 text-center text-gray-400 text-sm">No audit logs yet</td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ===== LOGIN HISTORY ===== */}
          {tab === 'logins' && (
            <div className="bg-white border border-gray-200 rounded-sm overflow-hidden">
              <div className="px-4 py-3 border-b border-gray-200"><h3 className="font-bold text-sm">Login Security Center</h3></div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 border-b border-gray-200">
                    <tr className="text-left text-xs text-gray-500 uppercase tracking-wider">
                      <th className="px-4 py-3 font-medium">Phone</th>
                      <th className="px-4 py-3 font-medium">IP</th>
                      <th className="px-4 py-3 font-medium">Browser</th>
                      <th className="px-4 py-3 font-medium">Device</th>
                      <th className="px-4 py-3 font-medium">Result</th>
                      <th className="px-4 py-3 font-medium">Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {loginLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-gray-50">
                        <td className="px-4 py-3 text-xs">{log.phone}</td>
                        <td className="px-4 py-3 text-xs font-mono">{log.ip || '—'}</td>
                        <td className="px-4 py-3 text-xs max-w-xs truncate">{log.browser || '—'}</td>
                        <td className="px-4 py-3 text-xs">{log.device || '—'}</td>
                        <td className="px-4 py-3">
                          {log.success ? <span className="px-2 py-0.5 text-xs font-medium rounded-sm bg-green-100 text-green-700">Success</span> : <span className="px-2 py-0.5 text-xs font-medium rounded-sm bg-red-100 text-red-700">Failed</span>}
                        </td>
                        <td className="px-4 py-3 text-xs text-gray-500">{new Date(log.created_at).toLocaleString()}</td>
                      </tr>
                    ))}
                    {loginLogs.length === 0 && <tr><td colSpan={6} className="px-4 py-8 text-center text-gray-400 text-sm">No login attempts recorded</td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ===== TREASURY & FX ===== */}
          {tab === 'treasury' && (
            <div className="space-y-4">
              <div className="grid md:grid-cols-2 gap-4">
                <div className="bg-white border border-gray-200 rounded-sm p-5">
                  <h3 className="font-bold text-sm mb-4 flex items-center gap-2"><Globe className="w-4 h-4 text-[#1a3a5c]" /> Foreign Exchange Rates</h3>
                  <div className="space-y-2">
                    {[
                      { pair: 'USD / EUR', rate: '0.9234', change: '+0.12%' },
                      { pair: 'USD / GBP', rate: '0.7891', change: '-0.05%' },
                      { pair: 'USD / JPY', rate: '149.82', change: '+0.34%' },
                      { pair: 'USD / AED', rate: '3.6725', change: '0.00%' },
                      { pair: 'USD / SGD', rate: '1.3421', change: '-0.08%' },
                      { pair: 'USD / CAD', rate: '1.3645', change: '+0.21%' },
                      { pair: 'USD / AUD', rate: '1.5234', change: '-0.15%' },
                      { pair: 'USD / BDT', rate: '117.45', change: '+0.02%' },
                      { pair: 'USD / INR', rate: '83.21', change: '+0.09%' },
                    ].map((r) => (
                      <div key={r.pair} className="flex justify-between items-center text-sm py-2 border-b border-gray-100 last:border-0">
                        <span className="font-medium">{r.pair}</span>
                        <div className="text-right">
                          <span className="font-semibold">{r.rate}</span>
                          <span className={`ml-2 text-xs ${r.change.startsWith('+') ? 'text-green-700' : r.change.startsWith('-') ? 'text-red-700' : 'text-gray-500'}`}>{r.change}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-white border border-gray-200 rounded-sm p-5">
                  <h3 className="font-bold text-sm mb-4 flex items-center gap-2"><Wallet className="w-4 h-4 text-[#1a3a5c]" /> Treasury Overview</h3>
                  <div className="space-y-3">
                    <div className="p-3 border border-gray-200 rounded-sm">
                      <p className="text-xs text-gray-500">Total Bank Assets</p>
                      <p className="text-2xl font-bold">${totalBalance.toLocaleString('en-US', { minimumFractionDigits: 2 })}</p>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="p-3 border border-gray-200 rounded-sm">
                        <p className="text-xs text-gray-500">Total Deposits</p>
                        <p className="text-lg font-bold text-green-700">${totalDeposits.toLocaleString('en-US', { minimumFractionDigits: 0 })}</p>
                      </div>
                      <div className="p-3 border border-gray-200 rounded-sm">
                        <p className="text-xs text-gray-500">Total Withdrawals</p>
                        <p className="text-lg font-bold text-red-700">${totalWithdrawals.toLocaleString('en-US', { minimumFractionDigits: 0 })}</p>
                      </div>
                    </div>
                    <div className="p-3 border border-gray-200 rounded-sm">
                      <p className="text-xs text-gray-500">Reserve Ratio</p>
                      <p className="text-lg font-bold">12.5%</p>
                    </div>
                    <div className="p-3 border border-gray-200 rounded-sm">
                      <p className="text-xs text-gray-500">Interbank Transfers Today</p>
                      <p className="text-lg font-bold">{transactions.filter(t => t.type === 'transfer').length}</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ===== REPORTS ===== */}
          {tab === 'reports' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {[
                  { label: 'Daily Report', icon: FileBarChart, desc: 'Today\'s banking summary' },
                  { label: 'Weekly Report', icon: FileBarChart, desc: '7-day activity overview' },
                  { label: 'Monthly Report', icon: FileBarChart, desc: 'Full month financial report' },
                  { label: 'Fraud Report', icon: AlertTriangle, desc: 'All fraud incidents' },
                  { label: 'Country Report', icon: Globe, desc: 'Geographic distribution' },
                  { label: 'Currency Report', icon: Wallet, desc: 'Multi-currency breakdown' },
                  { label: 'Insurance Report', icon: Shield, desc: 'Policy & claims summary' },
                  { label: 'Executive Report', icon: BarChart3, desc: 'Board-level summary' },
                ].map((r, i) => (
                  <button key={i} className="bg-white border border-gray-200 rounded-sm p-5 text-left hover:shadow-md transition-shadow">
                    <r.icon className="w-6 h-6 text-[#1a3a5c] mb-3" />
                    <p className="font-semibold text-sm">{r.label}</p>
                    <p className="text-xs text-gray-500 mt-1">{r.desc}</p>
                    <p className="text-xs text-[#1a3a5c] font-medium mt-2 flex items-center gap-1">Generate <ChevronRight className="w-3 h-3" /></p>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* ===== NOTIFICATIONS ===== */}
          {tab === 'notifications' && (
            <div className="space-y-4 max-w-2xl">
              <div className="bg-white border border-gray-200 rounded-sm p-6">
                <h3 className="font-bold text-sm mb-4 flex items-center gap-2"><Bell className="w-4 h-4 text-[#1a3a5c]" /> Send Notification</h3>
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-semibold mb-1.5">Recipient</label>
                    <select value={notifTarget} onChange={(e) => setNotifTarget(e.target.value)} className="w-full px-3 py-2.5 border border-gray-300 rounded-sm text-sm bg-white focus:outline-none focus:border-[#1a3a5c]">
                      <option value="all">All Customers</option>
                      <option value="specific">Specific Customer (by phone)</option>
                    </select>
                  </div>
                  {notifTarget === 'specific' && (
                    <div>
                      <label className="block text-sm font-semibold mb-1.5">Customer Phone Number</label>
                      <input type="tel" value={notifPhone} onChange={(e) => setNotifPhone(e.target.value.replace(/[^0-9]/g, ''))} placeholder="Enter phone number" className="w-full px-3 py-2.5 border border-gray-300 rounded-sm text-sm focus:outline-none focus:border-[#1a3a5c]" />
                    </div>
                  )}
                  <div>
                    <label className="block text-sm font-semibold mb-1.5">Priority</label>
                    <select value={notifPriority} onChange={(e) => setNotifPriority(e.target.value)} className="w-full px-3 py-2.5 border border-gray-300 rounded-sm text-sm bg-white focus:outline-none focus:border-[#1a3a5c]">
                      <option value="normal">Normal</option>
                      <option value="urgent">Urgent</option>
                      <option value="emergency">Emergency</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-semibold mb-1.5">Title</label>
                    <input type="text" value={notifTitle} onChange={(e) => setNotifTitle(e.target.value)} placeholder="Notification title" className="w-full px-3 py-2.5 border border-gray-300 rounded-sm text-sm focus:outline-none focus:border-[#1a3a5c]" />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold mb-1.5">Message</label>
                    <textarea rows={4} value={notifMessage} onChange={(e) => setNotifMessage(e.target.value)} placeholder="Type your notification message..." className="w-full px-3 py-2.5 border border-gray-300 rounded-sm text-sm focus:outline-none focus:border-[#1a3a5c]" />
                  </div>
                  <button onClick={sendNotification} disabled={actionLoading === 'send-notif'} className="px-6 py-2.5 bg-[#0a1628] text-white text-sm font-semibold rounded-sm hover:bg-[#1a3a5c] disabled:opacity-50 flex items-center gap-2">
                    <Send className="w-4 h-4" />
                    {actionLoading === 'send-notif' ? 'Sending...' : 'Send Notification'}
                  </button>
                </div>
              </div>
              <div className="bg-white border border-gray-200 rounded-sm p-6">
                <h3 className="font-bold text-sm mb-4">Recent Notifications</h3>
                <div className="space-y-2">
                  {securityEvents.filter(e => e.event_type === 'admin_message').length === 0 ? (
                    <p className="text-sm text-gray-400">No notifications sent yet.</p>
                  ) : (
                    auditLogs.filter(l => l.action === 'admin_message').slice(0, 10).map((l) => (
                      <div key={l.id} className="border border-gray-200 rounded-sm p-3 text-sm">
                        <div className="flex justify-between items-start mb-1">
                          <span className="font-medium">{l.details?.split(':')[0]}</span>
                          <span className="text-xs text-gray-400">{new Date(l.created_at).toLocaleString()}</span>
                        </div>
                        <p className="text-xs text-gray-500">Target: {l.resource}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ===== SECURITY MONITORING ===== */}
          {tab === 'security' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="bg-white border border-gray-200 rounded-sm p-4">
                  <div className="flex items-center gap-2 mb-2"><Activity className="w-4 h-4 text-green-600" /><p className="text-xs text-gray-500 uppercase">Live Events</p></div>
                  <p className="text-2xl font-bold">{securityEvents.length}</p>
                </div>
                <div className="bg-white border border-gray-200 rounded-sm p-4">
                  <div className="flex items-center gap-2 mb-2"><ShieldAlert className="w-4 h-4 text-red-600" /><p className="text-xs text-gray-500 uppercase">VPN Blocked</p></div>
                  <p className="text-2xl font-bold text-red-600">{securityEvents.filter(e => e.is_vpn).length}</p>
                </div>
                <div className="bg-white border border-gray-200 rounded-sm p-4">
                  <div className="flex items-center gap-2 mb-2"><Lock className="w-4 h-4 text-yellow-600" /><p className="text-xs text-gray-500 uppercase">Failed Logins</p></div>
                  <p className="text-2xl font-bold text-yellow-600">{loginLogs.filter(l => !l.success).length}</p>
                </div>
                <div className="bg-white border border-gray-200 rounded-sm p-4">
                  <div className="flex items-center gap-2 mb-2"><Settings className="w-4 h-4 text-[#1a3a5c]" /><p className="text-xs text-gray-500 uppercase">Maintenance</p></div>
                  <p className="text-2xl font-bold">{maintenanceMode ? 'ON' : 'OFF'}</p>
                </div>
              </div>

              <div className="bg-white border border-gray-200 rounded-sm p-4">
                <h3 className="font-bold text-sm mb-3">Admin Device & Network Info</h3>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                  <div><p className="text-xs text-gray-400 uppercase">IP</p><p className="font-medium">{adminDeviceInfo?.ip || '—'}</p></div>
                  <div><p className="text-xs text-gray-400 uppercase">Network</p><p className="font-medium">{adminDeviceInfo?.networkType || '—'}</p></div>
                  <div><p className="text-xs text-gray-400 uppercase">Device</p><p className="font-medium">{adminDeviceInfo ? `${adminDeviceInfo.deviceType} — ${adminDeviceInfo.os}` : '—'}</p></div>
                  <div><p className="text-xs text-gray-400 uppercase">Browser</p><p className="font-medium">{adminDeviceInfo?.browser || '—'}</p></div>
                </div>
              </div>

              <div className="bg-white border border-gray-200 rounded-sm overflow-hidden">
                <div className="px-4 py-3 border-b border-gray-200 flex items-center justify-between">
                  <h3 className="font-bold text-sm">Live Security Events</h3>
                  <button onClick={loadData} className="text-xs text-[#1a3a5c] font-medium flex items-center gap-1"><RefreshCw className="w-3 h-3" /> Refresh</button>
                </div>
                {securityEvents.length === 0 ? (
                  <div className="p-8 text-center text-sm text-gray-400">No security events recorded yet.</div>
                ) : (
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50 border-b border-gray-200">
                      <tr className="text-left text-xs text-gray-500 uppercase tracking-wider">
                        <th className="px-4 py-3 font-medium">Event</th>
                        <th className="px-4 py-3 font-medium">Phone</th>
                        <th className="px-4 py-3 font-medium">IP</th>
                        <th className="px-4 py-3 font-medium">Device</th>
                        <th className="px-4 py-3 font-medium">Location</th>
                        <th className="px-4 py-3 font-medium">VPN</th>
                        <th className="px-4 py-3 font-medium">Time</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {securityEvents.slice(0, 50).map((e) => (
                        <tr key={e.id} className="hover:bg-gray-50">
                          <td className="px-4 py-3 capitalize">{e.event_type}</td>
                          <td className="px-4 py-3 text-xs">{e.phone || '—'}</td>
                          <td className="px-4 py-3 text-xs font-mono">{e.ip || '—'}</td>
                          <td className="px-4 py-3 text-xs">{e.device || '—'}</td>
                          <td className="px-4 py-3 text-xs">{e.location || '—'}</td>
                          <td className="px-4 py-3">{e.is_vpn ? <span className="px-1.5 py-0.5 text-xs bg-red-100 text-red-700 rounded-sm">Yes</span> : <span className="text-xs text-gray-400">No</span>}</td>
                          <td className="px-4 py-3 text-xs text-gray-500">{new Date(e.created_at).toLocaleString()}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}

          {/* ===== SETTINGS ===== */}
          {tab === 'settings' && (
            <div className="space-y-4">
              {/* Maintenance Mode Control */}
              <div className={`border rounded-sm p-5 ${maintenanceMode ? 'bg-yellow-50 border-yellow-300' : 'bg-white border-gray-200'}`}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className={`w-10 h-10 rounded-sm flex items-center justify-center ${maintenanceMode ? 'bg-yellow-200' : 'bg-gray-100'}`}>
                      <Settings className={`w-5 h-5 ${maintenanceMode ? 'text-yellow-700' : 'text-gray-500'}`} />
                    </div>
                    <div>
                      <h3 className="font-bold text-sm">Maintenance Mode</h3>
                      <p className="text-xs text-gray-500">{maintenanceMode ? 'Currently ACTIVE — all customer actions are frozen' : 'Currently disabled — system is fully operational'}</p>
                    </div>
                  </div>
                  <button
                    onClick={() => setShowMaintenanceModal(true)}
                    className={`px-5 py-2.5 text-sm font-semibold rounded-sm ${
                      maintenanceMode ? 'bg-green-600 text-white hover:bg-green-700' : 'bg-yellow-500 text-white hover:bg-yellow-600'
                    }`}
                  >
                    {maintenanceMode ? 'Disable Maintenance' : 'Activate Maintenance'}
                  </button>
                </div>
                <div className="mt-4 pt-4 border-t border-gray-200 text-xs text-gray-500 space-y-1">
                  <p>When enabled, customers cannot log in, register, transfer, deposit, or withdraw.</p>
                  <p>Admin access (01983663679 / 9999) remains fully operational at all times.</p>
                  <p>Maintenance requires a 4-digit confirmation code: <strong>9999</strong></p>
                </div>
              </div>

              {/* Other System Settings */}
              <div className="bg-white border border-gray-200 rounded-sm p-5">
                <h3 className="font-bold text-sm mb-4 flex items-center gap-2"><Settings className="w-4 h-4 text-[#1a3a5c]" /> System Configuration</h3>
                <div className="space-y-3">
                  {[
                    { label: 'New Registrations', desc: 'Allow new account creation', on: true },
                    { label: 'International Transfers', desc: 'Allow cross-border transfers', on: true },
                    { label: 'Auto-Fraud Detection', desc: 'AI-powered monitoring', on: true },
                    { label: 'SWIFT Network', desc: 'Connected to SWIFT messaging', on: true },
                  ].map((s, i) => (
                    <div key={i} className="flex items-center justify-between p-3 border border-gray-200 rounded-sm">
                      <div>
                        <p className="text-sm font-medium">{s.label}</p>
                        <p className="text-xs text-gray-500">{s.desc}</p>
                      </div>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input type="checkbox" defaultChecked={s.on} className="sr-only peer" />
                        <div className="w-10 h-5 bg-gray-200 rounded-full peer peer-checked:bg-[#0a1628] after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:after:translate-x-5" />
                      </label>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Customer Profile Modal */}
      {showCustomerModal && selectedCustomer && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={() => setShowCustomerModal(false)}>
          <div className="bg-white rounded-sm max-w-2xl w-full max-h-[80vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
              <h3 className="font-bold">Customer Profile — {selectedCustomer.full_name}</h3>
              <button onClick={() => setShowCustomerModal(false)} className="p-1 hover:bg-gray-100 rounded-sm"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-6">
              <div className="grid grid-cols-2 gap-x-6 gap-y-3">
                {[
                  ['Account Number', selectedCustomer.account_number],
                  ['Phone', selectedCustomer.phone],
                  ['Email', selectedCustomer.email],
                  ['Country', selectedCustomer.country],
                  ['National ID', selectedCustomer.nid_passport],
                  ['Date of Birth', selectedCustomer.dob || '—'],
                  ['Address', selectedCustomer.address || '—'],
                  ['City', selectedCustomer.city || '—'],
                  ['Postal Code', selectedCustomer.postal_code || '—'],
                  ['Occupation', selectedCustomer.occupation || '—'],
                  ['Balance', `${selectedCustomer.currency} ${Number(selectedCustomer.balance).toLocaleString('en-US', { minimumFractionDigits: 2 })}`],
                  ['Currency', selectedCustomer.currency],
                  ['Status', selectedCustomer.status],
                  ['KYC Status', selectedCustomer.kyc_status],
                  ['Admin', selectedCustomer.is_admin ? 'Yes' : 'No'],
                  ['Member Since', new Date(selectedCustomer.created_at).toLocaleDateString()],
                  ['Last Login', selectedCustomer.last_login_at ? new Date(selectedCustomer.last_login_at).toLocaleString() : 'Never'],
                ].map(([label, value]) => (
                  <div key={label} className="border-b border-gray-100 pb-2">
                    <p className="text-xs text-gray-500 uppercase tracking-wider">{label}</p>
                    <p className="text-sm font-medium mt-0.5 capitalize">{String(value)}</p>
                  </div>
                ))}
              </div>
              <div className="mt-4 flex gap-2">
                <button onClick={() => { setShowCustomerModal(false); setShowResetModal(selectedCustomer); }} className="px-4 py-2 text-xs font-medium border border-gray-300 rounded-sm hover:bg-gray-50 flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5" /> Reset Passcode
                </button>
                {selectedCustomer.kyc_status === 'pending' && (
                  <button onClick={() => { verifyKyc(selectedCustomer.id); setShowCustomerModal(false); }} className="px-4 py-2 text-xs font-medium border border-green-300 text-green-700 rounded-sm hover:bg-green-50 flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5" /> Verify KYC
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Reset Passcode Modal */}
      {showResetModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={() => setShowResetModal(null)}>
          <div className="bg-white rounded-sm max-w-md w-full" onClick={(e) => e.stopPropagation()}>
            <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
              <h3 className="font-bold text-sm">Reset Passcode — {showResetModal.full_name}</h3>
              <button onClick={() => setShowResetModal(null)} className="p-1 hover:bg-gray-100 rounded-sm"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-6">
              <label className="block text-sm font-semibold mb-1.5">New Passcode</label>
              <input
                type="password"
                value={resetPasscode}
                onChange={(e) => setResetPasscode(e.target.value.slice(0, 20))}
                placeholder="Create a passcode"
                maxLength={20}
                className="w-full px-3 py-2.5 border border-gray-300 rounded-sm text-sm focus:outline-none focus:border-[#1a3a5c]"
              />
              <p className="text-xs text-gray-400 mt-2">The customer will use this passcode to sign in. Please communicate it securely.</p>
              <button
                onClick={doResetPasscode}
                disabled={actionLoading === showResetModal.id + 'reset'}
                className="w-full mt-4 py-2.5 bg-[#0a1628] text-white text-sm font-semibold rounded-sm hover:bg-[#1a3a5c] disabled:opacity-50"
              >
                {actionLoading ? 'Resetting...' : 'Reset Passcode'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ============ CREATE ACCOUNT FORM ============
function CreateAccountForm({ adminActor, onSuccess, onError }: {
  adminActor: string; onSuccess: (msg: string) => void; onError: (msg: string) => void;
}) {
  const [form, setForm] = useState({
    phone: '', passcode: '', email: '', full_name: '', country: '',
    nid_passport: '', dob: '', address: '', postal_code: '', city: '', occupation: '',
  });
  const [loading, setLoading] = useState(false);
  const { state: secState, verify, reset, steps: secSteps } = useSecurityVerification();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    await verify();
    try {
      const { data, error } = await supabase.rpc('admin_create_account', {
        p_phone: form.phone, p_passcode: form.passcode, p_email: form.email,
        p_full_name: form.full_name, p_country: form.country, p_nid_passport: form.nid_passport,
        p_dob: form.dob || null, p_address: form.address, p_postal_code: form.postal_code,
        p_city: form.city, p_occupation: form.occupation, p_admin_actor: adminActor,
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      onSuccess(`Account created for ${data.customer_name}. Account No: ${data.account_number}`);
      setForm({ phone: '', passcode: '', email: '', full_name: '', country: '', nid_passport: '', dob: '', address: '', postal_code: '', city: '', occupation: '' });
    } catch (err: any) {
      onError(err.message || 'Failed to create account');
    } finally {
      setLoading(false);
      reset();
    }
  };

  return (
    <div className="bg-white border border-gray-200 rounded-sm p-6 max-w-2xl">
      <SecurityOverlay active={secState.active} step={secState.step} steps={secSteps} />
      <h3 className="font-bold text-sm mb-4 flex items-center gap-2"><UserPlus className="w-4 h-4 text-[#1a3a5c]" /> Create New Customer Account</h3>
      <form onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-semibold mb-1.5">Full Name</label>
            <input type="text" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} className="w-full px-3 py-2.5 border border-gray-300 rounded-sm text-sm focus:outline-none focus:border-[#1a3a5c]" />
          </div>
          <div>
            <label className="block text-sm font-semibold mb-1.5">Phone Number</label>
            <input type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value.replace(/[^0-9]/g, '') })} className="w-full px-3 py-2.5 border border-gray-300 rounded-sm text-sm focus:outline-none focus:border-[#1a3a5c]" />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-semibold mb-1.5">Email</label>
            <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full px-3 py-2.5 border border-gray-300 rounded-sm text-sm focus:outline-none focus:border-[#1a3a5c]" />
          </div>
          <div>
            <label className="block text-sm font-semibold mb-1.5">Country</label>
            <select value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })} className="w-full px-3 py-2.5 border border-gray-300 rounded-sm text-sm bg-white focus:outline-none focus:border-[#1a3a5c]">
              <option value="">Select country</option>
              {COUNTRIES.map((c) => <option key={c.code} value={c.name}>{c.name}</option>)}
            </select>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-semibold mb-1.5">National ID / Passport</label>
            <input type="text" value={form.nid_passport} onChange={(e) => setForm({ ...form, nid_passport: e.target.value })} className="w-full px-3 py-2.5 border border-gray-300 rounded-sm text-sm focus:outline-none focus:border-[#1a3a5c]" />
          </div>
          <div>
            <label className="block text-sm font-semibold mb-1.5">Date of Birth</label>
            <input type="date" value={form.dob} onChange={(e) => setForm({ ...form, dob: e.target.value })} className="w-full px-3 py-2.5 border border-gray-300 rounded-sm text-sm focus:outline-none focus:border-[#1a3a5c]" />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-semibold mb-1.5">Address</label>
            <input type="text" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="w-full px-3 py-2.5 border border-gray-300 rounded-sm text-sm focus:outline-none focus:border-[#1a3a5c]" />
          </div>
          <div>
            <label className="block text-sm font-semibold mb-1.5">City</label>
            <input type="text" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} className="w-full px-3 py-2.5 border border-gray-300 rounded-sm text-sm focus:outline-none focus:border-[#1a3a5c]" />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-semibold mb-1.5">Postal Code</label>
            <input type="text" value={form.postal_code} onChange={(e) => setForm({ ...form, postal_code: e.target.value })} className="w-full px-3 py-2.5 border border-gray-300 rounded-sm text-sm focus:outline-none focus:border-[#1a3a5c]" />
          </div>
          <div>
            <label className="block text-sm font-semibold mb-1.5">Occupation</label>
            <input type="text" value={form.occupation} onChange={(e) => setForm({ ...form, occupation: e.target.value })} className="w-full px-3 py-2.5 border border-gray-300 rounded-sm text-sm focus:outline-none focus:border-[#1a3a5c]" />
          </div>
        </div>
        <div>
          <label className="block text-sm font-semibold mb-1.5">Passcode</label>
          <input type="password" value={form.passcode} onChange={(e) => setForm({ ...form, passcode: e.target.value.slice(0, 20) })} placeholder="Create a passcode (4-20 characters)" maxLength={20} className="w-full px-3 py-2.5 border border-gray-300 rounded-sm text-sm focus:outline-none focus:border-[#1a3a5c]" />
        </div>
        <button type="submit" disabled={loading} className="w-full py-3 bg-[#0a1628] text-white font-semibold rounded-sm hover:bg-[#1a3a5c] disabled:opacity-50 text-sm">
          {loading ? 'Security Verification...' : 'Create Account'}
        </button>
      </form>
    </div>
  );
}

// ============ ADD MONEY FORM ============
function AddMoneyForm({ adminActor, onSuccess, onError }: {
  adminActor: string; onSuccess: (msg: string) => void; onError: (msg: string) => void;
}) {
  const [identifier, setIdentifier] = useState('');
  const [identifierType, setIdentifierType] = useState<'account' | 'phone'>('account');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState('USD');
  const [reason, setReason] = useState('Manual adjustment');
  const [loading, setLoading] = useState(false);
  const reasons = ['Manual adjustment', 'Promotional bonus', 'Refund', 'Correction', 'Salary credit', 'Interest payment'];
  const { state: secState, verify, reset, steps: secSteps } = useSecurityVerification();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    await verify();
    try {
      const { data, error } = await supabase.rpc('admin_add_money', {
        p_identifier: identifier, p_identifier_type: identifierType,
        p_amount: parseFloat(amount), p_currency: currency, p_reason: reason, p_admin_actor: adminActor,
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      onSuccess(`Added ${currency} ${parseFloat(amount).toLocaleString()} to ${data.customer_name} (Account: ${data.account_number}). New balance: ${currency} ${Number(data.new_balance).toLocaleString('en-US', { minimumFractionDigits: 2 })}`);
      setIdentifier(''); setAmount('');
    } catch (err: any) {
      onError(err.message || 'Failed to add money');
    } finally {
      setLoading(false);
      reset();
    }
  };

  return (
    <div className="bg-white border border-gray-200 rounded-sm p-6 max-w-xl">
      <SecurityOverlay active={secState.active} step={secState.step} steps={secSteps} />
      <h3 className="font-bold text-sm mb-4 flex items-center gap-2"><Plus className="w-4 h-4 text-[#1a3a5c]" /> Add Money to Account</h3>
      <div className="flex gap-2 mb-4">
        <button onClick={() => setIdentifierType('account')} className={`flex-1 py-2.5 text-sm font-medium border rounded-sm ${identifierType === 'account' ? 'bg-[#0a1628] text-white border-[#0a1628]' : 'border-gray-300 text-gray-600'}`}>By Account Number</button>
        <button onClick={() => setIdentifierType('phone')} className={`flex-1 py-2.5 text-sm font-medium border rounded-sm ${identifierType === 'phone' ? 'bg-[#0a1628] text-white border-[#0a1628]' : 'border-gray-300 text-gray-600'}`}>By Phone Number</button>
      </div>
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className="block text-sm font-semibold mb-1.5">{identifierType === 'account' ? 'Account Number' : 'Phone Number'}</label>
          <input type="text" value={identifier} onChange={(e) => setIdentifier(e.target.value.replace(/[^0-9]/g, ''))} placeholder={identifierType === 'account' ? '10-digit account number' : 'Phone number'} className="w-full px-3 py-2.5 border border-gray-300 rounded-sm text-sm focus:outline-none focus:border-[#1a3a5c]" />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-semibold mb-1.5">Amount</label>
            <input type="number" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" className="w-full px-3 py-2.5 border border-gray-300 rounded-sm text-sm focus:outline-none focus:border-[#1a3a5c]" />
          </div>
          <div>
            <label className="block text-sm font-semibold mb-1.5">Currency</label>
            <select value={currency} onChange={(e) => setCurrency(e.target.value)} className="w-full px-3 py-2.5 border border-gray-300 rounded-sm text-sm bg-white focus:outline-none focus:border-[#1a3a5c]">
              {['USD', 'EUR', 'GBP', 'JPY', 'AED', 'SGD', 'CAD', 'AUD', 'BDT', 'INR'].map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
        </div>
        <div>
          <label className="block text-sm font-semibold mb-1.5">Reason</label>
          <select value={reason} onChange={(e) => setReason(e.target.value)} className="w-full px-3 py-2.5 border border-gray-300 rounded-sm text-sm bg-white focus:outline-none focus:border-[#1a3a5c]">
            {reasons.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </div>
        <button type="submit" disabled={loading} className="w-full py-3 bg-[#0a1628] text-white font-semibold rounded-sm hover:bg-[#1a3a5c] disabled:opacity-50 text-sm">
          {loading ? 'Security Verification...' : 'Add Money'}
        </button>
      </form>
    </div>
  );
}

// ============ ADMIN DEPOSIT FORM ============
function AdminDepositForm({ adminActor, onSuccess, onError }: {
  adminActor: string; onSuccess: (msg: string) => void; onError: (msg: string) => void;
}) {
  const [identifier, setIdentifier] = useState('');
  const [identifierType, setIdentifierType] = useState<'account' | 'phone'>('account');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('Cash');
  const [loading, setLoading] = useState(false);
  const methods = ['Cash', 'Bank Transfer', 'Card', 'SWIFT', 'Mobile Banking', 'Cheque'];
  const { state: secState, verify, reset, steps: secSteps } = useSecurityVerification();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    await verify();
    try {
      const { data, error } = await supabase.rpc('admin_add_money', {
        p_identifier: identifier, p_identifier_type: identifierType,
        p_amount: parseFloat(amount), p_currency: null, p_reason: 'Deposit via ' + method, p_admin_actor: adminActor,
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      onSuccess(`Deposit of ${parseFloat(amount).toLocaleString()} processed for ${data.customer_name}. New balance: ${Number(data.new_balance).toLocaleString('en-US', { minimumFractionDigits: 2 })}`);
      setIdentifier(''); setAmount('');
    } catch (err: any) {
      onError(err.message || 'Failed to process deposit');
    } finally {
      setLoading(false);
      reset();
    }
  };

  return (
    <div className="bg-white border border-gray-200 rounded-sm p-6 max-w-xl">
      <SecurityOverlay active={secState.active} step={secState.step} steps={secSteps} />
      <h3 className="font-bold text-sm mb-4 flex items-center gap-2"><ArrowDownLeft className="w-4 h-4 text-green-700" /> Process Deposit</h3>
      <div className="flex gap-2 mb-4">
        <button onClick={() => setIdentifierType('account')} className={`flex-1 py-2.5 text-sm font-medium border rounded-sm ${identifierType === 'account' ? 'bg-[#0a1628] text-white border-[#0a1628]' : 'border-gray-300 text-gray-600'}`}>By Account Number</button>
        <button onClick={() => setIdentifierType('phone')} className={`flex-1 py-2.5 text-sm font-medium border rounded-sm ${identifierType === 'phone' ? 'bg-[#0a1628] text-white border-[#0a1628]' : 'border-gray-300 text-gray-600'}`}>By Phone Number</button>
      </div>
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className="block text-sm font-semibold mb-1.5">{identifierType === 'account' ? 'Account Number' : 'Phone Number'}</label>
          <input type="text" value={identifier} onChange={(e) => setIdentifier(e.target.value.replace(/[^0-9]/g, ''))} placeholder={identifierType === 'account' ? '10-digit account number' : 'Phone number'} className="w-full px-3 py-2.5 border border-gray-300 rounded-sm text-sm focus:outline-none focus:border-[#1a3a5c]" />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-semibold mb-1.5">Amount</label>
            <input type="number" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" className="w-full px-3 py-2.5 border border-gray-300 rounded-sm text-sm focus:outline-none focus:border-[#1a3a5c]" />
          </div>
          <div>
            <label className="block text-sm font-semibold mb-1.5">Method</label>
            <select value={method} onChange={(e) => setMethod(e.target.value)} className="w-full px-3 py-2.5 border border-gray-300 rounded-sm text-sm bg-white focus:outline-none focus:border-[#1a3a5c]">
              {methods.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </div>
        </div>
        <button type="submit" disabled={loading} className="w-full py-3 bg-[#0a1628] text-white font-semibold rounded-sm hover:bg-[#1a3a5c] disabled:opacity-50 text-sm">
          {loading ? 'Security Verification...' : 'Process Deposit'}
        </button>
      </form>
    </div>
  );
}

// ============ ADMIN WITHDRAW FORM ============
function AdminWithdrawForm({ adminActor, onSuccess, onError }: {
  adminActor: string; onSuccess: (msg: string) => void; onError: (msg: string) => void;
}) {
  const [identifier, setIdentifier] = useState('');
  const [identifierType, setIdentifierType] = useState<'account' | 'phone'>('account');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('ATM');
  const [loading, setLoading] = useState(false);
  const methods = ['ATM', 'Bank Counter', 'Wire Transfer', 'Card Withdrawal'];
  const { state: secState, verify, reset, steps: secSteps } = useSecurityVerification();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    await verify();
    try {
      const { data, error } = await supabase.rpc('admin_withdraw_money', {
        p_identifier: identifier, p_identifier_type: identifierType,
        p_amount: parseFloat(amount), p_method: method, p_admin_actor: adminActor,
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      onSuccess(`Withdrawal of ${parseFloat(amount).toLocaleString()} processed for ${data.customer_name}. New balance: ${Number(data.new_balance).toLocaleString('en-US', { minimumFractionDigits: 2 })}`);
      setIdentifier(''); setAmount('');
    } catch (err: any) {
      onError(err.message || 'Failed to process withdrawal');
    } finally {
      setLoading(false);
      reset();
    }
  };

  return (
    <div className="bg-white border border-gray-200 rounded-sm p-6 max-w-xl">
      <SecurityOverlay active={secState.active} step={secState.step} steps={secSteps} />
      <h3 className="font-bold text-sm mb-4 flex items-center gap-2"><ArrowUpRight className="w-4 h-4 text-red-700" /> Process Withdrawal</h3>
      <div className="flex gap-2 mb-4">
        <button onClick={() => setIdentifierType('account')} className={`flex-1 py-2.5 text-sm font-medium border rounded-sm ${identifierType === 'account' ? 'bg-[#0a1628] text-white border-[#0a1628]' : 'border-gray-300 text-gray-600'}`}>By Account Number</button>
        <button onClick={() => setIdentifierType('phone')} className={`flex-1 py-2.5 text-sm font-medium border rounded-sm ${identifierType === 'phone' ? 'bg-[#0a1628] text-white border-[#0a1628]' : 'border-gray-300 text-gray-600'}`}>By Phone Number</button>
      </div>
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className="block text-sm font-semibold mb-1.5">{identifierType === 'account' ? 'Account Number' : 'Phone Number'}</label>
          <input type="text" value={identifier} onChange={(e) => setIdentifier(e.target.value.replace(/[^0-9]/g, ''))} placeholder={identifierType === 'account' ? '10-digit account number' : 'Phone number'} className="w-full px-3 py-2.5 border border-gray-300 rounded-sm text-sm focus:outline-none focus:border-[#1a3a5c]" />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-semibold mb-1.5">Amount</label>
            <input type="number" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" className="w-full px-3 py-2.5 border border-gray-300 rounded-sm text-sm focus:outline-none focus:border-[#1a3a5c]" />
          </div>
          <div>
            <label className="block text-sm font-semibold mb-1.5">Method</label>
            <select value={method} onChange={(e) => setMethod(e.target.value)} className="w-full px-3 py-2.5 border border-gray-300 rounded-sm text-sm bg-white focus:outline-none focus:border-[#1a3a5c]">
              {methods.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </div>
        </div>
        <button type="submit" disabled={loading} className="w-full py-3 bg-[#0a1628] text-white font-semibold rounded-sm hover:bg-[#1a3a5c] disabled:opacity-50 text-sm">
          {loading ? 'Security Verification...' : 'Process Withdrawal'}
        </button>
      </form>
    </div>
  );
}
