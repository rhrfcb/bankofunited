import { useSecurityVerification } from './security';
import { getDeviceInfo, checkVPN, type DeviceInfo } from './deviceInfo';
import { downloadReceipt, type ReceiptData } from './receipt';
import { supabase } from './supabase';
import { useState, useCallback } from 'react';

export interface SecureActionResult {
  success: boolean;
  message: string;
  receiptData?: ReceiptData;
}

export function useSecureAction() {
  const { state, verify, reset, steps } = useSecurityVerification();
  const [vpnBlocked, setVpnBlocked] = useState(false);
  const [vpnReason, setVpnReason] = useState('');
  const [maintenanceBlocked, setMaintenanceBlocked] = useState(false);

  const checkAccess = useCallback(async (): Promise<{ allowed: boolean; deviceInfo: DeviceInfo | null }> => {
    const [deviceInfo, vpnResult] = await Promise.all([getDeviceInfo(), checkVPN()]);

    if (vpnResult.isVPN || vpnResult.isProxy) {
      setVpnBlocked(true);
      setVpnReason(vpnResult.reason || 'VPN or Proxy connection detected');
      return { allowed: false, deviceInfo };
    }

    try {
      const { data } = await supabase
        .from('system_settings')
        .select('value')
        .eq('key', 'maintenance_mode')
        .single();
      if (data?.value === 'true') {
        setMaintenanceBlocked(true);
        return { allowed: false, deviceInfo };
      }
    } catch { /* table might not exist yet */ }

    return { allowed: true, deviceInfo };
  }, []);

  const executeSecure = useCallback(async (
    actionName: string,
    action: () => Promise<{ success: boolean; message: string; receipt?: Partial<ReceiptData> }>,
    customerInfo: { name: string; accountNumber: string | number; amount?: string; balance?: string }
  ): Promise<SecureActionResult> => {
    const { allowed, deviceInfo } = await checkAccess();
    if (!allowed) {
      return { success: false, message: vpnBlocked ? `VPN/Proxy not allowed: ${vpnReason}` : 'System under maintenance. Please try again later.' };
    }

    await verify();

    const result = await action();
    if (!result.success) {
      reset();
      return { success: false, message: result.message };
    }

    const receiptData: ReceiptData = {
      receiptId: `RCP-${Date.now()}`,
      transactionId: result.receipt?.transactionId || `TXN-${Date.now()}`,
      date: new Date().toLocaleString(),
      customerName: customerInfo.name,
      accountNumber: customerInfo.accountNumber,
      transactionType: actionName,
      amount: customerInfo.amount || result.receipt?.amount || '—',
      balance: customerInfo.balance || result.receipt?.balance || '—',
      deviceInfo,
      securityStatus: 'Verified — 5-Step Security Process Complete',
    };

    try {
      await supabase.from('security_events').insert({
        event_type: actionName,
        ip: deviceInfo?.ip,
        device: deviceInfo ? `${deviceInfo.deviceType} — ${deviceInfo.os}` : null,
        browser: deviceInfo?.browser,
        network_type: deviceInfo?.networkType,
        location: deviceInfo ? `${deviceInfo.city}, ${deviceInfo.country}` : null,
        status: 'success',
      });
    } catch { /* non-critical */ }

    return { success: true, message: result.message, receiptData };
  }, [verify, reset, checkAccess, vpnBlocked, vpnReason]);

  const offerReceipt = useCallback((receiptData: ReceiptData) => {
    downloadReceipt(receiptData);
  }, []);

  return {
    securityState: state,
    securitySteps: steps,
    executeSecure,
    offerReceipt,
    vpnBlocked,
    vpnReason,
    maintenanceBlocked,
    resetSecurity: reset,
  };
}
