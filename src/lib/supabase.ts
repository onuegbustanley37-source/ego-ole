import { createClient, type SupabaseClient, type User as SupabaseUser } from '@supabase/supabase-js';
import type {
  Advert,
  AppInstallRecord,
  AppNotification,
  AppNotificationType,
  DeliveryCoverageLevel,
  Market,
  MarketDay,
  NotificationTargetAudience,
  NotificationTargetRole,
  Order,
  PaymentSettings,
  PlanPayment,
  PlanPaymentMethod,
  PlanPaymentStatus,
  ProductModerationSettings,
  SEState,
  Stall,
  StallItem,
  TransactionLedgerRecord,
  TransactionPaymentStatus,
  TransactionPayoutStatus,
  TransactionRefundStatus,
  VendorAccount,
  VendorKycStatus,
  VendorKycSubmission,
  VendorOnboardingRequest,
  VendorPlanId,
  VendorRequestStatus,
} from '../types/market';
import { DEFAULT_PRODUCT_MODERATION_SETTINGS } from '../types/market';
import { resolveMarketTown } from '../data/igboMarkets';
import {
  EGO_OLE_PLANS,
  normalizeVendorPlansArray,
  parseVendorPlansSnapshotJson,
  resolvePaymentSettings,
  type VendorPlanDefinition,
  type VendorPlansCatalogSnapshot,
} from './vendorPlans';
import { addDaysToYmd, getLocalYmdDate, parseTimestampMs } from './utils';
import { cleanAccountDigits, isMamaNkechiName, isOwnerSafePayAccount } from './bankUtils';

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
  global: {
    fetch: (input: RequestInfo | URL, init?: RequestInit) =>
      fetch(input, { ...init, cache: 'no-store' }),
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
  | 'profiles'
  | 'orders'
  | 'riders'
  | 'deliveries'
  | 'adverts'
  | 'admins'
  | 'app_settings'
  | 'site_settings'
  | 'push_subscriptions'
  | 'push_messages'
  | 'push_logs'
  | 'auto_push_settings'
  | 'analytics_events'
  | 'app_installs'
  | 'plan_payments'
  | 'vendor_requests'
  | 'vendor_kyc'
  | 'notifications'
  | 'notification_reads'
  | 'transactions'
  | 'payouts';

const tableColumnsCache = new Map<SupabaseTableName, Set<string>>();
const tableColumnTypesCache = new Map<SupabaseTableName, Map<string, string>>();
let openApiSchemaLoaded = false;
let openApiSchemaPromise: Promise<void> | null = null;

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
  const types = tableColumnTypesCache.get(table) || new Map<string, string>();
  for (const row of rows.slice(0, 10)) {
    if (row && typeof row === 'object') {
      for (const [key, val] of Object.entries(row)) {
        set.add(key);
        if (Array.isArray(val) && !types.has(key)) {
          types.set(key, 'array');
        } else if (typeof val === 'string' && !types.has(key)) {
          types.set(key, 'string');
        }
      }
    }
  }
  tableColumnsCache.set(table, set);
  tableColumnTypesCache.set(table, types);
}

const KNOWN_TABLES: SupabaseTableName[] = [
  'markets',
  'vendors',
  'stalls',
  'products',
  'profiles',
  'orders',
  'riders',
  'deliveries',
  'adverts',
  'admins',
  'app_settings',
  'site_settings',
  'push_subscriptions',
  'push_messages',
  'push_logs',
  'auto_push_settings',
  'analytics_events',
  'app_installs',
  'plan_payments',
  'vendor_requests',
  'vendor_kyc',
  'notifications',
  'notification_reads',
  'transactions',
  'payouts',
];

async function discoverColumnsFromOpenApi(): Promise<void> {
  if (openApiSchemaLoaded || !supabaseConfigured) return;
  if (openApiSchemaPromise) {
    await openApiSchemaPromise;
    return;
  }

  openApiSchemaPromise = (async () => {
    try {
      const res = await withTimeout(
        fetch(`${SUPABASE_URL}/rest/v1/`, {
          method: 'GET',
          headers: {
            apikey: SUPABASE_ANON_KEY,
            Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
            Accept: 'application/openapi+json',
          },
        }),
        8000,
        'OpenAPI schema lookup timed out.'
      );
      if (!res.ok) return;
      const spec = (await res.json()) as {
        definitions?: Record<
          string,
          { properties?: Record<string, { type?: string; format?: string }> }
        >;
        components?: {
          schemas?: Record<
            string,
            { properties?: Record<string, { type?: string; format?: string }> }
          >;
        };
      };
      const defs = spec.definitions || spec.components?.schemas || {};
      for (const table of KNOWN_TABLES) {
        const props = defs[table]?.properties;
        if (!props || typeof props !== 'object') continue;
        const cols = new Set<string>();
        const types = new Map<string, string>();
        for (const [colName, meta] of Object.entries(props)) {
          cols.add(colName);
          if (meta?.type) {
            types.set(colName, meta.type);
          } else if (meta?.format?.includes('[]')) {
            types.set(colName, 'array');
          }
        }
        if (cols.size > 0) {
          tableColumnsCache.set(table, cols);
          tableColumnTypesCache.set(table, types);
        }
      }
      openApiSchemaLoaded = true;
    } catch {
      // Non-fatal: falls back to SELECT * column cache + dynamic column stripping
    } finally {
      openApiSchemaPromise = null;
    }
  })();

  await openApiSchemaPromise;
}

const CORE_TABLE_COLUMNS: Record<SupabaseTableName, readonly string[]> = {
  markets: ['id', 'name', 'location', 'image_url', 'cover_image'],
  stalls: [
    'id',
    'owner_name',
    'owner_phone',
    'stall_name',
    'location',
    'market',
    'items',
    'description',
    'cover_image_url',
    'profile_image_url',
    'image_url',
    'status',
  ],
  products: ['id', 'stall_id', 'name', 'price', 'category', 'unit', 'image_url', 'description'],
  profiles: ['id', 'role', 'full_name', 'phone', 'whatsapp_number', 'stall_id'],
  vendors: ['id', 'phone', 'brand_name', 'stall_id', 'plan_id'],
  orders: [
    'id',
    'stall_id',
    'buyer_id',
    'buyer_phone',
    'vendor_phone',
    'total_amount',
    'status',
    'receipt_url',
    'receipt_image_url',
    'direct_pay_status',
    'price_status',
    'payload',
  ],
  riders: ['id', 'name', 'phone', 'market_id', 'state', 'status'],
  deliveries: [
    'id',
    'stall_id',
    'buyer_id',
    'buyer_phone',
    'vendor_phone',
    'total_amount',
    'status',
    'receipt_url',
    'receipt_image_url',
    'direct_pay_status',
    'price_status',
    'payload',
  ],
  adverts: [
    'id',
    'full_name',
    'name',
    'phone',
    'whatsapp',
    'location',
    'duration',
    'amount',
    'status',
    'image_url',
    'banner_url',
    'proof_url',
    'created_at',
    'title',
    'link',
    'payload',
  ],
  admins: ['id', 'full_name', 'phone', 'role', 'market'],
  app_settings: ['id', 'key', 'value', 'updated_at', 'payment_settings', 'payment_mode', 'checkout_payment_mode', 'show_vendor_account', 'show_vendor_account_to_buyer', 'payment_messages', 'payment_messages_enabled', 'show_digital_receipt', 'send_receipt_to_whatsapp', 'safe_pay_commission_percent', 'plan_lock_enabled', 'plan_lock'],
  site_settings: ['id', 'key', 'value', 'updated_at', 'payment_settings', 'payment_mode', 'checkout_payment_mode', 'show_vendor_account', 'show_vendor_account_to_buyer', 'payment_messages', 'payment_messages_enabled', 'show_digital_receipt', 'send_receipt_to_whatsapp', 'safe_pay_commission_percent', 'plan_lock_enabled', 'plan_lock'],
  push_subscriptions: [
    'id',
    'subscriber_id',
    'owner_id',
    'onesignal_id',
    'player_id',
    'subscription_id',
    'token',
    'provider',
    'role',
    'vendor_id',
    'state',
    'enabled',
    'subscription',
    'payload',
    'created_at',
    'updated_at',
  ],
  push_messages: [
    'id',
    'template_id',
    'number',
    'category',
    'category_label',
    'title',
    'message',
    'body',
    'audience',
    'default_audience',
    'trigger_type',
    'trigger_label',
    'schedule_description',
    'enabled',
    'image_url',
    'target_url',
    'payload',
    'created_at',
    'updated_at',
  ],
  push_logs: [
    'id',
    'message_id',
    'template_id',
    'title',
    'message',
    'body',
    'audience',
    'image_url',
    'target_url',
    'status',
    'scheduled_for',
    'sent_at',
    'delivered_count',
    'onesignal_sent',
    'web_push_sent',
    'open_rate',
    'trigger_key',
    'error',
    'payload',
    'created_at',
  ],
  auto_push_settings: [
    'id',
    'master_enabled',
    'new_vendor_enabled',
    'new_product_enabled',
    'price_drop_enabled',
    'new_stall_enabled',
    'vendor_promo_enabled',
    'new_service_enabled',
    'morning_enabled',
    'morning_time',
    'afternoon_enabled',
    'afternoon_time',
    'night_enabled',
    'night_time',
    'updated_at',
  ],
  analytics_events: [
    'id',
    'type',
    'event_type',
    'title',
    'device',
    'platform',
    'location',
    'source',
    'user_id',
    'target_name',
    'market_name',
    'market_day',
    'status',
    'user_agent',
    'payload',
    'timestamp',
    'created_at',
  ],
  app_installs: [
    'id',
    'type',
    'event_type',
    'device',
    'platform',
    'location',
    'source',
    'user_id',
    'user_agent',
    'date',
    'time',
    'timestamp',
    'payload',
    'created_at',
  ],
  plan_payments: [
    'id',
    'vendor_id',
    'vendor_name',
    'plan_id',
    'plan_name',
    'amount',
    'method',
    'sender_name',
    'reference',
    'paystack_reference',
    'proof_image',
    'status',
    'duration_hours',
    'product_limit',
    'reviewed_by',
    'owner_id',
    'payload',
    'created_at',
    'updated_at',
  ],
  vendor_requests: [
    'id',
    'name',
    'phone',
    'market_or_stall',
    'what_they_sell',
    'status',
    'vendor_id',
    'reviewed_by',
    'owner_id',
    'payload',
    'created_at',
    'updated_at',
  ],
  vendor_kyc: [
    'id',
    'vendor_id',
    'stall_id',
    'vendor_name',
    'stall_name',
    'phone',
    'nin_last4',
    'shop_photo_url',
    'phone_verified',
    'status',
    'submitted_at_ms',
    'reviewed_at_ms',
    'reviewed_by',
    'review_note',
    'payload',
    'created_at',
    'updated_at',
  ],
  notifications: [
    'id',
    'type',
    'title',
    'message',
    'whatsapp_message',
    'vendor_id',
    'vendor_name',
    'vendor_photo',
    'vendor_phone',
    'stall_id',
    'stall_slug',
    'stall_location',
    'market_id',
    'market_name',
    'market_day',
    'stall_item_id',
    'product_name',
    'product_photo',
    'old_price',
    'new_price',
    'target_audience',
    'target_role',
    'target_user_id',
    'target_phone',
    'related_id',
    'link_url',
    'is_read',
    'read_by_user_ids',
    'created_by',
    'send_app',
    'send_whatsapp',
    'app_sent_count',
    'whatsapp_sent_count',
    'grouped_update_count',
    'dedupe_key',
    'created_at_ms',
    'owner_id',
    'payload',
    'created_at',
  ],
  notification_reads: [
    'id',
    'notification_id',
    'user_key',
    'is_read',
    'read_at',
  ],
  transactions: [
    'id',
    'order_id',
    'paystack_reference',
    'customer',
    'vendor_id',
    'gross_amount',
    'delivery_fee',
    'commission_3_percent',
    'net_vendor_earning',
    'payment_status',
    'payout_status',
    'refund_status',
    'created_at',
    'updated_at',
    'payload',
  ],
  payouts: [
    'id',
    'transaction_id',
    'order_id',
    'paystack_reference',
    'vendor_id',
    'customer',
    'gross_amount',
    'delivery_fee',
    'commission_3_percent',
    'net_vendor_earning',
    'payout_status',
    'refund_status',
    'created_at',
    'updated_at',
    'payload',
  ],
};

export async function ensureTableColumnsLoaded(table: SupabaseTableName): Promise<Set<string> | null> {
  await discoverColumnsFromOpenApi();
  const existing = tableColumnsCache.get(table);
  if (existing && existing.size > 0) return existing;

  try {
    const { data } = await withTimeout(
      supabase.from(table).select('*').limit(1),
      8000,
      `Timed out inspecting ${table} columns.`
    );
    if (Array.isArray(data) && data.length > 0) {
      recordKnownColumns(table, data as Record<string, unknown>[]);
      return tableColumnsCache.get(table) || null;
    }
  } catch {
    // ignore
  }
  return tableColumnsCache.get(table) || null;
}

export const RECEIPTS_BUCKET = 'receipts';
export const STALL_IMAGES_BUCKET = 'stall-images';
export const MARKET_IMAGES_BUCKET = 'market-images';
export const PRODUCT_IMAGES_BUCKET = 'product-images';
export const PROFILE_IMAGES_BUCKET = 'profile-images';

export type SupabaseStorageBucketName =
  | typeof RECEIPTS_BUCKET
  | typeof STALL_IMAGES_BUCKET
  | typeof MARKET_IMAGES_BUCKET
  | typeof PRODUCT_IMAGES_BUCKET
  | typeof PROFILE_IMAGES_BUCKET;

const MARKET_DB_ID_BY_CANONICAL_ID = new Map<string, string>();

export function registerMarketDbRowId(canonicalId: string, dbRowId: string): void {
  if (canonicalId && dbRowId) {
    MARKET_DB_ID_BY_CANONICAL_ID.set(canonicalId, dbRowId);
  }
}

export function getMarketDbRowId(canonicalId: string): string | undefined {
  return MARKET_DB_ID_BY_CANONICAL_ID.get(canonicalId);
}

export async function withTimeout<T>(
  promiseOrThenable: PromiseLike<T>,
  timeoutMs: number,
  timeoutMessage: string
): Promise<T> {
  let timerId: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timerId = setTimeout(() => {
      reject(new Error(timeoutMessage));
    }, timeoutMs);
  });
  try {
    return await Promise.race([Promise.resolve(promiseOrThenable), timeoutPromise]);
  } finally {
    if (timerId !== undefined) clearTimeout(timerId);
  }
}

/**
 * Uploads a compressed JPEG Blob (<= 800KB) to the specified Supabase Storage bucket
 * (`stall-images`, `market-images`, or `product-images`) and returns its public URL.
 */
export async function uploadImageToSupabaseBucket(
  blob: Blob,
  bucket: SupabaseStorageBucketName,
  entityId: string,
  slot: string = 'cover'
): Promise<string> {
  if (!supabaseConfigured) {
    throw new Error('Supabase is not configured.');
  }

  const safeEntity = (entityId || 'item').replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeSlot = (slot || 'cover').replace(/[^a-zA-Z0-9_-]/g, '_');
  const uniqueSuffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const ext =
    blob.type === 'image/webp' ? 'webp' : blob.type === 'image/png' ? 'png' : 'jpg';
  const storagePath = `${safeEntity}/${safeSlot}-${uniqueSuffix}.${ext}`;

  const uploadRes = await withTimeout(
    supabase.storage.from(bucket).upload(storagePath, blob, {
      contentType: blob.type || 'image/jpeg',
      cacheControl: '31536000',
      upsert: false,
    }),
    25000,
    `Upload to Supabase Storage bucket "${bucket}" timed out after 25s.`
  );

  if (uploadRes.error) {
    const msg = uploadRes.error.message || 'Unknown Storage error';
    const lower = msg.toLowerCase();
    if (
      bucket !== STALL_IMAGES_BUCKET &&
      (lower.includes('bucket not found') || lower.includes('not found') || lower.includes('row-level security'))
    ) {
      return uploadImageToSupabaseBucket(blob, STALL_IMAGES_BUCKET, entityId, slot);
    }
    throw new Error(`Supabase Storage (${bucket}) error: ${msg}`);
  }

  const uploadedPath = uploadRes.data?.path || storagePath;
  const { data: pubData } = supabase.storage
    .from(bucket)
    .getPublicUrl(uploadedPath);

  const publicUrl = (pubData?.publicUrl || '').trim();
  if (!publicUrl || !/^https?:\/\//i.test(publicUrl)) {
    throw new Error(
      `Uploaded to "${bucket}", but Supabase did not return a public URL.`
    );
  }

  return publicUrl;
}

export async function uploadMarketImageToStorage(
  blob: Blob,
  marketId: string,
  slot: string = 'cover'
): Promise<string> {
  return uploadImageToSupabaseBucket(blob, MARKET_IMAGES_BUCKET, marketId, slot);
}

export async function uploadStallImageToStorage(
  blob: Blob,
  stallId: string,
  slot: string = 'cover'
): Promise<string> {
  return uploadImageToSupabaseBucket(blob, STALL_IMAGES_BUCKET, stallId, slot);
}

export async function uploadProductImageToStorage(
  blob: Blob,
  productOrStallId: string,
  slot: string = 'product'
): Promise<string> {
  return uploadImageToSupabaseBucket(blob, PRODUCT_IMAGES_BUCKET, productOrStallId, slot);
}

export async function uploadProfileImageToStorage(
  blob: Blob,
  entityId: string,
  slot: string = 'profile'
): Promise<string> {
  return uploadImageToSupabaseBucket(blob, PROFILE_IMAGES_BUCKET, entityId, slot);
}

export function dataUrlToBlob(dataUrl: string): Blob {
  const arr = dataUrl.split(',');
  const mimeMatch = arr[0].match(/:(.*?);/);
  const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
  const bstr = atob(arr[1] || '');
  let n = bstr.length;
  const u8arr = new Uint8Array(n);
  while (n--) {
    u8arr[n] = bstr.charCodeAt(n);
  }
  return new Blob([u8arr], { type: mime });
}

export async function uploadReceiptImageToStorage(
  fileOrBlob: Blob,
  orderCode: string
): Promise<string> {
  if (!supabaseConfigured) {
    throw new Error('[Storage Upload Error: (code: NOT_CONFIGURED) Supabase is not configured.]');
  }

  const safeOrderCode = (orderCode || 'ord').replace(/[^a-zA-Z0-9_-]/g, '_');
  const receiptExt =
    fileOrBlob.type === 'image/webp' ? 'webp' : fileOrBlob.type === 'image/png' ? 'png' : 'jpg';
  const fileName = `${safeOrderCode}-${Date.now()}.${receiptExt}`;
  const storagePath = `receipts/${fileName}`;

  const candidateBuckets: SupabaseStorageBucketName[] = [
    RECEIPTS_BUCKET,
    STALL_IMAGES_BUCKET,
    PRODUCT_IMAGES_BUCKET,
  ];

  let lastCode: string | number = 'STORAGE_UNKNOWN';
  let lastMessage = 'Unknown error during Supabase storage upload.';

  for (const bucket of candidateBuckets) {
    try {
      console.log(`[Receipt Storage] Attempting upload to bucket "${bucket}"...`);
      const uploadRes = await withTimeout(
        supabase.storage.from(bucket).upload(storagePath, fileOrBlob, {
          contentType: fileOrBlob.type || 'image/jpeg',
          cacheControl: '31536000',
          upsert: true,
        }),
        25000,
        `Upload to Supabase Storage bucket "${bucket}" timed out after 25s.`
      );

      if (!uploadRes.error) {
        const uploadedPath = uploadRes.data?.path || storagePath;
        const { data: pubData } = supabase.storage.from(bucket).getPublicUrl(uploadedPath);
        const publicUrl = (pubData?.publicUrl || '').trim();
        if (publicUrl && /^https?:\/\//i.test(publicUrl)) {
          console.log(`[Receipt Storage] Upload succeeded in bucket "${bucket}":`, publicUrl);
          return publicUrl;
        }
      } else {
        const errObj = uploadRes.error as { statusCode?: number | string; code?: string; message?: string };
        lastCode = errObj.statusCode || errObj.code || 'STORAGE_ERROR';
        lastMessage = errObj.message || 'Storage error';
        console.warn(`[Receipt Storage] Bucket "${bucket}" returned error:`, { code: lastCode, message: lastMessage });
      }
    } catch (err: unknown) {
      const e = err as { code?: string; message?: string };
      lastCode = e?.code || 'STORAGE_EXCEPTION';
      lastMessage = e?.message || String(err);
      console.warn(`[Receipt Storage] Bucket "${bucket}" threw:`, { code: lastCode, message: lastMessage });
    }
  }

  console.error('[Receipt Storage Upload Failed on all buckets]', { lastCode, lastMessage });
  throw new Error(`[Storage Upload Error: (code: ${lastCode}) ${lastMessage}]`);
}

