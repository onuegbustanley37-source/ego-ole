import { createClient, type SupabaseClient, type User as SupabaseUser } from '@supabase/supabase-js';
import type {
  Advert,
  Market,
  MarketDay,
  Order,
  SEState,
  Stall,
  StallItem,
  VendorAccount,
} from '../types/market';

function cleanEnv(value: string | undefined): string {
  if (typeof value !== 'string') return '';
  return value
    .trim()
    .replace(/^[`"'(\s]+|[`"'),;\s]+$/g, '')
    .trim();
}

const rawProcessEnv =
  typeof process !== 'undefined' && process && typeof process.env === 'object'
    ? (process.env as Record<string, string | undefined>)
    : undefined;

const DEFAULT_SUPABASE_URL = 'https://zedunakoytimkadcgju.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY = 'sb_publishable_9xs3MB5Sxog4_iM8tqEaxg_PXuRutDr';

export const SUPABASE_URL =
  cleanEnv(import.meta.env?.VITE_SUPABASE_URL || rawProcessEnv?.VITE_SUPABASE_URL) ||
  DEFAULT_SUPABASE_URL;

export const SUPABASE_ANON_KEY =
  cleanEnv(import.meta.env?.VITE_SUPABASE_ANON_KEY || rawProcessEnv?.VITE_SUPABASE_ANON_KEY) ||
  DEFAULT_SUPABASE_ANON_KEY;

export const supabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

export const supabase: SupabaseClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    storageKey: 'ego_ole_supabase_auth_v1',
  },
});

export interface AppUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  emailVerified: boolean;
  photoURL?: string | null;
  phone?: string | null;
  providerData?: Array<{ providerId?: string | null; email?: string | null }>;
}

export function mapSupabaseUserToAppUser(u: SupabaseUser | null | undefined): AppUser | null {
  if (!u || !u.id) return null;
  const meta = (u.user_metadata || {}) as Record<string, unknown>;
  const appMeta = (u.app_metadata || {}) as Record<string, unknown>;
  const displayName =
    (typeof meta.full_name === 'string' && meta.full_name.trim()) ||
    (typeof meta.name === 'string' && meta.name.trim()) ||
    (typeof meta.display_name === 'string' && meta.display_name.trim()) ||
    (u.email ? u.email.split('@')[0] : null);

  const photoURL =
    (typeof meta.avatar_url === 'string' && meta.avatar_url.trim()) ||
    (typeof meta.picture === 'string' && meta.picture.trim()) ||
    null;

  const provider =
    (typeof appMeta.provider === 'string' && appMeta.provider) ||
    (Array.isArray(u.identities) && u.identities[0]?.provider) ||
    'email';

  return {
    uid: u.id,
    email: u.email ?? null,
    displayName,
    emailVerified: Boolean(u.email_confirmed_at || u.confirmed_at || u.email),
    photoURL,
    phone: u.phone ?? null,
    providerData: [{ providerId: provider, email: u.email ?? null }],
  };
}

export interface RiderRecord {
  id: string;
  name: string;
  phone: string;
  marketId?: string;
  state?: string;
  status?: string;
}

export type SupabaseTableName =
  | 'markets'
  | 'vendors'
  | 'stalls'
  | 'products'
  | 'riders'
  | 'deliveries'
  | 'adverts'
  | 'admins';

const tableColumnsCache = new Map<SupabaseTableName, Set<string>>();

export function isUuidString(val: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    (val || '').trim()
  );
}

// Deterministic UUIDv4-formatted identifier from any string ID so tables with uuid PKs still accept string IDs consistently
export function toDeterministicUuid(input: string): string {
  const clean = (input || '').trim();
  if (isUuidString(clean)) return clean.toLowerCase();
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  let h3 = 0x9e3779b9;
  let h4 = 0x85ebca6b;
  for (let i = 0; i < clean.length; i++) {
    const c = clean.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b) >>> 0;
    h3 = Math.imul(h3 ^ (c * 31), 0xc2b2ae35) >>> 0;
    h4 = Math.imul(h4 ^ (c + 0x9e), 0x27d4eb2f) >>> 0;
  }
  const hex =
    h1.toString(16).padStart(8, '0') +
    h2.toString(16).padStart(8, '0') +
    h3.toString(16).padStart(8, '0') +
    h4.toString(16).padStart(8, '0');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

function recordKnownColumns(table: SupabaseTableName, rows: Record<string, unknown>[]) {
  if (!Array.isArray(rows) || rows.length === 0) return;
  const set = tableColumnsCache.get(table) || new Set<string>();
  for (const row of rows.slice(0, 10)) {
    if (row && typeof row === 'object') {
      for (const key of Object.keys(row)) {
        set.add(key);
      }
    }
  }
  tableColumnsCache.set(table, set);
}

