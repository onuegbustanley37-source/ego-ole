import QRCode from 'qrcode';
import type { Order, TellerOcrData } from '../types/market';
import { formatNaira } from './utils';
import { getShortPaymentMethodLabel } from './trustAndWallet';

export const EGO_OLE_SUPPORT_WA_NUMBER = '2349116586105';
export const EGO_OLE_SUPPORT_PHONE_DISPLAY = '0911 658 6105';

export type UnifiedReceiptStatusKey =
  | 'awaiting_verification'
  | 'paid_in_escrow'
  | 'direct_pay_sent'
  | 'direct_pay_paid'
  | 'delivered'
  | 'released'
  | 'disputed'
  | 'cancelled';

export interface UnifiedOrderPaymentState {
  statusKey: UnifiedReceiptStatusKey;
  badgeLabel: string;
  badgeBg: string;
  badgeText: string;
  receiptNotice: string;
  isPaid: boolean;
  isSafePay: boolean;
  isDirectPay: boolean;
  isCancelled: boolean;
  isDisputed: boolean;
  isReleased: boolean;
  isDelivered: boolean;
  escrowStepIndex: number; // -1: awaiting confirmation (NONE ticked!), 1: Paid+Held, 2: Delivered, 3: Released
  showRetryPaystack: boolean;
  methodLabel: string;
  referenceText: string;
}

export const SAFEPAY_RECEIPT_NOTICE = 'PAID THROUGH EGO OLE SAFEPAY';
export const DIRECTPAY_RECEIPT_NOTICE =
  'PAID DIRECT TO VENDOR - EGO OLE DOES NOT HOLD THIS MONEY';

/**
 * Single source of truth driving AWAITING CONFIRMATION / PAID badges, escrow stepper ticks,
 * certificate receipt UI, PNG receipt, and WhatsApp receipt.
 * Never returns PAID - HELD BY EGO OLE unless Admin confirmed bank alert (paidAtMs / held).
 */
