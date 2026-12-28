import { GoogleGenAI } from '@google/genai';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import crypto from 'node:crypto';

interface ServerlessRequest {
  method?: string;
  query?: { route?: string[]; orderId?: string; orderCode?: string; code?: string };
  body?: unknown;
}

interface ServerlessResponse {
  status: (code: number) => ServerlessResponse;
  json: (data: unknown) => void;
  end: (body?: string) => void;
  setHeader: (name: string, value: string) => void;
}

const RECEIPT_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const INVALID_RECEIPT_API_MSG =
  'INVALID RECEIPT - This code was not found in the EGO OLE system. Do not release goods.';

function getServerSupabase(): { client: SupabaseClient; hasServiceRole: boolean } | null {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const anonKey = (process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '').trim();
  const key = serviceKey || anonKey;
  if (!url || !key) return null;
  return {
    client: createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    }),
    hasServiceRole: Boolean(serviceKey),
  };
}

function generateServerVerificationCode(): string {
  const bytes = crypto.randomBytes(8);
  let out = '';
  for (let i = 0; i < 8; i++) {
    out += RECEIPT_CODE_ALPHABET[bytes[i] % RECEIPT_CODE_ALPHABET.length];
  }
  return `${out.slice(0, 4)}-${out.slice(4, 8)}`;
}

const LAGOS_MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function formatLagosDateTime(ms?: number | null): string {
  const safeMs =
    typeof ms === 'number' && Number.isFinite(ms) && ms > 0 ? ms : Date.now();
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Africa/Lagos',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).formatToParts(new Date(safeMs));

    const map: Record<string, string> = {};
    for (const p of parts) {
      if (p.type !== 'literal') map[p.type] = p.value;
    }
    if (map.day && map.month && map.year && map.hour && map.minute && map.dayPeriod) {
      return `${map.day} ${map.month} ${map.year}, ${map.hour}:${map.minute} ${map.dayPeriod.toUpperCase()}`;
    }
  } catch {
    // Fallback to deterministic UTC+1 formatting
  }
  const wat = new Date(safeMs + 60 * 60 * 1000);
  const h24 = wat.getUTCHours();
  const h12 = h24 % 12 || 12;
  const min = String(wat.getUTCMinutes()).padStart(2, '0');
  const ampm = h24 >= 12 ? 'PM' : 'AM';
  return `${wat.getUTCDate()} ${LAGOS_MONTH_SHORT[wat.getUTCMonth()]} ${wat.getUTCFullYear()}, ${h12}:${min} ${ampm}`;
}

function maskPhoneLast4(phone: string): { masked: string; last4: string } {
  const digits = (phone || '').replace(/\D/g, '');
  if (!digits) return { masked: '—', last4: '' };
  const last4 = digits.slice(-4);
  return { masked: `**** ${last4}`, last4 };
}

function extractUnknownColumn(errMsg: string): string | null {
  const pgrst = /Could not find the '([^']+)' column/i.exec(errMsg);
  if (pgrst?.[1]) return pgrst[1];
  const pg = /column "([^"]+)" of relation/i.exec(errMsg);
  if (pg?.[1]) return pg[1];
  const pg2 = /column ([a-zA-Z0-9_]+) does not exist/i.exec(errMsg);
  if (pg2?.[1]) return pg2[1];
  return null;
}

function isValidReceiptMediaUrl(val: string): boolean {
  const trimmed = val.trim();
  if (!trimmed) return true;
  if (trimmed.length > 6_000_000) return false;
  if (/^https:\/\/[^\s]+$/i.test(trimmed)) return true;
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=\s]+$/i.test(trimmed)) {
    return true;
  }
  return false;
}

function parseImageDataUrl(dataUrl: string): { mimeType: string; data: string } | null {
  const m = /^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/.exec(dataUrl.trim());
  if (!m) return null;
  const data = m[2].replace(/\s+/g, '');
  if (!data) return null;
  return { mimeType: m[1].toLowerCase(), data };
}

function computeReceiptHash(receiptImageUrl: string): string {
  const parsed = parseImageDataUrl(receiptImageUrl);
  if (parsed) {
    return crypto.createHash('sha256').update(Buffer.from(parsed.data, 'base64')).digest('hex');
  }
  return crypto.createHash('sha256').update(receiptImageUrl.trim()).digest('hex');
}

async function upsertOrderTableResilient(
  sb: SupabaseClient,
  table: 'orders' | 'deliveries' | 'transactions',
  rawRow: Record<string, unknown>
): Promise<{ ok: boolean; error?: string }> {
  const current = { ...rawRow };
  for (let i = 0; i < 20; i++) {
    const { error } = await sb.from(table).upsert(current, { onConflict: 'id' });
    if (!error) return { ok: true };
    const msg = error.message || '';
    const badCol = extractUnknownColumn(msg);
    if (badCol && Object.prototype.hasOwnProperty.call(current, badCol)) {
      delete current[badCol];
      continue;
    }
    return { ok: false, error: msg };
  }
  return { ok: false, error: `Column mismatch on ${table}` };
}

