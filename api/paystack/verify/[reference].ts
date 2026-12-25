interface ServerlessRequest {
  method?: string;
  query?: Record<string, string | string[] | undefined>;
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

  const rawRef = req.query?.reference;
  const reference = Array.isArray(rawRef) ? String(rawRef[0] || '') : String(rawRef || '');
  const cleanRef = reference.trim();
  const secretKey = cleanEnv(process.env.PAYSTACK_SECRET_KEY);

  if (!secretKey) {
    res.status(200).json({
      ok: false,
      verified: false,
      status: 'pending',
      reference: cleanRef,
      message: 'We dey confirm your payment, refresh in few seconds.',
    });
    return;
  }

  try {
    const resp = await fetch(
      `https://api.paystack.co/transaction/verify/${encodeURIComponent(cleanRef)}`,
      { headers: { Authorization: `Bearer ${secretKey}` } }
    );
    const json = (await resp.json()) as {
      status?: boolean;
      message?: string;
      data?: Record<string, unknown>;
    };
    const txStatus = String(json.data?.status || '').toLowerCase();
    if (resp.ok && json.status && txStatus === 'success') {
      res.status(200).json({
        ok: true,
        verified: true,
        status: 'success',
        reference: cleanRef,
        amountNaira: Number(json.data?.amount || 0) / 100,
      });
      return;
    }
    res.status(200).json({
      ok: false,
      verified: false,
      status: txStatus || 'pending',
      reference: cleanRef,
      message: 'We dey confirm your payment, refresh in few seconds.',
    });
  } catch {
    res.status(200).json({
      ok: false,
      verified: false,
      status: 'pending',
      reference: cleanRef,
      message: 'We dey confirm your payment, refresh in few seconds.',
    });
  }
}