export function getUnifiedOrderPaymentState(order?: Partial<Order> | null): UnifiedOrderPaymentState {
  if (!order) {
    return {
      statusKey: 'awaiting_verification',
      badgeLabel: 'AWAITING CONFIRMATION',
      badgeBg: '#EAB308',
      badgeText: '#0A0A0A',
      receiptNotice: SAFEPAY_RECEIPT_NOTICE,
      isPaid: false,
      isSafePay: true,
      isDirectPay: false,
      isCancelled: false,
      isDisputed: false,
      isReleased: false,
      isDelivered: false,
      escrowStepIndex: -1,
      showRetryPaystack: false,
      methodLabel: 'Bank Transfer',
      referenceText: 'Awaiting confirmation',
    };
  }

  const isSafePay = order.paymentType !== 'direct' && order.paymentType !== 'pay_on_delivery';
  const isDirectPay = order.paymentType === 'direct';
  const isCancelled = order.status === 'cancelled';
  const isDisputed =
    order.deliveryStatus === 'disputed' || order.escrowStatus === 'on_hold_dispute';
  const isReleased =
    order.escrowStatus === 'released' ||
    order.deliveryStatus === 'confirmed_by_buyer' ||
    order.status === 'completed';
  const isDelivered = order.deliveryStatus === 'delivered';

  const isDirectConfirmed =
    isDirectPay &&
    (Boolean(order.paymentConfirmedByVendor) || order.directPayStatus === 'paid');
  const isSafePayVerified =
    isSafePay &&
    (order.escrowStatus === 'held' ||
      order.escrowStatus === 'released' ||
      order.escrowStatus === 'on_hold_dispute' ||
      Boolean(order.paidAtMs && order.paidAtMs > 0));

  const isPaid = isSafePay ? isSafePayVerified : isDirectConfirmed;

  const methodLabel =
    order.paymentMethod === 'bank_transfer'
      ? isDirectPay
        ? 'Direct Bank Transfer'
        : 'SafePay Bank Transfer'
      : order.paymentMethod
        ? getShortPaymentMethodLabel(order.paymentMethod)
        : isDirectPay
          ? 'Direct Bank Transfer'
          : 'SafePay Bank Transfer';

  const rawRef = (order.paymentReference || '').trim();
  const referenceText = rawRef || (isPaid ? 'Confirmed' : 'Awaiting confirmation');

  const isBankTransferMethod =
    !order.paymentMethod ||
    order.paymentMethod === 'bank_transfer' ||
    order.paymentMethod === 'opay_moniepoint';
  const showRetryPaystack =
    isSafePay && !isPaid && !isCancelled && !isBankTransferMethod;

  if (isCancelled) {
    return {
      statusKey: 'cancelled',
      badgeLabel: 'CANCELLED / REFUNDED',
      badgeBg: '#374151',
      badgeText: '#FFFFFF',
      receiptNotice: isDirectPay ? DIRECTPAY_RECEIPT_NOTICE : SAFEPAY_RECEIPT_NOTICE,
      isPaid: false,
      isSafePay,
      isDirectPay,
      isCancelled: true,
      isDisputed: false,
      isReleased: false,
      isDelivered: false,
      escrowStepIndex: -1,
      showRetryPaystack: false,
      methodLabel,
      referenceText,
    };
  }

  if (isDirectPay) {
    const isDirectDelivered =
      isDelivered ||
      order.deliveryStatus === 'confirmed_by_buyer' ||
      order.status === 'completed';
    const directBadgeLabel = isDirectDelivered
      ? 'DELIVERED (DIRECT PAY)'
      : isDirectConfirmed
        ? 'PAID DIRECT TO VENDOR'
        : 'AWAITING VENDOR CONFIRMATION';
    const directBadgeBg = isDirectDelivered || isDirectConfirmed ? '#0F766E' : '#1D4ED8';
    const directBadgeText = '#FFFFFF';
    return {
      statusKey: isDirectDelivered
        ? 'delivered'
        : isDirectConfirmed
          ? 'direct_pay_paid'
          : 'direct_pay_sent',
      badgeLabel: directBadgeLabel,
      badgeBg: directBadgeBg,
      badgeText: directBadgeText,
      receiptNotice: DIRECTPAY_RECEIPT_NOTICE,
      isPaid: isDirectConfirmed,
      isSafePay: false,
      isDirectPay: true,
      isCancelled: false,
      isDisputed: false,
      isReleased: isDirectConfirmed && isReleased,
      isDelivered,
      escrowStepIndex: isDirectConfirmed ? (isReleased ? 3 : isDelivered ? 2 : 1) : -1,
      showRetryPaystack: false,
      methodLabel,
      referenceText:
        rawRef || (isDirectConfirmed ? 'Confirmed by vendor' : 'Awaiting vendor confirmation'),
    };
  }

  if (isDisputed) {
    return {
      statusKey: 'disputed',
      badgeLabel: 'DISPUTED - FUNDS ON HOLD',
      badgeBg: '#DC2626',
      badgeText: '#FFFFFF',
      receiptNotice: SAFEPAY_RECEIPT_NOTICE,
      isPaid: true,
      isSafePay: true,
      isDirectPay: false,
      isCancelled: false,
      isDisputed: true,
      isReleased: false,
      isDelivered,
      escrowStepIndex: 1,
      showRetryPaystack: false,
      methodLabel,
      referenceText,
    };
  }

  if (!isSafePayVerified) {
    return {
      statusKey: 'awaiting_verification',
      badgeLabel: 'AWAITING CONFIRMATION',
      badgeBg: '#EAB308',
      badgeText: '#0A0A0A',
      receiptNotice: SAFEPAY_RECEIPT_NOTICE,
      isPaid: false,
      isSafePay: true,
      isDirectPay: false,
      isCancelled: false,
      isDisputed: false,
      isReleased: false,
      isDelivered: false,
      escrowStepIndex: -1,
      showRetryPaystack,
      methodLabel,
      referenceText,
    };
  }

  if (isReleased) {
    return {
      statusKey: 'released',
      badgeLabel: 'PAID - HELD BY EGO OLE (RELEASED)',
      badgeBg: '#16A34A',
      badgeText: '#FFFFFF',
      receiptNotice: SAFEPAY_RECEIPT_NOTICE,
      isPaid: true,
      isSafePay: true,
      isDirectPay: false,
      isCancelled: false,
      isDisputed: false,
      isReleased: true,
      isDelivered: true,
      escrowStepIndex: 3,
      showRetryPaystack: false,
      methodLabel,
      referenceText,
    };
  }

  if (isDelivered) {
    return {
      statusKey: 'delivered',
      badgeLabel: 'PAID - HELD BY EGO OLE (DELIVERED)',
      badgeBg: '#16A34A',
      badgeText: '#FFFFFF',
      receiptNotice: SAFEPAY_RECEIPT_NOTICE,
      isPaid: true,
      isSafePay: true,
      isDirectPay: false,
      isCancelled: false,
      isDisputed: false,
      isReleased: false,
      isDelivered: true,
      escrowStepIndex: 2,
      showRetryPaystack: false,
      methodLabel,
      referenceText,
    };
  }

  return {
    statusKey: 'paid_in_escrow',
    badgeLabel: 'PAID - HELD BY EGO OLE',
    badgeBg: '#16A34A',
    badgeText: '#FFFFFF',
    receiptNotice: SAFEPAY_RECEIPT_NOTICE,
    isPaid: true,
    isSafePay: true,
    isDirectPay: false,
    isCancelled: false,
    isDisputed: false,
    isReleased: false,
    isDelivered: false,
    escrowStepIndex: 1,
    showRetryPaystack: false,
    methodLabel,
    referenceText,
  };
}