async function updateOrderFieldsResilient(
  sb: SupabaseClient,
  table: 'orders' | 'deliveries',
  rowId: string,
  columnPatch: Record<string, unknown>
): Promise<{ ok: boolean; error?: string }> {
  const patch = { ...columnPatch };
  for (let i = 0; i < 15; i++) {
    const { error } = await sb.from(table).update(patch).eq('id', rowId);
    if (!error) return { ok: true };
    const msg = error.message || '';
    const badCol = extractUnknownColumn(msg);
    if (badCol && badCol !== 'payload' && Object.prototype.hasOwnProperty.call(patch, badCol)) {
      delete patch[badCol];
      continue;
    }
    return { ok: false, error: msg };
  }
  return { ok: false, error: `Update failed on ${table}` };
}

async function findOrderRow(
  sb: SupabaseClient,
  orderIdInput: string,
  orderCodeInput?: string
): Promise<{ row: Record<string, unknown>; table: 'orders' | 'deliveries' } | null> {
  const cleanId = (orderIdInput || '').trim();
  const cleanCode = (orderCodeInput || orderIdInput || '').trim();
  for (const table of ['orders', 'deliveries'] as const) {
    if (cleanCode) {
      const byPayloadCode = await sb
        .from(table)
        .select('*')
        .filter('payload->>orderCode', 'eq', cleanCode)
        .limit(1);
      if (Array.isArray(byPayloadCode.data) && byPayloadCode.data[0]) {
        return { row: byPayloadCode.data[0] as Record<string, unknown>, table };
      }
      const byColCode = await sb
        .from(table)
        .select('*')
        .eq('order_code', cleanCode)
        .limit(1);
      if (Array.isArray(byColCode.data) && byColCode.data[0]) {
        return { row: byColCode.data[0] as Record<string, unknown>, table };
      }
    }
    if (cleanId) {
      const byId = await sb.from(table).select('*').eq('id', cleanId).limit(1);
      if (Array.isArray(byId.data) && byId.data[0]) {
        return { row: byId.data[0] as Record<string, unknown>, table };
      }
    }
  }
  return null;
}

function resolveReceiptLiveView(foundRow: Record<string, unknown>) {
  const payload =
    foundRow.payload && typeof foundRow.payload === 'object'
      ? (foundRow.payload as Record<string, unknown>)
      : {};
  const merged: Record<string, unknown> = { ...payload, ...foundRow };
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
    isDirectPay &&
    (Boolean(merged.paymentConfirmedByVendor ?? merged.payment_confirmed_by_vendor) ||
      directPayStatus === 'paid');
  const isSafePayPaid =
    !isDirectPay &&
    (escrowStatus === 'held' ||
      escrowStatus === 'released' ||
      escrowStatus === 'on_hold_dispute' ||
      paidAtMs > 0);
  const isPaid = isDirectPay ? isDirectConfirmed : isSafePayPaid;

  let statusLabel = 'AWAITING CONFIRMATION';
  let badgeBg = '#EAB308';
  let badgeText = '#0A0A0A';
  const receiptNotice = isDirectPay
    ? 'PAID DIRECT TO VENDOR - EGO OLE DOES NOT HOLD THIS MONEY'
    : 'PAID THROUGH EGO OLE SAFEPAY';

  if (isCancelled) {
    statusLabel = 'CANCELLED / REFUNDED';
    badgeBg = '#374151';
    badgeText = '#FFFFFF';
  } else if (isDirectPay) {
    const isDirectDelivered =
      deliveryStatus === 'delivered' || deliveryStatus === 'confirmed_by_buyer' || status === 'completed';
    statusLabel = isDirectDelivered
      ? 'DELIVERED (DIRECT PAY)'
      : isDirectConfirmed
        ? 'PAID DIRECT TO VENDOR'
        : 'AWAITING VENDOR CONFIRMATION';
    badgeBg = isDirectConfirmed || isDirectDelivered ? '#0F766E' : '#1D4ED8';
    badgeText = '#FFFFFF';
  } else if (isDisputed) {
    statusLabel = 'DISPUTED - FUNDS ON HOLD';
    badgeBg = '#DC2626';
    badgeText = '#FFFFFF';
  } else if (isReleased) {
    statusLabel = 'PAID - HELD BY EGO OLE (RELEASED)';
    badgeBg = '#16A34A';
    badgeText = '#FFFFFF';
  } else if (deliveryStatus === 'delivered' && isSafePayPaid) {
    statusLabel = 'PAID - HELD BY EGO OLE (DELIVERED)';
    badgeBg = '#16A34A';
    badgeText = '#FFFFFF';
  } else if (isSafePayPaid) {
    statusLabel = 'PAID - HELD BY EGO OLE';
    badgeBg = '#16A34A';
    badgeText = '#FFFFFF';
  }

  const storedCode = String(
    payload.verificationCode ||
      payload.verification_code ||
      merged.verificationCode ||
      merged.verification_code ||
      ''
  )
    .trim()
    .toUpperCase();

  const buyerAccountPhone = String(merged.buyerAccountPhone ?? merged.buyer_account_phone ?? '').trim();
  const buyerPhoneRaw = buyerAccountPhone || String(merged.buyerPhone ?? merged.buyer_phone ?? '').trim();
  const { masked: buyerPhoneMasked, last4: buyerPhoneLast4 } = maskPhoneLast4(buyerPhoneRaw);

  const town = String(merged.vendorTown ?? merged.vendor_town ?? merged.buyerTown ?? '').trim();
  const st = String(merged.vendorState ?? merged.vendor_state ?? merged.buyerState ?? '').trim();
  const market = [town, st ? `${st} State` : ''].filter(Boolean).join(', ') || 'South East Nigeria';
  const ts = paidAtMs || Number(merged.snapshotTimestamp ?? merged.snapshot_timestamp ?? 0) || Date.now();

  return {
    merged,
    storedCode,
    isDirectPay,
    isPaid,
    status,
    escrowStatus,
    deliveryStatus,
    directPayStatus,
    paidAtMs: paidAtMs || undefined,
    statusLabel,
    receiptNotice,
    badgeBg,
    badgeText,
    buyerPhoneMasked,
    buyerPhoneLast4,
    market,
    lagosDate: formatLagosDateTime(ts),
  };
}

