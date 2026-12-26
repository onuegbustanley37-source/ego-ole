interface ServerlessRequest {
  method?: string;
  query?: Record<string, string | string[] | undefined>;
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

function sanitizeText(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, maxLen);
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
    const rawId = req.query?.id;
    const reportId = sanitizeText(Array.isArray(rawId) ? rawId[0] : rawId, 120);
    if (!reportId) {
      res.status(400).json({ ok: false, error: 'Report ID is required.' });
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const resolvedBy = sanitizeText(body.resolvedBy, 120) || 'Admin';
    const resolvedAtIso = new Date().toISOString();

    const { url, key } = getSupabaseCreds();
    if (!url || !key) {
      res.status(503).json({ ok: false, error: 'Database configuration missing on server.' });
      return;
    }

    const resp = await fetch(
      `${url}/rest/v1/fake_payment_reports?id=eq.${encodeURIComponent(reportId)}`,
      {
        method: 'PATCH',
        headers: {
          apikey: key,
          Authorization: `Bearer ${key}`,
          'Content-Type': 'application/json',
          Prefer: 'return=representation',
        },
        body: JSON.stringify({
          status: 'resolved',
          resolved_by: resolvedBy,
          resolved_at: resolvedAtIso,
        }),
      }
    );

    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      res.status(500).json({ ok: false, error: errText || 'Could not resolve report.' });
      return;
    }

    const rows = (await resp.json().catch(() => [])) as Array<Record<string, unknown>>;
    if (!Array.isArray(rows) || rows.length === 0) {
      res.status(404).json({ ok: false, error: 'Fake payment report not found.' });
      return;
    }

    res.status(200).json({ ok: true, entry: rows[0] });
  } catch (err) {
    console.error('[POST /api/security/fake-payment-report/[id]/resolve Error]', err);
    res.status(500).json({ ok: false, error: 'Could not resolve report.' });
  }
}