export async function fetchTableRows(
  table: SupabaseTableName
): Promise<{ rows: Record<string, unknown>[]; missingTable: boolean; error?: string }> {
  try {
    const { data, error } = await supabase.from(table).select('*').limit(1000);
    if (error) {
      const msg = error.message || '';
      const code = (error as { code?: string }).code || '';
      const lower = msg.toLowerCase();
      const missingTable =
        code === 'PGRST205' ||
        code === '42P01' ||
        lower.includes('could not find the table') ||
        lower.includes('does not exist');
      return { rows: [], missingTable, error: msg };
    }
    const rows = Array.isArray(data) ? (data as Record<string, unknown>[]) : [];
    recordKnownColumns(table, rows);
    return { rows, missingTable: false };
  } catch (err) {
    return {
      rows: [],
      missingTable: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

function parseUnknownColumnName(errMsg: string): string | null {
  // PostgREST PGRST204: "Could not find the 'xyz' column of 'table' in the schema cache"
  const pgrst = /Could not find the '([^']+)' column/i.exec(errMsg);
  if (pgrst?.[1]) return pgrst[1];
  // Postgres 42703: column "xyz" of relation "table" does not exist
  const pg = /column "([^"]+)" of relation/i.exec(errMsg);
  if (pg?.[1]) return pg[1];
  // Postgres alternative: column xyz does not exist
  const pg2 = /column ([a-zA-Z0-9_]+) does not exist/i.exec(errMsg);
  if (pg2?.[1]) return pg2[1];
  return null;
}

function stripColumnFromPayloads(
  payloads: Record<string, unknown>[],
  columnName: string
): Record<string, unknown>[] {
  return payloads.map((row) => {
    const copy = { ...row };
    delete copy[columnName];
    return copy;
  });
}

function filterPayloadToKnownColumns(
  table: SupabaseTableName,
  payload: Record<string, unknown>
): Record<string, unknown> {
  const known = tableColumnsCache.get(table);
  if (!known || known.size === 0) return { ...payload };
  const filtered: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(payload)) {
    if (known.has(k) && v !== undefined) {
      filtered[k] = v;
    }
  }
  return filtered;
}

function convertRowIdsToUuid(rows: Record<string, unknown>[]): Record<string, unknown>[] {
  return rows.map((row) => {
    const next = { ...row };
    for (const key of ['id', 'stall_id', 'stallId', 'market_id', 'marketId', 'vendor_id', 'vendorId', 'owner_id', 'ownerId']) {
      if (typeof next[key] === 'string' && next[key] && !isUuidString(next[key] as string)) {
        next[key] = toDeterministicUuid(next[key] as string);
      }
    }
    return next;
  });
}

export async function upsertResilient(
  table: SupabaseTableName,
  rawRows: Record<string, unknown> | Record<string, unknown>[],
  onConflict = 'id'
): Promise<Record<string, unknown>[]> {
  const inputRows = Array.isArray(rawRows) ? rawRows : [rawRows];
  if (inputRows.length === 0) return [];

  let payloads = inputRows.map((r) => filterPayloadToKnownColumns(table, r));
  let triedUuidConversion = false;

  for (let attempt = 0; attempt < 25; attempt++) {
    // Drop rows that became empty after pruning
    const nonEmpty = payloads.filter((p) => Object.keys(p).length > 0);
    if (nonEmpty.length === 0) return [];

    const { data, error } = await supabase
      .from(table)
      .upsert(nonEmpty, { onConflict })
      .select();

    if (!error) {
      const saved = Array.isArray(data) ? (data as Record<string, unknown>[]) : nonEmpty;
      recordKnownColumns(table, saved);
      return saved;
    }

    const msg = error.message || '';
    const badCol = parseUnknownColumnName(msg);
    if (badCol) {
      payloads = stripColumnFromPayloads(payloads, badCol);
      const known = tableColumnsCache.get(table);
      if (known) known.delete(badCol);
      continue;
    }

    if ((msg.includes('invalid input syntax for type uuid') || error.code === '22P02') && !triedUuidConversion) {
      triedUuidConversion = true;
      payloads = convertRowIdsToUuid(payloads);
      continue;
    }

    // Some tables don't have unique constraint on id or RLS blocks select(); try plain insert without upsert
    if (msg.toLowerCase().includes('no unique or exclusion constraint')) {
      const { data: insData, error: insErr } = await supabase.from(table).insert(nonEmpty).select();
      if (!insErr) {
        const saved = Array.isArray(insData) ? (insData as Record<string, unknown>[]) : nonEmpty;
        recordKnownColumns(table, saved);
        return saved;
      }
    }

    throw new Error(msg || `Failed saving to ${table}`);
  }

  throw new Error(`Unable to sync payload schema with Supabase table ${table}.`);
}

