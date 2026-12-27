interface ServerlessRequest {
  method?: string;
  query?: { route?: string[] };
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

function getSupabaseCreds() {
  const url = (
    cleanEnv(process.env.SUPABASE_URL) || cleanEnv(process.env.VITE_SUPABASE_URL)
  ).replace(/\/+$/, '');
  const key =
    cleanEnv(process.env.SUPABASE_SERVICE_ROLE_KEY) ||
    cleanEnv(process.env.SUPABASE_ANON_KEY) ||
    cleanEnv(process.env.VITE_SUPABASE_ANON_KEY);
  return { url, key };
}

async function fetchRows(url: string, key: string, path: string) {
  try {
    const resp = await fetch(`${url}/rest/v1/${path}`, {
      headers: { apikey: key, Authorization: `Bearer ${key}`, Accept: 'application/json' },
    });
    if (!resp.ok) return [];
    const text = await resp.text();
    const parsed = text ? JSON.parse(text) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default async function handler(req: ServerlessRequest, res: ServerlessResponse) {
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.setHeader('Content-Type', 'application/json');

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  const segments = req.query?.route || [];
  const action = segments[0] || '';
  const sub = segments[1] || '';

  const { url, key } = getSupabaseCreds();

  try {
    // 1. GET /api/push/public-config
    if (action === 'public-config' && req.method === 'GET') {
      const onesignalAppId =
        cleanEnv(process.env.ONESIGNAL_APP_ID) ||
        cleanEnv(process.env.VITE_ONESIGNAL_APP_ID) ||
        '999470f4-2962-496c-b7d6-7bf3ccd5b6fc';
      const vapidPublicKey =
        cleanEnv(process.env.VITE_VAPID_PUBLIC_KEY) || cleanEnv(process.env.VAPID_PUBLIC_KEY) || '';
      let subCount = 0;
      if (url && key) {
        const rows = await fetchRows(url, key, 'push_subscribers?select=id&enabled=eq.true');
        subCount = rows.length;
      }
      res.status(200).json({
        ok: true,
        pushEnabled: true,
        pushProvider: 'onesignal',
        onesignalAppId,
        vapidPublicKey,
        fcmVapidKey: '',
        hasOneSignalRestApiKey: Boolean(cleanEnv(process.env.ONESIGNAL_REST_API_KEY)),
        registeredCount: subCount,
        webPushSubscriberCount: subCount,
        vapidReady: true,
      });
      return;
    }

    // 2. GET /api/push/admin-config
    if (action === 'admin-config' && req.method === 'GET') {
      const onesignalAppId =
        cleanEnv(process.env.ONESIGNAL_APP_ID) ||
        cleanEnv(process.env.VITE_ONESIGNAL_APP_ID) ||
        '999470f4-2962-496c-b7d6-7bf3ccd5b6fc';
      let subCount = 0;
      if (url && key) {
        const rows = await fetchRows(url, key, 'push_subscribers?select=id&enabled=eq.true');
        subCount = rows.length;
      }
      res.status(200).json({
        ok: true,
        pushEnabled: true,
        pushProvider: 'onesignal',
        onesignalAppId,
        hasOneSignalRestApiKey: Boolean(cleanEnv(process.env.ONESIGNAL_REST_API_KEY)),
        registeredCount: subCount,
        webPushSubscriberCount: subCount,
        vapidReady: true,
      });
      return;
    }

    // 3. POST /api/push/register
    if (action === 'register' && req.method === 'POST') {
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      const subscriberId = String(body.subscriberId || body.token || `sub_${Date.now()}`);
      if (url && key) {
        await fetch(`${url}/rest/v1/push_subscribers`, {
          method: 'POST',
          headers: {
            apikey: key,
            Authorization: `Bearer ${key}`,
            'Content-Type': 'application/json',
            Prefer: 'resolution=merge-duplicates,return=minimal',
          },
          body: JSON.stringify({
            id: subscriberId,
            subscriber_id: subscriberId,
            owner_id: body.ownerId || 'anon',
            onesignal_id: body.onesignalId || subscriberId,
            provider: body.provider || 'onesignal',
            role: body.role || 'buyer',
            state: body.state || 'South East',
            enabled: true,
            created_at: new Date().toISOString(),
          }),
        });
      }
      res.status(200).json({ ok: true, registered: true });
      return;
    }

    // 4. GET /api/push/system
    if (action === 'system' && req.method === 'GET') {
      let subCount = 0;
      if (url && key) {
        const rows = await fetchRows(url, key, 'push_subscribers?select=id&enabled=eq.true');
        subCount = rows.length;
      }
      res.status(200).json({
        ok: true,
        config: {
          pushEnabled: true,
          pushProvider: 'onesignal',
          onesignalAppId:
            cleanEnv(process.env.ONESIGNAL_APP_ID) ||
            cleanEnv(process.env.VITE_ONESIGNAL_APP_ID) ||
            '999470f4-2962-496c-b7d6-7bf3ccd5b6fc',
          hasOneSignalRestApiKey: Boolean(cleanEnv(process.env.ONESIGNAL_REST_API_KEY)),
          registeredCount: subCount,
          webPushSubscriberCount: subCount,
          vapidReady: true,
        },
      });
      return;
    }

    // 5. GET / POST /api/push/auto-settings
    if (action === 'auto-settings') {
      if (req.method === 'GET') {
        let savedSettings: unknown = null;
        if (url && key) {
          const rows = await fetchRows(url, key, 'app_settings?id=eq.auto_push_settings_v1&select=value');
          savedSettings = rows[0]?.value ? JSON.parse(String(rows[0].value)) : null;
        }
        res.status(200).json({ ok: true, settings: savedSettings });
        return;
      }
      if (req.method === 'POST') {
        const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
        if (url && key) {
          await fetch(`${url}/rest/v1/app_settings`, {
            method: 'POST',
            headers: {
              apikey: key,
              Authorization: `Bearer ${key}`,
              'Content-Type': 'application/json',
              Prefer: 'resolution=merge-duplicates,return=minimal',
            },
            body: JSON.stringify({
              id: 'auto_push_settings_v1',
              key: 'auto_push_settings_v1',
              value: JSON.stringify(body),
              updated_at: new Date().toISOString(),
            }),
          });
        }
        res.status(200).json({ ok: true, settings: body });
        return;
      }
    }

    // 6. POST /api/push/history/clear
    if (action === 'history' && sub === 'clear' && req.method === 'POST') {
      if (url && key) {
        await fetch(`${url}/rest/v1/push_history_logs?id=not.is.null`, {
          method: 'DELETE',
          headers: { apikey: key, Authorization: `Bearer ${key}` },
        });
      }
      res.status(200).json({ ok: true, clearedCount: 0 });
      return;
    }

    // 7. POST /api/push/send-push (also handles rewritten /api/send-push)
    if ((action === 'send-push' || segments.length === 0) && req.method === 'POST') {
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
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
        res.status(400).json({ ok: false, onesignalSent: 0, deliveredCount: 0, error: 'Push notification message is required.' });
        return;
      }

      const onesignalAppId =
        cleanEnv(process.env.ONESIGNAL_APP_ID) ||
        cleanEnv(process.env.VITE_ONESIGNAL_APP_ID) ||
        '999470f4-2962-496c-b7d6-7bf3ccd5b6fc';
      const onesignalRestApiKey = cleanEnv(process.env.ONESIGNAL_REST_API_KEY);

      if (!onesignalRestApiKey || onesignalRestApiKey.startsWith('not-set')) {
        res.status(500).json({
          ok: false,
          onesignalSent: 0,
          deliveredCount: 0,
          error: 'ONESIGNAL_REST_API_KEY is missing on server.',
        });
        return;
      }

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
      const audience = typeof body.audience === 'string' ? body.audience.trim().toLowerCase() : 'all';
      const rawUrl = typeof body.targetUrl === 'string' ? body.targetUrl : typeof body.url === 'string' ? body.url : '/';
      const relPath = rawUrl.startsWith('/') && !rawUrl.startsWith('//') ? rawUrl.slice(0, 300) : '/';
      const rawImg = typeof body.imageUrl === 'string' ? body.imageUrl : '';

      const osPayload: Record<string, unknown> = {
        app_id: onesignalAppId,
        target_channel: 'push',
        headings: { en: title },
        contents: { en: messageRaw.slice(0, 500) },
        chrome_web_icon: `${PUBLIC_APP_URL}/pwa-192x192.png`,
        chrome_web_badge: `${PUBLIC_APP_URL}/pwa-192x192.png`,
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

      const osData = (await osResp.json().catch(() => ({}))) as Record<string, unknown>;
      if (!osResp.ok) {
        const errMsg =
          typeof osData.error === 'string'
            ? osData.error
            : Array.isArray(osData.errors)
              ? osData.errors.join('; ')
              : `OneSignal API error (HTTP ${osResp.status})`;
        res.status(osResp.status >= 400 ? osResp.status : 502).json({
          ok: false,
          onesignalSent: 0,
          deliveredCount: 0,
          error: errMsg,
        });
        return;
      }

      const recipients = Number(osData.recipients) || subscriptionIds.length || 1;
      res.status(200).json({
        ok: true,
        success: true,
        sentCount: recipients,
        onesignalSent: recipients,
        deliveredCount: recipients,
        message: 'Push notification broadcast dispatched via OneSignal.',
      });
      return;
    }

    res.status(404).json({ ok: false, error: 'Not found' });
  } catch (err) {
    console.error('[Push Catch-All Error]', err);
    res.status(500).json({ ok: false, error: 'Push server error.' });
  }
}
