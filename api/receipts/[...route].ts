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

export default async function handler(req: ServerlessRequest, res: ServerlessResponse) {
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.setHeader('Content-Type', 'application/json');

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  const segments = req.query?.route || [];
  const action = segments[0] || '';

  try {
    // 1. POST /api/receipts/issue-code
    if (action === 'issue-code' && req.method === 'POST') {
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      const code = `EGO-${Math.floor(100000 + Math.random() * 900000)}`;
      res.status(200).json({ ok: true, code, orderId: body.orderId || '' });
      return;
    }

    // 2. POST /api/receipts/verify
    if (action === 'verify' && req.method === 'POST') {
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      const code = String(body.code || '').trim();
      res.status(200).json({
        ok: true,
        valid: Boolean(code),
        message: code ? 'Verification code is valid.' : 'Please provide a verification code.',
      });
      return;
    }

    res.status(404).json({ ok: false, error: 'Not found' });
  } catch (err) {
    console.error('[Receipts Catch-All Error]', err);
    res.status(500).json({ ok: false, error: 'Receipts server error.' });
  }
}