export async function updateResilient(
  table: SupabaseTableName,
  id: string,
  rawPatch: Record<string, unknown>
): Promise<Record<string, unknown> | null> {
  let payload = filterPayloadToKnownColumns(table, rawPatch);
  let targetId = id;
  let triedUuidConversion = false;

  for (let attempt = 0; attempt < 20; attempt++) {
    if (Object.keys(payload).length === 0) return null;
    const { data, error } = await supabase
      .from(table)
      .update(payload)
      .eq('id', targetId)
      .select()
      .maybeSingle();

    if (!error) {
      if (data && typeof data === 'object') {
        recordKnownColumns(table, [data as Record<string, unknown>]);
      }
      return (data as Record<string, unknown> | null) ?? null;
    }

    const msg = error.message || '';
    const badCol = parseUnknownColumnName(msg);
    if (badCol) {
      const copy = { ...payload };
      delete copy[badCol];
      payload = copy;
      continue;
    }

    if ((msg.includes('invalid input syntax for type uuid') || error.code === '22P02') && !triedUuidConversion) {
      triedUuidConversion = true;
      targetId = toDeterministicUuid(id);
      payload = convertRowIdsToUuid([payload])[0];
      continue;
    }

    throw new Error(msg || `Failed updating ${table}`);
  }

  throw new Error(`Unable to update row in ${table}.`);
}

export async function deleteResilient(table: SupabaseTableName, id: string): Promise<void> {
  try {
    let targetId = id;
    let { error } = await supabase.from(table).delete().eq('id', targetId);
    if (error && (error.message?.includes('invalid input syntax for type uuid') || error.code === '22P02')) {
      targetId = toDeterministicUuid(id);
      ({ error } = await supabase.from(table).delete().eq('id', targetId));
    }
    if (error) {
      throw new Error(error.message || `Failed deleting from ${table}`);
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.toLowerCase().includes('failed to fetch')) {
      throw new Error(
        `Unable to delete from "${table}" (network or Supabase RLS DELETE policy missing). Run the SQL RLS policy script in Supabase SQL Editor.`
      );
    }
    throw err instanceof Error ? err : new Error(msg);
  }
}

export async function deleteByColumnResilient(
  table: SupabaseTableName,
  column: string,
  value: string
): Promise<void> {
  if (!value) return;
  try {
    let { error } = await supabase.from(table).delete().eq(column, value);
    if (error && (error.message?.includes('invalid input syntax for type uuid') || error.code === '22P02')) {
      ({ error } = await supabase.from(table).delete().eq(column, toDeterministicUuid(value)));
    }
    if (error) {
      const msg = error.message || '';
      const lower = msg.toLowerCase();
      const missingCol =
        Boolean(parseUnknownColumnName(msg)) ||
        error.code === 'PGRST204' ||
        error.code === '42703' ||
        lower.includes('could not find the') ||
        lower.includes('does not exist');
      if (!missingCol) {
        throw new Error(msg || `Failed deleting from ${table}`);
      }
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.toLowerCase().includes('failed to fetch')) {
      throw new Error(
        `Unable to delete from "${table}" (network or Supabase RLS DELETE policy missing). Run the SQL RLS policy script in Supabase SQL Editor.`
      );
    }
    throw err instanceof Error ? err : new Error(msg);
  }
}

function str(val: unknown, fallback = ''): string {
  return typeof val === 'string' ? val : val != null && typeof val !== 'object' ? String(val) : fallback;
}

function num(val: unknown, fallback = 0): number {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function bool(val: unknown, fallback = false): boolean {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'string') {
    if (val.toLowerCase() === 'true') return true;
    if (val.toLowerCase() === 'false') return false;
  }
  return fallback;
}

function strArray(val: unknown, fallback: string[] = []): string[] {
  if (Array.isArray(val)) return val.map((x) => String(x || '').trim()).filter(Boolean);
  if (typeof val === 'string' && val.trim().startsWith('[')) {
    try {
      const parsed = JSON.parse(val);
      if (Array.isArray(parsed)) return parsed.map((x) => String(x || '').trim()).filter(Boolean);
    } catch {
      // ignore
    }
  }
  return fallback;
}

function normalizeState(raw: unknown): SEState {
  const clean = str(raw).trim();
  if (clean === 'Abia' || clean === 'Anambra' || clean === 'Ebonyi' || clean === 'Enugu' || clean === 'Imo') {
    return clean;
  }
  const lower = clean.toLowerCase();
  if (lower.includes('abia')) return 'Abia';
  if (lower.includes('ebonyi')) return 'Ebonyi';
  if (lower.includes('enugu')) return 'Enugu';
  if (lower.includes('imo')) return 'Imo';
  return 'Anambra';
}

function normalizeMarketDay(raw: unknown): MarketDay {
  const clean = str(raw).trim().toLowerCase();
  if (clean.startsWith('ori')) return 'Orie';
  if (clean.startsWith('afo')) return 'Afor';
  if (clean.startsWith('nkw')) return 'Nkwo';
  return 'Eke';
}

