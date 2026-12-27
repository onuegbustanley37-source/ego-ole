// Client-side Paystack helper (NEVER contains or requests PAYSTACK_SECRET_KEY).
// All payment initialization and verification go through /api/paystack/* server routes.

declare global {
  interface Window {
    PaystackPop?: {
      setup: (options: {
        key: string;
        email: string;
        amount: number;
        currency?: string;
        ref: string;
        metadata?: Record<string, unknown>;
        channels?: string[];
        callback: (response: { reference: string; status?: string }) => void;
        onClose: () => void;
      }) => { openIframe: () => void };
    };
  }
}

export function loadPaystackScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined') {
      resolve(false);
      return;
    }
    if (window.PaystackPop) {
      resolve(true);
      return;
    }
    const existing = document.querySelector(
      'script[src="https://js.paystack.co/v1/inline.js"]'
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(Boolean(window.PaystackPop)));
      existing.addEventListener('error', () => resolve(false));
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://js.paystack.co/v1/inline.js';
    script.async = true;
    script.onload = () => resolve(Boolean(window.PaystackPop));
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export interface PaystackClientConfig {
  ok: boolean;
  configured: boolean;
  publicKey: string;
  mode: 'test' | 'live' | 'unconfigured';
}

export interface PaystackInitializeRequest {
  purpose: 'order' | 'plan';
  email: string;
  amountNaira: number;
  reference?: string;
  orderId?: string;
  orderCode?: string;
  planId?: string;
  planName?: string;
  vendorId?: string;
  customer?: string;
  productPrice?: number;
  deliveryFee?: number;
  commission3Percent?: number;
  paymentType?: string;
  metadata?: Record<string, unknown>;
}

export interface PaystackInitializeResponse {
  ok: boolean;
  authorization_url?: string;
  access_code?: string;
  reference: string;
  publicKey: string;
  mode: 'test' | 'live';
  amountKobo: number;
  expectedGrossNaira: number;
  error?: string;
}

export interface PaystackVerifyResponse {
  ok: boolean;
  verified: boolean;
  alreadyProcessed?: boolean;
  status: string;
  reference: string;
  amountNaira?: number;
  purpose?: 'order' | 'plan';
  orderId?: string;
  orderCode?: string;
  planId?: string;
  ledger?: Record<string, unknown> | null;
  message?: string;
  error?: string;
}

export const FRIENDLY_PAYMENT_CONFIRM_MSG =
  'Confirming your payment, please refresh in a few seconds.';

async function safeParseJsonResponse<T>(
  res: Response
): Promise<{ ok: boolean; data: Partial<T> | null }> {
  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  const text = await res.text().catch(() => '');
  if (!text.trim()) {
    return { ok: false, data: null };
  }
  const looksLikeJson =
    contentType.includes('application/json') ||
    text.trim().startsWith('{') ||
    text.trim().startsWith('[');
  if (!looksLikeJson) {
    return { ok: false, data: null };
  }
  try {
    return { ok: true, data: JSON.parse(text) as Partial<T> };
  } catch {
    return { ok: false, data: null };
  }
}

export async function fetchPaystackConfig(): Promise<PaystackClientConfig> {
  try {
    const res = await fetch('/api/paystack/config', { cache: 'no-store' });
    const parsed = await safeParseJsonResponse<PaystackClientConfig>(res);
    const data = parsed.data || {};
    return {
      ok: Boolean(parsed.ok && data.ok),
      configured: Boolean(data.configured),
      publicKey: typeof data.publicKey === 'string' ? data.publicKey : '',
      mode:
        data.mode === 'live' || data.mode === 'test'
          ? data.mode
          : 'unconfigured',
    };
  } catch {
    return {
      ok: false,
      configured: false,
      publicKey: '',
      mode: 'unconfigured',
    };
  }
}

export async function initializePaystackTransaction(
  payload: PaystackInitializeRequest
): Promise<PaystackInitializeResponse> {
  let res: Response;
  try {
    res = await fetch('/api/paystack/initialize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new Error(FRIENDLY_PAYMENT_CONFIRM_MSG);
  }
  const parsed = await safeParseJsonResponse<PaystackInitializeResponse>(res);
  const data = parsed.data || {};
  if (!parsed.ok || !res.ok || !data.ok || !data.reference || !data.publicKey) {
    throw new Error(
      typeof data.error === 'string' && data.error.trim()
        ? data.error
        : FRIENDLY_PAYMENT_CONFIRM_MSG
    );
  }
  return data as PaystackInitializeResponse;
}

export async function verifyPaystackTransaction(
  reference: string
): Promise<PaystackVerifyResponse> {
  const cleanRef = (reference || '').trim();
  if (!cleanRef) {
    throw new Error(FRIENDLY_PAYMENT_CONFIRM_MSG);
  }
  let res: Response;
  try {
    res = await fetch(
      `/api/paystack/verify/${encodeURIComponent(cleanRef)}`,
      { cache: 'no-store' }
    );
  } catch {
    return {
      ok: false,
      verified: false,
      status: 'pending',
      reference: cleanRef,
      message: FRIENDLY_PAYMENT_CONFIRM_MSG,
    };
  }
  const parsed = await safeParseJsonResponse<PaystackVerifyResponse>(res);
  if (!parsed.ok || !parsed.data) {
    return {
      ok: false,
      verified: false,
      status: 'pending',
      reference: cleanRef,
      message: FRIENDLY_PAYMENT_CONFIRM_MSG,
    };
  }
  const data = parsed.data;
  if (!res.ok && res.status >= 500) {
    return {
      ok: false,
      verified: false,
      status: 'pending',
      reference: cleanRef,
      message:
        typeof data.message === 'string' && data.message.trim()
          ? data.message
          : FRIENDLY_PAYMENT_CONFIRM_MSG,
      error:
        typeof data.error === 'string' && !/unexpected token|json/i.test(data.error)
          ? data.error
          : FRIENDLY_PAYMENT_CONFIRM_MSG,
    };
  }
  return {
    ok: Boolean(data.ok),
    verified: Boolean(data.verified),
    alreadyProcessed: Boolean(data.alreadyProcessed),
    status: data.status || (data.verified ? 'success' : 'pending'),
    reference: data.reference || cleanRef,
    amountNaira: data.amountNaira,
    purpose: data.purpose,
    orderId: data.orderId,
    orderCode: data.orderCode,
    planId: data.planId,
    ledger: data.ledger || null,
    message: data.message,
    error: data.error,
  };
}

export function normalizePaystackEmail(rawEmail?: string | null, phone?: string | null): string {
  const clean = (rawEmail || '').trim().toLowerCase();
  if (clean && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
    return clean;
  }
  const digits = (phone || '').replace(/\D/g, '').slice(-11) || 'customer';
  return `buyer_${digits}@egoole.market`;
}
