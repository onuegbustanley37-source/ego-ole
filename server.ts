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
  enabled: boolean;
  updatedAtMs: number;
}

let webPushClient: any = null;
let runtimeVapidKeys = {
  publicKey: (process.env.VAPID_PUBLIC_KEY || '').trim(),
  privateKey: (process.env.VAPID_PRIVATE_KEY || '').trim(),
};

function initPushServiceInBackground() {
  try {
    const webPush = require('web-push');
    const vapidSubject = (process.env.VAPID_SUBJECT || 'mailto:notifications@egooleapp.com.ng').trim();

    if (!runtimeVapidKeys.publicKey || !runtimeVapidKeys.privateKey) {
      try {
        const generated = webPush.generateVAPIDKeys();
        runtimeVapidKeys = {
          publicKey: generated.publicKey,
          privateKey: generated.privateKey,
        };
      } catch (genErr) {
        console.warn('VAPID key generation warning (safe fallback):', genErr);
      }
    }

    if (runtimeVapidKeys.publicKey && runtimeVapidKeys.privateKey) {
      try {
        webPush.setVapidDetails(vapidSubject, runtimeVapidKeys.publicKey, runtimeVapidKeys.privateKey);
        webPushClient = webPush;
        console.log('WebPush VAPID initialized in background.');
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
  onesignalAppId: (process.env.VITE_ONESIGNAL_APP_ID || '').trim(),
  onesignalRestApiKey: (process.env.ONESIGNAL_REST_API_KEY || '').trim(),
  fcmVapidKey: (process.env.VITE_VAPID_PUBLIC_KEY || process.env.VAPID_PUBLIC_KEY || '').trim(),
};

const pushSubscribers = new Map<string, RegisteredPushSubscriber>();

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

function buildPublicPushUrl(rawUrl: unknown): string {
  const relPath = sanitizeRelativeAppUrl(rawUrl);
  return `${PUBLIC_APP_URL}${relPath}`;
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
  app.use(express.json({ limit: '4mb' }));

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
    const activeCount = Array.from(pushSubscribers.values()).filter((s) => s.enabled).length;
    res.json({
      pushEnabled: serverPushConfig.pushEnabled,
      pushProvider: serverPushConfig.pushProvider,
      vapidPublicKey: runtimeVapidKeys.publicKey,
      onesignalAppId: serverPushConfig.onesignalAppId,
      fcmVapidKey: serverPushConfig.fcmVapidKey,
      hasOneSignalRestApiKey: Boolean(serverPushConfig.onesignalRestApiKey),
      registeredCount: activeCount,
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
      pushSubscribers.set(key, {
        key,
        subscriberId,
        ownerId,
        provider,
        token: token || validatedSub?.endpoint || existing?.token || subscriberId,
        subscription: validatedSub || existing?.subscription,
        role,
        vendorId: vendorId || existing?.vendorId,
        enabled,
        updatedAtMs: Date.now(),
      });

      const activeCount = Array.from(pushSubscribers.values()).filter((s) => s.enabled).length;
      res.json({ ok: true, key, enabled, registeredCount: activeCount });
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

      const targetUrl = buildPublicPushUrl(body.url);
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
        icon: `${PUBLIC_APP_URL}/pwa-192x192.png`,
        badge: `${PUBLIC_APP_URL}/pwa-192x192.png`,
        image,
        url: targetUrl,
        tag,
      });

      let webPushSent = 0;
      let webPushFailed = 0;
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
                }
              }
            })
        );
      }

      let onesignalSent = 0;
      const shouldSendOneSignal =
        (serverPushConfig.pushProvider === 'auto' || serverPushConfig.pushProvider === 'onesignal') &&
        Boolean(serverPushConfig.onesignalAppId) &&
        Boolean(serverPushConfig.onesignalRestApiKey);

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
                Authorization: `Key ${serverPushConfig.onesignalRestApiKey}`,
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
      });
    } catch (err) {
      console.error('Failed to send push notification:', err);
      res.status(500).json({ error: 'Unable to dispatch push notification.' });
    }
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
      setTimeout(initPushServiceInBackground, 50);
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
      setTimeout(initPushServiceInBackground, 50);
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