export function normalizeMarketRow(row: Record<string, unknown>): Market {
  const marketDaysRaw = strArray(row.marketDays ?? row.market_days);
  const marketDay = normalizeMarketDay(row.marketDay ?? row.market_day ?? marketDaysRaw[0]);
  const marketDays =
    marketDaysRaw.length > 0
      ? (marketDaysRaw.map(normalizeMarketDay) as MarketDay[])
      : [marketDay];
  const rawStatus = str(row.status, 'active').toLowerCase();
  const status: Market['status'] =
    rawStatus === 'pending' || rawStatus === 'archived' ? rawStatus : 'active';

  return {
    id: str(row.id) || `mkt_${Date.now()}`,
    name: str(row.name ?? row.market_name) || 'Southeast Market',
    city: (str(row.city) || undefined) as Market['city'],
    state: normalizeState(row.state),
    lga: str(row.lga) || 'Awka South',
    marketDay,
    marketDays,
    isDaily: bool(row.isDaily ?? row.is_daily, marketDays.length >= 4),
    location: str(row.location ?? row.address) || str(row.lga) || 'Southeast Nigeria',
    image: str(row.image ?? row.image_url) || undefined,
    gallery: strArray(row.gallery),
    status,
    ownerId: str(row.ownerId ?? row.owner_id) || undefined,
    updatedBy: str(row.updatedBy ?? row.updated_by) || undefined,
  };
}

export function serializeMarketRow(m: Market): Record<string, unknown> {
  return {
    id: m.id,
    name: m.name,
    city: m.city,
    state: m.state,
    lga: m.lga,
    marketDay: m.marketDay,
    market_day: m.marketDay,
    marketDays: m.marketDays || [m.marketDay],
    market_days: m.marketDays || [m.marketDay],
    isDaily: Boolean(m.isDaily),
    is_daily: Boolean(m.isDaily),
    location: m.location,
    image: m.image || '',
    image_url: m.image || '',
    gallery: m.gallery || [],
    status: m.status,
    ownerId: m.ownerId || 'admin',
    owner_id: m.ownerId || 'admin',
  };
}

export function normalizeVendorRow(row: Record<string, unknown>): VendorAccount {
  const rawRole = str(row.role, 'vendor').toLowerCase();
  const rawStatus = str(row.status, 'active').toLowerCase();
  const rawPlan = str(row.plan ?? row.currentPlan ?? row.current_plan, 'free').toLowerCase();
  return {
    id: str(row.id) || `vnd_${Date.now()}`,
    brandName: str(row.brandName ?? row.brand_name ?? row.name ?? row.full_name) || 'Market Vendor',
    phone: str(row.phone ?? row.phone_number ?? row.whatsapp) || '',
    role: rawRole === 'admin' || rawRole === 'super_admin' || rawRole === 'owner' ? 'admin' : 'vendor',
    status: rawStatus === 'suspended' ? 'suspended' : 'active',
    ownerId: str(row.ownerId ?? row.owner_id) || str(row.id),
    pinResetCount: num(row.pinResetCount ?? row.pin_reset_count, 0),
    currentPlan: rawPlan,
    plan: rawPlan,
    planExpiresAt: row.planExpiresAt != null || row.plan_expires_at != null ? num(row.planExpiresAt ?? row.plan_expires_at) : undefined,
    productLimit: row.productLimit != null || row.product_limit != null ? num(row.productLimit ?? row.product_limit) : undefined,
  };
}

export function serializeVendorRow(
  v: VendorAccount & { pinSalt?: string; pinHash?: string; email?: string; addedBy?: string }
): Record<string, unknown> {
  const planVal = (v.plan || v.currentPlan || 'free').toLowerCase();
  return {
    id: v.id,
    brandName: v.brandName,
    brand_name: v.brandName,
    name: v.brandName,
    phone: v.phone,
    role: v.role,
    status: v.status,
    ownerId: v.ownerId || v.id,
    owner_id: v.ownerId || v.id,
    plan: planVal,
    currentPlan: planVal,
    current_plan: planVal,
    pinResetCount: v.pinResetCount ?? 0,
    pin_reset_count: v.pinResetCount ?? 0,
    ...(v.planExpiresAt ? { planExpiresAt: v.planExpiresAt, plan_expires_at: v.planExpiresAt } : {}),
    ...(v.productLimit ? { productLimit: v.productLimit, product_limit: v.productLimit } : {}),
    ...(v.pinSalt ? { pinSalt: v.pinSalt, pin_salt: v.pinSalt } : {}),
    ...(v.pinHash ? { pinHash: v.pinHash, pin_hash: v.pinHash } : {}),
    ...(v.email ? { email: v.email } : {}),
    ...(v.addedBy ? { addedBy: v.addedBy, added_by: v.addedBy } : {}),
  };
}

