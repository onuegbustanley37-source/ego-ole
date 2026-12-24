import {
  DEFAULT_PAYMENT_SETTINGS,
  PaymentSettings,
  PlanPricingOverrides,
  VendorAccount,
  VendorPlanId,
  VendorPlanSubscription,
} from '../types/market';

export type VendorPlanBillingType =
  | 'free'
  | 'daily'
  | 'weekly'
  | 'monthly'
  | 'yearly'
  | 'custom';

export interface VendorPlanDefinition {
  id: VendorPlanId;
  name: string;
  amountNaira: number;
  priceDisplay: string;
  periodLabel: string;
  billingType?: VendorPlanBillingType;
  durationHours: number;
  durationLabel?: string;
  afterExpiryAction?: string;
  productLimit: number; // -1 = unlimited
  maxPhotosPerProduct: number;
  maxStalls?: number; // -1 = unlimited, default 1
  buttonLabel: string;
  badge?: string;
  verifiedBadge?: boolean;
  topHomepage?: boolean;
  highlight?: boolean;
  isActive?: boolean; // default true
  bullets: string[];
  updatedAtMs?: number;
}

export interface VendorPlansCatalogSnapshot {
  plans: VendorPlanDefinition[];
  version: number;
  updatedAt: string;
}

export const EGO_OLE_PLANS: VendorPlanDefinition[] = [
  {
    id: 'starter',
    name: 'Starter Free',
    amountNaira: 0,
    priceDisplay: '₦0',
    periodLabel: 'Free',
    billingType: 'free',
    durationHours: 24 * 30, // 30 days
    durationLabel: '30 days',
    afterExpiryAction: 'Stall temporarily closes after 30 days unless renewed or upgraded',
    productLimit: 3,
    maxPhotosPerProduct: 3,
    maxStalls: 1,
    buttonLabel: 'Start Free',
    isActive: true,
    bullets: [
      '3 products limit',
      '3 pictures per product',
      '30 days duration',
      '3% Safe Pay commission',
      'WhatsApp & Call buyer orders',
    ],
  },
  {
    id: 'daily',
    name: 'Daily Hustle',
    amountNaira: 100,
    priceDisplay: '₦100',
    periodLabel: '/day',
    billingType: 'daily',
    durationHours: 24,
    durationLabel: '1 day',
    afterExpiryAction: 'Stall temporarily closes after 24 hours until renewed',
    productLimit: 5,
    maxPhotosPerProduct: 5,
    maxStalls: 1,
    buttonLabel: 'Pay Daily',
    isActive: true,
    bullets: [
      '5 products limit',
      '5 pictures per product',
      '1 day duration',
      '3% Safe Pay commission',
      'Instant stall visibility',
    ],
  },
  {
    id: 'weekly',
    name: 'Weekly SME',
    amountNaira: 500,
    priceDisplay: '₦500',
    periodLabel: '/week',
    billingType: 'weekly',
    durationHours: 24 * 7,
    durationLabel: '7 days',
    afterExpiryAction: 'Stall temporarily closes after 7 days until renewed',
    productLimit: 25,
    maxPhotosPerProduct: 25,
    maxStalls: 1,
    buttonLabel: 'Pay Weekly',
    badge: 'MOST POPULAR',
    highlight: true,
    isActive: true,
    bullets: [
      '25 products limit',
      '25 pictures per product',
      '7 days duration',
      'MOST POPULAR for active market sellers',
      'Market-day visibility across Southeast',
    ],
  },
  {
    id: 'pro',
    name: 'Monthly Pro',
    amountNaira: 1500,
    priceDisplay: '₦1,500',
    periodLabel: '/month',
    billingType: 'monthly',
    durationHours: 24 * 30,
    durationLabel: '30 days',
    afterExpiryAction: 'Stall temporarily closes after 30 days until renewed',
    productLimit: 50,
    maxPhotosPerProduct: 50,
    maxStalls: 1,
    buttonLabel: 'Pay Monthly',
    verifiedBadge: true,
    topHomepage: true,
    isActive: true,
    bullets: [
      '50 products limit',
      '50 pictures per product',
      '30 days duration',
      'Verified Badge',
      'Top of search visibility',
    ],
  },
  {
    id: 'premium',
    name: 'Monthly Premium',
    amountNaira: 3000,
    priceDisplay: '₦3,000',
    periodLabel: '/month',
    billingType: 'monthly',
    durationHours: 24 * 30,
    durationLabel: '30 days',
    afterExpiryAction: 'Stall temporary pause after 30 days until renewed',
    productLimit: -1, // Unlimited
    maxPhotosPerProduct: -1, // Unlimited
    maxStalls: -1,
    buttonLabel: 'Go Premium',
    verifiedBadge: true,
    topHomepage: true,
    isActive: true,
    bullets: [
      'Unlimited products',
      'Unlimited pictures',
      '30 days duration',
      'Top of search + Home Banner display',
      'Verified Badge & Priority support',
    ],
  },
  {
    id: 'quarterly_pro',
    name: '3 Months Pro',
    amountNaira: 3500,
    priceDisplay: '₦3,500',
    periodLabel: '/3 months',
    billingType: 'custom',
    durationHours: 24 * 90,
    durationLabel: '90 days',
    afterExpiryAction: 'Stall temporarily closes after 90 days until renewed',
    productLimit: 50,
    maxPhotosPerProduct: 50,
    maxStalls: 1,
    buttonLabel: 'Choose 3 Months',
    verifiedBadge: true,
    topHomepage: true,
    isActive: true,
    bullets: [
      '50 products limit',
      '50 pictures per product',
      '3 Months duration (Save big)',
      'Verified Badge & Top of search',
    ],
  },
  {
    id: 'yearly_pro',
    name: 'Yearly Pro',
    amountNaira: 12000,
    priceDisplay: '₦12,000',
    periodLabel: '/year',
    billingType: 'yearly',
    durationHours: 24 * 365,
    durationLabel: '365 days',
    afterExpiryAction: 'Stall temporarily closes after 1 year until renewed',
    productLimit: 50,
    maxPhotosPerProduct: 50,
    maxStalls: 1,
    buttonLabel: 'Choose Yearly Pro',
    verifiedBadge: true,
    topHomepage: true,
    isActive: true,
    bullets: [
      '50 products limit',
      '50 pictures per product',
      '1 Year duration',
      'Verified Badge & Top of search',
    ],
  },
  {
    id: 'yearly_premium',
    name: 'Yearly Premium',
    amountNaira: 25000,
    priceDisplay: '₦25,000',
    periodLabel: '/year',
    billingType: 'yearly',
    durationHours: 24 * 365,
    durationLabel: '365 days',
    afterExpiryAction: 'Stall pause after 1 year until renewed',
    productLimit: -1,
    maxPhotosPerProduct: -1,
    maxStalls: -1,
    buttonLabel: 'Choose Yearly Premium',
    verifiedBadge: true,
    topHomepage: true,
    isActive: true,
    bullets: [
      'Unlimited products',
      'Unlimited pictures',
      '1 Year duration',
      'Top of search, Home Banner, Verified Badge',
    ],
  },
];

