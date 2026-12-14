import { buildPublicAppUrl } from './notifications';
import { PushProviderMode } from '../types/market';

export interface PublicPushConfig {
  pushEnabled: boolean;
  pushProvider: PushProviderMode;
  vapidPublicKey: string;
  onesignalAppId: string;
  fcmVapidKey: string;
  hasOneSignalRestApiKey: boolean;
  registeredCount: number;
}

export interface SubscribePushResult {
  granted: boolean;
  token: string;
  provider: 'webpush' | 'fcm' | 'onesignal';
  subscriptionJson?: string;
}

declare global {
  interface Window {
    OneSignalDeferred?: Array<(OneSignal: OneSignalInstance) => void | Promise<void>>;
    __egoOleOneSignalInitializedAppId?: string;
  }
}

interface OneSignalInstance {
  init: (opts: Record<string, unknown>) => Promise<void>;
  Notifications?: {
    requestPermission?: () => Promise<void>;
  };
  User?: {
    PushSubscription?: {
      id?: string | null;
      optIn?: () => Promise<void>;
      optOut?: () => Promise<void>;
    };
  };
}

let swRegistrationPromise: Promise<ServiceWorkerRegistration | null> | null = null;
let cachedPublicPushConfig: PublicPushConfig | null = null;

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i++) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export async function ensurePushServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  if (swRegistrationPromise) {
    return swRegistrationPromise;
  }

  swRegistrationPromise = (async () => {
    const scriptUrl = import.meta.env.PROD ? '/sw.js' : '/sw-push.js';
    try {
      const existing = await navigator.serviceWorker.getRegistration('/');
      if (existing?.active) {
        const activeUrl = existing.active.scriptURL || '';
        if (
          activeUrl.endsWith('/sw.js') ||
          activeUrl.includes('dev-sw.js') ||
          activeUrl.endsWith('/sw-push.js')
        ) {
          return existing;
        }
      }
      const reg = await navigator.serviceWorker.register(scriptUrl, { scope: '/' });
      await navigator.serviceWorker.ready.catch(() => reg);
      return reg;
    } catch {
      try {
        const reg = await navigator.serviceWorker.register('/sw-push.js', { scope: '/' });
        return reg;
      } catch {
        return null;
      }
    }
  })();

  const resolved = await swRegistrationPromise;
  if (!resolved) {
    swRegistrationPromise = null;
  }
  return resolved;
}

export function sanitizePushErrorMessage(msg: unknown): string {
  if (!msg) return 'An unexpected error occurred. Please try again.';
  const str = msg instanceof Error ? msg.message : String(msg);
  if (
    str.includes('Unexpected token') ||
    str.includes('is not valid JSON') ||
    str.includes('The page c') ||
    str.includes('<!DOCTYPE') ||
    str.includes('<html>')
  ) {
    return 'Push notification service temporarily unavailable. Please retry in a few moments.';
  }
  return str;
}

export async function safeParsePushJson<T>(resp: Response, fallback: T): Promise<T> {
  try {
    const text = await resp.text();
    if (!text || !text.trim()) {
      return fallback;
    }
    const clean = text.trim();
    if (clean.startsWith('<') || clean.startsWith('The page') || (!clean.startsWith('{') && !clean.startsWith('['))) {
      console.warn('[SafePushJson] Non-JSON payload received:', clean.slice(0, 100));
      return fallback;
    }
    return JSON.parse(clean) as T;
  } catch (err) {
    console.warn('[SafePushJson] Parse error handled safely:', err);
    return fallback;
  }
}

export async function fetchPublicPushConfig(forceRefresh = false): Promise<PublicPushConfig | null> {
  if (typeof window === 'undefined') return null;
  if (cachedPublicPushConfig && !forceRefresh) {
    return cachedPublicPushConfig;
  }
  try {
    const resp = await fetch('/api/push/public-config', {
      headers: { Accept: 'application/json' },
    });
    if (!resp.ok) return cachedPublicPushConfig;
    const data = await safeParsePushJson<PublicPushConfig | null>(resp, null);
    if (data) {
      cachedPublicPushConfig = data;
    }
    return cachedPublicPushConfig;
  } catch {
    return cachedPublicPushConfig;
  }
}

