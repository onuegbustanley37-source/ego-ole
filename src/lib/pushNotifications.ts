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
  webPushSubscriberCount?: number;
  vapidReady?: boolean;
}

export interface SubscribePushResult {
  granted: boolean;
  token: string;
  provider: 'webpush' | 'fcm' | 'onesignal';
  subscriptionJson?: string;
  subscriptionSaved?: boolean;
  registeredCount?: number;
  webPushSubscriberCount?: number;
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

function uint8ArrayToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return window.btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function waitForServiceWorkerReady(timeoutMs = 5000): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return null;
  return await Promise.race([
    navigator.serviceWorker.ready.catch(() => null),
    new Promise<null>((resolve) => window.setTimeout(() => resolve(null), timeoutMs)),
  ]);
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
      if (existing) {
        const sw = existing.active || existing.waiting || existing.installing;
        const activeUrl = sw?.scriptURL || '';
        if (
          activeUrl.endsWith('/sw.js') ||
          activeUrl.includes('dev-sw.js') ||
          activeUrl.endsWith('/sw-push.js')
        ) {
          if (existing.active) return existing;
          const readyReg = await waitForServiceWorkerReady(4000);
          return readyReg || existing;
        }
      }
      const reg = await navigator.serviceWorker.register(scriptUrl, { scope: '/' });
      const readyReg = await waitForServiceWorkerReady(5000);
      return readyReg || reg;
    } catch {
      try {
        const reg = await navigator.serviceWorker.register('/sw-push.js', { scope: '/' });
        const readyReg = await waitForServiceWorkerReady(4000);
        return readyReg || reg;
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
  const cleanAppId = (onesignalAppId || '').trim();
  if (!cleanAppId || typeof window === 'undefined') {
    throw new Error('Push not ready, check network and try again');
  }
  try {
    if (!document.getElementById('ego-ole-onesignal-sdk')) {
      const script = document.createElement('script');
      script.id = 'ego-ole-onesignal-sdk';
      script.src = 'https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js';
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }

    let subId = '';
    for (let attempt = 1; attempt <= 2; attempt++) {
      subId = await new Promise<string>((resolve) => {
        const timeout = window.setTimeout(() => resolve(''), 6000);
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
            const id = OneSignal.User?.PushSubscription?.id || '';
            window.clearTimeout(timeout);
            resolve(typeof id === 'string' ? id : '');
          } catch {
            window.clearTimeout(timeout);
            resolve('');
          }
        });
      });
      if (subId) break;
      if (attempt === 1) {
        await new Promise((r) => window.setTimeout(r, 1500));
      }
    }

    if (!subId) {
      throw new Error('Push not ready, check network and try again');
    }
    return subId;
  } catch (err) {
    throw new Error(err instanceof Error ? err.message : 'Push not ready, check network and try again');
  }
}

async function obtainAndRegisterBrowserPushSubscription(params: {
  subscriberId: string;
  ownerId: string;
  role: 'buyer' | 'vendor' | 'admin';
  vendorId?: string;
  state?: string;
  overrideOneSignalAppId?: string;
  overrideFcmVapidKey?: string;
}): Promise<SubscribePushResult> {
  const [reg, publicCfg] = await Promise.all([
    ensurePushServiceWorker(),
    fetchPublicPushConfig(true),
  ]);

  const effectiveVapidKey = (
    publicCfg?.vapidPublicKey ||
    params.overrideFcmVapidKey ||
    ''
  ).trim();

  let subscription: PushSubscription | null = null;
  if (reg?.pushManager && effectiveVapidKey) {
    try {
      subscription = await reg.pushManager.getSubscription();
      if (subscription) {
        const existingAppKeyBuf = subscription.options?.applicationServerKey;
        if (existingAppKeyBuf) {
          const existingB64 = uint8ArrayToBase64Url(new Uint8Array(existingAppKeyBuf));
          if (existingB64 !== effectiveVapidKey) {
            await subscription.unsubscribe().catch(() => false);
            subscription = null;
          }
        }
      }
      if (!subscription) {
        subscription = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(effectiveVapidKey),
        });
      }
    } catch (err) {
      console.warn('[Push Subscribe Warning]', err);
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

  let subscriptionSaved = false;
  let registeredCount: number | undefined;
  let webPushSubscriberCount: number | undefined;

  if (subscriptionObj || oneSignalToken) {
    try {
      const regResp = await fetch('/api/push/register', {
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
          state: params.state,
          enabled: true,
        }),
      });
      if (regResp.ok) {
        const regData = await safeParsePushJson<{
          ok?: boolean;
          hasWebPushSubscription?: boolean;
          registeredCount?: number;
          webPushSubscriberCount?: number;
        }>(regResp, {});
        subscriptionSaved = Boolean(regData.ok && (regData.hasWebPushSubscription || oneSignalToken));
        registeredCount = regData.registeredCount;
        webPushSubscriberCount = regData.webPushSubscriberCount;
      }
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
            state: params.state,
            enabled: true,
          }),
        });
      }
    } catch {
      // Non-blocking
    }
  }

  return {
    granted: true,
    token: primaryToken,
    provider,
    subscriptionJson,
    subscriptionSaved,
    registeredCount,
    webPushSubscriberCount,
  };
}

