import OneSignal, { type IInitObject } from 'react-onesignal';
import { buildPublicAppUrl } from './notifications';
import { PushProviderMode } from '../types/market';
import {
  deleteResilient,
  fetchTableRows,
  isUuidString,
  toDeterministicUuid,
  updateResilient,
  upsertResilient,
} from './supabase';
import {
  audienceToStateLabel,
  type AutoPushSettings,
  buildNewProductPushCopy,
  buildVendorJoinPushCopy,
  DEFAULT_AUTO_PUSH_SETTINGS,
  formatPushNotificationBody,
  formatPushNotificationTitle,
  getPushTemplateByNumber,
  isLegacyPushTemplateCopy,
  matchesTimePeriodCategory,
  NIGHT_ORDER_VENDOR_TEMPLATE,
  normalizeMarketTypeLabel,
  PRELOADED_PUSH_TEMPLATES,
  PushAudience,
  PushCategoryKey,
  PushNotificationTemplate,
  PushRepeatFrequency,
  renderPushTemplateText,
  resolveTargetAudienceForEvent,
  resolveVendorBrandName,
  ScheduledPushRecord,
  ScheduledPushStatus,
  TIME_BASED_PUSH_TEMPLATES,
  type TimeBasedPushPeriod,
} from '../data/pushTemplates';

export interface PublicPushConfig {
  configured?: boolean;
  appId?: string;
  pushEnabled: boolean;
  pushProvider: PushProviderMode;
  vapidPublicKey: string;
  onesignalAppId: string;
  fcmVapidKey: string;
  hasOneSignalRestApiKey: boolean;
  onesignalKeyVerified?: boolean;
  onesignalStatusCode?: string;
  onesignalStatusMessage?: string;
  onesignalPlayers?: number;
  serverReachable?: boolean;
  registeredCount: number;
  webPushSubscriberCount?: number;
  vapidReady?: boolean;
  routeError?: string;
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

export interface SupabasePushSubscriptionRecord {
  id: string;
  subscriberId: string;
  ownerId: string;
  onesignalId: string;
  provider: 'onesignal' | 'webpush' | 'fcm';
  role: 'buyer' | 'vendor' | 'admin';
  vendorId?: string;
  state?: string;
  enabled: boolean;
  createdAt: string;
}

declare global {
  interface Window {
    __egoOleOneSignalInitializedAppId?: string;
    __egoOleOneSignalInitPromise?: Promise<boolean>;
    __egoOleOneSignalInitError?: string;
  }
}

const RAW_ENV_ONESIGNAL_APP_ID = cleanStr(import.meta.env?.VITE_ONESIGNAL_APP_ID);
export const ONESIGNAL_APP_ID =
  RAW_ENV_ONESIGNAL_APP_ID || '999470f4-2962-496c-b7d6-7bf3ccd5b6fc';

let swRegistrationPromise: Promise<ServiceWorkerRegistration | null> | null = null;
let cachedPublicPushConfig: PublicPushConfig | null = null;

function cleanStr(val: unknown, fallback = ''): string {
  if (typeof val === 'string') return val.trim();
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  return fallback;
}

function asBool(val: unknown, fallback = true): boolean {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'string') {
    const lower = val.trim().toLowerCase();
    if (lower === 'false' || lower === '0' || lower === 'no') return false;
    if (lower === 'true' || lower === '1' || lower === 'yes') return true;
  }
  return fallback;
}

function isRealOneSignalToken(val: unknown): val is string {
  if (typeof val !== 'string') return false;
  const s = val.trim();
  if (!s || s === 'undefined' || s === 'null') return false;
  if (s.startsWith('web_') || s.startsWith('http://') || s.startsWith('https://')) return false;
  return s.length >= 6;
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
    if (window.__egoOleOneSignalInitPromise) {
      await Promise.race([
        window.__egoOleOneSignalInitPromise,
        new Promise<void>((resolve) => window.setTimeout(resolve, 3000)),
      ]);
    }
    const scriptUrl = import.meta.env.PROD ? '/sw.js' : '/sw-push.js';
    try {
      const existing = await navigator.serviceWorker.getRegistration('/');
      if (existing) {
        const sw = existing.active || existing.waiting || existing.installing;
        const activeUrl = sw?.scriptURL || '';
        if (
          activeUrl.includes('OneSignalSDKWorker') ||
          activeUrl.endsWith('/sw.js') ||
          activeUrl.includes('dev-sw.js') ||
          activeUrl.includes('/sw-push.js')
        ) {
          void existing.update().catch(() => {});
          if (existing.active) return existing;
          const readyReg = await waitForServiceWorkerReady(4000);
          return readyReg || existing;
        }
      }
      const reg = await navigator.serviceWorker.register(scriptUrl, { scope: '/' });
      void reg.update().catch(() => {});
      const readyReg = await waitForServiceWorkerReady(5000);
      return readyReg || reg;
    } catch {
      try {
        const reg = await navigator.serviceWorker.register('/sw-push.js?v=1.2.9', { scope: '/' });
        void reg.update().catch(() => {});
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

  const extractString = (val: unknown, depth = 0): string => {
    if (depth > 4 || val == null) return '';
    if (typeof val === 'string') {
      const trimmed = val.trim();
      return trimmed === '[object Object]' ? '' : trimmed;
    }
    if (typeof val === 'number' || typeof val === 'boolean') return String(val);
    if (val instanceof Error) {
      const errMsg = val.message && val.message !== '[object Object]' ? val.message.trim() : '';
      if (errMsg) return errMsg;
      const causeMsg = extractString((val as Error & { cause?: unknown }).cause, depth + 1);
      return causeMsg || 'Push notification request failed.';
    }
    if (Array.isArray(val)) {
      const parts = val.map((item) => extractString(item, depth + 1)).filter(Boolean);
      return parts.join('; ');
    }
    if (typeof val === 'object') {
      const obj = val as Record<string, unknown>;
      const priority =
        extractString(obj.error, depth + 1) ||
        extractString(obj.message, depth + 1) ||
        extractString(obj.errors, depth + 1) ||
        extractString(obj.details, depth + 1) ||
        extractString((obj.response as Record<string, unknown> | undefined)?.data, depth + 1);
      if (priority) return priority;
      try {
        const json = JSON.stringify(obj);
        if (json && json !== '{}' && json !== '[]') return json;
      } catch {
        // ignore circular object
      }
    }
    return '';
  };

  const str = extractString(msg) || 'Push notification operation failed. Please try again.';
  if (/ONESIGNAL_REST_API_KEY/i.test(str)) {
    return 'Push Not Connected — ONESIGNAL_REST_API_KEY is missing on the server.';
  }
  if (/ONESIGNAL_APP_ID/i.test(str)) {
    return 'Push Not Connected — ONESIGNAL_APP_ID is missing on the server.';
  }
  if (
    str.includes('Unexpected token') ||
    str.includes('is not valid JSON') ||
    str.includes('The page c') ||
    str.includes('<!DOCTYPE') ||
    str.includes('<html>')
  ) {
    return 'Push Not Connected — Unable to reach the push server endpoint.';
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
    if (
      clean.startsWith('<') ||
      clean.startsWith('The page') ||
      (!clean.startsWith('{') && !clean.startsWith('['))
    ) {
      console.warn('[SafePushJson] Non-JSON payload received:', clean.slice(0, 100));
      return fallback;
    }
    return JSON.parse(clean) as T;
  } catch (err) {
    console.warn('[SafePushJson] Parse error handled safely:', err);
    return fallback;
  }
}

export function resolveConfiguredOneSignalAppId(override?: string): string {
  const fromOverride = (override || '').trim();
  if (isUuidString(fromOverride)) return fromOverride;
  const fromEnv = (import.meta.env?.VITE_ONESIGNAL_APP_ID || '').trim();
  if (isUuidString(fromEnv)) return fromEnv;
  const fromCache = (cachedPublicPushConfig?.onesignalAppId || '').trim();
  if (isUuidString(fromCache)) return fromCache;
  return fromOverride || fromEnv || fromCache || ONESIGNAL_APP_ID;
}

export function getOneSignalInitState(): {
  initialized: boolean;
  appId: string;
  error?: string;
} {
  const appId = resolveConfiguredOneSignalAppId();
  if (typeof window === 'undefined') {
    return { initialized: false, appId };
  }
  const initialized = Boolean(
    window.__egoOleOneSignalInitializedAppId || window.OneSignal?.User
  );
  return {
    initialized,
    appId: window.__egoOleOneSignalInitializedAppId || appId,
    error: initialized ? undefined : window.__egoOleOneSignalInitError,
  };
}

export function isOneSignalAllowedOrigin(): boolean {
  return true;
}

function formatOriginMismatchMessage(): string {
  if (typeof window !== 'undefined' && window.location.hostname.toLowerCase() === 'www.egooleapp.com.ng') {
    return 'Open https://egooleapp.com.ng (without www) to enable Push Notifications.';
  }
  return 'Push notifications are configured for https://egooleapp.com.ng (disabled on preview domains).';
}

export function bootstrapOneSignal(
  overrideAppId?: string,
  options?: { retryIfFailed?: boolean }
): Promise<boolean> {
  if (typeof window === 'undefined') {
    return Promise.resolve(false);
  }

  const cleanAppId = resolveConfiguredOneSignalAppId(overrideAppId);
  if (!isUuidString(cleanAppId)) {
    const errMsg = `Invalid OneSignal App ID: "${cleanAppId}". Check ONESIGNAL_APP_ID / VITE_ONESIGNAL_APP_ID.`;
    console.error('[OneSignal Init Error]', errMsg);
    window.__egoOleOneSignalInitError = errMsg;
    return Promise.resolve(false);
  }

  if (window.__egoOleOneSignalInitializedAppId || window.OneSignal?.User) {
    window.__egoOleOneSignalInitializedAppId = cleanAppId;
    window.__egoOleOneSignalInitError = undefined;
    return Promise.resolve(true);
  }

  if (!isOneSignalAllowedOrigin()) {
    const originMsg = formatOriginMismatchMessage();
    console.warn('[OneSignal Init]', originMsg, 'Current origin:', window.location.origin);
    window.__egoOleOneSignalInitError = originMsg;
    return Promise.resolve(false);
  }

  if (window.__egoOleOneSignalInitPromise) {
    if (!options?.retryIfFailed || !window.__egoOleOneSignalInitError) {
      return window.__egoOleOneSignalInitPromise;
    }
    window.__egoOleOneSignalInitPromise = undefined;
  }

  if (!('Notification' in window) || !OneSignal.Notifications.isPushSupported()) {
    const errMsg = 'This browser or preview context does not support Web Push notifications.';
    console.warn('[OneSignal Init]', errMsg);
    window.__egoOleOneSignalInitError = errMsg;
    return Promise.resolve(false);
  }

  // If a previous SDK script tag errored out and OneSignal global never attached, remove it so react-onesignal can reload it on retry
  if (window.__egoOleOneSignalInitError && !window.OneSignal) {
    const staleScript = document.getElementById('onesignal-sdk');
    if (staleScript) {
      staleScript.remove();
    }
  }

  window.__egoOleOneSignalInitError = undefined;

  const initOptions: IInitObject = {
    appId: cleanAppId,
    allowLocalhostAsSecureOrigin: true,
    path: '/',
    serviceWorkerPath: 'OneSignalSDKWorker.js',
    serviceWorkerParam: { scope: '/push/onesignal/' },
    serviceWorkerOverrideForTypical: true,
    notifyButton: {
      enable: true,
    } as IInitObject['notifyButton'],
  };

  let settled = false;
  const initPromise = new Promise<boolean>((resolve) => {
    const finish = (ok: boolean, errorMsg?: string) => {
      if (settled) return;
      settled = true;
      if (ok) {
        window.__egoOleOneSignalInitializedAppId = cleanAppId;
        window.__egoOleOneSignalInitError = undefined;
      } else {
        window.__egoOleOneSignalInitError = errorMsg || 'OneSignal initialization failed.';
      }
      resolve(ok);
    };

    const timeoutId = window.setTimeout(() => {
      const timeoutMsg = 'OneSignal SDK initialization timed out after 12s. Check network connectivity or CDN access.';
      console.warn('[OneSignal Init Warning]', timeoutMsg);
      finish(false, timeoutMsg);
    }, 12000);

    OneSignal.init(initOptions)
      .then(() => {
        window.clearTimeout(timeoutId);
        finish(true);
      })
      .catch((err) => {
        window.clearTimeout(timeoutId);
        const msg = sanitizePushErrorMessage(err);
        if (/already initialized/i.test(msg)) {
          finish(true);
          return;
        }
        if (/can only be used on/i.test(msg)) {
          const originMsg = formatOriginMismatchMessage();
          console.warn('[OneSignal Init]', msg);
          finish(false, originMsg);
          return;
        }
        console.warn('[OneSignal Init Warning]', msg, err);
        finish(false, msg);
      });

    // Monitor SDK script tag load errors directly if appended synchronously by react-onesignal
    const scriptEl = document.getElementById('onesignal-sdk');
    if (scriptEl) {
      scriptEl.addEventListener(
        'error',
        () => {
          window.clearTimeout(timeoutId);
          const loadErr = 'Failed to load OneSignal SDK script from https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js';
          console.warn('[OneSignal Init Warning]', loadErr);
          finish(false, loadErr);
        },
        { once: true }
      );
    }
  });

  window.__egoOleOneSignalInitPromise = initPromise;
  return initPromise;
}

export async function optOutOneSignalPush(): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    if (window.__egoOleOneSignalInitializedAppId || window.OneSignal?.User) {
      await OneSignal.User.PushSubscription.optOut();
    }
  } catch (err) {
    console.warn('[OneSignal OptOut Warning]', sanitizePushErrorMessage(err));
  }
}