export function formatNairaPriceDisplay(amountNaira: number): string {
  const safe = Math.max(0, Math.round(Number(amountNaira) || 0));
  return safe === 0 ? '₦0' : `₦${safe.toLocaleString()}`;
}

export function formatDurationLabelFromHours(durationHours: number): string {
  const safeHours = Math.max(1, Math.round(Number(durationHours) || 24));
  if (safeHours % (24 * 365) === 0) {
    const years = safeHours / (24 * 365);
    return `${years} ${years === 1 ? 'year' : 'years'}`;
  }
  if (safeHours % 24 === 0) {
    const days = safeHours / 24;
    return `${days} ${days === 1 ? 'day' : 'days'}`;
  }
  return `${safeHours} ${safeHours === 1 ? 'hour' : 'hours'}`;
}

export function inferBillingTypeFromPlan(
  plan: Partial<VendorPlanDefinition>
): VendorPlanBillingType {
  if (
    plan.billingType === 'free' ||
    plan.billingType === 'daily' ||
    plan.billingType === 'weekly' ||
    plan.billingType === 'monthly' ||
    plan.billingType === 'yearly' ||
    plan.billingType === 'custom'
  ) {
    return plan.billingType;
  }
  const amount = Number(plan.amountNaira ?? 0);
  const period = String(plan.periodLabel || '').toLowerCase();
  const hours = Number(plan.durationHours ?? 0);
  if (amount <= 0 || period.includes('free')) return 'free';
  if (period.includes('year') || period.includes('annual') || hours >= 24 * 360) return 'yearly';
  if (period.includes('month') || hours === 24 * 30 || hours === 24 * 31) return 'monthly';
  if (period.includes('week') || hours === 24 * 7) return 'weekly';
  if (period.includes('day') || hours === 24) return 'daily';
  return 'custom';
}

