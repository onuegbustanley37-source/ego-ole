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

export default function handler(req: ServerlessRequest, res: ServerlessResponse) {
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.setHeader('Content-Type', 'application/json');
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  const secretKey = cleanEnv(process.env.PAYSTACK_SECRET_KEY);
  const publicKey =
    cleanEnv(process.env.PAYSTACK_PUBLIC_KEY) ||
    cleanEnv(process.env.VITE_PAYSTACK_PUBLIC_KEY);
  const configured = Boolean(secretKey && publicKey);
  const mode = !configured
    ? 'unconfigured'
    : publicKey.startsWith('pk_live_') && secretKey.startsWith('sk_live_')
      ? 'live'
      : 'test';

  res.status(200).json({
    ok: true,
    configured,
    publicKey,
    mode,
  });
}