/**
 * Masks phone number showing only last 4 digits like "**** 1234" so buyer privacy stays protected.
 */
export function maskBuyerPhoneLast4(phone?: string | null): string {
  const digits = (phone || '').replace(/\D/g, '');
  if (!digits) return '—';
  return `**** ${digits.slice(-4)}`;
}

/**
 * Masks phone number showing only last 4 digits ("**** 1234") on public verification & shared texts.
 */
export function maskBuyerPhone(phone?: string | null): string {
  return maskBuyerPhoneLast4(phone);
}

/**
 * Formats date and time in Africa/Lagos timezone as "28 Dec 2026, 8:45 PM".
 */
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

export function formatReceiptDateTime(ms?: number | null): string {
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
    // Fallback below uses exact UTC+1 (Africa/Lagos has no DST)
  }
  const wat = new Date(safeMs + 60 * 60 * 1000);
  const h24 = wat.getUTCHours();
  const h12 = h24 % 12 || 12;
  const min = String(wat.getUTCMinutes()).padStart(2, '0');
  const ampm = h24 >= 12 ? 'PM' : 'AM';
  return `${wat.getUTCDate()} ${LAGOS_MONTH_SHORT[wat.getUTCMonth()]} ${wat.getUTCFullYear()}, ${h12}:${min} ${ampm}`;
}

export function getReceiptVerifyUrl(orderCode: string, verificationCode?: string): string {
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://www.egooleapp.com';
  const base = `${origin}/verify/${encodeURIComponent((orderCode || '').trim())}`;
  return verificationCode
    ? `${base}?code=${encodeURIComponent(verificationCode.trim().toUpperCase())}`
    : base;
}