export async function saveAdminPushConfigToServer(payload: {
  adminActorId: string;
  pushEnabled: boolean;
  pushProvider: PushProviderMode;
  onesignalAppId: string;
  onesignalRestApiKey?: string;
  clearOneSignalRestApiKey?: boolean;
  fcmVapidKey: string;
}): Promise<PublicPushConfig | null> {
  try {
    const resp = await fetch('/api/push/admin-config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!resp.ok) {
      const errBody = await safeParsePushJson<{ error?: string }>(resp, {});
      throw new Error(errBody.error || `Server error (${resp.status}) saving push configuration.`);
    }
    return fetchPublicPushConfig(true);
  } catch (err) {
    throw new Error(sanitizePushErrorMessage(err));
  }
}

export async function initOneSignalWebSdk(onesignalAppId: string): Promise<string> {
  const cleanAppId = onesignalAppId.trim();
  if (!cleanAppId || typeof window === 'undefined') return '';
  try {
    if (!document.getElementById('ego-ole-onesignal-sdk')) {
      const script = document.createElement('script');
      script.id = 'ego-ole-onesignal-sdk';
      script.src = 'https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js';
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }

    return await new Promise<string>((resolve) => {
      const timeout = window.setTimeout(() => resolve(''), 5500);
      window.OneSignalDeferred = window.OneSignalDeferred || [];
      window.OneSignalDeferred.push(async (OneSignal) => {
        try {
          if (window.__egoOleOneSignalInitializedAppId !== cleanAppId) {
            window.__egoOleOneSignalInitializedAppId = cleanAppId;
            await OneSignal.init({
              appId: cleanAppId,
              allowLocalhostAsSecureOrigin: true,
              serviceWorkerPath: '/OneSignalSDKWorker.js',
              serviceWorkerParam: { scope: '/' },
            });
          }
          await OneSignal.User?.PushSubscription?.optIn?.().catch(() => undefined);
          const subId = OneSignal.User?.PushSubscription?.id || '';
          window.clearTimeout(timeout);
          resolve(typeof subId === 'string' ? subId : '');
        } catch {
          window.clearTimeout(timeout);
          resolve('');
        }
      });
    });
  } catch {
    return '';
  }
}

export async function subscribeToWebPushAndSave(params: {
  subscriberId: string;
  ownerId: string;
  role: 'buyer' | 'vendor' | 'admin';
  vendorId?: string;
  overrideOneSignalAppId?: string;
  overrideFcmVapidKey?: string;
}): Promise<SubscribePushResult> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return { granted: false, token: '', provider: 'webpush' };
  }

  let permission = Notification.permission;
  if (permission !== 'granted') {
    permission = await Notification.requestPermission();
  }
  if (permission !== 'granted') {
    return { granted: false, token: '', provider: 'webpush' };
  }

  const [reg, publicCfg] = await Promise.all([
    ensurePushServiceWorker(),
    fetchPublicPushConfig(),
  ]);

  let subscription: PushSubscription | null = null;
  if (reg?.pushManager && publicCfg?.vapidPublicKey) {
    try {
      subscription = await reg.pushManager.getSubscription();
      if (!subscription) {
        subscription = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(publicCfg.vapidPublicKey),
        });
      }
    } catch {
      subscription = null;
    }
  }

  const subscriptionObj = subscription ? subscription.toJSON() : undefined;
  const subscriptionJson = subscriptionObj ? JSON.stringify(subscriptionObj) : '';

  const effectiveOneSignalAppId = (
    params.overrideOneSignalAppId ||
    publicCfg?.onesignalAppId ||
    import.meta.env.VITE_ONESIGNAL_APP_ID ||
    ''
  ).trim();
  const oneSignalToken = effectiveOneSignalAppId
    ? await initOneSignalWebSdk(effectiveOneSignalAppId)
    : '';

  const provider: 'webpush' | 'fcm' | 'onesignal' = oneSignalToken
    ? 'onesignal'
    : 'webpush';
  const primaryToken =
    oneSignalToken || subscriptionObj?.endpoint || `web_${params.subscriberId}`;

  // Register on server push dispatch registry
  try {
    await fetch('/api/push/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        subscriberId: params.subscriberId,
        ownerId: params.ownerId,
        provider: subscriptionObj ? 'webpush' : provider,
        token: subscriptionObj?.endpoint || primaryToken,
        subscription: subscriptionObj,
        role: params.role,
        vendorId: params.vendorId,
        enabled: true,
      }),
    });
    if (oneSignalToken) {
      await fetch('/api/push/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subscriberId: params.subscriberId,
          ownerId: params.ownerId,
          provider: 'onesignal',
          token: oneSignalToken,
          role: params.role,
          vendorId: params.vendorId,
          enabled: true,
        }),
      });
    }
  } catch {
    // Non-blocking
  }

  return {
    granted: true,
    token: primaryToken,
    provider,
    subscriptionJson,
  };
}