export async function fetchSupabasePushSubscriptions(): Promise<SupabasePushSubscriptionRecord[]> {
  const res = await fetchTableRows('push_subscriptions');
  if (res.missingTable || res.error) {
    return [];
  }
  const seenTokens = new Set<string>();
  const out: SupabasePushSubscriptionRecord[] = [];
  for (const row of res.rows) {
    const payload = (row.payload && typeof row.payload === 'object'
      ? (row.payload as Record<string, unknown>)
      : {}) as Record<string, unknown>;
    const onesignalId = cleanStr(
      row.onesignal_id ??
        row.player_id ??
        row.subscription_id ??
        row.token ??
        payload.onesignal_id ??
        payload.token
    );
    if (!isRealOneSignalToken(onesignalId)) continue;
    const enabled = asBool(row.enabled ?? payload.enabled, true);
    if (!enabled) continue;
    if (seenTokens.has(onesignalId)) continue;
    seenTokens.add(onesignalId);

    const roleRaw = cleanStr(row.role ?? payload.role, 'buyer').toLowerCase();
    const role: 'buyer' | 'vendor' | 'admin' =
      roleRaw === 'vendor' || roleRaw === 'admin' ? roleRaw : 'buyer';
    const providerRaw = cleanStr(row.provider ?? payload.provider, 'onesignal').toLowerCase();
    const provider: 'onesignal' | 'webpush' | 'fcm' =
      providerRaw === 'webpush' || providerRaw === 'fcm' ? providerRaw : 'onesignal';

    out.push({
      id: cleanStr(row.id) || onesignalId,
      subscriberId: cleanStr(row.subscriber_id ?? payload.subscriber_id) || onesignalId,
      ownerId: cleanStr(row.owner_id ?? payload.owner_id) || cleanStr(row.subscriber_id) || onesignalId,
      onesignalId,
      provider,
      role,
      vendorId: cleanStr(row.vendor_id ?? payload.vendor_id) || undefined,
      state: cleanStr(row.state ?? payload.state) || undefined,
      enabled: true,
      createdAt: cleanStr(row.created_at ?? payload.created_at) || new Date().toISOString(),
    });
  }
  return out;
}

export async function fetchPublicPushConfig(forceRefresh = false): Promise<PublicPushConfig | null> {
  if (typeof window === 'undefined') return null;
  if (cachedPublicPushConfig && !forceRefresh) {
    return cachedPublicPushConfig;
  }

  let serverData: (Partial<PublicPushConfig> & { configured?: boolean; appId?: string }) | null = null;
  let fetchError: string | undefined;

  try {
    const resp = await fetch('/api/push/public-config', {
      headers: { Accept: 'application/json' },
    });
    const contentType = (resp.headers.get('content-type') || '').toLowerCase();
    if (!resp.ok) {
      fetchError = `HTTP ${resp.status} ${resp.statusText || ''}`.trim();
    } else if (!contentType.includes('application/json')) {
      fetchError = `Server returned non-JSON (${contentType || 'empty'})`;
      console.warn('[PushConfig] Expected application/json from /api/push/public-config, received:', contentType);
    } else {
      serverData = await safeParsePushJson<Partial<PublicPushConfig> | null>(resp, null);
      if (!serverData) {
        fetchError = 'Endpoint returned invalid or unparseable JSON.';
      }
    }
  } catch (err) {
    fetchError = err instanceof Error ? err.message : 'Network error reaching /api/push/public-config';
  }

  const supabaseSubs = await fetchSupabasePushSubscriptions();
  const realCount = Math.max(
    supabaseSubs.length,
    typeof serverData?.onesignalPlayers === 'number' ? serverData.onesignalPlayers : 0,
    serverData?.registeredCount ?? 0
  );

  const merged: PublicPushConfig = {
    configured: serverData?.configured ?? Boolean(serverData?.hasOneSignalRestApiKey),
    appId: serverData?.appId || serverData?.onesignalAppId || '',
    pushEnabled: serverData?.pushEnabled ?? true,
    pushProvider: (serverData?.pushProvider as PushProviderMode) || 'onesignal',
    vapidPublicKey: serverData?.vapidPublicKey || '',
    onesignalAppId: resolveConfiguredOneSignalAppId(serverData?.onesignalAppId || serverData?.appId),
    fcmVapidKey: serverData?.fcmVapidKey || '',
    hasOneSignalRestApiKey: Boolean(serverData?.hasOneSignalRestApiKey || serverData?.configured),
    onesignalKeyVerified:
      serverData?.onesignalKeyVerified ??
      Boolean(serverData?.hasOneSignalRestApiKey || serverData?.configured),
    onesignalStatusCode:
      serverData?.onesignalStatusCode || (serverData?.configured ? 'connected' : undefined),
    onesignalStatusMessage:
      serverData?.onesignalStatusMessage || (serverData?.configured ? 'Connected' : undefined),
    onesignalPlayers: serverData?.onesignalPlayers,
    serverReachable: Boolean(serverData && !fetchError),
    registeredCount: realCount,
    webPushSubscriberCount: supabaseSubs.length > 0 ? supabaseSubs.length : realCount,
    vapidReady: serverData?.vapidReady ?? true,
    routeError: fetchError,
  };
  cachedPublicPushConfig = merged;
  return merged;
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
    if (!resp.ok && resp.status !== 404) {
      const errBody = await safeParsePushJson<{ error?: unknown }>(resp, {});
      throw new Error(
        sanitizePushErrorMessage(errBody.error || `Server error (${resp.status}) saving push configuration.`)
      );
    }
    return fetchPublicPushConfig(true);
  } catch (err) {
    throw new Error(sanitizePushErrorMessage(err));
  }
}

export async function initOneSignalWebSdk(onesignalAppId: string): Promise<string> {
  const cleanAppId = resolveConfiguredOneSignalAppId(onesignalAppId);
  if (!cleanAppId || typeof window === 'undefined') {
    console.error('[OneSignal Init Error] OneSignal App ID is undefined or window is unavailable.');
    throw new Error('Push not ready, check network');
  }

  if (typeof Notification !== 'undefined' && Notification.permission === 'denied') {
    throw new Error(
      'You blocked notifications. Go to browser > Site Settings > Notifications > Allow, then click Subscribe again'
    );
  }

  const ready = await bootstrapOneSignal(cleanAppId, { retryIfFailed: true });
  const initState = getOneSignalInitState();
  if (!ready && !initState.initialized) {
    const errDetail = initState.error || window.__egoOleOneSignalInitError || 'Unknown initialization error';
    if (!isOneSignalAllowedOrigin() || /without www|preview domains/i.test(errDetail)) {
      console.warn('[OneSignal Init]', errDetail);
      throw new Error(errDetail);
    }
    console.error('[OneSignal Init Error] OneSignal SDK is not initialized:', errDetail);
    throw new Error('Push not ready, check network');
  }

  if (
    OneSignal.Notifications?.permissionNative === 'denied' ||
    (typeof Notification !== 'undefined' && Notification.permission === 'denied')
  ) {
    throw new Error(
      'You blocked notifications. Go to browser > Site Settings > Notifications > Allow, then click Subscribe again'
    );
  }

  let subId =
    OneSignal.User?.PushSubscription?.id ||
    window.OneSignal?.User?.PushSubscription?.id ||
    '';
  const currentOptedIn =
    OneSignal.User?.PushSubscription?.optedIn ??
    window.OneSignal?.User?.PushSubscription?.optedIn;
  if (isRealOneSignalToken(subId) && currentOptedIn !== false) {
    return subId.trim();
  }

  let capturedChangeId = '';
  const handleSubChange = (change: { current?: { id?: string | null } }) => {
    const nextId = change?.current?.id;
    if (isRealOneSignalToken(nextId)) {
      capturedChangeId = nextId.trim();
    }
  };

  try {
    OneSignal.User.PushSubscription.addEventListener('change', handleSubChange);
  } catch (err) {
    console.warn('[OneSignal Listener Warning]', sanitizePushErrorMessage(err));
  }

  try {
    for (let attempt = 1; attempt <= 2; attempt++) {
      const hasNativePerm =
        (typeof Notification !== 'undefined' && Notification.permission === 'granted') ||
        OneSignal.Notifications?.permission === true;

      if (!hasNativePerm) {
        let permGranted = false;
        try {
          permGranted = Boolean(await OneSignal.Notifications.requestPermission());
        } catch (permErr) {
          console.error('[OneSignal Permission Error]', sanitizePushErrorMessage(permErr), permErr);
        }

        const nowNativePerm =
          typeof Notification !== 'undefined'
            ? Notification.permission
            : OneSignal.Notifications?.permissionNative || 'default';

        if (nowNativePerm === 'denied') {
          throw new Error(
            'You blocked notifications. Go to browser > Site Settings > Notifications > Allow, then click Subscribe again'
          );
        }

        if (!permGranted && nowNativePerm !== 'granted' && OneSignal.Notifications?.permission !== true) {
          throw new Error('Please tap Allow on your browser prompt to turn ON push notifications.');
        }
      }

      try {
        await Promise.race([
          OneSignal.User.PushSubscription.optIn(),
          new Promise<void>((resolve) => window.setTimeout(resolve, 6000)),
        ]);
      } catch (optInErr) {
        console.error('[OneSignal OptIn Error]', sanitizePushErrorMessage(optInErr), optInErr);
      }

      if (typeof Notification !== 'undefined' && Notification.permission === 'denied') {
        throw new Error(
          'You blocked notifications. Go to browser > Site Settings > Notifications > Allow, then click Subscribe again'
        );
      }

      let resolvedId =
        capturedChangeId ||
        OneSignal.User?.PushSubscription?.id ||
        window.OneSignal?.User?.PushSubscription?.id ||
        '';
      for (let poll = 0; poll < 28 && !isRealOneSignalToken(resolvedId); poll++) {
        await new Promise((r) => window.setTimeout(r, 350));
        resolvedId =
          capturedChangeId ||
          OneSignal.User?.PushSubscription?.id ||
          window.OneSignal?.User?.PushSubscription?.id ||
          '';
      }

      if (isRealOneSignalToken(resolvedId)) {
        subId = resolvedId.trim();
        break;
      }

      if (attempt === 1) {
        await new Promise((r) => window.setTimeout(r, 800));
      }
    }
  } finally {
    try {
      OneSignal.User.PushSubscription.removeEventListener('change', handleSubChange);
    } catch {
      // ignore cleanup error
    }
  }

  if (!isRealOneSignalToken(subId)) {
    console.error('[OneSignal Subscription Error] PushSubscription.id remained empty after optIn.', {
      appId: cleanAppId,
      permission: typeof Notification !== 'undefined' ? Notification.permission : 'unknown',
      osPermission: OneSignal.Notifications?.permission,
      optedIn: OneSignal.User?.PushSubscription?.optedIn,
      initError: window.__egoOleOneSignalInitError,
    });
    throw new Error('Push not ready, check network');
  }
  return subId.trim();
}