export function getBillingTypeLabel(billingType?: VendorPlanBillingType): string {
  switch (billingType) {
    case 'free':
      return 'Free';
    case 'daily':
      return 'Daily';
    case 'weekly':
      return 'Weekly';
    case 'monthly':
      return 'Monthly';
    case 'yearly':
      return 'Yearly';
    case 'custom':
      return 'Custom';
    default:
      return 'Monthly';
  }
}

export function getBillingTypeDefaults(billingType: VendorPlanBillingType): {
  periodLabel: string;
  durationNum: number;
  durationUnit: 'days' | 'hours';
  durationLabel: string;
} {
  switch (billingType) {
    case 'free':
      return { periodLabel: 'Free', durationNum: 7, durationUnit: 'days', durationLabel: '7 days trial' };
    case 'daily':
      return { periodLabel: '/day', durationNum: 1, durationUnit: 'days', durationLabel: '1 day' };
    case 'weekly':
      return { periodLabel: '/week', durationNum: 7, durationUnit: 'days', durationLabel: '7 days' };
    case 'monthly':
      return { periodLabel: '/month', durationNum: 30, durationUnit: 'days', durationLabel: '30 days' };
    case 'yearly':
      return { periodLabel: '/year', durationNum: 365, durationUnit: 'days', durationLabel: '365 days' };
    default:
      return { periodLabel: '/month', durationNum: 30, durationUnit: 'days', durationLabel: '30 days' };
  }
}

