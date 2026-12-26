interface ServerlessRequest {
  method?: string;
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

export default async function handler(req: ServerlessRequest, res: ServerlessResponse) {
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.setHeader('Content-Type', 'application/json');

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  if (req.method !== 'GET') {
    res.status(405).json({ ok: false, error: 'Method not allowed.' });
    return;
  }

  try {
    const { url, key } = getSupabaseCreds();
    if (!url || !key) {
      res.status(200).json({ ok: true, backups: [] });
      return;
    }

    const resp = await fetch(
      `${url}/rest/v1/app_settings?id=eq.security_backups_v1&select=value`,
      {
        headers: {
          apikey: key,
          Authorization: `Bearer ${key}`,
          Accept: 'application/json',
        },
      }
    );
    if (!resp.ok) {
      res.status(200).json({ ok: true, backups: [] });
      return;
    }
    const rows = (await resp.json().catch(() => [])) as Array<{ value?: unknown }>;
    const parsed = rows?.[0]?.value ? parseJsonVal(rows[0].value) : [];
    res.status(200).json({ ok: true, backups: Array.isArray(parsed) ? parsed : [] });
  } catch (err) {
    console.error('[GET /api/security/backups Error]', err);
    res.status(500).json({ ok: false, error: 'Unable to load backups list.' });
  }
}