async function saveOneSignalSubscriptionToSupabase(params: {
  onesignalId: string;
  subscriberId: string;
  ownerId: string;
  role: 'buyer' | 'vendor' | 'admin';
  vendorId?: string;
  state?: string;
}): Promise<number> {
  const token = params.onesignalId.trim();
  if (!isRealOneSignalToken(token)) {
    throw new Error('Push not ready, check network');
  }

  const nowIso = new Date().toISOString();
  const rowId = isUuidString(token) ? token.toLowerCase() : toDeterministicUuid(token);

  const rowPayload: Record<string, unknown> = {
    id: rowId,
    subscriber_id: params.subscriberId || token,
    owner_id: params.ownerId || params.subscriberId || token,
    onesignal_id: token,
    player_id: token,
    subscription_id: token,
    token,
    provider: 'onesignal',
    role: params.role || 'buyer',
    vendor_id: params.vendorId || '',
    state: params.state || '',
    enabled: true,
    created_at: nowIso,
    updated_at: nowIso,
    payload: {
      subscriber_id: params.subscriberId || token,
      owner_id: params.ownerId || params.subscriberId || token,
      onesignal_id: token,
      provider: 'onesignal',
      role: params.role || 'buyer',
      vendor_id: params.vendorId || '',
      state: params.state || '',
      enabled: true,
    },
  };

  await upsertResilient('push_subscriptions', rowPayload);

  // Best-effort sync with local Express endpoint if running
  try {
    await fetch('/api/push/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        subscriberId: params.subscriberId,
        ownerId: params.ownerId,
        provider: 'onesignal',
        token,
        role: params.role,
        vendorId: params.vendorId,
        state: params.state,
        enabled: true,
      }),
    });
  } catch {
    // Non-blocking
  }

  const subs = await fetchSupabasePushSubscriptions();
  return Math.max(subs.length, 1);
}