export async function subscribeToWebPushAndSave(params: {
  subscriberId: string;
  ownerId: string;
  role: 'buyer' | 'vendor' | 'admin';
  vendorId?: string;
  state?: string;
  overrideOneSignalAppId?: string;
  overrideFcmVapidKey?: string;
}): Promise<SubscribePushResult> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return { granted: false, token: '', provider: 'webpush', subscriptionSaved: false };
  }

  let permission = Notification.permission;
  if (permission !== 'granted') {
    permission = await Notification.requestPermission();
  }
  if (permission !== 'granted') {
    return { granted: false, token: '', provider: 'webpush', subscriptionSaved: false };
  }

  return obtainAndRegisterBrowserPushSubscription(params);
}

export async function syncExistingPushSubscriptionToServer(params: {
  subscriberId: string;
  ownerId: string;
  role: 'buyer' | 'vendor' | 'admin';
  vendorId?: string;
  state?: string;
  overrideOneSignalAppId?: string;
  overrideFcmVapidKey?: string;
}): Promise<SubscribePushResult | null> {
  if (typeof window === 'undefined' || !('Notification' in window)) return null;
  if (Notification.permission !== 'granted') return null;
  return obtainAndRegisterBrowserPushSubscription(params);
}

export async function getThisDevicePushStatus(): Promise<{
  supported: boolean;
  permission: NotificationPermission | 'unsupported';
  hasSubscription: boolean;
  endpoint?: string;
}> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return { supported: false, permission: 'unsupported', hasSubscription: false };
  }
  const permission = Notification.permission;
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
    return { supported: false, permission, hasSubscription: false };
  }
  try {
    const reg = await ensurePushServiceWorker();
    const sub = reg?.pushManager ? await reg.pushManager.getSubscription() : null;
    return {
      supported: true,
      permission,
      hasSubscription: Boolean(sub?.endpoint),
      endpoint: sub?.endpoint,
    };
  } catch {
    return { supported: true, permission, hasSubscription: false };
  }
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
    registeredCount?: number;
    webPushSubscriberCount?: number;
    vapidReady?: boolean;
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
  url?: string;
}): Promise<{
  ok: boolean;
  record?: any;
  error?: string;
  onesignalSent?: number;
  webPushSent?: number;
  webPushFailed?: number;
  deliveredCount?: number;
  eligibleSubscribers?: number;
  targetUrl?: string;
}> {
  try {
    let resp = await fetch('/api/push/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(params),
    });
    if (resp.status === 404) {
      resp = await fetch('/api/push/custom-send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(params),
      });
    }
    const data = await safeParsePushJson<any>(resp, null);
    if (!data) {
      const errText = `Server returned status ${resp.status}. Please check backend configuration.`;
      console.error('[PushSend Error]', errText);
      return { ok: false, error: errText };
    }
    if (!resp.ok || !data.ok) {
      const errText = data.error || data.message || `Failed to dispatch custom push (HTTP ${resp.status}).`;
      console.error('[PushSend Failed]', data);
      return { ok: false, error: sanitizePushErrorMessage(errText) };
    }
    return data;
  } catch (err) {
    console.error('[PushSend Exception]', err);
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
  url?: string;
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

