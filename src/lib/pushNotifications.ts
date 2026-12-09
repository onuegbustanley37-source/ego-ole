import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { getMessaging, getToken, isSupported } from 'firebase/messaging';
import { db, firebaseInitialized, firebaseVapidKey } from './firebase';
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

function sanitizeTokenDocId(raw: string): string {
  const clean = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 110);
  return clean || `tok_${Date.now().toString(36)}`;
}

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
          (import.meta.env.PROD && activeUrl.endsWith('/sw.js')) ||
          (!import.meta.env.PROD && activeUrl.endsWith('/sw-push.js'))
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

export async function fetchPublicPushConfig(forceRefresh = false): Promise<PublicPushConfig | null> {
  if (typeof window === 'undefined') return null;
  if (cachedPublicPushConfig && !forceRefresh) {
    return cachedPublicPushConfig;
  }
  try {
    const resp = await fetch('/api/push/public-config');
    if (!resp.ok) return cachedPublicPushConfig;
    const data = (await resp.json()) as PublicPushConfig;
    cachedPublicPushConfig = data;
    return data;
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
  const resp = await fetch('/api/push/admin-config', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!resp.ok) {
    const errBody = (await resp.json().catch(() => ({}))) as { error?: string };
    throw new Error(errBody.error || 'Failed to save push notification configuration.');
  }
  return fetchPublicPushConfig(true);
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

async function tryGetFcmToken(
  reg: ServiceWorkerRegistration | null,
  effectiveFcmKey: string
): Promise<string> {
  if (!firebaseInitialized || !effectiveFcmKey || !reg) return '';
  try {
    const supported = await isSupported();
    if (!supported) return '';
    const messaging = getMessaging(db.app);
    const token = await getToken(messaging, {
      vapidKey: effectiveFcmKey,
      serviceWorkerRegistration: reg,
    });
    return (token || '').trim();
  } catch {
    return '';
  }
}

async function persistPushTokenToFirestore(params: {
  subscriberId: string;
  ownerId: string;
  provider: 'webpush' | 'fcm' | 'onesignal';
  token: string;
  subscriptionJson?: string;
  role: 'buyer' | 'vendor' | 'admin';
  enabled: boolean;
}) {
  if (!firebaseInitialized) return;
  try {
    const docId = sanitizeTokenDocId(`pt_${params.subscriberId}_${params.provider}`);
    await setDoc(
      doc(db, 'push_tokens', docId),
      {
        subscriberId: params.subscriberId.slice(0, 128),
        ownerId: params.ownerId.slice(0, 128),
        provider: params.provider,
        token: params.token.slice(0, 4000),
        subscriptionJson: (params.subscriptionJson || '').slice(0, 4000),
        role: params.role,
        enabled: params.enabled,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch {
    // Server memory + subscriber prefsJson already hold token state safely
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

  const effectiveFcmKey = (
    params.overrideFcmVapidKey ||
    publicCfg?.fcmVapidKey ||
    firebaseVapidKey ||
    ''
  ).trim();
  const fcmToken = await tryGetFcmToken(reg, effectiveFcmKey);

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
    : fcmToken
      ? 'fcm'
      : 'webpush';
  const primaryToken =
    oneSignalToken || fcmToken || subscriptionObj?.endpoint || `web_${params.subscriberId}`;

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

  await persistPushTokenToFirestore({
    subscriberId: params.subscriberId,
    ownerId: params.ownerId,
    provider,
    token: primaryToken,
    subscriptionJson,
    role: params.role,
    enabled: true,
  });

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

  if (firebaseInitialized && params.token) {
    try {
      const docId = sanitizeTokenDocId(`pt_${params.subscriberId}_${params.provider}`);
      await updateDoc(doc(db, 'push_tokens', docId), {
        enabled: params.enabled,
        updatedAt: serverTimestamp(),
      });
    } catch {
      // ignore if doc wasn't created yet
    }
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
      headers: { 'Content-Type': 'application/json' },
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
      const result = (await resp.json()) as {
        webPushSent?: number;
        onesignalSent?: number;
      };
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
