interface ServerlessRequest {
  method?: string;
  query?: Record<string, string | string[] | undefined>;
  body?: unknown;
  headers?: Record<string, string | string[] | undefined>;
}

interface ServerlessResponse {
  status: (code: number) => ServerlessResponse;
  json: (data: unknown) => void;
  end: (body?: string) => void;
  setHeader: (name: string, value: string) => void;
}

const PUBLIC_APP_URL = 'https://www.egooleapp.com.ng';
const DEFAULT_ONESIGNAL_APP_ID = '999470f4-2962-496c-b7d6-7bf3ccd5b6fc';

function cleanEnv(val: string | undefined): string {
  if (typeof val !== 'string') return '';
  return val.trim().replace(/^[`"'(\s]+|[`"'),;\s]+$/g, '').trim();
}

function resolveOneSignalCredentials() {
  const onesignalAppId =
    cleanEnv(process.env.ONESIGNAL_APP_ID) ||
    cleanEnv(process.env.VITE_ONESIGNAL_APP_ID) ||
    cleanEnv(process.env.NEXT_PUBLIC_ONESIGNAL_APP_ID) ||
    cleanEnv(process.env.ONE_SIGNAL_APP_ID) ||
    DEFAULT_ONESIGNAL_APP_ID;

  const candidateKeyNames = [
    'ONESIGNAL_REST_API_KEY',
    'VITE_ONESIGNAL_REST_API_KEY',
    'ONE_SIGNAL_REST_API_KEY',
    'ONESIGNAL_API_KEY',
    'ONE_SIGNAL_API_KEY',
    'ONESIGNAL_APP_API_KEY',
    'ONESIGNAL_SECRET_KEY',
  ] as const;

  let onesignalRestApiKey = '';
  for (const name of candidateKeyNames) {
    const val = cleanEnv(process.env[name]);
    if (val && !val.startsWith('not-set')) {
      onesignalRestApiKey = val;
      break;
    }
  }

  return { onesignalAppId, onesignalRestApiKey };
}

export default async function handler(req: ServerlessRequest, res: ServerlessResponse) {
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Method Not Allowed. Use POST.' });
    return;
  }

  const { onesignalAppId, onesignalRestApiKey } = resolveOneSignalCredentials();

  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
  const title =
    typeof body.title === 'string' && body.title.trim()
      ? body.title.trim().slice(0, 140)
      : 'EGO OLE: Market Alert';
  const messageRaw =
    typeof body.message === 'string' && body.message.trim()
      ? body.message.trim()
      : typeof body.body === 'string' && body.body.trim()
        ? body.body.trim()
        : '';

  if (!messageRaw) {
    res.status(400).json({
      ok: false,
      onesignalSent: 0,
      deliveredCount: 0,
      error: 'Push notification message is required.',
    });
    return;
  }

  if (!onesignalRestApiKey) {
    res.status(500).json({
      ok: false,
      onesignalSent: 0,
      deliveredCount: 0,
      errorCode: 'env_var_missing',
      error: 'ENV_VAR_MISSING: ONESIGNAL_REST_API_KEY is missing on server.',
    });
    return;
  }

  const audience = typeof body.audience === 'string' ? body.audience.trim().toLowerCase() : 'all';
  const rawUrl =
    typeof body.targetUrl === 'string'
      ? body.targetUrl
      : typeof body.url === 'string'
        ? body.url
        : '/markets';
  const relPath = rawUrl.startsWith('/') && !rawUrl.startsWith('//') ? rawUrl.slice(0, 300) : '/markets';
  const rawImg = typeof body.imageUrl === 'string' ? body.imageUrl : '';

  const subIdSet = new Set<string>();
  for (const src of [body.subscriptionIds, body.playerIds, body.onesignalIds]) {
    if (Array.isArray(src)) {
      for (const val of src) {
        if (typeof val === 'string') {
          const clean = val.trim();
          if (clean && clean !== 'undefined' && clean !== 'null' && !clean.startsWith('web_') && !clean.startsWith('http')) {
            subIdSet.add(clean);
          }
        }
      }
    }
  }
  const subscriptionIds = Array.from(subIdSet).slice(0, 2000);

  const osPayload: Record<string, unknown> = {
    app_id: onesignalAppId,
    target_channel: 'push',
    headings: { en: title },
    contents: { en: messageRaw.slice(0, 500) },
    large_icon: `${PUBLIC_APP_URL}/icon-512.png`,
    chrome_web_icon: `${PUBLIC_APP_URL}/icon-512.png`,
    chrome_web_badge: `${PUBLIC_APP_URL}/icon-512.png`,
    firefox_icon: `${PUBLIC_APP_URL}/icon-512.png`,
    url: `${PUBLIC_APP_URL}${relPath}`,
    priority: 10,
    ttl: 259200,
  };
  if (rawImg.trim().startsWith('https://')) {
    osPayload.big_picture = rawImg.trim().slice(0, 500);
    osPayload.chrome_web_image = rawImg.trim().slice(0, 500);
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
    osPayload.included_segments = ['Subscribed Users', 'Total Subscriptions'];
  }

  try {
    const primaryScheme = onesignalRestApiKey.startsWith('os_v2_') ? 'Key' : 'Basic';
    const secondaryScheme = primaryScheme === 'Key' ? 'Basic' : 'Key';
    let osResp = await fetch('https://api.onesignal.com/notifications', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `${primaryScheme} ${onesignalRestApiKey}`,
      },
      body: JSON.stringify(osPayload),
    });

    if (osResp.status === 401 || osResp.status === 403) {
      osResp = await fetch('https://api.onesignal.com/notifications', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `${secondaryScheme} ${onesignalRestApiKey}`,
        },
        body: JSON.stringify(osPayload),
      });
    }

    const osData = (await osResp.json().catch(() => ({}))) as Record<string, unknown>;
    if (!osResp.ok) {
      const errMsg =
        typeof osData.error === 'string'
          ? osData.error
          : Array.isArray(osData.errors)
            ? osData.errors.join('; ')
            : `OneSignal API error (HTTP ${osResp.status})`;
      res.status(osResp.status >= 400 && osResp.status < 600 ? osResp.status : 502).json({
        ok: false,
        error: errMsg,
        status: osResp.status,
      });
      return;
    }

    const recipients = Number(osData.recipients) || subscriptionIds.length || 1;
    res.status(200).json({
      ok: true,
      success: true,
      notificationId: osData.id || undefined,
      recipients,
      onesignalSent: recipients,
      deliveredCount: recipients,
      message: 'Push notification sent via OneSignal.',
    });
  } catch (err) {
    res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Push server dispatch error',
    });
  }
}