export function normalizeStallRow(row: Record<string, unknown>): Stall {
  const rawStatus = str(row.status, 'active').toLowerCase();
  const status: Stall['status'] =
    rawStatus === 'suspended' || rawStatus === 'archived' ? rawStatus : 'active';
  const rawApproval = str(row.approvalStatus ?? row.approval_status, 'approved').toLowerCase();
  const approvalStatus: Stall['approvalStatus'] =
    rawApproval === 'pending' || rawApproval === 'rejected' ? rawApproval : 'approved';

  return {
    id: str(row.id) || `stall_${Date.now()}`,
    slug: str(row.slug) || undefined,
    vendorId: str(row.vendorId ?? row.vendor_id) || undefined,
    vendorName: str(row.vendorName ?? row.vendor_name) || 'Verified Vendor',
    stallName: str(row.stallName ?? row.stall_name ?? row.name) || 'Market Stall',
    phone: str(row.phone ?? row.whatsapp) || '',
    marketId: str(row.marketId ?? row.market_id) || '',
    marketName: str(row.marketName ?? row.market_name) || 'Southeast Market',
    state: normalizeState(row.state),
    lga: str(row.lga) || 'Awka South',
    marketDay: normalizeMarketDay(row.marketDay ?? row.market_day),
    image: str(row.image ?? row.image_url ?? row.cover_image) || '',
    profileImage: str(row.profileImage ?? row.profile_image) || undefined,
    areaName: str(row.areaName ?? row.area_name) || undefined,
    landmark: str(row.landmark) || undefined,
    latitude: row.latitude != null ? num(row.latitude) : undefined,
    longitude: row.longitude != null ? num(row.longitude) : undefined,
    showExactLocation: bool(row.showExactLocation ?? row.show_exact_location, false),
    isHomeBased: bool(row.isHomeBased ?? row.is_home_based, false),
    locationType: (str(row.locationType ?? row.location_type) || 'in_market') as Stall['locationType'],
    description: str(row.description) || '',
    categories: strArray(row.categories, ['Foodstuff']),
    approvalStatus,
    pictureHidden: bool(row.pictureHidden ?? row.picture_hidden, false),
    townOrMarket: str(row.townOrMarket ?? row.town_or_market) || undefined,
    pickupAvailable: bool(row.pickupAvailable ?? row.pickup_available, true),
    pickupLocation: str(row.pickupLocation ?? row.pickup_location) || undefined,
    deliveryInTownEnabled: bool(row.deliveryInTownEnabled ?? row.delivery_in_town_enabled, false),
    deliveryInTownFee: num(row.deliveryInTownFee ?? row.delivery_in_town_fee, 0),
    deliveryInStateEnabled: bool(row.deliveryInStateEnabled ?? row.delivery_in_state_enabled, false),
    deliveryInStateFee: num(row.deliveryInStateFee ?? row.delivery_in_state_fee, 0),
    deliveryOtherSEEnabled: bool(row.deliveryOtherSEEnabled ?? row.delivery_other_se_enabled, false),
    deliveryOtherSEFee: num(row.deliveryOtherSEFee ?? row.delivery_other_se_fee, 0),
    deliveryNote: str(row.deliveryNote ?? row.delivery_note) || undefined,
    status,
    ownerId: str(row.ownerId ?? row.owner_id ?? row.vendorId ?? row.vendor_id) || 'seed_vendor',
  };
}

export function serializeStallRow(s: Stall): Record<string, unknown> {
  return {
    id: s.id,
    slug: s.slug || s.id,
    vendorId: s.vendorId || s.ownerId,
    vendor_id: s.vendorId || s.ownerId,
    vendorName: s.vendorName,
    vendor_name: s.vendorName,
    stallName: s.stallName,
    stall_name: s.stallName,
    name: s.stallName,
    phone: s.phone,
    marketId: s.marketId,
    market_id: s.marketId,
    marketName: s.marketName,
    market_name: s.marketName,
    state: s.state,
    lga: s.lga,
    marketDay: s.marketDay,
    market_day: s.marketDay,
    image: s.image || '',
    image_url: s.image || '',
    profileImage: s.profileImage || '',
    profile_image: s.profileImage || '',
    areaName: s.areaName || '',
    area_name: s.areaName || '',
    landmark: s.landmark || '',
    showExactLocation: Boolean(s.showExactLocation),
    show_exact_location: Boolean(s.showExactLocation),
    isHomeBased: Boolean(s.isHomeBased),
    is_home_based: Boolean(s.isHomeBased),
    locationType: s.locationType || 'in_market',
    location_type: s.locationType || 'in_market',
    description: s.description || '',
    categories: s.categories || ['Foodstuff'],
    approvalStatus: s.approvalStatus || 'approved',
    approval_status: s.approvalStatus || 'approved',
    pictureHidden: Boolean(s.pictureHidden),
    picture_hidden: Boolean(s.pictureHidden),
    townOrMarket: s.townOrMarket || s.marketName,
    town_or_market: s.townOrMarket || s.marketName,
    pickupAvailable: s.pickupAvailable !== false,
    pickup_available: s.pickupAvailable !== false,
    pickupLocation: s.pickupLocation || '',
    pickup_location: s.pickupLocation || '',
    deliveryInTownEnabled: Boolean(s.deliveryInTownEnabled),
    delivery_in_town_enabled: Boolean(s.deliveryInTownEnabled),
    deliveryInTownFee: s.deliveryInTownFee || 0,
    delivery_in_town_fee: s.deliveryInTownFee || 0,
    deliveryInStateEnabled: Boolean(s.deliveryInStateEnabled),
    delivery_in_state_enabled: Boolean(s.deliveryInStateEnabled),
    deliveryInStateFee: s.deliveryInStateFee || 0,
    delivery_in_state_fee: s.deliveryInStateFee || 0,
    deliveryOtherSEEnabled: Boolean(s.deliveryOtherSEEnabled),
    delivery_other_se_enabled: Boolean(s.deliveryOtherSEEnabled),
    deliveryOtherSEFee: s.deliveryOtherSEFee || 0,
    delivery_other_se_fee: s.deliveryOtherSEFee || 0,
    deliveryNote: s.deliveryNote || '',
    delivery_note: s.deliveryNote || '',
    status: s.status || 'active',
    ownerId: s.ownerId,
    owner_id: s.ownerId,
  };
}

