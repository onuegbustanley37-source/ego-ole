import {
  AdminNotificationSettings,
  AppNotification,
  AppNotificationType,
  DEFAULT_ADMIN_NOTIFICATION_SETTINGS,
  DEFAULT_USER_NOTIFICATION_PREFERENCES,
  Market,
  MarketDay,
  NotificationChannelPrefs,
  Stall,
  UserNotificationPreferences,
} from '../types/market';

export const ONE_HOUR_MS = 60 * 60 * 1000;
export const SMART_WA_DAILY_LIMIT = 3;
export const PUBLIC_APP_URL = 'https://www.egooleapp.com.ng';

export function buildPublicAppUrl(pathOrUrl: string = '/'): string {
  const raw = (pathOrUrl || '').trim();
  if (!raw || raw === '/') {
    return `${PUBLIC_APP_URL}/`;
  }
  if (raw.startsWith('/')) {
    return `${PUBLIC_APP_URL}${raw}`;
  }
  try {
    const parsed = new URL(raw);
    return `${PUBLIC_APP_URL}${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return `${PUBLIC_APP_URL}/${raw.replace(/^\/+/, '')}`;
  }
}

export function getTodayIsoDate(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatNairaPlain(amount: number): string {
  const safe = Math.max(0, Math.round(Number(amount) || 0));
  return `N${safe.toLocaleString('en-NG')}`;
}

export function formatNairaSymbol(amount: number): string {
  const safe = Math.max(0, Math.round(Number(amount) || 0));
  return `₦${safe.toLocaleString('en-NG')}`;
}

export function formatTimeAgo(ms: number, now: number = Date.now()): string {
  const diff = Math.max(0, now - (Number(ms) || now));
  const sec = Math.floor(diff / 1000);
  if (sec < 45) return 'just now';
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min} ${min === 1 ? 'min' : 'mins'} ago`;
  const hrs = Math.floor(min / 60);
  if (hrs < 24) return `${hrs} ${hrs === 1 ? 'hr' : 'hrs'} ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days} ${days === 1 ? 'day' : 'days'} ago`;
  const weeks = Math.floor(days / 7);
  return `${weeks} ${weeks === 1 ? 'week' : 'weeks'} ago`;
}

export function buildStorePath(stallSlugOrId: string): string {
  const clean = (stallSlugOrId || '').trim();
  return clean ? `/stall/${clean}` : '/stalls';
}

export function buildStoreUrl(stallSlugOrId: string): string {
  return buildPublicAppUrl(buildStorePath(stallSlugOrId));
}

export function sanitizeNotificationPhotoUrl(raw?: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  if (trimmed.length <= 2048) return trimmed;
  return '';
}

export function formatStallLocationLabel(stall: Pick<Stall, 'areaName' | 'landmark' | 'marketName'>): string {
  const parts: string[] = [];
  if (stall.areaName?.trim()) parts.push(stall.areaName.trim());
  if (stall.landmark?.trim()) parts.push(stall.landmark.trim());
  const joined = parts.join(', ').slice(0, 150);
  return joined || stall.marketName || 'Market Stall';
}

export function isWithinOneHour(tsA: number, tsB: number = Date.now()): boolean {
  return Math.abs(tsB - tsA) <= ONE_HOUR_MS;
}

export function buildWhatsAppUpdateMessage(params: {
  vendorName: string;
  marketName: string;
  stallLocation?: string;
  updateLines: string[];
  storeUrl: string;
}): string {
  const headerLocation = [params.marketName, params.stallLocation]
    .filter((v) => v && v.trim().length > 0 && v.trim() !== params.marketName)
    .join(', ');
  const vendorLine = headerLocation
    ? `${params.vendorName} - ${headerLocation}`
    : `${params.vendorName} - ${params.marketName}`;
  const cleanLines = params.updateLines
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 8);

  return [
    'EGO OLE UPDATE 🛒',
    vendorLine,
    ...cleanLines,
    `Tap to view: ${params.storeUrl}`,
  ]
    .join('\n')
    .slice(0, 990);
}