export async function fetchTableRows(
  table: SupabaseTableName,
  options?: { limit?: number }
): Promise<{ rows: Record<string, unknown>[]; missingTable: boolean; error?: string }> {
  try {
    const rowLimit = Math.max(1, Math.min(1000, options?.limit ?? 1000));
    const { data, error } = await withTimeout(
      supabase.from(table).select('*').limit(rowLimit),
      15000,
      `Timed out loading ${table} from Supabase.`
    );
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
  const discovered = tableColumnsCache.get(table);
  const known =
    discovered && discovered.size > 0
      ? discovered
      : new Set<string>(CORE_TABLE_COLUMNS[table] || []);
  const colTypes = tableColumnTypesCache.get(table);
  if (known.size === 0) return { ...payload };
  const filtered: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(payload)) {
    if (known.has(k) && v !== undefined) {
      const colType = colTypes?.get(k);
      if (colType === 'string' && Array.isArray(v)) {
        filtered[k] = v.map((x) => String(x || '').trim()).filter(Boolean).join(', ');
      } else if (colType === 'array' && typeof v === 'string') {
        filtered[k] = v
          .split(',')
          .map((x) => x.trim())
          .filter(Boolean);
      } else {
        filtered[k] = v;
      }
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

  await ensureTableColumnsLoaded(table);
  let payloads = inputRows.map((r) => filterPayloadToKnownColumns(table, r));
  let triedUuidConversion = false;

  for (let attempt = 0; attempt < 120; attempt++) {
    // Drop rows that became empty after pruning
    const nonEmpty = payloads.filter((p) => Object.keys(p).length > 0);
    if (nonEmpty.length === 0) return [];

    const { data, error } = await withTimeout(
      supabase
        .from(table)
        .upsert(nonEmpty, { onConflict })
        .select(),
      18000,
      `Saving to Supabase "${table}" timed out after 18s. Please try again.`
    );

    if (!error) {
      const saved = Array.isArray(data) ? (data as Record<string, unknown>[]) : [];
      if (saved.length > 0) {
        recordKnownColumns(table, saved);
        return saved;
      }
      return nonEmpty;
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

    // Some tables don't have unique constraint on id or RLS blocks select(); try plain insert or update
    if (msg.toLowerCase().includes('no unique or exclusion constraint')) {
      const { data: insData, error: insErr } = await withTimeout(
        supabase.from(table).insert(nonEmpty).select(),
        18000,
        `Saving to Supabase "${table}" timed out after 18s.`
      );
      if (!insErr) {
        const saved = Array.isArray(insData) ? (insData as Record<string, unknown>[]) : nonEmpty;
        recordKnownColumns(table, saved);
        return saved;
      }
    }

    if (
      (msg.toLowerCase().includes('row-level security') || error.code === '42501') &&
      nonEmpty.length === 1 &&
      typeof nonEmpty[0].id === 'string'
    ) {
      const patch = { ...nonEmpty[0] };
      const targetId = String(patch.id);
      delete patch.id;
      if (Object.keys(patch).length > 0) {
        const { data: updData, error: updErr } = await withTimeout(
          supabase.from(table).update(patch).eq('id', targetId).select(),
          18000,
          `Updating Supabase "${table}" timed out after 18s.`
        );
        if (!updErr && Array.isArray(updData) && updData.length > 0) {
          recordKnownColumns(table, updData as Record<string, unknown>[]);
          return updData as Record<string, unknown>[];
        }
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
  await ensureTableColumnsLoaded(table);
  let payload = filterPayloadToKnownColumns(table, rawPatch);
  let targetId = id;
  let triedUuidConversion = false;

  for (let attempt = 0; attempt < 120; attempt++) {
    if (Object.keys(payload).length === 0) return null;
    const { data, error } = await withTimeout(
      supabase
        .from(table)
        .update(payload)
        .eq('id', targetId)
        .select()
        .maybeSingle(),
      18000,
      `Updating Supabase "${table}" timed out after 18s.`
    );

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
      const known = tableColumnsCache.get(table);
      if (known) known.delete(badCol);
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

export function formatSupabaseDeleteError(
  table: string,
  error: { message?: string; code?: string; details?: string; hint?: string } | null | undefined
): string {
  if (!error) return `Failed deleting from "${table}".`;
  const parts: string[] = [];
  if (error.message?.trim()) parts.push(error.message.trim());
  if (error.code?.trim()) parts.push(`[code: ${error.code.trim()}]`);
  if (error.details?.trim() && error.details.trim() !== error.message?.trim()) {
    parts.push(error.details.trim());
  }
  if (error.hint?.trim()) parts.push(`Hint: ${error.hint.trim()}`);
  return parts.length > 0 ? parts.join(' — ') : `Failed deleting from "${table}".`;
}

export async function deleteRowConfirmed(table: SupabaseTableName, id: string): Promise<void> {
  const cleanId = (id || '').trim();
  if (!cleanId) return;

  try {
    let targetId = cleanId;
    let res = await supabase.from(table).delete().eq('id', targetId).select('id');
    if (
      res.error &&
      (res.error.message?.includes('invalid input syntax for type uuid') || res.error.code === '22P02')
    ) {
      targetId = toDeterministicUuid(cleanId);
      res = await supabase.from(table).delete().eq('id', targetId).select('id');
    }
    if (res.error) {
      throw new Error(formatSupabaseDeleteError(table, res.error));
    }

    const deletedCount = Array.isArray(res.data) ? res.data.length : 0;
    if (deletedCount > 0) {
      return;
    }

    // Supabase returns { error: null, data: [] } when RLS silently blocks DELETE OR when row is absent.
    // Explicitly check if the row still exists so we never show fake success!
    const idsToCheck = [cleanId];
    const uuidId = toDeterministicUuid(cleanId);
    if (uuidId && uuidId !== cleanId) idsToCheck.push(uuidId);

    for (const checkId of idsToCheck) {
      const checkRes = await supabase.from(table).select('id').eq('id', checkId).maybeSingle();
      if (checkRes.error) {
        if (
          checkRes.error.message?.includes('invalid input syntax for type uuid') ||
          checkRes.error.code === '22P02'
        ) {
          continue;
        }
        throw new Error(formatSupabaseDeleteError(table, checkRes.error));
      }
      if (checkRes.data) {
        throw new Error(
          `Supabase blocked deleting row "${checkId}" from "${table}" (0 rows deleted — row still exists). Check RLS DELETE policy on "${table}" or run migrations/fix_vendor_delete_rls.sql in Supabase SQL Editor.`
        );
      }
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.toLowerCase().includes('failed to fetch')) {
      throw new Error(
        `Unable to delete from "${table}" (network error or Supabase unreachable).`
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
      const missingColOrTable =
        Boolean(parseUnknownColumnName(msg)) ||
        error.code === 'PGRST204' ||
        error.code === 'PGRST205' ||
        error.code === '42703' ||
        error.code === '42P01' ||
        lower.includes('could not find the') ||
        lower.includes('does not exist');
      if (!missingColOrTable) {
        throw new Error(formatSupabaseDeleteError(table, error));
      }
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.toLowerCase().includes('failed to fetch')) {
      throw new Error(
        `Unable to delete from "${table}" (network error or Supabase unreachable).`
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
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed) return fallback;
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) return parsed.map((x) => String(x || '').trim()).filter(Boolean);
      } catch {
        // ignore
      }
    }
    if (trimmed.includes(',')) {
      const parts = trimmed.split(',').map((x) => x.trim()).filter(Boolean);
      if (parts.length > 0) return parts;
    }
    return [trimmed];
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

  const resolvedImage =
    [row.image_url, row.imageUrl, row.coverImage, row.cover_image, row.image, row.picture]
      .map((v) => str(v).trim())
      .find(Boolean) || undefined;

  const parsedTown =
    str(row.town) ||
    resolveMarketTown({
      id: str(row.id),
      name: str(row.name ?? row.market_name),
      lga: str(row.lga),
      location: str(row.location ?? row.address),
      address: str(row.address ?? row.location),
    });

  const parsedAddress = str(row.address ?? row.location) || undefined;
  const latVal = typeof row.latitude === 'number' ? row.latitude : typeof row.lat === 'number' ? row.lat : undefined;
  const lngVal = typeof row.longitude === 'number' ? row.longitude : typeof row.lng === 'number' ? row.lng : undefined;

  return {
    id: str(row.id) || `mkt_${Date.now()}`,
    name: str(row.name ?? row.market_name) || 'Southeast Market',
    market_name: str(row.market_name ?? row.name) || undefined,
    town: parsedTown,
    city: (str(row.city) || undefined) as Market['city'],
    state: normalizeState(row.state),
    lga: str(row.lga) || 'Awka South',
    marketDay,
    market_day: marketDay,
    marketDays,
    market_days: marketDays,
    isDaily: bool(row.isDaily ?? row.is_daily, marketDays.length >= 4),
    is_daily: bool(row.is_daily ?? row.isDaily, marketDays.length >= 4),
    address: parsedAddress,
    location: str(row.location ?? row.address) || str(row.lga) || 'Southeast Nigeria',
    latitude: latVal,
    longitude: lngVal,
    image: resolvedImage,
    imageUrl: resolvedImage,
    coverImage: resolvedImage,
    gallery: strArray(row.gallery),
    status,
    ownerId: str(row.ownerId ?? row.owner_id) || undefined,
    updatedBy: str(row.updatedBy ?? row.updated_by) || undefined,
  };
}

export function serializeMarketRow(m: Market): Record<string, unknown> {
  const img = (m.image || m.imageUrl || m.coverImage || '').trim();
  const resolvedTown = m.town || resolveMarketTown(m);
  const base: Record<string, unknown> = {
    id: m.id,
    name: m.name || m.market_name || 'Southeast Market',
    market_name: m.market_name || m.name || 'Southeast Market',
    town: resolvedTown,
    location: m.location || m.address || m.lga || 'Southeast Nigeria',
    address: m.address || m.location || 'Southeast Nigeria',
    latitude: m.latitude,
    longitude: m.longitude,
    image_url: img,
    cover_image: img,
  };
  const known = tableColumnsCache.get('markets');
  if (!known || known.size === 0) {
    return base;
  }
  const extended: Record<string, unknown> = {
    ...base,
    town: resolvedTown,
    city: m.city,
    state: m.state,
    lga: m.lga,
    marketDay: m.marketDay,
    market_day: m.marketDay,
    marketDays: m.marketDays || [m.marketDay],
    market_days: m.marketDays || [m.marketDay],
    isDaily: Boolean(m.isDaily),
    is_daily: Boolean(m.isDaily),
    address: m.address || m.location,
    latitude: m.latitude,
    longitude: m.longitude,
    image: img,
    imageUrl: img,
    coverImage: img,
    gallery: m.gallery || [],
    status: m.status,
    ownerId: m.ownerId || 'admin',
    owner_id: m.ownerId || 'admin',
  };
  return filterPayloadToKnownColumns('markets', extended);
}

/**
 * Updates or inserts a market record in Supabase `markets` table (updating `image_url`, `image`, `imageUrl`, `coverImage` as supported)
 * and verifies that Supabase actually persisted the updated row before returning.
 */
export async function saveMarketRecordToSupabase(market: Market): Promise<Market> {
  await ensureTableColumnsLoaded('markets');
  const mappedDbId = getMarketDbRowId(market.id) || market.id;
  const serialized = serializeMarketRow({ ...market, id: mappedDbId });

  let payload: Record<string, unknown> = filterPayloadToKnownColumns('markets', serialized);
  if (Object.keys(payload).length === 0) {
    payload = { ...serialized };
  }

  const known = tableColumnsCache.get('markets');
  let targetId = String(payload.id || mappedDbId);
  let triedUuidConversion = false;
  let savedRow: Record<string, unknown> | null = null;

  for (let attempt = 0; attempt < 60; attempt++) {
    const cleanPayload: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(payload)) {
      if (v !== undefined) cleanPayload[k] = v;
    }

    const { data, error } = await withTimeout(
      supabase
        .from('markets')
        .upsert([cleanPayload], { onConflict: 'id' })
        .select(),
      18000,
      'Saving market to Supabase timed out after 18s. Please check your connection and try again.'
    );

    if (!error) {
      const rows = Array.isArray(data) ? (data as Record<string, unknown>[]) : [];
      if (rows.length > 0) {
        savedRow = rows[0];
        recordKnownColumns('markets', rows);
        break;
      }

      // If upsert returned 0 rows (e.g. RLS prevents insert or returning), try explicit update
      const updatePatch = { ...cleanPayload };
      delete updatePatch.id;
      const updRes = await withTimeout(
        supabase
          .from('markets')
          .update(updatePatch)
          .eq('id', targetId)
          .select(),
        15000,
        'Updating market row in Supabase timed out.'
      );
      if (!updRes.error && Array.isArray(updRes.data) && updRes.data.length > 0) {
        savedRow = updRes.data[0] as Record<string, unknown>;
        recordKnownColumns('markets', [savedRow]);
        break;
      }
      if (updRes.error) {
        throw new Error(updRes.error.message || 'Supabase rejected updating this market.');
      }

      // Verify by fresh SELECT
      const verifyRes = await withTimeout(
        supabase.from('markets').select('*').eq('id', targetId).maybeSingle(),
        12000,
        'Timed out verifying saved market in Supabase.'
      );
      if (verifyRes.error) {
        throw new Error(verifyRes.error.message || 'Could not verify saved market in Supabase.');
      }
      if (verifyRes.data && typeof verifyRes.data === 'object') {
        savedRow = verifyRes.data as Record<string, unknown>;
        recordKnownColumns('markets', [savedRow]);
        break;
      }

      throw new Error(
        'Supabase did not confirm saving this market (check your Supabase "markets" RLS policy or Admin login session).'
      );
    }

    const msg = error.message || '';
    const badCol = parseUnknownColumnName(msg);
    if (badCol) {
      const next = { ...payload };
      delete next[badCol];
      payload = next;
      if (known) known.delete(badCol);
      continue;
    }

    if ((msg.includes('invalid input syntax for type uuid') || error.code === '22P02') && !triedUuidConversion) {
      triedUuidConversion = true;
      targetId = toDeterministicUuid(mappedDbId);
      payload = convertRowIdsToUuid([payload])[0];
      continue;
    }

    // If upsert failed on RLS INSERT policy while row already exists, try UPDATE directly
    if (
      msg.toLowerCase().includes('row-level security') ||
      msg.toLowerCase().includes('no unique or exclusion constraint') ||
      error.code === '42501'
    ) {
      const updatePatch = { ...cleanPayload };
      delete updatePatch.id;
      const updRes = await withTimeout(
        supabase
          .from('markets')
          .update(updatePatch)
          .eq('id', targetId)
          .select(),
        15000,
        'Updating market in Supabase timed out.'
      );
      if (!updRes.error && Array.isArray(updRes.data) && updRes.data.length > 0) {
        savedRow = updRes.data[0] as Record<string, unknown>;
        recordKnownColumns('markets', [savedRow]);
        break;
      }
      if (updRes.error) {
        throw new Error(updRes.error.message || msg);
      }
    }

    throw new Error(msg || 'Failed saving market to Supabase.');
  }

  if (!savedRow) {
    throw new Error('Supabase did not return a confirmed market record.');
  }

  const normalized = normalizeMarketRow(savedRow);
  const expectedImage = (market.image || market.imageUrl || market.coverImage || '').trim();
  if (expectedImage && (normalized.image || '').trim() !== expectedImage) {
    throw new Error(
      'Supabase saved the row, but the "markets" table did not store image_url/image. Check that your Supabase markets table has an image_url or image column.'
    );
  }

  if (savedRow.id) {
    registerMarketDbRowId(market.id, String(savedRow.id));
  }

  return {
    ...normalized,
    id: market.id,
  };
}

export function normalizeVendorRow(row: Record<string, unknown>): VendorAccount {
  const rawRole = str(row.role, 'vendor').toLowerCase();
  const rawStatus = str(row.status, 'active').toLowerCase();
  const planCandidates = [
    row.plan_id,
    row.planId,
    row.current_plan,
    row.currentPlan,
    row.plan,
  ]
    .map((v) => str(v).trim().toLowerCase())
    .filter(Boolean);
  const rawPlan =
    planCandidates.find((p) => p !== 'free' && p !== 'none') ||
    planCandidates[0] ||
    'starter';
  const rawKyc = str(row.kycStatus ?? row.kyc_status, '').toLowerCase();
  const kycStatus: VendorAccount['kycStatus'] =
    rawKyc === 'verified' || rawKyc === 'pending' || rawKyc === 'rejected'
      ? rawKyc
      : bool(row.kycVerified ?? row.kyc_verified, false)
        ? 'verified'
        : undefined;
  const rawEmail = str(row.email).trim();
  const rawPhone = str(row.phone ?? row.phone_number ?? row.whatsapp) || '';
  const phoneDigits = rawPhone.replace(/\D/g, '');
  const isGloryTarget =
    phoneDigits === '08138611838' ||
    phoneDigits === '2348138611838' ||
    (phoneDigits.length >= 10 && phoneDigits.endsWith('8138611838'));
  const isPhoneOnly = (val: string) => {
    const d = val.replace(/\D/g, '');
    return d.length >= 7 && /^[+\d\s\-()]+$/.test(val);
  };
  const isBadName = (val: string) => {
    const clean = val.trim();
    if (!clean) return true;
    if (clean.includes('@')) return true;
    if (isPhoneOnly(clean)) return true;
    if (/^unnamed vendor/i.test(clean)) return true;
    if (rawEmail && clean.toLowerCase() === rawEmail.toLowerCase()) return true;
    return false;
  };
  const rawFullCandidate = str(row.fullName ?? row.full_name ?? row.displayName ?? row.display_name).trim();
  const rawBrandCandidate = str(row.brandName ?? row.brand_name ?? row.name).trim();
  const hadEmailAsName =
    (Boolean(rawFullCandidate) && rawFullCandidate.includes('@')) ||
    (Boolean(rawBrandCandidate) && rawBrandCandidate.includes('@'));
  const isMamaNkechiVendor =
    isMamaNkechiName(rawFullCandidate) || isMamaNkechiName(rawBrandCandidate);
  const resolvedFullName = !isBadName(rawFullCandidate)
    ? isMamaNkechiVendor && rawFullCandidate.toLowerCase().includes('mama nkechi')
      ? 'Nkechi Okafor'
      : rawFullCandidate
    : isGloryTarget
      ? 'Glory Nwugo'
      : isMamaNkechiVendor
        ? 'Nkechi Okafor'
        : undefined;
  const resolvedBrandName = !isBadName(rawBrandCandidate)
    ? isMamaNkechiVendor && rawBrandCandidate.toLowerCase() === 'mama nkechi'
      ? 'Mama Nkechi Grains & Oil'
      : rawBrandCandidate
    : isGloryTarget
      ? "Glory's Fresh Smoothies"
      : isMamaNkechiVendor
        ? 'Mama Nkechi Grains & Oil'
        : resolvedFullName || '';
  const safeDisplayFallback = resolvedFullName || resolvedBrandName || 'Market Vendor';
  const needsNameFix =
    !isGloryTarget &&
    !isMamaNkechiVendor &&
    (bool(row.needsNameFix ?? row.needs_name_fix, false) ||
      hadEmailAsName ||
      (!resolvedFullName && !resolvedBrandName));

  const isVendorAdminRole =
    rawRole === 'admin' || rawRole === 'super_admin' || rawRole === 'owner';
  const rawBankName = str(row.bankName ?? row.bank_name).trim();
  const rawAcctNum = cleanAccountDigits(str(row.accountNumber ?? row.account_number));
  const rawAcctName = str(row.accountName ?? row.account_name).trim();
  const hasWrongSafePayBank = !isVendorAdminRole && isOwnerSafePayAccount(rawAcctNum);

  return {
    id: str(row.id) || `vnd_${Date.now()}`,
    fullName: resolvedFullName,
    displayName: resolvedFullName || safeDisplayFallback,
    brandName: resolvedBrandName || safeDisplayFallback,
    email: rawEmail || undefined,
    needsNameFix: needsNameFix || undefined,
    phone: rawPhone,
    whatsapp: str(row.whatsapp ?? row.whatsapp_number ?? row.phone) || undefined,
    marketId: str(row.marketId ?? row.market_id) || undefined,
    marketName: str(row.market ?? row.marketName ?? row.market_name) || undefined,
    stallId: str(row.stallId ?? row.stall_id) || undefined,
    bankName: hasWrongSafePayBank ? undefined : rawBankName || undefined,
    accountNumber: hasWrongSafePayBank ? undefined : rawAcctNum || undefined,
    accountName: hasWrongSafePayBank ? undefined : rawAcctName || undefined,
    role: isVendorAdminRole ? 'admin' : 'vendor',
    status: rawStatus === 'suspended' ? 'suspended' : 'active',
    ownerId: str(row.ownerId ?? row.owner_id) || str(row.id),
    pinResetCount: num(row.pinResetCount ?? row.pin_reset_count, 0),
    currentPlan: rawPlan,
    plan: rawPlan,
    planExpiresAt:
      row.planExpiresAt != null || row.plan_expires_at != null
        ? parseTimestampMs(row.planExpiresAt ?? row.plan_expires_at) || undefined
        : undefined,
    productLimit: row.productLimit != null || row.product_limit != null ? num(row.productLimit ?? row.product_limit) : undefined,
    kycStatus,
    kycVerified: kycStatus === 'verified' || bool(row.kycVerified ?? row.kyc_verified, false),
    ninLast4: str(row.ninLast4 ?? row.nin_last4) || undefined,
    ninSubmittedAtMs: row.ninSubmittedAtMs != null || row.nin_submitted_at_ms != null ? num(row.ninSubmittedAtMs ?? row.nin_submitted_at_ms) : undefined,
    shopPhotoUrl: str(row.shopPhotoUrl ?? row.shop_photo_url) || undefined,
    phoneVerified: row.phoneVerified != null || row.phone_verified != null ? bool(row.phoneVerified ?? row.phone_verified, false) : undefined,
    trustScore: row.trustScore != null || row.trust_score != null ? num(row.trustScore ?? row.trust_score) : undefined,
    salesCount: row.salesCount != null || row.sales_count != null ? num(row.salesCount ?? row.sales_count) : undefined,
    rating: row.rating != null ? num(row.rating) : undefined,
  };
}

export function serializeVendorRow(
  v: VendorAccount & { pinSalt?: string; pinHash?: string; email?: string; addedBy?: string; stallId?: string }
): Record<string, unknown> {
  const currentPlanClean = (v.currentPlan || '').trim().toLowerCase();
  const planClean = (v.plan || '').trim().toLowerCase();
  const planVal =
    (currentPlanClean && currentPlanClean !== 'free' && currentPlanClean !== 'none'
      ? currentPlanClean
      : planClean && planClean !== 'free' && planClean !== 'none'
        ? planClean
        : currentPlanClean || planClean || 'starter');
  const base: Record<string, unknown> = {
    id: v.id,
    phone: v.phone,
    brand_name: v.brandName,
    ...(v.stallId ? { stall_id: v.stallId } : {}),
    plan_id: planVal,
  };
  const known = tableColumnsCache.get('vendors');
  if (!known || known.size === 0) {
    return base;
  }
  const extended: Record<string, unknown> = {
    ...base,
    brandName: v.brandName,
    name: v.brandName,
    ...(v.fullName ? { fullName: v.fullName, full_name: v.fullName } : {}),
    ...(v.displayName || v.fullName ? { displayName: v.displayName || v.fullName, display_name: v.displayName || v.fullName } : {}),
    ...(v.needsNameFix !== undefined ? { needsNameFix: Boolean(v.needsNameFix), needs_name_fix: Boolean(v.needsNameFix) } : {}),
    ...(v.whatsapp ? { whatsapp: v.whatsapp, whatsapp_number: v.whatsapp } : {}),
    ...(v.marketId ? { marketId: v.marketId, market_id: v.marketId } : {}),
    ...(v.marketName ? { market: v.marketName, marketName: v.marketName, market_name: v.marketName } : {}),
    role: v.role,
    status: v.status,
    ownerId: v.ownerId || v.id,
    owner_id: v.ownerId || v.id,
    plan: planVal,
    planId: planVal,
    currentPlan: planVal,
    current_plan: planVal,
    pinResetCount: v.pinResetCount ?? 0,
    pin_reset_count: v.pinResetCount ?? 0,
    ...(v.planExpiresAt ? { planExpiresAt: v.planExpiresAt, plan_expires_at: v.planExpiresAt } : {}),
    ...(v.productLimit !== undefined && v.productLimit !== null
      ? { productLimit: v.productLimit, product_limit: v.productLimit }
      : {}),
    ...(v.pinSalt ? { pinSalt: v.pinSalt, pin_salt: v.pinSalt } : {}),
    ...(v.pinHash ? { pinHash: v.pinHash, pin_hash: v.pinHash } : {}),
    ...(v.email ? { email: v.email } : {}),
    ...(v.addedBy ? { addedBy: v.addedBy, added_by: v.addedBy } : {}),
    ...(v.kycStatus ? { kycStatus: v.kycStatus, kyc_status: v.kycStatus } : {}),
    ...(v.kycVerified !== undefined ? { kycVerified: Boolean(v.kycVerified), kyc_verified: Boolean(v.kycVerified) } : {}),
    ...(v.ninLast4 ? { ninLast4: v.ninLast4, nin_last4: v.ninLast4 } : {}),
    ...(v.shopPhotoUrl ? { shopPhotoUrl: v.shopPhotoUrl, shop_photo_url: v.shopPhotoUrl } : {}),
    ...(v.phoneVerified !== undefined ? { phoneVerified: Boolean(v.phoneVerified), phone_verified: Boolean(v.phoneVerified) } : {}),
    ...(v.bankName !== undefined ? { bankName: v.bankName, bank_name: v.bankName } : {}),
    ...(v.accountNumber !== undefined ? { accountNumber: v.accountNumber, account_number: v.accountNumber } : {}),
    ...(v.accountName !== undefined ? { accountName: v.accountName, account_name: v.accountName } : {}),
  };
  return filterPayloadToKnownColumns('vendors', extended);
}

export async function ensureVendorExistsInSupabase(
  candidateVendorId: string,
  fallbackVendor?: (VendorAccount & { pinSalt?: string; pinHash?: string }) | null
): Promise<string | null> {
  const cleanId = (candidateVendorId || '').trim();
  if (!cleanId) return null;

  await ensureTableColumnsLoaded('vendors');

  // 1. Check exact ID match in Supabase vendors table
  try {
    const exactRes = await withTimeout(
      supabase.from('vendors').select('id').eq('id', cleanId).maybeSingle(),
      8000,
      'Timed out checking vendor in Supabase.'
    );
    if (!exactRes.error && exactRes.data && typeof exactRes.data === 'object' && 'id' in exactRes.data) {
      return String((exactRes.data as { id: unknown }).id);
    }
  } catch {
    // ignore and try UUID / phone fallback
  }

  // 2. Check deterministic UUID version in Supabase vendors table
  if (!isUuidString(cleanId)) {
    try {
      const uuidCandidate = toDeterministicUuid(cleanId);
      const uuidRes = await withTimeout(
        supabase.from('vendors').select('id').eq('id', uuidCandidate).maybeSingle(),
        8000,
        'Timed out checking vendor UUID in Supabase.'
      );
      if (!uuidRes.error && uuidRes.data && typeof uuidRes.data === 'object' && 'id' in uuidRes.data) {
        return String((uuidRes.data as { id: unknown }).id);
      }
    } catch {
      // ignore
    }
  }

  // 3. Check by phone in Supabase vendors table if fallbackVendor has a phone
  const cleanPhone = (fallbackVendor?.phone || '').trim();
  if (cleanPhone) {
    try {
      const phoneRes = await withTimeout(
        supabase.from('vendors').select('id').eq('phone', cleanPhone).maybeSingle(),
        8000,
        'Timed out checking vendor phone in Supabase.'
      );
      if (!phoneRes.error && phoneRes.data && typeof phoneRes.data === 'object' && 'id' in phoneRes.data) {
        return String((phoneRes.data as { id: unknown }).id);
      }
    } catch {
      // ignore
    }
  }

  // 4. Upsert the non-admin vendor record into Supabase vendors table if provided
  if (fallbackVendor && fallbackVendor.role !== 'admin') {
    const saved = await upsertResilient(
      'vendors',
      serializeVendorRow({ ...fallbackVendor, id: cleanId })
    );
    if (saved.length > 0 && saved[0]?.id) {
      return String(saved[0].id);
    }
  }

  return null;
}

export async function ensureStallExistsInSupabase(
  stall: Stall,
  fallbackVendor?: (VendorAccount & { pinSalt?: string; pinHash?: string }) | null
): Promise<string> {
  const cleanId = (stall.id || '').trim();
  if (!cleanId) {
    throw new Error('Cannot save product without a valid stall ID.');
  }

  await ensureTableColumnsLoaded('stalls');

  // 1. Check exact stall ID in Supabase stalls table
  try {
    const exactRes = await withTimeout(
      supabase.from('stalls').select('id').eq('id', cleanId).maybeSingle(),
      8000,
      'Timed out checking stall in Supabase.'
    );
    if (!exactRes.error && exactRes.data && typeof exactRes.data === 'object' && 'id' in exactRes.data) {
      return String((exactRes.data as { id: unknown }).id);
    }
  } catch {
    // ignore and try UUID / upsert fallback
  }

  // 2. Check deterministic UUID version in Supabase stalls table
  if (!isUuidString(cleanId)) {
    try {
      const uuidCandidate = toDeterministicUuid(cleanId);
      const uuidRes = await withTimeout(
        supabase.from('stalls').select('id').eq('id', uuidCandidate).maybeSingle(),
        8000,
        'Timed out checking stall UUID in Supabase.'
      );
      if (!uuidRes.error && uuidRes.data && typeof uuidRes.data === 'object' && 'id' in uuidRes.data) {
        return String((uuidRes.data as { id: unknown }).id);
      }
    } catch {
      // ignore
    }
  }

  // 3. Ensure vendor exists first if stalls table has vendor_id FK
  const rawVendorId = (stall.vendorId || stall.ownerId || '').trim();
  let confirmedVendorId: string | null = null;
  if (rawVendorId && !rawVendorId.startsWith('adm_')) {
    const safeVendorObj: VendorAccount =
      fallbackVendor && fallbackVendor.role !== 'admin'
        ? fallbackVendor
        : {
            id: rawVendorId,
            fullName: stall.vendorName || stall.stallName || 'Market Vendor',
            displayName: stall.stallName || stall.vendorName || 'Market Stall',
            brandName: stall.brandName || stall.stallName || stall.vendorName || 'Market Stall',
            phone: stall.phone || '',
            role: 'vendor',
            status: 'active',
            ownerId: stall.ownerId || rawVendorId,
          };
    try {
      confirmedVendorId = await ensureVendorExistsInSupabase(rawVendorId, safeVendorObj);
    } catch {
      confirmedVendorId = null;
    }
  }

  // 4. Create the stall record in Supabase stalls table before writing products
  const stallToSave: Stall = {
    ...stall,
    vendorId: confirmedVendorId || stall.vendorId || rawVendorId || undefined,
    updatedAtMs: stall.updatedAtMs || Date.now(),
  };
  const savedRows = await upsertResilient('stalls', serializeStallRow(stallToSave));
  if (savedRows.length > 0 && savedRows[0]?.id) {
    return String(savedRows[0].id);
  }
  return cleanId;
}

const LOCAL_STALL_COVERAGE_META_KEY = 'ego_ole_stall_coverage_meta_v1';

export interface LocalStallCoverageMeta {
  state?: SEState;
  lga?: string;
  town?: string;
  stallNumber?: string;
  openingHours?: string;
  description?: string;
  image?: string;
  profileImage?: string;
  targetAudienceArea?: DeliveryCoverageLevel;
  offersDelivery?: boolean;
  deliveryFee?: number | null;
  deliveryAreas?: string;
  estimatedDeliveryTime?: string;
  deliveryInMarketEnabled?: boolean;
  deliveryInMarketFee?: number | null;
  deliveryInTownEnabled?: boolean;
  deliveryInTownFee?: number | null;
  deliveryInLgaEnabled?: boolean;
  deliveryInLgaFee?: number | null;
  deliveryInStateEnabled?: boolean;
  deliveryInStateFee?: number | null;
  deliveryOtherSEEnabled?: boolean;
  deliveryOtherSEFee?: number | null;
  updatedAtMs?: number;
}

function optionalFeeOrNull(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const parsed = Number(val);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return Math.round(parsed);
}

function readLocalStallCoverageMeta(): Record<string, LocalStallCoverageMeta> {
  if (typeof window === 'undefined' || !window.localStorage) return {};
  try {
    const raw = window.localStorage.getItem(LOCAL_STALL_COVERAGE_META_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, LocalStallCoverageMeta>) : {};
  } catch {
    return {};
  }
}

export function writeLocalStallCoverageMeta(stall: Stall): void {
  if (typeof window === 'undefined' || !window.localStorage || !stall?.id) return;
  try {
    const current = readLocalStallCoverageMeta();
    current[stall.id] = {
      state: stall.state,
      lga: stall.lga,
      town: stall.town,
      stallNumber: stall.stallNumber,
      openingHours: stall.openingHours,
      description: stall.description,
      image: stall.image,
      profileImage: stall.profileImage,
      targetAudienceArea: stall.targetAudienceArea,
      offersDelivery: stall.offersDelivery,
      deliveryFee: optionalFeeOrNull(stall.deliveryFee),
      deliveryAreas: stall.deliveryAreas,
      estimatedDeliveryTime: stall.estimatedDeliveryTime,
      deliveryInMarketEnabled: Boolean(stall.deliveryInMarketEnabled),
      deliveryInMarketFee: optionalFeeOrNull(stall.deliveryInMarketFee),
      deliveryInTownEnabled: Boolean(stall.deliveryInTownEnabled),
      deliveryInTownFee: optionalFeeOrNull(stall.deliveryInTownFee),
      deliveryInLgaEnabled: Boolean(stall.deliveryInLgaEnabled),
      deliveryInLgaFee: optionalFeeOrNull(stall.deliveryInLgaFee),
      deliveryInStateEnabled: Boolean(stall.deliveryInStateEnabled),
      deliveryInStateFee: optionalFeeOrNull(stall.deliveryInStateFee),
      deliveryOtherSEEnabled: Boolean(stall.deliveryOtherSEEnabled),
      deliveryOtherSEFee: optionalFeeOrNull(stall.deliveryOtherSEFee),
      updatedAtMs: stall.updatedAtMs || Date.now(),
    };
    window.localStorage.setItem(LOCAL_STALL_COVERAGE_META_KEY, JSON.stringify(current));
  } catch {
    // ignore storage quota errors
  }
}

export function normalizeStallRow(row: Record<string, unknown>): Stall {
  const rawStatus = str(row.status, 'active').toLowerCase();
  const hasExplicitIsActive = row.isActive != null || row.is_active != null;
  const explicitIsActive = hasExplicitIsActive
    ? bool(row.isActive ?? row.is_active, false)
    : rawStatus === 'active';
  const status: Stall['status'] =
    rawStatus === 'pending' || rawStatus === 'archived'
      ? rawStatus
      : rawStatus === 'suspended' || (hasExplicitIsActive && !explicitIsActive)
        ? 'suspended'
        : 'active';
  const isActive = status === 'active' && explicitIsActive;

  const explicitApprovalRaw = str(row.approvalStatus ?? row.approval_status, '').trim().toLowerCase();
  const approvalStatus: Stall['approvalStatus'] = explicitApprovalRaw
    ? explicitApprovalRaw === 'approved' || explicitApprovalRaw === 'rejected'
      ? explicitApprovalRaw
      : 'pending'
    : status === 'active' && isActive
      ? 'approved'
      : 'pending';

  const rawStallPhone = str(row.owner_phone ?? row.phone ?? row.whatsapp) || '';
  const stallPhoneDigits = rawStallPhone.replace(/\D/g, '');
  const isGloryStall =
    str(row.id) === 'stall_glory_smoothies_awka' ||
    stallPhoneDigits === '08138611838' ||
    stallPhoneDigits === '2348138611838' ||
    (stallPhoneDigits.length >= 10 && stallPhoneDigits.endsWith('8138611838'));

  const rawResolvedCover =
    [row.cover_image_url, row.image_url, row.cover_image, row.coverImage, row.image]
      .map((v) => str(v).trim())
      .find(Boolean) || '';
  const resolvedCover = rawResolvedCover.includes('1796057906091') ? '' : rawResolvedCover;

  const rawResolvedProfile =
    [row.profile_image_url, row.profile_image, row.profileImage]
      .map((v) => str(v).trim())
      .find(Boolean) || '';
  const resolvedProfile = rawResolvedProfile.includes('1796057906091') ? '' : rawResolvedProfile;

  const resolvedLocation = str(
    row.customLocation ?? row.custom_location ?? row.location ?? row.townOrMarket ?? row.town_or_market ?? row.areaName ?? row.area_name
  );
  const rawStallLocType = str(row.stallLocationType ?? row.stall_location_type).toLowerCase();
  const rawLocType = str(row.locationType ?? row.location_type).toLowerCase();
  const rawMarketId = str(row.marketId ?? row.market_id);
  const rawMarketName = str(row.market ?? row.marketName ?? row.market_name);
  const detectedOnline =
    rawStallLocType === 'online' ||
    rawLocType === 'online_only' ||
    rawMarketId === 'mkt_online_only' ||
    rawMarketName.toLowerCase().includes('online stall') ||
    rawMarketName.toLowerCase().includes('online only');
  const stallLocationType: Stall['stallLocationType'] = detectedOnline
    ? 'online'
    : rawStallLocType === 'other'
      ? 'other'
      : 'physical';
  const effectiveLocationType: Stall['locationType'] = detectedOnline
    ? 'online_only'
    : (rawLocType as Stall['locationType']) || (bool(row.isHomeBased ?? row.is_home_based, false) ? 'home_shop' : 'in_market');
  const resolvedMarketName = detectedOnline
    ? resolvedLocation || 'Online Stall - Delivery / Events'
    : rawMarketName || resolvedLocation || 'Southeast Market';
  const isBadStallPerson = (val: string) => {
    const clean = val.trim();
    if (!clean) return true;
    if (clean.includes('@')) return true;
    if (/^unnamed vendor/i.test(clean)) return true;
    const d = clean.replace(/\D/g, '');
    if (d.length >= 7 && /^[+\d\s\-()]+$/.test(clean)) return true;
    return false;
  };
  const rawOwnerName = str(row.owner_name ?? row.vendorName ?? row.vendor_name).trim();
  const rawStallNameCandidate = str(row.stall_name ?? row.stallName ?? row.name).trim();
  const isMamaNkechiStall =
    isMamaNkechiName(rawOwnerName) || isMamaNkechiName(rawStallNameCandidate);
  const safeStallName = !isBadStallPerson(rawStallNameCandidate)
    ? isMamaNkechiStall && rawStallNameCandidate.toLowerCase() === 'mama nkechi'
      ? 'Mama Nkechi Grains & Oil'
      : rawStallNameCandidate
    : isGloryStall
      ? "Glory's Fresh Smoothies"
      : isMamaNkechiStall
        ? 'Mama Nkechi Grains & Oil'
        : '';
  const safeOwnerName = !isBadStallPerson(rawOwnerName)
    ? isMamaNkechiStall && rawOwnerName.toLowerCase().includes('mama nkechi')
      ? 'Nkechi Okafor'
      : rawOwnerName
    : isGloryStall
      ? 'Glory Nwugo'
      : isMamaNkechiStall
        ? 'Nkechi Okafor'
        : safeStallName || 'Market Vendor';
  const resolvedStallName = safeStallName || safeOwnerName || 'Market Stall';
  const hasDistinctBrand =
    Boolean(safeStallName) &&
    safeStallName.toLowerCase() !== safeOwnerName.toLowerCase();

  const rawStallBankName = str(row.bankName ?? row.bank_name).trim();
  const rawStallAcctNum = cleanAccountDigits(str(row.accountNumber ?? row.account_number));
  const rawStallAcctName = str(row.accountName ?? row.account_name).trim();
  const stallHasWrongSafePayBank = isOwnerSafePayAccount(rawStallAcctNum);

  const rawKyc = str(row.kycStatus ?? row.kyc_status, '').toLowerCase();
  const kycStatus: Stall['kycStatus'] =
    rawKyc === 'verified' || rawKyc === 'pending' || rawKyc === 'rejected'
      ? rawKyc
      : bool(row.kycVerified ?? row.kyc_verified, false)
        ? 'verified'
        : undefined;

  const stallIdStr = str(row.id) || `stall_${Date.now()}`;
  const localCov = readLocalStallCoverageMeta()[stallIdStr];
  const hasCoverColInRow =
    row.cover_image_url !== undefined ||
    row.image_url !== undefined ||
    row.cover_image !== undefined ||
    row.coverImage !== undefined ||
    row.image !== undefined;
  const hasProfileColInRow =
    row.profile_image_url !== undefined ||
    row.profile_image !== undefined ||
    row.profileImage !== undefined;
  const sanitizedLocalCover =
    !hasCoverColInRow && localCov?.image !== undefined
      ? localCov.image.includes('1796057906091')
        ? ''
        : localCov.image
      : undefined;
  const sanitizedLocalProfile =
    !hasProfileColInRow && localCov?.profileImage !== undefined
      ? localCov.profileImage.includes('1796057906091')
        ? ''
        : localCov.profileImage
      : undefined;
  const finalCoverImage =
    resolvedCover || (sanitizedLocalCover !== undefined ? sanitizedLocalCover : '');
  const finalProfileImage =
    resolvedProfile || (sanitizedLocalProfile !== undefined ? sanitizedLocalProfile : '');
  const rawTown = str(row.town) || localCov?.town || undefined;
  const rawTargetAudience = (str(row.targetAudienceArea ?? row.target_audience_area) ||
    localCov?.targetAudienceArea ||
    undefined) as DeliveryCoverageLevel | undefined;
  const deliveryInMarketEnabled =
    row.deliveryInMarketEnabled != null || row.delivery_in_market_enabled != null
      ? bool(row.deliveryInMarketEnabled ?? row.delivery_in_market_enabled, false)
      : Boolean(localCov?.deliveryInMarketEnabled);
  const deliveryInMarketFee =
    row.deliveryInMarketFee !== undefined || row.delivery_in_market_fee !== undefined
      ? optionalFeeOrNull(row.deliveryInMarketFee ?? row.delivery_in_market_fee)
      : optionalFeeOrNull(localCov?.deliveryInMarketFee);
  const deliveryInLgaEnabled =
    row.deliveryInLgaEnabled != null || row.delivery_in_lga_enabled != null
      ? bool(row.deliveryInLgaEnabled ?? row.delivery_in_lga_enabled, false)
      : Boolean(localCov?.deliveryInLgaEnabled);
  const deliveryInLgaFee =
    row.deliveryInLgaFee !== undefined || row.delivery_in_lga_fee !== undefined
      ? optionalFeeOrNull(row.deliveryInLgaFee ?? row.delivery_in_lga_fee)
      : optionalFeeOrNull(localCov?.deliveryInLgaFee);
  const deliveryInTownEnabled =
    row.deliveryInTownEnabled != null || row.delivery_in_town_enabled != null
      ? bool(row.deliveryInTownEnabled ?? row.delivery_in_town_enabled, false)
      : Boolean(localCov?.deliveryInTownEnabled);
  const deliveryInTownFee =
    row.deliveryInTownFee !== undefined || row.delivery_in_town_fee !== undefined
      ? optionalFeeOrNull(row.deliveryInTownFee ?? row.delivery_in_town_fee)
      : optionalFeeOrNull(localCov?.deliveryInTownFee);
  const deliveryInStateEnabled =
    row.deliveryInStateEnabled != null || row.delivery_in_state_enabled != null
      ? bool(row.deliveryInStateEnabled ?? row.delivery_in_state_enabled, false)
      : Boolean(localCov?.deliveryInStateEnabled);
  const deliveryInStateFee =
    row.deliveryInStateFee !== undefined || row.delivery_in_state_fee !== undefined
      ? optionalFeeOrNull(row.deliveryInStateFee ?? row.delivery_in_state_fee)
      : optionalFeeOrNull(localCov?.deliveryInStateFee);
  const deliveryOtherSEEnabled =
    row.deliveryOtherSEEnabled != null || row.delivery_other_se_enabled != null
      ? bool(row.deliveryOtherSEEnabled ?? row.delivery_other_se_enabled, false)
      : Boolean(localCov?.deliveryOtherSEEnabled);
  const deliveryOtherSEFee =
    row.deliveryOtherSEFee !== undefined || row.delivery_other_se_fee !== undefined
      ? optionalFeeOrNull(row.deliveryOtherSEFee ?? row.delivery_other_se_fee)
      : optionalFeeOrNull(localCov?.deliveryOtherSEFee);
  const normalizedOffersDelivery =
    row.offersDelivery != null || row.offers_delivery != null
      ? bool(row.offersDelivery ?? row.offers_delivery, false)
      : typeof localCov?.offersDelivery === 'boolean'
        ? localCov.offersDelivery
        : deliveryInMarketEnabled ||
          deliveryInTownEnabled ||
          deliveryInLgaEnabled ||
          deliveryInStateEnabled ||
          deliveryOtherSEEnabled;

  return {
    id: stallIdStr,
    slug: str(row.slug) || undefined,
    vendorId: str(row.vendorId ?? row.vendor_id) || undefined,
    vendorName: safeOwnerName,
    stallName: resolvedStallName,
    brandName: hasDistinctBrand ? safeStallName : undefined,
    phone: rawStallPhone,
    bankName: stallHasWrongSafePayBank ? undefined : rawStallBankName || undefined,
    accountNumber: stallHasWrongSafePayBank ? undefined : rawStallAcctNum || undefined,
    accountName: stallHasWrongSafePayBank ? undefined : rawStallAcctName || undefined,
    marketId: detectedOnline ? '' : rawMarketId,
    marketName: resolvedMarketName,
    state: normalizeState(localCov?.state || row.state),
    lga: str(row.lga) || localCov?.lga || (detectedOnline ? '' : 'Awka South'),
    town: rawTown,
    marketDay: normalizeMarketDay(row.marketDay ?? row.market_day),
    image: finalCoverImage,
    profileImage: finalProfileImage,
    stallNumber: str(row.stallNumber ?? row.stall_number) || localCov?.stallNumber || undefined,
    areaName: str(row.areaName ?? row.area_name ?? row.custom_location ?? row.location) || undefined,
    landmark: str(row.landmark) || undefined,
    latitude: row.latitude != null ? num(row.latitude) : undefined,
    longitude: row.longitude != null ? num(row.longitude) : undefined,
    showExactLocation: bool(row.showExactLocation ?? row.show_exact_location, false),
    isHomeBased: bool(row.isHomeBased ?? row.is_home_based, false) || effectiveLocationType === 'home_shop',
    locationType: effectiveLocationType,
    stallLocationType,
    shopType: str(row.shopType ?? row.shop_type) || undefined,
    customLocation: str(row.customLocation ?? row.custom_location) || (detectedOnline || stallLocationType === 'other' ? resolvedLocation : undefined),
    openingHours: str(row.openingHours ?? row.opening_hours) || localCov?.openingHours || undefined,
    description: row.description !== undefined ? str(row.description) : localCov?.description || '',
    categories: strArray(row.items ?? row.categories, []),
    approvalStatus,
    pictureHidden: bool(row.pictureHidden ?? row.picture_hidden, false),
    townOrMarket: resolvedLocation || rawTown || undefined,
    targetAudienceArea: rawTargetAudience,
    pickupAvailable: bool(row.pickupAvailable ?? row.pickup_available, true),
    pickupLocation: str(row.pickupLocation ?? row.pickup_location) || undefined,
    offersDelivery: normalizedOffersDelivery,
    deliveryFee:
      row.deliveryFee !== undefined || row.delivery_fee !== undefined
        ? optionalFeeOrNull(row.deliveryFee ?? row.delivery_fee)
        : localCov?.deliveryFee !== undefined
          ? optionalFeeOrNull(localCov.deliveryFee)
          : deliveryInTownFee,
    deliveryAreas:
      str(row.deliveryAreas ?? row.delivery_areas) ||
      localCov?.deliveryAreas ||
      (/Areas:\s*([^·]+)/i.exec(str(row.deliveryNote ?? row.delivery_note))?.[1]?.trim() || undefined),
    estimatedDeliveryTime:
      str(row.estimatedDeliveryTime ?? row.estimated_delivery_time) ||
      localCov?.estimatedDeliveryTime ||
      (/Est\. delivery:\s*([^·]+)/i.exec(str(row.deliveryNote ?? row.delivery_note))?.[1]?.trim() || undefined),
    deliveryInMarketEnabled,
    deliveryInMarketFee,
    deliveryInTownEnabled,
    deliveryInTownFee,
    deliveryInLgaEnabled,
    deliveryInLgaFee,
    deliveryInStateEnabled,
    deliveryInStateFee,
    deliveryOtherSEEnabled,
    deliveryOtherSEFee,
    deliveryNote: str(row.deliveryNote ?? row.delivery_note) || undefined,
    status,
    isActive,
    ownerId: str(row.ownerId ?? row.owner_id ?? row.vendorId ?? row.vendor_id) || 'seed_vendor',
    updatedAtMs: parseTimestampMs(
      row.updatedAtMs ?? row.updated_at_ms ?? row.updated_at ?? row.updatedAt ?? row.created_at
    ),
    kycStatus,
    kycVerified: kycStatus === 'verified' || bool(row.kycVerified ?? row.kyc_verified, false),
    ninLast4: str(row.ninLast4 ?? row.nin_last4) || undefined,
    shopPhotoUrl: str(row.shopPhotoUrl ?? row.shop_photo_url) || undefined,
    phoneVerified: row.phoneVerified != null || row.phone_verified != null ? bool(row.phoneVerified ?? row.phone_verified, false) : undefined,
    trustScore: row.trustScore != null || row.trust_score != null ? num(row.trustScore ?? row.trust_score) : undefined,
    salesCount: row.salesCount != null || row.sales_count != null ? num(row.salesCount ?? row.sales_count) : undefined,
    rating: row.rating != null ? num(row.rating) : undefined,
    plan: str(row.plan ?? row.plan_id ?? row.planId) || undefined,
    planId: str(row.planId ?? row.plan_id ?? row.plan) || undefined,
    planName: str(row.planName ?? row.plan_name) || undefined,
    planStartedAt:
      row.planStartedAt != null || row.plan_started_at != null
        ? parseTimestampMs(row.planStartedAt ?? row.plan_started_at) || undefined
        : undefined,
    planExpiresAt:
      row.planExpiresAt != null || row.plan_expires_at != null
        ? parseTimestampMs(row.planExpiresAt ?? row.plan_expires_at) || undefined
        : undefined,
    rejectionReason: str(row.rejectionReason ?? row.rejection_reason) || undefined,
  };
}

export function serializeStallRow(s: Stall): Record<string, unknown> {
  const coverUrl = (s.image || '').trim();
  const profileUrl = (s.profileImage || '').trim();
  const itemsList = Array.isArray(s.categories)
    ? s.categories.map((c) => String(c).trim()).filter(Boolean)
    : [];

  const isOnline = s.stallLocationType === 'online' || s.locationType === 'online_only';
  const isOther = s.stallLocationType === 'other';
  const effectiveLocationText = (
    s.customLocation ||
    s.townOrMarket ||
    s.areaName ||
    s.marketName ||
    (isOnline ? 'Delivery / Events' : '')
  ).trim();
  const marketLabel = isOnline
    ? effectiveLocationText || 'Online Stall - Delivery / Events'
    : isOther
      ? effectiveLocationText || s.marketName
      : s.marketName;

  const effectiveApproval =
    s.approvalStatus || (s.status === 'active' ? 'approved' : 'pending');
  const effectiveIsActive =
    typeof s.isActive === 'boolean'
      ? s.isActive
      : s.status === 'active' && effectiveApproval === 'approved';
  const effectiveStatus: Stall['status'] =
    s.status === 'archived'
      ? 'archived'
      : effectiveApproval !== 'approved' && s.status === 'pending'
        ? 'pending'
        : effectiveIsActive
          ? 'active'
          : 'suspended';

  const base: Record<string, unknown> = {
    id: s.id,
    ...(s.vendorId ? { vendor_id: s.vendorId } : {}),
    owner_name: s.vendorName,
    owner_phone: s.phone,
    stall_name: s.stallName,
    location: effectiveLocationText,
    market: marketLabel,
    items: itemsList.join(', '),
    description: s.description || '',
    cover_image_url: coverUrl,
    profile_image_url: profileUrl,
    image_url: coverUrl,
    status: effectiveStatus,
    approval_status: effectiveApproval,
    is_active: effectiveIsActive,
  };

  const known = tableColumnsCache.get('stalls');
  if (!known || known.size === 0) {
    return base;
  }

  const extended: Record<string, unknown> = {
    ...base,
    slug: s.slug || s.id,
    vendorId: s.vendorId || s.ownerId,
    vendor_id: s.vendorId || s.ownerId,
    vendorName: s.vendorName,
    vendor_name: s.vendorName,
    stallName: s.stallName,
    name: s.stallName,
    phone: s.phone,
    marketId: isOnline || isOther ? null : s.marketId || null,
    market_id: isOnline || isOther ? null : s.marketId || null,
    marketName: marketLabel,
    market_name: marketLabel,
    state: s.state,
    lga: s.lga,
    ...(s.town ? { town: s.town } : {}),
    marketDay: s.marketDay,
    market_day: s.marketDay,
    image: coverUrl,
    cover_image: coverUrl,
    coverImage: coverUrl,
    profileImage: profileUrl,
    profile_image: profileUrl,
    areaName: s.customLocation || s.areaName || '',
    area_name: s.customLocation || s.areaName || '',
    landmark: s.landmark || '',
    showExactLocation: Boolean(s.showExactLocation),
    show_exact_location: Boolean(s.showExactLocation),
    isHomeBased: Boolean(s.isHomeBased),
    is_home_based: Boolean(s.isHomeBased),
    locationType: isOnline ? 'online_only' : s.locationType || 'in_market',
    location_type: isOnline ? 'online_only' : s.locationType || 'in_market',
    stallLocationType: isOnline ? 'online' : isOther ? 'other' : s.stallLocationType || 'physical',
    stall_location_type: isOnline ? 'online' : isOther ? 'other' : s.stallLocationType || 'physical',
    ...(s.shopType ? { shopType: s.shopType, shop_type: s.shopType } : {}),
    ...(s.stallNumber ? { stallNumber: s.stallNumber, stall_number: s.stallNumber } : {}),
    ...(s.customLocation ? { customLocation: s.customLocation, custom_location: s.customLocation } : {}),
    ...(s.openingHours !== undefined ? { openingHours: s.openingHours, opening_hours: s.openingHours } : {}),
    categories: itemsList,
    approvalStatus: effectiveApproval,
    approval_status: effectiveApproval,
    isActive: effectiveIsActive,
    is_active: effectiveIsActive,
    pictureHidden: Boolean(s.pictureHidden),
    picture_hidden: Boolean(s.pictureHidden),
    townOrMarket: s.townOrMarket || s.town || s.marketName,
    town_or_market: s.townOrMarket || s.town || s.marketName,
    ...(s.targetAudienceArea ? { targetAudienceArea: s.targetAudienceArea, target_audience_area: s.targetAudienceArea } : {}),
    pickupAvailable: s.pickupAvailable !== false,
    pickup_available: s.pickupAvailable !== false,
    pickupLocation: s.pickupLocation || '',
    pickup_location: s.pickupLocation || '',
    offersDelivery: Boolean(s.offersDelivery),
    offers_delivery: Boolean(s.offersDelivery),
    deliveryFee:
      s.deliveryFee !== undefined
        ? optionalFeeOrNull(s.deliveryFee)
        : optionalFeeOrNull(s.deliveryInTownFee),
    delivery_fee:
      s.deliveryFee !== undefined
        ? optionalFeeOrNull(s.deliveryFee)
        : optionalFeeOrNull(s.deliveryInTownFee),
    ...(s.deliveryAreas ? { deliveryAreas: s.deliveryAreas, delivery_areas: s.deliveryAreas } : {}),
    ...(s.estimatedDeliveryTime ? { estimatedDeliveryTime: s.estimatedDeliveryTime, estimated_delivery_time: s.estimatedDeliveryTime } : {}),
    deliveryInMarketEnabled: Boolean(s.deliveryInMarketEnabled),
    delivery_in_market_enabled: Boolean(s.deliveryInMarketEnabled),
    deliveryInMarketFee: optionalFeeOrNull(s.deliveryInMarketFee),
    delivery_in_market_fee: optionalFeeOrNull(s.deliveryInMarketFee),
    deliveryInTownEnabled: Boolean(s.deliveryInTownEnabled),
    delivery_in_town_enabled: Boolean(s.deliveryInTownEnabled),
    deliveryInTownFee:
      s.deliveryInTownFee !== undefined
        ? optionalFeeOrNull(s.deliveryInTownFee)
        : optionalFeeOrNull(s.deliveryFee),
    delivery_in_town_fee:
      s.deliveryInTownFee !== undefined
        ? optionalFeeOrNull(s.deliveryInTownFee)
        : optionalFeeOrNull(s.deliveryFee),
    deliveryInLgaEnabled: Boolean(s.deliveryInLgaEnabled),
    delivery_in_lga_enabled: Boolean(s.deliveryInLgaEnabled),
    deliveryInLgaFee: optionalFeeOrNull(s.deliveryInLgaFee),
    delivery_in_lga_fee: optionalFeeOrNull(s.deliveryInLgaFee),
    deliveryInStateEnabled: Boolean(s.deliveryInStateEnabled),
    delivery_in_state_enabled: Boolean(s.deliveryInStateEnabled),
    deliveryInStateFee: optionalFeeOrNull(s.deliveryInStateFee),
    delivery_in_state_fee: optionalFeeOrNull(s.deliveryInStateFee),
    deliveryOtherSEEnabled: Boolean(s.deliveryOtherSEEnabled),
    delivery_other_se_enabled: Boolean(s.deliveryOtherSEEnabled),
    deliveryOtherSEFee: optionalFeeOrNull(s.deliveryOtherSEFee),
    delivery_other_se_fee: optionalFeeOrNull(s.deliveryOtherSEFee),
    deliveryNote: s.deliveryNote || '',
    delivery_note: s.deliveryNote || '',
    ownerId: s.ownerId,
    owner_id: s.ownerId,
    updatedAtMs: s.updatedAtMs || Date.now(),
    updated_at_ms: s.updatedAtMs || Date.now(),
    updated_at: new Date(s.updatedAtMs || Date.now()).toISOString(),
    ...(s.kycStatus ? { kycStatus: s.kycStatus, kyc_status: s.kycStatus } : {}),
    ...(s.kycVerified !== undefined ? { kycVerified: Boolean(s.kycVerified), kyc_verified: Boolean(s.kycVerified) } : {}),
    ...(s.ninLast4 ? { ninLast4: s.ninLast4, nin_last4: s.ninLast4 } : {}),
    ...(s.shopPhotoUrl ? { shopPhotoUrl: s.shopPhotoUrl, shop_photo_url: s.shopPhotoUrl } : {}),
    ...(s.phoneVerified !== undefined ? { phoneVerified: Boolean(s.phoneVerified), phone_verified: Boolean(s.phoneVerified) } : {}),
    ...(s.bankName !== undefined ? { bankName: s.bankName, bank_name: s.bankName } : {}),
    ...(s.accountNumber !== undefined ? { accountNumber: s.accountNumber, account_number: s.accountNumber } : {}),
    ...(s.accountName !== undefined ? { accountName: s.accountName, account_name: s.accountName } : {}),
    ...((s.planId || s.plan)
      ? {
          plan: s.planId || s.plan,
          planId: s.planId || s.plan,
          plan_id: s.planId || s.plan,
        }
      : {}),
    ...(s.planName ? { planName: s.planName, plan_name: s.planName } : {}),
    ...(s.planStartedAt ? { planStartedAt: s.planStartedAt, plan_started_at: s.planStartedAt } : {}),
    ...(s.planExpiresAt ? { planExpiresAt: s.planExpiresAt, plan_expires_at: s.planExpiresAt } : {}),
    ...(s.rejectionReason !== undefined
      ? { rejectionReason: s.rejectionReason, rejection_reason: s.rejectionReason }
      : {}),
  };
  return filterPayloadToKnownColumns('stalls', extended);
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

  const rawProdId = str(row.id);
  const rawStallId = str(row.stall_id ?? row.stallId);
  const rawOwnerId = str(row.owner_id ?? row.ownerId);
  const isGloryProduct =
    rawProdId.startsWith('si_glory_') ||
    rawStallId === 'stall_glory_smoothies_awka' ||
    rawOwnerId === 'seed_vendor_glory';

  const rawResolvedPhoto =
    [row.image_url, row.photo, row.image]
      .map((v) => str(v).trim())
      .find(Boolean) || '';
  const resolvedPhoto = rawResolvedPhoto.includes('1796057906091') ? '' : rawResolvedPhoto;
  const rawProdApproval = str(row.approvalStatus ?? row.approval_status, 'approved').toLowerCase();
  const approvalStatus: StallItem['approvalStatus'] =
    rawProdApproval === 'pending' || rawProdApproval === 'rejected' ? rawProdApproval : 'approved';
  const createdAtMs = parseTimestampMs(row.createdAtMs ?? row.created_at_ms ?? row.created_at ?? row.createdAt);

  return {
    id: str(row.id) || `prod_${Date.now()}`,
    stallId: str(row.stall_id ?? row.stallId) || '',
    itemId: str(row.itemId ?? row.item_id) || `item_${str(row.id) || Date.now()}`,
    itemName: str(row.name ?? row.itemName ?? row.item_name ?? row.title) || 'Market Product',
    category: str(row.category ?? row.product_category) || 'Foodstuff',
    unit: str(row.unit ?? row.product_unit) || 'unit',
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
    photo: resolvedPhoto,
    extraPhotos: strArray(row.extraPhotos ?? row.extra_photos).filter((p) => !p.includes('1796057906091')),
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
    createdAtMs: createdAtMs || undefined,
    approvalStatus,
    editCountToday: row.editCountToday != null || row.edit_count_today != null ? num(row.editCountToday ?? row.edit_count_today, 0) : undefined,
    editCountDate: str(row.editCountDate ?? row.edit_count_date) || undefined,
    updatedAtMs: parseTimestampMs(
      row.updatedAtMs ?? row.updated_at_ms ?? row.updated_at ?? row.updatedAt ?? row.created_at ?? row.createdAt
    ),
  };
}

export function serializeProductRow(p: StallItem): Record<string, unknown> {
  const photoUrl = (p.photo || '').trim();
  const base: Record<string, unknown> = {
    id: p.id,
    stall_id: p.stallId,
    name: p.itemName,
    price: p.price,
    category: p.category,
    unit: p.unit,
    image_url: photoUrl,
    description: p.description || '',
  };
  const extended: Record<string, unknown> = {
    ...base,
    stallId: p.stallId,
    itemId: p.itemId,
    item_id: p.itemId,
    itemName: p.itemName,
    item_name: p.itemName,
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
    photo: photoUrl,
    image: photoUrl,
    extraPhotos: p.extraPhotos || [],
    extra_photos: p.extraPhotos || [],
    tags: p.tags || [],
    hiddenByAdmin: Boolean(p.hiddenByAdmin),
    hidden_by_admin: Boolean(p.hiddenByAdmin),
    aiRedesigned: Boolean(p.aiRedesigned),
    ai_redesigned: Boolean(p.aiRedesigned),
    ...(p.approvalStatus ? { approvalStatus: p.approvalStatus, approval_status: p.approvalStatus } : {}),
    ...(p.createdAtMs ? { createdAtMs: p.createdAtMs, created_at_ms: p.createdAtMs } : {}),
    ...(p.editCountToday !== undefined ? { editCountToday: p.editCountToday, edit_count_today: p.editCountToday } : {}),
    ...(p.editCountDate ? { editCountDate: p.editCountDate, edit_count_date: p.editCountDate } : {}),
    marketId: p.marketId || null,
    market_id: p.marketId || null,
    marketName: p.marketName,
    market_name: p.marketName,
    state: p.state,
    availableDays: p.availableDays,
    available_days: p.availableDays,
    status: p.status,
    ownerId: p.ownerId,
    owner_id: p.ownerId,
    updatedAtMs: p.updatedAtMs || Date.now(),
    updated_at_ms: p.updatedAtMs || Date.now(),
    updated_at: new Date(p.updatedAtMs || Date.now()).toISOString(),
  };
  const known = tableColumnsCache.get('products');
  if (!known || known.size === 0) {
    return extended;
  }
  return filterPayloadToKnownColumns('products', extended);
}

export const CORRUPT_EMPTY_ADVERT_ID = 'b738107b-d4ff-43c9-a7f4-1db9fb131fe7';

export function isValidAdvertRow(rawRow: Record<string, unknown>): boolean {
  if (!rawRow || typeof rawRow !== 'object') return false;
  const rowId = str(rawRow.id).trim().toLowerCase();
  if (rowId === CORRUPT_EMPTY_ADVERT_ID) return false;
  const embedded =
    rawRow.payload && typeof rawRow.payload === 'object' && !Array.isArray(rawRow.payload)
      ? (rawRow.payload as Record<string, unknown>)
      : {};
  const row: Record<string, unknown> = { ...embedded, ...rawRow };
  const hasName = Boolean(
    str(row.full_name ?? row.name ?? row.businessName ?? row.business_name ?? row.advertiserName ?? row.advertiser_name ?? row.title).trim()
  );
  const hasPhone = Boolean(str(row.phone ?? row.contactPhone ?? row.contact_phone ?? row.whatsapp).trim());
  const hasImage = Boolean(str(row.image_url ?? row.banner_url ?? row.imageUrl ?? row.image ?? row.photo).trim());
  return hasName || hasPhone || hasImage;
}

export function normalizeAdvertRow(rawRow: Record<string, unknown>): Advert {
  const embedded =
    rawRow.payload && typeof rawRow.payload === 'object' && !Array.isArray(rawRow.payload)
      ? (rawRow.payload as Record<string, unknown>)
      : {};
  const row: Record<string, unknown> = { ...embedded, ...rawRow };
  const rawStatus = str(row.status, 'pending').toLowerCase().trim();
  const status: Advert['status'] =
    rawStatus === 'approved' ||
    rawStatus === 'active' ||
    rawStatus === 'paused' ||
    rawStatus === 'rejected' ||
    rawStatus === 'pending'
      ? rawStatus
      : 'pending';
  const rawPosition = str(row.position, 'hero_background').toLowerCase();
  const position: Advert['position'] =
    rawPosition === 'featured_carousel' || rawPosition === 'sponsored_grid'
      ? rawPosition
      : 'hero_background';
  const rawDuration = str(row.duration ?? row.sponsorDuration ?? row.sponsor_duration).trim();
  let parsedMonthsFromDuration: number | undefined;
  if (rawDuration) {
    const moMatch = /(\d+)\s*mo/i.exec(rawDuration);
    const dayMatch = /(\d+)\s*day/i.exec(rawDuration);
    if (moMatch) {
      parsedMonthsFromDuration = Math.max(1, Number(moMatch[1]));
    } else if (dayMatch) {
      parsedMonthsFromDuration = Math.max(1, Math.round(Number(dayMatch[1]) / 30));
    }
  }
  const planMonthsVal =
    row.planMonths != null || row.plan_months != null
      ? num(row.planMonths ?? row.plan_months, 1)
      : parsedMonthsFromDuration ?? 1;
  const resolvedMonthlyPrice =
    row.monthlyPrice != null || row.monthly_price != null
      ? num(row.monthlyPrice ?? row.monthly_price, 5000)
      : 5000;
  const fallbackTotal = resolvedMonthlyPrice * Math.max(1, planMonthsVal);

  const resolvedFullName = str(row.full_name ?? row.applicantName ?? row.applicant_name ?? row.fullName).trim();
  const resolvedBusinessName = str(row.name ?? row.businessName ?? row.business_name ?? row.title).trim();
  const resolvedAdvertiserName =
    str(row.advertiserName ?? row.advertiser_name).trim() ||
    resolvedBusinessName ||
    resolvedFullName ||
    'Sponsored Business';

  const submittedAtMs =
    row.submittedAtMs != null || row.submitted_at_ms != null
      ? num(row.submittedAtMs ?? row.submitted_at_ms, 0) || undefined
      : parseTimestampMs(row.created_at);

  const defaultStart = submittedAtMs
    ? getLocalYmdDate(new Date(submittedAtMs))
    : getLocalYmdDate();
  const startDate = str(row.startDate ?? row.start_date).trim() || defaultStart;
  const endDate =
    str(row.endDate ?? row.end_date).trim() ||
    addDaysToYmd(startDate, Math.max(1, planMonthsVal) * 30);

  const rawAmount = row.amount ?? row.amountPaid ?? row.amount_paid;
  const resolvedAmount =
    rawAmount != null && rawAmount !== ''
      ? num(rawAmount, fallbackTotal)
      : fallbackTotal;

  return {
    id: str(row.id) || `ad_${Date.now()}`,
    advertiserName: resolvedAdvertiserName,
    applicantName: resolvedFullName || undefined,
    businessName: resolvedBusinessName || undefined,
    sponsorLocation:
      str(row.location ?? row.sponsorLocation ?? row.sponsor_location).trim() ||
      'Awka, Anambra State',
    sponsorDuration: rawDuration || `${planMonthsVal} Mo`,
    description: str(row.description ?? row.advert_description).trim() || undefined,
    contactPhone: str(row.phone ?? row.contactPhone ?? row.contact_phone).trim() || undefined,
    planMonths: planMonthsVal,
    imageUrl: str(
      row.image_url ?? row.banner_url ?? row.imageUrl ?? row.bannerUrl ?? row.image ?? row.photo
    ).trim(),
    proofOfPaymentUrl:
      str(
        row.proof_url ??
          row.proofOfPaymentUrl ??
          row.proof_of_payment_url ??
          row.paymentProofUrl ??
          row.payment_proof_url ??
          row.proofImage ??
          row.proof_image
      ).trim() || undefined,
    linkOrWhatsapp:
      str(row.whatsapp ?? row.linkOrWhatsapp ?? row.link_or_whatsapp ?? row.link ?? row.phone).trim(),
    position,
    startDate,
    endDate,
    status,
    monthlyPrice: resolvedMonthlyPrice,
    amountPaid: resolvedAmount,
    ownerId: str(row.ownerId ?? row.owner_id) || 'admin',
    submittedAtMs,
    updatedAtMs:
      row.updatedAtMs != null || row.updated_at_ms != null
        ? num(row.updatedAtMs ?? row.updated_at_ms, 0) || undefined
        : parseTimestampMs(row.updated_at) || submittedAtMs,
    reviewedBy: str(row.reviewedBy ?? row.reviewed_by).trim() || undefined,
    reviewedAtMs:
      row.reviewedAtMs != null || row.reviewed_at_ms != null
        ? num(row.reviewedAtMs ?? row.reviewed_at_ms, 0) || undefined
        : undefined,
    rejectionReason:
      str(row.rejectionReason ?? row.rejection_reason ?? row.rejectReason).trim() || undefined,
  };
}

export function serializeAdvertRow(ad: Advert): Record<string, unknown> {
  const cleanSponsorName = (ad.applicantName || ad.advertiserName || ad.businessName || '').trim();
  const cleanBusinessName = (ad.businessName || ad.advertiserName || cleanSponsorName).trim();
  const cleanPhone = (ad.contactPhone || '').trim();
  const cleanWhatsapp = (ad.linkOrWhatsapp || cleanPhone).trim();
  const cleanLocation = (ad.sponsorLocation || 'Awka, Anambra State').trim();
  const cleanDuration = (ad.sponsorDuration || `${ad.planMonths || 1} Mo`).trim();
  const cleanAmount = Number.isFinite(Number(ad.amountPaid))
    ? Math.round(Number(ad.amountPaid))
    : Math.round(Number(ad.monthlyPrice ?? 5000));
  const cleanImageUrl = (ad.imageUrl || '').trim();
  const cleanProofUrl = (ad.proofOfPaymentUrl || '').trim();
  const cleanStatus = ad.status || 'pending';
  const createdAtIso = new Date(ad.submittedAtMs || Date.now()).toISOString();

  const payload = {
    advertiserName: cleanSponsorName || cleanBusinessName,
    applicantName: cleanSponsorName,
    businessName: cleanBusinessName,
    sponsorLocation: cleanLocation,
    sponsorDuration: cleanDuration,
    description: ad.description || '',
    contactPhone: cleanPhone,
    planMonths: ad.planMonths ?? 1,
    proofOfPaymentUrl: cleanProofUrl,
    position: ad.position || 'hero_background',
    startDate: ad.startDate,
    endDate: ad.endDate,
    monthlyPrice: ad.monthlyPrice ?? 5000,
    amountPaid: cleanAmount,
    submittedAtMs: ad.submittedAtMs || Date.now(),
    updatedAtMs: ad.updatedAtMs || Date.now(),
    reviewedBy: ad.reviewedBy,
    reviewedAtMs: ad.reviewedAtMs,
    rejectionReason: ad.rejectionReason || '',
  };
  return {
    id: isUuidString(ad.id) ? ad.id : toDeterministicUuid(ad.id),
    full_name: cleanSponsorName || cleanBusinessName,
    name: cleanBusinessName || cleanSponsorName,
    phone: cleanPhone,
    whatsapp: cleanWhatsapp,
    location: cleanLocation,
    duration: cleanDuration,
    amount: cleanAmount,
    status: cleanStatus,
    image_url: cleanImageUrl,
    banner_url: cleanImageUrl,
    proof_url: cleanProofUrl || null,
    created_at: createdAtIso,
    advertiserName: cleanSponsorName || cleanBusinessName,
    advertiser_name: cleanSponsorName || cleanBusinessName,
    applicantName: cleanSponsorName,
    applicant_name: cleanSponsorName,
    businessName: cleanBusinessName,
    business_name: cleanBusinessName,
    sponsorLocation: cleanLocation,
    sponsor_location: cleanLocation,
    sponsorDuration: cleanDuration,
    sponsor_duration: cleanDuration,
    description: ad.description || '',
    contactPhone: cleanPhone,
    contact_phone: cleanPhone,
    planMonths: ad.planMonths ?? 1,
    plan_months: ad.planMonths ?? 1,
    title: cleanBusinessName || cleanSponsorName,
    imageUrl: cleanImageUrl,
    image_url_fallback: cleanImageUrl,
    proofOfPaymentUrl: cleanProofUrl,
    proof_of_payment_url: cleanProofUrl,
    paymentProofUrl: cleanProofUrl,
    payment_proof_url: cleanProofUrl,
    linkOrWhatsapp: cleanWhatsapp,
    link_or_whatsapp: cleanWhatsapp,
    link: cleanWhatsapp,
    position: ad.position || 'hero_background',
    startDate: ad.startDate,
    start_date: ad.startDate,
    endDate: ad.endDate,
    end_date: ad.endDate,
    monthlyPrice: ad.monthlyPrice ?? 5000,
    monthly_price: ad.monthlyPrice ?? 5000,
    amountPaid: cleanAmount,
    amount_paid: cleanAmount,
    ownerId: ad.ownerId || 'admin',
    owner_id: ad.ownerId || 'admin',
    submittedAtMs: ad.submittedAtMs || Date.now(),
    submitted_at_ms: ad.submittedAtMs || Date.now(),
    updatedAtMs: ad.updatedAtMs || Date.now(),
    updated_at_ms: ad.updatedAtMs || Date.now(),
    reviewedBy: ad.reviewedBy,
    reviewed_by: ad.reviewedBy,
    reviewedAtMs: ad.reviewedAtMs,
    reviewed_at_ms: ad.reviewedAtMs,
    rejectionReason: ad.rejectionReason || '',
    rejection_reason: ad.rejectionReason || '',
    payload,
  };
}

export function isSupabaseNetworkError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err || '')).toLowerCase();
  return (
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('network request failed') ||
    msg.includes('load failed') ||
    msg.includes('err_name_not_resolved') ||
    msg.includes('timed out') ||
    msg.includes('econnrefused') ||
    msg.includes('enotfound') ||
    msg.includes('fetch failed')
  );
}

export function normalizeDeliveryRow(rawRow: Record<string, unknown>): Order {
  const embedded =
    rawRow.payload && typeof rawRow.payload === 'object' && !Array.isArray(rawRow.payload)
      ? (rawRow.payload as Record<string, unknown>)
      : {};
  const row: Record<string, unknown> = { ...embedded, ...rawRow };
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
    productImageUrl: str(row.productImageUrl ?? row.product_image_url) || undefined,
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
    paymentMethod: (str(row.paymentMethod ?? row.payment_method) || undefined) as Order['paymentMethod'],
    escrowBankName: str(row.escrowBankName ?? row.escrow_bank_name) || undefined,
    buyerName: str(row.buyerName ?? row.buyer_name),
    buyerPhone: str(row.buyerPhone ?? row.buyer_phone),
    buyerAccountPhone: str(row.buyerAccountPhone ?? row.buyer_account_phone) || undefined,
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
    receiptImageUrl: str(row.receiptImageUrl ?? row.receipt_image_url ?? row.receipt_url) || undefined,
    receiptImageHash: str(row.receiptImageHash ?? row.receipt_image_hash) || undefined,
    tellerSuspect: Boolean(row.tellerSuspect ?? row.teller_suspect),
    tellerFlagReasons: Array.isArray(row.tellerFlagReasons ?? row.teller_flag_reasons)
      ? ((row.tellerFlagReasons ?? row.teller_flag_reasons) as unknown[])
          .map((x: unknown) => String(x))
          .filter(Boolean)
      : undefined,
    tellerOcrData:
      (row.tellerOcrData ?? row.teller_ocr_data) &&
      typeof (row.tellerOcrData ?? row.teller_ocr_data) === 'object'
        ? ((row.tellerOcrData ?? row.teller_ocr_data) as Order['tellerOcrData'])
        : undefined,
    paymentConfirmedByVendor: Boolean(row.paymentConfirmedByVendor ?? row.payment_confirmed_by_vendor),
    paymentConfirmedAtMs:
      row.paymentConfirmedAtMs != null || row.payment_confirmed_at_ms != null
        ? num(row.paymentConfirmedAtMs ?? row.payment_confirmed_at_ms)
        : undefined,
    directPayStatus: (str(row.directPayStatus ?? row.direct_pay_status) || undefined) as Order['directPayStatus'],
    fakePaymentReason: str(row.fakePaymentReason ?? row.fake_payment_reason) || undefined,
    fakePaymentReportedAtMs:
      row.fakePaymentReportedAtMs != null || row.fake_payment_reported_at_ms != null
        ? num(row.fakePaymentReportedAtMs ?? row.fake_payment_reported_at_ms)
        : undefined,
    verificationCode: str(row.verificationCode ?? row.verification_code) || undefined,
    paymentReference: str(row.paymentReference ?? row.payment_reference) || undefined,
    paymentVerifiedBy: str(row.paymentVerifiedBy ?? row.payment_verified_by) || undefined,
    ...(row.archived === true || row.archived === 'true' ? { archived: true } : {}),
    ...(row.archivedAtMs != null || row.archived_at_ms != null || row.archived_at != null
      ? {
          archivedAtMs:
            num(row.archivedAtMs ?? row.archived_at_ms, 0) ||
            parseTimestampMs(row.archived_at) ||
            undefined,
        }
      : {}),
  };
}

export function serializeDeliveryRow(o: Order): Record<string, unknown> {
  const base: Record<string, unknown> = {
    id: o.id,
    stall_id: o.stallId,
    buyer_id: o.buyerOwnerId || '',
    buyer_phone: o.buyerPhone || '',
    vendor_phone: o.vendorPhone || '',
    total_amount: o.totalAmount || 0,
    status: o.status || 'pending',
    payload: o,
  };
  const known = tableColumnsCache.get('orders');
  if (!known || known.size === 0) {
    return base;
  }
  const extended: Record<string, unknown> = {
    ...base,
    orderCode: o.orderCode,
    order_code: o.orderCode,
    stallId: o.stallId,
    stallName: o.stallName,
    stall_name: o.stallName,
    vendorName: o.vendorName,
    vendor_name: o.vendorName,
    vendorPhone: o.vendorPhone,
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
    ...(o.productImageUrl ? { productImageUrl: o.productImageUrl, product_image_url: o.productImageUrl } : {}),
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
    paymentType: o.paymentType,
    payment_type: o.paymentType,
    buyerName: o.buyerName,
    buyer_name: o.buyerName,
    buyerPhone: o.buyerPhone,
    ...(o.buyerAccountPhone ? { buyerAccountPhone: o.buyerAccountPhone, buyer_account_phone: o.buyerAccountPhone } : {}),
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
    ...(o.receiptImageUrl ? { receiptImageUrl: o.receiptImageUrl, receipt_image_url: o.receiptImageUrl, receipt_url: o.receiptImageUrl } : {}),
    ...(o.receiptImageHash ? { receiptImageHash: o.receiptImageHash, receipt_image_hash: o.receiptImageHash } : {}),
    ...(o.tellerSuspect !== undefined ? { tellerSuspect: Boolean(o.tellerSuspect), teller_suspect: Boolean(o.tellerSuspect) } : {}),
    ...(o.tellerFlagReasons ? { tellerFlagReasons: o.tellerFlagReasons, teller_flag_reasons: o.tellerFlagReasons } : {}),
    ...(o.tellerOcrData ? { tellerOcrData: o.tellerOcrData, teller_ocr_data: o.tellerOcrData } : {}),
    ...(o.directPayStatus ? { directPayStatus: o.directPayStatus, direct_pay_status: o.directPayStatus } : {}),
    ...(o.verificationCode ? { verificationCode: o.verificationCode, verification_code: o.verificationCode } : {}),
    ...(o.paymentReference ? { paymentReference: o.paymentReference, payment_reference: o.paymentReference } : {}),
    ...(o.paymentVerifiedBy ? { paymentVerifiedBy: o.paymentVerifiedBy, payment_verified_by: o.paymentVerifiedBy } : {}),
    ...(o.archived !== undefined ? { archived: Boolean(o.archived) } : {}),
    ...(o.archivedAtMs ? { archived_at: new Date(o.archivedAtMs).toISOString() } : {}),
  };
  return filterPayloadToKnownColumns('orders', extended);
}

export interface ProfileUpsertPayload {
  id: string;
  role: 'buyer' | 'vendor' | 'admin';
  name: string;
  phone: string;
  stallId?: string;
}

export async function syncProfileToSupabase(profile: ProfileUpsertPayload): Promise<void> {
  if (!supabaseConfigured) return;
  try {
    await upsertResilient('profiles', {
      id: profile.id,
      role: profile.role,
      full_name: profile.name,
      phone: profile.phone,
      whatsapp_number: profile.phone,
      stall_id: profile.stallId || (profile.role === 'vendor' ? `stall_${profile.id}` : ''),
    });
  } catch {
    // Non-fatal if profiles table or RLS is not provisioned yet
  }
}

export async function ensureBestEffortSupabaseSession(meta: {
  role: 'buyer' | 'vendor' | 'admin';
  phone?: string;
  name?: string;
  actorId?: string;
}): Promise<void> {
  if (!supabaseConfigured) return;
  try {
    const res = await withTimeout(
      supabase.auth.getSession(),
      2500,
      'Auth session check timed out.'
    );
    if (res?.data?.session?.user) {
      return;
    }
    if (typeof supabase.auth.signInAnonymously === 'function') {
      await withTimeout(
        supabase.auth.signInAnonymously({
          options: {
            data: {
              role: meta.role,
              phone: meta.phone || '',
              name: meta.name || '',
              actor_id: meta.actorId || '',
            },
          },
        }),
        2500,
        'Anonymous session timed out.'
      ).catch(() => {});
    }
  } catch {
    // Graceful fallback when anonymous auth is disabled on project
  }
}

function parseJsonObjectSafe(raw: unknown): Record<string, unknown> | null {
  if (!raw) return null;
  if (typeof raw === 'object' && !Array.isArray(raw)) {
    return raw as Record<string, unknown>;
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed.startsWith('{')) return null;
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      return null;
    }
  }
  return null;
}

function parseOptionalBoolean(val: unknown): boolean | undefined {
  if (val === undefined || val === null) return undefined;
  if (typeof val === 'boolean') return val;
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return undefined;
    return val !== 0;
  }
  if (typeof val === 'string') {
    const s = val.trim().toLowerCase();
    if (!s) return undefined;
    if (s === 'false' || s === '0' || s === 'off' || s === 'no') return false;
    if (s === 'true' || s === '1' || s === 'on' || s === 'yes') return true;
  }
  return undefined;
}

