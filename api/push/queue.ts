interface ServerlessRequest {
  method?: string;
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

async function loadQueueStateFromSupabase(): Promise<typeof DEFAULT_QUEUE_STATE> {
  const supabaseUrl = cleanEnv(process.env.SUPABASE_URL) || cleanEnv(process.env.VITE_SUPABASE_URL);
  const supabaseKey =
    cleanEnv(process.env.SUPABASE_SERVICE_ROLE_KEY) ||
    cleanEnv(process.env.SUPABASE_ANON_KEY) ||
    cleanEnv(process.env.VITE_SUPABASE_ANON_KEY);
  if (!supabaseUrl || !supabaseKey) {
    return { ...DEFAULT_QUEUE_STATE };
  }
  try {
    const resp = await fetch(
      `${supabaseUrl.replace(/\/+$/, '')}/rest/v1/app_settings?id=eq.push_queue_state_v1&select=value`,
      {
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
          Accept: 'application/json',
        },
      }
    );
    if (!resp.ok) return { ...DEFAULT_QUEUE_STATE };
    const rows = (await resp.json()) as Array<{ value?: unknown }>;
    if (Array.isArray(rows) && rows[0]?.value && typeof rows[0].value === 'object') {
      return { ...DEFAULT_QUEUE_STATE, ...(rows[0].value as Record<string, unknown>) };
    }
  } catch {
    // fall back to default state JSON
  }
  return { ...DEFAULT_QUEUE_STATE };
}

export default async function handler(req: ServerlessRequest, res: ServerlessResponse) {
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.setHeader('Content-Type', 'application/json');

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  if (req.method !== 'GET') {
    res.status(405).json({ ok: false, error: 'Method not allowed. Use GET.' });
    return;
  }

  try {
    const queueState = await loadQueueStateFromSupabase();
    res.status(200).json({ ok: true, queueState });
  } catch (err) {
    res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to fetch push queue.',
    });
  }
}