async function obtainAndRegisterBrowserPushSubscription(
  params: {
    subscriberId: string;
    ownerId: string;
    role: 'buyer' | 'vendor' | 'admin';
    vendorId?: string;
    state?: string;
    overrideOneSignalAppId?: string;
    overrideFcmVapidKey?: string;
  },
  options: { throwOnMissingId: boolean }
): Promise<SubscribePushResult | null> {
  const effectiveOneSignalAppId = resolveConfiguredOneSignalAppId(params.overrideOneSignalAppId);

  let oneSignalToken = '';
  try {
    oneSignalToken = await initOneSignalWebSdk(effectiveOneSignalAppId);
  } catch (err) {
    if (options.throwOnMissingId) {
      throw err instanceof Error ? err : new Error('Push not ready, check network');
    }
    return null;
  }

  if (!isRealOneSignalToken(oneSignalToken)) {
    if (options.throwOnMissingId) {
      throw new Error('Push not ready, check network');
    }
    return null;
  }

  try {
    OneSignal.User.addTags({
      role: params.role || 'buyer',
      ...(params.state ? { state: params.state } : {}),
    });
  } catch {
    // Non-blocking tagging
  }

  const totalCount = await saveOneSignalSubscriptionToSupabase({
    onesignalId: oneSignalToken,
    subscriberId: params.subscriberId,
    ownerId: params.ownerId,
    role: params.role,
    vendorId: params.vendorId,
    state: params.state,
  });

  if (cachedPublicPushConfig) {
    cachedPublicPushConfig = {
      ...cachedPublicPushConfig,
      registeredCount: totalCount,
      webPushSubscriberCount: totalCount,
    };
  }

  return {
    granted: true,
    token: oneSignalToken,
    provider: 'onesignal',
    subscriptionSaved: true,
    registeredCount: totalCount,
    webPushSubscriberCount: totalCount,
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
    return { granted: false, token: '', provider: 'onesignal', subscriptionSaved: false };
  }

  const result = await obtainAndRegisterBrowserPushSubscription(params, {
    throwOnMissingId: true,
  });

  if (!result || !isRealOneSignalToken(result.token)) {
    throw new Error('Push not ready, check network');
  }
  return result;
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
  try {
    return await obtainAndRegisterBrowserPushSubscription(params, {
      throwOnMissingId: false,
    });
  } catch {
    return null;
  }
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
  if (window.__egoOleOneSignalInitPromise) {
    await Promise.race([
      window.__egoOleOneSignalInitPromise,
      new Promise<void>((resolve) => window.setTimeout(resolve, 2500)),
    ]);
  }
  const permission = Notification.permission;
  const oneSignalId = OneSignal.User?.PushSubscription?.id;
  const optedIn = OneSignal.User?.PushSubscription?.optedIn;
  if (permission === 'granted' && isRealOneSignalToken(oneSignalId) && optedIn !== false) {
    return {
      supported: true,
      permission,
      hasSubscription: true,
      endpoint: oneSignalId,
    };
  }
  const pushSupported =
    'serviceWorker' in navigator && ('PushManager' in window || OneSignal.Notifications.isPushSupported());
  return {
    supported: pushSupported,
    permission,
    hasSubscription: false,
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
    if (isRealOneSignalToken(params.token)) {
      const rowId = isUuidString(params.token)
        ? params.token.toLowerCase()
        : toDeterministicUuid(params.token);
      await updateResilient('push_subscriptions', rowId, {
        enabled: params.enabled,
        updated_at: new Date().toISOString(),
      }).catch(() => undefined);
    }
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
    }).catch(() => undefined);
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
  const cleanTitle = formatPushNotificationTitle(params.title);
  const cleanBody = formatPushNotificationBody(params.body);
  // Single small EGO OLE logo on the left ONLY (no image / largeIcon / badge to prevent double logo)
  const options: NotificationOptions = {
    body: cleanBody,
    icon: '/icon-512.png',
    tag: params.tag || 'ego-ole-alert',
    data: { url: canonicalUrl },
  };

  if (reg && 'showNotification' in reg) {
    try {
      await reg.showNotification(cleanTitle, options);
      return true;
    } catch {
      // Fallback below
    }
  }

  try {
    const n = new Notification(cleanTitle, options);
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

// ---------------------------------------------------------------------------
// Supabase Push Messages (31 Preloaded Messages) + Push Logs Helpers
// ---------------------------------------------------------------------------

function normalizeCategoryKey(raw: unknown): PushCategoryKey {
  const s = cleanStr(raw).toLowerCase();
  if (
    s === 'launch_daily' ||
    s === 'products_prices' ||
    s === 'delivery_orders' ||
    s === 'services_system' ||
    s === 'christmas_seasonal'
  ) {
    return s;
  }
  if (s.includes('product') || s.includes('price') || s.includes('market')) {
    return 'products_prices';
  }
  if (s.includes('deliver') || s.includes('order')) return 'delivery_orders';
  if (s.includes('service') || s.includes('system') || s.includes('welcome')) {
    return 'services_system';
  }
  if (s.includes('christ') || s.includes('season') || s.includes('festive')) {
    return 'christmas_seasonal';
  }
  return 'launch_daily';
}

function normalizeAudience(raw: unknown): PushAudience {
  const s = cleanStr(raw, 'all').toLowerCase();
  if (
    s === 'all' ||
    s === 'buyers' ||
    s === 'vendors' ||
    s === 'anambra' ||
    s === 'enugu' ||
    s === 'imo' ||
    s === 'abia' ||
    s === 'ebonyi'
  ) {
    return s;
  }
  return 'all';
}

function normalizeRepeatFrequency(raw: unknown): PushRepeatFrequency {
  const s = cleanStr(raw, 'once').toLowerCase();
  if (s === 'daily' || s === 'weekly') return s;
  return 'once';
}

function normalizeTriggerType(raw: unknown): PushNotificationTemplate['triggerType'] {
  const s = cleanStr(raw).toLowerCase();
  if (s === 'auto_schedule' || s === 'auto_event') return s;
  return 'manual';
}

function categoryDefaultLabel(cat: PushCategoryKey): string {
  switch (cat) {
    case 'launch_daily':
      return 'A. LAUNCH / DAILY';
    case 'products_prices':
      return 'B. PRODUCTS & PRICES';
    case 'delivery_orders':
      return 'C. DELIVERY & ORDERS';
    case 'services_system':
      return 'D. SERVICES & SYSTEM';
    case 'christmas_seasonal':
      return 'E. CHRISTMAS & SEASONAL';
  }
}

function serializeTemplateToPushMessageRow(
  tmpl: PushNotificationTemplate
): Record<string, unknown> {
  const nowIso = new Date().toISOString();
  return {
    id: tmpl.id,
    template_id: tmpl.id,
    number: tmpl.number,
    category: tmpl.category,
    category_label: tmpl.categoryLabel,
    title: tmpl.title,
    message: tmpl.message,
    body: tmpl.message,
    audience: tmpl.defaultAudience,
    default_audience: tmpl.defaultAudience,
    trigger_type: tmpl.triggerType,
    trigger_label: tmpl.triggerLabel,
    schedule_description: tmpl.scheduleDescription,
    enabled: tmpl.enabled,
    image_url: tmpl.imageUrl || '',
    created_at: nowIso,
    updated_at: nowIso,
    payload: {
      template_id: tmpl.id,
      number: tmpl.number,
      category: tmpl.category,
      category_label: tmpl.categoryLabel,
      default_audience: tmpl.defaultAudience,
      trigger_type: tmpl.triggerType,
      trigger_label: tmpl.triggerLabel,
      schedule_description: tmpl.scheduleDescription,
      image_url: tmpl.imageUrl || '',
    },
  };
}

function normalizePushMessageRow(
  row: Record<string, unknown>,
  index: number
): PushNotificationTemplate {
  const payload =
    row.payload && typeof row.payload === 'object'
      ? (row.payload as Record<string, unknown>)
      : {};
  const rowId = cleanStr(row.id);
  const rawTemplateId = cleanStr(row.template_id ?? payload.template_id);
  const matchedMeta =
    PRELOADED_PUSH_TEMPLATES.find(
      (t) => t.id === rawTemplateId || t.id === rowId || toDeterministicUuid(t.id) === rowId
    ) || undefined;

  const id = rawTemplateId || matchedMeta?.id || rowId || `msg_${index + 1}`;
  const number = Number(row.number ?? payload.number ?? matchedMeta?.number ?? index + 1);
  const category = normalizeCategoryKey(
    row.category ?? payload.category ?? matchedMeta?.category
  );

  return {
    id,
    number: Number.isFinite(number) ? number : index + 1,
    category,
    categoryLabel:
      cleanStr(row.category_label ?? payload.category_label) ||
      matchedMeta?.categoryLabel ||
      categoryDefaultLabel(category),
    title: formatPushNotificationTitle(cleanStr(row.title) || matchedMeta?.title),
    message: formatPushNotificationBody(
      cleanStr(row.message ?? row.body) || matchedMeta?.message || ''
    ),
    defaultAudience: normalizeAudience(
      row.default_audience ?? row.audience ?? payload.default_audience ?? matchedMeta?.defaultAudience
    ),
    triggerType: normalizeTriggerType(
      row.trigger_type ?? payload.trigger_type ?? matchedMeta?.triggerType
    ),
    triggerLabel:
      cleanStr(row.trigger_label ?? payload.trigger_label) ||
      matchedMeta?.triggerLabel ||
      'Manual Sender',
    scheduleDescription:
      cleanStr(row.schedule_description ?? payload.schedule_description) ||
      matchedMeta?.scheduleDescription ||
      '',
    enabled: asBool(row.enabled, true),
    imageUrl: cleanStr(row.image_url ?? payload.image_url) || undefined,
  };
}

export async function fetchAndSeedPushMessages(): Promise<PushNotificationTemplate[]> {
  const res = await fetchTableRows('push_messages');
  if (res.missingTable || res.error) {
    throw new Error(sanitizePushErrorMessage(res.error || 'Failed to read push_messages table.'));
  }

  let rows = res.rows;
  const existingById = new Map<string, Record<string, unknown>>();
  for (const r of rows) {
    const payload =
      r.payload && typeof r.payload === 'object' ? (r.payload as Record<string, unknown>) : {};
    const tid = cleanStr(r.template_id ?? payload.template_id ?? r.id);
    if (tid) existingById.set(tid, r);
  }

  const missingTemplates = PRELOADED_PUSH_TEMPLATES.filter((t) => !existingById.has(t.id));
  if (rows.length === 0 || missingTemplates.length > 0) {
    const seedPayloads = (rows.length === 0 ? PRELOADED_PUSH_TEMPLATES : missingTemplates).map(
      serializeTemplateToPushMessageRow
    );
    await upsertResilient('push_messages', seedPayloads).catch(() => undefined);
    const recheck = await fetchTableRows('push_messages');
    if (!recheck.error && recheck.rows.length > 0) {
      rows = recheck.rows;
    }
  }

  // Merge strictly onto the 31 new EGO OLE templates (tpl_01..tpl_31) so legacy rows never crowd UI
  const validIds = new Set(PRELOADED_PUSH_TEMPLATES.map((t) => t.id));
  const normalizedRows = rows
    .map((r, i) => normalizePushMessageRow(r, i))
    .filter((t) => validIds.has(t.id));

  if (normalizedRows.length === 0) {
    return [...PRELOADED_PUSH_TEMPLATES];
  }

  const normMap = new Map(normalizedRows.map((t) => [t.id, t]));

  return PRELOADED_PUSH_TEMPLATES.map((base) => {
    const saved = normMap.get(base.id);
    if (!saved) return base;
    const isStaleCopy = isLegacyPushTemplateCopy(saved.title, saved.message);
    if (isStaleCopy) {
      // Automatically upgrade legacy push copy to the clean "EGO OLE:" format
      void upsertResilient(
        'push_messages',
        serializeTemplateToPushMessageRow({ ...base, enabled: saved.enabled })
      ).catch(() => undefined);
    }
    return {
      ...base,
      title: isStaleCopy ? base.title : formatPushNotificationTitle(saved.title || base.title),
      message: isStaleCopy ? base.message : formatPushNotificationBody(saved.message || base.message),
      defaultAudience: saved.defaultAudience || base.defaultAudience,
      enabled: typeof saved.enabled === 'boolean' ? saved.enabled : base.enabled,
      imageUrl: saved.imageUrl || base.imageUrl,
    };
  }).sort((a, b) => a.number - b.number);
}

export interface PushLogRecordNormalized extends ScheduledPushRecord {
  targetUrl?: string;
  triggerKey?: string;
  repeat?: PushRepeatFrequency;
  targetState?: string;
}

function normalizePushLogRow(row: Record<string, unknown>, index: number): PushLogRecordNormalized {
  const payload =
    row.payload && typeof row.payload === 'object'
      ? (row.payload as Record<string, unknown>)
      : {};
  const rawStatus = cleanStr(row.status ?? payload.status, 'Sent').toLowerCase();
  const status: ScheduledPushStatus =
    rawStatus === 'scheduled'
      ? 'Scheduled'
      : rawStatus === 'cancelled' || rawStatus === 'canceled'
      ? 'Cancelled'
      : rawStatus === 'failed'
      ? 'Failed'
      : 'Sent';

  const deliveredCount = Number(row.delivered_count ?? payload.delivered_count ?? 0) || 0;
  const onesignalSent = Number(row.onesignal_sent ?? payload.onesignal_sent ?? deliveredCount) || 0;
  const webPushSent = Number(row.web_push_sent ?? payload.web_push_sent ?? 0) || 0;
  const createdAt =
    cleanStr(row.created_at ?? payload.created_at) || new Date().toISOString();
  const scheduledFor =
    cleanStr(row.scheduled_for ?? payload.scheduled_for) || createdAt;
  const sentAt =
    cleanStr(row.sent_at ?? payload.sent_at) ||
    (status !== 'Scheduled' && status !== 'Cancelled' ? createdAt : undefined);
  const audience = normalizeAudience(row.audience ?? payload.audience);
  const repeat = normalizeRepeatFrequency(row.repeat ?? payload.repeat);
  const targetState =
    cleanStr(row.target_state ?? payload.target_state) || audienceToStateLabel(audience);

  return {
    id: cleanStr(row.id) || `log_${index}_${Date.now()}`,
    templateId: cleanStr(row.template_id ?? payload.template_id ?? row.message_id) || undefined,
    title: formatPushNotificationTitle(cleanStr(row.title ?? payload.title)),
    message: formatPushNotificationBody(cleanStr(row.message ?? row.body ?? payload.message) || ''),
    audience,
    targetState,
    repeat,
    imageUrl: cleanStr(row.image_url ?? payload.image_url) || undefined,
    targetUrl: cleanStr(row.target_url ?? payload.target_url) || undefined,
    status,
    scheduledFor,
    createdAt,
    sentAt,
    openRate:
      cleanStr(row.open_rate ?? payload.open_rate) ||
      (status === 'Scheduled'
        ? 'Scheduled'
        : status === 'Cancelled'
        ? 'Cancelled'
        : `${deliveredCount} sent`),
    deliveredCount,
    onesignalSent,
    webPushSent,
    error: cleanStr(row.error ?? payload.error) || undefined,
    triggerKey: cleanStr(row.trigger_key ?? payload.trigger_key) || undefined,
  };
}

export async function fetchPushLogs(): Promise<PushLogRecordNormalized[]> {
  const res = await fetchTableRows('push_logs');
  if (res.missingTable || res.error) {
    return [];
  }
  return res.rows
    .map((r, i) => normalizePushLogRow(r, i))
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

const resolvedPushMessageIdCache = new Map<string, string>();

function isForeignKeyConstraintError(err: unknown): boolean {
  if (!err) return false;
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  return (
    code === '23503' ||
    msg.includes('foreign key constraint') ||
    msg.includes('push_logs_message_id_fkey')
  );
}

function findMatchingPushMessageId(
  rows: Record<string, unknown>[],
  templateId: string
): string | null {
  const uuidCandidate = isUuidString(templateId)
    ? templateId.toLowerCase()
    : toDeterministicUuid(templateId);

  for (const r of rows) {
    const payload =
      r.payload && typeof r.payload === 'object' ? (r.payload as Record<string, unknown>) : {};
    const rowId = cleanStr(r.id);
    const rowTemplateId = cleanStr(r.template_id ?? payload.template_id);
    if (
      rowId === templateId ||
      rowId.toLowerCase() === uuidCandidate ||
      rowTemplateId === templateId ||
      rowTemplateId.toLowerCase() === uuidCandidate
    ) {
      return rowId || null;
    }
  }
  return null;
}

async function ensurePushMessageExists(
  templateId: string,
  fallback: {
    title: string;
    message: string;
    audience: PushAudience;
    imageUrl?: string;
    targetUrl?: string;
  }
): Promise<string | null> {
  const cleanId = templateId.trim();
  if (!cleanId) return null;

  const cached = resolvedPushMessageIdCache.get(cleanId);
  if (cached) return cached;

  // 1. Check if the template already exists in push_messages (works for both text & uuid PKs)
  try {
    const existingRes = await fetchTableRows('push_messages');
    if (!existingRes.error && existingRes.rows.length > 0) {
      const existingId = findMatchingPushMessageId(existingRes.rows, cleanId);
      if (existingId) {
        resolvedPushMessageIdCache.set(cleanId, existingId);
        return existingId;
      }
    }
  } catch {
    // Proceed to upsert attempt
  }

  // 2. Option 2: Insert the template into push_messages first before writing push_logs
  const uuidCandidate = isUuidString(cleanId)
    ? cleanId.toLowerCase()
    : toDeterministicUuid(cleanId);
  const matchedTemplate = PRELOADED_PUSH_TEMPLATES.find(
    (t) => t.id === cleanId || toDeterministicUuid(t.id) === uuidCandidate
  );
  const templateToInsert: PushNotificationTemplate = matchedTemplate || {
    id: cleanId,
    number: 0,
    category: 'services_system',
    categoryLabel: 'D. SERVICES & SYSTEM',
    title: (fallback.title || 'EGO OLE').replace(/EGO OLE\?/gi, 'EGO OLE'),
    message: fallback.message || '',
    defaultAudience: fallback.audience || 'all',
    triggerType: 'manual',
    triggerLabel: 'Manual Sender',
    scheduleDescription: '',
    enabled: true,
    imageUrl: fallback.imageUrl,
  };

  try {
    const savedRows = await upsertResilient(
      'push_messages',
      serializeTemplateToPushMessageRow(templateToInsert)
    );
    const savedId = cleanStr(savedRows[0]?.id);
    if (savedId) {
      resolvedPushMessageIdCache.set(cleanId, savedId);
      return savedId;
    }

    // Re-read once in case RLS hid the returning row
    const recheck = await fetchTableRows('push_messages');
    if (!recheck.error && recheck.rows.length > 0) {
      const foundId = findMatchingPushMessageId(recheck.rows, cleanId);
      if (foundId) {
        resolvedPushMessageIdCache.set(cleanId, foundId);
        return foundId;
      }
    }
  } catch (err) {
    console.warn(
      '[push_messages ensure skipped]',
      sanitizePushErrorMessage(err)
    );
  }

  return null;
}

async function savePushLogToSupabase(record: PushLogRecordNormalized): Promise<void> {
  const dbId = isUuidString(record.id) ? record.id.toLowerCase() : toDeterministicUuid(record.id);

  // Ensure parent template row exists in push_messages first and use its exact DB id (or null)
  let resolvedMessageId: string | null = null;
  if (record.templateId) {
    resolvedMessageId = await ensurePushMessageExists(record.templateId, {
      title: record.title,
      message: record.message,
      audience: record.audience,
      imageUrl: record.imageUrl,
      targetUrl: record.targetUrl,
    });
  }

  const basePayload: Record<string, unknown> = {
    id: dbId,
    message_id: resolvedMessageId,
    template_id: record.templateId || null,
    title: record.title,
    message: record.message,
    body: record.message,
    audience: record.audience,
    image_url: record.imageUrl || null,
    target_url: record.targetUrl || '/',
    status: record.status,
    scheduled_for: record.scheduledFor,
    sent_at: record.sentAt || null,
    delivered_count: record.deliveredCount ?? 0,
    onesignal_sent: record.onesignalSent ?? 0,
    web_push_sent: record.webPushSent ?? 0,
    open_rate:
      record.openRate ||
      (record.status === 'Scheduled' ? 'Scheduled' : `${record.deliveredCount ?? 0} sent`),
    trigger_key: record.triggerKey || null,
    error: record.error || null,
    created_at: record.createdAt,
    payload: {
      template_id: record.templateId,
      title: record.title,
      message: record.message,
      audience: record.audience,
      target_state: record.targetState || audienceToStateLabel(record.audience),
      repeat: record.repeat || 'once',
      image_url: record.imageUrl,
      target_url: record.targetUrl,
      status: record.status,
      scheduled_for: record.scheduledFor,
      sent_at: record.sentAt,
      delivered_count: record.deliveredCount ?? 0,
      onesignal_sent: record.onesignalSent ?? 0,
      web_push_sent: record.webPushSent ?? 0,
      open_rate: record.openRate,
      trigger_key: record.triggerKey,
      error: record.error,
      created_at: record.createdAt,
    },
  };

  try {
    await upsertResilient('push_logs', basePayload);
  } catch (err) {
    // Safe fallback if push_logs_message_id_fkey points to a different table (e.g. messages) or stale cache
    if (isForeignKeyConstraintError(err)) {
      if (record.templateId) {
        resolvedPushMessageIdCache.delete(record.templateId.trim());
      }
      console.warn(
        '[push_logs FK fallback] Retrying log insert with message_id=null while preserving template_id.'
      );
      await upsertResilient('push_logs', {
        ...basePayload,
        message_id: null,
      });
      return;
    }
    throw err;
  }
}

function matchSubscriptionAudience(
  sub: SupabasePushSubscriptionRecord,
  audience: string
): boolean {
  const aud = (audience || 'all').toLowerCase().trim();
  if (aud === 'all') return true;
  if (aud === 'buyers') return sub.role === 'buyer';
  if (aud === 'vendors') return sub.role === 'vendor';
  if (sub.state) return sub.state.toLowerCase() === aud;
  return true;
}

async function dispatchViaApiAndLog(params: {
  id?: string;
  title: string;
  message: string;
  audience: string;
  url?: string;
  imageUrl?: string;
  templateId?: string;
  triggerKey?: string;
  recipientSubscriberId?: string;
  recipientVendorId?: string;
  recipientRole?: 'buyer' | 'vendor' | 'admin';
  preloadedSubscriptions?: SupabasePushSubscriptionRecord[];
  requireActiveSubscription?: boolean;
}): Promise<{
  ok: boolean;
  record: PushLogRecordNormalized;
  deliveredCount: number;
  onesignalSent: number;
  webPushSent: number;
  eligibleSubscribers: number;
  targetUrl: string;
  error?: string;
}> {
  const targetUrl = params.url || '/markets';
  const nowIso = new Date().toISOString();
  const recordId = params.id || `push_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  const allSubs = params.preloadedSubscriptions ?? (await fetchSupabasePushSubscriptions());
  const matchingSubs = allSubs.filter((s) => {
    if (!s.enabled || !isRealOneSignalToken(s.onesignalId)) return false;
    if (params.recipientSubscriberId && s.subscriberId !== params.recipientSubscriberId && s.ownerId !== params.recipientSubscriberId) {
      return false;
    }
    if (params.recipientVendorId && s.vendorId !== params.recipientVendorId && s.ownerId !== params.recipientVendorId) {
      return false;
    }
    if (params.recipientRole && s.role !== params.recipientRole) {
      return false;
    }
    return matchSubscriptionAudience(s, params.audience);
  });

  const subscriptionIds = Array.from(new Set(matchingSubs.map((s) => s.onesignalId)));

  if (subscriptionIds.length === 0 && params.requireActiveSubscription) {
    const errText = 'No subscribed devices found in push_subscriptions. Tap Subscribe This Device first.';
    const failedRecord: PushLogRecordNormalized = {
      id: recordId,
      templateId: params.templateId,
      title: params.title,
      message: params.message,
      audience: normalizeAudience(params.audience),
      imageUrl: params.imageUrl,
      targetUrl,
      status: 'Failed',
      scheduledFor: nowIso,
      createdAt: nowIso,
      sentAt: nowIso,
      openRate: '0 sent',
      deliveredCount: 0,
      onesignalSent: 0,
      webPushSent: 0,
      error: errText,
      triggerKey: params.triggerKey,
    };
    await savePushLogToSupabase(failedRecord).catch(() => undefined);
    return {
      ok: false,
      record: failedRecord,
      deliveredCount: 0,
      onesignalSent: 0,
      webPushSent: 0,
      eligibleSubscribers: 0,
      targetUrl,
      error: errText,
    };
  }

  let ok = false;
  let onesignalSent = 0;
  let webPushSent = 0;
  let deliveredCount = 0;
  let errText: string | undefined;

  try {
    const formattedTitle = formatPushNotificationTitle(params.title);
    const formattedMessage = formatPushNotificationBody(params.message);
    const payloadBody = JSON.stringify({
      title: formattedTitle,
      message: formattedMessage,
      body: formattedMessage,
      audience: params.audience,
      url: targetUrl,
      targetUrl,
      templateId: params.templateId,
      subscriptionIds,
    });

    let resp = await fetch('/api/push/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: payloadBody,
    });

    if (resp.status === 404 || resp.status === 405) {
      resp = await fetch('/api/send-push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: payloadBody,
      });
    }

    const data = await safeParsePushJson<Record<string, unknown> | null>(resp, null);
    if (!data) {
      ok = false;
      errText = `Push API returned HTTP ${resp.status} without valid JSON.`;
    } else if (!resp.ok || data.ok === false) {
      ok = false;
      errText = sanitizePushErrorMessage(
        data.error ?? data.errors ?? data.message ?? `Push API failed (HTTP ${resp.status})`
      );
    } else {
      ok = true;
      onesignalSent = Number(data.onesignalSent) || 0;
      webPushSent = Number(data.webPushSent) || 0;
      deliveredCount = Number(data.deliveredCount ?? onesignalSent + webPushSent) || 0;
      if (data.warning) {
        errText = sanitizePushErrorMessage(data.warning);
      }
    }
  } catch (err) {
    ok = false;
    errText = sanitizePushErrorMessage(err);
  }

  const logRecord: PushLogRecordNormalized = {
    id: recordId,
    templateId: params.templateId,
    title: params.title,
    message: params.message,
    audience: normalizeAudience(params.audience),
    imageUrl: params.imageUrl,
    targetUrl,
    status: ok ? 'Sent' : 'Failed',
    scheduledFor: nowIso,
    createdAt: nowIso,
    sentAt: nowIso,
    openRate: deliveredCount > 0 ? `${deliveredCount} sent` : '0 sent',
    deliveredCount,
    onesignalSent,
    webPushSent,
    error: errText,
    triggerKey: params.triggerKey,
  };

  await savePushLogToSupabase(logRecord);

  return {
    ok,
    record: logRecord,
    deliveredCount,
    onesignalSent,
    webPushSent,
    eligibleSubscribers: subscriptionIds.length,
    targetUrl,
    error: errText,
  };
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
  isTestPush?: boolean;
}): Promise<{ webPushSent: number; onesignalSent: number }> {
  const canonicalUrl = buildPublicAppUrl(params.url || '/');
  const res = await dispatchViaApiAndLog({
    title: params.title,
    message: params.body,
    audience: params.recipientRole === 'vendor' ? 'vendors' : params.recipientRole === 'buyer' ? 'buyers' : 'all',
    url: params.url || canonicalUrl,
    imageUrl: params.image,
    recipientSubscriberId: params.recipientSubscriberId,
    recipientVendorId: params.recipientVendorId,
    recipientRole: params.recipientRole,
    requireActiveSubscription: Boolean(params.isTestPush),
  });

  if (!res.ok) {
    if (params.isTestPush) {
      throw new Error(sanitizePushErrorMessage(res.error || 'Failed to send test push notification.'));
    }
    if (params.fallbackLocalPreview) {
      await showServiceWorkerNotificationPreview({
        title: params.title,
        body: params.body,
        url: params.url,
        tag: params.tag,
      });
    }
  }

  return {
    webPushSent: res.webPushSent,
    onesignalSent: res.onesignalSent,
  };
}

export async function fetchPushSystemData(): Promise<{
  templates: PushNotificationTemplate[];
  scheduled: PushLogRecordNormalized[];
  history: PushLogRecordNormalized[];
  config: PublicPushConfig;
  error?: string;
} | null> {
  try {
    const [templates, logs, subscriptions, pubConfig] = await Promise.all([
      fetchAndSeedPushMessages(),
      fetchPushLogs(),
      fetchSupabasePushSubscriptions(),
      fetchPublicPushConfig(true),
    ]);

    const scheduled = logs.filter((item) => item.status === 'Scheduled');
    const subCount = Math.max(subscriptions.length, pubConfig?.registeredCount ?? 0);

    const config: PublicPushConfig = pubConfig || {
      configured: false,
      appId: resolveConfiguredOneSignalAppId(),
      pushEnabled: true,
      pushProvider: 'onesignal',
      vapidPublicKey: '',
      fcmVapidKey: '',
      onesignalAppId: resolveConfiguredOneSignalAppId(),
      hasOneSignalRestApiKey: false,
      serverReachable: false,
      registeredCount: subCount,
      webPushSubscriberCount: subscriptions.length > 0 ? subscriptions.length : subCount,
      vapidReady: true,
    };

    return {
      templates,
      scheduled,
      history: logs,
      config: {
        ...config,
        registeredCount: subCount,
        webPushSubscriberCount: subscriptions.length > 0 ? subscriptions.length : subCount,
      },
    };
  } catch (err) {
    const errText = sanitizePushErrorMessage(err);

    if (typeof window !== 'undefined') {
      try {
        const resp = await fetch('/api/push/system', {
          headers: { Accept: 'application/json' },
        });
        if (resp.ok) {
          const localData = await safeParsePushJson<{
            templates?: PushNotificationTemplate[];
            scheduled?: PushLogRecordNormalized[];
            history?: PushLogRecordNormalized[];
            config?: PublicPushConfig;
          } | null>(resp, null);
          if (localData && localData.config) {
            return {
              templates: Array.isArray(localData.templates) ? localData.templates : [],
              scheduled: Array.isArray(localData.scheduled) ? localData.scheduled : [],
              history: Array.isArray(localData.history) ? localData.history : [],
              config: { ...localData.config, serverReachable: true },
            };
          }
        }
      } catch {
        // ignore fallback failure
      }
    }

    console.warn('[PushSystem Fetch Warning]', errText);
    return {
      templates: [],
      scheduled: [],
      history: [],
      config: {
        configured: false,
        appId: resolveConfiguredOneSignalAppId(),
        pushEnabled: true,
        pushProvider: 'onesignal',
        vapidPublicKey: '',
        fcmVapidKey: '',
        onesignalAppId: resolveConfiguredOneSignalAppId(),
        hasOneSignalRestApiKey: false,
        onesignalKeyVerified: false,
        onesignalStatusCode: 'network_error',
        onesignalStatusMessage: errText,
        serverReachable: false,
        registeredCount: 0,
        webPushSubscriberCount: 0,
        vapidReady: true,
      },
      error: errText,
    };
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
  record?: PushLogRecordNormalized;
  error?: string;
  onesignalSent?: number;
  webPushSent?: number;
  webPushFailed?: number;
  deliveredCount?: number;
  eligibleSubscribers?: number;
  targetUrl?: string;
}> {
  try {
    const res = await dispatchViaApiAndLog({
      title: params.title,
      message: params.message,
      audience: params.audience,
      imageUrl: params.imageUrl,
      templateId: params.templateId,
      url: params.url || '/markets',
      requireActiveSubscription: false,
    });
    return {
      ok: res.ok,
      record: res.record,
      error: res.ok ? undefined : res.error,
      onesignalSent: res.onesignalSent,
      webPushSent: res.webPushSent,
      webPushFailed: res.ok ? 0 : 1,
      deliveredCount: res.deliveredCount,
      eligibleSubscribers: res.eligibleSubscribers,
      targetUrl: res.targetUrl,
    };
  } catch (err) {
    console.warn('[PushSend Exception]', sanitizePushErrorMessage(err));
    return { ok: false, error: sanitizePushErrorMessage(err) };
  }
}

export async function schedulePushNotification(params: {
  title: string;
  message: string;
  audience: string;
  scheduledFor: string;
  repeat?: PushRepeatFrequency;
  targetState?: string;
  imageUrl?: string;
  templateId?: string;
  url?: string;
}): Promise<{ ok: boolean; record?: PushLogRecordNormalized; error?: string }> {
  try {
    const dueMs = new Date(params.scheduledFor).getTime();
    if (!params.scheduledFor || Number.isNaN(dueMs)) {
      return { ok: false, error: 'A valid schedule date and time is required.' };
    }

    const audience = normalizeAudience(params.audience);
    const repeat = normalizeRepeatFrequency(params.repeat);
    const targetState = params.targetState?.trim() || audienceToStateLabel(audience);
    const recordId = `push_sch_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    if (dueMs - Date.now() <= 5000) {
      const renderedTitle = renderPushTemplateText(params.title, { state: targetState });
      const renderedMessage = renderPushTemplateText(params.message, { state: targetState });
      const sent = await dispatchViaApiAndLog({
        id: recordId,
        title: renderedTitle,
        message: renderedMessage,
        audience,
        imageUrl: params.imageUrl,
        templateId: params.templateId,
        url: params.url || '/markets',
      });
      return {
        ok: sent.ok,
        record: { ...sent.record, repeat, targetState },
        error: sent.ok ? undefined : sent.error,
      };
    }

    const nowIso = new Date().toISOString();
    const record: PushLogRecordNormalized = {
      id: recordId,
      templateId: params.templateId,
      title: params.title,
      message: params.message,
      audience,
      targetState,
      repeat,
      imageUrl: params.imageUrl,
      targetUrl: params.url || '/markets',
      status: 'Scheduled',
      scheduledFor: new Date(dueMs).toISOString(),
      createdAt: nowIso,
      openRate: repeat === 'once' ? 'Scheduled' : `Scheduled (${repeat})`,
      deliveredCount: 0,
      onesignalSent: 0,
      webPushSent: 0,
    };

    await savePushLogToSupabase(record);
    return { ok: true, record };
  } catch (err) {
    return { ok: false, error: sanitizePushErrorMessage(err) };
  }
}

export async function updateScheduledPushApi(params: {
  recordId: string;
  templateId?: string;
  title: string;
  message: string;
  audience: string;
  scheduledFor: string;
  repeat: PushRepeatFrequency;
  url?: string;
  imageUrl?: string;
}): Promise<{ ok: boolean; record?: PushLogRecordNormalized; error?: string }> {
  try {
    const dueMs = new Date(params.scheduledFor).getTime();
    if (!params.scheduledFor || Number.isNaN(dueMs)) {
      return { ok: false, error: 'Please select a valid date and time.' };
    }
    const logs = await fetchPushLogs();
    const target = logs.find(
      (l) => l.id === params.recordId || toDeterministicUuid(l.id) === params.recordId
    );
    if (!target) {
      return { ok: false, error: 'Scheduled push record not found.' };
    }
    if (target.status !== 'Scheduled') {
      return { ok: false, error: 'Only Scheduled messages can be edited before sending.' };
    }
    const audience = normalizeAudience(params.audience);
    const repeat = normalizeRepeatFrequency(params.repeat);
    const targetState = audienceToStateLabel(audience);
    const updated: PushLogRecordNormalized = {
      ...target,
      templateId: params.templateId ?? target.templateId,
      title: params.title.trim() || target.title,
      message: params.message.trim() || target.message,
      audience,
      targetState,
      repeat,
      scheduledFor: new Date(dueMs).toISOString(),
      targetUrl: params.url || target.targetUrl || '/markets',
      imageUrl: params.imageUrl !== undefined ? params.imageUrl : target.imageUrl,
      openRate: repeat === 'once' ? 'Scheduled' : `Scheduled (${repeat})`,
    };
    await savePushLogToSupabase(updated);
    return { ok: true, record: updated };
  } catch (err) {
    return { ok: false, error: sanitizePushErrorMessage(err) };
  }
}

export async function cancelScheduledPushApi(recordId: string): Promise<{
  ok: boolean;
  error?: string;
}> {
  try {
    const logs = await fetchPushLogs();
    const target = logs.find(
      (l) => l.id === recordId || toDeterministicUuid(l.id) === recordId
    );
    if (!target) {
      return { ok: false, error: 'Scheduled push record not found.' };
    }
    const cancelled: PushLogRecordNormalized = {
      ...target,
      status: 'Cancelled',
      openRate: 'Cancelled',
    };
    await savePushLogToSupabase(cancelled);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: sanitizePushErrorMessage(err) };
  }
}

