import crypto from 'node:crypto';

interface ServerlessRequest {
  method?: string;
  body?: Record<string, unknown> | string;
}

interface ServerlessResponse {
  status: (code: number) => ServerlessResponse;
  json: (data: unknown) => void;
  end: (body?: string) => void;
  setHeader: (name: string, value: string) => void;
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateVerificationCode(): string {
  const bytes = crypto.randomBytes(8);
  let raw = '';
  for (let i = 0; i < 8; i++) {
    raw += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return `${raw.slice(0, 4)}-${raw.slice(4, 8)}`;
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

function parseBody(body: ServerlessRequest['body']): Record<string, unknown> {
  if (!body) return {};
  if (typeof body === 'string') {
    try {
      return JSON.parse(body) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  return body;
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
    const body = parseBody(req.body);
    const orderId = String(body.orderId || '').trim();
    const orderCode = String(body.orderCode || '').trim();
    if (!orderId && !orderCode) {
      res.status(400).json({ ok: false, error: 'Order ID is required.' });
      return;
    }

    const { url, key } = getSupabaseCreds();
    const newCode = generateVerificationCode();

    if (!url || !key) {
      res.status(200).json({ ok: true, verificationCode: newCode, persisted: false });
      return;
    }

    const headers = {
      apikey: key,
      Authorization: `Bearer ${key}`,
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
    };

    const tables = ['orders', 'deliveries'];
    let existingRow: Record<string, unknown> | null = null;
    let foundTable = '';

    for (const table of tables) {
      if (orderId) {
        const resp = await fetch(
          `${url}/rest/v1/${table}?id=eq.${encodeURIComponent(orderId)}&select=*&limit=1`,
          { headers }
        );
        if (resp.ok) {
          const rows = (await resp.json()) as Array<Record<string, unknown>>;
          if (Array.isArray(rows) && rows[0]) {
            existingRow = rows[0];
            foundTable = table;
            break;
          }
        }
      }
      if (orderCode) {
        const resp = await fetch(
          `${url}/rest/v1/${table}?payload->>orderCode=eq.${encodeURIComponent(orderCode)}&select=*&limit=1`,
          { headers }
        );
        if (resp.ok) {
          const rows = (await resp.json()) as Array<Record<string, unknown>>;
          if (Array.isArray(rows) && rows[0]) {
            existingRow = rows[0];
            foundTable = table;
            break;
          }
        }
      }
    }

    if (existingRow) {
      const payload =
        existingRow.payload && typeof existingRow.payload === 'object'
          ? (existingRow.payload as Record<string, unknown>)
          : {};
      const existingCode = String(
        payload.verificationCode ||
          payload.verification_code ||
          existingRow.verificationCode ||
          existingRow.verification_code ||
          ''
      )
        .trim()
        .toUpperCase();
      if (/^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(existingCode)) {
        res.status(200).json({ ok: true, verificationCode: existingCode, alreadyIssued: true });
        return;
      }

      const nextPayload = { ...payload, verificationCode: newCode };
      const rowId = String(existingRow.id || orderId);
      for (const table of [foundTable, ...tables.filter((t) => t !== foundTable)]) {
        if (!table) continue;
        await fetch(`${url}/rest/v1/${table}?id=eq.${encodeURIComponent(rowId)}`, {
          method: 'PATCH',
          headers,
          body: JSON.stringify({ payload: nextPayload }),
        }).catch(() => {});
      }
      res.status(200).json({ ok: true, verificationCode: newCode, persisted: true });
      return;
    }

    res.status(200).json({ ok: true, verificationCode: newCode, persisted: false });
  } catch {
    res.status(500).json({
      ok: false,
      error: 'We dey confirm your payment, refresh in few seconds.',
    });
  }
}