export function buildMarketLocationLine(order: Partial<Order>): string {
  const parts = [
    order.vendorTown || order.buyerTown || '',
    order.vendorState || order.buyerState ? `${order.vendorState || order.buyerState} State` : '',
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(', ') : 'South East Nigeria';
}

/**
 * Builds WhatsApp text receipt message (SafePay & Direct Pay versions).
 */
export function buildWhatsAppReceiptText(order: Order): string {
  const state = getUnifiedOrderPaymentState(order);
  const code = (order.verificationCode || '').trim() || 'PENDING';
  const dateText = formatReceiptDateTime(order.paidAtMs || order.snapshotTimestamp);
  const maskedPhone = maskBuyerPhoneLast4(order.buyerAccountPhone || order.buyerPhone);
  const marketLoc = buildMarketLocationLine(order);
  const deliveryFee = Math.max(0, Math.round(Number(order.deliveryFee) || 0));
  const safePayFee = Math.max(0, Math.round(Number(order.safePayFee) || 0));
  const unitPrice = Math.max(0, Math.round(Number(order.unitPrice) || 0));
  const qty = Math.max(1, Math.round(Number(order.quantity) || 1));
  const itemDisplay = `${order.itemName}${order.variantLabel ? ` (${order.variantLabel})` : ''} x${qty} - ${formatNaira(unitPrice)}`;
  const deliveryLine = deliveryFee > 0 ? `Delivery ${formatNaira(deliveryFee)}` : 'Pickup FREE';
  const totalFormatted = formatNaira(order.totalAmount);

  if (state.isDirectPay) {
    return [
      '🛡️ *EGO OLE DIRECT PAY RECEIPT*',
      state.receiptNotice,
      '━━━━━━━━━━━━━━━━━━',
      `*Status:* ${state.badgeLabel}`,
      `*Order ID:* ${order.orderCode}`,
      `*Reference ID:* ${state.referenceText}`,
      `*Verification Code:* ${code}`,
      `*Date (Africa/Lagos):* ${dateText}`,
      '━━━━━━━━━━━━━━━━━━',
      `*Buyer:* ${order.buyerName || 'Market Buyer'}`,
      `*Buyer Phone:* ${maskedPhone}`,
      `*Vendor:* ${order.stallName || order.vendorName || 'Vendor Stall'}`,
      `*Vendor Phone:* ${order.vendorPhone || '—'}`,
      `*Market:* ${marketLoc}`,
      '━━━━━━━━━━━━━━━━━━',
      '*Item(s):*',
      itemDisplay,
      `*Delivery:* ${deliveryLine}`,
      '━━━━━━━━━━━━━━━━━━',
      `*TOTAL AMOUNT: ${totalFormatted}*`,
      `*Payment Method:* ${state.methodLabel}`,
      '━━━━━━━━━━━━━━━━━━',
      'Vendor must confirm bank alert before releasing goods.',
      '*EGO OLE - Buy Safe, Sell Safe.*',
    ].join('\n');
  }

  return [
    '🛡️ *EGO OLE SAFEPAY RECEIPT*',
    state.receiptNotice,
    '━━━━━━━━━━━━━━━━━━',
    `*Status:* ${state.badgeLabel}`,
    `*Order ID:* ${order.orderCode}`,
    `*Reference ID:* ${state.referenceText}`,
    `*Verification Code:* ${code}`,
    `*Date (Africa/Lagos):* ${dateText}`,
    '━━━━━━━━━━━━━━━━━━',
    `*Buyer:* ${order.buyerName || 'Market Buyer'}`,
    `*Buyer Phone:* ${maskedPhone}`,
    `*Vendor:* ${order.stallName || order.vendorName || 'Vendor Stall'}`,
    `*Vendor Phone:* ${order.vendorPhone || '—'}`,
    `*Market:* ${marketLoc}`,
    '━━━━━━━━━━━━━━━━━━',
    '*Item(s):*',
    itemDisplay,
    `*Delivery:* ${deliveryLine}`,
    `*Safe Pay Fee:* ${formatNaira(safePayFee)}`,
    '━━━━━━━━━━━━━━━━━━',
    `*TOTAL AMOUNT: ${totalFormatted}*`,
    `*Payment Method:* ${state.methodLabel}`,
    '━━━━━━━━━━━━━━━━━━',
    state.isPaid
      ? '🔒 Funds confirmed and held by EGO OLE until delivery.'
      : '⏳ Receipt received — awaiting EGO OLE admin bank alert confirmation.',
    '*EGO OLE - Buy Safe, Sell Safe.*',
  ].join('\n');
}

export function buildWhatsAppReceiptSupportUrl(order: Order): string {
  const msg = buildWhatsAppReceiptText(order);
  return `https://wa.me/${EGO_OLE_SUPPORT_WA_NUMBER}?text=${encodeURIComponent(msg)}`;
}

/**
 * Safely calls server endpoint to get or create the order's immutable XXXX-XXXX verification code.
 */
export async function requestOrderVerificationCodeFromServer(
  order: Order
): Promise<string | null> {
  try {
    const res = await fetch('/api/receipts/issue-code', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        orderId: order.id,
        orderCode: order.orderCode,
      }),
    });
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    const raw = await res.text();
    if (!raw || (!contentType.includes('application/json') && /^\s*</.test(raw))) {
      return order.verificationCode || null;
    }
    const data = JSON.parse(raw) as { ok?: boolean; verificationCode?: string };
    if (res.ok && data.ok && typeof data.verificationCode === 'string' && data.verificationCode.trim()) {
      return data.verificationCode.trim().toUpperCase();
    }
    return order.verificationCode || null;
  } catch {
    return order.verificationCode || null;
  }
}