// ============================================================================
// AUTO PUSH SETTINGS (Supabase `auto_push_settings` + server store fallback)
// ============================================================================
function normalizeAutoPushSettingsRow(row?: Record<string, unknown> | null): AutoPushSettings {
  if (!row) return { ...DEFAULT_AUTO_PUSH_SETTINGS };
  const validTime = (val: unknown, fallback: string) => {
    const s = cleanStr(val, fallback);
    return /^\d{2}:\d{2}$/.test(s) ? s : fallback;
  };
  return {
    id: cleanStr(row.id, 'default'),
    masterEnabled: asBool(row.master_enabled ?? row.masterEnabled, true),
    newVendorEnabled: asBool(row.new_vendor_enabled ?? row.newVendorEnabled, true),
    newProductEnabled: asBool(row.new_product_enabled ?? row.newProductEnabled, true),
    priceDropEnabled: asBool(row.price_drop_enabled ?? row.priceDropEnabled, true),
    newStallEnabled: asBool(row.new_stall_enabled ?? row.newStallEnabled, true),
    vendorPromoEnabled: asBool(row.vendor_promo_enabled ?? row.vendorPromoEnabled, true),
    newServiceEnabled: asBool(row.new_service_enabled ?? row.newServiceEnabled, true),
    morningEnabled: asBool(row.morning_enabled ?? row.morningEnabled, true),
    morningTime: validTime(row.morning_time ?? row.morningTime, '07:00'),
    afternoonEnabled: asBool(row.afternoon_enabled ?? row.afternoonEnabled, true),
    afternoonTime: validTime(row.afternoon_time ?? row.afternoonTime, '13:00'),
    nightEnabled: asBool(row.night_enabled ?? row.nightEnabled, true),
    nightTime: validTime(row.night_time ?? row.nightTime, '19:00'),
    updatedAt: cleanStr(row.updated_at ?? row.updatedAt) || undefined,
  };
}