export function sanitizePlanId(raw: string): string {
  const cleaned = (raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  return cleaned || `plan_${Date.now().toString(36)}`;
}

export function normalizeVendorPlan(
  raw: Partial<VendorPlanDefinition>,
  fallback?: VendorPlanDefinition
): VendorPlanDefinition {
  const id = sanitizePlanId(String(raw.id || fallback?.id || `plan_${Date.now().toString(36)}`));
  const name = (typeof raw.name === 'string' ? raw.name.trim() : fallback?.name || 'Custom Plan').slice(0, 60) || 'Custom Plan';
  const rawAmount = Number(raw.amountNaira);
  const amountNaira = Number.isFinite(rawAmount) && rawAmount >= 0
    ? Math.min(100000000, Math.round(rawAmount))
    : fallback?.amountNaira ?? 0;
  const priceDisplay = formatNairaPriceDisplay(amountNaira);
  const periodLabel = (
    typeof raw.periodLabel === 'string' && raw.periodLabel.trim()
      ? raw.periodLabel.trim()
      : amountNaira === 0
        ? 'Free'
        : fallback?.periodLabel || '/month'
  ).slice(0, 24);

  const rawHours = Number(raw.durationHours);
  const durationHours = Number.isFinite(rawHours) && rawHours >= 1
    ? Math.min(100000, Math.round(rawHours))
    : fallback?.durationHours ?? 24 * 7;

  const billingType = inferBillingTypeFromPlan({
    billingType: raw.billingType ?? fallback?.billingType,
    amountNaira,
    periodLabel,
    durationHours,
  });

  const durationLabel = (
    typeof raw.durationLabel === 'string' && raw.durationLabel.trim()
      ? raw.durationLabel.trim()
      : fallback?.durationLabel || formatDurationLabelFromHours(durationHours)
  ).slice(0, 60);

  const afterExpiryAction = (
    typeof raw.afterExpiryAction === 'string'
      ? raw.afterExpiryAction.trim()
      : fallback?.afterExpiryAction || 'Stall temporarily closes until renewed'
  ).slice(0, 180);

  const rawLimit = Number(raw.productLimit);
  const productLimit = raw.productLimit !== undefined && Number.isFinite(rawLimit)
    ? rawLimit < 0
      ? -1
      : Math.min(100000, Math.max(1, Math.round(rawLimit)))
    : fallback?.productLimit ?? -1;

  const rawPhotos = Number(raw.maxPhotosPerProduct);
  const maxPhotosPerProduct = raw.maxPhotosPerProduct !== undefined && Number.isFinite(rawPhotos) && rawPhotos >= 1
    ? Math.min(30, Math.round(rawPhotos))
    : fallback?.maxPhotosPerProduct ?? 3;

  const rawMaxStalls = Number(raw.maxStalls);
  const maxStalls =
    raw.maxStalls !== undefined && Number.isFinite(rawMaxStalls)
      ? rawMaxStalls < 0
        ? -1
        : Math.min(1000, Math.max(1, Math.round(rawMaxStalls)))
      : fallback?.maxStalls ?? 1;

  const buttonLabel = (
    typeof raw.buttonLabel === 'string' && raw.buttonLabel.trim()
      ? raw.buttonLabel.trim()
      : fallback?.buttonLabel || (amountNaira === 0 ? 'Start Free' : 'Choose Plan')
  ).slice(0, 40);

  const highlight = typeof raw.highlight === 'boolean' ? raw.highlight : Boolean(fallback?.highlight);
  const badge =
    typeof raw.badge === 'string' && raw.badge.trim()
      ? raw.badge.trim().slice(0, 32)
      : highlight
        ? 'MOST POPULAR'
        : undefined;

  const verifiedBadge =
    typeof raw.verifiedBadge === 'boolean' ? raw.verifiedBadge : Boolean(fallback?.verifiedBadge);
  const topHomepage =
    typeof raw.topHomepage === 'boolean' ? raw.topHomepage : Boolean(fallback?.topHomepage);
  const isActive =
    typeof raw.isActive === 'boolean' ? raw.isActive : fallback?.isActive ?? true;

  const rawBullets = Array.isArray(raw.bullets)
    ? raw.bullets.map((b) => String(b || '').trim().slice(0, 140)).filter(Boolean)
    : fallback?.bullets || [];

  const updatedAtMs =
    typeof raw.updatedAtMs === 'number' && Number.isFinite(raw.updatedAtMs) && raw.updatedAtMs > 0
      ? raw.updatedAtMs
      : fallback?.updatedAtMs;

  return {
    id,
    name,
    amountNaira,
    priceDisplay,
    periodLabel,
    billingType,
    durationHours,
    durationLabel,
    afterExpiryAction,
    productLimit,
    maxPhotosPerProduct,
    maxStalls,
    buttonLabel,
    badge,
    verifiedBadge,
    topHomepage,
    highlight,
    isActive,
    bullets: rawBullets.slice(0, 24),
    ...(updatedAtMs ? { updatedAtMs } : {}),
  };
}

export function normalizeVendorPlansArray(
  items: unknown,
  fallback: VendorPlanDefinition[] = EGO_OLE_PLANS
): VendorPlanDefinition[] {
  if (!Array.isArray(items) || items.length === 0) {
    return fallback.map((p) => normalizeVendorPlan(p, p));
  }
  const seen = new Set<string>();
  const normalized: VendorPlanDefinition[] = [];
  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const candidate = item as Partial<VendorPlanDefinition>;
    const fb = fallback.find((f) => f.id === candidate.id);
    const norm = normalizeVendorPlan(candidate, fb);
    if (!seen.has(norm.id)) {
      seen.add(norm.id);
      normalized.push(norm);
    }
  }
  return normalized.length > 0 ? normalized : fallback.map((p) => normalizeVendorPlan(p, p));
}