export function appendUpdateLineToWhatsAppMessage(
  existingWaMsg: string,
  newLine: string,
  storeUrl: string
): string {
  const lines = existingWaMsg
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const withoutTap = lines.filter((l) => !l.toLowerCase().startsWith('tap to view:'));
  if (!withoutTap.includes(newLine.trim())) {
    withoutTap.push(newLine.trim());
  }
  withoutTap.push(`Tap to view: ${storeUrl}`);
  return withoutTap.join('\n').slice(0, 990);
}

export function getChannelKeyForType(
  type: AppNotificationType
): keyof NotificationChannelPrefs | null {
  switch (type) {
    case 'price_drop':
    case 'price_change':
      return 'priceDrops';
    case 'new_item':
    case 'new_vendor':
      return 'newItems';
    case 'out_of_stock':
    case 'back_in_stock':
      return 'stockUpdates';
    case 'location_change':
    case 'market_day_change':
      return 'locationChanges';
    case 'market_reminder':
      return 'marketDayReminders';
    case 'vendor_application':
    case 'stall_approved':
    case 'stall_rejected':
    case 'plan_payment_submitted':
    case 'plan_payment_approved':
    case 'plan_payment_rejected':
    case 'plan_expiring':
    case 'order_placed':
    case 'order_confirmed':
    case 'safepay_awaiting_confirmation':
    case 'safepay_paid_escrow':
    case 'order_out_for_delivery':
    case 'order_delivered':
    case 'delivery_confirmed':
    case 'payout_requested':
    case 'money_released':
    case 'escrow_refunded':
    case 'dispute_reported':
    case 'fake_payment_reported':
    case 'admin_broadcast':
    default:
      return null;
  }
}

export function isAdminWhatsappAllowedForType(
  type: AppNotificationType,
  settings: AdminNotificationSettings = DEFAULT_ADMIN_NOTIFICATION_SETTINGS
): boolean {
  switch (type) {
    case 'price_drop':
    case 'price_change':
      return settings.whatsappPriceDrops;
    case 'new_item':
    case 'new_vendor':
      return settings.whatsappNewItems;
    case 'out_of_stock':
    case 'back_in_stock':
      return settings.whatsappStockUpdates;
    case 'location_change':
    case 'market_day_change':
      return settings.whatsappLocationChanges;
    case 'market_reminder':
      return settings.whatsappMarketReminders;
    case 'order_placed':
    case 'order_confirmed':
    case 'safepay_awaiting_confirmation':
    case 'safepay_paid_escrow':
    case 'order_out_for_delivery':
    case 'order_delivered':
    case 'delivery_confirmed':
    case 'money_released':
    case 'escrow_refunded':
    case 'stall_approved':
    case 'stall_rejected':
      return true;
    case 'admin_broadcast':
      return settings.whatsappBroadcasts;
    default:
      return true;
  }
}

export function getNotificationTypeLabel(type: AppNotificationType): string {
  switch (type) {
    case 'price_drop':
      return 'Price Drop';
    case 'price_change':
      return 'Price Update';
    case 'new_item':
      return 'New Item';
    case 'new_vendor':
      return 'New Vendor';
    case 'vendor_application':
      return 'New Application';
    case 'stall_approved':
      return 'Stall Approved';
    case 'stall_rejected':
      return 'Application Rejected';
    case 'plan_payment_submitted':
      return 'Plan Payment';
    case 'plan_payment_approved':
      return 'Plan Activated';
    case 'plan_payment_rejected':
      return 'Payment Rejected';
    case 'plan_expiring':
      return 'Plan Expiring';
    case 'out_of_stock':
      return 'Out of Stock';
    case 'back_in_stock':
      return 'Back in Stock';
    case 'location_change':
      return 'Location Update';
    case 'market_day_change':
      return 'Market Day Change';
    case 'market_reminder':
      return '6AM Market Reminder';
    case 'order_placed':
      return 'New Order';
    case 'order_confirmed':
      return 'Order Confirmed';
    case 'safepay_awaiting_confirmation':
      return 'Safe Pay Pending';
    case 'safepay_paid_escrow':
      return 'Paid in Escrow';
    case 'order_out_for_delivery':
      return 'Out for Delivery';
    case 'order_delivered':
      return 'Delivered';
    case 'delivery_confirmed':
      return 'Delivery Confirmed';
    case 'payout_requested':
      return 'Payout Request';
    case 'money_released':
      return 'Money Released';
    case 'escrow_refunded':
      return 'Escrow Refunded';
    case 'dispute_reported':
      return 'Order Dispute';
    case 'fake_payment_reported':
      return 'Fake Payment Alert';
    case 'admin_broadcast':
      return 'EGO OLE Broadcast';
    default:
      return 'Market Update';
  }
}