export function normalizeProductRow(row: Record<string, unknown>): StallItem {
  const rawDays = strArray(row.availableDays ?? row.available_days, ['Eke', 'Orie', 'Afor', 'Nkwo']);
  const availableDays = rawDays.map(normalizeMarketDay);
  const price = Math.max(0, Math.round(num(row.price, 0)));
  const previousPrice = Math.max(0, Math.round(num(row.previousPrice ?? row.previous_price, price)));
  const rawStatus = str(row.status, 'active').toLowerCase();

  let parsedVariants = row.priceVariants ?? row.price_variants;
  if (typeof parsedVariants === 'string' && parsedVariants.trim().startsWith('[')) {
    try {
      parsedVariants = JSON.parse(parsedVariants);
    } catch {
      parsedVariants = undefined;
    }
  }

  return {
    id: str(row.id) || `prod_${Date.now()}`,
    stallId: str(row.stallId ?? row.stall_id) || '',
    itemId: str(row.itemId ?? row.item_id) || `item_${str(row.id) || Date.now()}`,
    itemName: str(row.itemName ?? row.item_name ?? row.name ?? row.title) || 'Market Product',
    category: str(row.category) || 'Foodstuff',
    unit: str(row.unit) || 'unit',
    price,
    previousPrice,
    priceVaries: bool(row.priceVaries ?? row.price_varies, false),
    pricingMode: (str(row.pricingMode ?? row.pricing_mode, 'single') === 'variants'
      ? 'variants'
      : 'single') as StallItem['pricingMode'],
    minPrice: row.minPrice != null || row.min_price != null ? num(row.minPrice ?? row.min_price, price) : undefined,
    maxPrice: row.maxPrice != null || row.max_price != null ? num(row.maxPrice ?? row.max_price, price) : undefined,
    priceRangeNote: str(row.priceRangeNote ?? row.price_range_note) || undefined,
    priceVariants: Array.isArray(parsedVariants) ? parsedVariants : undefined,
    inStock: row.inStock !== undefined || row.in_stock !== undefined ? bool(row.inStock ?? row.in_stock, true) : true,
    qty: Math.max(0, Math.round(num(row.qty ?? row.quantity ?? row.stock, 10))),
    photo: str(row.photo ?? row.image_url ?? row.image) || '',
    extraPhotos: strArray(row.extraPhotos ?? row.extra_photos),
    tags: strArray(row.tags),
    description: str(row.description) || undefined,
    hiddenByAdmin: bool(row.hiddenByAdmin ?? row.hidden_by_admin, false),
    aiRedesigned: bool(row.aiRedesigned ?? row.ai_redesigned, false),
    marketId: str(row.marketId ?? row.market_id) || '',
    marketName: str(row.marketName ?? row.market_name) || 'Southeast Market',
    state: normalizeState(row.state),
    availableDays: availableDays.length > 0 ? availableDays : ['Eke', 'Orie', 'Afor', 'Nkwo'],
    status: rawStatus === 'archived' ? 'archived' : 'active',
    ownerId: str(row.ownerId ?? row.owner_id) || 'seed_vendor',
  };
}

export function serializeProductRow(p: StallItem): Record<string, unknown> {
  return {
    id: p.id,
    stallId: p.stallId,
    stall_id: p.stallId,
    itemId: p.itemId,
    item_id: p.itemId,
    itemName: p.itemName,
    item_name: p.itemName,
    name: p.itemName,
    category: p.category,
    unit: p.unit,
    price: p.price,
    previousPrice: p.previousPrice,
    previous_price: p.previousPrice,
    priceVaries: Boolean(p.priceVaries),
    price_varies: Boolean(p.priceVaries),
    pricingMode: p.pricingMode || 'single',
    pricing_mode: p.pricingMode || 'single',
    ...(p.minPrice !== undefined ? { minPrice: p.minPrice, min_price: p.minPrice } : {}),
    ...(p.maxPrice !== undefined ? { maxPrice: p.maxPrice, max_price: p.maxPrice } : {}),
    ...(p.priceRangeNote ? { priceRangeNote: p.priceRangeNote, price_range_note: p.priceRangeNote } : {}),
    ...(p.priceVariants ? { priceVariants: p.priceVariants, price_variants: p.priceVariants } : {}),
    inStock: p.inStock !== false,
    in_stock: p.inStock !== false,
    qty: p.qty,
    photo: p.photo || '',
    image_url: p.photo || '',
    image: p.photo || '',
    extraPhotos: p.extraPhotos || [],
    extra_photos: p.extraPhotos || [],
    tags: p.tags || [],
    description: p.description || '',
    hiddenByAdmin: Boolean(p.hiddenByAdmin),
    hidden_by_admin: Boolean(p.hiddenByAdmin),
    aiRedesigned: Boolean(p.aiRedesigned),
    ai_redesigned: Boolean(p.aiRedesigned),
    marketId: p.marketId,
    market_id: p.marketId,
    marketName: p.marketName,
    market_name: p.marketName,
    state: p.state,
    availableDays: p.availableDays,
    available_days: p.availableDays,
    status: p.status,
    ownerId: p.ownerId,
    owner_id: p.ownerId,
  };
}

