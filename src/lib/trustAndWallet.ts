import {
  AnalyticsEvent,
  Order,
  OrderBankPaymentMethod,
  Stall,
  VendorAccount,
  VendorKycSubmission,
} from '../types/market';

export interface VendorTrustSummary {
  isVerified: boolean;
  kycStatus: 'unverified' | 'pending' | 'verified' | 'rejected';
  trustScore: number;
  salesCount: number;
  rating: number;
  trustLine: string;
}

export interface DailySalesPoint {
  dateKey: string;
  label: string;
  shortLabel: string;
  amount: number;
  ordersCount: number;
}

export interface VendorWalletMetrics {
  todaySales: number;
  weekSales: number;
  monthSales: number;
  pendingBalance: number;
  availableBalance: number;
  totalVolume: number;
  transactionCount: number;
  safePayCount: number;
  dailySeries: DailySalesPoint[];
}

export interface AdminPlatformAnalyticsSummary {
  totalUsers: number;
  totalVendors: number;
  verifiedVendorsCount: number;
  totalTransactions: number;
  gmvNaira: number;
  escrowHeldNaira: number;
  escrowReleasedNaira: number;
  pendingKycCount: number;
}

export function formatBankPaymentMethodLabel(method?: OrderBankPaymentMethod): string {
  switch (method) {
    case 'card':
      return 'Card (Visa / Verve / Mastercard)';
    case 'ussd':
      return 'USSD Transfer';
    case 'opay_moniepoint':
      return 'Opay / Moniepoint';
    case 'bank_transfer':
    default:
      return 'Bank Transfer';
  }
}

export function getShortPaymentMethodLabel(method?: OrderBankPaymentMethod): string {
  switch (method) {
    case 'card':
      return 'Card';
    case 'ussd':
      return 'USSD';
    case 'opay_moniepoint':
      return 'Opay / Moniepoint';
    case 'bank_transfer':
    default:
      return 'Bank Transfer';
  }
}

function getStallVerificationSeedBaseline(stall?: Stall | null): { sales: number; rating: number; trust: number } {
  if (!stall) return { sales: 0, rating: 4.8, trust: 96 };
  // Give seeded established market stalls realistic historical baselines while real orders increment on top
  const isSeeded = stall.id.startsWith('seed_') || stall.ownerId === 'seed_vendor';
  if (!isSeeded) {
    return { sales: 0, rating: 4.9, trust: 98 };
  }
  const hash = stall.id.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const sales = 140 + (hash % 180);
  const rating = Number((4.7 + ((hash % 3) * 0.1)).toFixed(1));
  const trust = 96 + (hash % 4);
  return { sales, rating, trust };
}

export function getVendorTrustSummary(params: {
  stall?: Stall | null;
  vendor?: VendorAccount | null;
  kycRecord?: VendorKycSubmission | null;
  orders?: Order[];
}): VendorTrustSummary {
  const { stall, vendor, kycRecord, orders = [] } = params;

  const kycStatus: VendorTrustSummary['kycStatus'] =
    kycRecord?.status ||
    vendor?.kycStatus ||
    stall?.kycStatus ||
    (vendor?.kycVerified || stall?.kycVerified
      ? 'verified'
      : stall && (stall.id.startsWith('seed_') || stall.ownerId === 'seed_vendor') && stall.approvalStatus !== 'rejected'
        ? 'verified'
        : 'unverified');

  const isVerified =
    kycStatus === 'verified' ||
    Boolean(kycRecord?.status === 'verified') ||
    Boolean(vendor?.kycVerified) ||
    Boolean(stall?.kycVerified);

  const matchingOrders = stall
    ? orders.filter(
        (o) =>
          o.stallId === stall.id ||
          (stall.ownerId && o.vendorOwnerId === stall.ownerId)
      )
    : vendor
      ? orders.filter((o) => o.vendorOwnerId === vendor.id || o.vendorOwnerId === vendor.ownerId)
      : [];

  const successfulOrders = matchingOrders.filter(
    (o) =>
      o.status === 'completed' ||
      o.status === 'confirmed' ||
      o.escrowStatus === 'released' ||
      o.escrowStatus === 'held'
  ).length;
  const disputedOrders = matchingOrders.filter(
    (o) => o.deliveryStatus === 'disputed' || o.escrowStatus === 'on_hold_dispute'
  ).length;

  const baseline = getStallVerificationSeedBaseline(stall);
  const salesCount =
    typeof stall?.salesCount === 'number'
      ? stall.salesCount + successfulOrders
      : typeof vendor?.salesCount === 'number'
        ? vendor.salesCount + successfulOrders
        : baseline.sales + successfulOrders;

  const rawTrust =
    typeof stall?.trustScore === 'number'
      ? stall.trustScore
      : typeof vendor?.trustScore === 'number'
        ? vendor.trustScore
        : isVerified
          ? Math.max(82, baseline.trust - disputedOrders * 4)
          : Math.max(70, 90 - disputedOrders * 5);

  const trustScore = Math.min(100, Math.max(50, Math.round(rawTrust)));
  const rating = Number(
    (
      typeof stall?.rating === 'number'
        ? stall.rating
        : typeof vendor?.rating === 'number'
          ? vendor.rating
          : Math.max(3.8, baseline.rating - disputedOrders * 0.2)
    ).toFixed(1)
  );

  const trustLine = `${trustScore}% Trusted · ${salesCount} ${salesCount === 1 ? 'Sale' : 'Sales'} · ${rating.toFixed(1)} Stars`;

  return {
    isVerified,
    kycStatus,
    trustScore,
    salesCount,
    rating,
    trustLine,
  };
}

