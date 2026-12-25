interface ServerlessRequest {
  method?: string;
  body?: unknown;
}

interface ServerlessResponse {
  status: (code: number) => ServerlessResponse;
  json: (data: unknown) => void;
  end: (body?: string) => void;
  setHeader: (name: string, value: string) => void;
}

const PUBLIC_APP_URL = 'https://www.egooleapp.com.ng';

function cleanEnv(value: string | undefined): string {
  if (typeof value !== 'string') return '';
  return value.trim().replace(/^[`"'(\s]+|[`"'),;\s]+$/g, '').trim();
}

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
    // ignore
  }
  return '/';
}

function formatOneSignalError(data: Record<string, unknown>, fallbackStatus: number): string {
  const rawErrors = data.errors ?? data.error ?? data.message;
  if (typeof rawErrors === 'string' && rawErrors.trim()) {
    return rawErrors.trim();
  }
  if (Array.isArray(rawErrors) && rawErrors.length > 0) {
    return rawErrors
      .map((item) => (typeof item === 'string' ? item : JSON.stringify(item)))
      .filter(Boolean)
      .join('; ');
  }
  if (rawErrors && typeof rawErrors === 'object') {
    try {
      return JSON.stringify(rawErrors);
    } catch {
      return `OneSignal API error (HTTP ${fallbackStatus})`;
    }
  }
  return `OneSignal API error (HTTP ${fallbackStatus})`;
}

export default async function handler(req: ServerlessRequest, res: ServerlessResponse) {
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.setHeader('Content-Type', 'application/json');

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Method not allowed. Use POST.' });
    return;
  }

  try {
    let body: Record<string, unknown> = {};
    if (typeof req.body === 'string') {
      try {
        body = JSON.parse(req.body) as Record<string, unknown>;
      } catch {
        res.status(400).json({ ok: false, error: 'Invalid JSON request body.' });
        return;
      }
    } else if (req.body && typeof req.body === 'object') {
      body = req.body as Record<string, unknown>;
    }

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
    const relPath = sanitizeRelativeAppUrl(body.targetUrl ?? body.url);
    const targetUrl = `${PUBLIC_APP_URL}${relPath}`;
    const audience =
      typeof body.audience === 'string' && body.audience.trim()
        ? body.audience.trim().toLowerCase()
        : 'all';
    const rawImage = typeof body.imageUrl === 'string' ? body.imageUrl : typeof body.image === 'string' ? body.image : '';
    const imageUrl = rawImage.trim().startsWith('https://') ? rawImage.trim().slice(0, 500) : undefined;

    const rawIdSources = [body.subscriptionIds, body.playerIds, body.onesignalIds];
    const subscriptionIdSet = new Set<string>();
    for (const src of rawIdSources) {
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
              subscriptionIdSet.add(clean);
            }
          }
        }
      }
    }
    const subscriptionIds = Array.from(subscriptionIdSet).slice(0, 2000);

    const onesignalAppId =
      cleanEnv(process.env.ONESIGNAL_APP_ID) || cleanEnv(process.env.VITE_ONESIGNAL_APP_ID);
    const onesignalRestApiKey = cleanEnv(process.env.ONESIGNAL_REST_API_KEY);

    if (!onesignalAppId) {
      res.status(500).json({
        ok: false,
        onesignalSent: 0,
        deliveredCount: 0,
        error: 'ONESIGNAL_APP_ID is missing on server.',
      });
      return;
    }

    if (!onesignalRestApiKey || onesignalRestApiKey.startsWith('not-set')) {
      res.status(500).json({
        ok: false,
        onesignalSent: 0,
        deliveredCount: 0,
        error: 'ONESIGNAL_REST_API_KEY is missing on server.',
      });
      return;
    }

    const osPayload: Record<string, unknown> = {
      app_id: onesignalAppId,
      target_channel: 'push',
      headings: { en: title },
      contents: { en: message },
      chrome_web_icon: `${PUBLIC_APP_URL}/pwa-192x192.png`,
      chrome_web_badge: `${PUBLIC_APP_URL}/pwa-192x192.png`,
      url: targetUrl,
      priority: 10,
      ttl: 259200,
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

    if (!osResp.ok) {
      const errMsg = formatOneSignalError(osData, osResp.status);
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
    const hasInlineErrors = Boolean(osData.errors);
    const inlineErrorText = hasInlineErrors ? formatOneSignalError(osData, osResp.status) : '';

    if (hasInlineErrors && recipients === 0 && !osData.id) {
      res.status(400).json({
        ok: false,
        onesignalSent: 0,
        webPushSent: 0,
        deliveredCount: 0,
        targetUrl: relPath,
        error: inlineErrorText || 'OneSignal did not deliver notification.',
      });
      return;
    }

    const warningText =
      inlineErrorText ||
      (recipients === 0
        ? 'OneSignal accepted the request, but 0 subscribed phones received it. Ask users to allow notifications on their phones.'
        : '');

    res.status(200).json({
      ok: true,
      id: typeof osData.id === 'string' ? osData.id : null,
      onesignalSent: recipients,
      webPushSent: 0,
      deliveredCount: recipients,
      targetUrl: relPath,
      ...(warningText ? { warning: warningText } : {}),
    });
  } catch (err) {
    const errMessage =
      err instanceof Error
        ? err.message
        : typeof err === 'object' && err !== null
        ? JSON.stringify(err)
        : String(err);
    res.status(500).json({
      ok: false,
      onesignalSent: 0,
      webPushSent: 0,
      deliveredCount: 0,
      error: errMessage || 'Failed to send push notification.',
    });
  }
}