export interface NotificationViewerIdentity {
  isAdmin: boolean;
  isAppOwner: boolean;
  vendorId?: string;
  vendorPhone?: string;
  vendorStallIds?: string[];
  actorIds?: string[];
  buyerPhone?: string;
  userReadKeys?: string[];
}

function normalizePhoneDigitsForMatch(raw?: string): string {
  const digits = (raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('234') && digits.length >= 13) {
    return `0${digits.slice(3, 13)}`;
  }
  if (digits.length === 10 && /^[789]/.test(digits)) {
    return `0${digits}`;
  }
  if (digits.startsWith('0') && digits.length >= 11) {
    return digits.slice(0, 11);
  }
  return digits;
}

export function computeViewerReadKeys(viewer: NotificationViewerIdentity): string[] {
  const keys = new Set<string>(viewer.userReadKeys || []);
  if (viewer.isAdmin || viewer.isAppOwner) {
    keys.add('role:admin');
  }
  if (viewer.vendorId) {
    keys.add(`vendor:${viewer.vendorId}`);
  }
  const vPhone = normalizePhoneDigitsForMatch(viewer.vendorPhone);
  if (vPhone) {
    keys.add(`phone:${vPhone}`);
  }
  const bPhone = normalizePhoneDigitsForMatch(viewer.buyerPhone);
  if (bPhone) {
    keys.add(`phone:${bPhone}`);
  }
  for (const actorId of viewer.actorIds || []) {
    if (actorId && actorId !== 'system') {
      keys.add(`actor:${actorId}`);
    }
  }
  return Array.from(keys);
}

const ADMIN_PRIVATE_TYPES = new Set<AppNotificationType>([
  'vendor_application',
  'plan_payment_submitted',
  'safepay_awaiting_confirmation',
  'payout_requested',
  'dispute_reported',
  'fake_payment_reported',
]);

const VENDOR_PRIVATE_TYPES = new Set<AppNotificationType>([
  'stall_approved',
  'stall_rejected',
  'plan_payment_approved',
  'plan_payment_rejected',
  'plan_expiring',
  'order_placed',
  'safepay_paid_escrow',
  'delivery_confirmed',
  'money_released',
]);

const BUYER_PRIVATE_TYPES = new Set<AppNotificationType>([
  'order_out_for_delivery',
  'order_delivered',
  'escrow_refunded',
]);

export function inferEffectiveTargetRole(
  notif: AppNotification
): 'admin' | 'owner' | 'vendor' | 'buyer' | 'all' {
  if (notif.targetRole) return notif.targetRole;
  if (ADMIN_PRIVATE_TYPES.has(notif.type)) return 'admin';
  if (VENDOR_PRIVATE_TYPES.has(notif.type)) return 'vendor';
  if (BUYER_PRIVATE_TYPES.has(notif.type)) return 'buyer';
  if (notif.type === 'order_confirmed') {
    return notif.targetPhone || (!notif.vendorId && notif.ownerId) ? 'buyer' : 'vendor';
  }
  // Legacy vendor application notifications saved with type 'new_vendor' and "Pending Review" title
  if (
    notif.type === 'new_vendor' &&
    (notif.id.startsWith('notif_vreq_') || /pending review/i.test(notif.title))
  ) {
    return 'admin';
  }
  // Legacy stall approval / rejection notifications
  if (
    notif.id.startsWith('notif_vapp_ok_') ||
    notif.id.startsWith('notif_vapp_rej_')
  ) {
    return 'vendor';
  }
  return 'all';
}

