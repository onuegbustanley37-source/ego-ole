import { clsx, type ClassValue } from 'clsx';
import { toWhatsAppPhone } from './phoneAuth';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatNaira(amount: number): string {
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatWhatsAppUrl(phone: string, message: string): string {
  const waTarget = toWhatsAppPhone(phone);
  const digits = waTarget.length >= 7 ? waTarget : '2349116586105';
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

/**
 * Strictly extracts a real advertiser/seller phone number for homepage WhatsApp & Call buttons.
 * Unlike toWhatsAppPhone/formatWhatsAppUrl, this NEVER falls back to the platform admin number.
 * Returns null links when no valid phone number is present (or only non-phone URLs exist).
 */
export function buildAdvertContactLinks(
  candidates: Array<string | null | undefined>,
  title: string
): {
  whatsappUrl: string | null;
  telUrl: string | null;
  normalizedPhone: string | null;
} {
  const extractDigits = (raw?: string | null): string | null => {
    const trimmed = (raw || '').trim();
    if (!trimmed) return null;

    const waMatch = /(?:https?:\/\/)?(?:www\.)?wa\.me\/(\d{10,15})(?:[/?#]|$)/i.exec(trimmed);
    if (waMatch?.[1]) return waMatch[1];

    const apiWaMatch =
      /(?:https?:\/\/)?api\.whatsapp\.com\/send\?(?:[^#]*&)?phone=(\d{10,15})/i.exec(trimmed);
    if (apiWaMatch?.[1]) return apiWaMatch[1];

    const withoutTel = trimmed.replace(/^tel:/i, '').trim();
    if (!withoutTel) return null;

    // Reject arbitrary URLs (e.g. https://example.com) or text labels
    if (/https?:\/\//i.test(withoutTel) || !/^[+\d\s\-().]+$/.test(withoutTel)) {
      return null;
    }

    const digits = withoutTel.replace(/\D/g, '');
    if (digits.length < 10 || digits.length > 15 || /^0+$/.test(digits)) {
      return null;
    }
    return digits;
  };

  let pickedDigits: string | null = null;
  for (const candidate of candidates) {
    const found = extractDigits(candidate);
    if (found) {
      pickedDigits = found;
      break;
    }
  }

  if (!pickedDigits) {
    return { whatsappUrl: null, telUrl: null, normalizedPhone: null };
  }

  let waDigits = pickedDigits;
  let localPhone = `+${pickedDigits}`;

  if (pickedDigits.startsWith('2340') && pickedDigits.length === 14) {
    waDigits = `234${pickedDigits.slice(4)}`;
    localPhone = `0${pickedDigits.slice(4)}`;
  } else if (pickedDigits.startsWith('234') && pickedDigits.length === 13) {
    waDigits = pickedDigits;
    localPhone = `0${pickedDigits.slice(3)}`;
  } else if (pickedDigits.startsWith('0') && pickedDigits.length === 11) {
    waDigits = `234${pickedDigits.slice(1)}`;
    localPhone = pickedDigits;
  } else if (/^[789]\d{9}$/.test(pickedDigits)) {
    waDigits = `234${pickedDigits}`;
    localPhone = `0${pickedDigits}`;
  }

  const cleanTitle = (title || '').trim() || 'this item';
  const message = `Hello, I saw ${cleanTitle} on Ego Ole and I am interested.`;

  return {
    whatsappUrl: `https://wa.me/${waDigits}?text=${encodeURIComponent(message)}`,
    telUrl: `tel:+${waDigits}`,
    normalizedPhone: localPhone,
  };
}


export const SUPER_ADMIN_EMAIL =
  (typeof import.meta !== 'undefined' &&
    import.meta.env?.VITE_SUPER_ADMIN_EMAIL?.trim().toLowerCase()) ||
  'onuegbustanley37@gmail.com';

export function makeSafeId(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64) || `id_${Date.now()}`;
}

export function makeEmailAdminDocId(email: string): string {
  return email
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '_')
    .slice(0, 128);
}

import type { Advert, AdvertComputedStatus, Stall, StallLocationType } from '../types/market';

export function isStallPubliclyVisible<
  T extends Pick<Stall, 'approvalStatus' | 'isActive' | 'status' | 'isDeleted'>
>(stall?: T | null): stall is T {
  if (!stall || stall.isDeleted) return false;
  const approval = String(stall.approvalStatus || '').toLowerCase();
  const active =
    typeof stall.isActive === 'boolean'
      ? stall.isActive && stall.status === 'active'
      : stall.status === 'active';
  return approval === 'approved' && active;
}

export function makeStallSlug(name: string, fallbackId?: string): string {
  const base = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 96);
  if (base.length >= 2) return base;
  return (fallbackId || `stall-${Date.now()}`)
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 96);
}

export function isEmailLikeString(value?: string | null): boolean {
  const s = (value || '').trim();
  if (!s) return false;
  return s.includes('@') && /^[^\s@]+@[^\s@]+/.test(s) || s.includes('@');
}

export function isPhoneLikeString(value?: string | null): boolean {
  const s = (value || '').trim();
  if (!s) return false;
  const digits = s.replace(/\D/g, '');
  if (digits.length < 7) return false;
  return /^[+\d\s\-()]+$/.test(s);
}

export function isInvalidDisplayName(value?: string | null, email?: string | null): boolean {
  const clean = (value || '').trim();
  if (!clean) return true;
  if (isEmailLikeString(clean)) return true;
  if (isPhoneLikeString(clean)) return true;
  if (/^unnamed vendor/i.test(clean)) return true;
  const emailLower = (email || '').trim().toLowerCase();
  if (emailLower && clean.toLowerCase() === emailLower) return true;
  return false;
}

export function isGlorySmoothiesPhone(phone?: string | null): boolean {
  const d = (phone || '').replace(/\D/g, '');
  return d === '08138611838' || d === '2348138611838' || (d.length >= 10 && d.endsWith('8138611838'));
}

export function getStoreDisplayInfo(input: {
  realName?: string | null;
  fullName?: string | null;
  vendorName?: string | null;
  displayName?: string | null;
  brandName?: string | null;
  stallName?: string | null;
  email?: string | null;
}): { mainName: string; byline: string | null; realName: string; brandName: string } {
  const pickValid = (candidates: Array<string | null | undefined>) =>
    candidates
      .map((v) => (v || '').trim())
      .find((v) => !isInvalidDisplayName(v, input.email)) || '';

  const cleanReal = pickValid([
    input.realName,
    input.fullName,
    input.vendorName,
    input.displayName,
  ]);

  const cleanBrand = pickValid([input.brandName, input.stallName]);

  const hasDistinctBrand =
    Boolean(cleanBrand) &&
    (!cleanReal || cleanBrand.toLowerCase() !== cleanReal.toLowerCase());

  if (hasDistinctBrand && cleanReal) {
    return {
      mainName: cleanBrand,
      byline: `by ${cleanReal}`,
      realName: cleanReal,
      brandName: cleanBrand,
    };
  }

  if (cleanReal) {
    return {
      mainName: cleanReal,
      byline: null,
      realName: cleanReal,
      brandName: cleanBrand,
    };
  }

  if (cleanBrand) {
    return {
      mainName: cleanBrand,
      byline: null,
      realName: '',
      brandName: cleanBrand,
    };
  }

  return {
    mainName: 'Market Vendor',
    byline: null,
    realName: '',
    brandName: '',
  };
}

export function getSafeVendorDisplayName(
  vendor: {
    fullName?: string | null;
    displayName?: string | null;
    brandName?: string | null;
    phone?: string | null;
    email?: string | null;
  },
  _includePhoneFallback = false
): string {
  const pick = (candidate?: string | null): string => {
    const clean = (candidate || '').trim();
    if (isInvalidDisplayName(clean, vendor.email)) return '';
    return clean;
  };
  return (
    pick(vendor.fullName) ||
    pick(vendor.displayName) ||
    pick(vendor.brandName) ||
    'Market Vendor'
  );
}

export function getEffectiveStallLocationType(
  stall: Pick<Stall, 'locationType' | 'stallLocationType' | 'isHomeBased' | 'marketId' | 'marketName'>
): StallLocationType {
  if (stall.stallLocationType === 'online' || stall.locationType === 'online_only') {
    return 'online_only';
  }
  if (stall.locationType === 'home_shop' || stall.isHomeBased) {
    return 'home_shop';
  }
  const nameLower = (stall.marketName || '').toLowerCase();
  if (
    stall.marketId === 'mkt_online_only' ||
    nameLower.includes('online only') ||
    nameLower.includes('online stall')
  ) {
    return 'online_only';
  }
  if (stall.marketId === 'mkt_home_shop' || nameLower.includes('home shop')) {
    return 'home_shop';
  }
  return 'in_market';
}

export function isOnlineStall(
  stall: Pick<Stall, 'locationType' | 'stallLocationType' | 'isHomeBased' | 'marketId' | 'marketName'>
): boolean {
  return getEffectiveStallLocationType(stall) === 'online_only';
}

export function getStallLocationBadgeText(
  stall: Pick<Stall, 'locationType' | 'stallLocationType' | 'isHomeBased' | 'marketId' | 'marketName'>
): string {
  const locType = getEffectiveStallLocationType(stall);
  if (locType === 'online_only') return 'Online Stall - Delivery / Events';
  if (locType === 'home_shop') return 'Home Shop';
  return 'In Market';
}

export function getStallDisplayLocation(
  stall: Pick<
    Stall,
    'locationType' | 'stallLocationType' | 'isHomeBased' | 'marketId' | 'marketName' | 'customLocation' | 'areaName' | 'townOrMarket' | 'lga' | 'state'
  >
): string {
  if (isOnlineStall(stall)) {
    const custom = (stall.customLocation || '').trim();
    if (custom) return custom;
    const area = (stall.areaName || '').trim();
    if (area && !/eke awka|physical market|online stall/i.test(area)) return area;
    const town = (stall.townOrMarket || '').trim();
    if (town && !/eke awka|online only store/i.test(town)) return town;
    return 'Delivery & Events Only';
  }
  if (stall.stallLocationType === 'other' && (stall.customLocation || '').trim()) {
    return (stall.customLocation || '').trim();
  }
  return stall.marketName;
}

export function getLocalYmdDate(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDaysToYmd(ymd: string, days: number): string {
  const match = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/.exec((ymd || '').trim());
  if (!match) return getLocalYmdDate();
  const utc = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + days);
  const d = new Date(utc);
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function diffYmdDays(fromYmd: string, toYmd: string): number {
  const a = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/.exec((fromYmd || '').trim());
  const b = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/.exec((toYmd || '').trim());
  if (!a || !b) return 0;
  const fromUtc = Date.UTC(Number(a[1]), Number(a[2]) - 1, Number(a[3]));
  const toUtc = Date.UTC(Number(b[1]), Number(b[2]) - 1, Number(b[3]));
  return Math.round((toUtc - fromUtc) / 86400000);
}

export function getAdvertDaysRemaining(
  advert: Pick<Advert, 'endDate'>,
  todayYmd: string = getLocalYmdDate()
): number {
  if (!advert.endDate) return 0;
  return Math.max(0, diffYmdDays(todayYmd, advert.endDate));
}

export function isAdvertExpired(
  advert: Pick<Advert, 'endDate'>,
  todayYmd: string = getLocalYmdDate()
): boolean {
  if (!advert.endDate) return false;
  return todayYmd > advert.endDate;
}

export function getAdvertComputedStatus(
  advert: Pick<Advert, 'status' | 'startDate' | 'endDate'>,
  todayYmd: string = getLocalYmdDate()
): AdvertComputedStatus {
  if (advert.status === 'pending') return 'Pending';
  if (advert.status === 'rejected') return 'Rejected';
  if (isAdvertExpired(advert, todayYmd)) return 'Expired';
  if (advert.status === 'paused') return 'Paused';
  if (advert.status === 'approved' || advert.status === 'active') return 'Active';
  return 'Pending';
}

export function isAdvertCurrentlyActive(
  advert: Pick<Advert, 'status' | 'startDate' | 'endDate'> & { imageUrl?: string },
  todayYmd: string = getLocalYmdDate()
): boolean {
  if (advert.status !== 'approved') return false;
  if (advert.imageUrl !== undefined && !advert.imageUrl.trim()) return false;
  if (advert.startDate && todayYmd < advert.startDate) return false;
  if (advert.endDate && todayYmd > advert.endDate) return false;
  return true;
}

export function formatAdvertHref(raw?: string): string | null {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;

  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }

  // If user entered wa.me/... without protocol
  if (/^(www\.)?wa\.me\//i.test(trimmed)) {
    return `https://${trimmed}`;
  }

  // Phone / WhatsApp number patterns e.g. 08012345678, +2348012345678, 2348012345678
  const digits = trimmed.replace(/[^0-9]/g, '');
  if (/^[+0-9\s()-]{7,24}$/.test(trimmed) && digits.length >= 7) {
    const waDigits =
      digits.startsWith('0') && digits.length === 11 ? `234${digits.slice(1)}` : digits;
    return `https://wa.me/${waDigits}`;
  }

  // Bare domain like example.com or bit.ly/abc
  if (/^[a-z0-9.-]+\.[a-z]{2,}(\/.*)?$/i.test(trimmed)) {
    return `https://${trimmed}`;
  }

  return null;
}

export function parseTimestampMs(raw: unknown): number | undefined {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    return raw < 1e12 ? raw * 1000 : raw;
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return undefined;
    const asNum = Number(trimmed);
    if (Number.isFinite(asNum) && asNum > 0) {
      return asNum < 1e12 ? asNum * 1000 : asNum;
    }
    const parsed = Date.parse(trimmed);
    if (Number.isFinite(parsed) && parsed > 0) {
      return parsed;
    }
  }
  return undefined;
}

export function formatLastUpdatedTime(updatedAtMs?: number | string): string {
  const ms = typeof updatedAtMs === 'number' ? updatedAtMs : parseTimestampMs(updatedAtMs);
  if (!ms || !Number.isFinite(ms) || ms <= 0) {
    return 'Today';
  }
  const diffMs = Math.max(0, Date.now() - ms);
  const diffSec = Math.floor(diffMs / 1000);
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays}d ago`;
  try {
    return new Date(ms).toLocaleDateString('en-NG', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return 'Recently';
  }
}
