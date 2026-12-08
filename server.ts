import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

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
  const httpServer = http.createServer(app);

  app.use(express.json({ limit: '4mb' }));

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
      const { email, name, inviteUrl } = req.body || {};
      const cleanEmail = String(email || '').trim().toLowerCase();
      const cleanName = String(name || 'Admin').trim().slice(0, 80);
      const cleanUrl = String(inviteUrl || '').trim();

      if (!cleanEmail || !cleanUrl) {
        res.status(400).json({ error: 'Email and inviteUrl are required.' });
        return;
      }

      console.log(`[Admin Invite Dispatched] Recipient: ${cleanName} <${cleanEmail}>`);
      console.log(`[Admin Invite Link] ${cleanUrl}`);

      res.json({
        success: true,
        message: `Admin invite created for ${cleanEmail}. Link is active for 24 hours.`,
        inviteUrl: cleanUrl,
      });
    } catch (err) {
      console.error('Failed to dispatch admin invite email:', err);
      res.status(500).json({ error: 'Unable to process invite email request.' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        allowedHosts: true,
        ws: {
          server: httpServer,
        },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`EGO OLE server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start EGO OLE server:', err);
  process.exit(1);
});