export async function togglePushSubscriptionEnabled(params: {
  subscriberId: string;
  ownerId: string;
  provider: 'webpush' | 'fcm' | 'onesignal';
  token: string;
  role: 'buyer' | 'vendor' | 'admin';
  vendorId?: string;
  enabled: boolean;
}): Promise<void> {
  try {
    await fetch('/api/push/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        subscriberId: params.subscriberId,
        ownerId: params.ownerId,
        provider: params.provider,
        token: params.token || params.subscriberId,
        role: params.role,
        vendorId: params.vendorId,
        enabled: params.enabled,
      }),
    });
  } catch {
    // ignore
  }
}

export async function showServiceWorkerNotificationPreview(params: {
  title: string;
  body: string;
  url?: string;
  tag?: string;
}): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;

  const canonicalUrl = buildPublicAppUrl(params.url || '/');
  const reg = await ensurePushServiceWorker();
  const options: NotificationOptions = {
    body: params.body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: params.tag || 'ego-ole-alert',
    data: { url: canonicalUrl },
  };

  if (reg && 'showNotification' in reg) {
    try {
      await reg.showNotification(params.title, options);
      return true;
    } catch {
      // Fallback below
    }
  }

  try {
    const n = new Notification(params.title, options);
    n.onclick = () => {
      try {
        window.focus();
        if (params.url && params.url.startsWith('/')) {
          window.location.href = params.url;
        }
      } catch {
        // ignore
      }
      n.close();
    };
    return true;
  } catch {
    return false;
  }
}

export async function sendServerPushNotification(params: {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  image?: string;
  recipientSubscriberId?: string;
  recipientVendorId?: string;
  recipientRole?: 'buyer' | 'vendor' | 'admin';
  fallbackLocalPreview?: boolean;
}): Promise<{ webPushSent: number; onesignalSent: number }> {
  const canonicalUrl = buildPublicAppUrl(params.url || '/');
  try {
    const resp = await fetch('/api/push/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        title: params.title,
        body: params.body,
        url: canonicalUrl,
        tag: params.tag,
        image: params.image,
        recipientSubscriberId: params.recipientSubscriberId,
        recipientVendorId: params.recipientVendorId,
        recipientRole: params.recipientRole,
      }),
    });

    if (resp.ok) {
      const result = await safeParsePushJson<{
        webPushSent?: number;
        onesignalSent?: number;
      }>(resp, { webPushSent: 0, onesignalSent: 0 });
      const webPushSent = Number(result.webPushSent) || 0;
      const onesignalSent = Number(result.onesignalSent) || 0;
      if (params.fallbackLocalPreview && webPushSent === 0 && onesignalSent === 0) {
        await showServiceWorkerNotificationPreview({
          title: params.title,
          body: params.body,
          url: params.url,
          tag: params.tag,
        });
      }
      return { webPushSent, onesignalSent };
    }
  } catch {
    // Fall back below if needed
  }

  if (params.fallbackLocalPreview) {
    await showServiceWorkerNotificationPreview({
      title: params.title,
      body: params.body,
      url: params.url,
      tag: params.tag,
    });
  }
  return { webPushSent: 0, onesignalSent: 0 };
}

