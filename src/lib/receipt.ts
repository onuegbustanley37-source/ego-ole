import QRCode from 'qrcode';
import type { Order } from '../types/market';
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
  isPaid: boolean;
  isSafePay: boolean;
  isDirectPay: boolean;
  isCancelled: boolean;
  isDisputed: boolean;
  isReleased: boolean;
  isDelivered: boolean;
  escrowStepIndex: number; // -1: awaiting verification (NONE ticked!), 1: Paid+In Escrow, 2: Delivered, 3: Released
  showRetryPaystack: boolean;
  methodLabel: string;
  referenceText: string;
}

/**
 * Single source of truth driving UNPAID/AWAITING/PAID badges, escrow stepper ticks,
 * receipt PNG status badge, WhatsApp text receipt, and Retry Paystack button visibility.
 * Never returns PAID unless Admin confirmed money entered EGO OLE or Paystack verified it.
 */
export function getUnifiedOrderPaymentState(order?: Partial<Order> | null): UnifiedOrderPaymentState {
  if (!order) {
    return {
      statusKey: 'awaiting_verification',
      badgeLabel: 'BUYER PAID - AWAITING VENDOR CONFIRMATION',
      badgeBg: '#EAB308',
      badgeText: '#0A0A0A',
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
      ? 'Bank Transfer'
      : order.paymentMethod
        ? getShortPaymentMethodLabel(order.paymentMethod)
        : isDirectPay
          ? 'Bank Transfer (Direct Pay)'
          : 'Bank Transfer';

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
      ? 'DELIVERED'
      : isDirectConfirmed
        ? 'PAID TO VENDOR'
        : 'BUYER PAID - AWAITING VENDOR CONFIRMATION';
    const directBadgeBg = isDirectDelivered || isDirectConfirmed ? '#16A34A' : '#EAB308';
    const directBadgeText = isDirectDelivered || isDirectConfirmed ? '#FFFFFF' : '#0A0A0A';
    return {
      statusKey: isDirectDelivered
        ? 'delivered'
        : isDirectConfirmed
          ? 'direct_pay_paid'
          : 'direct_pay_sent',
      badgeLabel: directBadgeLabel,
      badgeBg: directBadgeBg,
      badgeText: directBadgeText,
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
      referenceText: rawRef || (isDirectConfirmed ? 'Confirmed by vendor' : 'Awaiting vendor confirmation'),
    };
  }

  if (isDisputed) {
    return {
      statusKey: 'disputed',
      badgeLabel: 'DISPUTED - FUNDS ON HOLD',
      badgeBg: '#DC2626',
      badgeText: '#FFFFFF',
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

  if (isReleased) {
    return {
      statusKey: 'released',
      badgeLabel: 'PAID TO VENDOR',
      badgeBg: '#16A34A',
      badgeText: '#FFFFFF',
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

  if (!isSafePayVerified) {
    return {
      statusKey: 'awaiting_verification',
      badgeLabel: 'BUYER PAID - AWAITING VENDOR CONFIRMATION',
      badgeBg: '#EAB308',
      badgeText: '#0A0A0A',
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

  if (isDelivered) {
    return {
      statusKey: 'delivered',
      badgeLabel: 'DELIVERED',
      badgeBg: '#16A34A',
      badgeText: '#FFFFFF',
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
    badgeLabel: 'PAID - IN ESCROW',
    badgeBg: '#16A34A',
    badgeText: '#FFFFFF',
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
 * Masks phone number like "0803 *** 1234" so buyer privacy stays protected on shared receipts.
 */
export function maskBuyerPhone(phone?: string | null): string {
  const digits = (phone || '').replace(/\D/g, '');
  if (!digits) return '—';
  if (digits.length < 7) return `${digits.slice(0, 2)}***`;
  return `${digits.slice(0, 4)} *** ${digits.slice(-4)}`;
}

export function formatReceiptDateTime(ms?: number | null): string {
  const safeMs = typeof ms === 'number' && ms > 0 ? ms : Date.now();
  try {
    return new Date(safeMs).toLocaleString('en-NG', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return new Date(safeMs).toISOString();
  }
}

export function getReceiptVerifyUrl(orderCode: string, verificationCode?: string): string {
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://egooleapp.com.ng';
  const base = `${origin}/verify/${encodeURIComponent((orderCode || '').trim())}`;
  return verificationCode ? `${base}?code=${encodeURIComponent(verificationCode.trim().toUpperCase())}` : base;
}

export function buildMarketLocationLine(order: Partial<Order>): string {
  const parts = [
    order.vendorTown || order.buyerTown || '',
    order.vendorState || order.buyerState ? `${order.vendorState || order.buyerState} State` : '',
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(', ') : 'South East Nigeria';
}

/**
 * Builds the exact WhatsApp text receipt message (Safe Pay & Direct Pay versions).
 */
export function buildWhatsAppReceiptText(order: Order): string {
  const state = getUnifiedOrderPaymentState(order);
  const code = (order.verificationCode || '').trim() || 'PENDING';
  const dateText = formatReceiptDateTime(order.paidAtMs || order.snapshotTimestamp);
  const maskedPhone = maskBuyerPhone(order.buyerPhone);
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
      '━━━━━━━━━━━━━━━━━━',
      `*Status:* ${state.badgeLabel}`,
      `*Order ID:* ${order.orderCode}`,
      `*Verification Code:* ${code}`,
      `*Date:* ${dateText}`,
      '━━━━━━━━━━━━━━━━━━',
      `*Buyer:* ${order.buyerName || 'Market Buyer'}`,
      `*Buyer Phone:* ${maskedPhone}`,
      `*Vendor:* ${order.stallName || order.vendorName || 'Vendor Stall'}`,
      `*Market:* ${marketLoc}`,
      '━━━━━━━━━━━━━━━━━━',
      '*Item(s):*',
      itemDisplay,
      `*Delivery:* ${deliveryLine}`,
      '━━━━━━━━━━━━━━━━━━',
      `*TOTAL PAID: ${totalFormatted}*`,
      `*Payment Method:* ${state.methodLabel}`,
      `*Reference:* ${state.referenceText}`,
      '━━━━━━━━━━━━━━━━━━',
      'Vendor must confirm bank alert before releasing goods.',
      '*EGO OLE - Buy Safe, Sell Safe.*',
    ].join('\n');
  }

  const statusText = state.isReleased
    ? 'PAID TO VENDOR ✅'
    : state.isDelivered
      ? 'DELIVERED ✅'
      : state.isPaid
        ? 'PAID - IN ESCROW ✅'
        : state.isCancelled
          ? 'CANCELLED / REFUNDED'
          : 'BUYER PAID - AWAITING VENDOR CONFIRMATION';

  return [
    '🛡️ *EGO OLE SAFE PAY RECEIPT*',
    '━━━━━━━━━━━━━━━━━━',
    `*Status:* ${statusText}`,
    `*Order ID:* ${order.orderCode}`,
    `*Verification Code:* ${code}`,
    `*Date:* ${dateText}`,
    '━━━━━━━━━━━━━━━━━━',
    `*Buyer:* ${order.buyerName || 'Market Buyer'}`,
    `*Buyer Phone:* ${maskedPhone}`,
    `*Vendor:* ${order.stallName || order.vendorName || 'Vendor Stall'}`,
    `*Market:* ${marketLoc}`,
    '━━━━━━━━━━━━━━━━━━',
    '*Item(s):*',
    itemDisplay,
    `*Delivery:* ${deliveryLine}`,
    `*Safe Pay Fee:* ${formatNaira(safePayFee)}`,
    '━━━━━━━━━━━━━━━━━━',
    `*TOTAL PAID: ${totalFormatted}*`,
    `*Payment Method:* ${state.methodLabel}`,
    `*Reference:* ${state.referenceText}`,
    '━━━━━━━━━━━━━━━━━━',
    '🔒 Funds are safely held in EGO OLE Safe Pay escrow.',
    'Vendor receives payout after buyer confirms delivery.',
    '*EGO OLE - Buy Safe, Sell Safe.*',
  ].join('\n');
}

export function buildWhatsAppReceiptSupportUrl(order: Order): string {
  const msg = buildWhatsAppReceiptText(order);
  return `https://wa.me/${EGO_OLE_SUPPORT_WA_NUMBER}?text=${encodeURIComponent(msg)}`;
}

/**
 * Safely calls server endpoint to get or create the order's immutable XXXX-XXXX verification code.
 * Never throws raw JSON parsing errors to customers.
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

export interface VerifyReceiptApiResult {
  valid: boolean;
  message: string;
  receipt?: {
    orderId: string;
    verificationCode: string;
    status: string;
    statusLabel: string;
    badgeBg: string;
    badgeText: string;
    isPaid: boolean;
    paymentType: string;
    totalAmount: number;
    vendorStallName: string;
    market: string;
    itemName: string;
    quantity: number;
    variantLabel?: string;
    deliveryFee: number;
    safePayFee: number;
    date: string;
    paymentMethod: string;
    reference: string;
    buyerPhoneMasked: string;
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

/**
 * Renders the professional bank-style PNG receipt with:
 * - Black header bar + small circular existing EGO OLE logo + gold title
 * - Gold guilloche wave bank-paper pattern + diagonal repeated watermark
 * - Status badge (yellow / green / blue)
 * - Scannable QR code + XXXX-XXXX verification code + red anti-fake warning
 */
export async function generateReceiptPngDataUrl(order: Order): Promise<string> {
  const W = 900;
  const H = 1280;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not initialize receipt canvas.');

  const state = getUnifiedOrderPaymentState(order);
  const code = (order.verificationCode || '').trim().toUpperCase() || 'PENDING';
  const verifyUrl = getReceiptVerifyUrl(order.orderCode, code !== 'PENDING' ? code : undefined);
  const dateStr = formatReceiptDateTime(order.paidAtMs || order.snapshotTimestamp);
  const marketStr = buildMarketLocationLine(order);
  const maskedPhone = maskBuyerPhone(order.buyerPhone);
  const unitPrice = Math.max(0, Math.round(Number(order.unitPrice) || 0));
  const qty = Math.max(1, Math.round(Number(order.quantity) || 1));
  const productTotal = Math.max(0, Math.round(Number(order.productPrice) || unitPrice * qty));
  const deliveryFee = Math.max(0, Math.round(Number(order.deliveryFee) || 0));
  const safePayFee = Math.max(0, Math.round(Number(order.safePayFee) || 0));
  const totalAmount = Math.max(0, Math.round(Number(order.totalAmount) || 0));

  // Crisp ivory/white bank paper background
  ctx.fillStyle = '#FFFDF7';
  ctx.fillRect(0, 0, W, H);

  // Subtle gold outer security border
  ctx.strokeStyle = '#C9A227';
  ctx.lineWidth = 8;
  ctx.strokeRect(16, 16, W - 32, H - 32);
  ctx.strokeStyle = '#0A0A0A';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(26, 26, W - 52, H - 52);

  // Faint gold guilloche wave pattern (like bank paper)
  ctx.save();
  ctx.beginPath();
  ctx.rect(28, 150, W - 56, H - 230);
  ctx.clip();
  ctx.strokeStyle = 'rgba(201, 162, 39, 0.12)';
  ctx.lineWidth = 1;
  for (let row = 0; row < 28; row++) {
    const baseY = 160 + row * 40;
    ctx.beginPath();
    for (let x = 20; x <= W - 20; x += 6) {
      const y =
        baseY +
        Math.sin((x + row * 25) * 0.018) * 14 +
        Math.cos((x - row * 12) * 0.042) * 5;
      if (x === 20) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // Faint diagonal repeated watermark: "EGO OLE - {OrderID}"
  ctx.translate(W / 2, H / 2);
  ctx.rotate(-Math.PI / 5.5);
  ctx.font = 'bold 26px sans-serif';
  ctx.fillStyle = 'rgba(10, 10, 10, 0.048)';
  ctx.textAlign = 'center';
  const wmText = `EGO OLE - ${order.orderCode}`;
  for (let y = -760; y <= 760; y += 110) {
    for (let x = -700; x <= 700; x += 360) {
      ctx.fillText(wmText, x, y);
    }
  }
  ctx.restore();

  // BLACK HEADER BAR (#0A0A0A)
  ctx.fillStyle = '#0A0A0A';
  ctx.fillRect(28, 28, W - 56, 126);
  ctx.fillStyle = '#D4AF37';
  ctx.fillRect(28, 150, W - 56, 5);

  // Small circular existing EGO OLE logo (left of header)
  const logoImg = await loadImageSafe('/logo.png');
  const logoCx = 86;
  const logoCy = 91;
  const logoR = 30;
  ctx.save();
  ctx.beginPath();
  ctx.arc(logoCx, logoCy, logoR + 2, 0, Math.PI * 2);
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
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('EGO', logoCx, logoCy - 6);
    ctx.fillText('OLE', logoCx, logoCy + 8);
  }
  ctx.restore();

  // Brand name + tagline
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#D4AF37';
  ctx.font = '900 32px sans-serif';
  ctx.fillText('EGO OLE', 132, 88);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 13px sans-serif';
  ctx.fillText('KNOW BEFORE YOU BUY!', 134, 112);

  // Right header receipt label
  ctx.textAlign = 'right';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 19px sans-serif';
  ctx.fillText(state.isDirectPay ? 'DIRECT PAY RECEIPT' : 'SAFE PAY RECEIPT', W - 56, 86);
  ctx.fillStyle = '#D4AF37';
  ctx.font = '700 13px monospace';
  ctx.fillText(order.orderCode, W - 56, 112);

  // STATUS BADGE
  let cursorY = 186;
  ctx.textAlign = 'center';
  ctx.font = '900 16px sans-serif';
  const measuredBadgeTextW = ctx.measureText(state.badgeLabel).width;
  const badgeW = Math.min(W - 96, Math.max(420, Math.ceil(measuredBadgeTextW) + 56));
  const badgeH = 44;
  const badgeX = (W - badgeW) / 2;
  ctx.fillStyle = state.badgeBg;
  roundRectPath(ctx, badgeX, cursorY, badgeW, badgeH, 8);
  ctx.fill();
  ctx.fillStyle = state.badgeText;
  ctx.font = '900 16px sans-serif';
  ctx.fillText(state.badgeLabel, W / 2, cursorY + 28, badgeW - 24);
  cursorY += 72;

  // Section divider helper
  const drawSectionRule = (y: number) => {
    ctx.strokeStyle = 'rgba(10, 10, 10, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(64, y);
    ctx.lineTo(W - 64, y);
    ctx.stroke();
  };

  // Detail rows helper
  const drawRow = (label: string, value: string, mono = false) => {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#555555';
    ctx.font = '700 16px sans-serif';
    ctx.fillText(label, 68, cursorY);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#0A0A0A';
    ctx.font = mono ? '800 17px monospace' : '800 17px sans-serif';
    const clipped = value.length > 44 ? `${value.slice(0, 41)}...` : value;
    ctx.fillText(clipped, W - 68, cursorY);

    cursorY += 16;
    drawSectionRule(cursorY);
    cursorY += 32;
  };

  drawRow('Order ID', order.orderCode, true);
  drawRow('Date / Time', dateStr);
  drawRow('Buyer', order.buyerName || 'Market Buyer');
  drawRow('Buyer Phone', maskedPhone, true);
  drawRow('Vendor Stall', order.stallName || order.vendorName || 'Vendor Stall');
  drawRow('Market / Town / State', marketStr);

  // ITEMS BREAKDOWN HEADER
  cursorY += 6;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0A0A0A';
  ctx.font = '900 15px sans-serif';
  ctx.fillText('ORDER ITEMS & BREAKDOWN', 68, cursorY);
  cursorY += 14;
  ctx.fillStyle = '#D4AF37';
  ctx.fillRect(68, cursorY, W - 136, 2.5);
  cursorY += 32;

  const itemTitle = `${order.itemName}${order.variantLabel ? ` (${order.variantLabel})` : ''} x${qty}`;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0A0A0A';
  ctx.font = '800 17px sans-serif';
  ctx.fillText(itemTitle.length > 42 ? `${itemTitle.slice(0, 39)}...` : itemTitle, 68, cursorY);
  ctx.textAlign = 'right';
  ctx.font = '700 15px sans-serif';
  ctx.fillStyle = '#444444';
  ctx.fillText(`${formatNaira(unitPrice)} each`, W - 68, cursorY);
  cursorY += 22;
  ctx.textAlign = 'right';
  ctx.font = '800 17px monospace';
  ctx.fillStyle = '#0A0A0A';
  ctx.fillText(formatNaira(productTotal), W - 68, cursorY);
  cursorY += 28;

  drawRow(
    'Delivery Fee',
    deliveryFee > 0 ? formatNaira(deliveryFee) : 'Pickup FREE',
    deliveryFee > 0
  );
  if (!state.isDirectPay) {
    drawRow('Safe Pay Fee', formatNaira(safePayFee), true);
  }

  // BLACK TOTAL BAR
  cursorY += 6;
  ctx.fillStyle = '#0A0A0A';
  roundRectPath(ctx, 64, cursorY, W - 128, 72, 10);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'left';
  ctx.font = '900 22px sans-serif';
  ctx.fillText('TOTAL PAID', 92, cursorY + 44);
  ctx.fillStyle = '#D4AF37';
  ctx.textAlign = 'right';
  ctx.font = '900 30px monospace';
  ctx.fillText(formatNaira(totalAmount), W - 92, cursorY + 46);
  cursorY += 108;

  // PAYMENT METHOD & REFERENCE
  drawRow('Payment Method', state.methodLabel);
  drawRow('Transaction Reference', state.referenceText, true);

  // ANTI-FAKE VERIFICATION BOX (QR + CODE + RED WARNING)
  cursorY += 10;
  const boxH = 224;
  ctx.fillStyle = '#FFFFFF';
  roundRectPath(ctx, 64, cursorY, W - 128, boxH, 12);
  ctx.fill();
  ctx.strokeStyle = '#D4AF37';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Generate QR code directly to data URL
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
  const qrSize = 158;
  const qrX = 90;
  const qrY = cursorY + 33;
  ctx.strokeStyle = '#0A0A0A';
  ctx.lineWidth = 1;
  ctx.strokeRect(qrX - 4, qrY - 4, qrSize + 8, qrSize + 8);
  if (qrImg) {
    ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);
  }

  // Verification text beside QR
  const textX = qrX + qrSize + 34;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0A0A0A';
  ctx.font = '900 16px sans-serif';
  ctx.fillText('VERIFY THIS RECEIPT', textX, cursorY + 48);

  ctx.fillStyle = '#444444';
  ctx.font = '600 14px sans-serif';
  ctx.fillText('Scan QR or enter code on the EGO OLE app', textX, cursorY + 72);

  // Highlighted Verification Code pill
  ctx.fillStyle = '#0A0A0A';
  roundRectPath(ctx, textX, cursorY + 90, 290, 56, 8);
  ctx.fill();
  ctx.fillStyle = '#D4AF37';
  ctx.font = '900 28px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(code, textX + 145, cursorY + 128);

  // Red warning
  ctx.textAlign = 'left';
  ctx.fillStyle = '#DC2626';
  ctx.font = '800 14px sans-serif';
  ctx.fillText('⚠ Do not trust screenshots alone. Verify code first.', textX, cursorY + 178);
  ctx.fillStyle = '#666666';
  ctx.font = '600 12px monospace';
  ctx.fillText(`/verify/${order.orderCode}`, textX, cursorY + 198);

  // FOOTER
  ctx.fillStyle = '#0A0A0A';
  ctx.fillRect(28, H - 84, W - 56, 56);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#D4AF37';
  ctx.font = '800 17px sans-serif';
  ctx.fillText('EGO OLE - Buy Safe, Sell Safe', W / 2, H - 50);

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

export async function downloadReceiptPng(order: Order): Promise<void> {
  const dataUrl = await generateReceiptPngDataUrl(order);
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = `EGO-OLE-Receipt-${order.orderCode}.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export async function shareReceiptPng(order: Order): Promise<'shared' | 'downloaded'> {
  const dataUrl = await generateReceiptPngDataUrl(order);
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
