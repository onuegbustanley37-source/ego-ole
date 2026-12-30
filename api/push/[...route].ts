interface ServerlessRequest {
  method?: string;
  query?: { route?: string | string[] };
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

function resolveOneSignalCredentials() {
  const onesignalAppId =
    cleanEnv(process.env.ONESIGNAL_APP_ID) ||
    cleanEnv(process.env.VITE_ONESIGNAL_APP_ID) ||
    cleanEnv(process.env.NEXT_PUBLIC_ONESIGNAL_APP_ID) ||
    cleanEnv(process.env.ONE_SIGNAL_APP_ID);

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
  let matchedKeyEnvVar = '';
  for (const name of candidateKeyNames) {
    const val = cleanEnv(process.env[name]);
    if (val && !val.startsWith('not-set')) {
      onesignalRestApiKey = val;
      matchedKeyEnvVar = name;
      break;
    }
  }

  return { onesignalAppId, onesignalRestApiKey, matchedKeyEnvVar };
}

function buildOneSignalAuthHeader(restApiKey: string, forceScheme?: 'Key' | 'Basic'): string {
  if (forceScheme) return `${forceScheme} ${restApiKey}`;
  return restApiKey.startsWith('os_v2_') ? `Key ${restApiKey}` : `Basic ${restApiKey}`;
}

async function fetchOneSignalWithAuthFallback(
  url: string,
  restApiKey: string,
  init: { method: string; body?: string }
): Promise<globalThis.Response> {
  const primaryScheme: 'Key' | 'Basic' = restApiKey.startsWith('os_v2_') ? 'Key' : 'Basic';
  const secondaryScheme: 'Key' | 'Basic' = primaryScheme === 'Key' ? 'Basic' : 'Key';

  const doFetch = async (scheme: 'Key' | 'Basic') => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    try {
      return await fetch(url, {
        method: init.method,
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          Authorization: buildOneSignalAuthHeader(restApiKey, scheme),
        },
        ...(init.body ? { body: init.body } : {}),
      });
    } finally {
      clearTimeout(timer);
    }
  };

  const first = await doFetch(primaryScheme);
  if (first.status === 401 || first.status === 403) {
    return doFetch(secondaryScheme);
  }
  return first;
}

interface OneSignalVerificationResult {
  hasOneSignalRestApiKey: boolean;
  keyVerified: boolean;
  statusCode: 'connected' | 'env_var_missing' | 'key_verification_failed' | 'network_error';
  statusMessage: string;
  players?: number;
  messageablePlayers?: number;
  matchedKeyEnvVar?: string;
}

