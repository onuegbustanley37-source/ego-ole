import { Order } from '../types/market';
import { formatReceiptDateTime } from './receipt';
import {
  formatBankPaymentMethodLabel,
  getOrderGrossSettlementAmount,
  VendorWalletMetrics,
} from './trustAndWallet';

function csvEscape(value: unknown): string {
  const s = String(value ?? '');
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function resolveEscrowStatusLabel(o: Order): string {
  if (o.status === 'cancelled') return 'Cancelled / Refunded';
  if (o.paymentType !== 'safe_pay') {
    return o.status === 'completed' ? 'Direct Settled' : o.status === 'confirmed' ? 'Price Confirmed' : 'WhatsApp Inquiry';
  }
  if (o.deliveryStatus === 'disputed' || o.escrowStatus === 'on_hold_dispute') return 'On Hold (Disputed)';
  if (o.escrowStatus === 'released' || o.deliveryStatus === 'confirmed_by_buyer' || o.status === 'completed') {
    return 'Released to Vendor';
  }
  if (o.deliveryStatus === 'delivered') return 'Delivered (Awaiting Buyer Confirm)';
  return 'In Escrow';
}

export function downloadTransactionsCsv(params: {
  vendorName: string;
  stallName: string;
  orders: Order[];
  wallet: VendorWalletMetrics;
}): void {
  const { vendorName, stallName, orders, wallet } = params;
  const generatedAt = formatReceiptDateTime(Date.now());
  const lines: string[] = [];

  lines.push(['EGO OLE MERCHANT TRANSACTION STATEMENT'].map(csvEscape).join(','));
  lines.push(['Merchant / Stall', `${vendorName} (${stallName})`].map(csvEscape).join(','));
  lines.push(['Generated At', generatedAt].map(csvEscape).join(','));
  lines.push(['Currency', 'NGN (Nigerian Naira)'].map(csvEscape).join(','));
  lines.push(['Total Sales Today (NGN)', wallet.todaySales].map(csvEscape).join(','));
  lines.push(['Total Sales This Week (NGN)', wallet.weekSales].map(csvEscape).join(','));
  lines.push(['Total Sales This Month (NGN)', wallet.monthSales].map(csvEscape).join(','));
  lines.push(['Pending Escrow Balance (NGN)', wallet.pendingBalance].map(csvEscape).join(','));
  lines.push(['Available Released Balance (NGN)', wallet.availableBalance].map(csvEscape).join(','));
  lines.push('');

  lines.push(
    [
      'Date',
      'Order Reference',
      'Buyer Name',
      'Buyer Phone',
      'Product & Unit',
      'Qty',
      'Channel',
      'Payment Method',
      'Settlement Bank',
      'Escrow Status',
      'Vendor Settlement (NGN)',
      'Escrow Fee (NGN)',
      'Gross Order Total (NGN)',
    ]
      .map(csvEscape)
      .join(',')
  );

  for (const o of orders) {
    const ts = o.paidAtMs || o.snapshotTimestamp || Date.now();
    const dateStr = formatReceiptDateTime(ts);
    const channel = o.paymentType === 'safe_pay' ? 'Safe Pay Escrow' : 'Direct / WhatsApp';
    const methodLabel =
      o.paymentType === 'safe_pay'
        ? formatBankPaymentMethodLabel(o.paymentMethod)
        : 'Direct Agreement';
    const vendorSettlement = getOrderGrossSettlementAmount(o);

    lines.push(
      [
        dateStr,
        o.orderCode,
        o.buyerName || 'Market Buyer',
        o.buyerPhone || '-',
        `${o.itemName} (${o.variantLabel || o.unit})`,
        o.quantity,
        channel,
        methodLabel,
        o.escrowBankName || 'EGO OLE Settlement Partner',
        resolveEscrowStatusLabel(o),
        vendorSettlement,
        o.safePayFee || 0,
        o.totalAmount || vendorSettlement,
      ]
        .map(csvEscape)
        .join(',')
    );
  }

  const csvContent = `\uFEFF${lines.join('\r\n')}`;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const safeSlug = stallName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'vendor';
  const datePart = new Date().toISOString().slice(0, 10);

  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `ego-ole-statement-${safeSlug}-${datePart}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}