export interface LiveReceiptFetchResult {
  ok: boolean;
  order?: Partial<Order>;
  liveMeta?: {
    isPaid: boolean;
    isDirectPay: boolean;
    statusLabel: string;
    receiptNotice: string;
    badgeBg: string;
    badgeText: string;
    lagosDate: string;
  };
}

/**
 * Fetches live status straight from Supabase via /api/receipts/live every time receipt opens.
 */
export async function fetchLiveOrderStatusFromServer(
  orderId?: string,
  orderCode?: string
): Promise<LiveReceiptFetchResult> {
  const cleanId = (orderId || '').trim();
  const cleanCode = (orderCode || '').trim();
  if (!cleanId && !cleanCode) return { ok: false };
  try {
    const params = new URLSearchParams();
    if (cleanId) params.set('orderId', cleanId);
    if (cleanCode) params.set('orderCode', cleanCode);
    const res = await fetch(`/api/receipts/live?${params.toString()}`, {
      cache: 'no-store',
    });
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    const raw = await res.text();
    if (!raw || (!contentType.includes('application/json') && /^\s*</.test(raw))) {
      return { ok: false };
    }
    const data = JSON.parse(raw) as LiveReceiptFetchResult;
    if (res.ok && data.ok && data.order) {
      return data;
    }
    return { ok: false };
  } catch {
    return { ok: false };
  }
}

export interface AnalyzeTellerPayload {
  orderId?: string;
  orderCode?: string;
  receiptImageUrl: string;
  totalAmount?: number;
  createdAtMs?: number;
  paymentType?: string;
  expectedRecipientAccount?: string;
  expectedRecipientName?: string;
}

export interface AnalyzeTellerResult {
  ok: boolean;
  receiptImageHash?: string;
  tellerSuspect?: boolean;
  tellerFlagReasons?: string[];
  tellerOcrData?: TellerOcrData;
}

/**
 * Analyzes uploaded bank teller via server-side OCR + duplicate SHA-256 hash check.
 * Never rejects orders automatically — saves SUSPECT flags for Admin review.
 */
