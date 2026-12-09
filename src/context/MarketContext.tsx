import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  ITEM_CATEGORIES,
  resolveMarketCity,
  SE_CITY_FILTERS,
  SE_CITY_STATE_MAP,
  SEED_ITEMS,
  SEED_MARKETS,
  SEED_PRICES,
  SEED_STALLS,
  SEED_STALL_ITEMS,
  STATE_LGAS,
} from '../data/igboMarkets';
import {
  buildCategoryDirectory,
  formatCategoryDisplay,
  normalizeCategoryKey,
  SuggestedCategorySummary,
} from '../lib/categoryUtils';
import { rankCheapestItems, RankedItemOffer } from '../lib/cheapestEngine';
import { getEffectiveVendorTown } from '../lib/deliveryUtils';
import {
  auth,
  db,
  firebaseInitialized,
  googleProvider,
  handleFirestoreError,
  logFirestoreListenerError,
  OperationType,
  testConnection,
  waitForAuthenticatedUser,
} from '../lib/firebase';
import { getMarketDayForDate, isMarketOpenOnDay, MARKET_DAYS } from '../lib/igboCalendar';
import { MARKET_DAY_META_IDS } from '../lib/trendingMedia';
import {
  generatePinSalt,
  hashPinWithSalt,
  hashSecretWithSalt,
  isValidAdminEmail,
  isValidAdminPassword,
  isValidNigerianPhone,
  isValidPhoneAdminSecret,
  isValidPin,
  isValidTenPlusPhone,
  makeAdminAccountDocId,
  makeVendorDocId,
  normalizeAdminEmail,
  normalizeNigerianPhone,
  normalizeVendorPhone,
  verifyPinHash,
  verifySecretHash,
} from '../lib/phoneAuth';
import {
  addDaysToYmd,
  diffYmdDays,
  getLocalYmdDate,
  makeEmailAdminDocId,
  makeSafeId,
  makeStallSlug,
  SUPER_ADMIN_EMAIL,
} from '../lib/utils';
import {
  formatProductPriceDisplay,
  MISSING_PRICE_ERROR_MSG,
  normalizeVariants,
} from '../lib/pricingUtils';
import {
  AdminCredentialSession,
  AdminEmailInfo,
  AdminRoleRecord,
  Advert,
  ADVERT_DEFAULT_DURATION_DAYS,
  AdvertPosition,
  AdvertStatus,
  CartItem,
  CategoryRecord,
  DEFAULT_ADVERT_MONTHLY_PRICE,
  DEFAULT_MARKET_DAY_PICTURES_CONFIG,
  DEFAULT_PAYMENT_SETTINGS,
  DEFAULT_TRENDING_HERO_CONFIG,
  ItemCategory,
  Market,
  MarketDay,
  MarketDayPicturesConfig,
  MarketItem,
  Order,
  OrderDeliveryStatus,
  OrderDeliveryType,
  OrderEscrowStatus,
  OrderPaymentType,
  OrderPriceStatus,
  PaymentSettings,
  PlanPayment,
  PlanPricingOverrides,
  PriceAlert,
  PriceEntry,
  ProductPriceVariant,
  ProductPricingMode,
  SECity,
  SECityFilter,
  SEState,
  Stall,
  StallItem,
  StallLocationType,
  TrendingHeroConfig,
  VendorAccount,
  VendorOnboardingRequest,
  VendorPlanId,
  VendorPlanSubscription,
  AnalyticsEvent,
  AdminNotificationSettings,
  AppNotification,
  AppNotificationType,
  DEFAULT_ADMIN_NOTIFICATION_SETTINGS,
  DEFAULT_USER_NOTIFICATION_PREFERENCES,
  NotificationTargetAudience,
  UserNotificationPreferences,
  VendorPayoutBankDetails,
  AdminInvite,
  ManagedAdminItem,
} from '../types/market';
import {
  ADMIN_INVITE_DURATION_MS,
  formatAdminDate,
  generateInviteToken,
  sendAdminInviteEmail,
} from '../lib/adminInvites';
import {
  buildBuyerDisputeMessage,
  createAndSavePriceSnapshot,
  generateEgoOrderId,
} from '../lib/orderSnapshot';
import {
  DEFAULT_PUSH_SETTINGS_CONFIG,
  PushSettingsConfig,
} from '../types/market';
import {
  appendUpdateLineToWhatsAppMessage,
  buildMarketReminderCopy,
  buildPublicAppUrl,
  buildSeedNotifications,
  buildStoreUrl,
  buildWhatsAppUpdateMessage,
  canDeliverWhatsAppToSubscriber,
  formatNairaPlain,
  formatStallLocationLabel,
  getTodayIsoDate,
  isAdminWhatsappAllowedForType,
  isWithinOneHour,
  ONE_HOUR_MS,
  parseUserNotificationPrefsJson,
  sanitizeNotificationPhotoUrl,
  shouldShowNotificationInApp,
} from '../lib/notifications';
import {
  ensurePushServiceWorker,
  fetchPublicPushConfig,
  saveAdminPushConfigToServer,
  sendServerPushNotification,
  subscribeToWebPushAndSave,
  togglePushSubscriptionEnabled,
} from '../lib/pushNotifications';
import {
  computeVendorPlanStatus,
  EGO_OLE_PLANS,
  getPlanFromCatalog,
  getVendorExpiryBannerState,
  getVendorNameCode,
  normalizeVendorPlan,
  parseVendorPlansCatalogJson,
  resolvePaymentSettings,
  VendorExpiryAlertLevel,
  VendorExpiryBannerState,
  VendorPlanDefinition,
} from '../lib/vendorPlans';

export type ThemeMode = 'dark' | 'light';

export interface TriggeredAlertNotification {
  id: string;
  title: string;
  body: string;
  kind: 'price_drop' | 'market_day' | 'plan_expiry';
  level?: VendorExpiryAlertLevel;
}

export interface SubmitVendorOnboardingPayload {
  name: string;
  phone: string;
  pin?: string;
  city?: SECity;
  state?: SEState;
  marketId?: string;
  marketName?: string;
  unlistedMarketName?: string;
  stallName?: string;
  marketOrStall?: string;
  whatTheySell: string;
  categories?: ItemCategory[];
  stallImage?: string;
}

export interface SubmitVendorOnboardingResult {
  request: VendorOnboardingRequest;
  vendor: VendorAccount;
  stall: Stall;
  pinUsed: string;
  autoCreatedAccount: boolean;
}

interface MarketContextValue {
  user: User | null;
  currentVendor: VendorAccount | null;
  activeAdminAccount: AdminCredentialSession | null;
  adminEmailInfo: AdminEmailInfo;
  adminResetNotice: string | null;
  setAdminResetNotice: (notice: string | null) => void;
  activeActorId: string | null;
  vendors: VendorAccount[];
  authReady: boolean;
  isAppOwner: boolean;
  isAdmin: boolean;
  adminViewMode: 'admin' | 'buyer' | 'vendor';
  setAdminViewMode: (mode: 'admin' | 'buyer' | 'vendor') => void;
  logoutAdmin: () => Promise<void>;
  adminPhoneClaimed: boolean;
  authModalOpen: boolean;
  setAuthModalOpen: (open: boolean) => void;
  theme: ThemeMode;
  toggleTheme: () => void;

  selectedCity: SECityFilter;
  setSelectedCity: (city: SECityFilter) => void;
  selectedState: SEState | 'All';
  setSelectedState: (state: SEState | 'All') => void;
  selectedLga: string;
  setSelectedLga: (lga: string) => void;

  todayMarketDay: MarketDay;
  markets: Market[];
  pendingMarkets: Market[];
  items: MarketItem[];
  stalls: Stall[];
  stallItems: StallItem[];
  prices: PriceEntry[];
  rankedItems: RankedItemOffer[];
  allCategories: string[];
  officialCategories: string[];
  suggestedCategories: SuggestedCategorySummary[];
  resolveCategory: (raw: string) => string;

  favorites: string[];
  toggleFavorite: (itemId: string) => Promise<void>;
  subscribedMarketDays: MarketDay[];
  toggleMarketDaySubscription: (day: MarketDay) => Promise<void>;
  notifyHour: number;
  setNotifyHour: (hour: number) => Promise<void>;

  alerts: PriceAlert[];
  triggeredAlerts: TriggeredAlertNotification[];
  vendorExpiryBanner: VendorExpiryBannerState;
  unreadExpiryAlertCount: number;
  markExpiryAlertRead: () => void;
  createAlert: (alert: Omit<PriceAlert, 'id' | 'ownerId'>) => Promise<void>;
  toggleAlert: (alertId: string, enabled: boolean) => Promise<void>;
  removeAlert: (alertId: string) => Promise<void>;

  notificationPermission: NotificationPermission | 'unsupported';
  isPushEnabledForUser: boolean;
  pushSettings: PushSettingsConfig;
  updatePushSettings: (
    payload: PushSettingsConfig & { onesignalRestApiKey?: string; clearOneSignalRestApiKey?: boolean }
  ) => Promise<PushSettingsConfig>;
  requestBrowserNotifications: () => Promise<boolean>;
  enablePushNotifications: () => Promise<boolean>;
  disablePushNotifications: () => Promise<void>;
  sendTestPushNotification: () => Promise<void>;

  enterVendorWithPhone: (phone: string) => Promise<{ vendor: VendorAccount; isNew: boolean }>;
  signUpWithPhonePin: (payload: {
    brandName: string;
    phone: string;
    pin: string;
    confirmPin: string;
  }) => Promise<VendorAccount>;
  signInWithPhonePin: (payload: {
    phone: string;
    pin: string;
    requireAdmin?: boolean;
  }) => Promise<VendorAccount>;
  setupFirstAdminPhonePin: (payload: {
    brandName: string;
    phone: string;
    pin: string;
    confirmPin: string;
  }) => Promise<VendorAccount>;
  signInWithAdminEmailPassword: (payload: {
    email: string;
    password: string;
  }) => Promise<AdminCredentialSession>;
  createOrResetAdminEmailAccount: (payload: {
    email: string;
    password: string;
    displayName?: string;
  }) => Promise<AdminCredentialSession>;
  activateAdminSession: (session: AdminCredentialSession) => void;
  signInWithGoogleAdmin: () => Promise<void>;
  adminInvites: AdminInvite[];
  managedAdmins: ManagedAdminItem[];
  createAdminInvite: (payload: {
    email: string;
    name: string;
  }) => Promise<{ token: string; inviteUrl: string; emailSent: boolean }>;
  createAdminByPhone: (payload: {
    fullName: string;
    phone: string;
    password: string;
    role?: 'admin';
  }) => Promise<VendorAccount>;
  revokeAdminInvite: (tokenOrId: string) => Promise<void>;
  deleteAdminInvite: (tokenOrId: string) => Promise<void>;
  removeAdmin: (email: string) => Promise<void>;
  acceptAdminInvite: (payload: {
    token: string;
    password: string;
    displayName?: string;
  }) => Promise<AdminCredentialSession>;
  getAdminInviteByToken: (token: string) => Promise<AdminInvite | null>;
  adminResetVendorPin: (vendorId: string, newPin: string) => Promise<void>;
  adminBulkResetVendorPins: (vendorIds: string[]) => Promise<{ count: number }>;
  resetPinWithNameCode: (payload: {
    phone: string;
    nameCode: string;
    newPin: string;
    confirmPin: string;
    requireAdmin?: boolean;
  }) => Promise<void>;
  adminCreateVendorAccount: (payload: {
    brandName: string;
    phone: string;
    pin: string;
  }) => Promise<VendorAccount>;
  adminSetVendorStatus: (vendorId: string, status: 'active' | 'suspended') => Promise<void>;
  signOutUser: () => Promise<void>;

  saveVendorStall: (payload: {
    stallId?: string;
    vendorName: string;
    stallName: string;
    phone: string;
    marketId: string;
    image: string;
    profileImage?: string;
    areaName?: string;
    landmark?: string;
    latitude?: number;
    longitude?: number;
    showExactLocation?: boolean;
    isHomeBased?: boolean;
    locationType?: StallLocationType;
    customState?: SEState;
    customLga?: string;
    townOrMarket?: string;
    pickupAvailable?: boolean;
    pickupLocation?: string;
    deliveryInTownEnabled?: boolean;
    deliveryInTownFee?: number;
    deliveryInStateEnabled?: boolean;
    deliveryInStateFee?: number;
    deliveryOtherSEEnabled?: boolean;
    deliveryOtherSEFee?: number;
    deliveryNote?: string;
    unlistedMarket?: {
      name: string;
      state: SEState;
      lga: string;
      marketDay: MarketDay;
      location?: string;
    };
    description: string;
    categories: ItemCategory[];
  }) => Promise<string>;

  approvePendingMarket: (
    marketId: string,
    edits?: {
      name?: string;
      state?: SEState;
      lga?: string;
      marketDay?: MarketDay;
      marketDays?: MarketDay[];
      isDaily?: boolean;
      location?: string;
      image?: string;
      gallery?: string[];
    }
  ) => Promise<void>;
  updateAdminMarket: (
    marketId: string,
    updates: {
      name: string;
      state: SEState;
      lga: string;
      marketDays: MarketDay[];
      isDaily: boolean;
      location: string;
      image?: string;
      gallery?: string[];
    }
  ) => Promise<Market>;
  rejectPendingMarket: (marketId: string) => Promise<void>;

  vendorPlan: VendorPlanSubscription | null;
  vendorPlans: VendorPlanSubscription[];
  selectVendorPlan: (payload: {
    planId: VendorPlanId;
    planName: string;
    planPrice: string;
  }) => Promise<VendorPlanSubscription | null>;
  paymentSettings: PaymentSettings;
  updatePaymentSettings: (payload: PaymentSettings) => Promise<PaymentSettings>;
  trendingHero: TrendingHeroConfig;
  updateTrendingHero: (payload: TrendingHeroConfig) => Promise<TrendingHeroConfig>;
  marketDayPictures: MarketDayPicturesConfig;
  updateMarketDayPicture: (day: MarketDay, imageUrl: string) => Promise<string>;
  analyticsEvents: AnalyticsEvent[];
  recordAnalyticsEvent: (event: Omit<AnalyticsEvent, 'id' | 'timestamp'>) => void;
  planPricingOverrides: Partial<PlanPricingOverrides> | null;
  vendorPlanDefinitions: VendorPlanDefinition[];
  saveVendorPlanDefinition: (plan: VendorPlanDefinition) => Promise<VendorPlanDefinition[]>;
  deleteVendorPlanDefinition: (planId: string) => Promise<VendorPlanDefinition[]>;
  planPayments: PlanPayment[];
  activePlanModalPlan: VendorPlanDefinition | null;
  openPlanPaymentModal: (planId: VendorPlanId) => void;
  closePlanPaymentModal: () => void;
  activateStarterPlan: (planId?: VendorPlanId) => Promise<VendorPlanSubscription | null>;
  submitBankTransferPlanPayment: (payload: {
    planId: VendorPlanId;
    senderName: string;
    amount: number;
    reference?: string;
    proofImage: string;
  }) => Promise<PlanPayment>;
  completePaystackPlanPayment: (payload: {
    planId: VendorPlanId;
    reference: string;
    senderName?: string;
  }) => Promise<PlanPayment>;
  adminConfirmPlanPayment: (paymentId: string) => Promise<void>;
  adminRejectPlanPayment: (paymentId: string) => Promise<void>;
  adminApproveAllPendingPayments: () => Promise<{ count: number }>;

  updateStallPictures: (payload: {
    stallId: string;
    image: string;
    profileImage: string;
  }) => Promise<void>;

  saveStallItem: (payload: {
    stallItemId?: string;
    stallId: string;
    itemId?: string;
    itemName: string;
    category: ItemCategory;
    unit: string;
    price: number;
    previousPrice: number;
    priceVaries?: boolean;
    pricingMode?: ProductPricingMode;
    minPrice?: number;
    maxPrice?: number;
    priceRangeNote?: string;
    priceVariants?: ProductPriceVariant[];
    inStock?: boolean;
    qty: number;
    photo: string;
    extraPhotos?: string[];
    tags?: string[];
    description?: string;
    availableDays: MarketDay[];
    aiRedesigned?: boolean;
  }) => Promise<void>;

  deleteVendorStallItem: (stallItemId: string) => Promise<void>;
  updateProductPhoto: (
    stallItemId: string,
    photo: string,
    extraPhotos?: string[]
  ) => Promise<void>;
  adminUpdateProductPhoto: (stallItemId: string, photo: string) => Promise<void>;

  approveCategory: (categoryName: string) => Promise<void>;
  renameCategory: (oldName: string, newName: string) => Promise<void>;
  mergeCategories: (sourceNames: string[], targetName: string) => Promise<void>;

  setStallApproval: (stallId: string, approvalStatus: 'approved' | 'rejected') => Promise<void>;
  setStallPictureHidden: (stallId: string, hidden: boolean) => Promise<void>;
  setStallItemHidden: (stallItemId: string, hidden: boolean) => Promise<void>;
  adminSetStallSuspended: (stallId: string, suspended: boolean) => Promise<void>;
  adminDeleteStall: (stallId: string) => Promise<void>;

  vendorRequests: VendorOnboardingRequest[];
  submitVendorOnboardingRequest: (
    payload: SubmitVendorOnboardingPayload
  ) => Promise<SubmitVendorOnboardingResult>;
  approveVendorOnboardingRequest: (requestId: string) => Promise<void>;
  rejectVendorOnboardingRequest: (requestId: string) => Promise<void>;

  orders: Order[];
  createOrder: (payload: {
    stall: Stall;
    item: StallItem;
    quantity: number;
    paymentType: OrderPaymentType;
    buyerName: string;
    buyerPhone: string;
    deliveryType?: OrderDeliveryType;
    deliveryFee?: number;
    buyerState?: SEState;
    buyerTown?: string;
    buyerAddress?: string;
    deliveryNote?: string;
    orderCode?: string;
    variantLabel?: string;
    priceStatus?: OrderPriceStatus;
    deliveryOption?: string;
    paidAtMs?: number;
    snapshotTimestamp?: number;
  }) => Promise<Order>;
  recordWhatsAppInquiryOrder: (payload: {
    orderCode: string;
    stallId: string;
    stallName: string;
    vendorName?: string;
    vendorPhone: string;
    vendorOwnerId?: string;
    vendorState?: string;
    vendorTown?: string;
    stallItemId: string;
    itemId?: string;
    itemName: string;
    sizeLabel: string;
    unitPrice: number;
    quantity: number;
    deliveryType?: OrderDeliveryType;
    deliveryFee?: number;
    deliveryOption?: string;
    buyerState?: string;
    buyerTown?: string;
    buyerAddress?: string;
    deliveryNote?: string;
    timestampMs?: number;
  }) => Promise<Order>;
  vendorRespondToOrder: (payload: {
    orderId: string;
    action: 'confirm' | 'price_changed';
    deliveryOption?: string;
  }) => Promise<void>;
  vendorMarkOrderDelivered: (orderId: string) => Promise<void>;
  buyerConfirmDelivery: (orderId: string) => Promise<void>;
  buyerReportOrderIssue: (orderId: string, reason: string) => Promise<void>;
  adminResolveOrderDispute: (
    orderId: string,
    resolution: 'release_to_vendor' | 'keep_on_hold' | 'refund_cancelled'
  ) => Promise<void>;

  myVendorPayoutBank: VendorPayoutBankDetails | null;
  saveVendorPayoutBank: (payload: VendorPayoutBankDetails) => Promise<VendorPayoutBankDetails>;

  alertsDrawerOpen: boolean;
  setAlertsDrawerOpen: (open: boolean) => void;

  cart: CartItem[];
  cartCount: number;
  cartDrawerOpen: boolean;
  setCartDrawerOpen: (open: boolean) => void;
  addToCart: (stall: Stall, item: StallItem, quantity?: number, variant?: ProductPriceVariant) => void;
  updateCartQuantity: (stallItemId: string, quantity: number) => void;
  removeFromCart: (stallItemId: string) => void;
  clearCart: () => void;

  adverts: Advert[];
  advertMonthlyPrice: number;
  updateAdvertMonthlyPrice: (price: number) => Promise<number>;
  saveAdvert: (payload: {
    advertId?: string;
    advertiserName: string;
    imageUrl: string;
    linkOrWhatsapp?: string;
    position: AdvertPosition;
    startDate: string;
    endDate: string;
    status?: AdvertStatus;
    monthlyPrice?: number;
    amountPaid?: number;
  }) => Promise<string>;
  confirmAdvertPayment: (advertId: string) => Promise<number>;
  renewAdvertOneMonth: (advertId: string) => Promise<number>;
  toggleAdvertStatus: (advertId: string, status: AdvertStatus) => Promise<void>;
  deleteAdvert: (advertId: string) => Promise<void>;

  notifications: AppNotification[];
  visibleNotifications: AppNotification[];
  unreadNotificationCount: number;
  userNotificationPrefs: UserNotificationPreferences;
  adminNotificationSettings: AdminNotificationSettings;
  subscriberCountStats: { total: number; whatsappOptedIn: number };
  updateUserNotificationPrefs: (patch: Partial<UserNotificationPreferences>) => Promise<void>;
  updateAdminNotificationSettings: (patch: Partial<AdminNotificationSettings>) => Promise<void>;
  toggleFollowVendor: (vendorOrStallId: string) => Promise<void>;
  toggleNotifyVendor: (vendorOrStallId: string) => Promise<void>;
  toggleSaveProduct: (stallItemId: string) => Promise<void>;
  recordProductView: (stallItemId: string) => void;
  toggleMarketNotifyMe: (marketId: string, marketDay?: MarketDay) => Promise<void>;
  toggleMarketReminder: (marketId: string, enabled?: boolean) => Promise<void>;
  markNotificationRead: (notifId: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  clearAllNotifications: () => Promise<void>;
  getNotificationPhotos: (notif: AppNotification) => { vendorPhoto: string; productPhoto: string };
  sendAdminNotificationBroadcast: (payload: {
    targetAudience: NotificationTargetAudience;
    marketId?: string;
    stallId?: string;
    title: string;
    message: string;
    sendApp: boolean;
    sendPush?: boolean;
    sendWhatsapp: boolean;
  }) => Promise<AppNotification>;
}

const MarketContext = createContext<MarketContextValue | null>(null);

const LOCAL_PREFS_KEY = 'ego_ole_prefs_v1';
const LOCAL_ALERTS_KEY = 'ego_ole_alerts_v1';
const LOCAL_ORDERS_KEY = 'ego_ole_recent_orders_v1';
const LOCAL_CART_KEY = 'ego_ole_cart_v1';
const PENDING_VENDOR_PLAN_KEY = 'ego_ole_pending_vendor_plan_v1';
const PENDING_PLAN_MODAL_KEY = 'ego_ole_pending_plan_modal_v1';
const SELECTED_VENDOR_PLAN_KEY = 'ego_ole_vendor_plan_v1';
const VENDOR_SESSION_KEY = 'ego_ole_vendor_session_v1';
const ADMIN_SESSION_KEY = 'ego_ole_admin_session_v1';
const VENDOR_EXPIRY_ALERT_READ_KEY = 'ego_ole_expiry_alert_read_v1';
const LOCAL_VENDOR_PLANS_CONFIG_KEY = 'ego_ole_vendor_plan_definitions_v1';
const LOCAL_NOTIFICATIONS_KEY = 'ego_ole_notifications_v1';
const LOCAL_USER_NOTIF_PREFS_KEY = 'ego_ole_user_notif_prefs_v1';
const LOCAL_ADMIN_NOTIF_SETTINGS_KEY = 'ego_ole_admin_notif_settings_v1';
const LOCAL_PUSH_SETTINGS_KEY = 'ego_ole_push_settings_v1';
const LOCAL_GUEST_SUBSCRIBER_ID_KEY = 'ego_ole_guest_subscriber_id_v1';
const LOCAL_NOTIF_PHOTOS_KEY = 'ego_ole_notif_photos_v1';
const LOCAL_LAST_REMINDER_KEY = 'ego_ole_last_market_reminder_v1';
const LOCAL_VENDORS_KEY = 'ego_ole_local_vendors_v1';
const LOCAL_VENDOR_AUTH_KEY = 'ego_ole_local_vendor_auth_v1';
const LOCAL_STALLS_KEY = 'ego_ole_local_stalls_v1';
const LOCAL_STALL_ITEMS_KEY = 'ego_ole_local_stall_items_v1';
const LOCAL_VENDOR_REQS_KEY = 'ego_ole_local_vendor_reqs_v1';
const LOCAL_MARKETS_KEY = 'ego_ole_local_markets_v1';
const LOCAL_ADMIN_ACCOUNTS_KEY = 'ego_ole_local_admin_accounts_v1';

function readLocalJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeLocalJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}
const ALL_NOTIFICATION_TYPES: AppNotificationType[] = [
  'price_drop',
  'price_change',
  'new_item',
  'out_of_stock',
  'back_in_stock',
  'location_change',
  'market_day_change',
  'market_reminder',
  'new_vendor',
  'order_placed',
  'order_confirmed',
  'admin_broadcast',
];

function getOrCreateGuestSubscriberId(): string {
  try {
    const existing = localStorage.getItem(LOCAL_GUEST_SUBSCRIBER_ID_KEY);
    if (existing && /^[a-zA-Z0-9_-]{4,80}$/.test(existing)) return existing;
    const created = `sub_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    localStorage.setItem(LOCAL_GUEST_SUBSCRIBER_ID_KEY, created);
    return created;
  } catch {
    return `sub_guest_${Math.random().toString(36).slice(2, 8)}`;
  }
}

function readPersistedVendorSession(): VendorAccount | null {
  try {
    const raw = localStorage.getItem(VENDOR_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<VendorAccount>;
    if (
      parsed &&
      typeof parsed.id === 'string' &&
      /^vnd_[0-9]{10,15}$/.test(parsed.id) &&
      typeof parsed.phone === 'string' &&
      parsed.phone.length >= 10 &&
      (parsed.role === 'vendor' || parsed.role === 'admin') &&
      parsed.status !== 'suspended'
    ) {
      return {
        id: parsed.id,
        brandName:
          typeof parsed.brandName === 'string' && parsed.brandName.trim()
            ? parsed.brandName.trim()
            : `Vendor ${parsed.phone.slice(-4)}`,
        phone: parsed.phone,
        role: parsed.role === 'admin' ? 'admin' : 'vendor',
        status: 'active',
        ownerId: typeof parsed.ownerId === 'string' ? parsed.ownerId : parsed.id,
        pinResetCount: Number(parsed.pinResetCount) || 0,
        currentPlan: parsed.currentPlan,
        planExpiresAt: parsed.planExpiresAt,
        productLimit: parsed.productLimit,
      };
    }
  } catch {
    // ignore
  }
  return null;
}

function readPersistedAdminSession(): AdminCredentialSession | null {
  try {
    const raw = localStorage.getItem(ADMIN_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AdminCredentialSession>;
    if (
      parsed &&
      typeof parsed.id === 'string' &&
      parsed.id.length >= 2 &&
      typeof parsed.email === 'string' &&
      parsed.email.includes('@') &&
      parsed.role === 'admin' &&
      parsed.status === 'active'
    ) {
      return {
        id: parsed.id,
        email: parsed.email.trim().toLowerCase(),
        displayName:
          typeof parsed.displayName === 'string' && parsed.displayName.trim()
            ? parsed.displayName.trim()
            : 'EGO OLE Admin',
        role: 'admin',
        status: 'active',
      };
    }
  } catch {
    // ignore
  }
  return null;
}

export const MarketProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [currentVendor, setCurrentVendor] = useState<VendorAccount | null>(() =>
    readPersistedVendorSession()
  );
  const [expiryCheckTick, setExpiryCheckTick] = useState<number>(0);
  const [readExpiryAlertSignature, setReadExpiryAlertSignature] = useState<string>(() => {
    try {
      return localStorage.getItem(VENDOR_EXPIRY_ALERT_READ_KEY) || '';
    } catch {
      return '';
    }
  });
  const [activeAdminAccount, setActiveAdminAccount] = useState<AdminCredentialSession | null>(() =>
    readPersistedAdminSession()
  );
  const [adminResetNotice, setAdminResetNotice] = useState<string | null>(null);
  const [adminEmailInfo, setAdminEmailInfo] = useState<AdminEmailInfo>({
    currentAdminEmail: SUPER_ADMIN_EMAIL,
    adminEmails: [SUPER_ADMIN_EMAIL],
    hasPasswordAdmin: false,
  });
  const [adminInvites, setAdminInvites] = useState<AdminInvite[]>([]);
  const [adminProfiles, setAdminProfiles] = useState<
    Record<string, { displayName: string; status: 'active' | 'revoked'; createdAtMs: number }>
  >({});
  const [vendors, setVendors] = useState<VendorAccount[]>(() => {
    const list = readLocalJson<VendorAccount[]>(LOCAL_VENDORS_KEY, []);
    return Array.isArray(list) ? list : [];
  });
  const [adminLockClaimed, setAdminLockClaimed] = useState(() =>
    readLocalJson<VendorAccount[]>(LOCAL_VENDORS_KEY, []).some(
      (v) => v.role === 'admin' && v.status === 'active'
    )
  );
  const [adminViewMode, setAdminViewMode] = useState<'admin' | 'buyer' | 'vendor'>('admin');
  const [authReady, setAuthReady] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [alertsDrawerOpen, setAlertsDrawerOpen] = useState(false);
  const [cartDrawerOpen, setCartDrawerOpen] = useState(false);
  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const raw = localStorage.getItem(LOCAL_CART_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
      }
    } catch {
      // ignore
    }
    return [];
  });

  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem('ego_ole_theme_v2');
      return saved === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  const [selectedCity, setSelectedCityState] = useState<SECityFilter>(() => {
    try {
      const raw = localStorage.getItem(LOCAL_PREFS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.selectedCity && SE_CITY_FILTERS.includes(parsed.selectedCity)) {
          return parsed.selectedCity;
        }
      }
    } catch {
      // ignore
    }
    return 'All SE';
  });

  const [selectedState, setSelectedStateState] = useState<SEState | 'All'>(() => {
    try {
      const raw = localStorage.getItem(LOCAL_PREFS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.selectedState) return parsed.selectedState;
      }
    } catch {
      // ignore
    }
    return 'All';
  });

  const [selectedLga, setSelectedLgaState] = useState<string>(() => {
    try {
      const raw = localStorage.getItem(LOCAL_PREFS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.selectedLga) return parsed.selectedLga;
      }
    } catch {
      // ignore
    }
    return 'All';
  });

  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(LOCAL_PREFS_KEY);
      return raw ? JSON.parse(raw).favorites || [] : ['item_garri_yellow'];
    } catch {
      return ['item_garri_yellow'];
    }
  });

  const [subscribedMarketDays, setSubscribedMarketDays] = useState<MarketDay[]>(() => {
    try {
      const raw = localStorage.getItem(LOCAL_PREFS_KEY);
      return raw ? JSON.parse(raw).subscribedMarketDays || ['Eke'] : ['Eke'];
    } catch {
      return ['Eke'];
    }
  });

  const [notifyHour, setNotifyHourState] = useState<number>(() => {
    try {
      const raw = localStorage.getItem(LOCAL_PREFS_KEY);
      return raw && typeof JSON.parse(raw).notifyHour === 'number' ? JSON.parse(raw).notifyHour : 6;
    } catch {
      return 6;
    }
  });

  const [localAlerts, setLocalAlerts] = useState<PriceAlert[]>(() => {
    try {
      const raw = localStorage.getItem(LOCAL_ALERTS_KEY);
      if (raw) return JSON.parse(raw);
    } catch {
      // ignore
    }
    return [
      {
        id: 'local_garri_alert',
        ownerId: 'local',
        type: 'price_drop',
        itemId: 'item_garri_yellow',
        itemName: 'Yellow Garri (Ijebu / Igbo)',
        targetPrice: 1000,
        marketDay: 'Any',
        notifyHour: 6,
        enabled: true,
      },
      {
        id: 'local_afor_morning',
        ownerId: 'local',
        type: 'market_day',
        itemId: '',
        itemName: 'Afor Market Morning',
        targetPrice: 0,
        marketDay: 'Afor',
        notifyHour: 6,
        enabled: true,
      },
    ];
  });

  const [fsMarkets, setFsMarkets] = useState<Market[]>(() => {
    const list = readLocalJson<Market[]>(LOCAL_MARKETS_KEY, []);
    return Array.isArray(list) ? list : [];
  });
  const [fsPendingMarkets, setFsPendingMarkets] = useState<Market[]>([]);
  const [fsItems, setFsItems] = useState<MarketItem[]>([]);
  const [fsStalls, setFsStalls] = useState<Stall[]>(() => {
    const list = readLocalJson<Stall[]>(LOCAL_STALLS_KEY, []);
    return Array.isArray(list) ? list : [];
  });
  const [fsScopedStalls, setFsScopedStalls] = useState<Stall[]>([]);
  const [fsStallItems, setFsStallItems] = useState<StallItem[]>(() => {
    const list = readLocalJson<StallItem[]>(LOCAL_STALL_ITEMS_KEY, []);
    return Array.isArray(list) ? list : [];
  });
  const [fsScopedStallItems, setFsScopedStallItems] = useState<StallItem[]>([]);
  const [fsPrices, setFsPrices] = useState<PriceEntry[]>([]);
  const [fsCategories, setFsCategories] = useState<CategoryRecord[]>([]);
  const [fsAlerts, setFsAlerts] = useState<PriceAlert[]>([]);
  const [fsOrders, setFsOrders] = useState<Order[]>([]);
  const [fsVendorOrders, setFsVendorOrders] = useState<Order[]>([]);
  const [fsAdverts, setFsAdverts] = useState<Advert[]>([]);
  const [advertMonthlyPrice, setAdvertMonthlyPrice] = useState<number>(DEFAULT_ADVERT_MONTHLY_PRICE);
  const [paymentSettings, setPaymentSettings] = useState<PaymentSettings>(() => {
    try {
      const raw = localStorage.getItem('ego_ole_payment_controls_v1');
      if (raw) {
        return resolvePaymentSettings(JSON.parse(raw) as Partial<PaymentSettings>);
      }
    } catch {
      // ignore
    }
    return DEFAULT_PAYMENT_SETTINGS;
  });
  const [myVendorPayoutBank, setMyVendorPayoutBank] = useState<VendorPayoutBankDetails | null>(null);
  const [trendingHero, setTrendingHero] = useState<TrendingHeroConfig>(DEFAULT_TRENDING_HERO_CONFIG);
  const [marketDayPictures, setMarketDayPictures] = useState<MarketDayPicturesConfig>(
    DEFAULT_MARKET_DAY_PICTURES_CONFIG
  );
  const LOCAL_ANALYTICS_KEY = 'ego_ole_analytics_events_v2';
  const DEFAULT_SEED_ANALYTICS: AnalyticsEvent[] = [
    { id: 'ev_1', type: 'stall_view', title: 'Jossy Cakes', marketName: 'Eke Awka', marketDay: 'Eke', ownerName: 'Jossy Cakes', status: 'approved', timestamp: Date.now() - 3 * 60 * 1000 },
    { id: 'ev_2', type: 'whatsapp_click', title: 'Jossy Cakes', marketName: 'Eke Awka', marketDay: 'Eke', ownerName: 'Jossy Cakes', status: 'approved', timestamp: Date.now() - 5 * 60 * 1000 },
    { id: 'ev_3', type: 'price_click', title: 'Fresh Tomatoes (Basket)', marketName: 'Eke Awka', marketDay: 'Eke', price: 1500, timestamp: Date.now() - 10 * 60 * 1000 },
    { id: 'ev_4', type: 'stall_view', title: 'Mama Chi Fresh Foodstuff', marketName: 'Orie Emene', marketDay: 'Orie', ownerName: 'Mama Chi', status: 'approved', timestamp: Date.now() - 15 * 60 * 1000 },
    { id: 'ev_5', type: 'whatsapp_click', title: 'Mama Chi Fresh Foodstuff', marketName: 'Orie Emene', marketDay: 'Orie', ownerName: 'Mama Chi', status: 'approved', timestamp: Date.now() - 18 * 60 * 1000 },
    { id: 'ev_6', type: 'price_click', title: 'Garri White (Paint bucket)', marketName: 'Nkwo Amaenyi', marketDay: 'Nkwo', price: 1200, timestamp: Date.now() - 25 * 60 * 1000 },
    { id: 'ev_7', type: 'market_day_view', title: 'Eke Market Day', marketDay: 'Eke', timestamp: Date.now() - 40 * 60 * 1000 },
    { id: 'ev_8', type: 'visit', title: 'Homepage Visit', timestamp: Date.now() - 50 * 60 * 1000 },
    { id: 'ev_9', type: 'stall_view', title: 'Ochanja Yam Emporium', marketName: 'Afor Nnobi', marketDay: 'Afor', ownerName: 'Ochanja Chief', status: 'approved', timestamp: Date.now() - 90 * 60 * 1000 },
    { id: 'ev_10', type: 'price_click', title: 'Yam Tubers (Big tubers)', marketName: 'Afor Nnobi', marketDay: 'Afor', price: 2500, timestamp: Date.now() - 120 * 60 * 1000 },
    { id: 'ev_11', type: 'whatsapp_click', title: 'Ochanja Yam Emporium', marketName: 'Afor Nnobi', marketDay: 'Afor', ownerName: 'Ochanja Chief', status: 'approved', timestamp: Date.now() - 150 * 60 * 1000 },
    { id: 'ev_12', type: 'market_day_view', title: 'Orie Market Day', marketDay: 'Orie', timestamp: Date.now() - 200 * 60 * 1000 },
  ];
  const [analyticsEvents, setAnalyticsEvents] = useState<AnalyticsEvent[]>(() => {
    try {
      const raw = localStorage.getItem(LOCAL_ANALYTICS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    return DEFAULT_SEED_ANALYTICS;
  });

  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_ANALYTICS_KEY, JSON.stringify(analyticsEvents.slice(0, 500)));
    } catch {
      // ignore
    }
  }, [analyticsEvents]);

  const recordAnalyticsEvent = useCallback((event: Omit<AnalyticsEvent, 'id' | 'timestamp'>) => {
    const newEv: AnalyticsEvent = {
      ...event,
      id: `ev_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: Date.now(),
    };
    setAnalyticsEvents((prev) => [newEv, ...prev].slice(0, 500));
  }, []);
  const planPricingOverrides = useMemo<Partial<PlanPricingOverrides> | null>(() => null, []);
  const [vendorPlanDefinitions, setVendorPlanDefinitions] = useState<VendorPlanDefinition[]>(() => {
    try {
      const raw = localStorage.getItem(LOCAL_VENDOR_PLANS_CONFIG_KEY);
      if (raw) return parseVendorPlansCatalogJson(raw, EGO_OLE_PLANS);
    } catch {
      // ignore
    }
    return parseVendorPlansCatalogJson(null, EGO_OLE_PLANS);
  });
  const [planPayments, setPlanPayments] = useState<PlanPayment[]>([]);
  const [vendorRequests, setVendorRequests] = useState<VendorOnboardingRequest[]>(() => {
    const list = readLocalJson<VendorOnboardingRequest[]>(LOCAL_VENDOR_REQS_KEY, []);
    return Array.isArray(list) ? list : [];
  });
  const [activePlanModalPlan, setActivePlanModalPlan] = useState<VendorPlanDefinition | null>(null);
  const [vendorPlan, setVendorPlan] = useState<VendorPlanSubscription | null>(null);
  const [vendorPlans, setVendorPlans] = useState<VendorPlanSubscription[]>([]);
  const [localOrders, setLocalOrders] = useState<Order[]>(() => {
    try {
      const raw = localStorage.getItem(LOCAL_ORDERS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
      }
    } catch {
      // ignore
    }
    return [];
  });
  const [myAdminRecord, setMyAdminRecord] = useState<AdminRoleRecord | null>(null);
  const [profileInitialized, setProfileInitialized] = useState(false);
  const [seedStallOverrides, setSeedStallOverrides] = useState<
    Record<string, 'active' | 'suspended' | 'deleted'>
  >(() => {
    try {
      const raw = localStorage.getItem('ego_ole_seed_stall_mods_v1');
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });
  const [seedItemOverrides, setSeedItemOverrides] = useState<
    Record<string, Partial<StallItem> & { deleted?: boolean }>
  >(() => {
    try {
      const raw = localStorage.getItem('ego_ole_seed_item_mods_v1');
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });

  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission | 'unsupported'>(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
    return Notification.permission;
  });

  const [fsNotifications, setFsNotifications] = useState<AppNotification[]>([]);
  const [localNotifications, setLocalNotifications] = useState<AppNotification[]>(() => {
    try {
      const raw = localStorage.getItem(LOCAL_NOTIFICATIONS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    return buildSeedNotifications();
  });
  const [adminNotificationSettings, setAdminNotificationSettings] =
    useState<AdminNotificationSettings>(() => {
      try {
        const raw = localStorage.getItem(LOCAL_ADMIN_NOTIF_SETTINGS_KEY);
        if (raw) {
          return {
            ...DEFAULT_ADMIN_NOTIFICATION_SETTINGS,
            ...(JSON.parse(raw) as Partial<AdminNotificationSettings>),
          };
        }
      } catch {
        // ignore
      }
      return DEFAULT_ADMIN_NOTIFICATION_SETTINGS;
    });
  const [pushSettings, setPushSettings] = useState<PushSettingsConfig>(() => {
    try {
      const raw = localStorage.getItem(LOCAL_PUSH_SETTINGS_KEY);
      if (raw) {
        return {
          ...DEFAULT_PUSH_SETTINGS_CONFIG,
          ...(JSON.parse(raw) as Partial<PushSettingsConfig>),
        };
      }
    } catch {
      // ignore
    }
    return DEFAULT_PUSH_SETTINGS_CONFIG;
  });
  const [userNotificationPrefs, setUserNotificationPrefs] =
    useState<UserNotificationPreferences>(() => {
      try {
        const raw = localStorage.getItem(LOCAL_USER_NOTIF_PREFS_KEY);
        return parseUserNotificationPrefsJson(raw);
      } catch {
        return DEFAULT_USER_NOTIFICATION_PREFERENCES;
      }
    });
  const [fsSubscribers, setFsSubscribers] = useState<
    Array<{
      id: string;
      whatsappOptIn: boolean;
      whatsappFrequency: 'smart_limit' | 'all';
      scope: 'followed_only' | 'all_markets';
      prefs: UserNotificationPreferences;
      waDailyDate: string;
      waDailyCount: number;
    }>
  >([]);
  const [notifPhotoCache, setNotifPhotoCache] = useState<
    Record<string, { vendorPhoto?: string; productPhoto?: string }>
  >(() => {
    try {
      const raw = localStorage.getItem(LOCAL_NOTIF_PHOTOS_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });
  const [guestSubscriberId] = useState<string>(() => getOrCreateGuestSubscriberId());

  const todayMarketDay = useMemo(() => getMarketDayForDate(new Date()), []);

  // Sync theme to <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('ego_ole_theme_v2', theme);
    } catch {
      // ignore
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  // Save local prefs mirror
  useEffect(() => {
    try {
      localStorage.setItem(
        LOCAL_PREFS_KEY,
        JSON.stringify({
          selectedCity,
          selectedState,
          selectedLga,
          favorites,
          subscribedMarketDays,
          notifyHour,
        })
      );
    } catch {
      // ignore
    }
  }, [selectedCity, selectedState, selectedLga, favorites, subscribedMarketDays, notifyHour]);

  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_ALERTS_KEY, JSON.stringify(localAlerts));
    } catch {
      // ignore
    }
  }, [localAlerts]);

  useEffect(() => {
    writeLocalJson(LOCAL_VENDORS_KEY, vendors);
  }, [vendors]);

  useEffect(() => {
    writeLocalJson(LOCAL_STALLS_KEY, fsStalls);
  }, [fsStalls]);

  useEffect(() => {
    writeLocalJson(LOCAL_STALL_ITEMS_KEY, fsStallItems);
  }, [fsStallItems]);

  useEffect(() => {
    writeLocalJson(LOCAL_VENDOR_REQS_KEY, vendorRequests);
  }, [vendorRequests]);

  useEffect(() => {
    writeLocalJson(LOCAL_MARKETS_KEY, fsMarkets);
  }, [fsMarkets]);

  // Boot connection check & auth listener
  useEffect(() => {
    if (!firebaseInitialized || !auth || !db) {
      setAuthReady(true);
      return;
    }
    void testConnection();
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  // Public catalog listeners (markets, items, stalls, stall_items, prices, categories) attach once authReady
  useEffect(() => {
    if (!authReady || !firebaseInitialized || !db) return;

    const unsubMarkets = onSnapshot(
      query(collection(db, 'markets'), where('status', '==', 'active')),
      (snap) => {
        setFsMarkets(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Market, 'id'>) })));
      },
      (err) => logFirestoreListenerError(err, OperationType.LIST, 'markets')
    );

    const unsubPendingMarkets = onSnapshot(
      query(collection(db, 'markets'), where('status', '==', 'pending')),
      (snap) => {
        setFsPendingMarkets(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Market, 'id'>) }))
        );
      },
      (err) => logFirestoreListenerError(err, OperationType.LIST, 'markets')
    );

    const unsubItems = onSnapshot(
      query(collection(db, 'items'), where('status', '==', 'active')),
      (snap) => {
        setFsItems(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MarketItem, 'id'>) })));
      },
      (err) => logFirestoreListenerError(err, OperationType.LIST, 'items')
    );

    const unsubStalls = onSnapshot(
      query(collection(db, 'stalls'), where('status', '==', 'active')),
      (snap) => {
        setFsStalls(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Stall, 'id'>) })));
      },
      (err) => logFirestoreListenerError(err, OperationType.LIST, 'stalls')
    );

    const unsubStallItems = onSnapshot(
      query(collection(db, 'stall_items'), where('status', '==', 'active')),
      (snap) => {
        setFsStallItems(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StallItem, 'id'>) })));
      },
      (err) => logFirestoreListenerError(err, OperationType.LIST, 'stall_items')
    );

    const unsubPrices = onSnapshot(
      query(collection(db, 'prices'), where('status', '==', 'active')),
      (snap) => {
        setFsPrices(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PriceEntry, 'id'>) })));
      },
      (err) => logFirestoreListenerError(err, OperationType.LIST, 'prices')
    );

    const unsubCategories = onSnapshot(
      query(collection(db, 'categories'), where('status', 'in', ['official', 'suggested', 'merged'])),
      (snap) => {
        setFsCategories(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CategoryRecord, 'id'>) })));
      },
      (err) => logFirestoreListenerError(err, OperationType.LIST, 'categories')
    );

    const unsubVendors = onSnapshot(
      query(collection(db, 'vendors'), where('status', 'in', ['active', 'suspended'])),
      (snap) => {
        setVendors(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<VendorAccount, 'id'>) })));
      },
      (err) => logFirestoreListenerError(err, OperationType.LIST, 'vendors')
    );

    const unsubAdverts = onSnapshot(
      query(collection(db, 'adverts'), where('status', 'in', ['pending', 'active', 'paused'])),
      (snap) => {
        setFsAdverts(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Advert, 'id'>) })));
      },
      (err) => logFirestoreListenerError(err, OperationType.LIST, 'adverts')
    );

    const unsubAdvertSettings = onSnapshot(
      doc(db, 'app_meta', 'advert_settings'),
      (snap) => {
        if (snap.exists()) {
          const val = Number(snap.data()?.monthlyPrice);
          if (Number.isFinite(val) && val > 0) {
            setAdvertMonthlyPrice(Math.round(val));
            return;
          }
        }
        setAdvertMonthlyPrice(DEFAULT_ADVERT_MONTHLY_PRICE);
      },
      () => {
        setAdvertMonthlyPrice(DEFAULT_ADVERT_MONTHLY_PRICE);
      }
    );

    const unsubPaymentSettings = onSnapshot(
      doc(db, 'app_meta', 'payment_settings'),
      (snap) => {
        if (snap.exists()) {
          setPaymentSettings(resolvePaymentSettings(snap.data() as Partial<PaymentSettings>));
        } else {
          setPaymentSettings(DEFAULT_PAYMENT_SETTINGS);
        }
      },
      () => {
        setPaymentSettings(DEFAULT_PAYMENT_SETTINGS);
      }
    );

    const unsubTrendingHero = onSnapshot(
      doc(db, 'app_meta', 'trending_hero'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Partial<TrendingHeroConfig>;
          setTrendingHero({
            title: typeof data.title === 'string' ? data.title : '',
            description: typeof data.description === 'string' ? data.description : '',
            imageUrl: typeof data.imageUrl === 'string' ? data.imageUrl : '',
          });
        } else {
          setTrendingHero(DEFAULT_TRENDING_HERO_CONFIG);
        }
      },
      () => {
        setTrendingHero(DEFAULT_TRENDING_HERO_CONFIG);
      }
    );

    const unsubMarketDayPictures = MARKET_DAYS.map((day) =>
      onSnapshot(
        doc(db, 'app_meta', MARKET_DAY_META_IDS[day]),
        (snap) => {
          const rawUrl = snap.exists() ? snap.data()?.imageUrl : '';
          const cleanUrl = typeof rawUrl === 'string' ? rawUrl.trim() : '';
          setMarketDayPictures((prev) =>
            prev[day] === cleanUrl ? prev : { ...prev, [day]: cleanUrl }
          );
        },
        () => {
          setMarketDayPictures((prev) =>
            prev[day] === '' ? prev : { ...prev, [day]: '' }
          );
        }
      )
    );

    const unsubAdminEmailInfo = onSnapshot(
      doc(db, 'app_meta', 'admin_email_info'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Partial<AdminEmailInfo>;
          const current =
            typeof data.currentAdminEmail === 'string' && data.currentAdminEmail.trim()
              ? data.currentAdminEmail.trim().toLowerCase()
              : SUPER_ADMIN_EMAIL;
          const list = Array.isArray(data.adminEmails)
            ? data.adminEmails
                .map((e) => String(e || '').trim().toLowerCase())
                .filter(Boolean)
            : [current];
          if (!list.includes(SUPER_ADMIN_EMAIL)) {
            list.push(SUPER_ADMIN_EMAIL);
          }
          setAdminEmailInfo({
            currentAdminEmail: current,
            adminEmails: Array.from(new Set(list)),
            hasPasswordAdmin: Boolean(data.hasPasswordAdmin),
          });
        } else {
          setAdminEmailInfo({
            currentAdminEmail: SUPER_ADMIN_EMAIL,
            adminEmails: [SUPER_ADMIN_EMAIL],
            hasPasswordAdmin: false,
          });
        }
      },
      () => {
        setAdminEmailInfo({
          currentAdminEmail: SUPER_ADMIN_EMAIL,
          adminEmails: [SUPER_ADMIN_EMAIL],
          hasPasswordAdmin: false,
        });
      }
    );

    const unsubVendorPlansConfig = onSnapshot(
      doc(db, 'app_meta', 'vendor_plans_config'),
      (snap) => {
        if (snap.exists()) {
          const rawJson = snap.data()?.plansJson;
          const parsed = parseVendorPlansCatalogJson(
            typeof rawJson === 'string' ? rawJson : null,
            EGO_OLE_PLANS
          );
          setVendorPlanDefinitions(parsed);
          try {
            localStorage.setItem(LOCAL_VENDOR_PLANS_CONFIG_KEY, JSON.stringify(parsed));
          } catch {
            // ignore
          }
        }
      },
      () => {
        // Keep persisted/local plans if offline or unreadable
      }
    );

    const unsubNotifications = onSnapshot(
      query(
        collection(db, 'notifications'),
        where('type', 'in', ALL_NOTIFICATION_TYPES),
        limit(100)
      ),
      (snap) => {
        const list = snap.docs
          .map((d) => {
            const data = d.data() as Omit<AppNotification, 'id'>;
            return { id: d.id, ...data };
          })
          .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
        setFsNotifications(list);
      },
      () => {
        // Fallback to local notifications if rules/offline interrupt
      }
    );

    const unsubPushSettings = onSnapshot(
      doc(db, 'app_meta', 'push_settings'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Partial<PushSettingsConfig>;
          const merged: PushSettingsConfig = {
            pushEnabled: data.pushEnabled !== false,
            pushProvider:
              data.pushProvider === 'webpush' ||
              data.pushProvider === 'onesignal' ||
              data.pushProvider === 'fcm'
                ? data.pushProvider
                : 'auto',
            onesignalAppId: typeof data.onesignalAppId === 'string' ? data.onesignalAppId : '',
            fcmVapidKey: typeof data.fcmVapidKey === 'string' ? data.fcmVapidKey : '',
            updatedBy: data.updatedBy,
          };
          setPushSettings(merged);
          try {
            localStorage.setItem(LOCAL_PUSH_SETTINGS_KEY, JSON.stringify(merged));
          } catch {
            // ignore
          }
        }
      },
      () => {
        // Keep local cache
      }
    );

    const unsubAdminNotifSettings = onSnapshot(
      doc(db, 'app_meta', 'notification_settings'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Partial<AdminNotificationSettings>;
          const merged: AdminNotificationSettings = {
            ...DEFAULT_ADMIN_NOTIFICATION_SETTINGS,
            whatsappPriceDrops: data.whatsappPriceDrops !== false,
            whatsappNewItems: data.whatsappNewItems !== false,
            whatsappStockUpdates: data.whatsappStockUpdates !== false,
            whatsappLocationChanges: data.whatsappLocationChanges !== false,
            whatsappMarketReminders: data.whatsappMarketReminders !== false,
            whatsappBroadcasts: data.whatsappBroadcasts !== false,
          };
          setAdminNotificationSettings(merged);
          try {
            localStorage.setItem(LOCAL_ADMIN_NOTIF_SETTINGS_KEY, JSON.stringify(merged));
          } catch {
            // ignore
          }
        }
      },
      () => {
        // Keep local cache if unreadable
      }
    );
    void unsubPushSettings;

    const unsubSubscribers = onSnapshot(
      query(
        collection(db, 'notification_subscribers'),
        where('whatsappOptIn', 'in', [true, false]),
        limit(250)
      ),
      (snap) => {
        const parsed = snap.docs.map((d) => {
          const data = d.data() as {
            whatsappOptIn?: boolean;
            whatsappFrequency?: 'smart_limit' | 'all';
            scope?: 'followed_only' | 'all_markets';
            prefsJson?: string;
            waDailyDate?: string;
            waDailyCount?: number;
          };
          const parsedPrefs = parseUserNotificationPrefsJson(data.prefsJson);
          const whatsappFrequency: 'smart_limit' | 'all' =
            data.whatsappFrequency === 'all' ? 'all' : 'smart_limit';
          const scope: 'followed_only' | 'all_markets' =
            data.scope === 'followed_only' ? 'followed_only' : 'all_markets';
          return {
            id: d.id,
            whatsappOptIn: Boolean(data.whatsappOptIn),
            whatsappFrequency,
            scope,
            prefs: {
              ...parsedPrefs,
              whatsappOptIn: Boolean(data.whatsappOptIn),
              whatsappFrequency,
              scope,
              waDailyDate: typeof data.waDailyDate === 'string' ? data.waDailyDate : '',
              waDailyCount: Number(data.waDailyCount) || 0,
            },
            waDailyDate: typeof data.waDailyDate === 'string' ? data.waDailyDate : '',
            waDailyCount: Number(data.waDailyCount) || 0,
          };
        });
        setFsSubscribers(parsed);
      },
      () => {
        // ignore if offline
      }
    );

    void (async () => {
      try {
        const lockSnap = await getDoc(doc(db, 'app_meta', 'admin_lock'));
        setAdminLockClaimed(lockSnap.exists());
      } catch {
        setAdminLockClaimed(false);
      }
    })();

    return () => {
      unsubMarkets();
      unsubPendingMarkets();
      unsubItems();
      unsubStalls();
      unsubStallItems();
      unsubPrices();
      unsubCategories();
      unsubVendors();
      unsubAdverts();
      unsubAdvertSettings();
      unsubPaymentSettings();
      unsubTrendingHero();
      unsubMarketDayPictures.forEach((unsub) => unsub());
      unsubAdminEmailInfo();
      unsubVendorPlansConfig();
      unsubNotifications();
      unsubAdminNotifSettings();
      unsubSubscribers();
    };
  }, [authReady]);

  const activeActorId = activeAdminAccount?.id || currentVendor?.id || user?.uid || (user?.email?.toLowerCase() === SUPER_ADMIN_EMAIL ? 'owner_stanley' : null);
  const subscriberId = activeActorId || guestSubscriberId;
  const isEmailOwner = Boolean(
    (user?.email && user.email.toLowerCase().trim() === SUPER_ADMIN_EMAIL) ||
    (user?.uid === 'owner_stanley' || user?.uid === 'onuegbustanley37@gmail.com') ||
    (activeAdminAccount?.email && activeAdminAccount.email.toLowerCase().trim() === SUPER_ADMIN_EMAIL && activeAdminAccount.status === 'active')
  );
  const isAppOwner = isEmailOwner;
  const isPhoneAdmin = Boolean(
    currentVendor?.role === 'admin' && currentVendor?.status === 'active'
  );
  const isEmailCredAdmin = Boolean(
    activeAdminAccount?.role === 'admin' && activeAdminAccount?.status === 'active'
  );
  const isAdmin = Boolean(
    isEmailCredAdmin ||
      isPhoneAdmin ||
      isAppOwner ||
      (user?.email && user.email.toLowerCase().trim() === SUPER_ADMIN_EMAIL) ||
      Boolean(myAdminRecord?.status === 'active')
  );
  const adminPhoneClaimed =
    adminLockClaimed || vendors.some((v) => v.role === 'admin' && v.status === 'active');

  // Persist active vendor / phone-admin session to localStorage so logins survive page reloads across devices
  useEffect(() => {
    if (!currentVendor || currentVendor.status === 'suspended') {
      return;
    }
    try {
      localStorage.setItem(VENDOR_SESSION_KEY, JSON.stringify(currentVendor));
    } catch {
      // ignore
    }
  }, [currentVendor]);

  // Persist email/password Admin session across page reloads on phone, tablet, or laptop until Logout
  useEffect(() => {
    if (!activeAdminAccount || activeAdminAccount.status !== 'active') {
      return;
    }
    try {
      localStorage.setItem(ADMIN_SESSION_KEY, JSON.stringify(activeAdminAccount));
    } catch {
      // ignore
    }
  }, [activeAdminAccount]);

  // Re-verify persisted Email/Password Admin session against Firestore once authReady
  useEffect(() => {
    if (!authReady || !firebaseInitialized || !db || !activeAdminAccount) return;
    let cancelled = false;
    void (async () => {
      try {
        const snap = await getDoc(doc(db, 'admin_accounts', activeAdminAccount.id));
        if (cancelled) return;
        if (!snap.exists() || snap.data()?.status !== 'active') {
          setActiveAdminAccount(null);
          try {
            localStorage.removeItem(ADMIN_SESSION_KEY);
          } catch {
            // ignore
          }
        } else {
          const data = snap.data() as {
            email?: string;
            displayName?: string;
            role?: 'admin';
            status?: 'active' | 'revoked';
          };
          setActiveAdminAccount((prev) =>
            prev && prev.id === snap.id
              ? {
                  id: snap.id,
                  email: (data.email || prev.email).toLowerCase(),
                  displayName: data.displayName || prev.displayName,
                  role: 'admin',
                  status: 'active',
                }
              : prev
          );
        }
      } catch {
        // Keep cached admin session if temporarily offline
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authReady, activeAdminAccount?.id]);

  // Re-verify persisted vendor / phone-admin session against Firestore once authReady
  useEffect(() => {
    if (!authReady || !firebaseInitialized || !db || !currentVendor) return;
    let cancelled = false;
    void (async () => {
      try {
        const snap = await getDoc(doc(db, 'vendors', currentVendor.id));
        if (cancelled) return;
        if (snap.exists()) {
          const data = snap.data() as Omit<VendorAccount, 'id'>;
          if (data.status === 'suspended') {
            setCurrentVendor(null);
            try {
              localStorage.removeItem(VENDOR_SESSION_KEY);
            } catch {
              // ignore
            }
          } else {
            setCurrentVendor({
              id: snap.id,
              brandName: data.brandName || currentVendor.brandName,
              phone: data.phone || currentVendor.phone,
              role: data.role === 'admin' ? 'admin' : 'vendor',
              status: data.status || 'active',
              ownerId: data.ownerId || snap.id,
              pinResetCount: data.pinResetCount || 0,
              currentPlan: data.currentPlan,
              planExpiresAt: data.planExpiresAt,
              productLimit: data.productLimit,
            });
          }
        }
      } catch {
        // Keep cached session if temporarily offline
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authReady, currentVendor?.id, currentVendor?.role]);

  // Refresh plan expiry check periodically and on tab focus
  useEffect(() => {
    const bump = () => setExpiryCheckTick((t) => t + 1);
    const intervalId = window.setInterval(bump, 60000);
    window.addEventListener('focus', bump);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', bump);
    };
  }, []);

  // Keep currentVendor synced with live Firestore vendor status/role/plan updates
  useEffect(() => {
    if (!currentVendor) return;
    const updated = vendors.find((v) => v.id === currentVendor.id);
    if (updated) {
      if (updated.status === 'suspended') {
        setCurrentVendor(null);
        try {
          localStorage.removeItem(VENDOR_SESSION_KEY);
        } catch {
          // ignore
        }
      } else if (
        updated.brandName !== currentVendor.brandName ||
        updated.role !== currentVendor.role ||
        updated.status !== currentVendor.status ||
        updated.pinResetCount !== currentVendor.pinResetCount ||
        updated.currentPlan !== currentVendor.currentPlan ||
        updated.planExpiresAt !== currentVendor.planExpiresAt ||
        updated.productLimit !== currentVendor.productLimit
      ) {
        setCurrentVendor(updated);
      }
    }
  }, [vendors, currentVendor]);

  // Legacy verified Firebase Admin listener (kept silent for existing Firebase sessions)
  useEffect(() => {
    if (!authReady || !firebaseInitialized || !db || !user || !user.email || !user.emailVerified) {
      setMyAdminRecord(null);
      return;
    }

    const normalizedEmail = user.email.trim().toLowerCase();
    const myAdminDocId = makeEmailAdminDocId(normalizedEmail);
    const myAdminRef = doc(db, 'admins', myAdminDocId);

    const unsubMyAdmin = onSnapshot(
      myAdminRef,
      (snap) => {
        if (snap.exists()) {
          setMyAdminRecord({ id: snap.id, ...(snap.data() as Omit<AdminRoleRecord, 'id'>) });
        } else {
          setMyAdminRecord(null);
        }
      },
      () => {
        setMyAdminRecord(null);
      }
    );

    return () => {
      unsubMyAdmin();
    };
  }, [authReady, user]);

  // Gated admin_invites listener: ONLY attach when signed in with verified Firebase Admin/Owner session
  useEffect(() => {
    const hasVerifiedFirebaseAdmin = Boolean(
      user?.emailVerified &&
        ((user.email && user.email.toLowerCase() === SUPER_ADMIN_EMAIL) ||
          myAdminRecord?.status === 'active')
    );
    if (!authReady || !firebaseInitialized || !db || !hasVerifiedFirebaseAdmin) {
      setAdminInvites([]);
      return;
    }

    const unsubAdminInvites = onSnapshot(
      collection(db, 'admin_invites'),
      (snap) => {
        const list: AdminInvite[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            token: data.token || d.id,
            email: data.email || '',
            name: data.name || '',
            invitedBy: data.invitedBy || SUPER_ADMIN_EMAIL,
            status: data.status || 'pending',
            expiresAtMs: Number(data.expiresAtMs) || 0,
            createdAtMs: Number(data.createdAtMs) || 0,
            acceptedAtMs: data.acceptedAtMs ? Number(data.acceptedAtMs) : undefined,
            revokedAtMs: data.revokedAtMs ? Number(data.revokedAtMs) : undefined,
          };
        });
        setAdminInvites(list);
      },
      (err) => logFirestoreListenerError(err, OperationType.LIST, 'admin_invites')
    );

    return () => {
      unsubAdminInvites();
    };
  }, [authReady, user, myAdminRecord]);

  // Authenticated private & scoped listeners (stalls & stall_items by activeActorId; user profile/alerts if Firebase User)
  useEffect(() => {
    if (!authReady || !firebaseInitialized || !db || !activeActorId) {
      setFsScopedStalls([]);
      setFsScopedStallItems([]);
      setFsAlerts([]);
      setFsVendorOrders([]);
      setPlanPayments([]);
      setVendorRequests([]);
      setProfileInitialized(false);
      return;
    }

    const hasVerifiedAdminAccess = Boolean(isAppOwner || myAdminRecord?.status === 'active');

    const unsubScopedStalls = onSnapshot(
      hasVerifiedAdminAccess
        ? collection(db, 'stalls')
        : isAdmin
          ? query(collection(db, 'stalls'), where('status', '==', 'active'))
          : query(collection(db, 'stalls'), where('ownerId', '==', activeActorId)),
      (snap) => {
        setFsScopedStalls(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Stall, 'id'>) })));
      },
      (err) => logFirestoreListenerError(err, OperationType.LIST, 'stalls')
    );

    const unsubScopedStallItems = onSnapshot(
      hasVerifiedAdminAccess
        ? collection(db, 'stall_items')
        : isAdmin
          ? query(collection(db, 'stall_items'), where('status', '==', 'active'))
          : query(collection(db, 'stall_items'), where('ownerId', '==', activeActorId)),
      (snap) => {
        setFsScopedStallItems(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StallItem, 'id'>) })));
      },
      (err) => logFirestoreListenerError(err, OperationType.LIST, 'stall_items')
    );

    let unsubUser = () => {};
    let unsubAlerts = () => {};
    let unsubOrders = () => {};
    let unsubVendorOrders = () => {};
    let unsubVendorPlansAdmin = () => {};

    const unsubVendorPlan = onSnapshot(
      doc(db, 'vendor_plans', activeActorId),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Omit<VendorPlanSubscription, 'id'>;
          setVendorPlan({ id: snap.id, ...data });
          try {
            localStorage.setItem(SELECTED_VENDOR_PLAN_KEY, data.planId);
          } catch {
            // ignore
          }
        } else {
          setVendorPlan(null);
        }
      },
      () => {
        setVendorPlan(null);
      }
    );

    let unsubPayout = () => {};
    if (/^vnd_[0-9]{10,15}$/.test(activeActorId)) {
      const payoutStorageKey = `ego_ole_vendor_payout_${activeActorId}`;
      try {
        const cached = localStorage.getItem(payoutStorageKey);
        if (cached) {
          setMyVendorPayoutBank(JSON.parse(cached) as VendorPayoutBankDetails);
        } else {
          setMyVendorPayoutBank(null);
        }
      } catch {
        setMyVendorPayoutBank(null);
      }
      unsubPayout = onSnapshot(
        doc(db, 'vendors', activeActorId, 'private', 'payout'),
        (snap) => {
          if (snap.exists()) {
            const data = snap.data() as Partial<VendorPayoutBankDetails>;
            const nextBank: VendorPayoutBankDetails = {
              bankName: data.bankName || '',
              accountName: data.accountName || '',
              accountNumber: data.accountNumber || '',
              updatedAtMs: Date.now(),
            };
            setMyVendorPayoutBank(nextBank);
            try {
              localStorage.setItem(payoutStorageKey, JSON.stringify(nextBank));
            } catch {
              // ignore
            }
          }
        },
        () => {
          // ignore if vendor hasn't saved payout bank yet
        }
      );
    } else {
      setMyVendorPayoutBank(null);
    }

    const unsubPlanPayments = onSnapshot(
      isAdmin
        ? query(collection(db, 'plan_payments'), where('status', 'in', ['pending', 'approved', 'rejected']))
        : query(collection(db, 'plan_payments'), where('ownerId', '==', activeActorId)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<PlanPayment, 'id'>) }))
          .sort((a, b) => {
            const getMs = (val: unknown) => {
              if (!val) return 0;
              if (typeof val === 'number') return val;
              if (typeof val === 'object' && val !== null && 'toMillis' in val && typeof (val as { toMillis: () => number }).toMillis === 'function') {
                return (val as { toMillis: () => number }).toMillis();
              }
              return 0;
            };
            return getMs(b.createdAt) - getMs(a.createdAt) || b.id.localeCompare(a.id);
          });
        setPlanPayments(list);
      },
      (err) => logFirestoreListenerError(err, OperationType.LIST, 'plan_payments')
    );

    const unsubVendorRequests = onSnapshot(
      isAdmin
        ? query(collection(db, 'vendor_requests'), where('status', 'in', ['pending', 'approved', 'rejected']))
        : query(
            collection(db, 'vendor_requests'),
            where('ownerId', '==', activeActorId),
            where('status', 'in', ['pending', 'approved', 'rejected'])
          ),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<VendorOnboardingRequest, 'id'>) }))
          .sort((a, b) => {
            const getMs = (val: unknown) => {
              if (!val) return 0;
              if (typeof val === 'number') return val;
              if (
                typeof val === 'object' &&
                val !== null &&
                'toMillis' in val &&
                typeof (val as { toMillis: () => number }).toMillis === 'function'
              ) {
                return (val as { toMillis: () => number }).toMillis();
              }
              return 0;
            };
            return getMs(b.createdAt) - getMs(a.createdAt) || b.id.localeCompare(a.id);
          });
        setVendorRequests(list);
      },
      (err) => logFirestoreListenerError(err, OperationType.LIST, 'vendor_requests')
    );

    if (user?.emailVerified) {
      const userDocRef = doc(db, 'users', user.uid);
      unsubUser = onSnapshot(
        userDocRef,
        (snap) => {
          if (snap.exists()) {
            const data = snap.data();
            if (data.selectedState) setSelectedStateState(data.selectedState);
            if (data.selectedLga) setSelectedLgaState(data.selectedLga);
            if (Array.isArray(data.favorites)) setFavorites(data.favorites);
            if (Array.isArray(data.subscribedMarketDays)) setSubscribedMarketDays(data.subscribedMarketDays);
            if (typeof data.notifyHour === 'number') setNotifyHourState(data.notifyHour);
            setProfileInitialized(true);
          } else {
            setProfileInitialized(false);
          }
        },
        (err) => logFirestoreListenerError(err, OperationType.GET, `users/${user.uid}`)
      );

      unsubAlerts = onSnapshot(
        collection(db, 'users', user.uid, 'alerts'),
        (snap) => {
          setFsAlerts(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PriceAlert, 'id'>) }))
          );
        },
        (err) => logFirestoreListenerError(err, OperationType.LIST, `users/${user.uid}/alerts`)
      );

      const hasVerifiedAdminAccess = Boolean(isAppOwner || myAdminRecord?.status === 'active');
      unsubOrders = onSnapshot(
        hasVerifiedAdminAccess
          ? collection(db, 'orders')
          : query(collection(db, 'orders'), where('buyerOwnerId', '==', user.uid)),
        (snap) => {
          setFsOrders(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) })));
        },
        (err) => logFirestoreListenerError(err, OperationType.LIST, 'orders')
      );

      if (hasVerifiedAdminAccess) {
        unsubVendorPlansAdmin = onSnapshot(
          collection(db, 'vendor_plans'),
          (snap) => {
            setVendorPlans(
              snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<VendorPlanSubscription, 'id'>) }))
            );
          },
          (err) => logFirestoreListenerError(err, OperationType.LIST, 'vendor_plans')
        );
      } else {
        setVendorPlans([]);
      }
    } else {
      setFsAlerts([]);
      setFsOrders([]);
      setVendorPlans([]);
      setProfileInitialized(false);
    }

    if (!hasVerifiedAdminAccess && activeActorId) {
      unsubVendorOrders = onSnapshot(
        query(collection(db, 'orders'), where('vendorOwnerId', '==', activeActorId)),
        (snap) => {
          setFsVendorOrders(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) })));
        },
        () => {
          setFsVendorOrders([]);
        }
      );
    } else {
      setFsVendorOrders([]);
    }

    return () => {
      unsubScopedStalls();
      unsubScopedStallItems();
      unsubVendorPlan();
      unsubPayout();
      unsubPlanPayments();
      unsubVendorRequests();
      unsubUser();
      unsubAlerts();
      unsubOrders();
      unsubVendorOrders();
      unsubVendorPlansAdmin();
    };
  }, [authReady, activeActorId, user, isAdmin, isAppOwner, myAdminRecord]);

  // Merge baseline Southeast catalog with live Firestore documents (Firestore overrides matching IDs)
  const markets = useMemo(() => {
    const map = new Map<string, Market>(SEED_MARKETS.map((m) => [m.id, m]));
    for (const m of fsMarkets) {
      if (m.id === 'mkt_home_shop' || m.id === 'mkt_online_only') continue;
      if (m.status === 'active') {
        const seedMatch = SEED_MARKETS.find((sm) => sm.id === m.id);
        map.set(m.id, {
          ...seedMatch,
          ...m,
          city: m.city || seedMatch?.city || resolveMarketCity(m),
          isDaily: m.isDaily !== undefined ? m.isDaily : seedMatch?.isDaily,
          marketDays:
            Array.isArray(m.marketDays) && m.marketDays.length > 0
              ? m.marketDays
              : seedMatch?.marketDays,
          image: m.image !== undefined ? m.image : seedMatch?.image,
          gallery: m.gallery !== undefined ? m.gallery : seedMatch?.gallery,
        });
      }
    }
    return Array.from(map.values());
  }, [fsMarkets]);

  const pendingMarkets = useMemo(
    () =>
      fsPendingMarkets.filter(
        (m) =>
          m.status === 'pending' &&
          m.id !== 'mkt_home_shop' &&
          m.id !== 'mkt_online_only'
      ),
    [fsPendingMarkets]
  );

  const items = useMemo(() => {
    const map = new Map<string, MarketItem>(SEED_ITEMS.map((i) => [i.id, i]));
    for (const i of fsItems) map.set(i.id, i);
    return Array.from(map.values());
  }, [fsItems]);

  const stalls = useMemo(() => {
    const map = new Map<string, Stall>();
    for (const s of SEED_STALLS) {
      const mod = seedStallOverrides[s.id];
      if (mod === 'deleted') continue;
      map.set(s.id, mod === 'suspended' ? { ...s, status: 'suspended' } : s);
    }
    for (const s of fsStalls) {
      if (seedStallOverrides[s.id] === 'deleted') continue;
      map.set(s.id, s);
    }
    for (const s of fsScopedStalls) {
      if (s.status === 'archived' || seedStallOverrides[s.id] === 'deleted') {
        map.delete(s.id);
      } else {
        map.set(s.id, s);
      }
    }
    return Array.from(map.values()).filter((s) => s.status !== 'archived');
  }, [fsStalls, fsScopedStalls, seedStallOverrides]);

  const activeStallIds = useMemo(() => new Set(stalls.map((s) => s.id)), [stalls]);

  const deletedSeedItemPairs = useMemo(() => {
    const pairs = new Set<string>();
    for (const si of SEED_STALL_ITEMS) {
      if (seedItemOverrides[si.id]?.deleted) {
        pairs.add(`${si.stallId}__${si.itemId}`);
      }
    }
    return pairs;
  }, [seedItemOverrides]);

  const stallItems = useMemo(() => {
    const map = new Map<string, StallItem>();
    for (const si of SEED_STALL_ITEMS) {
      if (!activeStallIds.has(si.stallId)) continue;
      const mod = seedItemOverrides[si.id];
      if (mod?.deleted) continue;
      map.set(si.id, mod ? { ...si, ...mod } : si);
    }
    for (const si of fsStallItems) {
      if (
        si.status !== 'archived' &&
        seedStallOverrides[si.stallId] !== 'deleted' &&
        !seedItemOverrides[si.id]?.deleted
      ) {
        map.set(si.id, si);
      }
    }
    for (const si of fsScopedStallItems) {
      if (
        si.status === 'archived' ||
        seedStallOverrides[si.stallId] === 'deleted' ||
        seedItemOverrides[si.id]?.deleted
      ) {
        map.delete(si.id);
      } else {
        map.set(si.id, si);
      }
    }
    return Array.from(map.values()).filter((si) => si.status !== 'archived');
  }, [fsStallItems, fsScopedStallItems, activeStallIds, seedStallOverrides, seedItemOverrides]);

  const prices = useMemo(() => {
    const map = new Map<string, PriceEntry>();
    for (const p of SEED_PRICES) {
      if (!activeStallIds.has(p.stallId)) continue;
      if (deletedSeedItemPairs.has(`${p.stallId}__${p.itemId}`)) continue;
      map.set(p.id, p);
    }
    for (const p of fsPrices) {
      if (p.status !== 'archived' && seedStallOverrides[p.stallId] !== 'deleted') {
        map.set(p.id, p);
      }
    }
    return Array.from(map.values()).filter((p) => p.status !== 'archived');
  }, [fsPrices, activeStallIds, seedStallOverrides, deletedSeedItemPairs]);

  const categoryDirectory = useMemo(
    () =>
      buildCategoryDirectory({
        officialDefaults: ITEM_CATEGORIES,
        categoryRecords: fsCategories,
        stalls,
        stallItems,
        prices,
      }),
    [fsCategories, stalls, stallItems, prices]
  );

  const rankedItems = useMemo(
    () =>
      rankCheapestItems(stallItems, stalls, markets, prices, {
        resolveCategory: categoryDirectory.resolveEffectiveCategory,
      }),
    [stallItems, stalls, markets, prices, categoryDirectory.resolveEffectiveCategory]
  );

  const alerts = useMemo(() => {
    if (user && fsAlerts.length > 0) return fsAlerts;
    if (user && profileInitialized) return fsAlerts;
    return localAlerts;
  }, [user, fsAlerts, profileInitialized, localAlerts]);

  const orders = useMemo(() => {
    const map = new Map<string, Order>();
    for (const o of localOrders) map.set(o.id, o);
    for (const o of fsVendorOrders) map.set(o.id, o);
    for (const o of fsOrders) map.set(o.id, o);
    return Array.from(map.values()).sort(
      (a, b) => (b.snapshotTimestamp || 0) - (a.snapshotTimestamp || 0)
    );
  }, [fsOrders, fsVendorOrders, localOrders]);

  const ensureUserProfile = useCallback(
    async (overrides?: {
      selectedState?: SEState | 'All';
      selectedLga?: string;
      favorites?: string[];
      subscribedMarketDays?: MarketDay[];
      notifyHour?: number;
    }) => {
      if (!user || !firebaseInitialized || !db) return;
      const ref = doc(db, 'users', user.uid);
      try {
        const existingSnap = await getDoc(ref);
        const nextState = overrides?.selectedState ?? selectedState;
        const nextLga = overrides?.selectedLga ?? selectedLga;
        const nextFavs = (overrides?.favorites ?? favorites).slice(0, 50);
        const nextDays = (overrides?.subscribedMarketDays ?? subscribedMarketDays).slice(0, 4);
        const nextHour = overrides?.notifyHour ?? notifyHour;
        const safeName = (user.displayName || user.email?.split('@')[0] || 'Market User').slice(0, 80);

        if (!existingSnap.exists()) {
          await setDoc(ref, {
            ownerId: user.uid,
            displayName: safeName,
            selectedState: nextState,
            selectedLga: nextLga,
            favorites: nextFavs,
            subscribedMarketDays: nextDays,
            notifyHour: nextHour,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(ref, {
            displayName: safeName,
            selectedState: nextState,
            selectedLga: nextLga,
            favorites: nextFavs,
            subscribedMarketDays: nextDays,
            notifyHour: nextHour,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
      }
    },
    [user, selectedState, selectedLga, favorites, subscribedMarketDays, notifyHour]
  );

  const setSelectedCity = useCallback(
    (city: SECityFilter) => {
      setSelectedCityState(city);
      setSelectedStateState('All');
      setSelectedLgaState('All');
      if (user) {
        void ensureUserProfile({ selectedState: 'All', selectedLga: 'All' });
      }
    },
    [user, ensureUserProfile]
  );

  const setSelectedState = useCallback(
    (st: SEState | 'All') => {
      setSelectedCityState('All SE');
      setSelectedStateState(st);
      setSelectedLgaState('All');
      if (user) {
        void ensureUserProfile({ selectedState: st, selectedLga: 'All' });
      }
    },
    [user, ensureUserProfile]
  );

  const setSelectedLga = useCallback(
    (lga: string) => {
      setSelectedCityState('All SE');
      setSelectedLgaState(lga);
      if (user) {
        void ensureUserProfile({ selectedLga: lga });
      }
    },
    [user, ensureUserProfile]
  );

  const toggleFavorite = useCallback(
    async (itemId: string) => {
      const next = favorites.includes(itemId)
        ? favorites.filter((id) => id !== itemId)
        : [...favorites, itemId].slice(0, 50);
      setFavorites(next);
      if (user) {
        await ensureUserProfile({ favorites: next });
      }
    },
    [favorites, user, ensureUserProfile]
  );

  const toggleMarketDaySubscription = useCallback(
    async (day: MarketDay) => {
      const next = subscribedMarketDays.includes(day)
        ? subscribedMarketDays.filter((d) => d !== day)
        : [...subscribedMarketDays, day].slice(0, 4);
      setSubscribedMarketDays(next);
      if (user) {
        await ensureUserProfile({ subscribedMarketDays: next });
      }
    },
    [subscribedMarketDays, user, ensureUserProfile]
  );

  const setNotifyHour = useCallback(
    async (hour: number) => {
      const clamped = Math.max(0, Math.min(23, Math.round(hour)));
      setNotifyHourState(clamped);
      if (user) {
        await ensureUserProfile({ notifyHour: clamped });
      }
    },
    [user, ensureUserProfile]
  );

  const createAlert = useCallback(
    async (alert: Omit<PriceAlert, 'id' | 'ownerId'>) => {
      const alertId = `al_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      if (!user || !firebaseInitialized || !db) {
        setLocalAlerts((prev) => [{ id: alertId, ownerId: 'local', ...alert }, ...prev]);
        return;
      }
      await ensureUserProfile();
      const ref = doc(db, 'users', user.uid, 'alerts', alertId);
      try {
        await setDoc(ref, {
          ownerId: user.uid,
          type: alert.type,
          itemId: alert.itemId.slice(0, 128),
          itemName: alert.itemName.slice(0, 80),
          targetPrice: Math.max(0, Math.min(100000000, Number(alert.targetPrice) || 0)),
          marketDay: alert.marketDay,
          notifyHour: Math.max(0, Math.min(23, Number(alert.notifyHour) || 6)),
          enabled: Boolean(alert.enabled),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}/alerts/${alertId}`);
      }
    },
    [user, ensureUserProfile]
  );

  const toggleAlert = useCallback(
    async (alertId: string, enabled: boolean) => {
      if (!user || !firebaseInitialized || !db) {
        setLocalAlerts((prev) => prev.map((a) => (a.id === alertId ? { ...a, enabled } : a)));
        return;
      }
      const ref = doc(db, 'users', user.uid, 'alerts', alertId);
      try {
        await updateDoc(ref, { enabled, updatedAt: serverTimestamp() });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}/alerts/${alertId}`);
      }
    },
    [user]
  );

  const removeAlert = useCallback(
    async (alertId: string) => {
      if (!user || !firebaseInitialized || !db) {
        setLocalAlerts((prev) => prev.filter((a) => a.id !== alertId));
        return;
      }
      const ref = doc(db, 'users', user.uid, 'alerts', alertId);
      try {
        await deleteDoc(ref);
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `users/${user.uid}/alerts/${alertId}`);
      }
    },
    [user]
  );

  const vendorExpiryBanner = useMemo<VendorExpiryBannerState>(() => {
    void expiryCheckTick;
    if (!currentVendor || currentVendor.role === 'admin' || isAdmin) {
      return {
        level: 'none',
        daysLeft: 0,
        message: '',
        ctaLabel: 'Renew Now',
        alertTitle: '',
        alertBody: '',
      };
    }
    const planStatus = computeVendorPlanStatus(
      currentVendor,
      vendorPlan,
      Date.now(),
      vendorPlanDefinitions
    );
    return getVendorExpiryBannerState(planStatus);
  }, [currentVendor, vendorPlan, isAdmin, expiryCheckTick, vendorPlanDefinitions]);

  const currentExpiryAlertSignature = useMemo(() => {
    if (!currentVendor || vendorExpiryBanner.level === 'none') return '';
    const exp = currentVendor.planExpiresAt || vendorPlan?.planExpiresAt || 0;
    return `${currentVendor.id}:${exp}:${vendorExpiryBanner.level}`;
  }, [currentVendor, vendorPlan, vendorExpiryBanner.level]);

  const isExpiryAlertUnread = Boolean(
    currentExpiryAlertSignature && readExpiryAlertSignature !== currentExpiryAlertSignature
  );

  const unreadExpiryAlertCount = isExpiryAlertUnread ? 1 : 0;

  const markExpiryAlertRead = useCallback(() => {
    if (!currentExpiryAlertSignature) return;
    setReadExpiryAlertSignature(currentExpiryAlertSignature);
    try {
      localStorage.setItem(VENDOR_EXPIRY_ALERT_READ_KEY, currentExpiryAlertSignature);
    } catch {
      // ignore
    }
  }, [currentExpiryAlertSignature]);

  // Evaluate active price drop, market day & unread vendor expiry alerts
  const triggeredAlerts = useMemo<TriggeredAlertNotification[]>(() => {
    const out: TriggeredAlertNotification[] = [];
    if (isExpiryAlertUnread && vendorExpiryBanner.level !== 'none') {
      out.push({
        id: `plan_expiry_${currentExpiryAlertSignature}`,
        kind: 'plan_expiry',
        level: vendorExpiryBanner.level,
        title: vendorExpiryBanner.alertTitle,
        body: vendorExpiryBanner.alertBody,
      });
    }
    if (subscribedMarketDays.includes(todayMarketDay)) {
      const openCount = markets.filter((m) => isMarketOpenOnDay(m, todayMarketDay)).length;
      out.push({
        id: `today_${todayMarketDay}`,
        kind: 'market_day',
        title: `Today is ${todayMarketDay} Market Day`,
        body: `${openCount} ${todayMarketDay} markets are trading across Southeast Nigeria today.`,
      });
    }
    for (const al of alerts) {
      if (!al.enabled) continue;
      if (al.type === 'market_day' && al.marketDay === todayMarketDay) {
        out.push({
          id: `al_day_${al.id}`,
          kind: 'market_day',
          title: `${al.marketDay} Morning Alert Active`,
          body: `Scheduled for ${String(al.notifyHour).padStart(2, '0')}:00 AM — ${al.marketDay} markets are open today.`,
        });
      }
      if (al.type === 'price_drop' && al.itemId) {
        const match = rankedItems.find((r) => r.itemId === al.itemId);
        if (match && match.cheapestPrice <= al.targetPrice) {
          out.push({
            id: `al_price_${al.id}`,
            kind: 'price_drop',
            title: `${match.itemName} dropped below ₦${al.targetPrice.toLocaleString()}`,
            body: `Now ₦${match.cheapestPrice.toLocaleString()}/${match.unit} at ${match.cheapestMarketName} (${match.cheapestState}).`,
          });
        }
      }
    }
    return out;
  }, [
    isExpiryAlertUnread,
    vendorExpiryBanner,
    currentExpiryAlertSignature,
    alerts,
    subscribedMarketDays,
    todayMarketDay,
    markets,
    rankedItems,
  ]);

  // Persist notifications, user notification preferences, and photo cache to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_NOTIFICATIONS_KEY, JSON.stringify(localNotifications.slice(0, 100)));
    } catch {
      // ignore
    }
  }, [localNotifications]);

  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_USER_NOTIF_PREFS_KEY, JSON.stringify(userNotificationPrefs));
    } catch {
      // ignore
    }
  }, [userNotificationPrefs]);

  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_NOTIF_PHOTOS_KEY, JSON.stringify(notifPhotoCache));
    } catch {
      // ignore
    }
  }, [notifPhotoCache]);

  // Load current subscriber doc + private WhatsApp contact from Firestore when authReady or subscriberId changes
  useEffect(() => {
    if (!authReady || !subscriberId || !firebaseInitialized || !db) return;
    let cancelled = false;
    void (async () => {
      try {
        const [subSnap, contactSnap] = await Promise.all([
          getDoc(doc(db, 'notification_subscribers', subscriberId)),
          getDoc(doc(db, 'notification_subscribers', subscriberId, 'private', 'contact')),
        ]);
        if (cancelled) return;
        let nextPrefsPatch: Partial<UserNotificationPreferences> = {};
        if (subSnap.exists()) {
          const d = subSnap.data() as {
            whatsappOptIn?: boolean;
            whatsappFrequency?: 'smart_limit' | 'all';
            scope?: 'followed_only' | 'all_markets';
            prefsJson?: string;
            waDailyDate?: string;
            waDailyCount?: number;
          };
          const parsed = parseUserNotificationPrefsJson(d.prefsJson);
          nextPrefsPatch = {
            ...parsed,
            whatsappOptIn: Boolean(d.whatsappOptIn),
            whatsappFrequency: d.whatsappFrequency === 'all' ? 'all' : 'smart_limit',
            scope: d.scope === 'followed_only' ? 'followed_only' : 'all_markets',
            waDailyDate: typeof d.waDailyDate === 'string' ? d.waDailyDate : parsed.waDailyDate,
            waDailyCount: Number(d.waDailyCount) || parsed.waDailyCount,
          };
        }
        if (contactSnap.exists()) {
          const c = contactSnap.data() as { displayName?: string; whatsappNumber?: string };
          if (c.displayName) nextPrefsPatch.displayName = c.displayName;
          if (c.whatsappNumber) nextPrefsPatch.whatsappNumber = c.whatsappNumber;
        }
        if (Object.keys(nextPrefsPatch).length > 0) {
          setUserNotificationPrefs((prev) => ({
            ...prev,
            ...nextPrefsPatch,
            followedVendorIds: Array.from(
              new Set([...(prev.followedVendorIds || []), ...(nextPrefsPatch.followedVendorIds || [])])
            ),
            notifyVendorIds: Array.from(
              new Set([...(prev.notifyVendorIds || []), ...(nextPrefsPatch.notifyVendorIds || [])])
            ),
            savedProductIds: Array.from(
              new Set([...(prev.savedProductIds || []), ...(nextPrefsPatch.savedProductIds || [])])
            ),
            viewedProductIds: Array.from(
              new Set([...(prev.viewedProductIds || []), ...(nextPrefsPatch.viewedProductIds || [])])
            ),
            notifyMarketIds: Array.from(
              new Set([...(prev.notifyMarketIds || []), ...(nextPrefsPatch.notifyMarketIds || [])])
            ),
            readNotificationIds: Array.from(
              new Set([...(prev.readNotificationIds || []), ...(nextPrefsPatch.readNotificationIds || [])])
            ),
            clearedNotificationIds: Array.from(
              new Set([
                ...(prev.clearedNotificationIds || []),
                ...(nextPrefsPatch.clearedNotificationIds || []),
              ])
            ),
            marketRemindersByMarketId: {
              ...(nextPrefsPatch.marketRemindersByMarketId || {}),
              ...(prev.marketRemindersByMarketId || {}),
            },
          }));
        }
      } catch {
        // Keep local cache if offline
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authReady, subscriberId]);

  const notifications = useMemo<AppNotification[]>(() => {
    const map = new Map<string, AppNotification>();
    for (const n of localNotifications) {
      map.set(n.id, n);
    }
    for (const n of fsNotifications) {
      map.set(n.id, n);
    }
    return Array.from(map.values())
      .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0))
      .slice(0, 120);
  }, [localNotifications, fsNotifications]);

  const visibleNotifications = useMemo<AppNotification[]>(() => {
    return notifications.filter((n) =>
      shouldShowNotificationInApp(n, userNotificationPrefs, subscribedMarketDays, favorites)
    );
  }, [notifications, userNotificationPrefs, subscribedMarketDays, favorites]);

  const unreadNotificationCount = useMemo(() => {
    const readSet = new Set(userNotificationPrefs.readNotificationIds);
    return visibleNotifications.filter((n) => !readSet.has(n.id)).length;
  }, [visibleNotifications, userNotificationPrefs.readNotificationIds]);

  const subscriberCountStats = useMemo(() => {
    const hasCurrentInList = fsSubscribers.some((s) => s.id === subscriberId);
    const total = fsSubscribers.length + (hasCurrentInList ? 0 : 1);
    const waOpted =
      fsSubscribers.filter((s) => s.whatsappOptIn).length +
      (!hasCurrentInList && userNotificationPrefs.whatsappOptIn ? 1 : 0);
    return {
      total: Math.max(1, total),
      whatsappOptedIn: waOpted,
    };
  }, [fsSubscribers, subscriberId, userNotificationPrefs.whatsappOptIn]);

  const getNotificationPhotos = useCallback(
    (notif: AppNotification): { vendorPhoto: string; productPhoto: string } => {
      const matchedStall = stalls.find(
        (s) => s.id === notif.stallId || (notif.vendorId && s.ownerId === notif.vendorId)
      );
      const matchedItem = stallItems.find((si) => si.id === notif.stallItemId);
      const cached = notifPhotoCache[notif.id];
      const vendorPhoto =
        matchedStall?.profileImage ||
        matchedStall?.image ||
        cached?.vendorPhoto ||
        notif.vendorPhoto ||
        '';
      const productPhoto =
        matchedItem?.photo || cached?.productPhoto || notif.productPhoto || vendorPhoto || '';
      return { vendorPhoto, productPhoto };
    },
    [stalls, stallItems, notifPhotoCache]
  );

  const persistSubscriberPrefs = useCallback(
    async (next: UserNotificationPreferences) => {
      if (!firebaseInitialized || !db) return;
      try {
        const compactForJson: UserNotificationPreferences = {
          ...next,
          displayName: '',
          whatsappNumber: '',
          followedVendorIds: next.followedVendorIds.slice(0, 60),
          notifyVendorIds: next.notifyVendorIds.slice(0, 60),
          savedProductIds: next.savedProductIds.slice(0, 80),
          viewedProductIds: next.viewedProductIds.slice(0, 80),
          notifyMarketIds: next.notifyMarketIds.slice(0, 60),
          readNotificationIds: next.readNotificationIds.slice(-150),
          clearedNotificationIds: next.clearedNotificationIds.slice(-150),
        };
        const subRef = doc(db, 'notification_subscribers', subscriberId);
        const existingSub = await getDoc(subRef);
        const prefsJson = JSON.stringify(compactForJson).slice(0, 48000);
        if (!existingSub.exists()) {
          await setDoc(subRef, {
            whatsappOptIn: Boolean(next.whatsappOptIn),
            whatsappFrequency: next.whatsappFrequency === 'all' ? 'all' : 'smart_limit',
            scope: next.scope === 'followed_only' ? 'followed_only' : 'all_markets',
            prefsJson,
            waDailyDate: (next.waDailyDate || getTodayIsoDate()).slice(0, 16),
            waDailyCount: Math.max(0, Math.min(10000, Math.round(next.waDailyCount || 0))),
            ownerId: subscriberId,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(subRef, {
            whatsappOptIn: Boolean(next.whatsappOptIn),
            whatsappFrequency: next.whatsappFrequency === 'all' ? 'all' : 'smart_limit',
            scope: next.scope === 'followed_only' ? 'followed_only' : 'all_markets',
            prefsJson,
            waDailyDate: (next.waDailyDate || getTodayIsoDate()).slice(0, 16),
            waDailyCount: Math.max(0, Math.min(10000, Math.round(next.waDailyCount || 0))),
            updatedAt: serverTimestamp(),
          });
        }

        const safeName = (
          next.displayName ||
          currentVendor?.brandName ||
          user?.displayName ||
          'Market Shopper'
        )
          .trim()
          .slice(0, 80);
        const safeWa = (next.whatsappNumber || '').trim().slice(0, 24);
        const contactRef = doc(db, 'notification_subscribers', subscriberId, 'private', 'contact');
        const existingContact = await getDoc(contactRef);
        if (!existingContact.exists()) {
          await setDoc(contactRef, {
            displayName: safeName || 'Market Shopper',
            whatsappNumber: safeWa,
            ownerId: subscriberId,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(contactRef, {
            displayName: safeName || 'Market Shopper',
            whatsappNumber: safeWa,
            updatedAt: serverTimestamp(),
          });
        }
      } catch {
        // Preserve localStorage state even if temporarily offline
      }
    },
    [subscriberId, currentVendor, user]
  );

  const updateUserNotificationPrefs = useCallback(
    async (patch: Partial<UserNotificationPreferences>) => {
      const merged: UserNotificationPreferences = {
        ...userNotificationPrefs,
        ...patch,
        app: patch.app ? { ...userNotificationPrefs.app, ...patch.app } : userNotificationPrefs.app,
        whatsapp: patch.whatsapp
          ? { ...userNotificationPrefs.whatsapp, ...patch.whatsapp }
          : userNotificationPrefs.whatsapp,
        marketRemindersByMarketId: patch.marketRemindersByMarketId
          ? {
              ...userNotificationPrefs.marketRemindersByMarketId,
              ...patch.marketRemindersByMarketId,
            }
          : userNotificationPrefs.marketRemindersByMarketId,
      };
      setUserNotificationPrefs(merged);
      await persistSubscriberPrefs(merged);
    },
    [userNotificationPrefs, persistSubscriberPrefs]
  );

  const updateAdminNotificationSettings = useCallback(
    async (patch: Partial<AdminNotificationSettings>) => {
      if (!activeActorId || !isAdmin) {
        throw new Error('Admin access required to update notification settings.');
      }
      const nextSettings: AdminNotificationSettings = {
        ...adminNotificationSettings,
        ...patch,
      };
      setAdminNotificationSettings(nextSettings);
      try {
        localStorage.setItem(LOCAL_ADMIN_NOTIF_SETTINGS_KEY, JSON.stringify(nextSettings));
      } catch {
        // ignore
      }
      if (!firebaseInitialized || !db) return;
      const actorForWrite =
        activeAdminAccount?.id ||
        (currentVendor?.role === 'admin' ? currentVendor.id : user?.uid) ||
        activeActorId;
      const ref = doc(db, 'app_meta', 'notification_settings');
      const existing = await getDoc(ref);
      try {
        if (!existing.exists()) {
          await setDoc(ref, {
            ...nextSettings,
            updatedBy: actorForWrite,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(ref, {
            ...nextSettings,
            updatedBy: actorForWrite,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'app_meta/notification_settings');
      }
    },
    [activeActorId, isAdmin, adminNotificationSettings, activeAdminAccount, currentVendor, user]
  );

  const toggleFollowVendor = useCallback(
    async (vendorOrStallId: string) => {
      if (!vendorOrStallId) return;
      const isFollowing = userNotificationPrefs.followedVendorIds.includes(vendorOrStallId);
      const nextFollowed = isFollowing
        ? userNotificationPrefs.followedVendorIds.filter((id) => id !== vendorOrStallId)
        : Array.from(new Set([...userNotificationPrefs.followedVendorIds, vendorOrStallId])).slice(0, 60);
      await updateUserNotificationPrefs({ followedVendorIds: nextFollowed });
    },
    [userNotificationPrefs.followedVendorIds, updateUserNotificationPrefs]
  );

  const toggleNotifyVendor = useCallback(
    async (vendorOrStallId: string) => {
      if (!vendorOrStallId) return;
      const isNotifying = userNotificationPrefs.notifyVendorIds.includes(vendorOrStallId);
      const nextNotify = isNotifying
        ? userNotificationPrefs.notifyVendorIds.filter((id) => id !== vendorOrStallId)
        : Array.from(new Set([...userNotificationPrefs.notifyVendorIds, vendorOrStallId])).slice(0, 60);
      await updateUserNotificationPrefs({ notifyVendorIds: nextNotify });
    },
    [userNotificationPrefs.notifyVendorIds, updateUserNotificationPrefs]
  );

  const toggleSaveProduct = useCallback(
    async (stallItemId: string) => {
      if (!stallItemId) return;
      const isSaved = userNotificationPrefs.savedProductIds.includes(stallItemId);
      const nextSaved = isSaved
        ? userNotificationPrefs.savedProductIds.filter((id) => id !== stallItemId)
        : Array.from(new Set([...userNotificationPrefs.savedProductIds, stallItemId])).slice(0, 80);
      await updateUserNotificationPrefs({ savedProductIds: nextSaved });
    },
    [userNotificationPrefs.savedProductIds, updateUserNotificationPrefs]
  );

  const recordProductView = useCallback(
    (stallItemId: string) => {
      if (!stallItemId) return;
      if (userNotificationPrefs.viewedProductIds.includes(stallItemId)) return;
      const nextViewed = [stallItemId, ...userNotificationPrefs.viewedProductIds].slice(0, 80);
      void updateUserNotificationPrefs({ viewedProductIds: nextViewed });
    },
    [userNotificationPrefs.viewedProductIds, updateUserNotificationPrefs]
  );

  const toggleMarketNotifyMe = useCallback(
    async (marketId: string, marketDay?: MarketDay) => {
      if (!marketId) return;
      const exists = userNotificationPrefs.notifyMarketIds.includes(marketId);
      const nextNotifyMarkets = exists
        ? userNotificationPrefs.notifyMarketIds.filter((id) => id !== marketId)
        : Array.from(new Set([...userNotificationPrefs.notifyMarketIds, marketId])).slice(0, 60);
      const nextReminders = {
        ...userNotificationPrefs.marketRemindersByMarketId,
        [marketId]: !exists,
      };
      await updateUserNotificationPrefs({
        notifyMarketIds: nextNotifyMarkets,
        marketRemindersByMarketId: nextReminders,
      });
      if (marketDay && !exists && !subscribedMarketDays.includes(marketDay)) {
        await toggleMarketDaySubscription(marketDay);
      }
    },
    [
      userNotificationPrefs.notifyMarketIds,
      userNotificationPrefs.marketRemindersByMarketId,
      updateUserNotificationPrefs,
      subscribedMarketDays,
      toggleMarketDaySubscription,
    ]
  );

  const toggleMarketReminder = useCallback(
    async (marketId: string, enabled?: boolean) => {
      if (!marketId) return;
      const current = userNotificationPrefs.marketRemindersByMarketId[marketId] !== false;
      const nextVal = typeof enabled === 'boolean' ? enabled : !current;
      await updateUserNotificationPrefs({
        marketRemindersByMarketId: {
          ...userNotificationPrefs.marketRemindersByMarketId,
          [marketId]: nextVal,
        },
      });
    },
    [userNotificationPrefs.marketRemindersByMarketId, updateUserNotificationPrefs]
  );

  const markNotificationRead = useCallback(
    async (notifId: string) => {
      if (!notifId || userNotificationPrefs.readNotificationIds.includes(notifId)) return;
      await updateUserNotificationPrefs({
        readNotificationIds: [...userNotificationPrefs.readNotificationIds, notifId].slice(-150),
      });
    },
    [userNotificationPrefs.readNotificationIds, updateUserNotificationPrefs]
  );

  const markAllNotificationsRead = useCallback(async () => {
    const allIds = Array.from(
      new Set([...userNotificationPrefs.readNotificationIds, ...visibleNotifications.map((n) => n.id)])
    ).slice(-150);
    await updateUserNotificationPrefs({ readNotificationIds: allIds });
  }, [userNotificationPrefs.readNotificationIds, visibleNotifications, updateUserNotificationPrefs]);

  const clearAllNotifications = useCallback(async () => {
    const allIds = Array.from(
      new Set([
        ...userNotificationPrefs.clearedNotificationIds,
        ...visibleNotifications.map((n) => n.id),
      ])
    ).slice(-150);
    await updateUserNotificationPrefs({ clearedNotificationIds: allIds });
  }, [userNotificationPrefs.clearedNotificationIds, visibleNotifications, updateUserNotificationPrefs]);

  const computeEstimatedDeliveryCounts = useCallback(
    (notif: AppNotification): { appSentCount: number; whatsappSentCount: number } => {
      const todayYmd = getTodayIsoDate();
      const subscriberPool = [...fsSubscribers];
      if (!subscriberPool.some((s) => s.id === subscriberId)) {
        subscriberPool.push({
          id: subscriberId,
          whatsappOptIn: userNotificationPrefs.whatsappOptIn,
          whatsappFrequency: userNotificationPrefs.whatsappFrequency,
          scope: userNotificationPrefs.scope,
          prefs: userNotificationPrefs,
          waDailyDate: userNotificationPrefs.waDailyDate,
          waDailyCount: userNotificationPrefs.waDailyCount,
        });
      }

      let appSentCount = 0;
      let whatsappSentCount = 0;
      for (const sub of subscriberPool) {
        if (shouldShowNotificationInApp(notif, sub.prefs, subscribedMarketDays, favorites)) {
          appSentCount += 1;
        }
        const waCheck = canDeliverWhatsAppToSubscriber(
          notif,
          sub.prefs,
          adminNotificationSettings,
          subscribedMarketDays,
          favorites,
          todayYmd
        );
        if (waCheck.allowed) {
          whatsappSentCount += 1;
        }
      }
      return {
        appSentCount: Math.max(notif.sendApp ? 1 : 0, appSentCount),
        whatsappSentCount,
      };
    },
    [
      fsSubscribers,
      subscriberId,
      userNotificationPrefs,
      subscribedMarketDays,
      favorites,
      adminNotificationSettings,
    ]
  );

  const dispatchNotification = useCallback(
    async (params: {
      type: AppNotificationType;
      title: string;
      message: string;
      waLine: string;
      vendorId: string;
      vendorName: string;
      vendorPhoto?: string;
      vendorPhone?: string;
      stallId: string;
      stallSlug?: string;
      stallLocation?: string;
      marketId: string;
      marketName: string;
      marketDay: MarketDay | 'All';
      stallItemId?: string;
      productName?: string;
      productPhoto?: string;
      oldPrice?: number;
      newPrice?: number;
      targetAudience?: NotificationTargetAudience;
      sendApp?: boolean;
      sendWhatsapp?: boolean;
      allowGrouping?: boolean;
      dedupeKey?: string;
    }): Promise<AppNotification> => {
      const now = Date.now();
      const todayYmd = getTodayIsoDate();
      const ownerForDoc =
        activeActorId || (params.type === 'market_reminder' ? subscriberId : 'system_notifier');
      const storeUrl = buildStoreUrl(params.stallSlug || params.stallId);
      const sendApp = params.sendApp !== false;
      const sendWhatsapp =
        params.sendWhatsapp !== false &&
        isAdminWhatsappAllowedForType(params.type, adminNotificationSettings);

      // 1-hour vendor anti-spam grouping: combine multiple changes from same vendor within 1 hour
      const groupableTarget =
        params.allowGrouping !== false &&
        params.vendorId &&
        params.type !== 'market_reminder' &&
        params.type !== 'admin_broadcast'
          ? notifications.find(
              (n) =>
                n.vendorId === params.vendorId &&
                n.type !== 'market_reminder' &&
                n.type !== 'admin_broadcast' &&
                isWithinOneHour(n.createdAtMs, now)
            )
          : undefined;

      if (groupableTarget && (groupableTarget.ownerId === ownerForDoc || isAdmin)) {
        const nextGroupedCount = Math.min(500, (groupableTarget.groupedUpdateCount || 1) + 1);
        const combinedMessage = `${params.message} (${nextGroupedCount} updates combined in 1hr)`.slice(0, 500);
        const combinedWa = appendUpdateLineToWhatsAppMessage(
          groupableTarget.whatsappMessage,
          params.waLine,
          storeUrl
        );
        const updatedNotif: AppNotification = {
          ...groupableTarget,
          title: `${params.vendorName}: ${nextGroupedCount} New Store Updates`.slice(0, 140),
          message: combinedMessage,
          whatsappMessage: combinedWa,
          oldPrice: Math.max(0, Math.round(params.oldPrice ?? groupableTarget.oldPrice)),
          newPrice: Math.max(0, Math.round(params.newPrice ?? groupableTarget.newPrice)),
          groupedUpdateCount: nextGroupedCount,
        };

        setLocalNotifications((prev) => {
          const exists = prev.some((x) => x.id === updatedNotif.id);
          return exists
            ? prev.map((x) => (x.id === updatedNotif.id ? updatedNotif : x))
            : [updatedNotif, ...prev];
        });

        if (params.productPhoto || params.vendorPhoto) {
          setNotifPhotoCache((prev) => ({
            ...prev,
            [updatedNotif.id]: {
              vendorPhoto: params.vendorPhoto || prev[updatedNotif.id]?.vendorPhoto,
              productPhoto: params.productPhoto || prev[updatedNotif.id]?.productPhoto,
            },
          }));
        }

        // Unread it locally so buyer notices combined update
        setUserNotificationPrefs((prev) => ({
          ...prev,
          readNotificationIds: prev.readNotificationIds.filter((id) => id !== updatedNotif.id),
        }));

        if (firebaseInitialized && db) {
          try {
            const ref = doc(db, 'notifications', updatedNotif.id);
            const snap = await getDoc(ref);
            if (snap.exists()) {
              await updateDoc(ref, {
                title: updatedNotif.title,
                message: updatedNotif.message,
                whatsappMessage: updatedNotif.whatsappMessage,
                oldPrice: updatedNotif.oldPrice,
                newPrice: updatedNotif.newPrice,
                groupedUpdateCount: updatedNotif.groupedUpdateCount,
                updatedAt: serverTimestamp(),
              });
            }
          } catch {
            // Local copy preserved
          }
        }

        return updatedNotif;
      }

      const notifId = `notif_${now.toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
      const waMessage =
        params.type === 'market_reminder' || params.type === 'admin_broadcast'
          ? params.waLine.slice(0, 990)
          : buildWhatsAppUpdateMessage({
              vendorName: params.vendorName,
              marketName: params.marketName,
              stallLocation: params.stallLocation,
              updateLines: [params.waLine],
              storeUrl,
            });

      const draftNotif: AppNotification = {
        id: notifId,
        type: params.type,
        title: params.title.slice(0, 140),
        message: params.message.slice(0, 500),
        whatsappMessage: waMessage,
        vendorId: (params.vendorId || '').slice(0, 128),
        vendorName: (params.vendorName || 'EGO OLE? Market').slice(0, 100),
        vendorPhoto: sanitizeNotificationPhotoUrl(params.vendorPhoto),
        vendorPhone: (params.vendorPhone || '').slice(0, 24),
        stallId: (params.stallId || '').slice(0, 128),
        stallSlug: (params.stallSlug || params.stallId || '').slice(0, 128),
        stallLocation: (params.stallLocation || params.marketName || '').slice(0, 160),
        marketId: (params.marketId || '').slice(0, 128),
        marketName: (params.marketName || 'Southeast Markets').slice(0, 100),
        marketDay: params.marketDay || 'All',
        stallItemId: (params.stallItemId || '').slice(0, 128),
        productName: (params.productName || '').slice(0, 100),
        productPhoto: sanitizeNotificationPhotoUrl(params.productPhoto),
        oldPrice: Math.max(0, Math.round(params.oldPrice || 0)),
        newPrice: Math.max(0, Math.round(params.newPrice || 0)),
        targetAudience: params.targetAudience || 'all',
        sendApp,
        sendWhatsapp,
        appSentCount: 0,
        whatsappSentCount: 0,
        groupedUpdateCount: 1,
        dedupeKey: (params.dedupeKey || '').slice(0, 120),
        createdAtMs: now,
        ownerId: ownerForDoc,
      };

      const counts = computeEstimatedDeliveryCounts(draftNotif);
      draftNotif.appSentCount = counts.appSentCount;
      draftNotif.whatsappSentCount = counts.whatsappSentCount;

      setLocalNotifications((prev) => [draftNotif, ...prev].slice(0, 100));
      if (params.vendorPhoto || params.productPhoto) {
        setNotifPhotoCache((prev) => ({
          ...prev,
          [notifId]: {
            vendorPhoto: params.vendorPhoto,
            productPhoto: params.productPhoto,
          },
        }));
      }

      // Record WhatsApp daily counter if this user is opted in & eligible
      const selfWa = canDeliverWhatsAppToSubscriber(
        draftNotif,
        userNotificationPrefs,
        adminNotificationSettings,
        subscribedMarketDays,
        favorites,
        todayYmd
      );
      if (selfWa.allowed) {
        const nextCount =
          userNotificationPrefs.waDailyDate === todayYmd
            ? userNotificationPrefs.waDailyCount + 1
            : 1;
        void updateUserNotificationPrefs({
          waDailyDate: todayYmd,
          waDailyCount: nextCount,
          lastVendorWaAt: params.vendorId
            ? { ...userNotificationPrefs.lastVendorWaAt, [params.vendorId]: now }
            : userNotificationPrefs.lastVendorWaAt,
        });
      }

      // Trigger browser notification if permitted
      if (
        typeof window !== 'undefined' &&
        'Notification' in window &&
        Notification.permission === 'granted' &&
        shouldShowNotificationInApp(draftNotif, userNotificationPrefs, subscribedMarketDays, favorites)
      ) {
        try {
          new Notification(draftNotif.title, {
            body: draftNotif.message,
            icon: '/logo.png',
          });
        } catch {
          // ignore
        }
      }

      if (firebaseInitialized && db) {
        try {
          await setDoc(doc(db, 'notifications', notifId), {
            type: draftNotif.type,
            title: draftNotif.title,
            message: draftNotif.message,
            whatsappMessage: draftNotif.whatsappMessage,
            vendorId: draftNotif.vendorId,
            vendorName: draftNotif.vendorName,
            vendorPhoto: draftNotif.vendorPhoto,
            vendorPhone: draftNotif.vendorPhone,
            stallId: draftNotif.stallId,
            stallSlug: draftNotif.stallSlug,
            stallLocation: draftNotif.stallLocation,
            marketId: draftNotif.marketId,
            marketName: draftNotif.marketName,
            marketDay: draftNotif.marketDay,
            stallItemId: draftNotif.stallItemId,
            productName: draftNotif.productName,
            productPhoto: draftNotif.productPhoto,
            oldPrice: draftNotif.oldPrice,
            newPrice: draftNotif.newPrice,
            targetAudience: draftNotif.targetAudience,
            sendApp: draftNotif.sendApp,
            sendWhatsapp: draftNotif.sendWhatsapp,
            appSentCount: draftNotif.appSentCount,
            whatsappSentCount: draftNotif.whatsappSentCount,
            groupedUpdateCount: draftNotif.groupedUpdateCount,
            dedupeKey: draftNotif.dedupeKey,
            createdAtMs: draftNotif.createdAtMs,
            ownerId: draftNotif.ownerId,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch {
          // Preserved locally if offline or guest
        }
      }

      return draftNotif;
    },
    [
      activeActorId,
      subscriberId,
      isAdmin,
      adminNotificationSettings,
      notifications,
      computeEstimatedDeliveryCounts,
      userNotificationPrefs,
      subscribedMarketDays,
      favorites,
      updateUserNotificationPrefs,
    ]
  );

  // Automatic 6:00 AM Market Day Reminder (In-App + WhatsApp)
  useEffect(() => {
    if (!authReady) return;
    const nowDate = new Date();
    if (nowDate.getHours() < 6) return;
    const todayYmd = getTodayIsoDate(nowDate);
    const dedupeKey = `market_reminder_${todayMarketDay}_${todayYmd}`;

    try {
      if (localStorage.getItem(LOCAL_LAST_REMINDER_KEY) === dedupeKey) return;
    } catch {
      // ignore
    }
    if (notifications.some((n) => n.dedupeKey === dedupeKey)) {
      try {
        localStorage.setItem(LOCAL_LAST_REMINDER_KEY, dedupeKey);
      } catch {
        // ignore
      }
      return;
    }

    const dayMarkets = markets.filter((m) => isMarketOpenOnDay(m, todayMarketDay));
    const dayMarketIds = new Set(dayMarkets.map((m) => m.id));
    const vendorCount = stalls.filter(
      (s) =>
        s.status === 'active' &&
        (s.marketDay === todayMarketDay || dayMarketIds.has(s.marketId))
    ).length;
    const primaryMarket = dayMarkets[0];
    const copy = buildMarketReminderCopy(todayMarketDay, dayMarkets, vendorCount || 12);

    try {
      localStorage.setItem(LOCAL_LAST_REMINDER_KEY, dedupeKey);
    } catch {
      // ignore
    }

    void dispatchNotification({
      type: 'market_reminder',
      title: copy.title,
      message: copy.message,
      waLine: copy.whatsappMessage,
      vendorId: '',
      vendorName: `${todayMarketDay} Market Reminder`,
      vendorPhone: '09116586105',
      stallId: '',
      stallSlug: '',
      stallLocation: primaryMarket ? primaryMarket.name : `${todayMarketDay} Markets`,
      marketId: primaryMarket?.id || '',
      marketName: primaryMarket?.name || `${todayMarketDay} Markets`,
      marketDay: todayMarketDay,
      targetAudience: 'market',
      sendApp: true,
      sendWhatsapp: true,
      allowGrouping: false,
      dedupeKey,
    });
  }, [authReady, expiryCheckTick, todayMarketDay, markets, stalls, notifications, dispatchNotification]);

  const sendAdminNotificationBroadcast = useCallback(
    async (payload: {
      targetAudience: NotificationTargetAudience;
      marketId?: string;
      stallId?: string;
      title: string;
      message: string;
      sendApp: boolean;
      sendWhatsapp: boolean;
    }): Promise<AppNotification> => {
      if (!activeActorId || !isAdmin) {
        throw new Error('Admin access required to send notifications.');
      }
      const cleanTitle = payload.title.trim();
      const cleanMessage = payload.message.trim();
      if (!cleanTitle || !cleanMessage) {
        throw new Error('Please enter both notification title and message.');
      }
      const market = payload.marketId
        ? markets.find((m) => m.id === payload.marketId)
        : undefined;
      const stall = payload.stallId ? stalls.find((s) => s.id === payload.stallId) : undefined;

      const storeUrl = stall
        ? buildStoreUrl(stall.slug || stall.id)
        : buildPublicAppUrl('/prices');

      const waBody = [
        'EGO OLE UPDATE 🛒',
        cleanTitle,
        cleanMessage,
        `Tap to view: ${storeUrl}`,
      ].join('\n');

      return dispatchNotification({
        type: 'admin_broadcast',
        title: cleanTitle,
        message: cleanMessage,
        waLine: waBody,
        vendorId: stall?.ownerId || stall?.vendorId || '',
        vendorName: stall?.stallName || 'EGO OLE? Admin',
        vendorPhoto: stall?.profileImage || stall?.image || '',
        vendorPhone: stall?.phone || '09116586105',
        stallId: stall?.id || '',
        stallSlug: stall?.slug || stall?.id || '',
        stallLocation: stall ? formatStallLocationLabel(stall) : market?.name || 'All Southeast Markets',
        marketId: market?.id || stall?.marketId || '',
        marketName: market?.name || stall?.marketName || 'All Markets',
        marketDay: market?.marketDay || stall?.marketDay || 'All',
        targetAudience: payload.targetAudience,
        sendApp: payload.sendApp,
        sendWhatsapp: payload.sendWhatsapp,
        allowGrouping: false,
      });
    },
    [activeActorId, isAdmin, markets, stalls, dispatchNotification]
  );

  const requestBrowserNotifications = useCallback(async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotificationPermission('unsupported');
      return false;
    }
    const perm = await Notification.requestPermission();
    setNotificationPermission(perm);
    return perm === 'granted';
  }, []);

  const isPushEnabledForUser = Boolean(userNotificationPrefs.pushOptIn && userNotificationPrefs.pushToken);

  const enablePushNotifications = useCallback(async (): Promise<boolean> => {
    try {
      const res = await subscribeToWebPushAndSave({
        subscriberId,
        ownerId: activeActorId || subscriberId,
        role: isAdmin ? 'admin' : currentVendor ? 'vendor' : 'buyer',
        vendorId: currentVendor?.id,
        overrideOneSignalAppId: pushSettings.onesignalAppId,
        overrideFcmVapidKey: pushSettings.fcmVapidKey,
      });
      if (res.granted) {
        await updateUserNotificationPrefs({
          pushOptIn: true,
          pushToken: res.token,
          pushProvider: res.provider,
        });
        setNotificationPermission('granted');
        return true;
      }
    } catch {
      // ignore
    }
    return false;
  }, [subscriberId, activeActorId, isAdmin, currentVendor, pushSettings, updateUserNotificationPrefs]);

  const disablePushNotifications = useCallback(async (): Promise<void> => {
    try {
      if (userNotificationPrefs.pushToken) {
        await togglePushSubscriptionEnabled({
          subscriberId,
          ownerId: activeActorId || subscriberId,
          provider: userNotificationPrefs.pushProvider || 'webpush',
          token: userNotificationPrefs.pushToken,
          role: isAdmin ? 'admin' : currentVendor ? 'vendor' : 'buyer',
          vendorId: currentVendor?.id,
          enabled: false,
        });
      }
      await updateUserNotificationPrefs({
        pushOptIn: false,
        pushToken: '',
      });
    } catch {
      // ignore
    }
  }, [subscriberId, activeActorId, isAdmin, currentVendor, userNotificationPrefs, updateUserNotificationPrefs]);

  const updatePushSettings = useCallback(
    async (payload: PushSettingsConfig & { onesignalRestApiKey?: string; clearOneSignalRestApiKey?: boolean }): Promise<PushSettingsConfig> => {
      if (!activeActorId || !isAdmin) {
        throw new Error('Admin access required to update push notification settings.');
      }
      const actorForWrite =
        activeAdminAccount?.id ||
        (currentVendor?.role === 'admin' ? currentVendor.id : user?.uid) ||
        activeActorId;

      const updatedCfg = await saveAdminPushConfigToServer({
        adminActorId: actorForWrite,
        pushEnabled: payload.pushEnabled,
        pushProvider: payload.pushProvider,
        onesignalAppId: payload.onesignalAppId,
        onesignalRestApiKey: payload.onesignalRestApiKey,
        clearOneSignalRestApiKey: payload.clearOneSignalRestApiKey,
        fcmVapidKey: payload.fcmVapidKey,
      });

      const nextSettings: PushSettingsConfig = {
        pushEnabled: payload.pushEnabled,
        pushProvider: payload.pushProvider,
        onesignalAppId: payload.onesignalAppId.trim(),
        fcmVapidKey: payload.fcmVapidKey.trim(),
        updatedBy: actorForWrite,
      };

      setPushSettings(nextSettings);
      try {
        localStorage.setItem(LOCAL_PUSH_SETTINGS_KEY, JSON.stringify(nextSettings));
      } catch {
        // ignore
      }

      if (updatedCfg && firebaseInitialized && db) {
        try {
          await setDoc(
            doc(db, 'app_meta', 'push_settings'),
            {
              ...nextSettings,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          );
        } catch {
          // ignore
        }
      }

      return nextSettings;
    },
    [activeActorId, isAdmin, activeAdminAccount, currentVendor, user]
  );

  const sendTestPushNotification = useCallback(async (): Promise<void> => {
    const topDeal = rankedItems[0];
    const body = topDeal
      ? `🔥 ${topDeal.itemName} price drop for ${topDeal.cheapestMarketName}! ₦5,000 → ₦${topDeal.cheapestPrice.toLocaleString()}. Check now!`
      : `Today na ${todayMarketDay} Day! Eke Awka Market don open. Check prices.`;
    
    await sendServerPushNotification({
      title: 'EGO OLE? Price Alert',
      body,
      url: '/prices',
      tag: 'ego_ole_test_push',
      recipientSubscriberId: subscriberId,
      recipientRole: isAdmin ? 'admin' : currentVendor ? 'vendor' : 'buyer',
      fallbackLocalPreview: true,
    });
  }, [rankedItems, todayMarketDay, subscriberId, isAdmin, currentVendor]);


  const enterVendorWithPhone = useCallback(
    async (rawPhone: string): Promise<{ vendor: VendorAccount; isNew: boolean }> => {
      const digitsOnly = (rawPhone || '').replace(/\D/g, '');
      if (digitsOnly.length < 10) {
        throw new Error('Phone number must be at least 10 digits.');
      }

      const cleanPhone = normalizeVendorPhone(rawPhone);
      if (!isValidTenPlusPhone(cleanPhone)) {
        throw new Error('Phone number must be at least 10 digits.');
      }

      const primaryVendorId = makeVendorDocId(cleanPhone);
      const candidateIds = [primaryVendorId];
      if (digitsOnly.length === 10 && !digitsOnly.startsWith('0')) {
        candidateIds.push(`vnd_0${digitsOnly}`);
      }
      if (cleanPhone !== digitsOnly) {
        candidateIds.push(`vnd_${digitsOnly}`);
      }
      const uniqueCandidateIds = Array.from(new Set(candidateIds));

      if (!firebaseInitialized || !db) {
        const localVendors = readLocalJson<VendorAccount[]>(LOCAL_VENDORS_KEY, []);
        const matchedLocal = localVendors.find((v) => uniqueCandidateIds.includes(v.id));
        if (matchedLocal) {
          if (matchedLocal.status === 'suspended') {
            throw new Error('This account is suspended. Please call Admin on 0911 658 6105.');
          }
          setCurrentVendor(matchedLocal);
          if (matchedLocal.role === 'vendor') {
            writeLocalJson(VENDOR_SESSION_KEY, matchedLocal);
          }
          setAuthModalOpen(false);
          return { vendor: matchedLocal, isNew: false };
        }
        const trialExpiresAt = Date.now() + 7 * 24 * 60 * 60 * 1000;
        const defaultBrandName = `Vendor ${cleanPhone.slice(-4)}`;
        const createdLocal: VendorAccount = {
          id: primaryVendorId,
          brandName: defaultBrandName,
          phone: cleanPhone,
          role: 'vendor',
          status: 'active',
          ownerId: primaryVendorId,
          pinResetCount: 0,
          currentPlan: 'starter',
          planExpiresAt: trialExpiresAt,
          productLimit: 3,
        };
        setVendors((prev) => [createdLocal, ...prev.filter((v) => v.id !== primaryVendorId)]);
        setCurrentVendor(createdLocal);
        writeLocalJson(VENDOR_SESSION_KEY, createdLocal);
        setAuthModalOpen(false);
        return { vendor: createdLocal, isNew: true };
      }

      let matchedSnap: Awaited<ReturnType<typeof getDoc>> | null = null;
      for (const cid of uniqueCandidateIds) {
        const snap = await getDoc(doc(db, 'vendors', cid));
        if (snap.exists()) {
          matchedSnap = snap;
          break;
        }
      }

      if (matchedSnap && matchedSnap.exists()) {
        const vData = matchedSnap.data() as Omit<VendorAccount, 'id'>;
        if (vData.status === 'suspended') {
          throw new Error('This account is suspended. Please call Admin on 0911 658 6105.');
        }
        const existingAccount: VendorAccount = {
          id: matchedSnap.id,
          brandName: vData.brandName || `Vendor ${vData.phone.slice(-4)}`,
          phone: vData.phone,
          role: vData.role === 'admin' ? 'admin' : 'vendor',
          status: vData.status || 'active',
          ownerId: vData.ownerId || matchedSnap.id,
          pinResetCount: vData.pinResetCount || 0,
          currentPlan: vData.currentPlan,
          planExpiresAt: vData.planExpiresAt,
          productLimit: vData.productLimit,
        };
        setCurrentVendor(existingAccount);
        try {
          if (existingAccount.role === 'vendor') {
            localStorage.setItem(VENDOR_SESSION_KEY, JSON.stringify(existingAccount));
          }
        } catch {
          // ignore
        }
        setAuthModalOpen(false);
        return { vendor: existingAccount, isNew: false };
      }

      const trialExpiresAt = Date.now() + 7 * 24 * 60 * 60 * 1000;
      const defaultBrandName = `Vendor ${cleanPhone.slice(-4)}`;
      const vendorId = primaryVendorId;

      try {
        await setDoc(doc(db, 'vendors', vendorId), {
          brandName: defaultBrandName,
          phone: cleanPhone,
          role: 'vendor',
          status: 'active',
          pinResetCount: 0,
          currentPlan: 'starter',
          planExpiresAt: trialExpiresAt,
          productLimit: 3,
          ownerId: vendorId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `vendors/${vendorId}`);
      }

      const created: VendorAccount = {
        id: vendorId,
        brandName: defaultBrandName,
        phone: cleanPhone,
        role: 'vendor',
        status: 'active',
        ownerId: vendorId,
        pinResetCount: 0,
        currentPlan: 'starter',
        planExpiresAt: trialExpiresAt,
        productLimit: 3,
      };
      setCurrentVendor(created);
      try {
        localStorage.setItem(VENDOR_SESSION_KEY, JSON.stringify(created));
      } catch {
        // ignore
      }
      setAuthModalOpen(false);
      return { vendor: created, isNew: true };
    },
    []
  );

  const signUpWithPhonePin = useCallback(
    async (payload: {
      brandName: string;
      phone: string;
      pin: string;
      confirmPin: string;
    }): Promise<VendorAccount> => {
      const cleanBrand = payload.brandName.trim().slice(0, 100);
      const cleanPhone = normalizeNigerianPhone(payload.phone);
      const cleanPin = payload.pin.trim();
      const cleanConfirm = payload.confirmPin.trim();

      if (cleanBrand.length < 2) {
        throw new Error('Please enter your Brand Name (at least 2 characters).');
      }
      if (!isValidNigerianPhone(cleanPhone)) {
        throw new Error('Phone number must be 11 digits starting with 0 (e.g. 08012345678).');
      }
      if (!isValidPin(cleanPin)) {
        throw new Error('PIN must be 4 digits.');
      }
      if (cleanPin !== cleanConfirm) {
        throw new Error('PINs do not match. Please enter the same 4-digit PIN.');
      }

      const vendorId = makeVendorDocId(cleanPhone);
      const salt = generatePinSalt();
      const pinHash = await hashPinWithSalt(cleanPin, salt);
      const trialExpiresAt = Date.now() + 7 * 24 * 60 * 60 * 1000;

      if (!firebaseInitialized || !db) {
        const localVendors = readLocalJson<VendorAccount[]>(LOCAL_VENDORS_KEY, []);
        if (localVendors.some((v) => v.id === vendorId)) {
          throw new Error(
            'This phone number already has an account. Please Login or call Admin if you forgot your PIN.'
          );
        }
        const createdLocal: VendorAccount = {
          id: vendorId,
          brandName: cleanBrand,
          phone: cleanPhone,
          role: 'vendor',
          status: 'active',
          ownerId: vendorId,
          pinResetCount: 0,
          currentPlan: 'starter',
          planExpiresAt: trialExpiresAt,
          productLimit: 3,
        };
        const authMap = readLocalJson<Record<string, { phone: string; pinSalt: string; pinHash: string; role: string }>>(LOCAL_VENDOR_AUTH_KEY, {});
        authMap[vendorId] = { phone: cleanPhone, pinSalt: salt, pinHash, role: 'vendor' };
        writeLocalJson(LOCAL_VENDOR_AUTH_KEY, authMap);
        setVendors((prev) => [createdLocal, ...prev.filter((v) => v.id !== vendorId)]);
        setCurrentVendor(createdLocal);
        setAuthModalOpen(false);
        return createdLocal;
      }

      const existingSnap = await getDoc(doc(db, 'vendors', vendorId));
      if (existingSnap.exists()) {
        throw new Error(
          'This phone number already has an account. Please Login or call Admin if you forgot your PIN.'
        );
      }

      const batch = writeBatch(db);
      batch.set(doc(db, 'vendors', vendorId), {
        brandName: cleanBrand,
        phone: cleanPhone,
        role: 'vendor',
        status: 'active',
        pinResetCount: 0,
        currentPlan: 'starter',
        planExpiresAt: trialExpiresAt,
        productLimit: 3,
        ownerId: vendorId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'vendor_auth', vendorId), {
        phone: cleanPhone,
        pinSalt: salt,
        pinHash,
        role: 'vendor',
        ownerId: vendorId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `vendors/${vendorId}`);
      }

      const created: VendorAccount = {
        id: vendorId,
        brandName: cleanBrand,
        phone: cleanPhone,
        role: 'vendor',
        status: 'active',
        ownerId: vendorId,
        pinResetCount: 0,
        currentPlan: 'starter',
        planExpiresAt: trialExpiresAt,
        productLimit: 3,
      };
      setCurrentVendor(created);
      setAuthModalOpen(false);
      return created;
    },
    []
  );

  const signInWithPhonePin = useCallback(
    async (payload: {
      phone: string;
      pin: string;
      requireAdmin?: boolean;
    }): Promise<VendorAccount> => {
      const cleanPhone = normalizeVendorPhone(payload.phone);
      const cleanPin = payload.pin.trim();

      if (!isValidNigerianPhone(cleanPhone)) {
        throw new Error('Phone number must be 11 digits starting with 0 (e.g. 08012345678).');
      }
      if (payload.requireAdmin) {
        if (!isValidPhoneAdminSecret(cleanPin)) {
          throw new Error('Password or PIN must be 4 to 64 characters.');
        }
      } else if (!isValidPin(cleanPin)) {
        throw new Error('PIN must be 4 digits.');
      }

      const vendorId = makeVendorDocId(cleanPhone);
      if (!firebaseInitialized || !db) {
        const localVendors = readLocalJson<VendorAccount[]>(LOCAL_VENDORS_KEY, []);
        const authMap = readLocalJson<Record<string, { phone: string; pinSalt: string; pinHash: string; role: string }>>(LOCAL_VENDOR_AUTH_KEY, {});
        const localV = localVendors.find((v) => v.id === vendorId);
        const localA = authMap[vendorId];
        if (!localV || !localA) {
          throw new Error('Phone number not found. Check your number or Sign Up.');
        }
        if (localV.status === 'suspended') {
          throw new Error('This account is suspended. Please call Admin on 0911 658 6105.');
        }
        const ok = await verifySecretHash(cleanPin, localA.pinSalt, localA.pinHash);
        if (!ok) {
          throw new Error(
            payload.requireAdmin
              ? 'Incorrect phone number or password/PIN. Try again.'
              : 'Incorrect 4-digit PIN. Try again or tap Forgot PIN? to reset.'
          );
        }
        if (payload.requireAdmin && localV.role !== 'admin') {
          throw new Error('This phone number is a Vendor account, not an Admin account.');
        }
        setCurrentVendor(localV);
        setAuthModalOpen(false);
        return localV;
      }

      const [vendorSnap, authSnap] = await Promise.all([
        getDoc(doc(db, 'vendors', vendorId)),
        getDoc(doc(db, 'vendor_auth', vendorId)),
      ]);

      if (!vendorSnap.exists() || !authSnap.exists()) {
        throw new Error('Phone number not found. Check your number or Sign Up.');
      }

      const vData = vendorSnap.data() as Omit<VendorAccount, 'id'>;
      const aData = authSnap.data() as { pinSalt: string; pinHash: string };

      if (vData.status === 'suspended') {
        throw new Error('This account is suspended. Please call Admin on 0911 658 6105.');
      }

      const ok = await verifySecretHash(cleanPin, aData.pinSalt, aData.pinHash);
      if (!ok) {
        throw new Error(
          payload.requireAdmin
            ? 'Incorrect phone number or password/PIN. Try again.'
            : 'Incorrect 4-digit PIN. Try again or tap Forgot PIN? to reset.'
        );
      }

      if (payload.requireAdmin && vData.role !== 'admin') {
        throw new Error('This phone number is a Vendor account, not an Admin account.');
      }

      const account: VendorAccount = {
        id: vendorSnap.id,
        brandName: vData.brandName,
        phone: vData.phone,
        role: vData.role,
        status: vData.status,
        ownerId: vData.ownerId,
        pinResetCount: vData.pinResetCount || 0,
        currentPlan: vData.currentPlan,
        planExpiresAt: vData.planExpiresAt,
        productLimit: vData.productLimit,
      };
      setCurrentVendor(account);
      setAuthModalOpen(false);
      return account;
    },
    []
  );

  const setupFirstAdminPhonePin = useCallback(
    async (payload: {
      brandName: string;
      phone: string;
      pin: string;
      confirmPin: string;
    }): Promise<VendorAccount> => {
      const cleanBrand = payload.brandName.trim().slice(0, 100);
      const cleanPhone = normalizeNigerianPhone(payload.phone);
      const cleanPin = payload.pin.trim();
      const cleanConfirm = payload.confirmPin.trim();

      if (cleanBrand.length < 2) {
        throw new Error('Please enter Admin Name (at least 2 characters).');
      }
      if (!isValidNigerianPhone(cleanPhone)) {
        throw new Error('Admin phone number must be 11 digits starting with 0.');
      }
      if (!isValidPin(cleanPin)) {
        throw new Error('Admin PIN must be 4 digits.');
      }
      if (cleanPin !== cleanConfirm) {
        throw new Error('PINs do not match.');
      }

      const vendorId = makeVendorDocId(cleanPhone);
      const salt = generatePinSalt();
      const pinHash = await hashPinWithSalt(cleanPin, salt);

      if (!firebaseInitialized || !db) {
        const localVendors = readLocalJson<VendorAccount[]>(LOCAL_VENDORS_KEY, []);
        if (localVendors.some((v) => v.role === 'admin' && v.status === 'active')) {
          throw new Error('Primary Admin phone is already set up. Please login with Admin Phone + PIN.');
        }
        if (localVendors.some((v) => v.id === vendorId)) {
          throw new Error('This phone number is already used by a vendor account. Use another 11-digit number for Admin.');
        }
        const adminAccount: VendorAccount = {
          id: vendorId,
          brandName: cleanBrand,
          phone: cleanPhone,
          role: 'admin',
          status: 'active',
          ownerId: vendorId,
          pinResetCount: 0,
        };
        const authMap = readLocalJson<Record<string, { phone: string; pinSalt: string; pinHash: string; role: string }>>(LOCAL_VENDOR_AUTH_KEY, {});
        authMap[vendorId] = { phone: cleanPhone, pinSalt: salt, pinHash, role: 'admin' };
        writeLocalJson(LOCAL_VENDOR_AUTH_KEY, authMap);
        setVendors((prev) => [adminAccount, ...prev]);
        setAdminLockClaimed(true);
        setCurrentVendor(adminAccount);
        setAuthModalOpen(false);
        return adminAccount;
      }

      const lockRef = doc(db, 'app_meta', 'admin_lock');
      const lockSnap = await getDoc(lockRef);
      if (lockSnap.exists()) {
        throw new Error('Primary Admin phone is already set up. Please login with Admin Phone + PIN.');
      }

      const existingSnap = await getDoc(doc(db, 'vendors', vendorId));
      if (existingSnap.exists()) {
        throw new Error('This phone number is already used by a vendor account. Use another 11-digit number for Admin.');
      }

      const batch = writeBatch(db);
      batch.set(doc(db, 'vendors', vendorId), {
        brandName: cleanBrand,
        phone: cleanPhone,
        role: 'admin',
        status: 'active',
        pinResetCount: 0,
        ownerId: vendorId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'vendor_auth', vendorId), {
        phone: cleanPhone,
        pinSalt: salt,
        pinHash,
        role: 'admin',
        ownerId: vendorId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(lockRef, {
        claimedBy: vendorId,
        createdAt: serverTimestamp(),
      });

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `vendors/${vendorId}`);
      }

      const adminAccount: VendorAccount = {
        id: vendorId,
        brandName: cleanBrand,
        phone: cleanPhone,
        role: 'admin',
        status: 'active',
        ownerId: vendorId,
        pinResetCount: 0,
      };
      setAdminLockClaimed(true);
      setCurrentVendor(adminAccount);
      setAuthModalOpen(false);
      return adminAccount;
    },
    []
  );

  const signInWithAdminEmailPassword = useCallback(
    async (payload: {
      email: string;
      password: string;
    }): Promise<AdminCredentialSession> => {
      const cleanEmail = normalizeAdminEmail(payload.email);
      const cleanPassword = (payload.password || '').trim();

      if (!isValidAdminEmail(cleanEmail)) {
        throw new Error('Please enter a valid admin email address.');
      }
      if (!isValidAdminPassword(cleanPassword)) {
        throw new Error('Password must be at least 6 characters.');
      }

      const accountId = makeAdminAccountDocId(cleanEmail);
      if (!firebaseInitialized || !db) {
        const accounts = readLocalJson<Record<string, { email: string; displayName: string; passwordSalt: string; passwordHash: string; status: 'active' | 'revoked' }>>(LOCAL_ADMIN_ACCOUNTS_KEY, {});
        const data = accounts[accountId];
        if (!data) {
          throw new Error(
            'No password set for this email yet. Click "Forgot Password? / Reset Admin" below to create one now.'
          );
        }
        if (data.status !== 'active') {
          throw new Error('This admin account is revoked.');
        }
        const ok = await verifySecretHash(cleanPassword, data.passwordSalt, data.passwordHash);
        if (!ok) {
          throw new Error('Incorrect admin password. Click "Forgot Password? / Reset Admin" to reset it.');
        }
        const session: AdminCredentialSession = {
          id: accountId,
          email: data.email,
          displayName: data.displayName || 'Admin',
          role: 'admin',
          status: 'active',
        };
        setActiveAdminAccount(session);
        writeLocalJson(ADMIN_SESSION_KEY, session);
        setAuthModalOpen(false);
        return session;
      }

      const snap = await getDoc(doc(db, 'admin_accounts', accountId));
      if (!snap.exists()) {
        throw new Error(
          'No password set for this email yet. Click "Forgot Password? / Reset Admin" below to create one now.'
        );
      }

      const data = snap.data() as {
        email: string;
        displayName: string;
        passwordSalt: string;
        passwordHash: string;
        role: 'admin';
        status: 'active' | 'revoked';
      };

      if (data.status !== 'active') {
        throw new Error('This admin account is revoked.');
      }

      const ok = await verifySecretHash(cleanPassword, data.passwordSalt, data.passwordHash);
      if (!ok) {
        throw new Error('Incorrect admin password. Click "Forgot Password? / Reset Admin" to reset it.');
      }

      const session: AdminCredentialSession = {
        id: snap.id,
        email: data.email,
        displayName: data.displayName || 'Admin',
        role: 'admin',
        status: 'active',
      };
      setActiveAdminAccount(session);
      try {
        localStorage.setItem(ADMIN_SESSION_KEY, JSON.stringify(session));
      } catch {
        // ignore
      }
      setAuthModalOpen(false);
      return session;
    },
    []
  );

  const createOrResetAdminEmailAccount = useCallback(
    async (payload: {
      email: string;
      password: string;
      displayName?: string;
    }): Promise<AdminCredentialSession> => {
      const cleanEmail = normalizeAdminEmail(payload.email);
      const cleanPassword = (payload.password || '').trim();
      const cleanName = (payload.displayName || 'EGO OLE Admin').trim().slice(0, 80) || 'EGO OLE Admin';

      if (!isValidAdminEmail(cleanEmail)) {
        throw new Error('Please enter a valid New Admin Email address.');
      }
      if (!isValidAdminPassword(cleanPassword)) {
        throw new Error('New Password must be at least 6 characters.');
      }

      const accountId = makeAdminAccountDocId(cleanEmail);
      const salt = generatePinSalt();
      const passwordHash = await hashSecretWithSalt(cleanPassword, salt);

      if (!firebaseInitialized || !db) {
        const accounts = readLocalJson<Record<string, { email: string; displayName: string; passwordSalt: string; passwordHash: string; status: 'active' | 'revoked' }>>(LOCAL_ADMIN_ACCOUNTS_KEY, {});
        accounts[accountId] = {
          email: cleanEmail,
          displayName: cleanName,
          passwordSalt: salt,
          passwordHash,
          status: 'active',
        };
        writeLocalJson(LOCAL_ADMIN_ACCOUNTS_KEY, accounts);
        const nextEmails = Array.from(new Set([cleanEmail, SUPER_ADMIN_EMAIL]));
        setAdminEmailInfo({
          currentAdminEmail: cleanEmail,
          adminEmails: nextEmails,
          hasPasswordAdmin: true,
        });
        return {
          id: accountId,
          email: cleanEmail,
          displayName: cleanName,
          role: 'admin',
          status: 'active',
        };
      }

      const accountRef = doc(db, 'admin_accounts', accountId);
      const infoRef = doc(db, 'app_meta', 'admin_email_info');

      const [existingAccountSnap, existingInfoSnap] = await Promise.all([
        getDoc(accountRef),
        getDoc(infoRef),
      ]);

      const batch = writeBatch(db);
      if (existingAccountSnap.exists()) {
        batch.update(accountRef, {
          passwordSalt: salt,
          passwordHash,
          displayName: cleanName,
          status: 'active',
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(accountRef, {
          email: cleanEmail,
          displayName: cleanName,
          passwordSalt: salt,
          passwordHash,
          role: 'admin',
          status: 'active',
          ownerId: accountId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      const prevEmails: string[] = existingInfoSnap.exists()
        ? (Array.isArray(existingInfoSnap.data()?.adminEmails)
            ? existingInfoSnap.data().adminEmails
                .map((e: unknown) => normalizeAdminEmail(String(e || '')))
                .filter(Boolean)
            : [])
        : [SUPER_ADMIN_EMAIL];
      const nextEmails = Array.from(
        new Set([cleanEmail, ...prevEmails, SUPER_ADMIN_EMAIL].filter(Boolean))
      ).slice(0, 20);

      if (existingInfoSnap.exists()) {
        batch.update(infoRef, {
          currentAdminEmail: cleanEmail,
          adminEmails: nextEmails,
          hasPasswordAdmin: true,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(infoRef, {
          currentAdminEmail: cleanEmail,
          adminEmails: nextEmails,
          hasPasswordAdmin: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `admin_accounts/${accountId}`);
      }

      setAdminEmailInfo({
        currentAdminEmail: cleanEmail,
        adminEmails: nextEmails,
        hasPasswordAdmin: true,
      });

      const session: AdminCredentialSession = {
        id: accountId,
        email: cleanEmail,
        displayName: cleanName,
        role: 'admin',
        status: 'active',
      };
      return session;
    },
    []
  );

  const activateAdminSession = useCallback((session: AdminCredentialSession) => {
    setActiveAdminAccount(session);
    try {
      localStorage.setItem(ADMIN_SESSION_KEY, JSON.stringify(session));
    } catch {
      // ignore
    }
    setAuthModalOpen(false);
  }, []);

  const signInWithGoogleAdmin = useCallback(async () => {
    if (!firebaseInitialized || !auth || !googleProvider) {
      throw new Error(
        'Firebase Auth is not active. Set valid VITE_FIREBASE_API_KEY, VITE_FIREBASE_AUTH_DOMAIN, and VITE_FIREBASE_PROJECT_ID in your deployment Environment Variables and redeploy.'
      );
    }
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const activeUser = result?.user || (await waitForAuthenticatedUser());
      if (activeUser) {
        setUser(activeUser);
        await activeUser.getIdToken();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('api-key-not-valid')) {
        throw new Error(
          'Firebase API key (VITE_FIREBASE_API_KEY) is invalid or outdated. Copy the Web app apiKey (starts with AIza...) from Firebase Console → Project Settings into your Environment Variables / Secrets, then redeploy.'
        );
      }
      if (msg.includes('unauthorized-domain')) {
        throw new Error(
          'This domain is not authorized for Google Sign-In yet. Add it under Firebase Console → Authentication → Settings → Authorized domains.'
        );
      }
      throw err;
    }
  }, []);

  useEffect(() => {
    if (!firebaseInitialized || !db) return;
    let cancelled = false;
    void (async () => {
      const emailList = adminEmailInfo.adminEmails;
      const updates: Record<string, { displayName: string; status: 'active' | 'revoked'; createdAtMs: number }> = {};
      await Promise.all(
        emailList.map(async (em) => {
          const clean = normalizeAdminEmail(em);
          if (clean === SUPER_ADMIN_EMAIL) {
            updates[clean] = {
              displayName: 'Stanley Onuegbu (Owner)',
              status: 'active',
              createdAtMs: 0,
            };
            return;
          }
          try {
            const snap = await getDoc(doc(db, 'admin_accounts', makeAdminAccountDocId(clean)));
            if (snap.exists()) {
              const d = snap.data();
              const createdTs = d.createdAt?.toMillis ? d.createdAt.toMillis() : Date.now();
              updates[clean] = {
                displayName: d.displayName || 'Admin',
                status: d.status || 'active',
                createdAtMs: createdTs,
              };
            } else {
              updates[clean] = {
                displayName: 'Admin',
                status: 'active',
                createdAtMs: Date.now(),
              };
            }
          } catch {
            updates[clean] = {
              displayName: 'Admin',
              status: 'active',
              createdAtMs: Date.now(),
            };
          }
        })
      );
      if (!cancelled) {
        setAdminProfiles(updates);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [adminEmailInfo.adminEmails]);

  const managedAdmins = useMemo<ManagedAdminItem[]>(() => {
    const list: ManagedAdminItem[] = [];

    // 1. Primary Owner first
    list.push({
      id: 'owner_stanley',
      email: SUPER_ADMIN_EMAIL,
      displayName: 'Stanley Onuegbu (Owner)',
      role: 'owner',
      status: 'active',
      dateAdded: 'Primary Owner',
      createdAtMs: 0,
      isOwner: true,
    });

    // 2. Active admins from adminEmailInfo.adminEmails
    adminEmailInfo.adminEmails.forEach((email) => {
      const clean = normalizeAdminEmail(email);
      if (clean === SUPER_ADMIN_EMAIL) return;
      const profile = adminProfiles[clean];
      list.push({
        id: makeAdminAccountDocId(clean),
        email: clean,
        displayName: profile?.displayName || 'Admin',
        role: 'admin',
        status: profile?.status || 'active',
        dateAdded: profile?.createdAtMs ? formatAdminDate(profile.createdAtMs) : 'Active Admin',
        createdAtMs: profile?.createdAtMs || 1,
        isOwner: false,
      });
    });

    // 3. Pending / expired invites from adminInvites
    adminInvites.forEach((inv) => {
      if (inv.status === 'revoked') return;
      if (inv.status === 'accepted') return;
      const isExpired = Date.now() > inv.expiresAtMs;
      list.push({
        id: `invite_${inv.id}`,
        email: inv.email,
        displayName: inv.name || 'Invited Admin',
        role: 'admin',
        status: isExpired ? 'expired' : 'pending',
        dateAdded: formatAdminDate(inv.createdAtMs),
        createdAtMs: inv.createdAtMs,
        isOwner: false,
        inviteToken: inv.token,
        expiresAtMs: inv.expiresAtMs,
      });
    });

    // 4. Phone Admins created via "Add Admin by Phone" or first-time Phone Admin setup
    vendors.forEach((v) => {
      if (v.role !== 'admin') return;
      if (list.some((item) => item.id === v.id)) return;
      list.push({
        id: v.id,
        email: v.phone,
        displayName: v.brandName || 'Phone Admin',
        role: 'admin',
        status: v.status === 'suspended' ? 'revoked' : 'active',
        dateAdded: 'Phone Admin',
        createdAtMs: 2,
        isOwner: false,
        phone: v.phone,
        accountType: 'phone',
        vendorStatus: v.status,
      });
    });

    return list;
  }, [adminEmailInfo.adminEmails, adminProfiles, adminInvites, vendors]);

  const ensureVerifiedAdminAuth = useCallback(async () => {
    if (!firebaseInitialized || !db || !auth) {
      throw new Error('Admin invite management requires Firebase configuration.');
    }
    const authUser = await waitForAuthenticatedUser();
    if (!authUser || !authUser.uid || !authUser.email || !authUser.emailVerified) {
      throw new Error(
        'Your Firebase Google Admin session is not signed in. Click "Sign in with Google" to verify your session before managing admin invites.'
      );
    }
    await authUser.getIdToken();
    return authUser;
  }, []);

  const createAdminInvite = useCallback(
    async (payload: {
      email: string;
      name: string;
    }): Promise<{ token: string; inviteUrl: string; emailSent: boolean }> => {
      if (!isAdmin) {
        throw new Error('Only an authenticated Owner or Admin can invite new administrators.');
      }
      const cleanEmail = normalizeAdminEmail(payload.email);
      const cleanName = (payload.name || 'Admin').trim().slice(0, 80);

      if (!isValidAdminEmail(cleanEmail)) {
        throw new Error('Please enter a valid Admin email address.');
      }
      if (!cleanName || cleanName.length < 2) {
        throw new Error('Please enter the Admin full name (at least 2 characters).');
      }
      if (cleanEmail === SUPER_ADMIN_EMAIL) {
        throw new Error('The App Owner is already registered.');
      }
      if (adminEmailInfo.adminEmails.map((e) => normalizeAdminEmail(e)).includes(cleanEmail)) {
        throw new Error(`${cleanEmail} is already registered as an active Admin.`);
      }

      const inviterEmail =
        activeAdminAccount?.email ||
        (currentVendor?.role === 'admin' ? currentVendor.phone : '') ||
        user?.email ||
        SUPER_ADMIN_EMAIL;
      const token = generateInviteToken();
      const inviteRef = doc(db, 'admin_invites', token);
      const nowMs = Date.now();
      const expiresAtMs = nowMs + ADMIN_INVITE_DURATION_MS;

      const inviteDocData = {
        token,
        email: cleanEmail,
        name: cleanName,
        invitedBy: inviterEmail.trim().toLowerCase(),
        status: 'pending',
        expiresAtMs,
        createdAtMs: nowMs,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      try {
        await setDoc(inviteRef, inviteDocData);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `admin_invites/${token}`);
      }

      const emailResult = await sendAdminInviteEmail({
        email: cleanEmail,
        name: cleanName,
        token,
      });

      return {
        token,
        inviteUrl: emailResult.inviteUrl,
        emailSent: emailResult.success,
      };
    },
    [isAdmin, adminEmailInfo.adminEmails, activeAdminAccount, currentVendor, user]
  );

  const revokeAdminInvite = useCallback(
    async (tokenOrId: string): Promise<void> => {
      if (!isAdmin) {
        throw new Error('Only an authenticated Owner or Admin can revoke invites.');
      }
      await ensureVerifiedAdminAuth();
      const token = tokenOrId.replace(/^invite_/, '').trim();
      const inviteRef = doc(db, 'admin_invites', token);
      try {
        await updateDoc(inviteRef, {
          status: 'revoked',
          revokedAtMs: Date.now(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `admin_invites/${token}`);
      }
    },
    [isAdmin, ensureVerifiedAdminAuth]
  );

  const deleteAdminInvite = useCallback(
    async (tokenOrId: string): Promise<void> => {
      if (!isAdmin) {
        throw new Error('Only an authenticated Owner or Admin can delete invites.');
      }
      await ensureVerifiedAdminAuth();
      const token = tokenOrId.replace(/^invite_/, '').trim();
      const inviteRef = doc(db, 'admin_invites', token);
      try {
        await deleteDoc(inviteRef);
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `admin_invites/${token}`);
      }
    },
    [isAdmin, ensureVerifiedAdminAuth]
  );

  const removeAdmin = useCallback(
    async (emailToRemove: string): Promise<void> => {
      if (!isAppOwner) {
        throw new Error('Only the App Owner can remove administrators.');
      }
      const cleanEmail = normalizeAdminEmail(emailToRemove);
      if (cleanEmail === SUPER_ADMIN_EMAIL) {
        throw new Error('The Owner account cannot be removed.');
      }

      if (!firebaseInitialized || !db) {
        throw new Error('Admin removal requires Firebase configuration.');
      }
      const accountId = makeAdminAccountDocId(cleanEmail);
      const accountRef = doc(db, 'admin_accounts', accountId);
      const adminRoleRef = doc(db, 'admins', makeEmailAdminDocId(cleanEmail));
      const infoRef = doc(db, 'app_meta', 'admin_email_info');

      const [existingAccountSnap, existingAdminRoleSnap] = await Promise.all([
        getDoc(accountRef),
        getDoc(adminRoleRef).catch(() => null),
      ]);

      const batch = writeBatch(db);
      if (existingAccountSnap.exists()) {
        batch.update(accountRef, {
          status: 'revoked',
          updatedAt: serverTimestamp(),
        });
      }
      if (existingAdminRoleSnap && existingAdminRoleSnap.exists()) {
        batch.update(adminRoleRef, {
          status: 'revoked',
          updatedAt: serverTimestamp(),
        });
      }

      const nextEmails = adminEmailInfo.adminEmails.filter(
        (e) => normalizeAdminEmail(e) !== cleanEmail
      );
      if (!nextEmails.includes(SUPER_ADMIN_EMAIL)) {
        nextEmails.push(SUPER_ADMIN_EMAIL);
      }
      const nextCurrent =
        normalizeAdminEmail(adminEmailInfo.currentAdminEmail) === cleanEmail
          ? SUPER_ADMIN_EMAIL
          : adminEmailInfo.currentAdminEmail;

      batch.update(infoRef, {
        currentAdminEmail: nextCurrent,
        adminEmails: nextEmails,
        updatedAt: serverTimestamp(),
      });

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `admin_accounts/${accountId}`);
      }

      setAdminEmailInfo((prev) => ({
        ...prev,
        currentAdminEmail: nextCurrent,
        adminEmails: nextEmails,
      }));
    },
    [isAppOwner, adminEmailInfo]
  );

  const createAdminByPhone = useCallback(
    async (payload: {
      fullName: string;
      phone: string;
      password: string;
      role?: 'admin';
    }): Promise<VendorAccount> => {
      if (!isAdmin) {
        throw new Error('Only an Owner or Admin can add a Phone Admin.');
      }
      const cleanName = payload.fullName.trim().slice(0, 80);
      const cleanPhone = normalizeVendorPhone(payload.phone);
      const cleanSecret = (payload.password || '').trim();

      if (cleanName.length < 2) {
        throw new Error('Please enter Full Name (at least 2 characters).');
      }
      if (!isValidNigerianPhone(cleanPhone)) {
        throw new Error('Phone number must be 11 digits starting with 0 (e.g. 08012345678).');
      }
      if (!isValidPhoneAdminSecret(cleanSecret)) {
        throw new Error('Password or PIN must be 4 to 64 characters.');
      }

      const vendorId = makeVendorDocId(cleanPhone);
      const salt = generatePinSalt();
      const secretHash = await hashSecretWithSalt(cleanSecret, salt);

      const rawActorId =
        activeAdminAccount?.id ||
        (currentVendor?.role === 'admin' ? currentVendor.id : '') ||
        user?.uid ||
        'admin_portal';
      const actorId = rawActorId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128) || 'admin_portal';

      if (!firebaseInitialized || !db) {
        const localVendors = readLocalJson<VendorAccount[]>(LOCAL_VENDORS_KEY, []);
        const existingLocal = localVendors.find((v) => v.id === vendorId);
        if (existingLocal && existingLocal.role === 'admin' && existingLocal.status === 'active') {
          throw new Error(`An active Admin with phone ${cleanPhone} already exists.`);
        }
        const createdLocal: VendorAccount = {
          id: vendorId,
          brandName: cleanName,
          phone: cleanPhone,
          role: 'admin',
          status: 'active',
          ownerId: vendorId,
          pinResetCount: existingLocal?.pinResetCount || 0,
        };
        const authMap = readLocalJson<
          Record<string, { phone: string; pinSalt: string; pinHash: string; role: string }>
        >(LOCAL_VENDOR_AUTH_KEY, {});
        authMap[vendorId] = { phone: cleanPhone, pinSalt: salt, pinHash: secretHash, role: 'admin' };
        writeLocalJson(LOCAL_VENDOR_AUTH_KEY, authMap);
        const nextLocal = [createdLocal, ...localVendors.filter((v) => v.id !== vendorId)];
        writeLocalJson(LOCAL_VENDORS_KEY, nextLocal);
        setVendors(nextLocal);
        setAdminLockClaimed(true);
        return createdLocal;
      }

      const vendorRef = doc(db, 'vendors', vendorId);
      const authRef = doc(db, 'vendor_auth', vendorId);
      const userRef = doc(db, 'users', vendorId);

      const [vendorSnap, authSnap, existingUserSnap] = await Promise.all([
        getDoc(vendorRef).catch(() => null),
        getDoc(authRef).catch(() => null),
        getDoc(userRef).catch(() => null),
      ]);

      const existingVendorData = vendorSnap && vendorSnap.exists()
        ? (vendorSnap.data() as Partial<VendorAccount> & { addedBy?: string })
        : null;

      if (
        existingVendorData &&
        existingVendorData.role === 'admin' &&
        existingVendorData.status === 'active'
      ) {
        throw new Error(`An active Admin with phone ${cleanPhone} already exists.`);
      }

      const hasExistingUserDoc = existingUserSnap ? existingUserSnap.exists() : false;

      const batch = writeBatch(db);
      if (vendorSnap?.exists()) {
        batch.update(vendorRef, {
          brandName: cleanName,
          role: 'admin',
          status: 'active',
          addedBy: actorId,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(vendorRef, {
          brandName: cleanName,
          phone: cleanPhone,
          role: 'admin',
          status: 'active',
          pinResetCount: 0,
          addedBy: actorId,
          ownerId: vendorId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      if (authSnap?.exists()) {
        batch.update(authRef, {
          pinSalt: salt,
          pinHash: secretHash,
          role: 'admin',
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(authRef, {
          phone: cleanPhone,
          pinSalt: salt,
          pinHash: secretHash,
          role: 'admin',
          ownerId: vendorId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      if (hasExistingUserDoc) {
        batch.update(userRef, {
          displayName: cleanName,
          status: 'active',
          addedBy: actorId,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(userRef, {
          ownerId: vendorId,
          displayName: cleanName,
          phone: cleanPhone,
          role: 'admin',
          status: 'active',
          addedBy: actorId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${vendorId}`);
      }

      const createdAccount: VendorAccount = {
        id: vendorId,
        brandName: cleanName,
        phone: cleanPhone,
        role: 'admin',
        status: 'active',
        ownerId: vendorId,
        pinResetCount: existingVendorData?.pinResetCount || 0,
      };
      setVendors((prev) => [createdAccount, ...prev.filter((v) => v.id !== vendorId)]);
      setAdminLockClaimed(true);
      return createdAccount;
    },
    [isAdmin, activeAdminAccount, currentVendor, user]
  );

  const getAdminInviteByToken = useCallback(
    async (token: string): Promise<AdminInvite | null> => {
      const cleanToken = token.trim();
      if (!cleanToken || !firebaseInitialized || !db) return null;
      const authUser = await waitForAuthenticatedUser();
      if (!authUser || !authUser.emailVerified || !authUser.email) {
        throw new Error('AUTH_REQUIRED');
      }
      await authUser.getIdToken();
      try {
        const snap = await getDoc(doc(db, 'admin_invites', cleanToken));
        if (!snap.exists()) return null;
        const data = snap.data();
        return {
          id: snap.id,
          token: data.token || snap.id,
          email: data.email || '',
          name: data.name || '',
          invitedBy: data.invitedBy || SUPER_ADMIN_EMAIL,
          status: data.status || 'pending',
          expiresAtMs: Number(data.expiresAtMs) || 0,
          createdAtMs: Number(data.createdAtMs) || 0,
          acceptedAtMs: data.acceptedAtMs ? Number(data.acceptedAtMs) : undefined,
          revokedAtMs: data.revokedAtMs ? Number(data.revokedAtMs) : undefined,
        };
      } catch (err) {
        const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
        if (msg.includes('permission') || msg.includes('insufficient')) {
          throw new Error('PERMISSION_DENIED_INVITE');
        }
        throw err;
      }
    },
    []
  );

  const acceptAdminInvite = useCallback(
    async (payload: {
      token: string;
      password: string;
      displayName?: string;
    }): Promise<AdminCredentialSession> => {
      const cleanToken = payload.token.trim();
      const cleanPassword = (payload.password || '').trim();
      if (!cleanToken) {
        throw new Error('Invite token is missing.');
      }
      if (!isValidAdminPassword(cleanPassword)) {
        throw new Error('Password must be at least 6 characters.');
      }
      if (!firebaseInitialized || !db) {
        throw new Error('Admin invite acceptance requires Firebase configuration.');
      }

      const authUser = await waitForAuthenticatedUser();
      if (!authUser || !authUser.uid || !authUser.email || !authUser.emailVerified) {
        throw new Error('Please sign in with your invited Google email before accepting this invite.');
      }
      await authUser.getIdToken();

      let inviteSnap;
      try {
        inviteSnap = await getDoc(doc(db, 'admin_invites', cleanToken));
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, `admin_invites/${cleanToken}`);
      }
      if (!inviteSnap || !inviteSnap.exists()) {
        throw new Error('Invite expired, ask Owner to resend');
      }

      const inviteData = inviteSnap.data() as {
        token: string;
        email: string;
        name: string;
        invitedBy?: string;
        status: string;
        expiresAtMs: number;
      };

      const cleanEmail = normalizeAdminEmail(inviteData.email);
      if (authUser.email.trim().toLowerCase() !== cleanEmail) {
        throw new Error(
          `Signed in as ${authUser.email}, which does not match the invited email (${cleanEmail}). Please switch Google accounts.`
        );
      }

      if (inviteData.status === 'revoked') {
        throw new Error('This admin invite has been revoked by the Owner.');
      }
      if (inviteData.status === 'accepted') {
        throw new Error('This invite link has already been used. Please log in with your email and password at the secret admin URL.');
      }
      if (Date.now() > Number(inviteData.expiresAtMs)) {
        throw new Error('Invite expired, ask Owner to resend');
      }

      const cleanName = (payload.displayName || inviteData.name || 'Admin').trim().slice(0, 80);
      const accountId = makeAdminAccountDocId(cleanEmail);
      const adminRoleDocId = makeEmailAdminDocId(cleanEmail);
      const accountRef = doc(db, 'admin_accounts', accountId);
      const adminRoleRef = doc(db, 'admins', adminRoleDocId);
      const inviteRef = doc(db, 'admin_invites', cleanToken);
      const infoRef = doc(db, 'app_meta', 'admin_email_info');

      const salt = generatePinSalt();
      const passwordHash = await hashSecretWithSalt(cleanPassword, salt);

      const [existingAccountSnap, existingInfoSnap, existingAdminRoleSnap] = await Promise.all([
        getDoc(accountRef),
        getDoc(infoRef),
        getDoc(adminRoleRef),
      ]);

      const batch = writeBatch(db);
      if (existingAccountSnap.exists()) {
        batch.update(accountRef, {
          passwordSalt: salt,
          passwordHash,
          displayName: cleanName,
          status: 'active',
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(accountRef, {
          email: cleanEmail,
          displayName: cleanName,
          passwordSalt: salt,
          passwordHash,
          role: 'admin',
          status: 'active',
          ownerId: accountId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      if (existingAdminRoleSnap.exists()) {
        batch.update(adminRoleRef, {
          displayName: cleanName,
          role: 'admin',
          status: 'active',
          addedBy: (inviteData.invitedBy || SUPER_ADMIN_EMAIL).toLowerCase(),
          ownerId: authUser.uid,
          inviteToken: cleanToken,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(adminRoleRef, {
          email: cleanEmail,
          displayName: cleanName,
          role: 'admin',
          status: 'active',
          addedBy: (inviteData.invitedBy || SUPER_ADMIN_EMAIL).toLowerCase(),
          ownerId: authUser.uid,
          inviteToken: cleanToken,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      batch.update(inviteRef, {
        status: 'accepted',
        acceptedAtMs: Date.now(),
        updatedAt: serverTimestamp(),
      });

      const prevEmails: string[] = existingInfoSnap.exists()
        ? (Array.isArray(existingInfoSnap.data()?.adminEmails)
            ? existingInfoSnap.data().adminEmails
                .map((e: unknown) => normalizeAdminEmail(String(e || '')))
                .filter(Boolean)
            : [])
        : [SUPER_ADMIN_EMAIL];
      const nextEmails = Array.from(
        new Set([cleanEmail, ...prevEmails, SUPER_ADMIN_EMAIL].filter(Boolean))
      ).slice(0, 20);

      if (existingInfoSnap.exists()) {
        batch.update(infoRef, {
          currentAdminEmail: cleanEmail,
          adminEmails: nextEmails,
          hasPasswordAdmin: true,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(infoRef, {
          currentAdminEmail: cleanEmail,
          adminEmails: nextEmails,
          hasPasswordAdmin: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `admin_invites/${cleanToken}`);
      }

      const session: AdminCredentialSession = {
        id: accountId,
        email: cleanEmail,
        displayName: cleanName,
        role: 'admin',
        status: 'active',
      };
      activateAdminSession(session);
      return session;
    },
    [activateAdminSession]
  );

  const adminResetVendorPin = useCallback(
    async (vendorId: string, newPin: string) => {
      if (!isAdmin) throw new Error('Admin access required to reset PINs.');
      const cleanPin = newPin.trim();
      if (!isValidPin(cleanPin)) {
        throw new Error('New PIN must be 4 digits.');
      }
      const salt = generatePinSalt();
      const pinHash = await hashPinWithSalt(cleanPin, salt);

      if (!firebaseInitialized || !db) {
        const authMap = readLocalJson<Record<string, { phone: string; pinSalt: string; pinHash: string; role: string }>>(LOCAL_VENDOR_AUTH_KEY, {});
        const target = vendors.find((v) => v.id === vendorId);
        if (!target) throw new Error('Vendor account was not found.');
        authMap[vendorId] = { phone: target.phone, pinSalt: salt, pinHash, role: target.role };
        writeLocalJson(LOCAL_VENDOR_AUTH_KEY, authMap);
        setVendors((prev) =>
          prev.map((v) =>
            v.id === vendorId ? { ...v, pinResetCount: (v.pinResetCount || 0) + 1 } : v
          )
        );
        return;
      }

      const vendorRef = doc(db, 'vendors', vendorId);
      const authRef = doc(db, 'vendor_auth', vendorId);
      const [vendorSnap, authSnap] = await Promise.all([getDoc(vendorRef), getDoc(authRef)]);
      if (!vendorSnap.exists() || !authSnap.exists()) {
        throw new Error('Vendor account was not found in database.');
      }

      const currentResets = Number(vendorSnap.data()?.pinResetCount) || 0;

      const batch = writeBatch(db);
      batch.update(authRef, {
        pinSalt: salt,
        pinHash,
        updatedAt: serverTimestamp(),
      });
      batch.update(vendorRef, {
        pinResetCount: currentResets + 1,
        updatedAt: serverTimestamp(),
      });

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `vendor_auth/${vendorId}`);
      }
    },
    [isAdmin, vendors]
  );

  const resetPinWithNameCode = useCallback(
    async (payload: {
      phone: string;
      nameCode: string;
      newPin: string;
      confirmPin: string;
      requireAdmin?: boolean;
    }) => {
      const cleanPhone = normalizeNigerianPhone(payload.phone);
      const cleanInputCode = (payload.nameCode || '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
      const cleanPin = payload.newPin.trim();
      const cleanConfirm = payload.confirmPin.trim();

      if (!isValidNigerianPhone(cleanPhone)) {
        throw new Error('Phone number must be 11 digits starting with 0 (e.g. 08012345678).');
      }
      if (cleanInputCode.length < 2) {
        throw new Error('Enter the first 4 letters of your registered Brand Name.');
      }
      if (!isValidPin(cleanPin)) {
        throw new Error('New PIN must be 4 digits.');
      }
      if (cleanPin !== cleanConfirm) {
        throw new Error('PINs do not match. Please enter the same 4-digit PIN.');
      }

      const vendorId = makeVendorDocId(cleanPhone);

      if (!firebaseInitialized || !db) {
        const localVendors = readLocalJson<VendorAccount[]>(LOCAL_VENDORS_KEY, []);
        const target = localVendors.find((v) => v.id === vendorId);
        if (!target) {
          throw new Error('Phone number not found. Check your number or Sign Up.');
        }
        if (target.status === 'suspended') {
          throw new Error('This account is suspended. Please call Admin on 0911 658 6105.');
        }
        if (payload.requireAdmin && target.role !== 'admin') {
          throw new Error('This phone number is a Vendor account, not an Admin account.');
        }
        const expectedCode = getVendorNameCode(target.brandName || '');
        if (!expectedCode || cleanInputCode.slice(0, 4) !== expectedCode) {
          throw new Error('Name Code does not match the first 4 letters of this account name.');
        }
        const salt = generatePinSalt();
        const pinHash = await hashPinWithSalt(cleanPin, salt);
        const authMap = readLocalJson<Record<string, { phone: string; pinSalt: string; pinHash: string; role: string }>>(LOCAL_VENDOR_AUTH_KEY, {});
        authMap[vendorId] = { phone: cleanPhone, pinSalt: salt, pinHash, role: target.role };
        writeLocalJson(LOCAL_VENDOR_AUTH_KEY, authMap);
        setVendors((prev) =>
          prev.map((v) =>
            v.id === vendorId ? { ...v, pinResetCount: (v.pinResetCount || 0) + 1 } : v
          )
        );
        return;
      }

      const vendorRef = doc(db, 'vendors', vendorId);
      const authRef = doc(db, 'vendor_auth', vendorId);
      const [vendorSnap, authSnap] = await Promise.all([getDoc(vendorRef), getDoc(authRef)]);
      if (!vendorSnap.exists() || !authSnap.exists()) {
        throw new Error('Phone number not found. Check your number or Sign Up.');
      }

      const vData = vendorSnap.data() as Omit<VendorAccount, 'id'>;
      if (vData.status === 'suspended') {
        throw new Error('This account is suspended. Please call Admin on 0911 658 6105.');
      }
      if (payload.requireAdmin && vData.role !== 'admin') {
        throw new Error('This phone number is a Vendor account, not an Admin account.');
      }

      const expectedCode = getVendorNameCode(vData.brandName || '');
      if (!expectedCode || cleanInputCode.slice(0, 4) !== expectedCode) {
        throw new Error('Name Code does not match the first 4 letters of this account name.');
      }

      const salt = generatePinSalt();
      const pinHash = await hashPinWithSalt(cleanPin, salt);
      const currentResets = Number(vData.pinResetCount) || 0;
      const resetLogId = `rst_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

      const batch = writeBatch(db);
      batch.update(authRef, {
        pinSalt: salt,
        pinHash,
        updatedAt: serverTimestamp(),
      });
      batch.update(vendorRef, {
        pinResetCount: currentResets + 1,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'pin_resets', resetLogId), {
        vendorId,
        phone: cleanPhone,
        channel: 'name_code',
        status: 'completed',
        ownerId: vendorId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `vendor_auth/${vendorId}`);
      }
    },
    []
  );

  const adminBulkResetVendorPins = useCallback(
    async (vendorIds: string[]): Promise<{ count: number }> => {
      if (!isAdmin) throw new Error('Admin access required to bulk reset PINs.');
      const uniqueIds = Array.from(new Set(vendorIds)).filter((id) => /^vnd_[0-9]{10,15}$/.test(id));
      if (uniqueIds.length === 0) {
        throw new Error('Select at least one vendor account to reset.');
      }

      if (!firebaseInitialized || !db) {
        const authMap = readLocalJson<Record<string, { phone: string; pinSalt: string; pinHash: string; role: string }>>(LOCAL_VENDOR_AUTH_KEY, {});
        let count = 0;
        const nextVendors = [...vendors];
        for (const vid of uniqueIds) {
          const idx = nextVendors.findIndex((v) => v.id === vid);
          if (idx < 0) continue;
          const phone = normalizeVendorPhone(nextVendors[idx].phone);
          if (!isValidTenPlusPhone(phone)) continue;
          const last4 = phone.slice(-4);
          const salt = generatePinSalt();
          const pinHash = await hashPinWithSalt(last4, salt);
          authMap[vid] = { phone, pinSalt: salt, pinHash, role: nextVendors[idx].role };
          nextVendors[idx] = {
            ...nextVendors[idx],
            pinResetCount: (nextVendors[idx].pinResetCount || 0) + 1,
          };
          count += 1;
        }
        writeLocalJson(LOCAL_VENDOR_AUTH_KEY, authMap);
        setVendors(nextVendors);
        return { count };
      }

      let processed = 0;
      for (let i = 0; i < uniqueIds.length; i += 100) {
        const chunk = uniqueIds.slice(i, i + 100);
        const batch = writeBatch(db);
        for (const vid of chunk) {
          const [vSnap, aSnap] = await Promise.all([
            getDoc(doc(db, 'vendors', vid)),
            getDoc(doc(db, 'vendor_auth', vid)),
          ]);
          if (!vSnap.exists() || !aSnap.exists()) continue;
          const vData = vSnap.data() as Omit<VendorAccount, 'id'>;
          const phone = normalizeVendorPhone(vData.phone);
          if (!isValidTenPlusPhone(phone)) continue;
          const last4 = phone.slice(-4);
          const salt = generatePinSalt();
          const pinHash = await hashPinWithSalt(last4, salt);
          const resetLogId = `rst_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

          batch.update(doc(db, 'vendor_auth', vid), {
            pinSalt: salt,
            pinHash,
            updatedAt: serverTimestamp(),
          });
          batch.update(doc(db, 'vendors', vid), {
            pinResetCount: (Number(vData.pinResetCount) || 0) + 1,
            updatedAt: serverTimestamp(),
          });
          batch.set(doc(db, 'pin_resets', resetLogId), {
            vendorId: vid,
            phone,
            channel: 'admin_bulk',
            status: 'completed',
            ownerId: vid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          processed += 1;
        }
        if (processed > 0) {
          try {
            await batch.commit();
          } catch (err) {
            handleFirestoreError(err, OperationType.UPDATE, 'vendor_auth/bulk_reset');
          }
        }
      }

      if (processed === 0) {
        throw new Error('No eligible vendor accounts found to reset.');
      }
      return { count: processed };
    },
    [isAdmin, vendors]
  );

  const adminCreateVendorAccount = useCallback(
    async (payload: { brandName: string; phone: string; pin: string }): Promise<VendorAccount> => {
      if (!isAdmin) throw new Error('Admin access required.');
      const cleanBrand = payload.brandName.trim().slice(0, 100);
      const cleanPhone = normalizeNigerianPhone(payload.phone);
      const cleanPin = payload.pin.trim();

      if (cleanBrand.length < 2) {
        throw new Error('Brand Name must be at least 2 characters.');
      }
      if (!isValidNigerianPhone(cleanPhone)) {
        throw new Error('Phone number must be 11 digits starting with 0.');
      }
      if (!isValidPin(cleanPin)) {
        throw new Error('PIN must be 4 digits.');
      }

      const vendorId = makeVendorDocId(cleanPhone);
      const salt = generatePinSalt();
      const pinHash = await hashPinWithSalt(cleanPin, salt);
      const trialExpiresAt = Date.now() + 7 * 24 * 60 * 60 * 1000;

      if (!firebaseInitialized || !db) {
        if (vendors.some((v) => v.id === vendorId)) {
          throw new Error('A vendor account with this phone number already exists.');
        }
        const createdLocal: VendorAccount = {
          id: vendorId,
          brandName: cleanBrand,
          phone: cleanPhone,
          role: 'vendor',
          status: 'active',
          ownerId: vendorId,
          pinResetCount: 0,
          currentPlan: 'starter',
          planExpiresAt: trialExpiresAt,
          productLimit: 3,
        };
        const authMap = readLocalJson<Record<string, { phone: string; pinSalt: string; pinHash: string; role: string }>>(LOCAL_VENDOR_AUTH_KEY, {});
        authMap[vendorId] = { phone: cleanPhone, pinSalt: salt, pinHash, role: 'vendor' };
        writeLocalJson(LOCAL_VENDOR_AUTH_KEY, authMap);
        setVendors((prev) => [createdLocal, ...prev]);
        return createdLocal;
      }

      const existingSnap = await getDoc(doc(db, 'vendors', vendorId));
      if (existingSnap.exists()) {
        throw new Error('A vendor account with this phone number already exists.');
      }

      const batch = writeBatch(db);
      batch.set(doc(db, 'vendors', vendorId), {
        brandName: cleanBrand,
        phone: cleanPhone,
        role: 'vendor',
        status: 'active',
        pinResetCount: 0,
        currentPlan: 'starter',
        planExpiresAt: trialExpiresAt,
        productLimit: 3,
        ownerId: vendorId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'vendor_auth', vendorId), {
        phone: cleanPhone,
        pinSalt: salt,
        pinHash,
        role: 'vendor',
        ownerId: vendorId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `vendors/${vendorId}`);
      }

      return {
        id: vendorId,
        brandName: cleanBrand,
        phone: cleanPhone,
        role: 'vendor',
        status: 'active',
        ownerId: vendorId,
        pinResetCount: 0,
        currentPlan: 'starter',
        planExpiresAt: trialExpiresAt,
        productLimit: 3,
      };
    },
    [isAdmin, vendors]
  );

  const adminSetVendorStatus = useCallback(
    async (vendorId: string, status: 'active' | 'suspended') => {
      if (!isAdmin) throw new Error('Admin access required.');
      if (vendorId === currentVendor?.id && status === 'suspended') {
        throw new Error('You cannot suspend your own currently logged-in Admin account.');
      }
      if (!firebaseInitialized || !db) {
        setVendors((prev) => prev.map((v) => (v.id === vendorId ? { ...v, status } : v)));
        return;
      }
      try {
        await updateDoc(doc(db, 'vendors', vendorId), {
          status,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `vendors/${vendorId}`);
      }
    },
    [isAdmin, currentVendor]
  );

  const signOutUser = useCallback(async () => {
    setCurrentVendor(null);
    setActiveAdminAccount(null);
    setAdminResetNotice(null);
    try {
      localStorage.removeItem(VENDOR_SESSION_KEY);
      localStorage.removeItem(ADMIN_SESSION_KEY);
    } catch {
      // ignore
    }
    if (firebaseInitialized && auth?.currentUser) {
      await signOut(auth);
    }
    setMyAdminRecord(null);
  }, []);

  const logoutAdmin = useCallback(async () => {
    setActiveAdminAccount(null);
    setAdminResetNotice(null);
    setAdminViewMode('admin');
    try {
      localStorage.removeItem(ADMIN_SESSION_KEY);
    } catch {
      // ignore
    }
    if (firebaseInitialized && auth?.currentUser) {
      await signOut(auth);
    }
    setMyAdminRecord(null);
  }, []);

  const saveVendorStall = useCallback(
    async (payload: {
      stallId?: string;
      vendorName: string;
      stallName: string;
      phone: string;
      marketId: string;
      image: string;
      profileImage?: string;
      areaName?: string;
      landmark?: string;
      latitude?: number;
      longitude?: number;
      showExactLocation?: boolean;
      isHomeBased?: boolean;
      locationType?: StallLocationType;
      customState?: SEState;
      customLga?: string;
      townOrMarket?: string;
      pickupAvailable?: boolean;
      pickupLocation?: string;
      deliveryInTownEnabled?: boolean;
      deliveryInTownFee?: number;
      deliveryInStateEnabled?: boolean;
      deliveryInStateFee?: number;
      deliveryOtherSEEnabled?: boolean;
      deliveryOtherSEFee?: number;
      deliveryNote?: string;
      unlistedMarket?: {
        name: string;
        state: SEState;
        lga: string;
        marketDay: MarketDay;
        location?: string;
      };
      description: string;
      categories: ItemCategory[];
    }) => {
      if (!activeActorId) throw new Error('Please log in with your phone number and 4-digit PIN to manage your stall.');
      const stallId = payload.stallId || `stall_${makeSafeId(activeActorId.slice(0, 16))}_${Date.now().toString(36)}`;
      const hasFs = Boolean(firebaseInitialized && db);
      const batch = hasFs ? writeBatch(db) : null;

      const resolvedLocationType: StallLocationType =
        payload.locationType ||
        (payload.marketId === '__home_shop__' || payload.marketId === 'mkt_home_shop'
          ? 'home_shop'
          : payload.marketId === '__online_only__' || payload.marketId === 'mkt_online_only'
            ? 'online_only'
            : payload.isHomeBased
              ? 'home_shop'
              : 'in_market');

      let resolvedMarketId = payload.marketId;
      let resolvedMarketName = '';
      let resolvedState: SEState = payload.customState || 'Anambra';
      const stateDefaultLga = STATE_LGAS[resolvedState]?.[0] || resolvedState;
      let resolvedLga = (payload.customLga || stateDefaultLga).trim().slice(0, 80) || stateDefaultLga;
      let resolvedMarketDay: MarketDay = 'Eke';
      const resolvedIsHomeBased = resolvedLocationType === 'home_shop';

      if (payload.unlistedMarket && resolvedLocationType === 'in_market') {
        const cleanMarketName = (payload.unlistedMarket.name || '').trim().slice(0, 100);
        if (cleanMarketName.length < 2) {
          throw new Error('Please type your market name (at least 2 characters).');
        }
        const existingMatch = [...markets, ...pendingMarkets].find(
          (m) =>
            m.name.trim().toLowerCase() === cleanMarketName.toLowerCase() &&
            m.state === payload.unlistedMarket!.state
        );
        if (existingMatch) {
          resolvedMarketId = existingMatch.id;
          resolvedMarketName = existingMatch.name.slice(0, 100);
          resolvedState = existingMatch.state;
          resolvedLga = existingMatch.lga.slice(0, 80);
          resolvedMarketDay = existingMatch.marketDay;

          if (hasFs && batch) {
            const existingMktRef = doc(db, 'markets', existingMatch.id);
            const existingMktSnap = await getDoc(existingMktRef);
            if (!existingMktSnap.exists()) {
              batch.set(existingMktRef, {
                name: resolvedMarketName,
                state: resolvedState,
                lga: resolvedLga,
                marketDay: resolvedMarketDay,
                location: (existingMatch.location || `${resolvedLga}, ${resolvedState}`).slice(0, 140),
                status: existingMatch.status === 'pending' ? 'pending' : 'active',
                ownerId: activeActorId,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
          }
        } else {
          resolvedMarketId = `mkt_req_${makeSafeId(cleanMarketName).slice(0, 32)}_${Date.now().toString(36)}`;
          resolvedMarketName = cleanMarketName;
          resolvedState = payload.unlistedMarket.state;
          const unlistedDefaultLga = STATE_LGAS[resolvedState]?.[0] || resolvedState;
          resolvedLga = (payload.unlistedMarket.lga || unlistedDefaultLga).trim().slice(0, 80) || unlistedDefaultLga;
          resolvedMarketDay = payload.unlistedMarket.marketDay || 'Eke';
          const pendingLocation = (
            payload.unlistedMarket.location ||
            payload.landmark ||
            payload.areaName ||
            `${resolvedLga}, ${resolvedState}`
          )
            .trim()
            .slice(0, 140);

          if (hasFs && batch) {
            batch.set(doc(db, 'markets', resolvedMarketId), {
              name: resolvedMarketName,
              state: resolvedState,
              lga: resolvedLga,
              marketDay: resolvedMarketDay,
              location: pendingLocation.length >= 2 ? pendingLocation : `${resolvedLga}, ${resolvedState}`,
              status: 'pending',
              ownerId: activeActorId,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } else {
            const newPendingMarket: Market = {
              id: resolvedMarketId,
              name: resolvedMarketName,
              state: resolvedState,
              lga: resolvedLga,
              marketDay: resolvedMarketDay,
              location: pendingLocation.length >= 2 ? pendingLocation : `${resolvedLga}, ${resolvedState}`,
              status: 'pending',
              ownerId: activeActorId,
            };
            setFsPendingMarkets((prev) => [newPendingMarket, ...prev]);
          }
        }
      } else if (resolvedLocationType === 'home_shop') {
        resolvedMarketId = 'mkt_home_shop';
        resolvedMarketName = `${resolvedLga} - Home Shop`.slice(0, 100);
        if (hasFs && batch) {
          const homeRef = doc(db, 'markets', 'mkt_home_shop');
          const homeSnap = await getDoc(homeRef);
          if (!homeSnap.exists()) {
            batch.set(homeRef, {
              name: 'Home / Street Shop',
              state: resolvedState,
              lga: resolvedLga,
              marketDay: 'Eke',
              location: 'Independent Home or Street Shop',
              status: 'archived',
              ownerId: activeActorId,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        }
      } else if (resolvedLocationType === 'online_only') {
        resolvedMarketId = 'mkt_online_only';
        resolvedMarketName = `${resolvedLga} - Online Only`.slice(0, 100);
        if (hasFs && batch) {
          const onlineRef = doc(db, 'markets', 'mkt_online_only');
          const onlineSnap = await getDoc(onlineRef);
          if (!onlineSnap.exists()) {
            batch.set(onlineRef, {
              name: 'Online / Delivery Only',
              state: resolvedState,
              lga: resolvedLga,
              marketDay: 'Eke',
              location: 'Online Delivery Only',
              status: 'archived',
              ownerId: activeActorId,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        }
      } else {
        const allKnown = [...markets, ...pendingMarkets];
        const market =
          allKnown.find((m) => m.id === payload.marketId) ||
          allKnown.find((m) => payload.customState && m.state === payload.customState) ||
          SEED_MARKETS[0];
        resolvedMarketId = market.id;
        resolvedMarketName = market.name.slice(0, 100);
        resolvedState = payload.customState || market.state;
        resolvedLga = (payload.customLga || market.lga).slice(0, 80);
        resolvedMarketDay = market.marketDay;

        if (hasFs && batch) {
          const marketRef = doc(db, 'markets', market.id);
          const marketSnap = await getDoc(marketRef);
          if (!marketSnap.exists()) {
            batch.set(marketRef, {
              name: market.name.slice(0, 100),
              state: market.state,
              lga: market.lga.slice(0, 80),
              marketDay: market.marketDay,
              location: market.location.slice(0, 140),
              status: market.status === 'pending' ? 'pending' : 'active',
              ownerId: activeActorId,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        }
      }

      const stallRef = hasFs ? doc(db, 'stalls', stallId) : null;
      const existingStallSnap = hasFs && stallRef ? await getDoc(stallRef) : null;
      const existingLocalStall = stalls.find((s) => s.id === stallId);
      const stallExistsBefore = Boolean(
        (existingStallSnap && existingStallSnap.exists()) || existingLocalStall
      );

      const cleanedCategories = payload.categories
        .map((c) => categoryDirectory.resolveEffectiveCategory(c) || formatCategoryDisplay(c))
        .filter((c) => c.length >= 2)
        .map((c) => c.slice(0, 60));
      const safeCategories = (cleanedCategories.length > 0 ? cleanedCategories : ['Foodstuff']).slice(0, 12);

      if (hasFs && batch) {
        for (const catName of safeCategories) {
          const key = normalizeCategoryKey(catName);
          if (ITEM_CATEGORIES.some((def) => normalizeCategoryKey(def) === key)) continue;
          const catId = `cat_${makeSafeId(key).slice(0, 60)}`;
          const catRef = doc(db, 'categories', catId);
          const catSnap = await getDoc(catRef);
          if (!catSnap.exists()) {
            batch.set(catRef, {
              name: catName,
              normalizedKey: key.slice(0, 60),
              status: 'suggested',
              suggestedBy: payload.stallName.trim().slice(0, 80),
              ownerId: activeActorId,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        }
      }

      const safeImage = (payload.image || '').trim();
      const safeProfileImage = (payload.profileImage || '').trim();
      if (safeImage.length > 480000 || safeProfileImage.length > 300000) {
        throw new Error('Picture too big, pick smaller one');
      }
      const safeAreaName = (payload.areaName || '').trim().slice(0, 120);
      const safeLandmark = (payload.landmark || '').trim().slice(0, 160);
      const hasCoords =
        typeof payload.latitude === 'number' &&
        Number.isFinite(payload.latitude) &&
        typeof payload.longitude === 'number' &&
        Number.isFinite(payload.longitude);

      const cleanTownOrMarket = (
        payload.townOrMarket ||
        safeAreaName ||
        (resolvedLocationType === 'in_market' ? resolvedMarketName : '') ||
        resolvedLga
      )
        .trim()
        .slice(0, 100);
      const resolvedPickupAvailable = payload.pickupAvailable !== false;
      const cleanPickupLocation = (
        payload.pickupLocation ||
        safeLandmark ||
        cleanTownOrMarket ||
        resolvedMarketName
      )
        .trim()
        .slice(0, 160);
      const resolvedDeliveryInTownEnabled = Boolean(payload.deliveryInTownEnabled);
      const resolvedDeliveryInTownFee = resolvedDeliveryInTownEnabled
        ? Math.max(0, Math.min(1000000, Math.round(Number(payload.deliveryInTownFee) || 0)))
        : 0;
      const resolvedDeliveryInStateEnabled = Boolean(payload.deliveryInStateEnabled);
      const resolvedDeliveryInStateFee = resolvedDeliveryInStateEnabled
        ? Math.max(0, Math.min(1000000, Math.round(Number(payload.deliveryInStateFee) || 0)))
        : 0;
      const resolvedDeliveryOtherSEEnabled = Boolean(payload.deliveryOtherSEEnabled);
      const resolvedDeliveryOtherSEFee = resolvedDeliveryOtherSEEnabled
        ? Math.max(0, Math.min(1000000, Math.round(Number(payload.deliveryOtherSEFee) || 0)))
        : 0;
      const cleanDeliveryNote = (payload.deliveryNote || '').trim().slice(0, 300);

      const locationFields: Record<string, unknown> = {
        areaName: safeAreaName,
        landmark: safeLandmark,
        showExactLocation: payload.showExactLocation !== false,
        isHomeBased: resolvedIsHomeBased,
        locationType: resolvedLocationType,
        townOrMarket: cleanTownOrMarket,
        pickupAvailable: resolvedPickupAvailable,
        pickupLocation: cleanPickupLocation,
        deliveryInTownEnabled: resolvedDeliveryInTownEnabled,
        deliveryInTownFee: resolvedDeliveryInTownFee,
        deliveryInStateEnabled: resolvedDeliveryInStateEnabled,
        deliveryInStateFee: resolvedDeliveryInStateFee,
        deliveryOtherSEEnabled: resolvedDeliveryOtherSEEnabled,
        deliveryOtherSEFee: resolvedDeliveryOtherSEFee,
        deliveryNote: cleanDeliveryNote,
      };
      if (hasCoords) {
        locationFields.latitude = Number(payload.latitude!.toFixed(6));
        locationFields.longitude = Number(payload.longitude!.toFixed(6));
      }

      const stallSlug = makeStallSlug(payload.stallName, stallId);

      if (hasFs && batch && stallRef) {
        if (!existingStallSnap?.exists()) {
          batch.set(stallRef, {
            slug: stallSlug,
            vendorId: activeActorId,
            vendorName: payload.vendorName.trim().slice(0, 80),
            stallName: payload.stallName.trim().slice(0, 100),
            phone: payload.phone.trim().slice(0, 24),
            marketId: resolvedMarketId,
            marketName: resolvedMarketName,
            state: resolvedState,
            lga: resolvedLga,
            marketDay: resolvedMarketDay,
            image: safeImage,
            profileImage: safeProfileImage,
            ...locationFields,
            description: payload.description.trim().slice(0, 500),
            categories: safeCategories,
            approvalStatus: 'approved',
            pictureHidden: false,
            status: 'active',
            ownerId: activeActorId,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.update(stallRef, {
            slug: stallSlug,
            vendorId: activeActorId,
            vendorName: payload.vendorName.trim().slice(0, 80),
            stallName: payload.stallName.trim().slice(0, 100),
            phone: payload.phone.trim().slice(0, 24),
            marketId: resolvedMarketId,
            marketName: resolvedMarketName,
            state: resolvedState,
            lga: resolvedLga,
            marketDay: resolvedMarketDay,
            image: safeImage,
            profileImage: safeProfileImage,
            ...locationFields,
            description: payload.description.trim().slice(0, 500),
            categories: safeCategories,
            updatedAt: serverTimestamp(),
          });
        }
      }

      const shouldSyncVendorBrand = Boolean(
        currentVendor &&
          currentVendor.id === activeActorId &&
          currentVendor.role === 'vendor' &&
          (currentVendor.brandName.startsWith('Vendor ') || !currentVendor.brandName.trim()) &&
          payload.stallName.trim().length >= 2
      );
      const nextVendorBrand = payload.stallName.trim().slice(0, 100);
      if (shouldSyncVendorBrand && hasFs && batch) {
        batch.update(doc(db, 'vendors', activeActorId), {
          brandName: nextVendorBrand,
          updatedAt: serverTimestamp(),
        });
      }

      if (hasFs && typeof navigator !== 'undefined' && navigator.onLine === false) {
        throw new Error('Network weak, try again on WiFi');
      }

      try {
        if (hasFs && batch) {
          await Promise.race([
            batch.commit(),
            new Promise<never>((_, reject) =>
              window.setTimeout(() => reject(new Error('Network weak, try again on WiFi')), 25000)
            ),
          ]);
        }
        if (shouldSyncVendorBrand) {
          setCurrentVendor((prev) =>
            prev && prev.id === activeActorId ? { ...prev, brandName: nextVendorBrand } : prev
          );
          setVendors((prev) =>
            prev.map((v) => (v.id === activeActorId ? { ...v, brandName: nextVendorBrand } : v))
          );
        }
        const savedStallObj: Stall = {
          id: stallId,
          slug: stallSlug,
          vendorId: activeActorId,
          vendorName: payload.vendorName.trim().slice(0, 80),
          stallName: payload.stallName.trim().slice(0, 100),
          phone: payload.phone.trim().slice(0, 24),
          marketId: resolvedMarketId,
          marketName: resolvedMarketName,
          state: resolvedState,
          lga: resolvedLga,
          marketDay: resolvedMarketDay,
          image: safeImage,
          profileImage: safeProfileImage,
          areaName: safeAreaName,
          landmark: safeLandmark,
          latitude: hasCoords ? Number(payload.latitude!.toFixed(6)) : undefined,
          longitude: hasCoords ? Number(payload.longitude!.toFixed(6)) : undefined,
          showExactLocation: payload.showExactLocation !== false,
          isHomeBased: resolvedIsHomeBased,
          locationType: resolvedLocationType,
          townOrMarket: cleanTownOrMarket,
          pickupAvailable: resolvedPickupAvailable,
          pickupLocation: cleanPickupLocation,
          deliveryInTownEnabled: resolvedDeliveryInTownEnabled,
          deliveryInTownFee: resolvedDeliveryInTownFee,
          deliveryInStateEnabled: resolvedDeliveryInStateEnabled,
          deliveryInStateFee: resolvedDeliveryInStateFee,
          deliveryOtherSEEnabled: resolvedDeliveryOtherSEEnabled,
          deliveryOtherSEFee: resolvedDeliveryOtherSEFee,
          deliveryNote: cleanDeliveryNote,
          description: payload.description.trim().slice(0, 500),
          categories: safeCategories,
          approvalStatus: existingStallSnap?.exists()
            ? (existingStallSnap.data()?.approvalStatus as Stall['approvalStatus']) || 'approved'
            : existingLocalStall?.approvalStatus || 'approved',
          pictureHidden: existingStallSnap?.exists()
            ? Boolean(existingStallSnap.data()?.pictureHidden)
            : Boolean(existingLocalStall?.pictureHidden),
          status: existingStallSnap?.exists()
            ? (existingStallSnap.data()?.status as Stall['status']) || 'active'
            : existingLocalStall?.status || 'active',
          ownerId: activeActorId,
        };
        const prevStallData = existingStallSnap?.exists()
          ? (existingStallSnap.data() as Partial<Stall>)
          : stallExistsBefore
            ? existingLocalStall
            : undefined;

        setFsStalls((prev) => {
          const exists = prev.some((s) => s.id === stallId);
          return exists
            ? prev.map((s) => (s.id === stallId ? { ...s, ...savedStallObj } : s))
            : [...prev, savedStallObj];
        });

        // Automatic notifications when vendor changes market, location, phone, or market day
        if (prevStallData) {
          const prevLoc = `${prevStallData.marketId}|${prevStallData.areaName || ''}|${prevStallData.landmark || ''}|${prevStallData.phone || ''}|${prevStallData.state || ''}|${prevStallData.lga || ''}`;
          const nextLoc = `${resolvedMarketId}|${safeAreaName}|${safeLandmark}|${payload.phone.trim()}|${resolvedState}|${resolvedLga}`;
          const locLabel = formatStallLocationLabel(savedStallObj);

          if (prevLoc !== nextLoc) {
            void dispatchNotification({
              type: 'location_change',
              title: `${savedStallObj.stallName} updated stall location`,
              message: `${savedStallObj.vendorName} update stall location/phone: ${resolvedMarketName} - ${locLabel} (${savedStallObj.phone})`,
              waLine: `Location/Phone update: ${resolvedMarketName} - ${locLabel} (${savedStallObj.phone})`,
              vendorId: activeActorId,
              vendorName: savedStallObj.vendorName,
              vendorPhoto: safeProfileImage || safeImage,
              vendorPhone: savedStallObj.phone,
              stallId,
              stallSlug: stallSlug,
              stallLocation: locLabel,
              marketId: resolvedMarketId,
              marketName: resolvedMarketName,
              marketDay: resolvedMarketDay,
              targetAudience: 'all',
            });
          } else if (prevStallData.marketDay && prevStallData.marketDay !== resolvedMarketDay) {
            void dispatchNotification({
              type: 'market_day_change',
              title: `${savedStallObj.stallName} changed market day`,
              message: `${savedStallObj.vendorName} (${savedStallObj.stallName}) change market day from ${prevStallData.marketDay} to ${resolvedMarketDay} at ${resolvedMarketName}`,
              waLine: `Market day change: Now trading on ${resolvedMarketDay} at ${resolvedMarketName}`,
              vendorId: activeActorId,
              vendorName: savedStallObj.vendorName,
              vendorPhoto: safeProfileImage || safeImage,
              vendorPhone: savedStallObj.phone,
              stallId,
              stallSlug: stallSlug,
              stallLocation: locLabel,
              marketId: resolvedMarketId,
              marketName: resolvedMarketName,
              marketDay: resolvedMarketDay,
              targetAudience: 'all',
            });
          }
        }
        return stallId;
      } catch (err) {
        if (err instanceof Error && err.message.includes('Network weak')) {
          throw err;
        }
        handleFirestoreError(err, OperationType.WRITE, `stalls/${stallId}`);
      }
    },
    [activeActorId, currentVendor, markets, pendingMarkets, categoryDirectory, stalls, dispatchNotification]
  );

  const approvePendingMarket = useCallback(
    async (
      marketId: string,
      edits?: {
        name?: string;
        state?: SEState;
        lga?: string;
        marketDay?: MarketDay;
        marketDays?: MarketDay[];
        isDaily?: boolean;
        location?: string;
        image?: string;
        gallery?: string[];
      }
    ) => {
      if (!activeActorId || !isAdmin) throw new Error('Admin access required.');
      const target = pendingMarkets.find((m) => m.id === marketId);
      if (!target) throw new Error('Pending market not found.');

      const actorForWrite =
        activeAdminAccount?.id ||
        (currentVendor?.role === 'admin' ? currentVendor.id : user?.uid) ||
        activeActorId;

      const nextName = (edits?.name ?? target.name).trim().slice(0, 100);
      const nextState = edits?.state ?? target.state;
      const nextLga = (edits?.lga ?? target.lga).trim().slice(0, 80);
      const nextIsDaily = Boolean(edits?.isDaily ?? target.isDaily);
      const cleanDays = nextIsDaily
        ? [...MARKET_DAYS]
        : Array.from(
            new Set(
              (edits?.marketDays && edits.marketDays.length > 0
                ? edits.marketDays
                : target.marketDays && target.marketDays.length > 0
                  ? target.marketDays
                  : [edits?.marketDay ?? target.marketDay]
              ).filter((d): d is MarketDay => MARKET_DAYS.includes(d))
            )
          );
      const safeDays: MarketDay[] = cleanDays.length > 0 ? cleanDays : [edits?.marketDay ?? target.marketDay];
      const nextMarketDay = safeDays[0];
      const nextLocation = (edits?.location ?? target.location).trim().slice(0, 140);
      const nextImage = (edits?.image !== undefined ? edits.image : target.image || '').trim();
      const nextGallery = (
        edits?.gallery !== undefined ? edits.gallery : target.gallery || []
      )
        .map((g) => (g || '').trim())
        .filter(Boolean)
        .slice(0, 4);

      if (nextName.length < 2) {
        throw new Error('Market name must be at least 2 characters.');
      }
      if (nextImage.length > 480000 || nextGallery.some((g) => g.length > 240000)) {
        throw new Error('Picture too big, pick smaller one');
      }

      if (!firebaseInitialized || !db) {
        const updatedMkt: Market = {
          ...target,
          name: nextName,
          state: nextState,
          lga: nextLga,
          marketDay: nextMarketDay,
          marketDays: safeDays,
          isDaily: nextIsDaily,
          location: nextLocation.length >= 2 ? nextLocation : `${nextLga}, ${nextState}`,
          image: nextImage,
          gallery: nextGallery,
          status: 'active',
          updatedBy: actorForWrite,
        };
        setFsPendingMarkets((prev) => prev.filter((m) => m.id !== marketId));
        setFsMarkets((prev) => [updatedMkt, ...prev.filter((m) => m.id !== marketId)]);
        return;
      }

      const ref = doc(db, 'markets', marketId);
      try {
        await updateDoc(ref, {
          name: nextName,
          state: nextState,
          lga: nextLga,
          marketDay: nextMarketDay,
          marketDays: safeDays,
          isDaily: nextIsDaily,
          location: nextLocation.length >= 2 ? nextLocation : `${nextLga}, ${nextState}`,
          image: nextImage,
          gallery: nextGallery,
          status: 'active',
          updatedBy: actorForWrite,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `markets/${marketId}`);
      }
    },
    [activeActorId, isAdmin, pendingMarkets, activeAdminAccount, currentVendor, user]
  );

  const updateAdminMarket = useCallback(
    async (
      marketId: string,
      updates: {
        name: string;
        state: SEState;
        lga: string;
        marketDays: MarketDay[];
        isDaily: boolean;
        location: string;
        image?: string;
        gallery?: string[];
      }
    ): Promise<Market> => {
      if (!activeActorId || !isAdmin) {
        throw new Error('Admin access required to update markets.');
      }
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        throw new Error('Network weak, try again on WiFi');
      }

      const existingTarget = markets.find((m) => m.id === marketId);
      if (!existingTarget) {
        throw new Error('Selected market was not found.');
      }

      const actorForWrite =
        activeAdminAccount?.id ||
        (currentVendor?.role === 'admin' ? currentVendor.id : user?.uid) ||
        activeActorId;

      const cleanName = (updates.name || existingTarget.name).trim().slice(0, 100);
      const cleanState = updates.state || existingTarget.state;
      const cleanLga = (updates.lga || existingTarget.lga).trim().slice(0, 80);
      const cleanLocationRaw = (updates.location || existingTarget.location).trim().slice(0, 140);
      const cleanLocation =
        cleanLocationRaw.length >= 2 ? cleanLocationRaw : `${cleanLga}, ${cleanState}`;
      const cleanIsDaily = Boolean(updates.isDaily);
      const rawDays = Array.from(
        new Set((updates.marketDays || []).filter((d): d is MarketDay => MARKET_DAYS.includes(d)))
      );
      const cleanMarketDays: MarketDay[] = cleanIsDaily
        ? [...MARKET_DAYS]
        : rawDays.length > 0
          ? rawDays
          : [existingTarget.marketDay];
      const primaryDay: MarketDay = cleanMarketDays[0] || existingTarget.marketDay;
      const cleanImage = (updates.image !== undefined ? updates.image : existingTarget.image || '').trim();
      const cleanGallery = (
        updates.gallery !== undefined ? updates.gallery : existingTarget.gallery || []
      )
        .map((g) => (g || '').trim())
        .filter(Boolean)
        .slice(0, 4);

      if (cleanName.length < 2) {
        throw new Error('Market name must be at least 2 characters.');
      }
      if (cleanLga.length < 2) {
        throw new Error('Please enter a valid LGA.');
      }
      if (cleanImage.length > 480000 || cleanGallery.some((g) => g.length > 240000)) {
        throw new Error('Picture too big, pick smaller one');
      }

      if (firebaseInitialized && db) {
        const marketRef = doc(db, 'markets', marketId);
        try {
          const snap = await getDoc(marketRef);
          const payloadToSave = {
            name: cleanName,
            state: cleanState,
            lga: cleanLga,
            marketDay: primaryDay,
            marketDays: cleanMarketDays,
            isDaily: cleanIsDaily,
            location: cleanLocation,
            image: cleanImage,
            gallery: cleanGallery,
            status: 'active' as const,
            updatedBy: actorForWrite,
            updatedAt: serverTimestamp(),
          };

          if (snap.exists()) {
            await updateDoc(marketRef, payloadToSave);
          } else {
            await setDoc(marketRef, {
              ...payloadToSave,
              ownerId: existingTarget.ownerId || actorForWrite,
              createdAt: serverTimestamp(),
            });
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `markets/${marketId}`);
        }
      }

      const savedMarket: Market = {
        ...existingTarget,
        name: cleanName,
        city: existingTarget.city || resolveMarketCity({ ...existingTarget, name: cleanName, state: cleanState, lga: cleanLga, location: cleanLocation }),
        state: cleanState,
        lga: cleanLga,
        marketDay: primaryDay,
        marketDays: cleanMarketDays,
        isDaily: cleanIsDaily,
        location: cleanLocation,
        image: cleanImage,
        gallery: cleanGallery,
        status: 'active',
        updatedBy: actorForWrite,
      };

      setFsMarkets((prev) => {
        const idx = prev.findIndex((m) => m.id === marketId);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = savedMarket;
          return next;
        }
        return [savedMarket, ...prev];
      });

      return savedMarket;
    },
    [activeActorId, isAdmin, markets, activeAdminAccount, currentVendor, user]
  );

  const rejectPendingMarket = useCallback(
    async (marketId: string) => {
      if (!activeActorId || !isAdmin) throw new Error('Admin access required.');
      const actorForWrite =
        activeAdminAccount?.id ||
        (currentVendor?.role === 'admin' ? currentVendor.id : user?.uid) ||
        activeActorId;
      if (!firebaseInitialized || !db) {
        setFsPendingMarkets((prev) => prev.filter((m) => m.id !== marketId));
        return;
      }
      try {
        await updateDoc(doc(db, 'markets', marketId), {
          status: 'archived',
          updatedBy: actorForWrite,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `markets/${marketId}`);
      }
    },
    [activeActorId, isAdmin, activeAdminAccount, currentVendor, user]
  );

  const updateStallPictures = useCallback(
    async (payload: { stallId: string; image: string; profileImage: string }) => {
      if (!activeActorId) throw new Error('Please log in with your phone number and PIN to update stall pictures.');
      if (firebaseInitialized && typeof navigator !== 'undefined' && navigator.onLine === false) {
        throw new Error('Network weak, try again on WiFi');
      }
      const targetStall = stalls.find((s) => s.id === payload.stallId);
      if (!targetStall) throw new Error('Selected stall was not found.');
      if (targetStall.ownerId !== activeActorId && targetStall.vendorId !== activeActorId) {
        throw new Error('Only the stall vendor can upload or change stall pictures.');
      }

      const safeImage = (payload.image || '').trim();
      const safeProfileImage = (payload.profileImage || '').trim();
      if (safeImage.length > 480000 || safeProfileImage.length > 300000) {
        throw new Error('Picture too big, pick smaller one');
      }

      if (!firebaseInitialized || !db) {
        setFsStalls((prev) => {
          const exists = prev.some((s) => s.id === targetStall.id);
          return exists
            ? prev.map((s) =>
                s.id === targetStall.id
                  ? { ...s, image: safeImage, profileImage: safeProfileImage, pictureHidden: false }
                  : s
              )
            : [
                ...prev,
                {
                  ...targetStall,
                  image: safeImage,
                  profileImage: safeProfileImage,
                  pictureHidden: false,
                },
              ];
        });
        return;
      }

      const stallRef = doc(db, 'stalls', targetStall.id);
      let existingStall;
      try {
        existingStall = await Promise.race([
          getDoc(stallRef),
          new Promise<never>((_, reject) =>
            window.setTimeout(() => reject(new Error('Network weak, try again on WiFi')), 20000)
          ),
        ]);
      } catch (err) {
        if (err instanceof Error && err.message.includes('Network weak')) {
          throw err;
        }
        handleFirestoreError(err, OperationType.GET, `stalls/${targetStall.id}`);
      }

      const batch = writeBatch(db);

      if (!existingStall.exists()) {
        const market = markets.find((m) => m.id === targetStall.marketId) || SEED_MARKETS[0];
        const marketRef = doc(db, 'markets', market.id);
        const marketSnap = await getDoc(marketRef);
        if (!marketSnap.exists()) {
          batch.set(marketRef, {
            name: market.name.slice(0, 100),
            state: market.state,
            lga: market.lga.slice(0, 80),
            marketDay: market.marketDay,
            location: market.location.slice(0, 140),
            status: 'active',
            ownerId: activeActorId,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        batch.set(stallRef, {
          vendorId: activeActorId,
          vendorName: targetStall.vendorName.slice(0, 80),
          stallName: targetStall.stallName.slice(0, 100),
          phone: targetStall.phone.slice(0, 24),
          marketId: market.id,
          marketName: market.name.slice(0, 100),
          state: market.state,
          lga: market.lga.slice(0, 80),
          marketDay: market.marketDay,
          image: safeImage,
          profileImage: safeProfileImage,
          description: targetStall.description.slice(0, 500),
          categories: (targetStall.categories.length > 0 ? targetStall.categories : ['Foodstuff']).slice(0, 12),
          approvalStatus: 'approved',
          pictureHidden: false,
          status: 'active',
          ownerId: activeActorId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        const updateFields: Record<string, unknown> = {
          image: safeImage,
          profileImage: safeProfileImage,
          updatedAt: serverTimestamp(),
        };
        if (existingStall.data()?.pictureHidden === true) {
          updateFields.pictureHidden = false;
        }
        batch.update(stallRef, updateFields);
      }

      try {
        await Promise.race([
          batch.commit(),
          new Promise<never>((_, reject) =>
            window.setTimeout(() => reject(new Error('Network weak, try again on WiFi')), 25000)
          ),
        ]);
        setFsStalls((prev) => {
          const exists = prev.some((s) => s.id === targetStall.id);
          if (exists) {
            return prev.map((s) =>
              s.id === targetStall.id
                ? {
                    ...s,
                    image: safeImage,
                    profileImage: safeProfileImage,
                    pictureHidden: false,
                  }
                : s
            );
          }
          return [
            ...prev,
            {
              ...targetStall,
              image: safeImage,
              profileImage: safeProfileImage,
              pictureHidden: false,
            },
          ];
        });
      } catch (err) {
        if (err instanceof Error && err.message.includes('Network weak')) {
          throw err;
        }
        handleFirestoreError(err, OperationType.WRITE, `stalls/${targetStall.id}`);
      }
    },
    [activeActorId, stalls, markets]
  );

  const saveStallItem = useCallback(
    async (payload: {
      stallItemId?: string;
      stallId: string;
      itemId?: string;
      itemName: string;
      category: ItemCategory;
      unit: string;
      price: number;
      previousPrice: number;
      priceVaries?: boolean;
      pricingMode?: ProductPricingMode;
      minPrice?: number;
      maxPrice?: number;
      priceRangeNote?: string;
      priceVariants?: ProductPriceVariant[];
      inStock?: boolean;
      qty: number;
      photo: string;
      extraPhotos?: string[];
      tags?: string[];
      description?: string;
      availableDays: MarketDay[];
      aiRedesigned?: boolean;
    }) => {
      if (!activeActorId) throw new Error('Please log in with your phone number and 4-digit PIN to add products.');
      const stall = stalls.find((s) => s.id === payload.stallId);
      if (!stall) throw new Error('Selected stall was not found.');
      const isStallVendor = stall.ownerId === activeActorId || stall.vendorId === activeActorId;
      if (!isStallVendor && !isAdmin) {
        throw new Error('Only the stall vendor or Admin can add or edit products on this stall.');
      }
      if (!isAdmin && !payload.stallItemId) {
        const latestReq = vendorRequests.find(
          (vr) => vr.vendorId === activeActorId || vr.ownerId === activeActorId
        );
        if (latestReq?.status === 'pending' || stall.approvalStatus === 'pending') {
          throw new Error(
            'Your vendor request is awaiting Admin approval. Admin will contact you on WhatsApp 0911 658 6105.'
          );
        }
        if (latestReq?.status === 'rejected' || stall.approvalStatus === 'rejected') {
          throw new Error(
            'Your vendor request was rejected by Admin. Contact Admin on WhatsApp 0911 658 6105.'
          );
        }
      }
      const planStatus = computeVendorPlanStatus(
        currentVendor,
        vendorPlan,
        Date.now(),
        vendorPlanDefinitions
      );
      if (!isAdmin && currentVendor) {
        if (!payload.stallItemId && planStatus.isExpired) {
          throw new Error('Your plan has expired. Renew Plan to add products.');
        }
        if (!payload.stallItemId && planStatus.productLimit >= 0) {
          const activeCount = stallItems.filter(
            (si) => si.stallId === stall.id && si.status === 'active'
          ).length;
          if (activeCount >= planStatus.productLimit) {
            throw new Error('Upgrade to add more');
          }
        }
      }
      const safePhoto = (payload.photo || '').trim();
      if (safePhoto.length > 380000) {
        throw new Error('Picture too big, pick smaller one');
      }
      if (!safePhoto && !payload.stallItemId) {
        throw new Error('Please add photo of this product');
      }

      const rawCategory = (payload.category || '').trim();
      const formattedCategory = (
        categoryDirectory.resolveEffectiveCategory(rawCategory) ||
        formatCategoryDisplay(rawCategory) ||
        'Foodstuff'
      ).slice(0, 60);
      if (formattedCategory.length < 2) {
        throw new Error('Please choose or type a category (at least 2 characters).');
      }

      const itemId = payload.itemId || `item_${makeSafeId(payload.itemName)}`;
      const stallItemId =
        payload.stallItemId || `si_${makeSafeId(stall.id.slice(0, 16))}_${Date.now().toString(36)}`;
      const priceId = `pr_${stallItemId}`;
      const market = markets.find((m) => m.id === stall.marketId);

      const safeVariants = normalizeVariants(payload.priceVariants);
      const pricingMode: ProductPricingMode =
        payload.pricingMode === 'variants' || safeVariants.length > 0 ? 'variants' : 'single';

      let safePrice = 0;
      let safeMaxPrice = 0;
      let isPriceVaries = false;

      if (pricingMode === 'variants') {
        if (safeVariants.length === 0) {
          throw new Error(MISSING_PRICE_ERROR_MSG);
        }
        const vPrices = safeVariants.map((v) => v.price);
        safePrice = Math.max(1, Math.min(100000000, Math.min(...vPrices)));
        safeMaxPrice = Math.max(safePrice, Math.min(100000000, Math.max(...vPrices)));
        isPriceVaries = safeVariants.length > 1;
      } else {
        const singleCandidate = Math.round(Number(payload.price || payload.minPrice) || 0);
        if (!Number.isFinite(singleCandidate) || singleCandidate <= 0) {
          throw new Error(MISSING_PRICE_ERROR_MSG);
        }
        safePrice = Math.max(1, Math.min(100000000, singleCandidate));
        safeMaxPrice = safePrice;
        isPriceVaries = false;
      }

      const safeRangeNote = (
        payload.priceRangeNote !== undefined ? payload.priceRangeNote : ''
      )
        .trim()
        .slice(0, 80);

      const isInStock = payload.inStock !== false;
      const safeDays: MarketDay[] =
        payload.availableDays.length > 0 ? payload.availableDays.slice(0, 4) : [stall.marketDay];
      const safePrev = Math.max(
        1,
        Math.min(100000000, Math.round(Number(payload.previousPrice) || safePrice))
      );
      const safeQty = isInStock
        ? Math.max(0, Math.min(1000000, Math.round(payload.qty)))
        : 0;
      const planMaxPhotos = isAdmin ? 10 : planStatus.maxPhotosPerProduct;
      const safeExtraPhotos = (payload.extraPhotos || [])
        .map((p) => (p || '').trim())
        .filter((p) => p.length > 0 && p.length <= 240000)
        .slice(0, 9);
      const totalPhotoChars =
        safePhoto.length + safeExtraPhotos.reduce((acc, p) => acc + p.length, 0);
      if (totalPhotoChars > 920000) {
        throw new Error('Picture too big, pick smaller one');
      }
      const safeTags = (payload.tags || [])
        .map((t) => t.trim().slice(0, 40))
        .filter(Boolean)
        .slice(0, 5);
      const safeDescription = (payload.description || '').trim().slice(0, 400);

      const hasFs = Boolean(firebaseInitialized && db);
      const batch = hasFs ? writeBatch(db) : null;
      const stallItemRef = hasFs ? doc(db, 'stall_items', stallItemId) : null;
      const priceRef = hasFs ? doc(db, 'prices', priceId) : null;
      const existingSnap = hasFs && stallItemRef ? await getDoc(stallItemRef) : null;
      const existingLocalMatch = [...fsStallItems, ...fsScopedStallItems].find(
        (si) => si.id === stallItemId
      );

      const seedMatch =
        !(existingSnap && existingSnap.exists()) && !existingLocalMatch
          ? SEED_STALL_ITEMS.find((si) => si.id === stallItemId)
          : undefined;
      const prevPhotoCount = existingSnap?.exists()
        ? (existingSnap.data()?.photo ? 1 : 0) +
          (Array.isArray(existingSnap.data()?.extraPhotos)
            ? existingSnap.data().extraPhotos.length
            : 0)
        : existingLocalMatch
          ? (existingLocalMatch.photo ? 1 : 0) +
            (Array.isArray(existingLocalMatch.extraPhotos)
              ? existingLocalMatch.extraPhotos.length
              : 0)
          : seedMatch
            ? (seedMatch.photo ? 1 : 0) +
              (Array.isArray(seedMatch.extraPhotos) ? seedMatch.extraPhotos.length : 0)
            : 0;
      if (!safePhoto && !isAdmin && prevPhotoCount > 0) {
        throw new Error('Please add photo of this product');
      }
      const incomingPhotoCount = (safePhoto ? 1 : 0) + safeExtraPhotos.length;
      if (!isAdmin && incomingPhotoCount > planMaxPhotos && incomingPhotoCount > prevPhotoCount) {
        throw new Error(
          `Your plan allows only ${planMaxPhotos} ${planMaxPhotos === 1 ? 'photo' : 'photos'}. Upgrade to Premium to add up to 10 photos.`
        );
      }

      const resolvedAiRedesigned =
        typeof payload.aiRedesigned === 'boolean'
          ? payload.aiRedesigned
          : Boolean(
              existingSnap?.exists()
                ? existingSnap.data()?.aiRedesigned
                : existingLocalMatch?.aiRedesigned ?? seedMatch?.aiRedesigned
            );

      const formattedPriceDisplay = formatProductPriceDisplay({
        price: safePrice,
        pricingMode,
        minPrice: safePrice,
        maxPrice: safeMaxPrice,
        priceRangeNote: safeRangeNote,
        priceVariants: pricingMode === 'variants' ? safeVariants : [],
        priceVaries: isPriceVaries,
      }).fullText;

      const emitProductNotifications = (
        prevSnapshot: Partial<StallItem> | undefined,
        isBrandNew: boolean
      ) => {
        const cleanItemName = payload.itemName.trim().slice(0, 80);
        const stallLocation = formatStallLocationLabel(stall);
        const marketDayForNotif = safeDays[0] || stall.marketDay;

        if (isBrandNew) {
          void dispatchNotification({
            type: 'new_item',
            title: `New item from ${stall.stallName}: ${cleanItemName}`,
            message: `${stall.vendorName} just add ${cleanItemName} (${formattedPriceDisplay}) for ${stall.marketName} - ${stallLocation}`,
            waLine: `New item: ${cleanItemName} (${formattedPriceDisplay}) just added!`,
            vendorId: stall.ownerId || activeActorId,
            vendorName: stall.vendorName || stall.stallName,
            vendorPhoto: stall.profileImage || stall.image,
            vendorPhone: stall.phone,
            stallId: stall.id,
            stallSlug: stall.slug || stall.id,
            stallLocation,
            marketId: stall.marketId,
            marketName: stall.marketName,
            marketDay: marketDayForNotif,
            stallItemId,
            productName: cleanItemName,
            productPhoto: safePhoto,
            oldPrice: 0,
            newPrice: safePrice,
            targetAudience: 'all',
          });
          return;
        }

        if (!prevSnapshot) return;
        const prevInStock = prevSnapshot.inStock !== false && (prevSnapshot.qty ?? 1) > 0;
        const nextInStockNow = isInStock && safeQty > 0;
        const prevPriceVal = Number(prevSnapshot.price) || 0;
        const prevDaysKey = (prevSnapshot.availableDays || []).slice().sort().join(',');
        const nextDaysKey = safeDays.slice().sort().join(',');

        if (prevInStock && !nextInStockNow) {
          void dispatchNotification({
            type: 'out_of_stock',
            title: `${cleanItemName} is now Out of Stock`,
            message: `${stall.vendorName}: ${cleanItemName} don finish (Out of Stock) at ${stall.marketName} - ${stallLocation}`,
            waLine: `Out of stock: ${cleanItemName}`,
            vendorId: stall.ownerId || activeActorId,
            vendorName: stall.vendorName || stall.stallName,
            vendorPhoto: stall.profileImage || stall.image,
            vendorPhone: stall.phone,
            stallId: stall.id,
            stallSlug: stall.slug || stall.id,
            stallLocation,
            marketId: stall.marketId,
            marketName: stall.marketName,
            marketDay: marketDayForNotif,
            stallItemId,
            productName: cleanItemName,
            productPhoto: safePhoto,
            oldPrice: prevPriceVal,
            newPrice: safePrice,
            targetAudience: 'all',
          });
        } else if (!prevInStock && nextInStockNow) {
          void dispatchNotification({
            type: 'back_in_stock',
            title: `${cleanItemName} is Back in Stock!`,
            message: `Good news! ${stall.vendorName} don bring ${cleanItemName} back in stock (${formatNairaPlain(
              safePrice
            )}) at ${stall.marketName} - ${stallLocation}`,
            waLine: `Back in stock: ${cleanItemName} (${formatNairaPlain(safePrice)})`,
            vendorId: stall.ownerId || activeActorId,
            vendorName: stall.vendorName || stall.stallName,
            vendorPhoto: stall.profileImage || stall.image,
            vendorPhone: stall.phone,
            stallId: stall.id,
            stallSlug: stall.slug || stall.id,
            stallLocation,
            marketId: stall.marketId,
            marketName: stall.marketName,
            marketDay: marketDayForNotif,
            stallItemId,
            productName: cleanItemName,
            productPhoto: safePhoto,
            oldPrice: prevPriceVal,
            newPrice: safePrice,
            targetAudience: 'all',
          });
        }

        if (prevPriceVal > 0 && safePrice > 0 && prevPriceVal !== safePrice) {
          const isDrop = safePrice < prevPriceVal;
          void dispatchNotification({
            type: isDrop ? 'price_drop' : 'price_change',
            title: isDrop
              ? `Price Drop: ${cleanItemName}`
              : `Price Update: ${cleanItemName}`,
            message: isDrop
              ? `${stall.vendorName} dropped ${cleanItemName} from ${formatNairaPlain(
                  prevPriceVal
                )} to ${formatNairaPlain(safePrice)} at ${stall.marketName} - ${stallLocation}`
              : `${stall.vendorName} update ${cleanItemName} price from ${formatNairaPlain(
                  prevPriceVal
                )} to ${formatNairaPlain(safePrice)} at ${stall.marketName} - ${stallLocation}`,
            waLine: `${cleanItemName}: ${formatNairaPlain(prevPriceVal)} -> ${formatNairaPlain(
              safePrice
            )}`,
            vendorId: stall.ownerId || activeActorId,
            vendorName: stall.vendorName || stall.stallName,
            vendorPhoto: stall.profileImage || stall.image,
            vendorPhone: stall.phone,
            stallId: stall.id,
            stallSlug: stall.slug || stall.id,
            stallLocation,
            marketId: stall.marketId,
            marketName: stall.marketName,
            marketDay: marketDayForNotif,
            stallItemId,
            productName: cleanItemName,
            productPhoto: safePhoto,
            oldPrice: prevPriceVal,
            newPrice: safePrice,
            targetAudience: 'all',
          });
        } else if (prevDaysKey && prevDaysKey !== nextDaysKey) {
          void dispatchNotification({
            type: 'market_day_change',
            title: `Market Day Update: ${cleanItemName}`,
            message: `${stall.vendorName} change market days for ${cleanItemName} to ${safeDays.join(
              ', '
            )} at ${stall.marketName}`,
            waLine: `${cleanItemName} market days: now ${safeDays.join(', ')}`,
            vendorId: stall.ownerId || activeActorId,
            vendorName: stall.vendorName || stall.stallName,
            vendorPhoto: stall.profileImage || stall.image,
            vendorPhone: stall.phone,
            stallId: stall.id,
            stallSlug: stall.slug || stall.id,
            stallLocation,
            marketId: stall.marketId,
            marketName: stall.marketName,
            marketDay: marketDayForNotif,
            stallItemId,
            productName: cleanItemName,
            productPhoto: safePhoto,
            oldPrice: prevPriceVal,
            newPrice: safePrice,
            targetAudience: 'all',
          });
        }
      };

      if (!(existingSnap && existingSnap.exists()) && seedMatch) {
        const currentEffectiveSeed = stallItems.find((si) => si.id === stallItemId) || seedMatch;
        setSeedItemOverrides((prev) => {
          const next = {
            ...prev,
            [stallItemId]: {
              ...prev[stallItemId],
              itemName: payload.itemName.trim().slice(0, 80),
              category: formattedCategory,
              unit: payload.unit.trim().slice(0, 32),
              price: safePrice,
              previousPrice: safePrev,
              priceVaries: isPriceVaries,
              pricingMode,
              minPrice: safePrice,
              maxPrice: safeMaxPrice,
              priceRangeNote: safeRangeNote,
              priceVariants: pricingMode === 'variants' ? safeVariants : [],
              inStock: isInStock,
              qty: safeQty,
              photo: safePhoto,
              extraPhotos: safeExtraPhotos,
              tags: safeTags,
              description: safeDescription,
              availableDays: safeDays,
              aiRedesigned: resolvedAiRedesigned,
            },
          };
          try {
            localStorage.setItem('ego_ole_seed_item_mods_v1', JSON.stringify(next));
          } catch {
            // ignore
          }
          return next;
        });
        emitProductNotifications(currentEffectiveSeed, false);
        return;
      }

      const itemOwnerId = existingSnap?.exists()
        ? String(existingSnap.data()?.ownerId || stall.ownerId)
        : existingLocalMatch?.ownerId || stall.ownerId;

      const catKey = normalizeCategoryKey(formattedCategory);
      if (hasFs && batch) {
        if (!ITEM_CATEGORIES.some((def) => normalizeCategoryKey(def) === catKey)) {
          const catId = `cat_${makeSafeId(catKey).slice(0, 60)}`;
          const catRef = doc(db, 'categories', catId);
          const catSnap = await getDoc(catRef);
          if (!catSnap.exists()) {
            batch.set(catRef, {
              name: formattedCategory,
              normalizedKey: catKey.slice(0, 60),
              status: 'suggested',
              suggestedBy: stall.stallName.slice(0, 80),
              ownerId: activeActorId,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        }

        const stallRef = doc(db, 'stalls', stall.id);
        const existingStallSnap = await getDoc(stallRef);
        if (existingStallSnap.exists() && existingStallSnap.data()?.ownerId === activeActorId) {
          const currentCats: string[] = Array.isArray(existingStallSnap.data()?.categories)
            ? existingStallSnap.data().categories
            : [];
          if (
            !currentCats.some((c) => normalizeCategoryKey(c) === catKey) &&
            currentCats.length < 12
          ) {
            batch.update(stallRef, {
              categories: [...currentCats, formattedCategory],
              updatedAt: serverTimestamp(),
            });
          }
        }

        const publishNumericPrice = safePrice > 0 && isInStock;

        if (stallItemRef && priceRef) {
          if (!existingSnap?.exists()) {
            batch.set(stallItemRef, {
              stallId: stall.id,
              itemId,
              itemName: payload.itemName.trim().slice(0, 80),
              category: formattedCategory,
              unit: payload.unit.trim().slice(0, 32),
              price: safePrice,
              previousPrice: safePrev,
              priceVaries: isPriceVaries,
              pricingMode,
              minPrice: safePrice,
              maxPrice: safeMaxPrice,
              priceRangeNote: safeRangeNote,
              priceVariants: pricingMode === 'variants' ? safeVariants : [],
              inStock: isInStock,
              qty: safeQty,
              photo: safePhoto,
              extraPhotos: safeExtraPhotos,
              tags: safeTags,
              description: safeDescription,
              marketId: stall.marketId,
              marketName: stall.marketName.slice(0, 100),
              state: stall.state,
              availableDays: safeDays,
              aiRedesigned: resolvedAiRedesigned,
              status: 'active',
              ownerId: itemOwnerId,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });

            if (publishNumericPrice) {
              batch.set(priceRef, {
                itemId,
                itemName: payload.itemName.trim().slice(0, 80),
                category: formattedCategory,
                unit: payload.unit.trim().slice(0, 32),
                marketId: stall.marketId,
                marketName: stall.marketName.slice(0, 100),
                state: stall.state,
                lga: market?.lga || stall.lga,
                marketDay: market?.marketDay || stall.marketDay,
                price: safePrice,
                previousPrice: safePrev,
                date: new Date().toISOString().slice(0, 10),
                vendorId: activeActorId,
                stallId: stall.id,
                status: 'active',
                ownerId: activeActorId,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
          } else {
            batch.update(stallItemRef, {
              itemName: payload.itemName.trim().slice(0, 80),
              category: formattedCategory,
              unit: payload.unit.trim().slice(0, 32),
              price: safePrice,
              previousPrice: safePrev,
              priceVaries: isPriceVaries,
              pricingMode,
              minPrice: safePrice,
              maxPrice: safeMaxPrice,
              priceRangeNote: safeRangeNote,
              priceVariants: pricingMode === 'variants' ? safeVariants : [],
              inStock: isInStock,
              qty: safeQty,
              photo: safePhoto,
              extraPhotos: safeExtraPhotos,
              tags: safeTags,
              description: safeDescription,
              availableDays: safeDays,
              aiRedesigned: resolvedAiRedesigned,
              updatedAt: serverTimestamp(),
            });

            const existingPriceSnap = await getDoc(priceRef);
            if (publishNumericPrice) {
              if (existingPriceSnap.exists()) {
                batch.update(priceRef, {
                  itemName: payload.itemName.trim().slice(0, 80),
                  category: formattedCategory,
                  unit: payload.unit.trim().slice(0, 32),
                  price: safePrice,
                  previousPrice: safePrev,
                  date: new Date().toISOString().slice(0, 10),
                  updatedAt: serverTimestamp(),
                });
              } else {
                batch.set(priceRef, {
                  itemId,
                  itemName: payload.itemName.trim().slice(0, 80),
                  category: formattedCategory,
                  unit: payload.unit.trim().slice(0, 32),
                  marketId: stall.marketId,
                  marketName: stall.marketName.slice(0, 100),
                  state: stall.state,
                  lga: market?.lga || stall.lga,
                  marketDay: market?.marketDay || stall.marketDay,
                  price: safePrice,
                  previousPrice: safePrev,
                  date: new Date().toISOString().slice(0, 10),
                  vendorId: activeActorId,
                  stallId: stall.id,
                  status: 'active',
                  ownerId: activeActorId,
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
              }
            } else if (existingPriceSnap.exists()) {
              batch.delete(priceRef);
            }
          }
        }
      }

      try {
        if (hasFs && batch) {
          await batch.commit();
        }
        const savedLocalItem: StallItem = {
          id: stallItemId,
          stallId: stall.id,
          itemId,
          itemName: payload.itemName.trim().slice(0, 80),
          category: formattedCategory,
          unit: payload.unit.trim().slice(0, 32),
          price: safePrice,
          previousPrice: safePrev,
          priceVaries: isPriceVaries,
          pricingMode,
          minPrice: safePrice,
          maxPrice: safeMaxPrice,
          priceRangeNote: safeRangeNote,
          priceVariants: pricingMode === 'variants' ? safeVariants : [],
          inStock: isInStock,
          qty: safeQty,
          photo: safePhoto,
          extraPhotos: safeExtraPhotos,
          tags: safeTags,
          description: safeDescription,
          marketId: stall.marketId,
          marketName: stall.marketName.slice(0, 100),
          state: stall.state,
          availableDays: safeDays,
          aiRedesigned: resolvedAiRedesigned,
          status: 'active',
          ownerId: itemOwnerId,
        };
        const upsertItem = (prev: StallItem[]) => {
          const exists = prev.some((si) => si.id === stallItemId);
          return exists
            ? prev.map((si) => (si.id === stallItemId ? { ...si, ...savedLocalItem } : si))
            : [savedLocalItem, ...prev];
        };
        setFsStallItems(upsertItem);
        setFsScopedStallItems((prev) =>
          prev.some((si) => si.id === stallItemId)
            ? prev.map((si) => (si.id === stallItemId ? { ...si, ...savedLocalItem } : si))
            : prev
        );
        if (safePhoto) {
          setCart((prev) =>
            prev.map((ci) =>
              ci.stallItemId === stallItemId
                ? { ...ci, photo: safePhoto, itemName: savedLocalItem.itemName }
                : ci
            )
          );
        }
        const prevDataSnapshot = existingSnap?.exists()
          ? (existingSnap.data() as Partial<StallItem>)
          : existingLocalMatch;
        const isBrandNewItem = !(existingSnap?.exists() || existingLocalMatch);
        emitProductNotifications(prevDataSnapshot, isBrandNewItem);

        if (prevDataSnapshot) {
          const prevPrice = Number(prevDataSnapshot.price || 0);
          const prevVariantsJson = JSON.stringify(
            normalizeVariants(prevDataSnapshot.priceVariants)
          );
          const nextVariantsJson = JSON.stringify(
            pricingMode === 'variants' ? safeVariants : []
          );
          const priceModified =
            prevPrice !== safePrice || prevVariantsJson !== nextVariantsJson;

          if (priceModified) {
            const matchingPendingIds: string[] = [];
            const invalidateMatching = (list: Order[]) =>
              list.map((o) => {
                if (
                  o.stallItemId === stallItemId &&
                  o.paymentType !== 'safe_pay' &&
                  o.status === 'pending' &&
                  o.priceStatus !== 'price_changed'
                ) {
                  matchingPendingIds.push(o.id);
                  return {
                    ...o,
                    status: 'cancelled' as const,
                    priceStatus: 'price_changed' as const,
                  };
                }
                return o;
              });

            setLocalOrders((prev) => {
              const next = invalidateMatching(prev);
              try {
                localStorage.setItem(LOCAL_ORDERS_KEY, JSON.stringify(next));
              } catch {
                // ignore
              }
              return next;
            });
            setFsVendorOrders((prev) => invalidateMatching(prev));
            setFsOrders((prev) => invalidateMatching(prev));

            if (hasFs) {
              const uniqueIds = Array.from(new Set(matchingPendingIds));
              for (const ordId of uniqueIds) {
                void updateDoc(doc(db, 'orders', ordId), {
                  status: 'cancelled',
                  priceStatus: 'price_changed',
                  updatedAt: serverTimestamp(),
                }).catch(() => {
                  // ignore local-only inquiries
                });
              }
            }
          }
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `stall_items/${stallItemId}`);
      }
    },
    [activeActorId, isAdmin, stalls, stallItems, fsStallItems, fsScopedStallItems, markets, categoryDirectory, currentVendor, vendorPlan, vendorRequests, dispatchNotification]
  );

  const deleteVendorStallItem = useCallback(
    async (stallItemId: string) => {
      if (!activeActorId) throw new Error('Please log in first.');
      const targetItem = stallItems.find((si) => si.id === stallItemId);
      const isItemOwner = Boolean(targetItem && targetItem.ownerId === activeActorId);
      if (!isItemOwner && !isAdmin) {
        throw new Error('Only the stall vendor or Admin can delete this product.');
      }

      if (firebaseInitialized && db) {
        const itemRef = doc(db, 'stall_items', stallItemId);
        const snap = await getDoc(itemRef);

        if (snap.exists()) {
          const batch = writeBatch(db);
          const priceRef = doc(db, 'prices', `pr_${stallItemId}`);
          const priceSnap = await getDoc(priceRef);
          const hasFirebaseAdminAuth = Boolean(
            user?.emailVerified && (isAppOwner || myAdminRecord?.status === 'active')
          );

          if (isItemOwner || hasFirebaseAdminAuth) {
            batch.delete(itemRef);
            if (priceSnap.exists()) {
              batch.delete(priceRef);
            }
          } else {
            batch.update(itemRef, {
              status: 'archived',
              photo: '',
              extraPhotos: [],
              updatedAt: serverTimestamp(),
            });
            if (priceSnap.exists()) {
              batch.update(priceRef, {
                status: 'archived',
                updatedAt: serverTimestamp(),
              });
            }
          }

          try {
            await batch.commit();
          } catch (err) {
            handleFirestoreError(err, OperationType.DELETE, `stall_items/${stallItemId}`);
          }
        }
      }

      setFsStallItems((prev) => prev.filter((si) => si.id !== stallItemId));
      setFsScopedStallItems((prev) => prev.filter((si) => si.id !== stallItemId));
      setSeedItemOverrides((prev) => {
        const next = { ...prev, [stallItemId]: { deleted: true } };
        try {
          localStorage.setItem('ego_ole_seed_item_mods_v1', JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
    },
    [activeActorId, isAdmin, stallItems, user, isAppOwner, myAdminRecord]
  );

  const updateProductPhoto = useCallback(
    async (stallItemId: string, photo: string, extraPhotos?: string[]) => {
      if (!activeActorId) throw new Error('Please log in first.');
      const targetItem = stallItems.find((si) => si.id === stallItemId);
      const isItemOwner = Boolean(targetItem && targetItem.ownerId === activeActorId);
      if (!isItemOwner && !isAdmin) {
        throw new Error('Only the stall vendor or Admin can change this product picture.');
      }
      if (firebaseInitialized && typeof navigator !== 'undefined' && navigator.onLine === false) {
        throw new Error('Network weak, try again on WiFi');
      }
      const safePhoto = (photo || '').trim();
      if (safePhoto.length > 380000) {
        throw new Error('Picture too big, pick smaller one');
      }
      const safeExtra = Array.isArray(extraPhotos)
        ? extraPhotos
            .map((p) => (p || '').trim())
            .filter((p) => p.length > 0 && p.length <= 240000)
            .slice(0, 9)
        : undefined;

      if (!firebaseInitialized || !db) {
        const hasCustomItem = fsStallItems.some((si) => si.id === stallItemId);
        if (hasCustomItem) {
          setFsStallItems((prev) =>
            prev.map((si) =>
              si.id === stallItemId
                ? { ...si, photo: safePhoto, ...(safeExtra !== undefined ? { extraPhotos: safeExtra } : {}) }
                : si
            )
          );
        } else {
          setSeedItemOverrides((prev) => {
            const next = {
              ...prev,
              [stallItemId]: {
                ...prev[stallItemId],
                photo: safePhoto,
                ...(safeExtra !== undefined ? { extraPhotos: safeExtra } : {}),
              },
            };
            writeLocalJson('ego_ole_seed_item_mods_v1', next);
            return next;
          });
        }
        setCart((prev) =>
          prev.map((ci) => (ci.stallItemId === stallItemId ? { ...ci, photo: safePhoto } : ci))
        );
        return;
      }

      const itemRef = doc(db, 'stall_items', stallItemId);
      const snap = await getDoc(itemRef);
      if (!snap.exists()) {
        setSeedItemOverrides((prev) => {
          const next = {
            ...prev,
            [stallItemId]: {
              ...prev[stallItemId],
              photo: safePhoto,
              ...(safeExtra !== undefined ? { extraPhotos: safeExtra } : {}),
            },
          };
          try {
            localStorage.setItem('ego_ole_seed_item_mods_v1', JSON.stringify(next));
          } catch {
            // ignore
          }
          return next;
        });
        setCart((prev) =>
          prev.map((ci) => (ci.stallItemId === stallItemId ? { ...ci, photo: safePhoto } : ci))
        );
        return;
      }

      const updatePayload: Record<string, unknown> = {
        photo: safePhoto,
        updatedAt: serverTimestamp(),
      };
      if (safeExtra !== undefined) {
        updatePayload.extraPhotos = safeExtra;
      }
      try {
        await Promise.race([
          updateDoc(itemRef, updatePayload),
          new Promise<never>((_, reject) =>
            window.setTimeout(() => reject(new Error('Network weak, try again on WiFi')), 25000)
          ),
        ]);
        const applyPhotoPatch = (prev: StallItem[]) =>
          prev.map((si) =>
            si.id === stallItemId
              ? {
                  ...si,
                  photo: safePhoto,
                  ...(safeExtra !== undefined ? { extraPhotos: safeExtra } : {}),
                }
              : si
          );
        setFsStallItems(applyPhotoPatch);
        setFsScopedStallItems(applyPhotoPatch);
        setCart((prev) =>
          prev.map((ci) => (ci.stallItemId === stallItemId ? { ...ci, photo: safePhoto } : ci))
        );
      } catch (err) {
        if (err instanceof Error && err.message.includes('Network weak')) {
          throw err;
        }
        handleFirestoreError(err, OperationType.UPDATE, `stall_items/${stallItemId}`);
      }
    },
    [activeActorId, isAdmin, stallItems, fsStallItems]
  );

  const adminUpdateProductPhoto = useCallback(
    async (stallItemId: string, photo: string) => {
      if (!activeActorId || !isAdmin) throw new Error('Admin access required.');
      await updateProductPhoto(stallItemId, photo);
    },
    [activeActorId, isAdmin, updateProductPhoto]
  );

  const approveCategory = useCallback(
    async (categoryName: string) => {
      if (!activeActorId || !isAdmin) throw new Error('Admin access required.');
      const display = formatCategoryDisplay(categoryName).slice(0, 60);
      const key = normalizeCategoryKey(display).slice(0, 60);
      if (display.length < 2) throw new Error('Category name must be at least 2 characters.');
      const catId = `cat_${makeSafeId(key).slice(0, 60)}`;
      if (!firebaseInitialized || !db) {
        setFsCategories((prev) => {
          const exists = prev.some((c) => c.id === catId);
          const rec: CategoryRecord = { id: catId, name: display, normalizedKey: key, status: 'official', ownerId: activeActorId };
          return exists ? prev.map((c) => (c.id === catId ? rec : c)) : [...prev, rec];
        });
        return;
      }
      const catRef = doc(db, 'categories', catId);
      const snap = await getDoc(catRef);
      try {
        if (!snap.exists()) {
          await setDoc(catRef, {
            name: display,
            normalizedKey: key,
            status: 'official',
            ownerId: activeActorId,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(catRef, {
            name: display,
            normalizedKey: key,
            status: 'official',
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `categories/${catId}`);
      }
    },
    [activeActorId, isAdmin]
  );

  const mergeCategories = useCallback(
    async (sourceNames: string[], targetName: string) => {
      if (!activeActorId || !isAdmin) throw new Error('Admin access required.');
      const targetDisplay = formatCategoryDisplay(targetName).slice(0, 60);
      const targetKey = normalizeCategoryKey(targetDisplay).slice(0, 60);
      if (targetDisplay.length < 2) throw new Error('Target category name must be at least 2 characters.');

      if (!firebaseInitialized || !db) {
        const sourceKeys = new Set(
          sourceNames.map((n) => normalizeCategoryKey(n)).filter((k) => k && k !== targetKey)
        );
        setFsStallItems((prev) =>
          prev.map((si) =>
            sourceKeys.has(normalizeCategoryKey(si.category)) ? { ...si, category: targetDisplay } : si
          )
        );
        return;
      }

      const batch = writeBatch(db);
      const targetId = `cat_${makeSafeId(targetKey).slice(0, 60)}`;
      const targetRef = doc(db, 'categories', targetId);
      const targetSnap = await getDoc(targetRef);
      if (!targetSnap.exists()) {
        batch.set(targetRef, {
          name: targetDisplay,
          normalizedKey: targetKey,
          status: 'official',
          ownerId: activeActorId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.update(targetRef, {
          name: targetDisplay,
          normalizedKey: targetKey,
          status: 'official',
          updatedAt: serverTimestamp(),
        });
      }

      const sourceKeys = new Set(
        sourceNames.map((n) => normalizeCategoryKey(n)).filter((k) => k && k !== targetKey)
      );

      for (const sKey of sourceKeys) {
        const sId = `cat_${makeSafeId(sKey).slice(0, 60)}`;
        const sRef = doc(db, 'categories', sId);
        const sSnap = await getDoc(sRef);
        const rawSource = sourceNames.find((n) => normalizeCategoryKey(n) === sKey) || sKey;
        const sDisplay = formatCategoryDisplay(rawSource).slice(0, 60);
        if (!sSnap.exists()) {
          batch.set(sRef, {
            name: sDisplay,
            normalizedKey: sKey.slice(0, 60),
            status: 'merged',
            mergedInto: targetDisplay,
            ownerId: activeActorId,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.update(sRef, {
            status: 'merged',
            mergedInto: targetDisplay,
            updatedAt: serverTimestamp(),
          });
        }
      }

      // Propagate new target category to matching Firestore stall_items, prices, items, and stalls
      for (const si of fsStallItems) {
        if (sourceKeys.has(normalizeCategoryKey(si.category))) {
          batch.update(doc(db, 'stall_items', si.id), {
            category: targetDisplay,
            updatedAt: serverTimestamp(),
          });
        }
      }
      for (const pr of fsPrices) {
        if (sourceKeys.has(normalizeCategoryKey(pr.category))) {
          batch.update(doc(db, 'prices', pr.id), {
            category: targetDisplay,
            updatedAt: serverTimestamp(),
          });
        }
      }
      for (const it of fsItems) {
        if (sourceKeys.has(normalizeCategoryKey(it.category))) {
          batch.update(doc(db, 'items', it.id), {
            category: targetDisplay,
            updatedAt: serverTimestamp(),
          });
        }
      }
      for (const st of fsStalls) {
        const hasMatch = st.categories.some((c) => sourceKeys.has(normalizeCategoryKey(c)));
        if (hasMatch) {
          const nextCats: string[] = [];
          const seen = new Set<string>();
          for (const c of st.categories) {
            const k = normalizeCategoryKey(c);
            const mapped = sourceKeys.has(k) ? targetDisplay : c;
            const mk = normalizeCategoryKey(mapped);
            if (!seen.has(mk)) {
              seen.add(mk);
              nextCats.push(mapped);
            }
          }
          batch.update(doc(db, 'stalls', st.id), {
            categories: nextCats.slice(0, 12),
            updatedAt: serverTimestamp(),
          });
        }
      }

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `categories/${targetId}`);
      }
    },
    [activeActorId, isAdmin, fsStallItems, fsPrices, fsItems, fsStalls]
  );

  const renameCategory = useCallback(
    async (oldName: string, newName: string) => {
      await mergeCategories([oldName], newName);
    },
    [mergeCategories]
  );

  const setStallApproval = useCallback(
    async (stallId: string, approvalStatus: 'approved' | 'rejected') => {
      if (!activeActorId || !isAdmin) throw new Error('Admin access required.');
      if (!firebaseInitialized || !db) {
        setFsStalls((prev) =>
          prev.map((s) => (s.id === stallId ? { ...s, approvalStatus } : s))
        );
        return;
      }
      const stallRef = doc(db, 'stalls', stallId);
      const snap = await getDoc(stallRef);
      if (!snap.exists()) {
        throw new Error('This sample stall is not yet in Firestore; only vendor-created stalls can be moderated.');
      }
      try {
        await updateDoc(stallRef, {
          approvalStatus,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `stalls/${stallId}`);
      }
    },
    [activeActorId, isAdmin]
  );

  const submitVendorOnboardingRequest = useCallback(
    async (
      payload: SubmitVendorOnboardingPayload
    ): Promise<SubmitVendorOnboardingResult> => {
      const cleanName = (payload.name || '').trim().slice(0, 80);
      const rawPhone = (payload.phone || '').trim().slice(0, 20);
      const digitsOnly = rawPhone.replace(/\D/g, '');
      const cleanPinInput = (payload.pin || '').trim();
      const cleanStallName = (payload.stallName || payload.marketOrStall || '').trim().slice(0, 100);
      const cleanWhatTheySell = (payload.whatTheySell || '').trim().slice(0, 240);
      const safeStallImage = (payload.stallImage || '').trim();

      if (cleanName.length < 2) {
        throw new Error('Please enter your Full Name (at least 2 characters).');
      }
      if (digitsOnly.length < 10) {
        throw new Error('Phone number must be at least 10 digits.');
      }
      if (!/^[+0-9\-\s()]{10,20}$/.test(rawPhone)) {
        throw new Error('Please enter a valid phone / WhatsApp number.');
      }
      if (cleanPinInput && !isValidPin(cleanPinInput)) {
        throw new Error('Stall PIN must be 4 digits (or leave blank to use last 4 digits of phone).');
      }
      if (cleanStallName.length < 2) {
        throw new Error('Please enter your Stall Name (at least 2 characters).');
      }
      if (cleanWhatTheySell.length < 2) {
        throw new Error('Please enter what you sell.');
      }
      if (safeStallImage.length > 480000) {
        throw new Error('Picture too big, please choose a smaller picture.');
      }
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        throw new Error('Network weak, try again on WiFi');
      }

      const cleanPhone = normalizeVendorPhone(rawPhone);
      if (cleanPhone.length < 10 || cleanPhone.length > 15) {
        throw new Error('Phone number must be 10 to 15 digits.');
      }

      const pinToUse = cleanPinInput || cleanPhone.slice(-4);
      const vendorId = makeVendorDocId(cleanPhone);
      const reqId = `vr_${cleanPhone}_${Date.now().toString(36)}`;

      const allKnownMarkets = [...markets, ...pendingMarkets];
      const requestedMarket =
        payload.marketId && payload.marketId !== '__unlisted__'
          ? allKnownMarkets.find((m) => m.id === payload.marketId)
          : undefined;

      const requestedState: SEState | undefined = payload.state;
      const matchingCityForState: SECity =
        requestedState === 'Enugu'
          ? 'Enugu'
          : requestedState === 'Imo'
            ? 'Owerri'
            : requestedState === 'Abia'
              ? 'Aba'
              : requestedState === 'Ebonyi'
                ? 'Abakaliki'
                : 'Awka';
      const resolvedCity: SECity = requestedMarket
        ? resolveMarketCity(requestedMarket)
        : payload.city || matchingCityForState;
      const cityMeta = SE_CITY_STATE_MAP[resolvedCity] || SE_CITY_STATE_MAP.Awka;

      let resolvedMarketId = '';
      let resolvedMarketName = '';
      let resolvedState: SEState = requestedState || cityMeta.state;
      let resolvedLga = STATE_LGAS[resolvedState]?.[0] || cityMeta.defaultLga;
      let resolvedMarketDay: MarketDay = 'Eke';
      let resolvedMarketDays: MarketDay[] = ['Eke'];
      let resolvedIsDaily = false;
      let resolvedMarketLocation = `${resolvedLga}, ${resolvedState}`;
      let resolvedMarketStatus: Market['status'] = 'active';

      if (requestedMarket) {
        resolvedMarketId = requestedMarket.id;
        resolvedMarketName = requestedMarket.name.slice(0, 100);
        resolvedState = requestedMarket.state;
        resolvedLga = requestedMarket.lga.slice(0, 80);
        resolvedMarketDay = requestedMarket.marketDay;
        resolvedMarketDays =
          requestedMarket.marketDays && requestedMarket.marketDays.length > 0
            ? requestedMarket.marketDays
            : [requestedMarket.marketDay];
        resolvedIsDaily = Boolean(requestedMarket.isDaily);
        resolvedMarketLocation = (requestedMarket.location || resolvedMarketLocation).slice(0, 140);
        resolvedMarketStatus = requestedMarket.status === 'pending' ? 'pending' : 'active';
      } else if (payload.unlistedMarketName && payload.unlistedMarketName.trim().length >= 2) {
        const cleanUnlisted = payload.unlistedMarketName.trim().slice(0, 100);
        const existingMatch = allKnownMarkets.find(
          (m) =>
            m.name.trim().toLowerCase() === cleanUnlisted.toLowerCase() &&
            m.state === resolvedState
        );
        if (existingMatch) {
          resolvedMarketId = existingMatch.id;
          resolvedMarketName = existingMatch.name.slice(0, 100);
          resolvedState = existingMatch.state;
          resolvedLga = existingMatch.lga.slice(0, 80);
          resolvedMarketDay = existingMatch.marketDay;
          resolvedMarketDays =
            existingMatch.marketDays && existingMatch.marketDays.length > 0
              ? existingMatch.marketDays
              : [existingMatch.marketDay];
          resolvedIsDaily = Boolean(existingMatch.isDaily);
          resolvedMarketLocation = (existingMatch.location || resolvedMarketLocation).slice(0, 140);
          resolvedMarketStatus = existingMatch.status === 'pending' ? 'pending' : 'active';
        } else {
          resolvedMarketId = `mkt_req_${makeSafeId(cleanUnlisted).slice(0, 32)}_${Date.now().toString(36)}`;
          resolvedMarketName = cleanUnlisted;
          resolvedMarketStatus = 'pending';
        }
      } else {
        const stateOrCityMarket =
          allKnownMarkets.find(
            (m) => m.status === 'active' && m.state === resolvedState
          ) ||
          allKnownMarkets.find(
            (m) => m.status === 'active' && resolveMarketCity(m) === resolvedCity
          ) ||
          SEED_MARKETS[0];
        resolvedMarketId = stateOrCityMarket.id;
        resolvedMarketName = (payload.marketName || stateOrCityMarket.name).trim().slice(0, 100);
        resolvedState = stateOrCityMarket.state;
        resolvedLga = stateOrCityMarket.lga.slice(0, 80);
        resolvedMarketDay = stateOrCityMarket.marketDay;
        resolvedMarketDays =
          stateOrCityMarket.marketDays && stateOrCityMarket.marketDays.length > 0
            ? stateOrCityMarket.marketDays
            : [stateOrCityMarket.marketDay];
        resolvedIsDaily = Boolean(stateOrCityMarket.isDaily);
        resolvedMarketLocation = (stateOrCityMarket.location || resolvedMarketLocation).slice(0, 140);
        resolvedMarketStatus = stateOrCityMarket.status === 'pending' ? 'pending' : 'active';
      }

      const cleanMarketOrStall = (
        payload.marketOrStall || `${cleanStallName} (${resolvedMarketName}, ${resolvedState})`
      )
        .trim()
        .slice(0, 120);

      const rawCats =
        payload.categories && payload.categories.length > 0
          ? payload.categories
          : ['Foodstuff'];
      const cleanedCats = rawCats
        .map((c) => categoryDirectory.resolveEffectiveCategory(c) || formatCategoryDisplay(c))
        .filter((c) => c.length >= 2)
        .map((c) => c.slice(0, 60));
      const safeCategories = (cleanedCats.length > 0 ? cleanedCats : ['Foodstuff']).slice(0, 12);
      const stallDescription = (
        cleanWhatTheySell.length >= 4 ? cleanWhatTheySell : `Sells ${cleanWhatTheySell}`
      ).slice(0, 500);
      const resolvedTownOrMarket = getEffectiveVendorTown({
        marketName: resolvedMarketName,
        areaName: resolvedCity,
        lga: resolvedLga,
        state: resolvedState,
      });

      const trialExpiresAt = Date.now() + 7 * 24 * 60 * 60 * 1000;
      let autoCreatedAccount = false;
      let resolvedVendorAccount: VendorAccount;
      let resultStall: Stall;

      if (!firebaseInitialized || !db) {
        const localVendors = readLocalJson<VendorAccount[]>(LOCAL_VENDORS_KEY, []);
        const existingLocalVendor = localVendors.find((v) => v.id === vendorId);
        if (existingLocalVendor?.status === 'suspended') {
          throw new Error('This account is suspended. Please contact Admin on 0911 658 6105.');
        }

        if (!existingLocalVendor) {
          autoCreatedAccount = true;
          resolvedVendorAccount = {
            id: vendorId,
            brandName: cleanStallName,
            phone: cleanPhone,
            role: 'vendor',
            status: 'active',
            ownerId: vendorId,
            pinResetCount: 0,
            currentPlan: 'starter',
            planExpiresAt: trialExpiresAt,
            productLimit: 3,
          };
          setVendors((prev) => [resolvedVendorAccount, ...prev.filter((v) => v.id !== vendorId)]);
        } else {
          resolvedVendorAccount = existingLocalVendor;
        }

        const authMap = readLocalJson<
          Record<string, { phone: string; pinSalt: string; pinHash: string; role: string }>
        >(LOCAL_VENDOR_AUTH_KEY, {});
        if (!authMap[vendorId]) {
          const salt = generatePinSalt();
          const pinHash = await hashPinWithSalt(pinToUse, salt);
          authMap[vendorId] = {
            phone: cleanPhone,
            pinSalt: salt,
            pinHash,
            role: resolvedVendorAccount.role === 'admin' ? 'admin' : 'vendor',
          };
          writeLocalJson(LOCAL_VENDOR_AUTH_KEY, authMap);
        }

        if (resolvedMarketStatus === 'pending' && !allKnownMarkets.some((m) => m.id === resolvedMarketId)) {
          const newMarket: Market = {
            id: resolvedMarketId,
            name: resolvedMarketName,
            state: resolvedState,
            lga: resolvedLga,
            marketDay: resolvedMarketDay,
            marketDays: resolvedMarketDays,
            isDaily: resolvedIsDaily,
            location: resolvedMarketLocation,
            status: 'pending',
            ownerId: vendorId,
          };
          setFsPendingMarkets((prev) => [newMarket, ...prev]);
        }

        const existingLocalStall = [...fsStalls, ...fsScopedStalls].find(
          (s) => s.ownerId === vendorId || s.vendorId === vendorId
        );
        if (!existingLocalStall) {
          const stallId = `stall_${makeSafeId(vendorId.slice(0, 16))}_${Date.now().toString(36)}`;
          const stallSlug = makeStallSlug(cleanStallName, stallId);
          resultStall = {
            id: stallId,
            slug: stallSlug,
            vendorId,
            vendorName: cleanName,
            stallName: cleanStallName,
            phone: cleanPhone,
            marketId: resolvedMarketId,
            marketName: resolvedMarketName,
            state: resolvedState,
            lga: resolvedLga,
            marketDay: resolvedMarketDay,
            townOrMarket: resolvedTownOrMarket,
            pickupAvailable: true,
            pickupLocation: resolvedTownOrMarket,
            deliveryInTownEnabled: false,
            deliveryInTownFee: 0,
            deliveryInStateEnabled: false,
            deliveryInStateFee: 0,
            deliveryOtherSEEnabled: false,
            deliveryOtherSEFee: 0,
            deliveryNote: '',
            image: safeStallImage,
            profileImage: '',
            areaName: resolvedCity,
            landmark: '',
            showExactLocation: true,
            isHomeBased: false,
            locationType: 'in_market',
            description: stallDescription,
            categories: safeCategories,
            approvalStatus: 'pending',
            pictureHidden: false,
            status: 'active',
            ownerId: vendorId,
          };
        } else {
          resultStall = {
            ...existingLocalStall,
            vendorName: cleanName,
            stallName: cleanStallName,
            marketId: resolvedMarketId,
            marketName: resolvedMarketName,
            state: resolvedState,
            lga: resolvedLga,
            marketDay: resolvedMarketDay,
            townOrMarket: existingLocalStall.townOrMarket || resolvedTownOrMarket,
            pickupAvailable: existingLocalStall.pickupAvailable !== false,
            pickupLocation: existingLocalStall.pickupLocation || resolvedTownOrMarket,
            areaName: resolvedCity,
            image: safeStallImage || existingLocalStall.image || '',
            description: stallDescription,
            categories: safeCategories,
          };
        }
      } else {
        const vendorRef = doc(db, 'vendors', vendorId);
        const authRef = doc(db, 'vendor_auth', vendorId);
        const marketRef = doc(db, 'markets', resolvedMarketId);

        const [vendorSnap, authSnap, marketSnap, existingStallSnap] = await Promise.all([
          getDoc(vendorRef),
          getDoc(authRef),
          getDoc(marketRef),
          getDocs(query(collection(db, 'stalls'), where('ownerId', '==', vendorId), limit(1))),
        ]);

        if (vendorSnap.exists() && vendorSnap.data()?.status === 'suspended') {
          throw new Error('This account is suspended. Please contact Admin on 0911 658 6105.');
        }

        const batch = writeBatch(db);

        if (!vendorSnap.exists()) {
          autoCreatedAccount = true;
          batch.set(vendorRef, {
            brandName: cleanStallName,
            phone: cleanPhone,
            role: 'vendor',
            status: 'active',
            pinResetCount: 0,
            currentPlan: 'starter',
            planExpiresAt: trialExpiresAt,
            productLimit: 3,
            ownerId: vendorId,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          resolvedVendorAccount = {
            id: vendorId,
            brandName: cleanStallName,
            phone: cleanPhone,
            role: 'vendor',
            status: 'active',
            ownerId: vendorId,
            pinResetCount: 0,
            currentPlan: 'starter',
            planExpiresAt: trialExpiresAt,
            productLimit: 3,
          };
        } else {
          const vData = vendorSnap.data() as Omit<VendorAccount, 'id'>;
          resolvedVendorAccount = {
            id: vendorSnap.id,
            brandName: vData.brandName || cleanStallName,
            phone: vData.phone || cleanPhone,
            role: vData.role === 'admin' ? 'admin' : 'vendor',
            status: vData.status || 'active',
            ownerId: vData.ownerId || vendorSnap.id,
            pinResetCount: vData.pinResetCount || 0,
            currentPlan: vData.currentPlan,
            planExpiresAt: vData.planExpiresAt,
            productLimit: vData.productLimit,
          };
        }

        if (!authSnap.exists()) {
          const salt = generatePinSalt();
          const pinHash = await hashPinWithSalt(pinToUse, salt);
          batch.set(authRef, {
            phone: cleanPhone,
            pinSalt: salt,
            pinHash,
            role: resolvedVendorAccount.role === 'admin' ? 'admin' : 'vendor',
            ownerId: vendorId,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        if (!marketSnap.exists()) {
          batch.set(marketRef, {
            name: resolvedMarketName,
            state: resolvedState,
            lga: resolvedLga,
            marketDay: resolvedMarketDay,
            marketDays: resolvedMarketDays,
            isDaily: resolvedIsDaily,
            location:
              resolvedMarketLocation.length >= 2
                ? resolvedMarketLocation
                : `${resolvedLga}, ${resolvedState}`,
            status: resolvedMarketStatus,
            ownerId: vendorId,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        const existingStallDoc = existingStallSnap.empty ? null : existingStallSnap.docs[0];

        if (!existingStallDoc) {
          const stallId = `stall_${makeSafeId(vendorId.slice(0, 16))}_${Date.now().toString(36)}`;
          const stallSlug = makeStallSlug(cleanStallName, stallId);
          batch.set(doc(db, 'stalls', stallId), {
            slug: stallSlug,
            vendorId,
            vendorName: cleanName,
            stallName: cleanStallName,
            phone: cleanPhone,
            marketId: resolvedMarketId,
            marketName: resolvedMarketName,
            state: resolvedState,
            lga: resolvedLga,
            marketDay: resolvedMarketDay,
            townOrMarket: resolvedTownOrMarket,
            pickupAvailable: true,
            pickupLocation: resolvedTownOrMarket,
            deliveryInTownEnabled: false,
            deliveryInTownFee: 0,
            deliveryInStateEnabled: false,
            deliveryInStateFee: 0,
            deliveryOtherSEEnabled: false,
            deliveryOtherSEFee: 0,
            deliveryNote: '',
            image: safeStallImage,
            profileImage: '',
            areaName: resolvedCity,
            landmark: '',
            showExactLocation: true,
            isHomeBased: false,
            locationType: 'in_market',
            description: stallDescription,
            categories: safeCategories,
            approvalStatus: 'pending',
            pictureHidden: false,
            status: 'active',
            ownerId: vendorId,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          resultStall = {
            id: stallId,
            slug: stallSlug,
            vendorId,
            vendorName: cleanName,
            stallName: cleanStallName,
            phone: cleanPhone,
            marketId: resolvedMarketId,
            marketName: resolvedMarketName,
            state: resolvedState,
            lga: resolvedLga,
            marketDay: resolvedMarketDay,
            townOrMarket: resolvedTownOrMarket,
            pickupAvailable: true,
            pickupLocation: resolvedTownOrMarket,
            deliveryInTownEnabled: false,
            deliveryInTownFee: 0,
            deliveryInStateEnabled: false,
            deliveryInStateFee: 0,
            deliveryOtherSEEnabled: false,
            deliveryOtherSEFee: 0,
            deliveryNote: '',
            image: safeStallImage,
            profileImage: '',
            areaName: resolvedCity,
            landmark: '',
            showExactLocation: true,
            isHomeBased: false,
            locationType: 'in_market',
            description: stallDescription,
            categories: safeCategories,
            approvalStatus: 'pending',
            pictureHidden: false,
            status: 'active',
            ownerId: vendorId,
          };
        } else {
          const ex = existingStallDoc.data() as Omit<Stall, 'id'>;
          const nextSlug = ex.slug || makeStallSlug(cleanStallName, existingStallDoc.id);
          const nextImage = safeStallImage || ex.image || '';
          const stallUpdatePayload: Record<string, unknown> = {
            slug: nextSlug,
            vendorName: cleanName,
            stallName: cleanStallName,
            marketId: resolvedMarketId,
            marketName: resolvedMarketName,
            state: resolvedState,
            lga: resolvedLga,
            marketDay: resolvedMarketDay,
            townOrMarket: ex.townOrMarket || resolvedTownOrMarket,
            areaName: resolvedCity,
            description: stallDescription,
            categories: safeCategories,
            updatedAt: serverTimestamp(),
          };
          if (safeStallImage) {
            stallUpdatePayload.image = safeStallImage;
          }
          batch.update(doc(db, 'stalls', existingStallDoc.id), stallUpdatePayload);
          resultStall = {
            id: existingStallDoc.id,
            slug: nextSlug,
            vendorId: ex.vendorId || vendorId,
            vendorName: cleanName,
            stallName: cleanStallName,
            phone: ex.phone || cleanPhone,
            marketId: resolvedMarketId,
            marketName: resolvedMarketName,
            state: resolvedState,
            lga: resolvedLga,
            marketDay: resolvedMarketDay,
            townOrMarket: ex.townOrMarket || resolvedTownOrMarket,
            pickupAvailable: ex.pickupAvailable !== false,
            pickupLocation: ex.pickupLocation || resolvedTownOrMarket,
            deliveryInTownEnabled: Boolean(ex.deliveryInTownEnabled),
            deliveryInTownFee: Number(ex.deliveryInTownFee) || 0,
            deliveryInStateEnabled: Boolean(ex.deliveryInStateEnabled),
            deliveryInStateFee: Number(ex.deliveryInStateFee) || 0,
            deliveryOtherSEEnabled: Boolean(ex.deliveryOtherSEEnabled),
            deliveryOtherSEFee: Number(ex.deliveryOtherSEFee) || 0,
            deliveryNote: ex.deliveryNote || '',
            image: nextImage,
            profileImage: ex.profileImage || '',
            areaName: resolvedCity,
            landmark: ex.landmark || '',
            showExactLocation: ex.showExactLocation !== false,
            isHomeBased: Boolean(ex.isHomeBased),
            locationType: ex.locationType || 'in_market',
            description: stallDescription,
            categories: safeCategories,
            approvalStatus: ex.approvalStatus || 'pending',
            pictureHidden: Boolean(ex.pictureHidden),
            status: ex.status || 'active',
            ownerId: ex.ownerId || vendorId,
          };
        }

        const reqDocData = {
          name: cleanName,
          phone: cleanPhone,
          marketOrStall: cleanMarketOrStall,
          whatTheySell: cleanWhatTheySell,
          status: 'pending' as const,
          vendorId,
          ownerId: vendorId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        batch.set(doc(db, 'vendor_requests', reqId), reqDocData);

        try {
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `vendor_requests/${reqId}`);
        }
      }

      const createdRequest: VendorOnboardingRequest = {
        id: reqId,
        name: cleanName,
        phone: cleanPhone,
        marketOrStall: cleanMarketOrStall,
        whatTheySell: cleanWhatTheySell,
        status: 'pending',
        vendorId,
        ownerId: vendorId,
      };
      setVendorRequests((prev) => [createdRequest, ...prev.filter((r) => r.id !== reqId)]);
      setFsStalls((prev) => {
        const exists = prev.some((s) => s.id === resultStall.id);
        return exists
          ? prev.map((s) => (s.id === resultStall.id ? resultStall : s))
          : [...prev, resultStall];
      });

      if (!isAdmin && resolvedVendorAccount.role === 'vendor') {
        setCurrentVendor(resolvedVendorAccount);
        try {
          localStorage.setItem(VENDOR_SESSION_KEY, JSON.stringify(resolvedVendorAccount));
        } catch {
          // ignore
        }
      }

      return {
        request: createdRequest,
        vendor: resolvedVendorAccount,
        stall: resultStall,
        pinUsed: pinToUse,
        autoCreatedAccount,
      };
    },
    [markets, pendingMarkets, categoryDirectory, isAdmin, fsStalls, fsScopedStalls]
  );

  const approveVendorOnboardingRequest = useCallback(
    async (requestId: string) => {
      if (!activeActorId || !isAdmin) throw new Error('Admin access required.');
      const actorForWrite =
        activeAdminAccount?.id ||
        (currentVendor?.role === 'admin' ? currentVendor.id : user?.uid) ||
        activeActorId;
      if (!firebaseInitialized || !db) {
        const reqData = vendorRequests.find((r) => r.id === requestId);
        if (!reqData) throw new Error('Vendor request was not found.');
        setVendorRequests((prev) =>
          prev.map((r) =>
            r.id === requestId ? { ...r, status: 'approved', reviewedBy: actorForWrite } : r
          )
        );
        setFsStalls((prev) =>
          prev.map((s) =>
            s.ownerId === reqData.vendorId || s.vendorId === reqData.vendorId
              ? { ...s, approvalStatus: 'approved', status: 'active' }
              : s
          )
        );
        return;
      }
      const reqRef = doc(db, 'vendor_requests', requestId);
      const reqSnap = await getDoc(reqRef);
      if (!reqSnap.exists()) {
        throw new Error('Vendor request was not found.');
      }
      const reqData = reqSnap.data() as Omit<VendorOnboardingRequest, 'id'>;

      const batch = writeBatch(db);
      batch.update(reqRef, {
        status: 'approved',
        reviewedBy: actorForWrite,
        updatedAt: serverTimestamp(),
      });

      const vendorRef = doc(db, 'vendors', reqData.vendorId);
      const vendorSnap = await getDoc(vendorRef);
      const cleanPhone = normalizeVendorPhone(reqData.phone);
      const trialExpiresAt = Date.now() + 7 * 24 * 60 * 60 * 1000;
      const cleanBrand =
        (reqData.marketOrStall || reqData.name || `Vendor ${cleanPhone.slice(-4)}`)
          .trim()
          .slice(0, 100) || `Vendor ${cleanPhone.slice(-4)}`;

      if (!vendorSnap.exists()) {
        batch.set(vendorRef, {
          brandName: cleanBrand,
          phone: cleanPhone,
          role: 'vendor',
          status: 'active',
          pinResetCount: 0,
          currentPlan: 'starter',
          planExpiresAt: trialExpiresAt,
          productLimit: 3,
          ownerId: reqData.vendorId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else if (vendorSnap.data()?.status === 'suspended') {
        batch.update(vendorRef, {
          status: 'active',
          updatedAt: serverTimestamp(),
        });
      }

      const matchingStallIds = Array.from(
        new Set(
          [...fsStalls, ...fsScopedStalls]
            .filter((s) => s.ownerId === reqData.vendorId || s.vendorId === reqData.vendorId)
            .map((s) => s.id)
        )
      );
      for (const sid of matchingStallIds) {
        batch.update(doc(db, 'stalls', sid), {
          approvalStatus: 'approved',
          status: 'active',
          updatedAt: serverTimestamp(),
        });
      }

      try {
        await batch.commit();
        setVendorRequests((prev) =>
          prev.map((r) =>
            r.id === requestId ? { ...r, status: 'approved', reviewedBy: actorForWrite } : r
          )
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `vendor_requests/${requestId}`);
      }
    },
    [activeActorId, isAdmin, activeAdminAccount, currentVendor, user, fsStalls, fsScopedStalls, vendorRequests]
  );

  const rejectVendorOnboardingRequest = useCallback(
    async (requestId: string) => {
      if (!activeActorId || !isAdmin) throw new Error('Admin access required.');
      const actorForWrite =
        activeAdminAccount?.id ||
        (currentVendor?.role === 'admin' ? currentVendor.id : user?.uid) ||
        activeActorId;
      if (!firebaseInitialized || !db) {
        const reqData = vendorRequests.find((r) => r.id === requestId);
        if (!reqData) throw new Error('Vendor request was not found.');
        setVendorRequests((prev) =>
          prev.map((r) =>
            r.id === requestId ? { ...r, status: 'rejected', reviewedBy: actorForWrite } : r
          )
        );
        setFsStalls((prev) =>
          prev.map((s) =>
            s.ownerId === reqData.vendorId || s.vendorId === reqData.vendorId
              ? { ...s, approvalStatus: 'rejected' }
              : s
          )
        );
        return;
      }
      const reqRef = doc(db, 'vendor_requests', requestId);
      const reqSnap = await getDoc(reqRef);
      if (!reqSnap.exists()) {
        throw new Error('Vendor request was not found.');
      }
      const reqData = reqSnap.data() as Omit<VendorOnboardingRequest, 'id'>;

      const batch = writeBatch(db);
      batch.update(reqRef, {
        status: 'rejected',
        reviewedBy: actorForWrite,
        updatedAt: serverTimestamp(),
      });

      const matchingStallIds = Array.from(
        new Set(
          [...fsStalls, ...fsScopedStalls]
            .filter((s) => s.ownerId === reqData.vendorId || s.vendorId === reqData.vendorId)
            .map((s) => s.id)
        )
      );
      for (const sid of matchingStallIds) {
        batch.update(doc(db, 'stalls', sid), {
          approvalStatus: 'rejected',
          updatedAt: serverTimestamp(),
        });
      }

      try {
        await batch.commit();
        setVendorRequests((prev) =>
          prev.map((r) =>
            r.id === requestId ? { ...r, status: 'rejected', reviewedBy: actorForWrite } : r
          )
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `vendor_requests/${requestId}`);
      }
    },
    [activeActorId, isAdmin, activeAdminAccount, currentVendor, user, fsStalls, fsScopedStalls, vendorRequests]
  );

  const setStallPictureHidden = useCallback(
    async (stallId: string, hidden: boolean) => {
      if (!activeActorId || !isAdmin) throw new Error('Admin access required.');
      if (!firebaseInitialized || !db) {
        setFsStalls((prev) =>
          prev.map((s) => (s.id === stallId ? { ...s, pictureHidden: hidden } : s))
        );
        return;
      }
      const stallRef = doc(db, 'stalls', stallId);
      const snap = await getDoc(stallRef);
      if (!snap.exists()) {
        throw new Error('This sample stall is not yet in Firestore; only vendor-created stalls can be moderated.');
      }
      try {
        await updateDoc(stallRef, {
          pictureHidden: hidden,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `stalls/${stallId}`);
      }
    },
    [activeActorId, isAdmin]
  );

  const setStallItemHidden = useCallback(
    async (stallItemId: string, hidden: boolean) => {
      if (!activeActorId || !isAdmin) throw new Error('Admin access required.');
      if (!firebaseInitialized || !db) {
        setFsStallItems((prev) =>
          prev.map((si) => (si.id === stallItemId ? { ...si, hiddenByAdmin: hidden } : si))
        );
        setSeedItemOverrides((prev) => {
          const next = {
            ...prev,
            [stallItemId]: { ...prev[stallItemId], hiddenByAdmin: hidden },
          };
          try {
            localStorage.setItem('ego_ole_seed_item_mods_v1', JSON.stringify(next));
          } catch {
            // ignore
          }
          return next;
        });
        return;
      }
      const itemRef = doc(db, 'stall_items', stallItemId);
      const snap = await getDoc(itemRef);
      if (!snap.exists()) {
        setSeedItemOverrides((prev) => {
          const next = {
            ...prev,
            [stallItemId]: { ...prev[stallItemId], hiddenByAdmin: hidden },
          };
          try {
            localStorage.setItem('ego_ole_seed_item_mods_v1', JSON.stringify(next));
          } catch {
            // ignore
          }
          return next;
        });
        return;
      }
      const batch = writeBatch(db);
      batch.update(itemRef, {
        hiddenByAdmin: hidden,
        updatedAt: serverTimestamp(),
      });
      const priceRef = doc(db, 'prices', `pr_${stallItemId}`);
      const priceSnap = await getDoc(priceRef);
      if (priceSnap.exists()) {
        batch.update(priceRef, {
          status: hidden ? 'archived' : 'active',
          updatedAt: serverTimestamp(),
        });
      }
      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `stall_items/${stallItemId}`);
      }
    },
    [activeActorId, isAdmin]
  );

  const adminSetStallSuspended = useCallback(
    async (stallId: string, suspended: boolean) => {
      if (!activeActorId || !isAdmin) throw new Error('Admin access required.');
      if (!firebaseInitialized || !db) {
        setFsStalls((prev) =>
          prev.map((s) =>
            s.id === stallId ? { ...s, status: suspended ? 'suspended' : 'active' } : s
          )
        );
        setSeedStallOverrides((prev) => {
          const next = {
            ...prev,
            [stallId]: (suspended ? 'suspended' : 'active') as 'active' | 'suspended' | 'deleted',
          };
          try {
            localStorage.setItem('ego_ole_seed_stall_mods_v1', JSON.stringify(next));
          } catch {
            // ignore
          }
          return next;
        });
        return;
      }
      const stallRef = doc(db, 'stalls', stallId);
      const snap = await getDoc(stallRef);
      if (!snap.exists()) {
        setSeedStallOverrides((prev) => {
          const next = {
            ...prev,
            [stallId]: (suspended ? 'suspended' : 'active') as 'active' | 'suspended' | 'deleted',
          };
          try {
            localStorage.setItem('ego_ole_seed_stall_mods_v1', JSON.stringify(next));
          } catch {
            // ignore
          }
          return next;
        });
        return;
      }

      try {
        await updateDoc(stallRef, {
          status: suspended ? 'suspended' : 'active',
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `stalls/${stallId}`);
      }
    },
    [activeActorId, isAdmin]
  );

  const adminDeleteStall = useCallback(
    async (stallId: string) => {
      if (!activeActorId || !isAdmin) {
        throw new Error('Only Admin / App Owner can delete a stall.');
      }

      if (!firebaseInitialized || !db) {
        setFsStalls((prev) => prev.filter((s) => s.id !== stallId));
        setFsStallItems((prev) => prev.filter((si) => si.stallId !== stallId));
        setSeedStallOverrides((prev) => {
          const next = { ...prev, [stallId]: 'deleted' as const };
          try {
            localStorage.setItem('ego_ole_seed_stall_mods_v1', JSON.stringify(next));
          } catch {
            // ignore
          }
          return next;
        });
        return;
      }

      const stallRef = doc(db, 'stalls', stallId);
      const snap = await getDoc(stallRef);

      if (snap.exists()) {
        const [itemSnaps, priceSnaps] = await Promise.all([
          getDocs(query(collection(db, 'stall_items'), where('stallId', '==', stallId))),
          getDocs(query(collection(db, 'prices'), where('stallId', '==', stallId))),
        ]);

        const hasFirebaseAdminAuth = Boolean(
          user?.emailVerified && (isAppOwner || myAdminRecord?.status === 'active')
        );

        const ops: Array<(b: ReturnType<typeof writeBatch>) => void> = [];
        if (hasFirebaseAdminAuth) {
          itemSnaps.docs.forEach((d) => {
            ops.push((b) => b.delete(d.ref));
          });
          priceSnaps.docs.forEach((d) => {
            ops.push((b) => b.delete(d.ref));
          });
          ops.push((b) => b.delete(stallRef));
        } else {
          itemSnaps.docs.forEach((d) => {
            ops.push((b) =>
              b.update(d.ref, {
                status: 'archived',
                photo: '',
                extraPhotos: [],
                updatedAt: serverTimestamp(),
              })
            );
          });
          priceSnaps.docs.forEach((d) => {
            ops.push((b) =>
              b.update(d.ref, {
                status: 'archived',
                updatedAt: serverTimestamp(),
              })
            );
          });
          ops.push((b) =>
            b.update(stallRef, {
              status: 'archived',
              image: '',
              profileImage: '',
              updatedAt: serverTimestamp(),
            })
          );
        }

        try {
          for (let i = 0; i < ops.length; i += 400) {
            const batch = writeBatch(db);
            for (const apply of ops.slice(i, i + 400)) {
              apply(batch);
            }
            await batch.commit();
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `stalls/${stallId}`);
        }
      }

      setSeedStallOverrides((prev) => {
        const next = { ...prev, [stallId]: 'deleted' as const };
        try {
          localStorage.setItem('ego_ole_seed_stall_mods_v1', JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
    },
    [activeActorId, isAdmin, user, isAppOwner, myAdminRecord]
  );

  const createOrder = useCallback(
    async (payload: {
      stall: Stall;
      item: StallItem;
      quantity: number;
      paymentType: OrderPaymentType;
      buyerName: string;
      buyerPhone: string;
      deliveryType?: OrderDeliveryType;
      deliveryFee?: number;
      buyerState?: SEState;
      buyerTown?: string;
      buyerAddress?: string;
      deliveryNote?: string;
      orderCode?: string;
      variantLabel?: string;
      priceStatus?: OrderPriceStatus;
      deliveryOption?: string;
      paidAtMs?: number;
      snapshotTimestamp?: number;
    }): Promise<Order> => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        throw new Error('Network weak, try again on WiFi');
      }

      const trimmedBuyerName = (payload.buyerName || '').trim().slice(0, 80);
      if (trimmedBuyerName.length < 2) {
        throw new Error('Please enter your full name (at least 2 letters).');
      }

      const trimmedBuyerPhone = (payload.buyerPhone || '').trim().slice(0, 24);
      if (!/^[+0-9\-\s()]{7,24}$/.test(trimmedBuyerPhone)) {
        throw new Error('Please enter a valid phone or WhatsApp number.');
      }

      const resolvedDeliveryType: OrderDeliveryType = payload.deliveryType || 'pickup';
      const safeDeliveryFee =
        resolvedDeliveryType === 'pickup'
          ? 0
          : Math.max(0, Math.min(1000000, Math.round(Number(payload.deliveryFee) || 0)));
      const cleanBuyerState = (payload.buyerState || '').trim().slice(0, 40);
      const cleanBuyerTown = (payload.buyerTown || '').trim().slice(0, 80);
      const cleanBuyerAddress = (payload.buyerAddress || '').trim().slice(0, 200);
      if (resolvedDeliveryType !== 'pickup') {
        if (!cleanBuyerState || cleanBuyerTown.length < 2 || cleanBuyerAddress.length < 4) {
          throw new Error('Please enter your State, Town, and Full Delivery Address.');
        }
      }

      const safeDeliveryNote = (payload.deliveryNote || '').trim().slice(0, 300);
      const safeQuantity = Math.max(1, Math.min(10000, Math.round(payload.quantity || 1)));
      const unitPrice = Math.max(1, Math.min(100000000, Math.round(payload.item.price)));
      const productPrice = Math.min(1000000000, unitPrice * safeQuantity);
      const safePayFee =
        payload.paymentType === 'safe_pay' ? Math.round(productPrice * 0.03) : 0;
      const totalAmount = Math.min(1100000000, productPrice + safeDeliveryFee + safePayFee);

      const sanitizeId = (val: string, fallback: string) =>
        (val || '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128) || fallback;

      const safeVendorPhone = (payload.stall.phone || '').trim().slice(0, 24);
      const validVendorPhone = /^[+0-9\-\s()]{7,24}$/.test(safeVendorPhone)
        ? safeVendorPhone
        : '09116586105';

      const buyerOwnerId = user?.emailVerified
        ? sanitizeId(user.uid, 'guest')
        : currentVendor?.status === 'active' && /^vnd_[0-9]{10,15}$/.test(currentVendor.id)
          ? currentVendor.id
          : 'guest';

      const orderId = `ord_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      const cleanOrderCode = (payload.orderCode || generateEgoOrderId()).trim().slice(0, 24);
      const lockedSizeLabel = (payload.variantLabel || payload.item.unit || 'Standard').trim().slice(0, 32) || 'unit';
      const snapshotTimestamp = payload.snapshotTimestamp || Date.now();
      const priceStatus: OrderPriceStatus =
        payload.priceStatus || (payload.paymentType === 'safe_pay' ? 'confirmed' : 'pending');
      const paidAtMs =
        typeof payload.paidAtMs === 'number'
          ? payload.paidAtMs
          : payload.paymentType === 'safe_pay'
            ? snapshotTimestamp
            : undefined;
      const vendorTown = getEffectiveVendorTown(payload.stall);
      const defaultDeliveryLabel =
        resolvedDeliveryType === 'pickup'
          ? 'Pickup FREE'
          : resolvedDeliveryType === 'in_town'
            ? `Delivery in ${vendorTown}`
            : resolvedDeliveryType === 'in_state'
              ? `Delivery in ${payload.stall.state}`
              : 'Delivery to other SE State';
      const cleanDeliveryOption = (payload.deliveryOption || defaultDeliveryLabel)
        .trim()
        .slice(0, 80);

      const baseOrderRecord = {
        orderCode: cleanOrderCode,
        stallId: sanitizeId(payload.stall.id, 'stall'),
        stallName: (payload.stall.stallName || 'EGO OLE Stall').trim().slice(0, 100) || 'EGO OLE Stall',
        vendorName: (payload.stall.vendorName || 'Vendor').trim().slice(0, 80) || 'Vendor',
        vendorPhone: validVendorPhone,
        vendorOwnerId: sanitizeId(
          payload.stall.ownerId || payload.stall.vendorId || 'seed_vendor',
          'seed_vendor'
        ),
        vendorState: payload.stall.state,
        vendorTown,
        stallItemId: sanitizeId(payload.item.id, 'stall_item'),
        itemId: sanitizeId(payload.item.itemId || payload.item.id, 'item'),
        itemName: (payload.item.itemName || 'Market Item').trim().slice(0, 80) || 'Market Item',
        unit: lockedSizeLabel,
        variantLabel: lockedSizeLabel,
        quantity: safeQuantity,
        unitPrice,
        productPrice,
        safePayFee,
        deliveryType: resolvedDeliveryType,
        deliveryFee: safeDeliveryFee,
        ...(cleanBuyerState ? { buyerState: cleanBuyerState } : {}),
        ...(cleanBuyerTown ? { buyerTown: cleanBuyerTown } : {}),
        ...(cleanBuyerAddress ? { buyerAddress: cleanBuyerAddress } : {}),
        totalAmount,
        paymentType: payload.paymentType,
        buyerName: trimmedBuyerName,
        buyerPhone: trimmedBuyerPhone,
        deliveryNote: safeDeliveryNote,
        buyerOwnerId,
        status: 'pending' as const,
        priceStatus,
        ...(payload.paymentType === 'safe_pay'
          ? {
              deliveryStatus: 'preparing' as OrderDeliveryStatus,
              escrowStatus: 'held' as OrderEscrowStatus,
            }
          : {
              escrowStatus: 'not_applicable' as OrderEscrowStatus,
            }),
        ...(cleanDeliveryOption ? { deliveryOption: cleanDeliveryOption } : {}),
        ...(typeof paidAtMs === 'number' ? { paidAtMs } : {}),
        snapshotTimestamp,
      };

      if (firebaseInitialized && db) {
        try {
          await Promise.race([
            setDoc(doc(db, 'orders', orderId), {
              ...baseOrderRecord,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            }),
            new Promise<never>((_, reject) =>
              window.setTimeout(() => reject(new Error('Network weak, try again on WiFi')), 20000)
            ),
          ]);
        } catch (err) {
          if (err instanceof Error && err.message.includes('Network weak')) {
            throw err;
          }
          handleFirestoreError(err, OperationType.CREATE, `orders/${orderId}`);
        }
      }

      const orderRecord: Order = {
        id: orderId,
        ...baseOrderRecord,
      };

      createAndSavePriceSnapshot({
        orderId: cleanOrderCode,
        stallId: baseOrderRecord.stallId,
        stallName: baseOrderRecord.stallName,
        itemId: baseOrderRecord.stallItemId,
        itemName: baseOrderRecord.itemName,
        sizeLabel: lockedSizeLabel,
        lockedUnitPrice: unitPrice,
        qty: safeQuantity,
        timestampMs: snapshotTimestamp,
      });

      setLocalOrders((prev) => {
        const next = [orderRecord, ...prev.filter((o) => o.id !== orderRecord.id)].slice(0, 30);
        try {
          localStorage.setItem(LOCAL_ORDERS_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });

      return orderRecord;
    },
    [user, currentVendor]
  );

  const recordWhatsAppInquiryOrder = useCallback(
    async (payload: {
      orderCode: string;
      stallId: string;
      stallName: string;
      vendorName?: string;
      vendorPhone: string;
      vendorOwnerId?: string;
      vendorState?: string;
      vendorTown?: string;
      stallItemId: string;
      itemId?: string;
      itemName: string;
      sizeLabel: string;
      unitPrice: number;
      quantity: number;
      deliveryType?: OrderDeliveryType;
      deliveryFee?: number;
      deliveryOption?: string;
      buyerState?: string;
      buyerTown?: string;
      buyerAddress?: string;
      deliveryNote?: string;
      timestampMs?: number;
    }): Promise<Order> => {
      const sanitizeId = (val: string, fallback: string) =>
        (val || '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128) || fallback;

      const safeQuantity = Math.max(1, Math.min(10000, Math.round(payload.quantity || 1)));
      const unitPrice = Math.max(1, Math.min(100000000, Math.round(payload.unitPrice || 1)));
      const productPrice = Math.min(1000000000, unitPrice * safeQuantity);
      const resolvedDeliveryType: OrderDeliveryType = payload.deliveryType || 'pickup';
      const safeDeliveryFee =
        resolvedDeliveryType === 'pickup'
          ? 0
          : Math.max(0, Math.min(1000000, Math.round(Number(payload.deliveryFee) || 0)));
      const totalAmount = Math.min(1100000000, productPrice + safeDeliveryFee);
      const snapshotTimestamp = payload.timestampMs || Date.now();
      const cleanOrderCode = (payload.orderCode || generateEgoOrderId()).trim().slice(0, 24);
      const lockedSizeLabel = (payload.sizeLabel || 'Standard').trim().slice(0, 32) || 'Standard';

      const safeBuyerNameRaw = (
        currentVendor?.brandName ||
        user?.displayName ||
        'EGO OLE Buyer'
      ).trim();
      const buyerName = (safeBuyerNameRaw.length >= 2 ? safeBuyerNameRaw : 'EGO OLE Buyer').slice(0, 80);

      const rawBuyerPhone = (currentVendor?.phone || '').trim();
      const buyerPhone = /^[+0-9\-\s()]{7,24}$/.test(rawBuyerPhone)
        ? rawBuyerPhone.slice(0, 24)
        : '08000000000';

      const rawVendorPhone = (payload.vendorPhone || '').trim();
      const vendorPhone = /^[+0-9\-\s()]{7,24}$/.test(rawVendorPhone)
        ? rawVendorPhone.slice(0, 24)
        : '09116586105';

      const buyerOwnerId = user?.emailVerified
        ? sanitizeId(user.uid, 'guest')
        : currentVendor?.status === 'active' && /^vnd_[0-9]{10,15}$/.test(currentVendor.id)
          ? currentVendor.id
          : 'guest';

      const orderId = `ord_wa_${sanitizeId(cleanOrderCode, Date.now().toString(36))}`;
      const cleanBuyerState = (payload.buyerState || '').trim().slice(0, 40);
      const cleanBuyerTown = (payload.buyerTown || '').trim().slice(0, 80);
      const cleanBuyerAddress = (payload.buyerAddress || '').trim().slice(0, 200);
      const cleanVendorState = (payload.vendorState || '').trim().slice(0, 40);
      const cleanVendorTown = (payload.vendorTown || '').trim().slice(0, 100);
      const cleanDeliveryOption = (payload.deliveryOption || 'Pickup FREE').trim().slice(0, 80);

      const orderRecord: Order = {
        id: orderId,
        orderCode: cleanOrderCode,
        stallId: sanitizeId(payload.stallId, 'stall'),
        stallName: (payload.stallName || 'EGO OLE Stall').trim().slice(0, 100) || 'EGO OLE Stall',
        vendorName: (payload.vendorName || payload.stallName || 'Vendor').trim().slice(0, 80) || 'Vendor',
        vendorPhone,
        vendorOwnerId: sanitizeId(payload.vendorOwnerId || 'seed_vendor', 'seed_vendor'),
        ...(cleanVendorState ? { vendorState: cleanVendorState } : {}),
        ...(cleanVendorTown ? { vendorTown: cleanVendorTown } : {}),
        stallItemId: sanitizeId(payload.stallItemId, 'stall_item'),
        itemId: sanitizeId(payload.itemId || payload.stallItemId, 'item'),
        itemName: (payload.itemName || 'Market Item').trim().slice(0, 80) || 'Market Item',
        unit: lockedSizeLabel,
        variantLabel: lockedSizeLabel,
        quantity: safeQuantity,
        unitPrice,
        productPrice,
        safePayFee: 0,
        deliveryType: resolvedDeliveryType,
        deliveryFee: safeDeliveryFee,
        deliveryOption: cleanDeliveryOption,
        ...(cleanBuyerState ? { buyerState: cleanBuyerState } : {}),
        ...(cleanBuyerTown ? { buyerTown: cleanBuyerTown } : {}),
        ...(cleanBuyerAddress ? { buyerAddress: cleanBuyerAddress } : {}),
        totalAmount,
        paymentType: 'direct',
        buyerName,
        buyerPhone,
        deliveryNote: (payload.deliveryNote || 'WhatsApp I AM INTERESTED inquiry (locked price)').trim().slice(0, 300),
        buyerOwnerId,
        status: 'pending',
        priceStatus: 'pending',
        snapshotTimestamp,
      };

      createAndSavePriceSnapshot({
        orderId: cleanOrderCode,
        stallId: orderRecord.stallId,
        stallName: orderRecord.stallName,
        itemId: orderRecord.stallItemId,
        itemName: orderRecord.itemName,
        sizeLabel: lockedSizeLabel,
        lockedUnitPrice: unitPrice,
        qty: safeQuantity,
        timestampMs: snapshotTimestamp,
      });

      setLocalOrders((prev) => {
        const next = [orderRecord, ...prev.filter((o) => o.id !== orderRecord.id)].slice(0, 30);
        try {
          localStorage.setItem(LOCAL_ORDERS_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });

      if (firebaseInitialized && db) {
        try {
          await setDoc(doc(db, 'orders', orderId), {
            ...orderRecord,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch {
          // local snapshot & localOrders still recorded for immediate UX even offline
        }
      }

      return orderRecord;
    },
    [user, currentVendor]
  );

  const vendorRespondToOrder = useCallback(
    async (payload: {
      orderId: string;
      action: 'confirm' | 'price_changed';
      deliveryOption?: string;
    }): Promise<void> => {
      if (!activeActorId) {
        throw new Error('Please sign in to manage stall orders.');
      }

      const nextStatus: Order['status'] =
        payload.action === 'confirm' ? 'confirmed' : 'cancelled';
      const nextPriceStatus: OrderPriceStatus =
        payload.action === 'confirm' ? 'confirmed' : 'price_changed';
      const cleanDeliveryOption = (payload.deliveryOption || 'Pickup FREE')
        .trim()
        .slice(0, 80);

      const updateFields: Record<string, unknown> = {
        status: nextStatus,
        priceStatus: nextPriceStatus,
        updatedAt: serverTimestamp(),
      };
      if (payload.action === 'confirm') {
        updateFields.deliveryOption = cleanDeliveryOption;
      }

      setLocalOrders((prev) => {
        const next = prev.map((o) =>
          o.id === payload.orderId
            ? {
                ...o,
                status: nextStatus,
                priceStatus: nextPriceStatus,
                ...(payload.action === 'confirm' ? { deliveryOption: cleanDeliveryOption } : {}),
              }
            : o
        );
        try {
          localStorage.setItem(LOCAL_ORDERS_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });

      setFsVendorOrders((prev) =>
        prev.map((o) =>
          o.id === payload.orderId
            ? {
                ...o,
                status: nextStatus,
                priceStatus: nextPriceStatus,
                ...(payload.action === 'confirm' ? { deliveryOption: cleanDeliveryOption } : {}),
              }
            : o
        )
      );

      setFsOrders((prev) =>
        prev.map((o) =>
          o.id === payload.orderId
            ? {
                ...o,
                status: nextStatus,
                priceStatus: nextPriceStatus,
                ...(payload.action === 'confirm' ? { deliveryOption: cleanDeliveryOption } : {}),
              }
            : o
        )
      );

      if (firebaseInitialized && db) {
        try {
          await updateDoc(doc(db, 'orders', payload.orderId), updateFields);
        } catch (err) {
          // Ignore missing doc if order was created purely locally during offline testing
          const msg = err instanceof Error ? err.message : '';
          if (msg && !msg.includes('No document to update') && !msg.includes('NOT_FOUND')) {
            handleFirestoreError(err, OperationType.UPDATE, `orders/${payload.orderId}`);
          }
        }
      }
    },
    [activeActorId]
  );

  const patchOrderEverywhere = useCallback(
    (orderId: string, patch: Partial<Order>) => {
      setLocalOrders((prev) => {
        const next = prev.map((o) => (o.id === orderId ? { ...o, ...patch } : o));
        try {
          localStorage.setItem(LOCAL_ORDERS_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
      setFsVendorOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, ...patch } : o))
      );
      setFsOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, ...patch } : o))
      );
    },
    []
  );

  const vendorMarkOrderDelivered = useCallback(
    async (orderId: string): Promise<void> => {
      if (!activeActorId) {
        throw new Error('Please sign in as vendor to mark orders delivered.');
      }
      const deliveredAtMs = Date.now();
      const patch: Partial<Order> = {
        deliveryStatus: 'delivered',
        deliveredAtMs,
      };
      patchOrderEverywhere(orderId, patch);

      if (firebaseInitialized && db) {
        try {
          await updateDoc(doc(db, 'orders', orderId), {
            deliveryStatus: 'delivered',
            deliveredAtMs,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          const msg = err instanceof Error ? err.message : '';
          if (msg && !msg.includes('No document to update') && !msg.includes('NOT_FOUND')) {
            handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
          }
        }
      }
    },
    [activeActorId, patchOrderEverywhere]
  );

  const buyerConfirmDelivery = useCallback(
    async (orderId: string): Promise<void> => {
      const buyerConfirmedAtMs = Date.now();
      const patch: Partial<Order> = {
        status: 'completed',
        deliveryStatus: 'confirmed_by_buyer',
        escrowStatus: 'released',
        buyerConfirmedAtMs,
      };
      patchOrderEverywhere(orderId, patch);

      if (firebaseInitialized && db) {
        try {
          await updateDoc(doc(db, 'orders', orderId), {
            status: 'completed',
            deliveryStatus: 'confirmed_by_buyer',
            escrowStatus: 'released',
            buyerConfirmedAtMs,
            updatedAt: serverTimestamp(),
          });
        } catch {
          // Guest local orders stay confirmed in localOrders; signed-in buyers also sync to Firestore
        }
      }
    },
    [patchOrderEverywhere]
  );

  const buyerReportOrderIssue = useCallback(
    async (orderId: string, reason: string): Promise<void> => {
      const disputedAtMs = Date.now();
      const cleanReason =
        (reason || '').trim().slice(0, 280) || 'Item not delivered / issue reported by buyer';
      const targetOrder = orders.find((o) => o.id === orderId || o.orderCode === orderId);

      const patch: Partial<Order> = {
        deliveryStatus: 'disputed',
        escrowStatus: 'on_hold_dispute',
        disputeReason: cleanReason,
        disputedAtMs,
      };
      if (targetOrder) {
        patchOrderEverywhere(targetOrder.id, patch);
      } else {
        patchOrderEverywhere(orderId, patch);
      }

      if (targetOrder) {
        const alertMsg = buildBuyerDisputeMessage({
          orderId: targetOrder.orderCode,
          itemName: targetOrder.itemName,
          sizeLabel: targetOrder.variantLabel || targetOrder.unit,
          totalAmount: targetOrder.totalAmount,
          stallName: targetOrder.stallName,
          reason: cleanReason,
        });
        void dispatchNotification({
          type: 'admin_broadcast',
          title: `Safe Pay Dispute: Order ${targetOrder.orderCode}`,
          message: alertMsg,
          waLine: alertMsg,
          vendorId: targetOrder.vendorOwnerId,
          vendorName: targetOrder.stallName,
          vendorPhoto: '',
          vendorPhone: targetOrder.vendorPhone,
          stallId: targetOrder.stallId,
          stallSlug: targetOrder.stallId,
          stallLocation: targetOrder.stallName,
          marketId: '',
          marketName: targetOrder.stallName,
          marketDay: 'Eke',
          stallItemId: targetOrder.stallItemId,
          productName: targetOrder.itemName,
          productPhoto: '',
          oldPrice: targetOrder.totalAmount,
          newPrice: targetOrder.totalAmount,
          targetAudience: 'all',
          dedupeKey: `dispute_${targetOrder.orderCode}_${disputedAtMs}`,
        });
      }

      if (firebaseInitialized && db) {
        try {
          await updateDoc(doc(db, 'orders', targetOrder?.id || orderId), {
            deliveryStatus: 'disputed',
            escrowStatus: 'on_hold_dispute',
            disputeReason: cleanReason,
            disputedAtMs,
            updatedAt: serverTimestamp(),
          });
        } catch {
          // Guest local orders still update localOrders & trigger admin dispute state
        }
      }
    },
    [orders, patchOrderEverywhere, dispatchNotification]
  );

  const adminResolveOrderDispute = useCallback(
    async (
      orderId: string,
      resolution: 'release_to_vendor' | 'keep_on_hold' | 'refund_cancelled'
    ): Promise<void> => {
      if (!activeActorId || !isAdmin) {
        throw new Error('Admin access required to resolve Safe Pay disputes.');
      }

      const patch: Partial<Order> =
        resolution === 'release_to_vendor'
          ? {
              status: 'completed',
              deliveryStatus: 'confirmed_by_buyer',
              escrowStatus: 'released',
              buyerConfirmedAtMs: Date.now(),
            }
          : resolution === 'refund_cancelled'
            ? {
                status: 'cancelled',
                deliveryStatus: 'disputed',
                escrowStatus: 'on_hold_dispute',
              }
            : {
                deliveryStatus: 'disputed',
                escrowStatus: 'on_hold_dispute',
              };

      patchOrderEverywhere(orderId, patch);

      if (firebaseInitialized && db) {
        try {
          await updateDoc(doc(db, 'orders', orderId), {
            ...patch,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          const msg = err instanceof Error ? err.message : '';
          if (msg && !msg.includes('No document to update') && !msg.includes('NOT_FOUND')) {
            handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
          }
        }
      }
    },
    [activeActorId, isAdmin, patchOrderEverywhere]
  );

  const saveVendorPayoutBank = useCallback(
    async (payload: VendorPayoutBankDetails): Promise<VendorPayoutBankDetails> => {
      if (!activeActorId || !/^vnd_[0-9]{10,15}$/.test(activeActorId)) {
        throw new Error('Please sign in with your Vendor account to save payout bank details.');
      }
      const cleanBank = (payload.bankName || '').trim().slice(0, 100);
      const cleanAccName = (payload.accountName || '').trim().slice(0, 100);
      const cleanAccNo = (payload.accountNumber || '').replace(/[^0-9]/g, '').slice(0, 24);

      if (cleanBank.length < 2) throw new Error('Bank Name must be at least 2 characters.');
      if (cleanAccName.length < 2) throw new Error('Account Name must be at least 2 characters.');
      if (cleanAccNo.length < 10) throw new Error('Account Number must be at least 10 digits.');

      const nextDetails: VendorPayoutBankDetails = {
        bankName: cleanBank,
        accountName: cleanAccName,
        accountNumber: cleanAccNo,
        updatedAtMs: Date.now(),
      };

      if (firebaseInitialized && db) {
        const payoutRef = doc(db, 'vendors', activeActorId, 'private', 'payout');
        try {
          const snap = await getDoc(payoutRef);
          if (snap.exists()) {
            await updateDoc(payoutRef, {
              bankName: cleanBank,
              accountName: cleanAccName,
              accountNumber: cleanAccNo,
              updatedAt: serverTimestamp(),
            });
          } else {
            await setDoc(payoutRef, {
              bankName: cleanBank,
              accountName: cleanAccName,
              accountNumber: cleanAccNo,
              ownerId: activeActorId,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        } catch (err) {
          console.warn('Private payout cloud save fallback to local vendor session:', err);
        }
      }

      setMyVendorPayoutBank(nextDetails);
      try {
        localStorage.setItem(`ego_ole_vendor_payout_${activeActorId}`, JSON.stringify(nextDetails));
      } catch {
        // ignore
      }
      return nextDetails;
    },
    [activeActorId]
  );

  const persistVendorPlanDefinitions = useCallback(
    async (nextPlans: VendorPlanDefinition[]): Promise<VendorPlanDefinition[]> => {
      if (!activeActorId || !isAdmin) {
        throw new Error('Only Admin / App Owner can edit vendor price plans.');
      }
      if (nextPlans.length === 0) {
        throw new Error('At least one price plan must remain.');
      }
      const normalized = nextPlans.map((p) =>
        normalizeVendorPlan(
          p,
          EGO_OLE_PLANS.find((d) => d.id === p.id)
        )
      );
      const plansJson = JSON.stringify(normalized);
      if (plansJson.length > 98000) {
        throw new Error('Plans configuration is too large. Shorten some descriptions.');
      }
      const actorForWrite =
        activeAdminAccount?.id ||
        (currentVendor?.role === 'admin' ? currentVendor.id : user?.uid) ||
        activeActorId;

      if (firebaseInitialized && db) {
        const plansRef = doc(db, 'app_meta', 'vendor_plans_config');
        try {
          const snap = await getDoc(plansRef);
          if (snap.exists()) {
            await updateDoc(plansRef, {
              plansJson,
              updatedBy: actorForWrite,
              updatedAt: serverTimestamp(),
            });
          } else {
            await setDoc(plansRef, {
              plansJson,
              updatedBy: actorForWrite,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, 'app_meta/vendor_plans_config');
        }
      }

      try {
        localStorage.setItem(LOCAL_VENDOR_PLANS_CONFIG_KEY, plansJson);
      } catch {
        // ignore
      }
      setVendorPlanDefinitions(normalized);
      setActivePlanModalPlan((prev) =>
        prev ? normalized.find((p) => p.id === prev.id) || prev : null
      );
      return normalized;
    },
    [activeActorId, isAdmin, activeAdminAccount, currentVendor, user]
  );

  const saveVendorPlanDefinition = useCallback(
    async (plan: VendorPlanDefinition): Promise<VendorPlanDefinition[]> => {
      const normalized = normalizeVendorPlan(
        plan,
        EGO_OLE_PLANS.find((d) => d.id === plan.id)
      );
      const exists = vendorPlanDefinitions.some((p) => p.id === normalized.id);
      const next = exists
        ? vendorPlanDefinitions.map((p) => (p.id === normalized.id ? normalized : p))
        : [...vendorPlanDefinitions, normalized];
      return persistVendorPlanDefinitions(next);
    },
    [vendorPlanDefinitions, persistVendorPlanDefinitions]
  );

  const deleteVendorPlanDefinition = useCallback(
    async (planId: string): Promise<VendorPlanDefinition[]> => {
      const next = vendorPlanDefinitions.filter((p) => p.id !== planId);
      if (next.length === 0) {
        throw new Error('At least one price plan must remain.');
      }
      return persistVendorPlanDefinitions(next);
    },
    [vendorPlanDefinitions, persistVendorPlanDefinitions]
  );

  const applyVendorPlanActivation = useCallback(
    async (
      targetVendorId: string,
      targetBrandName: string,
      planId: VendorPlanId,
      extraBatchOps?: (batch: ReturnType<typeof writeBatch>) => void
    ): Promise<number> => {
      const planDef = getPlanFromCatalog(vendorPlanDefinitions, planId);
      if (!firebaseInitialized || !db) {
        const nowMs = Date.now();
        const existingVendor = vendors.find((v) => v.id === targetVendorId);
        const existingExpires = Number(existingVendor?.planExpiresAt) || 0;
        const baseStartMs =
          existingExpires > nowMs && existingVendor?.currentPlan === planDef.id
            ? existingExpires
            : nowMs;
        const nextExpiresAt = baseStartMs + planDef.durationHours * 60 * 60 * 1000;
        setVendors((prev) =>
          prev.map((v) =>
            v.id === targetVendorId
              ? {
                  ...v,
                  currentPlan: planDef.id,
                  planExpiresAt: nextExpiresAt,
                  productLimit: planDef.productLimit,
                }
              : v
          )
        );
        return nextExpiresAt;
      }
      const vendorRef = doc(db, 'vendors', targetVendorId);
      const planRef = doc(db, 'vendor_plans', targetVendorId);
      const [vendorSnap, planSnap] = await Promise.all([
        /^vnd_[0-9]{10,15}$/.test(targetVendorId) ? getDoc(vendorRef) : Promise.resolve(null),
        getDoc(planRef),
      ]);

      const nowMs = Date.now();
      const existingExpires =
        Number(vendorSnap?.data()?.planExpiresAt) || Number(planSnap.data()?.planExpiresAt) || 0;
      const existingPlanId =
        (vendorSnap?.data()?.currentPlan as VendorPlanId | undefined) ||
        (planSnap.data()?.planId as VendorPlanId | undefined);
      const baseStartMs =
        existingExpires > nowMs && existingPlanId === planDef.id ? existingExpires : nowMs;
      const nextExpiresAt = baseStartMs + planDef.durationHours * 60 * 60 * 1000;

      const batch = writeBatch(db);
      if (vendorSnap && vendorSnap.exists()) {
        batch.update(vendorRef, {
          currentPlan: planDef.id,
          planExpiresAt: nextExpiresAt,
          productLimit: planDef.productLimit,
          updatedAt: serverTimestamp(),
        });
      }

      const planPriceDisplay =
        planDef.amountNaira === 0
          ? planDef.periodLabel || 'Free'
          : `${planDef.priceDisplay}${planDef.periodLabel}`;

      if (planSnap.exists()) {
        batch.update(planRef, {
          planId: planDef.id,
          planName: planDef.name,
          planPrice: planPriceDisplay,
          brandName: (targetBrandName || String(planSnap.data()?.brandName || 'Vendor')).slice(0, 100),
          status: 'active',
          planExpiresAt: nextExpiresAt,
          productLimit: planDef.productLimit,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(planRef, {
          planId: planDef.id,
          planName: planDef.name,
          planPrice: planPriceDisplay,
          brandName: (targetBrandName || 'Vendor').slice(0, 100),
          status: 'active',
          planExpiresAt: nextExpiresAt,
          productLimit: planDef.productLimit,
          ownerId: targetVendorId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      extraBatchOps?.(batch);

      await Promise.race([
        batch.commit(),
        new Promise<never>((_, reject) =>
          window.setTimeout(() => reject(new Error('Network weak, try again on WiFi')), 20000)
        ),
      ]);

      return nextExpiresAt;
    },
    [vendorPlanDefinitions, vendors]
  );

  const activateStarterPlan = useCallback(
    async (planId: VendorPlanId = 'starter'): Promise<VendorPlanSubscription | null> => {
      const targetPlan = getPlanFromCatalog(vendorPlanDefinitions, planId);
      try {
        localStorage.setItem(SELECTED_VENDOR_PLAN_KEY, targetPlan.id);
      } catch {
        // ignore
      }
      if (!activeActorId) {
        setAuthModalOpen(true);
        return null;
      }
      if (targetPlan.amountNaira > 0) {
        setActivePlanModalPlan(targetPlan);
        return null;
      }
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        throw new Error('Network weak, try again on WiFi');
      }
      const brandName = (currentVendor?.brandName || user?.displayName || 'Vendor').trim().slice(0, 100);
      let nextExpiresAt = Date.now() + targetPlan.durationHours * 60 * 60 * 1000;
      try {
        nextExpiresAt = await applyVendorPlanActivation(activeActorId, brandName, targetPlan.id);
      } catch (err) {
        if (err instanceof Error && err.message.includes('Network weak')) {
          throw err;
        }
        handleFirestoreError(err, OperationType.WRITE, `vendor_plans/${activeActorId}`);
      }
      const subscription: VendorPlanSubscription = {
        id: activeActorId,
        planId: targetPlan.id,
        planName: targetPlan.name,
        planPrice: targetPlan.amountNaira === 0 ? targetPlan.periodLabel || 'Free' : `${targetPlan.priceDisplay}${targetPlan.periodLabel}`,
        brandName,
        status: 'active',
        planExpiresAt: nextExpiresAt,
        productLimit: targetPlan.productLimit,
        ownerId: activeActorId,
      };
      setVendorPlan(subscription);
      setCurrentVendor((prev) =>
        prev
          ? {
              ...prev,
              currentPlan: targetPlan.id,
              planExpiresAt: nextExpiresAt,
              productLimit: targetPlan.productLimit,
            }
          : prev
      );
      return subscription;
    },
    [activeActorId, currentVendor, user, applyVendorPlanActivation, vendorPlanDefinitions]
  );

  const openPlanPaymentModal = useCallback(
    (planId: VendorPlanId) => {
      const targetPlan = getPlanFromCatalog(vendorPlanDefinitions, planId);
      if (targetPlan.amountNaira <= 0) {
        void activateStarterPlan(targetPlan.id);
        return;
      }
      if (!activeActorId) {
        try {
          localStorage.setItem(PENDING_PLAN_MODAL_KEY, targetPlan.id);
        } catch {
          // ignore
        }
        setAuthModalOpen(true);
        return;
      }
      setActivePlanModalPlan(targetPlan);
    },
    [activeActorId, activateStarterPlan, vendorPlanDefinitions]
  );

  const closePlanPaymentModal = useCallback(() => {
    setActivePlanModalPlan(null);
  }, []);

  const submitBankTransferPlanPayment = useCallback(
    async (payload: {
      planId: VendorPlanId;
      senderName: string;
      amount: number;
      reference?: string;
      proofImage: string;
    }): Promise<PlanPayment> => {
      if (!activeActorId) {
        throw new Error('Please log in first before submitting payment.');
      }
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        throw new Error('Network weak, try again on WiFi');
      }
      const planDef = getPlanFromCatalog(vendorPlanDefinitions, payload.planId);
      const cleanSender = (payload.senderName || '').trim().slice(0, 100);
      const cleanRef = (payload.reference || '').trim().slice(0, 120);
      const cleanProof = (payload.proofImage || '').trim();
      const amount = Math.round(Number(payload.amount) || planDef.amountNaira);

      if (cleanSender.length < 2) {
        throw new Error('Please enter Sender Name (at least 2 letters).');
      }
      if (amount < planDef.amountNaira) {
        throw new Error(`Amount must be at least ₦${planDef.amountNaira.toLocaleString()} for ${planDef.name}.`);
      }
      if (cleanProof.length > 480000) {
        throw new Error('Receipt picture too big, pick smaller one');
      }
      if (cleanProof.length < 10 && cleanRef.length < 4) {
        throw new Error('Please upload your payment proof screenshot or enter your transaction reference.');
      }

      const vendorName = (currentVendor?.brandName || user?.displayName || cleanSender).trim().slice(0, 100);
      const paymentId = `pay_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

      const record: PlanPayment = {
        id: paymentId,
        vendorId: activeActorId,
        vendorName,
        planId: planDef.id,
        planName: planDef.name,
        amount,
        method: 'bank_transfer',
        senderName: cleanSender,
        reference: cleanRef,
        proofImage: cleanProof,
        status: 'pending',
        durationHours: planDef.durationHours,
        productLimit: planDef.productLimit,
        ownerId: activeActorId,
      };

      const { id: _id, ...firestoreFields } = record;
      void _id;

      if (firebaseInitialized && db) {
        try {
          await Promise.race([
            setDoc(doc(db, 'plan_payments', paymentId), {
              ...firestoreFields,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            }),
            new Promise<never>((_, reject) =>
              window.setTimeout(() => reject(new Error('Network weak, try again on WiFi')), 20000)
            ),
          ]);
        } catch (err) {
          if (err instanceof Error && err.message.includes('Network weak')) {
            throw err;
          }
          handleFirestoreError(err, OperationType.CREATE, `plan_payments/${paymentId}`);
        }
      }

      setPlanPayments((prev) => [record, ...prev.filter((p) => p.id !== paymentId)]);
      return record;
    },
    [activeActorId, currentVendor, user, vendorPlanDefinitions]
  );

  const completePaystackPlanPayment = useCallback(
    async (payload: {
      planId: VendorPlanId;
      reference: string;
      senderName?: string;
    }): Promise<PlanPayment> => {
      if (!activeActorId) {
        throw new Error('Please log in first to activate your plan.');
      }
      const planDef = getPlanFromCatalog(vendorPlanDefinitions, payload.planId);
      const cleanRef = (payload.reference || '').trim().slice(0, 120);
      if (cleanRef.length < 4) {
        throw new Error('Invalid Paystack transaction reference.');
      }
      const vendorName = (currentVendor?.brandName || user?.displayName || 'Vendor').trim().slice(0, 100);
      const paymentId = `pay_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

      const record: PlanPayment = {
        id: paymentId,
        vendorId: activeActorId,
        vendorName,
        planId: planDef.id,
        planName: planDef.name,
        amount: planDef.amountNaira,
        method: 'paystack',
        senderName: (payload.senderName || vendorName).slice(0, 100),
        reference: cleanRef,
        proofImage: '',
        status: 'approved',
        durationHours: planDef.durationHours,
        productLimit: planDef.productLimit,
        ownerId: activeActorId,
      };

      const { id: _id, ...firestoreFields } = record;
      void _id;

      try {
        const nextExpiresAt = await applyVendorPlanActivation(
          activeActorId,
          vendorName,
          planDef.id,
          (batch) => {
            if (firebaseInitialized && db) {
              batch.set(doc(db, 'plan_payments', paymentId), {
                ...firestoreFields,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
          }
        );
        setCurrentVendor((prev) =>
          prev
            ? {
                ...prev,
                currentPlan: planDef.id,
                planExpiresAt: nextExpiresAt,
                productLimit: planDef.productLimit,
              }
            : prev
        );
      } catch (err) {
        if (err instanceof Error && err.message.includes('Network weak')) {
          throw err;
        }
        handleFirestoreError(err, OperationType.WRITE, `plan_payments/${paymentId}`);
      }

      setPlanPayments((prev) => [record, ...prev.filter((p) => p.id !== paymentId)]);
      return record;
    },
    [activeActorId, currentVendor, user, applyVendorPlanActivation, vendorPlanDefinitions]
  );

  const adminConfirmPlanPayment = useCallback(
    async (paymentId: string) => {
      if (!activeActorId || !isAdmin) {
        throw new Error('Admin access required to confirm payments.');
      }
      const actorForWrite =
        activeAdminAccount?.id ||
        (currentVendor?.role === 'admin' ? currentVendor.id : user?.uid) ||
        activeActorId;
      if (!firebaseInitialized || !db) {
        const pData = planPayments.find((p) => p.id === paymentId);
        if (!pData) throw new Error('Payment record not found.');
        await applyVendorPlanActivation(pData.vendorId, pData.vendorName, pData.planId);
        setPlanPayments((prev) =>
          prev.map((p) =>
            p.id === paymentId ? { ...p, status: 'approved', reviewedBy: actorForWrite } : p
          )
        );
        return;
      }
      const paymentRef = doc(db, 'plan_payments', paymentId);
      const paymentSnap = await getDoc(paymentRef);
      if (!paymentSnap.exists()) {
        throw new Error('Payment record not found.');
      }
      const pData = paymentSnap.data() as Omit<PlanPayment, 'id'>;

      try {
        await applyVendorPlanActivation(pData.vendorId, pData.vendorName, pData.planId, (batch) => {
          batch.update(paymentRef, {
            status: 'approved',
            reviewedBy: actorForWrite,
            updatedAt: serverTimestamp(),
          });
        });
        setPlanPayments((prev) =>
          prev.map((p) => (p.id === paymentId ? { ...p, status: 'approved', reviewedBy: actorForWrite } : p))
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `plan_payments/${paymentId}`);
      }
    },
    [activeActorId, isAdmin, activeAdminAccount, currentVendor, user, applyVendorPlanActivation, planPayments]
  );

  const adminRejectPlanPayment = useCallback(
    async (paymentId: string) => {
      if (!activeActorId || !isAdmin) {
        throw new Error('Admin access required to reject payments.');
      }
      const actorForWrite =
        activeAdminAccount?.id ||
        (currentVendor?.role === 'admin' ? currentVendor.id : user?.uid) ||
        activeActorId;
      try {
        if (firebaseInitialized && db) {
          await updateDoc(doc(db, 'plan_payments', paymentId), {
            status: 'rejected',
            reviewedBy: actorForWrite,
            updatedAt: serverTimestamp(),
          });
        }
        setPlanPayments((prev) =>
          prev.map((p) => (p.id === paymentId ? { ...p, status: 'rejected', reviewedBy: actorForWrite } : p))
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `plan_payments/${paymentId}`);
      }
    },
    [activeActorId, isAdmin, activeAdminAccount, currentVendor, user]
  );

  const adminApproveAllPendingPayments = useCallback(async (): Promise<{ count: number }> => {
    if (!activeActorId || !isAdmin) {
      throw new Error('Admin access required to approve payments.');
    }
    const pendingList = planPayments.filter((p) => p.status === 'pending');
    if (pendingList.length === 0) {
      throw new Error('No pending payments to approve.');
    }
    const actorForWrite =
      activeAdminAccount?.id ||
      (currentVendor?.role === 'admin' ? currentVendor.id : user?.uid) ||
      activeActorId;
    let approvedCount = 0;

    for (const p of pendingList) {
      await applyVendorPlanActivation(p.vendorId, p.vendorName, p.planId, (batch) => {
        if (firebaseInitialized && db) {
          batch.update(doc(db, 'plan_payments', p.id), {
            status: 'approved',
            reviewedBy: actorForWrite,
            updatedAt: serverTimestamp(),
          });
        }
      });
      approvedCount += 1;
    }

    setPlanPayments((prev) =>
      prev.map((p) => (p.status === 'pending' ? { ...p, status: 'approved', reviewedBy: actorForWrite } : p))
    );
    return { count: approvedCount };
  }, [activeActorId, isAdmin, planPayments, activeAdminAccount, currentVendor, user, applyVendorPlanActivation]);

  const updatePaymentSettings = useCallback(
    async (payload: PaymentSettings): Promise<PaymentSettings> => {
      if (!activeActorId || !isAdmin) {
        throw new Error('Admin access required to update payment settings.');
      }
      const cleanBank = (payload.bankName || '').trim().slice(0, 100);
      const cleanAccName = (payload.accountName || '').trim().slice(0, 100);
      const cleanAccNo = (payload.accountNumber || '').trim().slice(0, 24);
      const cleanPaystack = (payload.paystackPublicKey || '').trim().slice(0, 160);
      const resolvedControls = resolvePaymentSettings(payload);

      if (cleanBank.length < 2) throw new Error('Bank Name must be at least 2 characters.');
      if (cleanAccName.length < 2) throw new Error('Account Name must be at least 2 characters.');
      if (!/^[0-9\-\s]{6,24}$/.test(cleanAccNo)) {
        throw new Error('Account Number must be 6-24 digits.');
      }

      const actorForWrite =
        activeAdminAccount?.id ||
        (currentVendor?.role === 'admin' ? currentVendor.id : user?.uid) ||
        activeActorId;

      const nextDocFields = {
        bankName: cleanBank,
        accountName: cleanAccName,
        accountNumber: cleanAccNo,
        paystackPublicKey: cleanPaystack,
        planLockEnabled: Boolean(resolvedControls.planLockEnabled),
        paymentMode: resolvedControls.paymentMode || 'safe_pay_whatsapp',
        showVendorAccountToBuyer: Boolean(resolvedControls.showVendorAccountToBuyer),
        allowDirectPay: Boolean(resolvedControls.allowDirectPay),
        paymentMessagesEnabled: resolvedControls.paymentMessagesEnabled !== false,
      };

      if (firebaseInitialized && db) {
        const settingsRef = doc(db, 'app_meta', 'payment_settings');
        try {
          const snap = await getDoc(settingsRef);
          if (snap.exists()) {
            await updateDoc(settingsRef, {
              ...nextDocFields,
              updatedBy: actorForWrite,
              updatedAt: serverTimestamp(),
            });
          } else {
            await setDoc(settingsRef, {
              ...nextDocFields,
              updatedBy: actorForWrite,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, 'app_meta/payment_settings');
        }
      }

      const saved: PaymentSettings = nextDocFields;
      setPaymentSettings(saved);
      try {
        localStorage.setItem('ego_ole_payment_controls_v1', JSON.stringify(saved));
      } catch {
        // ignore
      }
      return saved;
    },
    [activeActorId, isAdmin, activeAdminAccount, currentVendor, user]
  );

  const updateTrendingHero = useCallback(
    async (payload: TrendingHeroConfig): Promise<TrendingHeroConfig> => {
      if (!activeActorId || !isAdmin) {
        throw new Error('Admin access required to update Homepage Trending Hero.');
      }
      const cleanTitle = (payload.title || '').trim().slice(0, 120);
      const cleanDesc = (payload.description || '').trim().slice(0, 320);
      const cleanImage = (payload.imageUrl || '').trim().slice(0, 480000);

      const actorForWrite =
        activeAdminAccount?.id ||
        (currentVendor?.role === 'admin' ? currentVendor.id : user?.uid) ||
        activeActorId;

      if (firebaseInitialized && db) {
        const heroRef = doc(db, 'app_meta', 'trending_hero');
        try {
          const snap = await getDoc(heroRef);
          if (snap.exists()) {
            await updateDoc(heroRef, {
              title: cleanTitle,
              description: cleanDesc,
              imageUrl: cleanImage,
              updatedBy: actorForWrite,
              updatedAt: serverTimestamp(),
            });
          } else {
            await setDoc(heroRef, {
              title: cleanTitle,
              description: cleanDesc,
              imageUrl: cleanImage,
              updatedBy: actorForWrite,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, 'app_meta/trending_hero');
        }
      }

      const saved: TrendingHeroConfig = {
        title: cleanTitle,
        description: cleanDesc,
        imageUrl: cleanImage,
      };
      setTrendingHero(saved);
      return saved;
    },
    [activeActorId, isAdmin, activeAdminAccount, currentVendor, user]
  );

  const updateMarketDayPicture = useCallback(
    async (day: MarketDay, imageUrl: string): Promise<string> => {
      if (!activeActorId || !isAdmin) {
        throw new Error('Admin access required to update Market Day pictures.');
      }
      const cleanImage = (imageUrl || '').trim().slice(0, 480000);
      const actorForWrite =
        activeAdminAccount?.id ||
        (currentVendor?.role === 'admin' ? currentVendor.id : user?.uid) ||
        activeActorId;
      const docId = MARKET_DAY_META_IDS[day];

      if (firebaseInitialized && db) {
        const dayRef = doc(db, 'app_meta', docId);
        try {
          const snap = await getDoc(dayRef);
          if (snap.exists()) {
            await updateDoc(dayRef, {
              imageUrl: cleanImage,
              updatedBy: actorForWrite,
              updatedAt: serverTimestamp(),
            });
          } else {
            await setDoc(dayRef, {
              day,
              imageUrl: cleanImage,
              updatedBy: actorForWrite,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `app_meta/${docId}`);
        }
      }

      setMarketDayPictures((prev) => ({ ...prev, [day]: cleanImage }));
      return cleanImage;
    },
    [activeActorId, isAdmin, activeAdminAccount, currentVendor, user]
  );

  const selectVendorPlan = useCallback(
    async (payload: {
      planId: VendorPlanId;
      planName: string;
      planPrice: string;
    }): Promise<VendorPlanSubscription | null> => {
      const matched = getPlanFromCatalog(vendorPlanDefinitions, payload.planId);
      if (matched.amountNaira <= 0) {
        return activateStarterPlan(matched.id);
      }
      openPlanPaymentModal(matched.id);
      return vendorPlan;
    },
    [activateStarterPlan, openPlanPaymentModal, vendorPlan, vendorPlanDefinitions]
  );

  // Open pending paid plan modal or apply starter selection once vendor logs in
  useEffect(() => {
    if (!authReady || !activeActorId) return;
    let pendingModalId: string | null = null;
    try {
      pendingModalId = localStorage.getItem(PENDING_PLAN_MODAL_KEY);
      if (pendingModalId) localStorage.removeItem(PENDING_PLAN_MODAL_KEY);
    } catch {
      pendingModalId = null;
    }
    if (pendingModalId) {
      const matchedPlan = vendorPlanDefinitions.find((p) => p.id === pendingModalId);
      if (matchedPlan) {
        if (matchedPlan.amountNaira <= 0) {
          void activateStarterPlan(matchedPlan.id);
        } else {
          setActivePlanModalPlan(matchedPlan);
        }
      }
    }

    let raw: string | null = null;
    try {
      raw = localStorage.getItem(PENDING_VENDOR_PLAN_KEY);
      if (raw) localStorage.removeItem(PENDING_VENDOR_PLAN_KEY);
    } catch {
      raw = null;
    }
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as { planId?: VendorPlanId };
        if (parsed?.planId) {
          const matchedPlan = vendorPlanDefinitions.find((p) => p.id === parsed.planId);
          if (matchedPlan && matchedPlan.amountNaira <= 0) {
            void activateStarterPlan(matchedPlan.id);
          } else {
            setActivePlanModalPlan(getPlanFromCatalog(vendorPlanDefinitions, parsed.planId));
          }
        }
      } catch {
        // ignore
      }
    }
  }, [authReady, activeActorId, activateStarterPlan, vendorPlanDefinitions]);

  const persistCart = useCallback((next: CartItem[]) => {
    try {
      localStorage.setItem(LOCAL_CART_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }, []);

  const addToCart = useCallback(
    (stall: Stall, item: StallItem, quantity = 1, variant?: ProductPriceVariant) => {
      const safeQty = Math.max(1, Math.min(999, Math.round(quantity || 1)));
      const effectivePrice = variant ? variant.price : item.price;
      const effectiveUnit = variant ? variant.label : item.unit;
      setCart((prev) => {
        const existingIdx = prev.findIndex((ci) => ci.stallItemId === item.id);
        let next: CartItem[];
        if (existingIdx >= 0) {
          next = prev.map((ci, idx) =>
            idx === existingIdx
              ? {
                  ...ci,
                  price: effectivePrice,
                  unit: effectiveUnit,
                  variantLabel: variant?.label,
                  pricingMode: item.pricingMode,
                  minPrice: item.minPrice,
                  maxPrice: item.maxPrice,
                  priceRangeNote: item.priceRangeNote,
                  priceVaries: variant ? false : Boolean(item.priceVaries),
                  quantity: Math.min(999, ci.quantity + safeQty),
                }
              : ci
          );
        } else {
          next = [
            ...prev,
            {
              stallItemId: item.id,
              stallId: stall.id,
              stallName: stall.stallName,
              vendorName: stall.vendorName,
              vendorPhone: stall.phone,
              itemId: item.itemId,
              itemName: item.itemName,
              unit: effectiveUnit,
              price: effectivePrice,
              priceVaries: variant ? false : Boolean(item.priceVaries),
              pricingMode: item.pricingMode,
              minPrice: item.minPrice,
              maxPrice: item.maxPrice,
              priceRangeNote: item.priceRangeNote,
              variantLabel: variant?.label,
              photo: item.photo,
              quantity: safeQty,
            },
          ];
        }
        persistCart(next);
        return next;
      });
    },
    [persistCart]
  );

  const updateCartQuantity = useCallback(
    (stallItemId: string, quantity: number) => {
      const safeQty = Math.round(quantity);
      setCart((prev) => {
        const next =
          safeQty <= 0
            ? prev.filter((ci) => ci.stallItemId !== stallItemId)
            : prev.map((ci) =>
                ci.stallItemId === stallItemId
                  ? { ...ci, quantity: Math.min(999, safeQty) }
                  : ci
              );
        persistCart(next);
        return next;
      });
    },
    [persistCart]
  );

  const removeFromCart = useCallback(
    (stallItemId: string) => {
      setCart((prev) => {
        const next = prev.filter((ci) => ci.stallItemId !== stallItemId);
        persistCart(next);
        return next;
      });
    },
    [persistCart]
  );

  const clearCart = useCallback(() => {
    setCart([]);
    try {
      localStorage.removeItem(LOCAL_CART_KEY);
    } catch {
      // ignore
    }
  }, []);

  const cartCount = useMemo(
    () => cart.reduce((sum, ci) => sum + ci.quantity, 0),
    [cart]
  );

  const adverts = useMemo(
    () =>
      [...fsAdverts].sort((a, b) => {
        const dateCmp = b.startDate.localeCompare(a.startDate);
        if (dateCmp !== 0) return dateCmp;
        return b.id.localeCompare(a.id);
      }),
    [fsAdverts]
  );

  const updateAdvertMonthlyPrice = useCallback(
    async (price: number): Promise<number> => {
      if (!activeActorId || !isAdmin) {
        throw new Error('Admin access required to update advert price.');
      }
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        throw new Error('Network weak, try again on WiFi');
      }
      const cleanPrice = Math.round(Number(price));
      if (!Number.isFinite(cleanPrice) || cleanPrice < 100 || cleanPrice > 100000000) {
        throw new Error('Please enter a valid advert price (minimum ₦100).');
      }

      const actorForWrite =
        activeAdminAccount?.id ||
        (currentVendor?.role === 'admin' ? currentVendor.id : user?.uid) ||
        activeActorId;
      if (!firebaseInitialized || !db) {
        setAdvertMonthlyPrice(cleanPrice);
        return cleanPrice;
      }
      const settingsRef = doc(db, 'app_meta', 'advert_settings');
      try {
        const existingSnap = await getDoc(settingsRef);
        if (existingSnap.exists()) {
          await updateDoc(settingsRef, {
            monthlyPrice: cleanPrice,
            updatedBy: actorForWrite,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(settingsRef, {
            monthlyPrice: cleanPrice,
            updatedBy: actorForWrite,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        setAdvertMonthlyPrice(cleanPrice);
        return cleanPrice;
      } catch (err) {
        if (err instanceof Error && err.message.includes('Network weak')) {
          throw err;
        }
        handleFirestoreError(err, OperationType.WRITE, 'app_meta/advert_settings');
      }
    },
    [activeActorId, isAdmin, activeAdminAccount, currentVendor, user]
  );

  const saveAdvert = useCallback(
    async (payload: {
      advertId?: string;
      advertiserName: string;
      imageUrl: string;
      linkOrWhatsapp?: string;
      position: AdvertPosition;
      startDate: string;
      endDate: string;
      status?: AdvertStatus;
      monthlyPrice?: number;
      amountPaid?: number;
    }): Promise<string> => {
      if (!activeActorId || !isAdmin) {
        throw new Error('Admin access required to manage adverts.');
      }
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        throw new Error('Network weak, try again on WiFi');
      }

      const cleanName = (payload.advertiserName || '').trim().slice(0, 100);
      if (cleanName.length < 2) {
        throw new Error('Advertiser Name must be at least 2 characters.');
      }

      const safeImage = (payload.imageUrl || '').trim();
      if (safeImage.length < 10) {
        throw new Error('Please upload an advert banner picture.');
      }
      if (safeImage.length > 480000) {
        throw new Error('Picture too big, pick smaller one');
      }

      const cleanLink = (payload.linkOrWhatsapp || '').trim().slice(0, 300);
      const startDate = (payload.startDate || '').trim();
      const endDate = (payload.endDate || '').trim();
      const dateRegex = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
      if (!dateRegex.test(startDate) || !dateRegex.test(endDate)) {
        throw new Error('Please enter valid Start Date and End Date.');
      }
      if (startDate > endDate) {
        throw new Error('End Date must be on or after Start Date.');
      }

      const position: AdvertPosition = 'hero_background';
      const isEdit = Boolean(payload.advertId);
      const advertId =
        payload.advertId || `adv_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      const actorForWrite =
        activeAdminAccount?.id ||
        (currentVendor?.role === 'admin' ? currentVendor.id : user?.uid) ||
        activeActorId;

      if (!firebaseInitialized || !db) {
        const existingLocal = isEdit ? fsAdverts.find((a) => a.id === advertId) : undefined;
        const resolvedStatus: AdvertStatus =
          payload.status === 'active' || payload.status === 'paused' || payload.status === 'pending'
            ? payload.status
            : existingLocal?.status || 'pending';
        const monthlyPrice =
          typeof payload.monthlyPrice === 'number' && payload.monthlyPrice >= 0
            ? Math.round(payload.monthlyPrice)
            : existingLocal?.monthlyPrice ?? advertMonthlyPrice;
        const resolvedAmountPaid =
          typeof payload.amountPaid === 'number' && payload.amountPaid >= 0
            ? Math.round(payload.amountPaid)
            : existingLocal?.amountPaid ?? (resolvedStatus === 'active' ? monthlyPrice : 0);
        const nextRecord: Advert = {
          id: advertId,
          advertiserName: cleanName,
          imageUrl: safeImage,
          linkOrWhatsapp: cleanLink,
          position,
          startDate,
          endDate,
          status: resolvedStatus,
          monthlyPrice,
          amountPaid: resolvedAmountPaid,
          ownerId: existingLocal?.ownerId || actorForWrite,
        };
        setFsAdverts((prev) =>
          prev.some((a) => a.id === advertId)
            ? prev.map((a) => (a.id === advertId ? nextRecord : a))
            : [nextRecord, ...prev]
        );
        return advertId;
      }

      const advertRef = doc(db, 'adverts', advertId);

      try {
        const existingSnap = isEdit ? await getDoc(advertRef) : null;
        const existingExists = Boolean(existingSnap && existingSnap.exists());
        const existingData =
          existingSnap && existingSnap.exists() ? (existingSnap.data() as Partial<Advert>) : null;
        const resolvedStatus: AdvertStatus =
          payload.status === 'active' || payload.status === 'paused' || payload.status === 'pending'
            ? payload.status
            : existingData?.status === 'active' || existingData?.status === 'paused' || existingData?.status === 'pending'
              ? existingData.status
              : 'pending';
        const monthlyPrice = existingExists
          ? typeof payload.monthlyPrice === 'number' && payload.monthlyPrice >= 0
            ? Math.round(payload.monthlyPrice)
            : typeof existingData?.monthlyPrice === 'number'
              ? existingData.monthlyPrice
              : DEFAULT_ADVERT_MONTHLY_PRICE
          : typeof payload.monthlyPrice === 'number' && payload.monthlyPrice >= 0
            ? Math.round(payload.monthlyPrice)
            : advertMonthlyPrice;
        const resolvedAmountPaid =
          typeof payload.amountPaid === 'number' && payload.amountPaid >= 0
            ? Math.round(payload.amountPaid)
            : typeof existingData?.amountPaid === 'number'
              ? existingData.amountPaid
              : resolvedStatus === 'active'
                ? monthlyPrice
                : 0;

        await Promise.race([
          existingExists
            ? updateDoc(advertRef, {
                advertiserName: cleanName,
                imageUrl: safeImage,
                linkOrWhatsapp: cleanLink,
                position,
                startDate,
                endDate,
                status: resolvedStatus,
                monthlyPrice,
                amountPaid: resolvedAmountPaid,
                updatedBy: actorForWrite,
                updatedAt: serverTimestamp(),
              })
            : setDoc(advertRef, {
                advertiserName: cleanName,
                imageUrl: safeImage,
                linkOrWhatsapp: cleanLink,
                position,
                startDate,
                endDate,
                status: resolvedStatus,
                monthlyPrice,
                amountPaid: resolvedAmountPaid,
                ownerId: actorForWrite,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              }),
          new Promise<never>((_, reject) =>
            window.setTimeout(() => reject(new Error('Network weak, try again on WiFi')), 25000)
          ),
        ]);

        const nextRecord: Advert = {
          id: advertId,
          advertiserName: cleanName,
          imageUrl: safeImage,
          linkOrWhatsapp: cleanLink,
          position,
          startDate,
          endDate,
          status: resolvedStatus,
          monthlyPrice,
          amountPaid: resolvedAmountPaid,
          ownerId: existingExists
            ? String(existingData?.ownerId || actorForWrite)
            : actorForWrite,
        };
        setFsAdverts((prev) => {
          const exists = prev.some((a) => a.id === advertId);
          return exists
            ? prev.map((a) => (a.id === advertId ? nextRecord : a))
            : [nextRecord, ...prev];
        });
        return advertId;
      } catch (err) {
        if (err instanceof Error && err.message.includes('Network weak')) {
          throw err;
        }
        handleFirestoreError(err, OperationType.WRITE, `adverts/${advertId}`);
      }
    },
    [activeActorId, isAdmin, advertMonthlyPrice, activeAdminAccount, currentVendor, user, fsAdverts]
  );

  const confirmAdvertPayment = useCallback(
    async (advertId: string): Promise<number> => {
      if (!activeActorId || !isAdmin) {
        throw new Error('Admin access required to confirm advert payment.');
      }
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        throw new Error('Network weak, try again on WiFi');
      }
      const target = fsAdverts.find((a) => a.id === advertId);
      const todayYmd = getLocalYmdDate();
      const monthlyPrice = target?.monthlyPrice ?? advertMonthlyPrice;
      const daysSpan =
        target?.startDate && target?.endDate
          ? diffYmdDays(target.startDate, target.endDate)
          : ADVERT_DEFAULT_DURATION_DAYS;
      const months = Math.max(1, Math.round(daysSpan / ADVERT_DEFAULT_DURATION_DAYS));
      const dueAmount = monthlyPrice * months;
      const nextAmountPaid = Math.max(dueAmount, target?.amountPaid ?? 0);
      const needsFreshDates = !target?.endDate || target.endDate < todayYmd;
      const nextStartDate = needsFreshDates ? todayYmd : target.startDate;
      const nextEndDate = needsFreshDates
        ? addDaysToYmd(todayYmd, months * ADVERT_DEFAULT_DURATION_DAYS)
        : target.endDate;
      const actorForWrite =
        activeAdminAccount?.id ||
        (currentVendor?.role === 'admin' ? currentVendor.id : user?.uid) ||
        activeActorId;

      try {
        if (firebaseInitialized && db) {
          const advertRef = doc(db, 'adverts', advertId);
          await updateDoc(advertRef, {
            status: 'active',
            monthlyPrice,
            amountPaid: nextAmountPaid,
            startDate: nextStartDate,
            endDate: nextEndDate,
            updatedBy: actorForWrite,
            updatedAt: serverTimestamp(),
          });
        }
        setFsAdverts((prev) =>
          prev.map((a) =>
            a.id === advertId
              ? {
                  ...a,
                  status: 'active',
                  monthlyPrice,
                  amountPaid: nextAmountPaid,
                  startDate: nextStartDate,
                  endDate: nextEndDate,
                }
              : a
          )
        );
        return nextAmountPaid;
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `adverts/${advertId}`);
      }
    },
    [activeActorId, isAdmin, fsAdverts, advertMonthlyPrice, activeAdminAccount, currentVendor, user]
  );

  const renewAdvertOneMonth = useCallback(
    async (advertId: string): Promise<number> => {
      if (!activeActorId || !isAdmin) {
        throw new Error('Admin access required to renew adverts.');
      }
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        throw new Error('Network weak, try again on WiFi');
      }
      const target = fsAdverts.find((a) => a.id === advertId);
      if (!target) {
        throw new Error('Advert was not found.');
      }
      const todayYmd = getLocalYmdDate();
      const isCurrentlyExpired = !target.endDate || todayYmd > target.endDate;
      const nextStartDate = isCurrentlyExpired ? todayYmd : target.startDate;
      const nextEndDate = isCurrentlyExpired
        ? addDaysToYmd(todayYmd, ADVERT_DEFAULT_DURATION_DAYS)
        : addDaysToYmd(target.endDate, ADVERT_DEFAULT_DURATION_DAYS);
      const currentRate = advertMonthlyPrice;
      const nextAmountPaid = (target.amountPaid ?? 0) + currentRate;
      const actorForWrite =
        activeAdminAccount?.id ||
        (currentVendor?.role === 'admin' ? currentVendor.id : user?.uid) ||
        activeActorId;

      try {
        if (firebaseInitialized && db) {
          const advertRef = doc(db, 'adverts', advertId);
          await updateDoc(advertRef, {
            status: 'active',
            startDate: nextStartDate,
            endDate: nextEndDate,
            monthlyPrice: currentRate,
            amountPaid: nextAmountPaid,
            updatedBy: actorForWrite,
            updatedAt: serverTimestamp(),
          });
        }
        setFsAdverts((prev) =>
          prev.map((a) =>
            a.id === advertId
              ? {
                  ...a,
                  status: 'active',
                  startDate: nextStartDate,
                  endDate: nextEndDate,
                  monthlyPrice: currentRate,
                  amountPaid: nextAmountPaid,
                }
              : a
          )
        );
        return currentRate;
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `adverts/${advertId}`);
      }
    },
    [activeActorId, isAdmin, fsAdverts, advertMonthlyPrice, activeAdminAccount, currentVendor, user]
  );

  const toggleAdvertStatus = useCallback(
    async (advertId: string, status: AdvertStatus) => {
      if (!activeActorId || !isAdmin) {
        throw new Error('Admin access required to update advert status.');
      }
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        throw new Error('Network weak, try again on WiFi');
      }
      const actorForWrite =
        activeAdminAccount?.id ||
        (currentVendor?.role === 'admin' ? currentVendor.id : user?.uid) ||
        activeActorId;
      try {
        if (firebaseInitialized && db) {
          const advertRef = doc(db, 'adverts', advertId);
          await updateDoc(advertRef, {
            status,
            updatedBy: actorForWrite,
            updatedAt: serverTimestamp(),
          });
        }
        setFsAdverts((prev) =>
          prev.map((a) => (a.id === advertId ? { ...a, status } : a))
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `adverts/${advertId}`);
      }
    },
    [activeActorId, isAdmin, activeAdminAccount, currentVendor, user]
  );

  const deleteAdvert = useCallback(
    async (advertId: string) => {
      if (!activeActorId || !isAdmin) {
        throw new Error('Admin access required to delete adverts.');
      }
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        throw new Error('Network weak, try again on WiFi');
      }
      if (!firebaseInitialized || !db) {
        setFsAdverts((prev) => prev.filter((a) => a.id !== advertId));
        return;
      }
      const advertRef = doc(db, 'adverts', advertId);
      const actorForWrite =
        activeAdminAccount?.id ||
        (currentVendor?.role === 'admin' ? currentVendor.id : user?.uid) ||
        activeActorId;
      try {
        await deleteDoc(advertRef);
        setFsAdverts((prev) => prev.filter((a) => a.id !== advertId));
      } catch (err) {
        try {
          await updateDoc(advertRef, {
            status: 'paused',
            endDate: '2000-01-01',
            updatedBy: actorForWrite,
            updatedAt: serverTimestamp(),
          });
          setFsAdverts((prev) => prev.filter((a) => a.id !== advertId));
        } catch {
          handleFirestoreError(err, OperationType.DELETE, `adverts/${advertId}`);
        }
      }
    },
    [activeActorId, isAdmin, activeAdminAccount, currentVendor, user]
  );

  const value = useMemo<MarketContextValue>(
    () => ({
      user,
      currentVendor,
      activeAdminAccount,
      adminEmailInfo,
      adminResetNotice,
      setAdminResetNotice,
      activeActorId,
      vendors,
      authReady,
      isAppOwner,
      isAdmin,
      adminViewMode,
      setAdminViewMode,
      logoutAdmin,
      adminPhoneClaimed,
      authModalOpen,
      setAuthModalOpen,
      theme,
      toggleTheme,
      selectedCity,
      setSelectedCity,
      selectedState,
      setSelectedState,
      selectedLga,
      setSelectedLga,
      todayMarketDay,
      markets,
      pendingMarkets,
      items,
      stalls,
      stallItems,
      prices,
      rankedItems,
      allCategories: categoryDirectory.allCategories,
      officialCategories: categoryDirectory.officialCategories,
      suggestedCategories: categoryDirectory.suggestedCategories,
      resolveCategory: categoryDirectory.resolveEffectiveCategory,
      favorites,
      toggleFavorite,
      subscribedMarketDays,
      toggleMarketDaySubscription,
      notifyHour,
      setNotifyHour,
      alerts,
      triggeredAlerts,
      vendorExpiryBanner,
      unreadExpiryAlertCount,
      markExpiryAlertRead,
      createAlert,
      toggleAlert,
      removeAlert,
      notificationPermission,
      requestBrowserNotifications,
      sendTestNotification: sendTestPushNotification,
      sendTestPushNotification,
      isPushEnabledForUser,
      pushSettings,
      updatePushSettings,
      enablePushNotifications,
      disablePushNotifications,
      enterVendorWithPhone,
      signUpWithPhonePin,
      signInWithPhonePin,
      setupFirstAdminPhonePin,
      signInWithAdminEmailPassword,
      createOrResetAdminEmailAccount,
      activateAdminSession,
      signInWithGoogleAdmin,
      adminInvites,
      managedAdmins,
      createAdminInvite,
      createAdminByPhone,
      revokeAdminInvite,
      deleteAdminInvite,
      removeAdmin,
      acceptAdminInvite,
      getAdminInviteByToken,
      adminResetVendorPin,
      adminBulkResetVendorPins,
      resetPinWithNameCode,
      adminCreateVendorAccount,
      adminSetVendorStatus,
      signOutUser,
      saveVendorStall,
      approvePendingMarket,
      updateAdminMarket,
      rejectPendingMarket,
      vendorPlan,
      vendorPlans,
      selectVendorPlan,
      paymentSettings,
      updatePaymentSettings,
      trendingHero,
      updateTrendingHero,
      marketDayPictures,
      updateMarketDayPicture,
      analyticsEvents,
      recordAnalyticsEvent,
      planPricingOverrides,
      vendorPlanDefinitions,
      saveVendorPlanDefinition,
      deleteVendorPlanDefinition,
      planPayments,
      activePlanModalPlan,
      openPlanPaymentModal,
      closePlanPaymentModal,
      activateStarterPlan,
      submitBankTransferPlanPayment,
      completePaystackPlanPayment,
      adminConfirmPlanPayment,
      adminRejectPlanPayment,
      adminApproveAllPendingPayments,
      updateStallPictures,
      saveStallItem,
      deleteVendorStallItem,
      updateProductPhoto,
      adminUpdateProductPhoto,
      approveCategory,
      renameCategory,
      mergeCategories,
      setStallApproval,
      setStallPictureHidden,
      setStallItemHidden,
      adminSetStallSuspended,
      adminDeleteStall,
      vendorRequests,
      submitVendorOnboardingRequest,
      approveVendorOnboardingRequest,
      rejectVendorOnboardingRequest,
      orders,
      createOrder,
      recordWhatsAppInquiryOrder,
      vendorRespondToOrder,
      vendorMarkOrderDelivered,
      buyerConfirmDelivery,
      buyerReportOrderIssue,
      adminResolveOrderDispute,
      myVendorPayoutBank,
      saveVendorPayoutBank,
      alertsDrawerOpen,
      setAlertsDrawerOpen,
      cart,
      cartCount,
      cartDrawerOpen,
      setCartDrawerOpen,
      addToCart,
      updateCartQuantity,
      removeFromCart,
      clearCart,
      adverts,
      advertMonthlyPrice,
      updateAdvertMonthlyPrice,
      saveAdvert,
      confirmAdvertPayment,
      renewAdvertOneMonth,
      toggleAdvertStatus,
      deleteAdvert,
      notifications,
      visibleNotifications,
      unreadNotificationCount,
      userNotificationPrefs,
      adminNotificationSettings,
      subscriberCountStats,
      updateUserNotificationPrefs,
      updateAdminNotificationSettings,
      toggleFollowVendor,
      toggleNotifyVendor,
      toggleSaveProduct,
      recordProductView,
      toggleMarketNotifyMe,
      toggleMarketReminder,
      markNotificationRead,
      markAllNotificationsRead,
      clearAllNotifications,
      getNotificationPhotos,
      sendAdminNotificationBroadcast,
    }),
    [
      user,
      currentVendor,
      activeAdminAccount,
      adminEmailInfo,
      adminResetNotice,
      activeActorId,
      vendors,
      authReady,
      isAppOwner,
      isAdmin,
      adminViewMode,
      logoutAdmin,
      adminPhoneClaimed,
      authModalOpen,
      theme,
      toggleTheme,
      selectedCity,
      setSelectedCity,
      selectedState,
      setSelectedState,
      selectedLga,
      setSelectedLga,
      todayMarketDay,
      markets,
      pendingMarkets,
      items,
      stalls,
      stallItems,
      prices,
      rankedItems,
      categoryDirectory,
      favorites,
      toggleFavorite,
      subscribedMarketDays,
      toggleMarketDaySubscription,
      notifyHour,
      setNotifyHour,
      alerts,
      triggeredAlerts,
      vendorExpiryBanner,
      unreadExpiryAlertCount,
      markExpiryAlertRead,
      createAlert,
      toggleAlert,
      removeAlert,
      notificationPermission,
      isPushEnabledForUser,
      pushSettings,
      updatePushSettings,
      requestBrowserNotifications,
      enablePushNotifications,
      disablePushNotifications,
      sendTestPushNotification,


      enterVendorWithPhone,
      signUpWithPhonePin,
      signInWithPhonePin,
      setupFirstAdminPhonePin,
      signInWithAdminEmailPassword,
      createOrResetAdminEmailAccount,
      activateAdminSession,
      signInWithGoogleAdmin,
      adminInvites,
      managedAdmins,
      createAdminInvite,
      createAdminByPhone,
      revokeAdminInvite,
      deleteAdminInvite,
      removeAdmin,
      acceptAdminInvite,
      getAdminInviteByToken,
      adminResetVendorPin,
      adminBulkResetVendorPins,
      resetPinWithNameCode,
      adminCreateVendorAccount,
      adminSetVendorStatus,
      signOutUser,
      saveVendorStall,
      approvePendingMarket,
      updateAdminMarket,
      rejectPendingMarket,
      vendorPlan,
      vendorPlans,
      selectVendorPlan,
      paymentSettings,
      updatePaymentSettings,
      trendingHero,
      updateTrendingHero,
      marketDayPictures,
      updateMarketDayPicture,
      analyticsEvents,
      recordAnalyticsEvent,
      planPricingOverrides,
      vendorPlanDefinitions,
      saveVendorPlanDefinition,
      deleteVendorPlanDefinition,
      planPayments,
      activePlanModalPlan,
      openPlanPaymentModal,
      closePlanPaymentModal,
      activateStarterPlan,
      submitBankTransferPlanPayment,
      completePaystackPlanPayment,
      adminConfirmPlanPayment,
      adminRejectPlanPayment,
      adminApproveAllPendingPayments,
      updateStallPictures,
      saveStallItem,
      deleteVendorStallItem,
      updateProductPhoto,
      adminUpdateProductPhoto,
      approveCategory,
      renameCategory,
      mergeCategories,
      setStallApproval,
      setStallPictureHidden,
      setStallItemHidden,
      adminSetStallSuspended,
      adminDeleteStall,
      vendorRequests,
      submitVendorOnboardingRequest,
      approveVendorOnboardingRequest,
      rejectVendorOnboardingRequest,
      orders,
      createOrder,
      recordWhatsAppInquiryOrder,
      vendorRespondToOrder,
      vendorMarkOrderDelivered,
      buyerConfirmDelivery,
      buyerReportOrderIssue,
      adminResolveOrderDispute,
      myVendorPayoutBank,
      saveVendorPayoutBank,
      alertsDrawerOpen,
      cart,
      cartCount,
      cartDrawerOpen,
      addToCart,
      updateCartQuantity,
      removeFromCart,
      clearCart,
      adverts,
      advertMonthlyPrice,
      updateAdvertMonthlyPrice,
      saveAdvert,
      confirmAdvertPayment,
      renewAdvertOneMonth,
      toggleAdvertStatus,
      deleteAdvert,
      notifications,
      visibleNotifications,
      unreadNotificationCount,
      userNotificationPrefs,
      adminNotificationSettings,
      subscriberCountStats,
      updateUserNotificationPrefs,
      updateAdminNotificationSettings,
      toggleFollowVendor,
      toggleNotifyVendor,
      toggleSaveProduct,
      recordProductView,
      toggleMarketNotifyMe,
      toggleMarketReminder,
      markNotificationRead,
      markAllNotificationsRead,
      clearAllNotifications,
      getNotificationPhotos,
      sendAdminNotificationBroadcast,
      isPushEnabledForUser,
      pushSettings,
      updatePushSettings,
      enablePushNotifications,
      disablePushNotifications,
      sendTestPushNotification,
    ]
  );

  return <MarketContext.Provider value={value}>{children}</MarketContext.Provider>;
};

export function useMarket(): MarketContextValue {
  const ctx = useContext(MarketContext);
  if (!ctx) throw new Error('useMarket must be used inside MarketProvider');
  return ctx;
}