function getRowTimestampScore(row: Record<string, unknown>): number {
  const embedded =
    parseJsonObjectSafe(row.payment_settings) ||
    parseJsonObjectSafe(row.paymentSettings) ||
    parseJsonObjectSafe(row.value) ||
    parseJsonObjectSafe(row.data) ||
    parseJsonObjectSafe(row.settings);
  const ver = Number(embedded?.version ?? row.version ?? 0);
  if (Number.isFinite(ver) && ver > 0) return ver;
  const ts = Date.parse(
    String(
      embedded?.updatedAt ??
        embedded?.updated_at ??
        row.updated_at ??
        row.updatedAt ??
        ''
    )
  );
  return Number.isFinite(ts) && ts > 0 ? ts : 0;
}

function isPaymentSettingsCandidateRow(r: Record<string, unknown>): boolean {
  const key = String(r.key || '').trim();
  const idStr = String(r.id || '').trim();
  if (key === 'payment_settings' || idStr === 'payment_settings') return true;
  if ((idStr === '1' || Number(r.id) === 1) && (!key || key === 'payment_settings')) {
    return true;
  }
  return (
    r.payment_settings != null ||
    r.paymentSettings != null ||
    r.checkout_payment_mode != null ||
    r.payment_mode != null ||
    r.paymentMode != null
  );
}

