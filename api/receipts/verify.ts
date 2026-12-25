import crypto from 'node:crypto';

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

const INVALID_MSG = 'INVALID RECEIPT - This code no dey EGO OLE system. No release goods.';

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

function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '—';
  if (digits.length < 7) return `${digits.slice(0, 2)}***`;
  return `${digits.slice(0, 4)} *** ${digits.slice(-4)}`;
}

function constantTimeMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a.trim().toUpperCase(), 'utf8');
  const bufB = Buffer.from(b.trim().toUpperCase(), 'utf8');
  if (bufA.length !== bufB.length || bufA.length === 0) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function getQueryParam(req: ServerlessRequest, key: string): string {
  const val = req.query?.[key];
  if (Array.isArray(val)) return String(val[0] || '').trim();
  return String(val || '').trim();
}

export default async function handler(req: ServerlessRequest, res: ServerlessResponse) {
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.setHeader('Content-Type', 'application/json');

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  if (req.method !== 'GET') {
    res.status(405).json({ valid: false, message: 'Method not allowed.' });
    return;
  }

  try {
    const orderIdInput = getQueryParam(req, 'orderId');
    const codeInput = getQueryParam(req, 'code').toUpperCase();

    if (!orderIdInput || !codeInput || !/^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(codeInput)) {
      res.status(404).json({ valid: false, message: INVALID_MSG });
      return;
    }

    const { url, key } = getSupabaseCreds();
    if (!url || !key) {
      res.status(503).json({
        valid: false,
        message: 'We dey confirm your payment, refresh in few seconds.',
      });
      return;
    }

    const headers = {
      apikey: key,
      Authorization: `Bearer ${key}`,
      Accept: 'application/json',
    };

    const tables = ['orders', 'deliveries'];
    let matchedRow: Record<string, unknown> | null = null;

    for (const table of tables) {
      const byCodeResp = await fetch(
        `${url}/rest/v1/${table}?payload->>orderCode=eq.${encodeURIComponent(orderIdInput)}&select=*&limit=1`,
        { headers }
      );
      if (byCodeResp.ok) {
        const rows = (await byCodeResp.json()) as Array<Record<string, unknown>>;
        if (Array.isArray(rows) && rows[0]) {
          matchedRow = rows[0];
          break;
        }
      }
      const byIdResp = await fetch(
        `${url}/rest/v1/${table}?id=eq.${encodeURIComponent(orderIdInput)}&select=*&limit=1`,
        { headers }
      );
      if (byIdResp.ok) {
        const rows = (await byIdResp.json()) as Array<Record<string, unknown>>;
        if (Array.isArray(rows) && rows[0]) {
          matchedRow = rows[0];
          break;
        }
      }
    }

    if (!matchedRow) {
      res.status(404).json({ valid: false, message: INVALID_MSG });
      return;
    }

    const payload =
      matchedRow.payload && typeof matchedRow.payload === 'object'
        ? (matchedRow.payload as Record<string, unknown>)
        : {};
    const merged: Record<string, unknown> = { ...payload, ...matchedRow };
    const storedCode = String(
      payload.verificationCode ||
        payload.verification_code ||
        merged.verificationCode ||
        merged.verification_code ||
        ''
    )
      .trim()
      .toUpperCase();

    if (!storedCode || !constantTimeMatch(storedCode, codeInput)) {
      res.status(404).json({ valid: false, message: INVALID_MSG });
      return;
    }

    const paymentType = String(merged.paymentType ?? merged.payment_type ?? 'safe_pay');
    const escrowStatus = String(merged.escrowStatus ?? merged.escrow_status ?? 'not_applicable');
    const status = String(merged.status ?? 'pending');
    const deliveryStatus = String(merged.deliveryStatus ?? merged.delivery_status ?? 'preparing');
    const directPayStatus = String(merged.directPayStatus ?? merged.direct_pay_status ?? '');
    const paidAtMs = Number(merged.paidAtMs ?? merged.paid_at_ms ?? 0) || 0;
    const isDirectPay = paymentType === 'direct';
    const isCancelled = status === 'cancelled';
    const isDisputed = deliveryStatus === 'disputed' || escrowStatus === 'on_hold_dispute';
    const isReleased =
      escrowStatus === 'released' || deliveryStatus === 'confirmed_by_buyer' || status === 'completed';
    const isDirectConfirmed =
      isDirectPay && (Boolean(merged.paymentConfirmedByVendor ?? merged.payment_confirmed_by_vendor) || directPayStatus === 'paid');
    const isSafePayPaid =
      !isDirectPay &&
      (escrowStatus === 'held' || escrowStatus === 'released' || escrowStatus === 'on_hold_dispute' || paidAtMs > 0);
    const isPaid = isDirectPay ? isDirectConfirmed : isSafePayPaid;

    let statusLabel = 'AWAITING VERIFICATION';
    let badgeBg = '#EAB308';
    let badgeText = '#0A0A0A';
    if (isCancelled) {
      statusLabel = 'CANCELLED / REFUNDED';
      badgeBg = '#374151';
      badgeText = '#FFFFFF';
    } else if (isDirectPay) {
      statusLabel = 'DIRECT PAY - SENT TO VENDOR';
      badgeBg = isDirectConfirmed ? '#16A34A' : '#2563EB';
      badgeText = '#FFFFFF';
    } else if (isDisputed) {
      statusLabel = 'DISPUTED - FUNDS ON HOLD';
      badgeBg = '#DC2626';
      badgeText = '#FFFFFF';
    } else if (isReleased) {
      statusLabel = 'PAID - RELEASED TO VENDOR';
      badgeBg = '#16A34A';
      badgeText = '#FFFFFF';
    } else if (isSafePayPaid) {
      statusLabel = 'PAID - IN ESCROW';
      badgeBg = '#16A34A';
      badgeText = '#FFFFFF';
    }

    const town = String(merged.vendorTown ?? merged.vendor_town ?? merged.buyerTown ?? '').trim();
    const st = String(merged.vendorState ?? merged.vendor_state ?? merged.buyerState ?? '').trim();
    const market = [town, st ? `${st} State` : ''].filter(Boolean).join(', ') || 'South East Nigeria';
    const ts = paidAtMs || Number(merged.snapshotTimestamp ?? merged.snapshot_timestamp ?? 0) || Date.now();

    res.status(200).json({
      valid: true,
      message: isPaid
        ? 'VERIFIED AUTHENTIC EGO OLE RECEIPT'
        : 'ORDER FOUND - PAYMENT AWAITING VERIFICATION',
      receipt: {
        orderId: String(merged.orderCode ?? merged.order_code ?? merged.id),
        verificationCode: storedCode,
        status,
        statusLabel,
        badgeBg,
        badgeText,
        isPaid,
        paymentType,
        totalAmount: Number(merged.totalAmount ?? merged.total_amount ?? 0),
        vendorStallName: String(merged.stallName ?? merged.stall_name ?? merged.vendorName ?? 'Vendor Stall'),
        market,
        itemName: String(merged.itemName ?? merged.item_name ?? 'Market Item'),
        quantity: Math.max(1, Number(merged.quantity ?? 1)),
        variantLabel: String(merged.variantLabel ?? merged.variant_label ?? '') || undefined,
        deliveryFee: Number(merged.deliveryFee ?? merged.delivery_fee ?? 0),
        safePayFee: Number(merged.safePayFee ?? merged.safe_pay_fee ?? 0),
        date: new Date(ts).toLocaleString('en-NG', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
          hour: 'numeric',
          minute: '2-digit',
          hour12: true,
        }),
        paymentMethod: String(merged.paymentMethod ?? merged.payment_method ?? 'Bank Transfer').replace(/_/g, ' '),
        reference: String(merged.paymentReference ?? merged.payment_reference ?? '') || (isPaid ? 'Confirmed' : 'Awaiting confirmation'),
        buyerPhoneMasked: maskPhone(String(merged.buyerPhone ?? merged.buyer_phone ?? '')),
      },
    });
  } catch {
    res.status(500).json({
      valid: false,
      message: 'We dey confirm your payment, refresh in few seconds.',
    });
  }
}