async function updateOrderReceiptResilient(
  sb: SupabaseClient,
  table: 'orders' | 'deliveries',
  orderId: string,
  orderCode: string,
  receiptImageUrl: string | undefined
): Promise<{ ok: boolean; error?: string }> {
  let existingRow: Record<string, unknown> | null = null;
  if (orderId) {
    const { data } = await sb.from(table).select('*').eq('id', orderId).limit(1);
    if (Array.isArray(data) && data[0]) existingRow = data[0] as Record<string, unknown>;
  }
  if (!existingRow && orderCode) {
    const { data } = await sb
      .from(table)
      .select('*')
      .filter('payload->>orderCode', 'eq', orderCode)
      .limit(1);
    if (Array.isArray(data) && data[0]) existingRow = data[0] as Record<string, unknown>;
  }
  if (!existingRow) {
    return { ok: false, error: 'Order not found' };
  }

  const rowId = String(existingRow.id || orderId);
  const prevPayload =
    existingRow.payload && typeof existingRow.payload === 'object' && !Array.isArray(existingRow.payload)
      ? (existingRow.payload as Record<string, unknown>)
      : {};
  const nextPayload: Record<string, unknown> = {
    ...prevPayload,
    directPayStatus: 'receipt_uploaded',
    ...(receiptImageUrl ? { receiptImageUrl } : {}),
  };

  const patch: Record<string, unknown> = {
    payload: nextPayload,
    direct_pay_status: 'receipt_uploaded',
    ...(receiptImageUrl
      ? { receipt_image_url: receiptImageUrl, receipt_url: receiptImageUrl }
      : {}),
  };

  return updateOrderFieldsResilient(sb, table, rowId, patch);
}