export async function analyzeTellerOnServer(
  payload: AnalyzeTellerPayload
): Promise<AnalyzeTellerResult> {
  try {
    const res = await fetch('/api/receipts/analyze-teller', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    const raw = await res.text();
    if (!raw || (!contentType.includes('application/json') && /^\s*</.test(raw))) {
      return { ok: false };
    }
    const data = JSON.parse(raw) as AnalyzeTellerResult;
    if (res.ok && data.ok) {
      return data;
    }
    return { ok: false };
  } catch {
    return { ok: false };
  }
}

export interface VerifyReceiptApiResult {
  valid: boolean;
  message: string;
  receipt?: {
    orderId: string;
    verificationCode: string;
    codeMatched?: boolean;
    status: string;
    statusLabel: string;
    receiptNotice?: string;
    badgeBg: string;
    badgeText: string;
    isPaid: boolean;
    isDirectPay?: boolean;
    paymentType: string;
    totalAmount: number;
    vendorStallName: string;
    vendorPhone?: string;
    market: string;
    itemName: string;
    productImageUrl?: string;
    quantity: number;
    variantLabel?: string;
    deliveryFee: number;
    safePayFee: number;
    date: string;
    paymentMethod: string;
    reference: string;
    buyerPhoneMasked: string;
    buyerPhoneLast4?: string;
  };
}

export const INVALID_RECEIPT_MESSAGE =
  'INVALID RECEIPT - This code was not found in the EGO OLE system. Do not release goods.';

export async function verifyReceiptOnServer(
  orderId: string,
  code: string
): Promise<VerifyReceiptApiResult> {
  const cleanOrderId = (orderId || '').trim();
  const cleanCode = (code || '').trim().toUpperCase();
  if (!cleanOrderId || !cleanCode) {
    return {
      valid: false,
      message: INVALID_RECEIPT_MESSAGE,
    };
  }
  try {
    const res = await fetch(
      `/api/receipts/verify?orderId=${encodeURIComponent(cleanOrderId)}&code=${encodeURIComponent(cleanCode)}`,
      { cache: 'no-store' }
    );
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    const raw = await res.text();
    if (!raw || (!contentType.includes('application/json') && /^\s*</.test(raw))) {
      return {
        valid: false,
        message: 'Confirming your payment, please refresh in a few seconds.',
      };
    }
    const data = JSON.parse(raw) as Partial<VerifyReceiptApiResult>;
    if (res.ok && data.valid && data.receipt) {
      return {
        valid: true,
        message: data.message || 'VERIFIED AUTHENTIC EGO OLE RECEIPT',
        receipt: data.receipt,
      };
    }
    return {
      valid: false,
      message: data.message || INVALID_RECEIPT_MESSAGE,
    };
  } catch {
    return {
      valid: false,
      message: 'Confirming your payment, please refresh in a few seconds.',
    };
  }
}

function loadImageSafe(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export interface ReceiptPngOptions {
  accountPhone?: string;
}

/**
 * Renders the dark, gold-bordered premium EGO OLE certificate receipt PNG:
 * - Dark #0A0A0A certificate canvas with #D4AF37 gold double border
 * - Top centered EGO OLE logo + certificate header
 * - Live status badge + SafePay / Direct Pay notice bar
 * - Product image + name + qty + Naira amount
 * - Buyer account phone, Vendor phone, Order ID, Reference ID, Payment Method, Africa/Lagos timestamp
 * - Large 8-char verification code + scannable QR code
 */
export async function generateReceiptPngDataUrl(
  order: Order,
  options?: ReceiptPngOptions
): Promise<string> {
  const W = 900;
  const H = 1360;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not initialize receipt canvas.');

  const state = getUnifiedOrderPaymentState(order);
  const code = (order.verificationCode || '').trim().toUpperCase() || 'PENDING';
  const verifyUrl = getReceiptVerifyUrl(order.orderCode, code !== 'PENDING' ? code : undefined);
  const dateStr = formatReceiptDateTime(order.paidAtMs || order.snapshotTimestamp);
  const buyerAccountPhone =
    (options?.accountPhone || order.buyerAccountPhone || order.buyerPhone || '').trim() || '—';
  const vendorPhone = (order.vendorPhone || '').trim() || '—';
  const qty = Math.max(1, Math.round(Number(order.quantity) || 1));
  const totalAmount = Math.max(0, Math.round(Number(order.totalAmount) || 0));

  // Dark premium certificate background
  ctx.fillStyle = '#0A0A0A';
  ctx.fillRect(0, 0, W, H);

  // Inner certificate panel
  ctx.fillStyle = '#111111';
  roundRectPath(ctx, 22, 22, W - 44, H - 44, 18);
  ctx.fill();

  // Double gold certificate border
  ctx.strokeStyle = '#D4AF37';
  ctx.lineWidth = 6;
  ctx.strokeRect(20, 20, W - 40, H - 40);
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(32, 32, W - 64, H - 64);

  // Subtle diagonal gold watermark
  ctx.save();
  ctx.beginPath();
  ctx.rect(34, 34, W - 68, H - 68);
  ctx.clip();
  ctx.translate(W / 2, H / 2);
  ctx.rotate(-Math.PI / 5.5);
  ctx.font = 'bold 26px sans-serif';
  ctx.fillStyle = 'rgba(212, 175, 55, 0.045)';
  ctx.textAlign = 'center';
  const wmText = `EGO OLE · ${order.orderCode}`;
  for (let y = -800; y <= 800; y += 120) {
    for (let x = -700; x <= 700; x += 380) {
      ctx.fillText(wmText, x, y);
    }
  }
  ctx.restore();

  // Centered EGO OLE logo at top
  const [logoImg, prodImg] = await Promise.all([
    loadImageSafe('/logo.png'),
    loadImageSafe(order.productImageUrl || ''),
  ]);
  const logoCx = W / 2;
  const logoCy = 90;
  const logoR = 36;
  ctx.save();
  ctx.beginPath();
  ctx.arc(logoCx, logoCy, logoR + 3, 0, Math.PI * 2);
  ctx.fillStyle = '#D4AF37';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(logoCx, logoCy, logoR, 0, Math.PI * 2);
  ctx.fillStyle = '#0A0A0A';
  ctx.fill();
  ctx.clip();
  if (logoImg) {
    ctx.drawImage(logoImg, logoCx - logoR, logoCy - logoR, logoR * 2, logoR * 2);
  } else {
    ctx.fillStyle = '#D4AF37';
    ctx.font = '900 18px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('EGO', logoCx, logoCy - 8);
    ctx.fillText('OLE', logoCx, logoCy + 10);
  }
  ctx.restore();

  // Title below centered logo
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#D4AF37';
  ctx.font = '900 28px sans-serif';
  ctx.fillText('EGO OLE OFFICIAL PAYMENT CERTIFICATE', W / 2, 160);

  // Payment Type Notice Ribbon (distinct SafePay vs DirectPay)
  const noticeBg = state.isDirectPay ? '#1E3A8A' : '#14532D';
  const noticeBorder = state.isDirectPay ? '#60A5FA' : '#D4AF37';
  ctx.fillStyle = noticeBg;
  roundRectPath(ctx, 56, 178, W - 112, 42, 8);
  ctx.fill();
  ctx.strokeStyle = noticeBorder;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 15px sans-serif';
  ctx.fillText(state.receiptNotice, W / 2, 204, W - 140);

  // Status Badge
  let cursorY = 236;
  ctx.font = '900 16px sans-serif';
  const badgeW = Math.min(W - 112, Math.max(420, Math.ceil(ctx.measureText(state.badgeLabel).width) + 64));
  const badgeH = 44;
  ctx.fillStyle = state.badgeBg;
  roundRectPath(ctx, (W - badgeW) / 2, cursorY, badgeW, badgeH, 10);
  ctx.fill();
  ctx.fillStyle = state.badgeText;
  ctx.fillText(state.badgeLabel, W / 2, cursorY + 28, badgeW - 24);
  cursorY += 66;

  // Product Card with image + name + Naira amount
  ctx.fillStyle = '#181818';
  roundRectPath(ctx, 56, cursorY, W - 112, 118, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.5)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const thumbX = 76;
  const thumbY = cursorY + 17;
  const thumbSize = 84;
  ctx.fillStyle = '#0A0A0A';
  roundRectPath(ctx, thumbX, thumbY, thumbSize, thumbSize, 10);
  ctx.fill();
  ctx.save();
  roundRectPath(ctx, thumbX, thumbY, thumbSize, thumbSize, 10);
  ctx.clip();
  if (prodImg) {
    ctx.drawImage(prodImg, thumbX, thumbY, thumbSize, thumbSize);
  } else {
    ctx.fillStyle = '#D4AF37';
    ctx.font = '800 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PRODUCT', thumbX + thumbSize / 2, thumbY + thumbSize / 2 + 4);
  }
  ctx.restore();

  const infoX = thumbX + thumbSize + 20;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 20px sans-serif';
  const prodName = `${order.itemName}${order.variantLabel ? ` (${order.variantLabel})` : ''}`;
  ctx.fillText(prodName.length > 34 ? `${prodName.slice(0, 31)}...` : prodName, infoX, cursorY + 46);
  ctx.fillStyle = '#CBD5E1';
  ctx.font = '700 15px sans-serif';
  ctx.fillText(`Quantity: ${qty} · Unit: ${formatNaira(order.unitPrice)}`, infoX, cursorY + 76);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#D4AF37';
  ctx.font = '900 30px monospace';
  ctx.fillText(formatNaira(totalAmount), W - 76, cursorY + 68);
  cursorY += 144;

  // Detail rows
  const drawRow = (label: string, value: string, mono = false) => {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#94A3B8';
    ctx.font = '700 15px sans-serif';
    ctx.fillText(label, 64, cursorY);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = mono ? '800 16px monospace' : '800 16px sans-serif';
    const clipped = value.length > 42 ? `${value.slice(0, 39)}...` : value;
    ctx.fillText(clipped, W - 64, cursorY);

    cursorY += 16;
    ctx.strokeStyle = 'rgba(212, 175, 55, 0.2)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(64, cursorY);
    ctx.lineTo(W - 64, cursorY);
    ctx.stroke();
    cursorY += 32;
  };

  drawRow('Order ID', order.orderCode, true);
  drawRow('Reference ID', state.referenceText, true);
  drawRow('Payment Method', state.methodLabel);
  drawRow('Date & Time (Africa/Lagos)', dateStr);
  drawRow('Buyer Name', order.buyerName || 'Market Buyer');
  drawRow('Buyer Account Phone', buyerAccountPhone, true);
  drawRow('Vendor / Store', order.stallName || order.vendorName || 'Vendor Stall');
  drawRow('Vendor Phone', vendorPhone, true);

  // Verification Code + QR Security Box
  cursorY += 8;
  const boxH = 250;
  ctx.fillStyle = '#141414';
  roundRectPath(ctx, 56, cursorY, W - 112, boxH, 14);
  ctx.fill();
  ctx.strokeStyle = '#D4AF37';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  let qrDataUrl = '';
  try {
    qrDataUrl = await QRCode.toDataURL(verifyUrl, {
      width: 240,
      margin: 1,
      color: { dark: '#0A0A0A', light: '#FFFFFF' },
    });
  } catch {
    qrDataUrl = '';
  }
  const qrImg = qrDataUrl ? await loadImageSafe(qrDataUrl) : null;
  const qrSize = 180;
  const qrX = 84;
  const qrY = cursorY + 35;
  ctx.fillStyle = '#FFFFFF';
  roundRectPath(ctx, qrX - 6, qrY - 6, qrSize + 12, qrSize + 12, 10);
  ctx.fill();
  if (qrImg) {
    ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);
  }

  const textX = qrX + qrSize + 36;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#D4AF37';
  ctx.font = '900 16px sans-serif';
  ctx.fillText('LIVE VERIFICATION CODE', textX, cursorY + 52);

  ctx.fillStyle = '#CBD5E1';
  ctx.font = '600 14px sans-serif';
  ctx.fillText('Scan QR or check code live on /verify', textX, cursorY + 76);

  ctx.fillStyle = '#0A0A0A';
  roundRectPath(ctx, textX, cursorY + 94, 340, 68, 10);
  ctx.fill();
  ctx.strokeStyle = '#D4AF37';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#D4AF37';
  ctx.font = '900 34px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(code, textX + 170, cursorY + 139);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#FCA5A5';
  ctx.font = '800 14px sans-serif';
  ctx.fillText('⚠ Always verify live DB status before releasing goods.', textX, cursorY + 194);
  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 12px monospace';
  ctx.fillText(`/verify/${order.orderCode}`, textX, cursorY + 218);

  // Footer
  ctx.textAlign = 'center';
  ctx.fillStyle = '#D4AF37';
  ctx.font = '800 17px sans-serif';
  ctx.fillText('EGO OLE · Official Verified Transaction Certificate', W / 2, H - 54);

  return canvas.toDataURL('image/png');
}