let cachedAutoPushSettings: AutoPushSettings | null = null;

export async function fetchAutoPushSettings(): Promise<AutoPushSettings> {
  try {
    const res = await fetchTableRows('auto_push_settings');
    if (!res.missingTable && !res.error && res.rows.length > 0) {
      const target = res.rows.find((r) => cleanStr(r.id) === 'default') || res.rows[0];
      const normalized = normalizeAutoPushSettingsRow(target);
      cachedAutoPushSettings = normalized;
      return normalized;
    }
  } catch {
    // Fallback to server store endpoint below
  }

  try {
    const resp = await fetch('/api/push/auto-settings', {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    const data = await safeParsePushJson<{ ok?: boolean; settings?: Record<string, unknown> } | null>(
      resp,
      null
    );
    if (data?.settings) {
      const normalized = normalizeAutoPushSettingsRow(data.settings);
      cachedAutoPushSettings = normalized;
      return normalized;
    }
  } catch {
    // Keep defaults
  }

  return cachedAutoPushSettings || { ...DEFAULT_AUTO_PUSH_SETTINGS };
}

export async function saveAutoPushSettings(
  next: AutoPushSettings
): Promise<{ ok: boolean; settings: AutoPushSettings; storedIn: 'supabase' | 'server'; error?: string }> {
  const nowIso = new Date().toISOString();
  const cleanSettings: AutoPushSettings = {
    ...DEFAULT_AUTO_PUSH_SETTINGS,
    ...next,
    id: 'default',
    updatedAt: nowIso,
  };
  cachedAutoPushSettings = cleanSettings;

  let savedSupabase = false;
  try {
    await upsertResilient('auto_push_settings', {
      id: 'default',
      master_enabled: cleanSettings.masterEnabled,
      new_vendor_enabled: cleanSettings.newVendorEnabled,
      new_product_enabled: cleanSettings.newProductEnabled,
      price_drop_enabled: cleanSettings.priceDropEnabled,
      new_stall_enabled: cleanSettings.newStallEnabled,
      vendor_promo_enabled: cleanSettings.vendorPromoEnabled,
      new_service_enabled: cleanSettings.newServiceEnabled,
      morning_enabled: cleanSettings.morningEnabled,
      morning_time: cleanSettings.morningTime,
      afternoon_enabled: cleanSettings.afternoonEnabled,
      afternoon_time: cleanSettings.afternoonTime,
      night_enabled: cleanSettings.nightEnabled,
      night_time: cleanSettings.nightTime,
      updated_at: nowIso,
    });
    savedSupabase = true;
  } catch (err) {
    console.warn('[auto_push_settings Supabase save fallback]', sanitizePushErrorMessage(err));
  }

  // Always sync with server.ts 1-minute scheduler too
  try {
    await fetch('/api/push/auto-settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(cleanSettings),
    });
  } catch {
    // Non-blocking if offline
  }

  return {
    ok: true,
    settings: cleanSettings,
    storedIn: savedSupabase ? 'supabase' : 'server',
  };
}

function isTemplateEventAllowed(
  settings: AutoPushSettings,
  templateNumber: 3 | 4 | 5 | 9 | 12 | 19
): boolean {
  if (!settings.masterEnabled) return false;
  switch (templateNumber) {
    case 3:
      return settings.newProductEnabled;
    case 4:
      return settings.priceDropEnabled;
    case 5:
      return settings.newStallEnabled;
    case 9:
      return settings.vendorPromoEnabled;
    case 12:
      return settings.newVendorEnabled;
    case 19:
      return settings.newServiceEnabled;
    default:
      return true;
  }
}

// Strict in-memory + DB deduplication so 1 vendor action = 1 push notification
const dispatchedAutomatedKeys = new Set<string>();

export async function sendAutomatedTemplatePush(params: {
  templateNumber: 3 | 4 | 5 | 9 | 12 | 19;
  state?: string | null;
  location?: string | null;
  realName?: string | null;
  fullName?: string | null;
  stallName?: string | null;
  brandName?: string | null;
  businessName?: string | null;
  productName?: string | null;
  marketName?: string | null;
  marketType?: string | null;
  marketLocation?: string | null;
  price?: number | string | null;
  url?: string;
  dedupeKey: string;
}): Promise<{ ok: boolean; skipped?: boolean; error?: string }> {
  try {
    if (!params.dedupeKey || dispatchedAutomatedKeys.has(params.dedupeKey)) {
      return { ok: true, skipped: true };
    }
    dispatchedAutomatedKeys.add(params.dedupeKey);

    const [settings, templates, logs] = await Promise.all([
      fetchAutoPushSettings().catch(() => ({ ...DEFAULT_AUTO_PUSH_SETTINGS })),
      fetchAndSeedPushMessages().catch(() => PRELOADED_PUSH_TEMPLATES),
      fetchPushLogs().catch(() => [] as PushLogRecordNormalized[]),
    ]);

    if (!isTemplateEventAllowed(settings, params.templateNumber)) {
      return { ok: true, skipped: true };
    }

    const baseTemplate = getPushTemplateByNumber(params.templateNumber);
    if (!baseTemplate) {
      return { ok: false, error: `Template #${params.templateNumber} not found.` };
    }

    if (logs.some((l) => l.triggerKey === params.dedupeKey)) {
      return { ok: true, skipped: true };
    }

    const activeTmpl = templates.find((t) => t.id === baseTemplate.id) || baseTemplate;
    if (!activeTmpl.enabled) {
      return { ok: true, skipped: true };
    }

    const stateLabel = (params.state || '').trim() || 'South East';
    const locationLabel = (params.location || '').trim() || stateLabel;
    const marketTypeLabel = normalizeMarketTypeLabel(params.marketType);
    const resolvedRealName = (params.realName || params.fullName || '').trim();
    const safeBrandName =
      resolveVendorBrandName({
        stallName: params.stallName,
        brandName: params.brandName,
        businessName: params.businessName,
        realName: resolvedRealName,
        state: stateLabel,
      }) ||
      resolvedRealName ||
      'Trusted Vendor';
    const templateVars = {
      state: locationLabel,
      vendorName: safeBrandName,
      productName: params.productName,
      marketName: params.marketName,
      marketType: marketTypeLabel,
      marketLocation: params.marketLocation,
      price: params.price,
    };

    let renderedTitle = renderPushTemplateText(activeTmpl.title, templateVars);
    let renderedMessage = renderPushTemplateText(activeTmpl.message, templateVars);

    if (params.templateNumber === 12) {
      const copy = buildVendorJoinPushCopy({
        location: locationLabel,
        realName: resolvedRealName,
        brandName: params.brandName,
        stallName: params.stallName,
      });
      renderedTitle = copy.title;
      renderedMessage = copy.message;
    } else if (params.templateNumber === 3) {
      const copy = buildNewProductPushCopy({
        location: locationLabel,
        brandName: params.brandName,
        stallName: params.stallName,
        realName: resolvedRealName,
        productName: params.productName,
        price: params.price,
      });
      renderedTitle = copy.title;
      renderedMessage = copy.message;
    }

    // State + Online rule: Online -> All South East, Physical Market -> Vendor's state
    const targetAudience: PushAudience = resolveTargetAudienceForEvent({
      state: stateLabel,
      marketType: marketTypeLabel,
    });

    const res = await dispatchViaApiAndLog({
      title: renderedTitle,
      message: renderedMessage,
      audience: targetAudience,
      templateId: activeTmpl.id,
      triggerKey: params.dedupeKey,
      url: params.url || '/markets',
      requireActiveSubscription: false,
    });

    return { ok: res.ok, error: res.ok ? undefined : res.error };
  } catch (err) {
    return { ok: false, error: sanitizePushErrorMessage(err) };
  }
}

export async function sendNightOrderVendorAlert(params: {
  vendorId?: string;
  productName: string;
  state?: string | null;
  url?: string;
}): Promise<{ ok: boolean; error?: string }> {
  const stateLabel = (params.state || '').trim() || 'South East';
  const renderedTitle = renderPushTemplateText(NIGHT_ORDER_VENDOR_TEMPLATE.title, {
    state: stateLabel,
    productName: params.productName,
  });
  const renderedMessage = renderPushTemplateText(NIGHT_ORDER_VENDOR_TEMPLATE.message, {
    state: stateLabel,
    productName: params.productName,
  });

  const res = await dispatchViaApiAndLog({
    title: renderedTitle,
    message: renderedMessage,
    audience: 'vendors',
    recipientVendorId: params.vendorId,
    recipientRole: 'vendor',
    url: params.url || '/vendor/dashboard',
    requireActiveSubscription: false,
  });

  return { ok: res.ok, error: res.ok ? undefined : res.error };
}

export async function updatePushTemplateApi(params: {
  templateId?: string;
  category?: string;
  title?: string;
  message?: string;
  enabled?: boolean;
  defaultAudience?: string;
}): Promise<{ ok: boolean; templates?: PushNotificationTemplate[]; error?: string }> {
  try {
    const current = await fetchAndSeedPushMessages();
    const nowIso = new Date().toISOString();

    if (params.category && typeof params.enabled === 'boolean') {
      const matching = current.filter((t) => t.category === params.category);
      await Promise.all(
        matching.map((t) =>
          updateResilient('push_messages', t.id, {
            enabled: params.enabled,
            updated_at: nowIso,
            payload: {
              ...serializeTemplateToPushMessageRow(t).payload as Record<string, unknown>,
              enabled: params.enabled,
            },
          })
        )
      );
    }

    if (params.templateId) {
      const target = current.find((t) => t.id === params.templateId);
      if (target) {
        const nextTemplate: PushNotificationTemplate = {
          ...target,
          title: params.title?.trim() ? formatPushNotificationTitle(params.title) : target.title,
          message: params.message?.trim() ? formatPushNotificationBody(params.message) : target.message,
          enabled: typeof params.enabled === 'boolean' ? params.enabled : target.enabled,
          defaultAudience: params.defaultAudience
            ? normalizeAudience(params.defaultAudience)
            : target.defaultAudience,
        };
        await upsertResilient('push_messages', serializeTemplateToPushMessageRow(nextTemplate));
      }
    }

    const updated = await fetchAndSeedPushMessages();
    return { ok: true, templates: updated };
  } catch (err) {
    return { ok: false, error: sanitizePushErrorMessage(err) };
  }
}

export async function historyPushActionApi(params: {
  action: 'resend' | 'duplicate' | 'delete';
  recordId: string;
}): Promise<{
  ok: boolean;
  history?: PushLogRecordNormalized[];
  scheduled?: PushLogRecordNormalized[];
  error?: string;
}> {
  try {
    if (!params.recordId) {
      return { ok: false, error: 'Record ID is required.' };
    }

    if (params.action === 'delete') {
      await deleteResilient('push_logs', params.recordId);
      const logs = await fetchPushLogs();
      return {
        ok: true,
        history: logs,
        scheduled: logs.filter((l) => l.status === 'Scheduled'),
      };
    }

    const logs = await fetchPushLogs();
    const target = logs.find(
      (l) => l.id === params.recordId || toDeterministicUuid(l.id) === params.recordId
    );
    if (!target) {
      return { ok: false, error: 'Push log record not found.' };
    }

    if (params.action === 'resend') {
      const sent = await dispatchViaApiAndLog({
        title: target.title,
        message: target.message,
        audience: target.audience,
        imageUrl: target.imageUrl,
        templateId: target.templateId,
        url: target.targetUrl || '/markets',
      });
      if (!sent.ok) {
        return { ok: false, error: sanitizePushErrorMessage(sent.error || 'Failed to resend push.') };
      }
      const freshLogs = await fetchPushLogs();
      return {
        ok: true,
        history: freshLogs,
        scheduled: freshLogs.filter((l) => l.status === 'Scheduled'),
      };
    }

    if (params.action === 'duplicate') {
      const nowIso = new Date().toISOString();
      const dupRecord: PushLogRecordNormalized = {
        ...target,
        id: `push_dup_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        status: 'Scheduled',
        createdAt: nowIso,
        scheduledFor: new Date(Date.now() + 3600 * 1000).toISOString(),
        sentAt: undefined,
        openRate: 'Scheduled',
        deliveredCount: 0,
        onesignalSent: 0,
        webPushSent: 0,
        error: undefined,
        triggerKey: undefined,
      };
      await savePushLogToSupabase(dupRecord);
      const freshLogs = await fetchPushLogs();
      return {
        ok: true,
        history: freshLogs,
        scheduled: freshLogs.filter((l) => l.status === 'Scheduled'),
      };
    }

    return { ok: false, error: 'Unsupported action.' };
  } catch (err) {
    return { ok: false, error: sanitizePushErrorMessage(err) };
  }
}

export async function clearPushLogsApi(mode: 'failed' | 'all'): Promise<{
  ok: boolean;
  history?: PushLogRecordNormalized[];
  scheduled?: PushLogRecordNormalized[];
  removed?: number;
  error?: string;
}> {
  try {
    const logs = await fetchPushLogs();
    const targets =
      mode === 'failed'
        ? logs.filter((l) => String(l.status || '').toLowerCase() === 'failed')
        : logs;

    for (const row of targets) {
      try {
        await deleteResilient('push_logs', row.id);
      } catch {
        // continue removing remaining logs
      }
    }

    try {
      await fetch('/api/push/history/clear', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode }),
      });
    } catch {
      // ignore if backend unavailable in static mode
    }

    const freshLogs = await fetchPushLogs();
    return {
      ok: true,
      removed: targets.length,
      history: freshLogs,
      scheduled: freshLogs.filter((l) => l.status === 'Scheduled'),
    };
  } catch (err) {
    return { ok: false, error: sanitizePushErrorMessage(err) };
  }
}

export async function triggerPushCronCheckApi(): Promise<{
  ok: boolean;
  scheduled?: PushLogRecordNormalized[];
  history?: PushLogRecordNormalized[];
  dispatchedCount?: number;
  error?: string;
}> {
  try {
    // Strictly read from Supabase push_messages + push_subscriptions + push_logs (NO localStorage)
    const [templates, subscriptions, logs] = await Promise.all([
      fetchAndSeedPushMessages(),
      fetchSupabasePushSubscriptions(),
      fetchPushLogs(),
    ]);

    const now = new Date();
    const nowMs = now.getTime();
    let dispatchedCount = 0;

    // 1. Dispatch any explicit scheduled logs in push_logs whose scheduledFor time has arrived
    // Never dispatch Cancelled or already-Sent messages twice!
    for (const item of logs) {
      if (item.status === 'Scheduled' && new Date(item.scheduledFor).getTime() <= nowMs) {
        const stateLabel = item.targetState || audienceToStateLabel(item.audience);
        const renderedTitle = renderPushTemplateText(item.title, { state: stateLabel });
        const renderedMessage = renderPushTemplateText(item.message, { state: stateLabel });
        const res = await dispatchViaApiAndLog({
          id: item.id,
          title: renderedTitle,
          message: renderedMessage,
          audience: item.audience,
          imageUrl: item.imageUrl,
          templateId: item.templateId,
          url: item.targetUrl || '/markets',
          preloadedSubscriptions: subscriptions,
        });
        if (res.ok) dispatchedCount += 1;

        // Schedule next occurrence if repeat is daily or weekly
        if (item.repeat === 'daily' || item.repeat === 'weekly') {
          const prevDueMs = new Date(item.scheduledFor).getTime();
          const stepMs = item.repeat === 'daily' ? 24 * 60 * 60 * 1000 : 7 * 24 * 60 * 60 * 1000;
          let nextDueMs = prevDueMs + stepMs;
          while (nextDueMs <= nowMs) nextDueMs += stepMs;
          const nextDueIso = new Date(nextDueMs).toISOString();
          const nextId = `push_rep_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
          await savePushLogToSupabase({
            id: nextId,
            templateId: item.templateId,
            title: item.title,
            message: item.message,
            audience: item.audience,
            targetState: stateLabel,
            repeat: item.repeat,
            imageUrl: item.imageUrl,
            targetUrl: item.targetUrl || '/markets',
            status: 'Scheduled',
            scheduledFor: nextDueIso,
            createdAt: new Date().toISOString(),
            openRate: `Scheduled (${item.repeat})`,
            deliveredCount: 0,
            onesignalSent: 0,
            webPushSent: 0,
          });
        }
      }
    }

    // 2. Check enabled automated schedules from push_messages (WAT = UTC+1)
    const watNow = new Date(nowMs + 60 * 60 * 1000);
    const watHour = watNow.getUTCHours();
    const watMinute = watNow.getUTCMinutes();
    const todayYmd = watNow.toISOString().slice(0, 10);
    const dayOfWeek = watNow.getUTCDay(); // 5 = Friday

    const alreadyTriggeredToday = new Set<string>();
    for (const log of logs) {
      if (log.triggerKey) alreadyTriggeredToday.add(log.triggerKey);
      if (log.templateId && log.sentAt && log.sentAt.slice(0, 10) === todayYmd) {
        alreadyTriggeredToday.add(`${log.templateId}_${todayYmd}`);
      }
    }

    const triggerAutomatedTemplate = async (
      templateId: string,
      triggerKey: string,
      url: string
    ) => {
      if (
        alreadyTriggeredToday.has(triggerKey) ||
        alreadyTriggeredToday.has(`${templateId}_${todayYmd}`)
      ) {
        return;
      }
      const tmpl = templates.find((t) => t.id === templateId);
      if (!tmpl || !tmpl.enabled) return;

      alreadyTriggeredToday.add(triggerKey);
      const stateLabel = audienceToStateLabel(tmpl.defaultAudience);
      const res = await dispatchViaApiAndLog({
        title: renderPushTemplateText(tmpl.title, { state: stateLabel }),
        message: renderPushTemplateText(tmpl.message, { state: stateLabel }),
        audience: tmpl.defaultAudience,
        imageUrl: tmpl.imageUrl,
        templateId: tmpl.id,
        triggerKey,
        url,
        preloadedSubscriptions: subscriptions,
      });
      if (res.ok) dispatchedCount += 1;
    };

    // Template 1: Daily 24/7 Market Opening + Morning/Afternoon/Night Time-Based Auto Push
    const autoSettings = await fetchAutoPushSettings().catch(() => ({ ...DEFAULT_AUTO_PUSH_SETTINGS }));

    const parseHhMm = (hhmm: string, fallbackH: number, fallbackM: number) => {
      const m = /^(\d{2}):(\d{2})$/.exec((hhmm || '').trim());
      if (!m) return { h: fallbackH, min: fallbackM };
      return { h: Math.min(23, Number(m[1])), min: Math.min(59, Number(m[2])) };
    };

    const runTimeBasedPeriodPush = async (
      period: TimeBasedPushPeriod,
      enabled: boolean,
      timeStr: string
    ) => {
      if (!autoSettings.masterEnabled || !enabled) return;
      const triggerKey = `time_${period}_${todayYmd}`;
      if (alreadyTriggeredToday.has(triggerKey)) return;

      const { h, min } = parseHhMm(timeStr, period === 'morning' ? 7 : period === 'afternoon' ? 13 : 19, 0);
      const nowTotal = watHour * 60 + watMinute;
      const targetTotal = h * 60 + min;
      if (nowTotal < targetTotal || nowTotal > targetTotal + 20) return;

      alreadyTriggeredToday.add(triggerKey);

      const periodDef = TIME_BASED_PUSH_TEMPLATES[period];
      let matchedProduct: Record<string, unknown> | null = null;
      let matchedStall: Record<string, unknown> | null = null;

      try {
        const [prodRes, stallRes] = await Promise.all([
          fetchTableRows('products'),
          fetchTableRows('stalls'),
        ]);
        const stallList = !stallRes.error ? stallRes.rows : [];
        const prodList = !prodRes.error ? prodRes.rows : [];
        const stallById = new Map<string, Record<string, unknown>>();
        for (const st of stallList) {
          const sid = cleanStr(st.id);
          if (sid) stallById.set(sid, st);
        }

        const candidates = prodList.filter((p) => {
          if (p.hidden_by_admin === true || p.is_published === false) return false;
          const haystack = [
            cleanStr(p.name),
            cleanStr(p.item_name),
            cleanStr(p.category),
            cleanStr(p.description),
            cleanStr(p.tags),
          ].join(' ');
          return matchesTimePeriodCategory(period, haystack);
        });

        if (candidates.length > 0) {
          const chosen = candidates[Math.floor(Math.random() * candidates.length)];
          matchedProduct = chosen;
          const sid = cleanStr(chosen.stall_id ?? chosen.stallId);
          matchedStall = stallById.get(sid) || null;
        }
      } catch {
        // Use general 24/7 fallback message
      }

      if (matchedProduct) {
        const stateLabel = cleanStr(matchedStall?.state ?? matchedProduct.state) || 'South East';
        const marketTypeLabel = normalizeMarketTypeLabel(
          cleanStr(matchedStall?.stall_location_type ?? matchedStall?.market_type ?? matchedStall?.shop_type)
        );
        const brandName = resolveVendorBrandName({
          stallName: cleanStr(matchedStall?.stall_name ?? matchedStall?.name),
          brandName: cleanStr(matchedStall?.brand_name),
          state: stateLabel,
        });
        const marketName =
          cleanStr(matchedStall?.market_name) ||
          (marketTypeLabel === 'Online' ? 'Online Stall' : `${stateLabel} Market`);
        const productName =
          cleanStr(matchedProduct.item_name ?? matchedProduct.name) || 'Fresh Market Item';
        const audience = resolveTargetAudienceForEvent({
          state: stateLabel,
          marketType: marketTypeLabel,
        });
        const vars = {
          state: stateLabel,
          vendorName: brandName,
          productName,
          marketName,
          marketType: marketTypeLabel,
        };
        const res = await dispatchViaApiAndLog({
          title: renderPushTemplateText(periodDef.title, vars),
          message: renderPushTemplateText(periodDef.message, vars),
          audience,
          templateId: period === 'morning' ? 'tpl_01' : period === 'afternoon' ? 'tpl_13' : 'tpl_02',
          triggerKey,
          url: '/markets',
          preloadedSubscriptions: subscriptions,
        });
        if (res.ok) dispatchedCount += 1;
      } else {
        const vars = { state: 'South East', marketName: 'All South East Markets' };
        const res = await dispatchViaApiAndLog({
          title: renderPushTemplateText(periodDef.title, vars),
          message: renderPushTemplateText(periodDef.fallbackMessage, vars),
          audience: 'all',
          templateId: period === 'morning' ? 'tpl_01' : period === 'afternoon' ? 'tpl_13' : 'tpl_02',
          triggerKey,
          url: '/markets',
          preloadedSubscriptions: subscriptions,
        });
        if (res.ok) dispatchedCount += 1;
      }
    };

    if (autoSettings.masterEnabled) {
      await runTimeBasedPeriodPush('morning', autoSettings.morningEnabled, autoSettings.morningTime);
      await runTimeBasedPeriodPush('afternoon', autoSettings.afternoonEnabled, autoSettings.afternoonTime);
      await runTimeBasedPeriodPush('night', autoSettings.nightEnabled, autoSettings.nightTime);

      // Template 6: Market Day Reminder (6:00 AM WAT)
      if (watHour === 6 && watMinute >= 0 && watMinute <= 15) {
        await triggerAutomatedTemplate('tpl_06', `market_day_${todayYmd}`, '/markets');
      }

      // Template 7: Weekend Market Special (Friday 6:00 PM WAT)
      if (dayOfWeek === 5 && watHour === 18 && watMinute <= 20) {
        await triggerAutomatedTemplate('tpl_07', `weekend_special_${todayYmd}`, '/markets');
      }

      // Christmas & New Year Festive annual check at 8:00 AM WAT (Templates 22-26)
      const festiveMonth = watNow.getUTCMonth() + 1;
      const festiveDate = watNow.getUTCDate();
      const festiveMapping: Record<string, string> = {
        '12-24': 'tpl_22',
        '12-25': 'tpl_23',
        '12-26': 'tpl_24',
        '12-31': 'tpl_25',
        '1-1': 'tpl_26',
      };
      const festiveTemplateId = festiveMapping[`${festiveMonth}-${festiveDate}`];
      if (festiveTemplateId && watHour === 8 && watMinute <= 25) {
        await triggerAutomatedTemplate(
          festiveTemplateId,
          `festive_${festiveTemplateId}_${todayYmd}`,
          '/markets'
        );
      }
    }

    const updatedLogs = await fetchPushLogs();
    return {
      ok: true,
      dispatchedCount,
      scheduled: updatedLogs.filter((l) => l.status === 'Scheduled'),
      history: updatedLogs,
    };
  } catch (err) {
    return {
      ok: false,
      error: sanitizePushErrorMessage(err),
    };
  }
}
