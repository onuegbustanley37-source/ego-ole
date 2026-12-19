import { AppInstallRecord, AppInstallStats } from '../types/market';
import {
  fetchAppInstallEventsFromSupabase,
  saveAppAnalyticsEventToSupabase,
} from './supabase';

const INSTALL_TRACKED_SESSION_KEY = 'ego_ole_last_install_tracked_ts_v1';
const INSTALL_DEVICE_ID_KEY = 'ego_ole_install_device_id_v1';

export function getWatYmd(ts = Date.now()): string {
  const lagosOffsetMs = 60 * 60 * 1000; // WAT (UTC+1)
  const lagosTime = new Date(ts + lagosOffsetMs);
  const y = lagosTime.getUTCFullYear();
  const m = String(lagosTime.getUTCMonth() + 1).padStart(2, '0');
  const d = String(lagosTime.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getWatTime(ts = Date.now()): string {
  const lagosOffsetMs = 60 * 60 * 1000;
  const lagosTime = new Date(ts + lagosOffsetMs);
  const hh = String(lagosTime.getUTCHours()).padStart(2, '0');
  const mm = String(lagosTime.getUTCMinutes()).padStart(2, '0');
  const ss = String(lagosTime.getUTCSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

export function computeAppInstallStats(installs: AppInstallRecord[]): AppInstallStats {
  const realInstalls = installs.filter((i) => i.type !== 'download_click');
  const nowMs = Date.now();
  const oneDayMs = 24 * 60 * 60 * 1000;
  const todayStr = getWatYmd(nowMs);
  const yesterdayStr = getWatYmd(nowMs - oneDayMs);
  const oneWeekAgoMs = nowMs - 7 * oneDayMs;
  const oneMonthAgoMs = nowMs - 30 * oneDayMs;

  const getItemYmd = (item: AppInstallRecord) => {
    if (typeof item.timestamp === 'number' && Number.isFinite(item.timestamp) && item.timestamp > 0) {
      return getWatYmd(item.timestamp);
    }
    return item.date || '';
  };

  const today = realInstalls.filter((i) => getItemYmd(i) === todayStr).length;
  const yesterday = realInstalls.filter((i) => getItemYmd(i) === yesterdayStr).length;
  const thisWeek = realInstalls.filter((i) => i.timestamp >= oneWeekAgoMs).length;
  const thisMonth = realInstalls.filter((i) => i.timestamp >= oneMonthAgoMs).length;
  const allTime = realInstalls.length;

  const dailyBreakdown: Array<{ date: string; label: string; count: number }> = [];
  for (let dayOffset = 0; dayOffset < 7; dayOffset++) {
    const targetTs = nowMs - dayOffset * oneDayMs;
    const targetDateStr = getWatYmd(targetTs);
    const count = realInstalls.filter((i) => getItemYmd(i) === targetDateStr).length;
    let label = targetDateStr;
    if (dayOffset === 0) label = 'Today';
    else if (dayOffset === 1) label = 'Yesterday';
    else {
      const d = new Date(targetTs);
      label = d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
    }
    dailyBreakdown.push({ date: targetDateStr, label, count });
  }

  return {
    today,
    yesterday,
    thisWeek,
    thisMonth,
    allTime,
    dailyBreakdown,
  };
}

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

export function isInstallAlreadyTrackedRecently(cooldownSeconds = 60): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = localStorage.getItem(INSTALL_TRACKED_SESSION_KEY);
    if (!raw) return false;
    const ts = Number(raw) || 0;
    return Date.now() - ts < cooldownSeconds * 1000;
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

function getCurrentStoredUserId(): string | undefined {
  if (typeof window === 'undefined') return undefined;
  try {
    const vendorRaw = localStorage.getItem('ego_ole_vendor_session_v1');
    if (vendorRaw) {
      const parsed = JSON.parse(vendorRaw) as { id?: string };
      if (parsed?.id) return String(parsed.id);
    }
    const buyerRaw = localStorage.getItem('ego_ole_buyer_session_v1');
    if (buyerRaw) {
      const parsed = JSON.parse(buyerRaw) as { id?: string };
      if (parsed?.id) return String(parsed.id);
    }
  } catch {
    // ignore
  }
  return undefined;
}

export async function recordAppInstallApi(params: {
  device?: string;
  platform?: AppInstallRecord['platform'] | string;
  location?: string;
  source?: 'pwa_prompt' | 'install_button' | 'appinstalled' | 'ios_guide' | 'manual';
  userId?: string;
}): Promise<{ ok: boolean; install?: AppInstallRecord; totalInstalls?: number; stats?: AppInstallStats }> {
  const detected = detectClientDeviceAndPlatform();
  const now = Date.now();
  const id = `inst_${now}_${Math.random().toString(36).slice(2, 7)}`;
  const device = params.device || detected.device;
  const platform = (params.platform as AppInstallRecord['platform']) || detected.platform;
  const location = params.location || 'Nigeria';
  const source = params.source || 'appinstalled';
  const userId = params.userId || getCurrentStoredUserId();
  const userAgent = typeof navigator !== 'undefined' ? navigator.userAgent : '';

  markInstallTrackedNow();

  const localRecord: AppInstallRecord = {
    id,
    timestamp: now,
    date: getWatYmd(now),
    time: getWatTime(now),
    device,
    platform,
    location,
    source,
    type: 'app_install',
    ...(userId ? { userId } : {}),
    userAgent,
  };

  // 1. Primary persistence: Supabase analytics_events / app_installs
  const sbRes = await saveAppAnalyticsEventToSupabase({
    id,
    type: 'app_install',
    device,
    platform,
    location,
    source,
    userId,
    userAgent,
    timestamp: now,
  });

  // 2. Best-effort sync to Express endpoint if available (dev / full-stack server)
  try {
    await fetch('/api/installs/record', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        device,
        platform,
        location,
        source,
        userId,
        userAgent,
        deviceId: getOrCreateInstallDeviceId(),
      }),
    });
  } catch {
    // Expected on static hosting — Supabase handles persistence.
  }

  return {
    ok: sbRes.ok || true,
    install: localRecord,
  };
}

export async function recordDownloadClickApi(params?: {
  device?: string;
  platform?: AppInstallRecord['platform'] | string;
  location?: string;
  source?: 'install_button' | 'ios_guide' | 'manual';
  userId?: string;
}): Promise<{ ok: boolean; record: AppInstallRecord }> {
  const detected = detectClientDeviceAndPlatform();
  const now = Date.now();
  const id = `dclk_${now}_${Math.random().toString(36).slice(2, 7)}`;
  const device = params?.device || detected.device;
  const platform = (params?.platform as AppInstallRecord['platform']) || detected.platform;
  const location = params?.location || 'Nigeria';
  const source = params?.source || 'install_button';
  const userId = params?.userId || getCurrentStoredUserId();
  const userAgent = typeof navigator !== 'undefined' ? navigator.userAgent : '';

  const record: AppInstallRecord = {
    id,
    timestamp: now,
    date: getWatYmd(now),
    time: getWatTime(now),
    device,
    platform,
    location,
    source,
    type: 'download_click',
    ...(userId ? { userId } : {}),
    userAgent,
  };

  // Save click to Supabase immediately (even if user later cancels install prompt)
  const sbRes = await saveAppAnalyticsEventToSupabase({
    id,
    type: 'download_click',
    device,
    platform,
    location,
    source,
    userId,
    userAgent,
    timestamp: now,
  });

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('ego-ole-download-click', { detail: record }));
  }

  return { ok: sbRes.ok, record };
}