export function parseVendorPlansCatalogJson(
  jsonText?: string | null,
  fallback: VendorPlanDefinition[] = EGO_OLE_PLANS
): VendorPlanDefinition[] {
  if (!jsonText || typeof jsonText !== 'string') {
    return fallback.map((p) => normalizeVendorPlan(p, p));
  }
  try {
    const parsed = JSON.parse(jsonText);
    if (Array.isArray(parsed)) {
      return normalizeVendorPlansArray(parsed, fallback);
    }
    if (parsed && typeof parsed === 'object' && Array.isArray((parsed as { plans?: unknown }).plans)) {
      return normalizeVendorPlansArray((parsed as { plans: unknown[] }).plans, fallback);
    }
    return fallback.map((p) => normalizeVendorPlan(p, p));
  } catch {
    return fallback.map((p) => normalizeVendorPlan(p, p));
  }
}

export function parseVendorPlansSnapshotJson(
  jsonText?: string | null,
  fallback: VendorPlanDefinition[] = EGO_OLE_PLANS
): VendorPlansCatalogSnapshot | null {
  if (!jsonText || typeof jsonText !== 'string') return null;
  try {
    const parsed = JSON.parse(jsonText) as {
      plans?: unknown;
      version?: number;
      updatedAt?: string;
    };
    if (Array.isArray(parsed)) {
      return {
        plans: normalizeVendorPlansArray(parsed, fallback),
        version: 0,
        updatedAt: '',
      };
    }
    if (parsed && typeof parsed === 'object' && Array.isArray(parsed.plans)) {
      const version = Number(parsed.version);
      return {
        plans: normalizeVendorPlansArray(parsed.plans, fallback),
        version: Number.isFinite(version) && version > 0 ? version : 0,
        updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function getPlanFromCatalog(
  plans: VendorPlanDefinition[] | null | undefined,
  planId?: VendorPlanId | string | null
): VendorPlanDefinition {
  const list = plans && plans.length > 0 ? plans : EGO_OLE_PLANS;
  const matched = list.find((p) => p.id === planId);
  if (matched) return matched;
  const fallbackBuiltIn = EGO_OLE_PLANS.find((p) => p.id === planId);
  if (fallbackBuiltIn) return normalizeVendorPlan(fallbackBuiltIn, fallbackBuiltIn);
  return list[0];
}

export function resolvePlans(overrides?: Partial<PlanPricingOverrides> | null): VendorPlanDefinition[] {
  const plans = JSON.parse(JSON.stringify(EGO_OLE_PLANS)) as VendorPlanDefinition[];
  if (overrides) {
    if (typeof overrides.starterPrice === 'number') {
      const p = plans.find((x) => x.id === 'starter');
      if (p) {
        p.amountNaira = overrides.starterPrice;
        p.priceDisplay = formatNairaPriceDisplay(overrides.starterPrice);
      }
    }
    if (typeof overrides.dailyPrice === 'number') {
      const p = plans.find((x) => x.id === 'daily');
      if (p) {
        p.amountNaira = overrides.dailyPrice;
        p.priceDisplay = formatNairaPriceDisplay(overrides.dailyPrice);
      }
    }
    if (typeof overrides.weeklyPrice === 'number') {
      const p = plans.find((x) => x.id === 'weekly');
      if (p) {
        p.amountNaira = overrides.weeklyPrice;
        p.priceDisplay = formatNairaPriceDisplay(overrides.weeklyPrice);
      }
    }
    if (typeof overrides.proPrice === 'number') {
      const p = plans.find((x) => x.id === 'pro');
      if (p) {
        p.amountNaira = overrides.proPrice;
        p.priceDisplay = formatNairaPriceDisplay(overrides.proPrice);
      }
    }
    if (typeof overrides.premiumPrice === 'number') {
      const p = plans.find((x) => x.id === 'premium');
      if (p) {
        p.amountNaira = overrides.premiumPrice;
        p.priceDisplay = formatNairaPriceDisplay(overrides.premiumPrice);
      }
    }
  }
  return plans;
}

export function getPlanDefinition(
  planId?: VendorPlanId | string | null,
  plansCatalog?: VendorPlanDefinition[] | null
): VendorPlanDefinition {
  return getPlanFromCatalog(plansCatalog, planId);
}

export function getResolvedPlanDefinition(
  planId?: VendorPlanId | string | null,
  overrides?: Partial<PlanPricingOverrides> | null
): VendorPlanDefinition {
  const plans = resolvePlans(overrides);
  return plans.find((p) => p.id === planId) || plans[0];
}

export function getVendorNameCode(brandName: string): string {
  return (brandName || '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toLowerCase()
    .slice(0, 4);
}

export interface ComputedVendorPlanStatus {
  plan: VendorPlanDefinition;
  expiresAt: number | null;
  isExpired: boolean;
  isVerifiedPremium: boolean;
  productLimit: number;
  maxPhotosPerProduct: number;
  maxStalls: number;
  remainingLabel: string;
}

export function formatRemainingDuration(expiresAt: number | null, nowMs = Date.now()): string {
  if (!expiresAt || expiresAt <= 0) return 'Active';
  const diffMs = expiresAt - nowMs;
  if (diffMs <= 0) return 'Expired';
  const totalHours = Math.ceil(diffMs / (60 * 60 * 1000));
  if (totalHours < 24) {
    return `${totalHours} ${totalHours === 1 ? 'hour' : 'hours'}`;
  }
  const days = Math.ceil(diffMs / (24 * 60 * 60 * 1000));
  return `${days} ${days === 1 ? 'day' : 'days'}`;
}

export function computeVendorPlanStatus(
  vendor: VendorAccount | null | undefined,
  vendorPlan?: VendorPlanSubscription | null,
  nowMs = Date.now(),
  plansCatalog?: VendorPlanDefinition[] | null
): ComputedVendorPlanStatus {
  const planId: VendorPlanId = vendor?.currentPlan || vendorPlan?.planId || 'starter';
  const plan = getPlanFromCatalog(plansCatalog, planId);
  const rawExpires =
    typeof vendor?.planExpiresAt === 'number' && vendor.planExpiresAt > 0
      ? vendor.planExpiresAt
      : typeof vendorPlan?.planExpiresAt === 'number' && vendorPlan.planExpiresAt > 0
        ? vendorPlan.planExpiresAt
        : null;

  const isExpired = Boolean(rawExpires && nowMs > rawExpires);

  // ALWAYS prefer the live plan definition limits so Admin edits take effect immediately
  // for every vendor already on that plan (no stale cached vendor.productLimit overrides!).
  const productLimit = typeof plan.productLimit === 'number' ? plan.productLimit : -1;
  const maxPhotosPerProduct = Math.max(1, Number(plan.maxPhotosPerProduct) || 1);
  const maxStalls =
    typeof plan.maxStalls === 'number' && Number.isFinite(plan.maxStalls)
      ? plan.maxStalls < 0
        ? -1
        : Math.max(1, Math.round(plan.maxStalls))
      : 1;

  const remainingLabel = rawExpires ? formatRemainingDuration(rawExpires, nowMs) : 'Active trial';

  return {
    plan,
    expiresAt: rawExpires,
    isExpired,
    isVerifiedPremium: !isExpired && (plan.id === 'premium' || Boolean(plan.verifiedBadge) || Boolean(plan.topHomepage)),
    productLimit,
    maxPhotosPerProduct,
    maxStalls,
    remainingLabel,
  };
}

export type VendorExpiryAlertLevel = 'none' | 'three_days' | 'tomorrow' | 'expired';

export interface VendorExpiryBannerState {
  level: VendorExpiryAlertLevel;
  daysLeft: number;
  message: string;
  ctaLabel: string;
  alertTitle: string;
  alertBody: string;
}

export function getVendorExpiryBannerState(
  planStatus: ComputedVendorPlanStatus,
  nowMs = Date.now()
): VendorExpiryBannerState {
  if (planStatus.isExpired) {
    return {
      level: 'expired',
      daysLeft: 0,
      message: 'Your plan has expired - Your stall is Temporarily Closed',
      ctaLabel: 'Pay to Reopen',
      alertTitle: `${planStatus.plan.name} Expired — Stall Closed`,
      alertBody:
        'Your plan has expired - Your stall is Temporarily Closed. Pay to reopen your stall and add products.',
    };
  }
  if (!planStatus.expiresAt || planStatus.expiresAt <= 0) {
    return {
      level: 'none',
      daysLeft: 0,
      message: '',
      ctaLabel: 'Renew Now',
      alertTitle: '',
      alertBody: '',
    };
  }

  const diffMs = planStatus.expiresAt - nowMs;
  const dayMs = 24 * 60 * 60 * 1000;
  const daysLeft = Math.ceil(diffMs / dayMs);

  if (diffMs <= dayMs) {
    return {
      level: 'tomorrow',
      daysLeft: 1,
      message: 'Your plan expires tomorrow - Renew to avoid stall closure',
      ctaLabel: 'Renew Now',
      alertTitle: `${planStatus.plan.name} Expires Tomorrow`,
      alertBody: 'Your plan expires tomorrow - Renew to avoid stall closure.',
    };
  }

  if (diffMs <= 3 * dayMs) {
    return {
      level: 'three_days',
      daysLeft,
      message: `Your ${planStatus.plan.name} expires in ${daysLeft} ${daysLeft === 1 ? 'day' : 'days'}`,
      ctaLabel: 'Renew Now',
      alertTitle: `${planStatus.plan.name} Expires in ${daysLeft} ${daysLeft === 1 ? 'Day' : 'Days'}`,
      alertBody: `Your ${planStatus.plan.name} expires in ${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} - Renew Now to keep selling.`,
    };
  }

  return {
    level: 'none',
    daysLeft,
    message: '',
    ctaLabel: 'Renew Now',
    alertTitle: '',
    alertBody: '',
  };
}

export function resolvePaymentSettings(raw?: Partial<PaymentSettings> | null): PaymentSettings {
  const mode = raw?.paymentMode;
  const paymentMode =
    mode === 'safe_pay_only' || mode === 'whatsapp_only' || mode === 'safe_pay_whatsapp'
      ? mode
      : DEFAULT_PAYMENT_SETTINGS.paymentMode;
  const parsedVersion = Number(raw?.version);
  const updatedAt = typeof raw?.updatedAt === 'string' ? raw.updatedAt.trim() : '';
  return {
    bankName: (raw?.bankName || '').trim() || DEFAULT_PAYMENT_SETTINGS.bankName,
    accountName: (raw?.accountName || '').trim() || DEFAULT_PAYMENT_SETTINGS.accountName,
    accountNumber: (raw?.accountNumber || '').trim() || DEFAULT_PAYMENT_SETTINGS.accountNumber,
    paystackPublicKey: (raw?.paystackPublicKey || '').trim(),
    planLockEnabled: Boolean(raw?.planLockEnabled),
    paymentMode,
    paymentMessagesEnabled: raw?.paymentMessagesEnabled !== false,
    showSafePay: raw?.showSafePay !== false,
    showDirectPay: raw?.showDirectPay !== false,
    showWhatsAppOrder: raw?.showWhatsAppOrder !== false,
    showVendorAccountToBuyer: raw?.showVendorAccountToBuyer !== false,
    allowDirectPay: raw?.allowDirectPay !== false,
    version: Number.isFinite(parsedVersion) && parsedVersion > 0 ? parsedVersion : 0,
    updatedAt,
  };
}