export function parsePaymentSettingsFromRows(
  rows: Record<string, unknown>[]
): PaymentSettings | null {
  if (!Array.isArray(rows) || rows.length === 0) return null;
  const candidates = rows.filter(isPaymentSettingsCandidateRow);
  if (candidates.length === 0) return null;

  candidates.sort((a, b) => {
    const scoreDiff = getRowTimestampScore(b) - getRowTimestampScore(a);
    if (scoreDiff !== 0) return scoreDiff;
    const aExact = String(a.key || '').trim() === 'payment_settings' || String(a.id || '').trim() === 'payment_settings' ? 1 : 0;
    const bExact = String(b.key || '').trim() === 'payment_settings' || String(b.id || '').trim() === 'payment_settings' ? 1 : 0;
    return bExact - aExact;
  });

  const targetRow = candidates[0];
  if (!targetRow) return null;

  const jsonSources = [
    parseJsonObjectSafe(targetRow.data),
    parseJsonObjectSafe(targetRow.settings),
    parseJsonObjectSafe(targetRow.paymentSettings),
    parseJsonObjectSafe(targetRow.payment_settings),
    parseJsonObjectSafe(targetRow.value),
  ]
    .filter((obj): obj is Record<string, unknown> => Boolean(obj && Object.keys(obj).length > 0))
    .sort((a, b) => Number(a.version || 0) - Number(b.version || 0));

  const embedded: Record<string, unknown> = Object.assign({}, ...jsonSources);

  const embShowVendor = parseOptionalBoolean(
    embedded.showVendorAccountToBuyer ?? embedded.show_vendor_account_to_buyer ?? embedded.show_vendor_account
  );
  const embPaymentMessages = parseOptionalBoolean(
    embedded.paymentMessagesEnabled ?? embedded.payment_messages_enabled ?? embedded.payment_messages
  );
  const embShowDigitalReceipt = parseOptionalBoolean(
    embedded.showDigitalReceipt ?? embedded.show_digital_receipt
  );
  const embSendReceiptWa = parseOptionalBoolean(
    embedded.sendReceiptToWhatsApp ?? embedded.send_receipt_to_whatsapp
  );
  const embCommission = Number(
    embedded.safePayCommissionPercent ?? embedded.safe_pay_commission_percent
  );
  const embPlanLock = parseOptionalBoolean(embedded.planLockEnabled ?? embedded.plan_lock_enabled ?? embedded.plan_lock);

  const flatMode = targetRow.checkout_payment_mode ?? targetRow.payment_mode ?? targetRow.paymentMode;
  const flatShowVendor = parseOptionalBoolean(
    targetRow.show_vendor_account ?? targetRow.show_vendor_account_to_buyer ?? targetRow.showVendorAccountToBuyer
  );
  const flatPaymentMessages = parseOptionalBoolean(
    targetRow.payment_messages ?? targetRow.payment_messages_enabled ?? targetRow.paymentMessagesEnabled
  );
  const flatShowDigitalReceipt = parseOptionalBoolean(
    targetRow.show_digital_receipt ?? targetRow.showDigitalReceipt
  );
  const flatSendReceiptWa = parseOptionalBoolean(
    targetRow.send_receipt_to_whatsapp ?? targetRow.sendReceiptToWhatsApp
  );
  const flatCommission = Number(
    targetRow.safe_pay_commission_percent ?? targetRow.safePayCommissionPercent
  );
  const flatPlanLock = parseOptionalBoolean(targetRow.plan_lock_enabled ?? targetRow.plan_lock ?? targetRow.planLockEnabled);

  const rawVersion = Number(
    embedded.version ?? targetRow.version ?? Date.parse(String(targetRow.updated_at ?? targetRow.updatedAt ?? ''))
  );
  const rawUpdatedAt = str(
    embedded.updatedAt ?? embedded.updated_at ?? targetRow.updated_at ?? targetRow.updatedAt
  );

  return resolvePaymentSettings({
    ...(embedded as Partial<PaymentSettings>),
    ...(embShowVendor !== undefined ? { showVendorAccountToBuyer: embShowVendor } : {}),
    ...(embPaymentMessages !== undefined ? { paymentMessagesEnabled: embPaymentMessages } : {}),
    ...(embShowDigitalReceipt !== undefined ? { showDigitalReceipt: embShowDigitalReceipt } : {}),
    ...(embSendReceiptWa !== undefined ? { sendReceiptToWhatsApp: embSendReceiptWa } : {}),
    ...(Number.isFinite(embCommission) ? { safePayCommissionPercent: embCommission } : {}),
    ...(embPlanLock !== undefined ? { planLockEnabled: embPlanLock } : {}),
    ...(typeof flatMode === 'string' && flatMode ? { paymentMode: flatMode as PaymentSettings['paymentMode'] } : {}),
    ...(flatShowVendor !== undefined ? { showVendorAccountToBuyer: flatShowVendor } : {}),
    ...(flatPaymentMessages !== undefined ? { paymentMessagesEnabled: flatPaymentMessages } : {}),
    ...(flatShowDigitalReceipt !== undefined ? { showDigitalReceipt: flatShowDigitalReceipt } : {}),
    ...(flatSendReceiptWa !== undefined ? { sendReceiptToWhatsApp: flatSendReceiptWa } : {}),
    ...(Number.isFinite(flatCommission) ? { safePayCommissionPercent: flatCommission } : {}),
    ...(flatPlanLock !== undefined ? { planLockEnabled: flatPlanLock } : {}),
    ...(targetRow.bank_name || targetRow.bankName ? { bankName: str(targetRow.bank_name ?? targetRow.bankName) } : {}),
    ...(targetRow.account_name || targetRow.accountName ? { accountName: str(targetRow.account_name ?? targetRow.accountName) } : {}),
    ...(targetRow.account_number || targetRow.accountNumber ? { accountNumber: str(targetRow.account_number ?? targetRow.accountNumber) } : {}),
    ...(Number.isFinite(rawVersion) && rawVersion > 0 ? { version: rawVersion } : {}),
    ...(rawUpdatedAt ? { updatedAt: rawUpdatedAt } : {}),
  });
}

