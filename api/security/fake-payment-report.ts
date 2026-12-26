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
    const orderId = sanitizeText(body.orderId, 120);
    if (!orderId) {
      res.status(400).json({ ok: false, error: 'Order ID is required.' });
      return;
    }

    const entry = {
      id: `fpr_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      orderId,
      orderCode: sanitizeText(body.orderCode, 60) || orderId,
      stallId: sanitizeText(body.stallId, 120),
      stallName: sanitizeText(body.stallName, 140) || 'Stall',
      vendorId: sanitizeText(body.vendorId, 120),
      vendorName: sanitizeText(body.vendorName, 140) || 'Vendor',
      buyerName: sanitizeText(body.buyerName, 120) || 'Buyer',
      buyerPhone: sanitizeText(body.buyerPhone, 40),
      amount: Number.isFinite(Number(body.amount)) ? Math.max(0, Number(body.amount)) : 0,
      reason: sanitizeText(body.reason, 400) || 'No credit alert received for claimed transfer.',
      status: 'open' as const,
      createdAtMs: Date.now(),
    };

    const { url, key } = getSupabaseCreds();
    if (url && key) {
      await fetch(`${url}/rest/v1/fake_payment_reports`, {
        method: 'POST',
        headers: {
          apikey: key,
          Authorization: `Bearer ${key}`,
          'Content-Type': 'application/json',
          Prefer: 'return=minimal',
        },
        body: JSON.stringify({
          id: entry.id,
          order_id: entry.orderId,
          order_code: entry.orderCode,
          stall_id: entry.stallId,
          stall_name: entry.stallName,
          vendor_id: entry.vendorId,
          vendor_name: entry.vendorName,
          buyer_name: entry.buyerName,
          buyer_phone: entry.buyerPhone,
          amount: entry.amount,
          reason: entry.reason,
          status: 'open',
          created_at: new Date(entry.createdAtMs).toISOString(),
        }),
      }).catch(() => {});
    }

    res.status(201).json({ ok: true, entry });
  } catch (err) {
    console.error('[POST /api/security/fake-payment-report Error]', err);
    res.status(500).json({ ok: false, error: 'Unable to submit fake payment report.' });
  }
}
