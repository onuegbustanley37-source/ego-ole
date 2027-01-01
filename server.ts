import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { GoogleGenAI, Type } from '@google/genai';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  audienceToStateLabel,
  DEFAULT_AUTO_PUSH_SETTINGS,
  formatPushNotificationBody,
  formatPushNotificationTitle,
  isLegacyPushTemplateCopy,
  normalizeStateToAudience,
  PRELOADED_PUSH_TEMPLATES,
  renderPushTemplateText,
  TIME_BASED_PUSH_TEMPLATES,
  type AutoPushSettings,
  type PushAudience,
  type PushNotificationTemplate,
  type PushRepeatFrequency,
  type ScheduledPushStatus,
  type TimeBasedPushPeriod,
} from './src/data/pushTemplates.ts';

const require = createRequire(import.meta.url);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// In AI Studio / Cloud Run, Nginx binds to port 8080 and proxies traffic to port 3000.
// Node server must always listen on port 3000 to prevent EADDRINUSE conflicts with Nginx.
const PORT = 3000;

interface StallRedesignRequestBody {
  photoDataUrl?: string;
  itemName?: string;
  description?: string;
  category?: string;
  unit?: string;
  currentPrice?: number;
  stallName?: string;
  marketName?: string;
  state?: string;
  availableCategories?: string[];
}

interface AiPhotoAnalysis {
  cropCenterX: number;
  cropCenterY: number;
  zoomFactor: number;
  brightnessPercent: number;
  contrastPercent: number;
  saturationPercent: number;
  warmthShift: number;
  enhancementSummary: string;
}

interface AiStallRedesignResult {
  suggestedTitle: string;
  suggestedDescription: string;
  suggestedCategory: string;
  suggestedTags: string[];
  suggestedFairPrice: number;
  priceNote: string;
  photoAnalysis: AiPhotoAnalysis;
}

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    throw Object.assign(
      new Error('Gemini API key is not configured. Please check Settings > Secrets.'),
      { statusCode: 500 }
    );
  }
  return new GoogleGenAI({
    apiKey: apiKey.trim(),
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function parseDataUrl(dataUrl: string): { mimeType: string; data: string } | null {
  const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/.exec(
    dataUrl.trim()
  );
  if (!match) return null;
  const mimeType = match[1].toLowerCase();
  const data = match[2].replace(/\s+/g, '');
  if (!data) return null;
  return { mimeType, data };
}

function clamp(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.min(max, Math.max(min, val));
}

type PushProviderMode = 'auto' | 'webpush' | 'onesignal' | 'fcm';

interface RegisteredPushSubscriber {
  key: string;
  subscriberId: string;
  ownerId: string;
  provider: 'webpush' | 'fcm' | 'onesignal';
  token: string;
  subscription?: {
    endpoint: string;
    keys: { p256dh: string; auth: string };
  };
  role: 'buyer' | 'vendor' | 'admin';
  vendorId?: string;
  state?: string;
  enabled: boolean;
  updatedAtMs: number;
}

let webPushClient: any = null;
const PUSH_VAPID_KEYS_PATH = path.resolve(__dirname, 'data', 'push_vapid_keys.json');
const PUSH_SUBSCRIBERS_PATH = path.resolve(__dirname, 'data', 'push_subscribers.json');

let runtimeVapidKeys = {
  publicKey: (process.env.VAPID_PUBLIC_KEY || '').trim(),
  privateKey: (process.env.VAPID_PRIVATE_KEY || '').trim(),
};

const IS_PRODUCTION_ENV =
  process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);

function loadOrCreatePersistentVapidKeys(webPush: any): { publicKey: string; privateKey: string } {
  const envPub = (process.env.VAPID_PUBLIC_KEY || process.env.VITE_VAPID_PUBLIC_KEY || '').trim();
  const envPriv = (process.env.VAPID_PRIVATE_KEY || '').trim();
  if (envPub && envPriv) {
    runtimeVapidKeys = { publicKey: envPub, privateKey: envPriv };
    return runtimeVapidKeys;
  }
  if (runtimeVapidKeys.publicKey && runtimeVapidKeys.privateKey) {
    return runtimeVapidKeys;
  }
  // Never read or write VAPID key files on disk in production/Vercel
  if (IS_PRODUCTION_ENV) {
    runtimeVapidKeys = { publicKey: envPub, privateKey: envPriv };
    return runtimeVapidKeys;
  }
  try {
    if (fs.existsSync(PUSH_VAPID_KEYS_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(PUSH_VAPID_KEYS_PATH, 'utf-8')) as {
        publicKey?: string;
        privateKey?: string;
      };
      if (parsed?.publicKey && parsed?.privateKey) {
        runtimeVapidKeys = {
          publicKey: parsed.publicKey.trim(),
          privateKey: parsed.privateKey.trim(),
        };
        return runtimeVapidKeys;
      }
    }
  } catch (err) {
    console.warn('[VAPID Keys Load Warn]', err);
  }

  try {
    const generated = webPush.generateVAPIDKeys();
    runtimeVapidKeys = {
      publicKey: String(generated.publicKey || '').trim(),
      privateKey: String(generated.privateKey || '').trim(),
    };
    const dir = path.dirname(PUSH_VAPID_KEYS_PATH);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(
      PUSH_VAPID_KEYS_PATH,
      JSON.stringify(
        {
          publicKey: runtimeVapidKeys.publicKey,
          privateKey: runtimeVapidKeys.privateKey,
          createdAt: new Date().toISOString(),
        },
        null,
        2
      ),
      'utf-8'
    );
    console.log('Generated and persisted persistent WebPush VAPID keys to data/push_vapid_keys.json');
  } catch (genErr) {
    console.warn('VAPID key generation warning (safe fallback):', genErr);
  }
  return runtimeVapidKeys;
}

function initPushServiceInBackground() {
  try {
    const webPush = require('web-push');
    const vapidSubject = (process.env.VAPID_SUBJECT || 'mailto:notifications@egooleapp.com.ng').trim();

    loadOrCreatePersistentVapidKeys(webPush);

    if (runtimeVapidKeys.publicKey && runtimeVapidKeys.privateKey) {
      try {
        webPush.setVapidDetails(vapidSubject, runtimeVapidKeys.publicKey, runtimeVapidKeys.privateKey);
        webPushClient = webPush;
        console.log('WebPush VAPID initialized with persistent keypair.');
      } catch (vapidErr) {
        console.warn('WebPush VAPID setVapidDetails notice:', vapidErr);
      }
    }
  } catch (err) {
    console.warn('Push notification service background init notice (app continues normally):', err);
  }
}

function cleanEnvVal(value: string | undefined): string {
  if (typeof value !== 'string') return '';
  return value.trim().replace(/^[`"'(\s]+|[`"'),;\s]+$/g, '').trim();
}

const serverPushConfig: {
  pushEnabled: boolean;
  pushProvider: PushProviderMode;
  onesignalAppId: string;
  onesignalRestApiKey: string;
  fcmVapidKey: string;
} = {
  pushEnabled: true,
  pushProvider: 'auto',
  onesignalAppId:
    cleanEnvVal(process.env.ONESIGNAL_APP_ID) ||
    cleanEnvVal(process.env.VITE_ONESIGNAL_APP_ID) ||
    cleanEnvVal(process.env.NEXT_PUBLIC_ONESIGNAL_APP_ID) ||
    cleanEnvVal(process.env.ONE_SIGNAL_APP_ID) ||
    '999470f4-2962-496c-b7d6-7bf3ccd5b6fc',
  onesignalRestApiKey:
    cleanEnvVal(process.env.ONESIGNAL_REST_API_KEY) ||
    cleanEnvVal(process.env.VITE_ONESIGNAL_REST_API_KEY) ||
    cleanEnvVal(process.env.ONE_SIGNAL_REST_API_KEY) ||
    cleanEnvVal(process.env.ONESIGNAL_API_KEY) ||
    cleanEnvVal(process.env.ONE_SIGNAL_API_KEY) ||
    cleanEnvVal(process.env.ONESIGNAL_APP_API_KEY) ||
    cleanEnvVal(process.env.ONESIGNAL_SECRET_KEY) ||
    '',
  fcmVapidKey: cleanEnvVal(process.env.VITE_VAPID_PUBLIC_KEY || process.env.VAPID_PUBLIC_KEY),
};

function resolveOneSignalServerCredentials(): {
  onesignalAppId: string;
  onesignalRestApiKey: string;
  matchedKeyEnvVar: string;
} {
  const onesignalAppId =
    cleanEnvVal(process.env.ONESIGNAL_APP_ID) ||
    cleanEnvVal(process.env.VITE_ONESIGNAL_APP_ID) ||
    cleanEnvVal(process.env.NEXT_PUBLIC_ONESIGNAL_APP_ID) ||
    cleanEnvVal(process.env.ONE_SIGNAL_APP_ID) ||
    cleanEnvVal(serverPushConfig.onesignalAppId) ||
    '999470f4-2962-496c-b7d6-7bf3ccd5b6fc';

  const candidates = [
    'ONESIGNAL_REST_API_KEY',
    'VITE_ONESIGNAL_REST_API_KEY',
    'ONE_SIGNAL_REST_API_KEY',
    'ONESIGNAL_API_KEY',
    'ONE_SIGNAL_API_KEY',
    'ONESIGNAL_APP_API_KEY',
    'ONESIGNAL_SECRET_KEY',
  ] as const;

  let onesignalRestApiKey = '';
  let matchedKeyEnvVar = '';
  for (const name of candidates) {
    const val = cleanEnvVal(process.env[name]);
    if (val && !val.startsWith('not-set')) {
      onesignalRestApiKey = val;
      matchedKeyEnvVar = name;
      break;
    }
  }
  if (!onesignalRestApiKey) {
    const stored = cleanEnvVal(serverPushConfig.onesignalRestApiKey);
    if (stored && !stored.startsWith('not-set')) {
      onesignalRestApiKey = stored;
      matchedKeyEnvVar = 'server_config';
    }
  }

  return { onesignalAppId, onesignalRestApiKey, matchedKeyEnvVar };
}

async function fetchOneSignalWithAuthFallback(
  url: string,
  restApiKey: string,
  init: { method: string; body?: string }
): Promise<globalThis.Response> {
  const primaryScheme = restApiKey.startsWith('os_v2_') ? 'Key' : 'Basic';
  const secondaryScheme = primaryScheme === 'Key' ? 'Basic' : 'Key';
  const first = await fetch(url, {
    method: init.method,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `${primaryScheme} ${restApiKey}`,
    },
    ...(init.body ? { body: init.body } : {}),
  });
  if (first.status === 401 || first.status === 403) {
    return fetch(url, {
      method: init.method,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `${secondaryScheme} ${restApiKey}`,
      },
      ...(init.body ? { body: init.body } : {}),
    });
  }
  return first;
}

async function verifyOneSignalServerConnection(): Promise<{
  onesignalAppId: string;
  hasOneSignalRestApiKey: boolean;
  keyVerified: boolean;
  statusCode: 'connected' | 'env_var_missing' | 'key_verification_failed' | 'network_error';
  statusMessage: string;
  players?: number;
  messageablePlayers?: number;
  matchedKeyEnvVar?: string;
}> {
  const { onesignalAppId, onesignalRestApiKey, matchedKeyEnvVar } =
    resolveOneSignalServerCredentials();
  if (!onesignalRestApiKey) {
    return {
      onesignalAppId,
      hasOneSignalRestApiKey: false,
      keyVerified: false,
      statusCode: 'env_var_missing',
      statusMessage: 'ENV_VAR_MISSING: ONESIGNAL_REST_API_KEY is not set in server environment variables.',
    };
  }
  try {
    const resp = await fetchOneSignalWithAuthFallback(
      `https://api.onesignal.com/apps/${encodeURIComponent(onesignalAppId)}`,
      onesignalRestApiKey,
      { method: 'GET' }
    );
    const data = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
    if (!resp.ok) {
      const errDetail =
        typeof data.errors === 'string'
          ? data.errors
          : Array.isArray(data.errors)
            ? data.errors.join('; ')
            : `HTTP ${resp.status}`;
      return {
        onesignalAppId,
        hasOneSignalRestApiKey: true,
        keyVerified: false,
        statusCode: 'key_verification_failed',
        statusMessage: `KEY_VERIFICATION_FAILED: OneSignal rejected REST API key for App ${onesignalAppId} (${errDetail}).`,
        matchedKeyEnvVar,
      };
    }
    return {
      onesignalAppId,
      hasOneSignalRestApiKey: true,
      keyVerified: true,
      statusCode: 'connected',
      statusMessage: `Connected to OneSignal app ${String(data.name || onesignalAppId)}.`,
      players: typeof data.players === 'number' ? data.players : undefined,
      messageablePlayers:
        typeof data.messageable_players === 'number' ? data.messageable_players : undefined,
      matchedKeyEnvVar,
    };
  } catch (err) {
    return {
      onesignalAppId,
      hasOneSignalRestApiKey: true,
      keyVerified: false,
      statusCode: 'network_error',
      statusMessage: `NETWORK_ERROR: Unable to reach api.onesignal.com (${err instanceof Error ? err.message : 'request failed'}).`,
      matchedKeyEnvVar,
    };
  }
}

const pushSubscribers = new Map<string, RegisteredPushSubscriber>();

function loadPushSubscribers() {
  try {
    if (fs.existsSync(PUSH_SUBSCRIBERS_PATH)) {
      const raw = fs.readFileSync(PUSH_SUBSCRIBERS_PATH, 'utf-8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        pushSubscribers.clear();
        for (const item of parsed) {
          if (item && typeof item === 'object' && typeof item.key === 'string') {
            pushSubscribers.set(item.key, item as RegisteredPushSubscriber);
          }
        }
        console.log(`Loaded ${pushSubscribers.size} persisted push subscriber(s) from disk.`);
      }
    }
  } catch (err) {
    console.warn('[Push Subscribers Load Warn]', err);
  }
}

function savePushSubscribers() {
  try {
    const dir = path.dirname(PUSH_SUBSCRIBERS_PATH);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const entries = Array.from(pushSubscribers.values());
    fs.writeFileSync(PUSH_SUBSCRIBERS_PATH, JSON.stringify(entries, null, 2), 'utf-8');
  } catch (err) {
    console.warn('[Push Subscribers Save Error]', err);
  }
}

const PUBLIC_APP_URL = 'https://www.egooleapp.com.ng';

function sanitizeRelativeAppUrl(rawUrl: unknown): string {
  const s = typeof rawUrl === 'string' ? rawUrl.trim() : '';
  if (!s) return '/';
  if (s.startsWith('/') && !s.startsWith('//')) {
    return s.slice(0, 300);
  }
  try {
    const parsed = new URL(s);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return `${parsed.pathname}${parsed.search}`.slice(0, 300) || '/';
    }
  } catch {
    // fallback below
  }
  return '/';
}

function resolvePushTargetPath(rawUrl: unknown, templateId?: string, title?: string): string {
  if (typeof rawUrl === 'string' && rawUrl.trim()) {
    return sanitizeRelativeAppUrl(rawUrl);
  }
  if (
    templateId === 'launch_01' ||
    (title && /ego ole has arrived/i.test(title)) ||
    (templateId && (templateId.startsWith('price_') || templateId === 'launch_02'))
  ) {
    return '/markets';
  }
  return '/';
}

function buildPublicPushUrl(rawUrl: unknown): string {
  const relPath = sanitizeRelativeAppUrl(rawUrl);
  return `${PUBLIC_APP_URL}${relPath}`;
}

export interface ScheduledPushItem {
  id: string;
  templateId?: string;
  title: string;
  message: string;
  audience: string;
  targetState?: string;
  repeat?: PushRepeatFrequency;
  imageUrl?: string;
  targetUrl?: string;
  status: ScheduledPushStatus;
  scheduledFor: string;
  createdAt: string;
  sentAt?: string;
  openRate?: string;
  deliveredCount?: number;
  onesignalSent?: number;
  webPushSent?: number;
  webPushFailed?: number;
  error?: string;
}

export type PushTemplateItem = PushNotificationTemplate;

const DEFAULT_SERVER_TEMPLATES: PushTemplateItem[] = [...PRELOADED_PUSH_TEMPLATES];
// Template definitions loaded directly from ./src/data/pushTemplates.ts (single source of truth)

const PUSH_STORE_PATH = path.resolve(__dirname, 'data', 'scheduled_pushes.json');

interface PushQueueItem {
  id: string;
  type: 'new_product' | 'product_update' | 'scheduled' | 'general';
  title: string;
  message: string;
  audience: string;
  vendorId?: string;
  vendorName?: string;
  location?: string;
  status: 'waiting' | 'paused' | 'sent' | 'cancelled' | 'failed';
  scheduledFor: string;
  createdAtMs: number;
  reason?: string;
}

interface PushQueueStateStore {
  allProductPushPaused: boolean;
  newProductPushPaused: boolean;
  productUpdatePushPaused: boolean;
  scheduledPushPaused: boolean;
  emergencyStopped: boolean;
  pausedVendorIds: string[];
  pausedLocations: string[];
  queueLogs: Array<{
    id: string;
    action: string;
    scope: string;
    reason?: string;
    adminName: string;
    createdAtMs: number;
  }>;
  items: PushQueueItem[];
}

const DEFAULT_PUSH_QUEUE_STATE: PushQueueStateStore = {
  allProductPushPaused: false,
  newProductPushPaused: false,
  productUpdatePushPaused: false,
  scheduledPushPaused: false,
  emergencyStopped: false,
  pausedVendorIds: [],
  pausedLocations: [],
  queueLogs: [],
  items: [],
};

interface PushSystemStore {
  config: {
    pushEnabled: boolean;
    pushProvider: PushProviderMode;
    onesignalAppId: string;
    onesignalRestApiKey: string;
    fcmVapidKey: string;
  };
  templates: PushTemplateItem[];
  scheduled: ScheduledPushItem[];
  history: ScheduledPushItem[];
  sentTriggerKeys: string[];
  autoSettings?: AutoPushSettings;
  inAppNotifications?: ServerInAppNotification[];
  pushQueueState?: PushQueueStateStore;
}

interface ServerInAppNotification {
  id: string;
  eventType: 'payment_received' | 'payment_confirmed' | 'order_update';
  title: string;
  message: string;
  audience: string;
  targetVendorId?: string;
  targetOwnerId?: string;
  targetStallId?: string;
  orderCode?: string;
  url?: string;
  read: boolean;
  createdAtMs: number;
}

const pushStore: PushSystemStore = {
  config: {
    pushEnabled: true,
    pushProvider: IS_PRODUCTION_ENV ? 'onesignal' : 'auto',
    onesignalAppId: (process.env.ONESIGNAL_APP_ID || process.env.VITE_ONESIGNAL_APP_ID || '').trim(),
    onesignalRestApiKey: (process.env.ONESIGNAL_REST_API_KEY || '').trim(),
    fcmVapidKey: (process.env.VAPID_PUBLIC_KEY || process.env.VITE_VAPID_PUBLIC_KEY || '').trim(),
  },
  templates: [...DEFAULT_SERVER_TEMPLATES],
  scheduled: [],
  autoSettings: { ...DEFAULT_AUTO_PUSH_SETTINGS },
  history: [
    {
      id: 'hist_launch_init',
      templateId: 'launch_01',
      title: 'EGO OLE: Market don open!',
      message:
        'Real prices across South East markets. Compare and know price before you buy!',
      audience: 'all',
      status: 'Sent',
      scheduledFor: new Date(Date.now() - 24 * 3600 * 1000).toISOString(),
      createdAt: new Date(Date.now() - 24 * 3600 * 1000).toISOString(),
      sentAt: new Date(Date.now() - 24 * 3600 * 1000).toISOString(),
      openRate: '24.6%',
      deliveredCount: 42,
      onesignalSent: 28,
      webPushSent: 14,
    },
    {
      id: 'hist_daily_summary_init',
      templateId: 'price_09',
      title: "EGO OLE: Good morning, today's market prices!",
      message:
        "Garri don drop for Onitsha, rice don change for Enugu. Check new price before you buy!",
      audience: 'all',
      status: 'Sent',
      scheduledFor: new Date(Date.now() - 4 * 3600 * 1000).toISOString(),
      createdAt: new Date(Date.now() - 4 * 3600 * 1000).toISOString(),
      sentAt: new Date(Date.now() - 4 * 3600 * 1000).toISOString(),
      openRate: '19.8%',
      deliveredCount: 38,
      onesignalSent: 25,
      webPushSent: 13,
    },
  ],
  sentTriggerKeys: [],
  inAppNotifications: [],
  pushQueueState: { ...DEFAULT_PUSH_QUEUE_STATE },
};

function loadPushStore() {
  try {
    if (fs.existsSync(PUSH_STORE_PATH)) {
      const raw = fs.readFileSync(PUSH_STORE_PATH, 'utf-8');
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        if (parsed.pushQueueState && typeof parsed.pushQueueState === 'object') {
          pushStore.pushQueueState = {
            ...DEFAULT_PUSH_QUEUE_STATE,
            ...parsed.pushQueueState,
          };
        }
        if (Array.isArray(parsed.templates) && parsed.templates.length > 0) {
          // Keep only the 31 new 24/7 EGO OLE templates (tpl_01..tpl_31), preserving enabled toggles
          const savedMap = new Map<string, PushTemplateItem>(
            parsed.templates.map((t: PushTemplateItem) => [t.id, t])
          );
          pushStore.templates = DEFAULT_SERVER_TEMPLATES.map((base) => {
            const saved = savedMap.get(base.id);
            if (!saved) return base;
            const stale = isLegacyPushTemplateCopy(saved.title, saved.message);
            return stale
              ? { ...base, enabled: typeof saved.enabled === 'boolean' ? saved.enabled : base.enabled }
              : {
                  ...base,
                  ...saved,
                  title: formatPushNotificationTitle(saved.title),
                  message: formatPushNotificationBody(saved.message),
                };
          });
        }
        if (parsed.autoSettings && typeof parsed.autoSettings === 'object') {
          pushStore.autoSettings = {
            ...DEFAULT_AUTO_PUSH_SETTINGS,
            ...parsed.autoSettings,
            id: 'default',
          };
        }
        if (Array.isArray(parsed.scheduled)) pushStore.scheduled = parsed.scheduled;
        if (Array.isArray(parsed.history)) pushStore.history = parsed.history;
        if (Array.isArray(parsed.sentTriggerKeys)) pushStore.sentTriggerKeys = parsed.sentTriggerKeys;
        if (Array.isArray(parsed.inAppNotifications)) {
          pushStore.inAppNotifications = parsed.inAppNotifications.slice(0, 200);
        }
        if (parsed.config && typeof parsed.config === 'object') {
          if (typeof parsed.config.pushEnabled === 'boolean') {
            serverPushConfig.pushEnabled = parsed.config.pushEnabled;
          }
          if (parsed.config.pushProvider) {
            serverPushConfig.pushProvider = parsed.config.pushProvider;
          }
          // Never read OneSignal or VAPID secrets from data/ files in production
          if (!IS_PRODUCTION_ENV) {
            if (parsed.config.onesignalAppId) {
              serverPushConfig.onesignalAppId = parsed.config.onesignalAppId;
            }
            if (parsed.config.onesignalRestApiKey) {
              serverPushConfig.onesignalRestApiKey = parsed.config.onesignalRestApiKey;
            }
            if (parsed.config.fcmVapidKey && parsed.config.fcmVapidKey !== 'not-set') {
              serverPushConfig.fcmVapidKey = parsed.config.fcmVapidKey;
            }
          }
        }
      }
    }
  } catch (err) {
    console.warn('[Push Store Load Warn]', err);
  }
}

function savePushStore() {
  if (IS_PRODUCTION_ENV) return;
  try {
    const dir = path.dirname(PUSH_STORE_PATH);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    pushStore.config = {
      pushEnabled: serverPushConfig.pushEnabled,
      pushProvider: serverPushConfig.pushProvider,
      onesignalAppId: serverPushConfig.onesignalAppId,
      onesignalRestApiKey: serverPushConfig.onesignalRestApiKey,
      fcmVapidKey: serverPushConfig.fcmVapidKey,
    };
    fs.writeFileSync(PUSH_STORE_PATH, JSON.stringify(pushStore, null, 2), 'utf-8');
  } catch (err) {
    console.warn('[Push Store Save Error]', err);
  }
}

function matchSubscriberAudience(sub: RegisteredPushSubscriber, audience: string): boolean {
  const aud = (audience || 'all').toLowerCase().trim();
  if (aud === 'all') return true;
  if (aud === 'buyers') return sub.role === 'buyer';
  if (aud === 'vendors') return sub.role === 'vendor';
  if (sub.state) return sub.state.toLowerCase() === aud;
  return true;
}

function matchSubscriberTarget(
  sub: RegisteredPushSubscriber,
  audience: string,
  targetVendorId?: string,
  targetOwnerId?: string
): boolean {
  const cleanVendor = (targetVendorId || '').trim();
  const cleanOwner = (targetOwnerId || '').trim();
  if (cleanVendor) {
    if (
      sub.vendorId === cleanVendor ||
      sub.ownerId === cleanVendor ||
      sub.subscriberId === cleanVendor
    ) {
      return true;
    }
    return false;
  }
  if (cleanOwner) {
    if (sub.ownerId === cleanOwner || sub.subscriberId === cleanOwner) {
      return true;
    }
    return false;
  }
  return matchSubscriberAudience(sub, audience);
}

function normalizePushTitle(raw?: string | null): string {
  return formatPushNotificationTitle(raw);
}

function normalizePushMessage(raw?: string | null): string {
  return formatPushNotificationBody(raw);
}

async function dispatchPushToAudience(params: {
  title: string;
  message: string;
  audience: string;
  imageUrl?: string;
  url?: string;
  tag?: string;
  targetVendorId?: string;
  targetOwnerId?: string;
}): Promise<{
  onesignalSent: number;
  webPushSent: number;
  webPushFailed: number;
  eligibleWebPush: number;
  error?: string;
}> {
  let onesignalSent = 0;
  let webPushSent = 0;
  let webPushFailed = 0;
  let dispatchError: string | undefined;

  const cleanTitle = normalizePushTitle(params.title);
  const cleanMessage = normalizePushMessage(params.message);
  const relPath = sanitizeRelativeAppUrl(params.url || '/');
  const targetUrl = buildPublicPushUrl(relPath);
  const tag = params.tag || `ego_ole_push_${Date.now().toString(36)}`;
  const aud = (params.audience || 'all').toLowerCase().trim();

  // 1. OneSignal Dispatch using saved App ID + REST API Key
  const { onesignalAppId: osAppId, onesignalRestApiKey: osRestKey } =
    resolveOneSignalServerCredentials();
  const hasOneSignal =
    (serverPushConfig.pushProvider === 'auto' || serverPushConfig.pushProvider === 'onesignal') &&
    Boolean(osAppId) &&
    Boolean(osRestKey);
  if (hasOneSignal) {
    try {
      // Official full-colour EGO OLE logo icon + white basket silhouette badge derived from same logo
      const osBody: Record<string, unknown> = {
        app_id: osAppId,
        headings: { en: cleanTitle },
        contents: { en: cleanMessage },
        chrome_web_icon: `${PUBLIC_APP_URL}/notification-icon.png`,
        chrome_web_badge: `${PUBLIC_APP_URL}/notification-badge.png`,
        firefox_icon: `${PUBLIC_APP_URL}/notification-icon.png`,
        large_icon: `${PUBLIC_APP_URL}/notification-icon.png`,
        url: targetUrl,
      };

      if (aud === 'all') {
        osBody.included_segments = ['Subscribed Users', 'Total Subscriptions'];
      } else if (aud === 'buyers') {
        osBody.filters = [{ field: 'tag', key: 'role', relation: '=', value: 'buyer' }];
      } else if (aud === 'vendors') {
        osBody.filters = [{ field: 'tag', key: 'role', relation: '=', value: 'vendor' }];
      } else {
        const stateName = aud.charAt(0).toUpperCase() + aud.slice(1);
        osBody.filters = [{ field: 'tag', key: 'state', relation: '=', value: stateName }];
      }

      const targetedOsIds = (params.targetVendorId || params.targetOwnerId)
        ? Array.from(pushSubscribers.values())
            .filter(
              (s) =>
                s.provider === 'onesignal' &&
                s.token &&
                matchSubscriberTarget(s, aud, params.targetVendorId, params.targetOwnerId)
            )
            .map((s) => s.token)
        : [];
      const osPlayerIds =
        targetedOsIds.length > 0
          ? targetedOsIds
          : Array.from(pushSubscribers.values())
              .filter((s) => s.provider === 'onesignal' && s.token && matchSubscriberAudience(s, aud))
              .map((s) => s.token);
      if (osPlayerIds.length > 0) {
        delete osBody.included_segments;
        delete osBody.filters;
        osBody.include_subscription_ids = osPlayerIds.slice(0, 2000);
      }

      const osResp = await fetchOneSignalWithAuthFallback(
        'https://api.onesignal.com/notifications',
        osRestKey,
        { method: 'POST', body: JSON.stringify(osBody) }
      );

      if (osResp.ok) {
        onesignalSent = osPlayerIds.length > 0 ? osPlayerIds.length : 1;
      } else {
        const respText = await osResp.text();
        console.warn('[OneSignal Push Warning]', respText);
        dispatchError = `OneSignal status ${osResp.status}`;
      }
    } catch (osErr) {
      console.warn('[OneSignal Send Exception]', osErr);
      dispatchError = osErr instanceof Error ? osErr.message : 'OneSignal network issue';
    }
  }

  // 2. Real Built-in VAPID Web Push dispatch (target exact vendor/buyer first, fallback to audience)
  const allEnabledWebSubs = Array.from(pushSubscribers.values()).filter(
    (s) => s.enabled && s.subscription
  );
  const targetedWebSubs = (params.targetVendorId || params.targetOwnerId)
    ? allEnabledWebSubs.filter((s) =>
        matchSubscriberTarget(s, aud, params.targetVendorId, params.targetOwnerId)
      )
    : [];
  const matchingWebSubs =
    targetedWebSubs.length > 0
      ? targetedWebSubs
      : allEnabledWebSubs.filter((s) => matchSubscriberAudience(s, aud));
  const eligibleWebPush = matchingWebSubs.length;

  if (webPushClient && runtimeVapidKeys.publicKey && matchingWebSubs.length > 0) {
    // Official full-colour EGO OLE logo icon + white basket silhouette badge derived from same logo
    const webPushPayload = JSON.stringify({
      title: cleanTitle,
      body: cleanMessage,
      icon: '/notification-icon.png',
      badge: '/notification-badge.png',
      path: relPath,
      url: targetUrl,
      tag,
      data: {
        path: relPath,
        url: targetUrl,
        tag,
      },
    });
    let removedExpired = false;
    await Promise.all(
      matchingWebSubs.map(async (sub) => {
        try {
          await webPushClient.sendNotification(sub.subscription!, webPushPayload, {
            TTL: 60 * 60 * 12,
          });
          webPushSent += 1;
        } catch (err) {
          webPushFailed += 1;
          const statusCode =
            typeof err === 'object' && err !== null && 'statusCode' in err
              ? Number((err as { statusCode?: number }).statusCode)
              : 0;
          const errMsg = err instanceof Error ? err.message : String(err);
          console.warn(`[WebPush Send Failed] key=${sub.key} status=${statusCode}:`, errMsg);
          if (statusCode === 404 || statusCode === 410) {
            pushSubscribers.delete(sub.key);
            removedExpired = true;
          } else if (!dispatchError) {
            dispatchError = `WebPush status ${statusCode || 'error'}: ${errMsg.slice(0, 120)}`;
          }
        }
      })
    );
    if (removedExpired) {
      savePushSubscribers();
    }
  }

  return {
    onesignalSent,
    webPushSent,
    webPushFailed,
    eligibleWebPush,
    error: dispatchError,
  };
}

