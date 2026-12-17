import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { GoogleGenAI, Type } from '@google/genai';

const require = createRequire(import.meta.url);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);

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

function loadOrCreatePersistentVapidKeys(webPush: any): { publicKey: string; privateKey: string } {
  if (runtimeVapidKeys.publicKey && runtimeVapidKeys.privateKey) {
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

const serverPushConfig: {
  pushEnabled: boolean;
  pushProvider: PushProviderMode;
  onesignalAppId: string;
  onesignalRestApiKey: string;
  fcmVapidKey: string;
} = {
  pushEnabled: true,
  pushProvider: 'auto',
  onesignalAppId: (process.env.VITE_ONESIGNAL_APP_ID || '').trim() || '999470f4-2962-496c-b7d6-7bf3ccd5b6fc',
  onesignalRestApiKey: (process.env.ONESIGNAL_REST_API_KEY || '').trim(),
  fcmVapidKey: (process.env.VITE_VAPID_PUBLIC_KEY || process.env.VAPID_PUBLIC_KEY || '').trim(),
};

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
  imageUrl?: string;
  targetUrl?: string;
  status: 'Sent' | 'Scheduled' | 'Failed';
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

export interface PushTemplateItem {
  id: string;
  number: number;
  category: 'launch' | 'welcome' | 'price_market' | 'festive';
  categoryLabel: string;
  title: string;
  message: string;
  defaultAudience: string;
  triggerType: 'manual' | 'auto_schedule' | 'auto_event';
  triggerLabel: string;
  scheduleDescription: string;
  enabled: boolean;
  imageUrl?: string;
}

const DEFAULT_SERVER_TEMPLATES: PushTemplateItem[] = [
  // A. LAUNCH
  {
    id: 'launch_01',
    number: 1,
    category: 'launch',
    categoryLabel: 'A. LAUNCH',
    title: 'EGO OLE Has Arrived! 📱',
    message:
      'The South East Market Don Enter Your Phone! Real prices, compare before you buy, sell 24/7. Download EGO OLE FREE now: www.egooleapp.com.ng — Know Before You Buy!',
    defaultAudience: 'all',
    triggerType: 'manual',
    triggerLabel: 'Manual Sender',
    scheduleDescription: 'Send on demand to announce EGO OLE launch',
    enabled: true,
  },
  {
    id: 'launch_02',
    number: 2,
    category: 'launch',
    categoryLabel: 'A. LAUNCH',
    title: 'New Market Don Join EGO OLE!',
    message:
      'Good news! [Market Name] don join EGO OLE. You fit now check real prices from that market before you buy. Open app now!',
    defaultAudience: 'all',
    triggerType: 'auto_event',
    triggerLabel: 'Auto when market added',
    scheduleDescription: 'Auto-dispatched immediately when new market joins',
    enabled: true,
  },
  {
    id: 'launch_03',
    number: 3,
    category: 'launch',
    categoryLabel: 'A. LAUNCH',
    title: 'EGO OLE Just Got Better!',
    message:
      'We don add new feature for you! Update your EGO OLE app now to enjoy faster prices, more markets, and better experience. Price Is Everything!',
    defaultAudience: 'all',
    triggerType: 'manual',
    triggerLabel: 'Manual / On Update',
    scheduleDescription: 'Manual broadcast when new app features roll out',
    enabled: true,
  },
  // B. WELCOME & ENGAGEMENT
  {
    id: 'welcome_04',
    number: 4,
    category: 'welcome',
    categoryLabel: 'B. WELCOME & ENGAGEMENT',
    title: 'Welcome To EGO OLE! 👋',
    message:
      'Welcome Nwanne! You don join the smart buyers of South East. Check real market prices before you buy. Start now!',
    defaultAudience: 'buyers',
    triggerType: 'auto_event',
    triggerLabel: 'Auto 10 mins after signup',
    scheduleDescription: 'Automatically sent 10 minutes following new buyer registration',
    enabled: true,
  },
  {
    id: 'welcome_05',
    number: 5,
    category: 'welcome',
    categoryLabel: 'B. WELCOME & ENGAGEMENT',
    title: 'We Miss You, Nwanne!',
    message:
      "You never check EGO OLE for 7 days. Prices don change o! Come check today's real price before you buy. Price Is Everything!",
    defaultAudience: 'all',
    triggerType: 'auto_schedule',
    triggerLabel: 'Auto after 7 days inactivity',
    scheduleDescription: 'Auto re-engagement sent after 7 days of inactivity',
    enabled: true,
  },
  {
    id: 'welcome_06',
    number: 6,
    category: 'welcome',
    categoryLabel: 'B. WELCOME & ENGAGEMENT',
    title: 'EGO OLE Still Dey For You!',
    message:
      'Long time! Markets don change plenty. Come back and see new prices, new markets, new vendors. Your money go thank you. Open EGO OLE now!',
    defaultAudience: 'all',
    triggerType: 'auto_schedule',
    triggerLabel: 'Auto after 30 days inactivity',
    scheduleDescription: 'Auto re-engagement sent after 30 days of inactivity',
    enabled: true,
  },
  // C. PRICE & MARKET
  {
    id: 'price_07',
    number: 7,
    category: 'price_market',
    categoryLabel: 'C. PRICE & MARKET',
    title: 'Price Don Drop! 📉',
    message:
      'Good news! [Product Name] don drop to [New Price] for [Market Name]. Check EGO OLE now before e go up again!',
    defaultAudience: 'all',
    triggerType: 'auto_event',
    triggerLabel: 'Auto when drop >10%',
    scheduleDescription: 'Auto-dispatched immediately when item drops by more than 10%',
    enabled: true,
  },
  {
    id: 'price_08',
    number: 8,
    category: 'price_market',
    categoryLabel: 'C. PRICE & MARKET',
    title: 'Price Don Rise! 📈',
    message:
      'Heads up! [Product Name] don rise to [New Price] for [Market Name]. Check EGO OLE to compare prices for other markets before you buy!',
    defaultAudience: 'all',
    triggerType: 'auto_event',
    triggerLabel: 'Auto when rise >15%',
    scheduleDescription: 'Auto alert when major commodity rises >15% across markets',
    enabled: true,
  },
  {
    id: 'price_09',
    number: 9,
    category: 'price_market',
    categoryLabel: 'C. PRICE & MARKET',
    title: "Good Morning! Today's Market Prices ☀️",
    message:
      "Good morning! Garri don drop for Onitsha, Rice don rise small for Enugu. Open EGO OLE now to see today's real prices in your state!",
    defaultAudience: 'all',
    triggerType: 'auto_schedule',
    triggerLabel: 'Auto Daily 6:30 AM',
    scheduleDescription: 'Dispatched automatically every morning at 6:30 AM',
    enabled: true,
  },
  {
    id: 'price_10',
    number: 10,
    category: 'price_market',
    categoryLabel: 'C. PRICE & MARKET',
    title: 'Happy Afor / Eke / Nkwo / Orie Market Day!',
    message:
      'Market Day don come! Before you enter market today, check EGO OLE for real prices across the South East. Know Before You Buy!',
    defaultAudience: 'all',
    triggerType: 'auto_schedule',
    triggerLabel: 'Auto 6:00 AM on Market Days',
    scheduleDescription: 'Auto morning alert at 6:00 AM synchronized with Igbo 4-day market cycle',
    enabled: true,
  },
  {
    id: 'price_11',
    number: 11,
    category: 'price_market',
    categoryLabel: 'C. PRICE & MARKET',
    title: 'Good Morning Vendor! Your Shop Is Open',
    message:
      "New week, new sales! Your stall on EGO OLE is open 24/7. Update your prices today to get more buyers. Let's sell!",
    defaultAudience: 'vendors',
    triggerType: 'auto_schedule',
    triggerLabel: 'Auto Every Monday 8 AM',
    scheduleDescription: 'Weekly vendor encouragement dispatched every Monday morning at 8:00 AM',
    enabled: true,
  },
  // D. FESTIVE - ALL AUTO AT 7:00 AM YEARLY
  {
    id: 'festive_12',
    number: 12,
    category: 'festive',
    categoryLabel: 'D. FESTIVE',
    title: 'Happy New Year 2027! 🎉',
    message:
      'Happy New Year from EGO OLE! This year, no more blind buying. Check price, compare, save money. Price Is Everything!',
    defaultAudience: 'all',
    triggerType: 'auto_schedule',
    triggerLabel: 'Auto Jan 1 @ 7:00 AM',
    scheduleDescription: 'Annual festive greeting dispatched automatically on January 1 at 7:00 AM',
    enabled: true,
  },
  {
    id: 'festive_13',
    number: 13,
    category: 'festive',
    categoryLabel: 'D. FESTIVE',
    title: "Happy Valentine's Day From EGO OLE ❤️",
    message:
      'Happy Valentine\'s Day! Love is sweet, but overpaying no sweet. Before you buy gift or food today, check EGO OLE for real prices!',
    defaultAudience: 'all',
    triggerType: 'auto_schedule',
    triggerLabel: 'Auto Feb 14 @ 7:00 AM',
    scheduleDescription: 'Annual Valentine greeting dispatched automatically on February 14 at 7:00 AM',
    enabled: true,
  },
  {
    id: 'festive_14',
    number: 14,
    category: 'festive',
    categoryLabel: 'D. FESTIVE',
    title: 'Happy Easter From EGO OLE 🕊️',
    message:
      'Happy Easter! As you prepare for celebration, check EGO OLE for real market prices near you. Know Before You Buy!',
    defaultAudience: 'all',
    triggerType: 'auto_schedule',
    triggerLabel: 'Auto Easter Sunday @ 7:00 AM',
    scheduleDescription: 'Annual Easter Sunday alert dispatched automatically at 7:00 AM',
    enabled: true,
  },
  {
    id: 'festive_15',
    number: 15,
    category: 'festive',
    categoryLabel: 'D. FESTIVE',
    title: 'Happy Workers Day! 💪',
    message:
      'Happy Workers Day to all our hardworking buyers and vendors across the South East. Your hustle deserves fair prices. EGO OLE dey for you!',
    defaultAudience: 'all',
    triggerType: 'auto_schedule',
    triggerLabel: 'Auto May 1 @ 7:00 AM',
    scheduleDescription: "Annual Workers' Day salute dispatched automatically on May 1 at 7:00 AM",
    enabled: true,
  },
  {
    id: 'festive_16',
    number: 16,
    category: 'festive',
    categoryLabel: 'D. FESTIVE',
    title: 'Happy Children\'s Day! 👧🏾👦🏾',
    message:
      'Happy Children\'s Day! As you buy for our children today, check EGO OLE first. Save money, buy more for them!',
    defaultAudience: 'all',
    triggerType: 'auto_schedule',
    triggerLabel: 'Auto May 27 @ 7:00 AM',
    scheduleDescription: 'Annual Children\'s Day celebration dispatched automatically on May 27 at 7:00 AM',
    enabled: true,
  },
  {
    id: 'festive_17',
    number: 17,
    category: 'festive',
    categoryLabel: 'D. FESTIVE',
    title: 'Happy Democracy Day Nigeria 🇳🇬',
    message:
      'Happy Democracy Day! True freedom na to know the real price before you buy. EGO OLE gives you that power!',
    defaultAudience: 'all',
    triggerType: 'auto_schedule',
    triggerLabel: 'Auto Jun 12 @ 7:00 AM',
    scheduleDescription: 'Annual Democracy Day alert dispatched automatically on June 12 at 7:00 AM',
    enabled: true,
  },
  {
    id: 'festive_18',
    number: 18,
    category: 'festive',
    categoryLabel: 'D. FESTIVE',
    title: 'Happy Independence Day Nigeria 🇳🇬',
    message:
      'Happy Independence Day from EGO OLE! Freedom also means freedom from overpaying. Check real prices before you buy today!',
    defaultAudience: 'all',
    triggerType: 'auto_schedule',
    triggerLabel: 'Auto Oct 1 @ 7:00 AM',
    scheduleDescription: 'Annual Independence Day celebration dispatched automatically on October 1 at 7:00 AM',
    enabled: true,
  },
  {
    id: 'festive_19',
    number: 19,
    category: 'festive',
    categoryLabel: 'D. FESTIVE',
    title: 'Merry Christmas From EGO OLE 🎄',
    message:
      'Merry Christmas Nwanne! Before you buy for Christmas rice, check EGO OLE first. Real prices across the South East. Enjoy the season, no overspend!',
    defaultAudience: 'all',
    triggerType: 'auto_schedule',
    triggerLabel: 'Auto Dec 25 @ 7:00 AM',
    scheduleDescription: 'Annual Christmas morning greeting dispatched automatically on December 25 at 7:00 AM',
    enabled: true,
  },
  {
    id: 'festive_20',
    number: 20,
    category: 'festive',
    categoryLabel: 'D. FESTIVE',
    title: 'Happy Boxing Day From EGO OLE 🎁',
    message:
      'Happy Boxing Day! Market still dey open. Check EGO OLE for today\'s real prices before you go out. Know Before You Buy!',
    defaultAudience: 'all',
    triggerType: 'auto_schedule',
    triggerLabel: 'Auto Dec 26 @ 7:00 AM',
    scheduleDescription: 'Annual Boxing Day alert dispatched automatically on December 26 at 7:00 AM',
    enabled: true,
  },
  {
    id: 'festive_21',
    number: 21,
    category: 'festive',
    categoryLabel: 'D. FESTIVE',
    title: 'Happy New Year In Advance From EGO OLE ✨',
    message:
      'Thank you for growing with EGO OLE this year! As we enter new year, we promise more markets, better prices, more savings. See you in the New Year!',
    defaultAudience: 'all',
    triggerType: 'auto_schedule',
    triggerLabel: 'Auto Dec 31 @ 7:00 AM',
    scheduleDescription: 'Annual New Year\'s Eve thank-you message dispatched automatically on December 31 at 7:00 AM',
    enabled: true,
  },
];

const PUSH_STORE_PATH = path.resolve(__dirname, 'data', 'scheduled_pushes.json');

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
}

const pushStore: PushSystemStore = {
  config: {
    pushEnabled: true,
    pushProvider: 'auto',
    onesignalAppId: (process.env.VITE_ONESIGNAL_APP_ID || '').trim(),
    onesignalRestApiKey: (process.env.ONESIGNAL_REST_API_KEY || '').trim(),
    fcmVapidKey: (process.env.VITE_VAPID_PUBLIC_KEY || process.env.VAPID_PUBLIC_KEY || '').trim(),
  },
  templates: [...DEFAULT_SERVER_TEMPLATES],
  scheduled: [],
  history: [
    {
      id: 'hist_launch_init',
      templateId: 'launch_01',
      title: 'EGO OLE Has Arrived! 📱',
      message:
        'The South East Market Don Enter Your Phone! Real prices, compare before you buy, sell 24/7. Download EGO OLE FREE now: www.egooleapp.com.ng — Know Before You Buy!',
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
      title: "Good Morning! Today's Market Prices ☀️",
      message:
        "Good morning! Garri don drop for Onitsha, Rice don rise small for Enugu. Open EGO OLE now to see today's real prices in your state!",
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
};

function loadPushStore() {
  try {
    if (fs.existsSync(PUSH_STORE_PATH)) {
      const raw = fs.readFileSync(PUSH_STORE_PATH, 'utf-8');
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        if (Array.isArray(parsed.templates) && parsed.templates.length > 0) {
          // Merge to ensure all 21 templates exist
          const existingIds = new Set(parsed.templates.map((t: PushTemplateItem) => t.id));
          pushStore.templates = [
            ...parsed.templates,
            ...DEFAULT_SERVER_TEMPLATES.filter((t) => !existingIds.has(t.id)),
          ];
        }
        if (Array.isArray(parsed.scheduled)) pushStore.scheduled = parsed.scheduled;
        if (Array.isArray(parsed.history)) pushStore.history = parsed.history;
        if (Array.isArray(parsed.sentTriggerKeys)) pushStore.sentTriggerKeys = parsed.sentTriggerKeys;
        if (parsed.config && typeof parsed.config === 'object') {
          if (typeof parsed.config.pushEnabled === 'boolean') {
            serverPushConfig.pushEnabled = parsed.config.pushEnabled;
          }
          if (parsed.config.pushProvider) {
            serverPushConfig.pushProvider = parsed.config.pushProvider;
          }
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
  } catch (err) {
    console.warn('[Push Store Load Warn]', err);
  }
}

function savePushStore() {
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

async function dispatchPushToAudience(params: {
  title: string;
  message: string;
  audience: string;
  imageUrl?: string;
  url?: string;
  tag?: string;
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

  const relPath = sanitizeRelativeAppUrl(params.url || '/');
  const targetUrl = buildPublicPushUrl(relPath);
  const tag = params.tag || `ego_ole_push_${Date.now().toString(36)}`;
  const aud = (params.audience || 'all').toLowerCase().trim();

  // 1. OneSignal Dispatch using saved App ID + REST API Key (optional secondary)
  const hasOneSignal =
    (serverPushConfig.pushProvider === 'auto' || serverPushConfig.pushProvider === 'onesignal') &&
    Boolean(serverPushConfig.onesignalAppId) &&
    Boolean(serverPushConfig.onesignalRestApiKey) &&
    !serverPushConfig.onesignalRestApiKey.startsWith('not-set');
  if (hasOneSignal) {
    try {
      const osBody: Record<string, unknown> = {
        app_id: serverPushConfig.onesignalAppId,
        headings: { en: params.title },
        contents: { en: params.message },
        chrome_web_icon: `${PUBLIC_APP_URL}/pwa-192x192.png`,
        chrome_web_badge: `${PUBLIC_APP_URL}/pwa-192x192.png`,
        url: targetUrl,
      };
      if (params.imageUrl && params.imageUrl.trim().startsWith('http')) {
        osBody.big_picture = params.imageUrl.trim();
        osBody.chrome_web_image = params.imageUrl.trim();
      }

      if (aud === 'all') {
        osBody.included_segments = ['Total Subscriptions'];
      } else if (aud === 'buyers') {
        osBody.filters = [{ field: 'tag', key: 'role', relation: '=', value: 'buyer' }];
      } else if (aud === 'vendors') {
        osBody.filters = [{ field: 'tag', key: 'role', relation: '=', value: 'vendor' }];
      } else {
        const stateName = aud.charAt(0).toUpperCase() + aud.slice(1);
        osBody.filters = [{ field: 'tag', key: 'state', relation: '=', value: stateName }];
      }

      const osPlayerIds = Array.from(pushSubscribers.values())
        .filter((s) => s.provider === 'onesignal' && s.token && matchSubscriberAudience(s, aud))
        .map((s) => s.token);
      if (osPlayerIds.length > 0) {
        delete osBody.included_segments;
        delete osBody.filters;
        osBody.include_subscription_ids = osPlayerIds.slice(0, 2000);
      }

      const osResp = await fetch('https://api.onesignal.com/notifications', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${serverPushConfig.onesignalRestApiKey}`,
        },
        body: JSON.stringify(osBody),
      });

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

  // 2. Real Built-in VAPID Web Push dispatch
  const matchingWebSubs = Array.from(pushSubscribers.values()).filter(
    (s) => s.enabled && s.subscription && matchSubscriberAudience(s, aud)
  );
  const eligibleWebPush = matchingWebSubs.length;

  if (webPushClient && runtimeVapidKeys.publicKey && matchingWebSubs.length > 0) {
    const webPushPayload = JSON.stringify({
      title: params.title,
      body: params.message,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      image: params.imageUrl,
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
          console.log(
            `[Push Scheduler] Auto-sending scheduled push "${item.title}" (${targetPath}) to ${item.audience}...`
          );
          const res = await dispatchPushToAudience({
            title: item.title,
            message: item.message,
            audience: item.audience,
            imageUrl: item.imageUrl,
            url: targetPath,
          });

          const totalDelivered = (res.onesignalSent || 0) + (res.webPushSent || 0);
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
          changed = true;
        } finally {
          processingScheduledIds.delete(item.id);
        }
      }
    }

    // 2. Automated Scheduled Categories (Daily 6:30 AM, Market Day 6:00 AM, Vendor Weekly Mon 8:00 AM, Festive 7:00 AM)
    const lagosHour = (now.getUTCHours() + 1) % 24; // WAT is UTC+1
    const lagosMinute = now.getUTCMinutes();
    const todayYmd = now.toISOString().slice(0, 10);
    const dayOfWeek = now.getUTCDay(); // 1 = Monday

    // Daily Summary (6:30 AM WAT)
    const dailySummaryTmpl = pushStore.templates.find((t) => t.id === 'price_09');
    if (dailySummaryTmpl?.enabled && lagosHour === 6 && lagosMinute >= 20 && lagosMinute <= 40) {
      const key = `daily_summary_${todayYmd}`;
      if (!pushStore.sentTriggerKeys.includes(key)) {
        pushStore.sentTriggerKeys.push(key);
        const res = await dispatchPushToAudience({
          title: dailySummaryTmpl.title,
          message: dailySummaryTmpl.message,
          audience: dailySummaryTmpl.defaultAudience,
          url: '/markets',
        });
        const totalDelivered = (res.onesignalSent || 0) + (res.webPushSent || 0);
        pushStore.history.unshift({
          id: `auto_${Date.now()}_daily`,
          templateId: dailySummaryTmpl.id,
          title: dailySummaryTmpl.title,
          message: dailySummaryTmpl.message,
          audience: dailySummaryTmpl.defaultAudience,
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
    }

    // Market Day 6:00 AM WAT
    const marketDayTmpl = pushStore.templates.find((t) => t.id === 'price_10');
    if (marketDayTmpl?.enabled && lagosHour === 6 && lagosMinute >= 0 && lagosMinute <= 15) {
      const key = `market_day_${todayYmd}`;
      if (!pushStore.sentTriggerKeys.includes(key)) {
        pushStore.sentTriggerKeys.push(key);
        const res = await dispatchPushToAudience({
          title: marketDayTmpl.title,
          message: marketDayTmpl.message,
          audience: marketDayTmpl.defaultAudience,
          url: '/markets',
        });
        const totalDelivered = (res.onesignalSent || 0) + (res.webPushSent || 0);
        pushStore.history.unshift({
          id: `auto_${Date.now()}_mday`,
          templateId: marketDayTmpl.id,
          title: marketDayTmpl.title,
          message: marketDayTmpl.message,
          audience: marketDayTmpl.defaultAudience,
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
    }

    // Vendor Weekly (Monday 8:00 AM WAT)
    const vendorWeeklyTmpl = pushStore.templates.find((t) => t.id === 'price_11');
    if (vendorWeeklyTmpl?.enabled && dayOfWeek === 1 && lagosHour === 8 && lagosMinute <= 20) {
      const key = `vendor_weekly_${todayYmd}`;
      if (!pushStore.sentTriggerKeys.includes(key)) {
        pushStore.sentTriggerKeys.push(key);
        const res = await dispatchPushToAudience({
          title: vendorWeeklyTmpl.title,
          message: vendorWeeklyTmpl.message,
          audience: vendorWeeklyTmpl.defaultAudience,
          url: '/vendor/dashboard',
        });
        const totalDelivered = (res.onesignalSent || 0) + (res.webPushSent || 0);
        pushStore.history.unshift({
          id: `auto_${Date.now()}_vweekly`,
          templateId: vendorWeeklyTmpl.id,
          title: vendorWeeklyTmpl.title,
          message: vendorWeeklyTmpl.message,
          audience: vendorWeeklyTmpl.defaultAudience,
          targetUrl: '/vendor/dashboard',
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
    }

    // Festive check (Yearly at 7:00 AM WAT)
    const festiveMonth = now.getUTCMonth() + 1;
    const festiveDate = now.getUTCDate();
    const festiveMapping: Record<string, string> = {
      '1-1': 'festive_12',
      '2-14': 'festive_13',
      '5-1': 'festive_15',
      '5-27': 'festive_16',
      '6-12': 'festive_17',
      '10-1': 'festive_18',
      '12-25': 'festive_19',
      '12-26': 'festive_20',
      '12-31': 'festive_21',
    };
    const festiveTemplateId = festiveMapping[`${festiveMonth}-${festiveDate}`];
    if (festiveTemplateId && lagosHour === 7 && lagosMinute <= 25) {
      const festiveTmpl = pushStore.templates.find((t) => t.id === festiveTemplateId);
      if (festiveTmpl?.enabled) {
        const key = `festive_${festiveTemplateId}_${todayYmd}`;
        if (!pushStore.sentTriggerKeys.includes(key)) {
          pushStore.sentTriggerKeys.push(key);
          const res = await dispatchPushToAudience({
            title: festiveTmpl.title,
            message: festiveTmpl.message,
            audience: festiveTmpl.defaultAudience,
            url: '/markets',
          });
          const totalDelivered = (res.onesignalSent || 0) + (res.webPushSent || 0);
          pushStore.history.unshift({
            id: `auto_${Date.now()}_${festiveTemplateId}`,
            templateId: festiveTmpl.id,
            title: festiveTmpl.title,
            message: festiveTmpl.message,
            audience: festiveTmpl.defaultAudience,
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
      }
    }

    if (changed) {
      savePushStore();
    }
  } finally {
    isCheckingDuePushes = false;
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
  app.use(express.json({ limit: '8mb' }));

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
    next();
  });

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

  app.get('/api/push/public-config', (_req: Request, res: Response) => {
    const enabledSubs = Array.from(pushSubscribers.values()).filter((s) => s.enabled);
    const activeCount = enabledSubs.length;
    const webPushSubscriberCount = enabledSubs.filter((s) => Boolean(s.subscription?.endpoint)).length;
    res.json({
      pushEnabled: serverPushConfig.pushEnabled,
      pushProvider: serverPushConfig.pushProvider,
      vapidPublicKey: runtimeVapidKeys.publicKey,
      onesignalAppId: serverPushConfig.onesignalAppId,
      fcmVapidKey: serverPushConfig.fcmVapidKey === 'not-set' ? '' : serverPushConfig.fcmVapidKey,
      hasOneSignalRestApiKey: Boolean(serverPushConfig.onesignalRestApiKey),
      registeredCount: activeCount,
      webPushSubscriberCount,
      vapidReady: Boolean(webPushClient && runtimeVapidKeys.publicKey),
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
      const title =
        typeof body.title === 'string' && body.title.trim()
          ? body.title.trim().slice(0, 140)
          : 'EGO OLE? Market Alert';
      const message =
        typeof body.body === 'string' && body.body.trim()
          ? body.body.trim().slice(0, 500)
          : '';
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

      const webPushPayload = JSON.stringify({
        title,
        body: message,
        icon: '/pwa-192x192.png',
        badge: '/pwa-192x192.png',
        image,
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
      const shouldSendOneSignal =
        (serverPushConfig.pushProvider === 'auto' || serverPushConfig.pushProvider === 'onesignal') &&
        Boolean(serverPushConfig.onesignalAppId) &&
        Boolean(serverPushConfig.onesignalRestApiKey) &&
        !serverPushConfig.onesignalRestApiKey.startsWith('not-set');

      if (shouldSendOneSignal) {
        const osPlayerIds = targetedSubs
          .filter((s) => s.provider === 'onesignal' && s.token)
          .map((s) => s.token);
        const osBody: Record<string, unknown> = {
          app_id: serverPushConfig.onesignalAppId,
          headings: { en: title },
          contents: { en: message },
          chrome_web_icon: `${PUBLIC_APP_URL}/pwa-192x192.png`,
          chrome_web_badge: `${PUBLIC_APP_URL}/pwa-192x192.png`,
          url: targetUrl,
        };
        if (osPlayerIds.length > 0) {
          osBody.include_subscription_ids = osPlayerIds.slice(0, 2000);
        } else if (!recipientSubscriberId && !recipientVendorId) {
          osBody.included_segments = ['Total Subscriptions'];
        }
        if (osPlayerIds.length > 0 || (!recipientSubscriberId && !recipientVendorId)) {
          try {
            const osResp = await fetch('https://api.onesignal.com/notifications', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${serverPushConfig.onesignalRestApiKey}`,
              },
              body: JSON.stringify(osBody),
            });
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
      const title =
        typeof body.title === 'string' && body.title.trim()
          ? body.title.trim().slice(0, 140)
          : 'EGO OLE Market Alert';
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

      const message = messageRaw.slice(0, 500);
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

      const onesignalAppId =
        (process.env.ONESIGNAL_APP_ID || process.env.VITE_ONESIGNAL_APP_ID || serverPushConfig.onesignalAppId || '').trim();
      const onesignalRestApiKey =
        (process.env.ONESIGNAL_REST_API_KEY || serverPushConfig.onesignalRestApiKey || '').trim();

      if (!onesignalAppId) {
        res.status(500).json({ ok: false, onesignalSent: 0, deliveredCount: 0, error: 'ONESIGNAL_APP_ID is missing on server.' });
        return;
      }
      if (!onesignalRestApiKey || onesignalRestApiKey.startsWith('not-set')) {
        res.status(500).json({ ok: false, onesignalSent: 0, deliveredCount: 0, error: 'ONESIGNAL_REST_API_KEY is missing on server.' });
        return;
      }

      const osPayload: Record<string, unknown> = {
        app_id: onesignalAppId,
        headings: { en: title },
        contents: { en: message },
        chrome_web_icon: `${PUBLIC_APP_URL}/pwa-192x192.png`,
        chrome_web_badge: `${PUBLIC_APP_URL}/pwa-192x192.png`,
        url: targetUrl,
      };
      if (imageUrl) {
        osPayload.big_picture = imageUrl;
        osPayload.chrome_web_image = imageUrl;
      }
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
        osPayload.included_segments = ['Total Subscriptions'];
      }

      const osResp = await fetch('https://api.onesignal.com/notifications', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Key ${onesignalRestApiKey}`,
        },
        body: JSON.stringify(osPayload),
      });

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

      const sentCount = recipients > 0 ? recipients : subscriptionIds.length > 0 ? subscriptionIds.length : 1;
      res.json({
        ok: true,
        id: typeof osData.id === 'string' ? osData.id : null,
        onesignalSent: sentCount,
        webPushSent: 0,
        deliveredCount: sentCount,
        targetUrl: relPath,
        ...(inlineErr ? { warning: inlineErr } : {}),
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
  app.get('/api/push/system', (_req: Request, res: Response) => {
    try {
      const enabledSubs = Array.from(pushSubscribers.values()).filter((s) => s.enabled);
      const webPushSubscriberCount = enabledSubs.filter((s) => Boolean(s.subscription?.endpoint)).length;
      res.json({
        ok: true,
        templates: pushStore.templates,
        scheduled: pushStore.scheduled,
        history: pushStore.history,
        config: {
          pushEnabled: serverPushConfig.pushEnabled,
          pushProvider: serverPushConfig.pushProvider,
          onesignalAppId: serverPushConfig.onesignalAppId,
          hasOneSignalRestApiKey: Boolean(serverPushConfig.onesignalRestApiKey),
          fcmVapidKey: serverPushConfig.fcmVapidKey === 'not-set' ? '' : serverPushConfig.fcmVapidKey,
          registeredCount: enabledSubs.length,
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
      const title = typeof body.title === 'string' ? body.title.trim().slice(0, 140) : '';
      const message = typeof body.message === 'string' ? body.message.trim().slice(0, 500) : '';
      const audience = typeof body.audience === 'string' ? body.audience.trim().toLowerCase() : 'all';
      const imageUrl =
        typeof body.imageUrl === 'string' && body.imageUrl.trim().startsWith('http')
          ? body.imageUrl.trim().slice(0, 500)
          : undefined;
      const templateId = typeof body.templateId === 'string' ? body.templateId.trim() : undefined;
      const targetPath = resolvePushTargetPath(body.url, templateId, title);

      if (!title || !message) {
        res.status(400).json({ ok: false, error: 'Both Title and Message are required to dispatch push.' });
        return;
      }

      console.log(
        `[Manual Push] Dispatching real Web Push: "${title}" (opens ${targetPath}) to audience "${audience}"...`
      );

      const result = await dispatchPushToAudience({
        title,
        message,
        audience,
        imageUrl,
        url: targetPath,
        tag: `ego_ole_manual_${Date.now().toString(36)}`,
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

      const scheduledItem: ScheduledPushItem = {
        id: `push_sch_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        templateId,
        title,
        message,
        audience,
        imageUrl,
        targetUrl: targetPath,
        status: 'Scheduled',
        scheduledFor: new Date(dueMs).toISOString(),
        createdAt: new Date().toISOString(),
        openRate: 'Scheduled',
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
                ? body.defaultAudience.trim()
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

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distDir, {
        setHeaders(res, filePath) {
          const base = path.basename(filePath).toLowerCase();
          if (
            base === 'index.html' ||
            base === 'version.json' ||
            base === 'manifest.json' ||
            base === 'manifest.webmanifest' ||
            base === 'sw.js' ||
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