export function isPrivateNotificationType(notif: AppNotification): boolean {
  return inferEffectiveTargetRole(notif) !== 'all';
}

export function matchesSubscriberInterest(
  notif: AppNotification,
  prefs: UserNotificationPreferences,
  subscribedMarketDays: MarketDay[],
  favorites: string[]
): boolean {
  if (notif.type === 'admin_broadcast') {
    if (notif.targetAudience === 'all') return true;
    if (notif.targetAudience === 'market') {
      return (
        prefs.notifyMarketIds.includes(notif.marketId) ||
        (notif.marketDay !== 'All' && subscribedMarketDays.includes(notif.marketDay)) ||
        prefs.scope === 'all_markets'
      );
    }
    if (notif.targetAudience === 'vendor_followers') {
      return (
        prefs.followedVendorIds.includes(notif.vendorId) ||
        prefs.followedVendorIds.includes(notif.stallId) ||
        prefs.notifyVendorIds.includes(notif.vendorId) ||
        prefs.notifyVendorIds.includes(notif.stallId)
      );
    }
    return true;
  }

  if (notif.type === 'market_reminder') {
    if (notif.marketId && prefs.marketRemindersByMarketId[notif.marketId] === false) {
      return false;
    }
    if (notif.marketId && prefs.notifyMarketIds.includes(notif.marketId)) {
      return true;
    }
    if (notif.marketDay !== 'All' && subscribedMarketDays.includes(notif.marketDay)) {
      return true;
    }
    return prefs.scope === 'all_markets';
  }

  const followsVendor =
    (notif.vendorId && prefs.followedVendorIds.includes(notif.vendorId)) ||
    (notif.stallId && prefs.followedVendorIds.includes(notif.stallId)) ||
    (notif.vendorId && prefs.notifyVendorIds.includes(notif.vendorId)) ||
    (notif.stallId && prefs.notifyVendorIds.includes(notif.stallId));

  const watchesProduct =
    Boolean(notif.stallItemId) &&
    (prefs.savedProductIds.includes(notif.stallItemId) ||
      prefs.viewedProductIds.includes(notif.stallItemId) ||
      favorites.includes(notif.stallItemId));

  const followsMarket =
    (notif.marketId && prefs.notifyMarketIds.includes(notif.marketId)) ||
    (notif.marketDay !== 'All' && subscribedMarketDays.includes(notif.marketDay));

  if (followsVendor || watchesProduct || followsMarket) {
    return true;
  }

  // If user scope is 'all_markets' and notification wasn't locked to followers-only
  return prefs.scope === 'all_markets' && notif.targetAudience !== 'vendor_followers';
}