async function writePaymentSettingsRow(
  table: 'app_settings' | 'site_settings',
  stamped: PaymentSettings
): Promise<{
  ok: boolean;
  missingTable?: boolean;
  settings?: PaymentSettings;
  error?: string;
}> {
  if (!supabaseConfigured) {
    return { ok: false, error: 'Supabase is not configured.' };
  }

  await ensureTableColumnsLoaded(table);
  const existingTableRes = await fetchTableRows(table);
  if (existingTableRes.missingTable) {
    return { ok: false, missingTable: true, error: existingTableRes.error || `Table ${table} does not exist.` };
  }

  const existingCandidate =
    existingTableRes.rows.find((r) => String(r.key || '').trim() === 'payment_settings') ||
    existingTableRes.rows.find((r) => String(r.id || '').trim() === 'payment_settings') ||
    existingTableRes.rows.find(
      (r) =>
        (String(r.id || '').trim() === '1' || Number(r.id) === 1) &&
        (!r.key || String(r.key || '').trim() === 'payment_settings')
    ) ||
    existingTableRes.rows.find(isPaymentSettingsCandidateRow);

  const discoveredCols = tableColumnsCache.get(table);
  const colTypes = tableColumnTypesCache.get(table);
  const knownCols =
    discoveredCols && discoveredCols.size > 0
      ? discoveredCols
      : new Set<string>(CORE_TABLE_COLUMNS[table]);

  const jsonValueAsString = JSON.stringify(stamped);
  const valueIsString =
    table === 'site_settings' ||
    colTypes?.get('value') === 'string' ||
    colTypes?.get('value') === undefined;

  const targetRowId: unknown =
    existingCandidate?.id !== undefined && existingCandidate?.id !== null && String(existingCandidate.id).trim() !== ''
      ? existingCandidate.id
      : '1';

  const candidate: Record<string, unknown> = {
    id: targetRowId,
    key: 'payment_settings',
    value: valueIsString ? jsonValueAsString : stamped,
    payment_settings:
      colTypes?.get('payment_settings') === 'string' ? jsonValueAsString : stamped,
    paymentSettings: stamped,
    checkout_payment_mode: stamped.paymentMode,
    payment_mode: stamped.paymentMode,
    paymentMode: stamped.paymentMode,
    show_vendor_account: stamped.showVendorAccountToBuyer,
    show_vendor_account_to_buyer: stamped.showVendorAccountToBuyer,
    showVendorAccountToBuyer: stamped.showVendorAccountToBuyer,
    payment_messages: stamped.paymentMessagesEnabled,
    payment_messages_enabled: stamped.paymentMessagesEnabled,
    paymentMessagesEnabled: stamped.paymentMessagesEnabled,
    show_digital_receipt: stamped.showDigitalReceipt,
    showDigitalReceipt: stamped.showDigitalReceipt,
    send_receipt_to_whatsapp: stamped.sendReceiptToWhatsApp,
    sendReceiptToWhatsApp: stamped.sendReceiptToWhatsApp,
    safe_pay_commission_percent: stamped.safePayCommissionPercent,
    safePayCommissionPercent: stamped.safePayCommissionPercent,
    plan_lock_enabled: stamped.planLockEnabled,
    plan_lock: stamped.planLockEnabled,
    planLockEnabled: stamped.planLockEnabled,
    bank_name: stamped.bankName,
    account_name: stamped.accountName,
    account_number: stamped.accountNumber,
    version: stamped.version,
    updated_at: stamped.updatedAt,
    updatedAt: stamped.updatedAt,
  };

  try {
    let payload = filterPayloadToKnownColumns(table, candidate);
    if (payload.id === undefined) {
      payload.id = targetRowId;
    }

    let upsertErr: { message?: string; code?: string } | null = null;
    let savedRows: Record<string, unknown>[] = [];
    let triedIntId = false;
    let triedUuidId = false;

    for (let attempt = 0; attempt < 30; attempt++) {
      const { data, error } = await withTimeout(
        supabase.from(table).upsert(payload, { onConflict: 'id' }).select(),
        12000,
        `Saving ${table} timed out.`
      );
      if (!error) {
        upsertErr = null;
        if (Array.isArray(data)) {
          savedRows = data as Record<string, unknown>[];
        }
        break;
      }

      upsertErr = error;
      const msg = error.message || '';
      const code = (error as { code?: string }).code || '';
      const badCol = parseUnknownColumnName(msg);
      if (badCol) {
        delete payload[badCol];
        tableColumnsCache.get(table)?.delete(badCol);
        continue;
      }

      if ((msg.includes('invalid input syntax for type uuid') || code === '22P02') && !triedUuidId && msg.toLowerCase().includes('uuid')) {
        triedUuidId = true;
        payload = { ...payload, id: toDeterministicUuid('payment_settings') };
        continue;
      }

      if ((msg.includes('integer') || code === '22P02') && !triedIntId) {
        triedIntId = true;
        payload = { ...payload, id: 1 };
        continue;
      }

      break;
    }

    // If constraint on id does not exist or key conflicted, retry onConflict: 'key'
    if (
      upsertErr &&
      (upsertErr.message?.toLowerCase().includes('unique') ||
        upsertErr.message?.toLowerCase().includes('conflict') ||
        (upsertErr as { code?: string }).code === '23505')
    ) {
      const keyPayload = { ...payload };
      if (!existingCandidate && knownCols.has('key')) {
        delete keyPayload.id;
      }
      const conflictCol = knownCols.has('key') ? 'key' : 'id';
      const { data: keyData, error: keyErr } = await withTimeout(
        supabase.from(table).upsert(keyPayload, { onConflict: conflictCol }).select(),
        12000,
        `Saving ${table} timed out.`
      );
      if (!keyErr) {
        upsertErr = null;
        if (Array.isArray(keyData)) {
          savedRows = keyData as Record<string, unknown>[];
        }
      }
    }

    // Fallback direct update (by existing id / key / '1') or insert
    if (upsertErr) {
      const patchWithoutId = { ...payload };
      delete patchWithoutId.id;

      let updated = false;
      if (existingCandidate?.id !== undefined && existingCandidate?.id !== null) {
        const { data: d0, error: e0 } = await supabase
          .from(table)
          .update(patchWithoutId)
          .eq('id', existingCandidate.id as string | number)
          .select();
        if (!e0 && Array.isArray(d0) && d0.length > 0) {
          upsertErr = null;
          savedRows = d0 as Record<string, unknown>[];
          updated = true;
        }
      }

      if (!updated && knownCols.has('key')) {
        const { data: dKey, error: eKey } = await supabase
          .from(table)
          .update(patchWithoutId)
          .eq('key', 'payment_settings')
          .select();
        if (!eKey && Array.isArray(dKey) && dKey.length > 0) {
          upsertErr = null;
          savedRows = dKey as Record<string, unknown>[];
          updated = true;
        }
      }

      if (!updated) {
        const { data: d1, error: updErr1 } = await supabase.from(table).update(patchWithoutId).eq('id', '1').select();
        if (!updErr1 && Array.isArray(d1) && d1.length > 0) {
          upsertErr = null;
          savedRows = d1 as Record<string, unknown>[];
          updated = true;
        }
      }

      if (!updated) {
        const { data: dIns, error: insErr } = await supabase.from(table).insert([payload]).select();
        if (!insErr) {
          upsertErr = null;
          if (Array.isArray(dIns)) savedRows = dIns as Record<string, unknown>[];
        }
      }
    }

    if (upsertErr) {
      const msg = upsertErr.message || '';
      const code = (upsertErr as { code?: string }).code || '';
      const lower = msg.toLowerCase();
      const missingTable =
        code === 'PGRST205' ||
        code === '42P01' ||
        lower.includes('could not find the table') ||
        lower.includes('does not exist');
      return { ok: false, missingTable, error: msg };
    }

    // Verify persistence via direct returned rows first, then fresh table read-back
    const parsedFromSaved = savedRows.length > 0 ? parsePaymentSettingsFromRows(savedRows) : null;
    const verifyRes = await fetchTableRows(table);
    const verified = parsePaymentSettingsFromRows(verifyRes.rows) || parsedFromSaved;

    return {
      ok: true,
      settings: resolvePaymentSettings({
        ...(verified || {}),
        ...stamped,
      }),
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function fetchPaymentSettingsFromSupabase(): Promise<{
  settings: PaymentSettings;
  table: 'app_settings' | 'site_settings';
} | null> {
  if (!supabaseConfigured) return null;
  const [appRes, siteRes] = await Promise.all([
    fetchTableRows('app_settings'),
    fetchTableRows('site_settings'),
  ]);

  const fromApp = !appRes.missingTable ? parsePaymentSettingsFromRows(appRes.rows) : null;
  const fromSite = !siteRes.missingTable ? parsePaymentSettingsFromRows(siteRes.rows) : null;

  if (fromApp && fromSite) {
    const appVer = Number(fromApp.version || 0);
    const siteVer = Number(fromSite.version || 0);
    if (siteVer > appVer) {
      return { settings: fromSite, table: 'site_settings' };
    }
    return { settings: fromApp, table: 'app_settings' };
  }
  if (fromApp) return { settings: fromApp, table: 'app_settings' };
  if (fromSite) return { settings: fromSite, table: 'site_settings' };
  return null;
}

export async function savePaymentSettingsToSupabase(
  settings: PaymentSettings
): Promise<{ settings: PaymentSettings; table: 'app_settings' | 'site_settings' }> {
  const stamped = resolvePaymentSettings({
    ...settings,
    version: Date.now(),
    updatedAt: new Date().toISOString(),
  });

  const appRes = await writePaymentSettingsRow('app_settings', stamped);
  if (appRes.ok && appRes.settings) {
    // Await mirror to site_settings so stale site_settings rows never race on refresh/realtime
    await writePaymentSettingsRow('site_settings', stamped).catch(() => {});
    return { settings: appRes.settings, table: 'app_settings' };
  }

  // If app_settings table is missing in Supabase, fall back cleanly to site_settings
  if (appRes.missingTable) {
    const siteRes = await writePaymentSettingsRow('site_settings', stamped);
    if (siteRes.ok && siteRes.settings) {
      console.warn(
        '[PaymentSettings] Supabase table "app_settings" was not found; saved to "site_settings" instead.'
      );
      return { settings: siteRes.settings, table: 'site_settings' };
    }
    throw new Error(
      `Failed to save payment settings to Supabase (app_settings missing; site_settings failed: ${siteRes.error || 'unknown error'}).`
    );
  }

  throw new Error(
    `Failed to save payment_settings to Supabase app_settings: ${appRes.error || 'Check table permissions/RLS policy.'}`
  );
}

// =========================================================================
// VENDOR PRICE PLANS PERSISTENCE (Supabase app_settings / site_settings)
// =========================================================================

export function parseVendorPlansFromRows(
  rows: Record<string, unknown>[]
): VendorPlansCatalogSnapshot | null {
  if (!Array.isArray(rows) || rows.length === 0) return null;

  const targetRow =
    rows.find((r) => String(r.key || '').trim() === 'vendor_plans') ||
    rows.find((r) => String(r.id || '').trim() === 'vendor_plans') ||
    rows.find((r) => Number(r.id) === 2 && (r.value !== undefined || r.vendor_plans !== undefined)) ||
    rows.find((r) => r.vendor_plans !== undefined && r.vendor_plans !== null);

  if (!targetRow) return null;

  const rawValue = targetRow.vendor_plans ?? targetRow.value ?? targetRow.data;
  let snapshot: VendorPlansCatalogSnapshot | null = null;
  if (typeof rawValue === 'string') {
    snapshot = parseVendorPlansSnapshotJson(rawValue, EGO_OLE_PLANS);
  } else if (Array.isArray(rawValue)) {
    snapshot = {
      plans: normalizeVendorPlansArray(rawValue, EGO_OLE_PLANS),
      version: 0,
      updatedAt: '',
    };
  } else if (rawValue && typeof rawValue === 'object') {
    const obj = rawValue as { plans?: unknown; version?: number; updatedAt?: string };
    if (Array.isArray(obj.plans) && obj.plans.length > 0) {
      const ver = Number(obj.version);
      snapshot = {
        plans: normalizeVendorPlansArray(obj.plans, EGO_OLE_PLANS),
        version: Number.isFinite(ver) && ver > 0 ? ver : 0,
        updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : '',
      };
    }
  }

  if (!snapshot || snapshot.plans.length === 0) return null;

  if (!snapshot.version) {
    const fallbackMs = Date.parse(String(targetRow.updated_at ?? targetRow.updatedAt ?? ''));
    if (Number.isFinite(fallbackMs) && fallbackMs > 0) {
      snapshot.version = fallbackMs;
      if (!snapshot.updatedAt) snapshot.updatedAt = new Date(fallbackMs).toISOString();
    }
  }
  return snapshot;
}

async function writeVendorPlansRow(
  table: 'app_settings' | 'site_settings',
  snapshot: VendorPlansCatalogSnapshot
): Promise<{
  ok: boolean;
  missingTable?: boolean;
  snapshot?: VendorPlansCatalogSnapshot;
  error?: string;
}> {
  if (!supabaseConfigured) {
    return { ok: false, error: 'Supabase is not configured.' };
  }

  await ensureTableColumnsLoaded(table);
  const discoveredCols = tableColumnsCache.get(table);
  const colTypes = tableColumnTypesCache.get(table);
  const knownCols =
    discoveredCols && discoveredCols.size > 0
      ? discoveredCols
      : new Set<string>(CORE_TABLE_COLUMNS[table]);

  const jsonValue = JSON.stringify(snapshot);
  const valueIsString =
    table === 'site_settings' ||
    colTypes?.get('value') === 'string' ||
    colTypes?.get('value') === undefined;

  const candidate: Record<string, unknown> = {
    id: 'vendor_plans',
    key: 'vendor_plans',
    value: valueIsString ? jsonValue : snapshot,
    vendor_plans: colTypes?.get('vendor_plans') === 'string' ? jsonValue : snapshot,
    updated_at: snapshot.updatedAt,
    updatedAt: snapshot.updatedAt,
  };

  try {
    let payload = filterPayloadToKnownColumns(table, candidate);
    if (knownCols.has('id')) payload.id = 'vendor_plans';
    if (knownCols.has('key')) payload.key = 'vendor_plans';
    if (!('value' in payload) && !('vendor_plans' in payload)) {
      payload.value = valueIsString ? jsonValue : snapshot;
    }

    let lastErr: { message?: string; code?: string } | null = null;
    const tryUpsert = async (p: Record<string, unknown>, onConflict = 'id') => {
      const { error } = await withTimeout(
        supabase.from(table).upsert(p, { onConflict }).select(),
        12000,
        `Saving vendor plans to ${table} timed out.`
      );
      return error;
    };

    lastErr = await tryUpsert(payload, 'id');

    // If table id strictly requires integer (e.g. id=2), retry with numeric id
    if (lastErr && (lastErr.message?.toLowerCase().includes('integer') || lastErr.code === '22P02')) {
      const numPayload = { ...payload, id: 2, key: 'vendor_plans' };
      const numErr = await tryUpsert(numPayload, 'id');
      if (!numErr) {
        lastErr = null;
        payload = numPayload;
      } else {
        lastErr = numErr;
      }
    }

    // Strip unknown column if schema cache reports one
    if (lastErr) {
      const badCol = parseUnknownColumnName(lastErr.message || '');
      if (badCol && badCol in payload) {
        const cleaned = { ...payload };
        delete cleaned[badCol];
        const retryErr = await tryUpsert(cleaned, 'id');
        if (!retryErr) {
          lastErr = null;
          payload = cleaned;
        } else {
          lastErr = retryErr;
        }
      }
    }

    // Retry upsert on key column if unique constraint is on key
    if (
      lastErr &&
      knownCols.has('key') &&
      (lastErr.message?.toLowerCase().includes('unique') ||
        lastErr.message?.toLowerCase().includes('conflict') ||
        lastErr.message?.toLowerCase().includes('duplicate'))
    ) {
      const keyErr = await tryUpsert(payload, 'key');
      if (!keyErr) {
        lastErr = null;
      } else {
        lastErr = keyErr;
      }
    }

    // Fallback direct update by key/id or insert
    if (lastErr) {
      const { data: existingByKey } = await supabase
        .from(table)
        .select('id')
        .eq('key', 'vendor_plans')
        .limit(1);
      if (Array.isArray(existingByKey) && existingByKey.length > 0) {
        const existingId = (existingByKey[0] as { id?: unknown }).id;
        const { id: _omitId, ...updateFields } = payload;
        const { error: updErr } = await supabase
          .from(table)
          .update(updateFields)
          .eq('id', existingId as string | number);
        if (!updErr) lastErr = null;
      } else {
        const { error: insErr } = await supabase.from(table).insert([payload]);
        if (!insErr) lastErr = null;
      }
    }

    if (lastErr) {
      const msg = lastErr.message || 'Unknown Supabase error';
      const code = lastErr.code || '';
      const lower = msg.toLowerCase();
      const missingTable =
        code === 'PGRST205' ||
        code === '42P01' ||
        lower.includes('could not find the table') ||
        lower.includes('does not exist');
      return { ok: false, missingTable, error: msg };
    }

    // Read-back verification
    const verifyRes = await fetchTableRows(table);
    const verified = parseVendorPlansFromRows(verifyRes.rows);
    if (!verified || verified.plans.length === 0) {
      return {
        ok: false,
        error: `Supabase did not confirm saving vendor_plans in "${table}". Check table RLS policies.`,
      };
    }

    return { ok: true, snapshot: verified };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function fetchVendorPlansFromSupabase(): Promise<{
  snapshot: VendorPlansCatalogSnapshot;
  table: 'app_settings' | 'site_settings';
} | null> {
  if (!supabaseConfigured) return null;
  const [appRes, siteRes] = await Promise.all([
    fetchTableRows('app_settings'),
    fetchTableRows('site_settings'),
  ]);
  const fromApp = !appRes.missingTable ? parseVendorPlansFromRows(appRes.rows) : null;
  const fromSite = !siteRes.missingTable ? parseVendorPlansFromRows(siteRes.rows) : null;

  if (fromApp && fromSite) {
    return fromSite.version > fromApp.version
      ? { snapshot: fromSite, table: 'site_settings' }
      : { snapshot: fromApp, table: 'app_settings' };
  }
  if (fromApp) return { snapshot: fromApp, table: 'app_settings' };
  if (fromSite) return { snapshot: fromSite, table: 'site_settings' };
  return null;
}

export async function saveVendorPlansToSupabase(
  plans: VendorPlanDefinition[],
  version?: number
): Promise<{
  ok: boolean;
  snapshot?: VendorPlansCatalogSnapshot;
  table?: 'app_settings' | 'site_settings';
  error?: string;
}> {
  const safeVersion = version && version > 0 ? version : Date.now();
  const snapshot: VendorPlansCatalogSnapshot = {
    plans: normalizeVendorPlansArray(plans, EGO_OLE_PLANS),
    version: safeVersion,
    updatedAt: new Date(safeVersion).toISOString(),
  };

  if (!supabaseConfigured) {
    return { ok: false, error: 'Supabase is not configured.' };
  }

  const appRes = await writeVendorPlansRow('app_settings', snapshot);
  if (appRes.ok && appRes.snapshot) {
    void writeVendorPlansRow('site_settings', snapshot).catch(() => {});
    return { ok: true, snapshot: appRes.snapshot, table: 'app_settings' };
  }

  const siteRes = await writeVendorPlansRow('site_settings', snapshot);
  if (siteRes.ok && siteRes.snapshot) {
    return { ok: true, snapshot: siteRes.snapshot, table: 'site_settings' };
  }

  return {
    ok: false,
    error: [
      appRes.error ? `app_settings: ${appRes.error}` : '',
      siteRes.error ? `site_settings: ${siteRes.error}` : '',
    ]
      .filter(Boolean)
      .join(' | ') || 'Unable to save vendor plans to Supabase.',
  };
}

export function parseProductModerationSettingsFromRows(
  rows: Record<string, unknown>[]
): ProductModerationSettings | null {
  if (!Array.isArray(rows) || rows.length === 0) return null;
  for (const row of rows) {
    const key = str(row.key ?? row.id).trim();
    if (key !== 'product_moderation_settings') continue;
    try {
      const rawVal = row.value;
      const parsed =
        typeof rawVal === 'string'
          ? (JSON.parse(rawVal) as Partial<ProductModerationSettings>)
          : rawVal && typeof rawVal === 'object'
            ? (rawVal as Partial<ProductModerationSettings>)
            : null;
      if (!parsed) continue;
      const maxEdits = Number(parsed.maxEditsPerDay);
      const grace = Number(parsed.graceDays);
      const ver = Number(parsed.version);
      return {
        requireProductApproval: Boolean(parsed.requireProductApproval),
        maxEditsPerDay:
          Number.isFinite(maxEdits) && maxEdits >= 0
            ? Math.min(1000, Math.round(maxEdits))
            : DEFAULT_PRODUCT_MODERATION_SETTINGS.maxEditsPerDay,
        graceDays:
          Number.isFinite(grace) && grace >= 0
            ? Math.min(30, Math.round(grace))
            : DEFAULT_PRODUCT_MODERATION_SETTINGS.graceDays,
        updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
        version: Number.isFinite(ver) && ver > 0 ? ver : 0,
      };
    } catch {
      // ignore invalid JSON
    }
  }
  return null;
}

export async function saveProductModerationSettingsToSupabase(
  settings: ProductModerationSettings
): Promise<{ ok: boolean; settings: ProductModerationSettings; error?: string }> {
  const version = Date.now();
  const clean: ProductModerationSettings = {
    requireProductApproval: Boolean(settings.requireProductApproval),
    maxEditsPerDay: Math.max(0, Math.min(1000, Math.round(Number(settings.maxEditsPerDay) || 0))),
    graceDays: Math.max(0, Math.min(30, Math.round(Number(settings.graceDays ?? 3)))),
    version,
    updatedAt: new Date(version).toISOString(),
  };
  if (!supabaseConfigured) {
    return { ok: false, settings: clean, error: 'Supabase is not configured.' };
  }
  const rowPayload = {
    id: 'product_moderation_settings',
    key: 'product_moderation_settings',
    value: JSON.stringify(clean),
    updated_at: clean.updatedAt,
  };
  try {
    await upsertResilient('app_settings', rowPayload, 'id');
    void upsertResilient('site_settings', rowPayload, 'id').catch(() => {});
    return { ok: true, settings: clean };
  } catch (err) {
    try {
      await upsertResilient('site_settings', rowPayload, 'id');
      return { ok: true, settings: clean };
    } catch (err2) {
      return {
        ok: false,
        settings: clean,
        error:
          (err2 instanceof Error ? err2.message : '') ||
          (err instanceof Error ? err.message : 'Unable to save moderation settings.'),
      };
    }
  }
}

// =========================================================================
// ANALYTICS: REAL APP INSTALLS & DOWNLOAD BUTTON CLICKS (Supabase)
// =========================================================================

function getWatDateStrings(ts: number): { date: string; time: string } {
  const lagosOffsetMs = 60 * 60 * 1000; // WAT (UTC+1)
  const lagosTime = new Date(ts + lagosOffsetMs);
  const y = lagosTime.getUTCFullYear();
  const m = String(lagosTime.getUTCMonth() + 1).padStart(2, '0');
  const d = String(lagosTime.getUTCDate()).padStart(2, '0');
  const hh = String(lagosTime.getUTCHours()).padStart(2, '0');
  const mm = String(lagosTime.getUTCMinutes()).padStart(2, '0');
  const ss = String(lagosTime.getUTCSeconds()).padStart(2, '0');
  return { date: `${y}-${m}-${d}`, time: `${hh}:${mm}:${ss}` };
}

function normalizeInstallPlatform(
  raw: unknown
): AppInstallRecord['platform'] {
  const val = String(raw || '').trim().toLowerCase();
  if (val === 'android') return 'Android';
  if (val === 'ios' || val === 'iphone' || val === 'ipad') return 'iOS';
  if (val === 'windows') return 'Windows';
  if (val === 'mac' || val === 'macos') return 'Mac';
  if (val === 'desktop') return 'Desktop';
  if (val === 'mobile') return 'Mobile';
  return 'Other';
}

function normalizeInstallSource(
  raw: unknown
): AppInstallRecord['source'] {
  const val = String(raw || '').trim().toLowerCase();
  if (val === 'pwa_prompt') return 'pwa_prompt';
  if (val === 'install_button') return 'install_button';
  if (val === 'appinstalled') return 'appinstalled';
  if (val === 'ios_guide') return 'ios_guide';
  return 'manual';
}

export async function saveAppAnalyticsEventToSupabase(params: {
  id: string;
  type: 'app_install' | 'download_click';
  device: string;
  platform: AppInstallRecord['platform'];
  location: string;
  source: AppInstallRecord['source'];
  userId?: string;
  userAgent?: string;
  timestamp: number;
}): Promise<{ ok: boolean; table?: 'analytics_events' | 'app_installs'; error?: string }> {
  if (!supabaseConfigured) {
    return { ok: false, error: 'Supabase is not configured.' };
  }

  const createdAtIso = new Date(params.timestamp).toISOString();
  const { date, time } = getWatDateStrings(params.timestamp);
  const title =
    params.type === 'app_install'
      ? `EGO OLE App Installed (${params.platform})`
      : `Download/Install App Clicked (${params.platform})`;

  const sharedPayload: Record<string, unknown> = {
    type: params.type,
    event_type: params.type,
    title,
    device: params.device,
    platform: params.platform,
    location: params.location,
    source: params.source,
    user_id: params.userId || null,
    target_name: params.device,
    market_name: params.location,
    status: params.source,
    user_agent: (params.userAgent || '').slice(0, 250),
    date,
    time,
    timestamp: params.timestamp,
    created_at: createdAtIso,
  };

  const rowToInsert: Record<string, unknown> = {
    id: isUuidString(params.id) ? params.id : toDeterministicUuid(params.id),
    ...sharedPayload,
    payload: sharedPayload,
  };

  // Write to both tables when available so whichever table the dashboard/admin queries stays accurate.
  const tablesToTry: Array<'app_installs' | 'analytics_events'> =
    params.type === 'app_install'
      ? ['app_installs', 'analytics_events']
      : ['analytics_events', 'app_installs'];

  let savedTable: 'analytics_events' | 'app_installs' | undefined;
  let lastError = '';

  for (const table of tablesToTry) {
    try {
      await upsertResilient(table, rowToInsert);
      if (!savedTable) savedTable = table;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      lastError = msg;
      const lower = msg.toLowerCase();
      const missingTable =
        lower.includes('could not find the table') ||
        lower.includes('does not exist') ||
        lower.includes('42p01') ||
        lower.includes('pgrst205');
      if (!missingTable) {
        console.warn(`[Analytics] Failed saving ${params.type} to ${table}:`, msg);
      }
    }
  }

  if (savedTable) {
    return { ok: true, table: savedTable };
  }
  return { ok: false, error: lastError || 'No analytics_events or app_installs table available.' };
}

function rowToAppInstallRecord(
  row: Record<string, unknown>,
  sourceTable: 'app_installs' | 'analytics_events'
): AppInstallRecord | null {
  const payload =
    row.payload && typeof row.payload === 'object' && !Array.isArray(row.payload)
      ? (row.payload as Record<string, unknown>)
      : {};

  const rawType = String(row.type ?? row.event_type ?? payload.type ?? payload.event_type ?? '')
    .trim()
    .toLowerCase();

  let eventType: 'app_install' | 'download_click';
  if (rawType === 'download_click') {
    eventType = 'download_click';
  } else if (rawType === 'app_install') {
    eventType = 'app_install';
  } else if (sourceTable === 'app_installs' && !rawType) {
    // Rows directly inside app_installs table without an explicit type column are real installs
    eventType = 'app_install';
  } else {
    // Ignore normal website visits, stall views, price clicks, etc.
    return null;
  }

  const rawTs =
    row.timestamp ??
    payload.timestamp ??
    row.created_at ??
    row.createdAt ??
    payload.created_at;

  let ts = 0;
  if (typeof rawTs === 'number' && Number.isFinite(rawTs)) {
    ts = rawTs < 1e12 ? rawTs * 1000 : rawTs;
  } else if (typeof rawTs === 'string' && rawTs.trim()) {
    const parsedNum = Number(rawTs);
    if (Number.isFinite(parsedNum) && parsedNum > 0) {
      ts = parsedNum < 1e12 ? parsedNum * 1000 : parsedNum;
    } else {
      const parsedDate = Date.parse(rawTs);
      if (Number.isFinite(parsedDate) && parsedDate > 0) {
        ts = parsedDate;
      }
    }
  }
  if (!ts) ts = Date.now();

  const { date, time } = getWatDateStrings(ts);
  const rawId = str(row.id) || `${eventType}_${ts}`;
  const rawDevice = str(row.device ?? row.target_name ?? payload.device ?? payload.target_name) || 'Unknown Device';
  const rawPlatform = row.platform ?? payload.platform ?? rawDevice;
  const rawLocation = str(row.location ?? row.market_name ?? payload.location ?? payload.market_name) || 'Nigeria';
  const rawSource = row.source ?? row.status ?? payload.source ?? payload.status;
  const rawUserId = str(row.user_id ?? row.userId ?? payload.user_id);

  return {
    id: rawId,
    timestamp: ts,
    date: str(row.date ?? payload.date) || date,
    time: str(row.time ?? payload.time) || time,
    device: rawDevice,
    platform: normalizeInstallPlatform(rawPlatform),
    location: rawLocation,
    source: normalizeInstallSource(rawSource),
    type: eventType,
    ...(rawUserId ? { userId: rawUserId } : {}),
    userAgent: str(row.user_agent ?? payload.user_agent) || undefined,
  };
}

export async function fetchAppInstallEventsFromSupabase(): Promise<{
  installs: AppInstallRecord[];
  downloadClicks: AppInstallRecord[];
  hasRemoteTable: boolean;
}> {
  if (!supabaseConfigured) {
    return { installs: [], downloadClicks: [], hasRemoteTable: false };
  }

  const [installsTableRes, eventsTableRes] = await Promise.all([
    fetchTableRows('app_installs'),
    fetchTableRows('analytics_events'),
  ]);

  const hasRemoteTable = !installsTableRes.missingTable || !eventsTableRes.missingTable;
  const installsMap = new Map<string, AppInstallRecord>();
  const clicksMap = new Map<string, AppInstallRecord>();

  const processRows = (
    rows: Record<string, unknown>[],
    table: 'app_installs' | 'analytics_events'
  ) => {
    for (const row of rows) {
      const parsed = rowToAppInstallRecord(row, table);
      if (!parsed) continue;
      if (parsed.type === 'download_click') {
        if (!clicksMap.has(parsed.id)) {
          clicksMap.set(parsed.id, parsed);
        }
      } else {
        if (!installsMap.has(parsed.id)) {
          installsMap.set(parsed.id, parsed);
        }
      }
    }
  };

  if (!installsTableRes.missingTable) {
    processRows(installsTableRes.rows, 'app_installs');
  }
  if (!eventsTableRes.missingTable) {
    processRows(eventsTableRes.rows, 'analytics_events');
  }

  const installs = Array.from(installsMap.values()).sort((a, b) => b.timestamp - a.timestamp);
  const downloadClicks = Array.from(clicksMap.values()).sort((a, b) => b.timestamp - a.timestamp);

  return { installs, downloadClicks, hasRemoteTable };
}

// =========================================================================
// Step 1: Financial Records & Ledger (Supabase Source of Truth)
// Tables: plan_payments, vendor_requests, vendor_kyc, notifications,
//         transactions, payouts
// =========================================================================

export type FinancialTableName =
  | 'plan_payments'
  | 'vendor_requests'
  | 'vendor_kyc'
  | 'notifications'
  | 'transactions'
  | 'payouts';

export function formatFinancialSupabaseError(
  table: FinancialTableName,
  error: unknown
): string {
  const errObj =
    error && typeof error === 'object' ? (error as Record<string, unknown>) : null;
  const code = str(errObj?.code);
  const rawMsg =
    error instanceof Error
      ? error.message
      : str(errObj?.message || errObj?.details || errObj?.hint || error);
  const lower = rawMsg.toLowerCase();

  if (
    code === 'PGRST205' ||
    code === '42P01' ||
    lower.includes('could not find the table') ||
    (lower.includes('relation') && lower.includes('does not exist'))
  ) {
    return `Supabase table "${table}" is missing. Run migrations/financial_records_supabase.sql in Supabase SQL Editor and retry.`;
  }
  if (
    code === '23505' ||
    lower.includes('duplicate key') ||
    lower.includes('unique constraint')
  ) {
    if (lower.includes('paystack_reference') || lower.includes('reference')) {
      return `Duplicate payment reference detected in "${table}". The same paystack_reference cannot be saved twice.`;
    }
    return `Duplicate record rejected by Supabase table "${table}".`;
  }
  if (code === '42501' || lower.includes('row-level security')) {
    return `Supabase permission denied on table "${table}". Verify RLS policies from migrations/financial_records_supabase.sql.`;
  }
  return rawMsg
    ? `Supabase error on "${table}": ${rawMsg}`
    : `Failed to sync "${table}" with Supabase.`;
}

function asJsonPayload(val: unknown): Record<string, unknown> {
  if (val && typeof val === 'object' && !Array.isArray(val)) {
    return val as Record<string, unknown>;
  }
  if (typeof val === 'string' && val.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(val);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      return {};
    }
  }
  return {};
}

function normalizeCleanRef(val: unknown): string {
  return str(val).trim();
}

export async function checkDuplicatePaystackReference(
  table: 'plan_payments' | 'transactions',
  reference: string,
  excludeId?: string
): Promise<void> {
  const cleanRef = normalizeCleanRef(reference);
  if (!cleanRef) return;
  if (!supabaseConfigured || !supabase) {
    throw new Error(
      `Supabase is not configured. Cannot verify duplicate paystack_reference in "${table}".`
    );
  }

  const refCols: string[] =
    table === 'plan_payments' ? ['paystack_reference', 'reference'] : ['paystack_reference'];

  for (const col of refCols) {
    const { data, error } = await withTimeout(
      supabase
        .from(table)
        .select('id')
        .ilike(col, cleanRef)
        .limit(5),
      8000,
      `checkDuplicate(${table}.${col})`
    );
    if (error) {
      throw new Error(formatFinancialSupabaseError(table, error));
    }
    const duplicate = (data || []).find(
      (row: Record<string, unknown>) => !excludeId || str(row.id) !== excludeId
    );
    if (duplicate) {
      throw new Error(
        `Duplicate paystack_reference "${cleanRef}" already exists in "${table}". Payment was not saved twice.`
      );
    }
  }
}

export async function upsertFinancialRecordStrict(
  table: FinancialTableName,
  record: Record<string, unknown>,
  onConflict = 'id'
): Promise<Record<string, unknown>> {
  if (!supabaseConfigured || !supabase) {
    throw new Error(
      `Supabase is not configured. Refusing to silently save "${table}" to localStorage.`
    );
  }

  const { data, error } = await withTimeout(
    supabase
      .from(table)
      .upsert(record, { onConflict })
      .select('*')
      .single(),
    10000,
    `upsert(${table})`
  );

  if (error) {
    throw new Error(formatFinancialSupabaseError(table, error));
  }
  return (data as Record<string, unknown>) || record;
}

export async function updateFinancialRecordStrict(
  table: FinancialTableName,
  id: string,
  patch: Record<string, unknown>
): Promise<Record<string, unknown>> {
  if (!supabaseConfigured || !supabase) {
    throw new Error(
      `Supabase is not configured. Refusing to silently update "${table}" in localStorage.`
    );
  }

  const { data, error } = await withTimeout(
    supabase
      .from(table)
      .update(patch)
      .eq('id', id)
      .select('*')
      .single(),
    10000,
    `update(${table})`
  );

  if (error) {
    throw new Error(formatFinancialSupabaseError(table, error));
  }
  return (data as Record<string, unknown>) || { id, ...patch };
}

export function normalizePlanPaymentRow(row: Record<string, unknown>): PlanPayment {
  const payload = asJsonPayload(row.payload);
  const rawMethod = str(row.method ?? payload.method, 'bank_transfer').toLowerCase();
  const method: PlanPaymentMethod = rawMethod === 'paystack' ? 'paystack' : 'bank_transfer';
  const rawStatus = str(row.status ?? payload.status, 'pending').toLowerCase();
  const status: PlanPaymentStatus =
    rawStatus === 'approved' || rawStatus === 'rejected' ? rawStatus : 'pending';
  const createdRaw = row.created_at ?? row.createdAt ?? payload.createdAt;
  const reviewedBy = str(row.reviewed_by ?? payload.reviewedBy);
  const ref = str(
    row.reference ?? row.paystack_reference ?? payload.reference ?? payload.paystackReference
  );

  return {
    id: str(row.id ?? payload.id),
    vendorId: str(row.vendor_id ?? payload.vendorId),
    vendorName: str(row.vendor_name ?? payload.vendorName),
    planId: str(row.plan_id ?? payload.planId) as VendorPlanId,
    planName: str(row.plan_name ?? payload.planName),
    amount: num(row.amount ?? payload.amount, 0),
    method,
    senderName: str(row.sender_name ?? payload.senderName),
    reference: ref,
    proofImage: str(row.proof_image ?? payload.proofImage),
    status,
    durationHours: num(row.duration_hours ?? payload.durationHours, 24),
    productLimit: num(row.product_limit ?? payload.productLimit, 1),
    ...(reviewedBy ? { reviewedBy } : {}),
    ownerId: str(row.owner_id ?? payload.ownerId),
    createdAt: createdRaw ?? Date.now(),
    ...(bool(row.archived ?? payload.archived, false) ? { archived: true } : {}),
    ...(num(payload.archivedAtMs, 0) || parseTimestampMs(row.archived_at)
      ? { archivedAtMs: num(payload.archivedAtMs, 0) || parseTimestampMs(row.archived_at) }
      : {}),
  };
}

export function serializePlanPaymentRow(
  payment: PlanPayment & { paystackReference?: string }
): Record<string, unknown> {
  const cleanRef = normalizeCleanRef(payment.reference);
  const paystackRef =
    payment.method === 'paystack'
      ? normalizeCleanRef(payment.paystackReference || payment.reference)
      : normalizeCleanRef(payment.paystackReference);
  const createdMs = parseTimestampMs(payment.createdAt) || Date.now();
  const nowIso = new Date().toISOString();

  return {
    id: payment.id,
    vendor_id: payment.vendorId,
    vendor_name: payment.vendorName || '',
    plan_id: payment.planId,
    plan_name: payment.planName || '',
    amount: Number(payment.amount) || 0,
    method: payment.method,
    sender_name: payment.senderName || '',
    reference: cleanRef,
    paystack_reference: paystackRef || null,
    proof_image: payment.proofImage || '',
    status: payment.status,
    duration_hours: Math.max(1, Math.round(Number(payment.durationHours) || 24)),
    product_limit: Math.round(Number(payment.productLimit) || 1),
    reviewed_by: payment.reviewedBy || null,
    owner_id: payment.ownerId || '',
    ...(payment.archived !== undefined ? { archived: Boolean(payment.archived) } : {}),
    ...(payment.archivedAtMs ? { archived_at: new Date(payment.archivedAtMs).toISOString() } : {}),
    payload: {
      ...payment,
      reference: cleanRef,
      paystackReference: paystackRef || undefined,
      createdAt: createdMs,
    },
    created_at: new Date(createdMs).toISOString(),
    updated_at: nowIso,
  };
}

export function normalizeVendorRequestRow(
  row: Record<string, unknown>
): VendorOnboardingRequest {
  const payload = asJsonPayload(row.payload);
  const rawStatus = str(row.status ?? payload.status, 'pending').toLowerCase();
  const status: VendorRequestStatus =
    rawStatus === 'approved' || rawStatus === 'rejected' ? rawStatus : 'pending';
  const reviewedBy = str(row.reviewed_by ?? payload.reviewedBy);
  const createdRaw = row.created_at ?? row.createdAt ?? payload.createdAt;

  const linkedStallId = str(row.linked_stall_id ?? payload.linkedStallId);
  const planId = str(row.plan_id ?? payload.planId);
  const planName = str(row.plan_name ?? payload.planName);
  const planAmountRaw = row.plan_amount ?? payload.planAmount;
  const planAmount =
    planAmountRaw !== undefined && planAmountRaw !== null && planAmountRaw !== ''
      ? num(planAmountRaw, 0)
      : undefined;
  const paymentStatus = str(row.payment_status ?? payload.paymentStatus);
  const state = str(row.state ?? payload.state);
  const lga = str(row.lga ?? payload.lga);
  const town = str(row.town ?? payload.town);
  const marketName = str(row.market_name ?? payload.marketName);
  const categories = Array.isArray(payload.categories)
    ? payload.categories.map((c) => str(c)).filter(Boolean)
    : undefined;
  const stallImage = str(row.stall_image ?? payload.stallImage);
  const offersDelivery =
    payload.offersDelivery !== undefined ? bool(payload.offersDelivery, false) : undefined;
  const deliveryAreas = str(payload.deliveryAreas);
  const estimatedDeliveryTime = str(payload.estimatedDeliveryTime);
  const deliveryNote = str(payload.deliveryNote);
  const bankName = str(payload.bankName);
  const accountNumber = str(payload.accountNumber);
  const accountName = str(payload.accountName);
  const rejectionReason = str(row.rejection_reason ?? payload.rejectionReason);

  return {
    id: str(row.id ?? payload.id),
    name: str(row.name ?? payload.name),
    phone: str(row.phone ?? payload.phone),
    marketOrStall: str(row.market_or_stall ?? payload.marketOrStall),
    whatTheySell: str(row.what_they_sell ?? payload.whatTheySell),
    status,
    vendorId: str(row.vendor_id ?? payload.vendorId),
    ...(linkedStallId ? { linkedStallId } : {}),
    ...(planId ? { planId } : {}),
    ...(planName ? { planName } : {}),
    ...(planAmount !== undefined ? { planAmount } : {}),
    ...(paymentStatus ? { paymentStatus } : {}),
    ...(state ? { state } : {}),
    ...(lga ? { lga } : {}),
    ...(town ? { town } : {}),
    ...(marketName ? { marketName } : {}),
    ...(categories && categories.length > 0 ? { categories } : {}),
    ...(stallImage ? { stallImage } : {}),
    ...(offersDelivery !== undefined ? { offersDelivery } : {}),
    ...(deliveryAreas ? { deliveryAreas } : {}),
    ...(estimatedDeliveryTime ? { estimatedDeliveryTime } : {}),
    ...(deliveryNote ? { deliveryNote } : {}),
    ...(bankName ? { bankName } : {}),
    ...(accountNumber ? { accountNumber } : {}),
    ...(accountName ? { accountName } : {}),
    ...(rejectionReason ? { rejectionReason } : {}),
    ...(reviewedBy ? { reviewedBy } : {}),
    ownerId: str(row.owner_id ?? payload.ownerId),
    createdAt: createdRaw ?? Date.now(),
  };
}

export function serializeVendorRequestRow(
  req: VendorOnboardingRequest
): Record<string, unknown> {
  const createdMs = parseTimestampMs(req.createdAt) || Date.now();
  return {
    id: req.id,
    name: req.name || '',
    phone: req.phone || '',
    market_or_stall: req.marketOrStall || '',
    what_they_sell: req.whatTheySell || '',
    status: req.status,
    vendor_id: req.vendorId || '',
    reviewed_by: req.reviewedBy || null,
    owner_id: req.ownerId || '',
    payload: { ...req, createdAt: createdMs },
    created_at: new Date(createdMs).toISOString(),
    updated_at: new Date().toISOString(),
  };
}

export function normalizeVendorKycRow(
  row: Record<string, unknown>
): VendorKycSubmission {
  const payload = asJsonPayload(row.payload);
  const rawStatus = str(row.status ?? payload.status, 'pending').toLowerCase();
  const status: VendorKycStatus =
    rawStatus === 'verified' || rawStatus === 'rejected' || rawStatus === 'unverified'
      ? rawStatus
      : 'pending';
  const stallId = str(row.stall_id ?? payload.stallId);
  const stallName = str(row.stall_name ?? payload.stallName);
  const reviewedAtMs = num(row.reviewed_at_ms ?? payload.reviewedAtMs, 0);
  const reviewedBy = str(row.reviewed_by ?? payload.reviewedBy);
  const reviewNote = str(row.review_note ?? payload.reviewNote);

  return {
    vendorId: str(row.vendor_id ?? row.id ?? payload.vendorId),
    ...(stallId ? { stallId } : {}),
    vendorName: str(row.vendor_name ?? payload.vendorName),
    ...(stallName ? { stallName } : {}),
    phone: str(row.phone ?? payload.phone),
    ninLast4: str(row.nin_last4 ?? payload.ninLast4),
    shopPhotoUrl: str(row.shop_photo_url ?? payload.shopPhotoUrl),
    phoneVerified: bool(row.phone_verified ?? payload.phoneVerified, false),
    status,
    submittedAtMs: num(row.submitted_at_ms ?? payload.submittedAtMs, Date.now()),
    ...(reviewedAtMs > 0 ? { reviewedAtMs } : {}),
    ...(reviewedBy ? { reviewedBy } : {}),
    ...(reviewNote ? { reviewNote } : {}),
    ...(bool(row.archived ?? payload.archived, false) ? { archived: true } : {}),
    ...(num(payload.archivedAtMs, 0) || parseTimestampMs(row.archived_at)
      ? { archivedAtMs: num(payload.archivedAtMs, 0) || parseTimestampMs(row.archived_at) }
      : {}),
  };
}

export function serializeVendorKycRow(
  record: VendorKycSubmission
): Record<string, unknown> {
  const nowIso = new Date().toISOString();
  const submittedMs = Number(record.submittedAtMs) || Date.now();
  return {
    id: record.vendorId,
    vendor_id: record.vendorId,
    stall_id: record.stallId || null,
    vendor_name: record.vendorName || '',
    stall_name: record.stallName || null,
    phone: record.phone || '',
    nin_last4: record.ninLast4 || '',
    shop_photo_url: record.shopPhotoUrl || '',
    phone_verified: Boolean(record.phoneVerified),
    status: record.status,
    submitted_at_ms: Math.round(submittedMs),
    reviewed_at_ms: record.reviewedAtMs ? Math.round(record.reviewedAtMs) : null,
    reviewed_by: record.reviewedBy || null,
    review_note: record.reviewNote || null,
    ...(record.archived !== undefined ? { archived: Boolean(record.archived) } : {}),
    ...(record.archivedAtMs ? { archived_at: new Date(record.archivedAtMs).toISOString() } : {}),
    payload: record,
    created_at: new Date(submittedMs).toISOString(),
    updated_at: nowIso,
  };
}

export function normalizeNotificationRow(
  row: Record<string, unknown>
): AppNotification {
  const payload = asJsonPayload(row.payload);
  const createdAtMs =
    num(row.created_at_ms ?? payload.createdAtMs, 0) ||
    parseTimestampMs(row.created_at) ||
    Date.now();
  const rawDay = str(row.market_day ?? payload.marketDay, 'All');
  const marketDay: MarketDay | 'All' =
    rawDay === 'Eke' || rawDay === 'Orie' || rawDay === 'Afor' || rawDay === 'Nkwo'
      ? rawDay
      : 'All';
  const rawAudience = str(row.target_audience ?? payload.targetAudience, 'all');
  const targetAudience: NotificationTargetAudience =
    rawAudience === 'market' ||
    rawAudience === 'vendor_followers' ||
    rawAudience === 'product_watchers'
      ? rawAudience
      : 'all';
  const rawRole = str(row.target_role ?? payload.targetRole, '').toLowerCase();
  const targetRole: NotificationTargetRole | undefined =
    rawRole === 'admin' ||
    rawRole === 'owner' ||
    rawRole === 'vendor' ||
    rawRole === 'buyer' ||
    rawRole === 'all'
      ? (rawRole as NotificationTargetRole)
      : undefined;
  const rawReadBy = row.read_by_user_ids ?? payload.readByUserIds;
  const readByUserIds = Array.isArray(rawReadBy)
    ? Array.from(new Set(rawReadBy.map((x) => str(x)).filter(Boolean)))
    : [];

  return {
    id: str(row.id ?? payload.id),
    type: str(row.type ?? payload.type, 'admin_broadcast') as AppNotificationType,
    title: str(row.title ?? payload.title),
    message: str(row.message ?? payload.message),
    whatsappMessage: str(row.whatsapp_message ?? payload.whatsappMessage),
    vendorId: str(row.vendor_id ?? payload.vendorId),
    vendorName: str(row.vendor_name ?? payload.vendorName),
    vendorPhoto: str(row.vendor_photo ?? payload.vendorPhoto),
    vendorPhone: str(row.vendor_phone ?? payload.vendorPhone),
    stallId: str(row.stall_id ?? payload.stallId),
    stallSlug: str(row.stall_slug ?? payload.stallSlug),
    stallLocation: str(row.stall_location ?? payload.stallLocation),
    marketId: str(row.market_id ?? payload.marketId),
    marketName: str(row.market_name ?? payload.marketName),
    marketDay,
    stallItemId: str(row.stall_item_id ?? payload.stallItemId),
    productName: str(row.product_name ?? payload.productName),
    productPhoto: str(row.product_photo ?? payload.productPhoto),
    oldPrice: num(row.old_price ?? payload.oldPrice, 0),
    newPrice: num(row.new_price ?? payload.newPrice, 0),
    targetAudience,
    ...(targetRole ? { targetRole } : {}),
    ...(str(row.target_user_id ?? payload.targetUserId)
      ? { targetUserId: str(row.target_user_id ?? payload.targetUserId) }
      : {}),
    ...(str(row.target_phone ?? payload.targetPhone)
      ? { targetPhone: str(row.target_phone ?? payload.targetPhone) }
      : {}),
    ...(str(row.related_id ?? payload.relatedId)
      ? { relatedId: str(row.related_id ?? payload.relatedId) }
      : {}),
    ...(str(row.link_url ?? payload.linkUrl)
      ? { linkUrl: str(row.link_url ?? payload.linkUrl) }
      : {}),
    isRead: bool(row.is_read ?? payload.isRead, false),
    readByUserIds,
    ...(str(row.created_by ?? payload.createdBy)
      ? { createdBy: str(row.created_by ?? payload.createdBy) }
      : {}),
    sendApp: bool(row.send_app ?? payload.sendApp, true),
    sendWhatsapp: bool(row.send_whatsapp ?? payload.sendWhatsapp, false),
    appSentCount: num(row.app_sent_count ?? payload.appSentCount, 1),
    whatsappSentCount: num(row.whatsapp_sent_count ?? payload.whatsappSentCount, 0),
    groupedUpdateCount: num(row.grouped_update_count ?? payload.groupedUpdateCount, 1),
    dedupeKey: str(row.dedupe_key ?? payload.dedupeKey),
    createdAtMs,
    ownerId: str(row.owner_id ?? payload.ownerId),
  };
}

export function serializeNotificationRow(
  notif: AppNotification
): Record<string, unknown> {
  const createdAtMs = Math.round(Number(notif.createdAtMs) || Date.now());
  const readByUserIds = Array.isArray(notif.readByUserIds)
    ? Array.from(new Set(notif.readByUserIds.map((x) => str(x)).filter(Boolean)))
    : [];
  const enrichedPayload = {
    ...notif,
    targetRole: notif.targetRole || 'all',
    targetUserId: notif.targetUserId || '',
    targetPhone: notif.targetPhone || '',
    relatedId: notif.relatedId || '',
    linkUrl: notif.linkUrl || '',
    isRead: Boolean(notif.isRead),
    readByUserIds,
    createdBy: notif.createdBy || notif.ownerId || 'system',
    createdAtMs,
  };
  return {
    id: notif.id,
    type: notif.type,
    title: notif.title || '',
    message: notif.message || '',
    whatsapp_message: notif.whatsappMessage || '',
    vendor_id: notif.vendorId || '',
    vendor_name: notif.vendorName || '',
    vendor_photo: notif.vendorPhoto || '',
    vendor_phone: notif.vendorPhone || '',
    stall_id: notif.stallId || '',
    stall_slug: notif.stallSlug || '',
    stall_location: notif.stallLocation || '',
    market_id: notif.marketId || '',
    market_name: notif.marketName || '',
    market_day: notif.marketDay || 'All',
    stall_item_id: notif.stallItemId || '',
    product_name: notif.productName || '',
    product_photo: notif.productPhoto || '',
    old_price: Number(notif.oldPrice) || 0,
    new_price: Number(notif.newPrice) || 0,
    target_audience: notif.targetAudience || 'all',
    target_role: notif.targetRole || 'all',
    target_user_id: notif.targetUserId || '',
    target_phone: notif.targetPhone || '',
    related_id: notif.relatedId || '',
    link_url: notif.linkUrl || '',
    is_read: Boolean(notif.isRead),
    read_by_user_ids: readByUserIds,
    created_by: notif.createdBy || notif.ownerId || 'system',
    send_app: Boolean(notif.sendApp),
    send_whatsapp: Boolean(notif.sendWhatsapp),
    app_sent_count: Math.max(0, Math.round(Number(notif.appSentCount) || 0)),
    whatsapp_sent_count: Math.max(0, Math.round(Number(notif.whatsappSentCount) || 0)),
    grouped_update_count: Math.max(1, Math.round(Number(notif.groupedUpdateCount) || 1)),
    dedupe_key: notif.dedupeKey || '',
    created_at_ms: createdAtMs,
    owner_id: notif.ownerId || '',
    payload: enrichedPayload,
    created_at: new Date(createdAtMs).toISOString(),
  };
}

export async function upsertNotificationSafe(
  notif: AppNotification
): Promise<Record<string, unknown>[]> {
  return upsertResilient('notifications', serializeNotificationRow(notif));
}

export async function syncNotificationReadsToSupabase(
  notifs: AppNotification[],
  userKeys: string[]
): Promise<void> {
  if (!supabaseConfigured || !supabase || notifs.length === 0 || userKeys.length === 0) return;
  const cleanKeys = Array.from(new Set(userKeys.map((k) => k.trim()).filter(Boolean)));
  if (cleanKeys.length === 0) return;

  // 1) Try writing normalized read rows to notification_reads (best-effort if table exists)
  const primaryKey = cleanKeys[0];
  const readRows = notifs.map((n) => ({
    id: `nr_${n.id}_${primaryKey.replace(/[^a-zA-Z0-9_-]/g, '_')}`.slice(0, 180),
    notification_id: n.id,
    user_key: primaryKey,
    is_read: true,
    read_at: new Date().toISOString(),
  }));
  await upsertResilient('notification_reads', readRows, 'id').catch(() => {});

  // 2) Also update notifications.payload.readByUserIds + is_read so existing Supabase schema broadcasts UPDATE immediately
  for (const n of notifs.slice(0, 40)) {
    const mergedReadBy = Array.from(new Set([...(n.readByUserIds || []), ...cleanKeys]));
    const markSingleRead = Boolean(n.targetRole && n.targetRole !== 'all') || Boolean(n.isRead);
    const updatedNotif: AppNotification = {
      ...n,
      isRead: markSingleRead,
      readByUserIds: mergedReadBy,
    };
    const serialized = serializeNotificationRow(updatedNotif);
    await updateResilient('notifications', n.id, {
      is_read: serialized.is_read,
      read_by_user_ids: serialized.read_by_user_ids,
      payload: serialized.payload,
    }).catch(() => {});
  }
}

export function normalizeTransactionRow(
  row: Record<string, unknown>
): TransactionLedgerRecord {
  const payload = asJsonPayload(row.payload);
  const rawPay = str(row.payment_status ?? payload.paymentStatus, 'pending').toLowerCase();
  const paymentStatus: TransactionPaymentStatus =
    rawPay === 'held_escrow' ||
    rawPay === 'paid' ||
    rawPay === 'failed' ||
    rawPay === 'cancelled' ||
    rawPay === 'refunded'
      ? rawPay
      : 'pending';
  const rawPayout = str(row.payout_status ?? payload.payoutStatus, 'pending').toLowerCase();
  const payoutStatus: TransactionPayoutStatus =
    rawPayout === 'on_hold' ||
    rawPayout === 'released' ||
    rawPayout === 'not_applicable' ||
    rawPayout === 'cancelled'
      ? rawPayout
      : 'pending';
  const rawRefund = str(row.refund_status ?? payload.refundStatus, 'none').toLowerCase();
  const refundStatus: TransactionRefundStatus =
    rawRefund === 'requested' || rawRefund === 'refunded' || rawRefund === 'cancelled'
      ? rawRefund
      : 'none';
  const createdRaw = row.created_at ?? payload.createdAt;
  const createdAt =
    typeof createdRaw === 'string' && createdRaw.trim()
      ? createdRaw
      : new Date(parseTimestampMs(createdRaw) || Date.now()).toISOString();

  return {
    id: str(row.id ?? payload.id),
    orderId: str(row.order_id ?? payload.orderId),
    paystackReference: str(row.paystack_reference ?? payload.paystackReference),
    customer: str(row.customer ?? payload.customer),
    vendorId: str(row.vendor_id ?? payload.vendorId),
    grossAmount: num(row.gross_amount ?? payload.grossAmount, 0),
    deliveryFee: num(row.delivery_fee ?? payload.deliveryFee, 0),
    commission3Percent: num(row.commission_3_percent ?? payload.commission3Percent, 0),
    netVendorEarning: num(row.net_vendor_earning ?? payload.netVendorEarning, 0),
    paymentStatus,
    payoutStatus,
    refundStatus,
    createdAt,
    updatedAtMs: parseTimestampMs(row.updated_at ?? payload.updatedAtMs) || undefined,
    ...(bool(row.archived ?? payload.archived, false) ? { archived: true } : {}),
    ...(num(payload.archivedAtMs, 0) || parseTimestampMs(row.archived_at)
      ? { archivedAtMs: num(payload.archivedAtMs, 0) || parseTimestampMs(row.archived_at) }
      : {}),
  };
}

export function serializeTransactionRow(
  tx: TransactionLedgerRecord
): Record<string, unknown> {
  const cleanRef = normalizeCleanRef(tx.paystackReference);
  const createdIso = tx.createdAt
    ? new Date(parseTimestampMs(tx.createdAt) || Date.now()).toISOString()
    : new Date().toISOString();
  const nowIso = new Date().toISOString();

  return {
    id: tx.id,
    order_id: tx.orderId,
    paystack_reference: cleanRef || null,
    customer: tx.customer || '',
    vendor_id: tx.vendorId || '',
    gross_amount: Number(tx.grossAmount) || 0,
    delivery_fee: Number(tx.deliveryFee) || 0,
    commission_3_percent: Number(tx.commission3Percent) || 0,
    net_vendor_earning: Number(tx.netVendorEarning) || 0,
    payment_status: tx.paymentStatus,
    payout_status: tx.payoutStatus,
    refund_status: tx.refundStatus,
    ...(tx.archived !== undefined ? { archived: Boolean(tx.archived) } : {}),
    ...(tx.archivedAtMs ? { archived_at: new Date(tx.archivedAtMs).toISOString() } : {}),
    created_at: createdIso,
    updated_at: nowIso,
    payload: {
      ...tx,
      paystackReference: cleanRef,
      createdAt: createdIso,
    },
  };
}

export function buildTransactionLedgerFromOrder(order: Order): TransactionLedgerRecord {
  const productAmount = Math.max(
    0,
    Number(order.productPrice) ||
      Number(order.unitPrice || 0) * Math.max(1, Number(order.quantity || 1))
  );
  const deliveryFee = Math.max(0, Number(order.deliveryFee) || 0);
  const grossAmount = Math.max(0, Number(order.totalAmount) || productAmount + deliveryFee);
  const commission3Percent =
    order.paymentType === 'safe_pay'
      ? Math.max(0, Math.round((Number(order.safePayFee) || productAmount * 0.03) * 100) / 100)
      : 0;
  const netVendorEarning = Math.max(
    0,
    Math.round((productAmount - commission3Percent) * 100) / 100
  );

  let paymentStatus: TransactionPaymentStatus = 'pending';
  let payoutStatus: TransactionPayoutStatus = 'pending';
  let refundStatus: TransactionRefundStatus = 'none';

  const escrow = String(order.escrowStatus || '').toLowerCase();
  const orderStatus = String(order.status || '').toLowerCase();

  if (escrow === 'refunded' || orderStatus === 'refunded') {
    paymentStatus = 'refunded';
    payoutStatus = 'cancelled';
    refundStatus = 'refunded';
  } else if (escrow === 'released') {
    paymentStatus = 'paid';
    payoutStatus = 'released';
  } else if (escrow === 'held' || escrow === 'pending_release') {
    paymentStatus = 'held_escrow';
    payoutStatus = order.disputedAtMs ? 'on_hold' : 'pending';
    if (order.disputedAtMs) refundStatus = 'requested';
  } else if (orderStatus === 'cancelled') {
    paymentStatus = 'cancelled';
    payoutStatus = 'cancelled';
    refundStatus = 'cancelled';
  } else if (order.directPayStatus === 'paid' || order.paymentConfirmedByVendor || order.paidAtMs) {
    paymentStatus = 'paid';
    payoutStatus = order.paymentType === 'safe_pay' ? 'pending' : 'not_applicable';
  } else if (order.directPayStatus === 'fake_payment_reported') {
    paymentStatus = 'failed';
    payoutStatus = 'on_hold';
  }

  const createdMs = Number(order.snapshotTimestamp || order.paidAtMs || Date.now());
  return {
    id: `tx_order_${order.id}`,
    orderId: order.orderCode || order.id,
    paystackReference: '',
    customer: order.buyerName || order.buyerPhone || 'Customer',
    vendorId: order.vendorOwnerId || order.stallId || '',
    grossAmount,
    deliveryFee,
    commission3Percent,
    netVendorEarning,
    paymentStatus,
    payoutStatus,
    refundStatus,
    createdAt: new Date(createdMs).toISOString(),
    updatedAtMs: Date.now(),
  };
}