let isCheckingDuePushes = false;
const processingScheduledIds = new Set<string>();

async function checkAndSendDuePushes() {
  if (!serverPushConfig.pushEnabled || isCheckingDuePushes) {
    return;
  }
  isCheckingDuePushes = true;
  try {
    const now = new Date();
    let changed = false;

    // 1. Process explicit items in pushStore.scheduled whose due time has arrived
    for (const item of pushStore.scheduled) {
      if (
        item.status === 'Scheduled' &&
        !processingScheduledIds.has(item.id) &&
        new Date(item.scheduledFor).getTime() <= now.getTime()
      ) {
        processingScheduledIds.add(item.id);
        try {
          const targetPath = resolvePushTargetPath(item.targetUrl, item.templateId, item.title);
          const stateLabel = item.targetState || audienceToStateLabel(item.audience);
          const renderedTitle = renderPushTemplateText(item.title, { state: stateLabel });
          const renderedMessage = renderPushTemplateText(item.message, { state: stateLabel });
          console.log(
            `[Push Scheduler] Auto-sending scheduled push "${renderedTitle}" (${targetPath}) to ${item.audience}...`
          );
          const res = await dispatchPushToAudience({
            title: renderedTitle,
            message: renderedMessage,
            audience: item.audience,
            imageUrl: item.imageUrl,
            url: targetPath,
          });

          const totalDelivered = (res.onesignalSent || 0) + (res.webPushSent || 0);
          item.title = renderedTitle;
          item.message = renderedMessage;
          item.status =
            totalDelivered > 0 || res.eligibleWebPush === 0 || !res.error ? 'Sent' : 'Failed';
          item.sentAt = new Date().toISOString();
          item.onesignalSent = res.onesignalSent;
          item.webPushSent = res.webPushSent;
          item.webPushFailed = res.webPushFailed;
          item.deliveredCount = totalDelivered;
          item.targetUrl = targetPath;
          item.openRate = totalDelivered > 0 ? `${totalDelivered} sent` : '0 sent';
          if (res.error && item.status === 'Failed') {
            item.error = res.error;
          }

          const histIdx = pushStore.history.findIndex((h) => h.id === item.id);
          if (histIdx >= 0) {
            pushStore.history[histIdx] = { ...item };
          } else {
            pushStore.history.unshift({ ...item });
          }

          // Re-queue next run if repeat is daily or weekly
          if (item.repeat === 'daily' || item.repeat === 'weekly') {
            const stepMs = item.repeat === 'daily' ? 24 * 60 * 60 * 1000 : 7 * 24 * 60 * 60 * 1000;
            let nextDueMs = new Date(item.scheduledFor).getTime() + stepMs;
            while (nextDueMs <= now.getTime()) nextDueMs += stepMs;
            const nextItem: ScheduledPushItem = {
              ...item,
              id: `push_rep_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              status: 'Scheduled',
              scheduledFor: new Date(nextDueMs).toISOString(),
              createdAt: new Date().toISOString(),
              sentAt: undefined,
              openRate: `Scheduled (${item.repeat})`,
              deliveredCount: 0,
              onesignalSent: 0,
              webPushSent: 0,
              error: undefined,
            };
            pushStore.scheduled.unshift(nextItem);
            pushStore.history.unshift({ ...nextItem });
          }
          changed = true;
        } finally {
          processingScheduledIds.delete(item.id);
        }
      }
    }

    // 2. Automated Scheduled Categories (WAT UTC+1)
    const watNow = new Date(now.getTime() + 60 * 60 * 1000);
    const lagosHour = watNow.getUTCHours();
    const lagosMinute = watNow.getUTCMinutes();
    const todayYmd = watNow.toISOString().slice(0, 10);
    const dayOfWeek = watNow.getUTCDay(); // 5 = Friday

    const runAutoTemplate = async (templateId: string, key: string, url: string) => {
      const tmpl = pushStore.templates.find((t) => t.id === templateId);
      if (!tmpl?.enabled || pushStore.sentTriggerKeys.includes(key)) return;
      pushStore.sentTriggerKeys.push(key);
      const stateLabel = audienceToStateLabel(tmpl.defaultAudience);
      const renderedTitle = renderPushTemplateText(tmpl.title, { state: stateLabel });
      const renderedMessage = renderPushTemplateText(tmpl.message, { state: stateLabel });
      const res = await dispatchPushToAudience({
        title: renderedTitle,
        message: renderedMessage,
        audience: tmpl.defaultAudience,
        url,
      });
      const totalDelivered = (res.onesignalSent || 0) + (res.webPushSent || 0);
      pushStore.history.unshift({
        id: `auto_${Date.now()}_${templateId}`,
        templateId: tmpl.id,
        title: renderedTitle,
        message: renderedMessage,
        audience: tmpl.defaultAudience,
        targetState: stateLabel,
        targetUrl: url,
        status: 'Sent',
        scheduledFor: now.toISOString(),
        createdAt: now.toISOString(),
        sentAt: now.toISOString(),
        openRate: totalDelivered > 0 ? `${totalDelivered} sent` : '0 sent',
        deliveredCount: totalDelivered,
        onesignalSent: res.onesignalSent,
        webPushSent: res.webPushSent,
      });
      changed = true;
    };

    // Automated Scheduled Categories respect Master ON/OFF switch
    const autoCfg = pushStore.autoSettings || DEFAULT_AUTO_PUSH_SETTINGS;
    if (autoCfg.masterEnabled) {
      // Template 6: Market Day Reminder (6:00 AM WAT)
      if (lagosHour === 6 && lagosMinute >= 0 && lagosMinute <= 15) {
        await runAutoTemplate('tpl_06', `market_day_${todayYmd}`, '/markets');
      }

      // Template 7: Weekend Market Special (Friday 6:00 PM WAT)
      if (dayOfWeek === 5 && lagosHour === 18 && lagosMinute <= 20) {
        await runAutoTemplate('tpl_07', `weekend_special_${todayYmd}`, '/markets');
      }

      // Festive & Christmas check (Templates 22-26 at 8:00 AM WAT)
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
      if (festiveTemplateId && lagosHour === 8 && lagosMinute <= 25) {
        await runAutoTemplate(festiveTemplateId, `festive_${festiveTemplateId}_${todayYmd}`, '/markets');
      }
    }

    if (changed) {
      savePushStore();
    }
  } finally {
    isCheckingDuePushes = false;
  }
}

let isCheckingTimeBased = false;

async function checkTimeBasedAutoPushes() {
  if (!serverPushConfig.pushEnabled || isCheckingTimeBased) return;
  const autoCfg = pushStore.autoSettings || DEFAULT_AUTO_PUSH_SETTINGS;
  if (!autoCfg.masterEnabled) return;

  isCheckingTimeBased = true;
  try {
    const now = new Date();
    const watNow = new Date(now.getTime() + 60 * 60 * 1000);
    const watHour = watNow.getUTCHours();
    const watMinute = watNow.getUTCMinutes();
    const todayYmd = watNow.toISOString().slice(0, 10);
    const nowTotal = watHour * 60 + watMinute;
    let changed = false;

    const parseTime = (val: string, fallbackH: number) => {
      const m = /^(\d{2}):(\d{2})$/.exec((val || '').trim());
      if (!m) return fallbackH * 60;
      return Math.min(23, Number(m[1])) * 60 + Math.min(59, Number(m[2]));
    };

    const periods: Array<{ period: TimeBasedPushPeriod; enabled: boolean; targetMin: number }> = [
      { period: 'morning', enabled: autoCfg.morningEnabled, targetMin: parseTime(autoCfg.morningTime, 7) },
      { period: 'afternoon', enabled: autoCfg.afternoonEnabled, targetMin: parseTime(autoCfg.afternoonTime, 13) },
      { period: 'night', enabled: autoCfg.nightEnabled, targetMin: parseTime(autoCfg.nightTime, 19) },
    ];

    for (const p of periods) {
      if (!p.enabled) continue;
      if (nowTotal !== p.targetMin) continue;
      const triggerKey = `time_${p.period}_${todayYmd}`;
      if (pushStore.sentTriggerKeys.includes(triggerKey)) continue;
      pushStore.sentTriggerKeys.push(triggerKey);

      const def = TIME_BASED_PUSH_TEMPLATES[p.period];
      const vars = { state: 'South East', marketName: 'All South East Markets' };
      const renderedTitle = renderPushTemplateText(def.title, vars);
      const renderedMessage = renderPushTemplateText(def.fallbackMessage, vars);
      const res = await dispatchPushToAudience({
        title: renderedTitle,
        message: renderedMessage,
        audience: 'all',
        url: '/markets',
      });
      const totalDelivered = (res.onesignalSent || 0) + (res.webPushSent || 0);
      pushStore.history.unshift({
        id: `time_${Date.now()}_${p.period}`,
        templateId: p.period === 'morning' ? 'tpl_01' : p.period === 'afternoon' ? 'tpl_13' : 'tpl_02',
        title: renderedTitle,
        message: renderedMessage,
        audience: 'all',
        targetState: 'South East',
        targetUrl: '/markets',
        status: 'Sent',
        scheduledFor: now.toISOString(),
        createdAt: now.toISOString(),
        sentAt: now.toISOString(),
        openRate: totalDelivered > 0 ? `${totalDelivered} sent` : '0 sent',
        deliveredCount: totalDelivered,
        onesignalSent: res.onesignalSent,
        webPushSent: res.webPushSent,
      });
      changed = true;
    }

    if (changed) savePushStore();
  } finally {
    isCheckingTimeBased = false;
  }
}

function startPushCronJob() {
  loadPushStore();
  loadPushSubscribers();
  // Initial check after boot
  setTimeout(() => {
    void checkAndSendDuePushes();
  }, 1500);
  // Real-time scheduler checks every 15 seconds so scheduled Date & Time fires promptly
  setInterval(() => {
    void checkAndSendDuePushes();
  }, 15 * 1000);
  // Time-based Morning / Afternoon / Night auto push check runs every 1 minute
  setInterval(() => {
    void checkTimeBasedAutoPushes();
  }, 60 * 1000);
}

async function runWithRetry<T>(fn: () => Promise<T>, maxAttempts = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient =
        msg.includes('503') ||
        msg.includes('500') ||
        msg.includes('UNAVAILABLE') ||
        msg.includes('DEADLINE_EXCEEDED');
      if (!isTransient || attempt >= maxAttempts) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 600 * attempt));
    }
  }
  throw lastError;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(
    express.json({
      limit: '8mb',
      verify: (req: Request, _res: Response, buf: Buffer) => {
        if ((req.originalUrl || '').startsWith('/api/paystack/webhook')) {
          (req as Request & { rawBody?: Buffer }).rawBody = buf;
        }
      },
    })
  );

  // Defense-in-depth security headers
  app.use((req: Request, res: Response, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(self), geolocation=(self), microphone=()');
    const forwardedProto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
    if (req.secure || forwardedProto === 'https') {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
  });

  // Strip prototype pollution keys from incoming JSON bodies and query objects
  const stripUnsafeObjectKeys = (value: unknown, depth = 0): void => {
    if (!value || typeof value !== 'object' || depth > 8) return;
    if (Array.isArray(value)) {
      for (const item of value) stripUnsafeObjectKeys(item, depth + 1);
      return;
    }
    const obj = value as Record<string, unknown>;
    for (const key of Object.keys(obj)) {
      if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
        delete obj[key];
      } else {
        stripUnsafeObjectKeys(obj[key], depth + 1);
      }
    }
  };
  app.use((req: Request, _res: Response, next) => {
    if (req.body && typeof req.body === 'object') stripUnsafeObjectKeys(req.body);
    if (req.query && typeof req.query === 'object') stripUnsafeObjectKeys(req.query);
    next();
  });

  // Ensure API responses, HTML shell, manifest, service worker, and version.json are never served stale
  app.use((req: Request, res: Response, next) => {
    const p = req.path || '';
    if (
      p === '/' ||
      p === '/index.html' ||
      p === '/version.json' ||
      p === '/manifest.json' ||
      p === '/manifest.webmanifest' ||
      p === '/sw.js' ||
      p === '/dev-sw.js' ||
      p === '/sw-push.js' ||
      p === '/registerSW.js' ||
      p.startsWith('/api/')
    ) {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
    }
    if (p === '/manifest.json' || p === '/manifest.webmanifest') {
      res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
    }
    next();
  });

  let serverSupabaseClient: SupabaseClient | null = null;
  const getServerSupabase = (): SupabaseClient | null => {
    if (serverSupabaseClient) return serverSupabaseClient;
    const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
    const key = (
      process.env.SUPABASE_SERVICE_ROLE_KEY ||
      process.env.SUPABASE_ANON_KEY ||
      process.env.VITE_SUPABASE_ANON_KEY ||
      ''
    ).trim();
    if (!url || !key) return null;
    serverSupabaseClient = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    return serverSupabaseClient;
  };

  const extractUnknownColFromPgErr = (errMsg: string): string | null => {
    const pgrst = /Could not find the '([^']+)' column/i.exec(errMsg);
    if (pgrst?.[1]) return pgrst[1];
    const pg = /column "([^"]+)" of relation/i.exec(errMsg);
    if (pg?.[1]) return pg[1];
    const pg2 = /column ([a-zA-Z0-9_]+) does not exist/i.exec(errMsg);
    if (pg2?.[1]) return pg2[1];
    return null;
  };

  const upsertNotificationRowResilient = async (
    sb: SupabaseClient,
    rawRow: Record<string, unknown>
  ): Promise<{ ok: boolean; row?: Record<string, unknown>; error?: string }> => {
    const current: Record<string, unknown> = { ...rawRow };
    for (let attempt = 0; attempt < 24; attempt++) {
      const { data, error } = await sb
        .from('notifications')
        .upsert(current, { onConflict: 'id' })
        .select('*')
        .maybeSingle();
      if (!error) {
        return { ok: true, row: (data as Record<string, unknown> | null) || current };
      }
      const msg = error.message || '';
      const badCol = extractUnknownColFromPgErr(msg);
      if (badCol && Object.prototype.hasOwnProperty.call(current, badCol)) {
        delete current[badCol];
        continue;
      }
      return { ok: false, error: msg };
    }
    return { ok: false, error: 'Too many unknown column retries on notifications upsert.' };
  };

  const updateNotificationRowResilient = async (
    sb: SupabaseClient,
    id: string,
    rawPatch: Record<string, unknown>
  ): Promise<{ ok: boolean; error?: string }> => {
    const current: Record<string, unknown> = { ...rawPatch };
    for (let attempt = 0; attempt < 16; attempt++) {
      if (Object.keys(current).length === 0) return { ok: true };
      const { error } = await sb.from('notifications').update(current).eq('id', id);
      if (!error) return { ok: true };
      const msg = error.message || '';
      const badCol = extractUnknownColFromPgErr(msg);
      if (badCol && Object.prototype.hasOwnProperty.call(current, badCol)) {
        delete current[badCol];
        continue;
      }
      return { ok: false, error: msg };
    }
    return { ok: false, error: 'Failed updating notification row.' };
  };

  interface ServerCreateNotificationInput {
    id?: string;
    type: string;
    title: string;
    message: string;
    whatsappMessage?: string;
    relatedId?: string;
    targetRole?: 'admin' | 'owner' | 'vendor' | 'buyer' | 'all';
    targetUserId?: string;
    targetPhone?: string;
    linkUrl?: string;
    createdBy?: string;
    vendorId?: string;
    vendorName?: string;
    vendorPhoto?: string;
    vendorPhone?: string;
    stallId?: string;
    stallSlug?: string;
    stallLocation?: string;
    marketId?: string;
    marketName?: string;
    marketDay?: string;
    stallItemId?: string;
    productName?: string;
    productPhoto?: string;
    oldPrice?: number;
    newPrice?: number;
    targetAudience?: string;
    sendApp?: boolean;
    sendPush?: boolean;
    sendWhatsapp?: boolean;
    dedupeKey?: string;
    createdAtMs?: number;
    ownerId?: string;
  }

  const createServerNotification = async (input: ServerCreateNotificationInput) => {
    const nowMs = Math.round(Number(input.createdAtMs) || Date.now());
    const cleanType = (input.type || 'admin_broadcast').trim();
    const cleanTitle = (input.title || '').trim().slice(0, 180);
    const cleanMessage = (input.message || '').trim().slice(0, 1000);
    const cleanDedupeKey = (input.dedupeKey || '').trim().slice(0, 180);
    const cleanId =
      (input.id || '').trim() ||
      `notif_${nowMs.toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
    const targetRole = input.targetRole || 'all';
    const targetUserId = (input.targetUserId || '').trim();
    const targetPhone = (input.targetPhone || '').trim();
    const relatedId = (input.relatedId || '').trim();
    const linkUrl = (input.linkUrl || '').trim();
    const createdBy = (input.createdBy || input.ownerId || 'system').trim();

    const payloadObj = {
      id: cleanId,
      type: cleanType,
      title: cleanTitle,
      message: cleanMessage,
      whatsappMessage: (input.whatsappMessage || cleanMessage).slice(0, 1000),
      vendorId: (input.vendorId || '').trim(),
      vendorName: (input.vendorName || 'EGO OLE Market').trim(),
      vendorPhoto: (input.vendorPhoto || '').trim(),
      vendorPhone: (input.vendorPhone || '').trim(),
      stallId: (input.stallId || '').trim(),
      stallSlug: (input.stallSlug || '').trim(),
      stallLocation: (input.stallLocation || input.marketName || 'Southeast Market').trim(),
      marketId: (input.marketId || '').trim(),
      marketName: (input.marketName || '').trim(),
      marketDay: (input.marketDay || 'All').trim(),
      stallItemId: (input.stallItemId || '').trim(),
      productName: (input.productName || '').trim(),
      productPhoto: (input.productPhoto || '').trim(),
      oldPrice: Number(input.oldPrice) || 0,
      newPrice: Number(input.newPrice) || 0,
      targetAudience: (input.targetAudience || 'all').trim(),
      targetRole,
      targetUserId,
      targetPhone,
      relatedId,
      linkUrl,
      isRead: false,
      readByUserIds: [] as string[],
      createdBy,
      sendApp: input.sendApp !== false,
      sendWhatsapp: Boolean(input.sendWhatsapp),
      appSentCount: 1,
      whatsappSentCount: input.sendWhatsapp ? 1 : 0,
      groupedUpdateCount: 1,
      dedupeKey: cleanDedupeKey || `${cleanType}_${relatedId || cleanId}`,
      createdAtMs: nowMs,
      ownerId: (input.ownerId || createdBy || 'system').trim(),
    };

    const sb = getServerSupabase();
    let persistedToSupabase = false;
    let supabaseError: string | undefined;

    if (sb) {
      if (cleanDedupeKey) {
        const { data: existingRows } = await sb
          .from('notifications')
          .select('*')
          .eq('dedupe_key', cleanDedupeKey)
          .limit(1);
        if (Array.isArray(existingRows) && existingRows.length > 0) {
          return {
            ok: true,
            duplicate: true,
            persistedToSupabase: true,
            notification: existingRows[0],
          };
        }
      }

      const dbRow: Record<string, unknown> = {
        id: payloadObj.id,
        type: payloadObj.type,
        title: payloadObj.title,
        message: payloadObj.message,
        whatsapp_message: payloadObj.whatsappMessage,
        vendor_id: payloadObj.vendorId,
        vendor_name: payloadObj.vendorName,
        vendor_photo: payloadObj.vendorPhoto,
        vendor_phone: payloadObj.vendorPhone,
        stall_id: payloadObj.stallId,
        stall_slug: payloadObj.stallSlug,
        stall_location: payloadObj.stallLocation,
        market_id: payloadObj.marketId,
        market_name: payloadObj.marketName,
        market_day: payloadObj.marketDay,
        stall_item_id: payloadObj.stallItemId,
        product_name: payloadObj.productName,
        product_photo: payloadObj.productPhoto,
        old_price: payloadObj.oldPrice,
        new_price: payloadObj.newPrice,
        target_audience: payloadObj.targetAudience,
        target_role: payloadObj.targetRole,
        target_user_id: payloadObj.targetUserId,
        target_phone: payloadObj.targetPhone,
        related_id: payloadObj.relatedId,
        link_url: payloadObj.linkUrl,
        is_read: false,
        read_by_user_ids: [],
        created_by: payloadObj.createdBy,
        send_app: payloadObj.sendApp,
        send_whatsapp: payloadObj.sendWhatsapp,
        app_sent_count: payloadObj.appSentCount,
        whatsapp_sent_count: payloadObj.whatsappSentCount,
        grouped_update_count: payloadObj.groupedUpdateCount,
        dedupe_key: payloadObj.dedupeKey,
        created_at_ms: payloadObj.createdAtMs,
        owner_id: payloadObj.ownerId,
        payload: payloadObj,
        created_at: new Date(nowMs).toISOString(),
      };

      const savedRes = await upsertNotificationRowResilient(sb, dbRow);
      persistedToSupabase = savedRes.ok;
      supabaseError = savedRes.error;
    }

    if (input.sendPush && cleanTitle && cleanMessage) {
      const pushAudience =
        targetRole === 'vendor'
          ? 'vendors'
          : targetRole === 'buyer'
            ? 'buyers'
            : 'all';
      void dispatchPushToAudience({
        title: normalizePushTitle(cleanTitle),
        message: normalizePushMessage(cleanMessage),
        audience: pushAudience,
        url: linkUrl || '/notifications',
        tag: payloadObj.dedupeKey || payloadObj.id,
        targetVendorId: targetRole === 'vendor' ? targetUserId || payloadObj.vendorId : undefined,
        targetOwnerId: targetRole === 'buyer' ? targetUserId || payloadObj.ownerId : undefined,
      }).catch(() => {});
    }

    return {
      ok: true,
      duplicate: false,
      persistedToSupabase,
      ...(supabaseError ? { supabaseError } : {}),
      notification: payloadObj,
    };
  };

  // Cloud Run health check endpoint
  app.get('/api/health', (_req: Request, res: Response) => {
    res.status(200).json({ status: 'ok', port: PORT, uptime: process.uptime() });
  });

  app.post('/api/ai/stall-redesign', async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as StallRedesignRequestBody;
      const photoDataUrl = typeof body.photoDataUrl === 'string' ? body.photoDataUrl : '';
      const parsedImage = parseDataUrl(photoDataUrl);
      if (!parsedImage) {
        res.status(400).json({
          error: 'Please upload or capture a product photo first before running AI Redesign.',
        });
        return;
      }

      const ai = getAiClient();

      const currentTitle = (body.itemName || '').trim().slice(0, 80);
      const currentDesc = (body.description || '').trim().slice(0, 400);
      const currentCategory = (body.category || '').trim().slice(0, 60);
      const unit = (body.unit || 'unit').trim().slice(0, 32);
      const currentPrice = Number(body.currentPrice) || 0;
      const stallName = (body.stallName || 'Market Stall').trim().slice(0, 100);
      const marketName = (body.marketName || 'Southeast Nigerian Market').trim().slice(0, 100);
      const state = (body.state || 'Anambra').trim().slice(0, 30);
      const categories = Array.isArray(body.availableCategories)
        ? body.availableCategories
            .map((c) => String(c || '').trim())
            .filter(Boolean)
            .slice(0, 30)
        : [];

      const prompt = [
        'Inspect this Nigerian market product photo and vendor listing details, then return structured improvements for an EGO OLE online stall card.',
        `Stall: ${stallName} (${marketName}, ${state} State, Nigeria)`,
        `Current Title: ${currentTitle || '(not provided)'}`,
        `Current Description: ${currentDesc || '(not provided)'}`,
        `Current Category: ${currentCategory || '(not provided)'}`,
        `Unit of Sale: ${unit}`,
        `Current Price (NGN): ${currentPrice > 0 ? currentPrice : '(not set)'}`,
        categories.length > 0
          ? `Preferred Existing Categories (pick one exact match if it fits, otherwise give a short clean category): ${categories.join(', ')}`
          : '',
        'Tasks:',
        '1. Suggest a crisp, trustworthy, professional Nigerian marketplace product title (2-80 chars, no spammy caps/emojis).',
        '2. Suggest a clearer, appetizing/trust-building 1-2 sentence buyer description mentioning freshness, pack/unit, or practical use (max 320 chars).',
        '3. Suggest the best matching Category (2-60 chars).',
        '4. Suggest 3 to 5 concise search tags (single words or 2-word phrases, max 30 chars each).',
        '5. Estimate a realistic Fair Price in Nigerian Naira (integer >= 100) for that unit in Southeast Nigeria, plus a brief priceNote.',
        '6. Analyze the photo composition and lighting for a 1:1 square stall card crop:',
        '   - cropCenterX (0.2 to 0.8) and cropCenterY (0.2 to 0.8): normalized center of the main product subject.',
        '   - zoomFactor (1.0 to 1.4): slight zoom to remove cluttered edges while keeping the full item clearly visible.',
        '   - brightnessPercent (100 to 124), contrastPercent (100 to 118), saturationPercent (98 to 118), warmthShift (-6 to 10): balanced studio brightening and color cleanup without blowing out highlights.',
        '   - enhancementSummary: 1 short sentence describing the visual enhancement.',
      ]
        .filter(Boolean)
        .join('\n');

      const response = await runWithRetry(() =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType: parsedImage.mimeType,
                  data: parsedImage.data,
                },
              },
              { text: prompt },
            ],
          },
          config: {
            systemInstruction:
              'You are an e-commerce merchandising and photo-framing assistant for EGO OLE?, a live Igbo & Southeast Nigerian marketplace. Always produce accurate, honest product details grounded in what is actually visible in the photo and reasonable Nigerian Naira market pricing.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                suggestedTitle: { type: Type.STRING },
                suggestedDescription: { type: Type.STRING },
                suggestedCategory: { type: Type.STRING },
                suggestedTags: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                suggestedFairPrice: { type: Type.NUMBER },
                priceNote: { type: Type.STRING },
                photoAnalysis: {
                  type: Type.OBJECT,
                  properties: {
                    cropCenterX: { type: Type.NUMBER },
                    cropCenterY: { type: Type.NUMBER },
                    zoomFactor: { type: Type.NUMBER },
                    brightnessPercent: { type: Type.NUMBER },
                    contrastPercent: { type: Type.NUMBER },
                    saturationPercent: { type: Type.NUMBER },
                    warmthShift: { type: Type.NUMBER },
                    enhancementSummary: { type: Type.STRING },
                  },
                  required: [
                    'cropCenterX',
                    'cropCenterY',
                    'zoomFactor',
                    'brightnessPercent',
                    'contrastPercent',
                    'saturationPercent',
                    'warmthShift',
                    'enhancementSummary',
                  ],
                },
              },
              required: [
                'suggestedTitle',
                'suggestedDescription',
                'suggestedCategory',
                'suggestedTags',
                'suggestedFairPrice',
                'priceNote',
                'photoAnalysis',
              ],
            },
          },
        })
      );

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({ error: 'AI returned an empty response. Please try again.' });
        return;
      }

      const raw = JSON.parse(rawText) as Partial<AiStallRedesignResult>;
      const rawTags = Array.isArray(raw.suggestedTags) ? raw.suggestedTags : [];
      const sanitizedTags = rawTags
        .map((t) => String(t || '').trim().replace(/^#/, '').slice(0, 30))
        .filter(Boolean)
        .slice(0, 5);

      const cleanPrice = Math.max(
        50,
        Math.min(
          100000000,
          Math.round(Number(raw.suggestedFairPrice) || currentPrice || 1000)
        )
      );

      const pa = (raw.photoAnalysis || {}) as Partial<AiPhotoAnalysis>;

      const sanitized: AiStallRedesignResult = {
        suggestedTitle:
          String(raw.suggestedTitle || currentTitle || 'Quality Market Item')
            .trim()
            .slice(0, 80) || 'Quality Market Item',
        suggestedDescription: String(raw.suggestedDescription || currentDesc || '')
          .trim()
          .slice(0, 380),
        suggestedCategory:
          String(raw.suggestedCategory || currentCategory || 'Foodstuff')
            .trim()
            .slice(0, 60) || 'Foodstuff',
        suggestedTags: sanitizedTags,
        suggestedFairPrice: cleanPrice,
        priceNote: String(raw.priceNote || `Estimated fair rate per ${unit} in ${state}.`)
          .trim()
          .slice(0, 140),
        photoAnalysis: {
          cropCenterX: clamp(Number(pa.cropCenterX ?? 0.5), 0.2, 0.8),
          cropCenterY: clamp(Number(pa.cropCenterY ?? 0.5), 0.2, 0.8),
          zoomFactor: clamp(Number(pa.zoomFactor ?? 1.08), 1.0, 1.45),
          brightnessPercent: clamp(Number(pa.brightnessPercent ?? 110), 96, 126),
          contrastPercent: clamp(Number(pa.contrastPercent ?? 108), 100, 122),
          saturationPercent: clamp(Number(pa.saturationPercent ?? 106), 96, 122),
          warmthShift: clamp(Number(pa.warmthShift ?? 3), -8, 12),
          enhancementSummary:
            String(
              pa.enhancementSummary ||
                'Brightened lighting, balanced contrast, and cropped 1:1 around the product.'
            )
              .trim()
              .slice(0, 160),
        },
      };

      res.json(sanitized);
    } catch (err) {
      const statusCode =
        typeof err === 'object' &&
        err !== null &&
        'statusCode' in err &&
        typeof (err as { statusCode?: number }).statusCode === 'number'
          ? (err as { statusCode: number }).statusCode
          : typeof err === 'object' &&
              err !== null &&
              'status' in err &&
              typeof (err as { status?: number }).status === 'number'
            ? (err as { status: number }).status
            : 500;
      const message =
        err instanceof Error ? err.message : 'Unable to generate AI Stall Redesign right now.';
      const lower = message.toLowerCase();
      if (lower.includes('api_key_invalid') || lower.includes('permission_denied')) {
        res.status(403).json({
          error: 'Gemini API key error. Please check your key in Settings > Secrets.',
        });
        return;
      }
      if (lower.includes('resource_exhausted') || statusCode === 429) {
        res.status(429).json({
          error: 'AI service is busy right now. Please wait a moment and try again.',
        });
        return;
      }
      res.status(statusCode >= 400 && statusCode < 600 ? statusCode : 500).json({
        error: message,
      });
    }
  });

  app.post('/api/admin/send-invite-email', async (req: Request, res: Response) => {
    try {
      const { email, name, inviteUrl, inviteCode } = req.body || {};
      const cleanEmail = String(email || '').trim().toLowerCase();
      const cleanName = String(name || 'Admin').trim().slice(0, 80);
      const cleanUrl = String(inviteUrl || '').trim();
      const cleanCode = String(inviteCode || '').trim();

      if (!cleanEmail || !cleanUrl) {
        res.status(400).json({ error: 'Email and inviteUrl are required.' });
        return;
      }

      console.log(`[Admin Invite Dispatched] Recipient: ${cleanName} <${cleanEmail}>`);
      if (cleanCode) {
        console.log(`[Admin Invite Code] ${cleanCode} (Code expires in 24 hours)`);
      }
      console.log(`[Admin Invite Link] ${cleanUrl}`);

      res.json({
        success: true,
        message: `Admin invite created for ${cleanEmail}. Code expires in 24 hours.`,
        inviteUrl: cleanUrl,
      });
    } catch (err) {
      console.error('Failed to dispatch admin invite email:', err);
      res.status(500).json({ error: 'Unable to process invite email request.' });
    }
  });

  app.get('/api/push/public-config', async (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    try {
      const enabledSubs = Array.from(pushSubscribers.values()).filter((s) => s.enabled);
      const activeCount = enabledSubs.length;
      const webPushSubscriberCount = enabledSubs.filter((s) => Boolean(s.subscription?.endpoint)).length;
      const verified = await verifyOneSignalServerConnection();
      const effectiveSubs = Math.max(activeCount, verified.messageablePlayers ?? verified.players ?? 0);
      const vapidPub =
        (process.env.VAPID_PUBLIC_KEY || process.env.VITE_VAPID_PUBLIC_KEY || runtimeVapidKeys.publicKey || '').trim();
      const vapidPriv = (process.env.VAPID_PRIVATE_KEY || runtimeVapidKeys.privateKey || '').trim();
      const vapidReady = Boolean(vapidPub && vapidPriv && webPushClient);
      const onesignalConfigured = Boolean(verified.onesignalAppId && verified.hasOneSignalRestApiKey);
      res.status(200).json({
        ok: true,
        configured: onesignalConfigured,
        appId: verified.onesignalAppId,
        pushEnabled: IS_PRODUCTION_ENV ? onesignalConfigured : serverPushConfig.pushEnabled,
        pushProvider: IS_PRODUCTION_ENV ? 'onesignal' : serverPushConfig.pushProvider,
        vapidPublicKey: vapidPub || '',
        onesignalAppId: verified.onesignalAppId,
        fcmVapidKey: serverPushConfig.fcmVapidKey === 'not-set' ? '' : serverPushConfig.fcmVapidKey,
        hasOneSignalRestApiKey: verified.hasOneSignalRestApiKey,
        onesignalKeyVerified: verified.keyVerified,
        onesignalStatusCode: verified.statusCode,
        onesignalStatusMessage: verified.statusMessage,
        onesignalPlayers: verified.messageablePlayers ?? verified.players,
        registeredCount: effectiveSubs,
        webPushSubscriberCount,
        vapidReady,
        vapidOptional: true,
        envConfigured: {
          ONESIGNAL_APP_ID: Boolean(verified.onesignalAppId),
          ONESIGNAL_REST_API_KEY: verified.hasOneSignalRestApiKey,
        },
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        configured: false,
        appId: '',
        pushEnabled: false,
        pushProvider: 'onesignal',
        onesignalAppId: '',
        vapidPublicKey: '',
        hasOneSignalRestApiKey: false,
        onesignalKeyVerified: false,
        onesignalStatusCode: 'network_error',
        onesignalStatusMessage:
          err instanceof Error ? err.message : 'Unexpected error loading push config.',
        registeredCount: 0,
        webPushSubscriberCount: 0,
        vapidReady: false,
      });
    }
  });

  app.get('/api/push/admin-config', async (_req: Request, res: Response) => {
    const enabledSubs = Array.from(pushSubscribers.values()).filter((s) => s.enabled);
    const activeCount = enabledSubs.length;
    const webPushSubscriberCount = enabledSubs.filter((s) => Boolean(s.subscription?.endpoint)).length;
    const verified = await verifyOneSignalServerConnection();
    const effectiveSubs = Math.max(activeCount, verified.messageablePlayers ?? verified.players ?? 0);
    res.json({
      ok: true,
      pushEnabled: serverPushConfig.pushEnabled,
      pushProvider: serverPushConfig.pushProvider,
      onesignalAppId: verified.onesignalAppId,
      hasOneSignalRestApiKey: verified.hasOneSignalRestApiKey,
      onesignalKeyVerified: verified.keyVerified,
      onesignalStatusCode: verified.statusCode,
      onesignalStatusMessage: verified.statusMessage,
      onesignalPlayers: verified.messageablePlayers ?? verified.players,
      registeredCount: effectiveSubs,
      webPushSubscriberCount,
      vapidReady: Boolean(webPushClient && runtimeVapidKeys.publicKey),
    });
  });

  app.get('/api/push/verify', async (_req: Request, res: Response) => {
    const verified = await verifyOneSignalServerConnection();
    res.json({
      ok: verified.keyVerified,
      ...verified,
    });
  });

  app.post('/api/push/admin-config', (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const adminActorId = typeof body.adminActorId === 'string' ? body.adminActorId.trim() : '';
      if (!adminActorId || !/^[a-zA-Z0-9_-]{3,128}$/.test(adminActorId)) {
        res.status(401).json({ error: 'Valid admin actor is required.' });
        return;
      }

      if (typeof body.pushEnabled === 'boolean') {
        serverPushConfig.pushEnabled = body.pushEnabled;
      }
      if (
        typeof body.pushProvider === 'string' &&
        ['auto', 'webpush', 'onesignal', 'fcm'].includes(body.pushProvider)
      ) {
        serverPushConfig.pushProvider = body.pushProvider as PushProviderMode;
      }
      if (typeof body.onesignalAppId === 'string') {
        serverPushConfig.onesignalAppId = body.onesignalAppId.trim().slice(0, 120);
      }
      if (typeof body.onesignalRestApiKey === 'string' && body.onesignalRestApiKey.trim()) {
        serverPushConfig.onesignalRestApiKey = body.onesignalRestApiKey.trim().slice(0, 240);
      }
      if (body.clearOneSignalRestApiKey === true) {
        serverPushConfig.onesignalRestApiKey = (process.env.ONESIGNAL_REST_API_KEY || '').trim();
      }
      if (typeof body.fcmVapidKey === 'string') {
        serverPushConfig.fcmVapidKey = body.fcmVapidKey.trim().slice(0, 200);
      }

      savePushStore();

      res.json({
        ok: true,
        pushEnabled: serverPushConfig.pushEnabled,
        pushProvider: serverPushConfig.pushProvider,
        onesignalAppId: serverPushConfig.onesignalAppId,
        fcmVapidKey: serverPushConfig.fcmVapidKey,
        hasOneSignalRestApiKey: Boolean(serverPushConfig.onesignalRestApiKey),
      });
    } catch (err) {
      console.error('Failed to update push config:', err);
      res.status(500).json({ error: 'Unable to save push configuration.' });
    }
  });

  app.post('/api/push/register', (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const subscriberId =
        typeof body.subscriberId === 'string' && /^[a-zA-Z0-9_-]{3,128}$/.test(body.subscriberId.trim())
          ? body.subscriberId.trim()
          : `sub_anon_${Date.now().toString(36)}`;
      const ownerId =
        typeof body.ownerId === 'string' && /^[a-zA-Z0-9_-]{3,128}$/.test(body.ownerId.trim())
          ? body.ownerId.trim()
          : subscriberId;
      const providerRaw = typeof body.provider === 'string' ? body.provider.trim() : 'webpush';
      const provider: RegisteredPushSubscriber['provider'] =
        providerRaw === 'onesignal' || providerRaw === 'fcm' ? providerRaw : 'webpush';
      const enabled = body.enabled !== false;
      const token = typeof body.token === 'string' ? body.token.trim().slice(0, 4096) : '';
      const roleRaw = typeof body.role === 'string' ? body.role.trim() : 'buyer';
      const role: RegisteredPushSubscriber['role'] =
        roleRaw === 'vendor' || roleRaw === 'admin' ? roleRaw : 'buyer';
      const vendorId =
        typeof body.vendorId === 'string' ? body.vendorId.trim().slice(0, 128) : undefined;
      const state =
        typeof body.state === 'string' && body.state.trim()
          ? body.state.trim().slice(0, 60)
          : undefined;

      let validatedSub: RegisteredPushSubscriber['subscription'] | undefined;
      if (body.subscription && typeof body.subscription === 'object') {
        const subObj = body.subscription as {
          endpoint?: unknown;
          keys?: { p256dh?: unknown; auth?: unknown };
        };
        if (
          typeof subObj.endpoint === 'string' &&
          (subObj.endpoint.startsWith('https://') || subObj.endpoint.startsWith('http://localhost')) &&
          subObj.keys &&
          typeof subObj.keys.p256dh === 'string' &&
          typeof subObj.keys.auth === 'string'
        ) {
          validatedSub = {
            endpoint: subObj.endpoint.slice(0, 2048),
            keys: {
              p256dh: subObj.keys.p256dh.slice(0, 512),
              auth: subObj.keys.auth.slice(0, 512),
            },
          };
        }
      }

      if (!token && !validatedSub && enabled) {
        res.status(400).json({ error: 'A valid push token or subscription is required.' });
        return;
      }

      const key = `${subscriberId}:${provider}`;
      const existing = pushSubscribers.get(key);

      // Deduplicate by identical Web Push endpoint so one device isn't double-notified
      if (validatedSub?.endpoint) {
        for (const [otherKey, otherSub] of pushSubscribers.entries()) {
          if (otherKey !== key && otherSub.subscription?.endpoint === validatedSub.endpoint) {
            pushSubscribers.delete(otherKey);
          }
        }
      }

      pushSubscribers.set(key, {
        key,
        subscriberId,
        ownerId,
        provider,
        token: token || validatedSub?.endpoint || existing?.token || subscriberId,
        subscription: validatedSub || existing?.subscription,
        role,
        vendorId: vendorId || existing?.vendorId,
        state: state || existing?.state,
        enabled,
        updatedAtMs: Date.now(),
      });
      savePushSubscribers();

      const enabledSubs = Array.from(pushSubscribers.values()).filter((s) => s.enabled);
      const activeCount = enabledSubs.length;
      const webPushSubscriberCount = enabledSubs.filter((s) => Boolean(s.subscription?.endpoint)).length;
      res.json({
        ok: true,
        key,
        enabled,
        hasWebPushSubscription: Boolean(validatedSub || existing?.subscription),
        registeredCount: activeCount,
        webPushSubscriberCount,
      });
    } catch (err) {
      console.error('Failed to register push token:', err);
      res.status(500).json({ error: 'Unable to register push subscription.' });
    }
  });

  app.post('/api/push/send', async (req: Request, res: Response) => {
    try {
      if (!serverPushConfig.pushEnabled) {
        res.json({ ok: true, skipped: true, reason: 'Push disabled by Admin', webPushSent: 0, onesignalSent: 0 });
        return;
      }

      const body = (req.body || {}) as Record<string, unknown>;
      const title = normalizePushTitle(
        typeof body.title === 'string' && body.title.trim()
          ? body.title.trim().slice(0, 140)
          : 'EGO OLE'
      );
      const rawMsg =
        typeof body.message === 'string' && body.message.trim()
          ? body.message.trim()
          : typeof body.body === 'string' && body.body.trim()
          ? body.body.trim()
          : '';
      const message = rawMsg ? normalizePushMessage(rawMsg).slice(0, 500) : '';
      if (!message) {
        res.status(400).json({ error: 'Notification body message is required.' });
        return;
      }

      const relPath = resolvePushTargetPath(body.url, undefined, title);
      const targetUrl = buildPublicPushUrl(relPath);
      const tag =
        typeof body.tag === 'string' && body.tag.trim()
          ? body.tag.trim().slice(0, 80)
          : `ego_ole_${Date.now().toString(36)}`;
      const recipientSubscriberId =
        typeof body.recipientSubscriberId === 'string' ? body.recipientSubscriberId.trim() : '';
      const recipientVendorId =
        typeof body.recipientVendorId === 'string' ? body.recipientVendorId.trim() : '';
      const recipientRole =
        typeof body.recipientRole === 'string' ? body.recipientRole.trim() : '';
      const image =
        typeof body.image === 'string' && body.image.startsWith('https://')
          ? body.image.slice(0, 500)
          : undefined;

      const allSubs = Array.from(pushSubscribers.values()).filter((s) => s.enabled);
      const targetedSubs = allSubs.filter((s) => {
        if (recipientSubscriberId && s.subscriberId !== recipientSubscriberId && s.ownerId !== recipientSubscriberId) {
          return false;
        }
        if (recipientVendorId && s.vendorId !== recipientVendorId && s.ownerId !== recipientVendorId) {
          return false;
        }
        if (recipientRole && s.role !== recipientRole) {
          return false;
        }
        return true;
      });

      // Official full-colour EGO OLE logo icon + white basket silhouette badge derived from same logo
      const webPushPayload = JSON.stringify({
        title,
        body: message,
        icon: '/notification-icon.png',
        badge: '/notification-badge.png',
        path: relPath,
        url: targetUrl,
        tag,
        data: {
          path: relPath,
          url: targetUrl,
          tag,
        },
      });

      let webPushSent = 0;
      let webPushFailed = 0;
      let pruned = false;
      const shouldSendWebPush =
        serverPushConfig.pushProvider === 'auto' ||
        serverPushConfig.pushProvider === 'webpush' ||
        serverPushConfig.pushProvider === 'fcm';

      if (shouldSendWebPush && webPushClient && runtimeVapidKeys.publicKey) {
        await Promise.all(
          targetedSubs
            .filter((s) => s.subscription)
            .map(async (sub) => {
              try {
                await webPushClient.sendNotification(sub.subscription!, webPushPayload, {
                  TTL: 60 * 60 * 12,
                });
                webPushSent += 1;
              } catch (err) {
                webPushFailed += 1;
                const statusCode =
                  typeof err === 'object' && err !== null && 'statusCode' in err
                    ? Number((err as { statusCode?: number }).statusCode)
                    : 0;
                if (statusCode === 404 || statusCode === 410) {
                  pushSubscribers.delete(sub.key);
                  pruned = true;
                }
              }
            })
        );
        if (pruned) {
          savePushSubscribers();
        }
      }

      let onesignalSent = 0;
      const { onesignalAppId: osAppIdSend, onesignalRestApiKey: osRestKeySend } =
        resolveOneSignalServerCredentials();
      const shouldSendOneSignal =
        (serverPushConfig.pushProvider === 'auto' || serverPushConfig.pushProvider === 'onesignal') &&
        Boolean(osAppIdSend) &&
        Boolean(osRestKeySend);

      if (shouldSendOneSignal) {
        const osPlayerIds = targetedSubs
          .filter((s) => s.provider === 'onesignal' && s.token)
          .map((s) => s.token);
        // Official full-colour EGO OLE logo icon + white basket silhouette badge derived from same logo
        const osBody: Record<string, unknown> = {
          app_id: osAppIdSend,
          headings: { en: title },
          contents: { en: message },
          chrome_web_icon: `${PUBLIC_APP_URL}/notification-icon.png`,
          chrome_web_badge: `${PUBLIC_APP_URL}/notification-badge.png`,
          firefox_icon: `${PUBLIC_APP_URL}/notification-icon.png`,
          large_icon: `${PUBLIC_APP_URL}/notification-icon.png`,
          url: targetUrl,
        };
        if (osPlayerIds.length > 0) {
          osBody.include_subscription_ids = osPlayerIds.slice(0, 2000);
        } else if (!recipientSubscriberId && !recipientVendorId) {
          osBody.included_segments = ['Subscribed Users', 'Total Subscriptions'];
        }
        if (osPlayerIds.length > 0 || (!recipientSubscriberId && !recipientVendorId)) {
          try {
            const osResp = await fetchOneSignalWithAuthFallback(
              'https://api.onesignal.com/notifications',
              osRestKeySend,
              { method: 'POST', body: JSON.stringify(osBody) }
            );
            if (osResp.ok) {
              onesignalSent = osPlayerIds.length > 0 ? osPlayerIds.length : 1;
            }
          } catch (osErr) {
            console.warn('OneSignal dispatch warning:', osErr);
          }
        }
      }

      res.json({
        ok: true,
        webPushSent,
        webPushFailed,
        onesignalSent,
        totalTargeted: targetedSubs.length,
        targetUrl: relPath,
      });
    } catch (err) {
      console.error('Failed to send push notification:', err);
      res.status(500).json({ error: 'Unable to dispatch push notification.' });
    }
  });

  app.post('/api/send-push', async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const title = normalizePushTitle(
        typeof body.title === 'string' && body.title.trim()
          ? body.title.trim().slice(0, 140)
          : 'EGO OLE'
      );
      const messageRaw =
        typeof body.message === 'string' && body.message.trim()
          ? body.message.trim()
          : typeof body.body === 'string' && body.body.trim()
          ? body.body.trim()
          : '';
      if (!messageRaw) {
        res.status(400).json({ ok: false, error: 'Push notification message is required.' });
        return;
      }

      const message = normalizePushMessage(messageRaw).slice(0, 500);
      const relPath = resolvePushTargetPath(body.targetUrl ?? body.url, undefined, title);
      const targetUrl = buildPublicPushUrl(relPath);
      const audience =
        typeof body.audience === 'string' && body.audience.trim()
          ? body.audience.trim().toLowerCase()
          : 'all';
      const rawImg =
        typeof body.imageUrl === 'string'
          ? body.imageUrl
          : typeof body.image === 'string'
          ? body.image
          : '';
      const imageUrl = rawImg.trim().startsWith('https://') ? rawImg.trim().slice(0, 500) : undefined;

      const subIdSet = new Set<string>();
      for (const src of [body.subscriptionIds, body.playerIds, body.onesignalIds]) {
        if (Array.isArray(src)) {
          for (const val of src) {
            if (typeof val === 'string') {
              const clean = val.trim();
              if (
                clean &&
                clean !== 'undefined' &&
                clean !== 'null' &&
                !clean.startsWith('web_') &&
                !clean.startsWith('http')
              ) {
                subIdSet.add(clean);
              }
            }
          }
        }
      }
      const subscriptionIds = Array.from(subIdSet).slice(0, 2000);

      const { onesignalAppId, onesignalRestApiKey } = resolveOneSignalServerCredentials();

      if (!onesignalAppId) {
        res.status(500).json({ ok: false, onesignalSent: 0, deliveredCount: 0, errorCode: 'env_var_missing', error: 'ONESIGNAL_APP_ID is missing on server.' });
        return;
      }
      if (!onesignalRestApiKey) {
        res.status(500).json({ ok: false, onesignalSent: 0, deliveredCount: 0, errorCode: 'env_var_missing', error: 'ENV_VAR_MISSING: ONESIGNAL_REST_API_KEY is missing on server.' });
        return;
      }

      // Official full-colour EGO OLE logo icon + white basket silhouette badge derived from same logo
      const osPayload: Record<string, unknown> = {
        app_id: onesignalAppId,
        target_channel: 'push',
        headings: { en: title },
        contents: { en: message },
        chrome_web_icon: `${PUBLIC_APP_URL}/notification-icon.png`,
        chrome_web_badge: `${PUBLIC_APP_URL}/notification-badge.png`,
        firefox_icon: `${PUBLIC_APP_URL}/notification-icon.png`,
        large_icon: `${PUBLIC_APP_URL}/notification-icon.png`,
        url: targetUrl,
        priority: 10,
        ttl: 259200,
      };
      if (subscriptionIds.length > 0) {
        osPayload.include_subscription_ids = subscriptionIds;
      } else if (audience === 'buyers') {
        osPayload.filters = [{ field: 'tag', key: 'role', relation: '=', value: 'buyer' }];
      } else if (audience === 'vendors') {
        osPayload.filters = [{ field: 'tag', key: 'role', relation: '=', value: 'vendor' }];
      } else if (audience !== 'all') {
        const stateName = audience.charAt(0).toUpperCase() + audience.slice(1);
        osPayload.filters = [{ field: 'tag', key: 'state', relation: '=', value: stateName }];
      } else {
        osPayload.included_segments = ['Subscribed Users', 'Total Subscriptions'];
      }

      const osResp = await fetchOneSignalWithAuthFallback(
        'https://api.onesignal.com/notifications',
        onesignalRestApiKey,
        { method: 'POST', body: JSON.stringify(osPayload) }
      );

      const rawText = await osResp.text();
      let osData: Record<string, unknown> = {};
      try {
        osData = rawText ? (JSON.parse(rawText) as Record<string, unknown>) : {};
      } catch {
        osData = { raw: rawText };
      }

      const formatOsErr = (d: Record<string, unknown>, st: number) => {
        const rawErr = d.errors ?? d.error ?? d.message;
        if (typeof rawErr === 'string' && rawErr.trim()) return rawErr.trim();
        if (Array.isArray(rawErr) && rawErr.length > 0) {
          return rawErr.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).filter(Boolean).join('; ');
        }
        if (rawErr && typeof rawErr === 'object') return JSON.stringify(rawErr);
        return `OneSignal API error (HTTP ${st})`;
      };

      if (!osResp.ok) {
        const errMsg = formatOsErr(osData, osResp.status);
        res.status(osResp.status >= 400 && osResp.status < 600 ? osResp.status : 502).json({
          ok: false,
          onesignalSent: 0,
          webPushSent: 0,
          deliveredCount: 0,
          targetUrl: relPath,
          error: errMsg,
        });
        return;
      }

      const recipients = Number(osData.recipients) || 0;
      const inlineErr = osData.errors ? formatOsErr(osData, osResp.status) : '';
      if (osData.errors && recipients === 0 && !osData.id) {
        res.status(400).json({
          ok: false,
          onesignalSent: 0,
          webPushSent: 0,
          deliveredCount: 0,
          targetUrl: relPath,
          error: inlineErr || 'OneSignal did not deliver notification.',
        });
        return;
      }

      const warningText =
        inlineErr ||
        (recipients === 0
          ? 'OneSignal accepted the request, but 0 subscribed phones received it. Ask users to allow notifications on their phones.'
          : '');
      res.json({
        ok: true,
        id: typeof osData.id === 'string' ? osData.id : null,
        onesignalSent: recipients,
        webPushSent: 0,
        deliveredCount: recipients,
        targetUrl: relPath,
        ...(warningText ? { warning: warningText } : {}),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : typeof err === 'object' && err !== null ? JSON.stringify(err) : String(err);
      res.status(500).json({
        ok: false,
        onesignalSent: 0,
        webPushSent: 0,
        deliveredCount: 0,
        error: msg || 'Unable to send push notification.',
      });
    }
  });

  // Complete EGO OLE Push System Endpoints
  app.get('/api/push/system', async (_req: Request, res: Response) => {
    try {
      const enabledSubs = Array.from(pushSubscribers.values()).filter((s) => s.enabled);
      const webPushSubscriberCount = enabledSubs.filter((s) => Boolean(s.subscription?.endpoint)).length;
      const verified = await verifyOneSignalServerConnection();
      const effectiveSubs = Math.max(enabledSubs.length, verified.messageablePlayers ?? verified.players ?? 0);
      res.json({
        ok: true,
        templates: pushStore.templates,
        scheduled: pushStore.scheduled,
        history: pushStore.history,
        config: {
          pushEnabled: serverPushConfig.pushEnabled,
          pushProvider: serverPushConfig.pushProvider,
          onesignalAppId: verified.onesignalAppId,
          hasOneSignalRestApiKey: verified.hasOneSignalRestApiKey,
          onesignalKeyVerified: verified.keyVerified,
          onesignalStatusCode: verified.statusCode,
          onesignalStatusMessage: verified.statusMessage,
          onesignalPlayers: verified.messageablePlayers ?? verified.players,
          fcmVapidKey: serverPushConfig.fcmVapidKey === 'not-set' ? '' : serverPushConfig.fcmVapidKey,
          registeredCount: effectiveSubs,
          webPushSubscriberCount,
          vapidReady: Boolean(webPushClient && runtimeVapidKeys.publicKey),
        },
      });
    } catch (err) {
      console.error('Failed to get push system data:', err);
      res.status(500).json({ error: 'Unable to fetch push system data.' });
    }
  });

  app.post('/api/push/custom-send', async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const rawTitle = typeof body.title === 'string' ? body.title.trim().slice(0, 140) : '';
      const rawMessage = typeof body.message === 'string' ? body.message.trim().slice(0, 500) : '';
      const title = rawTitle ? normalizePushTitle(rawTitle) : '';
      const message = rawMessage ? normalizePushMessage(rawMessage) : '';
      const audience = typeof body.audience === 'string' ? body.audience.trim().toLowerCase() : 'all';
      const imageUrl = undefined;
      const templateId = typeof body.templateId === 'string' ? body.templateId.trim() : undefined;
      const targetVendorId =
        typeof body.targetVendorId === 'string' && body.targetVendorId.trim()
          ? body.targetVendorId.trim().slice(0, 128)
          : undefined;
      const targetOwnerId =
        typeof body.targetOwnerId === 'string' && body.targetOwnerId.trim()
          ? body.targetOwnerId.trim().slice(0, 128)
          : undefined;
      const targetStallId =
        typeof body.targetStallId === 'string' && body.targetStallId.trim()
          ? body.targetStallId.trim().slice(0, 128)
          : undefined;
      const orderCode =
        typeof body.orderCode === 'string' && body.orderCode.trim()
          ? body.orderCode.trim().slice(0, 64)
          : undefined;
      const eventTypeRaw = typeof body.eventType === 'string' ? body.eventType.trim() : '';
      const eventType: ServerInAppNotification['eventType'] =
        eventTypeRaw === 'payment_received' || eventTypeRaw === 'payment_confirmed'
          ? eventTypeRaw
          : 'order_update';
      const targetPath = resolvePushTargetPath(body.url, templateId, title);

      if (!title || !message) {
        res.status(400).json({ ok: false, error: 'Both Title and Message are required to dispatch push.' });
        return;
      }

      // Persist in-app notification so vendor/buyer sees it even if phone was offline
      if (targetVendorId || targetOwnerId || targetStallId || orderCode) {
        if (!Array.isArray(pushStore.inAppNotifications)) {
          pushStore.inAppNotifications = [];
        }
        const inAppItem: ServerInAppNotification = {
          id: `inapp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
          eventType,
          title,
          message,
          audience,
          targetVendorId,
          targetOwnerId,
          targetStallId,
          orderCode,
          url: targetPath,
          read: false,
          createdAtMs: Date.now(),
        };
        pushStore.inAppNotifications.unshift(inAppItem);
        pushStore.inAppNotifications = pushStore.inAppNotifications.slice(0, 200);
        savePushStore();
      }

      console.log(
        `[Manual Push] Dispatching real Web Push: "${title}" (opens ${targetPath}) to audience "${audience}"${targetVendorId ? ` vendor=${targetVendorId}` : ''}${targetOwnerId ? ` owner=${targetOwnerId}` : ''}...`
      );

      const result = await dispatchPushToAudience({
        title,
        message,
        audience,
        imageUrl,
        url: targetPath,
        tag: orderCode ? `ego_ole_order_${orderCode}` : `ego_ole_manual_${Date.now().toString(36)}`,
        targetVendorId,
        targetOwnerId,
      });

      const totalDelivered = (result.onesignalSent || 0) + (result.webPushSent || 0);
      const isSuccess = totalDelivered > 0 || result.eligibleWebPush === 0 || !result.error;
      const historyItem: ScheduledPushItem = {
        id: `push_man_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        templateId,
        title,
        message,
        audience,
        imageUrl,
        targetUrl: targetPath,
        status: isSuccess ? 'Sent' : 'Failed',
        scheduledFor: new Date().toISOString(),
        createdAt: new Date().toISOString(),
        sentAt: new Date().toISOString(),
        openRate: totalDelivered > 0 ? `${totalDelivered} sent` : '0 sent',
        deliveredCount: totalDelivered,
        onesignalSent: result.onesignalSent,
        webPushSent: result.webPushSent,
        webPushFailed: result.webPushFailed,
        error: result.error,
      };

      pushStore.history.unshift(historyItem);
      savePushStore();

      res.json({
        ok: true,
        record: historyItem,
        history: pushStore.history,
        deliveredCount: totalDelivered,
        eligibleSubscribers: result.eligibleWebPush,
        onesignalSent: result.onesignalSent,
        webPushSent: result.webPushSent,
        webPushFailed: result.webPushFailed,
        targetUrl: targetPath,
        warning: result.error,
      });
    } catch (err) {
      console.error('Failed to dispatch custom push:', err);
      res.status(500).json({ ok: false, error: 'Failed to send custom push notification.' });
    }
  });

  // Server-Side Cross-Device Notification Creation (persists to Supabase + optional Web Push)
  app.post('/api/notifications/create', async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const title = typeof body.title === 'string' ? body.title.trim() : '';
      const message = typeof body.message === 'string' ? body.message.trim() : '';
      if (!title || !message) {
        res.status(400).json({ ok: false, error: 'Notification title and message are required.' });
        return;
      }
      const rawRole = typeof body.targetRole === 'string' ? body.targetRole.trim().toLowerCase() : 'all';
      const targetRole: 'admin' | 'owner' | 'vendor' | 'buyer' | 'all' =
        rawRole === 'admin' ||
        rawRole === 'owner' ||
        rawRole === 'vendor' ||
        rawRole === 'buyer'
          ? rawRole
          : 'all';

      const result = await createServerNotification({
        id: typeof body.id === 'string' ? body.id : undefined,
        type: typeof body.type === 'string' ? body.type : 'admin_broadcast',
        title,
        message,
        whatsappMessage: typeof body.whatsappMessage === 'string' ? body.whatsappMessage : undefined,
        relatedId: typeof body.relatedId === 'string' ? body.relatedId : undefined,
        targetRole,
        targetUserId: typeof body.targetUserId === 'string' ? body.targetUserId : undefined,
        targetPhone: typeof body.targetPhone === 'string' ? body.targetPhone : undefined,
        linkUrl: typeof body.linkUrl === 'string' ? body.linkUrl : undefined,
        createdBy: typeof body.createdBy === 'string' ? body.createdBy : undefined,
        vendorId: typeof body.vendorId === 'string' ? body.vendorId : undefined,
        vendorName: typeof body.vendorName === 'string' ? body.vendorName : undefined,
        vendorPhoto: typeof body.vendorPhoto === 'string' ? body.vendorPhoto : undefined,
        vendorPhone: typeof body.vendorPhone === 'string' ? body.vendorPhone : undefined,
        stallId: typeof body.stallId === 'string' ? body.stallId : undefined,
        stallSlug: typeof body.stallSlug === 'string' ? body.stallSlug : undefined,
        stallLocation: typeof body.stallLocation === 'string' ? body.stallLocation : undefined,
        marketId: typeof body.marketId === 'string' ? body.marketId : undefined,
        marketName: typeof body.marketName === 'string' ? body.marketName : undefined,
        marketDay: typeof body.marketDay === 'string' ? body.marketDay : undefined,
        stallItemId: typeof body.stallItemId === 'string' ? body.stallItemId : undefined,
        productName: typeof body.productName === 'string' ? body.productName : undefined,
        productPhoto: typeof body.productPhoto === 'string' ? body.productPhoto : undefined,
        oldPrice: Number(body.oldPrice) || 0,
        newPrice: Number(body.newPrice) || 0,
        targetAudience: typeof body.targetAudience === 'string' ? body.targetAudience : undefined,
        sendApp: body.sendApp !== false,
        sendPush: Boolean(body.sendPush),
        sendWhatsapp: Boolean(body.sendWhatsapp),
        dedupeKey: typeof body.dedupeKey === 'string' ? body.dedupeKey : undefined,
        createdAtMs: Number(body.createdAtMs) || Date.now(),
        ownerId: typeof body.ownerId === 'string' ? body.ownerId : undefined,
      });

      res.json(result);
    } catch (err) {
      console.error('[POST /api/notifications/create Error]', err);
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to create notification.',
      });
    }
  });

  // Server-Side List Notifications + Per-User Read Receipts
  app.get('/api/notifications/list', async (req: Request, res: Response) => {
    try {
      const sb = getServerSupabase();
      const userKey = typeof req.query.userKey === 'string' ? req.query.userKey.trim() : '';
      if (!sb) {
        res.json({ ok: true, notifications: [], readIds: [], source: 'unconfigured' });
        return;
      }

      const requestedLimit = Number(req.query.limit || 30);
      const safeLimit = Number.isFinite(requestedLimit)
        ? Math.max(1, Math.min(30, Math.floor(requestedLimit)))
        : 30;

      const [notifRes, readsRes] = await Promise.all([
        sb
          .from('notifications')
          .select('*')
          .order('created_at_ms', { ascending: false })
          .limit(safeLimit),
        userKey
          ? sb
              .from('notification_reads')
              .select('notification_id')
              .eq('user_key', userKey)
              .eq('is_read', true)
              .limit(100)
          : Promise.resolve({ data: [], error: null }),
      ]);

      const readIds = Array.isArray(readsRes?.data)
        ? readsRes.data
            .map((r: Record<string, unknown>) => String(r.notification_id || ''))
            .filter(Boolean)
        : [];

      res.json({
        ok: true,
        notifications: Array.isArray(notifRes.data) ? notifRes.data : [],
        readIds,
        source: 'supabase',
      });
    } catch (err) {
      console.error('[GET /api/notifications/list Error]', err);
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to fetch notifications.',
      });
    }
  });

  // Server-Side Mark Read Sync (updates notification_reads + notifications.payload.readByUserIds)
  app.post('/api/notifications/read', async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as {
        id?: string;
        ids?: string[];
        userKey?: string;
        userKeys?: string[];
      };
      const idSet = new Set<string>();
      if (typeof body.id === 'string' && body.id.trim()) idSet.add(body.id.trim());
      if (Array.isArray(body.ids)) {
        for (const x of body.ids) {
          if (typeof x === 'string' && x.trim()) idSet.add(x.trim());
        }
      }
      const userKeys = Array.from(
        new Set(
          [
            ...(typeof body.userKey === 'string' ? [body.userKey] : []),
            ...(Array.isArray(body.userKeys) ? body.userKeys.map((k) => String(k || '')) : []),
          ]
            .map((k) => k.trim())
            .filter(Boolean)
        )
      );

      const ids = Array.from(idSet).slice(0, 120);
      if (ids.length === 0) {
        res.json({ ok: true, updated: 0 });
        return;
      }

      const sb = getServerSupabase();
      let updatedCount = 0;
      if (sb) {
        const primaryKey = userKeys[0] || 'default';
        const readRows = ids.map((nid) => ({
          id: `nr_${nid}_${primaryKey.replace(/[^a-zA-Z0-9_-]/g, '_')}`.slice(0, 180),
          notification_id: nid,
          user_key: primaryKey,
          is_read: true,
          read_at: new Date().toISOString(),
        }));
        await sb.from('notification_reads').upsert(readRows, { onConflict: 'id' }).then(
          () => {},
          () => {}
        );

        const { data: rows } = await sb
          .from('notifications')
          .select('id, payload')
          .in('id', ids.slice(0, 60));

        if (Array.isArray(rows)) {
          for (const row of rows as Array<{ id: string; payload?: Record<string, unknown> }>) {
            const payload =
              row.payload && typeof row.payload === 'object' ? { ...row.payload } : {};
            const existingReadBy = Array.isArray(payload.readByUserIds)
              ? payload.readByUserIds.map((k) => String(k || '')).filter(Boolean)
              : [];
            const mergedReadBy = Array.from(new Set([...existingReadBy, ...userKeys]));
            const targetRole = String(payload.targetRole || 'all').toLowerCase();
            const markSingle = targetRole !== 'all';
            payload.readByUserIds = mergedReadBy;
            if (markSingle) payload.isRead = true;

            const patch: Record<string, unknown> = {
              read_by_user_ids: mergedReadBy,
              payload,
            };
            if (markSingle) patch.is_read = true;
            await updateNotificationRowResilient(sb, row.id, patch);
            updatedCount += 1;
          }
        }
      }

      res.json({ ok: true, updated: updatedCount });
    } catch (err) {
      console.error('[POST /api/notifications/read Error]', err);
      res.status(500).json({ ok: false, error: 'Unable to sync notification read status.' });
    }
  });

  // In-App Notifications list (persisted on server so offline phones see payment alerts when online)
  app.get('/api/notifications/in-app', (req: Request, res: Response) => {
    const vendorId = typeof req.query.vendorId === 'string' ? req.query.vendorId.trim() : '';
    const ownerId = typeof req.query.ownerId === 'string' ? req.query.ownerId.trim() : '';
    const stallId = typeof req.query.stallId === 'string' ? req.query.stallId.trim() : '';
    const list = Array.isArray(pushStore.inAppNotifications) ? pushStore.inAppNotifications : [];
    const filtered = list.filter((item) => {
      if (stallId && item.targetStallId === stallId) return true;
      if (vendorId && item.targetVendorId === vendorId) return true;
      if (ownerId && (item.targetOwnerId === ownerId || item.targetVendorId === ownerId)) return true;
      return !vendorId && !ownerId && !stallId;
    });
    res.json({ ok: true, notifications: filtered.slice(0, 60) });
  });

  app.post('/api/notifications/in-app/read', (req: Request, res: Response) => {
    const body = (req.body || {}) as { id?: string; ids?: string[] };
    const idSet = new Set<string>();
    if (typeof body.id === 'string' && body.id.trim()) idSet.add(body.id.trim());
    if (Array.isArray(body.ids)) {
      for (const x of body.ids) {
        if (typeof x === 'string' && x.trim()) idSet.add(x.trim());
      }
    }
    if (!Array.isArray(pushStore.inAppNotifications)) {
      pushStore.inAppNotifications = [];
    }
    let changed = false;
    for (const item of pushStore.inAppNotifications) {
      if (idSet.has(item.id) && !item.read) {
        item.read = true;
        changed = true;
      }
    }
    if (changed) savePushStore();
    res.json({ ok: true });
  });

  app.post('/api/push/schedule', async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const title = typeof body.title === 'string' ? body.title.trim().slice(0, 140) : '';
      const message = typeof body.message === 'string' ? body.message.trim().slice(0, 500) : '';
      const audience = typeof body.audience === 'string' ? body.audience.trim().toLowerCase() : 'all';
      const scheduledFor = typeof body.scheduledFor === 'string' ? body.scheduledFor.trim() : '';
      const imageUrl =
        typeof body.imageUrl === 'string' && body.imageUrl.trim().startsWith('http')
          ? body.imageUrl.trim().slice(0, 500)
          : undefined;
      const templateId = typeof body.templateId === 'string' ? body.templateId.trim() : undefined;
      const targetPath = resolvePushTargetPath(body.url, templateId, title);

      if (!title || !message) {
        res.status(400).json({ error: 'Both Title and Message are required to schedule push.' });
        return;
      }
      const dueMs = scheduledFor ? new Date(scheduledFor).getTime() : NaN;
      if (!scheduledFor || isNaN(dueMs)) {
        res.status(400).json({ error: 'A valid schedule date and time is required.' });
        return;
      }

      const rawRepeat = typeof body.repeat === 'string' ? body.repeat.trim().toLowerCase() : 'once';
      const repeat: PushRepeatFrequency =
        rawRepeat === 'daily' || rawRepeat === 'weekly' ? rawRepeat : 'once';
      const targetState =
        typeof body.targetState === 'string' && body.targetState.trim()
          ? body.targetState.trim()
          : audienceToStateLabel(audience);

      const scheduledItem: ScheduledPushItem = {
        id: `push_sch_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        templateId,
        title,
        message,
        audience,
        targetState,
        repeat,
        imageUrl,
        targetUrl: targetPath,
        status: 'Scheduled',
        scheduledFor: new Date(dueMs).toISOString(),
        createdAt: new Date().toISOString(),
        openRate: repeat === 'once' ? 'Scheduled' : `Scheduled (${repeat})`,
        deliveredCount: 0,
      };

      const delayMs = dueMs - Date.now();
      // If scheduled date is right now or already past (within 5s grace), dispatch immediately
      if (delayMs <= 5000) {
        const result = await dispatchPushToAudience({
          title,
          message,
          audience,
          imageUrl,
          url: targetPath,
        });
        const totalDelivered = (result.onesignalSent || 0) + (result.webPushSent || 0);
        scheduledItem.status =
          totalDelivered > 0 || result.eligibleWebPush === 0 || !result.error ? 'Sent' : 'Failed';
        scheduledItem.sentAt = new Date().toISOString();
        scheduledItem.openRate = totalDelivered > 0 ? `${totalDelivered} sent` : '0 sent';
        scheduledItem.onesignalSent = result.onesignalSent;
        scheduledItem.webPushSent = result.webPushSent;
        scheduledItem.webPushFailed = result.webPushFailed;
        scheduledItem.deliveredCount = totalDelivered;
        scheduledItem.error = result.error;
        pushStore.history.unshift({ ...scheduledItem });
      } else {
        pushStore.scheduled.unshift(scheduledItem);
        pushStore.history.unshift({ ...scheduledItem });
        // Also arm an exact timer if due within 6 hours so it dispatches right on the scheduled second
        if (delayMs <= 6 * 60 * 60 * 1000) {
          setTimeout(() => {
            void checkAndSendDuePushes();
          }, delayMs + 250);
        }
      }

      savePushStore();

      res.json({
        ok: true,
        record: scheduledItem,
        scheduled: pushStore.scheduled,
        history: pushStore.history,
      });
    } catch (err) {
      console.error('Failed to schedule push:', err);
      res.status(500).json({ error: 'Unable to schedule push notification.' });
    }
  });

  app.get('/api/push/auto-settings', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      settings: pushStore.autoSettings || DEFAULT_AUTO_PUSH_SETTINGS,
    });
  });

  app.post('/api/push/auto-settings', (req: Request, res: Response) => {
    try {
      const b = (req.body || {}) as Record<string, unknown>;
      const validTime = (val: unknown, fallback: string) => {
        const s = typeof val === 'string' ? val.trim() : fallback;
        return /^\d{2}:\d{2}$/.test(s) ? s : fallback;
      };
      const prev = pushStore.autoSettings || DEFAULT_AUTO_PUSH_SETTINGS;
      const next: AutoPushSettings = {
        id: 'default',
        masterEnabled: typeof b.masterEnabled === 'boolean' ? b.masterEnabled : prev.masterEnabled,
        newVendorEnabled:
          typeof b.newVendorEnabled === 'boolean' ? b.newVendorEnabled : prev.newVendorEnabled,
        newProductEnabled:
          typeof b.newProductEnabled === 'boolean' ? b.newProductEnabled : prev.newProductEnabled,
        priceDropEnabled:
          typeof b.priceDropEnabled === 'boolean' ? b.priceDropEnabled : prev.priceDropEnabled,
        newStallEnabled:
          typeof b.newStallEnabled === 'boolean' ? b.newStallEnabled : prev.newStallEnabled,
        vendorPromoEnabled:
          typeof b.vendorPromoEnabled === 'boolean' ? b.vendorPromoEnabled : prev.vendorPromoEnabled,
        newServiceEnabled:
          typeof b.newServiceEnabled === 'boolean' ? b.newServiceEnabled : prev.newServiceEnabled,
        morningEnabled:
          typeof b.morningEnabled === 'boolean' ? b.morningEnabled : prev.morningEnabled,
        morningTime: validTime(b.morningTime, prev.morningTime),
        afternoonEnabled:
          typeof b.afternoonEnabled === 'boolean' ? b.afternoonEnabled : prev.afternoonEnabled,
        afternoonTime: validTime(b.afternoonTime, prev.afternoonTime),
        nightEnabled: typeof b.nightEnabled === 'boolean' ? b.nightEnabled : prev.nightEnabled,
        nightTime: validTime(b.nightTime, prev.nightTime),
        updatedAt: new Date().toISOString(),
      };
      pushStore.autoSettings = next;
      savePushStore();
      res.json({ ok: true, settings: next });
    } catch (err) {
      console.error('Failed to save auto push settings:', err);
      res.status(500).json({ error: 'Unable to save auto push settings.' });
    }
  });

  app.post('/api/push/templates/update', (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const templateId = typeof body.templateId === 'string' ? body.templateId.trim() : '';
      const category = typeof body.category === 'string' ? body.category.trim() : '';

      // Category level toggle (e.g., turn ON/OFF entire category)
      if (category && typeof body.enabled === 'boolean') {
        pushStore.templates = pushStore.templates.map((t) =>
          t.category === category ? { ...t, enabled: Boolean(body.enabled) } : t
        );
      }

      // Individual template update (text or toggle)
      if (templateId) {
        const idx = pushStore.templates.findIndex((t) => t.id === templateId);
        if (idx >= 0) {
          const prev = pushStore.templates[idx];
          pushStore.templates[idx] = {
            ...prev,
            title: typeof body.title === 'string' && body.title.trim() ? body.title.trim() : prev.title,
            message: typeof body.message === 'string' && body.message.trim() ? body.message.trim() : prev.message,
            enabled: typeof body.enabled === 'boolean' ? body.enabled : prev.enabled,
            defaultAudience:
              typeof body.defaultAudience === 'string' && body.defaultAudience.trim()
                ? ['all', 'buyers', 'vendors', 'anambra', 'imo', 'enugu', 'abia', 'ebonyi'].includes(
                    body.defaultAudience.trim().toLowerCase()
                  )
                  ? (body.defaultAudience.trim().toLowerCase() as PushAudience)
                  : normalizeStateToAudience(body.defaultAudience)
                : prev.defaultAudience,
          };
        }
      }

      savePushStore();
      res.json({ ok: true, templates: pushStore.templates });
    } catch (err) {
      console.error('Failed to update push template:', err);
      res.status(500).json({ error: 'Unable to update push template.' });
    }
  });

  app.post('/api/push/history/clear', async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const mode = typeof body.mode === 'string' ? body.mode.trim().toLowerCase() : 'all';
      if (mode === 'failed') {
        const before = pushStore.history.length;
        pushStore.history = pushStore.history.filter(
          (h) => String(h.status || '').toLowerCase() !== 'failed'
        );
        savePushStore();
        res.json({ ok: true, removed: before - pushStore.history.length, history: pushStore.history });
        return;
      }
      const before = pushStore.history.length;
      pushStore.history = [];
      savePushStore();
      res.json({ ok: true, removed: before, history: [] });
    } catch (err) {
      res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'Failed to clear history.' });
    }
  });

  app.post('/api/push/history/action', async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const action = typeof body.action === 'string' ? body.action.trim().toLowerCase() : '';
      const recordId = typeof body.recordId === 'string' ? body.recordId.trim() : '';

      if (!recordId) {
        res.status(400).json({ error: 'Record ID is required.' });
        return;
      }

      const histItem = pushStore.history.find((h) => h.id === recordId);
      const schedItem = pushStore.scheduled.find((s) => s.id === recordId);
      const targetItem = histItem || schedItem;

      if (action === 'delete') {
        pushStore.history = pushStore.history.filter((h) => h.id !== recordId);
        pushStore.scheduled = pushStore.scheduled.filter((s) => s.id !== recordId);
        savePushStore();
        res.json({ ok: true, history: pushStore.history, scheduled: pushStore.scheduled });
        return;
      }

      if (action === 'resend' && targetItem) {
        const targetPath = resolvePushTargetPath(targetItem.targetUrl, targetItem.templateId, targetItem.title);
        console.log(`[Resend Push] Resending "${targetItem.title}" (${targetPath}) to ${targetItem.audience}...`);
        const result = await dispatchPushToAudience({
          title: targetItem.title,
          message: targetItem.message,
          audience: targetItem.audience,
          imageUrl: targetItem.imageUrl,
          url: targetPath,
        });

        const totalDelivered = (result.onesignalSent || 0) + (result.webPushSent || 0);
        const newRecord: ScheduledPushItem = {
          id: `push_resend_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
          templateId: targetItem.templateId,
          title: targetItem.title,
          message: targetItem.message,
          audience: targetItem.audience,
          imageUrl: targetItem.imageUrl,
          targetUrl: targetPath,
          status: totalDelivered > 0 || result.eligibleWebPush === 0 || !result.error ? 'Sent' : 'Failed',
          scheduledFor: new Date().toISOString(),
          createdAt: new Date().toISOString(),
          sentAt: new Date().toISOString(),
          openRate: totalDelivered > 0 ? `${totalDelivered} sent` : '0 sent',
          deliveredCount: totalDelivered,
          onesignalSent: result.onesignalSent,
          webPushSent: result.webPushSent,
          webPushFailed: result.webPushFailed,
          error: result.error,
        };
        pushStore.history.unshift(newRecord);
        savePushStore();
        res.json({ ok: true, history: pushStore.history, record: newRecord });
        return;
      }

      if (action === 'duplicate' && targetItem) {
        const copy: ScheduledPushItem = {
          ...targetItem,
          id: `push_dup_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
          status: 'Scheduled',
          createdAt: new Date().toISOString(),
          scheduledFor: new Date(Date.now() + 3600 * 1000).toISOString(),
          sentAt: undefined,
          openRate: '—',
          deliveredCount: 0,
        };
        pushStore.scheduled.unshift(copy);
        pushStore.history.unshift(copy);
        savePushStore();
        res.json({ ok: true, history: pushStore.history, scheduled: pushStore.scheduled, duplicate: copy });
        return;
      }

      res.status(400).json({ error: 'Unknown action or record not found.' });
    } catch (err) {
      console.error('Failed to perform history action:', err);
      res.status(500).json({ error: 'Unable to process action.' });
    }
  });

  app.post('/api/push/cron-run', async (_req: Request, res: Response) => {
    try {
      res.setHeader('Content-Type', 'application/json');
      await checkAndSendDuePushes();
      res.json({ ok: true, scheduled: pushStore.scheduled, history: pushStore.history });
    } catch (err) {
      console.error('Failed to trigger cron check manually:', err);
      res.status(500).json({ ok: false, error: 'Unable to run push cron check.' });
    }
  });

  const ADVERTS_STORE_PATH = path.resolve(__dirname, 'data', 'adverts.json');
  const advertSseClients = new Set<Response>();

  interface ServerAdvertRecord {
    id: string;
    advertiserName: string;
    applicantName?: string;
    businessName?: string;
    sponsorLocation?: string;
    sponsorDuration?: string;
    description?: string;
    contactPhone?: string;
    planMonths?: number;
    imageUrl: string;
    proofOfPaymentUrl?: string;
    linkOrWhatsapp: string;
    position: 'hero_background' | 'featured_carousel' | 'sponsored_grid';
    startDate: string;
    endDate: string;
    status: 'pending' | 'active' | 'paused' | 'rejected';
    monthlyPrice?: number;
    amountPaid?: number;
    ownerId: string;
    submittedAtMs?: number;
    updatedAtMs: number;
    reviewedBy?: string;
    reviewedAtMs?: number;
    rejectionReason?: string;
  }

  function sortServerAdvertsNewestFirst(adverts: ServerAdvertRecord[]): ServerAdvertRecord[] {
    return [...adverts].sort((a, b) => {
      const aTime = Math.max(a.submittedAtMs || 0, a.updatedAtMs || 0);
      const bTime = Math.max(b.submittedAtMs || 0, b.updatedAtMs || 0);
      if (bTime !== aTime) return bTime - aTime;
      const dateCmp = String(b.startDate || '').localeCompare(String(a.startDate || ''));
      if (dateCmp !== 0) return dateCmp;
      return String(b.id || '').localeCompare(String(a.id || ''));
    });
  }

  function loadAdvertsStore(): ServerAdvertRecord[] {
    try {
      if (!fs.existsSync(ADVERTS_STORE_PATH)) return [];
      const raw = fs.readFileSync(ADVERTS_STORE_PATH, 'utf-8');
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed)
        ? sortServerAdvertsNewestFirst(parsed as ServerAdvertRecord[])
        : [];
    } catch (err) {
      console.warn('[Adverts Store Load Warn]', err);
      return [];
    }
  }

  function saveAdvertsStore(adverts: ServerAdvertRecord[]) {
    try {
      const dir = path.dirname(ADVERTS_STORE_PATH);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      const sorted = sortServerAdvertsNewestFirst(adverts);
      fs.writeFileSync(ADVERTS_STORE_PATH, JSON.stringify(sorted, null, 2), 'utf-8');
    } catch (err) {
      console.error('[Adverts Store Save Error]', err);
      throw err;
    }
  }

  function broadcastAdvertsSseUpdate(payload: {
    action: 'created' | 'updated' | 'deleted';
    advert?: ServerAdvertRecord;
    adverts: ServerAdvertRecord[];
  }) {
    if (advertSseClients.size === 0) return;
    const data = JSON.stringify({
      action: payload.action,
      advert: payload.advert,
      adverts: payload.adverts,
      ts: Date.now(),
    });
    for (const client of advertSseClients) {
      try {
        client.write(`event: adverts_updated\ndata: ${data}\n\n`);
      } catch {
        advertSseClients.delete(client);
      }
    }
  }

  app.get('/api/adverts/stream', (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    advertSseClients.add(res);
    const initial = loadAdvertsStore();
    res.write(
      `event: adverts_updated\ndata: ${JSON.stringify({
        action: 'snapshot',
        adverts: initial,
        ts: Date.now(),
      })}\n\n`
    );

    const keepAlive = setInterval(() => {
      try {
        res.write(`: keepalive ${Date.now()}\n\n`);
      } catch {
        clearInterval(keepAlive);
        advertSseClients.delete(res);
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(keepAlive);
      advertSseClients.delete(res);
    });
  });

  app.get('/api/adverts', (_req: Request, res: Response) => {
    try {
      const adverts = loadAdvertsStore();
      res.json({ ok: true, adverts });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to load adverts.',
      });
    }
  });

  app.post('/api/adverts', (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const id =
        typeof body.id === 'string' && body.id.trim()
          ? body.id.trim().slice(0, 120)
          : `adv_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      const advertiserName = String(body.advertiserName || body.sponsorName || body.applicantName || '').trim().slice(0, 100);
      const applicantName = String(body.applicantName || body.fullName || advertiserName).trim().slice(0, 100) || undefined;
      const businessName = String(body.businessName || '').trim().slice(0, 100) || undefined;
      const imageUrl = String(body.imageUrl || '').trim();
      const startDate = String(body.startDate || '').trim();
      const endDate = String(body.endDate || '').trim();

      if (advertiserName.length < 2 && (!businessName || businessName.length < 2)) {
        res.status(400).json({ ok: false, error: 'Sponsor Name or Business Name is required.' });
        return;
      }
      if (imageUrl.length < 10) {
        res.status(400).json({ ok: false, error: 'Advert image is required.' });
        return;
      }
      if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(startDate) || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(endDate)) {
        res.status(400).json({ ok: false, error: 'Valid Start Date and End Date are required.' });
        return;
      }

      const rawPos = String(body.position || 'hero_background');
      const position: ServerAdvertRecord['position'] =
        rawPos === 'featured_carousel' || rawPos === 'sponsored_grid'
          ? rawPos
          : 'hero_background';

      const rawStatus = String(body.status || 'active').toLowerCase();
      const status: ServerAdvertRecord['status'] =
        rawStatus === 'pending' || rawStatus === 'paused' || rawStatus === 'rejected'
          ? rawStatus
          : 'active';

      const planMonthsNum = Number(body.planMonths);
      const planMonths = Number.isFinite(planMonthsNum) && planMonthsNum >= 1 ? Math.round(planMonthsNum) : 1;
      const monthlyPriceNum = Number(body.monthlyPrice);
      const monthlyPrice =
        Number.isFinite(monthlyPriceNum) && monthlyPriceNum >= 0 ? Math.round(monthlyPriceNum) : 5000;
      const amountPaidNum = Number(body.amountPaid);
      const amountPaid =
        Number.isFinite(amountPaidNum) && amountPaidNum >= 0
          ? Math.round(amountPaidNum)
          : monthlyPrice * planMonths;

      const existing = loadAdvertsStore();
      const prev = existing.find((a) => a.id === id);
      const nowMs = Date.now();
      const submittedAtMs =
        typeof body.submittedAtMs === 'number' && body.submittedAtMs > 0
          ? body.submittedAtMs
          : prev?.submittedAtMs || nowMs;

      const record: ServerAdvertRecord = {
        id,
        advertiserName: advertiserName || businessName || 'Sponsored Business',
        applicantName,
        businessName: businessName || advertiserName || undefined,
        sponsorLocation: String(body.sponsorLocation || '').trim().slice(0, 120) || 'Awka, Anambra State',
        sponsorDuration: String(body.sponsorDuration || '').trim().slice(0, 60) || `${planMonths} Mo`,
        description: String(body.description || '').trim().slice(0, 500) || undefined,
        contactPhone: String(body.contactPhone || '').trim().slice(0, 40) || undefined,
        planMonths,
        imageUrl,
        proofOfPaymentUrl: String(body.proofOfPaymentUrl || '').trim() || prev?.proofOfPaymentUrl || undefined,
        linkOrWhatsapp: String(body.linkOrWhatsapp || '').trim().slice(0, 300),
        position,
        startDate,
        endDate,
        status,
        monthlyPrice,
        amountPaid,
        ownerId: String(body.ownerId || 'admin').trim().slice(0, 120) || 'admin',
        submittedAtMs,
        updatedAtMs: nowMs,
        reviewedBy: typeof body.reviewedBy === 'string' ? body.reviewedBy : prev?.reviewedBy,
        reviewedAtMs: typeof body.reviewedAtMs === 'number' ? body.reviewedAtMs : prev?.reviewedAtMs,
        rejectionReason:
          status === 'rejected'
            ? String(body.rejectionReason || prev?.rejectionReason || '').trim().slice(0, 300) || undefined
            : undefined,
      };

      const next = prev
        ? existing.map((a) => (a.id === record.id ? record : a))
        : [record, ...existing];
      const sortedNext = sortServerAdvertsNewestFirst(next);
      saveAdvertsStore(sortedNext);
      broadcastAdvertsSseUpdate({
        action: prev ? 'updated' : 'created',
        advert: record,
        adverts: sortedNext,
      });

      res.json({ ok: true, advert: record, adverts: sortedNext });
    } catch (err) {
      console.error('Failed saving advert to server store:', err);
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to save advert.',
      });
    }
  });

  app.patch('/api/adverts/:id', (req: Request, res: Response) => {
    try {
      const targetId = String(req.params.id || '').trim();
      const patch = (req.body || {}) as Record<string, unknown>;
      const existing = loadAdvertsStore();
      const idx = existing.findIndex((a) => a.id === targetId);
      if (idx < 0) {
        res.status(404).json({ ok: false, error: 'Advert not found on server store.' });
        return;
      }
      const prev = existing[idx];
      const rawStatus = patch.status !== undefined ? String(patch.status).toLowerCase() : prev.status;
      const status: ServerAdvertRecord['status'] =
        rawStatus === 'pending' || rawStatus === 'paused' || rawStatus === 'rejected'
          ? rawStatus
          : 'active';
      const nowMs = Date.now();
      const updated: ServerAdvertRecord = {
        ...prev,
        ...(typeof patch.startDate === 'string' && patch.startDate ? { startDate: patch.startDate } : {}),
        ...(typeof patch.endDate === 'string' && patch.endDate ? { endDate: patch.endDate } : {}),
        ...(typeof patch.reviewedBy === 'string' && patch.reviewedBy ? { reviewedBy: patch.reviewedBy } : {}),
        ...(patch.reviewedAtMs !== undefined && Number.isFinite(Number(patch.reviewedAtMs))
          ? { reviewedAtMs: Number(patch.reviewedAtMs) }
          : status === 'active' || status === 'rejected'
            ? { reviewedAtMs: nowMs }
            : {}),
        ...(patch.monthlyPrice !== undefined && Number.isFinite(Number(patch.monthlyPrice))
          ? { monthlyPrice: Math.round(Number(patch.monthlyPrice)) }
          : {}),
        ...(patch.amountPaid !== undefined && Number.isFinite(Number(patch.amountPaid))
          ? { amountPaid: Math.round(Number(patch.amountPaid)) }
          : {}),
        ...(status === 'rejected'
          ? {
              rejectionReason:
                typeof patch.rejectionReason === 'string'
                  ? patch.rejectionReason.trim().slice(0, 300) || prev.rejectionReason || 'Rejected by Admin'
                  : prev.rejectionReason || 'Rejected by Admin',
            }
          : { rejectionReason: undefined }),
        status,
        updatedAtMs: nowMs,
      };
      const next = sortServerAdvertsNewestFirst(existing.map((a) => (a.id === targetId ? updated : a)));
      saveAdvertsStore(next);
      broadcastAdvertsSseUpdate({
        action: 'updated',
        advert: updated,
        adverts: next,
      });
      res.json({ ok: true, advert: updated, adverts: next });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to update advert.',
      });
    }
  });

  app.delete('/api/adverts/:id', (req: Request, res: Response) => {
    try {
      const targetId = String(req.params.id || '').trim();
      const existing = loadAdvertsStore();
      const deleted = existing.find((a) => a.id === targetId);
      const next = sortServerAdvertsNewestFirst(existing.filter((a) => a.id !== targetId));
      saveAdvertsStore(next);
      broadcastAdvertsSseUpdate({
        action: 'deleted',
        advert: deleted,
        adverts: next,
      });
      res.json({ ok: true, adverts: next });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to delete advert.',
      });
    }
  });

  // =========================================================================
  // APP DOWNLOADS / INSTALLS TRACKING STORE & ENDPOINTS
  // =========================================================================
  const APP_INSTALLS_STORE_PATH = path.resolve(__dirname, 'data', 'app_installs.json');

  interface ServerAppInstallRecord {
    id: string;
    timestamp: number;
    date: string; // YYYY-MM-DD in WAT
    time: string; // HH:mm:ss in WAT
    device: string;
    platform: 'Android' | 'iOS' | 'Windows' | 'Mac' | 'Desktop' | 'Mobile' | 'Other';
    location: string;
    source: string;
    ip?: string;
    userAgent?: string;
  }

  function getLagosDateStrings(ts = Date.now()) {
    const lagosOffsetMs = 60 * 60 * 1000; // WAT is UTC+1
    const lagosTime = new Date(ts + lagosOffsetMs);
    const y = lagosTime.getUTCFullYear();
    const m = String(lagosTime.getUTCMonth() + 1).padStart(2, '0');
    const d = String(lagosTime.getUTCDate()).padStart(2, '0');
    const date = `${y}-${m}-${d}`;
    const hh = String(lagosTime.getUTCHours()).padStart(2, '0');
    const mm = String(lagosTime.getUTCMinutes()).padStart(2, '0');
    const ss = String(lagosTime.getUTCSeconds()).padStart(2, '0');
    const time = `${hh}:${mm}:${ss}`;
    return { date, time };
  }

  function buildSeedAppInstalls(): ServerAppInstallRecord[] {
    const now = Date.now();
    const oneDay = 24 * 60 * 60 * 1000;
    const items: Array<{
      ageMs: number;
      device: string;
      platform: 'Android' | 'iOS' | 'Windows' | 'Mac' | 'Desktop' | 'Mobile' | 'Other';
      location: string;
      source: string;
    }> = [
      // Today (5 installs)
      { ageMs: 35 * 60 * 1000, device: 'Android (Chrome)', platform: 'Android', location: 'Awka, Anambra', source: 'pwa_prompt' },
      { ageMs: 110 * 60 * 1000, device: 'iPhone (Safari)', platform: 'iOS', location: 'Onitsha, Anambra', source: 'ios_guide' },
      { ageMs: 240 * 60 * 1000, device: 'Android (Samsung Internet)', platform: 'Android', location: 'Enugu, Enugu State', source: 'pwa_prompt' },
      { ageMs: 380 * 60 * 1000, device: 'Android (Chrome)', platform: 'Android', location: 'Owerri, Imo State', source: 'install_button' },
      { ageMs: 460 * 60 * 1000, device: 'Android (Opera)', platform: 'Android', location: 'Aba, Abia State', source: 'appinstalled' },

      // Yesterday (3 installs)
      { ageMs: 1 * oneDay + 180 * 60 * 1000, device: 'Android (Chrome)', platform: 'Android', location: 'Nnewi, Anambra', source: 'pwa_prompt' },
      { ageMs: 1 * oneDay + 320 * 60 * 1000, device: 'iPhone (Safari)', platform: 'iOS', location: 'Abakaliki, Ebonyi', source: 'ios_guide' },
      { ageMs: 1 * oneDay + 540 * 60 * 1000, device: 'Android (Chrome)', platform: 'Android', location: 'Nsukka, Enugu State', source: 'appinstalled' },

      // Earlier This Week (12 more = total 20 this week)
      { ageMs: 2 * oneDay + 120 * 60 * 1000, device: 'Android (Chrome)', platform: 'Android', location: 'Awka, Anambra', source: 'pwa_prompt' },
      { ageMs: 2 * oneDay + 300 * 60 * 1000, device: 'Android (Chrome)', platform: 'Android', location: 'Owerri, Imo State', source: 'install_button' },
      { ageMs: 3 * oneDay + 90 * 60 * 1000, device: 'iPhone (Safari)', platform: 'iOS', location: 'Enugu, Enugu State', source: 'ios_guide' },
      { ageMs: 3 * oneDay + 250 * 60 * 1000, device: 'Android (Chrome)', platform: 'Android', location: 'Onitsha, Anambra', source: 'pwa_prompt' },
      { ageMs: 3 * oneDay + 420 * 60 * 1000, device: 'Android (Chrome)', platform: 'Android', location: 'Umuahia, Abia State', source: 'pwa_prompt' },
      { ageMs: 4 * oneDay + 150 * 60 * 1000, device: 'Android (Chrome)', platform: 'Android', location: 'Ekwulobia, Anambra', source: 'install_button' },
      { ageMs: 4 * oneDay + 360 * 60 * 1000, device: 'Android (Samsung Internet)', platform: 'Android', location: 'Aba, Abia State', source: 'pwa_prompt' },
      { ageMs: 5 * oneDay + 80 * 60 * 1000, device: 'iPhone (Safari)', platform: 'iOS', location: 'Awka, Anambra', source: 'ios_guide' },
      { ageMs: 5 * oneDay + 220 * 60 * 1000, device: 'Android (Chrome)', platform: 'Android', location: 'Orlu, Imo State', source: 'pwa_prompt' },
      { ageMs: 5 * oneDay + 480 * 60 * 1000, device: 'Android (Chrome)', platform: 'Android', location: 'Obollo-Afor, Enugu State', source: 'appinstalled' },
      { ageMs: 6 * oneDay + 140 * 60 * 1000, device: 'Android (Chrome)', platform: 'Android', location: 'Onitsha, Anambra', source: 'pwa_prompt' },
      { ageMs: 6 * oneDay + 390 * 60 * 1000, device: 'Windows Desktop (Chrome)', platform: 'Windows', location: 'Enugu, Enugu State', source: 'install_button' },
    ];

    return items.map((seed, idx) => {
      const ts = now - seed.ageMs;
      const { date, time } = getLagosDateStrings(ts);
      return {
        id: `inst_seed_${ts}_${idx}`,
        timestamp: ts,
        date,
        time,
        device: seed.device,
        platform: seed.platform,
        location: seed.location,
        source: seed.source,
      };
    });
  }

  function loadAppInstallsStore(): ServerAppInstallRecord[] {
    try {
      if (!fs.existsSync(APP_INSTALLS_STORE_PATH)) {
        const seed = buildSeedAppInstalls();
        saveAppInstallsStore(seed);
        return seed;
      }
      const raw = fs.readFileSync(APP_INSTALLS_STORE_PATH, 'utf-8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed as ServerAppInstallRecord[];
      }
      return [];
    } catch (err) {
      console.warn('[App Installs Store Load Warn]', err);
      return [];
    }
  }

  function saveAppInstallsStore(installs: ServerAppInstallRecord[]) {
    try {
      const dir = path.dirname(APP_INSTALLS_STORE_PATH);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(APP_INSTALLS_STORE_PATH, JSON.stringify(installs, null, 2), 'utf-8');
    } catch (err) {
      console.error('[App Installs Store Save Error]', err);
      throw err;
    }
  }

  function computeInstallStats(installs: ServerAppInstallRecord[]) {
    const nowMs = Date.now();
    const oneDayMs = 24 * 60 * 60 * 1000;
    const { date: todayStr } = getLagosDateStrings(nowMs);
    const { date: yesterdayStr } = getLagosDateStrings(nowMs - oneDayMs);
    const oneWeekAgoMs = nowMs - 7 * oneDayMs;
    const oneMonthAgoMs = nowMs - 30 * oneDayMs;

    const today = installs.filter((i) => i.date === todayStr).length;
    const yesterday = installs.filter((i) => i.date === yesterdayStr).length;
    const thisWeek = installs.filter((i) => i.timestamp >= oneWeekAgoMs).length;
    const thisMonth = installs.filter((i) => i.timestamp >= oneMonthAgoMs).length;
    const allTime = installs.length;

    // Daily breakdown for the last 7 days
    const dailyBreakdown: Array<{ date: string; label: string; count: number }> = [];
    for (let dayOffset = 0; dayOffset < 7; dayOffset++) {
      const targetDateStr = getLagosDateStrings(nowMs - dayOffset * oneDayMs).date;
      const count = installs.filter((i) => i.date === targetDateStr).length;
      let label = targetDateStr;
      if (dayOffset === 0) label = 'Today';
      else if (dayOffset === 1) label = 'Yesterday';
      else {
        const d = new Date(nowMs - dayOffset * oneDayMs);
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

  app.get('/api/installs', (_req: Request, res: Response) => {
    try {
      const installs = loadAppInstallsStore();
      const stats = computeInstallStats(installs);
      res.json({
        ok: true,
        totalInstalls: installs.length,
        installs,
        stats,
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to fetch install stats.',
      });
    }
  });

  app.post('/api/installs/record', (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const userAgent = typeof body.userAgent === 'string' ? body.userAgent : req.headers['user-agent'] || '';
      const rawDevice = typeof body.device === 'string' ? body.device.trim() : '';
      const rawPlatform = typeof body.platform === 'string' ? body.platform.trim() : '';
      const location = typeof body.location === 'string' && body.location.trim() ? body.location.trim().slice(0, 100) : 'Anambra, Nigeria';
      const source = typeof body.source === 'string' ? body.source.trim().slice(0, 50) : 'pwa_prompt';

      let device = rawDevice;
      let platform = rawPlatform;
      if (!device || !platform) {
        const ua = (userAgent || '').toLowerCase();
        if (/android/i.test(ua)) {
          platform = 'Android';
          device = 'Android (Chrome)';
        } else if (/iphone|ipad|ipod/i.test(ua)) {
          platform = 'iOS';
          device = 'iPhone (Safari)';
        } else if (/windows/i.test(ua)) {
          platform = 'Windows';
          device = 'Windows Desktop';
        } else if (/macintosh|mac os x/i.test(ua)) {
          platform = 'Mac';
          device = 'Mac Desktop';
        } else {
          platform = 'Mobile';
          device = 'Mobile Device';
        }
      }

      const now = Date.now();
      const { date, time } = getLagosDateStrings(now);
      const clientIp = (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.socket.remoteAddress || '';

      const newRecord: ServerAppInstallRecord = {
        id: `inst_${now}_${Math.random().toString(36).substring(2, 7)}`,
        timestamp: now,
        date,
        time,
        device: device.slice(0, 80),
        platform: (platform as any) || 'Other',
        location,
        source,
        ip: clientIp.slice(0, 50),
        userAgent: String(userAgent).slice(0, 250),
      };

      const existing = loadAppInstallsStore();
      const next = [newRecord, ...existing];
      saveAppInstallsStore(next);
      const stats = computeInstallStats(next);

      console.log(`[App Install Recorded] device="${device}" location="${location}" total=${next.length}`);

      res.json({
        ok: true,
        install: newRecord,
        totalInstalls: next.length,
        stats,
      });
    } catch (err) {
      console.error('[Record Install Error]', err);
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to record app install.',
      });
    }
  });

  // =========================================================================
  // VENDOR PRICE PLANS STORE & REST API (Atomic JSON persistence)
  // =========================================================================
  const VENDOR_PLANS_STORE_PATH = path.resolve(__dirname, 'data', 'vendor_plans.json');

  interface ServerVendorPlan {
    id: string;
    name: string;
    amountNaira: number;
    priceDisplay: string;
    periodLabel: string;
    billingType?: 'free' | 'daily' | 'weekly' | 'monthly' | 'yearly' | 'custom';
    durationHours: number;
    durationLabel?: string;
    afterExpiryAction?: string;
    productLimit: number;
    dailyUploadLimit: number;
    maxPhotosPerProduct: number;
    maxStalls?: number;
    graceDays?: number;
    buttonLabel: string;
    badge?: string;
    verifiedBadge?: boolean;
    topHomepage?: boolean;
    highlight?: boolean;
    isActive?: boolean;
    bullets: string[];
    updatedAtMs?: number;
  }

  interface ServerVendorPlansSnapshot {
    plans: ServerVendorPlan[];
    version: number;
    updatedAt: string;
  }

  const DEFAULT_SERVER_PLANS: ServerVendorPlan[] = [
    {
      id: 'starter',
      name: 'Starter Trial',
      amountNaira: 0,
      priceDisplay: '₦0',
      periodLabel: 'Trial',
      billingType: 'free',
      durationHours: 24,
      durationLabel: '1 day',
      afterExpiryAction: '3 days grace period with Push & In-App reminder before stall hides',
      productLimit: 1,
      dailyUploadLimit: 1,
      maxPhotosPerProduct: 1,
      maxStalls: 1,
      graceDays: 3,
      buttonLabel: 'Start Trial',
      isActive: true,
      bullets: [
        '1 product total',
        '1 upload per day',
        '1 day duration',
        '3 days grace + Push/In-App reminder',
        '3% Safe Pay commission',
      ],
    },
    {
      id: 'daily',
      name: 'Daily Hustle',
      amountNaira: 500,
      priceDisplay: '₦500',
      periodLabel: '/2 days',
      billingType: 'daily',
      durationHours: 24 * 2,
      durationLabel: '2 days',
      afterExpiryAction: '3 days grace period with Push & In-App reminder before stall hides',
      productLimit: 5,
      dailyUploadLimit: 3,
      maxPhotosPerProduct: 3,
      maxStalls: 1,
      graceDays: 3,
      buttonLabel: 'Choose Daily',
      isActive: true,
      bullets: [
        '5 products total',
        '3 uploads per day',
        '2 days duration',
        '3 days grace + Push/In-App reminder',
        '3% Safe Pay commission',
      ],
    },
    {
      id: 'weekly',
      name: 'Weekly SME',
      amountNaira: 1000,
      priceDisplay: '₦1,000',
      periodLabel: '/week',
      billingType: 'weekly',
      durationHours: 24 * 7,
      durationLabel: '7 days',
      afterExpiryAction: '3 days grace period with Push & In-App reminder before stall hides',
      productLimit: 10,
      dailyUploadLimit: 5,
      maxPhotosPerProduct: 5,
      maxStalls: 1,
      graceDays: 3,
      buttonLabel: 'Pay Weekly',
      badge: 'MOST POPULAR',
      highlight: true,
      isActive: true,
      bullets: [
        '10 products total',
        '5 uploads per day',
        '7 days duration',
        '3 days grace + Push/In-App reminder',
        '3% Safe Pay commission',
      ],
    },
    {
      id: 'pro',
      name: 'Monthly Pro',
      amountNaira: 1500,
      priceDisplay: '₦1,500',
      periodLabel: '/month',
      billingType: 'monthly',
      durationHours: 24 * 30,
      durationLabel: '30 days',
      afterExpiryAction: '3 days grace period with Push & In-App reminder before stall hides',
      productLimit: 20,
      dailyUploadLimit: 10,
      maxPhotosPerProduct: 5,
      maxStalls: 1,
      graceDays: 3,
      buttonLabel: 'Pay Monthly',
      verifiedBadge: true,
      topHomepage: true,
      isActive: true,
      bullets: [
        '20 products total',
        '10 uploads per day',
        '30 days duration',
        'Verified Badge & Top of search',
        '3% Safe Pay commission',
      ],
    },
    {
      id: 'premium',
      name: 'Monthly Premium',
      amountNaira: 3000,
      priceDisplay: '₦3,000',
      periodLabel: '/month',
      billingType: 'monthly',
      durationHours: 24 * 30,
      durationLabel: '30 days',
      afterExpiryAction: '3 days grace period with Push & In-App reminder before stall hides',
      productLimit: -1,
      dailyUploadLimit: 20,
      maxPhotosPerProduct: 10,
      maxStalls: -1,
      graceDays: 3,
      buttonLabel: 'Go Premium',
      verifiedBadge: true,
      topHomepage: true,
      isActive: true,
      bullets: [
        'Unlimited products',
        '20 uploads per day',
        '30 days duration',
        'Top of search, Home Banner & Verified Badge',
        '3% Safe Pay commission',
      ],
    },
    {
      id: 'quarterly_pro',
      name: '3 Months Pro',
      amountNaira: 3500,
      priceDisplay: '₦3,500',
      periodLabel: '/3 months',
      billingType: 'custom',
      durationHours: 24 * 90,
      durationLabel: '90 days',
      afterExpiryAction: '3 days grace period with Push & In-App reminder before stall hides',
      productLimit: -1,
      dailyUploadLimit: 20,
      maxPhotosPerProduct: 10,
      maxStalls: 2,
      graceDays: 3,
      buttonLabel: 'Choose 3 Months',
      verifiedBadge: true,
      topHomepage: true,
      isActive: true,
      bullets: [
        'Unlimited products',
        '20 uploads per day',
        '90 days duration',
        'Verified Badge & Top of search',
        '3% Safe Pay commission',
      ],
    },
    {
      id: 'yearly_pro',
      name: 'Yearly Pro',
      amountNaira: 12000,
      priceDisplay: '₦12,000',
      periodLabel: '/year',
      billingType: 'yearly',
      durationHours: 24 * 365,
      durationLabel: '365 days',
      afterExpiryAction: '3 days grace period with Push & In-App reminder before stall hides',
      productLimit: -1,
      dailyUploadLimit: 20,
      maxPhotosPerProduct: 10,
      maxStalls: 3,
      graceDays: 3,
      buttonLabel: 'Choose Yearly Pro',
      verifiedBadge: true,
      topHomepage: true,
      isActive: true,
      bullets: [
        'Unlimited products',
        '20 uploads per day',
        '365 days duration',
        'Verified Badge & Top of search',
        '3% Safe Pay commission',
      ],
    },
    {
      id: 'yearly_premium',
      name: 'Yearly Premium',
      amountNaira: 25000,
      priceDisplay: '₦25,000',
      periodLabel: '/year',
      billingType: 'yearly',
      durationHours: 24 * 365,
      durationLabel: '365 days',
      afterExpiryAction: '3 days grace period with Push & In-App reminder before stall hides',
      productLimit: -1,
      dailyUploadLimit: 30,
      maxPhotosPerProduct: 15,
      maxStalls: -1,
      graceDays: 3,
      buttonLabel: 'Choose Yearly Premium',
      verifiedBadge: true,
      topHomepage: true,
      isActive: true,
      bullets: [
        'Unlimited products',
        '30 uploads per day',
        '365 days duration',
        'Top of search, Home Banner & Verified Badge',
        '3% Safe Pay commission',
      ],
    },
  ];

  function sanitizeServerPlanId(raw: unknown): string {
    const cleaned = String(raw || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 48);
    return cleaned || `plan_${Date.now().toString(36)}`;
  }

  function normalizeServerPlan(
    raw: Partial<ServerVendorPlan>,
    fallback?: ServerVendorPlan
  ): ServerVendorPlan {
    const id = sanitizeServerPlanId(raw.id || fallback?.id);
    const name = String(raw.name ?? fallback?.name ?? 'Custom Plan').trim().slice(0, 60) || 'Custom Plan';
    const rawAmount = Number(raw.amountNaira);
    const amountNaira = Number.isFinite(rawAmount) && rawAmount >= 0
      ? Math.min(100000000, Math.round(rawAmount))
      : fallback?.amountNaira ?? 0;
    const priceDisplay = amountNaira === 0 ? '₦0' : `₦${amountNaira.toLocaleString()}`;
    const periodLabel = (
      typeof raw.periodLabel === 'string' && raw.periodLabel.trim()
        ? raw.periodLabel.trim()
        : amountNaira === 0
          ? 'Trial'
          : fallback?.periodLabel || '/month'
    ).slice(0, 24);
    const rawHours = Number(raw.durationHours);
    const durationHours = Number.isFinite(rawHours) && rawHours >= 1
      ? Math.min(100000, Math.round(rawHours))
      : fallback?.durationHours ?? 24 * 30;
    const durationLabel = (
      typeof raw.durationLabel === 'string' && raw.durationLabel.trim()
        ? raw.durationLabel.trim()
        : fallback?.durationLabel || (durationHours % 24 === 0 ? `${durationHours / 24} days` : `${durationHours} hours`)
    ).slice(0, 60);
    const allowedBilling = new Set(['free', 'daily', 'weekly', 'monthly', 'yearly', 'custom']);
    const billingTypeRaw = String(raw.billingType ?? fallback?.billingType ?? '').trim().toLowerCase();
    const billingType: ServerVendorPlan['billingType'] = allowedBilling.has(billingTypeRaw)
      ? (billingTypeRaw as ServerVendorPlan['billingType'])
      : amountNaira <= 0
        ? 'free'
        : periodLabel.toLowerCase().includes('year') || durationHours >= 24 * 360
          ? 'yearly'
          : periodLabel.toLowerCase().includes('week') || durationHours === 24 * 7
            ? 'weekly'
            : periodLabel.toLowerCase().includes('day') || durationHours === 24 || durationHours === 48
              ? 'daily'
              : 'monthly';
    const rawProdLimit = Number(raw.productLimit);
    const productLimit = raw.productLimit !== undefined && Number.isFinite(rawProdLimit)
      ? rawProdLimit < 0
        ? -1
        : Math.min(100000, Math.max(1, Math.round(rawProdLimit)))
      : fallback?.productLimit ?? -1;
    const rawDailyLimit = Number(raw.dailyUploadLimit);
    const dailyUploadLimit = raw.dailyUploadLimit !== undefined && Number.isFinite(rawDailyLimit)
      ? rawDailyLimit < 0
        ? -1
        : Math.min(10000, Math.max(1, Math.round(rawDailyLimit)))
      : fallback?.dailyUploadLimit ?? 10;
    const rawMaxPhotos = Number(raw.maxPhotosPerProduct);
    const maxPhotosPerProduct = raw.maxPhotosPerProduct !== undefined && Number.isFinite(rawMaxPhotos) && rawMaxPhotos >= 1
      ? Math.min(30, Math.round(rawMaxPhotos))
      : fallback?.maxPhotosPerProduct ?? 3;
    const rawMaxStalls = Number(raw.maxStalls);
    const maxStalls = raw.maxStalls !== undefined && Number.isFinite(rawMaxStalls)
      ? rawMaxStalls < 0
        ? -1
        : Math.min(1000, Math.max(1, Math.round(rawMaxStalls)))
      : fallback?.maxStalls ?? 1;
    const rawGraceDays = Number(raw.graceDays);
    const graceDays = raw.graceDays !== undefined && Number.isFinite(rawGraceDays) && rawGraceDays >= 0
      ? Math.min(30, Math.round(rawGraceDays))
      : fallback?.graceDays ?? 3;
    const buttonLabel = (
      typeof raw.buttonLabel === 'string' && raw.buttonLabel.trim()
        ? raw.buttonLabel.trim()
        : fallback?.buttonLabel || (amountNaira === 0 ? 'Start Trial' : 'Choose Plan')
    ).slice(0, 40);
    const highlight = typeof raw.highlight === 'boolean' ? raw.highlight : Boolean(fallback?.highlight);
    const badge =
      typeof raw.badge === 'string' && raw.badge.trim()
        ? raw.badge.trim().slice(0, 32)
        : highlight
          ? 'MOST POPULAR'
          : undefined;
    const verifiedBadge =
      typeof raw.verifiedBadge === 'boolean' ? raw.verifiedBadge : Boolean(fallback?.verifiedBadge);
    const topHomepage =
      typeof raw.topHomepage === 'boolean' ? raw.topHomepage : Boolean(fallback?.topHomepage);
    const isActive =
      typeof raw.isActive === 'boolean' ? raw.isActive : fallback?.isActive ?? true;
    const afterExpiryAction = (
      typeof raw.afterExpiryAction === 'string'
        ? raw.afterExpiryAction.trim()
        : fallback?.afterExpiryAction || '3 days grace period with Push & In-App reminder before stall hides'
    ).slice(0, 180);
    const bullets = Array.isArray(raw.bullets)
      ? raw.bullets.map((b) => String(b || '').trim().slice(0, 140)).filter((b) => b && !/whatsapp\s*alert/i.test(b)).slice(0, 24)
      : fallback?.bullets || [];

    return {
      id,
      name,
      amountNaira,
      priceDisplay,
      periodLabel,
      billingType,
      durationHours,
      durationLabel,
      afterExpiryAction,
      productLimit,
      dailyUploadLimit,
      maxPhotosPerProduct,
      maxStalls,
      graceDays,
      buttonLabel,
      badge,
      verifiedBadge,
      topHomepage,
      highlight,
      isActive,
      bullets,
      updatedAtMs: typeof raw.updatedAtMs === 'number' && raw.updatedAtMs > 0 ? raw.updatedAtMs : Date.now(),
    };
  }

  function loadVendorPlansStore(): ServerVendorPlansSnapshot {
    try {
      if (!fs.existsSync(VENDOR_PLANS_STORE_PATH)) {
        return {
          plans: DEFAULT_SERVER_PLANS.map((p) => normalizeServerPlan(p, p)),
          version: 0,
          updatedAt: '',
        };
      }
      const raw = fs.readFileSync(VENDOR_PLANS_STORE_PATH, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<ServerVendorPlansSnapshot> | ServerVendorPlan[];
      const rawList = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.plans)
          ? parsed.plans
          : [];
      if (rawList.length === 0) {
        return {
          plans: DEFAULT_SERVER_PLANS.map((p) => normalizeServerPlan(p, p)),
          version: 0,
          updatedAt: '',
        };
      }
      const seen = new Set<string>();
      const normalized: ServerVendorPlan[] = [];
      for (const item of rawList) {
        if (!item || typeof item !== 'object') continue;
        const fb = DEFAULT_SERVER_PLANS.find((d) => d.id === (item as ServerVendorPlan).id);
        const norm = normalizeServerPlan(item as Partial<ServerVendorPlan>, fb);
        if (!seen.has(norm.id)) {
          seen.add(norm.id);
          normalized.push(norm);
        }
      }
      const version = !Array.isArray(parsed) && Number(parsed?.version) > 0 ? Number(parsed.version) : 0;
      const updatedAt = !Array.isArray(parsed) && typeof parsed?.updatedAt === 'string' ? parsed.updatedAt : '';
      return {
        plans: normalized.length > 0 ? normalized : DEFAULT_SERVER_PLANS.map((p) => normalizeServerPlan(p, p)),
        version,
        updatedAt,
      };
    } catch (err) {
      console.warn('[Vendor Plans Store Load Warn]', err);
      return {
        plans: DEFAULT_SERVER_PLANS.map((p) => normalizeServerPlan(p, p)),
        version: 0,
        updatedAt: '',
      };
    }
  }

  function saveVendorPlansStore(
    plans: ServerVendorPlan[],
    forcedVersion?: number
  ): ServerVendorPlansSnapshot {
    const dir = path.dirname(VENDOR_PLANS_STORE_PATH);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const nowMs = Date.now();
    const version = forcedVersion && forcedVersion > 0 ? forcedVersion : nowMs;
    const updatedAt = new Date(version).toISOString();
    const snapshot: ServerVendorPlansSnapshot = { plans, version, updatedAt };
    const tmpPath = `${VENDOR_PLANS_STORE_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(snapshot, null, 2), 'utf-8');
    fs.renameSync(tmpPath, VENDOR_PLANS_STORE_PATH);
    // Verify write by reading back
    const verify = fs.readFileSync(VENDOR_PLANS_STORE_PATH, 'utf-8');
    const parsedVerify = JSON.parse(verify) as ServerVendorPlansSnapshot;
    if (!Array.isArray(parsedVerify?.plans) || parsedVerify.plans.length === 0) {
      throw new Error('Verification read-back failed after writing vendor plans.');
    }
    return parsedVerify;
  }

  app.get('/api/plans', (_req: Request, res: Response) => {
    try {
      const snapshot = loadVendorPlansStore();
      res.setHeader('Cache-Control', 'no-store');
      res.json({ ok: true, ...snapshot });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to load vendor plans.',
      });
    }
  });

  app.post('/api/plans', (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as { plan?: Partial<ServerVendorPlan>; version?: number };
      const rawPlan = body.plan && typeof body.plan === 'object' ? body.plan : (req.body as Partial<ServerVendorPlan>);
      if (!rawPlan || typeof rawPlan !== 'object') {
        res.status(400).json({ ok: false, error: 'Plan payload is required.' });
        return;
      }
      const cleanName = String(rawPlan.name || '').trim();
      if (cleanName.length < 2) {
        res.status(400).json({ ok: false, error: 'Plan Name must be at least 2 characters.' });
        return;
      }
      const current = loadVendorPlansStore();
      const targetId = sanitizeServerPlanId(rawPlan.id || cleanName);
      const existing = current.plans.find((p) => p.id === targetId);
      const normalized = normalizeServerPlan(
        { ...rawPlan, id: targetId, updatedAtMs: Date.now() },
        existing || DEFAULT_SERVER_PLANS.find((d) => d.id === targetId)
      );
      const nextPlans = existing
        ? current.plans.map((p) => (p.id === targetId ? normalized : p))
        : [...current.plans, normalized];
      const nextVersion =
        body.version && Number(body.version) > current.version
          ? Number(body.version)
          : Math.max(Date.now(), current.version + 1);
      const saved = saveVendorPlansStore(nextPlans, nextVersion);
      res.json({ ok: true, plan: normalized, ...saved });
    } catch (err) {
      console.error('[POST /api/plans Error]', err);
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to save plan on server.',
      });
    }
  });

  app.put('/api/plans', (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as { plans?: unknown[]; version?: number };
      if (!Array.isArray(body.plans) || body.plans.length === 0) {
        res.status(400).json({ ok: false, error: 'Non-empty plans array is required.' });
        return;
      }
      const current = loadVendorPlansStore();
      const seen = new Set<string>();
      const normalized: ServerVendorPlan[] = [];
      for (const item of body.plans) {
        if (!item || typeof item !== 'object') continue;
        const cand = item as Partial<ServerVendorPlan>;
        const tid = sanitizeServerPlanId(cand.id || cand.name);
        const fb = current.plans.find((p) => p.id === tid) || DEFAULT_SERVER_PLANS.find((d) => d.id === tid);
        const norm = normalizeServerPlan({ ...cand, id: tid }, fb);
        if (!seen.has(norm.id)) {
          seen.add(norm.id);
          normalized.push(norm);
        }
      }
      if (normalized.length === 0) {
        res.status(400).json({ ok: false, error: 'No valid plans provided.' });
        return;
      }
      const nextVersion =
        body.version && Number(body.version) > current.version
          ? Number(body.version)
          : Math.max(Date.now(), current.version + 1);
      const saved = saveVendorPlansStore(normalized, nextVersion);
      res.json({ ok: true, ...saved });
    } catch (err) {
      console.error('[PUT /api/plans Error]', err);
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to update plans on server.',
      });
    }
  });

  app.patch('/api/plans/:id/status', (req: Request, res: Response) => {
    try {
      const targetId = sanitizeServerPlanId(req.params.id);
      const body = (req.body || {}) as { isActive?: boolean; version?: number };
      if (typeof body.isActive !== 'boolean') {
        res.status(400).json({ ok: false, error: 'isActive boolean is required.' });
        return;
      }
      const current = loadVendorPlansStore();
      const existing = current.plans.find((p) => p.id === targetId);
      if (!existing) {
        res.status(404).json({ ok: false, error: `Plan "${targetId}" not found.` });
        return;
      }
      const updated = normalizeServerPlan({ ...existing, isActive: body.isActive, updatedAtMs: Date.now() }, existing);
      const nextPlans = current.plans.map((p) => (p.id === targetId ? updated : p));
      const nextVersion =
        body.version && Number(body.version) > current.version
          ? Number(body.version)
          : Math.max(Date.now(), current.version + 1);
      const saved = saveVendorPlansStore(nextPlans, nextVersion);
      res.json({ ok: true, plan: updated, ...saved });
    } catch (err) {
      console.error('[PATCH /api/plans/:id/status Error]', err);
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to update plan status.',
      });
    }
  });

  app.delete('/api/plans/:id', (req: Request, res: Response) => {
    try {
      const targetId = sanitizeServerPlanId(req.params.id);
      const deactivateOnly = String(req.query.deactivate || '') === 'true';
      const current = loadVendorPlansStore();
      const existing = current.plans.find((p) => p.id === targetId);
      if (!existing) {
        res.status(404).json({ ok: false, error: `Plan "${targetId}" not found.` });
        return;
      }
      if (deactivateOnly) {
        const updated = normalizeServerPlan({ ...existing, isActive: false, updatedAtMs: Date.now() }, existing);
        const nextPlans = current.plans.map((p) => (p.id === targetId ? updated : p));
        const saved = saveVendorPlansStore(nextPlans, Math.max(Date.now(), current.version + 1));
        res.json({ ok: true, deactivated: true, plan: updated, ...saved });
        return;
      }
      if (current.plans.length <= 1) {
        res.status(400).json({ ok: false, error: 'Cannot delete the last remaining plan. Deactivate or edit it instead.' });
        return;
      }
      const nextPlans = current.plans.filter((p) => p.id !== targetId);
      const saved = saveVendorPlansStore(nextPlans, Math.max(Date.now(), current.version + 1));
      res.json({ ok: true, deletedId: targetId, ...saved });
    } catch (err) {
      console.error('[DELETE /api/plans/:id Error]', err);
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to delete plan.',
      });
    }
  });

  // ─── SECURITY HARDENING: LOCKOUT, OTP, AUDIT LOGS, BANK HISTORY, FAKE PAYMENTS & BACKUPS ───
  const SECURITY_STORE_PATH = path.resolve(__dirname, 'data', 'security_store.json');
  const SECURITY_BACKUPS_DIR = path.resolve(__dirname, 'data', 'backups');
  const MAX_LOGIN_ATTEMPTS_SRV = 5;
  const LOGIN_LOCKOUT_MS_SRV = 15 * 60 * 1000;
  const OTP_TTL_MS_SRV = 10 * 60 * 1000;
  const OTP_MAX_TRIES_SRV = 5;

  interface ServerLockoutEntry {
    attempts: number;
    lockedUntilMs: number;
    updatedAtMs: number;
  }

  interface ServerOtpEntry {
    salt: string;
    hash: string;
    channel: 'phone' | 'whatsapp' | 'email';
    role: 'admin' | 'vendor';
    expiresAtMs: number;
    attempts: number;
    used: boolean;
    createdAtMs: number;
  }

  interface ServerAuditLog {
    id: string;
    actorId: string;
    actorName: string;
    actorRole: 'admin' | 'owner' | 'vendor';
    action: string;
    targetType: string;
    targetId: string;
    summary: string;
    before?: unknown;
    after?: unknown;
    createdAtMs: number;
  }

  interface ServerBankChangeLog {
    id: string;
    vendorId: string;
    vendorName: string;
    stallId?: string;
    changedById: string;
    changedByName: string;
    changedByRole: 'vendor' | 'admin' | 'owner';
    oldBank?: { bankName?: string; accountNumber?: string; accountName?: string } | null;
    newBank: { bankName: string; accountNumber: string; accountName: string };
    createdAtMs: number;
  }

  interface ServerFakePaymentReport {
    id: string;
    orderId: string;
    orderCode: string;
    stallId: string;
    stallName: string;
    vendorId: string;
    vendorName: string;
    buyerName: string;
    buyerPhone: string;
    amount: number;
    reason: string;
    receiptImageUrl?: string;
    status: 'open' | 'resolved';
    resolvedBy?: string;
    resolvedAtMs?: number;
    createdAtMs: number;
  }

  interface ServerBackupMeta {
    id: string;
    filename: string;
    dateKey: string;
    sizeBytes: number;
    filesIncluded: string[];
    trigger: 'auto-daily' | 'manual';
    createdAtMs: number;
  }

  interface ServerSecurityStore {
    lockouts: Record<string, ServerLockoutEntry>;
    otps: Record<string, ServerOtpEntry>;
    auditLogs: ServerAuditLog[];
    bankChangeLogs: ServerBankChangeLog[];
    fakePaymentReports: ServerFakePaymentReport[];
    backups: ServerBackupMeta[];
  }

  const sanitizeSecurityText = (value: unknown, maxLen = 400): string => {
    if (typeof value !== 'string') return '';
    return value
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
      .trim()
      .slice(0, maxLen);
  };

  const normalizeSecurityKey = (value: unknown): string =>
    sanitizeSecurityText(value, 140).toLowerCase().replace(/\s+/g, '');

  const maskSecurityTarget = (raw: string): string => {
    const clean = raw.trim();
    if (clean.includes('@')) {
      const [local, domain] = clean.split('@');
      return `${local.slice(0, 2)}***@${domain || '***'}`;
    }
    const digits = clean.replace(/\D/g, '');
    if (digits.length >= 4) return `******${digits.slice(-4)}`;
    return '***';
  };

  const maskBankAcctServer = (raw?: string): string => {
    const digits = String(raw || '').replace(/\D/g, '');
    if (!digits) return 'None';
    if (digits.length <= 4) return digits;
    return `${'*'.repeat(Math.max(4, digits.length - 4))}${digits.slice(-4)}`;
  };

  function createEmptySecurityStore(): ServerSecurityStore {
    return {
      lockouts: Object.create(null),
      otps: Object.create(null),
      auditLogs: [],
      bankChangeLogs: [],
      fakePaymentReports: [],
      backups: [],
    };
  }

  function loadSecurityStore(): ServerSecurityStore {
    try {
      if (!fs.existsSync(SECURITY_STORE_PATH)) return createEmptySecurityStore();
      const raw = fs.readFileSync(SECURITY_STORE_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Partial<ServerSecurityStore>;
      const base = createEmptySecurityStore();
      if (parsed.lockouts && typeof parsed.lockouts === 'object') {
        for (const [k, v] of Object.entries(parsed.lockouts)) {
          if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
          base.lockouts[k] = v;
        }
      }
      if (parsed.otps && typeof parsed.otps === 'object') {
        for (const [k, v] of Object.entries(parsed.otps)) {
          if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
          base.otps[k] = v;
        }
      }
      base.auditLogs = Array.isArray(parsed.auditLogs) ? parsed.auditLogs.slice(0, 500) : [];
      base.bankChangeLogs = Array.isArray(parsed.bankChangeLogs) ? parsed.bankChangeLogs.slice(0, 300) : [];
      base.fakePaymentReports = Array.isArray(parsed.fakePaymentReports) ? parsed.fakePaymentReports.slice(0, 300) : [];
      base.backups = Array.isArray(parsed.backups) ? parsed.backups.slice(0, 60) : [];
      return base;
    } catch {
      return createEmptySecurityStore();
    }
  }

  function saveSecurityStore(store: ServerSecurityStore): void {
    const dir = path.dirname(SECURITY_STORE_PATH);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    store.auditLogs = store.auditLogs.slice(0, 500);
    store.bankChangeLogs = store.bankChangeLogs.slice(0, 300);
    store.fakePaymentReports = store.fakePaymentReports.slice(0, 300);
    store.backups = store.backups.slice(0, 60);
    const tmp = `${SECURITY_STORE_PATH}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(store, null, 2), 'utf8');
    fs.renameSync(tmp, SECURITY_STORE_PATH);
  }

  function runDataBackup(trigger: 'auto-daily' | 'manual'): ServerBackupMeta {
    const now = new Date();
    const dateKey = now.toISOString().slice(0, 10);
    const dataDir = path.resolve(__dirname, 'data');
    if (!fs.existsSync(SECURITY_BACKUPS_DIR)) {
      fs.mkdirSync(SECURITY_BACKUPS_DIR, { recursive: true });
    }
    const candidateFiles = [
      'vendor_plans.json',
      'adverts.json',
      'security_store.json',
      'scheduled_pushes.json',
      'app_installs.json',
      'stalls_snapshot.json',
      'products_snapshot.json',
    ];
    const snapshot: Record<string, unknown> = {};
    const included: string[] = [];
    for (const fileName of candidateFiles) {
      const resolved = path.resolve(dataDir, fileName);
      if (!resolved.startsWith(`${dataDir}${path.sep}`)) continue;
      if (!fs.existsSync(resolved)) continue;
      try {
        const content = fs.readFileSync(resolved, 'utf8');
        snapshot[fileName] = JSON.parse(content);
        included.push(fileName);
      } catch {
        // skip unreadable file
      }
    }
    const safeFilename =
      trigger === 'auto-daily'
        ? `backup_${dateKey}.json`
        : `backup_${dateKey}_${Date.now()}.json`;
    const targetPath = path.resolve(SECURITY_BACKUPS_DIR, safeFilename);
    if (!targetPath.startsWith(`${SECURITY_BACKUPS_DIR}${path.sep}`)) {
      throw new Error('Invalid backup destination path.');
    }
    const payload = JSON.stringify(
      { createdAtIso: now.toISOString(), trigger, filesIncluded: included, data: snapshot },
      null,
      2
    );
    const tmp = `${targetPath}.tmp`;
    fs.writeFileSync(tmp, payload, 'utf8');
    fs.renameSync(tmp, targetPath);

    const meta: ServerBackupMeta = {
      id: `bkp_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      filename: safeFilename,
      dateKey,
      sizeBytes: Buffer.byteLength(payload, 'utf8'),
      filesIncluded: included,
      trigger,
      createdAtMs: Date.now(),
    };
    const store = loadSecurityStore();
    store.backups = [meta, ...store.backups.filter((b) => b.filename !== safeFilename)].slice(0, 60);
    saveSecurityStore(store);
    return meta;
  }

  // Trigger automated daily backup on startup if today's snapshot does not exist yet
  const ensureDailyBackup = () => {
    try {
      const todayKey = new Date().toISOString().slice(0, 10);
      const store = loadSecurityStore();
      const existsToday = store.backups.some((b) => b.dateKey === todayKey && b.trigger === 'auto-daily');
      if (!existsToday) {
        runDataBackup('auto-daily');
      }
    } catch (err) {
      console.error('[Daily Backup Error]', err);
    }
  };
  ensureDailyBackup();
  setInterval(ensureDailyBackup, 6 * 60 * 60 * 1000).unref?.();

  app.post('/api/security/login-check', (req: Request, res: Response) => {
    const key = normalizeSecurityKey(req.body?.identifier);
    if (!key) {
      res.status(400).json({ ok: false, error: 'Missing account identifier.' });
      return;
    }
    const store = loadSecurityStore();
    const entry = store.lockouts[key];
    const now = Date.now();
    if (!entry || (entry.lockedUntilMs > 0 && entry.lockedUntilMs <= now)) {
      res.json({ ok: true, locked: false, attempts: 0, remainingAttempts: MAX_LOGIN_ATTEMPTS_SRV, lockedUntilMs: 0, remainingSeconds: 0 });
      return;
    }
    const locked = entry.lockedUntilMs > now;
    const remainingSeconds = locked ? Math.max(1, Math.ceil((entry.lockedUntilMs - now) / 1000)) : 0;
    res.json({
      ok: true,
      locked,
      attempts: entry.attempts,
      remainingAttempts: Math.max(0, MAX_LOGIN_ATTEMPTS_SRV - entry.attempts),
      lockedUntilMs: locked ? entry.lockedUntilMs : 0,
      remainingSeconds,
    });
  });

  app.post('/api/security/login-attempt', (req: Request, res: Response) => {
    const key = normalizeSecurityKey(req.body?.identifier);
    const success = Boolean(req.body?.success);
    if (!key) {
      res.status(400).json({ ok: false, error: 'Missing account identifier.' });
      return;
    }
    const store = loadSecurityStore();
    const now = Date.now();
    if (success) {
      delete store.lockouts[key];
      saveSecurityStore(store);
      res.json({ ok: true, locked: false, attempts: 0, remainingAttempts: MAX_LOGIN_ATTEMPTS_SRV, lockedUntilMs: 0, remainingSeconds: 0 });
      return;
    }
    const prev = store.lockouts[key];
    const expired = prev && prev.lockedUntilMs > 0 && prev.lockedUntilMs <= now;
    const attempts = (expired ? 0 : prev?.attempts || 0) + 1;
    const lockedUntilMs = attempts >= MAX_LOGIN_ATTEMPTS_SRV ? now + LOGIN_LOCKOUT_MS_SRV : 0;
    store.lockouts[key] = { attempts, lockedUntilMs, updatedAtMs: now };
    saveSecurityStore(store);
    const locked = lockedUntilMs > now;
    res.json({
      ok: true,
      locked,
      attempts,
      remainingAttempts: Math.max(0, MAX_LOGIN_ATTEMPTS_SRV - attempts),
      lockedUntilMs,
      remainingSeconds: locked ? Math.max(1, Math.ceil((lockedUntilMs - now) / 1000)) : 0,
    });
  });

  app.post('/api/security/otp/request', async (req: Request, res: Response) => {
    try {
      const identifier = sanitizeSecurityText(req.body?.identifier, 140);
      const key = normalizeSecurityKey(identifier);
      const channelRaw = String(req.body?.channel || 'whatsapp');
      const channel: 'phone' | 'whatsapp' | 'email' =
        channelRaw === 'email' ? 'email' : channelRaw === 'phone' ? 'phone' : 'whatsapp';
      const role: 'admin' | 'vendor' = req.body?.role === 'admin' ? 'admin' : 'vendor';
      if (!key) {
        res.status(400).json({ ok: false, error: 'Please provide your phone number or email first.' });
        return;
      }

      const code = String(crypto.randomInt(100000, 999999));
      const salt = crypto.randomBytes(16).toString('hex');
      const hash = crypto.scryptSync(code, salt, 32).toString('hex');
      const now = Date.now();

      const store = loadSecurityStore();
      store.otps[key] = {
        salt,
        hash,
        channel,
        role,
        expiresAtMs: now + OTP_TTL_MS_SRV,
        attempts: 0,
        used: false,
        createdAtMs: now,
      };
      saveSecurityStore(store);

      // Only deliver OTP via push when targeted at ONE specific registered user/vendor ID (never broadcast!)
      const explicitOwnerId = sanitizeSecurityText(req.body?.targetOwnerId, 120);
      const explicitVendorId = sanitizeSecurityText(req.body?.targetVendorId, 120);
      let deliveredViaPush = false;
      if (explicitOwnerId || explicitVendorId) {
        try {
          const pushRes = await dispatchPushToAudience({
            title: 'EGO OLE: Security code',
            message: `Your one-time login code is ${code}. Expires in 10 minutes. Never share it.`,
            url: role === 'admin' ? '/admin' : '/vendor',
            audience: explicitVendorId ? 'vendor' : 'buyer',
            targetVendorId: explicitVendorId || undefined,
            targetOwnerId: explicitOwnerId || undefined,
          });
          deliveredViaPush = pushRes.webPushSent > 0 || pushRes.onesignalSent > 0;
        } catch {
          deliveredViaPush = false;
        }
      }

      res.json({
        ok: true,
        expiresInSeconds: Math.floor(OTP_TTL_MS_SRV / 1000),
        maskedTarget: maskSecurityTarget(identifier),
        message: deliveredViaPush
          ? `Verification code sent via push notification for ${maskSecurityTarget(identifier)}. Valid for 10 minutes.`
          : `Verification code generated for ${maskSecurityTarget(identifier)} (${channel}). Valid for 10 minutes.`,
      });
    } catch (err) {
      console.error('[POST /api/security/otp/request Error]', err);
      res.status(500).json({ ok: false, error: 'Unable to generate verification code right now.' });
    }
  });

  app.post('/api/security/otp/verify', (req: Request, res: Response) => {
    const key = normalizeSecurityKey(req.body?.identifier);
    const code = sanitizeSecurityText(req.body?.code, 12).replace(/\D/g, '');
    if (!key || code.length !== 6) {
      res.status(400).json({ ok: false, error: 'Enter the 6-digit verification code.' });
      return;
    }
    const store = loadSecurityStore();
    const entry = store.otps[key];
    if (!entry || entry.used) {
      res.status(400).json({ ok: false, error: 'No active verification code found. Please request a new code.' });
      return;
    }
    if (Date.now() > entry.expiresAtMs) {
      delete store.otps[key];
      saveSecurityStore(store);
      res.status(400).json({ ok: false, error: 'Verification code has expired. Please request a new one.' });
      return;
    }
    if (entry.attempts >= OTP_MAX_TRIES_SRV) {
      delete store.otps[key];
      saveSecurityStore(store);
      res.status(429).json({ ok: false, error: 'Too many wrong codes. Please request a fresh verification code.' });
      return;
    }

    const candidateHash = crypto.scryptSync(code, entry.salt, 32);
    const expectedHash = Buffer.from(entry.hash, 'hex');
    const matches =
      candidateHash.length === expectedHash.length &&
      crypto.timingSafeEqual(candidateHash, expectedHash);

    if (!matches) {
      entry.attempts += 1;
      store.otps[key] = entry;
      saveSecurityStore(store);
      res.status(401).json({
        ok: false,
        error: `Wrong verification code (${OTP_MAX_TRIES_SRV - entry.attempts} tries left).`,
      });
      return;
    }

    entry.used = true;
    delete store.otps[key];
    saveSecurityStore(store);
    res.json({ ok: true, message: 'Verification code confirmed.' });
  });

  app.get('/api/security/overview', (_req: Request, res: Response) => {
    res.setHeader('Content-Type', 'application/json');
    try {
      const store = loadSecurityStore();
      res.json({
        ok: true,
        auditLogs: store.auditLogs,
        bankChangeLogs: store.bankChangeLogs,
        fakePaymentReports: store.fakePaymentReports,
        backups: store.backups,
      });
    } catch (err) {
      console.error('[GET /api/security/overview Error]', err);
      res.status(500).json({ ok: false, error: 'Could not load logs. Tap Refresh to retry.' });
    }
  });

  app.post('/api/security/audit-log', (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'application/json');
    try {
      const body = req.body || {};
      const entry: ServerAuditLog = {
        id: `aud_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        actorId: sanitizeSecurityText(body.actorId, 100) || 'system',
        actorName: sanitizeSecurityText(body.actorName, 120) || 'Admin',
        actorRole: body.actorRole === 'vendor' ? 'vendor' : body.actorRole === 'owner' ? 'owner' : 'admin',
        action: sanitizeSecurityText(body.action, 80) || 'update',
        targetType: sanitizeSecurityText(body.targetType, 60) || 'record',
        targetId: sanitizeSecurityText(body.targetId, 120) || '',
        summary: sanitizeSecurityText(body.summary, 400) || 'Admin action recorded',
        createdAtMs: Date.now(),
      };
      const store = loadSecurityStore();
      store.auditLogs = [entry, ...store.auditLogs].slice(0, 500);
      saveSecurityStore(store);
      res.status(201).json({ ok: true, entry });
    } catch (err) {
      console.error('[POST /api/security/audit-log Error]', err);
      res.status(500).json({ ok: false, error: 'Unable to record audit log.' });
    }
  });

  app.post('/api/security/bank-change', (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'application/json');
    try {
      const body = req.body || {};
      const newAcctRaw = sanitizeSecurityText(body.newBank?.accountNumber, 30);
      const oldAcctRaw = sanitizeSecurityText(body.oldBank?.accountNumber, 30);
      const entry: ServerBankChangeLog = {
        id: `bnk_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        vendorId: sanitizeSecurityText(body.vendorId, 120),
        vendorName: sanitizeSecurityText(body.vendorName, 140) || 'Vendor',
        stallId: sanitizeSecurityText(body.stallId, 120) || undefined,
        changedById: sanitizeSecurityText(body.changedById, 120) || 'unknown',
        changedByName: sanitizeSecurityText(body.changedByName, 120) || 'Unknown',
        changedByRole: body.changedByRole === 'admin' ? 'admin' : body.changedByRole === 'owner' ? 'owner' : 'vendor',
        oldBank: body.oldBank
          ? {
              bankName: sanitizeSecurityText(body.oldBank.bankName, 100),
              accountNumber: maskBankAcctServer(oldAcctRaw),
              accountName: sanitizeSecurityText(body.oldBank.accountName, 120),
            }
          : null,
        newBank: {
          bankName: sanitizeSecurityText(body.newBank?.bankName, 100),
          accountNumber: maskBankAcctServer(newAcctRaw),
          accountName: sanitizeSecurityText(body.newBank?.accountName, 120),
        },
        createdAtMs: Date.now(),
      };
      const store = loadSecurityStore();
      store.bankChangeLogs = [entry, ...store.bankChangeLogs].slice(0, 300);
      saveSecurityStore(store);
      res.status(201).json({ ok: true, entry });
    } catch (err) {
      console.error('[POST /api/security/bank-change Error]', err);
      res.status(500).json({ ok: false, error: 'Unable to record bank change log.' });
    }
  });

  app.post('/api/security/fake-payment-report', (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'application/json');
    try {
      const body = req.body || {};
      const orderId = sanitizeSecurityText(body.orderId, 120);
      if (!orderId) {
        res.status(400).json({ ok: false, error: 'Order ID is required.' });
        return;
      }
      const entry: ServerFakePaymentReport = {
        id: `fpr_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        orderId,
        orderCode: sanitizeSecurityText(body.orderCode, 60) || orderId,
        stallId: sanitizeSecurityText(body.stallId, 120),
        stallName: sanitizeSecurityText(body.stallName, 140) || 'Stall',
        vendorId: sanitizeSecurityText(body.vendorId, 120),
        vendorName: sanitizeSecurityText(body.vendorName, 140) || 'Vendor',
        buyerName: sanitizeSecurityText(body.buyerName, 120) || 'Buyer',
        buyerPhone: sanitizeSecurityText(body.buyerPhone, 40),
        amount: Number.isFinite(Number(body.amount)) ? Math.max(0, Number(body.amount)) : 0,
        reason: sanitizeSecurityText(body.reason, 400) || 'No credit alert received for claimed transfer.',
        status: 'open',
        createdAtMs: Date.now(),
      };
      const store = loadSecurityStore();
      store.fakePaymentReports = [entry, ...store.fakePaymentReports].slice(0, 300);
      saveSecurityStore(store);
      res.status(201).json({ ok: true, entry });
    } catch (err) {
      console.error('[POST /api/security/fake-payment-report Error]', err);
      res.status(500).json({ ok: false, error: 'Unable to submit fake payment report.' });
    }
  });

  app.post('/api/security/fake-payment-report/:id/resolve', (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'application/json');
    try {
      const reportId = sanitizeSecurityText(req.params.id, 120);
      const resolvedBy = sanitizeSecurityText(req.body?.resolvedBy, 120) || 'Admin';
      const store = loadSecurityStore();
      const target = store.fakePaymentReports.find((r) => r.id === reportId);
      if (!target) {
        res.status(404).json({ ok: false, error: 'Fake payment report not found.' });
        return;
      }
      target.status = 'resolved';
      target.resolvedBy = resolvedBy;
      target.resolvedAtMs = Date.now();
      saveSecurityStore(store);
      res.json({ ok: true, entry: target });
    } catch (err) {
      console.error('[POST /api/security/fake-payment-report/:id/resolve Error]', err);
      res.status(500).json({ ok: false, error: 'Could not resolve report.' });
    }
  });

  app.get('/api/security/backups', (_req: Request, res: Response) => {
    res.setHeader('Content-Type', 'application/json');
    try {
      const store = loadSecurityStore();
      res.json({ ok: true, backups: store.backups });
    } catch (err) {
      console.error('[GET /api/security/backups Error]', err);
      res.status(500).json({ ok: false, error: 'Unable to load backups list.' });
    }
  });

  app.post('/api/security/backup', (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'application/json');
    try {
      const trigger =
        typeof req.body?.trigger === 'string' && req.body.trigger.trim()
          ? req.body.trigger.trim().slice(0, 50)
          : 'manual';
      const dataDir = path.resolve(__dirname, 'data');
      if (Array.isArray(req.body?.stalls)) {
        fs.writeFileSync(
          path.resolve(dataDir, 'stalls_snapshot.json'),
          JSON.stringify(req.body.stalls, null, 2),
          'utf8'
        );
      }
      if (Array.isArray(req.body?.products)) {
        fs.writeFileSync(
          path.resolve(dataDir, 'products_snapshot.json'),
          JSON.stringify(req.body.products, null, 2),
          'utf8'
        );
      }
      const backup = runDataBackup(trigger);
      res.status(201).json({ ok: true, backup });
    } catch (err) {
      console.error('[POST /api/security/backup Error]', err);
      res.status(500).json({ ok: false, error: 'Unable to create backup snapshot.' });
    }
  });

  // =========================================================================
  // STEP 2: PAYSTACK TEST/LIVE MODE BACKEND (Secret Key stays server-side)
  // Routes: GET /api/paystack/config
  //         POST /api/paystack/initialize
  //         GET /api/paystack/verify/:reference
  //         POST /api/paystack/webhook (HMAC SHA-512 x-paystack-signature)
  // =========================================================================

  const getPaystackSecretKey = (): string =>
    (process.env.PAYSTACK_SECRET_KEY || '').trim();

  const getPaystackPublicKey = (): string =>
    (process.env.PAYSTACK_PUBLIC_KEY || process.env.VITE_PAYSTACK_PUBLIC_KEY || '').trim();

  const getPaystackMode = (publicKey: string, secretKey: string): 'live' | 'test' | 'unconfigured' => {
    if (!secretKey) return 'unconfigured';
    if (secretKey.startsWith('sk_live_') || publicKey.startsWith('pk_live_')) return 'live';
    return 'test';
  };

  const PAYSTACK_REF_RE = /^[A-Za-z0-9._-]{4,120}$/;
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const paystackInFlightLocks = new Map<string, Promise<Record<string, unknown>>>();

  interface PaystackMetaPayload {
    purpose: 'order' | 'plan';
    orderId: string;
    orderCode: string;
    planId: string;
    planName: string;
    vendorId: string;
    customer: string;
    productPrice: number;
    deliveryFee: number;
    commission3Percent: number;
    netVendorEarning: number;
    grossAmount: number;
    paymentType: string;
  }

  function sanitizePaystackRef(raw: unknown): string {
    const clean = typeof raw === 'string' ? raw.trim() : '';
    return PAYSTACK_REF_RE.test(clean) ? clean : '';
  }

  function computePaystackOrderFinancials(input: {
    purpose: 'order' | 'plan';
    amountNaira: number;
    productPrice?: number;
    deliveryFee?: number;
    paymentType?: string;
  }) {
    const round2 = (n: number) => Math.max(0, Math.round(n * 100) / 100);
    if (input.purpose === 'plan') {
      const grossAmount = round2(Number(input.amountNaira) || 0);
      return {
        productPrice: grossAmount,
        deliveryFee: 0,
        commission3Percent: 0,
        netVendorEarning: 0,
        grossAmount,
      };
    }

    const deliveryFee = round2(Number(input.deliveryFee) || 0);
    const rawProduct = Number(input.productPrice);
    const productPrice =
      Number.isFinite(rawProduct) && rawProduct > 0
        ? round2(rawProduct)
        : round2(Math.max(0, (Number(input.amountNaira) || 0) - deliveryFee) / 1.03);
    const isSafePay = (input.paymentType || 'safe_pay').toLowerCase() === 'safe_pay';
    const commission3Percent = isSafePay ? round2(productPrice * 0.03) : 0;
    const grossAmount = round2(productPrice + deliveryFee + commission3Percent);
    const netVendorEarning = round2(Math.max(0, productPrice - commission3Percent));
    return { productPrice, deliveryFee, commission3Percent, netVendorEarning, grossAmount };
  }

  function verifyPaystackWebhookSignature(
    rawBody: Buffer | undefined,
    signatureHeader: string | string[] | undefined,
    secretKey: string
  ): boolean {
    if (!rawBody || !secretKey) return false;
    const providedHex = Array.isArray(signatureHeader)
      ? (signatureHeader[0] || '').trim()
      : String(signatureHeader || '').trim();
    if (!providedHex || !/^[a-fA-F0-9]{128}$/.test(providedHex)) return false;
    const computedHex = crypto
      .createHmac('sha512', secretKey)
      .update(rawBody)
      .digest('hex');
    const a = Buffer.from(providedHex.toLowerCase(), 'hex');
    const b = Buffer.from(computedHex.toLowerCase(), 'hex');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  }

  function extractPaystackMeta(
    rawData: Record<string, unknown>
  ): PaystackMetaPayload {
    const rawMeta =
      rawData.metadata && typeof rawData.metadata === 'object'
        ? (rawData.metadata as Record<string, unknown>)
        : {};
    const rawPurpose = String(rawMeta.purpose || '').toLowerCase();
    const purpose: 'order' | 'plan' = rawPurpose === 'plan' || rawMeta.planId ? 'plan' : 'order';
    const paidNaira = Math.max(0, Math.round((Number(rawData.amount) || 0)) / 100);
    const fin = computePaystackOrderFinancials({
      purpose,
      amountNaira: Number(rawMeta.grossAmount) || paidNaira,
      productPrice: Number(rawMeta.productPrice) || undefined,
      deliveryFee: Number(rawMeta.deliveryFee) || 0,
      paymentType: String(rawMeta.paymentType || (purpose === 'order' ? 'safe_pay' : 'plan')),
    });
    const custObj =
      rawData.customer && typeof rawData.customer === 'object'
        ? (rawData.customer as Record<string, unknown>)
        : {};
    const customerName = String(
      rawMeta.customer || custObj.email || 'Customer'
    )
      .trim()
      .slice(0, 140);

    return {
      purpose,
      orderId: String(rawMeta.orderId || rawMeta.orderCode || '').trim().slice(0, 120),
      orderCode: String(rawMeta.orderCode || rawMeta.orderId || '').trim().slice(0, 120),
      planId: String(rawMeta.planId || '').trim().slice(0, 80),
      planName: String(rawMeta.planName || rawMeta.planId || '').trim().slice(0, 120),
      vendorId: String(rawMeta.vendorId || '').trim().slice(0, 120),
      customer: customerName,
      productPrice: fin.productPrice,
      deliveryFee: fin.deliveryFee,
      commission3Percent: fin.commission3Percent,
      netVendorEarning: fin.netVendorEarning,
      grossAmount: paidNaira > 0 ? paidNaira : fin.grossAmount,
      paymentType: String(rawMeta.paymentType || (purpose === 'order' ? 'safe_pay' : 'plan')).slice(0, 40),
    };
  }

  async function finalizeVerifiedPaystackTransaction(
    txData: Record<string, unknown>,
    source: 'verify_api' | 'webhook'
  ): Promise<{
    alreadyProcessed: boolean;
    purpose: 'order' | 'plan';
    reference: string;
    orderId: string;
    orderCode: string;
    planId: string;
    amountNaira: number;
    ledger: Record<string, unknown>;
    ledgerSynced: boolean;
    ledgerWarning?: string;
  }> {
    const reference = sanitizePaystackRef(txData.reference);
    if (!reference) {
      throw new Error('Verified Paystack transaction is missing a valid reference.');
    }

    const existingPromise = paystackInFlightLocks.get(reference.toLowerCase());
    if (existingPromise) {
      return (await existingPromise) as Awaited<ReturnType<typeof finalizeVerifiedPaystackTransaction>>;
    }

    const work = (async () => {
      const status = String(txData.status || '').toLowerCase();
      if (status !== 'success') {
        throw new Error(`Transaction ${reference} is not successful (status: ${status || 'unknown'}).`);
      }

      const currency = String(txData.currency || 'NGN').toUpperCase();
      if (currency !== 'NGN') {
        throw new Error(`Unexpected currency ${currency}; expected NGN.`);
      }

      const meta = extractPaystackMeta(txData);
      const paidNaira = Math.max(0, Math.round(Number(txData.amount) || 0) / 100);
      if (meta.grossAmount > 0 && Math.abs(paidNaira - meta.grossAmount) > 1) {
        throw new Error(
          `Paid amount (₦${paidNaira}) does not match expected amount (₦${meta.grossAmount}).`
        );
      }

      const nowIso = new Date().toISOString();
      const nowMs = Date.now();
      const ledgerId = `tx_psk_${reference.toLowerCase().replace(/[^a-z0-9_-]/g, '_')}`;
      const paymentStatus = meta.purpose === 'order' ? 'held_escrow' : 'paid';
      const payoutStatus = meta.purpose === 'order' ? 'pending' : 'not_applicable';

      const ledgerRow: Record<string, unknown> = {
        id: ledgerId,
        order_id: meta.orderCode || meta.orderId || (meta.purpose === 'plan' ? `PLAN-${reference}` : reference),
        paystack_reference: reference,
        customer: meta.customer,
        vendor_id: meta.vendorId,
        gross_amount: paidNaira,
        delivery_fee: meta.deliveryFee,
        commission_3_percent: meta.commission3Percent,
        net_vendor_earning: meta.netVendorEarning,
        payment_status: paymentStatus,
        payout_status: payoutStatus,
        refund_status: 'none',
        created_at: nowIso,
        updated_at: nowIso,
        payload: {
          id: ledgerId,
          orderId: meta.orderCode || meta.orderId || (meta.purpose === 'plan' ? `PLAN-${reference}` : reference),
          paystackReference: reference,
          customer: meta.customer,
          vendorId: meta.vendorId,
          grossAmount: paidNaira,
          deliveryFee: meta.deliveryFee,
          commission3Percent: meta.commission3Percent,
          netVendorEarning: meta.netVendorEarning,
          paymentStatus,
          payoutStatus,
          refundStatus: 'none',
          purpose: meta.purpose,
          planId: meta.planId || undefined,
          verifiedSource: source,
          verifiedAt: nowIso,
          paystackStatus: status,
          channel: String(txData.channel || ''),
        },
      };

      const sb = getServerSupabase();
      let ledgerSynced = false;
      let ledgerWarning: string | undefined;
      let alreadyProcessed = false;

      if (!sb) {
        ledgerWarning =
          'Supabase env vars (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY or VITE_SUPABASE_ANON_KEY) not set on server. Verify ledger sync in client.';
      } else {
        // Idempotency check: same paystack_reference cannot create duplicate ledger/order/plan records
        const { data: existingTx } = await sb
          .from('transactions')
          .select('id, payment_status, payload')
          .ilike('paystack_reference', reference)
          .limit(1);

        if (
          Array.isArray(existingTx) &&
          existingTx.length > 0 &&
          (existingTx[0].payment_status === 'paid' || existingTx[0].payment_status === 'held_escrow')
        ) {
          alreadyProcessed = true;
          ledgerSynced = true;
        } else {
          // If a pending placeholder row exists for this reference, update it; otherwise upsert by ledgerId
          const targetId =
            Array.isArray(existingTx) && existingTx.length > 0 && existingTx[0].id
              ? String(existingTx[0].id)
              : ledgerId;

          const { error: txErr } = await sb
            .from('transactions')
            .upsert({ ...ledgerRow, id: targetId }, { onConflict: 'id' });

          if (txErr) {
            if (String(txErr.code || '') === '23505') {
              alreadyProcessed = true;
              ledgerSynced = true;
            } else {
              ledgerWarning = `Supabase transactions write error: ${txErr.message}`;
              console.error('[Paystack Ledger Write Error]', txErr);
            }
          } else {
            ledgerSynced = true;
          }

          // Update order status in Supabase deliveries/orders ONLY after server verification
          if (meta.purpose === 'order' && meta.orderId) {
            const orderPatch = {
              status: 'confirmed',
              escrow_status: 'held',
              paid_at_ms: nowMs,
              updated_at: nowIso,
            };
            await Promise.allSettled([
              sb.from('deliveries').update(orderPatch).eq('id', meta.orderId),
              sb.from('orders').update(orderPatch).eq('id', meta.orderId),
            ]);
          }

          // Insert idempotent plan_payments row + activate vendor plan ONLY after server verification
          if (meta.purpose === 'plan' && meta.planId && meta.vendorId) {
            const payId = `pay_psk_${reference.toLowerCase().replace(/[^a-z0-9_-]/g, '_')}`;
            const { data: existingPlanPay } = await sb
              .from('plan_payments')
              .select('id, status')
              .ilike('paystack_reference', reference)
              .limit(1);

            if (!Array.isArray(existingPlanPay) || existingPlanPay.length === 0) {
              const planPaymentRow = {
                id: payId,
                vendor_id: meta.vendorId,
                vendor_name: meta.customer,
                plan_id: meta.planId,
                plan_name: meta.planName || meta.planId,
                amount: paidNaira,
                method: 'paystack',
                sender_name: meta.customer,
                reference,
                paystack_reference: reference,
                proof_image: '',
                status: 'approved',
                duration_hours: 720,
                product_limit: 20,
                reviewed_by: `paystack_${source}`,
                owner_id: meta.vendorId,
                payload: {
                  id: payId,
                  vendorId: meta.vendorId,
                  vendorName: meta.customer,
                  planId: meta.planId,
                  planName: meta.planName || meta.planId,
                  amount: paidNaira,
                  method: 'paystack',
                  senderName: meta.customer,
                  reference,
                  paystackReference: reference,
                  status: 'approved',
                  verifiedSource: source,
                  ownerId: meta.vendorId,
                  createdAt: nowMs,
                },
                created_at: nowIso,
                updated_at: nowIso,
              };
              const { error: ppErr } = await sb
                .from('plan_payments')
                .upsert(planPaymentRow, { onConflict: 'id' });
              if (ppErr && String(ppErr.code || '') !== '23505') {
                console.error('[Paystack Plan Payment Write Error]', ppErr);
              }
            }
          }
          // Emit server-side notifications when Paystack webhook/verify completes payment
          if (meta.purpose === 'order' && meta.orderId) {
            void createServerNotification({
              type: 'safepay_paid_escrow',
              title: `PAID - IN ESCROW (${meta.orderCode || meta.orderId})`,
              message: `Safe Pay payment of ₦${Math.round(paidNaira).toLocaleString('en-NG')} verified via Paystack for order ${meta.orderCode || meta.orderId}.`,
              relatedId: meta.orderCode || meta.orderId,
              targetRole: 'vendor',
              targetUserId: meta.vendorId,
              vendorId: meta.vendorId,
              linkUrl: '/vendor/dashboard?tab=orders',
              dedupeKey: `psk_order_paid_${reference}`,
              sendPush: true,
              createdBy: `paystack_${source}`,
            }).catch(() => {});
          }
          if (meta.purpose === 'plan' && meta.planId && meta.vendorId) {
            void createServerNotification({
              type: 'plan_payment_approved',
              title: `${meta.planName || meta.planId} Activated`,
              message: `Your Paystack payment of ₦${Math.round(paidNaira).toLocaleString('en-NG')} was verified and your plan is active.`,
              relatedId: reference,
              targetRole: 'vendor',
              targetUserId: meta.vendorId,
              vendorId: meta.vendorId,
              linkUrl: '/vendor/dashboard',
              dedupeKey: `psk_plan_paid_${reference}`,
              sendPush: true,
              createdBy: `paystack_${source}`,
            }).catch(() => {});
          }
        }
      }

      return {
        alreadyProcessed,
        purpose: meta.purpose,
        reference,
        orderId: meta.orderId,
        orderCode: meta.orderCode,
        planId: meta.planId,
        amountNaira: paidNaira,
        ledger: ledgerRow,
        ledgerSynced,
        ...(ledgerWarning ? { ledgerWarning } : {}),
      };
    })();

    paystackInFlightLocks.set(reference.toLowerCase(), work as unknown as Promise<Record<string, unknown>>);
    try {
      return await work;
    } finally {
      paystackInFlightLocks.delete(reference.toLowerCase());
    }
  }

  app.get('/api/paystack/config', (_req: Request, res: Response) => {
    const secretKey = getPaystackSecretKey();
    const publicKey = getPaystackPublicKey();
    const mode = getPaystackMode(publicKey, secretKey);
    res.json({
      ok: true,
      configured: Boolean(secretKey && publicKey),
      publicKey,
      mode,
    });
  });

  app.post('/api/paystack/initialize', async (req: Request, res: Response) => {
    try {
      const secretKey = getPaystackSecretKey();
      const publicKey = getPaystackPublicKey();
      if (!secretKey) {
        res.status(503).json({
          ok: false,
          error:
            'PAYSTACK_SECRET_KEY is not configured on the server yet. Add your Paystack test secret key in environment variables.',
        });
        return;
      }

      const body = (req.body || {}) as Record<string, unknown>;
      const purpose: 'order' | 'plan' =
        String(body.purpose || '').toLowerCase() === 'plan' ? 'plan' : 'order';
      const email = String(body.email || '').trim().toLowerCase();
      if (!email || !EMAIL_RE.test(email)) {
        res.status(400).json({ ok: false, error: 'A valid customer email is required.' });
        return;
      }

      const fin = computePaystackOrderFinancials({
        purpose,
        amountNaira: Number(body.amountNaira) || 0,
        productPrice: Number(body.productPrice) || undefined,
        deliveryFee: Number(body.deliveryFee) || 0,
        paymentType: String(body.paymentType || (purpose === 'order' ? 'safe_pay' : 'plan')),
      });

      if (!Number.isFinite(fin.grossAmount) || fin.grossAmount <= 0) {
        res.status(400).json({ ok: false, error: 'Payment amount must be greater than ₦0.' });
        return;
      }

      const amountKobo = Math.round(fin.grossAmount * 100);
      if (amountKobo < 10000) {
        res.status(400).json({
          ok: false,
          error: 'Paystack minimum transaction amount is ₦100.',
        });
        return;
      }

      const suppliedRef = sanitizePaystackRef(body.reference);
      const generatedRef = `EO_${purpose === 'plan' ? 'PLAN' : 'ORD'}_${Date.now().toString(36).toUpperCase()}_${crypto
        .randomBytes(4)
        .toString('hex')
        .toUpperCase()}`;
      const reference = suppliedRef || generatedRef;

      const orderId = String(body.orderId || '').trim().slice(0, 120);
      const orderCode = String(body.orderCode || orderId || '').trim().slice(0, 120);
      const planId = String(body.planId || '').trim().slice(0, 80);
      const planName = String(body.planName || planId || '').trim().slice(0, 120);
      const vendorId = String(body.vendorId || '').trim().slice(0, 120);
      const customer = String(body.customer || email).trim().slice(0, 140);

      // Idempotency: block re-initializing an already PAID reference
      const sb = getServerSupabase();
      if (sb && suppliedRef) {
        const { data: existingRefRows } = await sb
          .from('transactions')
          .select('id, payment_status')
          .ilike('paystack_reference', suppliedRef)
          .limit(1);
        if (
          Array.isArray(existingRefRows) &&
          existingRefRows.length > 0 &&
          (existingRefRows[0].payment_status === 'paid' ||
            existingRefRows[0].payment_status === 'held_escrow')
        ) {
          res.status(409).json({
            ok: false,
            error: `Duplicate paystack_reference "${suppliedRef}" is already paid.`,
          });
          return;
        }
      }

      const metadata = {
        purpose,
        orderId,
        orderCode,
        planId,
        planName,
        vendorId,
        customer,
        productPrice: fin.productPrice,
        deliveryFee: fin.deliveryFee,
        commission3Percent: fin.commission3Percent,
        netVendorEarning: fin.netVendorEarning,
        grossAmount: fin.grossAmount,
        paymentType: String(body.paymentType || (purpose === 'order' ? 'safe_pay' : 'plan')).slice(0, 40),
      };

      const paystackResp = await fetch('https://api.paystack.co/transaction/initialize', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${secretKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email,
          amount: amountKobo,
          currency: 'NGN',
          reference,
          metadata,
        }),
      });

      const paystackJson = (await paystackResp.json()) as {
        status?: boolean;
        message?: string;
        data?: {
          authorization_url?: string;
          access_code?: string;
          reference?: string;
        };
      };

      if (!paystackResp.ok || !paystackJson.status || !paystackJson.data?.reference) {
        res.status(paystackResp.status >= 400 ? paystackResp.status : 502).json({
          ok: false,
          error: paystackJson.message || 'Paystack failed to initialize transaction.',
        });
        return;
      }

      // Record pending ledger placeholder (UNPAID — never marked paid here!)
      if (sb) {
        const pendingId = `tx_psk_${reference.toLowerCase().replace(/[^a-z0-9_-]/g, '_')}`;
        const nowIso = new Date().toISOString();
        await sb
          .from('transactions')
          .upsert(
            {
              id: pendingId,
              order_id: orderCode || orderId || (purpose === 'plan' ? `PLAN-${reference}` : reference),
              paystack_reference: reference,
              customer,
              vendor_id: vendorId,
              gross_amount: fin.grossAmount,
              delivery_fee: fin.deliveryFee,
              commission_3_percent: fin.commission3Percent,
              net_vendor_earning: fin.netVendorEarning,
              payment_status: 'pending',
              payout_status: purpose === 'order' ? 'pending' : 'not_applicable',
              refund_status: 'none',
              created_at: nowIso,
              updated_at: nowIso,
              payload: { ...metadata, paystackReference: reference, paymentStatus: 'pending' },
            },
            { onConflict: 'id' }
          )
          .then(({ error }) => {
            if (error && String(error.code || '') !== '23505') {
              console.warn('[Paystack Pending Ledger Warn]', error.message);
            }
          });
      }

      res.status(200).json({
        ok: true,
        authorization_url: paystackJson.data.authorization_url,
        access_code: paystackJson.data.access_code,
        reference: paystackJson.data.reference,
        publicKey,
        mode: getPaystackMode(publicKey, secretKey),
        amountKobo,
        expectedGrossNaira: fin.grossAmount,
      });
    } catch (err) {
      console.error('[POST /api/paystack/initialize Error]', err);
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to initialize Paystack checkout.',
      });
    }
  });

  app.get('/api/paystack/verify/:reference', async (req: Request, res: Response) => {
    try {
      const secretKey = getPaystackSecretKey();
      if (!secretKey) {
        res.status(503).json({
          ok: false,
          verified: false,
          error:
            'PAYSTACK_SECRET_KEY is not configured on the server yet. Cannot verify payment.',
        });
        return;
      }

      const reference = sanitizePaystackRef(req.params.reference);
      if (!reference) {
        res.status(400).json({
          ok: false,
          verified: false,
          error: 'Invalid Paystack transaction reference.',
        });
        return;
      }

      const paystackResp = await fetch(
        `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${secretKey}`,
          },
        }
      );

      const paystackJson = (await paystackResp.json()) as {
        status?: boolean;
        message?: string;
        data?: Record<string, unknown>;
      };

      if (!paystackResp.ok || !paystackJson.status || !paystackJson.data) {
        res.status(paystackResp.status >= 400 ? paystackResp.status : 400).json({
          ok: false,
          verified: false,
          status: 'failed',
          reference,
          error: paystackJson.message || 'Paystack could not verify this transaction reference.',
        });
        return;
      }

      const txStatus = String(paystackJson.data.status || '').toLowerCase();
      if (txStatus !== 'success') {
        // Keep order/plan UNPAID on failed/abandoned/pending payment
        const sb = getServerSupabase();
        if (sb && (txStatus === 'failed' || txStatus === 'abandoned' || txStatus === 'reversed')) {
          await sb
            .from('transactions')
            .update({
              payment_status: 'failed',
              updated_at: new Date().toISOString(),
            })
            .ilike('paystack_reference', reference)
            .eq('payment_status', 'pending');
        }
        res.status(200).json({
          ok: false,
          verified: false,
          status: txStatus || 'unpaid',
          reference,
          message:
            txStatus === 'abandoned'
              ? 'Payment was cancelled before completion. Your order remains UNPAID.'
              : `Payment was not completed (status: ${txStatus || 'unpaid'}). Your order remains UNPAID.`,
        });
        return;
      }

      const result = await finalizeVerifiedPaystackTransaction(paystackJson.data, 'verify_api');
      res.status(200).json({
        ok: true,
        verified: true,
        status: 'success',
        ...result,
      });
    } catch (err) {
      console.error('[GET /api/paystack/verify Error]', err);
      res.status(500).json({
        ok: false,
        verified: false,
        error: err instanceof Error ? err.message : 'Unable to verify Paystack transaction.',
      });
    }
  });

  app.post('/api/paystack/webhook', async (req: Request, res: Response) => {
    try {
      const secretKey = getPaystackSecretKey();
      if (!secretKey) {
        res.status(503).json({ ok: false, error: 'PAYSTACK_SECRET_KEY not configured.' });
        return;
      }

      const rawBody = (req as Request & { rawBody?: Buffer }).rawBody;
      const signature = req.headers['x-paystack-signature'];
      if (!verifyPaystackWebhookSignature(rawBody, signature, secretKey)) {
        res.status(401).json({ ok: false, error: 'Invalid Paystack webhook signature.' });
        return;
      }

      const event = (req.body || {}) as {
        event?: string;
        data?: Record<string, unknown>;
      };
      const eventName = String(event.event || '').toLowerCase();

      if (eventName === 'charge.success' && event.data) {
        try {
          await finalizeVerifiedPaystackTransaction(event.data, 'webhook');
        } catch (err) {
          console.error('[Paystack Webhook Finalize Error]', err);
        }
      } else if (
        (eventName === 'charge.failed' || eventName === 'charge.abandoned') &&
        event.data?.reference
      ) {
        const ref = sanitizePaystackRef(event.data.reference);
        const sb = getServerSupabase();
        if (sb && ref) {
          await sb
            .from('transactions')
            .update({
              payment_status: 'failed',
              updated_at: new Date().toISOString(),
            })
            .ilike('paystack_reference', ref)
            .eq('payment_status', 'pending');
        }
      }

      res.status(200).json({ received: true, event: eventName });
    } catch (err) {
      console.error('[POST /api/paystack/webhook Error]', err);
      res.status(500).json({ ok: false, error: 'Webhook processing error.' });
    }
  });

  // =========================================================================
  // ANTI-FAKE SAFE PAY & DIRECT PAY RECEIPT VERIFICATION
  // =========================================================================
  const RECEIPT_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const INVALID_RECEIPT_API_MSG =
    'INVALID RECEIPT - This code was not found in the EGO OLE system. Do not release goods.';

  function generateServerVerificationCode(): string {
    const bytes = crypto.randomBytes(8);
    let out = '';
    for (let i = 0; i < 8; i++) {
      out += RECEIPT_CODE_ALPHABET[bytes[i] % RECEIPT_CODE_ALPHABET.length];
    }
    return `${out.slice(0, 4)}-${out.slice(4, 8)}`;
  }

  const LAGOS_MONTH_SHORT_SERVER = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];

  function formatLagosDateTimeServer(ms?: number | null): string {
    const safeMs =
      typeof ms === 'number' && Number.isFinite(ms) && ms > 0 ? ms : Date.now();
    try {
      const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: 'Africa/Lagos',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      }).formatToParts(new Date(safeMs));

      const map: Record<string, string> = {};
      for (const p of parts) {
        if (p.type !== 'literal') map[p.type] = p.value;
      }
      if (map.day && map.month && map.year && map.hour && map.minute && map.dayPeriod) {
        return `${map.day} ${map.month} ${map.year}, ${map.hour}:${map.minute} ${map.dayPeriod.toUpperCase()}`;
      }
    } catch {
      // Fallback to deterministic UTC+1 formatting
    }
    const wat = new Date(safeMs + 60 * 60 * 1000);
    const h24 = wat.getUTCHours();
    const h12 = h24 % 12 || 12;
    const min = String(wat.getUTCMinutes()).padStart(2, '0');
    const ampm = h24 >= 12 ? 'PM' : 'AM';
    return `${wat.getUTCDate()} ${LAGOS_MONTH_SHORT_SERVER[wat.getUTCMonth()]} ${wat.getUTCFullYear()}, ${h12}:${min} ${ampm}`;
  }

  function maskReceiptPhoneLast4(phone: string): { masked: string; last4: string } {
    const digits = (phone || '').replace(/\D/g, '');
    if (!digits) return { masked: '—', last4: '' };
    const last4 = digits.slice(-4);
    return { masked: `**** ${last4}`, last4 };
  }

  function computeReceiptHashServer(receiptImageUrl: string): string {
    const parsed = parseDataUrl(receiptImageUrl);
    if (parsed) {
      return crypto.createHash('sha256').update(Buffer.from(parsed.data, 'base64')).digest('hex');
    }
    return crypto.createHash('sha256').update(receiptImageUrl.trim()).digest('hex');
  }

  function isValidReceiptMediaUrlServer(val: string): boolean {
    const trimmed = val.trim();
    if (!trimmed) return true;
    if (trimmed.length > 6_000_000) return false;
    if (/^https:\/\/[^\s]+$/i.test(trimmed)) return true;
    if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=\s]+$/i.test(trimmed)) {
      return true;
    }
    return false;
  }

  async function upsertOrderTableResilientServer(
    sb: SupabaseClient,
    table: 'orders' | 'deliveries' | 'transactions',
    rawRow: Record<string, unknown>
  ): Promise<{ ok: boolean; error?: string }> {
    const current: Record<string, unknown> = { ...rawRow };
    for (let i = 0; i < 20; i++) {
      const { error } = await sb.from(table).upsert(current, { onConflict: 'id' });
      if (!error) return { ok: true };
      const msg = error.message || '';
      const badCol = extractUnknownColFromPgErr(msg);
      if (badCol && Object.prototype.hasOwnProperty.call(current, badCol)) {
        delete current[badCol];
        continue;
      }
      return { ok: false, error: msg };
    }
    return { ok: false, error: `Column mismatch on ${table}` };
  }

  async function updateOrderFieldsResilientServer(
    sb: SupabaseClient,
    table: 'orders' | 'deliveries',
    rowId: string,
    columnPatch: Record<string, unknown>
  ): Promise<{ ok: boolean; error?: string }> {
    const patch = { ...columnPatch };
    for (let i = 0; i < 15; i++) {
      const { error } = await sb.from(table).update(patch).eq('id', rowId);
      if (!error) return { ok: true };
      const msg = error.message || '';
      const badCol = extractUnknownColFromPgErr(msg);
      if (badCol && badCol !== 'payload' && Object.prototype.hasOwnProperty.call(patch, badCol)) {
        delete patch[badCol];
        continue;
      }
      return { ok: false, error: msg };
    }
    return { ok: false, error: `Update failed on ${table}` };
  }

  async function findOrderRowServer(
    sb: SupabaseClient,
    orderIdInput: string,
    orderCodeInput?: string
  ): Promise<{ row: Record<string, unknown>; table: 'orders' | 'deliveries' } | null> {
    const cleanId = (orderIdInput || '').trim();
    const cleanCode = (orderCodeInput || orderIdInput || '').trim();
    for (const table of ['orders', 'deliveries'] as const) {
      if (cleanCode) {
        const byPayloadCode = await sb
          .from(table)
          .select('*')
          .filter('payload->>orderCode', 'eq', cleanCode)
          .limit(1);
        if (Array.isArray(byPayloadCode.data) && byPayloadCode.data[0]) {
          return { row: byPayloadCode.data[0] as Record<string, unknown>, table };
        }
        const byColCode = await sb
          .from(table)
          .select('*')
          .eq('order_code', cleanCode)
          .limit(1);
        if (Array.isArray(byColCode.data) && byColCode.data[0]) {
          return { row: byColCode.data[0] as Record<string, unknown>, table };
        }
      }
      if (cleanId) {
        const byId = await sb.from(table).select('*').eq('id', cleanId).limit(1);
        if (Array.isArray(byId.data) && byId.data[0]) {
          return { row: byId.data[0] as Record<string, unknown>, table };
        }
      }
    }
    return null;
  }

  function resolveReceiptLiveViewServer(foundRow: Record<string, unknown>) {
    const payload =
      foundRow.payload && typeof foundRow.payload === 'object'
        ? (foundRow.payload as Record<string, unknown>)
        : {};
    const merged: Record<string, unknown> = { ...payload, ...foundRow };
    const paymentType = String(merged.paymentType ?? merged.payment_type ?? 'safe_pay');
    const escrowStatus = String(merged.escrowStatus ?? merged.escrow_status ?? 'not_applicable');
    const status = String(merged.status ?? 'pending');
    const deliveryStatus = String(merged.deliveryStatus ?? merged.delivery_status ?? 'preparing');
    const directPayStatus = String(merged.directPayStatus ?? merged.direct_pay_status ?? '');
    const paidAtMs = Number(merged.paidAtMs ?? merged.paid_at_ms ?? 0) || 0;
    const isDirectPay = paymentType === 'direct';
    const isCancelled = status === 'cancelled';
    const isDisputed = deliveryStatus === 'disputed' || escrowStatus === 'on_hold_dispute';
    const isReleased =
      escrowStatus === 'released' || deliveryStatus === 'confirmed_by_buyer' || status === 'completed';
    const isDirectConfirmed =
      isDirectPay &&
      (Boolean(merged.paymentConfirmedByVendor ?? merged.payment_confirmed_by_vendor) ||
        directPayStatus === 'paid');
    const isSafePayPaid =
      !isDirectPay &&
      (escrowStatus === 'held' ||
        escrowStatus === 'released' ||
        escrowStatus === 'on_hold_dispute' ||
        paidAtMs > 0);
    const isPaid = isDirectPay ? isDirectConfirmed : isSafePayPaid;

    let statusLabel = 'AWAITING CONFIRMATION';
    let badgeBg = '#EAB308';
    let badgeText = '#0A0A0A';
    const receiptNotice = isDirectPay
      ? 'PAID DIRECT TO VENDOR - EGO OLE DOES NOT HOLD THIS MONEY'
      : 'PAID THROUGH EGO OLE SAFEPAY';

    if (isCancelled) {
      statusLabel = 'CANCELLED / REFUNDED';
      badgeBg = '#374151';
      badgeText = '#FFFFFF';
    } else if (isDirectPay) {
      const isDirectDelivered =
        deliveryStatus === 'delivered' || deliveryStatus === 'confirmed_by_buyer' || status === 'completed';
      statusLabel = isDirectDelivered
        ? 'DELIVERED (DIRECT PAY)'
        : isDirectConfirmed
          ? 'PAID DIRECT TO VENDOR'
          : 'AWAITING VENDOR CONFIRMATION';
      badgeBg = isDirectConfirmed || isDirectDelivered ? '#0F766E' : '#1D4ED8';
      badgeText = '#FFFFFF';
    } else if (isDisputed) {
      statusLabel = 'DISPUTED - FUNDS ON HOLD';
      badgeBg = '#DC2626';
      badgeText = '#FFFFFF';
    } else if (isReleased) {
      statusLabel = 'PAID - HELD BY EGO OLE (RELEASED)';
      badgeBg = '#16A34A';
      badgeText = '#FFFFFF';
    } else if (deliveryStatus === 'delivered' && isSafePayPaid) {
      statusLabel = 'PAID - HELD BY EGO OLE (DELIVERED)';
      badgeBg = '#16A34A';
      badgeText = '#FFFFFF';
    } else if (isSafePayPaid) {
      statusLabel = 'PAID - HELD BY EGO OLE';
      badgeBg = '#16A34A';
      badgeText = '#FFFFFF';
    }

    const storedCode = String(
      payload.verificationCode ||
        payload.verification_code ||
        merged.verificationCode ||
        merged.verification_code ||
        ''
    )
      .trim()
      .toUpperCase();

    const buyerAccountPhone = String(merged.buyerAccountPhone ?? merged.buyer_account_phone ?? '').trim();
    const buyerPhoneRaw = buyerAccountPhone || String(merged.buyerPhone ?? merged.buyer_phone ?? '').trim();
    const { masked: buyerPhoneMasked, last4: buyerPhoneLast4 } = maskReceiptPhoneLast4(buyerPhoneRaw);

    const town = String(merged.vendorTown ?? merged.vendor_town ?? merged.buyerTown ?? '').trim();
    const st = String(merged.vendorState ?? merged.vendor_state ?? merged.buyerState ?? '').trim();
    const market = [town, st ? `${st} State` : ''].filter(Boolean).join(', ') || 'South East Nigeria';
    const ts = paidAtMs || Number(merged.snapshotTimestamp ?? merged.snapshot_timestamp ?? 0) || Date.now();

    return {
      merged,
      storedCode,
      isDirectPay,
      isPaid,
      status,
      escrowStatus,
      deliveryStatus,
      directPayStatus,
      paidAtMs: paidAtMs || undefined,
      statusLabel,
      receiptNotice,
      badgeBg,
      badgeText,
      buyerPhoneMasked,
      buyerPhoneLast4,
      market,
      lagosDate: formatLagosDateTimeServer(ts),
    };
  }

  async function updateOrderReceiptResilientServer(
    sb: SupabaseClient,
    table: 'orders' | 'deliveries',
    orderId: string,
    orderCode: string,
    receiptImageUrl: string | undefined
  ): Promise<{ ok: boolean; error?: string }> {
    let existingRow: Record<string, unknown> | null = null;
    if (orderId) {
      const { data } = await sb.from(table).select('*').eq('id', orderId).limit(1);
      if (Array.isArray(data) && data[0]) existingRow = data[0] as Record<string, unknown>;
    }
    if (!existingRow && orderCode) {
      const { data } = await sb
        .from(table)
        .select('*')
        .filter('payload->>orderCode', 'eq', orderCode)
        .limit(1);
      if (Array.isArray(data) && data[0]) existingRow = data[0] as Record<string, unknown>;
    }
    if (!existingRow) return { ok: false, error: 'Order not found' };

    const rowId = String(existingRow.id || orderId);
    const prevPayload =
      existingRow.payload && typeof existingRow.payload === 'object' && !Array.isArray(existingRow.payload)
        ? (existingRow.payload as Record<string, unknown>)
        : {};
    const nextPayload: Record<string, unknown> = {
      ...prevPayload,
      directPayStatus: 'receipt_uploaded',
      ...(receiptImageUrl ? { receiptImageUrl } : {}),
    };
    const patch: Record<string, unknown> = {
      payload: nextPayload,
      direct_pay_status: 'receipt_uploaded',
      ...(receiptImageUrl
        ? { receipt_image_url: receiptImageUrl, receipt_url: receiptImageUrl }
        : {}),
    };

    return updateOrderFieldsResilientServer(sb, table, rowId, patch);
  }

  app.post('/api/receipts/save-order', async (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'application/json');
    try {
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      const raw =
        body.order && typeof body.order === 'object'
          ? (body.order as Record<string, unknown>)
          : body;

      const stallId = String(raw.stallId || '').trim().slice(0, 120);
      const buyerPhone = String(raw.buyerPhone || '').replace(/[^\d+]/g, '').slice(0, 20);
      const buyerAccountPhone = String(raw.buyerAccountPhone || '').replace(/[^\d+]/g, '').slice(0, 20);
      const itemName = String(raw.itemName || '').trim().slice(0, 180);
      const orderCode = String(raw.orderCode || '').trim().slice(0, 64);
      const id = String(raw.id || (orderCode ? `ord_${orderCode}` : '')).trim().slice(0, 120);
      const paymentTypeRaw = String(raw.paymentType || 'direct').trim();
      const paymentType =
        paymentTypeRaw === 'safe_pay' || paymentTypeRaw === 'pay_on_delivery' ? paymentTypeRaw : 'direct';

      const quantity = Math.max(1, Math.min(9999, Math.round(Number(raw.quantity) || 1)));
      const unitPrice = Math.max(1, Math.round(Number(raw.unitPrice) || 0));
      const deliveryFee = Math.max(0, Math.round(Number(raw.deliveryFee) || 0));
      const productPrice = unitPrice * quantity;
      const safePayFee = paymentType === 'safe_pay' ? Math.round(productPrice * 0.03) : 0;
      const totalAmount = productPrice + deliveryFee + safePayFee;

      if (!id || !orderCode || !stallId || buyerPhone.length < 7 || !itemName || totalAmount <= 0) {
        res.status(400).json({ ok: false, persisted: false, error: 'Missing required order fields.' });
        return;
      }

      const receiptImageUrl = typeof raw.receiptImageUrl === 'string' ? raw.receiptImageUrl.trim() : '';
      if (receiptImageUrl && !isValidReceiptMediaUrlServer(receiptImageUrl)) {
        res.status(400).json({ ok: false, persisted: false, error: 'Invalid receipt image format.' });
        return;
      }

      const sb = getServerSupabase();
      if (!sb) {
        res.status(503).json({ ok: false, persisted: false, error: 'Database unavailable.' });
        return;
      }

      const productImageUrl = typeof raw.productImageUrl === 'string' ? raw.productImageUrl.trim().slice(0, 500) : '';

      const sanitizedOrder: Record<string, unknown> = {
        id,
        orderCode,
        stallId,
        stallName: String(raw.stallName || '').trim().slice(0, 160),
        vendorName: String(raw.vendorName || '').trim().slice(0, 160),
        vendorPhone: String(raw.vendorPhone || '').trim().slice(0, 24),
        vendorOwnerId: String(raw.vendorOwnerId || '').trim().slice(0, 120),
        vendorState: String(raw.vendorState || '').trim().slice(0, 60),
        vendorTown: String(raw.vendorTown || '').trim().slice(0, 80),
        stallItemId: String(raw.stallItemId || '').trim().slice(0, 120),
        itemId: String(raw.itemId || '').trim().slice(0, 120),
        itemName,
        ...(productImageUrl ? { productImageUrl } : {}),
        unit: String(raw.unit || 'unit').trim().slice(0, 60),
        ...(raw.variantLabel ? { variantLabel: String(raw.variantLabel).trim().slice(0, 80) } : {}),
        quantity,
        unitPrice,
        productPrice,
        deliveryType: String(raw.deliveryType || 'pickup').trim().slice(0, 40),
        deliveryFee,
        safePayFee,
        totalAmount,
        paymentType,
        ...(raw.paymentMethod ? { paymentMethod: String(raw.paymentMethod).trim().slice(0, 40) } : {}),
        ...(raw.escrowBankName ? { escrowBankName: String(raw.escrowBankName).trim().slice(0, 120) } : {}),
        buyerName: String(raw.buyerName || 'Market Buyer').trim().slice(0, 120),
        buyerPhone,
        ...(buyerAccountPhone ? { buyerAccountPhone } : {}),
        ...(raw.buyerState ? { buyerState: String(raw.buyerState).trim().slice(0, 60) } : {}),
        ...(raw.buyerTown ? { buyerTown: String(raw.buyerTown).trim().slice(0, 80) } : {}),
        ...(raw.buyerAddress ? { buyerAddress: String(raw.buyerAddress).trim().slice(0, 240) } : {}),
        deliveryNote: String(raw.deliveryNote || '').trim().slice(0, 300),
        buyerOwnerId: String(raw.buyerOwnerId || 'guest').trim().slice(0, 120),
        status: 'pending',
        priceStatus: String(raw.priceStatus || 'confirmed').trim().slice(0, 40),
        ...(raw.deliveryOption ? { deliveryOption: String(raw.deliveryOption).trim().slice(0, 80) } : {}),
        deliveryStatus: 'preparing',
        escrowStatus: 'not_applicable',
        snapshotTimestamp: Number(raw.snapshotTimestamp) || Date.now(),
        ...(receiptImageUrl ? { receiptImageUrl } : {}),
        ...(raw.receiptImageHash ? { receiptImageHash: String(raw.receiptImageHash).trim() } : {}),
        ...(raw.tellerSuspect !== undefined ? { tellerSuspect: Boolean(raw.tellerSuspect) } : {}),
        ...(Array.isArray(raw.tellerFlagReasons) ? { tellerFlagReasons: raw.tellerFlagReasons } : {}),
        ...(raw.tellerOcrData && typeof raw.tellerOcrData === 'object' ? { tellerOcrData: raw.tellerOcrData } : {}),
        ...(paymentType === 'direct' || paymentType === 'safe_pay'
          ? {
              directPayStatus:
                receiptImageUrl || raw.directPayStatus === 'receipt_uploaded'
                  ? 'receipt_uploaded'
                  : 'awaiting_transfer',
            }
          : {}),
      };

      const baseRow: Record<string, unknown> = {
        id,
        stall_id: stallId,
        buyer_id: sanitizedOrder.buyerOwnerId,
        buyer_phone: buyerPhone,
        buyer_account_phone: sanitizedOrder.buyerAccountPhone || null,
        vendor_phone: sanitizedOrder.vendorPhone || '',
        vendor_owner_id: sanitizedOrder.vendorOwnerId || '',
        product_image_url: productImageUrl || null,
        payment_type: paymentType,
        total_amount: totalAmount,
        status: 'pending',
        order_code: orderCode,
        receipt_image_url: receiptImageUrl || null,
        receipt_url: receiptImageUrl || null,
        receipt_image_hash: sanitizedOrder.receiptImageHash || null,
        teller_suspect: Boolean(sanitizedOrder.tellerSuspect),
        teller_flag_reasons: sanitizedOrder.tellerFlagReasons || [],
        teller_ocr_data: sanitizedOrder.tellerOcrData || null,
        direct_pay_status: sanitizedOrder.directPayStatus || null,
        payload: sanitizedOrder,
      };

      const txRow: Record<string, unknown> = {
        id: `txn_${id}`,
        order_id: orderCode,
        customer: sanitizedOrder.buyerName,
        vendor_id: sanitizedOrder.vendorOwnerId || stallId,
        gross_amount: totalAmount,
        delivery_fee: deliveryFee,
        commission_3_percent: safePayFee,
        net_vendor_earning: Math.max(0, totalAmount - safePayFee),
        payment_status: 'pending',
        payout_status: 'pending',
        refund_status: 'none',
        payload: {
          id: `txn_${id}`,
          orderId: orderCode,
          orderRecordId: id,
          paymentType,
          createdAtMs: sanitizedOrder.snapshotTimestamp,
        },
      };

      await upsertOrderTableResilientServer(sb, 'transactions', txRow);
      const ordRes = await upsertOrderTableResilientServer(sb, 'orders', baseRow);
      const delRes = await upsertOrderTableResilientServer(sb, 'deliveries', baseRow);

      let anySaved = ordRes.ok || delRes.ok;
      if (!anySaved) {
        const rpcRes = await sb.rpc('ego_create_guest_order', { p_order: sanitizedOrder });
        if (!rpcRes.error) anySaved = true;
      }

      if (!anySaved) {
        console.error('[POST /api/receipts/save-order failed]', {
          ordErr: ordRes.error,
          delErr: delRes.error,
        });
        res.status(502).json({
          ok: false,
          persisted: false,
          error: 'Order could not be saved. Please tap Retry.',
        });
        return;
      }

      res.status(200).json({ ok: true, persisted: true, order: sanitizedOrder });
    } catch (err) {
      console.error('[POST /api/receipts/save-order Error]', err);
      res.status(500).json({ ok: false, persisted: false, error: 'Order could not be saved. Please tap Retry.' });
    }
  });

  app.post('/api/receipts/attach-receipt', async (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'application/json');
    try {
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      const orderCode = String(body.orderCode || '').trim().slice(0, 64);
      const orderId = String(body.orderId || (orderCode ? `ord_${orderCode}` : '')).trim().slice(0, 120);
      const receiptImageUrl = typeof body.receiptImageUrl === 'string' ? body.receiptImageUrl.trim() : '';

      if (!orderCode && !orderId) {
        res.status(400).json({ ok: false, persisted: false, error: 'Missing Order ID.' });
        return;
      }
      if (receiptImageUrl && !isValidReceiptMediaUrlServer(receiptImageUrl)) {
        res.status(400).json({ ok: false, persisted: false, error: 'Invalid receipt image format.' });
        return;
      }

      const sb = getServerSupabase();
      if (!sb) {
        res.status(503).json({ ok: false, persisted: false, error: 'Database unavailable.' });
        return;
      }

      const ordUpd = await updateOrderReceiptResilientServer(
        sb,
        'orders',
        orderId,
        orderCode,
        receiptImageUrl || undefined
      );
      const delUpd = await updateOrderReceiptResilientServer(
        sb,
        'deliveries',
        orderId,
        orderCode,
        receiptImageUrl || undefined
      );

      let persisted = ordUpd.ok || delUpd.ok;
      if (!persisted) {
        const rpcRes = await sb.rpc('ego_attach_direct_pay_receipt', {
          p_order_id: orderId,
          p_order_code: orderCode,
          p_receipt_url: receiptImageUrl || null,
        });
        if (!rpcRes.error && rpcRes.data && (rpcRes.data as { ok?: boolean }).ok) {
          persisted = true;
        }
      }

      if (!persisted) {
        console.error('[POST /api/receipts/attach-receipt failed]', {
          ordErr: ordUpd.error,
          delErr: delUpd.error,
        });
        res.status(502).json({
          ok: false,
          persisted: false,
          error: 'Order could not be saved. Please tap Retry.',
        });
        return;
      }

      res.status(200).json({ ok: true, persisted: true });
    } catch (err) {
      console.error('[POST /api/receipts/attach-receipt Error]', err);
      res.status(500).json({ ok: false, persisted: false, error: 'Order could not be saved. Please tap Retry.' });
    }
  });

  app.post('/api/receipts/issue-code', async (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'application/json');
    try {
      const orderId = String(req.body?.orderId || '').trim();
      const orderCode = String(req.body?.orderCode || '').trim();
      if (!orderId && !orderCode) {
        res.status(400).json({ ok: false, error: 'Order ID is required.' });
        return;
      }

      const newCode = generateServerVerificationCode();
      const sb = getServerSupabase();
      if (!sb) {
        res.status(200).json({ ok: true, verificationCode: newCode, persisted: false });
        return;
      }

      const found = await findOrderRowServer(sb, orderId, orderCode);
      if (found) {
        const payload =
          found.row.payload && typeof found.row.payload === 'object'
            ? (found.row.payload as Record<string, unknown>)
            : {};
        const existingCode = String(
          payload.verificationCode ||
            payload.verification_code ||
            found.row.verificationCode ||
            found.row.verification_code ||
            ''
        )
          .trim()
          .toUpperCase();
        if (/^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(existingCode)) {
          res.status(200).json({ ok: true, verificationCode: existingCode, alreadyIssued: true });
          return;
        }
        const nextPayload = { ...payload, verificationCode: newCode };
        const rowId = String(found.row.id || orderId);
        for (const table of ['orders', 'deliveries'] as const) {
          await updateOrderFieldsResilientServer(sb, table, rowId, {
            payload: nextPayload,
            verification_code: newCode,
          });
        }
        res.status(200).json({ ok: true, verificationCode: newCode, persisted: true });
        return;
      }

      res.status(200).json({ ok: true, verificationCode: newCode, persisted: false });
    } catch (err) {
      console.error('[POST /api/receipts/issue-code Error]', err);
      res.status(500).json({
        ok: false,
        error: 'Unable to issue verification code right now.',
      });
    }
  });

  app.get('/api/receipts/live', async (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    try {
      const orderIdInput = String(req.query.orderId || '').trim();
      const orderCodeInput = String(req.query.orderCode || '').trim();
      if (!orderIdInput && !orderCodeInput) {
        res.status(400).json({ ok: false, error: 'orderId or orderCode is required.' });
        return;
      }
      const sb = getServerSupabase();
      if (!sb) {
        res.status(503).json({ ok: false, error: 'Database unavailable.' });
        return;
      }
      const found = await findOrderRowServer(sb, orderIdInput, orderCodeInput);
      if (!found) {
        res.status(404).json({ ok: false, error: 'Order not found.' });
        return;
      }
      const view = resolveReceiptLiveViewServer(found.row);
      const m = view.merged;
      res.status(200).json({
        ok: true,
        order: {
          id: String(m.id || orderIdInput),
          orderCode: String(m.orderCode ?? m.order_code ?? orderCodeInput ?? m.id),
          status: view.status,
          escrowStatus: view.escrowStatus,
          deliveryStatus: view.deliveryStatus,
          directPayStatus: view.directPayStatus || undefined,
          paidAtMs: view.paidAtMs,
          snapshotTimestamp: Number(m.snapshotTimestamp ?? m.snapshot_timestamp ?? 0) || undefined,
          paymentReference: String(m.paymentReference ?? m.payment_reference ?? '') || undefined,
          verificationCode: view.storedCode || undefined,
          totalAmount: Number(m.totalAmount ?? m.total_amount ?? 0),
          quantity: Math.max(1, Number(m.quantity ?? 1)),
          itemName: String(m.itemName ?? m.item_name ?? ''),
          productImageUrl: String(m.productImageUrl ?? m.product_image_url ?? '') || undefined,
          stallName: String(m.stallName ?? m.stall_name ?? m.vendorName ?? ''),
          vendorPhone: String(m.vendorPhone ?? m.vendor_phone ?? ''),
          buyerName: String(m.buyerName ?? m.buyer_name ?? ''),
          buyerAccountPhone: String(m.buyerAccountPhone ?? m.buyer_account_phone ?? '') || undefined,
          buyerPhone: String(m.buyerPhone ?? m.buyer_phone ?? ''),
          paymentType: String(m.paymentType ?? m.payment_type ?? 'safe_pay'),
          paymentMethod: String(m.paymentMethod ?? m.payment_method ?? 'bank_transfer'),
          tellerSuspect: Boolean(m.tellerSuspect ?? m.teller_suspect),
          tellerFlagReasons: Array.isArray(m.tellerFlagReasons ?? m.teller_flag_reasons)
            ? (m.tellerFlagReasons ?? m.teller_flag_reasons)
            : [],
          tellerOcrData: m.tellerOcrData ?? m.teller_ocr_data ?? undefined,
        },
        liveMeta: {
          isPaid: view.isPaid,
          isDirectPay: view.isDirectPay,
          statusLabel: view.statusLabel,
          receiptNotice: view.receiptNotice,
          badgeBg: view.badgeBg,
          badgeText: view.badgeText,
          lagosDate: view.lagosDate,
        },
      });
    } catch (err) {
      console.error('[GET /api/receipts/live Error]', err);
      res.status(500).json({ ok: false, error: 'Unable to load live order status.' });
    }
  });

  app.post('/api/receipts/analyze-teller', async (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'application/json');
    try {
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      const orderId = String(body.orderId || '').trim();
      const orderCode = String(body.orderCode || '').trim();
      const receiptImageUrl = typeof body.receiptImageUrl === 'string' ? body.receiptImageUrl.trim() : '';
      const totalAmount = Number(body.totalAmount || 0);
      const orderCreatedAtMs = Number(body.createdAtMs || 0) || Date.now();
      const paymentType = String(body.paymentType || 'safe_pay').trim();
      const expectedRecipientAccount = String(body.expectedRecipientAccount || '').replace(/\D/g, '');
      const expectedRecipientName = String(body.expectedRecipientName || '').trim().toLowerCase();

      if (!receiptImageUrl || !isValidReceiptMediaUrlServer(receiptImageUrl)) {
        res.status(400).json({ ok: false, error: 'Valid teller image is required.' });
        return;
      }

      const imageHash = computeReceiptHashServer(receiptImageUrl);
      const flagReasons: string[] = [];
      let duplicateOrderCode = '';

      const sb = getServerSupabase();
      if (sb) {
        for (const table of ['orders', 'deliveries'] as const) {
          const byHashCol = await sb
            .from(table)
            .select('id,order_code,payload')
            .eq('receipt_image_hash', imageHash)
            .limit(5);
          const rows = Array.isArray(byHashCol.data) ? byHashCol.data : [];
          for (const row of rows) {
            const rId = String((row as Record<string, unknown>).id || '');
            const rPayload = ((row as Record<string, unknown>).payload || {}) as Record<string, unknown>;
            const rCode = String((row as Record<string, unknown>).order_code || rPayload.orderCode || rId);
            if (rId && rId !== orderId && rCode !== orderCode) {
              duplicateOrderCode = rCode;
              break;
            }
          }
          if (duplicateOrderCode) break;

          const byHashPayload = await sb
            .from(table)
            .select('id,order_code,payload')
            .filter('payload->>receiptImageHash', 'eq', imageHash)
            .limit(5);
          const rows2 = Array.isArray(byHashPayload.data) ? byHashPayload.data : [];
          for (const row of rows2) {
            const rId = String((row as Record<string, unknown>).id || '');
            const rPayload = ((row as Record<string, unknown>).payload || {}) as Record<string, unknown>;
            const rCode = String((row as Record<string, unknown>).order_code || rPayload.orderCode || rId);
            if (rId && rId !== orderId && rCode !== orderCode) {
              duplicateOrderCode = rCode;
              break;
            }
          }
          if (duplicateOrderCode) break;
        }
      }

      if (duplicateOrderCode) {
        flagReasons.push(`Duplicate teller image already uploaded on order ${duplicateOrderCode}.`);
      }

      const ocrData: Record<string, unknown> = {
        analyzedAtMs: Date.now(),
        ...(duplicateOrderCode ? { duplicateOrderCode } : {}),
      };

      const apiKey = (process.env.GEMINI_API_KEY || '').trim();
      const parsedImg = parseDataUrl(receiptImageUrl);
      if (apiKey && parsedImg) {
        try {
          const ai = getAiClient();
          const interaction = await ai.interactions.create({
            model: 'gemini-helium',
            store: false,
            input: [
              {
                type: 'image',
                mime_type: parsedImg.mimeType,
                data: parsedImg.data,
              },
              {
                type: 'text',
                text:
                  'Extract Nigerian bank transfer receipt/teller details strictly as JSON. ' +
                  'Return numeric amount in Naira (digits only), dateText (exact date/time shown), dateIso (ISO-8601 in +01:00 if legible else empty string), ' +
                  'recipientName, recipientAccount (digits only), narration (remarks/description), and reference (session ID / transaction ref).',
              },
            ],
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: {
                type: 'object',
                properties: {
                  amount: { type: 'number' },
                  dateText: { type: 'string' },
                  dateIso: { type: 'string' },
                  recipientName: { type: 'string' },
                  recipientAccount: { type: 'string' },
                  narration: { type: 'string' },
                  reference: { type: 'string' },
                },
                required: ['dateText', 'recipientName', 'recipientAccount', 'narration', 'reference'],
              },
            },
          });
          const rawJson = (interaction.output_text || '').trim();
          if (rawJson) {
            const ext = JSON.parse(rawJson) as Record<string, unknown>;
            const extAmount = typeof ext.amount === 'number' && Number.isFinite(ext.amount) ? ext.amount : null;
            const extDateText = String(ext.dateText || '').trim();
            const extDateIso = String(ext.dateIso || '').trim();
            const extRecName = String(ext.recipientName || '').trim();
            const extRecAcct = String(ext.recipientAccount || '').replace(/\D/g, '');
            const extNarration = String(ext.narration || '').trim();
            const extRef = String(ext.reference || '').trim();

            ocrData.amount = extAmount;
            ocrData.dateText = extDateText;
            ocrData.dateIso = extDateIso;
            ocrData.recipientName = extRecName;
            ocrData.recipientAccount = extRecAcct;
            ocrData.narration = extNarration;
            ocrData.reference = extRef;
            ocrData.ocrEngine = 'gemini-helium';

            if (extAmount !== null && totalAmount > 0 && Math.abs(extAmount - totalAmount) > 5) {
              flagReasons.push(
                `Amount mismatch: teller shows ₦${Math.round(extAmount).toLocaleString('en-NG')} vs order total ₦${Math.round(totalAmount).toLocaleString('en-NG')}.`
              );
            }

            const parsedDateMs = extDateIso ? Date.parse(extDateIso) : extDateText ? Date.parse(extDateText) : NaN;
            if (Number.isFinite(parsedDateMs) && parsedDateMs < orderCreatedAtMs - 10 * 60 * 1000) {
              flagReasons.push(
                `Old teller timestamp (${extDateText || extDateIso}) is earlier than order creation time.`
              );
            }

            if (paymentType === 'safe_pay') {
              const acctMatch =
                expectedRecipientAccount.length >= 6 &&
                extRecAcct.length >= 4 &&
                (extRecAcct.includes(expectedRecipientAccount) ||
                  extRecAcct.endsWith(expectedRecipientAccount.slice(-4)));
              const nameTokens = expectedRecipientName.split(/\s+/).filter((t) => t.length >= 3);
              const nameLower = extRecName.toLowerCase();
              const nameMatch =
                nameTokens.length > 0 && nameTokens.some((tok) => nameLower.includes(tok));
              if ((extRecAcct || extRecName) && !acctMatch && !nameMatch) {
                flagReasons.push(
                  `Recipient mismatch: teller shows "${extRecName || extRecAcct}" instead of EGO OLE account.`
                );
              }
            }

            if (orderCode) {
              const cleanCode = orderCode.toUpperCase();
              const shortDigits = cleanCode.replace(/[^A-Z0-9]/g, '');
              const narUpper = `${extNarration} ${extRef}`.toUpperCase().replace(/\s+/g, '');
              if (
                !narUpper.includes(cleanCode.replace(/-/g, '')) &&
                !narUpper.includes(cleanCode) &&
                (!shortDigits || !narUpper.includes(shortDigits))
              ) {
                flagReasons.push(`Narration on teller does not contain Order ID (${orderCode}).`);
              }
            }
          }
        } catch (ocrErr) {
          ocrData.ocrEngine = 'unavailable';
          ocrData.ocrError = ocrErr instanceof Error ? ocrErr.message.slice(0, 120) : 'OCR failed';
        }
      } else {
        ocrData.ocrEngine = 'hash_only';
      }

      const tellerSuspect = flagReasons.length > 0;

      if (sb && (orderId || orderCode)) {
        const found = await findOrderRowServer(sb, orderId, orderCode);
        if (found) {
          const rowId = String(found.row.id || orderId);
          const prevPayload =
            found.row.payload && typeof found.row.payload === 'object'
              ? (found.row.payload as Record<string, unknown>)
              : {};
          const nextPayload = {
            ...prevPayload,
            receiptImageHash: imageHash,
            tellerSuspect,
            tellerFlagReasons: flagReasons,
            tellerOcrData: ocrData,
          };
          for (const tbl of ['orders', 'deliveries'] as const) {
            await updateOrderFieldsResilientServer(sb, tbl, rowId, {
              payload: nextPayload,
              receipt_image_hash: imageHash,
              teller_suspect: tellerSuspect,
              teller_flag_reasons: flagReasons,
              teller_ocr_data: ocrData,
            });
          }
        }
      }

      res.status(200).json({
        ok: true,
        receiptImageHash: imageHash,
        tellerSuspect,
        tellerFlagReasons: flagReasons,
        tellerOcrData: ocrData,
      });
    } catch (err) {
      console.error('[POST /api/receipts/analyze-teller Error]', err);
      res.status(500).json({ ok: false, error: 'Unable to analyze receipt image right now.' });
    }
  });

  app.get('/api/receipts/verify', async (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    try {
      const orderIdInput = String(req.query.orderId || '').trim();
      const codeInput = String(req.query.code || '').trim().toUpperCase();
      if (!orderIdInput || !codeInput || !/^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(codeInput)) {
        res.status(404).json({ valid: false, message: INVALID_RECEIPT_API_MSG });
        return;
      }

      const sb = getServerSupabase();
      if (!sb) {
        res.status(503).json({
          valid: false,
          message: 'Unable to reach verification database.',
        });
        return;
      }

      const found = await findOrderRowServer(sb, orderIdInput, orderIdInput);
      if (!found) {
        res.status(404).json({ valid: false, message: INVALID_RECEIPT_API_MSG });
        return;
      }

      const view = resolveReceiptLiveViewServer(found.row);
      const bufA = Buffer.from(view.storedCode, 'utf8');
      const bufB = Buffer.from(codeInput, 'utf8');
      const matches = bufA.length > 0 && bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
      if (!matches) {
        res.status(404).json({ valid: false, message: INVALID_RECEIPT_API_MSG });
        return;
      }

      const m = view.merged;
      res.status(200).json({
        valid: true,
        message: view.isPaid
          ? 'VERIFIED AUTHENTIC EGO OLE RECEIPT'
          : 'ORDER FOUND - AWAITING CONFIRMATION',
        receipt: {
          orderId: String(m.orderCode ?? m.order_code ?? m.id),
          verificationCode: view.storedCode,
          codeMatched: true,
          status: view.status,
          statusLabel: view.statusLabel,
          receiptNotice: view.receiptNotice,
          badgeBg: view.badgeBg,
          badgeText: view.badgeText,
          isPaid: view.isPaid,
          isDirectPay: view.isDirectPay,
          paymentType: String(m.paymentType ?? m.payment_type ?? 'safe_pay'),
          totalAmount: Number(m.totalAmount ?? m.total_amount ?? 0),
          vendorStallName: String(m.stallName ?? m.stall_name ?? m.vendorName ?? 'Vendor Stall'),
          vendorPhone: String(m.vendorPhone ?? m.vendor_phone ?? ''),
          market: view.market,
          itemName: String(m.itemName ?? m.item_name ?? ''),
          productImageUrl: String(m.productImageUrl ?? m.product_image_url ?? '') || undefined,
          quantity: Math.max(1, Number(m.quantity ?? 1)),
          variantLabel: String(m.variantLabel ?? m.variant_label ?? '') || undefined,
          deliveryFee: Number(m.deliveryFee ?? m.delivery_fee ?? 0),
          safePayFee: Number(m.safePayFee ?? m.safe_pay_fee ?? 0),
          date: view.lagosDate,
          paymentMethod: String(m.paymentMethod ?? m.payment_method ?? 'Bank Transfer').replace(/_/g, ' '),
          reference:
            String(m.paymentReference ?? m.payment_reference ?? '') ||
            (view.isPaid ? 'Confirmed' : 'Awaiting confirmation'),
          buyerPhoneMasked: view.buyerPhoneMasked,
          buyerPhoneLast4: view.buyerPhoneLast4,
        },
      });
    } catch (err) {
      console.error('[GET /api/receipts/verify Error]', err);
      res.status(500).json({
        valid: false,
        message: 'Unable to verify receipt right now.',
      });
    }
  });

  // Guarantee that all /api/* routes ALWAYS return valid JSON and never fall through to HTML/Vite
  app.all('/api/*', (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'application/json');
    res.status(404).json({ ok: false, error: `API endpoint not found: ${req.method} ${req.originalUrl}` });
  });

  // Global API error handler ensuring JSON error response
  app.use('/api', (err: any, _req: Request, res: Response, _next: any) => {
    console.error('[Unhandled API Exception]', err);
    res.setHeader('Content-Type', 'application/json');
    res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Internal Server Error',
    });
  });

  // Ensure OneSignal service worker is strictly scoped to /push/onesignal/ so it never claims root PWA scope '/'
  app.get('/OneSignalSDKWorker.js', (_req: Request, res: Response) => {
    const prodWorker = path.resolve(__dirname, 'dist', 'OneSignalSDKWorker.js');
    const pubWorker = path.resolve(__dirname, 'public', 'OneSignalSDKWorker.js');
    const targetWorker = fs.existsSync(prodWorker) ? prodWorker : pubWorker;
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Service-Worker-Allowed', '/push/onesignal/');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    if (fs.existsSync(targetWorker)) {
      res.sendFile(targetWorker);
    } else {
      res.send('importScripts("https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.sw.js");\n');
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distDir, {
        setHeaders(res, filePath) {
          const base = path.basename(filePath).toLowerCase();
          if (base === 'manifest.json' || base === 'manifest.webmanifest') {
            res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
          }
          if (base === 'sw.js') {
            res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
            res.setHeader('Service-Worker-Allowed', '/');
          }
          if (base === 'sw-push.js') {
            res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
          }
          if (
            base === 'index.html' ||
            base === 'version.json' ||
            base === 'manifest.json' ||
            base === 'manifest.webmanifest' ||
            base === 'sw.js' ||
            base === 'sw-push.js' ||
            base === 'registersw.js' ||
            base.endsWith('.html')
          ) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            res.setHeader('Pragma', 'no-cache');
            res.setHeader('Expires', '0');
          }
        },
      })
    );
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });

    const server = app.listen(PORT, '0.0.0.0', () => {
      console.log(`EGO OLE server running on http://0.0.0.0:${PORT}`);
      setTimeout(() => {
        initPushServiceInBackground();
        startPushCronJob();
      }, 50);
    });

    server.on('error', (err: any) => {
      if (err && err.code === 'EADDRINUSE') {
        console.warn(`[Server Notice] Port ${PORT} already in use. Retrying or waiting for release...`);
      } else {
        console.error('Server error:', err);
      }
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        allowedHosts: true,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);

    const server = app.listen(PORT, '0.0.0.0', () => {
      console.log(`EGO OLE server running on http://0.0.0.0:${PORT}`);
      setTimeout(() => {
        initPushServiceInBackground();
        startPushCronJob();
      }, 50);
    });

    server.on('error', (err: any) => {
      if (err && err.code === 'EADDRINUSE') {
        console.warn(`[Server Notice] Port ${PORT} already in use. Retrying or waiting for release...`);
      } else {
        console.error('Server error:', err);
      }
    });
  }
}

startServer().catch((err) => {
  console.error('Failed to start EGO OLE server:', err);
});