function dataUrlToBlob(dataUrl: string): Blob {
  const parts = dataUrl.split(',');
  const mime = parts[0].match(/:(.*?);/)?.[1] || 'image/png';
  const binary = atob(parts[1] || '');
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

export async function downloadReceiptPng(
  order: Order,
  options?: ReceiptPngOptions
): Promise<void> {
  const dataUrl = await generateReceiptPngDataUrl(order, options);
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = `EGO-OLE-Receipt-${order.orderCode}.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export async function shareReceiptPng(
  order: Order,
  options?: ReceiptPngOptions
): Promise<'shared' | 'downloaded'> {
  const dataUrl = await generateReceiptPngDataUrl(order, options);
  const blob = dataUrlToBlob(dataUrl);
  const filename = `EGO-OLE-Receipt-${order.orderCode}.png`;
  const file = new File([blob], filename, { type: 'image/png' });

  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] })
  ) {
    try {
      await navigator.share({
        title: `EGO OLE Receipt - ${order.orderCode}`,
        text: `Verify this receipt on EGO OLE: ${order.orderCode} / Code: ${order.verificationCode || 'PENDING'}`,
        files: [file],
      });
      return 'shared';
    } catch {
      // user cancelled or share blocked — fall through to download
    }
  }

  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  return 'downloaded';
}