export async function fetchAppInstallsApi(): Promise<{
  ok: boolean;
  totalInstalls: number;
  installs: AppInstallRecord[];
  downloadClicks: AppInstallRecord[];
  stats: AppInstallStats;
  hasRemoteTable: boolean;
} | null> {
  try {
    const remote = await fetchAppInstallEventsFromSupabase();
    if (remote.hasRemoteTable) {
      const stats = computeAppInstallStats(remote.installs);
      return {
        ok: true,
        totalInstalls: remote.installs.length,
        installs: remote.installs,
        downloadClicks: remote.downloadClicks,
        stats,
        hasRemoteTable: true,
      };
    }

    // Fallback to local API only if Supabase analytics tables are not yet created
    const resp = await fetch('/api/installs', {
      headers: { Accept: 'application/json' },
    });
    if (!resp.ok) {
      return {
        ok: true,
        totalInstalls: 0,
        installs: [],
        downloadClicks: [],
        stats: computeAppInstallStats([]),
        hasRemoteTable: false,
      };
    }
    const json = (await resp.json()) as {
      ok?: boolean;
      installs?: AppInstallRecord[];
      stats?: AppInstallStats;
    };
    const installs = Array.isArray(json.installs)
      ? json.installs.filter((i) => !i.id.startsWith('inst_seed_') && i.type !== 'download_click')
      : [];
    return {
      ok: true,
      totalInstalls: installs.length,
      installs,
      downloadClicks: [],
      stats: computeAppInstallStats(installs),
      hasRemoteTable: false,
    };
  } catch {
    return null;
  }
}
