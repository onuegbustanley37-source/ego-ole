import { formatNaira } from './utils';

export interface PriceSnapshot {
  orderId: string;
  stallId: string;
  stallName: string;
  itemId: string;
  itemName: string;
  sizeLabel: string;
  lockedUnitPrice: number;
  qty: number;
  lockedTotal: number;
  timestampMs: number;
}

const SNAPSHOTS_STORAGE_KEY = 'ego_ole_price_snapshots_v1';

export function generateEgoOrderId(): string {
  const digits = Math.floor(1000 + Math.random() * 9000);
  const tail = Date.now().toString(36).toUpperCase().slice(-2);
  return `EGO-${digits}${tail}`;
}

export function createAndSavePriceSnapshot(params: {
  orderId?: string;
  stallId: string;
  stallName: string;
  itemId: string;
  itemName: string;
  sizeLabel: string;
  lockedUnitPrice: number;
  qty: number;
  timestampMs?: number;
}): PriceSnapshot {
  const safeQty = Math.max(1, Math.round(params.qty || 1));
  const safeUnitPrice = Math.max(1, Math.round(params.lockedUnitPrice || 0));
  const snapshot: PriceSnapshot = {
    orderId: params.orderId || generateEgoOrderId(),
    stallId: params.stallId,
    stallName: params.stallName,
    itemId: params.itemId,
    itemName: params.itemName,
    sizeLabel: params.sizeLabel.trim() || 'Standard',
    lockedUnitPrice: safeUnitPrice,
    qty: safeQty,
    lockedTotal: safeUnitPrice * safeQty,
    timestampMs: params.timestampMs || Date.now(),
  };

  try {
    const raw = localStorage.getItem(SNAPSHOTS_STORAGE_KEY);
    const existing: PriceSnapshot[] = raw ? JSON.parse(raw) : [];
    const next = [snapshot, ...existing.filter((s) => s.orderId !== snapshot.orderId)].slice(0, 40);
    localStorage.setItem(SNAPSHOTS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }

  return snapshot;
}

export function formatSnapshotTimestamp(ms: number): string {
  try {
    return new Date(ms).toLocaleString('en-NG', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  } catch {
    return new Date(ms).toISOString();
  }
}

function formatItemWithSize(itemName: string, sizeLabel?: string): string {
  const cleanItem = (itemName || 'Market Item').trim();
  const cleanSize = (sizeLabel || '').trim();
  return cleanSize ? `${cleanItem} (${cleanSize})` : cleanItem;
}

/**
 * 1. BUYER TO VENDOR — When buyer clicks I'M INTERESTED:
 * Exact locked WhatsApp message with Order ID, Date + Time, and locked price.
 */
export function buildBuyerToVendorMessage(params: {
  stallName: string;
  itemName: string;
  sizeLabel?: string;
  unitPrice: number;
  qty: number;
  lockedTotalPrice?: number;
  deliveryLabel?: string;
  deliveryFee?: number;
  deliveryAddressSummary?: string;
  orderId: string;
  timestampMs?: number;
}): string {
  const safeStall = (params.stallName || 'Vendor Stall').trim();
  const itemPart = formatItemWithSize(params.itemName, params.sizeLabel);
  const safeQty = Math.max(1, Math.round(params.qty || 1));
  const safeUnitPrice = Math.max(
    1,
    Math.round(params.unitPrice || (params.lockedTotalPrice ? params.lockedTotalPrice / safeQty : 0))
  );
  const safeItemsTotal = Math.max(1, Math.round(params.lockedTotalPrice ?? safeUnitPrice * safeQty));
  const safeDeliveryFee = Math.max(0, Math.round(params.deliveryFee || 0));
  const grandTotal = safeItemsTotal + safeDeliveryFee;
  const dateText = formatSnapshotTimestamp(params.timestampMs || Date.now());

  const lines = [
    `Hello ${safeStall}, I am buying from EGO OLE.`,
    `Item: ${itemPart}`,
    `Stall: ${safeStall}`,
    `Price on EGO OLE: ${formatNaira(safeUnitPrice)} — LOCKED`,
    `Qty: ${safeQty}`,
    `Items: ${formatNaira(safeItemsTotal)}`,
  ];

  if (params.deliveryLabel) {
    lines.push(
      `Delivery Option: ${params.deliveryLabel}${safeDeliveryFee > 0 ? ` (${formatNaira(safeDeliveryFee)})` : ' (FREE)'}`
    );
  }
  if (params.deliveryAddressSummary) {
    lines.push(`Delivery To: ${params.deliveryAddressSummary}`);
  }
  lines.push(`Total: ${formatNaira(grandTotal)}`);
  lines.push(`Order ID: ${params.orderId}`);
  lines.push(`Date: ${dateText}`);
  lines.push('Please confirm this exact price and availability. I will pay via EGO OLE Safe Pay.');
  return lines.join('\n');
}

/**
 * Backwards-compatible wrapper used by existing locked I'M INTERESTED buttons.
 */
export function buildLockedWhatsAppMessage(params: {
  itemName: string;
  sizeLabel?: string;
  stallName: string;
  lockedTotalPrice: number;
  unitPrice?: number;
  qty: number;
  deliveryLabel?: string;
  deliveryFee?: number;
  deliveryAddressSummary?: string;
  orderId: string;
  timestampMs?: number;
}): string {
  const safeQty = Math.max(1, Math.round(params.qty || 1));
  const unitPrice =
    params.unitPrice && params.unitPrice > 0
      ? params.unitPrice
      : Math.max(1, Math.round((params.lockedTotalPrice || 0) / safeQty));
  return buildBuyerToVendorMessage({
    stallName: params.stallName,
    itemName: params.itemName,
    sizeLabel: params.sizeLabel,
    unitPrice,
    qty: safeQty,
    lockedTotalPrice: params.lockedTotalPrice,
    deliveryLabel: params.deliveryLabel,
    deliveryFee: params.deliveryFee,
    deliveryAddressSummary: params.deliveryAddressSummary,
    orderId: params.orderId,
    timestampMs: params.timestampMs,
  });
}

/**
 * 2. VENDOR TO BUYER — When vendor clicks CONFIRM PRICE button:
 * Exact locked confirmation message. Never allows vendor to quote a new price in WhatsApp.
 */
export function buildVendorConfirmMessage(params: {
  stallName: string;
  orderId: string;
  itemName: string;
  sizeLabel?: string;
  lockedPrice: number;
  deliveryOption: string;
  deliveryFee?: number;
  deliveryAddressSummary?: string;
  totalAmount?: number;
  timestampMs?: number;
}): string {
  const safeStall = (params.stallName || 'Vendor Stall').trim();
  const itemPart = formatItemWithSize(params.itemName, params.sizeLabel);
  const safeDelivery = (params.deliveryOption || 'Pickup FREE').trim();
  const safeDeliveryFee = Math.max(0, Math.round(params.deliveryFee || 0));
  const deliveryFeeText = safeDeliveryFee > 0 ? ` (${formatNaira(safeDeliveryFee)})` : '';
  const addrPart = params.deliveryAddressSummary ? ` To: ${params.deliveryAddressSummary}.` : '';
  const totalPart =
    typeof params.totalAmount === 'number' && params.totalAmount > 0
      ? ` Total: ${formatNaira(params.totalAmount)}.`
      : '';
  const dateText = formatSnapshotTimestamp(params.timestampMs || Date.now());
  return `Confirmed. I, ${safeStall}, confirm Order ${params.orderId} — ${itemPart} — ${formatNaira(
    params.lockedPrice
  )} as listed on EGO OLE. Price will not change. Please proceed to Safe Pay. Delivery: ${safeDelivery}${deliveryFeeText}.${addrPart}${totalPart} (${dateText})`;
}

/**
 * 3. AFTER SAFE PAY — Auto message to vendor:
 * Reminds vendor funds are held in EGO OLE escrow and NEVER to ask buyer for personal bank account.
 */
export function buildAfterSafePayVendorMessage(params: {
  orderId: string;
  itemName: string;
  sizeLabel?: string;
  lockedPrice: number;
  deliveryOption?: string;
  deliveryFee?: number;
  deliveryAddressSummary?: string;
  totalAmount?: number;
  timestampMs?: number;
}): string {
  const itemPart = formatItemWithSize(params.itemName, params.sizeLabel);
  const dateText = formatSnapshotTimestamp(params.timestampMs || Date.now());
  const safeDeliveryFee = Math.max(0, Math.round(params.deliveryFee || 0));
  const deliveryFeeText = safeDeliveryFee > 0 ? ` (${formatNaira(safeDeliveryFee)})` : '';
  const deliveryPart = params.deliveryOption ? ` Delivery: ${params.deliveryOption}${deliveryFeeText}.` : '';
  const addrPart = params.deliveryAddressSummary ? ` Drop-off: ${params.deliveryAddressSummary}.` : '';
  const paidDisplay =
    typeof params.totalAmount === 'number' && params.totalAmount > 0
      ? params.totalAmount
      : params.lockedPrice;
  return `Payment Received via EGO OLE Safe Pay. Order ${params.orderId} — ${itemPart} — ${formatNaira(
    paidDisplay
  )} paid.${deliveryPart}${addrPart} Please prepare delivery. Funds will be released after buyer confirms delivery. Do NOT ask buyer to pay again or pay to your personal account. (${dateText})`;
}

/**
 * 4a. VENDOR MARKS AS DELIVERED — Auto message to buyer:
 */
export function buildVendorMarkedDeliveredMessage(params: {
  orderId: string;
  itemName: string;
  sizeLabel?: string;
  totalAmount: number;
  stallName: string;
}): string {
  const itemPart = formatItemWithSize(params.itemName, params.sizeLabel);
  const safeStall = (params.stallName || 'Vendor Stall').trim();
  return `Your order ${params.orderId} — ${itemPart} — ${formatNaira(
    params.totalAmount
  )} has been delivered. Please click CONFIRM DELIVERY in EGO OLE to release payment to ${safeStall}.`;
}

/**
 * 4b. BUYER CLICKS CONFIRM DELIVERY — Auto message to vendor:
 */
export function buildBuyerConfirmedDeliveryMessage(params: {
  orderId: string;
  totalAmount: number;
}): string {
  return `Buyer confirmed delivery for Order ${params.orderId} — ${formatNaira(
    params.totalAmount
  )}. EGO OLE will release your payment now. Thank you.`;
}

/**
 * 4c. BUYER CLICKS NOT DELIVERED / ISSUE — Dispute alert for Admin & Escrow Hold:
 */
export function buildBuyerDisputeMessage(params: {
  orderId: string;
  itemName: string;
  sizeLabel?: string;
  totalAmount: number;
  stallName: string;
  reason?: string;
}): string {
  const itemPart = formatItemWithSize(params.itemName, params.sizeLabel);
  const safeStall = (params.stallName || 'Vendor Stall').trim();
  const safeReason = (params.reason || 'Item not delivered / delivery issue reported').trim();
  return `ALERT — NOT DELIVERED / ISSUE: Order ${params.orderId} — ${itemPart} — ${formatNaira(
    params.totalAmount
  )} (${safeStall}). Issue: ${safeReason}. Funds remain ON HOLD in EGO OLE Safe Pay until Admin resolves.`;
}
