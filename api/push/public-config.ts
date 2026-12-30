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

function cleanEnv(val: string | undefined): string {
  if (typeof val !== 'string') return '';
  return val.trim().replace(/^[`"'(\s]+|[`"'),;\s]+$/g, '').trim();
}

function resolvePushEnvCredentials() {
  const onesignalAppId =
    cleanEnv(process.env.ONESIGNAL_APP_ID) ||
    cleanEnv(process.env.VITE_ONESIGNAL_APP_ID) ||
    cleanEnv(process.env.NEXT_PUBLIC_ONESIGNAL_APP_ID) ||
    cleanEnv(process.env.ONE_SIGNAL_APP_ID);

  const candidateKeyNames = [
    'ONESIGNAL_REST_API_KEY',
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

  const vapidPublicKey =
    cleanEnv(process.env.VAPID_PUBLIC_KEY) ||
    cleanEnv(process.env.VITE_VAPID_PUBLIC_KEY);
  const vapidPrivateKey = cleanEnv(process.env.VAPID_PRIVATE_KEY);

  return {
    onesignalAppId,
    onesignalRestApiKey,
    vapidPublicKey,
    vapidPrivateKey,
  };
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs = 6000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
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

    if (req.method && req.method !== 'GET' && req.method !== 'HEAD') {
      res.status(405).json({
        ok: false,
        configured: false,
        error: 'Method not allowed. Use GET.',
      });
      return;
    }

    const { onesignalAppId, onesignalRestApiKey, vapidPublicKey, vapidPrivateKey } =
      resolvePushEnvCredentials();

    const hasAppId = Boolean(onesignalAppId);
    const hasRestKey = Boolean(onesignalRestApiKey);
    const vapidReady = Boolean(vapidPublicKey && vapidPrivateKey);

    let keyVerified = false;
    let statusCode: 'connected' | 'env_var_missing' | 'key_verification_failed' | 'network_error' =
      'env_var_missing';
    let statusMessage = '';
    let onesignalPlayers: number | undefined;

    if (!hasAppId) {
      statusCode = 'env_var_missing';
      statusMessage = 'ENV_VAR_MISSING: ONESIGNAL_APP_ID is not set in server environment variables.';
    } else if (!hasRestKey) {
      statusCode = 'env_var_missing';
      statusMessage =
        'ENV_VAR_MISSING: ONESIGNAL_REST_API_KEY is not set in server environment variables.';
    } else {
      try {
        const primaryScheme = onesignalRestApiKey.startsWith('os_v2_') ? 'Key' : 'Basic';
        const secondaryScheme = primaryScheme === 'Key' ? 'Basic' : 'Key';
        const checkUrl = `https://api.onesignal.com/apps/${encodeURIComponent(onesignalAppId)}`;
        let checkResp = await fetchWithTimeout(checkUrl, {
          headers: {
            'Content-Type': 'application/json',
            Authorization: `${primaryScheme} ${onesignalRestApiKey}`,
          },
        });
        if (checkResp.status === 401 || checkResp.status === 403) {
          checkResp = await fetchWithTimeout(checkUrl, {
            headers: {
              'Content-Type': 'application/json',
              Authorization: `${secondaryScheme} ${onesignalRestApiKey}`,
            },
          });
        }

        const data = (await checkResp.json().catch(() => ({}))) as Record<string, unknown>;
        if (checkResp.ok) {
          keyVerified = true;
          statusCode = 'connected';
          statusMessage = `Connected to OneSignal app ${String(data.name || onesignalAppId)}.`;
          if (typeof data.messageable_players === 'number') {
            onesignalPlayers = data.messageable_players;
          } else if (typeof data.players === 'number') {
            onesignalPlayers = data.players;
          }
        } else {
          keyVerified = false;
          statusCode = 'key_verification_failed';
          statusMessage = `KEY_VERIFICATION_FAILED: OneSignal returned status ${checkResp.status}.`;
        }
      } catch (err) {
        keyVerified = false;
        statusCode = 'network_error';
        statusMessage = `NETWORK_ERROR: Unable to reach api.onesignal.com (${
          err instanceof Error ? err.message : 'request failed'
        }).`;
      }
    }

    // Never return ONESIGNAL_REST_API_KEY or VAPID_PRIVATE_KEY.
    // VAPID is strictly optional; production push uses OneSignal only.
    const onesignalConfigured = hasAppId && hasRestKey;
    res.status(200).json({
      ok: true,
      configured: onesignalConfigured,
      appId: onesignalAppId,
      pushEnabled: onesignalConfigured,
      pushProvider: 'onesignal',
      onesignalAppId,
      vapidPublicKey: vapidPublicKey || '',
      fcmVapidKey: '',
      hasOneSignalRestApiKey: hasRestKey,
      onesignalKeyVerified: keyVerified,
      onesignalStatusCode: statusCode,
      onesignalStatusMessage: statusMessage,
      onesignalPlayers,
      registeredCount: onesignalPlayers ?? 0,
      webPushSubscriberCount: onesignalPlayers ?? 0,
      vapidReady,
      vapidOptional: true,
      envConfigured: {
        ONESIGNAL_APP_ID: hasAppId,
        ONESIGNAL_REST_API_KEY: hasRestKey,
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
        err instanceof Error ? err.message : 'Unexpected server error reading push config.',
      registeredCount: 0,
      webPushSubscriberCount: 0,
      vapidReady: false,
    });
  }
}