export function shouldUserSeeNotification(
  notif: AppNotification,
  viewer: NotificationViewerIdentity,
  prefs: UserNotificationPreferences,
  subscribedMarketDays: MarketDay[],
  favorites: string[]
): boolean {
  if (!notif.sendApp) return false;
  if (prefs.clearedNotificationIds.includes(notif.id)) return false;

  const role = inferEffectiveTargetRole(notif);

  if (role === 'admin' || role === 'owner') {
    if (!viewer.isAdmin && !viewer.isAppOwner) return false;
    if (role === 'owner' && !viewer.isAppOwner && !viewer.isAdmin) return false;
    return true;
  }

  if (role === 'vendor') {
    const viewerVendorSet = new Set<string>(
      [viewer.vendorId || '', ...(viewer.vendorStallIds || [])].filter(Boolean)
    );
    const viewerActorSet = new Set<string>((viewer.actorIds || []).filter(Boolean));
    const viewerPhone = normalizePhoneDigitsForMatch(viewer.vendorPhone);
    const notifTargetPhone = normalizePhoneDigitsForMatch(notif.targetPhone || notif.vendorPhone);

    const idMatch =
      (Boolean(notif.targetUserId) &&
        (viewerVendorSet.has(notif.targetUserId!) || viewerActorSet.has(notif.targetUserId!))) ||
      (Boolean(notif.vendorId) && viewerVendorSet.has(notif.vendorId)) ||
      (Boolean(notif.stallId) && viewerVendorSet.has(notif.stallId));

    const phoneMatch = Boolean(viewerPhone && notifTargetPhone && viewerPhone === notifTargetPhone);
    return idMatch || phoneMatch;
  }

  if (role === 'buyer') {
    const viewerActorSet = new Set<string>(
      (viewer.actorIds || []).filter((id) => Boolean(id) && id !== 'system')
    );
    const viewerPhones = new Set<string>(
      [
        normalizePhoneDigitsForMatch(viewer.buyerPhone),
        normalizePhoneDigitsForMatch(viewer.vendorPhone),
      ].filter(Boolean)
    );
    const notifTargetPhone = normalizePhoneDigitsForMatch(notif.targetPhone);

    const idMatch =
      (Boolean(notif.targetUserId) && viewerActorSet.has(notif.targetUserId!)) ||
      (Boolean(notif.ownerId) && notif.ownerId !== 'system' && viewerActorSet.has(notif.ownerId));
    const phoneMatch = Boolean(notifTargetPhone && viewerPhones.has(notifTargetPhone));
    return idMatch || phoneMatch;
  }

  // Public ('all') notification
  const chKey = getChannelKeyForType(notif.type);
  if (chKey && !prefs.app[chKey]) return false;

  return matchesSubscriberInterest(notif, prefs, subscribedMarketDays, favorites);
}

export function isNotificationReadForViewer(
  notif: AppNotification,
  viewer: NotificationViewerIdentity,
  localReadSet: Set<string>,
  serverReadNotifIds?: Set<string>
): boolean {
  if (localReadSet.has(notif.id)) return true;
  if (serverReadNotifIds?.has(notif.id)) return true;

  const viewerKeys = computeViewerReadKeys(viewer);
  const readBy = Array.isArray(notif.readByUserIds) ? notif.readByUserIds : [];
  if (viewerKeys.some((k) => readBy.includes(k))) {
    return true;
  }

  // Single-recipient / role-scoped notification can also honour top-level isRead
  const role = inferEffectiveTargetRole(notif);
  if (role !== 'all' && notif.isRead === true) {
    return true;
  }
  return false;
}

export function dedupeNotifications(list: AppNotification[]): AppNotification[] {
  const byId = new Map<string, AppNotification>();
  const byDedupe = new Map<string, string>();

  const sorted = [...list].sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
  for (const item of sorted) {
    if (!item?.id) continue;
    const dKey = (item.dedupeKey || '').trim();
    const existingId = byId.has(item.id)
      ? item.id
      : dKey && byDedupe.has(dKey)
        ? byDedupe.get(dKey)!
        : '';

    if (existingId) {
      const prev = byId.get(existingId)!;
      const mergedReadBy = Array.from(
        new Set([...(prev.readByUserIds || []), ...(item.readByUserIds || [])])
      );
      byId.set(existingId, {
        ...prev,
        isRead: Boolean(prev.isRead || item.isRead),
        readByUserIds: mergedReadBy,
        groupedUpdateCount: Math.max(prev.groupedUpdateCount || 1, item.groupedUpdateCount || 1),
      });
      continue;
    }

    byId.set(item.id, {
      ...item,
      readByUserIds: Array.isArray(item.readByUserIds) ? item.readByUserIds : [],
    });
    if (dKey) {
      byDedupe.set(dKey, item.id);
    }
  }

  return Array.from(byId.values()).sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
}

