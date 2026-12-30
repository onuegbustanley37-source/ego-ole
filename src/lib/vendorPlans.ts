import {
  CheckoutPaymentMode,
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
  dailyUploadLimit: number; // -1 = unlimited
  maxPhotosPerProduct: number;
  maxStalls?: number; // -1 = unlimited, default 1
  graceDays?: number; // default 3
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

export const DEFAULT_GRACE_PERIOD_DAYS = 3;
export const PLAN_REQUIRED_ERROR =
  'Choose a plan first before you continue. Starter Trial na free if you never ready pay.';

export const EGO_OLE_PLANS: VendorPlanDefinition[] = [
  {
    id: 'starter',
    name: 'Starter Trial',
    amountNaira: 0,
    priceDisplay: '₦0',
    periodLabel: 'Trial',
    billingType: 'free',
    durationHours: 24,
    durationLabel: '1 day',
    afterExpiryAction: '3 days grace period with Push & In-App reminder before stall hides',
    productLimit: 1,
    dailyUploadLimit: 1,
    maxPhotosPerProduct: 1,
    maxStalls: 1,
    graceDays: 3,
    buttonLabel: 'Start Trial',
    isActive: true,
    bullets: [
      '1 product total',
      '1 upload per day',
      '1 day duration',
      '3 days grace + Push/In-App reminder',
      '3% Safe Pay commission',
    ],
  },
  {
    id: 'daily',
    name: 'Daily Hustle',
    amountNaira: 500,
    priceDisplay: '₦500',
    periodLabel: '/2 days',
    billingType: 'daily',
    durationHours: 24 * 2,
    durationLabel: '2 days',
    afterExpiryAction: '3 days grace period with Push & In-App reminder before stall hides',
    productLimit: 5,
    dailyUploadLimit: 3,
    maxPhotosPerProduct: 3,
    maxStalls: 1,
    graceDays: 3,
    buttonLabel: 'Choose Daily',
    isActive: true,
    bullets: [
      '5 products total',
      '3 uploads per day',
      '2 days duration',
      '3 days grace + Push/In-App reminder',
      '3% Safe Pay commission',
    ],
  },
  {
    id: 'weekly',
    name: 'Weekly SME',
    amountNaira: 1000,
    priceDisplay: '₦1,000',
    periodLabel: '/week',
    billingType: 'weekly',
    durationHours: 24 * 7,
    durationLabel: '7 days',
    afterExpiryAction: '3 days grace period with Push & In-App reminder before stall hides',
    productLimit: 10,
    dailyUploadLimit: 5,
    maxPhotosPerProduct: 5,
    maxStalls: 1,
    graceDays: 3,
    buttonLabel: 'Pay Weekly',
    badge: 'MOST POPULAR',
    highlight: true,
    isActive: true,
    bullets: [
      '10 products total',
      '5 uploads per day',
      '7 days duration',
      '3 days grace + Push/In-App reminder',
      '3% Safe Pay commission',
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
    afterExpiryAction: '3 days grace period with Push & In-App reminder before stall hides',
    productLimit: 20,
    dailyUploadLimit: 10,
    maxPhotosPerProduct: 5,
    maxStalls: 1,
    graceDays: 3,
    buttonLabel: 'Pay Monthly',
    verifiedBadge: true,
    topHomepage: true,
    isActive: true,
    bullets: [
      '20 products total',
      '10 uploads per day',
      '30 days duration',
      'Verified Badge & Top of search',
      '3% Safe Pay commission',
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
    afterExpiryAction: '3 days grace period with Push & In-App reminder before stall hides',
    productLimit: -1,
    dailyUploadLimit: 20,
    maxPhotosPerProduct: 10,
    maxStalls: -1,
    graceDays: 3,
    buttonLabel: 'Go Premium',
    verifiedBadge: true,
    topHomepage: true,
    isActive: true,
    bullets: [
      'Unlimited products',
      '20 uploads per day',
      '30 days duration',
      'Top of search, Home Banner & Verified Badge',
      '3% Safe Pay commission',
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
    afterExpiryAction: '3 days grace period with Push & In-App reminder before stall hides',
    productLimit: -1,
    dailyUploadLimit: 20,
    maxPhotosPerProduct: 10,
    maxStalls: 2,
    graceDays: 3,
    buttonLabel: 'Choose 3 Months',
    verifiedBadge: true,
    topHomepage: true,
    isActive: true,
    bullets: [
      'Unlimited products',
      '20 uploads per day',
      '90 days duration',
      'Verified Badge & Top of search',
      '3% Safe Pay commission',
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
    afterExpiryAction: '3 days grace period with Push & In-App reminder before stall hides',
    productLimit: -1,
    dailyUploadLimit: 20,
    maxPhotosPerProduct: 10,
    maxStalls: 3,
    graceDays: 3,
    buttonLabel: 'Choose Yearly Pro',
    verifiedBadge: true,
    topHomepage: true,
    isActive: true,
    bullets: [
      'Unlimited products',
      '20 uploads per day',
      '365 days duration',
      'Verified Badge & Top of search',
      '3% Safe Pay commission',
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
    afterExpiryAction: '3 days grace period with Push & In-App reminder before stall hides',
    productLimit: -1,
    dailyUploadLimit: 30,
    maxPhotosPerProduct: 15,
    maxStalls: -1,
    graceDays: 3,
    buttonLabel: 'Choose Yearly Premium',
    verifiedBadge: true,
    topHomepage: true,
    isActive: true,
    bullets: [
      'Unlimited products',
      '30 uploads per day',
      '365 days duration',
      'Top of search, Home Banner & Verified Badge',
      '3% Safe Pay commission',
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
  if (amount <= 0 || period.includes('free') || period.includes('trial')) return 'free';
  if (period.includes('year') || period.includes('annual') || hours >= 24 * 360) return 'yearly';
  if (period.includes('month') || hours === 24 * 30 || hours === 24 * 31) return 'monthly';
  if (period.includes('week') || hours === 24 * 7) return 'weekly';
  if (period.includes('day') || hours === 24 || hours === 48) return 'daily';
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
      return { periodLabel: 'Trial', durationNum: 1, durationUnit: 'days', durationLabel: '1 day' };
    case 'daily':
      return { periodLabel: '/2 days', durationNum: 2, durationUnit: 'days', durationLabel: '2 days' };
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
        ? 'Trial'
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
      : fallback?.afterExpiryAction || '3 days grace period with Push & In-App reminder before stall hides'
  ).slice(0, 180);

  const rawLimit = Number(raw.productLimit);
  const productLimit = raw.productLimit !== undefined && Number.isFinite(rawLimit)
    ? rawLimit < 0
      ? -1
      : Math.min(100000, Math.max(1, Math.round(rawLimit)))
    : fallback?.productLimit ?? -1;

  const rawDailyLimit = Number(raw.dailyUploadLimit);
  const dailyUploadLimit = raw.dailyUploadLimit !== undefined && Number.isFinite(rawDailyLimit)
    ? rawDailyLimit < 0
      ? -1
      : Math.min(10000, Math.max(1, Math.round(rawDailyLimit)))
    : fallback?.dailyUploadLimit ?? 10;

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

  const rawGraceDays = Number(raw.graceDays);
  const graceDays =
    raw.graceDays !== undefined && Number.isFinite(rawGraceDays) && rawGraceDays >= 0
      ? Math.min(30, Math.round(rawGraceDays))
      : fallback?.graceDays ?? DEFAULT_GRACE_PERIOD_DAYS;

  const buttonLabel = (
    typeof raw.buttonLabel === 'string' && raw.buttonLabel.trim()
      ? raw.buttonLabel.trim()
      : fallback?.buttonLabel || (amountNaira === 0 ? 'Start Trial' : 'Choose Plan')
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
    ? raw.bullets
        .map((b) => String(b || '').trim().slice(0, 140))
        .filter((b) => b && !/whatsapp\s*alert/i.test(b))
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
    dailyUploadLimit,
    maxPhotosPerProduct,
    maxStalls,
    graceDays,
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

export function isMeaningfulPlanId(planId?: string | null): boolean {
  const clean = (planId || '').trim().toLowerCase();
  return Boolean(clean && clean !== 'free' && clean !== 'none' && clean !== 'null' && clean !== 'undefined');
}

export interface VendorPlanFallbackSource {
  plan?: string | null;
  planId?: string | null;
  planName?: string | null;
  planStartedAt?: number | null;
  planExpiresAt?: number | null;
}

function findPlanMatch(
  plans: VendorPlanDefinition[],
  rawCandidate?: string | null
): VendorPlanDefinition | undefined {
  const raw = (rawCandidate || '').trim();
  if (!raw) return undefined;
  const rawLower = raw.toLowerCase();
  const sanitized = sanitizePlanId(raw);
  return plans.find((p) => {
    const pid = (p.id || '').trim().toLowerCase();
    if (pid === rawLower) return true;
    if (sanitized && sanitizePlanId(p.id) === sanitized) return true;
    if ((p.name || '').trim().toLowerCase() === rawLower) return true;
    return false;
  });
}

export function getPlanFromCatalog(
  plans: VendorPlanDefinition[] | null | undefined,
  planId?: VendorPlanId | string | null
): VendorPlanDefinition {
  const list = plans && plans.length > 0 ? plans : EGO_OLE_PLANS;
  const matched = findPlanMatch(list, planId);
  if (matched) return matched;
  const fallbackBuiltIn = findPlanMatch(EGO_OLE_PLANS, planId);
  if (fallbackBuiltIn) return normalizeVendorPlan(fallbackBuiltIn, fallbackBuiltIn);
  return list[0];
}

export function resolveBestVendorPlan(options: {
  vendor?: VendorAccount | null;
  vendorPlan?: VendorPlanSubscription | null;
  stall?: VendorPlanFallbackSource | null;
  fallbackPlanId?: string | null;
  fallbackPlanName?: string | null;
  fallbackPlanExpiresAt?: number | null;
  plansCatalog?: VendorPlanDefinition[] | null;
}): {
  planId: VendorPlanId;
  plan: VendorPlanDefinition;
  expiresAt: number | null;
  startedAt: number | null;
} {
  const { vendor, vendorPlan, stall, fallbackPlanId, fallbackPlanName, fallbackPlanExpiresAt, plansCatalog } = options;
  const list = plansCatalog && plansCatalog.length > 0 ? plansCatalog : EGO_OLE_PLANS;
  const candidates = [
    vendorPlan?.planId,
    stall?.planId,
    stall?.plan,
    vendor?.currentPlan,
    vendor?.plan,
    fallbackPlanId,
    vendorPlan?.planName,
    stall?.planName,
    fallbackPlanName,
  ]
    .map((c) => (typeof c === 'string' ? c.trim() : ''))
    .filter((c) => isMeaningfulPlanId(c));

  let matchedPlan: VendorPlanDefinition | undefined;
  let chosenId = '';
  // Prefer an exact/name match on a non-starter plan if any higher-priority candidate matches;
  // check strictly in priority order so an explicit admin change to 'starter' still wins when saved everywhere.
  for (const candidate of candidates) {
    const m = findPlanMatch(list, candidate) || findPlanMatch(EGO_OLE_PLANS, candidate);
    if (m) {
      matchedPlan = m;
      chosenId = m.id;
      break;
    }
  }

  const finalPlan = matchedPlan
    ? normalizeVendorPlan(matchedPlan, findPlanMatch(EGO_OLE_PLANS, matchedPlan.id) || matchedPlan)
    : getPlanFromCatalog(list, chosenId || 'starter');

  const validTs = (val: unknown): number | null =>
    typeof val === 'number' && Number.isFinite(val) && val > 0 ? val : null;

  const expiresAt =
    validTs(vendorPlan?.planExpiresAt) ||
    validTs(stall?.planExpiresAt) ||
    validTs(vendor?.planExpiresAt) ||
    validTs(fallbackPlanExpiresAt) ||
    null;

  const startedAt = validTs(stall?.planStartedAt) || null;

  return {
    planId: finalPlan.id,
    plan: finalPlan,
    expiresAt,
    startedAt,
  };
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
  isInGracePeriod: boolean;
  shouldHideStall: boolean;
  graceDays: number;
  graceDaysLeft: number;
  isVerifiedPremium: boolean;
  productLimit: number;
  dailyUploadLimit: number;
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
  plansCatalog?: VendorPlanDefinition[] | null,
  stallOrFallback?: VendorPlanFallbackSource | null
): ComputedVendorPlanStatus {
  const resolved = resolveBestVendorPlan({
    vendor,
    vendorPlan,
    stall: stallOrFallback,
    plansCatalog,
  });
  const plan = resolved.plan;
  const rawExpires = resolved.expiresAt;

  const graceDays =
    typeof plan.graceDays === 'number' && Number.isFinite(plan.graceDays) && plan.graceDays >= 0
      ? Math.round(plan.graceDays)
      : DEFAULT_GRACE_PERIOD_DAYS;
  const graceMs = graceDays * 24 * 60 * 60 * 1000;

  const isExpired = Boolean(rawExpires && nowMs > rawExpires);
  const isInGracePeriod = Boolean(isExpired && rawExpires && nowMs <= rawExpires + graceMs);
  const shouldHideStall = Boolean(isExpired && rawExpires && nowMs > rawExpires + graceMs);
  const graceDaysLeft =
    isInGracePeriod && rawExpires
      ? Math.max(1, Math.ceil((rawExpires + graceMs - nowMs) / (24 * 60 * 60 * 1000)))
      : 0;

  // ALWAYS prefer the live plan definition limits so Admin edits take effect immediately
  const productLimit = typeof plan.productLimit === 'number' ? plan.productLimit : -1;
  const dailyUploadLimit = typeof plan.dailyUploadLimit === 'number' ? plan.dailyUploadLimit : 10;
  const maxPhotosPerProduct = Math.max(1, Number(plan.maxPhotosPerProduct) || 1);
  const maxStalls =
    typeof plan.maxStalls === 'number' && Number.isFinite(plan.maxStalls)
      ? plan.maxStalls < 0
        ? -1
        : Math.max(1, Math.round(plan.maxStalls))
      : 1;

  const remainingLabel = isInGracePeriod
    ? `Grace period (${graceDaysLeft}d left)`
    : rawExpires
      ? formatRemainingDuration(rawExpires, nowMs)
      : 'Active trial';

  return {
    plan,
    expiresAt: rawExpires,
    isExpired,
    isInGracePeriod,
    shouldHideStall,
    graceDays,
    graceDaysLeft,
    isVerifiedPremium: !shouldHideStall && (plan.id === 'premium' || Boolean(plan.verifiedBadge) || Boolean(plan.topHomepage)),
    productLimit,
    dailyUploadLimit,
    maxPhotosPerProduct,
    maxStalls,
    remainingLabel,
  };
}

export type VendorExpiryAlertLevel = 'none' | 'three_days' | 'tomorrow' | 'grace' | 'expired';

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
  if (planStatus.isInGracePeriod) {
    return {
      level: 'grace',
      daysLeft: planStatus.graceDaysLeft,
      message: `Your ${planStatus.plan.name} expired — ${planStatus.graceDaysLeft} ${planStatus.graceDaysLeft === 1 ? 'day' : 'days'} grace left before stall hides`,
      ctaLabel: 'Renew Now',
      alertTitle: `${planStatus.plan.name} Grace Period — ${planStatus.graceDaysLeft}d Left`,
      alertBody: `Your plan expired. You have ${planStatus.graceDaysLeft} ${planStatus.graceDaysLeft === 1 ? 'day' : 'days'} grace period before your stall is hidden. Push & In-App reminder sent.`,
    };
  }
  if (planStatus.shouldHideStall || planStatus.isExpired) {
    return {
      level: 'expired',
      daysLeft: 0,
      message: 'Your plan has expired - Your stall is Temporarily Closed',
      ctaLabel: 'Pay to Reopen',
      alertTitle: `${planStatus.plan.name} Expired — Stall Hidden`,
      alertBody:
        'Your plan and 3-day grace period have expired. Renew now to reopen your stall and add products.',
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
      message: 'Your plan expires tomorrow - Renew to avoid stall closure (3 days grace applies)',
      ctaLabel: 'Renew Now',
      alertTitle: `${planStatus.plan.name} Expires Tomorrow`,
      alertBody: 'Your plan expires tomorrow - Renew now via Push/In-App reminder to keep selling without interruption.',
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

export function getPaymentModeLabel(mode?: CheckoutPaymentMode | null): string {
  if (mode === 'safe_pay_only') return 'Safe Pay Only';
  if (mode === 'safe_pay_whatsapp') return 'Safe Pay + WhatsApp + Direct Pay';
  return 'WhatsApp + Direct Pay';
}

export function getDerivedPaymentControls(settings?: Partial<PaymentSettings> | null) {
  const mode: CheckoutPaymentMode =
    settings?.paymentMode === 'safe_pay_only' ||
    settings?.paymentMode === 'safe_pay_whatsapp' ||
    settings?.paymentMode === 'whatsapp_only'
      ? settings.paymentMode
      : DEFAULT_PAYMENT_SETTINGS.paymentMode || 'whatsapp_only';
  const showVendorAccountToBuyer = settings?.showVendorAccountToBuyer !== false;
  const paymentMessagesEnabled = settings?.paymentMessagesEnabled !== false;
  const showDigitalReceipt = settings?.showDigitalReceipt !== false;
  const sendReceiptToWhatsApp = settings?.sendReceiptToWhatsApp !== false;
  const rawCommission = Number(settings?.safePayCommissionPercent);
  const safePayCommissionPercent =
    Number.isFinite(rawCommission) && rawCommission >= 0 && rawCommission <= 50
      ? Math.round(rawCommission * 100) / 100
      : 5;

  const isSafePayOnly = mode === 'safe_pay_only';
  const isSafePayPlusAll = mode === 'safe_pay_whatsapp';
  const isWhatsAppDirect = mode === 'whatsapp_only';

  return {
    paymentMode: mode,
    modeLabel: getPaymentModeLabel(mode),
    isSafePayOnly,
    isSafePayPlusAll,
    isWhatsAppDirect,
    showSafePay: isSafePayOnly || isSafePayPlusAll,
    showDirectPay: !isSafePayOnly,
    showWhatsApp: !isSafePayOnly && paymentMessagesEnabled,
    showWhatsAppFallback: !isSafePayOnly,
    showVendorAccountToBuyer,
    paymentMessagesEnabled,
    showDigitalReceipt,
    sendReceiptToWhatsApp,
    safePayCommissionPercent,
  };
}

export function resolvePaymentSettings(raw?: Partial<PaymentSettings> | null): PaymentSettings {
  const mode = raw?.paymentMode;
  const paymentMode: CheckoutPaymentMode =
    mode === 'safe_pay_only' || mode === 'whatsapp_only' || mode === 'safe_pay_whatsapp'
      ? mode
      : DEFAULT_PAYMENT_SETTINGS.paymentMode || 'whatsapp_only';
  const parsedVersion = Number(raw?.version);
  const updatedAt = typeof raw?.updatedAt === 'string' ? raw.updatedAt.trim() : '';
  const parsedCommission = Number(raw?.safePayCommissionPercent);
  const safePayCommissionPercent =
    Number.isFinite(parsedCommission) && parsedCommission >= 0 && parsedCommission <= 50
      ? Math.round(parsedCommission * 100) / 100
      : DEFAULT_PAYMENT_SETTINGS.safePayCommissionPercent ?? 5;
  return {
    bankName: (raw?.bankName || '').trim() || DEFAULT_PAYMENT_SETTINGS.bankName,
    accountName: (raw?.accountName || '').trim() || DEFAULT_PAYMENT_SETTINGS.accountName,
    accountNumber: (raw?.accountNumber || '').trim() || DEFAULT_PAYMENT_SETTINGS.accountNumber,
    paystackPublicKey: (raw?.paystackPublicKey || '').trim(),
    planLockEnabled: Boolean(raw?.planLockEnabled),
    paymentMode,
    paymentMessagesEnabled: raw?.paymentMessagesEnabled !== false,
    showVendorAccountToBuyer: raw?.showVendorAccountToBuyer !== false,
    showDigitalReceipt: raw?.showDigitalReceipt !== false,
    sendReceiptToWhatsApp: raw?.sendReceiptToWhatsApp !== false,
    safePayCommissionPercent,
    version: Number.isFinite(parsedVersion) && parsedVersion > 0 ? parsedVersion : 0,
    updatedAt,
  };
}
