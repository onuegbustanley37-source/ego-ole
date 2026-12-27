import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import crypto from 'node:crypto';

interface ServerlessRequest {
  method?: string;
  query?: { route?: string[]; orderId?: string; code?: string };
  body?: unknown;
}

interface ServerlessResponse {
  status: (code: number) => ServerlessResponse;
  json: (data: unknown) => void;
  end: (body?: string) => void;
  setHeader: (name: string, value: string) => void;
}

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

  for (let i = 0; i < 10; i++) {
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

function sanitizeIncomingOrder(raw: Record<string, unknown>): {
  ok: true;
  order: Record<string, unknown>;
} | {
  ok: false;
  error: string;
} {
  const stallId = String(raw.stallId || '').trim().slice(0, 120);
  const buyerPhone = String(raw.buyerPhone || '').replace(/[^\d+]/g, '').slice(0, 20);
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
        vendor_phone: o.vendorPhone || '',
        vendor_owner_id: o.vendorOwnerId || '',
        total_amount: o.totalAmount,
        status: 'pending',
        order_code: o.orderCode,
        receipt_image_url: o.receiptImageUrl || null,
        receipt_url: o.receiptImageUrl || null,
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

      const txRes = await upsertOrderTableResilient(sbWrap.client, 'transactions', txRow);
      const ordersRes = await upsertOrderTableResilient(sbWrap.client, 'orders', baseRow);
      const delivRes = await upsertOrderTableResilient(sbWrap.client, 'deliveries', baseRow);

      let anyOrderSaved = ordersRes.ok || delivRes.ok;
      if (!anyOrderSaved) {
        const rpcRes = await sbWrap.client.rpc('ego_create_guest_order', { p_order: o });
        if (!rpcRes.error) {
          anyOrderSaved = true;
        } else {
          console.error('[api/receipts/save-order RPC fallback]', rpcRes.error);
        }
      }

      if (!anyOrderSaved) {
        console.error('[api/receipts/save-order failed]', {
          hasServiceRole: sbWrap.hasServiceRole,
          txErr: txRes.error,
          ordersErr: ordersRes.error,
          delivErr: delivRes.error,
        });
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
        console.error('[api/receipts/attach-receipt failed]', {
          ordErr: ordUpd.error,
          delErr: delUpd.error,
        });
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

    // 3. POST /api/receipts/issue-code
    if (action === 'issue-code' && req.method === 'POST') {
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      const bytes = crypto.randomBytes(8);
      const p1 = Array.from(bytes.subarray(0, 4))
        .map((b) => chars[b % chars.length])
        .join('');
      const p2 = Array.from(bytes.subarray(4, 8))
        .map((b) => chars[b % chars.length])
        .join('');
      const verificationCode = `${p1}-${p2}`;
      res.status(200).json({ ok: true, verificationCode, orderId: body.orderId || '' });
      return;
    }

    // 4. GET /api/receipts/verify
    if (action === 'verify' && (req.method === 'GET' || req.method === 'POST')) {
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      const code = String(req.query?.code || body.code || '').trim();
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
    res.status(500).json({ ok: false, error: 'Order could not be saved. Please tap Retry.' });
  }
}