export function resolveNotificationRoute(
  notif: AppNotification,
  viewer: Pick<NotificationViewerIdentity, 'isAdmin' | 'isAppOwner' | 'vendorId'>
): string {
  if (notif.linkUrl && notif.linkUrl.startsWith('/')) {
    return notif.linkUrl;
  }
  const role = inferEffectiveTargetRole(notif);
  switch (notif.type) {
    case 'vendor_application':
      return '/ego-ole-owner-2026?tab=vendors';
    case 'plan_payment_submitted':
      return '/ego-ole-owner-2026?tab=payments';
    case 'safepay_awaiting_confirmation':
    case 'payout_requested':
    case 'dispute_reported':
    case 'fake_payment_reported':
      return '/ego-ole-owner-2026?tab=orders_disputes';
    case 'stall_approved':
    case 'stall_rejected':
    case 'plan_payment_approved':
    case 'plan_payment_rejected':
    case 'plan_expiring':
      return '/vendor/dashboard';
    case 'order_placed':
    case 'safepay_paid_escrow':
    case 'delivery_confirmed':
    case 'money_released':
      return '/vendor/dashboard?tab=orders';
    case 'order_out_for_delivery':
    case 'order_delivered':
    case 'escrow_refunded':
      return '/orders';
    case 'order_confirmed':
      if (role === 'vendor') return '/vendor/dashboard?tab=orders';
      if (role === 'admin' || role === 'owner') return '/ego-ole-owner-2026?tab=orders_disputes';
      return '/orders';
    case 'new_vendor':
      if (role === 'admin' && (viewer.isAdmin || viewer.isAppOwner)) {
        return '/ego-ole-owner-2026?tab=vendors';
      }
      if (role === 'vendor') return '/vendor/dashboard';
      return notif.stallSlug || notif.stallId
        ? `/stall/${notif.stallSlug || notif.stallId}`
        : '/stalls';
    case 'market_reminder':
      return notif.marketId ? `/market/${notif.marketId}` : '/markets';
    case 'price_drop':
    case 'price_change':
    case 'new_item':
    case 'out_of_stock':
    case 'back_in_stock':
    case 'location_change':
    case 'market_day_change':
      return notif.stallSlug || notif.stallId
        ? `/stall/${notif.stallSlug || notif.stallId}`
        : '/prices';
    case 'admin_broadcast':
      if (role === 'vendor' || viewer.vendorId) {
        return notif.stallSlug || notif.stallId ? `/stall/${notif.stallSlug || notif.stallId}` : '/vendor/dashboard';
      }
      return notif.stallSlug || notif.stallId
        ? `/stall/${notif.stallSlug || notif.stallId}`
        : '/markets';
    default:
      return notif.stallSlug || notif.stallId
        ? `/stall/${notif.stallSlug || notif.stallId}`
        : '/prices';
  }
}

export function shouldShowNotificationInApp(
  notif: AppNotification,
  prefs: UserNotificationPreferences,
  subscribedMarketDays: MarketDay[],
  favorites: string[],
  viewer?: NotificationViewerIdentity
): boolean {
  if (viewer) {
    return shouldUserSeeNotification(notif, viewer, prefs, subscribedMarketDays, favorites);
  }
  if (isPrivateNotificationType(notif)) return false;
  if (!notif.sendApp) return false;
  if (prefs.clearedNotificationIds.includes(notif.id)) return false;

  const chKey = getChannelKeyForType(notif.type);
  if (chKey && !prefs.app[chKey]) return false;

  return matchesSubscriberInterest(notif, prefs, subscribedMarketDays, favorites);
}