async function verifyOneSignalConnection(
  onesignalAppId: string,
  onesignalRestApiKey: string,
  matchedKeyEnvVar?: string
): Promise<OneSignalVerificationResult> {
  if (!onesignalRestApiKey) {
    return {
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
        hasOneSignalRestApiKey: true,
        keyVerified: false,
        statusCode: 'key_verification_failed',
        statusMessage: `KEY_VERIFICATION_FAILED: OneSignal rejected REST API key for App ${onesignalAppId} (${errDetail}).`,
        matchedKeyEnvVar,
      };
    }
    return {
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
      hasOneSignalRestApiKey: true,
      keyVerified: false,
      statusCode: 'network_error',
      statusMessage: `NETWORK_ERROR: Unable to reach api.onesignal.com (${err instanceof Error ? err.message : 'request failed'}).`,
      matchedKeyEnvVar,
    };
  }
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
  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  try {
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }

    const rawRoute = req.query?.route;
    const segments = Array.isArray(rawRoute)
      ? rawRoute
      : typeof rawRoute === 'string'
        ? rawRoute.split('/').filter(Boolean)
        : [];
    const action = segments[0] || '';
    const sub = segments[1] || '';

    const { url, key } = getSupabaseCreds();
    const { onesignalAppId, onesignalRestApiKey, matchedKeyEnvVar } = resolveOneSignalCredentials();
    const vapidPublicKey =
      cleanEnv(process.env.VAPID_PUBLIC_KEY) || cleanEnv(process.env.VITE_VAPID_PUBLIC_KEY) || '';
    const vapidPrivateKey = cleanEnv(process.env.VAPID_PRIVATE_KEY) || '';
    const vapidReady = Boolean(vapidPublicKey && vapidPrivateKey);

    // 1. GET /api/push/public-config, GET /api/push/admin-config, GET /api/push/verify
    if (
      (action === 'public-config' || action === 'admin-config' || action === 'verify') &&
      req.method === 'GET'
    ) {
      let subCount = 0;
      if (url && key) {
        const rows = await fetchRows(url, key, 'push_subscriptions?select=id&enabled=eq.true');
        subCount = rows.length;
      }
      const verified = !onesignalAppId
        ? {
            hasOneSignalRestApiKey: Boolean(onesignalRestApiKey),
            keyVerified: false,
            statusCode: 'env_var_missing' as const,
            statusMessage:
              'ENV_VAR_MISSING: ONESIGNAL_APP_ID is not set in server environment variables.',
            players: undefined,
            messageablePlayers: undefined,
            matchedKeyEnvVar: undefined,
          }
        : await verifyOneSignalConnection(
            onesignalAppId,
            onesignalRestApiKey,
            matchedKeyEnvVar
          );
      const effectiveSubs = Math.max(subCount, verified.messageablePlayers ?? verified.players ?? 0);

      const onesignalConfigured = Boolean(onesignalAppId && verified.hasOneSignalRestApiKey);
      res.status(200).json({
        ok: true,
        configured: onesignalConfigured,
        appId: onesignalAppId,
        pushEnabled: onesignalConfigured,
        pushProvider: 'onesignal',
        onesignalAppId,
        vapidPublicKey: vapidPublicKey || '',
        fcmVapidKey: '',
        hasOneSignalRestApiKey: verified.hasOneSignalRestApiKey,
        onesignalKeyVerified: verified.keyVerified,
        onesignalStatusCode: verified.statusCode,
        onesignalStatusMessage: verified.statusMessage,
        onesignalPlayers: verified.messageablePlayers ?? verified.players,
        matchedKeyEnvVar: verified.matchedKeyEnvVar || undefined,
        registeredCount: effectiveSubs,
        webPushSubscriberCount: effectiveSubs,
        vapidReady,
        vapidOptional: true,
        envConfigured: {
          ONESIGNAL_APP_ID: Boolean(onesignalAppId),
          ONESIGNAL_REST_API_KEY: verified.hasOneSignalRestApiKey,
        },
      });
      return;
    }

    // 2. POST /api/push/admin-config
    if (action === 'admin-config' && req.method === 'POST') {
      const verified = await verifyOneSignalConnection(
        onesignalAppId,
        onesignalRestApiKey,
        matchedKeyEnvVar
      );
      res.status(200).json({
        ok: true,
        pushEnabled: true,
        pushProvider: 'onesignal',
        onesignalAppId,
        hasOneSignalRestApiKey: verified.hasOneSignalRestApiKey,
        onesignalKeyVerified: verified.keyVerified,
        onesignalStatusCode: verified.statusCode,
        onesignalStatusMessage: verified.statusMessage,
      });
      return;
    }

    // 3. POST /api/push/register
    if (action === 'register' && req.method === 'POST') {
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      const subscriberId = String(body.subscriberId || body.token || `sub_${Date.now()}`);
      if (url && key) {
        await fetch(`${url}/rest/v1/push_subscriptions`, {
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
        const rows = await fetchRows(url, key, 'push_subscriptions?select=id&enabled=eq.true');
        subCount = rows.length;
      }
      const verified = await verifyOneSignalConnection(
        onesignalAppId,
        onesignalRestApiKey,
        matchedKeyEnvVar
      );
      const effectiveSubs = Math.max(subCount, verified.messageablePlayers ?? verified.players ?? 0);
      res.status(200).json({
        ok: true,
        config: {
          pushEnabled: true,
          pushProvider: 'onesignal',
          onesignalAppId,
          hasOneSignalRestApiKey: verified.hasOneSignalRestApiKey,
          onesignalKeyVerified: verified.keyVerified,
          onesignalStatusCode: verified.statusCode,
          onesignalStatusMessage: verified.statusMessage,
          onesignalPlayers: verified.messageablePlayers ?? verified.players,
          registeredCount: effectiveSubs,
          webPushSubscriberCount: effectiveSubs,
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
        await fetch(`${url}/rest/v1/push_logs?id=not.is.null`, {
          method: 'DELETE',
          headers: { apikey: key, Authorization: `Bearer ${key}` },
        });
      }
      res.status(200).json({ ok: true, clearedCount: 0 });
      return;
    }

    // 7. POST /api/push/send-push or /api/push/custom-send (also handles rewritten /api/send-push)
    if (
      (action === 'send-push' || action === 'custom-send' || segments.length === 0) &&
      req.method === 'POST'
    ) {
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

      // Look up targeted OneSignal IDs from Supabase push_subscriptions if targetVendorId / targetOwnerId provided
      const targetVendorId = typeof body.targetVendorId === 'string' ? body.targetVendorId.trim() : '';
      const targetOwnerId = typeof body.targetOwnerId === 'string' ? body.targetOwnerId.trim() : '';
      if (subIdSet.size === 0 && (targetVendorId || targetOwnerId) && url && key) {
        const rows = await fetchRows(url, key, 'push_subscriptions?select=onesignal_id,subscriber_id,owner_id,role,enabled&enabled=eq.true');
        for (const r of rows as Array<Record<string, unknown>>) {
          const rOwner = String(r.owner_id || '').trim();
          const osId = String(r.onesignal_id || r.subscriber_id || '').trim();
          if (
            osId &&
            !osId.startsWith('web_') &&
            ((targetVendorId && rOwner === targetVendorId) || (targetOwnerId && rOwner === targetOwnerId))
          ) {
            subIdSet.add(osId);
          }
        }
      }

      const subscriptionIds = Array.from(subIdSet).slice(0, 2000);
      const audience = typeof body.audience === 'string' ? body.audience.trim().toLowerCase() : 'all';
      const rawUrl =
        typeof body.targetUrl === 'string'
          ? body.targetUrl
          : typeof body.url === 'string'
            ? body.url
            : '/';
      const relPath = rawUrl.startsWith('/') && !rawUrl.startsWith('//') ? rawUrl.slice(0, 300) : '/';
      const rawImg = typeof body.imageUrl === 'string' ? body.imageUrl : '';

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
      } else if (audience === 'admins' || audience === 'admin') {
        osPayload.filters = [{ field: 'tag', key: 'role', relation: '=', value: 'admin' }];
      } else {
        osPayload.included_segments = ['Total Subscriptions'];
      }

      const osResp = await fetchOneSignalWithAuthFallback(
        'https://api.onesignal.com/notifications',
        onesignalRestApiKey,
        { method: 'POST', body: JSON.stringify(osPayload) }
      );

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
          errorCode: osResp.status === 401 || osResp.status === 403 ? 'key_verification_failed' : 'onesignal_api_error',
          error: errMsg,
        });
        return;
      }

      const recipients = Number(osData.recipients) || subscriptionIds.length || 0;
      res.status(200).json({
        ok: true,
        success: true,
        notificationId: osData.id || undefined,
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
    res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Push server error.',
    });
  }
}