export async function fetchPushSystemData(): Promise<{
  templates: any[];
  scheduled: any[];
  history: any[];
  config: {
    pushEnabled: boolean;
    pushProvider: string;
    onesignalAppId: string;
    hasOneSignalRestApiKey: boolean;
  };
} | null> {
  try {
    const resp = await fetch('/api/push/system', {
      headers: { Accept: 'application/json' },
    });
    if (!resp.ok) return null;
    return await safeParsePushJson(resp, null);
  } catch {
    return null;
  }
}

export async function sendCustomPushNotification(params: {
  title: string;
  message: string;
  audience: string;
  imageUrl?: string;
  templateId?: string;
}): Promise<{ ok: boolean; record?: any; error?: string; onesignalSent?: number; webPushSent?: number }> {
  try {
    const resp = await fetch('/api/push/custom-send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(params),
    });
    const data = await safeParsePushJson<any>(resp, null);
    if (!data) {
      return {
        ok: false,
        error: resp.ok
          ? 'Invalid server response. Please try again.'
          : `Server returned status ${resp.status}. Please try again.`,
      };
    }
    if (!resp.ok || !data.ok) {
      return { ok: false, error: sanitizePushErrorMessage(data.error || 'Failed to dispatch custom push.') };
    }
    return data;
  } catch (err) {
    return { ok: false, error: sanitizePushErrorMessage(err) };
  }
}

export async function schedulePushNotification(params: {
  title: string;
  message: string;
  audience: string;
  scheduledFor: string;
  imageUrl?: string;
  templateId?: string;
}): Promise<{ ok: boolean; record?: any; error?: string }> {
  try {
    const resp = await fetch('/api/push/schedule', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(params),
    });
    const data = await safeParsePushJson<any>(resp, null);
    if (!data) {
      return {
        ok: false,
        error: resp.ok
          ? 'Invalid server response while scheduling push.'
          : `Server error (${resp.status}) while scheduling push.`,
      };
    }
    if (!resp.ok || !data.ok) {
      return { ok: false, error: sanitizePushErrorMessage(data.error || 'Failed to schedule push.') };
    }
    return data;
  } catch (err) {
    return { ok: false, error: sanitizePushErrorMessage(err) };
  }
}

export async function updatePushTemplateApi(params: {
  templateId?: string;
  category?: string;
  title?: string;
  message?: string;
  enabled?: boolean;
  defaultAudience?: string;
}): Promise<{ ok: boolean; templates?: any[]; error?: string }> {
  try {
    const resp = await fetch('/api/push/templates/update', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(params),
    });
    const data = await safeParsePushJson<any>(resp, null);
    if (!data || !resp.ok || !data.ok) {
      return { ok: false, error: sanitizePushErrorMessage(data?.error || 'Failed to update template.') };
    }
    return data;
  } catch (err) {
    return { ok: false, error: sanitizePushErrorMessage(err) };
  }
}

export async function historyPushActionApi(params: {
  action: 'resend' | 'duplicate' | 'delete';
  recordId: string;
}): Promise<{ ok: boolean; history?: any[]; scheduled?: any[]; error?: string }> {
  try {
    const resp = await fetch('/api/push/history/action', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(params),
    });
    const data = await safeParsePushJson<any>(resp, null);
    if (!data || !resp.ok || !data.ok) {
      return { ok: false, error: sanitizePushErrorMessage(data?.error || 'Failed to execute history action.') };
    }
    return data;
  } catch (err) {
    return { ok: false, error: sanitizePushErrorMessage(err) };
  }
}

export async function triggerPushCronCheckApi(): Promise<{ ok: boolean; scheduled?: any[]; history?: any[] }> {
  try {
    const resp = await fetch('/api/push/cron-run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    });
    const data = await safeParsePushJson<any>(resp, { ok: false });
    return data;
  } catch {
    return { ok: false };
  }
}

