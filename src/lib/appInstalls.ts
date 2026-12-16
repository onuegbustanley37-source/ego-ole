import { AppInstallRecord, AppInstallStats } from '../types/market';

const INSTALL_TRACKED_SESSION_KEY = 'ego_ole_last_install_tracked_ts_v1';
const INSTALL_DEVICE_ID_KEY = 'ego_ole_install_device_id_v1';

export function getOrCreateInstallDeviceId(): string {
  if (typeof window === 'undefined') return 'server_or_ssr';
  try {
    let id = localStorage.getItem(INSTALL_DEVICE_ID_KEY);
    if (!id || !id.startsWith('dev_')) {
      id = `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
      localStorage.setItem(INSTALL_DEVICE_ID_KEY, id);
    }
    return id;
  } catch {
    return `dev_anon_${Date.now().toString(36)}`;
  }
}

export function detectClientDeviceAndPlatform(): {
  device: string;
  platform: 'Android' | 'iOS' | 'Windows' | 'Mac' | 'Desktop' | 'Mobile' | 'Other';
} {
  if (typeof window === 'undefined') {
    return { device: 'Unknown Device', platform: 'Other' };
  }

  const ua = (navigator.userAgent || '').toLowerCase();
  const isAndroid = /android/i.test(ua);
  const isIOS = /iphone|ipad|ipod/i.test(ua);
  const isWindows = /windows/i.test(ua);
  const isMac = /macintosh|mac os x/i.test(ua) && !isIOS;
  const isLinux = /linux/i.test(ua) && !isAndroid;

  let browserName = 'Browser';
  if (/samsungbrowser/i.test(ua)) browserName = 'Samsung Internet';
  else if (/opr\/|opera/i.test(ua)) browserName = 'Opera';
  else if (/edg\//i.test(ua)) browserName = 'Edge';
  else if (/chrome/i.test(ua)) browserName = 'Chrome';
  else if (/safari/i.test(ua)) browserName = 'Safari';
  else if (/firefox/i.test(ua)) browserName = 'Firefox';

  if (isAndroid) {
    return { device: `Android (${browserName})`, platform: 'Android' };
  }
  if (isIOS) {
    const model = /ipad/i.test(ua) ? 'iPad' : 'iPhone';
    return { device: `${model} (${browserName})`, platform: 'iOS' };
  }
  if (isWindows) {
    return { device: `Windows Desktop (${browserName})`, platform: 'Windows' };
  }
  if (isMac) {
    return { device: `Mac Desktop (${browserName})`, platform: 'Mac' };
  }
  if (isLinux) {
    return { device: `Linux Desktop (${browserName})`, platform: 'Desktop' };
  }

  return { device: `Mobile (${browserName})`, platform: 'Mobile' };
}

export function isInstallAlreadyTrackedRecently(cooldownMinutes = 10): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = localStorage.getItem(INSTALL_TRACKED_SESSION_KEY);
    if (!raw) return false;
    const ts = Number(raw) || 0;
    return Date.now() - ts < cooldownMinutes * 60 * 1000;
  } catch {
    return false;
  }
}

export function markInstallTrackedNow(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(INSTALL_TRACKED_SESSION_KEY, String(Date.now()));
  } catch {
    // ignore
  }
}

export async function recordAppInstallApi(params: {
  device?: string;
  platform?: string;
  location?: string;
  source?: 'pwa_prompt' | 'install_button' | 'appinstalled' | 'ios_guide' | 'manual';
}): Promise<{ ok: boolean; install?: AppInstallRecord; totalInstalls?: number; stats?: AppInstallStats }> {
  try {
    const detected = detectClientDeviceAndPlatform();
    const payload = {
      device: params.device || detected.device,
      platform: params.platform || detected.platform,
      location: params.location || 'Anambra, Nigeria',
      source: params.source || 'pwa_prompt',
      userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
      deviceId: getOrCreateInstallDeviceId(),
    };

    const resp = await fetch('/api/installs/record', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (resp.ok) {
      markInstallTrackedNow();
      return await resp.json();
    }
    return { ok: false };
  } catch (err) {
    console.warn('[Record App Install Error]', err);
    return { ok: false };
  }
}

export async function fetchAppInstallsApi(): Promise<{
  ok: boolean;
  totalInstalls: number;
  installs: AppInstallRecord[];
  stats: AppInstallStats;
} | null> {
  try {
    const resp = await fetch('/api/installs', {
      headers: { Accept: 'application/json' },
    });
    if (!resp.ok) return null;
    return await resp.json();
  } catch {
    return null;
  }
}
