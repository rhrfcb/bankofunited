export interface DeviceInfo {
  ip: string;
  city: string;
  country: string;
  networkType: string;
  deviceType: string;
  browser: string;
  os: string;
  loginTime: string;
}

let cachedInfo: DeviceInfo | null = null;

export async function getDeviceInfo(): Promise<DeviceInfo> {
  if (cachedInfo) return cachedInfo;

  let ip = 'Unknown';
  let city = 'Unknown';
  let country = 'Unknown';

  try {
    const res = await fetch('https://ipapi.co/json/');
    if (res.ok) {
      const data = await res.json();
      ip = data.ip || 'Unknown';
      city = data.city || 'Unknown';
      country = data.country_name || 'Unknown';
    }
  } catch {
    try {
      const res2 = await fetch('https://api.ipify.org?format=json');
      if (res2.ok) {
        const data2 = await res2.json();
        ip = data2.ip || 'Unknown';
      }
    } catch {
      ip = 'Unknown';
    }
  }

  const ua = navigator.userAgent;
  let browser = 'Unknown';
  if (ua.includes('Edg')) browser = 'Microsoft Edge';
  else if (ua.includes('Chrome')) browser = 'Google Chrome';
  else if (ua.includes('Firefox')) browser = 'Mozilla Firefox';
  else if (ua.includes('Safari')) browser = 'Safari';
  else if (ua.includes('Opera')) browser = 'Opera';

  let os = 'Unknown';
  if (ua.includes('Windows')) os = 'Windows';
  else if (ua.includes('Mac OS')) os = 'macOS';
  else if (ua.includes('Android')) os = 'Android';
  else if (ua.includes('iPhone') || ua.includes('iPad')) os = 'iOS';
  else if (ua.includes('Linux')) os = 'Linux';

  let deviceType = 'Desktop';
  if (/Mobi|Android/i.test(ua)) deviceType = 'Mobile';
  else if (/iPad|Tablet/i.test(ua)) deviceType = 'Tablet';

  let networkType = 'Unknown';
  if ('connection' in navigator) {
    const conn = (navigator as any).connection;
    if (conn) {
      const et = conn.effectiveType;
      if (et === '4g' || et === '3g' || et === '2g') networkType = `Mobile (${et})`;
      else if (conn.type === 'wifi') networkType = 'Wi-Fi';
      else networkType = et || 'Unknown';
    }
  }
  if (navigator.onLine) {
    if (networkType === 'Unknown') networkType = deviceType === 'Mobile' ? 'Mobile Network' : 'Wi-Fi';
  } else {
    networkType = 'Offline';
  }

  cachedInfo = {
    ip, city, country, networkType, deviceType, browser, os,
    loginTime: new Date().toISOString(),
  };
  return cachedInfo;
}

export async function checkVPN(): Promise<{ isVPN: boolean; isProxy: boolean; reason: string }> {
  try {
    const res = await fetch('https://ipapi.co/json/');
    if (!res.ok) return { isVPN: false, isProxy: false, reason: '' };
    const data = await res.json();

    if (data.threat && typeof data.threat === 'object') {
      if (data.threat.is_proxy || data.threat.is_tor) {
        return { isVPN: true, isProxy: true, reason: 'Proxy or Tor exit node detected' };
      }
      if (data.threat.is_icloud_relay) {
        return { isVPN: true, isProxy: false, reason: 'iCloud Private Relay detected (VPN-like behavior)' };
      }
    }

    const org = (data.org || data.asn || '').toLowerCase();
    const vpnKeywords = ['vpn', 'proxy', 'hosting', 'datacenter', 'data center', 'cloud', 'server', 'ovh', 'digitalocean', 'amazon', 'aws', 'google cloud', 'microsoft azure', 'linode', 'vultr', 'leaseweb'];
    if (vpnKeywords.some((kw) => org.includes(kw))) {
      return { isVPN: true, isProxy: false, reason: `Network provider flagged as VPN/hosting: ${data.org || data.asn}` };
    }

    return { isVPN: false, isProxy: false, reason: '' };
  } catch {
    return { isVPN: false, isProxy: false, reason: '' };
  }
}