function sanitizeIncomingOrder(raw: Record<string, unknown>): {
  ok: true;
  order: Record<string, unknown>;
} | {
  ok: false;
  error: string;
} {
  const stallId = String(raw.stallId || '').trim().slice(0, 120);
  const buyerPhone = String(raw.buyerPhone || '').replace(/[^\d+]/g, '').slice(0, 20);
  const buyerAccountPhone = String(raw.buyerAccountPhone || '').replace(/[^\d+]/g, '').slice(0, 20);
  const itemName = String(raw.itemName || '').trim().slice(0, 180);
  const orderCode = String(raw.orderCode || '').trim().slice(0, 64);
  const id = String(raw.id || (orderCode ? `ord_${orderCode}` : '')).trim().slice(0, 120);
  const paymentTypeRaw = String(raw.paymentType || 'direct').trim();
  const paymentType =
    paymentTypeRaw === 'safe_pay' || paymentTypeRaw === 'pay_on_delivery' ? paymentTypeRaw : 'direct';

  const quantity = Math.max(1, Math.min(9999, Math.round(Number(raw.quantity) || 1)));
  const unitPrice = Math.max(1, Math.round(Number(raw.unitPrice) || 0));
  const deliveryFee = Math.max(0, Math.round(Number(raw.deliveryFee) || 0));
  const productPrice = unitPrice * quantity;
  const safePayFee = paymentType === 'safe_pay' ? Math.round(productPrice * 0.03) : 0;
  const totalAmount = productPrice + deliveryFee + safePayFee;

  if (!id || !orderCode || !stallId || buyerPhone.length < 7 || !itemName || totalAmount <= 0) {
    return { ok: false, error: 'Missing required order fields.' };
  }

  const receiptImageUrl = typeof raw.receiptImageUrl === 'string' ? raw.receiptImageUrl.trim() : '';
  if (receiptImageUrl && !isValidReceiptMediaUrl(receiptImageUrl)) {
    return { ok: false, error: 'Invalid receipt image format.' };
  }

  const productImageUrl = typeof raw.productImageUrl === 'string' ? raw.productImageUrl.trim().slice(0, 500) : '';

  const sanitized: Record<string, unknown> = {
    id,
    orderCode,
    stallId,
    stallName: String(raw.stallName || '').trim().slice(0, 160),
    vendorName: String(raw.vendorName || '').trim().slice(0, 160),
    vendorPhone: String(raw.vendorPhone || '').trim().slice(0, 24),
    vendorOwnerId: String(raw.vendorOwnerId || '').trim().slice(0, 120),
    vendorState: String(raw.vendorState || '').trim().slice(0, 60),
    vendorTown: String(raw.vendorTown || '').trim().slice(0, 80),
    stallItemId: String(raw.stallItemId || '').trim().slice(0, 120),
    itemId: String(raw.itemId || '').trim().slice(0, 120),
    itemName,
    ...(productImageUrl ? { productImageUrl } : {}),
    unit: String(raw.unit || 'unit').trim().slice(0, 60),
    ...(raw.variantLabel ? { variantLabel: String(raw.variantLabel).trim().slice(0, 80) } : {}),
    quantity,
    unitPrice,
    productPrice,
    deliveryType: String(raw.deliveryType || 'pickup').trim().slice(0, 40),
    deliveryFee,
    safePayFee,
    totalAmount,
    paymentType,
    ...(raw.paymentMethod ? { paymentMethod: String(raw.paymentMethod).trim().slice(0, 40) } : {}),
    ...(raw.escrowBankName ? { escrowBankName: String(raw.escrowBankName).trim().slice(0, 120) } : {}),
    buyerName: String(raw.buyerName || 'Market Buyer').trim().slice(0, 120),
    buyerPhone,
    ...(buyerAccountPhone ? { buyerAccountPhone } : {}),
    ...(raw.buyerState ? { buyerState: String(raw.buyerState).trim().slice(0, 60) } : {}),
    ...(raw.buyerTown ? { buyerTown: String(raw.buyerTown).trim().slice(0, 80) } : {}),
    ...(raw.buyerAddress ? { buyerAddress: String(raw.buyerAddress).trim().slice(0, 240) } : {}),
    deliveryNote: String(raw.deliveryNote || '').trim().slice(0, 300),
    buyerOwnerId: String(raw.buyerOwnerId || 'guest').trim().slice(0, 120),
    status: 'pending',
    priceStatus: String(raw.priceStatus || 'confirmed').trim().slice(0, 40),
    ...(raw.deliveryOption ? { deliveryOption: String(raw.deliveryOption).trim().slice(0, 80) } : {}),
    deliveryStatus: 'preparing',
    escrowStatus: 'not_applicable',
    snapshotTimestamp: Number(raw.snapshotTimestamp) || Date.now(),
    ...(receiptImageUrl ? { receiptImageUrl } : {}),
    ...(raw.receiptImageHash ? { receiptImageHash: String(raw.receiptImageHash).trim() } : {}),
    ...(raw.tellerSuspect !== undefined ? { tellerSuspect: Boolean(raw.tellerSuspect) } : {}),
    ...(Array.isArray(raw.tellerFlagReasons) ? { tellerFlagReasons: raw.tellerFlagReasons } : {}),
    ...(raw.tellerOcrData && typeof raw.tellerOcrData === 'object' ? { tellerOcrData: raw.tellerOcrData } : {}),
    ...(paymentType === 'direct' || paymentType === 'safe_pay'
      ? {
          directPayStatus:
            receiptImageUrl || raw.directPayStatus === 'receipt_uploaded'
              ? 'receipt_uploaded'
              : 'awaiting_transfer',
        }
      : {}),
  };

  return { ok: true, order: sanitized };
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
    // 1. POST /api/receipts/save-order
    if (action === 'save-order' && req.method === 'POST') {
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      const rawOrder =
        body.order && typeof body.order === 'object'
          ? (body.order as Record<string, unknown>)
          : body;

      const parsed = sanitizeIncomingOrder(rawOrder);
      if (!parsed.ok) {
        res.status(400).json({ ok: false, persisted: false, error: parsed.error });
        return;
      }

      const sbWrap = getServerSupabase();
      if (!sbWrap) {
        res.status(503).json({ ok: false, persisted: false, error: 'Database unavailable.' });
        return;
      }

      const o = parsed.order;
      const baseRow: Record<string, unknown> = {
        id: o.id,
        stall_id: o.stallId,
        buyer_id: o.buyerOwnerId || 'guest',
        buyer_phone: o.buyerPhone,
        buyer_account_phone: o.buyerAccountPhone || null,
        vendor_phone: o.vendorPhone || '',
        vendor_owner_id: o.vendorOwnerId || '',
        product_image_url: o.productImageUrl || null,
        payment_type: o.paymentType,
        total_amount: o.totalAmount,
        status: 'pending',
        order_code: o.orderCode,
        receipt_image_url: o.receiptImageUrl || null,
        receipt_url: o.receiptImageUrl || null,
        receipt_image_hash: o.receiptImageHash || null,
        teller_suspect: Boolean(o.tellerSuspect),
        teller_flag_reasons: o.tellerFlagReasons || [],
        teller_ocr_data: o.tellerOcrData || null,
        direct_pay_status: o.directPayStatus || null,
        payload: o,
      };

      const txRow: Record<string, unknown> = {
        id: `txn_${o.id}`,
        order_id: o.orderCode,
        customer: o.buyerName,
        vendor_id: o.vendorOwnerId || o.stallId,
        gross_amount: o.totalAmount,
        delivery_fee: o.deliveryFee,
        commission_3_percent: o.safePayFee,
        net_vendor_earning: Math.max(0, Number(o.totalAmount) - Number(o.safePayFee)),
        payment_status: 'pending',
        payout_status: 'pending',
        refund_status: 'none',
        payload: {
          id: `txn_${o.id}`,
          orderId: o.orderCode,
          orderRecordId: o.id,
          paymentType: o.paymentType,
          createdAtMs: o.snapshotTimestamp,
        },
      };

      await upsertOrderTableResilient(sbWrap.client, 'transactions', txRow);
      const ordersRes = await upsertOrderTableResilient(sbWrap.client, 'orders', baseRow);
      const delivRes = await upsertOrderTableResilient(sbWrap.client, 'deliveries', baseRow);

      let anyOrderSaved = ordersRes.ok || delivRes.ok;
      if (!anyOrderSaved) {
        const rpcRes = await sbWrap.client.rpc('ego_create_guest_order', { p_order: o });
        if (!rpcRes.error) {
          anyOrderSaved = true;
        }
      }

      if (!anyOrderSaved) {
        res.status(502).json({
          ok: false,
          persisted: false,
          error: 'Order could not be saved. Please tap Retry.',
        });
        return;
      }

      res.status(200).json({ ok: true, persisted: true, order: o });
      return;
    }

    // 2. POST /api/receipts/attach-receipt
    if (action === 'attach-receipt' && req.method === 'POST') {
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      const orderCode = String(body.orderCode || '').trim().slice(0, 64);
      const orderId = String(body.orderId || (orderCode ? `ord_${orderCode}` : '')).trim().slice(0, 120);
      const receiptImageUrl = typeof body.receiptImageUrl === 'string' ? body.receiptImageUrl.trim() : '';

      if (!orderCode && !orderId) {
        res.status(400).json({ ok: false, persisted: false, error: 'Missing Order ID.' });
        return;
      }
      if (receiptImageUrl && !isValidReceiptMediaUrl(receiptImageUrl)) {
        res.status(400).json({ ok: false, persisted: false, error: 'Invalid receipt image format.' });
        return;
      }

      const sbWrap = getServerSupabase();
      if (!sbWrap) {
        res.status(503).json({ ok: false, persisted: false, error: 'Database unavailable.' });
        return;
      }

      const ordUpd = await updateOrderReceiptResilient(
        sbWrap.client,
        'orders',
        orderId,
        orderCode,
        receiptImageUrl || undefined
      );
      const delUpd = await updateOrderReceiptResilient(
        sbWrap.client,
        'deliveries',
        orderId,
        orderCode,
        receiptImageUrl || undefined
      );

      let persisted = ordUpd.ok || delUpd.ok;
      if (!persisted) {
        const rpcRes = await sbWrap.client.rpc('ego_attach_direct_pay_receipt', {
          p_order_id: orderId,
          p_order_code: orderCode,
          p_receipt_url: receiptImageUrl || null,
        });
        if (!rpcRes.error && rpcRes.data && (rpcRes.data as { ok?: boolean }).ok) {
          persisted = true;
        }
      }

      if (!persisted) {
        res.status(502).json({
          ok: false,
          persisted: false,
          error: 'Order could not be saved. Please tap Retry.',
        });
        return;
      }

      res.status(200).json({ ok: true, persisted: true });
      return;
    }

    // 3. POST /api/receipts/issue-code (immutable server code saved to Supabase)
    if (action === 'issue-code' && req.method === 'POST') {
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      const orderId = String(body.orderId || '').trim();
      const orderCode = String(body.orderCode || '').trim();
      const newCode = generateServerVerificationCode();

      const sbWrap = getServerSupabase();
      if (sbWrap && (orderId || orderCode)) {
        const found = await findOrderRow(sbWrap.client, orderId, orderCode);
        if (found) {
          const payload =
            found.row.payload && typeof found.row.payload === 'object'
              ? (found.row.payload as Record<string, unknown>)
              : {};
          const existingCode = String(
            payload.verificationCode ||
              payload.verification_code ||
              found.row.verificationCode ||
              found.row.verification_code ||
              ''
          )
            .trim()
            .toUpperCase();
          if (/^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(existingCode)) {
            res.status(200).json({ ok: true, verificationCode: existingCode, alreadyIssued: true, orderId });
            return;
          }
          const rowId = String(found.row.id || orderId);
          const nextPayload = { ...payload, verificationCode: newCode };
          for (const tbl of ['orders', 'deliveries'] as const) {
            await updateOrderFieldsResilient(sbWrap.client, tbl, rowId, {
              payload: nextPayload,
              verification_code: newCode,
            });
          }
          res.status(200).json({ ok: true, verificationCode: newCode, persisted: true, orderId: rowId });
          return;
        }
      }

      res.status(200).json({ ok: true, verificationCode: newCode, persisted: false, orderId });
      return;
    }

    // 4. GET /api/receipts/live (live DB status fetch every time receipt opens)
    if (action === 'live' && req.method === 'GET') {
      const orderIdInput = String(req.query?.orderId || '').trim();
      const orderCodeInput = String(req.query?.orderCode || '').trim();
      if (!orderIdInput && !orderCodeInput) {
        res.status(400).json({ ok: false, error: 'orderId or orderCode is required.' });
        return;
      }
      const sbWrap = getServerSupabase();
      if (!sbWrap) {
        res.status(503).json({ ok: false, error: 'Database unavailable.' });
        return;
      }
      const found = await findOrderRow(sbWrap.client, orderIdInput, orderCodeInput);
      if (!found) {
        res.status(404).json({ ok: false, error: 'Order not found.' });
        return;
      }
      const view = resolveReceiptLiveView(found.row);
      const m = view.merged;
      res.status(200).json({
        ok: true,
        order: {
          id: String(m.id || orderIdInput),
          orderCode: String(m.orderCode ?? m.order_code ?? orderCodeInput ?? m.id),
          status: view.status,
          escrowStatus: view.escrowStatus,
          deliveryStatus: view.deliveryStatus,
          directPayStatus: view.directPayStatus || undefined,
          paidAtMs: view.paidAtMs,
          snapshotTimestamp: Number(m.snapshotTimestamp ?? m.snapshot_timestamp ?? 0) || undefined,
          paymentReference: String(m.paymentReference ?? m.payment_reference ?? '') || undefined,
          verificationCode: view.storedCode || undefined,
          totalAmount: Number(m.totalAmount ?? m.total_amount ?? 0),
          quantity: Math.max(1, Number(m.quantity ?? 1)),
          itemName: String(m.itemName ?? m.item_name ?? ''),
          productImageUrl: String(m.productImageUrl ?? m.product_image_url ?? '') || undefined,
          stallName: String(m.stallName ?? m.stall_name ?? m.vendorName ?? ''),
          vendorPhone: String(m.vendorPhone ?? m.vendor_phone ?? ''),
          buyerName: String(m.buyerName ?? m.buyer_name ?? ''),
          buyerAccountPhone: String(m.buyerAccountPhone ?? m.buyer_account_phone ?? '') || undefined,
          buyerPhone: String(m.buyerPhone ?? m.buyer_phone ?? ''),
          paymentType: String(m.paymentType ?? m.payment_type ?? 'safe_pay'),
          paymentMethod: String(m.paymentMethod ?? m.payment_method ?? 'bank_transfer'),
          tellerSuspect: Boolean(m.tellerSuspect ?? m.teller_suspect),
          tellerFlagReasons: Array.isArray(m.tellerFlagReasons ?? m.teller_flag_reasons)
            ? (m.tellerFlagReasons ?? m.teller_flag_reasons)
            : [],
          tellerOcrData: m.tellerOcrData ?? m.teller_ocr_data ?? undefined,
        },
        liveMeta: {
          isPaid: view.isPaid,
          isDirectPay: view.isDirectPay,
          statusLabel: view.statusLabel,
          receiptNotice: view.receiptNotice,
          badgeBg: view.badgeBg,
          badgeText: view.badgeText,
          lagosDate: view.lagosDate,
        },
      });
      return;
    }

    // 5. GET /api/receipts/verify (Live Supabase verification with timingSafeEqual + last 4 digits)
    if (action === 'verify' && (req.method === 'GET' || req.method === 'POST')) {
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      const orderIdInput = String(req.query?.orderId || body.orderId || '').trim();
      const codeInput = String(req.query?.code || body.code || '').trim().toUpperCase();
      if (!orderIdInput || !codeInput || !/^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(codeInput)) {
        res.status(404).json({ valid: false, message: INVALID_RECEIPT_API_MSG });
        return;
      }

      const sbWrap = getServerSupabase();
      if (!sbWrap) {
        res.status(503).json({ valid: false, message: 'Unable to reach verification database.' });
        return;
      }

      const found = await findOrderRow(sbWrap.client, orderIdInput, orderIdInput);
      if (!found) {
        res.status(404).json({ valid: false, message: INVALID_RECEIPT_API_MSG });
        return;
      }

      const view = resolveReceiptLiveView(found.row);
      const bufA = Buffer.from(view.storedCode, 'utf8');
      const bufB = Buffer.from(codeInput, 'utf8');
      const matches = bufA.length > 0 && bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
      if (!matches) {
        res.status(404).json({ valid: false, message: INVALID_RECEIPT_API_MSG });
        return;
      }

      const m = view.merged;
      res.status(200).json({
        valid: true,
        message: view.isPaid
          ? 'VERIFIED AUTHENTIC EGO OLE RECEIPT'
          : 'ORDER FOUND - AWAITING CONFIRMATION',
        receipt: {
          orderId: String(m.orderCode ?? m.order_code ?? m.id),
          verificationCode: view.storedCode,
          codeMatched: true,
          status: view.status,
          statusLabel: view.statusLabel,
          receiptNotice: view.receiptNotice,
          badgeBg: view.badgeBg,
          badgeText: view.badgeText,
          isPaid: view.isPaid,
          isDirectPay: view.isDirectPay,
          paymentType: String(m.paymentType ?? m.payment_type ?? 'safe_pay'),
          totalAmount: Number(m.totalAmount ?? m.total_amount ?? 0),
          vendorStallName: String(m.stallName ?? m.stall_name ?? m.vendorName ?? 'Vendor Stall'),
          vendorPhone: String(m.vendorPhone ?? m.vendor_phone ?? ''),
          market: view.market,
          itemName: String(m.itemName ?? m.item_name ?? ''),
          productImageUrl: String(m.productImageUrl ?? m.product_image_url ?? '') || undefined,
          quantity: Math.max(1, Number(m.quantity ?? 1)),
          variantLabel: String(m.variantLabel ?? m.variant_label ?? '') || undefined,
          deliveryFee: Number(m.deliveryFee ?? m.delivery_fee ?? 0),
          safePayFee: Number(m.safePayFee ?? m.safe_pay_fee ?? 0),
          date: view.lagosDate,
          paymentMethod: String(m.paymentMethod ?? m.payment_method ?? 'Bank Transfer').replace(/_/g, ' '),
          reference:
            String(m.paymentReference ?? m.payment_reference ?? '') ||
            (view.isPaid ? 'Confirmed' : 'Awaiting confirmation'),
          buyerPhoneMasked: view.buyerPhoneMasked,
          buyerPhoneLast4: view.buyerPhoneLast4,
        },
      });
      return;
    }

    // 6. POST /api/receipts/analyze-teller (OCR extraction, SHA-256 duplicate check, 5 SUSPECT flags)
    if (action === 'analyze-teller' && req.method === 'POST') {
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      const orderId = String(body.orderId || '').trim();
      const orderCode = String(body.orderCode || '').trim();
      const receiptImageUrl = typeof body.receiptImageUrl === 'string' ? body.receiptImageUrl.trim() : '';
      const totalAmount = Number(body.totalAmount || 0);
      const orderCreatedAtMs = Number(body.createdAtMs || 0) || Date.now();
      const paymentType = String(body.paymentType || 'safe_pay').trim();
      const expectedRecipientAccount = String(body.expectedRecipientAccount || '').replace(/\D/g, '');
      const expectedRecipientName = String(body.expectedRecipientName || '').trim().toLowerCase();

      if (!receiptImageUrl || !isValidReceiptMediaUrl(receiptImageUrl)) {
        res.status(400).json({ ok: false, error: 'Valid teller image is required.' });
        return;
      }

      const imageHash = computeReceiptHash(receiptImageUrl);
      const flagReasons: string[] = [];
      let duplicateOrderCode = '';

      const sbWrap = getServerSupabase();
      if (sbWrap) {
        for (const table of ['orders', 'deliveries'] as const) {
          const byHashCol = await sbWrap.client
            .from(table)
            .select('id,order_code,payload')
            .eq('receipt_image_hash', imageHash)
            .limit(5);
          const rows = Array.isArray(byHashCol.data) ? byHashCol.data : [];
          for (const row of rows) {
            const rId = String((row as Record<string, unknown>).id || '');
            const rPayload = ((row as Record<string, unknown>).payload || {}) as Record<string, unknown>;
            const rCode = String((row as Record<string, unknown>).order_code || rPayload.orderCode || rId);
            if (rId && rId !== orderId && rCode !== orderCode) {
              duplicateOrderCode = rCode;
              break;
            }
          }
          if (duplicateOrderCode) break;

          const byHashPayload = await sbWrap.client
            .from(table)
            .select('id,order_code,payload')
            .filter('payload->>receiptImageHash', 'eq', imageHash)
            .limit(5);
          const rows2 = Array.isArray(byHashPayload.data) ? byHashPayload.data : [];
          for (const row of rows2) {
            const rId = String((row as Record<string, unknown>).id || '');
            const rPayload = ((row as Record<string, unknown>).payload || {}) as Record<string, unknown>;
            const rCode = String((row as Record<string, unknown>).order_code || rPayload.orderCode || rId);
            if (rId && rId !== orderId && rCode !== orderCode) {
              duplicateOrderCode = rCode;
              break;
            }
          }
          if (duplicateOrderCode) break;
        }
      }

      if (duplicateOrderCode) {
        flagReasons.push(`Duplicate teller image already uploaded on order ${duplicateOrderCode}.`);
      }

      // Run server-side OCR extraction using @google/genai if GEMINI_API_KEY is available
      const ocrData: Record<string, unknown> = {
        analyzedAtMs: Date.now(),
        ...(duplicateOrderCode ? { duplicateOrderCode } : {}),
      };

      const apiKey = (process.env.GEMINI_API_KEY || '').trim();
      const parsedImg = parseImageDataUrl(receiptImageUrl);
      if (apiKey && parsedImg) {
        try {
          const ai = new GoogleGenAI({
            apiKey,
            httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
          });
          const interaction = await ai.interactions.create({
            model: 'gemini-helium',
            store: false,
            input: [
              {
                type: 'image',
                mime_type: parsedImg.mimeType,
                data: parsedImg.data,
              },
              {
                type: 'text',
                text:
                  'Extract Nigerian bank transfer receipt/teller details strictly as JSON. ' +
                  'Return numeric amount in Naira (digits only), dateText (exact date/time shown), dateIso (ISO-8601 in +01:00 if legible else empty string), ' +
                  'recipientName, recipientAccount (digits only), narration (remarks/description), and reference (session ID / transaction ref).',
              },
            ],
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: {
                type: 'object',
                properties: {
                  amount: { type: 'number' },
                  dateText: { type: 'string' },
                  dateIso: { type: 'string' },
                  recipientName: { type: 'string' },
                  recipientAccount: { type: 'string' },
                  narration: { type: 'string' },
                  reference: { type: 'string' },
                },
                required: ['dateText', 'recipientName', 'recipientAccount', 'narration', 'reference'],
              },
            },
          });
          const rawJson = (interaction.output_text || '').trim();
          if (rawJson) {
            const ext = JSON.parse(rawJson) as Record<string, unknown>;
            const extAmount = typeof ext.amount === 'number' && Number.isFinite(ext.amount) ? ext.amount : null;
            const extDateText = String(ext.dateText || '').trim();
            const extDateIso = String(ext.dateIso || '').trim();
            const extRecName = String(ext.recipientName || '').trim();
            const extRecAcct = String(ext.recipientAccount || '').replace(/\D/g, '');
            const extNarration = String(ext.narration || '').trim();
            const extRef = String(ext.reference || '').trim();

            ocrData.amount = extAmount;
            ocrData.dateText = extDateText;
            ocrData.dateIso = extDateIso;
            ocrData.recipientName = extRecName;
            ocrData.recipientAccount = extRecAcct;
            ocrData.narration = extNarration;
            ocrData.reference = extRef;
            ocrData.ocrEngine = 'gemini-helium';

            // 1) Amount mismatch check
            if (extAmount !== null && totalAmount > 0 && Math.abs(extAmount - totalAmount) > 5) {
              flagReasons.push(
                `Amount mismatch: teller shows ₦${Math.round(extAmount).toLocaleString('en-NG')} vs order total ₦${Math.round(totalAmount).toLocaleString('en-NG')}.`
              );
            }

            // 2) Teller date before order creation check (allow 10 min tolerance for clock skew)
            const parsedDateMs = extDateIso ? Date.parse(extDateIso) : extDateText ? Date.parse(extDateText) : NaN;
            if (Number.isFinite(parsedDateMs) && parsedDateMs < orderCreatedAtMs - 10 * 60 * 1000) {
              flagReasons.push(
                `Old teller timestamp (${extDateText || extDateIso}) is earlier than order creation time.`
              );
            }

            // 3) Recipient check (for SafePay -> must match EGO OLE settlement account/name)
            if (paymentType === 'safe_pay') {
              const acctMatch =
                expectedRecipientAccount.length >= 6 &&
                extRecAcct.length >= 4 &&
                (extRecAcct.includes(expectedRecipientAccount) ||
                  extRecAcct.endsWith(expectedRecipientAccount.slice(-4)));
              const nameTokens = expectedRecipientName.split(/\s+/).filter((t) => t.length >= 3);
              const nameLower = extRecName.toLowerCase();
              const nameMatch =
                nameTokens.length > 0 && nameTokens.some((tok) => nameLower.includes(tok));
              if ((extRecAcct || extRecName) && !acctMatch && !nameMatch) {
                flagReasons.push(
                  `Recipient mismatch: teller shows "${extRecName || extRecAcct}" instead of EGO OLE account.`
                );
              }
            }

            // 4) Narration missing Order ID
            if (orderCode) {
              const cleanCode = orderCode.toUpperCase();
              const shortDigits = cleanCode.replace(/[^A-Z0-9]/g, '');
              const narUpper = `${extNarration} ${extRef}`.toUpperCase().replace(/\s+/g, '');
              if (
                !narUpper.includes(cleanCode.replace(/-/g, '')) &&
                !narUpper.includes(cleanCode) &&
                (!shortDigits || !narUpper.includes(shortDigits))
              ) {
                flagReasons.push(`Narration on teller does not contain Order ID (${orderCode}).`);
              }
            }
          }
        } catch (ocrErr) {
          ocrData.ocrEngine = 'unavailable';
          ocrData.ocrError = ocrErr instanceof Error ? ocrErr.message.slice(0, 120) : 'OCR failed';
        }
      } else {
        ocrData.ocrEngine = 'hash_only';
      }

      const tellerSuspect = flagReasons.length > 0;

      // Persist analysis back to order if order already exists in DB (never auto-rejects)
      if (sbWrap && (orderId || orderCode)) {
        const found = await findOrderRow(sbWrap.client, orderId, orderCode);
        if (found) {
          const rowId = String(found.row.id || orderId);
          const prevPayload =
            found.row.payload && typeof found.row.payload === 'object'
              ? (found.row.payload as Record<string, unknown>)
              : {};
          const nextPayload = {
            ...prevPayload,
            receiptImageHash: imageHash,
            tellerSuspect,
            tellerFlagReasons: flagReasons,
            tellerOcrData: ocrData,
          };
          for (const tbl of ['orders', 'deliveries'] as const) {
            await updateOrderFieldsResilient(sbWrap.client, tbl, rowId, {
              payload: nextPayload,
              receipt_image_hash: imageHash,
              teller_suspect: tellerSuspect,
              teller_flag_reasons: flagReasons,
              teller_ocr_data: ocrData,
            });
          }
        }
      }

      res.status(200).json({
        ok: true,
        receiptImageHash: imageHash,
        tellerSuspect,
        tellerFlagReasons: flagReasons,
        tellerOcrData: ocrData,
      });
      return;
    }

    res.status(404).json({ ok: false, error: 'Not found' });
  } catch (err) {
    console.error('[Receipts Catch-All Error]', err);
    res.status(500).json({ ok: false, error: 'Order could not be saved. Please tap Retry.' });
  }
}
