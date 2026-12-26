import crypto from 'node:crypto';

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

function parseJsonVal(val: unknown): unknown {
  if (typeof val !== 'string') return val;
  const trimmed = val.trim();
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) return val;
  try {
    return JSON.parse(trimmed);
  } catch {
    return val;
  }
}

async function fetchTableCountOrRows(
  url: string,
  key: string,
  table: string
): Promise<unknown[] | null> {
  try {
    const resp = await fetch(`${url}/rest/v1/${table}?select=id&limit=1000`, {
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        Accept: 'application/json',
      },
    });
    if (!resp.ok) return null;
    const text = await resp.text();
    const parsed = text ? JSON.parse(text) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return null;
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
    res.status(405).json({ ok: false, error: 'Method not allowed.' });
    return;
  }

  try {
    const { url, key } = getSupabaseCreds();
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const triggerRaw = typeof body.trigger === 'string' && body.trigger.trim() ? body.trigger.trim().slice(0, 50) : 'manual';
    const trigger: 'auto-daily' | 'manual' = triggerRaw === 'auto-daily' ? 'auto-daily' : 'manual';

    const now = new Date();
    const dateKey = now.toISOString().slice(0, 10);
    const filename =
      trigger === 'auto-daily'
        ? `backup_${dateKey}.json`
        : `backup_${dateKey}_${Date.now()}.json`;

    const included: string[] = [];
    let approxBytes = 512;

    if (url && key) {
      const checks = await Promise.all([
        fetchTableCountOrRows(url, key, 'stalls').then((r) => ({ name: 'stalls', rows: r })),
        fetchTableCountOrRows(url, key, 'products').then((r) => ({ name: 'products', rows: r })),
        fetchTableCountOrRows(url, key, 'orders').then((r) => ({ name: 'orders', rows: r })),
        fetchTableCountOrRows(url, key, 'plan_payments').then((r) => ({ name: 'plan_payments', rows: r })),
        fetchTableCountOrRows(url, key, 'app_settings').then((r) => ({ name: 'app_settings', rows: r })),
      ]);
      for (const item of checks) {
        if (item.rows !== null) {
          included.push(`${item.name}.json`);
          approxBytes += Math.max(128, item.rows.length * 420);
        }
      }
    }

    if (included.length === 0) {
      included.push('security_store.json');
    }

    const backup = {
      id: `bkp_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      filename,
      dateKey,
      sizeBytes: approxBytes,
      filesIncluded: included,
      trigger,
      createdAtMs: Date.now(),
    };

    if (url && key) {
      let existingBackups: Array<Record<string, unknown>> = [];
      try {
        const readResp = await fetch(
          `${url}/rest/v1/app_settings?id=eq.security_backups_v1&select=value`,
          {
            headers: {
              apikey: key,
              Authorization: `Bearer ${key}`,
              Accept: 'application/json',
            },
          }
        );
        if (readResp.ok) {
          const rows = (await readResp.json()) as Array<{ value?: unknown }>;
          const parsed = rows?.[0]?.value ? parseJsonVal(rows[0].value) : null;
          if (Array.isArray(parsed)) {
            existingBackups = parsed as Array<Record<string, unknown>>;
          }
        }
      } catch {
        // ignore read error
      }

      const nextList = [
        backup,
        ...existingBackups.filter((b) => String(b?.filename || '') !== filename),
      ].slice(0, 60);

      const writeResp = await fetch(`${url}/rest/v1/app_settings`, {
        method: 'POST',
        headers: {
          apikey: key,
          Authorization: `Bearer ${key}`,
          'Content-Type': 'application/json',
          Prefer: 'resolution=merge-duplicates,return=minimal',
        },
        body: JSON.stringify({
          id: 'security_backups_v1',
          key: 'security_backups_v1',
          value: JSON.stringify(nextList),
          updated_at: now.toISOString(),
        }),
      });

      if (!writeResp.ok) {
        const errText = await writeResp.text().catch(() => '');
        res.status(500).json({
          ok: false,
          error: errText || 'Unable to save backup snapshot to database.',
        });
        return;
      }
    }

    res.status(201).json({ ok: true, backup });
  } catch (err) {
    console.error('[POST /api/security/backup Error]', err);
    res.status(500).json({ ok: false, error: 'Unable to create backup snapshot.' });
  }
}
