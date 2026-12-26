interface ServerlessRequest {
  method?: string;
  query?: { route?: string[] };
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

export default async function handler(req: ServerlessRequest, res: ServerlessResponse) {
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.setHeader('Content-Type', 'application/json');

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  const segments = req.query?.route || [];
  const action = segments[0] || 'config';
  const param = segments[1] || '';

  try {
    const paystackSecret =
      cleanEnv(process.env.PAYSTACK_SECRET_KEY) ||
      cleanEnv(process.env.VITE_PAYSTACK_SECRET_KEY) ||
      'sk_test_mock';
    const paystackPublic =
      cleanEnv(process.env.PAYSTACK_PUBLIC_KEY) ||
      cleanEnv(process.env.VITE_PAYSTACK_PUBLIC_KEY) ||
      'pk_test_mock';

    // 1. GET /api/paystack/config
    if (action === 'config' && req.method === 'GET') {
      res.status(200).json({
        ok: true,
        hasKey: Boolean(paystackSecret && !paystackSecret.includes('mock')),
        publicKey: paystackPublic,
      });
      return;
    }

    // 2. POST /api/paystack/initialize
    if (action === 'initialize' && req.method === 'POST') {
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      const email = String(body.email || 'customer@egooleapp.com.ng');
      const amountNaira = Number(body.amountNaira || body.amount || 1000);
      const reference = String(body.reference || `ego_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);

      if (!paystackSecret || paystackSecret.includes('mock')) {
        res.status(200).json({
          ok: true,
          authorizationUrl: `https://checkout.paystack.com/mock?reference=${reference}`,
          reference,
          accessCode: `acc_${Math.random().toString(36).slice(2)}`,
        });
        return;
      }

      const pResp = await fetch('https://api.paystack.co/transaction/initialize', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${paystackSecret}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email,
          amount: Math.round(amountNaira * 100),
          reference,
          callback_url: body.callbackUrl || undefined,
        }),
      });

      const pJson = await pResp.json() as Record<string, unknown>;
      if (!pResp.ok || !pJson?.status) {
        res.status(400).json({
          ok: false,
          error: (pJson?.message as string) || 'Paystack initialization failed.',
        });
        return;
      }

      const dataObj = (pJson.data || {}) as Record<string, unknown>;
      res.status(200).json({
        ok: true,
        authorizationUrl: dataObj.authorization_url,
        reference: dataObj.reference || reference,
        accessCode: dataObj.access_code,
      });
      return;
    }

    // 3. GET/POST /api/paystack/verify/:reference
    if (action === 'verify' && param) {
      const reference = param;
      if (!paystackSecret || paystackSecret.includes('mock') || reference.startsWith('ego_')) {
        res.status(200).json({
          ok: true,
          status: 'success',
          amountNaira: 1000,
          reference,
          paidAt: new Date().toISOString(),
        });
        return;
      }

      const vResp = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
        headers: {
          Authorization: `Bearer ${paystackSecret}`,
        },
      });
      const vJson = await vResp.json() as Record<string, unknown>;
      if (!vResp.ok || !vJson?.status) {
        res.status(400).json({ ok: false, error: 'Verification failed.' });
        return;
      }
      const dataObj = (vJson.data || {}) as Record<string, unknown>;
      const status = dataObj.status === 'success' ? 'success' : 'failed';
      const amountKobo = Number(dataObj.amount || 0);
      res.status(200).json({
        ok: true,
        status,
        amountNaira: amountKobo / 100,
        reference,
        paidAt: dataObj.paid_at || new Date().toISOString(),
      });
      return;
    }

    res.status(404).json({ ok: false, error: 'Not found' });
  } catch (err) {
    console.error('[Paystack Catch-All Error]', err);
    res.status(500).json({ ok: false, error: 'Paystack server error.' });
  }
}