export function normalizeAdvertRow(row: Record<string, unknown>): Advert {
  const rawStatus = str(row.status, 'active').toLowerCase();
  const status: Advert['status'] =
    rawStatus === 'pending' || rawStatus === 'paused' ? rawStatus : 'active';
  return {
    id: str(row.id) || `ad_${Date.now()}`,
    advertiserName: str(row.advertiserName ?? row.advertiser_name ?? row.title ?? row.name) || 'Sponsored Business',
    imageUrl: str(row.imageUrl ?? row.image_url ?? row.image ?? row.photo) || '',
    linkOrWhatsapp: str(row.linkOrWhatsapp ?? row.link_or_whatsapp ?? row.link ?? row.whatsapp) || '',
    position: 'hero_background',
    startDate: str(row.startDate ?? row.start_date) || '2026-01-01',
    endDate: str(row.endDate ?? row.end_date) || '2027-12-31',
    status,
    monthlyPrice: row.monthlyPrice != null || row.monthly_price != null ? num(row.monthlyPrice ?? row.monthly_price, 5000) : 5000,
    amountPaid: row.amountPaid != null || row.amount_paid != null ? num(row.amountPaid ?? row.amount_paid, 5000) : 5000,
    ownerId: str(row.ownerId ?? row.owner_id) || 'admin',
  };
}

export function serializeAdvertRow(ad: Advert): Record<string, unknown> {
  return {
    id: ad.id,
    advertiserName: ad.advertiserName,
    advertiser_name: ad.advertiserName,
    title: ad.advertiserName,
    imageUrl: ad.imageUrl,
    image_url: ad.imageUrl,
    linkOrWhatsapp: ad.linkOrWhatsapp,
    link_or_whatsapp: ad.linkOrWhatsapp,
    link: ad.linkOrWhatsapp,
    position: ad.position || 'hero_background',
    startDate: ad.startDate,
    start_date: ad.startDate,
    endDate: ad.endDate,
    end_date: ad.endDate,
    status: ad.status,
    monthlyPrice: ad.monthlyPrice ?? 5000,
    monthly_price: ad.monthlyPrice ?? 5000,
    amountPaid: ad.amountPaid ?? ad.monthlyPrice ?? 5000,
    amount_paid: ad.amountPaid ?? ad.monthlyPrice ?? 5000,
    ownerId: ad.ownerId || 'admin',
    owner_id: ad.ownerId || 'admin',
  };
}

