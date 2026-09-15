import type { DeviceInfo } from './deviceInfo';

export interface ReceiptData {
  receiptId: string;
  transactionId: string;
  date: string;
  customerName: string;
  accountNumber: string | number;
  transactionType: string;
  amount: string;
  balance: string;
  deviceInfo: DeviceInfo | null;
  securityStatus: string;
}

function escapeXml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function generateReceiptPDF(data: ReceiptData): Blob {
  const lines: { label: string; value: string }[] = [
    { label: 'Receipt ID', value: data.receiptId },
    { label: 'Transaction ID', value: data.transactionId },
    { label: 'Date & Time', value: data.date },
    { label: 'Customer Name', value: data.customerName },
    { label: 'Account Number', value: String(data.accountNumber) },
    { label: 'Transaction Type', value: data.transactionType },
    { label: 'Amount', value: data.amount },
    { label: 'Current Balance', value: data.balance },
  ];

  if (data.deviceInfo) {
    lines.push(
      { label: 'IP Address', value: data.deviceInfo.ip },
      { label: 'Network', value: data.deviceInfo.networkType },
      { label: 'Device', value: `${data.deviceInfo.deviceType} — ${data.deviceInfo.os}` },
      { label: 'Browser', value: data.deviceInfo.browser },
      { label: 'Location', value: `${data.deviceInfo.city}, ${data.deviceInfo.country}` },
    );
  }

  lines.push({ label: 'Security Verification', value: data.securityStatus });

  const rowsXml = lines.map((r) => `
    <tr>
      <td class="label">${escapeXml(r.label)}</td>
      <td class="value">${escapeXml(r.value)}</td>
    </tr>`).join('');

  const html = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8"/>
<style>
  body { font-family: 'Helvetica', sans-serif; margin: 0; padding: 40px; color: #0a1628; }
  .header { text-align: center; border-bottom: 3px solid #0a1628; padding-bottom: 20px; margin-bottom: 30px; }
  .header h1 { font-size: 24px; margin: 0; letter-spacing: 1px; }
  .header p { font-size: 11px; color: #666; margin: 4px 0 0; }
  .title { font-size: 16px; font-weight: bold; margin-bottom: 20px; color: #1a3a5c; }
  table { width: 100%; border-collapse: collapse; }
  td { padding: 8px 12px; border-bottom: 1px solid #e5e5e5; font-size: 12px; }
  td.label { color: #666; width: 40%; }
  td.value { font-weight: 600; }
  .stamp { margin-top: 30px; text-align: center; }
  .stamp-box { display: inline-block; border: 2px solid #1a3a5c; padding: 8px 24px; transform: rotate(-5deg); }
  .stamp-box span { font-size: 14px; font-weight: bold; color: #1a3a5c; letter-spacing: 2px; }
  .footer { margin-top: 40px; text-align: center; font-size: 10px; color: #999; border-top: 1px solid #eee; padding-top: 15px; }
</style>
</head>
<body>
  <div class="header">
    <h1>BANK OF UNITED</h1>
    <p>Global Banking &amp; Financial Services</p>
  </div>
  <div class="title">Transaction Receipt</div>
  <table>${rowsXml}
  </table>
  <div class="stamp">
    <div class="stamp-box"><span>VERIFIED</span></div>
  </div>
  <div class="footer">
    This receipt was electronically generated and is a valid confirmation of your transaction.<br/>
    Bank of United — Secure Banking Since 1850
  </div>
</body>
</html>`;

  const fullHtml = `<!DOCTYPE html><html><head><meta charset="UTF-8"></head><body>${html}</body></html>`;
  return new Blob([fullHtml], { type: 'text/html' });
}

export function downloadReceipt(data: ReceiptData) {
  const blob = generateReceiptPDF(data);
  const url = URL.createObjectURL(blob);
  const w = window.open(url, '_blank');
  if (w) {
    w.onload = () => {
      setTimeout(() => {
        w.print();
      }, 500);
    };
  }
}