function toLocalDateKey(ms: number): string {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getOrderGrossSettlementAmount(o: Order): number {
  const base = Number(o.productPrice) || 0;
  const del = Number(o.deliveryFee) || 0;
  if (base + del > 0) return base + del;
  return Number(o.totalAmount) || 0;
}

export function getVendorWalletMetrics(params: {
  orders: Order[];
  stallIds?: string[];
  vendorOwnerIds?: string[];
  nowMs?: number;
  days?: number;
}): VendorWalletMetrics {
  const { orders, stallIds = [], vendorOwnerIds = [], nowMs = Date.now(), days = 14 } = params;
  const stallSet = new Set(stallIds.filter(Boolean));
  const ownerSet = new Set(vendorOwnerIds.filter(Boolean));

  const vendorOrders = orders.filter((o) => {
    if (stallSet.size === 0 && ownerSet.size === 0) return false;
    return stallSet.has(o.stallId) || ownerSet.has(o.vendorOwnerId);
  });

  const nonCancelled = vendorOrders.filter((o) => o.status !== 'cancelled');
  const todayKey = toLocalDateKey(nowMs);
  const startOfWeekMs = nowMs - 7 * 24 * 60 * 60 * 1000;
  const startOfMonthDate = new Date(nowMs);
  startOfMonthDate.setDate(1);
  startOfMonthDate.setHours(0, 0, 0, 0);
  const startOfMonthMs = startOfMonthDate.getTime();

  let todaySales = 0;
  let weekSales = 0;
  let monthSales = 0;
  let pendingBalance = 0;
  let availableBalance = 0;
  let totalVolume = 0;
  let safePayCount = 0;

  const dailyAmountMap = new Map<string, { amount: number; count: number }>();

  for (const ord of nonCancelled) {
    const ts = ord.paidAtMs || ord.snapshotTimestamp || nowMs;
    const netAmount = getOrderGrossSettlementAmount(ord);
    const isCountedSale =
      ord.paymentType === 'safe_pay' ||
      ord.status === 'confirmed' ||
      ord.status === 'completed' ||
      ord.priceStatus === 'confirmed';

    if (ord.paymentType === 'safe_pay') {
      safePayCount += 1;
    }

    if (isCountedSale) {
      totalVolume += netAmount;
      if (toLocalDateKey(ts) === todayKey) {
        todaySales += netAmount;
      }
      if (ts >= startOfWeekMs) {
        weekSales += netAmount;
      }
      if (ts >= startOfMonthMs) {
        monthSales += netAmount;
      }

      const dKey = toLocalDateKey(ts);
      const prev = dailyAmountMap.get(dKey) || { amount: 0, count: 0 };
      dailyAmountMap.set(dKey, {
        amount: prev.amount + netAmount,
        count: prev.count + 1,
      });
    }

    if (ord.paymentType === 'safe_pay') {
      if (ord.escrowStatus === 'released' || ord.deliveryStatus === 'confirmed_by_buyer' || ord.status === 'completed') {
        availableBalance += netAmount;
      } else if (ord.escrowStatus === 'held' || ord.escrowStatus === 'on_hold_dispute') {
        pendingBalance += netAmount;
      }
    } else if (ord.status === 'completed') {
      availableBalance += netAmount;
    }
  }

  const dailySeries: DailySalesPoint[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const dayDate = new Date(nowMs - i * 24 * 60 * 60 * 1000);
    const key = toLocalDateKey(dayDate.getTime());
    const entry = dailyAmountMap.get(key) || { amount: 0, count: 0 };
    const shortLabel = dayDate.toLocaleDateString('en-NG', { day: 'numeric', month: 'short' });
    const label = dayDate.toLocaleDateString('en-NG', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    });
    dailySeries.push({
      dateKey: key,
      label,
      shortLabel,
      amount: entry.amount,
      ordersCount: entry.count,
    });
  }

  return {
    todaySales,
    weekSales,
    monthSales,
    pendingBalance,
    availableBalance,
    totalVolume,
    transactionCount: nonCancelled.length,
    safePayCount,
    dailySeries,
  };
}