export function canDeliverWhatsAppToSubscriber(
  notif: AppNotification,
  prefs: UserNotificationPreferences,
  adminSettings: AdminNotificationSettings,
  subscribedMarketDays: MarketDay[],
  favorites: string[],
  todayYmd: string = getTodayIsoDate()
): { allowed: boolean; reason: string } {
  if (!notif.sendWhatsapp) {
    return { allowed: false, reason: 'WhatsApp channel disabled for this alert' };
  }
  if (!isAdminWhatsappAllowedForType(notif.type, adminSettings)) {
    return { allowed: false, reason: 'Admin turned off WhatsApp for this alert type' };
  }
  if (!prefs.whatsappOptIn || !prefs.whatsappNumber.replace(/\D/g, '')) {
    return { allowed: false, reason: 'User has not opted in with WhatsApp number' };
  }

  const chKey = getChannelKeyForType(notif.type);
  if (chKey && !prefs.whatsapp[chKey]) {
    return { allowed: false, reason: 'User turned off this WhatsApp category' };
  }

  if (!matchesSubscriberInterest(notif, prefs, subscribedMarketDays, favorites)) {
    return { allowed: false, reason: 'Outside user notification scope' };
  }

  // Daily cap enforcement (Max 3/day unless user selected 'all')
  if (prefs.whatsappFrequency === 'smart_limit') {
    const sentToday = prefs.waDailyDate === todayYmd ? prefs.waDailyCount : 0;
    if (sentToday >= SMART_WA_DAILY_LIMIT) {
      return { allowed: false, reason: 'Reached smart daily limit (3 WhatsApp messages/day)' };
    }
    if (notif.vendorId) {
      const lastVendorTs = prefs.lastVendorWaAt[notif.vendorId] || 0;
      if (lastVendorTs > 0 && isWithinOneHour(lastVendorTs, notif.createdAtMs)) {
        return { allowed: false, reason: 'Grouped into 1hr vendor WhatsApp window' };
      }
    }
  }

  return { allowed: true, reason: 'Eligible for WhatsApp delivery' };
}

export function parseUserNotificationPrefsJson(raw?: string | null): UserNotificationPreferences {
  if (!raw) return DEFAULT_USER_NOTIFICATION_PREFERENCES;
  try {
    const parsed = JSON.parse(raw) as Partial<UserNotificationPreferences>;
    return {
      ...DEFAULT_USER_NOTIFICATION_PREFERENCES,
      ...parsed,
      pushOptIn: Boolean(parsed.pushOptIn),
      pushToken: typeof parsed.pushToken === 'string' ? parsed.pushToken : '',
      pushProvider:
        parsed.pushProvider === 'fcm' || parsed.pushProvider === 'onesignal'
          ? parsed.pushProvider
          : 'webpush',
      app: {
        ...DEFAULT_USER_NOTIFICATION_PREFERENCES.app,
        ...(parsed.app || {}),
      },
      whatsapp: {
        ...DEFAULT_USER_NOTIFICATION_PREFERENCES.whatsapp,
        ...(parsed.whatsapp || {}),
      },
      marketRemindersByMarketId: parsed.marketRemindersByMarketId || {},
      followedVendorIds: Array.isArray(parsed.followedVendorIds) ? parsed.followedVendorIds : [],
      notifyVendorIds: Array.isArray(parsed.notifyVendorIds) ? parsed.notifyVendorIds : [],
      savedProductIds: Array.isArray(parsed.savedProductIds) ? parsed.savedProductIds : [],
      viewedProductIds: Array.isArray(parsed.viewedProductIds) ? parsed.viewedProductIds : [],
      notifyMarketIds: Array.isArray(parsed.notifyMarketIds) ? parsed.notifyMarketIds : [],
      readNotificationIds: Array.isArray(parsed.readNotificationIds) ? parsed.readNotificationIds : [],
      clearedNotificationIds: Array.isArray(parsed.clearedNotificationIds)
        ? parsed.clearedNotificationIds
        : [],
      lastVendorWaAt: parsed.lastVendorWaAt || {},
    };
  } catch {
    return DEFAULT_USER_NOTIFICATION_PREFERENCES;
  }
}

