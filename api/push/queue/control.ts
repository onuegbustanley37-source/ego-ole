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

interface QueueItem {
  id: string;
  type: 'new_product' | 'product_update' | 'scheduled' | 'general';
  title: string;
  message: string;
  audience: string;
  vendorId?: string;
  vendorName?: string;
  location?: string;
  status: 'waiting' | 'paused' | 'sent' | 'cancelled' | 'failed';
  scheduledFor: string;
  createdAtMs: number;
  reason?: string;
}

interface QueueState {
  allProductPushPaused: boolean;
  newProductPushPaused: boolean;
  productUpdatePushPaused: boolean;
  scheduledPushPaused: boolean;
  emergencyStopped: boolean;
  pausedVendorIds: string[];
  pausedLocations: string[];
  queueLogs: Array<Record<string, unknown>>;
  items: QueueItem[];
}

const DEFAULT_QUEUE_STATE: QueueState = {
  allProductPushPaused: false,
  newProductPushPaused: false,
  productUpdatePushPaused: false,
  scheduledPushPaused: false,
  emergencyStopped: false,
  pausedVendorIds: [],
  pausedLocations: [],
  queueLogs: [],
  items: [],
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

async function loadQueueState(): Promise<QueueState> {
  const { supabaseUrl, supabaseKey } = getSupabaseCreds();
  if (!supabaseUrl || !supabaseKey) return { ...DEFAULT_QUEUE_STATE };
  try {
    const resp = await fetch(
      `${supabaseUrl}/rest/v1/app_settings?id=eq.push_queue_state_v1&select=value`,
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
      return { ...DEFAULT_QUEUE_STATE, ...(rows[0].value as Partial<QueueState>) };
    }
  } catch {
    // ignore
  }
  return { ...DEFAULT_QUEUE_STATE };
}

async function saveQueueState(state: QueueState): Promise<void> {
  const { supabaseUrl, supabaseKey } = getSupabaseCreds();
  if (!supabaseUrl || !supabaseKey) return;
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
        value: state,
        updated_at: new Date().toISOString(),
      }),
    });
  } catch {
    // ignore
  }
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

    const action = typeof body.action === 'string' ? body.action.trim().toLowerCase() : '';
    const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 300) : '';
    const adminName = typeof body.adminName === 'string' ? body.adminName.trim().slice(0, 100) : 'Admin';
    const vendorId = typeof body.vendorId === 'string' ? body.vendorId.trim() : '';
    const location = typeof body.location === 'string' ? body.location.trim() : '';

    if (!action) {
      res.status(400).json({ ok: false, error: 'Push control action is required.' });
      return;
    }

    const st = await loadQueueState();
    let scope = 'general';

    if (action === 'pause_all_product') {
      st.allProductPushPaused = true;
      scope = 'All Product Push';
    } else if (action === 'resume_all_product') {
      st.allProductPushPaused = false;
      scope = 'All Product Push';
    } else if (action === 'pause_new_product') {
      st.newProductPushPaused = true;
      scope = 'New Product Push';
    } else if (action === 'resume_new_product') {
      st.newProductPushPaused = false;
      scope = 'New Product Push';
    } else if (action === 'pause_update_product') {
      st.productUpdatePushPaused = true;
      scope = 'Product Update Push';
    } else if (action === 'resume_update_product') {
      st.productUpdatePushPaused = false;
      scope = 'Product Update Push';
    } else if (action === 'pause_scheduled') {
      st.scheduledPushPaused = true;
      scope = 'Scheduled Push';
    } else if (action === 'resume_scheduled') {
      st.scheduledPushPaused = false;
      scope = 'Scheduled Push';
    } else if (action === 'emergency_stop') {
      st.emergencyStopped = true;
      scope = 'Emergency Stop All Push';
    } else if (action === 'resume_emergency') {
      st.emergencyStopped = false;
      st.allProductPushPaused = false;
      st.newProductPushPaused = false;
      st.productUpdatePushPaused = false;
      st.scheduledPushPaused = false;
      scope = 'Resume All Push';
    } else if (action === 'pause_vendor' && vendorId) {
      if (!st.pausedVendorIds.includes(vendorId)) st.pausedVendorIds.push(vendorId);
      scope = `Vendor: ${vendorId}`;
    } else if (action === 'resume_vendor' && vendorId) {
      st.pausedVendorIds = st.pausedVendorIds.filter((v) => v !== vendorId);
      scope = `Vendor: ${vendorId}`;
    } else if (action === 'pause_location' && location) {
      if (!st.pausedLocations.includes(location)) st.pausedLocations.push(location);
      scope = `Location: ${location}`;
    } else if (action === 'resume_location' && location) {
      st.pausedLocations = st.pausedLocations.filter((l) => l.toLowerCase() !== location.toLowerCase());
      scope = `Location: ${location}`;
    }

    st.items = st.items.map((item) => {
      const isProduct = item.type === 'new_product' || item.type === 'product_update';
      const isNew = item.type === 'new_product';
      const isUpd = item.type === 'product_update';
      const isSched = item.type === 'scheduled';
      const vendorPaused = item.vendorId && st.pausedVendorIds.includes(item.vendorId);
      const locPaused =
        item.location && st.pausedLocations.some((l) => l.toLowerCase() === item.location?.toLowerCase());

      const shouldPause =
        st.emergencyStopped ||
        vendorPaused ||
        locPaused ||
        (isProduct && st.allProductPushPaused) ||
        (isNew && st.newProductPushPaused) ||
        (isUpd && st.productUpdatePushPaused) ||
        (isSched && st.scheduledPushPaused);

      if (item.status === 'waiting' || item.status === 'paused') {
        return { ...item, status: shouldPause ? 'paused' : 'waiting' };
      }
      return item;
    });

    st.queueLogs.unshift({
      id: `qlog_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      action,
      scope,
      reason: reason || undefined,
      adminName,
      createdAtMs: Date.now(),
    });
    st.queueLogs = st.queueLogs.slice(0, 100);

    await saveQueueState(st);
    res.status(200).json({ ok: true, queueState: st });
  } catch (err) {
    res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Control action failed.',
    });
  }
}