export function normalizeDeliveryRow(row: Record<string, unknown>): Order {
  const rawStatus = str(row.status, 'pending').toLowerCase();
  const status: Order['status'] =
    rawStatus === 'confirmed' || rawStatus === 'completed' || rawStatus === 'cancelled'
      ? rawStatus
      : 'pending';

  return {
    id: str(row.id) || `ord_${Date.now()}`,
    orderCode: str(row.orderCode ?? row.order_code) || `ORD-${Date.now().toString().slice(-6)}`,
    stallId: str(row.stallId ?? row.stall_id),
    stallName: str(row.stallName ?? row.stall_name),
    vendorName: str(row.vendorName ?? row.vendor_name),
    vendorPhone: str(row.vendorPhone ?? row.vendor_phone),
    vendorOwnerId: str(row.vendorOwnerId ?? row.vendor_owner_id),
    vendorState: str(row.vendorState ?? row.vendor_state) || undefined,
    vendorTown: str(row.vendorTown ?? row.vendor_town) || undefined,
    stallItemId: str(row.stallItemId ?? row.stall_item_id),
    itemId: str(row.itemId ?? row.item_id),
    itemName: str(row.itemName ?? row.item_name),
    unit: str(row.unit) || 'unit',
    variantLabel: str(row.variantLabel ?? row.variant_label) || undefined,
    quantity: Math.max(1, num(row.quantity, 1)),
    unitPrice: num(row.unitPrice ?? row.unit_price, 0),
    productPrice: num(row.productPrice ?? row.product_price, 0),
    deliveryType: (str(row.deliveryType ?? row.delivery_type) || 'pickup') as Order['deliveryType'],
    deliveryFee: num(row.deliveryFee ?? row.delivery_fee, 0),
    safePayFee: num(row.safePayFee ?? row.safe_pay_fee, 0),
    totalAmount: num(row.totalAmount ?? row.total_amount, 0),
    paymentType: (str(row.paymentType ?? row.payment_type, 'safe_pay') as Order['paymentType']),
    buyerName: str(row.buyerName ?? row.buyer_name),
    buyerPhone: str(row.buyerPhone ?? row.buyer_phone),
    buyerState: str(row.buyerState ?? row.buyer_state) || undefined,
    buyerTown: str(row.buyerTown ?? row.buyer_town) || undefined,
    buyerAddress: str(row.buyerAddress ?? row.buyer_address) || undefined,
    deliveryNote: str(row.deliveryNote ?? row.delivery_note),
    buyerOwnerId: str(row.buyerOwnerId ?? row.buyer_owner_id),
    status,
    priceStatus: (str(row.priceStatus ?? row.price_status, 'pending') as Order['priceStatus']),
    deliveryOption: str(row.deliveryOption ?? row.delivery_option) || undefined,
    deliveryStatus: (str(row.deliveryStatus ?? row.delivery_status, 'preparing') as Order['deliveryStatus']),
    escrowStatus: (str(row.escrowStatus ?? row.escrow_status, 'not_applicable') as Order['escrowStatus']),
    deliveredAtMs: row.deliveredAtMs != null || row.delivered_at_ms != null ? num(row.deliveredAtMs ?? row.delivered_at_ms) : undefined,
    buyerConfirmedAtMs: row.buyerConfirmedAtMs != null || row.buyer_confirmed_at_ms != null ? num(row.buyerConfirmedAtMs ?? row.buyer_confirmed_at_ms) : undefined,
    disputedAtMs: row.disputedAtMs != null || row.disputed_at_ms != null ? num(row.disputedAtMs ?? row.disputed_at_ms) : undefined,
    disputeReason: str(row.disputeReason ?? row.dispute_reason) || undefined,
    paidAtMs: row.paidAtMs != null || row.paid_at_ms != null ? num(row.paidAtMs ?? row.paid_at_ms) : undefined,
    snapshotTimestamp: row.snapshotTimestamp != null || row.snapshot_timestamp != null ? num(row.snapshotTimestamp ?? row.snapshot_timestamp) : Date.now(),
  };
}

export function serializeDeliveryRow(o: Order): Record<string, unknown> {
  return {
    id: o.id,
    orderCode: o.orderCode,
    order_code: o.orderCode,
    stallId: o.stallId,
    stall_id: o.stallId,
    stallName: o.stallName,
    stall_name: o.stallName,
    vendorName: o.vendorName,
    vendor_name: o.vendorName,
    vendorPhone: o.vendorPhone,
    vendor_phone: o.vendorPhone,
    vendorOwnerId: o.vendorOwnerId,
    vendor_owner_id: o.vendorOwnerId,
    vendorState: o.vendorState || '',
    vendor_state: o.vendorState || '',
    vendorTown: o.vendorTown || '',
    vendor_town: o.vendorTown || '',
    stallItemId: o.stallItemId,
    stall_item_id: o.stallItemId,
    itemId: o.itemId,
    item_id: o.itemId,
    itemName: o.itemName,
    item_name: o.itemName,
    unit: o.unit,
    variantLabel: o.variantLabel || '',
    variant_label: o.variantLabel || '',
    quantity: o.quantity,
    unitPrice: o.unitPrice,
    unit_price: o.unitPrice,
    productPrice: o.productPrice,
    product_price: o.productPrice,
    deliveryType: o.deliveryType || 'pickup',
    delivery_type: o.deliveryType || 'pickup',
    deliveryFee: o.deliveryFee || 0,
    delivery_fee: o.deliveryFee || 0,
    safePayFee: o.safePayFee,
    safe_pay_fee: o.safePayFee,
    totalAmount: o.totalAmount,
    total_amount: o.totalAmount,
    paymentType: o.paymentType,
    payment_type: o.paymentType,
    buyerName: o.buyerName,
    buyer_name: o.buyerName,
    buyerPhone: o.buyerPhone,
    buyer_phone: o.buyerPhone,
    buyerState: o.buyerState || '',
    buyer_state: o.buyerState || '',
    buyerTown: o.buyerTown || '',
    buyer_town: o.buyerTown || '',
    buyerAddress: o.buyerAddress || '',
    buyer_address: o.buyerAddress || '',
    deliveryNote: o.deliveryNote,
    delivery_note: o.deliveryNote,
    buyerOwnerId: o.buyerOwnerId,
    buyer_owner_id: o.buyerOwnerId,
    status: o.status,
    priceStatus: o.priceStatus || 'pending',
    price_status: o.priceStatus || 'pending',
    deliveryOption: o.deliveryOption || '',
    delivery_option: o.deliveryOption || '',
    deliveryStatus: o.deliveryStatus || 'preparing',
    delivery_status: o.deliveryStatus || 'preparing',
    escrowStatus: o.escrowStatus || 'not_applicable',
    escrow_status: o.escrowStatus || 'not_applicable',
    snapshotTimestamp: o.snapshotTimestamp || Date.now(),
    snapshot_timestamp: o.snapshotTimestamp || Date.now(),
  };
}