export function buildMarketReminderCopy(
  marketDay: MarketDay,
  marketsForDay: Market[],
  vendorCount: number
): { title: string; message: string; whatsappMessage: string } {
  const primaryMarket = marketsForDay[0];
  const marketLabel = primaryMarket ? primaryMarket.name : `${marketDay} Market`;
  const effectiveVendors = Math.max(1, vendorCount);
  const title = `Today na ${marketDay} Day!`;
  const message = `Today na ${marketDay} Day! ${marketLabel} don open. Check prices.`;
  const storeUrl = buildPublicAppUrl(`/markets?day=${marketDay}`);
  const whatsappMessage = [
    'EGO OLE MARKET DAY 🛒',
    `Today na ${marketDay} Day! ${marketLabel} don open (${effectiveVendors} active ${
      effectiveVendors === 1 ? 'vendor' : 'vendors'
    }).`,
    `Check prices: ${storeUrl}`,
  ].join('\n');

  return { title, message, whatsappMessage };
}

export function buildSeedNotifications(now: number = Date.now()): AppNotification[] {
  return [
    {
      id: 'notif_seed_1',
      type: 'price_drop',
      title: 'Price Drop: Fresh Tomatoes',
      message: 'Mama Nkechi dropped Fresh Tomatoes (Basket) from N5,000 to N4,200 at Eke Awka - Line B, Stall 12',
      whatsappMessage: [
        'EGO OLE UPDATE 🛒',
        'Mama Nkechi - Eke Awka, Line B, Stall 12',
        'Fresh Tomatoes: N5,000 -> N4,200',
        `Tap to view: ${PUBLIC_APP_URL}/stall/stall_mama_chi`,
      ].join('\n'),
      vendorId: 'vnd_seed_mama_chi',
      vendorName: 'Mama Chi Fresh Foodstuff',
      vendorPhoto: '',
      vendorPhone: '08034567890',
      stallId: 'stall_mama_chi',
      stallSlug: 'mama-chi-fresh-foodstuff',
      stallLocation: 'Eke Awka, Line B, Stall 12',
      marketId: 'mkt_eke_awka',
      marketName: 'Eke Awka',
      marketDay: 'Eke',
      stallItemId: 'si_1',
      productName: 'Fresh Tomatoes (Basket)',
      productPhoto: '',
      oldPrice: 5000,
      newPrice: 4200,
      targetAudience: 'all',
      sendApp: true,
      sendWhatsapp: true,
      appSentCount: 24,
      whatsappSentCount: 16,
      groupedUpdateCount: 1,
      dedupeKey: 'seed_price_drop_tomato',
      createdAtMs: now - 14 * 60 * 1000,
      ownerId: 'system_seed',
    },
    {
      id: 'notif_seed_2',
      type: 'new_item',
      title: 'New Item Added by Jossy Cakes',
      message: 'Jossy Cakes just add Velvet Cake Box (N8,500) for Eke Awka - Main Gate',
      whatsappMessage: [
        'EGO OLE UPDATE 🛒',
        'Jossy Cakes - Eke Awka, Main Gate',
        'New item: Velvet Cake Box (N8,500) just added!',
        `Tap to view: ${PUBLIC_APP_URL}/stall/jossy-cakes`,
      ].join('\n'),
      vendorId: 'vnd_seed_jossy',
      vendorName: 'Jossy Cakes',
      vendorPhoto: '',
      vendorPhone: '09116586105',
      stallId: 'stall_jossy_cakes',
      stallSlug: 'jossy-cakes',
      stallLocation: 'Eke Awka, Main Gate',
      marketId: 'mkt_eke_awka',
      marketName: 'Eke Awka',
      marketDay: 'Eke',
      stallItemId: 'si_jossy_1',
      productName: 'Fresh Cake Box',
      productPhoto: '',
      oldPrice: 0,
      newPrice: 8500,
      targetAudience: 'all',
      sendApp: true,
      sendWhatsapp: true,
      appSentCount: 19,
      whatsappSentCount: 11,
      groupedUpdateCount: 1,
      dedupeKey: 'seed_new_item_jossy',
      createdAtMs: now - 52 * 60 * 1000,
      ownerId: 'system_seed',
    },
  ];
}