export function getAdminPlatformAnalytics(params: {
  vendors: VendorAccount[];
  stalls: Stall[];
  orders: Order[];
  analyticsEvents: AnalyticsEvent[];
  subscriberCountStats: { total: number; whatsappOptedIn: number };
  kycSubmissions: Record<string, VendorKycSubmission>;
}): AdminPlatformAnalyticsSummary {
  const { vendors, stalls, orders, analyticsEvents, subscriberCountStats, kycSubmissions } = params;

  const uniqueBuyers = new Set<string>();
  let gmvNaira = 0;
  let escrowHeldNaira = 0;
  let escrowReleasedNaira = 0;

  const activeOrders = orders.filter((o) => o.status !== 'cancelled');
  for (const o of activeOrders) {
    if (o.buyerPhone) uniqueBuyers.add(o.buyerPhone);
    else if (o.buyerOwnerId) uniqueBuyers.add(o.buyerOwnerId);

    gmvNaira += Number(o.totalAmount) || 0;
    if (o.paymentType === 'safe_pay') {
      if (o.escrowStatus === 'released' || o.deliveryStatus === 'confirmed_by_buyer' || o.status === 'completed') {
        escrowReleasedNaira += Number(o.totalAmount) || 0;
      } else if (o.escrowStatus === 'held' || o.escrowStatus === 'on_hold_dispute') {
        escrowHeldNaira += Number(o.totalAmount) || 0;
      }
    }
  }

  const vendorIds = new Set<string>([
    ...vendors.map((v) => v.id),
    ...stalls.map((s) => s.vendorId || s.ownerId).filter(Boolean),
  ]);

  const verifiedVendorIds = new Set<string>();
  for (const s of stalls) {
    const summary = getVendorTrustSummary({
      stall: s,
      vendor: vendors.find((v) => v.id === s.vendorId || v.id === s.ownerId),
      kycRecord: kycSubmissions[s.vendorId || s.ownerId] || kycSubmissions[s.ownerId],
      orders,
    });
    if (summary.isVerified) verifiedVendorIds.add(s.id);
  }

  const pendingKycCount = Object.values(kycSubmissions).filter((k) => k.status === 'pending').length;

  const visitUsersEstimate = analyticsEvents.filter((e) => e.type === 'visit').length;
  const totalUsers = Math.max(
    vendorIds.size + uniqueBuyers.size + subscriberCountStats.total,
    vendorIds.size + visitUsersEstimate
  );

  return {
    totalUsers,
    totalVendors: stalls.filter((s) => s.status !== 'archived' && !s.isDeleted).length,
    verifiedVendorsCount: verifiedVendorIds.size,
    totalTransactions: activeOrders.length,
    gmvNaira,
    escrowHeldNaira,
    escrowReleasedNaira,
    pendingKycCount,
  };
}
