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

function sanitizeText(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, maxLen);
}

function maskAcct(raw: string): string {
  const d = raw.replace(/\D/g, '');
  if (!d) return '';
  if (d.length <= 4) return d;
  return `****${d.slice(-4)}`;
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
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const oldBankObj = (body.oldBank && typeof body.oldBank === 'object' ? body.oldBank : null) as Record<string, unknown> | null;
    const newBankObj = (body.newBank && typeof body.newBank === 'object' ? body.newBank : {}) as Record<string, unknown>;

    const entry = {
      id: `bnk_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      vendorId: sanitizeText(body.vendorId, 120),
      vendorName: sanitizeText(body.vendorName, 140) || 'Vendor',
      stallId: sanitizeText(body.stallId, 120) || undefined,
      changedById: sanitizeText(body.changedById, 120) || 'unknown',
      changedByName: sanitizeText(body.changedByName, 120) || 'Unknown',
      changedByRole:
        body.changedByRole === 'admin' ? 'admin' : body.changedByRole === 'owner' ? 'owner' : 'vendor',
      oldBank: oldBankObj
        ? {
            bankName: sanitizeText(oldBankObj.bankName, 100),
            accountNumber: maskAcct(sanitizeText(oldBankObj.accountNumber, 30)),
            accountName: sanitizeText(oldBankObj.accountName, 120),
          }
        : null,
      newBank: {
        bankName: sanitizeText(newBankObj.bankName, 100),
        accountNumber: maskAcct(sanitizeText(newBankObj.accountNumber, 30)),
        accountName: sanitizeText(newBankObj.accountName, 120),
      },
      createdAtMs: Date.now(),
    };

    const { url, key } = getSupabaseCreds();
    if (url && key) {
      await fetch(`${url}/rest/v1/bank_change_logs`, {
        method: 'POST',
        headers: {
          apikey: key,
          Authorization: `Bearer ${key}`,
          'Content-Type': 'application/json',
          Prefer: 'return=minimal',
        },
        body: JSON.stringify({
          id: entry.id,
          vendor_id: entry.vendorId,
          vendor_name: entry.vendorName,
          stall_id: entry.stallId || null,
          changed_by_id: entry.changedById,
          changed_by_name: entry.changedByName,
          changed_by_role: entry.changedByRole,
          old_bank: entry.oldBank,
          new_bank: entry.newBank,
          created_at: new Date(entry.createdAtMs).toISOString(),
        }),
      }).catch(() => {});
    }

    res.status(201).json({ ok: true, entry });
  } catch (err) {
    console.error('[POST /api/security/bank-change Error]', err);
    res.status(500).json({ ok: false, error: 'Unable to record bank change log.' });
  }
}
