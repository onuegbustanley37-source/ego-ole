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

const DEFAULT_QUEUE_STATE = {
  allProductPushPaused: false,
  newProductPushPaused: false,
  productUpdatePushPaused: false,
  scheduledPushPaused: false,
  emergencyStopped: false,
  pausedVendorIds: [] as string[],
  pausedLocations: [] as string[],
  queueLogs: [] as Array<Record<string, unknown>>,
  items: [] as Array<Record<string, unknown>>,
};

function cleanEnv(value: string | undefined): string {
  if (typeof value !== 'string') return '';
  return value.trim().replace(/^[`"'(\s]+|[`"'),;\s]+$/g, '').trim();
}

function getSupabaseCreds() {
  const supabaseUrl = cleanEnv(process.env.SUPABASE_URL) || cleanEnv(process.env.VITE_SUPABASE_URL);
  const supabaseKey =
    cleanEnv(process.env.SUPABASE_SERVICE_ROLE_KEY) ||
    cleanEnv(process.env.SUPABASE_ANON_KEY) ||
    cleanEnv(process.env.VITE_SUPABASE_ANON_KEY);
  return { supabaseUrl: supabaseUrl.replace(/\/+$/, ''), supabaseKey };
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

    const adminName = typeof body.adminName === 'string' ? body.adminName.trim() : 'Admin';
    const reason = typeof body.reason === 'string' ? body.reason.trim() : 'Queue cleared';

    const { supabaseUrl, supabaseKey } = getSupabaseCreds();
    let st = { ...DEFAULT_QUEUE_STATE };

    if (supabaseUrl && supabaseKey) {
      try {
        const readResp = await fetch(
          `${supabaseUrl}/rest/v1/app_settings?id=eq.push_queue_state_v1&select=value`,
          {
            headers: {
              apikey: supabaseKey,
              Authorization: `Bearer ${supabaseKey}`,
              Accept: 'application/json',
            },
          }
        );
        if (readResp.ok) {
          const rows = (await readResp.json()) as Array<{ value?: unknown }>;
          if (Array.isArray(rows) && rows[0]?.value && typeof rows[0].value === 'object') {
            st = { ...DEFAULT_QUEUE_STATE, ...(rows[0].value as Record<string, unknown>) };
          }
        }
      } catch {
        // ignore
      }
    }

    st.items = [];
    st.queueLogs.unshift({
      id: `qlog_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      action: 'clear_queue',
      scope: 'Queue',
      reason,
      adminName,
      createdAtMs: Date.now(),
    });
    st.queueLogs = st.queueLogs.slice(0, 100);

    if (supabaseUrl && supabaseKey) {
      try {
        await fetch(`${supabaseUrl}/rest/v1/app_settings`, {
          method: 'POST',
          headers: {
            apikey: supabaseKey,
            Authorization: `Bearer ${supabaseKey}`,
            'Content-Type': 'application/json',
            Prefer: 'resolution=merge-duplicates',
          },
          body: JSON.stringify({
            id: 'push_queue_state_v1',
            value: st,
            updated_at: new Date().toISOString(),
          }),
        });
      } catch {
        // ignore
      }
    }

    res.status(200).json({ ok: true, queueState: st });
  } catch (err) {
    res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Clear queue failed.',
    });
  }
}
