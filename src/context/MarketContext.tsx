import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  FAKE_SEED_STALL_IDS,
  ITEM_CATEGORIES,
  resolveMarketCity,
  resolveMarketTown,
  SE_CITY_FILTERS,
  SE_CITY_STATE_MAP,
  SEED_ITEMS,
  SEED_MARKETS,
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
import { verifyPaystackTransaction } from '../lib/paystack';
import {
  type AnalyzeTellerResult,
  analyzeTellerOnServer,
  formatReceiptDateTime,
  requestOrderVerificationCodeFromServer,
} from '../lib/receipt';
import {
  BANK_CHANGED_ALERT_MESSAGE,
  checkAccountLockout,
  IDLE_LOGOUT_MS,
  logAdminAuditEvent,
  logVendorBankChangeEvent,
  recordLoginAttemptResult,
  reportFakePaymentEvent,
  sanitizePlainText,
  validateStrongPassword,
} from '../lib/security';
import {
  AppUser,
  buildTransactionLedgerFromOrder,
  checkDuplicatePaystackReference,
  CORRUPT_EMPTY_ADVERT_ID,
  deleteByColumnResilient,
  deleteResilient,
  deleteRowConfirmed,
  ensureBestEffortSupabaseSession,
  ensureStallExistsInSupabase,
  ensureTableColumnsLoaded,
  ensureVendorExistsInSupabase,
  fetchPaymentSettingsFromSupabase,
  fetchTableRows,
  fetchVendorPlansFromSupabase,
  isSupabaseNetworkError,
  isValidAdvertRow,
  mapSupabaseUserToAppUser,
  normalizeAdvertRow,
  normalizeDeliveryRow,
  normalizeMarketRow,
  normalizeNotificationRow,
  normalizePlanPaymentRow,
  normalizeProductRow,
  normalizeStallRow,
  normalizeTransactionRow,
  normalizeVendorKycRow,
  normalizeVendorRequestRow,
  normalizeVendorRow,
  parsePaymentSettingsFromRows,
  parseProductModerationSettingsFromRows,
  parseVendorPlansFromRows,
  registerMarketDbRowId,
  saveMarketRecordToSupabase,
  savePaymentSettingsToSupabase,
  saveProductModerationSettingsToSupabase,
  saveVendorPlansToSupabase,
  serializeAdvertRow,
  serializeDeliveryRow,
  serializeMarketRow,
  serializeNotificationRow,
  serializePlanPaymentRow,
  serializeProductRow,
  serializeStallRow,
  serializeTransactionRow,
  serializeVendorKycRow,
  serializeVendorRequestRow,
  serializeVendorRow,
  supabase,
  type SupabaseTableName,
  syncNotificationReadsToSupabase,
  syncProfileToSupabase,
  toDeterministicUuid,
  updateFinancialRecordStrict,
  updateResilient,
  upsertFinancialRecordStrict,
  upsertNotificationSafe,
  upsertResilient,
  uploadStallImageToStorage,
  writeLocalStallCoverageMeta,
} from '../lib/supabase';
import {
  getLagosTodayParts,
  getMarketDayForDate,
  getMsUntilNextLagosMidnight,
  isMarketOpenOnDay,
  MARKET_DAYS,
} from '../lib/igboCalendar';
import { MARKET_DAY_META_IDS } from '../lib/trendingMedia';
import {
  BUYER_CANNOT_CHANGE_PICTURE_MSG,
  canVendorOrAdminEditStall,
  isPureBuyerSession,
  ONLY_ADMIN_CAN_CHANGE_MSG,
  VENDOR_OWN_STALL_ONLY_MSG,
} from '../lib/picturePermissions';
import {
  generatePinSalt,
  hashPinWithSalt,
  hashSecretWithSalt,
  isValidAdminEmail,
  isValidAdminPassword,
  isValidPhoneAdminSecret,
  isValidPin,
  isValidTenPlusPhone,
  makeAdminAccountDocId,
  makeVendorDocId,
  normalizeAdminEmail,
  normalizePhone,
  normalizeVendorPhone,
  PHONE_VALIDATION_ERROR,
  verifyPinHash,
  verifySecretHash,
} from '../lib/phoneAuth';
import {
  addDaysToYmd,
  diffYmdDays,
  getLocalYmdDate,
  isGlorySmoothiesPhone,
  isInvalidDisplayName,
  makeEmailAdminDocId,
  makeSafeId,
  makeStallSlug,
  SUPER_ADMIN_EMAIL,
} from '../lib/utils';
import { getEffectivePriceBounds, normalizeVariants } from '../lib/pricingUtils';
import {
  cleanAccountDigits,
  isMamaNkechiName,
  isOwnerSafePayAccount,
  LOCAL_VENDOR_PAYOUT_BANKS_KEY,
  resolveVendorDirectPayBank,
  VENDOR_MISSING_BANK_MSG,
} from '../lib/bankUtils';
import {
  computeAppInstallStats,
  detectClientDeviceAndPlatform,
  fetchAppInstallsApi,
  isInstallAlreadyTrackedRecently,
  recordAppInstallApi,
  recordDownloadClickApi,
} from '../lib/appInstalls';
import {
  AdminArchiveScope,
  AdminArchivedRegistry,
  AdminCredentialSession,
  AdminEmailInfo,
  AdminInvite,
  AdminNotificationSettings,
  AdminRoleRecord,
  Advert,
  ADVERT_DEFAULT_DURATION_DAYS,
  AdvertPosition,
  AdvertStatus,
  AnalyticsEvent,
  AppInstallRecord,
  AppInstallStats,
  AppNotification,
  AppNotificationType,
  BankPartnerInquiry,
  BankPartnerInterestType,
  BlacklistedBankAccount,
  BlacklistReason,
  CartItem,
  CategoryRecord,
  DEFAULT_ADMIN_NOTIFICATION_SETTINGS,
  DEFAULT_ADVERT_MONTHLY_PRICE,
  DEFAULT_MARKET_DAY_PICTURES_CONFIG,
  DEFAULT_PAYMENT_SETTINGS,
  DEFAULT_PUSH_SETTINGS_CONFIG,
  DEFAULT_TRENDING_HERO_CONFIG,
  DEFAULT_USER_NOTIFICATION_PREFERENCES,
  DeliveryCoverageLevel,
  ItemCategory,
  ManagedAdminItem,
  Market,
  MarketDay,
  MarketDayPicturesConfig,
  MarketItem,
  NotificationTargetAudience,
  NotificationTargetRole,
  Order,
  OrderBankPaymentMethod,
  OrderDeliveryType,
  OrderPaymentType,
  OrderPriceStatus,
  PaymentSettings,
  PlanPayment,
  PlanPricingOverrides,
  PriceAlert,
  PriceEntry,
  ProductModerationSettings,
  DEFAULT_PRODUCT_MODERATION_SETTINGS,
  ProductPriceVariant,
  ProductPricingMode,
  PushSettingsConfig,
  SECity,
  SECityFilter,
  SEState,
  Stall,
  StallItem,
  StallLocationType,
  TransactionLedgerRecord,
  TrendingHeroConfig,
  UserNotificationPreferences,
  VendorAccount,
  VendorKycStatus,
  VendorKycSubmission,
  VendorLoanApplication,
  VendorOnboardingRequest,
  VendorPayoutBankDetails,
  VendorPlanId,
  VendorPlanSubscription,
} from '../types/market';
import {
  ADMIN_INVITE_DURATION_MS,
  formatAdminDate,
  generateAdminInviteCode,
  generateInviteToken,
  isInviteExpired,
  resolveInviteCode,
  sendAdminInviteEmail,
} from '../lib/adminInvites';
import {
  buildAfterSafePayVendorMessage,
  buildBuyerConfirmedDeliveryMessage,
  buildBuyerDisputeMessage,
  buildVendorMarkedDeliveredMessage,
  createAndSavePriceSnapshot,
  generateEgoOrderId,
} from '../lib/orderSnapshot';
import {
  buildMarketReminderCopy,
  buildPublicAppUrl,
  buildStoreUrl,
  buildWhatsAppUpdateMessage,
  computeViewerReadKeys,
  dedupeNotifications,
  formatNairaPlain,
  formatStallLocationLabel,
  getTodayIsoDate,
  isNotificationReadForViewer,
  NotificationViewerIdentity,
  parseUserNotificationPrefsJson,
  resolveNotificationRoute,
  sanitizeNotificationPhotoUrl,
  shouldShowNotificationInApp,
  shouldUserSeeNotification,
} from '../lib/notifications';
import OneSignal, { type SubscriptionChangeEvent } from 'react-onesignal';
import {
  bootstrapOneSignal,
  fetchPublicPushConfig,
  optOutOneSignalPush,
  resolveConfiguredOneSignalAppId,
  saveAdminPushConfigToServer,
  sendAutomatedTemplatePush,
  sendServerPushNotification,
  subscribeToWebPushAndSave,
  syncExistingPushSubscriptionToServer,
  togglePushSubscriptionEnabled,
} from '../lib/pushNotifications';
import {
  computeVendorPlanStatus,
  EGO_OLE_PLANS,
  getPlanFromCatalog,
  getVendorExpiryBannerState,
  getVendorNameCode,
  isMeaningfulPlanId,
  normalizeVendorPlan,
  normalizeVendorPlansArray,
  parseVendorPlansCatalogJson,
  PLAN_REQUIRED_ERROR,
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
  lga?: string;
  town?: string;
  marketId?: string;
  marketName?: string;
  unlistedMarketName?: string;
  stallName?: string;
  marketOrStall?: string;
  whatTheySell: string;
  categories?: ItemCategory[];
  stallImage?: string;
  coverImage?: string;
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
  deliveryNote?: string;
  mode?: 'vendor' | 'admin';
  allowExistingVendor?: boolean;
  bankName?: string;
  accountNumber?: string;
  accountName?: string;
  planId?: string;
  paymentStatus?: 'free_trial' | 'paid_cash' | 'paid_transfer' | 'paid_paystack' | 'not_paid_yet';
  paidAmount?: number;
  paidDate?: string;
  collectedByAdmin?: string;
}

export interface SubmitVendorOnboardingResult {
  request: VendorOnboardingRequest;
  vendor: VendorAccount;
  stall: Stall;
  pinUsed: string;
  autoCreatedAccount: boolean;
  reusedExistingVendor?: boolean;
  planName?: string;
  planAmount?: number;
  planExpiresAt?: number;
  paymentStatus?: string;
}

interface StoredAdminAccount {
  id: string;
  email: string;
  displayName: string;
  role: 'admin';
  status: 'active' | 'revoked';
  secretSalt: string;
  secretHash: string;
  createdAtMs: number;
}

interface StoredVendorAuth {
  pinSalt: string;
  pinHash: string;
  role?: 'vendor' | 'admin';
  brandName?: string;
  phone?: string;
}

export interface BuyerSession {
  id: string;
  name: string;
  phone: string;
  role: 'buyer';
  whatsappOptIn?: boolean;
  signedInAtMs: number;
}

interface MarketContextValue {
  user: AppUser | null;
  currentVendor: VendorAccount | null;
  currentBuyer: BuyerSession | null;
  activeAdminAccount: AdminCredentialSession | null;
  adminEmailInfo: AdminEmailInfo;
  adminResetNotice: string | null;
  setAdminResetNotice: (notice: string | null) => void;
  activeActorId: string | null;
  vendors: VendorAccount[];
  authReady: boolean;
  isOnline: boolean;
  lastSyncedAtMs: number | null;
  isAppOwner: boolean;
  isAdmin: boolean;
  adminViewMode: 'admin' | 'buyer' | 'vendor';
  setAdminViewMode: (mode: 'admin' | 'buyer' | 'vendor') => void;
  logoutAdmin: () => Promise<void>;
  adminPhoneClaimed: boolean;
  authModalOpen: boolean;
  setAuthModalOpen: (open: boolean) => void;
  authModalTab: 'buyer' | 'vendor';
  setAuthModalTab: (tab: 'buyer' | 'vendor') => void;
  openBuyerSignIn: () => void;
  openVendorLogin: () => void;
  signInBuyer: (payload: {
    name: string;
    phone: string;
    whatsappOptIn?: boolean;
  }) => Promise<BuyerSession>;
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
  sendTestNotification?: () => Promise<void>;

  enterVendorWithPhone: (phone: string) => Promise<{ vendor: VendorAccount; isNew: boolean }>;
  signUpWithPhonePin: (payload: {
    fullName?: string;
    brandName?: string;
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
  }) => Promise<{ token: string; inviteCode: string; inviteUrl: string; emailSent: boolean }>;
  resendAdminInviteCode: (tokenOrId: string) => Promise<{
    token: string;
    inviteCode: string;
    inviteUrl: string;
    expiresAtMs: number;
    email: string;
    name: string;
  }>;
  createAdminByPhone: (payload: {
    fullName: string;
    phone: string;
    password: string;
    role?: 'admin';
  }) => Promise<VendorAccount>;
  revokeAdminInvite: (tokenOrId: string) => Promise<void>;
  deleteAdminInvite: (tokenOrId: string) => Promise<void>;
  removeAdmin: (email: string) => Promise<void>;
  permanentlyRemoveAdmin: (admin: ManagedAdminItem) => Promise<void>;
  removedAdmins: string[];
  acceptAdminInvite: (payload: {
    token: string;
    code?: string;
    password: string;
    displayName?: string;
  }) => Promise<AdminCredentialSession>;
  acceptAdminInviteByEmailCode: (payload: {
    email: string;
    code: string;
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
    fullName: string;
    brandName?: string;
    phone: string;
    whatsapp?: string;
    marketId?: string;
    pin?: string;
    planId?: string;
  }) => Promise<VendorAccount & { generatedPin?: string }>;
  adminUpdateVendorDetails: (payload: {
    vendorId: string;
    fullName: string;
    brandName?: string;
    phone?: string;
  }) => Promise<void>;
  adminSetVendorStatus: (vendorId: string, status: 'active' | 'suspended') => Promise<void>;
  adminSetVendorPlan: (
    vendorId: string,
    plan: 'platinum' | 'gold' | 'silver' | 'free' | string
  ) => Promise<void>;
  adminDeleteVendor: (vendorId: string) => Promise<void>;
  signOutUser: () => Promise<void>;

  saveVendorStall: (payload: {
    stallId?: string;
    targetVendorId?: string;
    vendorName: string;
    stallName: string;
    phone: string;
    marketId: string;
    image: string;
    profileImage?: string;
    stallNumber?: string;
    areaName?: string;
    landmark?: string;
    latitude?: number;
    longitude?: number;
    showExactLocation?: boolean;
    isHomeBased?: boolean;
    locationType?: StallLocationType;
    stallLocationType?: 'online' | 'other' | 'physical';
    shopType?: string;
    customLocation?: string;
    customState?: SEState;
    customLga?: string;
    town?: string;
    townOrMarket?: string;
    targetAudienceArea?: DeliveryCoverageLevel;
    pickupAvailable?: boolean;
    pickupLocation?: string;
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
    deliveryNote?: string;
    unlistedMarket?: {
      name: string;
      state: SEState;
      lga: string;
      marketDay: MarketDay;
      location?: string;
    };
    openingHours?: string;
    description: string;
    categories: ItemCategory[];
    planId?: string;
    changePlan?: boolean;
    bankName?: string;
    accountNumber?: string;
    accountName?: string;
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
      market_name?: string;
      town?: string;
      state: SEState;
      lga: string;
      address?: string;
      latitude?: number;
      longitude?: number;
      marketDays: MarketDay[];
      isDaily: boolean;
      location: string;
      image?: string;
      gallery?: string[];
    }
  ) => Promise<Market>;
  refreshMarketsFromSupabase: () => Promise<Market[]>;
  refreshLiveData: () => Promise<void>;
  rejectPendingMarket: (marketId: string) => Promise<void>;

  vendorPlan: VendorPlanSubscription | null;
  vendorPlans: VendorPlanSubscription[];
  selectVendorPlan: (payload: {
    planId: VendorPlanId;
    planName: string;
    planPrice: string;
  }) => Promise<VendorPlanSubscription | null>;
  paymentSettings: PaymentSettings;
  refreshPaymentSettings: () => Promise<PaymentSettings>;
  updatePaymentSettings: (payload: Partial<PaymentSettings>) => Promise<PaymentSettings>;
  trendingHero: TrendingHeroConfig;
  updateTrendingHero: (payload: TrendingHeroConfig) => Promise<TrendingHeroConfig>;
  marketDayPictures: MarketDayPicturesConfig;
  updateMarketDayPicture: (day: MarketDay, imageUrl: string) => Promise<string>;
  bulkClearMarketDayPictures: (days: MarketDay[]) => Promise<{ count: number }>;
  analyticsEvents: AnalyticsEvent[];
  recordAnalyticsEvent: (event: Omit<AnalyticsEvent, 'id' | 'timestamp'>) => void;
  appInstalls: AppInstallRecord[];
  downloadClicks: AppInstallRecord[];
  appInstallStats: AppInstallStats;
  recordAppInstall: (meta?: {
    device?: string;
    platform?: string;
    location?: string;
    source?: 'pwa_prompt' | 'install_button' | 'appinstalled' | 'ios_guide' | 'manual';
  }) => Promise<{ ok: boolean; install?: AppInstallRecord }>;
  recordDownloadClick: (meta?: {
    device?: string;
    platform?: string;
    location?: string;
    source?: 'install_button' | 'ios_guide' | 'manual';
  }) => Promise<{ ok: boolean; record: AppInstallRecord }>;
  refreshAppInstalls: () => Promise<void>;
  planPricingOverrides: Partial<PlanPricingOverrides> | null;
  vendorPlanDefinitions: VendorPlanDefinition[];
  vendorPlansVersion: number;
  planSyncWarning: string | null;
  refreshVendorPlans: () => Promise<VendorPlanDefinition[]>;
  saveVendorPlanDefinition: (plan: VendorPlanDefinition) => Promise<VendorPlanDefinition[]>;
  toggleVendorPlanActive: (planId: string, isActive: boolean) => Promise<VendorPlanDefinition[]>;
  deleteVendorPlanDefinition: (planId: string, mode?: 'deactivate' | 'delete') => Promise<VendorPlanDefinition[]>;
  productModerationSettings: ProductModerationSettings;
  saveProductModerationSettings: (settings: ProductModerationSettings) => Promise<ProductModerationSettings>;
  getStallDailyUploadCount: (stallId: string) => number;
  planPayments: PlanPayment[];
  transactions: TransactionLedgerRecord[];
  financialSyncError: string | null;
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
    hiddenByAdmin?: boolean;
  }) => Promise<void>;

  deleteVendorStallItem: (stallItemId: string) => Promise<void>;
  bulkDeleteProductsToTrash: (stallItemIds: string[]) => Promise<{ count: number }>;
  updateProductPhoto: (
    stallItemId: string,
    photo: string,
    extraPhotos?: string[]
  ) => Promise<void>;
  adminUpdateProductPhoto: (stallItemId: string, photo: string) => Promise<void>;

  approveCategory: (categoryName: string) => Promise<void>;
  renameCategory: (oldName: string, newName: string) => Promise<void>;
  mergeCategories: (sourceNames: string[], targetName: string) => Promise<void>;
  rejectSuggestedCategoriesBulk: (categoryNames: string[]) => Promise<{ count: number }>;

  setStallApproval: (stallId: string, approvalStatus: 'approved' | 'rejected') => Promise<void>;
  setStallPictureHidden: (stallId: string, hidden: boolean) => Promise<void>;
  setStallItemHidden: (stallItemId: string, hidden: boolean) => Promise<void>;
  adminSetStallSuspended: (stallId: string, suspended: boolean) => Promise<void>;
  adminDeleteStall: (stallId: string) => Promise<void>;
  trashedStalls: Stall[];
  trashedVendors: VendorAccount[];
  trashedProducts: StallItem[];
  orphanedProducts: StallItem[];
  restoreStallFromTrash: (stallId: string) => Promise<void>;
  restoreVendorFromTrash: (vendorId: string) => Promise<void>;
  restoreProductFromTrash: (productId: string) => Promise<void>;
  permanentlyDeleteStall: (stallId: string) => Promise<void>;
  permanentlyDeleteVendor: (vendorId: string) => Promise<void>;
  permanentlyDeleteProduct: (productId: string) => Promise<void>;
  bulkRestoreFromTrash: (payload: {
    stallIds?: string[];
    vendorIds?: string[];
    productIds?: string[];
  }) => Promise<{ restoredCount: number }>;
  bulkPermanentlyDeleteFromTrash: (payload: {
    stallIds?: string[];
    vendorIds?: string[];
    productIds?: string[];
  }) => Promise<{ deletedCount: number }>;
  emptyTrash: () => Promise<{ deletedCount: number }>;
  recreateStallFromOrphanedProducts: (payload: {
    stallName: string;
    productIds: string[];
    state?: SEState;
    marketName?: string;
    phone?: string;
  }) => Promise<Stall>;
  relinkAllOrphanedProducts: () => Promise<{ relinkedCount: number; restoredStallsCount: number }>;
  relinkProductsToStall: (stallId: string, productIds: string[]) => Promise<void>;

  vendorRequests: VendorOnboardingRequest[];
  submitVendorOnboardingRequest: (
    payload: SubmitVendorOnboardingPayload
  ) => Promise<SubmitVendorOnboardingResult>;
  approveVendorOnboardingRequest: (requestId: string) => Promise<void>;
  rejectVendorOnboardingRequest: (requestId: string, reason?: string) => Promise<void>;
  deleteVendorOnboardingRequests: (requestIds: string[]) => Promise<{ deletedCount: number }>;
  adminArchivedRegistry: AdminArchivedRegistry;
  setRecordsArchived: (
    scope: AdminArchiveScope,
    ids: string[],
    archived: boolean
  ) => Promise<void>;

  orders: Order[];
  createOrder: (payload: {
    stall: Stall;
    item: StallItem;
    productImageUrl?: string;
    quantity: number;
    paymentType: OrderPaymentType;
    paymentMethod?: OrderBankPaymentMethod;
    escrowBankName?: string;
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
    receiptImageUrl?: string;
    directPayStatus?: Order['directPayStatus'];
    awaitingPaystack?: boolean;
  }) => Promise<Order>;
  uploadDirectPayReceipt: (payload: {
    orderCode: string;
    receiptImageUrl?: string;
  }) => Promise<Order>;
  markOrderPaidAfterVerification: (
    orderId: string,
    reference: string,
    verifiedLedger?: Record<string, unknown> | null
  ) => Promise<Order>;
  adminConfirmSafePayPayment: (
    orderId: string,
    reference?: string
  ) => Promise<Order>;
  attachOrderVerificationCode: (orderId: string, code: string) => void;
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
  vendorConfirmDirectPayment: (orderId: string) => Promise<void>;
  vendorReportFakePayment: (orderId: string, reason: string) => Promise<void>;
  buyerConfirmDelivery: (orderId: string) => Promise<void>;
  buyerReportOrderIssue: (orderId: string, reason: string) => Promise<void>;
  adminResolveOrderDispute: (
    orderId: string,
    resolution: 'release_to_vendor' | 'keep_on_hold' | 'refund_cancelled'
  ) => Promise<void>;

  myVendorPayoutBank: VendorPayoutBankDetails | null;
  saveVendorPayoutBank: (payload: VendorPayoutBankDetails) => Promise<VendorPayoutBankDetails>;

  vendorKycRecords: Record<string, VendorKycSubmission>;
  submitVendorKyc: (payload: {
    nin: string;
    shopPhotoUrl: string;
    phoneVerified: boolean;
    phone?: string;
    stallId?: string;
    stallName?: string;
  }) => Promise<VendorKycSubmission>;
  adminReviewVendorKyc: (
    vendorId: string,
    status: VendorKycStatus,
    reviewNote?: string
  ) => Promise<void>;
  bankPartnerInquiries: BankPartnerInquiry[];
  submitBankPartnerInquiry: (payload: {
    bankName: string;
    contactPerson: string;
    email: string;
    interest: BankPartnerInterestType;
    notes?: string;
  }) => Promise<BankPartnerInquiry>;
  vendorLoanApplications: VendorLoanApplication[];
  submitVendorLoanApplication: (payload: {
    requestedAmountNaira: number;
    purpose: string;
    repaymentMonths: number;
    monthlySalesNaira: number;
    stallName?: string;
  }) => Promise<VendorLoanApplication>;

  blacklistedAccounts: BlacklistedBankAccount[];
  reportVendorBankAccount: (
    vendorId: string,
    reason: BlacklistReason,
    bankDetails?: Partial<VendorPayoutBankDetails>
  ) => Promise<void>;
  unblacklistBankAccount: (id: string) => Promise<void>;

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
    applicantName?: string;
    businessName?: string;
    sponsorLocation?: string;
    sponsorDuration?: string;
    description?: string;
    contactPhone?: string;
    planMonths?: number;
    imageUrl: string;
    proofOfPaymentUrl?: string;
    linkOrWhatsapp?: string;
    position: AdvertPosition;
    startDate: string;
    endDate: string;
    status?: AdvertStatus;
    monthlyPrice?: number;
    amountPaid?: number;
    submittedAtMs?: number;
  }) => Promise<string>;
  confirmAdvertPayment: (advertId: string) => Promise<number>;
  rejectAdvert: (advertId: string, reason?: string) => Promise<void>;
  renewAdvertOneMonth: (advertId: string) => Promise<number>;
  toggleAdvertStatus: (advertId: string, status: AdvertStatus) => Promise<void>;
  deleteAdvert: (advertId: string) => Promise<void>;
  deleteAdvertsBulk: (advertIds: string[]) => Promise<{ deletedCount: number }>;

  notifications: AppNotification[];
  visibleNotifications: AppNotification[];
  unreadNotificationCount: number;
  isNotificationRead: (notif: AppNotification) => boolean;
  resolveNotificationLink: (notif: AppNotification) => string;
  refreshNotificationsLive: () => Promise<void>;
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
  deleteNotificationsBulk: (notifIds: string[]) => Promise<{ deletedCount: number }>;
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
const BUYER_SESSION_KEY = 'ego_ole_buyer_session_v1';
const ADMIN_SESSION_KEY = 'ego_ole_admin_session_v1';
const VENDOR_EXPIRY_ALERT_READ_KEY = 'ego_ole_expiry_alert_read_v1';
const LOCAL_VENDOR_PLANS_CONFIG_KEY = 'ego_ole_vendor_plan_definitions_v2';
const LOCAL_PRODUCT_MOD_SETTINGS_KEY = 'ego_ole_product_mod_settings_v1';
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
const LOCAL_ADMIN_INVITES_KEY = 'ego_ole_admin_invites_v1';
const LOCAL_ADMIN_PROFILES_KEY = 'ego_ole_admin_profiles_v1';
const LOCAL_ADVERT_PRICE_KEY = 'ego_ole_advert_monthly_price_v1';
const LOCAL_CATEGORIES_KEY = 'ego_ole_categories_v1';
const LOCAL_PLAN_PAYMENTS_KEY = 'ego_ole_plan_payments_v1';
const LOCAL_VENDOR_PLANS_SUB_KEY = 'ego_ole_vendor_plan_subs_v1';
const LOCAL_TRENDING_HERO_KEY = 'ego_ole_trending_hero_v1';
const LOCAL_MARKET_DAY_PICTURES_KEY = 'ego_ole_market_day_pictures_v1';
const LOCAL_ANALYTICS_KEY = 'ego_ole_analytics_events_v2';
const LOCAL_APP_INSTALLS_KEY = 'ego_ole_app_installs_v1';
const LOCAL_DOWNLOAD_CLICKS_KEY = 'ego_ole_download_clicks_v1';
const LOCAL_APP_INSTALL_STATS_KEY = 'ego_ole_app_install_stats_v1';
const LOCAL_VENDOR_KYC_KEY = 'ego_ole_vendor_kyc_v1';
const LOCAL_PARTNER_INQUIRIES_KEY = 'ego_ole_bank_partner_inquiries_v1';
const LOCAL_VENDOR_LOANS_KEY = 'ego_ole_vendor_loan_applications_v1';
const LOCAL_BLACKLISTED_BANKS_KEY = 'ego_ole_blacklisted_banks_v1';
const LOCAL_FS_ORDERS_KEY = 'ego_ole_fs_orders_v1';
const LOCAL_LAST_SYNC_KEY = 'ego_ole_last_sync_ms_v1';
const LOCAL_PRODUCT_META_KEY = 'ego_ole_product_meta_v1';
const GLORY_PARFAIT_DEDUPE_KEY = 'ego_ole_glory_parfait_dedupe_v1';
const LOCAL_ADMIN_ARCHIVED_KEY = 'ego_ole_admin_archived_v1';

function createEmptyArchiveRegistry(): AdminArchivedRegistry {
  return { payments: {}, safepay: {}, kyc: {}, security: {} };
}

interface SavedProductMeta {
  category: string;
  unit: string;
  itemName?: string;
  stallId?: string;
  price?: number;
  updatedAtMs: number;
}

function readProductMetaMap(): Record<string, SavedProductMeta> {
  return readLocalJson<Record<string, SavedProductMeta>>(LOCAL_PRODUCT_META_KEY, {});
}

function saveProductMetaEntry(ids: string[], meta: SavedProductMeta): void {
  const current = readProductMetaMap();
  for (const id of ids) {
    if (!id) continue;
    current[id] = meta;
    current[toDeterministicUuid(id)] = meta;
  }
  writeLocalJson(LOCAL_PRODUCT_META_KEY, current);
}

function isGloryParfaitCandidate(item: StallItem): boolean {
  const sid = (item.stallId || '').toLowerCase();
  const oid = (item.ownerId || '').toLowerCase();
  const name = (item.itemName || '').toLowerCase();
  const isGloryStall =
    sid === 'stall_glory_smoothies_awka' ||
    sid.includes('glory') ||
    oid === 'seed_vendor_glory' ||
    item.id.startsWith('si_glory_');
  return isGloryStall && /parfait/i.test(name);
}

function collapseDuplicateProductAliases(
  items: StallItem[]
): { cleaned: StallItem[]; droppedDuplicateIds: string[] } {
  const canonicalByKey = new Map<string, StallItem>();
  const droppedDuplicateIds: string[] = [];

  // Prefer deterministic UUID or entry with uploaded photo & non-fallback category/unit
  const scoreItem = (si: StallItem): number => {
    let score = 0;
    if (si.photo && si.photo.trim()) score += 40;
    if (si.category && si.category !== 'Foodstuff') score += 20;
    if (si.unit && si.unit !== 'unit') score += 10;
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(si.id)) score += 5;
    if (si.id === 'si_glory_parfait_awka') score += 2;
    return score;
  };

  for (const si of items) {
    if (!si.id) continue;
    // Collapse deterministic UUID vs original string ID
    const aliasUuid = toDeterministicUuid(si.id);
    const key = isGloryParfaitCandidate(si)
      ? `glory_parfait::${si.stallId}`
      : `id::${aliasUuid}`;

    const existing = canonicalByKey.get(key);
    if (!existing) {
      canonicalByKey.set(key, si);
      continue;
    }

    const siScore = scoreItem(si);
    const exScore = scoreItem(existing);
    const winner = siScore >= exScore ? si : existing;
    const loser = winner === si ? existing : si;

    if (loser.id && loser.id !== winner.id) {
      droppedDuplicateIds.push(loser.id);
    }

    // Merge best non-empty photo & metadata from loser into winner
    canonicalByKey.set(key, {
      ...winner,
      photo: winner.photo?.trim() || loser.photo?.trim() || '',
      extraPhotos:
        winner.extraPhotos && winner.extraPhotos.length > 0
          ? winner.extraPhotos
          : loser.extraPhotos,
      category:
        winner.category && winner.category !== 'Foodstuff'
          ? winner.category
          : loser.category || winner.category,
      unit:
        winner.unit && winner.unit !== 'unit'
          ? winner.unit
          : loser.unit || winner.unit,
      description: winner.description || loser.description,
    });
  }

  // Enforce canonical Glory Parfait fields on the single kept Glory Parfait item
  const cleaned = Array.from(canonicalByKey.entries()).map(([key, item]) => {
    if (key.startsWith('glory_parfait::')) {
      return {
        ...item,
        itemName: 'Parfait',
        category: 'Food/Drinks',
        unit: 'cup',
        price: 5000,
        previousPrice: 5000,
        hiddenByAdmin: false,
        status: 'active' as const,
      };
    }
    return item;
  });

  return { cleaned, droppedDuplicateIds };
}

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

function isMissingTableError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err || '')).toLowerCase();
  return (
    msg.includes('could not find the table') ||
    msg.includes('does not exist') ||
    msg.includes('pgrst205') ||
    msg.includes('42p01')
  );
}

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
      parsed.id.length >= 4 &&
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

function readPersistedBuyerSession(): BuyerSession | null {
  try {
    const raw = localStorage.getItem(BUYER_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<BuyerSession>;
    if (
      parsed &&
      typeof parsed.id === 'string' &&
      parsed.id.length >= 4 &&
      typeof parsed.phone === 'string' &&
      parsed.phone.length >= 10
    ) {
      return {
        id: parsed.id,
        name:
          typeof parsed.name === 'string' && parsed.name.trim()
            ? parsed.name.trim()
            : `Buyer ${parsed.phone.slice(-4)}`,
        phone: parsed.phone,
        role: 'buyer',
        whatsappOptIn: Boolean(parsed.whatsappOptIn),
        signedInAtMs: Number(parsed.signedInAtMs) || Date.now(),
      };
    }
  } catch {
    // ignore
  }
  return null;
}

const DEFAULT_SEED_ANALYTICS: AnalyticsEvent[] = [];

const SEED_MARKET_BY_ID = new Map<string, Market>(SEED_MARKETS.map((m) => [m.id, m]));

const LEGACY_WRONG_MARKET_LGAS: Record<string, string[]> = {
  mkt_afor_adazi: ['Awka South', 'Anocha', 'Aniocha'],
  mkt_onitsha_main: ['Onitsha South'],
  mkt_relief_onitsha: ['Onitsha North'],
  mkt_orie_akabo_owerri: ['Owerri North'],
  mkt_afor_oru_owerri: ['Owerri Municipal'],
  mkt_relief_owerri: ['Owerri North'],
  mkt_ariaria_aba: ['Osisioma Ngwa'],
  mkt_ahia_ohuru: ['Umuahia North'],
  mkt_kpirikpiri_ebonyi: ['Abakaliki'],
  mkt_eke_imoha_abakaliki: ['Abakaliki'],
};

function reconcileSeedMarketGeography(mkt: Market): Market {
  const fixedSpellingLga =
    mkt.lga === 'Anocha' || mkt.lga === 'Aniocha' ? 'Anaocha' : mkt.lga;
  const seedMatch = SEED_MARKET_BY_ID.get(mkt.id);
  if (!seedMatch) {
    const fallbackTown = mkt.town || resolveMarketTown(mkt);
    return {
      ...mkt,
      town: fallbackTown,
      lga: fixedSpellingLga || mkt.lga,
      address: mkt.address || mkt.location,
    };
  }

  const legacyWrong = LEGACY_WRONG_MARKET_LGAS[mkt.id] || [];
  const hasWrongLegacyLga = !fixedSpellingLga || legacyWrong.includes(fixedSpellingLga);
  const resolvedLga = hasWrongLegacyLga ? seedMatch.lga : fixedSpellingLga;
  const resolvedState =
    mkt.id === 'mkt_ahia_ohuru' || !mkt.state ? seedMatch.state : mkt.state;
  // Never preserve wrong capital city assignment for non-capital towns
  const resolvedCity = seedMatch.city;
  const resolvedTown = seedMatch.town || resolveMarketTown(mkt);
  const resolvedLocation =
    hasWrongLegacyLga || !mkt.location ? seedMatch.location : mkt.location;
  const resolvedAddress = seedMatch.address || mkt.address || resolvedLocation;
  const resolvedName = seedMatch.name || mkt.name;

  return {
    ...mkt,
    name: resolvedName,
    market_name: resolvedName,
    town: resolvedTown,
    lga: resolvedLga,
    state: resolvedState,
    city: resolvedCity,
    location: resolvedLocation,
    address: resolvedAddress,
    latitude: seedMatch.latitude ?? mkt.latitude,
    longitude: seedMatch.longitude ?? mkt.longitude,
  };
}

export const MarketProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AppUser | null>(null);
  const [currentVendor, setCurrentVendor] = useState<VendorAccount | null>(() =>
    readPersistedVendorSession()
  );
  const [currentBuyer, setCurrentBuyer] = useState<BuyerSession | null>(() =>
    readPersistedBuyerSession()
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

  const [storedAdminAccounts, setStoredAdminAccounts] = useState<StoredAdminAccount[]>(() => {
    const list = readLocalJson<StoredAdminAccount[]>(LOCAL_ADMIN_ACCOUNTS_KEY, []);
    return Array.isArray(list) ? list : [];
  });
  const [adminInvites, setAdminInvites] = useState<AdminInvite[]>(() => {
    const list = readLocalJson<AdminInvite[]>(LOCAL_ADMIN_INVITES_KEY, []);
    if (!Array.isArray(list)) return [];
    return list.map((inv) => ({
      ...inv,
      inviteCode: resolveInviteCode(inv),
    }));
  });
  const [adminProfiles, setAdminProfiles] = useState<
    Record<string, { displayName: string; status: 'active' | 'revoked'; createdAtMs: number }>
  >(() => readLocalJson(LOCAL_ADMIN_PROFILES_KEY, {}));

  const [removedAdmins, setRemovedAdmins] = useState<string[]>(() => {
    const list = readLocalJson<string[]>('ego_ole_removed_admins_v1', []);
    return Array.isArray(list) ? list : [];
  });

  const [trashRegistry, setTrashRegistry] = useState<{
    stalls: Record<string, string>;
    vendors: Record<string, string>;
    products: Record<string, string>;
  }>(() => {
    const saved = readLocalJson<{
      stalls?: Record<string, string>;
      vendors?: Record<string, string>;
      products?: Record<string, string>;
    }>('ego_ole_trash_registry_v1', {});
    return {
      stalls: saved?.stalls || {},
      vendors: saved?.vendors || {},
      products: saved?.products || {},
    };
  });

  const persistRemovedAdmins = useCallback(async (nextList: string[]) => {
    const unique = Array.from(new Set(nextList.map((x) => x.trim().toLowerCase()).filter(Boolean)));
    setRemovedAdmins(unique);
    writeLocalJson('ego_ole_removed_admins_v1', unique);
    try {
      await upsertResilient('app_settings', {
        id: 'removed_admins',
        key: 'removed_admins',
        value: JSON.stringify(unique),
        updated_at: new Date().toISOString(),
      });
    } catch {
      // ignore if app_settings blocked
    }
  }, []);

  const persistTrashRegistry = useCallback(
    async (nextReg: {
      stalls: Record<string, string>;
      vendors: Record<string, string>;
      products: Record<string, string>;
    }) => {
      setTrashRegistry(nextReg);
      writeLocalJson('ego_ole_trash_registry_v1', nextReg);
      try {
        await upsertResilient('app_settings', {
          id: 'trash_registry',
          key: 'trash_registry',
          value: JSON.stringify(nextReg),
          updated_at: new Date().toISOString(),
        });
      } catch {
        // ignore if app_settings blocked
      }
    },
    []
  );

  const [adminArchivedRegistry, setAdminArchivedRegistry] = useState<AdminArchivedRegistry>(() => {
    const saved = readLocalJson<Partial<AdminArchivedRegistry>>(LOCAL_ADMIN_ARCHIVED_KEY, {});
    return {
      payments: saved?.payments || {},
      safepay: saved?.safepay || {},
      kyc: saved?.kyc || {},
      security: saved?.security || {},
    };
  });

  const persistAdminArchivedRegistry = useCallback(async (nextReg: AdminArchivedRegistry) => {
    setAdminArchivedRegistry(nextReg);
    writeLocalJson(LOCAL_ADMIN_ARCHIVED_KEY, nextReg);
    try {
      await upsertResilient('app_settings', {
        id: 'admin_archived_records_v1',
        key: 'admin_archived_records_v1',
        value: JSON.stringify(nextReg),
        updated_at: new Date().toISOString(),
      });
    } catch {
      // ignore if app_settings blocked
    }
  }, []);

  const deletedNotifIdsRef = useRef<Set<string>>(new Set());

  const [vendors, setVendors] = useState<VendorAccount[]>(() => {
    const list = readLocalJson<VendorAccount[]>(LOCAL_VENDORS_KEY, []);
    return Array.isArray(list) ? list : [];
  });

  const [adminViewMode, setAdminViewMode] = useState<'admin' | 'buyer' | 'vendor'>('admin');
  const [authReady, setAuthReady] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [lastSyncedAtMs, setLastSyncedAtMs] = useState<number | null>(() => {
    const saved = readLocalJson<number | null>(LOCAL_LAST_SYNC_KEY, null);
    return typeof saved === 'number' && Number.isFinite(saved) ? saved : null;
  });
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalTab, setAuthModalTab] = useState<'buyer' | 'vendor'>('buyer');
  const [alertsDrawerOpen, setAlertsDrawerOpen] = useState(false);
  const [cartDrawerOpen, setCartDrawerOpen] = useState(false);

  const [cart, setCart] = useState<CartItem[]>(() => {
    const list = readLocalJson<CartItem[]>(LOCAL_CART_KEY, []);
    return Array.isArray(list) ? list : [];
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
    const prefs = readLocalJson<{ selectedCity?: SECityFilter }>(LOCAL_PREFS_KEY, {});
    return prefs.selectedCity && SE_CITY_FILTERS.includes(prefs.selectedCity)
      ? prefs.selectedCity
      : 'All SE';
  });

  const [selectedState, setSelectedStateState] = useState<SEState | 'All'>(() => {
    const prefs = readLocalJson<{ selectedState?: SEState | 'All' }>(LOCAL_PREFS_KEY, {});
    return prefs.selectedState || 'All';
  });

  const [selectedLga, setSelectedLgaState] = useState<string>(() => {
    const prefs = readLocalJson<{ selectedLga?: string }>(LOCAL_PREFS_KEY, {});
    return prefs.selectedLga || 'All';
  });

  const [favorites, setFavorites] = useState<string[]>(() => {
    const prefs = readLocalJson<{ favorites?: string[] }>(LOCAL_PREFS_KEY, {});
    return Array.isArray(prefs.favorites) ? prefs.favorites : ['item_garri_yellow'];
  });

  const [subscribedMarketDays, setSubscribedMarketDays] = useState<MarketDay[]>(() => {
    const prefs = readLocalJson<{ subscribedMarketDays?: MarketDay[] }>(LOCAL_PREFS_KEY, {});
    return Array.isArray(prefs.subscribedMarketDays) && prefs.subscribedMarketDays.length > 0
      ? prefs.subscribedMarketDays
      : ['Eke'];
  });

  const [notifyHour, setNotifyHourState] = useState<number>(() => {
    const prefs = readLocalJson<{ notifyHour?: number }>(LOCAL_PREFS_KEY, {});
    return typeof prefs.notifyHour === 'number' ? prefs.notifyHour : 6;
  });

  const [localAlerts, setLocalAlerts] = useState<PriceAlert[]>(() => {
    const saved = readLocalJson<PriceAlert[]>(LOCAL_ALERTS_KEY, []);
    if (Array.isArray(saved) && saved.length > 0) return saved;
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
  const [fsStalls, setFsStalls] = useState<Stall[]>(() => {
    const list = readLocalJson<Stall[]>(LOCAL_STALLS_KEY, []);
    return Array.isArray(list) ? list : [];
  });
  const [fsStallItems, setFsStallItems] = useState<StallItem[]>(() => {
    const list = readLocalJson<StallItem[]>(LOCAL_STALL_ITEMS_KEY, []);
    return Array.isArray(list) ? list : [];
  });
  const [fsCategories, setFsCategories] = useState<CategoryRecord[]>(() =>
    readLocalJson<CategoryRecord[]>(LOCAL_CATEGORIES_KEY, [])
  );
  const [fsOrders, setFsOrders] = useState<Order[]>(() => {
    const list = readLocalJson<Order[]>(LOCAL_FS_ORDERS_KEY, []);
    return Array.isArray(list)
      ? list.filter(
          (o) =>
            o &&
            o.totalAmount > 0 &&
            !/^(ORD-245756|ORD-291787)$/i.test(o.orderCode || '')
        )
      : [];
  });
  const [localOrders, setLocalOrders] = useState<Order[]>(() => {
    const list = readLocalJson<Order[]>(LOCAL_ORDERS_KEY, []);
    return Array.isArray(list)
      ? list.filter(
          (o) =>
            o &&
            o.totalAmount > 0 &&
            !/^(ORD-245756|ORD-291787)$/i.test(o.orderCode || '')
        )
      : [];
  });
  const [fsAdverts, setFsAdverts] = useState<Advert[]>([]);
  const [advertMonthlyPrice, setAdvertMonthlyPrice] = useState<number>(() => {
    const saved = readLocalJson<number>(LOCAL_ADVERT_PRICE_KEY, DEFAULT_ADVERT_MONTHLY_PRICE);
    return Number.isFinite(saved) && saved >= 100 ? saved : DEFAULT_ADVERT_MONTHLY_PRICE;
  });
  const [paymentSettings, setPaymentSettings] = useState<PaymentSettings>(() => {
    try {
      localStorage.removeItem('ego_ole_payment_controls_v1');
    } catch {
      // ignore
    }
    return resolvePaymentSettings();
  });
  const paymentSettingsRef = useRef<PaymentSettings>(paymentSettings);
  paymentSettingsRef.current = paymentSettings;
  const paymentSettingsSaveInFlightRef = useRef(0);
  const paymentSettingsSaveQueueRef = useRef<Promise<unknown>>(Promise.resolve());
  const [trendingHero, setTrendingHero] = useState<TrendingHeroConfig>(() =>
    readLocalJson<TrendingHeroConfig>(LOCAL_TRENDING_HERO_KEY, DEFAULT_TRENDING_HERO_CONFIG)
  );
  const [marketDayPictures, setMarketDayPictures] = useState<MarketDayPicturesConfig>(() =>
    readLocalJson<MarketDayPicturesConfig>(
      LOCAL_MARKET_DAY_PICTURES_KEY,
      DEFAULT_MARKET_DAY_PICTURES_CONFIG
    )
  );
  const [analyticsEvents, setAnalyticsEvents] = useState<AnalyticsEvent[]>(() => {
    const list = readLocalJson<AnalyticsEvent[]>(LOCAL_ANALYTICS_KEY, []);
    return Array.isArray(list) && list.length > 0 ? list : DEFAULT_SEED_ANALYTICS;
  });
  const [appInstalls, setAppInstalls] = useState<AppInstallRecord[]>(() => {
    const list = readLocalJson<AppInstallRecord[]>(LOCAL_APP_INSTALLS_KEY, []);
    if (!Array.isArray(list)) return [];
    // Never keep fake seed rows or download clicks inside real installs
    return list.filter((i) => i && !i.id?.startsWith('inst_seed_') && i.type !== 'download_click');
  });
  const [downloadClicks, setDownloadClicks] = useState<AppInstallRecord[]>(() => {
    const list = readLocalJson<AppInstallRecord[]>(LOCAL_DOWNLOAD_CLICKS_KEY, []);
    return Array.isArray(list) ? list : [];
  });
  const appInstallStats = useMemo<AppInstallStats>(
    () => computeAppInstallStats(appInstalls),
    [appInstalls]
  );
  const [vendorPlanDefinitions, setVendorPlanDefinitions] = useState<VendorPlanDefinition[]>(() => {
    try {
      const raw = localStorage.getItem(LOCAL_VENDOR_PLANS_CONFIG_KEY);
      if (raw) return parseVendorPlansCatalogJson(raw, EGO_OLE_PLANS);
    } catch {
      // ignore
    }
    return parseVendorPlansCatalogJson(null, EGO_OLE_PLANS);
  });
  const [vendorPlansVersion, setVendorPlansVersion] = useState<number>(0);
  const [planSyncWarning, setPlanSyncWarning] = useState<string | null>(null);
  const [productModerationSettings, setProductModerationSettings] = useState<ProductModerationSettings>(() =>
    readLocalJson<ProductModerationSettings>(LOCAL_PRODUCT_MOD_SETTINGS_KEY, DEFAULT_PRODUCT_MODERATION_SETTINGS)
  );
  const productModerationSettingsRef = useRef<ProductModerationSettings>(productModerationSettings);
  useEffect(() => {
    productModerationSettingsRef.current = productModerationSettings;
  }, [productModerationSettings]);
  const vendorPlanDefinitionsRef = useRef<VendorPlanDefinition[]>(vendorPlanDefinitions);
  const vendorPlansVersionRef = useRef<number>(0);
  const inFlightProductSaveRef = useRef<Map<string, Promise<void>>>(new Map());
  const recentProductSaveRef = useRef<Map<string, { ts: number; itemId: string }>>(new Map());
  useEffect(() => {
    vendorPlanDefinitionsRef.current = vendorPlanDefinitions;
  }, [vendorPlanDefinitions]);
  useEffect(() => {
    vendorPlansVersionRef.current = vendorPlansVersion;
  }, [vendorPlansVersion]);
  // Step 1: Financial records & KYC load solely from Supabase (no localStorage fallback)
  const [planPayments, setPlanPayments] = useState<PlanPayment[]>([]);
  const [vendorRequests, setVendorRequests] = useState<VendorOnboardingRequest[]>([]);
  const [transactions, setTransactions] = useState<TransactionLedgerRecord[]>([]);
  const [financialSyncError, setFinancialSyncError] = useState<string | null>(null);
  const financialMigrationDoneRef = useRef<Record<string, boolean>>({});
  const [activePlanModalPlan, setActivePlanModalPlan] = useState<VendorPlanDefinition | null>(null);
  const [vendorPlans, setVendorPlans] = useState<VendorPlanSubscription[]>(() =>
    readLocalJson<VendorPlanSubscription[]>(LOCAL_VENDOR_PLANS_SUB_KEY, [])
  );
  const [vendorKycRecords, setVendorKycRecords] = useState<Record<string, VendorKycSubmission>>({});
  const [bankPartnerInquiries, setBankPartnerInquiries] = useState<BankPartnerInquiry[]>(() => {
    const list = readLocalJson<BankPartnerInquiry[]>(LOCAL_PARTNER_INQUIRIES_KEY, []);
    return Array.isArray(list) ? list : [];
  });
  const [vendorLoanApplications, setVendorLoanApplications] = useState<VendorLoanApplication[]>(() => {
    const list = readLocalJson<VendorLoanApplication[]>(LOCAL_VENDOR_LOANS_KEY, []);
    return Array.isArray(list) ? list : [];
  });
  const [blacklistedAccounts, setBlacklistedAccounts] = useState<BlacklistedBankAccount[]>(() => {
    const list = readLocalJson<BlacklistedBankAccount[]>(LOCAL_BLACKLISTED_BANKS_KEY, []);
    return Array.isArray(list) ? list : [];
  });

  const [seedStallOverrides, setSeedStallOverrides] = useState<
    Record<string, 'active' | 'suspended' | 'deleted'>
  >(() => readLocalJson('ego_ole_seed_stall_mods_v1', {}));
  const [seedItemOverrides, setSeedItemOverrides] = useState<
    Record<string, Partial<StallItem> & { deleted?: boolean }>
  >(() => readLocalJson('ego_ole_seed_item_mods_v1', {}));

  const [notificationPermission, setNotificationPermission] = useState<
    NotificationPermission | 'unsupported'
  >(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
    return Notification.permission;
  });

  // Notifications load from Supabase `notifications` table + server sync queue
  const [localNotifications, setLocalNotifications] = useState<AppNotification[]>([]);
  const [serverReadNotifIds, setServerReadNotifIds] = useState<string[]>([]);
  const [adminNotificationSettings, setAdminNotificationSettings] =
    useState<AdminNotificationSettings>(() => ({
      ...DEFAULT_ADMIN_NOTIFICATION_SETTINGS,
      ...readLocalJson<Partial<AdminNotificationSettings>>(LOCAL_ADMIN_NOTIF_SETTINGS_KEY, {}),
    }));
  const [pushSettings, setPushSettings] = useState<PushSettingsConfig>(() => {
    const saved = readLocalJson<Partial<PushSettingsConfig>>(LOCAL_PUSH_SETTINGS_KEY, {});
    return {
      ...DEFAULT_PUSH_SETTINGS_CONFIG,
      ...saved,
      onesignalAppId:
        (saved.onesignalAppId || '').trim() || DEFAULT_PUSH_SETTINGS_CONFIG.onesignalAppId,
    };
  });
  const [userNotificationPrefs, setUserNotificationPrefs] = useState<UserNotificationPreferences>(
    () => {
      try {
        const raw = localStorage.getItem(LOCAL_USER_NOTIF_PREFS_KEY);
        return parseUserNotificationPrefsJson(raw);
      } catch {
        return DEFAULT_USER_NOTIFICATION_PREFERENCES;
      }
    }
  );
  const [notifPhotoCache, setNotifPhotoCache] = useState<
    Record<string, { vendorPhoto?: string; productPhoto?: string }>
  >(() => readLocalJson(LOCAL_NOTIF_PHOTOS_KEY, {}));
  const [guestSubscriberId] = useState<string>(() => getOrCreateGuestSubscriberId());

  const [lagosDateKey, setLagosDateKey] = useState<string>(
    () => getLagosTodayParts(new Date()).ymdKey
  );
  const todayMarketDay = useMemo(() => {
    void lagosDateKey;
    return getMarketDayForDate(new Date());
  }, [lagosDateKey]);
  const seedAttemptedRef = useRef(false);
  const refreshAllInFlightRef = useRef<Promise<void> | null>(null);
  const refreshNotifsInFlightRef = useRef<Promise<void> | null>(null);
  const lastFullSyncMsRef = useRef<number>(lastSyncedAtMs || 0);
  const realtimeSubscribedRef = useRef(false);

  // Automatically roll over Igbo Market Day at every Africa/Lagos midnight (and on wake/focus)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let midnightTimerId: number | undefined;

    const syncDateKeyAndScheduleNext = () => {
      const now = new Date();
      const currentKey = getLagosTodayParts(now).ymdKey;
      setLagosDateKey((prev) => (prev !== currentKey ? currentKey : prev));
      if (midnightTimerId !== undefined) {
        window.clearTimeout(midnightTimerId);
      }
      midnightTimerId = window.setTimeout(
        syncDateKeyAndScheduleNext,
        getMsUntilNextLagosMidnight(now)
      );
    };

    syncDateKeyAndScheduleNext();
    const fallbackPollId = window.setInterval(() => {
      const currentKey = getLagosTodayParts(new Date()).ymdKey;
      setLagosDateKey((prev) => (prev !== currentKey ? currentKey : prev));
    }, 30000);

    const handleWake = () => syncDateKeyAndScheduleNext();
    window.addEventListener('focus', handleWake);
    document.addEventListener('visibilitychange', handleWake);

    return () => {
      if (midnightTimerId !== undefined) {
        window.clearTimeout(midnightTimerId);
      }
      window.clearInterval(fallbackPollId);
      window.removeEventListener('focus', handleWake);
      document.removeEventListener('visibilitychange', handleWake);
    };
  }, []);

  // Sync localStorage mirrors cleanly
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

  useEffect(() => {
    writeLocalJson(LOCAL_PREFS_KEY, {
      selectedCity,
      selectedState,
      selectedLga,
      favorites,
      subscribedMarketDays,
      notifyHour,
    });
  }, [selectedCity, selectedState, selectedLga, favorites, subscribedMarketDays, notifyHour]);

  useEffect(() => writeLocalJson(LOCAL_ALERTS_KEY, localAlerts), [localAlerts]);
  useEffect(() => writeLocalJson(LOCAL_VENDORS_KEY, vendors), [vendors]);
  useEffect(() => writeLocalJson(LOCAL_STALLS_KEY, fsStalls), [fsStalls]);
  useEffect(() => writeLocalJson(LOCAL_STALL_ITEMS_KEY, fsStallItems), [fsStallItems]);
  // vendorRequests, planPayments, localNotifications, vendorKycRecords are Supabase-only (no localStorage mirror)
  useEffect(() => writeLocalJson(LOCAL_MARKETS_KEY, fsMarkets), [fsMarkets]);
  useEffect(() => writeLocalJson(LOCAL_ADMIN_ACCOUNTS_KEY, storedAdminAccounts), [storedAdminAccounts]);
  useEffect(() => writeLocalJson(LOCAL_ADMIN_INVITES_KEY, adminInvites), [adminInvites]);
  useEffect(() => writeLocalJson(LOCAL_ADMIN_PROFILES_KEY, adminProfiles), [adminProfiles]);
  useEffect(() => {
    try {
      localStorage.removeItem('ego_ole_local_adverts_v1');
    } catch {
      // ignore
    }
  }, []);
  useEffect(() => writeLocalJson(LOCAL_ADVERT_PRICE_KEY, advertMonthlyPrice), [advertMonthlyPrice]);
  useEffect(() => writeLocalJson(LOCAL_CATEGORIES_KEY, fsCategories), [fsCategories]);
  useEffect(() => writeLocalJson(LOCAL_VENDOR_PLANS_SUB_KEY, vendorPlans), [vendorPlans]);
  useEffect(() => writeLocalJson(LOCAL_TRENDING_HERO_KEY, trendingHero), [trendingHero]);
  useEffect(() => writeLocalJson(LOCAL_MARKET_DAY_PICTURES_KEY, marketDayPictures), [marketDayPictures]);
  useEffect(() => writeLocalJson(LOCAL_ANALYTICS_KEY, analyticsEvents.slice(0, 500)), [analyticsEvents]);
  useEffect(() => writeLocalJson(LOCAL_APP_INSTALLS_KEY, appInstalls.slice(0, 500)), [appInstalls]);
  useEffect(() => writeLocalJson(LOCAL_DOWNLOAD_CLICKS_KEY, downloadClicks.slice(0, 500)), [downloadClicks]);
  useEffect(() => writeLocalJson(LOCAL_APP_INSTALL_STATS_KEY, appInstallStats), [appInstallStats]);
  useEffect(() => writeLocalJson(LOCAL_PARTNER_INQUIRIES_KEY, bankPartnerInquiries), [bankPartnerInquiries]);
  useEffect(() => writeLocalJson(LOCAL_VENDOR_LOANS_KEY, vendorLoanApplications), [vendorLoanApplications]);
  useEffect(() => writeLocalJson(LOCAL_BLACKLISTED_BANKS_KEY, blacklistedAccounts), [blacklistedAccounts]);
  useEffect(() => writeLocalJson(LOCAL_FS_ORDERS_KEY, fsOrders), [fsOrders]);

  // Derived Admin / Owner Flags
  const adminEmailInfo = useMemo<AdminEmailInfo>(() => {
    const emailSet = new Set<string>([SUPER_ADMIN_EMAIL]);
    for (const acc of storedAdminAccounts) {
      if (acc.status === 'active' && acc.email) emailSet.add(acc.email.toLowerCase());
    }
    for (const inv of adminInvites) {
      if (inv.status === 'accepted' && inv.email) emailSet.add(inv.email.toLowerCase());
    }
    for (const email of Object.keys(adminProfiles)) {
      if (adminProfiles[email]?.status === 'active') emailSet.add(email.toLowerCase());
    }
    return {
      currentAdminEmail: SUPER_ADMIN_EMAIL,
      adminEmails: Array.from(emailSet),
      hasPasswordAdmin: storedAdminAccounts.some((a) => a.status === 'active'),
    };
  }, [storedAdminAccounts, adminInvites, adminProfiles]);

  const userEmailLower = (user?.email || '').trim().toLowerCase();
  const activeAdminEmailLower = (activeAdminAccount?.email || '').trim().toLowerCase();

  const isAppOwner = useMemo(() => {
    if (userEmailLower && userEmailLower === SUPER_ADMIN_EMAIL) return true;
    if (activeAdminEmailLower && activeAdminEmailLower === SUPER_ADMIN_EMAIL) return true;
    return false;
  }, [userEmailLower, activeAdminEmailLower]);

  const isAdmin = useMemo(() => {
    if (isAppOwner) return true;
    if (activeAdminAccount && activeAdminAccount.role === 'admin' && activeAdminAccount.status === 'active') {
      return true;
    }
    if (currentVendor && currentVendor.role === 'admin' && currentVendor.status === 'active') {
      return true;
    }
    if (userEmailLower && adminEmailInfo.adminEmails.includes(userEmailLower)) {
      return true;
    }
    return false;
  }, [isAppOwner, activeAdminAccount, currentVendor, userEmailLower, adminEmailInfo.adminEmails]);

  const adminPhoneClaimed = useMemo(
    () => vendors.some((v) => v.role === 'admin' && v.status === 'active'),
    [vendors]
  );

  const activeActorId = useMemo(
    () => user?.uid || activeAdminAccount?.id || currentVendor?.id || currentBuyer?.id || null,
    [user, activeAdminAccount, currentVendor, currentBuyer]
  );

  const myAdminRecord = useMemo<AdminRoleRecord | null>(() => {
    if (!isAdmin) return null;
    const email = userEmailLower || activeAdminEmailLower || SUPER_ADMIN_EMAIL;
    return {
      id: makeEmailAdminDocId(email),
      email,
      displayName: user?.displayName || activeAdminAccount?.displayName || currentVendor?.brandName || 'Owner Admin',
      role: isAppOwner ? 'owner' : 'super_admin',
      status: 'active',
      addedBy: SUPER_ADMIN_EMAIL,
      ownerId: activeActorId || 'owner',
    };
  }, [isAdmin, isAppOwner, userEmailLower, activeAdminEmailLower, user, activeAdminAccount, currentVendor, activeActorId]);

  const vendorPlan = useMemo<VendorPlanSubscription | null>(() => {
    if (!activeActorId) return null;
    const fromList = vendorPlans.find((p) => p.ownerId === activeActorId && p.status === 'active');
    if (fromList) return fromList;
    try {
      const raw = localStorage.getItem(SELECTED_VENDOR_PLAN_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as VendorPlanSubscription;
        if (parsed && parsed.ownerId === activeActorId) return parsed;
      }
    } catch {
      // ignore
    }
    return null;
  }, [activeActorId, vendorPlans]);

  const myVendorPayoutBank = useMemo<VendorPayoutBankDetails | null>(() => {
    if (!activeActorId) return null;
    const vAcct = vendors.find((v) => v.id === activeActorId) || currentVendor;
    const vStall = fsStalls.find(
      (s) => s.vendorId === activeActorId || s.ownerId === activeActorId
    );
    const checkValid = (
      bName?: string,
      aNum?: string,
      aName?: string
    ): VendorPayoutBankDetails | null => {
      const cleanBank = (bName || '').trim();
      const cleanNum = cleanAccountDigits(aNum);
      const cleanName = (aName || '').trim();
      if (!cleanBank || !cleanNum || !cleanName) return null;
      if (!isAdmin && !isAppOwner && isOwnerSafePayAccount(cleanNum, paymentSettings.accountNumber)) {
        return null;
      }
      return { bankName: cleanBank, accountNumber: cleanNum, accountName: cleanName };
    };
    const fromStall = checkValid(vStall?.bankName, vStall?.accountNumber, vStall?.accountName);
    if (fromStall) return fromStall;
    const fromVendor = checkValid(vAcct?.bankName, vAcct?.accountNumber, vAcct?.accountName);
    if (fromVendor) return fromVendor;
    const map = readLocalJson<Record<string, VendorPayoutBankDetails>>(LOCAL_VENDOR_PAYOUT_BANKS_KEY, {});
    const entry = map[activeActorId];
    return entry ? checkValid(entry.bankName, entry.accountNumber, entry.accountName) : null;
  }, [activeActorId, currentVendor, isAdmin, isAppOwner, paymentSettings.accountNumber, fsStalls, vendors]);

  // Reactive online/offline state tracking
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // 1. Supabase Auth Session Bootstrap & Listener (non-blocking offline)
  useEffect(() => {
    let mounted = true;
    const offlineFallbackTimer =
      typeof window !== 'undefined'
        ? window.setTimeout(() => {
            if (mounted) setAuthReady(true);
          }, typeof navigator !== 'undefined' && !navigator.onLine ? 100 : 1500)
        : undefined;

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!mounted) return;
        const appU = mapSupabaseUserToAppUser(data?.session?.user);
        setUser(appU);
        if (appU?.email && appU.email.trim().toLowerCase() === SUPER_ADMIN_EMAIL) {
          setAdminProfiles((prev) => ({
            ...prev,
            [SUPER_ADMIN_EMAIL]: {
              displayName: appU.displayName || 'Stanley Onuegbu (Owner)',
              status: 'active',
              createdAtMs: prev[SUPER_ADMIN_EMAIL]?.createdAtMs || Date.now(),
            },
          }));
        }
        setAuthReady(true);
      })
      .catch(() => {
        if (mounted) setAuthReady(true);
      });

    const { data: authSub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;
      const appU = mapSupabaseUserToAppUser(session?.user);
      setUser(appU);
      setAuthReady(true);
    });

    return () => {
      mounted = false;
      if (offlineFallbackTimer !== undefined) {
        window.clearTimeout(offlineFallbackTimer);
      }
      authSub?.subscription?.unsubscribe();
    };
  }, []);

  // Push config sync from server on boot + auto-sync real Web Push subscription if granted or app installed
  useEffect(() => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    void fetchPublicPushConfig().then((cfg) => {
      if (cfg) {
        setPushSettings((prev) => {
          const next = { ...prev, ...cfg };
          writeLocalJson(LOCAL_PUSH_SETTINGS_KEY, next);
          return next;
        });
      }
    });
  }, []);

  const normalizeFetchedMarketList = useCallback((rows: Record<string, unknown>[]): Market[] => {
    const seedIdSet = new Set(SEED_MARKETS.map((s) => s.id));
    const uuidToSeedId = new Map<string, string>();
    const nameStateToSeedId = new Map<string, string>();
    for (const s of SEED_MARKETS) {
      uuidToSeedId.set(toDeterministicUuid(s.id), s.id);
      nameStateToSeedId.set(`${s.name.toLowerCase().trim()}::${s.state.toLowerCase().trim()}`, s.id);
      nameStateToSeedId.set(s.name.toLowerCase().trim(), s.id);
    }

    return rows.map((row) => {
      const normalized = normalizeMarketRow(row);
      const rawId = normalized.id;
      const nameLower = normalized.name.toLowerCase().trim();
      const nameStateKey = `${nameLower}::${normalized.state.toLowerCase().trim()}`;
      const canonicalId = seedIdSet.has(rawId)
        ? rawId
        : uuidToSeedId.get(rawId) ||
          nameStateToSeedId.get(nameStateKey) ||
          nameStateToSeedId.get(nameLower) ||
          rawId;
      registerMarketDbRowId(canonicalId, rawId);
      const seedMatch = SEED_MARKETS.find((s) => s.id === canonicalId);
      const resolvedImg = normalized.image || seedMatch?.image;
      return reconcileSeedMarketGeography({
        ...(seedMatch || {}),
        ...normalized,
        id: canonicalId,
        city: normalized.city || seedMatch?.city,
        state: row.state ? normalized.state : (seedMatch?.state || normalized.state),
        lga: row.lga ? normalized.lga : (seedMatch?.lga || normalized.lga),
        marketDay:
          row.marketDay || row.market_day
            ? normalized.marketDay
            : (seedMatch?.marketDay || normalized.marketDay),
        marketDays:
          row.marketDays || row.market_days
            ? normalized.marketDays
            : (seedMatch?.marketDays || normalized.marketDays),
        isDaily:
          row.isDaily !== undefined || row.is_daily !== undefined
            ? normalized.isDaily
            : (seedMatch?.isDaily ?? normalized.isDaily),
        gallery:
          Array.isArray(normalized.gallery) && normalized.gallery.length > 0
            ? normalized.gallery
            : (seedMatch?.gallery || []),
        image: resolvedImg,
        imageUrl: resolvedImg,
        coverImage: resolvedImg,
      });
    });
  }, []);

  const mergeFetchedStalls = useCallback((rows: Record<string, unknown>[]): Stall[] => {
    // Supabase rows are the single source of truth across PC & phone.
    // Never inject fake seed stalls or overlay stale localStorage stalls.
    const resultMap = new Map<string, Stall>();
    for (const row of rows) {
      const norm = normalizeStallRow(row);
      if (!norm.id || FAKE_SEED_STALL_IDS.has(norm.id)) continue;
      resultMap.set(norm.id, norm);
    }
    return Array.from(resultMap.values());
  }, []);

  const mergeFetchedProducts = useCallback(
    (rows: Record<string, unknown>[], currentStalls: Stall[]): StallItem[] => {
      // Supabase rows are the single source of truth across PC & phone.
      const productMetaMap = readProductMetaMap();
      const resultMap = new Map<string, StallItem>();
      const aliasToExistingKey = new Map<string, string>();
      const registerItemInMap = (item: StallItem) => {
        resultMap.set(item.id, item);
        aliasToExistingKey.set(item.id, item.id);
        aliasToExistingKey.set(toDeterministicUuid(item.id), item.id);
      };

      // Deduplicate any Glory stall alias -> canonical stall ID
      const gloryStalls = currentStalls.filter(
        (s) =>
          s.id === 'stall_glory_smoothies_awka' ||
          isGlorySmoothiesPhone(s.phone) ||
          /glory'?s?\s+fresh\s+smoothies/i.test(s.stallName || '')
      );
      const canonicalGloryStallId =
        gloryStalls.find((s) => s.id === 'stall_glory_smoothies_awka')?.id ||
        gloryStalls[0]?.id ||
        '';
      const gloryAliasIds = new Set<string>(
        gloryStalls.map((s) => s.id).filter((id) => id !== canonicalGloryStallId)
      );

      const stallById = new Map<string, Stall>(currentStalls.map((s) => [s.id, s]));
      for (const row of rows) {
        const norm = normalizeProductRow(row);
        if (!norm.id || FAKE_SEED_STALL_IDS.has(norm.stallId)) continue;
        // Remap duplicate Glory stall products into the single canonical Glory stall
        const effectiveStallId =
          canonicalGloryStallId &&
          (gloryAliasIds.has(norm.stallId) ||
            (norm.id.startsWith('si_glory_') && norm.stallId !== canonicalGloryStallId))
            ? canonicalGloryStallId
            : norm.stallId;

        const matchedKey =
          aliasToExistingKey.get(norm.id) || aliasToExistingKey.get(toDeterministicUuid(norm.id));
        const prev = matchedKey ? resultMap.get(matchedKey) : resultMap.get(norm.id);
        if (matchedKey && matchedKey !== norm.id) {
          resultMap.delete(matchedKey);
        }
        const savedMeta =
          productMetaMap[norm.id] ||
          (matchedKey ? productMetaMap[matchedKey] : undefined) ||
          productMetaMap[toDeterministicUuid(norm.id)];
        const parentStall = stallById.get(effectiveStallId);
        const resolvedPhoto = (norm.photo || '').includes('1796057906091') ? '' : norm.photo || '';
        registerItemInMap({
          ...(prev || {}),
          ...norm,
          stallId: effectiveStallId,
          category:
            row.category || row.product_category
              ? norm.category
              : savedMeta?.category || norm.category,
          unit:
            row.unit || row.product_unit
              ? norm.unit
              : savedMeta?.unit || norm.unit,
          marketId:
            row.marketId || row.market_id
              ? norm.marketId
              : parentStall?.marketId || norm.marketId,
          marketName:
            row.marketName || row.market_name
              ? norm.marketName
              : parentStall?.marketName || norm.marketName,
          state: row.state ? norm.state : parentStall?.state || norm.state,
          ownerId:
            row.ownerId || row.owner_id
              ? norm.ownerId
              : parentStall?.ownerId || norm.ownerId,
          photo: resolvedPhoto,
        });
      }
      return collapseDuplicateProductAliases(Array.from(resultMap.values())).cleaned;
    },
    []
  );

  const refreshMarketsFromSupabase = useCallback(async (): Promise<Market[]> => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return fsMarkets.length > 0 ? fsMarkets : readLocalJson<Market[]>(LOCAL_MARKETS_KEY, SEED_MARKETS);
    }
    const marketsRes = await fetchTableRows('markets');
    if (marketsRes.error) {
      throw new Error(marketsRes.error);
    }
    if (marketsRes.missingTable) {
      return fsMarkets;
    }
    const freshMarkets = normalizeFetchedMarketList(marketsRes.rows);
    setFsMarkets(freshMarkets);
    writeLocalJson(LOCAL_MARKETS_KEY, freshMarkets);
    return freshMarkets;
  }, [fsMarkets, normalizeFetchedMarketList]);

  const refreshStallsFromSupabase = useCallback(async (): Promise<Stall[]> => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return fsStalls.length > 0
        ? fsStalls.filter((s) => !FAKE_SEED_STALL_IDS.has(s.id))
        : readLocalJson<Stall[]>(LOCAL_STALLS_KEY, []).filter((s) => !FAKE_SEED_STALL_IDS.has(s.id));
    }
    const stallsRes = await fetchTableRows('stalls');
    if (stallsRes.error) {
      throw new Error(stallsRes.error);
    }
    if (stallsRes.missingTable) {
      return fsStalls;
    }
    const freshStalls = mergeFetchedStalls(stallsRes.rows);
    setFsStalls(freshStalls);
    writeLocalJson(LOCAL_STALLS_KEY, freshStalls);
    return freshStalls;
  }, [fsStalls, mergeFetchedStalls]);

  const refreshProductsFromSupabase = useCallback(async (): Promise<StallItem[]> => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return fsStallItems.length > 0
        ? fsStallItems.filter((si) => !FAKE_SEED_STALL_IDS.has(si.stallId))
        : readLocalJson<StallItem[]>(LOCAL_STALL_ITEMS_KEY, []).filter(
            (si) => !FAKE_SEED_STALL_IDS.has(si.stallId)
          );
    }
    const productsRes = await fetchTableRows('products');
    if (productsRes.error) {
      throw new Error(productsRes.error);
    }
    if (productsRes.missingTable) {
      return fsStallItems;
    }
    const cachedStalls = readLocalJson<Stall[]>(LOCAL_STALLS_KEY, []);
    const freshProducts = mergeFetchedProducts(
      productsRes.rows,
      fsStalls.length > 0 ? fsStalls : cachedStalls
    );
    setFsStallItems(freshProducts);
    writeLocalJson(LOCAL_STALL_ITEMS_KEY, freshProducts);
    return freshProducts;
  }, [fsStallItems, fsStalls, mergeFetchedProducts]);

  const flushPendingOfflineQueue = useCallback(async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    const queue = readLocalJson<Array<{ table: 'products' | 'stalls' | 'markets'; row: Record<string, unknown> }>>(
      'ego_ole_offline_sync_queue_v1',
      []
    );
    if (Array.isArray(queue) && queue.length > 0) {
      const remaining: typeof queue = [];
      for (const entry of queue) {
        try {
          await upsertResilient(entry.table, entry.row);
        } catch {
          remaining.push(entry);
        }
      }
      writeLocalJson('ego_ole_offline_sync_queue_v1', remaining);
    }

    // Also flush pending offline notification creates & read-receipt mutations
    const notifQueue = readLocalJson<
      Array<
        | { kind: 'create'; notification: AppNotification }
        | { kind: 'read'; ids: string[]; userKeys: string[] }
      >
    >('ego_ole_offline_notif_queue_v1', []);
    if (Array.isArray(notifQueue) && notifQueue.length > 0) {
      const remainingNotifOps: typeof notifQueue = [];
      for (const op of notifQueue) {
        try {
          if (op.kind === 'create' && op.notification?.id) {
            await upsertNotificationSafe(op.notification);
            await fetch('/api/notifications/create', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(op.notification),
            }).catch(() => {});
          } else if (op.kind === 'read' && Array.isArray(op.ids) && op.ids.length > 0) {
            await fetch('/api/notifications/read', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ ids: op.ids, userKeys: op.userKeys }),
            });
          }
        } catch {
          remainingNotifOps.push(op);
        }
      }
      writeLocalJson('ego_ole_offline_notif_queue_v1', remainingNotifOps);
    }
  }, []);

  // 2. Load Supabase Data & Auto-Seed When Empty + Realtime Subscriptions
  const refreshAllSupabaseTables = useCallback(async (allowSeed = false): Promise<void> => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return;
    }
    if (refreshAllInFlightRef.current) {
      return refreshAllInFlightRef.current;
    }

    const run = (async () => {
    await flushPendingOfflineQueue();

    const [
      marketsRes,
      vendorsRes,
      stallsRes,
      productsRes,
      deliveriesRes,
      ordersRes,
      advertsRes,
      adminsRes,
      appSettingsRes,
      siteSettingsRes,
      planPaymentsRes,
      vendorRequestsRes,
      vendorKycRes,
      transactionsRes,
    ] = await Promise.all([
      fetchTableRows('markets'),
      fetchTableRows('vendors'),
      fetchTableRows('stalls'),
      fetchTableRows('products'),
      fetchTableRows('deliveries'),
      fetchTableRows('orders'),
      fetchTableRows('adverts'),
      fetchTableRows('admins'),
      fetchTableRows('app_settings'),
      fetchTableRows('site_settings'),
      fetchTableRows('plan_payments'),
      fetchTableRows('vendor_requests'),
      fetchTableRows('vendor_kyc'),
      fetchTableRows('transactions'),
    ]);

    const parsedFromApp =
      !appSettingsRes.missingTable && appSettingsRes.rows.length > 0
        ? parsePaymentSettingsFromRows(appSettingsRes.rows)
        : null;
    const parsedFromSite =
      !siteSettingsRes.missingTable && siteSettingsRes.rows.length > 0
        ? parsePaymentSettingsFromRows(siteSettingsRes.rows)
        : null;

    const latestRemotePayment =
      parsedFromApp && parsedFromSite
        ? Number(parsedFromSite.version || 0) > Number(parsedFromApp.version || 0)
          ? parsedFromSite
          : parsedFromApp
        : parsedFromApp || parsedFromSite;

    if (latestRemotePayment && paymentSettingsSaveInFlightRef.current === 0) {
      setPaymentSettings((prev) => {
        const prevVer = Number(prev.version || 0);
        const remoteVer = Number(latestRemotePayment.version || 0);
        if ((prevVer === 0 && remoteVer === 0) || (remoteVer > 0 && remoteVer >= prevVer)) {
          paymentSettingsRef.current = latestRemotePayment;
          return latestRemotePayment;
        }
        return prev;
      });
    }

    // Sync Vendor Price Plans from Supabase app_settings / site_settings
    const remotePlansFromApp =
      !appSettingsRes.missingTable && appSettingsRes.rows.length > 0
        ? parseVendorPlansFromRows(appSettingsRes.rows)
        : null;
    const remotePlansFromSite =
      !siteSettingsRes.missingTable && siteSettingsRes.rows.length > 0
        ? parseVendorPlansFromRows(siteSettingsRes.rows)
        : null;
    const latestSupabasePlans =
      remotePlansFromApp && remotePlansFromSite
        ? remotePlansFromSite.version > remotePlansFromApp.version
          ? remotePlansFromSite
          : remotePlansFromApp
        : remotePlansFromApp || remotePlansFromSite;
    if (latestSupabasePlans && latestSupabasePlans.plans.length > 0) {
      const incomingVer = Number(latestSupabasePlans.version || 0);
      if (incomingVer > 0 && incomingVer >= vendorPlansVersionRef.current) {
        vendorPlansVersionRef.current = incomingVer;
        vendorPlanDefinitionsRef.current = latestSupabasePlans.plans;
        setVendorPlansVersion(incomingVer);
        setVendorPlanDefinitions(latestSupabasePlans.plans);
        writeLocalJson(LOCAL_VENDOR_PLANS_CONFIG_KEY, latestSupabasePlans.plans);
      }
    }

    // Sync Admin Product Moderation Settings from Supabase app_settings / site_settings
    const modFromApp =
      !appSettingsRes.missingTable && appSettingsRes.rows.length > 0
        ? parseProductModerationSettingsFromRows(appSettingsRes.rows)
        : null;
    const modFromSite =
      !siteSettingsRes.missingTable && siteSettingsRes.rows.length > 0
        ? parseProductModerationSettingsFromRows(siteSettingsRes.rows)
        : null;
    const latestModSettings =
      modFromApp && modFromSite
        ? Number(modFromSite.version || 0) > Number(modFromApp.version || 0)
          ? modFromSite
          : modFromApp
        : modFromApp || modFromSite;
    if (latestModSettings) {
      setProductModerationSettings((prev) => {
        if (Number(latestModSettings.version || 0) >= Number(prev.version || 0)) {
          productModerationSettingsRef.current = latestModSettings;
          writeLocalJson(LOCAL_PRODUCT_MOD_SETTINGS_KEY, latestModSettings);
          return latestModSettings;
        }
        return prev;
      });
    }

    if (!appSettingsRes.missingTable && appSettingsRes.rows.length > 0) {
      for (const row of appSettingsRes.rows) {
        const key = String(row.key || row.id || '').trim();
        if (key === 'removed_admins' && typeof row.value === 'string') {
          try {
            const parsed = JSON.parse(row.value);
            if (Array.isArray(parsed)) {
              setRemovedAdmins((prev) =>
                Array.from(
                  new Set([
                    ...prev.map((x) => x.toLowerCase()),
                    ...parsed.map((x) => String(x || '').trim().toLowerCase()).filter(Boolean),
                  ])
                )
              );
            }
          } catch {
            // ignore
          }
        }
        if (key === 'trash_registry' && typeof row.value === 'string') {
          try {
            const parsed = JSON.parse(row.value) as {
              stalls?: Record<string, string>;
              vendors?: Record<string, string>;
              products?: Record<string, string>;
            };
            if (parsed && typeof parsed === 'object') {
              setTrashRegistry((prev) => ({
                stalls: { ...prev.stalls, ...(parsed.stalls || {}) },
                vendors: { ...prev.vendors, ...(parsed.vendors || {}) },
                products: { ...prev.products, ...(parsed.products || {}) },
              }));
            }
          } catch {
            // ignore
          }
        }
        if (key === 'admin_archived_records_v1' && typeof row.value === 'string') {
          try {
            const parsed = JSON.parse(row.value) as Partial<AdminArchivedRegistry>;
            if (parsed && typeof parsed === 'object') {
              setAdminArchivedRegistry((prev) => {
                const merged: AdminArchivedRegistry = {
                  payments: { ...prev.payments, ...(parsed.payments || {}) },
                  safepay: { ...prev.safepay, ...(parsed.safepay || {}) },
                  kyc: { ...prev.kyc, ...(parsed.kyc || {}) },
                  security: { ...prev.security, ...(parsed.security || {}) },
                };
                writeLocalJson(LOCAL_ADMIN_ARCHIVED_KEY, merged);
                return merged;
              });
            }
          } catch {
            // ignore
          }
        }
        if (key === 'category_directory_records' && typeof row.value === 'string') {
          try {
            const parsed = JSON.parse(row.value) as CategoryRecord[];
            if (Array.isArray(parsed)) {
              setFsCategories((prev) => {
                const map = new Map<string, CategoryRecord>();
                for (const c of prev) map.set(c.id, c);
                for (const c of parsed) {
                  if (c?.id) map.set(c.id, c);
                }
                const next = Array.from(map.values());
                writeLocalJson(LOCAL_CATEGORIES_KEY, next);
                return next;
              });
            }
          } catch {
            // ignore
          }
        }
      }
    }

    if (!siteSettingsRes.missingTable && siteSettingsRes.rows.length > 0) {
      for (const row of siteSettingsRes.rows) {
        if (row.key === 'trending_hero' && typeof row.value === 'string') {
          try {
            const parsed = JSON.parse(row.value) as TrendingHeroConfig;
            if (parsed && typeof parsed === 'object') {
              setTrendingHero(parsed);
              writeLocalJson(LOCAL_TRENDING_HERO_KEY, parsed);
            }
          } catch {
            // ignore
          }
        }
        if (row.key === 'market_day_pictures' && typeof row.value === 'string') {
          try {
            const parsed = JSON.parse(row.value) as MarketDayPicturesConfig;
            if (parsed && typeof parsed === 'object') {
              setMarketDayPictures(parsed);
              writeLocalJson(LOCAL_MARKET_DAY_PICTURES_KEY, parsed);
            }
          } catch {
            // ignore
          }
        }
      }
    }

    // Extract admin auth secrets & synced invite records from Supabase admins rows
    const remoteSyncedInvites: AdminInvite[] = [];
    if (!adminsRes.missingTable && adminsRes.rows.length > 0) {
      const localAuth = readLocalJson<Record<string, StoredVendorAuth>>(LOCAL_VENDOR_AUTH_KEY, {});
      let authChanged = false;
      for (const row of adminsRes.rows) {
        const rowRole = String(row.role || '').toLowerCase().trim();
        if (rowRole === 'invite') {
          try {
            const rawMarket = typeof row.market === 'string' ? row.market.trim() : '';
            if (rawMarket.startsWith('{')) {
              const parsed = JSON.parse(rawMarket) as Partial<AdminInvite>;
              if (parsed.token && parsed.email) {
                remoteSyncedInvites.push({
                  id: String(parsed.id || parsed.token),
                  token: String(parsed.token),
                  email: String(parsed.email).trim().toLowerCase(),
                  name: String(parsed.name || row.full_name || 'Admin'),
                  inviteCode: resolveInviteCode({
                    inviteCode: parsed.inviteCode,
                    token: String(parsed.token),
                    email: String(parsed.email),
                  }),
                  invitedBy: String(parsed.invitedBy || SUPER_ADMIN_EMAIL),
                  status:
                    parsed.status === 'accepted' ||
                    parsed.status === 'revoked' ||
                    parsed.status === 'expired'
                      ? parsed.status
                      : 'pending',
                  expiresAtMs: Number(parsed.expiresAtMs || 0),
                  createdAtMs: Number(parsed.createdAtMs || Date.now()),
                  acceptedAtMs: parsed.acceptedAtMs ? Number(parsed.acceptedAtMs) : undefined,
                  revokedAtMs: parsed.revokedAtMs ? Number(parsed.revokedAtMs) : undefined,
                });
              }
            }
          } catch {
            // ignore malformed invite JSON
          }
          continue;
        }

        const vid = String(row.id || '');
        const salt = String(row.pinSalt ?? row.pin_salt ?? '');
        const hash = String(row.pinHash ?? row.pin_hash ?? '');
        const phone = normalizeVendorPhone(String(row.phone ?? row.phone_number ?? ''));
        const keyId = vid.startsWith('vnd_') ? vid : phone ? makeVendorDocId(phone) : vid;
        if (keyId && salt && hash && !localAuth[keyId]) {
          localAuth[keyId] = {
            pinSalt: salt,
            pinHash: hash,
            role: 'admin',
            brandName: String(row.fullName ?? row.full_name ?? row.name ?? ''),
            phone,
          };
          authChanged = true;
        }
      }
      if (authChanged) {
        writeLocalJson(LOCAL_VENDOR_AUTH_KEY, localAuth);
      }
    }

    if (remoteSyncedInvites.length > 0) {
      setAdminInvites((prev) => {
        const merged = new Map<string, AdminInvite>();
        for (const localInv of prev) {
          merged.set(localInv.token, {
            ...localInv,
            inviteCode: resolveInviteCode(localInv),
          });
        }
        for (const rem of remoteSyncedInvites) {
          const existing = merged.get(rem.token);
          const remoteNewer =
            !existing ||
            rem.status === 'accepted' ||
            rem.status === 'revoked' ||
            (rem.expiresAtMs || 0) >= (existing.expiresAtMs || 0);
          if (remoteNewer) {
            merged.set(rem.token, rem);
          }
        }
        return Array.from(merged.values()).sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
      });
    }

    // Extract vendor auth secrets if stored on Supabase vendors rows
    if (!vendorsRes.missingTable && vendorsRes.rows.length > 0) {
      const localAuth = readLocalJson<Record<string, StoredVendorAuth>>(LOCAL_VENDOR_AUTH_KEY, {});
      let authChanged = false;
      for (const row of vendorsRes.rows) {
        const vid = String(row.id || '');
        const salt = String(row.pinSalt ?? row.pin_salt ?? '');
        const hash = String(row.pinHash ?? row.pin_hash ?? '');
        const phone = normalizeVendorPhone(String(row.phone ?? row.phone_number ?? ''));
        const keyId = vid.startsWith('vnd_') ? vid : phone ? makeVendorDocId(phone) : vid;
        if (keyId && salt && hash && !localAuth[keyId]) {
          localAuth[keyId] = {
            pinSalt: salt,
            pinHash: hash,
            role: String(row.role || '').toLowerCase() === 'admin' ? 'admin' : 'vendor',
            brandName: String(row.brandName ?? row.brand_name ?? row.name ?? ''),
            phone,
          };
          authChanged = true;
        }
      }
      if (authChanged) {
        writeLocalJson(LOCAL_VENDOR_AUTH_KEY, localAuth);
      }
    }

    // Markets
    let resolvedMarkets: Market[] = [];
    if (!marketsRes.missingTable && !marketsRes.error && marketsRes.rows.length > 0) {
      resolvedMarkets = normalizeFetchedMarketList(marketsRes.rows);
      setFsMarkets(resolvedMarkets);
      writeLocalJson(LOCAL_MARKETS_KEY, resolvedMarkets);
    } else if (allowSeed && !marketsRes.missingTable && marketsRes.rows.length === 0) {
      try {
        await upsertResilient('markets', SEED_MARKETS.map(serializeMarketRow));
      } catch {
        // non-fatal if RLS prevents anon seeding
      }
      resolvedMarkets = SEED_MARKETS;
      setFsMarkets(SEED_MARKETS);
    }

    // Vendors & Admins from Supabase tables
    let resolvedVendors: VendorAccount[] = [];
    const remoteVendors = !vendorsRes.missingTable && !vendorsRes.error ? vendorsRes.rows.map(normalizeVendorRow) : [];
    const remoteAdmins: VendorAccount[] = !adminsRes.missingTable && !adminsRes.error
      ? adminsRes.rows
          .filter((row) => String(row.role || '').toLowerCase().trim() !== 'invite')
          .map((row) => ({
            id: String(row.id || makeVendorDocId(String(row.phone || ''))),
            brandName: String(row.fullName ?? row.full_name ?? row.name ?? 'Admin'),
            phone: normalizeVendorPhone(String(row.phone ?? '')),
            role: 'admin' as const,
            status: 'active' as const,
            ownerId: 'admin',
          }))
      : [];

    // Supabase is single source of truth for vendors (never revive stale localStorage vendors when DB fetch succeeded)
    const mergedMap = new Map<string, VendorAccount>();
    for (const v of [...remoteVendors, ...remoteAdmins]) {
      if (v.id) mergedMap.set(v.id, v);
    }
    if (mergedMap.size === 0 && (vendorsRes.error || vendorsRes.missingTable)) {
      const localSavedVendors = readLocalJson<VendorAccount[]>(LOCAL_VENDORS_KEY, []);
      for (const v of localSavedVendors) {
        if (v.id) mergedMap.set(v.id, v);
      }
    }

    // Clean up invalid names (email / phone-only / "Unnamed Vendor") + one-time Glory Nwugo (08138611838) & Mama Nkechi backfill + strip wrong 2087484005 bank
    const GLORY_BACKFILL_KEY = 'egoole_backfill_glory_08138611838_v1';
    const NKECHI_BANK_BACKFILL_KEY = 'egoole_backfill_bank_nkechi_v1';
    const gloryBackfillDone = (() => {
      try {
        return localStorage.getItem(GLORY_BACKFILL_KEY) === '1';
      } catch {
        return false;
      }
    })();
    const nkechiBackfillDone = (() => {
      try {
        return localStorage.getItem(NKECHI_BANK_BACKFILL_KEY) === '1';
      } catch {
        return false;
      }
    })();
    // Always scrub wrong SafePay account (2087484005) from local vendor payout bank cache
    try {
      const localBankMap = readLocalJson<Record<string, VendorPayoutBankDetails>>(LOCAL_VENDOR_PAYOUT_BANKS_KEY, {});
      let localBankChanged = false;
      for (const [k, entry] of Object.entries(localBankMap)) {
        if (!entry || isOwnerSafePayAccount(entry.accountNumber, paymentSettings.accountNumber)) {
          delete localBankMap[k];
          localBankChanged = true;
        }
      }
      if (localBankChanged) {
        writeLocalJson(LOCAL_VENDOR_PAYOUT_BANKS_KEY, localBankMap);
      }
    } catch {
      // ignore
    }

    const vendorsToMigrate: Array<{
      id: string;
      nextName?: string;
      nextBrand?: string;
      needsFix?: boolean;
      clearBank?: boolean;
    }> = [];
    const gloryVendorMatchedIds = new Set<string>();
    const nkechiVendorMatchedIds = new Set<string>();
    for (const v of mergedMap.values()) {
      if (v.role === 'admin') continue;
      const hasWrongBank = isOwnerSafePayAccount(v.accountNumber, paymentSettings.accountNumber);
      let nextV = v;
      const mig: {
        id: string;
        nextName?: string;
        nextBrand?: string;
        needsFix?: boolean;
        clearBank?: boolean;
      } = { id: v.id };
      let shouldMigrate = false;

      if (hasWrongBank) {
        nextV = { ...nextV, bankName: undefined, accountNumber: undefined, accountName: undefined };
        mig.clearBank = true;
        shouldMigrate = true;
      }

      if (isGlorySmoothiesPhone(v.phone)) {
        gloryVendorMatchedIds.add(v.id);
        const targetReal = 'Glory Nwugo';
        const targetBrand = "Glory's Fresh Smoothies";
        const needsGloryUpdate =
          !gloryBackfillDone ||
          isInvalidDisplayName(v.fullName, v.email) ||
          isInvalidDisplayName(v.brandName, v.email);
        if (needsGloryUpdate && (v.fullName !== targetReal || v.brandName !== targetBrand || v.needsNameFix)) {
          nextV = {
            ...nextV,
            fullName: targetReal,
            displayName: targetBrand,
            brandName: targetBrand,
            needsNameFix: false,
          };
          mig.nextName = targetReal;
          mig.nextBrand = targetBrand;
          mig.needsFix = false;
          shouldMigrate = true;
        }
      } else if (isMamaNkechiName(v.fullName) || isMamaNkechiName(v.brandName)) {
        nkechiVendorMatchedIds.add(v.id);
        const targetReal = 'Nkechi Okafor';
        const targetBrand = 'Mama Nkechi Grains & Oil';
        const needsNkechiUpdate =
          !nkechiBackfillDone ||
          isInvalidDisplayName(v.fullName, v.email) ||
          isInvalidDisplayName(v.brandName, v.email);
        if (needsNkechiUpdate && (v.fullName !== targetReal || v.brandName !== targetBrand || v.needsNameFix)) {
          nextV = {
            ...nextV,
            fullName: targetReal,
            displayName: targetBrand,
            brandName: targetBrand,
            needsNameFix: false,
          };
          mig.nextName = targetReal;
          mig.nextBrand = targetBrand;
          mig.needsFix = false;
          shouldMigrate = true;
        }
      } else {
        const badFull = isInvalidDisplayName(v.fullName, v.email);
        const badBrand = isInvalidDisplayName(v.brandName, v.email);
        if (badFull || badBrand) {
          const cleanFull = !badFull ? (v.fullName || '').trim() : '';
          const cleanBrand = !badBrand ? (v.brandName || '').trim() : '';
          const nextFull = cleanFull || cleanBrand || 'Market Vendor';
          const nextBrand = cleanBrand || cleanFull || 'Market Vendor';
          const stillNeedsFix = !cleanFull && !cleanBrand;
          nextV = {
            ...nextV,
            fullName: cleanFull || undefined,
            displayName: nextFull,
            brandName: nextBrand,
            needsNameFix: stillNeedsFix || undefined,
          };
          mig.nextName = nextFull;
          mig.nextBrand = nextBrand;
          mig.needsFix = stillNeedsFix;
          shouldMigrate = true;
        }
      }

      if (shouldMigrate) {
        mergedMap.set(v.id, nextV);
        vendorsToMigrate.push(mig);
      }
    }
    if (vendorsToMigrate.length > 0 && isAdmin) {
      for (const mig of vendorsToMigrate) {
        const patch: Record<string, unknown> = {};
        if (mig.nextName !== undefined) {
          patch.fullName = mig.nextName;
          patch.full_name = mig.nextName;
          patch.displayName = mig.nextName;
          patch.display_name = mig.nextName;
        }
        if (mig.nextBrand !== undefined) {
          patch.brandName = mig.nextBrand;
          patch.brand_name = mig.nextBrand;
          patch.name = mig.nextBrand;
        }
        if (mig.needsFix !== undefined) {
          patch.needsNameFix = mig.needsFix;
          patch.needs_name_fix = mig.needsFix;
        }
        if (mig.clearBank) {
          patch.bankName = '';
          patch.bank_name = '';
          patch.accountNumber = '';
          patch.account_number = '';
          patch.accountName = '';
          patch.account_name = '';
        }
        if (Object.keys(patch).length > 0) {
          void updateResilient('vendors', mig.id, patch).catch(() => {});
        }
      }
    }

    resolvedVendors = Array.from(mergedMap.values());
    setVendors(resolvedVendors);
    writeLocalJson(LOCAL_VENDORS_KEY, resolvedVendors);

    // Stalls (Auto-seed 1 stall per vendor if empty on initial boot; preserve cached stalls if remote empty)
    let resolvedStalls: Stall[] = readLocalJson<Stall[]>(LOCAL_STALLS_KEY, []);
    if (!stallsRes.missingTable && !stallsRes.error) {
      if (stallsRes.rows.length > 0) {
        resolvedStalls = mergeFetchedStalls(stallsRes.rows);
        // Backfill Glory Nwugo, Mama Nkechi, and strip wrong 2087484005 bank from any stall
        let stallsChanged = false;
        resolvedStalls = resolvedStalls.map((s) => {
          let nextS = s;
          const patch: Record<string, unknown> = {};

          if (isOwnerSafePayAccount(s.accountNumber, paymentSettings.accountNumber)) {
            nextS = { ...nextS, bankName: undefined, accountNumber: undefined, accountName: undefined };
            patch.bankName = '';
            patch.bank_name = '';
            patch.accountNumber = '';
            patch.account_number = '';
            patch.accountName = '';
            patch.account_name = '';
            stallsChanged = true;
          }

          const isGloryStall =
            isGlorySmoothiesPhone(s.phone) ||
            (s.vendorId ? gloryVendorMatchedIds.has(s.vendorId) : false) ||
            gloryVendorMatchedIds.has(s.ownerId);
          const isNkechiStall =
            isMamaNkechiName(s.vendorName) ||
            isMamaNkechiName(s.stallName) ||
            isMamaNkechiName(s.brandName) ||
            (s.vendorId ? nkechiVendorMatchedIds.has(s.vendorId) : false) ||
            nkechiVendorMatchedIds.has(s.ownerId);

          if (
            isGloryStall &&
            (!gloryBackfillDone ||
              isInvalidDisplayName(s.vendorName) ||
              isInvalidDisplayName(s.stallName)) &&
            (s.vendorName !== 'Glory Nwugo' || s.stallName !== "Glory's Fresh Smoothies")
          ) {
            nextS = {
              ...nextS,
              vendorName: 'Glory Nwugo',
              stallName: "Glory's Fresh Smoothies",
              brandName: "Glory's Fresh Smoothies",
            };
            patch.owner_name = 'Glory Nwugo';
            patch.vendorName = 'Glory Nwugo';
            patch.vendor_name = 'Glory Nwugo';
            patch.stall_name = "Glory's Fresh Smoothies";
            patch.stallName = "Glory's Fresh Smoothies";
            patch.name = "Glory's Fresh Smoothies";
            stallsChanged = true;
          } else if (
            isNkechiStall &&
            (!nkechiBackfillDone ||
              isInvalidDisplayName(s.vendorName) ||
              isInvalidDisplayName(s.stallName)) &&
            (s.vendorName !== 'Nkechi Okafor' || s.stallName !== 'Mama Nkechi Grains & Oil')
          ) {
            nextS = {
              ...nextS,
              vendorName: 'Nkechi Okafor',
              stallName: 'Mama Nkechi Grains & Oil',
              brandName: 'Mama Nkechi Grains & Oil',
            };
            patch.owner_name = 'Nkechi Okafor';
            patch.vendorName = 'Nkechi Okafor';
            patch.vendor_name = 'Nkechi Okafor';
            patch.stall_name = 'Mama Nkechi Grains & Oil';
            patch.stallName = 'Mama Nkechi Grains & Oil';
            patch.name = 'Mama Nkechi Grains & Oil';
            stallsChanged = true;
          }

          if (Object.keys(patch).length > 0 && isAdmin) {
            void updateResilient('stalls', s.id, patch).catch(() => {});
          }
          return nextS;
        });
        if (stallsChanged || !gloryBackfillDone) {
          try {
            localStorage.setItem(GLORY_BACKFILL_KEY, '1');
          } catch {
            // ignore
          }
        }
        if (stallsChanged || !nkechiBackfillDone) {
          try {
            localStorage.setItem(NKECHI_BANK_BACKFILL_KEY, '1');
          } catch {
            // ignore
          }
        }
        // Deduplicate duplicate Glory stalls by phone into ONE canonical stall
        const gloryStallCandidates = resolvedStalls.filter(
          (s) =>
            s.id === 'stall_glory_smoothies_awka' ||
            isGlorySmoothiesPhone(s.phone) ||
            /glory'?s?\s+fresh\s+smoothies/i.test(s.stallName || '')
        );
        if (gloryStallCandidates.length > 1) {
          const canonicalGlory =
            gloryStallCandidates.find((s) => s.id === 'stall_glory_smoothies_awka') ||
            gloryStallCandidates[0];
          const dupGloryIds = new Set(
            gloryStallCandidates.map((s) => s.id).filter((id) => id !== canonicalGlory.id)
          );
          if (isAdmin) {
            // Re-point any remote products referencing duplicate Glory stall IDs to canonicalGlory.id
            if (!productsRes.missingTable && !productsRes.error && productsRes.rows.length > 0) {
              for (const rawProd of productsRes.rows) {
                const pNorm = normalizeProductRow(rawProd);
                if (dupGloryIds.has(pNorm.stallId)) {
                  void updateResilient('products', pNorm.id, {
                    stall_id: canonicalGlory.id,
                    stallId: canonicalGlory.id,
                  }).catch(() => {});
                }
              }
            }
            for (const dupId of dupGloryIds) {
              void deleteResilient('stalls', dupId).catch(() => {});
            }
          }
          resolvedStalls = resolvedStalls.filter((s) => !dupGloryIds.has(s.id));
        }

        // Deduplicate any other duplicate stalls with the exact same normalized phone number (keep canonical with richest info/earliest)
        const phoneToCanonicalStall = new Map<string, Stall>();
        const duplicateStallIdsByPhone = new Set<string>();
        for (const s of resolvedStalls) {
          const normPhone = normalizeVendorPhone(s.phone || '');
          if (!normPhone || normPhone.length < 10) continue;
          const prevStall = phoneToCanonicalStall.get(normPhone);
          if (!prevStall) {
            phoneToCanonicalStall.set(normPhone, s);
          } else {
            const keepCurrent =
              (s.id === 'stall_glory_smoothies_awka') ||
              (!prevStall.image && Boolean(s.image));
            if (keepCurrent) {
              duplicateStallIdsByPhone.add(prevStall.id);
              phoneToCanonicalStall.set(normPhone, s);
            } else {
              duplicateStallIdsByPhone.add(s.id);
            }
          }
        }
        if (duplicateStallIdsByPhone.size > 0) {
          resolvedStalls = resolvedStalls.filter((s) => !duplicateStallIdsByPhone.has(s.id));
        }

        setFsStalls(resolvedStalls);
        writeLocalJson(LOCAL_STALLS_KEY, resolvedStalls);
      } else {
        resolvedStalls = [];
        setFsStalls([]);
        writeLocalJson(LOCAL_STALLS_KEY, []);
      }
    }

    // Products (Auto-seed 12 staple products if empty on initial boot; preserve cached products if remote empty)
    if (!productsRes.missingTable && !productsRes.error) {
      if (productsRes.rows.length > 0) {
        // Delete any existing duplicate Glory Parfait rows directly in Supabase products table (keep 1 canonical Parfait ₦5,000/cup Food/Drinks)
        let gloryParfaitDedupeDone = false;
        try {
          gloryParfaitDedupeDone = localStorage.getItem(GLORY_PARFAIT_DEDUPE_KEY) === '1';
        } catch {
          gloryParfaitDedupeDone = false;
        }
        const normalizedRemote = productsRes.rows.map(normalizeProductRow);
        const gloryParfaitRemote = normalizedRemote.filter((it) => isGloryParfaitCandidate(it));
        if (!gloryParfaitDedupeDone || gloryParfaitRemote.length > 1) {
          if (gloryParfaitRemote.length > 0) {
            const { cleaned, droppedDuplicateIds } = collapseDuplicateProductAliases(gloryParfaitRemote);
            for (const dupId of droppedDuplicateIds) {
              try {
                await deleteResilient('products', dupId);
              } catch {
                // ignore if policy prevents anonymous delete
              }
            }
            if (cleaned.length > 0) {
              const canonicalGloryParfait = cleaned[0];
              saveProductMetaEntry([canonicalGloryParfait.id, 'si_glory_parfait_awka'], {
                category: 'Food/Drinks',
                unit: 'cup',
                itemName: 'Parfait',
                stallId: canonicalGloryParfait.stallId,
                price: 5000,
                updatedAtMs: canonicalGloryParfait.updatedAtMs || Date.now(),
              });
              try {
                await upsertResilient('products', serializeProductRow(canonicalGloryParfait));
              } catch {
                // ignore if policy prevents anonymous update
              }
            }
          }
          try {
            localStorage.setItem(GLORY_PARFAIT_DEDUPE_KEY, '1');
          } catch {
            // ignore
          }
        }

        const loadedProducts = mergeFetchedProducts(productsRes.rows, resolvedStalls);
        setFsStallItems(loadedProducts);
        writeLocalJson(LOCAL_STALL_ITEMS_KEY, loadedProducts);
      } else {
        setFsStallItems([]);
        writeLocalJson(LOCAL_STALL_ITEMS_KEY, []);
      }
    }

    // Deliveries / Orders
    const combinedOrderRows = [
      ...(!deliveriesRes.missingTable ? deliveriesRes.rows : []),
      ...(!ordersRes.missingTable ? ordersRes.rows : []),
    ];
    if (combinedOrderRows.length > 0) {
      const orderMap = new Map<string, Order>();
      for (const r of combinedOrderRows) {
        const normalized = normalizeDeliveryRow(r);
        orderMap.set(normalized.id, normalized);
      }
      const nextOrders = Array.from(orderMap.values());
      setFsOrders(nextOrders);
      writeLocalJson(LOCAL_FS_ORDERS_KEY, nextOrders);
    }

    // Adverts (Supabase `adverts` table is sole source of truth — never localStorage)
    {
      const supabaseAdvertsOk = !advertsRes.missingTable && !advertsRes.error;
      if (supabaseAdvertsOk) {
        const hasCorruptTestRow = advertsRes.rows.some(
          (row) => String(row.id || '').trim().toLowerCase() === CORRUPT_EMPTY_ADVERT_ID
        );
        if (hasCorruptTestRow) {
          void deleteResilient('adverts', CORRUPT_EMPTY_ADVERT_ID).catch(() => {});
        }
        const supabaseAdverts = advertsRes.rows
          .filter(isValidAdvertRow)
          .map(normalizeAdvertRow);
        setFsAdverts(supabaseAdverts);
      }
    }

    // Step 1: Financial records, KYC & Notifications (Supabase is sole source of truth)
    {
      const missingFinancialTables: string[] = [];
      const financialErrors: string[] = [];

      if (planPaymentsRes.missingTable) missingFinancialTables.push('plan_payments');
      else if (planPaymentsRes.error) financialErrors.push(`plan_payments: ${planPaymentsRes.error}`);
      else {
        const remotePayments = planPaymentsRes.rows
          .map(normalizePlanPaymentRow)
          .filter((p) => Boolean(p.id))
          .sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0));
        setPlanPayments(remotePayments);

        // One-time safe migration from legacy localStorage without overwriting remote rows
        if (!financialMigrationDoneRef.current.plan_payments) {
          financialMigrationDoneRef.current.plan_payments = true;
          const legacyPayments = readLocalJson<PlanPayment[]>(LOCAL_PLAN_PAYMENTS_KEY, []);
          if (Array.isArray(legacyPayments) && legacyPayments.length > 0) {
            const remoteIds = new Set(remotePayments.map((p) => p.id));
            const migrated: PlanPayment[] = [];
            for (const lp of legacyPayments) {
              if (!lp?.id || remoteIds.has(lp.id)) continue;
              try {
                await upsertFinancialRecordStrict('plan_payments', serializePlanPaymentRow(lp));
                migrated.push(lp);
              } catch (migErr) {
                console.warn('Legacy plan_payments migration skipped row:', lp.id, migErr);
              }
            }
            if (migrated.length > 0) {
              setPlanPayments([...migrated, ...remotePayments]);
            }
          }
        }
      }

      if (vendorRequestsRes.missingTable) missingFinancialTables.push('vendor_requests');
      else if (vendorRequestsRes.error) financialErrors.push(`vendor_requests: ${vendorRequestsRes.error}`);
      else {
        const remoteReqs = vendorRequestsRes.rows
          .map(normalizeVendorRequestRow)
          .filter((r) => Boolean(r.id));
        setVendorRequests(remoteReqs);

        if (!financialMigrationDoneRef.current.vendor_requests) {
          financialMigrationDoneRef.current.vendor_requests = true;
          const legacyReqs = readLocalJson<VendorOnboardingRequest[]>(LOCAL_VENDOR_REQS_KEY, []);
          if (Array.isArray(legacyReqs) && legacyReqs.length > 0) {
            const remoteIds = new Set(remoteReqs.map((r) => r.id));
            const migrated: VendorOnboardingRequest[] = [];
            for (const lr of legacyReqs) {
              if (!lr?.id || remoteIds.has(lr.id)) continue;
              try {
                await upsertFinancialRecordStrict('vendor_requests', serializeVendorRequestRow(lr));
                migrated.push(lr);
              } catch (migErr) {
                console.warn('Legacy vendor_requests migration skipped row:', lr.id, migErr);
              }
            }
            if (migrated.length > 0) {
              setVendorRequests([...migrated, ...remoteReqs]);
            }
          }
        }
      }

      if (vendorKycRes.missingTable) missingFinancialTables.push('vendor_kyc');
      else if (vendorKycRes.error) financialErrors.push(`vendor_kyc: ${vendorKycRes.error}`);
      else {
        const kycMap: Record<string, VendorKycSubmission> = {};
        for (const row of vendorKycRes.rows) {
          const parsed = normalizeVendorKycRow(row);
          if (parsed.vendorId) kycMap[parsed.vendorId] = parsed;
        }
        setVendorKycRecords(kycMap);

        if (!financialMigrationDoneRef.current.vendor_kyc) {
          financialMigrationDoneRef.current.vendor_kyc = true;
          const legacyKyc = readLocalJson<Record<string, VendorKycSubmission>>(LOCAL_VENDOR_KYC_KEY, {});
          if (legacyKyc && typeof legacyKyc === 'object') {
            const migratedEntries: Record<string, VendorKycSubmission> = {};
            for (const [vid, rec] of Object.entries(legacyKyc)) {
              if (!vid || !rec || kycMap[vid]) continue;
              try {
                await upsertFinancialRecordStrict(
                  'vendor_kyc',
                  serializeVendorKycRow({ ...rec, vendorId: rec.vendorId || vid }),
                  'vendor_id'
                );
                migratedEntries[vid] = rec;
              } catch (migErr) {
                console.warn('Legacy vendor_kyc migration skipped row:', vid, migErr);
              }
            }
            if (Object.keys(migratedEntries).length > 0) {
              setVendorKycRecords({ ...kycMap, ...migratedEntries });
            }
          }
        }
      }

      if (transactionsRes.missingTable) missingFinancialTables.push('transactions');
      else if (transactionsRes.error) financialErrors.push(`transactions: ${transactionsRes.error}`);
      else {
        const remoteTx = transactionsRes.rows
          .map(normalizeTransactionRow)
          .filter((t) => Boolean(t.id))
          .sort((a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0));
        setTransactions(remoteTx);
      }

      if (missingFinancialTables.length > 0) {
        setFinancialSyncError(
          `Supabase table(s) missing: ${missingFinancialTables.join(', ')}. Run migrations/financial_records_supabase.sql in Supabase SQL Editor.`
        );
      } else if (financialErrors.length > 0) {
        setFinancialSyncError(
          `Supabase sync failed for financial records: ${financialErrors.join(' | ')}`
        );
      } else {
        setFinancialSyncError(null);
      }
    }

    const syncedNow = Date.now();
    lastFullSyncMsRef.current = syncedNow;
    setLastSyncedAtMs(syncedNow);
    writeLocalJson(LOCAL_LAST_SYNC_KEY, syncedNow);

    // Also update active currentVendor ONLY when a field actually changed (avoids repeated effect churn)
    setCurrentVendor((prev) => {
      if (!prev || resolvedVendors.length === 0) return prev;
      const matched = resolvedVendors.find(
        (v) => v.id === prev.id || (prev.phone && normalizeVendorPhone(v.phone) === normalizeVendorPhone(prev.phone))
      );
      if (!matched) return prev;
      if (JSON.stringify(prev) === JSON.stringify(matched)) return prev;
      return matched;
    });
    })();

    refreshAllInFlightRef.current = run;
    try {
      await run;
    } finally {
      if (refreshAllInFlightRef.current === run) {
        refreshAllInFlightRef.current = null;
      }
    }
  }, [flushPendingOfflineQueue, normalizeFetchedMarketList, mergeFetchedStalls, mergeFetchedProducts, isAdmin]);

  const refreshLiveData = useCallback(async () => {
    await refreshAllSupabaseTables(false);
  }, [refreshAllSupabaseTables]);

  // Lightweight live notification & read-receipt sync (single fetch per cycle, limit 30)
  const refreshNotificationsLive = useCallback(async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    if (refreshNotifsInFlightRef.current) {
      return refreshNotifsInFlightRef.current;
    }

    const run = (async () => {
      await flushPendingOfflineQueue();

      const primaryReadKey = isAdmin || isAppOwner
        ? 'role:admin'
        : currentVendor?.id
          ? `vendor:${currentVendor.id}`
          : currentBuyer?.phone
            ? `phone:${normalizePhone(currentBuyer.phone)}`
            : activeActorId
              ? `actor:${activeActorId}`
              : '';

      const serverListRes = await fetch(
        `/api/notifications/list?limit=30${primaryReadKey ? `&userKey=${encodeURIComponent(primaryReadKey)}` : ''}`,
        { cache: 'no-store' }
      )
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null);

      const mergedRows: AppNotification[] = [];
      const readIdsFromRemote = new Set<string>();

      if (
        serverListRes &&
        Array.isArray((serverListRes as { notifications?: unknown[] }).notifications)
      ) {
        mergedRows.push(
          ...((serverListRes as { notifications: Record<string, unknown>[] }).notifications)
            .map(normalizeNotificationRow)
            .filter((n) => Boolean(n.id))
        );
        if (Array.isArray((serverListRes as { readIds?: unknown[] }).readIds)) {
          for (const rid of (serverListRes as { readIds: unknown[] }).readIds) {
            if (typeof rid === 'string' && rid.trim()) {
              readIdsFromRemote.add(rid.trim());
            }
          }
        }
      } else {
        // Fallback ONLY if API route is unavailable (direct single query, limit 30)
        const supaNotifsRes = await fetchTableRows('notifications', { limit: 30 });
        if (!supaNotifsRes.missingTable && !supaNotifsRes.error) {
          mergedRows.push(
            ...supaNotifsRes.rows.map(normalizeNotificationRow).filter((n) => Boolean(n.id))
          );
        }
      }

      if (mergedRows.length > 0) {
        const filteredMerged = mergedRows.filter((n) => !deletedNotifIdsRef.current.has(n.id));
        setLocalNotifications((prev) =>
          dedupeNotifications([
            ...filteredMerged,
            ...prev.filter(
              (p) => !deletedNotifIdsRef.current.has(p.id) && p.createdAtMs > Date.now() - 10000
            ),
          ]).slice(0, 150)
        );
      }

      if (readIdsFromRemote.size > 0) {
        setServerReadNotifIds((prev) =>
          Array.from(new Set([...prev, ...Array.from(readIdsFromRemote)])).slice(-300)
        );
      }
    })();

    refreshNotifsInFlightRef.current = run;
    try {
      await run;
    } finally {
      if (refreshNotifsInFlightRef.current === run) {
        refreshNotifsInFlightRef.current = null;
      }
    }
  }, [flushPendingOfflineQueue, isAdmin, isAppOwner, currentVendor?.id, currentVendor?.phone, currentBuyer?.phone, activeActorId]);

  const refreshAppInstallsRef = useRef<(() => Promise<void>) | null>(null);
  const refreshNotificationsLiveRef = useRef(refreshNotificationsLive);
  useEffect(() => {
    refreshNotificationsLiveRef.current = refreshNotificationsLive;
  }, [refreshNotificationsLive]);

  const fsStallsRef = useRef<Stall[]>(fsStalls);
  useEffect(() => {
    fsStallsRef.current = fsStalls;
  }, [fsStalls]);

  const refreshSingleTable = useCallback(
    async (table: SupabaseTableName) => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      try {
        switch (table) {
          case 'markets': {
            const res = await fetchTableRows('markets');
            if (!res.missingTable && !res.error && res.rows.length > 0) {
              const next = normalizeFetchedMarketList(res.rows);
              setFsMarkets(next);
              writeLocalJson(LOCAL_MARKETS_KEY, next);
            }
            break;
          }
          case 'stalls': {
            const res = await fetchTableRows('stalls');
            if (!res.missingTable && !res.error) {
              const next = res.rows.length > 0 ? mergeFetchedStalls(res.rows) : [];
              setFsStalls(next);
              writeLocalJson(LOCAL_STALLS_KEY, next);
            }
            break;
          }
          case 'products': {
            const res = await fetchTableRows('products');
            if (!res.missingTable && !res.error) {
              const cachedStalls =
                fsStallsRef.current.length > 0
                  ? fsStallsRef.current
                  : readLocalJson<Stall[]>(LOCAL_STALLS_KEY, []);
              const next =
                res.rows.length > 0 ? mergeFetchedProducts(res.rows, cachedStalls) : [];
              setFsStallItems(next);
              writeLocalJson(LOCAL_STALL_ITEMS_KEY, next);
            }
            break;
          }
          case 'adverts': {
            const res = await fetchTableRows('adverts');
            if (!res.missingTable && !res.error) {
              setFsAdverts(res.rows.filter(isValidAdvertRow).map(normalizeAdvertRow));
            }
            break;
          }
          case 'deliveries':
          case 'orders': {
            const res = await fetchTableRows(table);
            if (!res.missingTable && !res.error && res.rows.length > 0) {
              const incoming = res.rows.map(normalizeDeliveryRow);
              setFsOrders((prev) => {
                const map = new Map<string, Order>();
                for (const o of prev) map.set(o.id, o);
                for (const o of incoming) map.set(o.id, o);
                const next = Array.from(map.values());
                writeLocalJson(LOCAL_FS_ORDERS_KEY, next);
                return next;
              });
            }
            break;
          }
          case 'plan_payments': {
            const res = await fetchTableRows('plan_payments');
            if (!res.missingTable && !res.error) {
              setPlanPayments(
                res.rows
                  .map(normalizePlanPaymentRow)
                  .filter((p) => Boolean(p.id))
                  .sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0))
              );
            }
            break;
          }
          case 'vendor_requests': {
            const res = await fetchTableRows('vendor_requests');
            if (!res.missingTable && !res.error) {
              setVendorRequests(
                res.rows.map(normalizeVendorRequestRow).filter((r) => Boolean(r.id))
              );
            }
            break;
          }
          case 'vendor_kyc': {
            const res = await fetchTableRows('vendor_kyc');
            if (!res.missingTable && !res.error) {
              const kycMap: Record<string, VendorKycSubmission> = {};
              for (const row of res.rows) {
                const parsed = normalizeVendorKycRow(row);
                if (parsed.vendorId) kycMap[parsed.vendorId] = parsed;
              }
              setVendorKycRecords(kycMap);
            }
            break;
          }
          case 'transactions': {
            const res = await fetchTableRows('transactions');
            if (!res.missingTable && !res.error) {
              setTransactions(
                res.rows
                  .map(normalizeTransactionRow)
                  .filter((t) => Boolean(t.id))
                  .sort((a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0))
              );
            }
            break;
          }
          case 'app_settings': {
            const res = await fetchTableRows('app_settings');
            if (!res.missingTable && !res.error && res.rows.length > 0) {
              const remotePayment = parsePaymentSettingsFromRows(res.rows);
              if (remotePayment && paymentSettingsSaveInFlightRef.current === 0) {
                setPaymentSettings((prev) => {
                  const prevVer = Number(prev.version || 0);
                  const remoteVer = Number(remotePayment.version || 0);
                  if ((prevVer === 0 && remoteVer === 0) || (remoteVer > 0 && remoteVer >= prevVer)) {
                    paymentSettingsRef.current = remotePayment;
                    return remotePayment;
                  }
                  return prev;
                });
              }
              const remotePlans = parseVendorPlansFromRows(res.rows);
              if (remotePlans) {
                setVendorPlansVersion((prev) => (remotePlans.version >= prev ? remotePlans.version : prev));
              }
              const remoteMod = parseProductModerationSettingsFromRows(res.rows);
              if (remoteMod) {
                setProductModerationSettings((prev) => {
                  if (Number(remoteMod.version || 0) >= Number(prev.version || 0)) {
                    productModerationSettingsRef.current = remoteMod;
                    writeLocalJson(LOCAL_PRODUCT_MOD_SETTINGS_KEY, remoteMod);
                    return remoteMod;
                  }
                  return prev;
                });
              }
            }
            break;
          }
          case 'site_settings': {
            const res = await fetchTableRows('site_settings');
            if (!res.missingTable && !res.error && res.rows.length > 0) {
              for (const row of res.rows) {
                if (row.key === 'trending_hero' && typeof row.value === 'string') {
                  try {
                    const parsed = JSON.parse(row.value) as TrendingHeroConfig;
                    if (parsed && typeof parsed === 'object') {
                      setTrendingHero(parsed);
                      writeLocalJson(LOCAL_TRENDING_HERO_KEY, parsed);
                    }
                  } catch {
                    // ignore
                  }
                }
              }
            }
            break;
          }
          case 'vendors': {
            const res = await fetchTableRows('vendors');
            if (!res.missingTable && !res.error && res.rows.length > 0) {
              const remoteVendors = res.rows.map(normalizeVendorRow);
              setVendors((prev) => {
                const map = new Map<string, VendorAccount>();
                for (const v of prev) map.set(v.id, v);
                for (const v of remoteVendors) map.set(v.id, { ...(map.get(v.id) || {}), ...v });
                const next = Array.from(map.values());
                writeLocalJson(LOCAL_VENDORS_KEY, next);
                return next;
              });
            }
            break;
          }
          case 'admins': {
            const res = await fetchTableRows('admins');
            if (!res.missingTable && !res.error && res.rows.length > 0) {
              const remoteAdmins: VendorAccount[] = res.rows
                .filter((row) => String(row.role || '').toLowerCase().trim() !== 'invite')
                .map((row) => ({
                  id: String(row.id || makeVendorDocId(String(row.phone || ''))),
                  brandName: String(row.fullName ?? row.full_name ?? row.name ?? 'Admin'),
                  phone: normalizeVendorPhone(String(row.phone ?? '')),
                  role: 'admin' as const,
                  status: 'active' as const,
                  ownerId: 'admin',
                }));
              setVendors((prev) => {
                const map = new Map<string, VendorAccount>();
                for (const v of prev) map.set(v.id, v);
                for (const a of remoteAdmins) map.set(a.id, { ...(map.get(a.id) || {}), ...a });
                return Array.from(map.values());
              });
            }
            break;
          }
          default:
            break;
        }
      } catch (err) {
        console.warn(`[Realtime refreshSingleTable] ${table} failed:`, err);
      }
    },
    [normalizeFetchedMarketList, mergeFetchedStalls, mergeFetchedProducts]
  );

  const refreshSingleTableRef = useRef(refreshSingleTable);
  useEffect(() => {
    refreshSingleTableRef.current = refreshSingleTable;
  }, [refreshSingleTable]);

  useEffect(() => {
    if (!authReady) return;
    const shouldSeed = !seedAttemptedRef.current;
    seedAttemptedRef.current = true;
    void refreshAllSupabaseTables(shouldSeed);
    void refreshNotificationsLiveRef.current();

    const perTableTimers = new Map<string, number>();
    const scheduleTableRefresh = (table: SupabaseTableName) => {
      const existingTimer = perTableTimers.get(table);
      if (existingTimer !== undefined) {
        window.clearTimeout(existingTimer);
      }
      const timerId = window.setTimeout(() => {
        perTableTimers.delete(table);
        void refreshSingleTableRef.current(table);
      }, 1000);
      perTableTimers.set(table, timerId);
    };

    let notifDebounceTimer: number | undefined;
    const scheduleNotifRefresh = () => {
      if (notifDebounceTimer !== undefined) {
        window.clearTimeout(notifDebounceTimer);
      }
      notifDebounceTimer = window.setTimeout(() => {
        notifDebounceTimer = undefined;
        void refreshNotificationsLiveRef.current();
      }, 1000);
    };

    const channel = supabase
      .channel('ego-ole-live-sync')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'markets' }, () => scheduleTableRefresh('markets'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'vendors' }, () => scheduleTableRefresh('vendors'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'stalls' }, () => scheduleTableRefresh('stalls'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'products' }, () => scheduleTableRefresh('products'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'deliveries' }, () => scheduleTableRefresh('deliveries'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => scheduleTableRefresh('orders'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'adverts' }, () => scheduleTableRefresh('adverts'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'admins' }, () => scheduleTableRefresh('admins'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'app_settings' }, () => scheduleTableRefresh('app_settings'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'site_settings' }, () => scheduleTableRefresh('site_settings'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'plan_payments' }, () => scheduleTableRefresh('plan_payments'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'vendor_requests' }, () => scheduleTableRefresh('vendor_requests'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'vendor_kyc' }, () => scheduleTableRefresh('vendor_kyc'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications' }, (payload) => {
        if (payload?.new && typeof payload.new === 'object') {
          const incoming = normalizeNotificationRow(payload.new as Record<string, unknown>);
          if (incoming.id) {
            setLocalNotifications((prev) =>
              dedupeNotifications([incoming, ...prev]).slice(0, 150)
            );
          }
        }
        scheduleNotifRefresh();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notification_reads' }, () => {
        scheduleNotifRefresh();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'transactions' }, () => scheduleTableRefresh('transactions'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'payouts' }, () => {
        // payouts updated — no full-catalog refetch needed
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'app_installs' }, () => {
        void refreshAppInstallsRef.current?.();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'analytics_events' }, () => {
        void refreshAppInstallsRef.current?.();
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          realtimeSubscribedRef.current = true;
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          realtimeSubscribedRef.current = false;
        }
      });

    const STALE_MS = 5 * 60 * 1000; // 5 minutes
    const handleVisibilityRefresh = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        const isStale = Date.now() - lastFullSyncMsRef.current > STALE_MS;
        if (isStale) {
          void refreshAllSupabaseTables(false);
          void refreshNotificationsLiveRef.current();
        }
      }
    };
    const handleOnlineRefresh = () => {
      const isStale = Date.now() - lastFullSyncMsRef.current > STALE_MS;
      if (isStale) {
        void refreshAllSupabaseTables(false);
      }
      void refreshNotificationsLiveRef.current();
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityRefresh);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('online', handleOnlineRefresh);
    }

    // Fallback notification poll every 120s ONLY when Realtime is disconnected
    const notifPollIntervalId = window.setInterval(() => {
      if (
        !realtimeSubscribedRef.current &&
        (typeof navigator === 'undefined' || navigator.onLine) &&
        (typeof document === 'undefined' || document.visibilityState === 'visible')
      ) {
        void refreshNotificationsLiveRef.current();
      }
    }, 120000);

    return () => {
      realtimeSubscribedRef.current = false;
      perTableTimers.forEach((tid) => window.clearTimeout(tid));
      perTableTimers.clear();
      if (notifDebounceTimer !== undefined) {
        window.clearTimeout(notifDebounceTimer);
      }
      window.clearInterval(notifPollIntervalId);
      void supabase.removeChannel(channel);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityRefresh);
      }
      if (typeof window !== 'undefined') {
        window.removeEventListener('online', handleOnlineRefresh);
      }
    };
  }, [authReady, refreshAllSupabaseTables]);

  // Periodic vendor expiry check tick
  useEffect(() => {
    const id = window.setInterval(() => setExpiryCheckTick((t) => t + 1), 60000);
    return () => window.clearInterval(id);
  }, []);

  // Combined Markets, Stalls, StallItems, Items, Prices
  const markets = useMemo<Market[]>(() => {
    const map = new Map<string, Market>();
    for (const m of SEED_MARKETS) map.set(m.id, m);
    for (const m of fsMarkets) {
      if (m.status !== 'pending' && m.status !== 'archived') {
        map.set(m.id, reconcileSeedMarketGeography(m));
      } else if (m.status === 'archived') {
        map.delete(m.id);
      }
    }
    return Array.from(map.values()).filter((m) => m.status === 'active');
  }, [fsMarkets]);

  const pendingMarkets = useMemo<Market[]>(
    () => fsMarkets.filter((m) => m.status === 'pending'),
    [fsMarkets]
  );

  const stalls = useMemo<Stall[]>(() => {
    const map = new Map<string, Stall>();
    const marketById = new Map<string, Market>(markets.map((m) => [m.id, m]));
    for (const s of fsStalls) {
      if (!s.id || FAKE_SEED_STALL_IDS.has(s.id)) continue;
      const mod = seedStallOverrides[s.id];
      if (mod === 'deleted') continue;
      map.set(
        s.id,
        mod === 'suspended'
          ? { ...s, status: 'suspended', isActive: false }
          : mod === 'active'
            ? { ...s, status: 'active', isActive: true }
            : s
      );
    }
    return Array.from(map.values())
      .filter((st) => !trashRegistry.stalls[st.id] && !st.isDeleted)
      .map((st) => {
        const parentMkt = st.marketId ? marketById.get(st.marketId) : undefined;
        const legacyWrong = st.marketId ? LEGACY_WRONG_MARKET_LGAS[st.marketId] || [] : [];
        const fixedStLga = st.lga === 'Anocha' ? 'Aniocha' : st.lga;
        const syncedLga =
          parentMkt && (!fixedStLga || legacyWrong.includes(fixedStLga))
            ? parentMkt.lga
            : fixedStLga || parentMkt?.lga || '';
        const syncedState =
          parentMkt && (st.marketId === 'mkt_ahia_ohuru' || !st.state)
            ? parentMkt.state
            : st.state || parentMkt?.state || 'Anambra';
        const syncedBase =
          syncedLga !== st.lga || syncedState !== st.state
            ? { ...st, lga: syncedLga, state: syncedState }
            : st;

        const kyc = vendorKycRecords[st.vendorId || st.ownerId] || vendorKycRecords[st.ownerId];
        if (!kyc) return syncedBase;
        return {
          ...syncedBase,
          kycStatus: kyc.status,
          kycVerified: kyc.status === 'verified',
          ninLast4: kyc.ninLast4,
          ninSubmittedAtMs: kyc.submittedAtMs,
          shopPhotoUrl: kyc.shopPhotoUrl || st.shopPhotoUrl,
          phoneVerified: kyc.phoneVerified,
        };
      });
  }, [fsStalls, seedStallOverrides, vendorKycRecords, markets, trashRegistry.stalls]);

  const rawMergedStallItems = useMemo<StallItem[]>(() => {
    const map = new Map<string, StallItem>();
    for (const si of fsStallItems) {
      if (!si.id || FAKE_SEED_STALL_IDS.has(si.stallId)) continue;
      const mod = seedItemOverrides[si.id];
      if (mod?.deleted) continue;
      map.set(si.id, mod ? { ...si, ...mod } : si);
    }
    const activeOnly = Array.from(map.values()).filter(
      (si) =>
        si.status === 'active' &&
        !trashRegistry.products[si.id] &&
        !trashRegistry.stalls[si.stallId] &&
        !si.isDeleted
    );
    return collapseDuplicateProductAliases(activeOnly).cleaned;
  }, [fsStallItems, seedItemOverrides, trashRegistry.products, trashRegistry.stalls]);

  const trashedStalls = useMemo<Stall[]>(() => {
    const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
    const allMap = new Map<string, Stall>();
    for (const s of fsStalls) {
      if (!FAKE_SEED_STALL_IDS.has(s.id)) allMap.set(s.id, s);
    }
    const out: Stall[] = [];
    for (const [id, deletedAt] of Object.entries(trashRegistry.stalls)) {
      const ts = Date.parse(deletedAt);
      if (Number.isFinite(ts) && ts < cutoff) continue;
      const st = allMap.get(id);
      if (st) out.push({ ...st, isDeleted: true, deletedAt });
    }
    return out.sort((a, b) => Date.parse(b.deletedAt || '') - Date.parse(a.deletedAt || ''));
  }, [fsStalls, trashRegistry.stalls]);

  const trashedVendors = useMemo<VendorAccount[]>(() => {
    const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
    const out: VendorAccount[] = [];
    for (const [id, deletedAt] of Object.entries(trashRegistry.vendors)) {
      const ts = Date.parse(deletedAt);
      if (Number.isFinite(ts) && ts < cutoff) continue;
      const v = vendors.find((vnd) => vnd.id === id);
      if (v) out.push({ ...v, isDeleted: true, deletedAt });
    }
    return out.sort((a, b) => Date.parse(b.deletedAt || '') - Date.parse(a.deletedAt || ''));
  }, [vendors, trashRegistry.vendors]);

  const trashedProducts = useMemo<StallItem[]>(() => {
    const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
    const allMap = new Map<string, StallItem>();
    for (const si of fsStallItems) {
      if (!FAKE_SEED_STALL_IDS.has(si.stallId)) allMap.set(si.id, si);
    }
    const out: StallItem[] = [];
    for (const [id, deletedAt] of Object.entries(trashRegistry.products)) {
      const ts = Date.parse(deletedAt);
      if (Number.isFinite(ts) && ts < cutoff) continue;
      const si = allMap.get(id);
      if (si) out.push({ ...si, isDeleted: true, deletedAt });
    }
    return out.sort((a, b) => Date.parse(b.deletedAt || '') - Date.parse(a.deletedAt || ''));
  }, [fsStallItems, trashRegistry.products]);

  const orphanedProducts = useMemo<StallItem[]>(() => {
    const activeStallIds = new Set(stalls.map((s) => s.id));
    return fsStallItems.filter(
      (si) =>
        si.status === 'active' &&
        !trashRegistry.products[si.id] &&
        !trashRegistry.stalls[si.stallId] &&
        !activeStallIds.has(si.stallId)
    );
  }, [fsStallItems, stalls, trashRegistry.products, trashRegistry.stalls]);

  const categoryDirectory = useMemo(
    () =>
      buildCategoryDirectory({
        officialDefaults: ITEM_CATEGORIES,
        categoryRecords: fsCategories,
        stalls,
        stallItems: rawMergedStallItems,
        prices: [],
      }),
    [fsCategories, rawMergedStallItems, stalls]
  );

  const stallItems = useMemo<StallItem[]>(
    () =>
      rawMergedStallItems.map((si) => ({
        ...si,
        category: categoryDirectory.resolveEffectiveCategory(si.category),
      })),
    [rawMergedStallItems, categoryDirectory]
  );

  const items = useMemo<MarketItem[]>(() => {
    const map = new Map<string, MarketItem>();
    for (const it of SEED_ITEMS) map.set(it.id, it);
    for (const si of stallItems) {
      if (!map.has(si.itemId)) {
        map.set(si.itemId, {
          id: si.itemId,
          name: si.itemName,
          category: si.category,
          unit: si.unit,
          status: 'active',
          ownerId: si.ownerId,
        });
      }
    }
    return Array.from(map.values()).filter((i) => i.status === 'active');
  }, [stallItems]);

  const prices = useMemo<PriceEntry[]>(() => {
    const map = new Map<string, PriceEntry>();
    const todayIso = getTodayIsoDate();
    for (const si of stallItems) {
      const mkt = markets.find((m) => m.id === si.marketId);
      const st = stalls.find((s) => s.id === si.stallId);
      const id = `pr_${si.id}`;
      map.set(id, {
        id,
        itemId: si.itemId,
        itemName: si.itemName,
        category: si.category,
        unit: si.unit,
        marketId: si.marketId,
        marketName: mkt?.name || si.marketName,
        state: mkt?.state || si.state,
        lga: mkt?.lga || st?.lga || 'Awka South',
        marketDay: mkt?.marketDay || st?.marketDay || si.availableDays?.[0] || 'Eke',
        price: si.price,
        previousPrice: si.previousPrice,
        date: todayIso,
        vendorId: si.ownerId,
        stallId: si.stallId,
        status: 'active',
        ownerId: si.ownerId,
      });
    }
    return Array.from(map.values());
  }, [stallItems, markets, stalls]);

  const rankedItems = useMemo(
    () =>
      rankCheapestItems(stallItems, stalls, markets, prices, {
        city: selectedCity,
        state: selectedState,
        lga: selectedLga,
      }),
    [stallItems, stalls, markets, prices, selectedCity, selectedState, selectedLga]
  );

  // Analytics
  const recordAnalyticsEvent = useCallback((event: Omit<AnalyticsEvent, 'id' | 'timestamp'>) => {
    const newEv: AnalyticsEvent = {
      ...event,
      id: `ev_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: Date.now(),
    };
    setAnalyticsEvents((prev) => [newEv, ...prev].slice(0, 500));
  }, []);

  // App Installs & Download Clicks Tracking (Supabase primary source of truth)
  const refreshAppInstalls = useCallback(async () => {
    const res = await fetchAppInstallsApi();
    if (res && res.ok) {
      if (res.hasRemoteTable) {
        setAppInstalls(
          res.installs.filter((i) => !i.id.startsWith('inst_seed_') && i.type !== 'download_click')
        );
        setDownloadClicks(res.downloadClicks || []);
      } else if (res.installs.length > 0) {
        setAppInstalls((prev) => {
          const map = new Map<string, AppInstallRecord>();
          for (const item of [...res.installs, ...prev]) {
            if (item && !item.id.startsWith('inst_seed_') && item.type !== 'download_click') {
              map.set(item.id, item);
            }
          }
          return Array.from(map.values()).sort((a, b) => b.timestamp - a.timestamp);
        });
      }
    }
  }, []);

  refreshAppInstallsRef.current = refreshAppInstalls;

  const recordAppInstall = useCallback(
    async (meta?: {
      device?: string;
      platform?: string;
      location?: string;
      source?: 'pwa_prompt' | 'install_button' | 'appinstalled' | 'ios_guide' | 'manual';
    }) => {
      const detected = detectClientDeviceAndPlatform();
      const res = await recordAppInstallApi({
        device: meta?.device || detected.device,
        platform: (meta?.platform as AppInstallRecord['platform']) || detected.platform,
        location: meta?.location || 'Nigeria',
        source: meta?.source || 'appinstalled',
        userId: activeActorId || undefined,
      });
      const installRecord = res.install;
      if (installRecord) {
        setAppInstalls((prev) => {
          const next = [installRecord, ...prev.filter((x) => x.id !== installRecord.id)];
          writeLocalJson(LOCAL_APP_INSTALLS_KEY, next);
          return next;
        });

        recordAnalyticsEvent({
          type: 'app_install',
          title: `EGO OLE App Installed (${installRecord.platform})`,
          targetName: installRecord.device,
          marketName: installRecord.location,
          status: installRecord.source,
          userId: installRecord.userId,
          device: installRecord.device,
          createdAt: new Date(installRecord.timestamp).toISOString(),
        });
        return { ok: true, install: installRecord };
      }
      return { ok: false };
    },
    [activeActorId, recordAnalyticsEvent]
  );

  const recordDownloadClick = useCallback(
    async (meta?: {
      device?: string;
      platform?: string;
      location?: string;
      source?: 'install_button' | 'ios_guide' | 'manual';
    }) => {
      const detected = detectClientDeviceAndPlatform();
      const res = await recordDownloadClickApi({
        device: meta?.device || detected.device,
        platform: (meta?.platform as AppInstallRecord['platform']) || detected.platform,
        location: meta?.location || 'Nigeria',
        source: meta?.source || 'install_button',
        userId: activeActorId || undefined,
      });

      setDownloadClicks((prev) => {
        const next = [res.record, ...prev.filter((x) => x.id !== res.record.id)];
        writeLocalJson(LOCAL_DOWNLOAD_CLICKS_KEY, next);
        return next;
      });

      recordAnalyticsEvent({
        type: 'download_click',
        title: `Download/Install App Clicked (${res.record.platform})`,
        targetName: res.record.device,
        marketName: res.record.location,
        status: res.record.source,
        userId: res.record.userId,
        device: res.record.device,
        createdAt: new Date(res.record.timestamp).toISOString(),
      });

      return res;
    },
    [activeActorId, recordAnalyticsEvent]
  );

  useEffect(() => {
    void refreshAppInstalls();
    const handleCustomInstalled = (e: Event) => {
      const detail = (e as CustomEvent<AppInstallRecord | undefined>).detail;
      if (detail && detail.id && detail.type !== 'download_click') {
        setAppInstalls((prev) => {
          if (prev.some((x) => x.id === detail.id)) return prev;
          const next = [detail, ...prev];
          writeLocalJson(LOCAL_APP_INSTALLS_KEY, next);
          return next;
        });
      }
      void refreshAppInstalls();
    };
    const handleNativeAppInstalled = () => {
      if (!isInstallAlreadyTrackedRecently()) {
        void recordAppInstall({ source: 'appinstalled' });
      }
    };
    const handleDownloadClickEvent = (e: Event) => {
      const detail = (e as CustomEvent<AppInstallRecord | undefined>).detail;
      if (detail && detail.id) {
        setDownloadClicks((prev) => {
          if (prev.some((x) => x.id === detail.id)) return prev;
          return [detail, ...prev];
        });
      }
    };
    window.addEventListener('ego-ole-app-installed', handleCustomInstalled);
    window.addEventListener('appinstalled', handleNativeAppInstalled);
    window.addEventListener('ego-ole-download-click', handleDownloadClickEvent);
    return () => {
      window.removeEventListener('ego-ole-app-installed', handleCustomInstalled);
      window.removeEventListener('appinstalled', handleNativeAppInstalled);
      window.removeEventListener('ego-ole-download-click', handleDownloadClickEvent);
    };
  }, [refreshAppInstalls, recordAppInstall]);

  // Orders combined
  const orders = useMemo(() => {
    const map = new Map<string, Order>();
    for (const o of localOrders) map.set(o.id, o);
    for (const o of fsOrders) map.set(o.id, o);
    return Array.from(map.values()).sort(
      (a, b) => (b.snapshotTimestamp || 0) - (a.snapshotTimestamp || 0)
    );
  }, [localOrders, fsOrders]);

  // Adverts sorted newest submitted / updated first so today & yesterday applications show clearly
  const adverts = useMemo(
    () =>
      [...fsAdverts].sort((a, b) => {
        const aTime = Math.max(a.submittedAtMs || 0, a.updatedAtMs || 0);
        const bTime = Math.max(b.submittedAtMs || 0, b.updatedAtMs || 0);
        if (bTime !== aTime) return bTime - aTime;
        const dateCmp = b.startDate.localeCompare(a.startDate);
        if (dateCmp !== 0) return dateCmp;
        return b.id.localeCompare(a.id);
      }),
    [fsAdverts]
  );

  // Region Filters
  const setSelectedCity = useCallback((city: SECityFilter) => {
    setSelectedCityState(city);
    if (city === 'All SE') {
      setSelectedStateState('All');
      setSelectedLgaState('All');
    } else {
      const mapped = SE_CITY_STATE_MAP[city];
      if (mapped?.state) {
        setSelectedStateState(mapped.state);
        setSelectedLgaState(mapped.defaultLga || 'All');
      }
    }
  }, []);

  const setSelectedState = useCallback((state: SEState | 'All') => {
    setSelectedStateState(state);
    setSelectedLgaState('All');
  }, []);

  const setSelectedLga = useCallback((lga: string) => {
    setSelectedLgaState(lga);
  }, []);

  // Notifications & Alerts
  const alerts = useMemo(() => localAlerts, [localAlerts]);

  const vendorExpiryBanner = useMemo<VendorExpiryBannerState>(() => {
    void expiryCheckTick;
    if (!currentVendor) {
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
    return getVendorExpiryBannerState(planStatus, Date.now());
  }, [currentVendor, vendorPlan, vendorPlanDefinitions, expiryCheckTick]);

  const vendorExpirySignature = useMemo(
    () =>
      vendorExpiryBanner.level !== 'none'
        ? `${vendorExpiryBanner.level}:${vendorExpiryBanner.daysLeft}:${currentVendor?.id || ''}`
        : '',
    [vendorExpiryBanner.level, vendorExpiryBanner.daysLeft, currentVendor?.id]
  );

  const unreadExpiryAlertCount = useMemo(
    () =>
      vendorExpiryBanner.level !== 'none' && vendorExpirySignature !== readExpiryAlertSignature
        ? 1
        : 0,
    [vendorExpiryBanner.level, vendorExpirySignature, readExpiryAlertSignature]
  );

  const markExpiryAlertRead = useCallback(() => {
    if (!vendorExpirySignature) return;
    setReadExpiryAlertSignature(vendorExpirySignature);
    try {
      localStorage.setItem(VENDOR_EXPIRY_ALERT_READ_KEY, vendorExpirySignature);
    } catch {
      // ignore
    }
    const expNotifId = `notif_plan_exp_${vendorExpirySignature}`;
    setUserNotificationPrefs((prev) => {
      if (prev.readNotificationIds.includes(expNotifId)) return prev;
      const next = {
        ...prev,
        readNotificationIds: [...prev.readNotificationIds, expNotifId].slice(-300),
      };
      writeLocalJson(LOCAL_USER_NOTIF_PREFS_KEY, next);
      return next;
    });
  }, [vendorExpirySignature]);

  const triggeredAlerts = useMemo<TriggeredAlertNotification[]>(() => {
    const out: TriggeredAlertNotification[] = [];
    for (const al of alerts) {
      if (!al.enabled) continue;
      if (al.type === 'market_day' && (al.marketDay === todayMarketDay || al.marketDay === 'Any')) {
        out.push({
          id: `trig_${al.id}`,
          title: `${todayMarketDay} Market Day Today`,
          body: `Check fresh live market prices for ${todayMarketDay} day across South East.`,
          kind: 'market_day',
        });
      }
      if (al.type === 'price_drop' && al.itemId) {
        const match = stallItems.find((si) => si.itemId === al.itemId && si.price <= al.targetPrice);
        if (match) {
          out.push({
            id: `trig_${al.id}`,
            title: `${match.itemName} dropped to ${formatNairaPlain(match.price)}`,
            body: `Available at ${match.marketName} (${match.state}).`,
            kind: 'price_drop',
          });
        }
      }
    }
    return out;
  }, [alerts, todayMarketDay, stallItems]);

  const createAlert = useCallback(
    async (alert: Omit<PriceAlert, 'id' | 'ownerId'>) => {
      const next: PriceAlert = {
        ...alert,
        id: `al_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        ownerId: activeActorId || guestSubscriberId,
      };
      setLocalAlerts((prev) => [next, ...prev]);
    },
    [activeActorId, guestSubscriberId]
  );

  const toggleAlert = useCallback(async (alertId: string, enabled: boolean) => {
    setLocalAlerts((prev) => prev.map((a) => (a.id === alertId ? { ...a, enabled } : a)));
  }, []);

  const removeAlert = useCallback(async (alertId: string) => {
    setLocalAlerts((prev) => prev.filter((a) => a.id !== alertId));
  }, []);

  const toggleFavorite = useCallback(async (itemId: string) => {
    setFavorites((prev) =>
      prev.includes(itemId) ? prev.filter((id) => id !== itemId) : [...prev, itemId]
    );
  }, []);

  const toggleMarketDaySubscription = useCallback(async (day: MarketDay) => {
    setSubscribedMarketDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  }, []);

  const setNotifyHour = useCallback(async (hour: number) => {
    const safe = Math.max(0, Math.min(23, Math.round(hour)));
    setNotifyHourState(safe);
  }, []);

  // Notifications dispatch helper (server-side + Supabase + offline queue + deduplication)
  const emitAppNotification = useCallback(
    (payload: {
      id?: string;
      type: AppNotificationType;
      title: string;
      message: string;
      vendorId?: string;
      vendorName?: string;
      vendorPhoto?: string;
      vendorPhone?: string;
      stallId?: string;
      stallSlug?: string;
      stallLocation?: string;
      marketId?: string;
      marketName?: string;
      marketDay?: MarketDay | 'All';
      stallItemId?: string;
      productName?: string;
      productPhoto?: string;
      oldPrice?: number;
      newPrice?: number;
      targetAudience?: NotificationTargetAudience;
      targetRole?: NotificationTargetRole;
      targetUserId?: string;
      targetPhone?: string;
      relatedId?: string;
      linkUrl?: string;
      createdBy?: string;
      dedupeKey?: string;
      sendApp?: boolean;
      sendPush?: boolean;
      sendWhatsapp?: boolean;
    }): AppNotification => {
      const nowMs = Date.now();
      const id = payload.id || `notif_${nowMs.toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      const stallLocation = payload.stallLocation || payload.marketName || 'Southeast Market';
      const whatsappMessage = buildWhatsAppUpdateMessage({
        vendorName: payload.vendorName || 'EGO OLE Vendor',
        marketName: payload.marketName || 'Southeast Market',
        stallLocation,
        updateLines: [payload.title, payload.message],
        storeUrl: payload.stallSlug
          ? buildStoreUrl(payload.stallSlug)
          : buildPublicAppUrl('/markets'),
      });
      const resolvedDedupeKey =
        (payload.dedupeKey || '').trim() ||
        `${payload.type}_${payload.targetRole || 'all'}_${payload.relatedId || payload.stallItemId || payload.marketId || id}`;

      const rec: AppNotification = {
        id,
        type: payload.type,
        title: payload.title,
        message: payload.message,
        whatsappMessage,
        vendorId: payload.vendorId || '',
        vendorName: payload.vendorName || 'EGO OLE Market',
        vendorPhoto: sanitizeNotificationPhotoUrl(payload.vendorPhoto),
        vendorPhone: payload.vendorPhone || '',
        stallId: payload.stallId || '',
        stallSlug: payload.stallSlug || '',
        stallLocation,
        marketId: payload.marketId || '',
        marketName: payload.marketName || '',
        marketDay: payload.marketDay || 'All',
        stallItemId: payload.stallItemId || '',
        productName: payload.productName || '',
        productPhoto: sanitizeNotificationPhotoUrl(payload.productPhoto),
        oldPrice: payload.oldPrice || 0,
        newPrice: payload.newPrice || 0,
        targetAudience: payload.targetAudience || 'all',
        targetRole: payload.targetRole || 'all',
        targetUserId: payload.targetUserId || '',
        targetPhone: payload.targetPhone || '',
        relatedId: payload.relatedId || '',
        linkUrl: payload.linkUrl || '',
        isRead: false,
        readByUserIds: [],
        createdBy: payload.createdBy || activeActorId || 'system',
        sendApp: payload.sendApp !== false,
        sendWhatsapp: Boolean(payload.sendWhatsapp),
        appSentCount: 1,
        whatsappSentCount: payload.sendWhatsapp ? 1 : 0,
        groupedUpdateCount: 1,
        dedupeKey: resolvedDedupeKey,
        createdAtMs: nowMs,
        ownerId: payload.createdBy || activeActorId || 'system',
      };

      setLocalNotifications((prev) => dedupeNotifications([rec, ...prev]).slice(0, 150));

      const persistToServerAndSupabase = async () => {
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          throw new Error('Offline: queued for sync');
        }
        const [supaRes, apiRes] = await Promise.allSettled([
          upsertNotificationSafe(rec),
          fetch('/api/notifications/create', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(rec),
          }).then((r) => {
            if (!r.ok) throw new Error(`HTTP ${r.status}`);
            return r.json();
          }),
        ]);
        if (supaRes.status === 'rejected' && apiRes.status === 'rejected') {
          throw supaRes.reason || apiRes.reason || new Error('Failed to sync notification');
        }
      };

      void persistToServerAndSupabase()
        .then(() => {
          setFinancialSyncError((prev) => (prev && prev.includes('notifications') ? null : prev));
        })
        .catch(() => {
          // Queue offline notification so it automatically syncs when back online (no lost alert!)
          const q = readLocalJson<
            Array<
              | { kind: 'create'; notification: AppNotification }
              | { kind: 'read'; ids: string[]; userKeys: string[] }
            >
          >('ego_ole_offline_notif_queue_v1', []);
          if (!q.some((item) => item.kind === 'create' && item.notification?.dedupeKey === rec.dedupeKey)) {
            writeLocalJson(
              'ego_ole_offline_notif_queue_v1',
              [{ kind: 'create', notification: rec }, ...q].slice(0, 100)
            );
          }
        });

      if (payload.sendPush) {
        const pushUrl =
          rec.linkUrl ||
          (payload.stallSlug ? `/stall/${payload.stallSlug}` : '/notifications');
        void sendServerPushNotification({
          title: rec.title,
          body: rec.message,
          url: pushUrl,
          tag: rec.dedupeKey || rec.id,
          fallbackLocalPreview: true,
        }).catch(() => {
          // best effort
        });
      }

      return rec;
    },
    [activeActorId]
  );

  // Sync plan expiry alert across vendor devices when plan is expiring or expired
  useEffect(() => {
    if (!currentVendor?.id || vendorExpiryBanner.level === 'none') return;
    emitAppNotification({
      id: `notif_plan_exp_${vendorExpirySignature}`,
      type: 'plan_expiring',
      title: vendorExpiryBanner.alertTitle || 'Vendor Plan Expiring Soon',
      message: vendorExpiryBanner.alertBody || vendorExpiryBanner.message,
      targetRole: 'vendor',
      targetUserId: currentVendor.id,
      targetPhone: currentVendor.phone,
      vendorId: currentVendor.id,
      vendorName: currentVendor.brandName || currentVendor.fullName,
      vendorPhone: currentVendor.phone,
      relatedId: currentVendor.id,
      linkUrl: '/vendor/dashboard',
      dedupeKey: `plan_expiring_${vendorExpirySignature}`,
      sendPush: vendorExpiryBanner.level === 'expired',
    });
  }, [currentVendor?.id, currentVendor?.brandName, currentVendor?.fullName, currentVendor?.phone, vendorExpiryBanner.level, vendorExpiryBanner.alertTitle, vendorExpiryBanner.alertBody, vendorExpiryBanner.message, vendorExpirySignature, emitAppNotification]);

  // Market Day Reminder once per day
  useEffect(() => {
    const todayIso = getTodayIsoDate();
    try {
      const last = localStorage.getItem(LOCAL_LAST_REMINDER_KEY);
      if (last === todayIso) return;
      localStorage.setItem(LOCAL_LAST_REMINDER_KEY, todayIso);
    } catch {
      return;
    }
    const openMarkets = markets.filter((m) => isMarketOpenOnDay(m, todayMarketDay));
    if (openMarkets.length > 0 && subscribedMarketDays.includes(todayMarketDay)) {
      const copy = buildMarketReminderCopy(
        todayMarketDay,
        openMarkets,
        Math.max(1, vendors.length)
      );
      emitAppNotification({
        id: `notif_mkt_${todayIso}_${todayMarketDay.toLowerCase()}`,
        type: 'market_reminder',
        title: copy.title,
        message: copy.message,
        targetRole: 'all',
        marketId: openMarkets[0].id,
        marketName: openMarkets[0].name,
        marketDay: todayMarketDay,
        dedupeKey: `market_reminder_${todayIso}_${todayMarketDay}`,
      });
    }
  }, [markets, todayMarketDay, subscribedMarketDays, vendors.length, emitAppNotification]);

  const notifications = useMemo(
    () => dedupeNotifications(localNotifications),
    [localNotifications]
  );

  const notificationViewer = useMemo<NotificationViewerIdentity>(() => {
    const vendorStallIds = currentVendor
      ? stalls
          .filter((s) => s.vendorId === currentVendor.id || s.ownerId === currentVendor.id)
          .map((s) => s.id)
      : [];
    const actorIds = Array.from(
      new Set(
        [
          activeActorId || '',
          user?.uid || '',
          currentBuyer?.id || '',
        ].filter(Boolean)
      )
    );
    return {
      isAdmin,
      isAppOwner,
      vendorId: currentVendor?.id,
      vendorPhone: currentVendor?.phone,
      vendorStallIds,
      actorIds,
      buyerPhone: currentBuyer?.phone,
    };
  }, [isAdmin, isAppOwner, currentVendor, stalls, activeActorId, user?.uid, currentBuyer]);

  const viewerReadKeys = useMemo(
    () => computeViewerReadKeys(notificationViewer),
    [notificationViewer]
  );

  const localReadNotifSet = useMemo(
    () => new Set(userNotificationPrefs.readNotificationIds || []),
    [userNotificationPrefs.readNotificationIds]
  );

  const serverReadNotifSet = useMemo(
    () => new Set(serverReadNotifIds),
    [serverReadNotifIds]
  );

  const isNotificationRead = useCallback(
    (notif: AppNotification): boolean =>
      isNotificationReadForViewer(notif, notificationViewer, localReadNotifSet, serverReadNotifSet),
    [notificationViewer, localReadNotifSet, serverReadNotifSet]
  );

  const resolveNotificationLink = useCallback(
    (notif: AppNotification): string =>
      resolveNotificationRoute(notif, notificationViewer),
    [notificationViewer]
  );

  const visibleNotifications = useMemo(
    () =>
      notifications.filter((n) =>
        shouldUserSeeNotification(
          n,
          notificationViewer,
          userNotificationPrefs,
          subscribedMarketDays,
          favorites
        )
      ),
    [notifications, notificationViewer, userNotificationPrefs, subscribedMarketDays, favorites]
  );

  const unreadNotificationCount = useMemo(() => {
    return visibleNotifications.filter((n) => !isNotificationRead(n)).length;
  }, [visibleNotifications, isNotificationRead]);

  const updateUserNotificationPrefs = useCallback(
    async (patch: Partial<UserNotificationPreferences>) => {
      setUserNotificationPrefs((prev) => {
        const next = { ...prev, ...patch };
        writeLocalJson(LOCAL_USER_NOTIF_PREFS_KEY, next);
        return next;
      });
    },
    []
  );

  const updateAdminNotificationSettings = useCallback(
    async (patch: Partial<AdminNotificationSettings>) => {
      if (!isAdmin) throw new Error('Admin access required.');
      setAdminNotificationSettings((prev) => {
        const next = { ...prev, ...patch };
        writeLocalJson(LOCAL_ADMIN_NOTIF_SETTINGS_KEY, next);
        return next;
      });
    },
    [isAdmin]
  );

  const updatePushSettings = useCallback(
    async (
      payload: PushSettingsConfig & { onesignalRestApiKey?: string; clearOneSignalRestApiKey?: boolean }
    ): Promise<PushSettingsConfig> => {
      if (!isAdmin) throw new Error('Admin access required.');
      const next: PushSettingsConfig = {
        pushEnabled: Boolean(payload.pushEnabled),
        pushProvider: payload.pushProvider || 'auto',
        onesignalAppId:
          (payload.onesignalAppId || '').trim() || DEFAULT_PUSH_SETTINGS_CONFIG.onesignalAppId,
        fcmVapidKey: (payload.fcmVapidKey || '').trim(),
        updatedBy: activeActorId || SUPER_ADMIN_EMAIL,
      };
      setPushSettings(next);
      writeLocalJson(LOCAL_PUSH_SETTINGS_KEY, next);
      await saveAdminPushConfigToServer({
        adminActorId: activeActorId || SUPER_ADMIN_EMAIL,
        pushEnabled: next.pushEnabled,
        pushProvider: next.pushProvider,
        onesignalAppId: next.onesignalAppId,
        fcmVapidKey: next.fcmVapidKey,
        onesignalRestApiKey: payload.onesignalRestApiKey,
        clearOneSignalRestApiKey: payload.clearOneSignalRestApiKey,
      }).catch(() => {
        // local settings saved even if server endpoint unreachable
      });
      return next;
    },
    [isAdmin, activeActorId]
  );

  const requestBrowserNotifications = useCallback(async (): Promise<boolean> => {
    if (typeof window === 'undefined' || !('Notification' in window)) return false;
    const perm = await Notification.requestPermission();
    setNotificationPermission(perm);
    return perm === 'granted';
  }, []);

  const pushOptInRef = useRef<boolean>(userNotificationPrefs.pushOptIn);
  useEffect(() => {
    pushOptInRef.current = userNotificationPrefs.pushOptIn;
  }, [userNotificationPrefs.pushOptIn]);

  const enablePushNotifications = useCallback(async (): Promise<boolean> => {
    const appId = resolveConfiguredOneSignalAppId(
      (pushSettings.onesignalAppId || '').trim() || DEFAULT_PUSH_SETTINGS_CONFIG.onesignalAppId
    );
    await bootstrapOneSignal(appId, { retryIfFailed: true });

    const res = await subscribeToWebPushAndSave({
      subscriberId: activeActorId || guestSubscriberId,
      ownerId: activeActorId || guestSubscriberId,
      role: isAdmin ? 'admin' : currentVendor ? 'vendor' : 'buyer',
      vendorId: currentVendor?.id,
      overrideOneSignalAppId: appId,
      overrideFcmVapidKey: pushSettings.fcmVapidKey,
    });

    if (typeof window !== 'undefined' && 'Notification' in window) {
      setNotificationPermission(Notification.permission);
    }

    if (!res.granted || !res.token) return false;

    await updateUserNotificationPrefs({
      pushOptIn: true,
      pushToken: res.token,
      pushProvider: res.provider || 'onesignal',
    });
    return true;
  }, [
    activeActorId,
    guestSubscriberId,
    isAdmin,
    currentVendor,
    pushSettings.onesignalAppId,
    pushSettings.fcmVapidKey,
    updateUserNotificationPrefs,
  ]);

  useEffect(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    const appId = resolveConfiguredOneSignalAppId(
      (pushSettings.onesignalAppId || '').trim() || DEFAULT_PUSH_SETTINGS_CONFIG.onesignalAppId
    );

    let cancelled = false;
    const runSync = async (forceWhenOptedIn = false) => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      await bootstrapOneSignal(appId);
      if (cancelled) return;
      if (Notification.permission !== 'granted') return;
      const osOptedIn =
        OneSignal.User?.PushSubscription?.optedIn ??
        window.OneSignal?.User?.PushSubscription?.optedIn;
      if (!forceWhenOptedIn && osOptedIn === false && !pushOptInRef.current) return;

      const res = await syncExistingPushSubscriptionToServer({
        subscriberId: activeActorId || guestSubscriberId,
        ownerId: activeActorId || guestSubscriberId,
        role: isAdmin ? 'admin' : currentVendor ? 'vendor' : 'buyer',
        vendorId: currentVendor?.id,
        overrideOneSignalAppId: appId,
        overrideFcmVapidKey: pushSettings.fcmVapidKey,
      });
      if (!cancelled && res?.granted && res.subscriptionSaved && res.token) {
        await updateUserNotificationPrefs({
          pushOptIn: true,
          pushToken: res.token,
          pushProvider: res.provider || 'onesignal',
        });
      }
    };

    void runSync(false);

    const handleSubChange = (change: SubscriptionChangeEvent) => {
      if (cancelled) return;
      const nextId = change?.current?.id;
      const optedIn = change?.current?.optedIn;
      if (typeof window !== 'undefined' && 'Notification' in window) {
        setNotificationPermission(Notification.permission);
      }
      if (nextId && optedIn !== false && Notification.permission === 'granted') {
        void runSync(true);
      }
    };

    const handlePermChange = (allowed: boolean) => {
      if (cancelled) return;
      if (typeof window !== 'undefined' && 'Notification' in window) {
        setNotificationPermission(Notification.permission);
      }
      if (allowed) {
        void runSync(true);
      }
    };

    const handleInstalled = () => {
      void runSync(false);
    };

    try {
      OneSignal.User.PushSubscription.addEventListener('change', handleSubChange);
      OneSignal.Notifications.addEventListener('permissionChange', handlePermChange);
    } catch {
      // ignore if OneSignal event attachment not yet available
    }

    window.addEventListener('appinstalled', handleInstalled);
    window.addEventListener('ego-ole-app-installed', handleInstalled);
    return () => {
      cancelled = true;
      try {
        OneSignal.User.PushSubscription.removeEventListener('change', handleSubChange);
        OneSignal.Notifications.removeEventListener('permissionChange', handlePermChange);
      } catch {
        // ignore cleanup
      }
      window.removeEventListener('appinstalled', handleInstalled);
      window.removeEventListener('ego-ole-app-installed', handleInstalled);
    };
  }, [
    activeActorId,
    guestSubscriberId,
    isAdmin,
    currentVendor,
    notificationPermission,
    pushSettings.onesignalAppId,
    pushSettings.fcmVapidKey,
    updateUserNotificationPrefs,
  ]);

  const disablePushNotifications = useCallback(async () => {
    await optOutOneSignalPush();
    await togglePushSubscriptionEnabled({
      subscriberId: activeActorId || guestSubscriberId,
      ownerId: activeActorId || guestSubscriberId,
      provider: userNotificationPrefs.pushProvider || 'onesignal',
      token: userNotificationPrefs.pushToken || guestSubscriberId,
      role: isAdmin ? 'admin' : currentVendor ? 'vendor' : 'buyer',
      vendorId: currentVendor?.id,
      enabled: false,
    }).catch(() => {});
    await updateUserNotificationPrefs({ pushOptIn: false });
  }, [
    activeActorId,
    guestSubscriberId,
    userNotificationPrefs.pushProvider,
    userNotificationPrefs.pushToken,
    isAdmin,
    currentVendor,
    updateUserNotificationPrefs,
  ]);

  const sendTestPushNotification = useCallback(async () => {
    if (!isAdmin) {
      throw new Error('Only administrators can send push notifications.');
    }
    await sendServerPushNotification({
      title: 'EGO OLE: Live market alert test!',
      body: 'Live Southeast market prices and alerts are active. Know price before you buy!',
      url: '/',
      tag: 'ego_ole_test_push',
      isTestPush: true,
    });
  }, [isAdmin]);

  const isPushEnabledForUser = useMemo(
    () => Boolean(userNotificationPrefs.pushOptIn && notificationPermission === 'granted'),
    [userNotificationPrefs.pushOptIn, notificationPermission]
  );

  const toggleFollowVendor = useCallback(
    async (vendorOrStallId: string) => {
      const existing = userNotificationPrefs.followedVendorIds || [];
      const next = existing.includes(vendorOrStallId)
        ? existing.filter((id) => id !== vendorOrStallId)
        : [...existing, vendorOrStallId];
      await updateUserNotificationPrefs({ followedVendorIds: next });
    },
    [userNotificationPrefs.followedVendorIds, updateUserNotificationPrefs]
  );

  const toggleNotifyVendor = useCallback(
    async (vendorOrStallId: string) => {
      const existing = userNotificationPrefs.notifyVendorIds || [];
      const next = existing.includes(vendorOrStallId)
        ? existing.filter((id) => id !== vendorOrStallId)
        : [...existing, vendorOrStallId];
      await updateUserNotificationPrefs({ notifyVendorIds: next });
    },
    [userNotificationPrefs.notifyVendorIds, updateUserNotificationPrefs]
  );

  const toggleSaveProduct = useCallback(
    async (stallItemId: string) => {
      const existing = userNotificationPrefs.savedProductIds || [];
      const next = existing.includes(stallItemId)
        ? existing.filter((id) => id !== stallItemId)
        : [...existing, stallItemId];
      await updateUserNotificationPrefs({ savedProductIds: next });
    },
    [userNotificationPrefs.savedProductIds, updateUserNotificationPrefs]
  );

  const recordProductView = useCallback(
    (stallItemId: string) => {
      if (!stallItemId) return;
      const existing = userNotificationPrefs.viewedProductIds || [];
      if (!existing.includes(stallItemId)) {
        void updateUserNotificationPrefs({ viewedProductIds: [stallItemId, ...existing].slice(0, 60) });
      }
    },
    [userNotificationPrefs.viewedProductIds, updateUserNotificationPrefs]
  );

  const toggleMarketNotifyMe = useCallback(
    async (marketId: string, _marketDay?: MarketDay) => {
      const existing = userNotificationPrefs.notifyMarketIds || [];
      const next = existing.includes(marketId)
        ? existing.filter((id) => id !== marketId)
        : [...existing, marketId];
      await updateUserNotificationPrefs({ notifyMarketIds: next });
    },
    [userNotificationPrefs.notifyMarketIds, updateUserNotificationPrefs]
  );

  const toggleMarketReminder = useCallback(
    async (marketId: string, enabled?: boolean) => {
      const current = Boolean(userNotificationPrefs.marketRemindersByMarketId?.[marketId]);
      const nextVal = enabled !== undefined ? enabled : !current;
      await updateUserNotificationPrefs({
        marketRemindersByMarketId: {
          ...(userNotificationPrefs.marketRemindersByMarketId || {}),
          [marketId]: nextVal,
        },
      });
    },
    [userNotificationPrefs.marketRemindersByMarketId, updateUserNotificationPrefs]
  );

  const persistReadIdsCrossDevice = useCallback(
    async (notifsToRead: AppNotification[]) => {
      const ids = Array.from(new Set(notifsToRead.map((n) => n.id).filter(Boolean)));
      if (ids.length === 0) return;

      const keys = viewerReadKeys.length > 0 ? viewerReadKeys : ['default'];

      // Optimistic local & in-memory merge so badge updates instantly everywhere on this device
      setServerReadNotifIds((prev) => Array.from(new Set([...prev, ...ids])).slice(-300));
      setLocalNotifications((prev) =>
        prev.map((n) => {
          if (!ids.includes(n.id)) return n;
          const mergedReadBy = Array.from(new Set([...(n.readByUserIds || []), ...keys]));
          const singleRead = Boolean(n.targetRole && n.targetRole !== 'all') || Boolean(n.isRead);
          return { ...n, isRead: singleRead, readByUserIds: mergedReadBy };
        })
      );
      const existingPrefsRead = userNotificationPrefs.readNotificationIds || [];
      await updateUserNotificationPrefs({
        readNotificationIds: Array.from(new Set([...existingPrefsRead, ...ids])).slice(-300),
      });

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        const q = readLocalJson<
          Array<
            | { kind: 'create'; notification: AppNotification }
            | { kind: 'read'; ids: string[]; userKeys: string[] }
          >
        >('ego_ole_offline_notif_queue_v1', []);
        writeLocalJson(
          'ego_ole_offline_notif_queue_v1',
          [{ kind: 'read', ids, userKeys: keys }, ...q].slice(0, 100)
        );
        return;
      }

      await Promise.allSettled([
        syncNotificationReadsToSupabase(notifsToRead, keys),
        fetch('/api/notifications/read', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ids, userKeys: keys }),
        }),
      ]);
    },
    [viewerReadKeys, userNotificationPrefs.readNotificationIds, updateUserNotificationPrefs]
  );

  const markNotificationRead = useCallback(
    async (notifId: string) => {
      if (vendorExpirySignature && notifId === `notif_plan_exp_${vendorExpirySignature}`) {
        markExpiryAlertRead();
      }
      const target = notifications.find((n) => n.id === notifId);
      if (target) {
        await persistReadIdsCrossDevice([target]);
      } else {
        const existing = userNotificationPrefs.readNotificationIds || [];
        if (!existing.includes(notifId)) {
          await updateUserNotificationPrefs({ readNotificationIds: [...existing, notifId].slice(-300) });
        }
      }
    },
    [notifications, persistReadIdsCrossDevice, userNotificationPrefs.readNotificationIds, updateUserNotificationPrefs, vendorExpirySignature, markExpiryAlertRead]
  );

  const markAllNotificationsRead = useCallback(async () => {
    markExpiryAlertRead();
    const unreadTargets = visibleNotifications.filter((n) => !isNotificationRead(n));
    if (unreadTargets.length > 0) {
      await persistReadIdsCrossDevice(unreadTargets);
    }
  }, [visibleNotifications, isNotificationRead, persistReadIdsCrossDevice, markExpiryAlertRead]);

  const clearAllNotifications = useCallback(async () => {
    const allIds = visibleNotifications.map((n) => n.id);
    await persistReadIdsCrossDevice(visibleNotifications);
    await updateUserNotificationPrefs({
      clearedNotificationIds: Array.from(
        new Set([...(userNotificationPrefs.clearedNotificationIds || []), ...allIds])
      ),
    });
  }, [visibleNotifications, persistReadIdsCrossDevice, userNotificationPrefs.clearedNotificationIds, updateUserNotificationPrefs]);

  const deleteNotificationsBulk = useCallback(
    async (notifIds: string[]): Promise<{ deletedCount: number }> => {
      if (!isAdmin && !isAppOwner) throw new Error('Only Owner or Admin can delete notifications.');
      const uniqueIds = Array.from(new Set(notifIds.map((id) => (id || '').trim()).filter(Boolean)));
      if (uniqueIds.length === 0) return { deletedCount: 0 };

      for (const id of uniqueIds) {
        deletedNotifIdsRef.current.add(id);
        await deleteRowConfirmed('notifications', id);
        await deleteByColumnResilient('notification_reads', 'notification_id', id).catch(() => {});
      }

      const deletedSet = new Set(uniqueIds);
      setLocalNotifications((prev) => prev.filter((n) => !deletedSet.has(n.id)));
      return { deletedCount: uniqueIds.length };
    },
    [isAdmin, isAppOwner]
  );

  const getNotificationPhotos = useCallback(
    (notif: AppNotification) => {
      const stall = stalls.find((s) => s.id === notif.stallId);
      const item = stallItems.find((si) => si.id === notif.stallItemId);
      const cached = notifPhotoCache[notif.id];
      const vendorPhoto =
        notif.vendorPhoto ||
        cached?.vendorPhoto ||
        stall?.profileImage ||
        stall?.image ||
        '/logo.png';
      const productPhoto =
        notif.productPhoto ||
        cached?.productPhoto ||
        item?.photo ||
        stall?.image ||
        '/logo.png';

      if ((!cached?.vendorPhoto || !cached?.productPhoto) && (vendorPhoto !== '/logo.png' || productPhoto !== '/logo.png')) {
        setNotifPhotoCache((prev) => {
          const next = { ...prev, [notif.id]: { vendorPhoto, productPhoto } };
          writeLocalJson(LOCAL_NOTIF_PHOTOS_KEY, next);
          return next;
        });
      }
      return { vendorPhoto, productPhoto };
    },
    [stalls, stallItems, notifPhotoCache]
  );

  const sendAdminNotificationBroadcast = useCallback(
    async (payload: {
      targetAudience: NotificationTargetAudience;
      marketId?: string;
      stallId?: string;
      title: string;
      message: string;
      sendApp: boolean;
      sendPush?: boolean;
      sendWhatsapp: boolean;
    }): Promise<AppNotification> => {
      if (!isAdmin) throw new Error('Admin access required to send notifications.');
      const cleanTitle = (payload.title || '').trim();
      const cleanMsg = (payload.message || '').trim();
      if (cleanTitle.length < 2 || cleanMsg.length < 3) {
        throw new Error('Please enter both a Notification Title and Message.');
      }
      const mkt = payload.marketId ? markets.find((m) => m.id === payload.marketId) : undefined;
      const st = payload.stallId ? stalls.find((s) => s.id === payload.stallId) : undefined;
      return emitAppNotification({
        type: 'admin_broadcast',
        title: cleanTitle,
        message: cleanMsg,
        vendorId: st?.vendorId || st?.ownerId || '',
        vendorName: st?.stallName || 'EGO OLE Admin',
        vendorPhoto: st?.profileImage || st?.image || '',
        vendorPhone: st?.phone || '',
        stallId: st?.id || '',
        stallSlug: st?.slug || '',
        stallLocation: st ? formatStallLocationLabel(st) : mkt?.name || 'South East Nigeria',
        marketId: mkt?.id || st?.marketId || '',
        marketName: mkt?.name || st?.marketName || 'All South East Markets',
        marketDay: mkt?.marketDay || st?.marketDay || 'All',
        targetAudience: payload.targetAudience,
        sendApp: payload.sendApp,
        sendPush: payload.sendPush,
        sendWhatsapp: payload.sendWhatsapp,
      });
    },
    [isAdmin, markets, stalls, emitAppNotification]
  );

  const subscriberCountStats = useMemo(
    () => ({
      total: Math.max(1, vendors.length + 12),
      whatsappOptedIn: userNotificationPrefs.whatsappOptIn ? 1 : 0,
    }),
    [vendors.length, userNotificationPrefs.whatsappOptIn]
  );

  // =========================================================================
  // AUTHENTICATION FLOWS (SUPABASE + PHONE/PIN)
  // =========================================================================

  const signInWithGoogleAdmin = useCallback(async () => {
    const redirectTo =
      typeof window !== 'undefined'
        ? `${window.location.origin}/stanon-owner-0911`
        : 'https://www.egooleapp.com.ng/stanon-owner-0911';
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo,
        queryParams: {
          prompt: 'select_account',
          access_type: 'offline',
        },
      },
    });
    if (error) {
      throw new Error(error.message || 'Unable to sign in with Google.');
    }
  }, []);

  const signInWithAdminEmailPassword = useCallback(
    async (payload: { email: string; password: string }): Promise<AdminCredentialSession> => {
      const cleanEmail = normalizeAdminEmail(payload.email);
      const rawPassword = payload.password || '';
      if (!isValidAdminEmail(cleanEmail)) {
        throw new Error('Please enter a valid admin email address.');
      }
      if (!isValidAdminPassword(rawPassword)) {
        throw new Error('Password must be at least 6 characters.');
      }

      const lockout = await checkAccountLockout(`admin:${cleanEmail}`);
      if (lockout.locked) {
        throw new Error(lockout.message || 'Account temporarily locked. Please wait 15 minutes.');
      }

      // 1. Try Supabase Auth Email/Password login first
      const { data, error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password: rawPassword,
      });

      if (!error && data?.user) {
        const appU = mapSupabaseUserToAppUser(data.user);
        setUser(appU);
        const isSuper = cleanEmail === SUPER_ADMIN_EMAIL;
        const isAllowedAdmin =
          isSuper ||
          adminEmailInfo.adminEmails.includes(cleanEmail) ||
          storedAdminAccounts.some((a) => a.email === cleanEmail && a.status === 'active');
        if (!isAllowedAdmin) {
          await recordLoginAttemptResult(`admin:${cleanEmail}`, false);
          throw new Error('This account does not have Admin permissions.');
        }
        await recordLoginAttemptResult(`admin:${cleanEmail}`, true);
        const session: AdminCredentialSession = {
          id: data.user.id,
          email: cleanEmail,
          displayName:
            appU?.displayName ||
            (isSuper ? 'Stanley Onuegbu (Owner)' : cleanEmail.split('@')[0]),
          role: 'admin',
          status: 'active',
        };
        setActiveAdminAccount(session);
        writeLocalJson(ADMIN_SESSION_KEY, session);
        return session;
      }

      // 2. Check stored invite/recovery email admin account hash
      const localMatch = storedAdminAccounts.find(
        (a) => a.email.toLowerCase() === cleanEmail
      );
      if (localMatch) {
        if (localMatch.status === 'revoked') {
          throw new Error('This Admin account has been revoked by the Owner.');
        }
        const ok = await verifySecretHash(rawPassword, localMatch.secretSalt, localMatch.secretHash);
        if (!ok) {
          const failState = await recordLoginAttemptResult(`admin:${cleanEmail}`, false);
          throw new Error(
            failState.locked
              ? failState.message || 'Account locked for 15 minutes after 5 wrong attempts.'
              : `Invalid admin email or password. (${failState.remainingAttempts} tries left before 15-min lock)`
          );
        }
        await recordLoginAttemptResult(`admin:${cleanEmail}`, true);
        const session: AdminCredentialSession = {
          id: localMatch.id,
          email: cleanEmail,
          displayName: localMatch.displayName || 'EGO OLE Admin',
          role: 'admin',
          status: 'active',
        };
        setActiveAdminAccount(session);
        writeLocalJson(ADMIN_SESSION_KEY, session);
        return session;
      }

      const failState = await recordLoginAttemptResult(`admin:${cleanEmail}`, false);
      throw new Error(
        failState.locked
          ? failState.message || 'Account locked for 15 minutes after 5 wrong attempts.'
          : `${error?.message || 'Invalid admin email or password.'} (${failState.remainingAttempts} tries left)`
      );
    },
    [adminEmailInfo.adminEmails, storedAdminAccounts]
  );

  const createOrResetAdminEmailAccount = useCallback(
    async (payload: {
      email: string;
      password: string;
      displayName?: string;
    }): Promise<AdminCredentialSession> => {
      const cleanEmail = normalizeAdminEmail(payload.email);
      const rawPassword = payload.password || '';
      if (!isValidAdminEmail(cleanEmail)) {
        throw new Error('Please enter a valid admin email address.');
      }
      const pwCheck = validateStrongPassword(rawPassword);
      if (!pwCheck.ok) {
        throw new Error(pwCheck.message || 'Use a stronger password (8+ chars, uppercase, lowercase, and number).');
      }

      const displayName = (payload.displayName || '').trim() || cleanEmail.split('@')[0] || 'EGO OLE Admin';
      const salt = generatePinSalt();
      const hash = await hashSecretWithSalt(rawPassword, salt);
      const accountId = makeAdminAccountDocId(cleanEmail);

      // Register in Supabase Auth best-effort so they can log in across browsers too
      try {
        await supabase.auth.signUp({
          email: cleanEmail,
          password: rawPassword,
          options: {
            data: { full_name: displayName, role: 'admin' },
          },
        });
      } catch {
        // ignore if already registered or rate-limited
      }

      const record: StoredAdminAccount = {
        id: accountId,
        email: cleanEmail,
        displayName,
        role: 'admin',
        status: 'active',
        secretSalt: salt,
        secretHash: hash,
        createdAtMs: Date.now(),
      };

      setStoredAdminAccounts((prev) => [
        record,
        ...prev.filter((a) => a.email.toLowerCase() !== cleanEmail),
      ]);
      setAdminProfiles((prev) => ({
        ...prev,
        [cleanEmail]: {
          displayName,
          status: 'active',
          createdAtMs: prev[cleanEmail]?.createdAtMs || Date.now(),
        },
      }));

      return {
        id: accountId,
        email: cleanEmail,
        displayName,
        role: 'admin',
        status: 'active',
      };
    },
    []
  );

  const activateAdminSession = useCallback((session: AdminCredentialSession) => {
    setActiveAdminAccount(session);
    writeLocalJson(ADMIN_SESSION_KEY, session);
  }, []);

  const logoutAdmin = useCallback(async () => {
    setActiveAdminAccount(null);
    try {
      localStorage.removeItem(ADMIN_SESSION_KEY);
    } catch {
      // ignore
    }
    if (currentVendor?.role === 'admin') {
      setCurrentVendor(null);
      try {
        localStorage.removeItem(VENDOR_SESSION_KEY);
      } catch {
        // ignore
      }
    }
    await supabase.auth.signOut().catch(() => {});
    setUser(null);
  }, [currentVendor]);

  const openBuyerSignIn = useCallback(() => {
    setAuthModalTab('buyer');
    setAuthModalOpen(true);
  }, []);

  const openVendorLogin = useCallback(() => {
    setAuthModalTab('vendor');
    setAuthModalOpen(true);
  }, []);

  const signInBuyer = useCallback(
    async (payload: {
      name: string;
      phone: string;
      whatsappOptIn?: boolean;
    }): Promise<BuyerSession> => {
      const cleanPhone = normalizeVendorPhone(payload.phone);
      if (!isValidTenPlusPhone(cleanPhone)) {
        throw new Error(PHONE_VALIDATION_ERROR);
      }
      const cleanName = (payload.name || '').trim().slice(0, 80) || `Buyer ${cleanPhone.slice(-4)}`;
      const buyerId = `buy_${cleanPhone.replace(/\D/g, '')}`;
      const session: BuyerSession = {
        id: buyerId,
        name: cleanName,
        phone: cleanPhone,
        role: 'buyer',
        whatsappOptIn: payload.whatsappOptIn !== false,
        signedInAtMs: Date.now(),
      };
      setCurrentVendor(null);
      setCurrentBuyer(session);
      try {
        localStorage.removeItem(VENDOR_SESSION_KEY);
      } catch {
        // ignore
      }
      writeLocalJson(BUYER_SESSION_KEY, session);
      setUserNotificationPrefs((prev) => {
        const next = {
          ...prev,
          displayName: cleanName,
          whatsappNumber: cleanPhone,
          whatsappOptIn: payload.whatsappOptIn !== false,
        };
        writeLocalJson(LOCAL_USER_NOTIF_PREFS_KEY, next);
        return next;
      });
      void syncProfileToSupabase({
        id: buyerId,
        role: 'buyer',
        name: cleanName,
        phone: cleanPhone,
      });
      void ensureBestEffortSupabaseSession({
        role: 'buyer',
        phone: cleanPhone,
        name: cleanName,
        actorId: buyerId,
      });
      return session;
    },
    []
  );

  const signOutUser = useCallback(async () => {
    setCurrentVendor(null);
    setCurrentBuyer(null);
    setActiveAdminAccount(null);
    try {
      localStorage.removeItem(VENDOR_SESSION_KEY);
      localStorage.removeItem(BUYER_SESSION_KEY);
      localStorage.removeItem(ADMIN_SESSION_KEY);
    } catch {
      // ignore
    }
    await supabase.auth.signOut().catch(() => {});
    setUser(null);
  }, []);

  // Auto-logout idle Admin & Vendor sessions after 30 minutes of inactivity
  useEffect(() => {
    if (!isAdmin && !currentVendor) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const resetIdleTimer = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        void signOutUser();
      }, IDLE_LOGOUT_MS);
    };
    const events = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll'];
    events.forEach((evt) => window.addEventListener(evt, resetIdleTimer, { passive: true }));
    resetIdleTimer();
    return () => {
      if (timer) clearTimeout(timer);
      events.forEach((evt) => window.removeEventListener(evt, resetIdleTimer));
    };
  }, [isAdmin, currentVendor, signOutUser]);

  // Admin Invites & Phone Admin Creation
  const syncInviteToSupabase = useCallback(async (inviteRecord: AdminInvite) => {
    try {
      await upsertResilient('admins', {
        id: toDeterministicUuid(`invite_${inviteRecord.token}`),
        full_name: inviteRecord.name,
        phone: inviteRecord.email.toLowerCase(),
        role: 'invite',
        market: JSON.stringify(inviteRecord),
      });
    } catch {
      // Non-fatal fallback if remote invite persistence is unavailable
    }
  }, []);

  const createAdminInvite = useCallback(
    async (payload: { email: string; name: string }) => {
      if (!isAdmin) {
        throw new Error('Only an authenticated Owner or Admin can invite administrators.');
      }
      const cleanEmail = normalizeAdminEmail(payload.email);
      const cleanName = (payload.name || '').trim().slice(0, 80);
      if (!isValidAdminEmail(cleanEmail)) {
        throw new Error('Please enter a valid Admin email address.');
      }
      if (cleanName.length < 2) {
        throw new Error('Please enter the Admin full name.');
      }

      const token = generateInviteToken();
      const inviteCode = generateAdminInviteCode();
      const nowMs = Date.now();
      const inviteRecord: AdminInvite = {
        id: token,
        token,
        email: cleanEmail,
        name: cleanName,
        inviteCode,
        invitedBy: userEmailLower || activeAdminEmailLower || SUPER_ADMIN_EMAIL,
        status: 'pending',
        createdAtMs: nowMs,
        expiresAtMs: nowMs + ADMIN_INVITE_DURATION_MS,
      };

      setAdminInvites((prev) => [
        inviteRecord,
        ...prev.filter((inv) => inv.email.toLowerCase() !== cleanEmail || inv.status === 'accepted'),
      ]);

      await syncInviteToSupabase(inviteRecord);

      const emailRes = await sendAdminInviteEmail({
        email: cleanEmail,
        name: cleanName,
        token,
        inviteCode,
      });

      return {
        token,
        inviteCode,
        inviteUrl: emailRes.inviteUrl,
        emailSent: emailRes.success,
      };
    },
    [isAdmin, userEmailLower, activeAdminEmailLower, syncInviteToSupabase]
  );

  const resendAdminInviteCode = useCallback(
    async (tokenOrId: string) => {
      if (!isAdmin) {
        throw new Error('Only an authenticated Owner or Admin can resend invite codes.');
      }
      const cleanKey = (tokenOrId || '').trim();
      const existing = adminInvites.find((inv) => inv.token === cleanKey || inv.id === cleanKey);
      if (!existing) {
        throw new Error('Pending admin invite not found.');
      }

      const nextCode = generateAdminInviteCode();
      const nowMs = Date.now();
      const nextExpiresAtMs = nowMs + ADMIN_INVITE_DURATION_MS;
      const updatedRecord: AdminInvite = {
        ...existing,
        inviteCode: nextCode,
        status: 'pending',
        expiresAtMs: nextExpiresAtMs,
        revokedAtMs: undefined,
      };

      setAdminInvites((prev) =>
        prev.map((inv) =>
          inv.token === existing.token || inv.id === existing.id ? updatedRecord : inv
        )
      );

      await syncInviteToSupabase(updatedRecord);

      const emailRes = await sendAdminInviteEmail({
        email: updatedRecord.email,
        name: updatedRecord.name,
        token: updatedRecord.token,
        inviteCode: nextCode,
      });

      return {
        token: updatedRecord.token,
        inviteCode: nextCode,
        inviteUrl: emailRes.inviteUrl,
        expiresAtMs: nextExpiresAtMs,
        email: updatedRecord.email,
        name: updatedRecord.name,
      };
    },
    [isAdmin, adminInvites, syncInviteToSupabase]
  );

  const getAdminInviteByToken = useCallback(
    async (token: string): Promise<AdminInvite | null> => {
      const cleanToken = (token || '').trim();
      if (!cleanToken) return null;
      let found = adminInvites.find((inv) => inv.token === cleanToken || inv.id === cleanToken) || null;

      if (!found) {
        try {
          const remoteRes = await fetchTableRows('admins');
          for (const row of remoteRes.rows) {
            if (String(row.role || '').toLowerCase().trim() !== 'invite') continue;
            const rawMarket = typeof row.market === 'string' ? row.market.trim() : '';
            if (!rawMarket.startsWith('{')) continue;
            const parsed = JSON.parse(rawMarket) as AdminInvite;
            if (parsed.token === cleanToken || parsed.id === cleanToken) {
              found = {
                ...parsed,
                inviteCode: resolveInviteCode(parsed),
              };
              break;
            }
          }
        } catch {
          // fallback to local lookup result
        }
      }

      if (!found) return null;
      const normalized = { ...found, inviteCode: resolveInviteCode(found) };
      if (normalized.status === 'pending' && isInviteExpired(normalized.expiresAtMs)) {
        return { ...normalized, status: 'expired' };
      }
      return normalized;
    },
    [adminInvites]
  );

  const acceptAdminInvite = useCallback(
    async (payload: {
      token: string;
      code?: string;
      password: string;
      displayName?: string;
    }): Promise<AdminCredentialSession> => {
      const inv = await getAdminInviteByToken(payload.token);
      if (!inv) {
        throw new Error('Invite expired, ask Owner to resend');
      }
      if (inv.status === 'revoked') {
        throw new Error('This admin invite has been revoked by the Owner.');
      }
      if (inv.status === 'accepted') {
        throw new Error('This invite link has already been used.');
      }
      if (isInviteExpired(inv.expiresAtMs) || inv.status === 'expired') {
        throw new Error('Code expired (24 hours). Ask Owner to click Resend Code.');
      }

      const expectedCode = resolveInviteCode(inv);
      const enteredCode = (payload.code || '').replace(/\D+/g, '').trim();
      if (!enteredCode || enteredCode !== expectedCode) {
        throw new Error('Invalid 6-digit Admin Code. Ask Owner to check SHOW CODE or Resend Code.');
      }

      const session = await createOrResetAdminEmailAccount({
        email: inv.email,
        password: payload.password,
        displayName: payload.displayName || inv.name,
      });

      const acceptedInvite: AdminInvite = {
        ...inv,
        status: 'accepted',
        acceptedAtMs: Date.now(),
      };

      setAdminInvites((prev) =>
        prev.map((i) =>
          i.token === inv.token || i.id === inv.id ? acceptedInvite : i
        )
      );
      await syncInviteToSupabase(acceptedInvite);
      if (removedAdmins.includes(inv.email.toLowerCase())) {
        await persistRemovedAdmins(
          removedAdmins.filter((x) => x !== inv.email.toLowerCase())
        );
      }
      activateAdminSession(session);
      return session;
    },
    [getAdminInviteByToken, createOrResetAdminEmailAccount, activateAdminSession, syncInviteToSupabase, removedAdmins, persistRemovedAdmins]
  );

  const acceptAdminInviteByEmailCode = useCallback(
    async (payload: {
      email: string;
      code: string;
      password: string;
      displayName?: string;
    }): Promise<AdminCredentialSession> => {
      const cleanEmail = normalizeAdminEmail(payload.email);
      const enteredCode = (payload.code || '').replace(/\D+/g, '').trim();
      if (!isValidAdminEmail(cleanEmail)) {
        throw new Error('Please enter your invited Admin Email.');
      }
      if (!/^\d{6}$/.test(enteredCode)) {
        throw new Error('Please enter the 6-digit Admin Code.');
      }

      let target = adminInvites.find(
        (inv) => inv.email.toLowerCase() === cleanEmail && inv.status === 'pending'
      );

      if (!target) {
        try {
          const remoteRes = await fetchTableRows('admins');
          for (const row of remoteRes.rows) {
            if (String(row.role || '').toLowerCase().trim() !== 'invite') continue;
            const rawMarket = typeof row.market === 'string' ? row.market.trim() : '';
            if (!rawMarket.startsWith('{')) continue;
            const parsed = JSON.parse(rawMarket) as AdminInvite;
            if (
              parsed.email?.toLowerCase() === cleanEmail &&
              parsed.status === 'pending'
            ) {
              target = { ...parsed, inviteCode: resolveInviteCode(parsed) };
              break;
            }
          }
        } catch {
          // ignore
        }
      }

      if (!target) {
        throw new Error('No active pending invite found for this email. Ask Owner to resend invite.');
      }

      return acceptAdminInvite({
        token: target.token,
        code: enteredCode,
        password: payload.password,
        displayName: payload.displayName || target.name,
      });
    },
    [adminInvites, acceptAdminInvite]
  );

  const revokeAdminInvite = useCallback(
    async (tokenOrId: string) => {
      if (!isAdmin) throw new Error('Admin access required.');
      const existing = adminInvites.find((inv) => inv.token === tokenOrId || inv.id === tokenOrId);
      setAdminInvites((prev) =>
        prev.map((inv) =>
          inv.token === tokenOrId || inv.id === tokenOrId
            ? { ...inv, status: 'revoked', revokedAtMs: Date.now() }
            : inv
        )
      );
      if (existing) {
        await syncInviteToSupabase({
          ...existing,
          status: 'revoked',
          revokedAtMs: Date.now(),
        });
      }
    },
    [isAdmin, adminInvites, syncInviteToSupabase]
  );

  const deleteAdminInvite = useCallback(
    async (tokenOrId: string) => {
      if (!isAdmin) throw new Error('Admin access required.');
      const existing = adminInvites.find((inv) => inv.token === tokenOrId || inv.id === tokenOrId);
      setAdminInvites((prev) =>
        prev.filter((inv) => inv.token !== tokenOrId && inv.id !== tokenOrId)
      );
      const tokenToDelete = existing?.token || tokenOrId;
      try {
        await deleteResilient('admins', toDeterministicUuid(`invite_${tokenToDelete}`));
      } catch {
        // non-fatal
      }
    },
    [isAdmin, adminInvites]
  );

  const removeAdmin = useCallback(
    async (email: string) => {
      if (!isAppOwner && !isAdmin) throw new Error('Owner/Admin access required.');
      const cleanEmail = normalizeAdminEmail(email);
      if (cleanEmail === SUPER_ADMIN_EMAIL) {
        throw new Error('Cannot remove Primary Owner account.');
      }
      setStoredAdminAccounts((prev) =>
        prev.map((a) => (a.email.toLowerCase() === cleanEmail ? { ...a, status: 'revoked' } : a))
      );
      setAdminProfiles((prev) => {
        const next = { ...prev };
        if (next[cleanEmail]) {
          next[cleanEmail] = { ...next[cleanEmail], status: 'revoked' };
        }
        return next;
      });
      setAdminInvites((prev) =>
        prev.map((inv) =>
          inv.email.toLowerCase() === cleanEmail
            ? { ...inv, status: 'revoked', revokedAtMs: Date.now() }
            : inv
        )
      );
      await persistRemovedAdmins([...removedAdmins, cleanEmail]);
    },
    [isAppOwner, isAdmin, removedAdmins, persistRemovedAdmins]
  );

  const permanentlyRemoveAdmin = useCallback(
    async (admin: ManagedAdminItem) => {
      if (!isAppOwner && !isAdmin) throw new Error('Owner/Admin access required.');
      const cleanEmail = normalizeAdminEmail(admin.email || '');
      const cleanPhone = normalizeVendorPhone(admin.phone || admin.email || '');
      if (
        admin.isOwner ||
        cleanEmail === SUPER_ADMIN_EMAIL ||
        (admin.displayName || '').toLowerCase().includes('stanley onuegbu')
      ) {
        throw new Error('The Owner account (Stanley Onuegbu) can never be suspended or removed.');
      }

      const toBlock: string[] = [...removedAdmins];
      if (cleanEmail) toBlock.push(cleanEmail);
      if (cleanPhone) toBlock.push(cleanPhone);

      // Remove from Supabase admins table (both raw and deterministic UUID)
      try {
        await deleteResilient('admins', admin.id);
        await deleteResilient('admins', toDeterministicUuid(admin.id));
      } catch {
        // ignore if missing
      }

      if (admin.accountType === 'phone' || cleanPhone.length >= 10) {
        try {
          await updateResilient('vendors', admin.id, { role: 'vendor', status: 'suspended' });
        } catch {
          // ignore
        }
        const localAuth = readLocalJson<Record<string, StoredVendorAuth>>(LOCAL_VENDOR_AUTH_KEY, {});
        if (localAuth[admin.id]) {
          delete localAuth[admin.id];
          writeLocalJson(LOCAL_VENDOR_AUTH_KEY, localAuth);
        }
        if (cleanPhone) {
          const phoneKey = makeVendorDocId(cleanPhone);
          if (localAuth[phoneKey]) {
            delete localAuth[phoneKey];
            writeLocalJson(LOCAL_VENDOR_AUTH_KEY, localAuth);
          }
        }
        setVendors((prev) =>
          prev.map((v) =>
            v.id === admin.id || (cleanPhone && normalizeVendorPhone(v.phone) === cleanPhone)
              ? { ...v, role: 'vendor', status: 'suspended' }
              : v
          )
        );
        if (currentVendor?.id === admin.id) {
          setCurrentVendor(null);
          try {
            localStorage.removeItem(VENDOR_SESSION_KEY);
          } catch {
            // ignore
          }
        }
      } else {
        setStoredAdminAccounts((prev) =>
          prev.filter((a) => a.email.toLowerCase() !== cleanEmail)
        );
        setAdminProfiles((prev) => {
          const next = { ...prev };
          delete next[cleanEmail];
          return next;
        });
        setAdminInvites((prev) =>
          prev.filter((inv) => inv.email.toLowerCase() !== cleanEmail)
        );
      }

      await persistRemovedAdmins(toBlock);
    },
    [isAppOwner, isAdmin, removedAdmins, currentVendor, persistRemovedAdmins]
  );

  const createAdminByPhone = useCallback(
    async (payload: {
      fullName: string;
      phone: string;
      password: string;
      role?: 'admin';
    }): Promise<VendorAccount> => {
      if (!isAdmin) {
        throw new Error('Only an authenticated Owner or Admin can add phone administrators.');
      }
      const cleanName = (payload.fullName || '').trim().slice(0, 80);
      const cleanPhone = normalizeVendorPhone(payload.phone);
      const rawSecret = (payload.password || '').trim();

      if (cleanName.length < 2) {
        throw new Error('Full Name must be at least 2 characters.');
      }
      if (!isValidTenPlusPhone(cleanPhone)) {
        throw new Error(PHONE_VALIDATION_ERROR);
      }
      if (!isValidPhoneAdminSecret(rawSecret)) {
        throw new Error('Password / PIN must be at least 4 characters.');
      }

      const vendorId = makeVendorDocId(cleanPhone);
      const pinSalt = generatePinSalt();
      const pinHash = await hashSecretWithSalt(rawSecret, pinSalt);

      const adminVendor: VendorAccount = {
        id: vendorId,
        brandName: cleanName,
        phone: cleanPhone,
        role: 'admin',
        status: 'active',
        ownerId: activeActorId || SUPER_ADMIN_EMAIL,
        pinResetCount: 0,
      };

      const localAuth = readLocalJson<Record<string, StoredVendorAuth>>(LOCAL_VENDOR_AUTH_KEY, {});
      localAuth[vendorId] = {
        pinSalt,
        pinHash,
        role: 'admin',
        brandName: cleanName,
        phone: cleanPhone,
      };
      writeLocalJson(LOCAL_VENDOR_AUTH_KEY, localAuth);

      // Save online to Supabase admins and vendors tables
      await Promise.all([
        upsertResilient('admins', {
          id: toDeterministicUuid(vendorId),
          full_name: cleanName,
          phone: cleanPhone,
          role: 'admin',
          market: 'All Markets',
          created_at: new Date().toISOString(),
          pinSalt,
          pinHash,
        }),
        upsertResilient(
          'vendors',
          serializeVendorRow({
            ...adminVendor,
            pinSalt,
            pinHash,
            addedBy: userEmailLower || activeAdminEmailLower || SUPER_ADMIN_EMAIL,
          })
        ),
      ]);

      setVendors((prev) => {
        const filtered = prev.filter(
          (v) => v.id !== vendorId && normalizeVendorPhone(v.phone) !== cleanPhone
        );
        return [adminVendor, ...filtered];
      });

      // Unblock ONLY when Owner explicitly creates/re-invites this phone admin
      await persistRemovedAdmins(
        removedAdmins.filter((x) => x !== cleanPhone && x !== cleanPhone.toLowerCase())
      );

      return adminVendor;
    },
    [isAdmin, activeActorId, userEmailLower, activeAdminEmailLower, removedAdmins, persistRemovedAdmins]
  );

  const managedAdmins = useMemo<ManagedAdminItem[]>(() => {
    const itemsList: ManagedAdminItem[] = [];
    const seenIds = new Set<string>();

    // Primary Owner always shown first
    itemsList.push({
      id: makeAdminAccountDocId(SUPER_ADMIN_EMAIL),
      email: SUPER_ADMIN_EMAIL,
      displayName: 'Stanley Onuegbu',
      role: 'owner',
      status: 'active',
      dateAdded: 'Primary Owner',
      createdAtMs: 0,
      isOwner: true,
      accountType: 'email',
    });
    seenIds.add(SUPER_ADMIN_EMAIL);

    // Phone Admins (from vendors table with role === 'admin', excluding permanently removed)
    const blockedSet = new Set(removedAdmins.map((x) => x.trim().toLowerCase()));
    for (const v of vendors) {
      if (v.role !== 'admin') continue;
      const cleanPhone = normalizeVendorPhone(v.phone);
      if (cleanPhone && blockedSet.has(cleanPhone.toLowerCase())) continue;
      if (blockedSet.has(v.id.toLowerCase())) continue;
      const key = `phone_${cleanPhone || v.id}`;
      if (seenIds.has(key)) continue;
      seenIds.add(key);
      itemsList.push({
        id: v.id,
        email: v.phone,
        phone: v.phone,
        displayName: v.brandName,
        role: 'admin',
        status: v.status === 'suspended' ? 'revoked' : 'active',
        dateAdded: 'Phone Admin',
        createdAtMs: Date.now(),
        isOwner: false,
        accountType: 'phone',
        vendorStatus: v.status,
      });
    }

    // Active email admins (excluding permanently removed)
    for (const acc of storedAdminAccounts) {
      const email = acc.email.toLowerCase();
      if (email === SUPER_ADMIN_EMAIL || seenIds.has(email) || blockedSet.has(email)) continue;
      seenIds.add(email);
      itemsList.push({
        id: acc.id,
        email,
        displayName: acc.displayName,
        role: 'admin',
        status: acc.status === 'revoked' ? 'revoked' : 'active',
        dateAdded: formatAdminDate(acc.createdAtMs),
        createdAtMs: acc.createdAtMs,
        isOwner: false,
        accountType: 'email',
      });
    }

    // Pending / Expired / Revoked Invites
    for (const inv of adminInvites) {
      const email = inv.email.toLowerCase();
      if (inv.status === 'accepted') continue;
      const computedStatus: ManagedAdminItem['status'] =
        inv.status === 'pending' && isInviteExpired(inv.expiresAtMs) ? 'expired' : inv.status;
      itemsList.push({
        id: inv.id,
        email,
        displayName: inv.name,
        role: 'admin',
        status: computedStatus,
        dateAdded: formatAdminDate(inv.createdAtMs),
        createdAtMs: inv.createdAtMs,
        isOwner: false,
        inviteToken: inv.token,
        inviteCode: resolveInviteCode(inv),
        expiresAtMs: inv.expiresAtMs,
        accountType: 'email',
      });
    }

    return itemsList;
  }, [vendors, storedAdminAccounts, adminInvites, removedAdmins]);

  // Phone + PIN / Password Vendor & Admin Login
  const signUpWithPhonePin = useCallback(
    async (payload: {
      fullName?: string;
      brandName?: string;
      phone: string;
      pin: string;
      confirmPin: string;
    }): Promise<VendorAccount> => {
      const cleanFullName = (payload.fullName || '').trim().slice(0, 80);
      const rawBrand = (payload.brandName || '').trim().slice(0, 80);
      if (!cleanFullName) throw new Error('Real Name is required');
      if (isInvalidDisplayName(cleanFullName)) {
        throw new Error('Real Name cannot be an email address or phone number.');
      }
      if (rawBrand && isInvalidDisplayName(rawBrand)) {
        throw new Error('Brand Name cannot be an email address or phone number.');
      }
      const cleanName = rawBrand || cleanFullName;
      const cleanPhone = normalizeVendorPhone(payload.phone);
      const cleanPin = (payload.pin || '').trim();
      if (!isValidTenPlusPhone(cleanPhone)) throw new Error(PHONE_VALIDATION_ERROR);
      if (!isValidPin(cleanPin)) throw new Error('PIN must be 4 digits.');
      if (cleanPin !== (payload.confirmPin || '').trim()) throw new Error('PINs do not match.');

      const vendorId = makeVendorDocId(cleanPhone);
      const pinSalt = generatePinSalt();
      const pinHash = await hashPinWithSalt(cleanPin, pinSalt);

      const vendor: VendorAccount = {
        id: vendorId,
        fullName: cleanFullName,
        displayName: cleanName,
        brandName: cleanName,
        phone: cleanPhone,
        role: 'vendor',
        status: 'active',
        ownerId: vendorId,
        pinResetCount: 0,
      };

      const localAuth = readLocalJson<Record<string, StoredVendorAuth>>(LOCAL_VENDOR_AUTH_KEY, {});
      localAuth[vendorId] = { pinSalt, pinHash, role: 'vendor', brandName: cleanName, phone: cleanPhone };
      writeLocalJson(LOCAL_VENDOR_AUTH_KEY, localAuth);

      await upsertResilient('vendors', serializeVendorRow({ ...vendor, pinSalt, pinHash }));

      setVendors((prev) => [
        vendor,
        ...prev.filter((v) => v.id !== vendorId && normalizeVendorPhone(v.phone) !== cleanPhone),
      ]);
      setCurrentBuyer(null);
      try {
        localStorage.removeItem(BUYER_SESSION_KEY);
      } catch {
        // ignore
      }
      setCurrentVendor(vendor);
      writeLocalJson(VENDOR_SESSION_KEY, vendor);
      void syncProfileToSupabase({
        id: vendor.id,
        role: 'vendor',
        name: vendor.brandName,
        phone: vendor.phone,
      });
      void ensureBestEffortSupabaseSession({
        role: 'vendor',
        phone: vendor.phone,
        name: vendor.brandName,
        actorId: vendor.id,
      });
      // Template 12: Reuse existing New Vendor Join push with Brand by Real Name (or Real Name if no Brand)
      void sendAutomatedTemplatePush({
        templateNumber: 12,
        state: 'South East',
        location: vendor.marketName || 'South East',
        realName: vendor.fullName || vendor.displayName,
        brandName:
          vendor.brandName &&
          vendor.fullName &&
          vendor.brandName.trim().toLowerCase() !== vendor.fullName.trim().toLowerCase()
            ? vendor.brandName
            : undefined,
        marketName: vendor.marketName || 'Online Stall',
        marketType: 'Online',
        url: '/stalls',
        dedupeKey: `vendor_join_${vendor.id}`,
      });
      return vendor;
    },
    []
  );

  const signInWithPhonePin = useCallback(
    async (payload: { phone: string; pin: string; requireAdmin?: boolean }): Promise<VendorAccount> => {
      const cleanPhone = normalizeVendorPhone(payload.phone);
      const rawPin = (payload.pin || '').trim();
      if (!isValidTenPlusPhone(cleanPhone)) {
        throw new Error(PHONE_VALIDATION_ERROR);
      }
      if (rawPin.length < 4) {
        throw new Error('Please enter your PIN / password.');
      }

      const lockoutKey = `phone:${cleanPhone}`;
      const lockout = await checkAccountLockout(lockoutKey);
      if (lockout.locked) {
        throw new Error(lockout.message || 'Account temporarily locked after 5 wrong attempts. Try again in 15 minutes.');
      }

      const vendorId = makeVendorDocId(cleanPhone);

      // Search local + refresh from Supabase if needed
      let matchedVendor = vendors.find(
        (v) => v.id === vendorId || normalizeVendorPhone(v.phone) === cleanPhone
      );
      let remoteRows: Record<string, unknown>[] = [];
      if (!matchedVendor) {
        const res = await fetchTableRows('vendors');
        remoteRows = res.rows;
        const foundRow = remoteRows.find(
          (r) =>
            String(r.id || '') === vendorId ||
            normalizeVendorPhone(String(r.phone ?? r.phone_number ?? '')) === cleanPhone
        );
        if (foundRow) {
          matchedVendor = normalizeVendorRow(foundRow);
        }
      }

      if (!matchedVendor) {
        await recordLoginAttemptResult(lockoutKey, false);
        throw new Error('No account found with this phone number.');
      }
      if (
        payload.requireAdmin &&
        removedAdmins.includes(cleanPhone.toLowerCase())
      ) {
        throw new Error(
          'This admin account was removed by the Owner. You cannot login as admin until invited again.'
        );
      }
      if (matchedVendor.status === 'suspended') {
        throw new Error('This account has been suspended by Admin.');
      }
      if (payload.requireAdmin && matchedVendor.role !== 'admin') {
        throw new Error('This phone number is not an Admin account.');
      }

      const localAuth = readLocalJson<Record<string, StoredVendorAuth>>(LOCAL_VENDOR_AUTH_KEY, {});
      const authEntry = localAuth[matchedVendor.id] || localAuth[vendorId];
      if (authEntry?.pinSalt && authEntry?.pinHash) {
        const ok =
          matchedVendor.role === 'admin'
            ? await verifySecretHash(rawPin, authEntry.pinSalt, authEntry.pinHash)
            : await verifyPinHash(rawPin, authEntry.pinSalt, authEntry.pinHash);
        if (!ok) {
          const failState = await recordLoginAttemptResult(lockoutKey, false);
          throw new Error(
            failState.locked
              ? failState.message || 'Account locked for 15 minutes after 5 wrong attempts.'
              : `Incorrect PIN or password. (${failState.remainingAttempts} tries left before 15-min lock)`
          );
        }
      }

      await recordLoginAttemptResult(lockoutKey, true);

      setCurrentBuyer(null);
      try {
        localStorage.removeItem(BUYER_SESSION_KEY);
      } catch {
        // ignore
      }
      setCurrentVendor(matchedVendor);
      writeLocalJson(VENDOR_SESSION_KEY, matchedVendor);
      void syncProfileToSupabase({
        id: matchedVendor.id,
        role: matchedVendor.role === 'admin' ? 'admin' : 'vendor',
        name: matchedVendor.brandName,
        phone: matchedVendor.phone,
      });
      void ensureBestEffortSupabaseSession({
        role: matchedVendor.role === 'admin' ? 'admin' : 'vendor',
        phone: matchedVendor.phone,
        name: matchedVendor.brandName,
        actorId: matchedVendor.id,
      });
      return matchedVendor;
    },
    [vendors, removedAdmins]
  );

  const enterVendorWithPhone = useCallback(
    async (phone: string): Promise<{ vendor: VendorAccount; isNew: boolean }> => {
      const cleanPhone = normalizeVendorPhone(phone);
      if (!isValidTenPlusPhone(cleanPhone)) {
        throw new Error(PHONE_VALIDATION_ERROR);
      }
      const vendorId = makeVendorDocId(cleanPhone);
      const existing = vendors.find(
        (v) => v.id === vendorId || normalizeVendorPhone(v.phone) === cleanPhone
      );
      if (existing) {
        if (existing.status === 'suspended') throw new Error('Account is suspended.');
        setCurrentBuyer(null);
        try {
          localStorage.removeItem(BUYER_SESSION_KEY);
        } catch {
          // ignore
        }
        setCurrentVendor(existing);
        writeLocalJson(VENDOR_SESSION_KEY, existing);
        void syncProfileToSupabase({
          id: existing.id,
          role: existing.role === 'admin' ? 'admin' : 'vendor',
          name: existing.brandName,
          phone: existing.phone,
        });
        void ensureBestEffortSupabaseSession({
          role: existing.role === 'admin' ? 'admin' : 'vendor',
          phone: existing.phone,
          name: existing.brandName,
          actorId: existing.id,
        });
        return { vendor: existing, isNew: false };
      }

      const created: VendorAccount = {
        id: vendorId,
        brandName: `Vendor ${cleanPhone.slice(-4)}`,
        phone: cleanPhone,
        role: 'vendor',
        status: 'active',
        ownerId: vendorId,
        pinResetCount: 0,
      };
      await upsertResilient('vendors', serializeVendorRow(created));
      setVendors((prev) => [created, ...prev]);
      setCurrentBuyer(null);
      try {
        localStorage.removeItem(BUYER_SESSION_KEY);
      } catch {
        // ignore
      }
      setCurrentVendor(created);
      writeLocalJson(VENDOR_SESSION_KEY, created);
      void syncProfileToSupabase({
        id: created.id,
        role: 'vendor',
        name: created.brandName,
        phone: created.phone,
      });
      void ensureBestEffortSupabaseSession({
        role: 'vendor',
        phone: created.phone,
        name: created.brandName,
        actorId: created.id,
      });
      return { vendor: created, isNew: true };
    },
    [vendors]
  );

  const setupFirstAdminPhonePin = useCallback(
    async (payload: {
      brandName: string;
      phone: string;
      pin: string;
      confirmPin: string;
    }): Promise<VendorAccount> => {
      if (adminPhoneClaimed && !isAdmin) {
        throw new Error('An Admin phone is already set up. Ask Owner to add another phone admin.');
      }
      if (payload.pin.trim() !== payload.confirmPin.trim()) {
        throw new Error('PINs do not match.');
      }
      const cleanPhone = normalizeVendorPhone(payload.phone);
      const cleanName = (payload.brandName || '').trim().slice(0, 80);
      const vendorId = makeVendorDocId(cleanPhone);
      const pinSalt = generatePinSalt();
      const pinHash = await hashSecretWithSalt(payload.pin.trim(), pinSalt);

      const adminVendor: VendorAccount = {
        id: vendorId,
        brandName: cleanName,
        phone: cleanPhone,
        role: 'admin',
        status: 'active',
        ownerId: vendorId,
        pinResetCount: 0,
      };

      const localAuth = readLocalJson<Record<string, StoredVendorAuth>>(LOCAL_VENDOR_AUTH_KEY, {});
      localAuth[vendorId] = { pinSalt, pinHash, role: 'admin', brandName: cleanName, phone: cleanPhone };
      writeLocalJson(LOCAL_VENDOR_AUTH_KEY, localAuth);

      await upsertResilient('vendors', serializeVendorRow({ ...adminVendor, pinSalt, pinHash }));
      setVendors((prev) => [
        adminVendor,
        ...prev.filter((v) => v.id !== vendorId && normalizeVendorPhone(v.phone) !== cleanPhone),
      ]);
      setCurrentVendor(adminVendor);
      writeLocalJson(VENDOR_SESSION_KEY, adminVendor);
      return adminVendor;
    },
    [adminPhoneClaimed, isAdmin]
  );

  const adminResetVendorPin = useCallback(
    async (vendorId: string, newPin: string) => {
      if (!isAdmin) throw new Error('Admin access required.');
      const cleanPin = (newPin || '').trim();
      if (!isValidPhoneAdminSecret(cleanPin)) {
        throw new Error('New PIN / password must be at least 4 characters.');
      }
      const target = vendors.find((v) => v.id === vendorId);
      if (!target) throw new Error('Vendor account not found.');

      const pinSalt = generatePinSalt();
      const pinHash = await hashSecretWithSalt(cleanPin, pinSalt);
      const localAuth = readLocalJson<Record<string, StoredVendorAuth>>(LOCAL_VENDOR_AUTH_KEY, {});
      localAuth[target.id] = {
        pinSalt,
        pinHash,
        role: target.role,
        brandName: target.brandName,
        phone: target.phone,
      };
      writeLocalJson(LOCAL_VENDOR_AUTH_KEY, localAuth);

      const nextCount = (target.pinResetCount || 0) + 1;
      await updateResilient('vendors', target.id, {
        pinSalt,
        pin_salt: pinSalt,
        pinHash,
        pin_hash: pinHash,
        pinResetCount: nextCount,
        pin_reset_count: nextCount,
      });

      setVendors((prev) =>
        prev.map((v) => (v.id === target.id ? { ...v, pinResetCount: nextCount } : v))
      );
    },
    [isAdmin, vendors]
  );

  const adminBulkResetVendorPins = useCallback(
    async (vendorIds: string[]): Promise<{ count: number }> => {
      if (!isAdmin) throw new Error('Admin access required.');
      let count = 0;
      for (const vid of vendorIds) {
        const v = vendors.find((item) => item.id === vid);
        if (!v) continue;
        const defaultPin = v.phone.replace(/\D/g, '').slice(-4) || '1234';
        await adminResetVendorPin(v.id, defaultPin);
        count += 1;
      }
      return { count };
    },
    [isAdmin, vendors, adminResetVendorPin]
  );

  const resetPinWithNameCode = useCallback(
    async (payload: {
      phone: string;
      nameCode: string;
      newPin: string;
      confirmPin: string;
      requireAdmin?: boolean;
    }) => {
      const cleanPhone = normalizeVendorPhone(payload.phone);
      const target = vendors.find(
        (v) => v.id === makeVendorDocId(cleanPhone) || normalizeVendorPhone(v.phone) === cleanPhone
      );
      if (!target) throw new Error('Phone number not registered.');
      if (payload.requireAdmin && target.role !== 'admin') {
        throw new Error('This phone is not registered as an Admin.');
      }
      const expectedCode = getVendorNameCode(target.brandName);
      if (payload.nameCode.trim().toUpperCase() !== expectedCode.toUpperCase()) {
        throw new Error('Security Name Code does not match.');
      }
      if (!isValidPin(payload.newPin) || payload.newPin.trim() !== payload.confirmPin.trim()) {
        throw new Error('New PIN must be 4 digits and match Confirm PIN.');
      }
      const pinSalt = generatePinSalt();
      const pinHash = await hashPinWithSalt(payload.newPin.trim(), pinSalt);
      const localAuth = readLocalJson<Record<string, StoredVendorAuth>>(LOCAL_VENDOR_AUTH_KEY, {});
      localAuth[target.id] = { pinSalt, pinHash, role: target.role, brandName: target.brandName, phone: target.phone };
      writeLocalJson(LOCAL_VENDOR_AUTH_KEY, localAuth);
      await updateResilient('vendors', target.id, {
        pinSalt,
        pin_salt: pinSalt,
        pinHash,
        pin_hash: pinHash,
      });
    },
    [vendors]
  );

  const adminCreateVendorAccount = useCallback(
    async (payload: {
      fullName: string;
      brandName?: string;
      phone: string;
      whatsapp?: string;
      marketId?: string;
      pin?: string;
      planId?: string;
    }): Promise<VendorAccount & { generatedPin?: string }> => {
      if (!isAdmin && !isAppOwner) {
        throw new Error('Only Owner or Admin can create vendor accounts.');
      }
      const cleanFullName = (payload.fullName || '').trim().slice(0, 80);
      const rawBrandName = (payload.brandName || '').trim().slice(0, 80);
      const cleanPhone = normalizeVendorPhone(payload.phone);
      const cleanWhatsapp = (payload.whatsapp || '').trim()
        ? normalizeVendorPhone(payload.whatsapp || '')
        : cleanPhone;

      if (!cleanFullName) {
        throw new Error('Real Name is required');
      }
      if (cleanFullName.length < 2) {
        throw new Error('Real Name is required');
      }
      if (isInvalidDisplayName(cleanFullName)) {
        throw new Error('Real Name cannot be an email address or phone number. Enter the vendor\'s real name (e.g. Glory Nwugo).');
      }
      if (rawBrandName && isInvalidDisplayName(rawBrandName)) {
        throw new Error('Brand Name cannot be an email address or phone number.');
      }
      const cleanName = rawBrandName || cleanFullName;

      const rawPin = (payload.pin || '').trim();
      const autoGenerated = !rawPin;
      const randomSixDigit = () => {
        const buf = new Uint32Array(1);
        window.crypto.getRandomValues(buf);
        return String(100000 + (buf[0] % 900000));
      };
      const cleanPin = rawPin || randomSixDigit();
      if (!isValidTenPlusPhone(cleanPhone)) {
        throw new Error(PHONE_VALIDATION_ERROR);
      }
      if (!isValidPhoneAdminSecret(cleanPin)) {
        throw new Error('Password / PIN must be 4 to 64 characters.');
      }

      const chosenPlanId = payload.planId || 'starter';
      const planDef = getPlanFromCatalog(vendorPlanDefinitions, chosenPlanId);
      const nextExpiresAt = Date.now() + planDef.durationHours * 3600000;

      const selectedMarket = payload.marketId
        ? markets.find((m) => m.id === payload.marketId)
        : undefined;
      const existingVendor = vendors.find(
        (v) => v.role !== 'admin' && normalizeVendorPhone(v.phone) === cleanPhone
      );
      const initialVendorId = existingVendor?.id || makeVendorDocId(cleanPhone);
      const pinSalt = generatePinSalt();
      const pinHash = await hashPinWithSalt(cleanPin, pinSalt);

      const vendorDraft: VendorAccount = {
        id: initialVendorId,
        fullName: cleanFullName,
        brandName: cleanName,
        phone: cleanPhone,
        whatsapp: cleanWhatsapp,
        marketId: selectedMarket?.id || payload.marketId || existingVendor?.marketId,
        marketName: selectedMarket?.name || existingVendor?.marketName,
        stallId: existingVendor?.stallId,
        role: 'vendor',
        status: 'active',
        ownerId: initialVendorId,
        pinResetCount: existingVendor?.pinResetCount ?? 0,
        currentPlan: planDef.id,
        plan: planDef.id,
        planExpiresAt: nextExpiresAt,
        productLimit: planDef.productLimit,
      };

      await ensureTableColumnsLoaded('vendors');
      const savedRows = await upsertResilient(
        'vendors',
        serializeVendorRow({
          ...vendorDraft,
          pinSalt,
          pinHash,
          addedBy: activeActorId || 'admin',
        })
      );
      if (!savedRows || savedRows.length === 0) {
        throw new Error('Supabase did not confirm saving the vendor row.');
      }

      const confirmedVendorId =
        String(savedRows[0]?.id || '').trim() ||
        (await ensureVendorExistsInSupabase(initialVendorId, {
          ...vendorDraft,
          pinSalt,
          pinHash,
        })) ||
        initialVendorId;

      const confirmedVendor: VendorAccount = {
        ...vendorDraft,
        ...(savedRows[0] ? normalizeVendorRow(savedRows[0]) : {}),
        id: confirmedVendorId,
        fullName: cleanFullName,
        brandName: cleanName,
        phone: cleanPhone,
        whatsapp: cleanWhatsapp,
        marketId: vendorDraft.marketId,
        marketName: vendorDraft.marketName,
        role: 'vendor',
        status: 'active',
        ownerId: confirmedVendorId,
        currentPlan: planDef.id,
        plan: planDef.id,
        planExpiresAt: nextExpiresAt,
        productLimit: planDef.productLimit,
      };

      const vendorPlanSub: VendorPlanSubscription = {
        id: `sub_${confirmedVendorId}_${planDef.id}`,
        planId: planDef.id,
        planName: planDef.name,
        planPrice: planDef.priceDisplay,
        brandName: cleanName,
        status: 'active',
        planExpiresAt: nextExpiresAt,
        productLimit: planDef.productLimit,
        ownerId: confirmedVendorId,
      };
      setVendorPlans((prev) => [vendorPlanSub, ...prev.filter((p) => p.ownerId !== confirmedVendorId)]);

      const localAuth = readLocalJson<Record<string, StoredVendorAuth>>(LOCAL_VENDOR_AUTH_KEY, {});
      localAuth[confirmedVendorId] = {
        pinSalt,
        pinHash,
        role: 'vendor',
        brandName: cleanName,
        phone: cleanPhone,
      };
      if (initialVendorId !== confirmedVendorId) {
        localAuth[initialVendorId] = localAuth[confirmedVendorId];
      }
      writeLocalJson(LOCAL_VENDOR_AUTH_KEY, localAuth);

      // Sync profile table best-effort without touching active Admin auth session
      syncProfileToSupabase({
        id: confirmedVendorId,
        role: 'vendor',
        name: cleanFullName,
        phone: cleanPhone,
      }).catch(() => {});

      setVendors((prev) => {
        const next = [
          confirmedVendor,
          ...prev.filter(
            (v) =>
              v.id !== confirmedVendorId &&
              v.id !== initialVendorId &&
              normalizeVendorPhone(v.phone) !== cleanPhone
          ),
        ];
        writeLocalJson(LOCAL_VENDORS_KEY, next);
        return next;
      });

      return autoGenerated
        ? { ...confirmedVendor, generatedPin: cleanPin }
        : confirmedVendor;
    },
    [isAdmin, isAppOwner, markets, vendors, activeActorId, vendorPlanDefinitions]
  );

  const adminUpdateVendorDetails = useCallback(
    async (payload: {
      vendorId: string;
      fullName: string;
      brandName?: string;
      phone?: string;
    }) => {
      if (!isAdmin && !isAppOwner) {
        throw new Error('Only Owner or Admin can edit vendor details.');
      }
      const cleanFullName = (payload.fullName || '').trim().slice(0, 80);
      if (!cleanFullName || cleanFullName.length < 2) {
        throw new Error('Real Name is required');
      }
      if (isInvalidDisplayName(cleanFullName)) {
        throw new Error('Real Name cannot be an email address or phone number.');
      }
      const existingVendor = vendors.find((v) => v.id === payload.vendorId);
      const rawBrandInput =
        payload.brandName !== undefined ? payload.brandName.trim().slice(0, 80) : '';
      if (rawBrandInput && isInvalidDisplayName(rawBrandInput)) {
        throw new Error('Brand Name cannot be an email address or phone number.');
      }
      // If Brand Name was cleared/left empty, fall back cleanly to Real Name
      const cleanBrand =
        payload.brandName !== undefined
          ? rawBrandInput || cleanFullName
          : !isInvalidDisplayName(existingVendor?.brandName, existingVendor?.email)
            ? (existingVendor?.brandName || '').trim()
            : cleanFullName;
      const hasDistinctBrand = cleanBrand.toLowerCase() !== cleanFullName.toLowerCase();
      const cleanPhone = payload.phone
        ? normalizeVendorPhone(payload.phone)
        : existingVendor?.phone || '';

      await ensureTableColumnsLoaded('vendors');
      await updateResilient('vendors', payload.vendorId, {
        fullName: cleanFullName,
        full_name: cleanFullName,
        displayName: cleanBrand,
        display_name: cleanBrand,
        brandName: cleanBrand,
        brand_name: cleanBrand,
        name: cleanBrand,
        needsNameFix: false,
        needs_name_fix: false,
        ...(cleanPhone ? { phone: cleanPhone, whatsapp: cleanPhone, whatsapp_number: cleanPhone } : {}),
      });

      // Propagate updated Real Name (and Brand Name if changed) to every stall owned by this vendor
      const linkedStalls = fsStalls.filter(
        (s) => s.vendorId === payload.vendorId || s.ownerId === payload.vendorId
      );
      if (linkedStalls.length > 0) {
        await ensureTableColumnsLoaded('stalls');
        for (const st of linkedStalls) {
          const nextStallName = payload.brandName !== undefined ? cleanBrand : st.stallName;
          await updateResilient('stalls', st.id, {
            owner_name: cleanFullName,
            vendorName: cleanFullName,
            vendor_name: cleanFullName,
            stall_name: nextStallName,
            stallName: nextStallName,
            name: nextStallName,
            ...(cleanPhone ? { owner_phone: cleanPhone, phone: cleanPhone } : {}),
          }).catch(() => {});
        }
        setFsStalls((prev) => {
          const next = prev.map((s) =>
            s.vendorId === payload.vendorId || s.ownerId === payload.vendorId
              ? {
                  ...s,
                  vendorName: cleanFullName,
                  ...(payload.brandName !== undefined
                    ? {
                        stallName: cleanBrand,
                        brandName: hasDistinctBrand ? cleanBrand : undefined,
                      }
                    : {}),
                  ...(cleanPhone ? { phone: cleanPhone } : {}),
                }
              : s
          );
          writeLocalJson(LOCAL_STALLS_KEY, next);
          return next;
        });
      }

      setVendors((prev) => {
        const next = prev.map((v) =>
          v.id === payload.vendorId
            ? {
                ...v,
                fullName: cleanFullName,
                displayName: cleanFullName,
                brandName: cleanBrand,
                needsNameFix: false,
                ...(cleanPhone ? { phone: cleanPhone, whatsapp: cleanPhone } : {}),
              }
            : v
        );
        writeLocalJson(LOCAL_VENDORS_KEY, next);
        return next;
      });

      if (currentVendor?.id === payload.vendorId) {
        setCurrentVendor((prev) =>
          prev
            ? {
                ...prev,
                fullName: cleanFullName,
                displayName: cleanFullName,
                brandName: cleanBrand,
                needsNameFix: false,
                ...(cleanPhone ? { phone: cleanPhone, whatsapp: cleanPhone } : {}),
              }
            : prev
        );
      }
      void logAdminAuditEvent({
        actorId: activeActorId || 'admin',
        actorName: activeAdminAccount?.displayName || user?.displayName || 'Admin',
        actorRole: isAppOwner ? 'owner' : 'admin',
        action: 'update_vendor_details',
        targetType: 'vendor',
        targetId: payload.vendorId,
        summary: `Updated vendor profile "${cleanBrand}" (Real Name: ${cleanFullName}).`,
      });
    },
    [isAdmin, isAppOwner, vendors, fsStalls, currentVendor, activeActorId, activeAdminAccount?.displayName, user?.displayName]
  );

  const adminSetVendorStatus = useCallback(
    async (vendorId: string, status: 'active' | 'suspended') => {
      if (!isAdmin) throw new Error('Admin access required.');
      await updateResilient('vendors', vendorId, { status });
      setVendors((prev) => prev.map((v) => (v.id === vendorId ? { ...v, status } : v)));
      void logAdminAuditEvent({
        actorId: activeActorId || 'admin',
        actorName: activeAdminAccount?.displayName || user?.displayName || 'Admin',
        actorRole: isAppOwner ? 'owner' : 'admin',
        action: status === 'suspended' ? 'suspend_vendor' : 'activate_vendor',
        targetType: 'vendor',
        targetId: vendorId,
        summary: `Set vendor ${vendorId} status to ${status}.`,
      });
      if (currentVendor?.id === vendorId) {
        if (status === 'suspended') {
          setCurrentVendor(null);
          try {
            localStorage.removeItem(VENDOR_SESSION_KEY);
          } catch {
            // ignore
          }
        } else {
          setCurrentVendor((prev) => (prev ? { ...prev, status } : prev));
        }
      }
    },
    [isAdmin, currentVendor]
  );

  const adminSetVendorPlan = useCallback(
    async (vendorId: string, plan: 'platinum' | 'gold' | 'silver' | 'free' | string) => {
      if (!isAdmin) throw new Error('Admin access required.');
      const normalizedPlan = (plan || 'free').toLowerCase();
      await updateResilient('vendors', vendorId, {
        plan: normalizedPlan,
        currentPlan: normalizedPlan,
        current_plan: normalizedPlan,
      });
      setVendors((prev) =>
        prev.map((v) =>
          v.id === vendorId
            ? { ...v, plan: normalizedPlan, currentPlan: normalizedPlan }
            : v
        )
      );
      if (currentVendor?.id === vendorId) {
        setCurrentVendor((prev) =>
          prev ? { ...prev, plan: normalizedPlan, currentPlan: normalizedPlan } : prev
        );
      }
    },
    [isAdmin, currentVendor]
  );

  const executeConfirmedVendorDelete = useCallback(
    async (vendorId: string) => {
      if (!isAdmin && !isAppOwner) throw new Error('Only Owner or Admin can delete vendors.');
      const cleanVendorId = (vendorId || '').trim();
      if (!cleanVendorId) throw new Error('Invalid vendor ID.');

      const targetVendor = vendors.find((v) => v.id === cleanVendorId);
      const vendorUuid = toDeterministicUuid(cleanVendorId);
      const vendorIdCandidates = new Set<string>([cleanVendorId]);
      if (vendorUuid && vendorUuid !== cleanVendorId) vendorIdCandidates.add(vendorUuid);

      // Gather ALL stalls belonging to this vendor from both local state AND live Supabase
      const matchingStallIds = new Set<string>();
      for (const s of fsStalls) {
        if (
          vendorIdCandidates.has(s.vendorId || '') ||
          vendorIdCandidates.has(s.ownerId || '')
        ) {
          matchingStallIds.add(s.id);
        }
      }
      const remoteStallsRes = await fetchTableRows('stalls');
      if (remoteStallsRes.error) {
        throw new Error(`Failed loading stalls before delete: ${remoteStallsRes.error}`);
      }
      if (!remoteStallsRes.missingTable) {
        for (const row of remoteStallsRes.rows) {
          const normStall = normalizeStallRow(row);
          if (
            normStall.id &&
            (vendorIdCandidates.has(normStall.vendorId || '') ||
              vendorIdCandidates.has(normStall.ownerId || ''))
          ) {
            matchingStallIds.add(normStall.id);
          }
        }
      }

      // 1) Delete the vendor's products FIRST to avoid foreign key errors
      for (const stId of matchingStallIds) {
        await deleteByColumnResilient('products', 'stall_id', stId);
        await deleteByColumnResilient('products', 'stallId', stId);
      }
      const matchingProductIds = fsStallItems
        .filter(
          (si) =>
            matchingStallIds.has(si.stallId) ||
            vendorIdCandidates.has(si.ownerId || '')
        )
        .map((si) => si.id);
      for (const pid of matchingProductIds) {
        await deleteResilient('products', pid);
      }
      await deleteByColumnResilient('products', 'owner_id', cleanVendorId);
      await deleteByColumnResilient('products', 'ownerId', cleanVendorId);
      await deleteByColumnResilient('products', 'vendor_id', cleanVendorId);
      await deleteByColumnResilient('products', 'vendorId', cleanVendorId);

      // 2) Delete the vendor's stall(s) SECOND (verified deleted in Supabase)
      for (const stId of matchingStallIds) {
        await deleteRowConfirmed('stalls', stId);
      }
      await deleteByColumnResilient('stalls', 'vendor_id', cleanVendorId);
      await deleteByColumnResilient('stalls', 'vendorId', cleanVendorId);
      await deleteByColumnResilient('stalls', 'owner_id', cleanVendorId);
      await deleteByColumnResilient('stalls', 'ownerId', cleanVendorId);

      // 3) Delete the vendor/account record THIRD (verified deleted in Supabase — fails loudly on RLS/FK errors)
      await deleteRowConfirmed('vendors', cleanVendorId);

      // 4) Delete linked onboarding request(s) permanently when vendor is permanently deleted
      const normTargetPhone = targetVendor?.phone ? normalizePhone(targetVendor.phone) : '';
      const linkedReqIds = vendorRequests
        .filter(
          (req) =>
            (req.linkedStallId && matchingStallIds.has(req.linkedStallId)) ||
            vendorIdCandidates.has(req.vendorId || '') ||
            vendorIdCandidates.has(req.ownerId || '') ||
            (normTargetPhone && normalizePhone(req.phone) === normTargetPhone)
        )
        .map((r) => r.id);
      for (const reqId of linkedReqIds) {
        await deleteRowConfirmed('vendor_requests', reqId);
      }
      if (linkedReqIds.length > 0) {
        const reqSet = new Set(linkedReqIds);
        setVendorRequests((prev) => prev.filter((r) => !reqSet.has(r.id)));
        const legacyReqs = readLocalJson<VendorOnboardingRequest[]>(LOCAL_VENDOR_REQS_KEY, []);
        if (Array.isArray(legacyReqs) && legacyReqs.length > 0) {
          writeLocalJson(
            LOCAL_VENDOR_REQS_KEY,
            legacyReqs.filter((r) => r && !reqSet.has(r.id))
          );
        }
      }

      // 5) Reload vendors from live Supabase & CONFIRM the vendor does not still exist
      const verifyVendorsRes = await fetchTableRows('vendors');
      if (verifyVendorsRes.error) {
        throw new Error(`Delete verification failed: ${verifyVendorsRes.error}`);
      }
      const stillPresent =
        !verifyVendorsRes.missingTable &&
        verifyVendorsRes.rows.some((row) => {
          const rowId = String(row.id || '').trim();
          return rowId === cleanVendorId || rowId === vendorUuid;
        });
      if (stillPresent) {
        throw new Error(
          `Vendor "${targetVendor?.brandName || cleanVendorId}" still exists in Supabase after delete. Check RLS DELETE policy on "vendors" (run migrations/fix_vendor_delete_rls.sql in Supabase SQL Editor).`
        );
      }

      // 6) Only AFTER Supabase confirms deletion, clear local caches & UI state and refresh from DB
      const localAuth = readLocalJson<Record<string, StoredVendorAuth>>(LOCAL_VENDOR_AUTH_KEY, {});
      let authChanged = false;
      if (localAuth[cleanVendorId]) {
        delete localAuth[cleanVendorId];
        authChanged = true;
      }
      if (targetVendor?.phone) {
        const phoneKey = makeVendorDocId(targetVendor.phone);
        if (localAuth[phoneKey]) {
          delete localAuth[phoneKey];
          authChanged = true;
        }
      }
      if (authChanged) {
        writeLocalJson(LOCAL_VENDOR_AUTH_KEY, localAuth);
      }

      setVendors((prev) => {
        const next = prev.filter((v) => !vendorIdCandidates.has(v.id));
        writeLocalJson(LOCAL_VENDORS_KEY, next);
        return next;
      });
      setFsStalls((prev) => {
        const next = prev.filter(
          (s) =>
            !matchingStallIds.has(s.id) &&
            !vendorIdCandidates.has(s.vendorId || '') &&
            !vendorIdCandidates.has(s.ownerId || '')
        );
        writeLocalJson(LOCAL_STALLS_KEY, next);
        return next;
      });
      setFsStallItems((prev) => {
        const next = prev.filter(
          (si) =>
            !matchingStallIds.has(si.stallId) &&
            !vendorIdCandidates.has(si.ownerId || '')
        );
        writeLocalJson(LOCAL_STALL_ITEMS_KEY, next);
        return next;
      });
      if (currentVendor && vendorIdCandidates.has(currentVendor.id)) {
        setCurrentVendor(null);
        try {
          localStorage.removeItem(VENDOR_SESSION_KEY);
        } catch {
          // ignore
        }
      }
      const nextStallsTrash = { ...trashRegistry.stalls };
      for (const stId of matchingStallIds) delete nextStallsTrash[stId];
      const nextVendorsTrash = { ...trashRegistry.vendors };
      delete nextVendorsTrash[cleanVendorId];
      await persistTrashRegistry({
        stalls: nextStallsTrash,
        vendors: nextVendorsTrash,
        products: trashRegistry.products,
      });

      // Reload strictly from Supabase with allowSeed=false so deleted vendors are never recreated
      await refreshAllSupabaseTables(false);
    },
    [
      isAdmin,
      isAppOwner,
      vendors,
      fsStalls,
      fsStallItems,
      vendorRequests,
      currentVendor,
      trashRegistry,
      persistTrashRegistry,
      refreshAllSupabaseTables,
    ]
  );

  const adminDeleteVendor = useCallback(
    async (vendorId: string) => {
      await executeConfirmedVendorDelete(vendorId);
    },
    [executeConfirmedVendorDelete]
  );

  const permanentlyDeleteVendor = useCallback(
    async (vendorId: string) => {
      await executeConfirmedVendorDelete(vendorId);
    },
    [executeConfirmedVendorDelete]
  );

  // =========================================================================
  // STALLS & MARKETS CRUD (SUPABASE LIVE)
  // =========================================================================

  const saveVendorStall = useCallback(
    async (payload: {
      stallId?: string;
      targetVendorId?: string;
      vendorName: string;
      stallName: string;
      phone: string;
      marketId: string;
      image: string;
      profileImage?: string;
      stallNumber?: string;
      areaName?: string;
      landmark?: string;
      latitude?: number;
      longitude?: number;
      showExactLocation?: boolean;
      isHomeBased?: boolean;
      locationType?: StallLocationType;
      stallLocationType?: 'online' | 'other' | 'physical';
      shopType?: string;
      customLocation?: string;
      customState?: SEState;
      customLga?: string;
      town?: string;
      townOrMarket?: string;
      targetAudienceArea?: DeliveryCoverageLevel;
      pickupAvailable?: boolean;
      pickupLocation?: string;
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
      deliveryNote?: string;
      unlistedMarket?: {
        name: string;
        state: SEState;
        lga: string;
        marketDay: MarketDay;
        location?: string;
      };
      openingHours?: string;
      description: string;
      categories: ItemCategory[];
      planId?: string;
      changePlan?: boolean;
      bankName?: string;
      accountNumber?: string;
      accountName?: string;
    }): Promise<string> => {
      if (!activeActorId) throw new Error('Please log in first to save your stall.');
      if (isPureBuyerSession({ isAdmin, currentVendor, currentBuyer, activeActorId })) {
        throw new Error(BUYER_CANNOT_CHANGE_PICTURE_MSG);
      }

      // Auto-backup stalls & products before changes
      try {
        void fetch('/api/security/backup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            trigger: 'pre-stall-change',
            stalls: fsStalls,
            products: fsStallItems,
          }),
        }).catch(() => {});
      } catch {
        // ignore
      }

      const stallId =
        payload.stallId ||
        `stall_${makeSafeId(payload.stallName || payload.vendorName)}_${Date.now().toString(36).slice(-4)}`;
      const existing = stalls.find((s) => s.id === stallId);

      // Prevent duplicate stall creation by normalized phone number
      if (!existing) {
        const cleanNewPhone = normalizeVendorPhone(payload.phone || '');
        if (cleanNewPhone && cleanNewPhone.length >= 10) {
          const dupPhoneStall = stalls.find(
            (s) =>
              !s.isDeleted &&
              s.status !== 'archived' &&
              normalizeVendorPhone(s.phone || '') === cleanNewPhone
          );
          if (dupPhoneStall) {
            throw new Error(
              `A stall already exists with phone number ${payload.phone} ("${dupPhoneStall.stallName}"). Please edit that existing stall instead of creating a duplicate.`
            );
          }
        }
      }

      if (existing) {
        const perm = canVendorOrAdminEditStall({
          isAdmin: isAdmin || isAppOwner,
          currentVendor,
          currentBuyer,
          activeActorId,
          stall: existing,
        });
        if (!perm.allowed) {
          throw new Error(perm.reason || VENDOR_OWN_STALL_ONLY_MSG);
        }
      }

      if (!isAdmin && !isAppOwner && currentVendor?.status === 'suspended') {
        throw new Error('Your vendor account is suspended. Only verified active Vendors or Admin can update stalls.');
      }

      // Enforce strict vendor ownership & guard against Admin IDs triggering stalls_vendor_id_fkey
      const adminOnlyActorIds = new Set<string>(managedAdmins.map((a) => a.id));
      const isAdminActorId = (candidateId: string): boolean => {
        const clean = candidateId.trim();
        if (!clean) return false;
        if (clean.startsWith('adm_')) return true;
        if (adminOnlyActorIds.has(clean)) return true;
        if (vendors.some((v) => v.id === clean && v.role === 'admin')) return true;
        if ((isAdmin || isAppOwner) && clean === activeActorId && currentVendor?.id !== clean) {
          return true;
        }
        return false;
      };

      const isAdminContext = isAdmin || isAppOwner;
      let candidateVendorId = '';

      if (isAdminContext) {
        candidateVendorId = (
          payload.targetVendorId ||
          existing?.vendorId ||
          existing?.ownerId ||
          (existing ? `vnd_${makeSafeId(existing.phone || existing.vendorName || stallId)}` : '')
        ).trim();
        if (!candidateVendorId) {
          throw new Error('Please select a vendor first');
        }
        if (isAdminActorId(candidateVendorId)) {
          if (existing) {
            candidateVendorId = `vnd_${makeSafeId(existing.phone || existing.vendorName || stallId)}`;
          } else {
            throw new Error(
              'Admin ID cannot be used as vendor_id. Please select a vendor from the vendors list.'
            );
          }
        }
      } else {
        if (!currentVendor || currentVendor.role !== 'vendor') {
          throw new Error('Please log in as a Vendor to create or edit your stall.');
        }
        if (
          payload.targetVendorId &&
          payload.targetVendorId.trim() &&
          payload.targetVendorId.trim() !== currentVendor.id
        ) {
          throw new Error(VENDOR_OWN_STALL_ONLY_MSG);
        }
        candidateVendorId = (existing?.vendorId || currentVendor.id).trim();
        if (!candidateVendorId || isAdminActorId(candidateVendorId)) {
          throw new Error('Valid vendor account is required to save a stall.');
        }
      }

      const matchedVendorObj =
        vendors.find((v) => v.role !== 'admin' && v.id === candidateVendorId) ||
        (!isAdminContext
          ? currentVendor
          : existing
            ? {
                id: candidateVendorId,
                fullName: (payload.vendorName || existing.vendorName || 'Market Vendor').trim(),
                displayName: (payload.stallName || existing.stallName || existing.vendorName || 'Market Stall').trim(),
                brandName: (payload.stallName || existing.brandName || existing.stallName || 'Market Stall').trim(),
                phone: normalizeVendorPhone(payload.phone || existing.phone || ''),
                role: 'vendor' as const,
                status: 'active' as const,
                ownerId: candidateVendorId,
              }
            : null);

      const confirmedVendorDbId = await ensureVendorExistsInSupabase(
        candidateVendorId,
        matchedVendorObj
      );
      if (!confirmedVendorDbId) {
        throw new Error(
          'Selected vendor was not found in the Supabase vendors table. Please select or create the vendor first.'
        );
      }

      // Enforce live plan maxStalls when a non-admin vendor creates a NEW stall
      if (!existing && !isAdminContext) {
        const vendorStallCount = stalls.filter(
          (s) =>
            !s.isDeleted &&
            (s.vendorId === confirmedVendorDbId || s.ownerId === confirmedVendorDbId)
        ).length;
        const activeSub = vendorPlans.find(
          (p) => p.ownerId === confirmedVendorDbId && p.status === 'active'
        );
        const liveStatus = computeVendorPlanStatus(
          matchedVendorObj || currentVendor,
          activeSub,
          Date.now(),
          vendorPlanDefinitionsRef.current
        );
        if (liveStatus.maxStalls >= 0 && vendorStallCount >= liveStatus.maxStalls) {
          throw new Error(
            `Your ${liveStatus.plan.name} plan allows a maximum of ${liveStatus.maxStalls} ${
              liveStatus.maxStalls === 1 ? 'stall' : 'stalls'
            }. Upgrade your plan to add more stalls.`
          );
        }
      }

      // Only update vendor plan / restart expiry when creating a new stall OR when admin deliberately changes the plan.
      const existingPlanCandidates = [
        existing?.planId,
        existing?.plan,
        matchedVendorObj?.currentPlan,
        matchedVendorObj?.plan,
      ]
        .map((c) => (typeof c === 'string' ? c.trim() : ''))
        .filter((c) => isMeaningfulPlanId(c));
      const existingPlanIdForStall = existingPlanCandidates[0] || '';
      const requestedPlanId = (payload.planId || '').trim();
      const shouldApplyPlanChange = Boolean(
        requestedPlanId &&
          (!existing || (payload.changePlan === true && requestedPlanId !== existingPlanIdForStall))
      );
      let appliedPlanMeta: {
        plan: string;
        planId: string;
        planName: string;
        planStartedAt: number;
        planExpiresAt: number;
      } | null = null;
      if (shouldApplyPlanChange) {
        const planDef = getPlanFromCatalog(vendorPlanDefinitions, requestedPlanId);
        const startedAtMs = Date.now();
        const nextExpiresAt = startedAtMs + planDef.durationHours * 3600000;
        appliedPlanMeta = {
          plan: planDef.id,
          planId: planDef.id,
          planName: planDef.name,
          planStartedAt: startedAtMs,
          planExpiresAt: nextExpiresAt,
        };
        await updateResilient('vendors', confirmedVendorDbId, {
          currentPlan: planDef.id,
          current_plan: planDef.id,
          plan: planDef.id,
          planId: planDef.id,
          plan_id: planDef.id,
          planExpiresAt: nextExpiresAt,
          plan_expires_at: nextExpiresAt,
          productLimit: planDef.productLimit,
          product_limit: planDef.productLimit,
        }).catch(() => {});
        const stallSub: VendorPlanSubscription = {
          id: `sub_${confirmedVendorDbId}_${planDef.id}`,
          planId: planDef.id,
          planName: planDef.name,
          planPrice: planDef.priceDisplay,
          brandName: payload.stallName || payload.vendorName,
          status: 'active',
          planExpiresAt: nextExpiresAt,
          productLimit: planDef.productLimit,
          ownerId: confirmedVendorDbId,
        };
        setVendorPlans((prev) => [stallSub, ...prev.filter((p) => p.ownerId !== confirmedVendorDbId)]);
        setVendors((prev) =>
          prev.map((v) =>
            v.id === confirmedVendorDbId
              ? {
                  ...v,
                  currentPlan: planDef.id,
                  plan: planDef.id,
                  planExpiresAt: nextExpiresAt,
                  productLimit: planDef.productLimit,
                }
              : v
          )
        );
      }

      let marketId = payload.marketId;
      let marketObj = markets.find((m) => m.id === marketId);

      // Handle unlisted market creation as pending/active market (never modifies existing market cover pictures)
      if (payload.unlistedMarket && payload.unlistedMarket.name.trim()) {
        const um = payload.unlistedMarket;
        const candidateId = `mkt_${makeSafeId(um.name)}_${Date.now().toString(36).slice(-4)}`;
        const newMktId = markets.some((m) => m.id === candidateId)
          ? `${candidateId}_${Math.random().toString(36).slice(2, 5)}`
          : candidateId;
        const newMkt: Market = {
          id: newMktId,
          name: um.name.trim(),
          town: um.name.trim(),
          state: um.state,
          lga: um.lga || STATE_LGAS[um.state]?.[0] || 'Awka South',
          marketDay: um.marketDay || 'Eke',
          marketDays: [um.marketDay || 'Eke'],
          location: um.location?.trim() || um.name.trim(),
          status: isAdminContext ? 'active' : 'pending',
          ownerId: confirmedVendorDbId,
        };
        await upsertResilient('markets', serializeMarketRow(newMkt));
        setFsMarkets((prev) => [newMkt, ...prev.filter((m) => m.id !== newMktId)]);
        marketId = newMktId;
        marketObj = newMkt;
      }

      const isOnlineStallPayload =
        payload.stallLocationType === 'online' ||
        payload.locationType === 'online_only' ||
        payload.marketId === '__online_stall__' ||
        payload.marketId === '__online_only__';
      const isHomeShopPayload =
        payload.locationType === 'home_shop' ||
        Boolean(payload.isHomeBased) ||
        payload.marketId === '__home_shop__';
      const isOtherMarketPayload =
        payload.stallLocationType === 'other' ||
        payload.marketId === '__other_market__';
      const cleanCustomLocation = (payload.customLocation || payload.areaName || '').trim();
      const state: SEState =
        payload.customState || marketObj?.state || 'Anambra';
      const lga =
        payload.customLga ||
        marketObj?.lga ||
        STATE_LGAS[state]?.[0] ||
        'Awka South';
      const resolvedTown =
        (payload.town || '').trim() ||
        marketObj?.town ||
        (payload.townOrMarket || '').trim() ||
        lga;
      const marketName = isOnlineStallPayload
        ? cleanCustomLocation || 'Online Stall - Delivery / Events'
        : isOtherMarketPayload
          ? cleanCustomLocation || payload.townOrMarket || 'Custom Location'
          : isHomeShopPayload
            ? 'Home Shop'
            : marketObj?.name || payload.townOrMarket || 'Eke Awka Market';
      const marketDay = marketObj?.marketDay || 'Eke';
      const resolvedMarketId =
        isOnlineStallPayload || isOtherMarketPayload || isHomeShopPayload
          ? ''
          : marketId || 'mkt_eke_awka';
      const resolvedStallLocationType: Stall['stallLocationType'] = isOnlineStallPayload
        ? 'online'
        : isOtherMarketPayload
          ? 'other'
          : 'physical';

      const nowMs = Date.now();
      const safeOwnerId =
        existing?.ownerId && !isAdminActorId(existing.ownerId)
          ? existing.ownerId
          : confirmedVendorDbId;

      const resolvedRealVendorName = (payload.vendorName || '').trim().slice(0, 80);
      if (!resolvedRealVendorName || isInvalidDisplayName(resolvedRealVendorName)) {
        throw new Error('Real Name is required');
      }
      const rawBrandOrStall = (payload.stallName || '').trim().slice(0, 100);
      if (rawBrandOrStall && isInvalidDisplayName(rawBrandOrStall)) {
        throw new Error('Brand Name cannot be an email address or phone number.');
      }
      const resolvedStoreName = rawBrandOrStall || resolvedRealVendorName;
      const stallHasDistinctBrand =
        Boolean(rawBrandOrStall) &&
        rawBrandOrStall.toLowerCase() !== resolvedRealVendorName.toLowerCase();

      const bankFieldsProvided =
        payload.bankName !== undefined ||
        payload.accountNumber !== undefined ||
        payload.accountName !== undefined;
      const cleanBankName = bankFieldsProvided
        ? (payload.bankName || '').trim()
        : existing?.bankName || '';
      const cleanAcctNum = bankFieldsProvided
        ? cleanAccountDigits(payload.accountNumber)
        : cleanAccountDigits(existing?.accountNumber);
      const cleanAcctName = bankFieldsProvided
        ? (payload.accountName || '').trim()
        : existing?.accountName || '';
      if (cleanAcctNum && isOwnerSafePayAccount(cleanAcctNum, paymentSettings.accountNumber)) {
        throw new Error("Enter the vendor's own account number, not the EGO OLE SafePay account.");
      }

      const isAdminSaving = isAdmin || isAppOwner;
      const incomingCoverClean = (payload.image || '').trim();
      const incomingProfileClean = (payload.profileImage || '').trim();
      const incomingPhoneNorm = normalizeVendorPhone(payload.phone || '');
      const incomingStallNumLower = (payload.stallNumber || '').trim().toLowerCase();
      if (!existing) {
        const normalizedCandidateName = sanitizePlainText(resolvedStoreName, 120).toLowerCase();
        const duplicateStall = stalls.find((s) => {
          if (s.isDeleted || s.status === 'archived') return false;
          const sameName = (s.stallName || '').trim().toLowerCase() === normalizedCandidateName;
          const samePhone =
            Boolean(incomingPhoneNorm) &&
            normalizeVendorPhone(s.phone || '') === incomingPhoneNorm;
          const sameMarket =
            (s.marketId || '') === resolvedMarketId ||
            (s.marketName || '').trim().toLowerCase() === marketName.trim().toLowerCase();
          const sameStallNumber =
            Boolean(incomingStallNumLower) &&
            (s.stallNumber || '').trim().toLowerCase() === incomingStallNumLower;
          const sameCover = Boolean(incomingCoverClean) && (s.image || '').trim() === incomingCoverClean;
          const sameProfile =
            Boolean(incomingProfileClean) && (s.profileImage || '').trim() === incomingProfileClean;
          if (sameName && (sameMarket || samePhone || sameCover || sameProfile)) {
            return true;
          }
          if (samePhone && sameMarket && (sameStallNumber || (s.vendorName || '').trim().toLowerCase() === resolvedRealVendorName.toLowerCase())) {
            return true;
          }
          return false;
        });
        if (duplicateStall) {
          throw new Error(
            `Stall "${duplicateStall.stallName}" already exists (${duplicateStall.marketName}). Duplicate stalls are not allowed.`
          );
        }
      }

      const cleanStall: Stall = {
        id: stallId,
        slug: existing?.slug || makeStallSlug(resolvedStoreName, stallId),
        vendorId: confirmedVendorDbId,
        vendorName: resolvedRealVendorName,
        stallName: resolvedStoreName,
        brandName: stallHasDistinctBrand ? rawBrandOrStall : undefined,
        phone: (payload.phone || '').trim().slice(0, 20),
        bankName: bankFieldsProvided ? cleanBankName : existing?.bankName,
        accountNumber: bankFieldsProvided ? cleanAcctNum : existing?.accountNumber,
        accountName: bankFieldsProvided ? cleanAcctName : existing?.accountName,
        marketId: resolvedMarketId,
        marketName,
        state,
        lga,
        town: resolvedTown,
        marketDay,
        image:
          payload.image !== undefined
            ? payload.image.trim()
            : existing
              ? (existing.image || '').trim()
              : '',
        profileImage:
          payload.profileImage !== undefined
            ? payload.profileImage.trim()
            : existing?.profileImage || '',
        stallNumber:
          payload.stallNumber !== undefined
            ? payload.stallNumber.trim() || undefined
            : existing?.stallNumber || undefined,
        areaName: cleanCustomLocation || payload.areaName?.trim() || payload.stallNumber?.trim() || existing?.areaName || '',
        landmark: payload.landmark?.trim() || existing?.landmark || '',
        latitude: payload.latitude ?? existing?.latitude,
        longitude: payload.longitude ?? existing?.longitude,
        showExactLocation: payload.showExactLocation ?? existing?.showExactLocation ?? false,
        isHomeBased: isHomeShopPayload,
        locationType: isOnlineStallPayload
          ? 'online_only'
          : isHomeShopPayload
            ? 'home_shop'
            : payload.locationType || 'in_market',
        stallLocationType: resolvedStallLocationType,
        shopType: payload.shopType?.trim() || (isOnlineStallPayload ? 'Online Vendor' : existing?.shopType),
        customLocation: isOnlineStallPayload || isOtherMarketPayload ? cleanCustomLocation : undefined,
        openingHours:
          payload.openingHours !== undefined
            ? payload.openingHours.trim().slice(0, 120) || undefined
            : existing?.openingHours,
        description: (payload.description || '').trim().slice(0, 500),
        categories: Array.isArray(payload.categories)
          ? payload.categories
              .map((c) => categoryDirectory.resolveEffectiveCategory(String(c).trim()))
              .filter(Boolean)
          : [],
        approvalStatus: isAdminSaving
          ? existing?.approvalStatus || 'approved'
          : existing?.approvalStatus === 'rejected'
            ? 'pending'
            : existing?.approvalStatus || 'pending',
        rejectionReason:
          !isAdminSaving && existing?.approvalStatus === 'rejected'
            ? ''
            : existing?.rejectionReason,
        pictureHidden: existing?.pictureHidden || false,
        townOrMarket: resolvedTown || cleanCustomLocation || payload.townOrMarket?.trim() || marketName,
        targetAudienceArea: payload.targetAudienceArea || existing?.targetAudienceArea,
        pickupAvailable: payload.pickupAvailable !== false,
        pickupLocation: payload.pickupLocation?.trim() || cleanCustomLocation || existing?.pickupLocation || marketName,
        offersDelivery:
          payload.offersDelivery !== undefined
            ? Boolean(payload.offersDelivery)
            : existing?.offersDelivery ??
              Boolean(
                payload.deliveryInMarketEnabled ||
                  payload.deliveryInTownEnabled ||
                  payload.deliveryInLgaEnabled ||
                  payload.deliveryInStateEnabled ||
                  payload.deliveryOtherSEEnabled
              ),
        deliveryFee:
          payload.deliveryFee !== undefined
            ? payload.deliveryFee === null
              ? null
              : Math.max(0, Math.round(Number(payload.deliveryFee) || 0))
            : existing?.deliveryFee ?? null,
        deliveryAreas:
          payload.deliveryAreas !== undefined
            ? payload.deliveryAreas.trim() || undefined
            : existing?.deliveryAreas,
        estimatedDeliveryTime:
          payload.estimatedDeliveryTime !== undefined
            ? payload.estimatedDeliveryTime.trim() || undefined
            : existing?.estimatedDeliveryTime,
        deliveryInMarketEnabled: Boolean(payload.deliveryInMarketEnabled),
        deliveryInMarketFee:
          payload.deliveryInMarketFee === null || payload.deliveryInMarketFee === undefined
            ? null
            : Math.max(0, Math.round(Number(payload.deliveryInMarketFee) || 0)),
        deliveryInTownEnabled: Boolean(
          payload.deliveryInTownEnabled ??
            (payload.offersDelivery &&
              !payload.deliveryInMarketEnabled &&
              !payload.deliveryInLgaEnabled &&
              !payload.deliveryInStateEnabled &&
              !payload.deliveryOtherSEEnabled)
        ),
        deliveryInTownFee: (() => {
          const raw =
            payload.deliveryInTownFee !== undefined ? payload.deliveryInTownFee : payload.deliveryFee;
          return raw === null || raw === undefined
            ? null
            : Math.max(0, Math.round(Number(raw) || 0));
        })(),
        deliveryInLgaEnabled: Boolean(payload.deliveryInLgaEnabled),
        deliveryInLgaFee:
          payload.deliveryInLgaFee === null || payload.deliveryInLgaFee === undefined
            ? null
            : Math.max(0, Math.round(Number(payload.deliveryInLgaFee) || 0)),
        deliveryInStateEnabled: Boolean(payload.deliveryInStateEnabled),
        deliveryInStateFee:
          payload.deliveryInStateFee === null || payload.deliveryInStateFee === undefined
            ? null
            : Math.max(0, Math.round(Number(payload.deliveryInStateFee) || 0)),
        deliveryOtherSEEnabled: Boolean(payload.deliveryOtherSEEnabled),
        deliveryOtherSEFee:
          payload.deliveryOtherSEFee === null || payload.deliveryOtherSEFee === undefined
            ? null
            : Math.max(0, Math.round(Number(payload.deliveryOtherSEFee) || 0)),
        deliveryNote: payload.deliveryNote?.trim() || '',
        status: isAdminSaving
          ? existing?.status || 'active'
          : !existing || existing.approvalStatus === 'rejected'
            ? 'pending'
            : existing.status || 'pending',
        isActive: isAdminSaving
          ? typeof existing?.isActive === 'boolean'
            ? existing.isActive && (existing?.status || 'active') === 'active'
            : (existing?.status || 'active') === 'active'
          : !existing || existing.approvalStatus === 'rejected'
            ? false
            : existing.approvalStatus === 'approved' && existing.status === 'active' && existing.isActive !== false,
        // Preserve existing plan/subscription & verification metadata unless deliberately changed
        ...(appliedPlanMeta
          ? appliedPlanMeta
          : {
              ...(existing?.plan ? { plan: existing.plan } : {}),
              ...(existing?.planId ? { planId: existing.planId } : {}),
              ...(existing?.planName ? { planName: existing.planName } : {}),
              ...(existing?.planStartedAt ? { planStartedAt: existing.planStartedAt } : {}),
              ...(existing?.planExpiresAt ? { planExpiresAt: existing.planExpiresAt } : {}),
            }),
        ...(existing?.kycStatus ? { kycStatus: existing.kycStatus } : {}),
        ...(existing?.kycVerified !== undefined ? { kycVerified: existing.kycVerified } : {}),
        ...(existing?.ninLast4 ? { ninLast4: existing.ninLast4 } : {}),
        ...(existing?.shopPhotoUrl ? { shopPhotoUrl: existing.shopPhotoUrl } : {}),
        ...(existing?.phoneVerified !== undefined ? { phoneVerified: existing.phoneVerified } : {}),
        ownerId: safeOwnerId,
        updatedAtMs: nowMs,
      };

      writeLocalStallCoverageMeta(cleanStall);

      // Save to Supabase database FIRST so all users worldwide receive verified data
      await ensureTableColumnsLoaded('stalls');
      const savedRows = await upsertResilient('stalls', serializeStallRow(cleanStall));
      if (savedRows.length === 0) {
        throw new Error('Supabase did not confirm saving your stall. Check "stalls" table columns and RLS policy.');
      }
      const normalizedSaved = normalizeStallRow(savedRows[0]);
      const confirmedStall: Stall = {
        ...cleanStall,
        ...normalizedSaved,
        slug: cleanStall.slug,
        vendorId: confirmedVendorDbId,
        vendorName: cleanStall.vendorName,
        stallName: cleanStall.stallName,
        brandName: cleanStall.brandName,
        phone: cleanStall.phone,
        marketId: cleanStall.marketId,
        marketName: cleanStall.marketName,
        state: cleanStall.state,
        lga: cleanStall.lga,
        town: cleanStall.town,
        stallNumber: cleanStall.stallNumber,
        openingHours: cleanStall.openingHours || normalizedSaved.openingHours,
        description: cleanStall.description || normalizedSaved.description,
        image: payload.image !== undefined ? cleanStall.image : normalizedSaved.image || cleanStall.image,
        profileImage:
          payload.profileImage !== undefined
            ? cleanStall.profileImage
            : normalizedSaved.profileImage || cleanStall.profileImage,
        categories: cleanStall.categories,
        bankName: cleanStall.bankName,
        accountNumber: cleanStall.accountNumber,
        accountName: cleanStall.accountName,
        targetAudienceArea: cleanStall.targetAudienceArea,
        offersDelivery: cleanStall.offersDelivery,
        deliveryInMarketEnabled: cleanStall.deliveryInMarketEnabled,
        deliveryInMarketFee: cleanStall.deliveryInMarketFee,
        deliveryInTownEnabled: cleanStall.deliveryInTownEnabled,
        deliveryInTownFee: cleanStall.deliveryInTownFee,
        deliveryInLgaEnabled: cleanStall.deliveryInLgaEnabled,
        deliveryInLgaFee: cleanStall.deliveryInLgaFee,
        deliveryInStateEnabled: cleanStall.deliveryInStateEnabled,
        deliveryInStateFee: cleanStall.deliveryInStateFee,
        deliveryOtherSEEnabled: cleanStall.deliveryOtherSEEnabled,
        deliveryOtherSEFee: cleanStall.deliveryOtherSEFee,
        marketDay: cleanStall.marketDay,
        status: cleanStall.status,
        isActive: cleanStall.isActive,
        approvalStatus: cleanStall.approvalStatus,
        plan: appliedPlanMeta ? appliedPlanMeta.plan : existing?.plan || normalizedSaved.plan,
        planId: appliedPlanMeta ? appliedPlanMeta.planId : existing?.planId || normalizedSaved.planId,
        planName: appliedPlanMeta ? appliedPlanMeta.planName : existing?.planName || normalizedSaved.planName,
        planStartedAt: appliedPlanMeta
          ? appliedPlanMeta.planStartedAt
          : existing?.planStartedAt || normalizedSaved.planStartedAt,
        planExpiresAt: appliedPlanMeta
          ? appliedPlanMeta.planExpiresAt
          : existing?.planExpiresAt || normalizedSaved.planExpiresAt,
        ownerId: safeOwnerId,
        updatedAtMs: nowMs,
      };
      writeLocalStallCoverageMeta(confirmedStall);
      if (payload.image?.trim() && (confirmedStall.image || '').trim() !== payload.image.trim()) {
        throw new Error(
          'Stall row saved, but cover image column (cover_image_url / image_url) did not persist in Supabase.'
        );
      }
      if (payload.profileImage?.trim() && (confirmedStall.profileImage || '').trim() !== payload.profileImage.trim()) {
        throw new Error(
          'Stall row saved, but profile image column (profile_image_url) did not persist in Supabase.'
        );
      }

      // Link stall_id (& optional bank details) back onto vendors table best-effort
      const vendorSyncPatch: Record<string, unknown> = {
        stall_id: confirmedStall.id,
        stallId: confirmedStall.id,
      };
      if (bankFieldsProvided) {
        vendorSyncPatch.bank_name = cleanBankName;
        vendorSyncPatch.bankName = cleanBankName;
        vendorSyncPatch.account_number = cleanAcctNum;
        vendorSyncPatch.accountNumber = cleanAcctNum;
        vendorSyncPatch.account_name = cleanAcctName;
        vendorSyncPatch.accountName = cleanAcctName;
        try {
          const bankMap = readLocalJson<Record<string, VendorPayoutBankDetails>>(LOCAL_VENDOR_PAYOUT_BANKS_KEY, {});
          if (cleanBankName && cleanAcctNum.length >= 10 && cleanAcctName) {
            const bankEntry: VendorPayoutBankDetails = {
              bankName: cleanBankName,
              accountNumber: cleanAcctNum,
              accountName: cleanAcctName,
              updatedAtMs: nowMs,
            };
            bankMap[confirmedStall.id] = bankEntry;
            bankMap[confirmedVendorDbId] = bankEntry;
            if (safeOwnerId) bankMap[safeOwnerId] = bankEntry;
          } else {
            delete bankMap[confirmedStall.id];
            delete bankMap[confirmedVendorDbId];
            if (safeOwnerId) delete bankMap[safeOwnerId];
          }
          writeLocalJson(LOCAL_VENDOR_PAYOUT_BANKS_KEY, bankMap);
        } catch {
          // ignore
        }
      }
      updateResilient('vendors', confirmedVendorDbId, vendorSyncPatch).catch(() => {});

      setVendors((prev) => {
        const next = prev.map((v) =>
          v.id === confirmedVendorDbId
            ? {
                ...v,
                stallId: confirmedStall.id,
                ...(bankFieldsProvided
                  ? {
                      bankName: cleanBankName || undefined,
                      accountNumber: cleanAcctNum || undefined,
                      accountName: cleanAcctName || undefined,
                    }
                  : {}),
              }
            : v
        );
        writeLocalJson(LOCAL_VENDORS_KEY, next);
        return next;
      });

      setFsStalls((prev) => {
        const next = prev.some((s) => s.id === confirmedStall.id)
          ? prev.map((s) => (s.id === confirmedStall.id ? confirmedStall : s))
          : [confirmedStall, ...prev];
        writeLocalJson(LOCAL_STALLS_KEY, next);
        return next;
      });

      try {
        await refreshStallsFromSupabase();
      } catch {
        // state & localStorage already reflect confirmed Supabase row
      }

      if (!isAdminSaving && existing?.approvalStatus === 'rejected') {
        const linkedRejReq = vendorRequests.find(
          (r) =>
            r.status === 'rejected' &&
            (r.linkedStallId === confirmedStall.id || r.vendorId === confirmedStall.vendorId)
        );
        if (linkedRejReq) {
          const reopenedReq: VendorOnboardingRequest = {
            ...linkedRejReq,
            status: 'pending',
            marketOrStall: confirmedStall.stallName,
            marketName: confirmedStall.marketName,
            whatTheySell: confirmedStall.description || linkedRejReq.whatTheySell,
            rejectionReason: undefined,
            reviewedBy: undefined,
          };
          void upsertFinancialRecordStrict('vendor_requests', serializeVendorRequestRow(reopenedReq)).catch(
            () => {}
          );
          setVendorRequests((prev) =>
            prev.map((r) => (r.id === reopenedReq.id ? reopenedReq : r))
          );
        }
        emitAppNotification({
          id: `notif_vreq_resubmit_${confirmedStall.id}_${Date.now().toString(36)}`,
          type: 'vendor_application',
          title: 'Vendor Application Resubmitted',
          message: `New vendor application: ${confirmedStall.stallName}, ${confirmedStall.marketName}, Plan: ${confirmedStall.planName || 'Selected Plan'}, Phone: ${confirmedStall.phone}`,
          vendorId: confirmedStall.vendorId,
          vendorName: confirmedStall.stallName,
          vendorPhoto: confirmedStall.profileImage || confirmedStall.image,
          vendorPhone: confirmedStall.phone,
          stallId: confirmedStall.id,
          stallSlug: confirmedStall.slug,
          stallLocation: `${confirmedStall.marketName}, ${confirmedStall.state}`,
          marketId: confirmedStall.marketId,
          marketName: confirmedStall.marketName,
          marketDay: confirmedStall.marketDay,
          targetRole: 'admin',
          relatedId: confirmedStall.id,
          linkUrl: '/ego-ole-owner-2026?tab=vendors',
          dedupeKey: `vendor_app_resubmit_${confirmedStall.id}_${confirmedStall.updatedAtMs || Date.now()}`,
          sendPush: true,
        });
      }

      if (!existing && isAdminSaving) {
        emitAppNotification({
          type: 'new_vendor',
          title: `New Vendor: ${confirmedStall.stallName}`,
          message: `Now open at ${confirmedStall.marketName}, ${confirmedStall.state}.`,
          vendorId: confirmedStall.vendorId,
          vendorName: confirmedStall.stallName,
          vendorPhoto: confirmedStall.profileImage || confirmedStall.image,
          vendorPhone: confirmedStall.phone,
          stallId: confirmedStall.id,
          stallSlug: confirmedStall.slug,
          stallLocation: formatStallLocationLabel(confirmedStall),
          marketId: confirmedStall.marketId,
          marketName: confirmedStall.marketName,
          marketDay: confirmedStall.marketDay,
        });
        // Template 5: Auto-send New Stall Opened (Stall/Brand Name only)
        void sendAutomatedTemplatePush({
          templateNumber: 5,
          state: confirmedStall.state,
          stallName: confirmedStall.stallName,
          marketName: confirmedStall.marketName,
          marketType:
            confirmedStall.stallLocationType === 'online' ? 'Online' : 'Physical Market',
          marketLocation: confirmedStall.customLocation || confirmedStall.marketName,
          url: confirmedStall.slug ? `/stall/${confirmedStall.slug}` : '/stalls',
          dedupeKey: `stall_open_${confirmedStall.id}`,
        });
      }

      return confirmedStall.id;
    },
    [
      activeActorId,
      markets,
      isAdmin,
      isAppOwner,
      stalls,
      vendors,
      managedAdmins,
      currentVendor,
      currentBuyer,
      categoryDirectory,
      emitAppNotification,
      refreshStallsFromSupabase,
      vendorPlanDefinitions,
      paymentSettings.accountNumber,
    ]
  );

  const updateStallPictures = useCallback(
    async (payload: { stallId: string; image: string; profileImage: string }) => {
      if (!activeActorId) throw new Error('Please log in first.');
      if (isPureBuyerSession({ isAdmin: isAdmin || isAppOwner, currentVendor, currentBuyer, activeActorId })) {
        throw new Error(BUYER_CANNOT_CHANGE_PICTURE_MSG);
      }
      const target = stalls.find((s) => s.id === payload.stallId);
      if (!target) throw new Error('Stall not found.');
      const perm = canVendorOrAdminEditStall({
        isAdmin: isAdmin || isAppOwner,
        currentVendor,
        currentBuyer,
        activeActorId,
        stall: target,
      });
      if (!perm.allowed) {
        throw new Error(perm.reason || VENDOR_OWN_STALL_ONLY_MSG);
      }
      const nowMs = Date.now();
      const nextImage =
        payload.image !== undefined ? payload.image.trim() : (target.image || '').trim();
      const nextProfile =
        payload.profileImage !== undefined
          ? payload.profileImage.trim()
          : (target.profileImage || '').trim();
      const nextStall: Stall = {
        ...target,
        image: nextImage,
        profileImage: nextProfile,
        updatedAtMs: nowMs,
      };

      const candidateVendorId = (target.vendorId || target.ownerId || '').trim();
      if (candidateVendorId && candidateVendorId !== 'seed_vendor' && !candidateVendorId.startsWith('adm_')) {
        const matchedVendor = vendors.find((v) => v.role !== 'admin' && v.id === candidateVendorId);
        await ensureVendorExistsInSupabase(
          candidateVendorId,
          matchedVendor || {
            id: candidateVendorId,
            fullName: target.vendorName || 'Market Vendor',
            displayName: target.stallName || target.vendorName || 'Market Stall',
            brandName: target.brandName || target.stallName || 'Market Stall',
            phone: target.phone || '',
            role: 'vendor',
            status: 'active',
            ownerId: candidateVendorId,
          }
        ).catch(() => null);
      }

      writeLocalStallCoverageMeta(nextStall);
      const savedRows = await upsertResilient('stalls', serializeStallRow(nextStall));
      if (savedRows.length === 0) {
        throw new Error('Supabase did not store stall picture. Verify "stalls" table columns and RLS policy.');
      }
      const returnedNormalized = normalizeStallRow(savedRows[0]);
      if (payload.image && (returnedNormalized.image || '').trim() !== payload.image.trim()) {
        throw new Error(
          'Supabase saved the stall row, but did not save cover_image_url / image_url. Ensure your Supabase "stalls" table has cover_image_url and image_url columns.'
        );
      }
      if (payload.profileImage && (returnedNormalized.profileImage || '').trim() !== payload.profileImage.trim()) {
        throw new Error(
          'Supabase saved the stall row, but did not save profile_image_url. Ensure your Supabase "stalls" table has a profile_image_url column.'
        );
      }

      setFsStalls((prev) => {
        const next = prev.some((s) => s.id === target.id)
          ? prev.map((s) => (s.id === target.id ? nextStall : s))
          : [nextStall, ...prev];
        writeLocalJson(LOCAL_STALLS_KEY, next);
        return next;
      });

      try {
        await refreshStallsFromSupabase();
      } catch {
        // local state & localStorage already reflect confirmed picture update
      }
    },
    [activeActorId, stalls, vendors, currentVendor, currentBuyer, isAdmin, isAppOwner, refreshStallsFromSupabase]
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
      if (!isAdmin) throw new Error(ONLY_ADMIN_CAN_CHANGE_MSG);
      const existing = fsMarkets.find((m) => m.id === marketId) || markets.find((m) => m.id === marketId);
      if (!existing) throw new Error('Market not found.');
      const updated: Market = {
        ...existing,
        ...edits,
        status: 'active',
        updatedBy: activeActorId || SUPER_ADMIN_EMAIL,
      };
      await upsertResilient('markets', serializeMarketRow(updated));
      setFsMarkets((prev) => prev.map((m) => (m.id === marketId ? updated : m)));
    },
    [isAdmin, fsMarkets, markets, activeActorId]
  );

  const updateAdminMarket = useCallback(
    async (
      marketId: string,
      updates: {
        name: string;
        market_name?: string;
        town?: string;
        state: SEState;
        lga: string;
        address?: string;
        latitude?: number;
        longitude?: number;
        marketDays: MarketDay[];
        isDaily: boolean;
        location: string;
        image?: string;
        gallery?: string[];
      }
    ): Promise<Market> => {
      if (!isAdmin) throw new Error(ONLY_ADMIN_CAN_CHANGE_MSG);
      const existing = markets.find((m) => m.id === marketId) || fsMarkets.find((m) => m.id === marketId);
      const nextImage =
        updates.image !== undefined ? updates.image.trim() : (existing?.image || '').trim();
      const updatedTown = updates.town?.trim() || existing?.town || resolveMarketTown(existing);
      const updated: Market = {
        id: marketId,
        name: updates.name.trim(),
        market_name: updates.market_name?.trim() || updates.name.trim(),
        town: updatedTown,
        city: existing?.city,
        state: updates.state,
        lga: updates.lga.trim(),
        marketDay: updates.marketDays[0] || existing?.marketDay || 'Eke',
        marketDays: updates.marketDays.length > 0 ? updates.marketDays : ['Eke'],
        isDaily: updates.isDaily,
        address: updates.address?.trim() || updates.location.trim(),
        location: updates.location.trim(),
        latitude: updates.latitude ?? existing?.latitude,
        longitude: updates.longitude ?? existing?.longitude,
        image: nextImage || undefined,
        imageUrl: nextImage || undefined,
        coverImage: nextImage || undefined,
        gallery: updates.gallery !== undefined ? updates.gallery : existing?.gallery,
        status: 'active',
        ownerId: existing?.ownerId || activeActorId || SUPER_ADMIN_EMAIL,
        updatedBy: activeActorId || SUPER_ADMIN_EMAIL,
      };

      const confirmed = await saveMarketRecordToSupabase(updated);

      let resolvedSaved = confirmed;
      try {
        const freshMarkets = await refreshMarketsFromSupabase();
        const freshMatch = freshMarkets.find((m) => m.id === marketId);
        if (freshMatch) {
          resolvedSaved = freshMatch;
        }
      } catch {
        // Fallback to confirmed record if secondary list refresh fails transiently
        setFsMarkets((prev) => {
          const next = prev.some((m) => m.id === marketId)
            ? prev.map((m) => (m.id === marketId ? confirmed : m))
            : [confirmed, ...prev];
          writeLocalJson(LOCAL_MARKETS_KEY, next);
          return next;
        });
      }

      return resolvedSaved;
    },
    [isAdmin, markets, fsMarkets, activeActorId, refreshMarketsFromSupabase]
  );

  const rejectPendingMarket = useCallback(
    async (marketId: string) => {
      if (!isAdmin) throw new Error(ONLY_ADMIN_CAN_CHANGE_MSG);
      await deleteResilient('markets', marketId);
      setFsMarkets((prev) => prev.filter((m) => m.id !== marketId));
    },
    [isAdmin]
  );

  // =========================================================================
  // STALL ITEMS / PRODUCTS CRUD (SUPABASE LIVE)
  // =========================================================================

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
      hiddenByAdmin?: boolean;
    }) => {
      if (!activeActorId) throw new Error('Please log in first to add or edit products.');
      const adminPrivilege = isAdmin || isAppOwner;
      if (isPureBuyerSession({ isAdmin: adminPrivilege, currentVendor, currentBuyer, activeActorId })) {
        throw new Error(BUYER_CANNOT_CHANGE_PICTURE_MSG);
      }
      const targetStall = stalls.find((s) => s.id === payload.stallId);
      if (!targetStall) throw new Error('Target stall not found.');
      const perm = canVendorOrAdminEditStall({
        isAdmin: adminPrivilege,
        currentVendor,
        currentBuyer,
        activeActorId,
        stall: targetStall,
      });
      if (!perm.allowed) {
        throw new Error(perm.reason || VENDOR_OWN_STALL_ONLY_MSG);
      }

      const cleanName = (payload.itemName || '').trim().slice(0, 120);
      if (cleanName.length < 2) throw new Error('Product name must be at least 2 characters.');

      const pricingMode: ProductPricingMode =
        payload.pricingMode === 'variants' ? 'variants' : 'single';
      const cleanedVariants = normalizeVariants(payload.priceVariants);
      const primaryPrice =
        pricingMode === 'variants' && cleanedVariants.length > 0
          ? Math.min(...cleanedVariants.map((v) => v.price))
          : Math.round(Number(payload.price) || 0);
      if (primaryPrice <= 0) {
        throw new Error('Please enter a valid price above ₦0.');
      }

      // Auto-backup before product change
      try {
        void fetch('/api/security/backup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            trigger: 'pre-product-change',
            stalls: fsStalls,
            products: fsStallItems,
          }),
        }).catch(() => {});
      } catch {
        // ignore
      }

      const prevPrice = Math.round(Number(payload.previousPrice) || primaryPrice);
      const rawCatInput = (payload.category || 'Foodstuff').trim();
      const resolvedCategory =
        categoryDirectory.resolveEffectiveCategory(rawCatInput) || rawCatInput;
      const cleanUnit = (payload.unit || 'unit').trim().slice(0, 40) || 'unit';

      const idempotencyKey = !payload.stallItemId
        ? `${targetStall.id}::${cleanName.toLowerCase()}::${primaryPrice}`
        : null;

      if (idempotencyKey) {
        const existingInFlight = inFlightProductSaveRef.current.get(idempotencyKey);
        if (existingInFlight) {
          await existingInFlight;
          return;
        }
        const recent = recentProductSaveRef.current.get(idempotencyKey);
        if (recent && Date.now() - recent.ts < 10_000) {
          return;
        }
        const alreadySavedRecently = fsStallItems.some(
          (si) =>
            si.status === 'active' &&
            !si.isDeleted &&
            si.stallId === targetStall.id &&
            si.itemName.trim().toLowerCase() === cleanName.toLowerCase() &&
            si.price === primaryPrice &&
            Date.now() - (si.updatedAtMs || 0) < 10_000
        );
        if (alreadySavedRecently) {
          return;
        }
      }

      const stallItemId =
        payload.stallItemId ||
        `si_${makeSafeId(cleanName)}_${Date.now().toString(36).slice(-4)}`;
      const existing = stallItems.find(
        (si) => si.id === stallItemId || toDeterministicUuid(si.id) === stallItemId
      );
      if (existing && !isAdmin && existing.stallId !== targetStall.id) {
        throw new Error(VENDOR_OWN_STALL_ONLY_MSG);
      }

      const todayYmd = getTodayIsoDate();
      const isSameLocalDay = (ts?: number) => {
        if (!ts || !Number.isFinite(ts)) return false;
        const d = new Date(ts);
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${y}-${m}-${day}` === todayYmd;
      };

      // Enforce live plan productLimit, dailyUploadLimit, maxPhotosPerProduct, and maxEditsPerDay for non-admin vendors
      if (!isAdmin && !isAppOwner) {
        const ownerVendorId = targetStall.vendorId || targetStall.ownerId || activeActorId;
        const ownerVendorObj =
          vendors.find((v) => v.id === ownerVendorId) || currentVendor;
        const ownerSub = vendorPlans.find(
          (p) => p.ownerId === ownerVendorId && p.status === 'active'
        );
        const liveStatus = computeVendorPlanStatus(
          ownerVendorObj,
          ownerSub,
          Date.now(),
          vendorPlanDefinitionsRef.current,
          targetStall
        );

        if (!existing && liveStatus.productLimit >= 0) {
          const currentCount = stallItems.filter(
            (si) => si.stallId === targetStall.id && si.status === 'active' && !si.isDeleted
          ).length;
          if (currentCount >= liveStatus.productLimit) {
            throw new Error('You have reached your plan limit, upgrade to add more products');
          }
        }

        if (!existing && liveStatus.dailyUploadLimit >= 0) {
          const uploadedTodayCount = stallItems.filter(
            (si) =>
              si.stallId === targetStall.id &&
              !si.isDeleted &&
              isSameLocalDay(si.createdAtMs || si.updatedAtMs)
          ).length;
          if (uploadedTodayCount >= liveStatus.dailyUploadLimit) {
            throw new Error('Daily upload limit reached. You can add more tomorrow.');
          }
        }

        if (existing) {
          const maxEdits = productModerationSettingsRef.current.maxEditsPerDay;
          if (typeof maxEdits === 'number' && maxEdits >= 0) {
            const editsToday =
              existing.editCountDate === todayYmd ? Number(existing.editCountToday || 0) : 0;
            if (editsToday >= maxEdits) {
              throw new Error(
                `Daily edit limit reached (${maxEdits} edits/day). You can edit this product again tomorrow.`
              );
            }
          }
        }

        const nextPhotoCount =
          (payload.photo?.trim() ? 1 : 0) +
          (Array.isArray(payload.extraPhotos)
            ? payload.extraPhotos.filter((p) => Boolean(p && p.trim())).length
            : Array.isArray(existing?.extraPhotos)
              ? existing.extraPhotos.filter((p) => Boolean(p && p.trim())).length
              : 0);
        const prevPhotoCount = existing
          ? (existing.photo?.trim() ? 1 : 0) +
            (Array.isArray(existing.extraPhotos)
              ? existing.extraPhotos.filter((p) => Boolean(p && p.trim())).length
              : 0)
          : 0;
        if (nextPhotoCount > liveStatus.maxPhotosPerProduct && nextPhotoCount > prevPhotoCount) {
          throw new Error(
            `Your ${liveStatus.plan.name} plan allows up to ${liveStatus.maxPhotosPerProduct} ${
              liveStatus.maxPhotosPerProduct === 1 ? 'picture' : 'pictures'
            } per product. Remove extra pictures or upgrade your plan.`
          );
        }
      }

      const oldEffectivePrice = existing
        ? getEffectivePriceBounds(existing).hasValidPrice
          ? getEffectivePriceBounds(existing).minPrice
          : existing.price
        : 0;
      const effectivePrevPrice =
        existing && oldEffectivePrice > 0 && primaryPrice < oldEffectivePrice && prevPrice <= primaryPrice
          ? oldEffectivePrice
          : prevPrice;

      const nowMs = Date.now();
      const needsApproval =
        !existing &&
        !adminPrivilege &&
        Boolean(productModerationSettingsRef.current.requireProductApproval);
      const nextEditCountToday = existing
        ? (existing.editCountDate === todayYmd ? Number(existing.editCountToday || 0) : 0) + 1
        : 0;
      const newRecord: StallItem = {
        id: stallItemId,
        stallId: targetStall.id,
        itemId: payload.itemId || existing?.itemId || `item_${makeSafeId(cleanName)}`,
        itemName: cleanName,
        category: resolvedCategory,
        unit: cleanUnit,
        price: primaryPrice,
        previousPrice: effectivePrevPrice,
        priceVaries: Boolean(payload.priceVaries),
        pricingMode,
        minPrice: payload.minPrice,
        maxPrice: payload.maxPrice,
        priceRangeNote: payload.priceRangeNote?.trim() || undefined,
        priceVariants: cleanedVariants.length > 0 ? cleanedVariants : undefined,
        inStock: payload.inStock !== false,
        qty: Math.max(0, Math.round(Number(payload.qty) || 10)),
        photo: (payload.photo !== undefined ? payload.photo : existing?.photo || '').trim(),
        extraPhotos: payload.extraPhotos ?? existing?.extraPhotos,
        tags: payload.tags ?? existing?.tags,
        description: payload.description?.trim() ?? existing?.description,
        hiddenByAdmin:
          adminPrivilege && typeof payload.hiddenByAdmin === 'boolean'
            ? payload.hiddenByAdmin
            : existing?.hiddenByAdmin || false,
        aiRedesigned: Boolean(payload.aiRedesigned ?? existing?.aiRedesigned),
        marketId: targetStall.marketId || '',
        marketName: targetStall.marketName || 'Online Stall',
        state: targetStall.state,
        availableDays:
          Array.isArray(payload.availableDays) && payload.availableDays.length > 0
            ? payload.availableDays
            : ['Eke', 'Orie', 'Afor', 'Nkwo'],
        status: 'active',
        approvalStatus: needsApproval ? 'pending' : existing?.approvalStatus || 'approved',
        createdAtMs: existing?.createdAtMs || nowMs,
        editCountToday: nextEditCountToday,
        editCountDate: todayYmd,
        ownerId: existing?.ownerId || targetStall.vendorId || targetStall.ownerId || activeActorId,
        updatedAtMs: nowMs,
      };

      const executeSave = async () => {
        let confirmedId = stallItemId;
        let confirmedStallId = targetStall.id;
        const serializedProduct = serializeProductRow(newRecord);
        saveProductMetaEntry([stallItemId], {
          category: resolvedCategory,
          unit: cleanUnit,
          itemName: cleanName,
          stallId: targetStall.id,
          price: primaryPrice,
          updatedAtMs: nowMs,
        });

        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          const pendingQueue = readLocalJson<
            Array<{ table: 'products' | 'stalls' | 'markets'; row: Record<string, unknown> }>
          >('ego_ole_offline_sync_queue_v1', []);
          const filteredQueue = pendingQueue.filter(
            (q) => !(q.table === 'products' && q.row.id === stallItemId)
          );
          writeLocalJson('ego_ole_offline_sync_queue_v1', [
            ...filteredQueue,
            { table: 'products', row: serializedProduct },
          ]);
        } else {
          // Ensure parent stall exists in Supabase stalls table before inserting/updating product (prevents products_stall_id_fkey)
          const ownerVendorObj =
            vendors.find((v) => v.role !== 'admin' && v.id === (targetStall.vendorId || targetStall.ownerId)) ||
            (!adminPrivilege ? currentVendor : null);
          const confirmedStallDbId = await ensureStallExistsInSupabase(targetStall, ownerVendorObj);
          const effectiveDbStallId = confirmedStallDbId || targetStall.id;
          confirmedStallId = effectiveDbStallId;
          const dbProductRow = serializeProductRow({
            ...newRecord,
            stallId: effectiveDbStallId,
          });

          let savedProductRows: Record<string, unknown>[];
          try {
            savedProductRows = await upsertResilient('products', dbProductRow);
          } catch (err) {
            const errMsg = err instanceof Error ? err.message : String(err);
            if (/products_stall_id_fkey|foreign key/i.test(errMsg)) {
              await upsertResilient(
                'stalls',
                serializeStallRow({ ...targetStall, id: effectiveDbStallId })
              );
              savedProductRows = await upsertResilient('products', dbProductRow);
            } else {
              throw err;
            }
          }
          if (savedProductRows.length === 0) {
            throw new Error('Supabase did not confirm saving this product. Check "products" table columns and RLS policy.');
          }
          if (typeof savedProductRows[0]?.id === 'string' && savedProductRows[0].id.trim()) {
            confirmedId = String(savedProductRows[0].id).trim();
          }
          if (newRecord.photo) {
            const normalizedSaved = normalizeProductRow(savedProductRows[0]);
            if ((normalizedSaved.photo || '').trim() !== newRecord.photo.trim()) {
              throw new Error(
                'Supabase saved the product, but did not save image_url. Ensure your Supabase "products" table has an image_url column.'
              );
            }
          }
        }

        const confirmedRecord: StallItem = {
          ...newRecord,
          id: confirmedId,
          stallId: confirmedStallId,
          category: resolvedCategory,
          unit: cleanUnit,
        };

        saveProductMetaEntry([stallItemId, confirmedId], {
          category: resolvedCategory,
          unit: cleanUnit,
          itemName: cleanName,
          stallId: confirmedStallId,
          price: primaryPrice,
          updatedAtMs: nowMs,
        });

        setFsStallItems((prev) => {
          const targetUuid = toDeterministicUuid(confirmedId);
          const filtered = prev.filter(
            (si) =>
              si.id !== stallItemId &&
              si.id !== confirmedId &&
              toDeterministicUuid(si.id) !== targetUuid
          );
          const next = collapseDuplicateProductAliases([confirmedRecord, ...filtered]).cleaned;
          writeLocalJson(LOCAL_STALL_ITEMS_KEY, next);
          return next;
        });

        if (idempotencyKey) {
          recentProductSaveRef.current.set(idempotencyKey, {
            ts: Date.now(),
            itemId: confirmedId,
          });
        }

        if (typeof navigator === 'undefined' || navigator.onLine) {
          try {
            await refreshProductsFromSupabase();
          } catch {
            // state & localStorage already reflect confirmed Supabase row
          }
        }

        if (!existing) {
          emitAppNotification({
            type: 'new_item',
            title: `New Price: ${confirmedRecord.itemName}`,
            message: `${formatNairaPlain(confirmedRecord.price)} at ${targetStall.stallName} (${targetStall.marketName})`,
            vendorId: targetStall.vendorId || targetStall.ownerId,
            vendorName: targetStall.stallName,
            vendorPhoto: targetStall.profileImage || targetStall.image,
            vendorPhone: targetStall.phone,
            stallId: targetStall.id,
            stallSlug: targetStall.slug,
            stallLocation: formatStallLocationLabel(targetStall),
            marketId: targetStall.marketId,
            marketName: targetStall.marketName,
            marketDay: targetStall.marketDay,
            stallItemId: confirmedRecord.id,
            productName: confirmedRecord.itemName,
            productPhoto: confirmedRecord.photo,
            oldPrice: confirmedRecord.previousPrice,
            newPrice: confirmedRecord.price,
          });
          // Template 3: Reuse existing New Product push with exact Location, Vendor Display Name, Product Name, Price
          if (!confirmedRecord.hiddenByAdmin) {
            const productPushLocation =
              resolveMarketCity(targetStall) ||
              (targetStall.customLocation || '').split(',')[0]?.trim() ||
              targetStall.state ||
              'South East';
            void sendAutomatedTemplatePush({
              templateNumber: 3,
              state: targetStall.state,
              location: productPushLocation,
              realName: targetStall.vendorName,
              brandName: targetStall.brandName,
              stallName: targetStall.stallName,
              productName: confirmedRecord.itemName,
              marketName: targetStall.marketName,
              marketType:
                targetStall.stallLocationType === 'online' ? 'Online' : 'Physical Market',
              marketLocation: targetStall.customLocation || targetStall.marketName,
              price: confirmedRecord.price,
              url: targetStall.slug ? `/stall/${targetStall.slug}` : '/markets',
              dedupeKey: `product_add_${confirmedRecord.id}`,
            });
          }
        }
      };

      const savePromise = executeSave();
      if (idempotencyKey) {
        inFlightProductSaveRef.current.set(idempotencyKey, savePromise);
      }
      try {
        await savePromise;
      } finally {
        if (idempotencyKey) {
          inFlightProductSaveRef.current.delete(idempotencyKey);
        }
      }

      if (existing && newRecord.price < existing.price) {
        emitAppNotification({
          type: 'price_drop',
          title: `Price Drop: ${newRecord.itemName}`,
          message: `Dropped from ${formatNairaPlain(existing.price)} to ${formatNairaPlain(newRecord.price)} at ${targetStall.stallName}`,
          vendorId: targetStall.vendorId || targetStall.ownerId,
          vendorName: targetStall.stallName,
          vendorPhoto: targetStall.profileImage || targetStall.image,
          vendorPhone: targetStall.phone,
          stallId: targetStall.id,
          stallSlug: targetStall.slug,
          stallLocation: formatStallLocationLabel(targetStall),
          marketId: targetStall.marketId,
          marketName: targetStall.marketName,
          marketDay: targetStall.marketDay,
          stallItemId: newRecord.id,
          productName: newRecord.itemName,
          productPhoto: newRecord.photo,
          oldPrice: existing.price,
          newPrice: newRecord.price,
        });
        // Template 4: Auto-send Price Drop Alert (only if published)
        if (!newRecord.hiddenByAdmin) {
          void sendAutomatedTemplatePush({
            templateNumber: 4,
            state: targetStall.state,
            stallName: targetStall.stallName,
            productName: newRecord.itemName,
            marketName: targetStall.marketName,
            marketType:
              targetStall.stallLocationType === 'online' ? 'Online' : 'Physical Market',
            marketLocation: targetStall.customLocation || targetStall.marketName,
            price: newRecord.price,
            url: targetStall.slug ? `/stall/${targetStall.slug}` : '/prices',
            dedupeKey: `price_drop_${newRecord.id}_${newRecord.price}`,
          });
        }
      }
    },
    [activeActorId, stalls, currentVendor, currentBuyer, isAdmin, categoryDirectory, stallItems, emitAppNotification, refreshProductsFromSupabase]
  );

  const deleteVendorStallItem = useCallback(
    async (stallItemId: string) => {
      if (!activeActorId) throw new Error('Please log in first.');
      if (isPureBuyerSession({ isAdmin, currentVendor, currentBuyer, activeActorId })) {
        throw new Error(BUYER_CANNOT_CHANGE_PICTURE_MSG);
      }
      const target = stallItems.find((si) => si.id === stallItemId);
      const targetStall = target ? stalls.find((s) => s.id === target.stallId) : undefined;
      const perm = canVendorOrAdminEditStall({
        isAdmin,
        currentVendor,
        currentBuyer,
        activeActorId,
        stall: targetStall,
      });
      if (!perm.allowed) {
        throw new Error(perm.reason || VENDOR_OWN_STALL_ONLY_MSG);
      }

      const deletedAt = new Date().toISOString();
      await persistTrashRegistry({
        stalls: { ...trashRegistry.stalls },
        vendors: { ...trashRegistry.vendors },
        products: { ...trashRegistry.products, [stallItemId]: deletedAt },
      });
    },
    [activeActorId, stallItems, stalls, currentVendor, currentBuyer, isAdmin, trashRegistry, persistTrashRegistry]
  );

  const bulkDeleteProductsToTrash = useCallback(
    async (stallItemIds: string[]): Promise<{ count: number }> => {
      if (!isAdmin && !isAppOwner) throw new Error('Only Owner or Admin can bulk delete products.');
      const uniqueIds = Array.from(new Set(stallItemIds.map((id) => (id || '').trim()).filter(Boolean)));
      if (uniqueIds.length === 0) return { count: 0 };
      const deletedAt = new Date().toISOString();
      const nextProducts = { ...trashRegistry.products };
      for (const id of uniqueIds) {
        nextProducts[id] = deletedAt;
      }
      await persistTrashRegistry({
        stalls: { ...trashRegistry.stalls },
        vendors: { ...trashRegistry.vendors },
        products: nextProducts,
      });
      return { count: uniqueIds.length };
    },
    [isAdmin, isAppOwner, trashRegistry, persistTrashRegistry]
  );

  const permanentlyDeleteProduct = useCallback(
    async (stallItemId: string) => {
      if (!isAdmin && !isAppOwner) throw new Error('Admin access required.');
      await deleteRowConfirmed('products', stallItemId);
      setFsStallItems((prev) => prev.filter((si) => si.id !== stallItemId));
      setSeedItemOverrides((prev) => {
        const next = { ...prev, [stallItemId]: { deleted: true } };
        writeLocalJson('ego_ole_seed_item_mods_v1', next);
        return next;
      });
      const nextProductsTrash = { ...trashRegistry.products };
      delete nextProductsTrash[stallItemId];
      await persistTrashRegistry({
        stalls: trashRegistry.stalls,
        vendors: trashRegistry.vendors,
        products: nextProductsTrash,
      });
    },
    [isAdmin, isAppOwner, trashRegistry, persistTrashRegistry]
  );

  const updateProductPhoto = useCallback(
    async (stallItemId: string, photo: string, extraPhotos?: string[]) => {
      if (!activeActorId) throw new Error('Please log in first.');
      const adminPrivilege = isAdmin || isAppOwner;
      if (isPureBuyerSession({ isAdmin: adminPrivilege, currentVendor, currentBuyer, activeActorId })) {
        throw new Error(BUYER_CANNOT_CHANGE_PICTURE_MSG);
      }
      const targetItem = stallItems.find((si) => si.id === stallItemId);
      const targetStall = targetItem ? stalls.find((s) => s.id === targetItem.stallId) : undefined;
      const perm = canVendorOrAdminEditStall({
        isAdmin: adminPrivilege,
        currentVendor,
        currentBuyer,
        activeActorId,
        stall: targetStall,
      });
      if (!perm.allowed) {
        throw new Error(perm.reason || VENDOR_OWN_STALL_ONLY_MSG);
      }
      const safePhoto = (photo || '').trim();
      if (safePhoto.length > 480000) {
        throw new Error('Picture too big, pick smaller one');
      }
      const safeExtra = Array.isArray(extraPhotos)
        ? extraPhotos.map((p) => (p || '').trim()).filter((p) => p.length > 0).slice(0, 9)
        : undefined;

      // Ensure parent stall exists in Supabase before updating/inserting product row (prevents products_stall_id_fkey)
      let effectiveDbStallId = targetStall?.id || targetItem?.stallId || '';
      if (targetStall) {
        const ownerVendorObj =
          vendors.find((v) => v.role !== 'admin' && v.id === (targetStall.vendorId || targetStall.ownerId)) ||
          (!adminPrivilege ? currentVendor : null);
        effectiveDbStallId = (await ensureStallExistsInSupabase(targetStall, ownerVendorObj)) || targetStall.id;
      }

      const nowMs = Date.now();
      const photoPatch: Record<string, unknown> = {
        image_url: safePhoto,
        photo: safePhoto,
        image: safePhoto,
        updatedAtMs: nowMs,
        updated_at_ms: nowMs,
        updated_at: new Date(nowMs).toISOString(),
      };
      if (safeExtra !== undefined) {
        photoPatch.extraPhotos = safeExtra;
        photoPatch.extra_photos = safeExtra;
      } else if (!safePhoto) {
        photoPatch.extraPhotos = [];
        photoPatch.extra_photos = [];
      }
      let updatedRow = await updateResilient('products', stallItemId, photoPatch);

      if (!updatedRow && targetItem) {
        const productPayload = serializeProductRow({
          ...targetItem,
          stallId: effectiveDbStallId || targetItem.stallId,
          photo: safePhoto,
          updatedAtMs: nowMs,
          ...(safeExtra !== undefined ? { extraPhotos: safeExtra } : {}),
        });
        try {
          const upserted = await upsertResilient('products', productPayload);
          updatedRow = upserted[0] ?? null;
        } catch (err) {
          const errMsg = err instanceof Error ? err.message : String(err);
          if (targetStall && /products_stall_id_fkey|foreign key/i.test(errMsg)) {
            await upsertResilient(
              'stalls',
              serializeStallRow({ ...targetStall, id: effectiveDbStallId || targetStall.id })
            );
            const upserted = await upsertResilient('products', productPayload);
            updatedRow = upserted[0] ?? null;
          } else {
            throw err;
          }
        }
      }

      if (updatedRow && safePhoto) {
        const normalizedSaved = normalizeProductRow(updatedRow);
        if ((normalizedSaved.photo || '').trim() !== safePhoto) {
          throw new Error(
            'Supabase updated the product row, but did not save image_url. Ensure your Supabase "products" table has an image_url column.'
          );
        }
      }

      setFsStallItems((prev) => {
        const next = prev.map((si) =>
          si.id === stallItemId
            ? {
                ...si,
                photo: safePhoto,
                updatedAtMs: nowMs,
                ...(safeExtra !== undefined ? { extraPhotos: safeExtra } : {}),
              }
            : si
        );
        writeLocalJson(LOCAL_STALL_ITEMS_KEY, next);
        return next;
      });

      try {
        await refreshProductsFromSupabase();
      } catch {
        // state & localStorage already updated
      }
      setCart((prev) =>
        prev.map((ci) => (ci.stallItemId === stallItemId ? { ...ci, photo: safePhoto } : ci))
      );
    },
    [activeActorId, stallItems, stalls, vendors, currentVendor, currentBuyer, isAdmin, isAppOwner, refreshProductsFromSupabase]
  );

  const adminUpdateProductPhoto = useCallback(
    async (stallItemId: string, photo: string) => {
      if (!activeActorId || (!isAdmin && !isAppOwner)) throw new Error(ONLY_ADMIN_CAN_CHANGE_MSG);
      await updateProductPhoto(stallItemId, photo);
    },
    [activeActorId, isAdmin, isAppOwner, updateProductPhoto]
  );

  const persistCategoryDirectory = useCallback(async (nextList: CategoryRecord[]) => {
    setFsCategories(nextList);
    writeLocalJson(LOCAL_CATEGORIES_KEY, nextList);
    try {
      await upsertResilient('app_settings', {
        id: 'category_directory_records',
        key: 'category_directory_records',
        value: JSON.stringify(nextList),
        updated_at: new Date().toISOString(),
      });
    } catch {
      // ignore if app_settings blocked
    }
  }, []);

  // Categories & Moderation
  const approveCategory = useCallback(
    async (categoryName: string) => {
      if (!isAdmin && !isAppOwner) throw new Error('Admin access required.');
      const display = formatCategoryDisplay(categoryName).slice(0, 60);
      const key = normalizeCategoryKey(display).slice(0, 60);
      if (display.length < 2) throw new Error('Category name must be at least 2 characters.');
      const catId = `cat_${makeSafeId(key).slice(0, 60)}`;
      const rec: CategoryRecord = {
        id: catId,
        name: display,
        normalizedKey: key,
        status: 'official',
        ownerId: activeActorId || SUPER_ADMIN_EMAIL,
      };
      const next = fsCategories.some((c) => c.id === catId)
        ? fsCategories.map((c) => (c.id === catId ? rec : c))
        : [...fsCategories, rec];
      await persistCategoryDirectory(next);
    },
    [isAdmin, isAppOwner, activeActorId, fsCategories, persistCategoryDirectory]
  );

  const mergeCategories = useCallback(
    async (sourceNames: string[], targetName: string) => {
      if (!isAdmin && !isAppOwner) throw new Error('Admin access required.');
      const targetDisplay = formatCategoryDisplay(targetName).slice(0, 60);
      const targetKey = normalizeCategoryKey(targetDisplay).slice(0, 60);
      if (targetDisplay.length < 2) throw new Error('Target category name must be at least 2 characters.');
      const sourceKeys = new Set(
        sourceNames.map((n) => normalizeCategoryKey(n)).filter((k) => k && k !== targetKey)
      );

      const affectedItems = fsStallItems.filter((si) => sourceKeys.has(normalizeCategoryKey(si.category)));
      for (const si of affectedItems) {
        await updateResilient('products', si.id, { category: targetDisplay }).catch(() => {});
      }
      const affectedStalls = fsStalls.filter((st) =>
        st.categories.some((c) => sourceKeys.has(normalizeCategoryKey(c)))
      );
      for (const st of affectedStalls) {
        const nextCats = st.categories.map((c) =>
          sourceKeys.has(normalizeCategoryKey(c)) ? targetDisplay : c
        );
        await updateResilient('stalls', st.id, { categories: nextCats }).catch(() => {});
      }

      setFsStallItems((prev) =>
        prev.map((si) =>
          sourceKeys.has(normalizeCategoryKey(si.category))
            ? { ...si, category: targetDisplay }
            : si
        )
      );
      setFsStalls((prev) =>
        prev.map((st) => ({
          ...st,
          categories: st.categories.map((c) =>
            sourceKeys.has(normalizeCategoryKey(c)) ? targetDisplay : c
          ),
        }))
      );
      await approveCategory(targetDisplay);
    },
    [isAdmin, isAppOwner, fsStallItems, fsStalls, approveCategory]
  );

  const renameCategory = useCallback(
    async (oldName: string, newName: string) => {
      await mergeCategories([oldName], newName);
    },
    [mergeCategories]
  );

  const rejectSuggestedCategoriesBulk = useCallback(
    async (categoryNames: string[]): Promise<{ count: number }> => {
      if (!isAdmin && !isAppOwner) throw new Error('Admin access required.');
      const targetKeys = new Set(
        categoryNames.map((n) => normalizeCategoryKey(n)).filter(Boolean)
      );
      if (targetKeys.size === 0) return { count: 0 };

      const nextRecords = [...fsCategories];
      for (const rawName of categoryNames) {
        const display = formatCategoryDisplay(rawName).slice(0, 60);
        const key = normalizeCategoryKey(display).slice(0, 60);
        if (!key) continue;
        const catId = `cat_${makeSafeId(key).slice(0, 60)}`;
        const rejectedRec: CategoryRecord = {
          id: catId,
          name: display || rawName,
          normalizedKey: key,
          status: 'rejected',
          ownerId: activeActorId || SUPER_ADMIN_EMAIL,
        };
        const idx = nextRecords.findIndex(
          (c) => c.id === catId || normalizeCategoryKey(c.normalizedKey || c.name) === key
        );
        if (idx >= 0) {
          nextRecords[idx] = { ...nextRecords[idx], ...rejectedRec };
        } else {
          nextRecords.push(rejectedRec);
        }
      }
      await persistCategoryDirectory(nextRecords);

      const affectedItems = fsStallItems.filter((si) =>
        targetKeys.has(normalizeCategoryKey(si.category))
      );
      for (const si of affectedItems) {
        await updateResilient('products', si.id, { category: 'Other' }).catch(() => {});
      }
      const affectedStalls = fsStalls.filter((st) =>
        st.categories.some((c) => targetKeys.has(normalizeCategoryKey(c)))
      );
      for (const st of affectedStalls) {
        const filteredCats = st.categories.filter(
          (c) => !targetKeys.has(normalizeCategoryKey(c))
        );
        const nextCats = filteredCats.length > 0 ? filteredCats : ['Other'];
        await updateResilient('stalls', st.id, { categories: nextCats }).catch(() => {});
      }

      setFsStallItems((prev) =>
        prev.map((si) =>
          targetKeys.has(normalizeCategoryKey(si.category))
            ? { ...si, category: 'Other' }
            : si
        )
      );
      setFsStalls((prev) =>
        prev.map((st) => {
          if (!st.categories.some((c) => targetKeys.has(normalizeCategoryKey(c)))) return st;
          const remaining = st.categories.filter((c) => !targetKeys.has(normalizeCategoryKey(c)));
          return { ...st, categories: remaining.length > 0 ? remaining : ['Other'] };
        })
      );
      return { count: targetKeys.size };
    },
    [isAdmin, isAppOwner, fsCategories, fsStallItems, fsStalls, activeActorId, persistCategoryDirectory]
  );

  const setStallApproval = useCallback(
    async (stallId: string, approvalStatus: 'approved' | 'rejected') => {
      if (!isAdmin) throw new Error('Admin access required.');
      const nextIsActive = approvalStatus === 'approved';
      const nextStatus: Stall['status'] = approvalStatus === 'approved' ? 'active' : 'pending';
      await updateResilient('stalls', stallId, {
        approvalStatus,
        approval_status: approvalStatus,
        isActive: nextIsActive,
        is_active: nextIsActive,
        status: nextStatus,
      });
      setFsStalls((prev) =>
        prev.map((s) =>
          s.id === stallId
            ? { ...s, approvalStatus, isActive: nextIsActive, status: nextStatus }
            : s
        )
      );
    },
    [isAdmin]
  );

  const setStallPictureHidden = useCallback(
    async (stallId: string, hidden: boolean) => {
      if (!isAdmin) throw new Error('Admin access required.');
      await updateResilient('stalls', stallId, {
        pictureHidden: hidden,
        picture_hidden: hidden,
      });
      setFsStalls((prev) => prev.map((s) => (s.id === stallId ? { ...s, pictureHidden: hidden } : s)));
    },
    [isAdmin]
  );

  const setStallItemHidden = useCallback(
    async (stallItemId: string, hidden: boolean) => {
      if (!isAdmin) throw new Error('Admin access required.');
      await updateResilient('products', stallItemId, {
        hiddenByAdmin: hidden,
        hidden_by_admin: hidden,
      });
      setFsStallItems((prev) =>
        prev.map((si) => (si.id === stallItemId ? { ...si, hiddenByAdmin: hidden } : si))
      );
    },
    [isAdmin]
  );

  const adminSetStallSuspended = useCallback(
    async (stallId: string, suspended: boolean) => {
      if (!isAdmin) throw new Error('Admin access required.');
      const status = suspended ? 'suspended' : 'active';
      const isActive = !suspended;
      await updateResilient('stalls', stallId, {
        status,
        isActive,
        is_active: isActive,
      });
      setFsStalls((prev) =>
        prev.map((s) => (s.id === stallId ? { ...s, status, isActive } : s))
      );
      setSeedStallOverrides((prev) => {
        const next = { ...prev, [stallId]: status as 'active' | 'suspended' };
        writeLocalJson('ego_ole_seed_stall_mods_v1', next);
        return next;
      });
    },
    [isAdmin]
  );

  const adminDeleteStall = useCallback(
    async (stallId: string) => {
      if (!isAdmin && !isAppOwner) {
        throw new Error('Only Owner or Admin can delete stalls.');
      }
      const deletedAt = new Date().toISOString();
      await persistTrashRegistry({
        stalls: { ...trashRegistry.stalls, [stallId]: deletedAt },
        vendors: { ...trashRegistry.vendors },
        products: { ...trashRegistry.products },
      });
    },
    [isAdmin, isAppOwner, trashRegistry, persistTrashRegistry]
  );

  const restoreStallFromTrash = useCallback(
    async (stallId: string) => {
      if (!isAdmin && !isAppOwner) throw new Error('Admin access required.');
      const nextStalls = { ...trashRegistry.stalls };
      delete nextStalls[stallId];
      // Also restore any products belonging to this stall!
      const nextProducts = { ...trashRegistry.products };
      for (const si of fsStallItems) {
        if (si.stallId === stallId && nextProducts[si.id]) {
          delete nextProducts[si.id];
        }
      }
      await persistTrashRegistry({
        stalls: nextStalls,
        vendors: { ...trashRegistry.vendors },
        products: nextProducts,
      });
    },
    [isAdmin, isAppOwner, fsStallItems, trashRegistry, persistTrashRegistry]
  );

  const restoreVendorFromTrash = useCallback(
    async (vendorId: string) => {
      if (!isAdmin && !isAppOwner) throw new Error('Admin access required.');
      const nextVendors = { ...trashRegistry.vendors };
      delete nextVendors[vendorId];
      const nextStalls = { ...trashRegistry.stalls };
      for (const st of fsStalls) {
        if ((st.vendorId === vendorId || st.ownerId === vendorId) && nextStalls[st.id]) {
          delete nextStalls[st.id];
        }
      }
      await persistTrashRegistry({
        stalls: nextStalls,
        vendors: nextVendors,
        products: { ...trashRegistry.products },
      });
    },
    [isAdmin, isAppOwner, fsStalls, trashRegistry, persistTrashRegistry]
  );

  const restoreProductFromTrash = useCallback(
    async (productId: string) => {
      if (!isAdmin && !isAppOwner) throw new Error('Admin access required.');
      const nextProducts = { ...trashRegistry.products };
      delete nextProducts[productId];
      await persistTrashRegistry({
        stalls: { ...trashRegistry.stalls },
        vendors: { ...trashRegistry.vendors },
        products: nextProducts,
      });
    },
    [isAdmin, isAppOwner, trashRegistry, persistTrashRegistry]
  );

  const recreateStallFromOrphanedProducts = useCallback(
    async (payload: {
      stallName: string;
      productIds: string[];
      state?: SEState;
      marketName?: string;
      phone?: string;
    }): Promise<Stall> => {
      if (!isAdmin && !isAppOwner) throw new Error('Admin access required.');
      const cleanName = (payload.stallName || '').trim() || 'Restored Stall';
      const firstProd = fsStallItems.find((si) => payload.productIds.includes(si.id));
      const newStallId = firstProd?.stallId || `stl_restored_${Date.now().toString(36)}`;
      const newStall: Stall = {
        id: newStallId,
        slug: makeStallSlug(cleanName, newStallId),
        vendorName: cleanName,
        stallName: cleanName,
        phone: (payload.phone || '').trim() || '09116586105',
        marketId: 'online_stall',
        marketName: payload.marketName || 'Online Stall (No Physical Market)',
        state: payload.state || firstProd?.state || 'Anambra',
        lga: 'Awka South',
        marketDay: 'Eke',
        image: firstProd?.photo || '',
        description: `Restored stall for ${cleanName}.`,
        categories: [firstProd?.category || 'Foodstuff'],
        stallLocationType: 'online',
        shopType: 'Online Vendor',
        approvalStatus: 'approved',
        status: 'active',
        isActive: true,
        ownerId: firstProd?.ownerId || activeActorId || SUPER_ADMIN_EMAIL,
        updatedAtMs: Date.now(),
      };
      await upsertResilient('stalls', serializeStallRow(newStall));
      setFsStalls((prev) => [newStall, ...prev.filter((s) => s.id !== newStall.id)]);
      // Re-link orphaned products to the restored stallId
      for (const pid of payload.productIds) {
        await updateResilient('products', pid, { stall_id: newStall.id, stallId: newStall.id });
      }
      setFsStallItems((prev) =>
        prev.map((si) =>
          payload.productIds.includes(si.id) ? { ...si, stallId: newStall.id } : si
        )
      );
      // Clear stallId from trash if it was there
      if (trashRegistry.stalls[newStall.id]) {
        const nextStalls = { ...trashRegistry.stalls };
        delete nextStalls[newStall.id];
        await persistTrashRegistry({
          stalls: nextStalls,
          vendors: trashRegistry.vendors,
          products: trashRegistry.products,
        });
      }
      return newStall;
    },
    [isAdmin, isAppOwner, fsStallItems, activeActorId, trashRegistry, persistTrashRegistry]
  );

  const relinkAllOrphanedProducts = useCallback(
    async (): Promise<{ relinkedCount: number; restoredStallsCount: number }> => {
      if (!isAdmin && !isAppOwner) throw new Error('Admin access required.');
      const activeStalls = stalls.length > 0 ? stalls : fsStalls;
      const activeStallIds = new Set(activeStalls.map((s) => s.id));

      const orphans = fsStallItems.filter(
        (si) =>
          si.status === 'active' &&
          !trashRegistry.products[si.id] &&
          !activeStallIds.has(si.stallId)
      );

      if (orphans.length === 0) return { relinkedCount: 0, restoredStallsCount: 0 };

      let relinkedCount = 0;
      let restoredStallsCount = 0;
      const remainingOrphans: StallItem[] = [];

      for (const orphan of orphans) {
        let matchedStall: Stall | undefined;

        const orphanVendor = orphan.ownerId ? vendors.find((v) => v.id === orphan.ownerId) : undefined;
        if (
          orphan.id.startsWith('si_glory_') ||
          /parfait|smoothie/i.test(orphan.itemName) ||
          isGlorySmoothiesPhone(orphanVendor?.phone)
        ) {
          matchedStall = activeStalls.find(
            (s) =>
              s.id === 'stall_glory_smoothies_awka' ||
              isGlorySmoothiesPhone(s.phone) ||
              /glory/i.test(s.stallName) ||
              /glory/i.test(s.vendorName)
          );
        }

        if (!matchedStall && orphan.ownerId) {
          matchedStall = activeStalls.find(
            (s) => s.vendorId === orphan.ownerId || s.ownerId === orphan.ownerId
          );
        }

        if (matchedStall) {
          await updateResilient('products', orphan.id, {
            stall_id: matchedStall.id,
            stallId: matchedStall.id,
          });
          orphan.stallId = matchedStall.id;
          relinkedCount++;
        } else {
          remainingOrphans.push(orphan);
        }
      }

      if (remainingOrphans.length > 0) {
        const groups = new Map<string, StallItem[]>();
        for (const ro of remainingOrphans) {
          const key = ro.stallId || 'unknown_stall';
          const arr = groups.get(key) || [];
          arr.push(ro);
          groups.set(key, arr);
        }
        for (const [, prods] of groups.entries()) {
          const first = prods[0];
          const isGlory = prods.some((p) => /smoothie|parfait/i.test(p.itemName));
          const stallName = isGlory
            ? "Glory's Fresh Smoothies"
            : first.itemName
              ? `${first.itemName} Stall`
              : 'Restored Vendor Stall';
          await recreateStallFromOrphanedProducts({
            stallName,
            productIds: prods.map((p) => p.id),
          });
          restoredStallsCount++;
          relinkedCount += prods.length;
        }
      }

      await refreshProductsFromSupabase();
      await refreshStallsFromSupabase();
      return { relinkedCount, restoredStallsCount };
    },
    [
      isAdmin,
      isAppOwner,
      stalls,
      fsStalls,
      fsStallItems,
      trashRegistry,
      recreateStallFromOrphanedProducts,
      refreshProductsFromSupabase,
      refreshStallsFromSupabase,
    ]
  );

  const relinkProductsToStall = useCallback(
    async (stallId: string, productIds: string[]): Promise<void> => {
      if (!isAdmin && !isAppOwner) throw new Error('Admin access required.');
      const targetStall = stalls.find((s) => s.id === stallId);
      let effectiveStallId = stallId;
      if (targetStall) {
        const ownerVendorObj = vendors.find(
          (v) => v.role !== 'admin' && v.id === (targetStall.vendorId || targetStall.ownerId)
        );
        effectiveStallId = (await ensureStallExistsInSupabase(targetStall, ownerVendorObj)) || stallId;
      }
      for (const pid of productIds) {
        await updateResilient('products', pid, { stall_id: effectiveStallId, stallId: effectiveStallId });
      }
      setFsStallItems((prev) =>
        prev.map((si) => (productIds.includes(si.id) ? { ...si, stallId: effectiveStallId } : si))
      );
      await refreshProductsFromSupabase();
      await refreshStallsFromSupabase();
    },
    [isAdmin, isAppOwner, stalls, vendors, refreshProductsFromSupabase, refreshStallsFromSupabase]
  );

  const permanentlyDeleteStall = useCallback(
    async (stallId: string) => {
      if (!isAdmin && !isAppOwner) {
        throw new Error('Only Owner or Admin can delete stalls.');
      }

      const targetStall =
        stalls.find((s) => s.id === stallId) || fsStalls.find((s) => s.id === stallId);
      const linkedVendorId = targetStall?.vendorId || targetStall?.ownerId || '';
      const linkedVendor = linkedVendorId
        ? vendors.find((v) => v.id === linkedVendorId)
        : undefined;
      const otherStallsForVendor = linkedVendorId
        ? fsStalls.filter(
            (s) => s.id !== stallId && (s.vendorId === linkedVendorId || s.ownerId === linkedVendorId)
          )
        : [];

      // 1. Delete products belonging to this stall first
      await deleteByColumnResilient('products', 'stall_id', stallId);
      await deleteByColumnResilient('products', 'stallId', stallId);
      const stallProductIds = fsStallItems
        .filter((si) => si.stallId === stallId)
        .map((si) => si.id);
      for (const productId of stallProductIds) {
        await deleteResilient('products', productId);
      }

      // 2. Delete the stall
      try {
        let { error } = await supabase.from('stalls').delete().eq('id', stallId);
        if (error && (error.message?.includes('invalid input syntax for type uuid') || error.code === '22P02')) {
          ({ error } = await supabase.from('stalls').delete().eq('id', toDeterministicUuid(stallId)));
        }
        if (error) {
          throw new Error(error.message || 'Failed deleting stall from Supabase.');
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.toLowerCase().includes('failed to fetch')) {
          throw new Error(
            'Unable to delete stall (network or Supabase RLS DELETE policy missing). Run the SQL RLS policy script in Supabase SQL Editor.'
          );
        }
        throw err instanceof Error ? err : new Error(msg);
      }

      // 3. Delete linked vendor if non-admin and has no other stalls
      const shouldDeleteVendor =
        Boolean(linkedVendorId) &&
        linkedVendorId !== 'seed_vendor' &&
        (!linkedVendor || linkedVendor.role !== 'admin') &&
        otherStallsForVendor.length === 0 &&
        (Boolean(linkedVendor) || linkedVendorId.startsWith('vnd_'));

      if (shouldDeleteVendor) {
        try {
          let { error } = await supabase.from('vendors').delete().eq('id', linkedVendorId);
          if (error && (error.message?.includes('invalid input syntax for type uuid') || error.code === '22P02')) {
            ({ error } = await supabase.from('vendors').delete().eq('id', toDeterministicUuid(linkedVendorId)));
          }
          if (error) {
            throw new Error(error.message || 'Failed deleting vendor from Supabase.');
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          if (msg.toLowerCase().includes('failed to fetch')) {
            throw new Error(
              'Unable to delete vendor (network or Supabase RLS DELETE policy missing). Run the SQL RLS policy script in Supabase SQL Editor.'
            );
          }
          throw err instanceof Error ? err : new Error(msg);
        }

        const localAuth = readLocalJson<Record<string, StoredVendorAuth>>(LOCAL_VENDOR_AUTH_KEY, {});
        if (localAuth[linkedVendorId]) {
          delete localAuth[linkedVendorId];
          writeLocalJson(LOCAL_VENDOR_AUTH_KEY, localAuth);
        }
        if (linkedVendor?.phone) {
          const phoneKey = makeVendorDocId(linkedVendor.phone);
          if (localAuth[phoneKey]) {
            delete localAuth[phoneKey];
            writeLocalJson(LOCAL_VENDOR_AUTH_KEY, localAuth);
          }
        }

        setVendors((prev) => {
          const next = prev.filter((v) => v.id !== linkedVendorId);
          writeLocalJson(LOCAL_VENDORS_KEY, next);
          return next;
        });

        if (currentVendor?.id === linkedVendorId) {
          setCurrentVendor(null);
          try {
            localStorage.removeItem(VENDOR_SESSION_KEY);
          } catch {
            // ignore
          }
        }
      }

      // 4. Delete linked vendor onboarding application record(s) when stall is permanently deleted
      const stallPhoneNorm = targetStall?.phone ? normalizePhone(targetStall.phone) : '';
      const linkedReqIds = vendorRequests
        .filter((req) => {
          if (req.linkedStallId && req.linkedStallId === stallId) return true;
          if (otherStallsForVendor.length === 0) {
            if (linkedVendorId && (req.vendorId === linkedVendorId || req.ownerId === linkedVendorId)) {
              return true;
            }
            if (stallPhoneNorm && normalizePhone(req.phone) === stallPhoneNorm) {
              return true;
            }
          }
          return false;
        })
        .map((r) => r.id);
      for (const reqId of linkedReqIds) {
        await deleteRowConfirmed('vendor_requests', reqId);
      }
      if (linkedReqIds.length > 0) {
        const reqSet = new Set(linkedReqIds);
        setVendorRequests((prev) => prev.filter((r) => !reqSet.has(r.id)));
        const legacyReqs = readLocalJson<VendorOnboardingRequest[]>(LOCAL_VENDOR_REQS_KEY, []);
        if (Array.isArray(legacyReqs) && legacyReqs.length > 0) {
          writeLocalJson(
            LOCAL_VENDOR_REQS_KEY,
            legacyReqs.filter((r) => r && !reqSet.has(r.id))
          );
        }
      }

      setFsStalls((prev) => prev.filter((s) => s.id !== stallId));
      setFsStallItems((prev) => prev.filter((si) => si.stallId !== stallId));
      setSeedStallOverrides((prev) => {
        const next = { ...prev, [stallId]: 'deleted' as const };
        writeLocalJson('ego_ole_seed_stall_mods_v1', next);
        return next;
      });
      const nextStallsTrash = { ...trashRegistry.stalls };
      delete nextStallsTrash[stallId];
      await persistTrashRegistry({
        stalls: nextStallsTrash,
        vendors: trashRegistry.vendors,
        products: trashRegistry.products,
      });
      await refreshAllSupabaseTables(false);
    },
    [
      isAdmin,
      isAppOwner,
      stalls,
      fsStalls,
      fsStallItems,
      vendors,
      vendorRequests,
      currentVendor,
      refreshAllSupabaseTables,
      trashRegistry,
      persistTrashRegistry,
    ]
  );

  const bulkRestoreFromTrash = useCallback(
    async (payload: {
      stallIds?: string[];
      vendorIds?: string[];
      productIds?: string[];
    }): Promise<{ restoredCount: number }> => {
      if (!isAdmin && !isAppOwner) throw new Error('Admin access required.');
      const nextStalls = { ...trashRegistry.stalls };
      const nextVendors = { ...trashRegistry.vendors };
      const nextProducts = { ...trashRegistry.products };
      let restoredCount = 0;

      for (const stallId of payload.stallIds || []) {
        if (nextStalls[stallId]) {
          delete nextStalls[stallId];
          restoredCount++;
        }
        for (const si of fsStallItems) {
          if (si.stallId === stallId && nextProducts[si.id]) {
            delete nextProducts[si.id];
          }
        }
      }
      for (const vendorId of payload.vendorIds || []) {
        if (nextVendors[vendorId]) {
          delete nextVendors[vendorId];
          restoredCount++;
        }
        for (const st of fsStalls) {
          if ((st.vendorId === vendorId || st.ownerId === vendorId) && nextStalls[st.id]) {
            delete nextStalls[st.id];
          }
        }
      }
      for (const productId of payload.productIds || []) {
        if (nextProducts[productId]) {
          delete nextProducts[productId];
          restoredCount++;
        }
      }

      if (restoredCount > 0) {
        await persistTrashRegistry({
          stalls: nextStalls,
          vendors: nextVendors,
          products: nextProducts,
        });
      }
      return { restoredCount };
    },
    [isAdmin, isAppOwner, fsStallItems, fsStalls, trashRegistry, persistTrashRegistry]
  );

  const bulkPermanentlyDeleteFromTrash = useCallback(
    async (payload: {
      stallIds?: string[];
      vendorIds?: string[];
      productIds?: string[];
    }): Promise<{ deletedCount: number }> => {
      if (!isAdmin && !isAppOwner) throw new Error('Only Owner or Admin can permanently delete items.');
      let deletedCount = 0;
      for (const pid of payload.productIds || []) {
        await permanentlyDeleteProduct(pid);
        deletedCount++;
      }
      for (const sid of payload.stallIds || []) {
        await permanentlyDeleteStall(sid);
        deletedCount++;
      }
      for (const vid of payload.vendorIds || []) {
        await executeConfirmedVendorDelete(vid);
        deletedCount++;
      }
      return { deletedCount };
    },
    [isAdmin, isAppOwner, permanentlyDeleteProduct, permanentlyDeleteStall, executeConfirmedVendorDelete]
  );

  const emptyTrash = useCallback(async (): Promise<{ deletedCount: number }> => {
    if (!isAdmin && !isAppOwner) throw new Error('Only Owner or Admin can empty Trash.');
    return bulkPermanentlyDeleteFromTrash({
      productIds: trashedProducts.map((p) => p.id),
      stallIds: trashedStalls.map((s) => s.id),
      vendorIds: trashedVendors.map((v) => v.id),
    });
  }, [
    isAdmin,
    isAppOwner,
    bulkPermanentlyDeleteFromTrash,
    trashedProducts,
    trashedStalls,
    trashedVendors,
  ]);

  // Vendor Onboarding Requests (Single shared logic for BOTH public vendor signup & Admin Create Stall for Vendor)
  const submitVendorOnboardingRequest = useCallback(
    async (payload: SubmitVendorOnboardingPayload): Promise<SubmitVendorOnboardingResult> => {
      const mode: 'vendor' | 'admin' = payload.mode === 'admin' ? 'admin' : 'vendor';
      if (mode === 'admin' && !isAdmin && !isAppOwner) {
        throw new Error('Admin access required to create a stall in Admin Mode.');
      }

      const cleanName = (payload.name || '').trim().slice(0, 80);
      const cleanPhone = normalizeVendorPhone(payload.phone);
      const rawPin = (payload.pin || '').trim();
      const rawBrandOrStall = (payload.stallName || payload.marketOrStall || '').trim().slice(0, 100);
      const cleanWhat = (payload.whatTheySell || 'General Market Goods').trim().slice(0, 240);

      if (!cleanName || cleanName.length < 2) throw new Error('Real Name is required');
      if (isInvalidDisplayName(cleanName)) {
        throw new Error('Real Name cannot be an email address or phone number.');
      }
      if (rawBrandOrStall && isInvalidDisplayName(rawBrandOrStall)) {
        throw new Error('Brand Name cannot be an email address or phone number.');
      }
      const cleanStallName = rawBrandOrStall || cleanName;
      const onboardingHasDistinctBrand =
        Boolean(rawBrandOrStall) &&
        rawBrandOrStall.toLowerCase() !== cleanName.toLowerCase();
      if (!isValidTenPlusPhone(cleanPhone)) throw new Error(PHONE_VALIDATION_ERROR);
      if (rawPin && !isValidPin(rawPin)) throw new Error('PIN must be 4 digits.');

      // Payout Bank Details validation (optional, but if ANY field is filled, ALL 3 are required)
      const rawBankName = (payload.bankName || '').trim();
      const rawAcctNum = cleanAccountDigits(payload.accountNumber);
      const rawAcctName = (payload.accountName || '').trim();
      const anyBankFieldFilled = Boolean(rawBankName || rawAcctNum || rawAcctName);
      if (anyBankFieldFilled) {
        if (!rawBankName) throw new Error('Please select a Bank Name for Payout Bank Details.');
        if (rawAcctNum.length !== 10) {
          throw new Error('Payout Account Number must be exactly 10 digits.');
        }
        if (isOwnerSafePayAccount(rawAcctNum, paymentSettings.accountNumber)) {
          throw new Error(
            "Enter the vendor's own payout bank account number, NOT the EGO OLE SafePay account."
          );
        }
        if (rawAcctName.length < 2) {
          throw new Error('Please enter the Account Name for Payout Bank Details.');
        }
      }

      const isBlacklisted = blacklistedAccounts.some(
        (b) =>
          b.accountNumber.includes(cleanPhone) ||
          b.accountNumber === `PHONE:${cleanPhone}` ||
          (anyBankFieldFilled &&
            rawAcctNum.length === 10 &&
            (b.accountNumber === rawAcctNum || b.accountNumber.endsWith(rawAcctNum)))
      );
      if (isBlacklisted) {
        throw new Error('This phone number or associated bank account has been blacklisted. Registration not permitted.');
      }

      // Check existing vendor account by phone — NEVER create duplicate vendor account
      const existingVendor = vendors.find(
        (v) =>
          v.role !== 'admin' &&
          normalizeVendorPhone(v.phone) === cleanPhone
      );
      const reusedExistingVendor = Boolean(existingVendor);
      const vendorId = existingVendor?.id || makeVendorDocId(cleanPhone);

      const pinUsed =
        rawPin ||
        cleanPhone.slice(-4) ||
        '1234';

      const localAuth = readLocalJson<Record<string, StoredVendorAuth>>(LOCAL_VENDOR_AUTH_KEY, {});
      let pinSalt = localAuth[vendorId]?.pinSalt || '';
      let pinHash = localAuth[vendorId]?.pinHash || '';
      const shouldUpdatePin = !reusedExistingVendor || Boolean(rawPin);
      if (shouldUpdatePin) {
        pinSalt = generatePinSalt();
        pinHash = await hashPinWithSalt(pinUsed, pinSalt);
        localAuth[vendorId] = {
          pinSalt,
          pinHash,
          role: 'vendor',
          brandName: existingVendor?.brandName || cleanStallName,
          phone: cleanPhone,
        };
        writeLocalJson(LOCAL_VENDOR_AUTH_KEY, localAuth);
      }

      // Plan selection is strictly REQUIRED in BOTH Vendor Mode and Admin Mode
      const requestedPlanId = (payload.planId || '').trim();
      if (!requestedPlanId) {
        throw new Error(PLAN_REQUIRED_ERROR);
      }
      const chosenPlanDef = getPlanFromCatalog(vendorPlanDefinitions, requestedPlanId);
      const requestedPayStatus =
        payload.paymentStatus ||
        (chosenPlanDef.amountNaira > 0 && mode === 'vendor' ? 'not_paid_yet' : 'free_trial');
      const planStartedAtMs = Date.now();
      const planExpiresAt =
        chosenPlanDef && chosenPlanDef.durationHours > 0
          ? planStartedAtMs + chosenPlanDef.durationHours * 3600000
          : undefined;

      const resolvedBankName = anyBankFieldFilled
        ? rawBankName
        : existingVendor?.bankName;
      const resolvedAcctNum = anyBankFieldFilled
        ? rawAcctNum
        : existingVendor?.accountNumber;
      const resolvedAcctName = anyBankFieldFilled
        ? rawAcctName
        : existingVendor?.accountName;

      const vendor: VendorAccount = {
        ...(existingVendor || {}),
        id: vendorId,
        fullName: existingVendor?.fullName || cleanName,
        displayName: existingVendor?.displayName || cleanStallName,
        brandName: existingVendor?.brandName || cleanStallName,
        phone: cleanPhone,
        role: 'vendor',
        status: 'active',
        ownerId: existingVendor?.ownerId || vendorId,
        pinResetCount: existingVendor?.pinResetCount || 0,
        ...(resolvedBankName ? { bankName: resolvedBankName } : {}),
        ...(resolvedAcctNum ? { accountNumber: resolvedAcctNum } : {}),
        ...(resolvedAcctName ? { accountName: resolvedAcctName } : {}),
        ...(mode === 'admin' && chosenPlanDef
          ? {
              currentPlan: chosenPlanDef.id,
              plan: chosenPlanDef.id,
              planExpiresAt,
              productLimit: chosenPlanDef.productLimit,
            }
          : existingVendor && isMeaningfulPlanId(existingVendor.currentPlan || existingVendor.plan)
            ? {
                currentPlan: isMeaningfulPlanId(existingVendor.currentPlan)
                  ? existingVendor.currentPlan
                  : existingVendor.plan,
                plan: isMeaningfulPlanId(existingVendor.currentPlan)
                  ? existingVendor.currentPlan
                  : existingVendor.plan,
              }
            : chosenPlanDef
              ? {
                  currentPlan: chosenPlanDef.id,
                  plan: chosenPlanDef.id,
                  planExpiresAt,
                  productLimit: chosenPlanDef.productLimit,
                }
              : {}),
      };

      await ensureTableColumnsLoaded('vendors');
      const serializedVendorPayload: Record<string, unknown> = serializeVendorRow({
        ...vendor,
        ...(shouldUpdatePin ? { pinSalt, pinHash } : {}),
      });
      if (!shouldUpdatePin) {
        delete serializedVendorPayload.pinSalt;
        delete serializedVendorPayload.pin_salt;
        delete serializedVendorPayload.pinHash;
        delete serializedVendorPayload.pin_hash;
      }
      await upsertResilient('vendors', serializedVendorPayload);
      setVendors((prev) => [
        vendor,
        ...prev.filter((v) => v.id !== vendorId && normalizeVendorPhone(v.phone) !== cleanPhone),
      ]);
      if (chosenPlanDef && (mode === 'admin' || !isMeaningfulPlanId(existingVendor?.currentPlan || existingVendor?.plan))) {
        const createdPlanSub: VendorPlanSubscription = {
          id: `sub_${vendorId}_${chosenPlanDef.id}`,
          planId: chosenPlanDef.id,
          planName: chosenPlanDef.name,
          planPrice: chosenPlanDef.priceDisplay,
          brandName: cleanStallName,
          status: 'active',
          planExpiresAt,
          productLimit: chosenPlanDef.productLimit,
          ownerId: vendorId,
        };
        setVendorPlans((prev) => [createdPlanSub, ...prev.filter((p) => p.ownerId !== vendorId)]);
      }

      // CRITICAL: Never sign Admin out / overwrite their vendor preview session when creating in Admin Mode
      if (mode === 'vendor') {
        setCurrentVendor(vendor);
        writeLocalJson(VENDOR_SESSION_KEY, vendor);
      }

      const isOnlineOnboarding = payload.marketId === '__online_only__' || payload.marketId === '__online_stall__';
      const isHomeOnboarding = payload.marketId === '__home_shop__';
      const isUnlistedOnboarding = payload.marketId === '__unlisted_market__';
      const market =
        !isOnlineOnboarding && !isHomeOnboarding && !isUnlistedOnboarding && payload.marketId
          ? markets.find((m) => m.id === payload.marketId)
          : undefined;
      const resolvedOnboardingState: SEState = payload.state || market?.state || 'Anambra';
      const resolvedOnboardingLga =
        (payload.lga || '').trim() ||
        market?.lga ||
        STATE_LGAS[resolvedOnboardingState]?.[0] ||
        'Awka South';
      const resolvedOnboardingTown =
        (payload.town || '').trim() || market?.town || resolvedOnboardingLga;
      const resolvedOnboardingMarketName = isOnlineOnboarding
        ? 'Online Stall'
        : isHomeOnboarding
          ? 'Home Shop'
          : (payload.unlistedMarketName || '').trim() ||
            payload.marketName ||
            market?.name ||
            `${resolvedOnboardingTown} Market`;

      const onboardingHasAnyTier = Boolean(
        payload.deliveryInMarketEnabled ||
          payload.deliveryInTownEnabled ||
          payload.deliveryInLgaEnabled ||
          payload.deliveryInStateEnabled ||
          payload.deliveryOtherSEEnabled
      );
      const onboardingOffersDelivery =
        payload.offersDelivery !== undefined
          ? Boolean(payload.offersDelivery)
          : onboardingHasAnyTier;

      // Ensure each additional stall for an existing vendor gets its own unique stall ID
      const allKnownStallIds = new Set([...fsStalls, ...stalls].map((s) => s.id));
      const baseStallId = `stall_${vendorId}`;
      const stallId = allKnownStallIds.has(baseStallId)
        ? `stall_${vendorId}_${Date.now().toString(36)}`
        : baseStallId;

      const isAdminImmediate = mode === 'admin';
      const stall: Stall = {
        id: stallId,
        slug: makeStallSlug(cleanStallName, stallId),
        vendorId,
        vendorName: cleanName,
        stallName: cleanStallName,
        brandName: onboardingHasDistinctBrand ? rawBrandOrStall : undefined,
        phone: cleanPhone,
        marketId: isOnlineOnboarding || isHomeOnboarding || isUnlistedOnboarding ? '' : market?.id || '',
        marketName: resolvedOnboardingMarketName,
        state: resolvedOnboardingState,
        lga: resolvedOnboardingLga,
        town: resolvedOnboardingTown,
        townOrMarket: resolvedOnboardingTown,
        marketDay: market?.marketDay || 'Eke',
        locationType: isOnlineOnboarding ? 'online_only' : isHomeOnboarding ? 'home_shop' : 'in_market',
        stallLocationType: isOnlineOnboarding ? 'online' : isUnlistedOnboarding ? 'other' : 'physical',
        isHomeBased: isHomeOnboarding,
        image:
          (payload.coverImage || payload.stallImage || '').trim() ||
          '/src/assets/images/stall_foodstuff_grains_1796057905689.jpg',
        profileImage: (payload.profileImage || '').trim() || undefined,
        description: cleanWhat,
        categories: Array.isArray(payload.categories)
          ? payload.categories.map((c) => String(c).trim()).filter(Boolean)
          : [],
        targetAudienceArea: payload.targetAudienceArea,
        pickupAvailable: true,
        pickupLocation: resolvedOnboardingMarketName,
        offersDelivery: onboardingOffersDelivery,
        deliveryFee: (() => {
          const raw =
            payload.deliveryFee !== undefined ? payload.deliveryFee : payload.deliveryInTownFee;
          return raw === null || raw === undefined
            ? null
            : Math.max(0, Math.round(Number(raw) || 0));
        })(),
        deliveryAreas: payload.deliveryAreas?.trim() || undefined,
        estimatedDeliveryTime: payload.estimatedDeliveryTime?.trim() || undefined,
        deliveryInMarketEnabled: Boolean(payload.deliveryInMarketEnabled),
        deliveryInMarketFee:
          payload.deliveryInMarketFee === null || payload.deliveryInMarketFee === undefined
            ? null
            : Math.max(0, Math.round(Number(payload.deliveryInMarketFee) || 0)),
        deliveryInTownEnabled: Boolean(payload.deliveryInTownEnabled),
        deliveryInTownFee:
          payload.deliveryInTownFee === null || payload.deliveryInTownFee === undefined
            ? null
            : Math.max(0, Math.round(Number(payload.deliveryInTownFee) || 0)),
        deliveryInLgaEnabled: Boolean(payload.deliveryInLgaEnabled),
        deliveryInLgaFee:
          payload.deliveryInLgaFee === null || payload.deliveryInLgaFee === undefined
            ? null
            : Math.max(0, Math.round(Number(payload.deliveryInLgaFee) || 0)),
        deliveryInStateEnabled: Boolean(payload.deliveryInStateEnabled),
        deliveryInStateFee:
          payload.deliveryInStateFee === null || payload.deliveryInStateFee === undefined
            ? null
            : Math.max(0, Math.round(Number(payload.deliveryInStateFee) || 0)),
        deliveryOtherSEEnabled: Boolean(payload.deliveryOtherSEEnabled),
        deliveryOtherSEFee:
          payload.deliveryOtherSEFee === null || payload.deliveryOtherSEFee === undefined
            ? null
            : Math.max(0, Math.round(Number(payload.deliveryOtherSEFee) || 0)),
        deliveryNote: payload.deliveryNote?.trim() || '',
        ...(anyBankFieldFilled
          ? {
              bankName: rawBankName,
              accountNumber: rawAcctNum,
              accountName: rawAcctName,
            }
          : resolvedBankName && resolvedAcctNum && resolvedAcctName
            ? {
                bankName: resolvedBankName,
                accountNumber: resolvedAcctNum,
                accountName: resolvedAcctName,
              }
            : {}),
        approvalStatus: isAdminImmediate ? 'approved' : 'pending',
        status: isAdminImmediate ? 'active' : 'pending',
        isActive: isAdminImmediate ? true : false,
        plan: chosenPlanDef.id,
        planId: chosenPlanDef.id,
        planName: chosenPlanDef.name,
        planStartedAt: planStartedAtMs,
        ...(planExpiresAt ? { planExpiresAt } : {}),
        ownerId: vendorId,
      };

      writeLocalStallCoverageMeta(stall);
      await ensureTableColumnsLoaded('stalls');
      const savedOnboardingStallRows = await upsertResilient('stalls', serializeStallRow(stall));
      const confirmedStall: Stall =
        savedOnboardingStallRows.length > 0
          ? {
              ...stall,
              ...normalizeStallRow(savedOnboardingStallRows[0]),
              state: stall.state,
              lga: stall.lga,
              town: stall.town,
              targetAudienceArea: stall.targetAudienceArea,
              offersDelivery: stall.offersDelivery,
              deliveryInMarketEnabled: stall.deliveryInMarketEnabled,
              deliveryInMarketFee: stall.deliveryInMarketFee,
              deliveryInTownEnabled: stall.deliveryInTownEnabled,
              deliveryInTownFee: stall.deliveryInTownFee,
              deliveryInLgaEnabled: stall.deliveryInLgaEnabled,
              deliveryInLgaFee: stall.deliveryInLgaFee,
              deliveryInStateEnabled: stall.deliveryInStateEnabled,
              deliveryInStateFee: stall.deliveryInStateFee,
              deliveryOtherSEEnabled: stall.deliveryOtherSEEnabled,
              deliveryOtherSEFee: stall.deliveryOtherSEFee,
              approvalStatus: stall.approvalStatus,
              status: stall.status,
              isActive: stall.isActive,
              image: stall.image,
              profileImage: stall.profileImage,
              plan: stall.plan,
              planId: stall.planId,
              planName: stall.planName,
              planStartedAt: stall.planStartedAt,
              ...(stall.planExpiresAt ? { planExpiresAt: stall.planExpiresAt } : {}),
              ...(stall.bankName ? { bankName: stall.bankName } : {}),
              ...(stall.accountNumber ? { accountNumber: stall.accountNumber } : {}),
              ...(stall.accountName ? { accountName: stall.accountName } : {}),
            }
          : stall;
      writeLocalStallCoverageMeta(confirmedStall);

      if (anyBankFieldFilled) {
        try {
          const bankMap = readLocalJson<Record<string, VendorPayoutBankDetails>>(
            LOCAL_VENDOR_PAYOUT_BANKS_KEY,
            {}
          );
          const entry: VendorPayoutBankDetails = {
            bankName: rawBankName,
            accountNumber: rawAcctNum,
            accountName: rawAcctName,
          };
          bankMap[vendorId] = entry;
          bankMap[confirmedStall.id] = entry;
          writeLocalJson(LOCAL_VENDOR_PAYOUT_BANKS_KEY, bankMap);
        } catch {
          // ignore local cache write error
        }
      }

      // Admin Mode: if paid, record confirmed plan payment & transaction ledger entry (no receipt upload needed)
      const isPaidStatus =
        mode === 'admin' &&
        (requestedPayStatus === 'paid_cash' ||
          requestedPayStatus === 'paid_transfer' ||
          requestedPayStatus === 'paid_paystack');
      if (isPaidStatus && chosenPlanDef) {
        const collector =
          (payload.collectedByAdmin || '').trim() ||
          activeActorId ||
          SUPER_ADMIN_EMAIL;
        const paidAmount =
          payload.paidAmount !== undefined && Number(payload.paidAmount) >= 0
            ? Math.round(Number(payload.paidAmount))
            : Math.round(Number(chosenPlanDef.amountNaira) || 0);
        const paidDateIso = payload.paidDate
          ? `${payload.paidDate}T12:00:00.000Z`
          : new Date().toISOString();
        const paymentId = `pp_admin_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
        const methodLabel =
          requestedPayStatus === 'paid_cash'
            ? 'CASH'
            : requestedPayStatus === 'paid_paystack'
              ? 'PAYSTACK'
              : 'TRANSFER';
        const paymentRecord: PlanPayment = {
          id: paymentId,
          vendorId,
          vendorName: cleanStallName,
          planId: chosenPlanDef.id,
          planName: chosenPlanDef.name,
          amount: paidAmount,
          method: requestedPayStatus === 'paid_paystack' ? 'paystack' : 'bank_transfer',
          senderName: `Collected by ${collector} (${methodLabel})`,
          reference: `ADMIN-${methodLabel}-${Date.now().toString(36).toUpperCase()}`,
          proofImage: '',
          status: 'approved',
          durationHours: chosenPlanDef.durationHours,
          productLimit: chosenPlanDef.productLimit,
          reviewedBy: collector,
          ownerId: vendorId,
          createdAt: paidDateIso,
        };
        const txRecord: TransactionLedgerRecord = {
          id: `tx_plan_${paymentId}`,
          orderId: `PLAN-${paymentId}`,
          paystackReference: requestedPayStatus === 'paid_paystack' ? paymentRecord.reference : '',
          customer: `${cleanStallName} (${methodLabel})`,
          vendorId,
          grossAmount: paidAmount,
          deliveryFee: 0,
          commission3Percent: 0,
          netVendorEarning: 0,
          paymentStatus: 'paid',
          payoutStatus: 'not_applicable',
          refundStatus: 'none',
          createdAt: paidDateIso,
          updatedAtMs: Date.now(),
        };
        try {
          await upsertFinancialRecordStrict('plan_payments', serializePlanPaymentRow(paymentRecord));
          await upsertFinancialRecordStrict('transactions', serializeTransactionRow(txRecord));
          setPlanPayments((prev) => [paymentRecord, ...prev.filter((p) => p.id !== paymentRecord.id)]);
          setTransactions((prev) => [txRecord, ...prev.filter((t) => t.id !== txRecord.id)]);
        } catch (finErr) {
          console.warn('Admin plan payment ledger write failed:', finErr);
        }
      }

      try {
        await refreshStallsFromSupabase();
      } catch {
        setFsStalls((prev) => [confirmedStall, ...prev.filter((s) => s.id !== confirmedStall.id)]);
      }

      const req: VendorOnboardingRequest = {
        id: `vreq_${Date.now().toString(36)}`,
        name: cleanName,
        phone: cleanPhone,
        marketOrStall: cleanStallName,
        whatTheySell: cleanWhat,
        status: isAdminImmediate ? 'approved' : 'pending',
        vendorId,
        linkedStallId: confirmedStall.id,
        planId: chosenPlanDef.id,
        planName: chosenPlanDef.name,
        planAmount: Math.round(Number(chosenPlanDef.amountNaira) || 0),
        paymentStatus: requestedPayStatus,
        state: resolvedOnboardingState,
        lga: resolvedOnboardingLga,
        town: resolvedOnboardingTown,
        marketName: resolvedOnboardingMarketName,
        categories:
          payload.categories && payload.categories.length > 0 ? payload.categories : ['Foodstuff'],
        ...(payload.stallImage ? { stallImage: payload.stallImage } : {}),
        offersDelivery: onboardingOffersDelivery,
        ...(payload.deliveryAreas?.trim() ? { deliveryAreas: payload.deliveryAreas.trim() } : {}),
        ...(payload.estimatedDeliveryTime?.trim()
          ? { estimatedDeliveryTime: payload.estimatedDeliveryTime.trim() }
          : {}),
        ...(payload.deliveryNote?.trim() ? { deliveryNote: payload.deliveryNote.trim() } : {}),
        ...(resolvedBankName ? { bankName: resolvedBankName } : {}),
        ...(resolvedAcctNum ? { accountNumber: resolvedAcctNum } : {}),
        ...(resolvedAcctName ? { accountName: resolvedAcctName } : {}),
        ownerId: vendorId,
        ...(isAdminImmediate
          ? {
              reviewedBy:
                (payload.collectedByAdmin || '').trim() || activeActorId || SUPER_ADMIN_EMAIL,
            }
          : {}),
        createdAt: Date.now(),
      };
      try {
        await upsertFinancialRecordStrict('vendor_requests', serializeVendorRequestRow(req));
        setVendorRequests((prev) => [req, ...prev.filter((r) => r.id !== req.id)]);
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Failed to save vendor onboarding request to Supabase.';
        setFinancialSyncError(msg);
        throw new Error(msg);
      }

      // Emit exact Admin notification for vendor self-applications
      if (!isAdminImmediate) {
        emitAppNotification({
          id: `notif_vreq_${req.id}`,
          type: 'vendor_application',
          title: 'New Vendor Application (Pending Review)',
          message: `New vendor application: ${cleanStallName}, ${resolvedOnboardingMarketName}, Plan: ${chosenPlanDef.name}, Phone: ${cleanPhone}`,
          vendorId,
          vendorName: cleanStallName,
          vendorPhoto: payload.stallImage || '',
          vendorPhone: cleanPhone,
          stallId: confirmedStall.id,
          stallSlug: confirmedStall.slug || confirmedStall.id,
          stallLocation: `${resolvedOnboardingMarketName}, ${resolvedOnboardingState}`,
          marketId: confirmedStall.marketId || '',
          marketName: resolvedOnboardingMarketName,
          marketDay: confirmedStall.marketDay || 'All',
          targetRole: 'admin',
          relatedId: req.id,
          linkUrl: '/ego-ole-owner-2026?tab=vendors',
          createdBy: vendorId,
          dedupeKey: `new_vendor_app_${req.id}`,
          sendApp: true,
          sendPush: true,
        });
      }

      // Template 12: New Vendor Join push (only notify when immediately active in Admin Mode)
      if (isAdminImmediate) {
        const vendorJoinLocation =
          resolveMarketCity(confirmedStall) ||
          (confirmedStall.customLocation || '').split(',')[0]?.trim() ||
          confirmedStall.state ||
          'South East';
        void sendAutomatedTemplatePush({
          templateNumber: 12,
          state: confirmedStall.state,
          location: vendorJoinLocation,
          realName: vendor.fullName || confirmedStall.vendorName,
          brandName:
            confirmedStall.brandName ||
            (vendor.brandName &&
            vendor.fullName &&
            vendor.brandName.trim().toLowerCase() !== vendor.fullName.trim().toLowerCase()
              ? vendor.brandName
              : undefined),
          stallName: confirmedStall.brandName ? confirmedStall.stallName : undefined,
          marketName: confirmedStall.marketName,
          marketType:
            confirmedStall.stallLocationType === 'online' ? 'Online' : 'Physical Market',
          marketLocation: confirmedStall.customLocation || confirmedStall.marketName,
          url: confirmedStall.slug ? `/stall/${confirmedStall.slug}` : '/stalls',
          dedupeKey: `vendor_join_${confirmedStall.id}`,
        });
      }

      return {
        request: req,
        vendor,
        stall: confirmedStall,
        pinUsed: shouldUpdatePin ? pinUsed : '(existing PIN kept)',
        autoCreatedAccount: !reusedExistingVendor,
        reusedExistingVendor,
        planName: chosenPlanDef.name,
        planAmount: Math.round(Number(chosenPlanDef.amountNaira) || 0),
        planExpiresAt,
        paymentStatus: requestedPayStatus,
      };
    },
    [
      isAdmin,
      isAppOwner,
      vendors,
      fsStalls,
      stalls,
      markets,
      refreshStallsFromSupabase,
      blacklistedAccounts,
      vendorPlanDefinitions,
      paymentSettings.accountNumber,
      activeActorId,
      emitAppNotification,
    ]
  );

  const approveVendorOnboardingRequest = useCallback(
    async (requestId: string) => {
      if (!isAdmin) throw new Error('Admin access required.');
      const reviewedBy = activeActorId || 'admin';
      const targetReq = vendorRequests.find((r) => r.id === requestId);
      try {
        await updateFinancialRecordStrict('vendor_requests', requestId, {
          status: 'approved',
          reviewed_by: reviewedBy,
          updated_at: new Date().toISOString(),
        });
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Failed to approve vendor request in Supabase.';
        setFinancialSyncError(msg);
        throw new Error(msg);
      }
      setVendorRequests((prev) =>
        prev.map((r) =>
          r.id === requestId ? { ...r, status: 'approved', reviewedBy } : r
        )
      );
      // Activate linked pending stall(s) immediately so they appear publicly as Active
      const linkedPendingStalls = [...fsStalls, ...stalls].filter(
        (s) =>
          (targetReq?.linkedStallId && s.id === targetReq.linkedStallId) ||
          (targetReq?.vendorId &&
            (s.vendorId === targetReq.vendorId || s.ownerId === targetReq.vendorId) &&
            (s.approvalStatus === 'pending' || s.status === 'pending'))
      );
      const uniqueIds = Array.from(new Set(linkedPendingStalls.map((s) => s.id)));
      for (const sId of uniqueIds) {
        await updateResilient('stalls', sId, {
          approvalStatus: 'approved',
          approval_status: 'approved',
          status: 'active',
          isActive: true,
          is_active: true,
          rejectionReason: '',
          rejection_reason: '',
        }).catch(() => {});
      }
      if (uniqueIds.length > 0) {
        setFsStalls((prev) =>
          prev.map((s) =>
            uniqueIds.includes(s.id)
              ? { ...s, approvalStatus: 'approved', status: 'active', isActive: true, rejectionReason: undefined }
              : s
          )
        );
      }
      if (targetReq) {
        emitAppNotification({
          id: `notif_vapp_ok_${requestId}`,
          type: 'stall_approved',
          title: 'Stall Approved — You Are LIVE!',
          message: `Your stall "${targetReq.marketOrStall}" has been approved by Admin and is now active on EGO OLE!`,
          vendorId: targetReq.vendorId || '',
          vendorName: targetReq.marketOrStall,
          vendorPhoto: targetReq.stallImage || '',
          vendorPhone: targetReq.phone,
          stallId: targetReq.linkedStallId || uniqueIds[0] || '',
          stallLocation: targetReq.marketName || targetReq.marketOrStall,
          marketName: targetReq.marketName || '',
          targetRole: 'vendor',
          targetUserId: targetReq.vendorId || targetReq.ownerId || '',
          targetPhone: targetReq.phone,
          relatedId: targetReq.linkedStallId || requestId,
          linkUrl: '/vendor/dashboard',
          createdBy: reviewedBy,
          dedupeKey: `vendor_approved_${requestId}`,
          sendApp: true,
          sendPush: true,
        });
      }
    },
    [isAdmin, activeActorId, vendorRequests, fsStalls, stalls, emitAppNotification]
  );

  const rejectVendorOnboardingRequest = useCallback(
    async (requestId: string, reason?: string) => {
      if (!isAdmin) throw new Error('Admin access required.');
      const reviewedBy = activeActorId || 'admin';
      const cleanReason = (reason || '').trim();
      const targetReq = vendorRequests.find((r) => r.id === requestId);
      const updatedReq: VendorOnboardingRequest | null = targetReq
        ? {
            ...targetReq,
            status: 'rejected',
            reviewedBy,
            ...(cleanReason ? { rejectionReason: cleanReason } : {}),
          }
        : null;
      try {
        if (updatedReq) {
          await upsertFinancialRecordStrict('vendor_requests', serializeVendorRequestRow(updatedReq));
        } else {
          await updateFinancialRecordStrict('vendor_requests', requestId, {
            status: 'rejected',
            reviewed_by: reviewedBy,
            updated_at: new Date().toISOString(),
          });
        }
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Failed to reject vendor request in Supabase.';
        setFinancialSyncError(msg);
        throw new Error(msg);
      }
      setVendorRequests((prev) =>
        prev.map((r) =>
          r.id === requestId
            ? {
                ...r,
                status: 'rejected',
                reviewedBy,
                ...(cleanReason ? { rejectionReason: cleanReason } : {}),
              }
            : r
        )
      );
      // Mark linked pending stall(s) as rejected with reason so vendor sees it & can resubmit
      if (targetReq) {
        const linkedPendingStalls = [...fsStalls, ...stalls].filter(
          (s) =>
            (targetReq.linkedStallId && s.id === targetReq.linkedStallId) ||
            (targetReq.vendorId &&
              (s.vendorId === targetReq.vendorId || s.ownerId === targetReq.vendorId) &&
              (s.approvalStatus === 'pending' || s.status === 'pending'))
        );
        const uniqueIds = Array.from(new Set(linkedPendingStalls.map((s) => s.id)));
        for (const sId of uniqueIds) {
          await updateResilient('stalls', sId, {
            approvalStatus: 'rejected',
            approval_status: 'rejected',
            status: 'pending',
            isActive: false,
            is_active: false,
            rejectionReason: cleanReason,
            rejection_reason: cleanReason,
          }).catch(() => {});
        }
        if (uniqueIds.length > 0) {
          setFsStalls((prev) =>
            prev.map((s) =>
              uniqueIds.includes(s.id)
                ? {
                    ...s,
                    approvalStatus: 'rejected',
                    status: 'pending',
                    isActive: false,
                    rejectionReason: cleanReason || undefined,
                  }
                : s
            )
          );
        }
        emitAppNotification({
          id: `notif_vapp_rej_${requestId}_${Date.now().toString(36)}`,
          type: 'stall_rejected',
          title: 'Vendor Application Rejected',
          message: `Your stall application "${targetReq.marketOrStall}" was rejected.${
            cleanReason ? ` Reason: ${cleanReason}` : ''
          } Update your details in My Stall and resubmit.`,
          vendorId: targetReq.vendorId || '',
          vendorName: targetReq.marketOrStall,
          vendorPhoto: targetReq.stallImage || '',
          vendorPhone: targetReq.phone,
          stallId: targetReq.linkedStallId || uniqueIds[0] || '',
          stallLocation: targetReq.marketName || targetReq.marketOrStall,
          marketName: targetReq.marketName || '',
          targetRole: 'vendor',
          targetUserId: targetReq.vendorId || targetReq.ownerId || '',
          targetPhone: targetReq.phone,
          relatedId: targetReq.linkedStallId || requestId,
          linkUrl: '/vendor/dashboard',
          createdBy: reviewedBy,
          dedupeKey: `vendor_rejected_${requestId}_${cleanReason.slice(0, 24)}`,
          sendApp: true,
          sendPush: true,
        });
      }
    },
    [isAdmin, activeActorId, vendorRequests, fsStalls, stalls, emitAppNotification]
  );

  const deleteVendorOnboardingRequests = useCallback(
    async (requestIds: string[]): Promise<{ deletedCount: number }> => {
      if (!isAdmin && !isAppOwner) {
        throw new Error('Only Owner or Admin can delete vendor applications.');
      }
      const uniqueIds = Array.from(new Set(requestIds.map((id) => (id || '').trim()).filter(Boolean)));
      if (uniqueIds.length === 0) return { deletedCount: 0 };

      for (const id of uniqueIds) {
        await deleteRowConfirmed('vendor_requests', id);
      }

      const deletedSet = new Set(uniqueIds);
      setVendorRequests((prev) => prev.filter((r) => !deletedSet.has(r.id)));
      const legacyReqs = readLocalJson<VendorOnboardingRequest[]>(LOCAL_VENDOR_REQS_KEY, []);
      if (Array.isArray(legacyReqs) && legacyReqs.length > 0) {
        writeLocalJson(
          LOCAL_VENDOR_REQS_KEY,
          legacyReqs.filter((r) => r && !deletedSet.has(r.id))
        );
      }
      return { deletedCount: uniqueIds.length };
    },
    [isAdmin, isAppOwner]
  );

  const setRecordsArchived = useCallback(
    async (scope: AdminArchiveScope, ids: string[], archived: boolean): Promise<void> => {
      if (!isAdmin && !isAppOwner) {
        throw new Error('Only Owner or Admin can archive records.');
      }
      const uniqueIds = Array.from(new Set(ids.map((id) => (id || '').trim()).filter(Boolean)));
      if (uniqueIds.length === 0) return;

      const nextReg: AdminArchivedRegistry = {
        ...createEmptyArchiveRegistry(),
        ...adminArchivedRegistry,
        [scope]: { ...(adminArchivedRegistry[scope] || {}) },
      };
      const nowIso = new Date().toISOString();
      const nowMs = Date.now();
      for (const id of uniqueIds) {
        if (archived) nextReg[scope][id] = nowIso;
        else delete nextReg[scope][id];
      }
      await persistAdminArchivedRegistry(nextReg);

      if (scope === 'payments') {
        setPlanPayments((prev) =>
          prev.map((p) =>
            uniqueIds.includes(p.id)
              ? { ...p, archived, archivedAtMs: archived ? nowMs : undefined }
              : p
          )
        );
        for (const id of uniqueIds) {
          await updateResilient('plan_payments', id, {
            archived,
            archived_at: archived ? nowIso : null,
          }).catch(() => {});
        }
      } else if (scope === 'safepay') {
        const idSet = new Set(uniqueIds);
        setFsOrders((prev) =>
          prev.map((o) =>
            idSet.has(o.id) ? { ...o, archived, archivedAtMs: archived ? nowMs : undefined } : o
          )
        );
        setLocalOrders((prev) =>
          prev.map((o) =>
            idSet.has(o.id) ? { ...o, archived, archivedAtMs: archived ? nowMs : undefined } : o
          )
        );
        for (const id of uniqueIds) {
          await updateResilient('orders', id, {
            archived,
            archived_at: archived ? nowIso : null,
          }).catch(() => {});
          await updateResilient('deliveries', id, {
            archived,
            archived_at: archived ? nowIso : null,
          }).catch(() => {});
        }
      } else if (scope === 'kyc') {
        setVendorKycRecords((prev) => {
          const next = { ...prev };
          for (const id of uniqueIds) {
            if (next[id]) {
              next[id] = { ...next[id], archived, archivedAtMs: archived ? nowMs : undefined };
            }
          }
          return next;
        });
        for (const id of uniqueIds) {
          await updateResilient('vendor_kyc', id, {
            archived,
            archived_at: archived ? nowIso : null,
          }).catch(() => {});
        }
      }
    },
    [isAdmin, isAppOwner, adminArchivedRegistry, persistAdminArchivedRegistry]
  );

  // =========================================================================
  // ORDERS & ESCROW (SUPABASE DELIVERIES + TRANSACTIONS LEDGER)
  // =========================================================================

  const persistOrderRecord = useCallback(async (order: Order) => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      throw new Error('You appear offline. Reconnect and tap Retry to save order.');
    }

    const existingOrder = [...fsOrders, ...localOrders].find((o) => o.id === order.id);
    if (existingOrder) {
      // Immutability lock: core financial & identity fields can NEVER be modified after order creation
      if (
        existingOrder.orderCode !== order.orderCode ||
        Number(existingOrder.totalAmount) !== Number(order.totalAmount) ||
        Number(existingOrder.productPrice) !== Number(order.productPrice) ||
        Number(existingOrder.unitPrice) !== Number(order.unitPrice) ||
        Number(existingOrder.quantity) !== Number(order.quantity) ||
        Number(existingOrder.deliveryFee) !== Number(order.deliveryFee) ||
        Number(existingOrder.safePayFee) !== Number(order.safePayFee) ||
        existingOrder.stallId !== order.stallId ||
        existingOrder.vendorOwnerId !== order.vendorOwnerId ||
        (existingOrder.escrowBankName || '') !== (order.escrowBankName || '')
      ) {
        throw new Error('Order amount, Order ID, and bank details are locked and cannot be edited after creation.');
      }
    }

    const ledgerRow = buildTransactionLedgerFromOrder(order);
    let savedToSupabase = false;
    const technicalErrors: string[] = [];

    const runWithDeadline = async () => {
      // 1. Try validated server API first with AbortController (6s budget so fallback still fits within 10s)
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const apiTimer = controller ? window.setTimeout(() => controller.abort(), 6000) : null;
      try {
        const apiRes = await fetch('/api/receipts/save-order', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ order }),
          ...(controller ? { signal: controller.signal } : {}),
        });
        if (apiRes.ok) {
          const apiJson = (await apiRes.json().catch(() => ({}))) as { persisted?: boolean };
          if (apiJson?.persisted) {
            savedToSupabase = true;
          }
        } else {
          const errJson = (await apiRes.json().catch(() => ({}))) as { error?: string };
          technicalErrors.push(`api(${apiRes.status}): ${errJson?.error || 'unavailable'}`);
        }
      } catch (apiErr) {
        technicalErrors.push(`api: ${apiErr instanceof Error ? apiErr.message : String(apiErr)}`);
      } finally {
        if (apiTimer !== null) window.clearTimeout(apiTimer);
      }

      // 2. Fallback to direct client Supabase RPC + resilient table upserts if server route couldn't persist
      if (!savedToSupabase) {
        void upsertFinancialRecordStrict('transactions', serializeTransactionRow(ledgerRow)).catch((txErr) => {
          technicalErrors.push(txErr instanceof Error ? txErr.message : String(txErr));
        });

        if (supabase) {
          try {
            const rpcRes = await Promise.race([
              supabase.rpc('ego_create_guest_order', { p_order: order }),
              new Promise<never>((_, reject) =>
                window.setTimeout(() => reject(new Error('rpc timeout')), 4000)
              ),
            ]);
            if (!rpcRes.error) {
              savedToSupabase = true;
            } else {
              technicalErrors.push(`rpc: ${rpcRes.error.message}`);
            }
          } catch (rpcEx) {
            technicalErrors.push(`rpc: ${rpcEx instanceof Error ? rpcEx.message : String(rpcEx)}`);
          }
        }

        if (!savedToSupabase) {
          const [delivRes, ordersSaveRes] = await Promise.allSettled([
            upsertResilient('deliveries', serializeDeliveryRow(order)),
            upsertResilient('orders', serializeDeliveryRow(order)),
          ]);
          if (delivRes.status === 'fulfilled' || ordersSaveRes.status === 'fulfilled') {
            savedToSupabase = true;
          } else {
            const dErr =
              delivRes.status === 'rejected'
                ? delivRes.reason instanceof Error
                  ? delivRes.reason.message
                  : String(delivRes.reason)
                : '';
            const oErr =
              ordersSaveRes.status === 'rejected'
                ? ordersSaveRes.reason instanceof Error
                  ? ordersSaveRes.reason.message
                  : String(ordersSaveRes.reason)
                : '';
            if (dErr) technicalErrors.push(`deliveries: ${dErr}`);
            if (oErr) technicalErrors.push(`orders: ${oErr}`);
          }
        }
      }
    };

    try {
      await Promise.race([
        runWithDeadline(),
        new Promise<never>((_, reject) =>
          window.setTimeout(
            () => reject(new Error('Order save timed out. Please tap Retry.')),
            10000
          )
        ),
      ]);
    } catch (deadlineErr) {
      if (!savedToSupabase) {
        const errMsg = deadlineErr instanceof Error ? deadlineErr.message : String(deadlineErr);
        console.error('[persistOrderRecord] Failed or timed out saving order:', technicalErrors.join(' | ') || errMsg);
        setFinancialSyncError('Order could not be saved.');
        throw new Error('Order could not be saved. Please tap Retry.');
      }
    }

    if (!savedToSupabase) {
      console.error('[persistOrderRecord] Failed to save order to Supabase:', technicalErrors.join(' | '));
      setFinancialSyncError('Order could not be saved.');
      throw new Error('Order could not be saved. Please tap Retry.');
    }

    const existingLocal = readLocalJson<Order[]>(LOCAL_ORDERS_KEY, []);
    const nextLocalOrders = [order, ...existingLocal.filter((o) => o.id !== order.id)].slice(0, 100);
    writeLocalJson(LOCAL_ORDERS_KEY, nextLocalOrders);

    setTransactions((prev) =>
      prev.some((t) => t.id === ledgerRow.id)
        ? prev.map((t) => (t.id === ledgerRow.id ? ledgerRow : t))
        : [ledgerRow, ...prev]
    );
    setFsOrders((prev) =>
      prev.some((o) => o.id === order.id)
        ? prev.map((o) => (o.id === order.id ? order : o))
        : [order, ...prev]
    );
    setLocalOrders(nextLocalOrders);
  }, [fsOrders, localOrders]);

  const uploadDirectPayReceipt = useCallback(
    async (payload: { orderCode: string; receiptImageUrl?: string }): Promise<Order> => {
      const cleanCode = (payload.orderCode || '').trim();
      const cleanImage = (payload.receiptImageUrl || '').trim();
      if (!cleanCode) throw new Error('Missing Order ID.');

      const storedLocal = readLocalJson<Order[]>(LOCAL_ORDERS_KEY, []);
      const target = [...orders, ...localOrders, ...storedLocal].find(
        (o) => o.orderCode === cleanCode || o.id === `ord_${cleanCode}`
      );
      if (!target) {
        throw new Error(`Order ${cleanCode} could not be found.`);
      }

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        throw new Error('You appear offline. Reconnect and tap Retry to upload receipt.');
      }

      const hasNewReceipt = Boolean(cleanImage);
      const updatedOrder: Order = {
        ...target,
        ...(hasNewReceipt ? { receiptImageUrl: cleanImage } : {}),
        directPayStatus: 'receipt_uploaded',
      };

      let updatedRemote = false;
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const apiTimer = controller ? window.setTimeout(() => controller.abort(), 8000) : null;
      try {
        const apiRes = await fetch('/api/receipts/attach-receipt', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            orderId: target.id,
            orderCode: target.orderCode,
            receiptImageUrl: cleanImage || undefined,
          }),
          ...(controller ? { signal: controller.signal } : {}),
        });
        if (apiRes.ok) {
          const json = (await apiRes.json().catch(() => ({}))) as { persisted?: boolean };
          if (json?.persisted) {
            updatedRemote = true;
          }
        }
      } catch (err) {
        console.warn('[uploadDirectPayReceipt api fallback]', err);
      } finally {
        if (apiTimer !== null) window.clearTimeout(apiTimer);
      }

      if (!updatedRemote && supabase) {
        try {
          const rpcRes = await Promise.race([
            supabase.rpc('ego_attach_direct_pay_receipt', {
              p_order_id: target.id,
              p_order_code: target.orderCode,
              p_receipt_url: cleanImage || null,
            }),
            new Promise<never>((_, reject) =>
              window.setTimeout(() => reject(new Error('rpc timeout')), 5000)
            ),
          ]);
          if (!rpcRes.error && rpcRes.data && (rpcRes.data as { ok?: boolean }).ok) {
            updatedRemote = true;
          }
        } catch (err) {
          console.warn('[uploadDirectPayReceipt rpc fallback]', err);
        }
      }

      if (!updatedRemote) {
        await persistOrderRecord(updatedOrder);
      }

      // Run fake bank teller flagging + duplicate SHA-256 hash analysis ASYNC (never blocks UI save)
      if (hasNewReceipt) {
        const ownerVendor = vendors.find(
          (v) => v.id === target.vendorOwnerId || v.id === target.stallId
        );
        void analyzeTellerOnServer({
          orderId: target.id,
          orderCode: target.orderCode,
          receiptImageUrl: cleanImage,
          totalAmount: target.totalAmount,
          createdAtMs: target.snapshotTimestamp || Date.now(),
          paymentType: target.paymentType,
          expectedRecipientAccount:
            target.paymentType === 'safe_pay'
              ? paymentSettings.accountNumber || ''
              : ownerVendor?.accountNumber || '',
          expectedRecipientName:
            target.paymentType === 'safe_pay'
              ? paymentSettings.accountName || 'EGO OLE'
              : ownerVendor?.accountName || target.stallName || '',
        })
          .then((analysis) => {
            if (!analysis.ok) return;
            const enriched: Order = {
              ...updatedOrder,
              ...(analysis.receiptImageHash ? { receiptImageHash: analysis.receiptImageHash } : {}),
              tellerSuspect: Boolean(analysis.tellerSuspect),
              tellerFlagReasons: analysis.tellerFlagReasons || [],
              ...(analysis.tellerOcrData ? { tellerOcrData: analysis.tellerOcrData } : {}),
            };
            setFsOrders((prev) => prev.map((o) => (o.id === enriched.id ? enriched : o)));
            setLocalOrders((prev) => {
              const next = prev.map((o) => (o.id === enriched.id ? enriched : o));
              writeLocalJson(LOCAL_ORDERS_KEY, next);
              return next;
            });
            if (analysis.tellerSuspect) {
              emitAppNotification({
                id: `notif_suspect_${target.orderCode}`,
                type: 'receipt_uploaded',
                title: `SUSPECT Teller Flagged (${target.orderCode})`,
                message: `Suspect teller flagged on ${target.orderCode}: ${(analysis.tellerFlagReasons || []).join(' ')}`,
                vendorId: target.vendorOwnerId,
                vendorName: target.stallName,
                vendorPhone: target.vendorPhone,
                stallId: target.stallId,
                targetRole: 'admin',
                relatedId: target.orderCode,
                linkUrl: '/ego-ole-owner-2026?tab=orders_disputes',
                dedupeKey: `admin_suspect_${target.orderCode}`,
                sendPush: true,
              });
            }
          })
          .catch(() => {});
      }

      setFsOrders((prev) =>
        prev.some((o) => o.id === updatedOrder.id)
          ? prev.map((o) => (o.id === updatedOrder.id ? updatedOrder : o))
          : [updatedOrder, ...prev]
      );
      setLocalOrders((prev) => {
        const next = [updatedOrder, ...prev.filter((o) => o.id !== updatedOrder.id)].slice(0, 100);
        writeLocalJson(LOCAL_ORDERS_KEY, next);
        return next;
      });

      const targetVendor = vendors.find(
        (v) => v.id === target.vendorOwnerId || v.id === target.stallId
      );
      const targetVendorId = target.vendorOwnerId || targetVendor?.id;
      const targetVendorPhone = target.vendorPhone || targetVendor?.phone || '';
      const productLabel = `${target.itemName || 'Product'}${target.variantLabel ? ` (${target.variantLabel})` : ''}`;
      const amountFormatted = Math.max(1, Math.round(Number(target.totalAmount) || 0)).toLocaleString('en-NG');
      const lagosTime = formatReceiptDateTime(Date.now());
      const buyerLoc =
        [target.buyerTown, target.buyerState].filter(Boolean).join(', ') ||
        [target.vendorTown, target.vendorState].filter(Boolean).join(', ') ||
        'Nigeria';

      const receiptMsg = `New order from your store: ${productLabel}, ₦${amountFormatted}`;
      const adminReceiptMsg =
        `Receipt uploaded (${target.orderCode}): ${productLabel}, ₦${amountFormatted}` +
        `${updatedOrder.tellerSuspect ? ' [SUSPECT TELLER FLAGGED]' : ''}` +
        ` | Buyer: ${target.buyerName || 'Market Buyer'} (${target.buyerAccountPhone || target.buyerPhone || 'No phone'})` +
        ` | Location: ${buyerLoc}` +
        ` | Vendor: ${target.stallName || 'Vendor'} (${targetVendorPhone || 'No phone'})` +
        ` | Time: ${lagosTime}`;

      const notifTitle = hasNewReceipt
        ? `Receipt Uploaded (${target.orderCode})`
        : `Payment Notice (${target.orderCode})`;

      // 1) Notify Vendor who owns stall
      emitAppNotification({
        id: `notif_rcpt_vnd_${target.orderCode}`,
        type: 'receipt_uploaded',
        title: notifTitle,
        message: receiptMsg,
        vendorId: targetVendorId,
        vendorName: target.stallName,
        vendorPhone: targetVendorPhone,
        stallId: target.stallId,
        targetRole: 'vendor',
        targetUserId: targetVendorId,
        targetPhone: targetVendorPhone,
        relatedId: target.orderCode,
        linkUrl: '/vendor/dashboard?tab=orders',
        dedupeKey: `vendor_receipt_${target.orderCode}_${hasNewReceipt ? 'img' : 'paid'}`,
        sendPush: true,
      });

      // 2) Notify Admin with full buyer phone, location, vendor & Lagos time
      emitAppNotification({
        id: `notif_rcpt_adm_${target.orderCode}`,
        type: 'receipt_uploaded',
        title: updatedOrder.tellerSuspect
          ? `SUSPECT Teller Flagged (${target.orderCode})`
          : notifTitle,
        message: adminReceiptMsg,
        vendorId: targetVendorId,
        vendorName: target.stallName,
        vendorPhone: targetVendorPhone,
        stallId: target.stallId,
        targetRole: 'admin',
        relatedId: target.orderCode,
        linkUrl: '/ego-ole-owner-2026?tab=orders_disputes',
        dedupeKey: `admin_receipt_${target.orderCode}_${hasNewReceipt ? 'img' : 'paid'}`,
        sendPush: true,
      });

      // 3) Targeted pushes to Vendor & Admin
      void fetch('/api/push/custom-send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: `EGO OLE: ${notifTitle}`,
          message: receiptMsg,
          audience: 'vendors',
          targetVendorId,
          targetStallId: target.stallId,
          orderCode: target.orderCode,
          eventType: 'receipt_uploaded',
          url: `/vendor?tab=orders&order=${encodeURIComponent(target.orderCode)}`,
        }),
      }).catch(() => {});

      void fetch('/api/push/custom-send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: updatedOrder.tellerSuspect
            ? `EGO OLE: Suspect Teller (${target.orderCode})`
            : `EGO OLE: ${notifTitle}`,
          message: adminReceiptMsg,
          audience: 'admins',
          targetRole: 'admin',
          orderCode: target.orderCode,
          eventType: 'receipt_uploaded',
          url: '/ego-ole-owner-2026?tab=orders_disputes',
        }),
      }).catch(() => {});

      return updatedOrder;
    },
    [
      orders,
      localOrders,
      vendors,
      paymentSettings.accountNumber,
      paymentSettings.accountName,
      persistOrderRecord,
      emitAppNotification,
    ]
  );

  const createOrder = useCallback(
    async (payload: {
      stall: Stall;
      item: StallItem;
      productImageUrl?: string;
      quantity: number;
      paymentType: OrderPaymentType;
      paymentMethod?: OrderBankPaymentMethod;
      escrowBankName?: string;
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
      receiptImageUrl?: string;
      directPayStatus?: Order['directPayStatus'];
      awaitingPaystack?: boolean;
    }): Promise<Order> => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        throw new Error('Internet connection is required to place an order. Please reconnect and try again.');
      }
      const ownerVendor = vendors.find(
        (v) => v.id === payload.stall.vendorId || v.id === payload.stall.ownerId
      );
      if (payload.paymentType === 'direct') {
        const resolvedBank = resolveVendorDirectPayBank(
          payload.stall,
          ownerVendor,
          paymentSettings.accountNumber
        );
        if (!resolvedBank) {
          throw new Error(VENDOR_MISSING_BANK_MSG);
        }
      }
      const safeQty = Math.max(1, Math.round(payload.quantity || 1));
      const unitPrice = Math.max(1, Math.round(payload.item.price || 1));
      const productPrice = unitPrice * safeQty;
      const deliveryFee = Math.max(0, Math.round(payload.deliveryFee || 0));
      const safePayFee = payload.paymentType === 'safe_pay' ? Math.round(productPrice * 0.03) : 0;
      const totalAmount = productPrice + deliveryFee + safePayFee;
      const orderCode = payload.orderCode || generateEgoOrderId();
      // Idempotency: if an order with this orderCode already exists, return it immediately
      const existing = orders.find(
        (o) => o.orderCode === orderCode || o.id === `ord_${orderCode}`
      );
      if (existing) {
        if (payload.receiptImageUrl && existing.receiptImageUrl !== payload.receiptImageUrl) {
          return await uploadDirectPayReceipt({
            orderCode,
            receiptImageUrl: payload.receiptImageUrl,
          });
        }
        return existing;
      }
      const ts = payload.snapshotTimestamp || Date.now();

      createAndSavePriceSnapshot({
        orderId: orderCode,
        stallId: payload.stall.id,
        stallName: payload.stall.stallName,
        itemId: payload.item.itemId,
        itemName: payload.item.itemName,
        sizeLabel: payload.variantLabel || payload.item.unit,
        lockedUnitPrice: unitPrice,
        qty: safeQty,
        timestampMs: ts,
      });

      // Pull logged-in account phone automatically (separate from typed checkout phone)
      const rawAccountPhone = (
        currentBuyer?.phone ||
        currentVendor?.phone ||
        user?.phone ||
        ''
      ).trim();
      const buyerAccountPhone = rawAccountPhone ? normalizePhone(rawAccountPhone) : undefined;
      const resolvedProdImg =
        (payload.productImageUrl || payload.item.photo || payload.item.extraPhotos?.[0] || '').trim() ||
        undefined;

      const order: Order = {
        id: `ord_${orderCode}`,
        orderCode,
        stallId: payload.stall.id,
        stallName: payload.stall.stallName,
        vendorName: payload.stall.vendorName,
        vendorPhone: payload.stall.phone || ownerVendor?.phone || '',
        vendorOwnerId: payload.stall.ownerId,
        vendorState: payload.stall.state,
        vendorTown: getEffectiveVendorTown(payload.stall),
        stallItemId: payload.item.id,
        itemId: payload.item.itemId,
        itemName: payload.item.itemName,
        productImageUrl: resolvedProdImg,
        unit: payload.item.unit,
        variantLabel: payload.variantLabel,
        quantity: safeQty,
        unitPrice,
        productPrice,
        deliveryType: payload.deliveryType || 'pickup',
        deliveryFee,
        safePayFee,
        totalAmount,
        paymentType: payload.paymentType,
        paymentMethod: payload.paymentMethod || (payload.paymentType === 'safe_pay' ? 'bank_transfer' : undefined),
        escrowBankName:
          payload.escrowBankName ||
          (payload.paymentType === 'safe_pay'
            ? paymentSettings.bankName || 'EGO OLE Settlement Bank'
            : undefined),
        buyerName: (payload.buyerName || 'Market Buyer').trim(),
        buyerPhone: normalizePhone(payload.buyerPhone || ''),
        ...(buyerAccountPhone ? { buyerAccountPhone } : {}),
        buyerState: payload.buyerState,
        buyerTown: payload.buyerTown,
        buyerAddress: payload.buyerAddress,
        deliveryNote: payload.deliveryNote || '',
        buyerOwnerId: activeActorId || guestSubscriberId,
        // Safe Pay orders ALWAYS start AWAITING CONFIRMATION until Admin confirms bank alert
        status: 'pending',
        priceStatus: payload.priceStatus || 'confirmed',
        deliveryOption: payload.deliveryOption,
        deliveryStatus: 'preparing',
        escrowStatus: 'not_applicable',
        paidAtMs: undefined,
        snapshotTimestamp: ts,
        receiptImageUrl: payload.receiptImageUrl,
        directPayStatus:
          payload.paymentType === 'direct' || payload.paymentType === 'safe_pay'
            ? payload.receiptImageUrl
              ? 'receipt_uploaded'
              : 'awaiting_transfer'
            : undefined,
      };

      await persistOrderRecord(order);

      // Run server verification code issue + bank teller fraud analysis ASYNC after save (never blocks checkout)
      const finalOrder: Order = order;
      void Promise.allSettled([
        requestOrderVerificationCodeFromServer(order),
        order.receiptImageUrl
          ? analyzeTellerOnServer({
              orderId: order.id,
              orderCode: order.orderCode,
              receiptImageUrl: order.receiptImageUrl,
              totalAmount: order.totalAmount,
              createdAtMs: ts,
              paymentType: order.paymentType,
              expectedRecipientAccount:
                order.paymentType === 'safe_pay'
                  ? paymentSettings.accountNumber || ''
                  : payload.stall.accountNumber || ownerVendor?.accountNumber || '',
              expectedRecipientName:
                order.paymentType === 'safe_pay'
                  ? paymentSettings.accountName || 'EGO OLE'
                  : payload.stall.accountName || ownerVendor?.accountName || payload.stall.stallName,
            })
          : Promise.resolve<AnalyzeTellerResult>({ ok: false }),
      ])
        .then(([codeRes, analysisRes]) => {
          const serverCode = codeRes.status === 'fulfilled' ? codeRes.value : null;
          const analysis: AnalyzeTellerResult =
            analysisRes.status === 'fulfilled' ? analysisRes.value : { ok: false };
          if (!serverCode && !analysis.ok) return;
          const enrichedOrder: Order = {
            ...order,
            ...(serverCode ? { verificationCode: serverCode } : {}),
            ...(analysis.ok
              ? {
                  receiptImageHash: analysis.receiptImageHash,
                  tellerSuspect: Boolean(analysis.tellerSuspect),
                  tellerFlagReasons: analysis.tellerFlagReasons || [],
                  tellerOcrData: analysis.tellerOcrData,
                }
              : {}),
          };
          setFsOrders((prev) =>
            prev.map((o) => (o.id === enrichedOrder.id ? enrichedOrder : o))
          );
          setLocalOrders((prev) => {
            const next = prev.map((o) => (o.id === enrichedOrder.id ? enrichedOrder : o));
            writeLocalJson(LOCAL_ORDERS_KEY, next);
            return next;
          });
          void Promise.allSettled([
            upsertResilient('deliveries', serializeDeliveryRow(enrichedOrder)),
            upsertResilient('orders', serializeDeliveryRow(enrichedOrder)),
          ]);
          if (analysis.ok && analysis.tellerSuspect) {
            emitAppNotification({
              id: `notif_suspect_${enrichedOrder.orderCode}`,
              type: 'receipt_uploaded',
              title: `SUSPECT Teller Flagged (${enrichedOrder.orderCode})`,
              message: `Suspect teller flagged on ${enrichedOrder.orderCode}: ${(analysis.tellerFlagReasons || []).join(' ')}`,
              vendorId: enrichedOrder.vendorOwnerId,
              vendorName: enrichedOrder.stallName,
              vendorPhone: enrichedOrder.vendorPhone,
              stallId: enrichedOrder.stallId,
              targetRole: 'admin',
              relatedId: enrichedOrder.orderCode,
              linkUrl: '/ego-ole-owner-2026?tab=orders_disputes',
              dedupeKey: `admin_suspect_${enrichedOrder.orderCode}`,
              sendPush: true,
            });
          }
        })
        .catch(() => {});

      const targetVendorId = payload.stall.vendorId || payload.stall.ownerId || ownerVendor?.id;
      const targetVendorPhone = finalOrder.vendorPhone || payload.stall.phone || ownerVendor?.phone || '';
      const productLabel = `${finalOrder.itemName || 'Product'}${finalOrder.variantLabel ? ` (${finalOrder.variantLabel})` : ''}`;
      const amountFormatted = Math.max(1, Math.round(Number(finalOrder.totalAmount) || 0)).toLocaleString('en-NG');
      const lagosTime = formatReceiptDateTime(finalOrder.snapshotTimestamp);
      const buyerLoc =
        [finalOrder.buyerTown, finalOrder.buyerState].filter(Boolean).join(', ') ||
        [finalOrder.vendorTown, finalOrder.vendorState].filter(Boolean).join(', ') ||
        'Nigeria';
      const displayBuyerPhone = finalOrder.buyerAccountPhone || finalOrder.buyerPhone || 'No phone';

      // 1) Vendor notification & push: "New order from your store: [product], ₦[amount]"
      const vendorOrderMsg = `New order from your store: ${productLabel}, ₦${amountFormatted}`;
      const vendorTitle = `New Order (${finalOrder.orderCode})`;

      emitAppNotification({
        id: `notif_ord_vnd_${finalOrder.orderCode}`,
        type: payload.paymentType === 'direct' && finalOrder.receiptImageUrl ? 'receipt_uploaded' : 'order_placed',
        title: vendorTitle,
        message: vendorOrderMsg,
        vendorId: targetVendorId,
        vendorName: payload.stall.stallName,
        vendorPhoto: payload.stall.profileImage || payload.stall.image,
        vendorPhone: targetVendorPhone,
        stallId: payload.stall.id,
        stallSlug: payload.stall.slug,
        targetRole: 'vendor',
        targetUserId: targetVendorId,
        targetPhone: targetVendorPhone,
        relatedId: finalOrder.orderCode,
        linkUrl: '/vendor/dashboard?tab=orders',
        dedupeKey: `vendor_new_order_${finalOrder.orderCode}`,
        sendPush: true,
      });

      // 2) Admin notification & push: product, amount, buyer phone, location, vendor name/phone, Africa/Lagos time
      const isSafePay = payload.paymentType === 'safe_pay';
      const adminOrderMsg =
        `${finalOrder.orderCode}: ${productLabel}, ₦${amountFormatted}` +
        `${finalOrder.tellerSuspect ? ' [SUSPECT TELLER FLAGGED]' : ''}` +
        ` | Buyer: ${finalOrder.buyerName || 'Buyer'} (${displayBuyerPhone})` +
        ` | Location: ${buyerLoc}` +
        ` | Vendor: ${finalOrder.stallName || 'Vendor'} (${targetVendorPhone || 'No phone'})` +
        ` | Time: ${lagosTime}`;

      const adminTitle = finalOrder.tellerSuspect
        ? `SUSPECT Order Flagged (${finalOrder.orderCode})`
        : isSafePay
          ? `New SafePay Order (${finalOrder.orderCode})`
          : `New Order (${finalOrder.orderCode})`;

      emitAppNotification({
        id: `notif_ord_adm_${finalOrder.orderCode}`,
        type: isSafePay ? 'safepay_awaiting_confirmation' : 'order_placed',
        title: adminTitle,
        message: adminOrderMsg,
        vendorId: targetVendorId,
        vendorName: payload.stall.stallName,
        vendorPhone: targetVendorPhone,
        stallId: payload.stall.id,
        targetRole: 'admin',
        relatedId: finalOrder.orderCode,
        linkUrl: '/ego-ole-owner-2026?tab=orders_disputes',
        dedupeKey: `admin_new_order_${finalOrder.orderCode}`,
        sendPush: true,
      });

      // Targeted pushes via server Push API
      const vendorOrderUrl = `/vendor?tab=orders&order=${encodeURIComponent(finalOrder.orderCode)}`;
      void fetch('/api/push/custom-send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: `EGO OLE: ${vendorTitle}`,
          message: vendorOrderMsg,
          audience: 'vendors',
          targetVendorId,
          targetStallId: payload.stall.id,
          orderCode: finalOrder.orderCode,
          eventType: 'order_created',
          url: vendorOrderUrl,
        }),
      }).catch(() => {});

      void fetch('/api/push/custom-send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: `EGO OLE: ${adminTitle}`,
          message: adminOrderMsg,
          audience: 'admins',
          targetRole: 'admin',
          orderCode: finalOrder.orderCode,
          eventType: 'order_created',
          url: '/ego-ole-owner-2026?tab=orders_disputes',
        }),
      }).catch(() => {});

      return finalOrder;
    },
    [
      orders,
      activeActorId,
      guestSubscriberId,
      currentBuyer?.phone,
      currentVendor?.phone,
      user?.phone,
      paymentSettings.bankName,
      paymentSettings.accountName,
      paymentSettings.accountNumber,
      vendors,
      persistOrderRecord,
      uploadDirectPayReceipt,
      emitAppNotification,
    ]
  );

  const markOrderPaidAfterVerification = useCallback(
    async (
      orderId: string,
      reference: string,
      _verifiedLedger?: Record<string, unknown> | null
    ): Promise<Order> => {
      const cleanRef = (reference || '').trim();
      if (!cleanRef) {
        throw new Error('Missing Paystack transaction reference for verification.');
      }
      // Double-check with server verification endpoint — never trust frontend success alone
      const serverCheck = await verifyPaystackTransaction(cleanRef);
      if (!serverCheck.verified) {
        throw new Error(
          serverCheck.message ||
            serverCheck.error ||
            'Payment has not been verified by Paystack yet. Order remains UNPAID.'
        );
      }

      const target = [...orders, ...localOrders].find((o) => o.id === orderId);
      if (!target) {
        throw new Error('Order record not found for payment confirmation.');
      }
      const nowMs = Date.now();
      let verificationCode = target.verificationCode;
      if (!verificationCode) {
        const issued = await requestOrderVerificationCodeFromServer(target);
        if (issued) verificationCode = issued;
      }
      const updatedOrder: Order = {
        ...target,
        status: 'confirmed',
        escrowStatus: target.paymentType === 'safe_pay' ? 'held' : target.escrowStatus,
        paidAtMs: target.paidAtMs || nowMs,
        directPayStatus: 'paid',
        paymentReference: cleanRef,
        paymentVerifiedBy: 'paystack_verify',
        verificationCode,
      };

      const baseLedger = buildTransactionLedgerFromOrder(updatedOrder);
      const verifiedTx: TransactionLedgerRecord = {
        ...baseLedger,
        id: `tx_psk_${cleanRef.toLowerCase().replace(/[^a-z0-9_-]/g, '_')}`,
        paystackReference: cleanRef,
        paymentStatus: updatedOrder.paymentType === 'safe_pay' ? 'held_escrow' : 'paid',
        payoutStatus: updatedOrder.paymentType === 'safe_pay' ? 'pending' : 'not_applicable',
        updatedAtMs: nowMs,
      };

      // Idempotent ledger update (ignore duplicate if webhook already recorded this reference)
      try {
        await upsertFinancialRecordStrict('transactions', serializeTransactionRow(verifiedTx));
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (!/duplicate/i.test(msg)) {
          setFinancialSyncError(msg);
          throw err;
        }
      }

      await Promise.allSettled([
        upsertResilient('deliveries', serializeDeliveryRow(updatedOrder)),
        upsertResilient('orders', serializeDeliveryRow(updatedOrder)),
      ]);

      setFsOrders((prev) =>
        prev.some((o) => o.id === updatedOrder.id)
          ? prev.map((o) => (o.id === updatedOrder.id ? updatedOrder : o))
          : [updatedOrder, ...prev]
      );
      setLocalOrders((prev) => {
        const next = [updatedOrder, ...prev.filter((o) => o.id !== updatedOrder.id)].slice(0, 100);
        writeLocalJson(LOCAL_ORDERS_KEY, next);
        return next;
      });
      setTransactions((prev) =>
        prev.some((t) => t.paystackReference.toLowerCase() === cleanRef.toLowerCase() || t.id === verifiedTx.id)
          ? prev.map((t) =>
              t.paystackReference.toLowerCase() === cleanRef.toLowerCase() || t.id === verifiedTx.id
                ? verifiedTx
                : t
            )
          : [verifiedTx, ...prev]
      );

      emitAppNotification({
        id: `notif_sp_escrow_${updatedOrder.orderCode}`,
        type: 'safepay_paid_escrow',
        title: `PAID - HELD BY EGO OLE (${updatedOrder.orderCode})`,
        message: buildAfterSafePayVendorMessage({
          orderId: updatedOrder.orderCode,
          itemName: updatedOrder.itemName,
          sizeLabel: updatedOrder.variantLabel || updatedOrder.unit,
          lockedPrice: updatedOrder.productPrice,
          deliveryOption: updatedOrder.deliveryOption,
          deliveryFee: updatedOrder.deliveryFee,
          totalAmount: updatedOrder.totalAmount,
        }),
        vendorId: updatedOrder.vendorOwnerId || updatedOrder.stallId,
        vendorName: updatedOrder.stallName,
        vendorPhone: updatedOrder.vendorPhone,
        stallId: updatedOrder.stallId,
        targetRole: 'vendor',
        targetUserId: updatedOrder.vendorOwnerId || updatedOrder.stallId,
        targetPhone: updatedOrder.vendorPhone,
        relatedId: updatedOrder.orderCode,
        linkUrl: '/vendor/dashboard?tab=orders',
        dedupeKey: `safepay_escrow_vnd_${updatedOrder.orderCode}`,
        sendPush: true,
      });

      emitAppNotification({
        id: `notif_sp_buyer_${updatedOrder.orderCode}`,
        type: 'order_confirmed',
        title: `Order Confirmed — Paid in Escrow (${updatedOrder.orderCode})`,
        message: `Your Safe Pay payment for ${updatedOrder.itemName} (₦${Math.round(updatedOrder.totalAmount).toLocaleString('en-NG')}) is verified in escrow.`,
        vendorName: updatedOrder.stallName,
        stallId: updatedOrder.stallId,
        targetRole: 'buyer',
        targetUserId: updatedOrder.buyerOwnerId,
        targetPhone: updatedOrder.buyerPhone,
        relatedId: updatedOrder.orderCode,
        linkUrl: '/orders',
        dedupeKey: `safepay_escrow_buyer_${updatedOrder.orderCode}`,
        sendPush: true,
      });

      return updatedOrder;
    },
    [orders, localOrders, emitAppNotification]
  );

  const attachOrderVerificationCode = useCallback((orderId: string, code: string) => {
    const cleanCode = (code || '').trim().toUpperCase();
    if (!orderId || !cleanCode) return;
    setFsOrders((prev) =>
      prev.map((o) =>
        o.id === orderId && !o.verificationCode ? { ...o, verificationCode: cleanCode } : o
      )
    );
    setLocalOrders((prev) => {
      const next = prev.map((o) =>
        o.id === orderId && !o.verificationCode ? { ...o, verificationCode: cleanCode } : o
      );
      writeLocalJson(LOCAL_ORDERS_KEY, next);
      return next;
    });
  }, []);

  const adminConfirmSafePayPayment = useCallback(
    async (orderId: string, reference?: string): Promise<Order> => {
      if (!isAdmin && !isAppOwner) {
        throw new Error('Only Admin or Owner can confirm Safe Pay payment received.');
      }
      const target = [...orders, ...localOrders].find((o) => o.id === orderId);
      if (!target) {
        throw new Error('Order record not found.');
      }
      if (target.status === 'cancelled') {
        throw new Error('Cannot confirm payment on a cancelled order.');
      }
      const nowMs = Date.now();
      const cleanRef =
        (reference || '').trim() ||
        target.paymentReference ||
        `BANK-${(target.orderCode || target.id).replace(/[^A-Z0-9]/gi, '').slice(-8).toUpperCase()}`;

      let verificationCode = target.verificationCode;
      if (!verificationCode) {
        const issued = await requestOrderVerificationCodeFromServer(target);
        if (issued) verificationCode = issued;
      }

      const updatedOrder: Order = {
        ...target,
        status: 'confirmed',
        escrowStatus: target.paymentType === 'safe_pay' ? 'held' : target.escrowStatus,
        paidAtMs: target.paidAtMs || nowMs,
        directPayStatus: 'paid',
        paymentReference: cleanRef,
        paymentVerifiedBy: `admin:${activeActorId || 'owner'}`,
        verificationCode,
      };

      const baseLedger = buildTransactionLedgerFromOrder(updatedOrder);
      const confirmedTx: TransactionLedgerRecord = {
        ...baseLedger,
        id: `tx_adm_${updatedOrder.id.toLowerCase().replace(/[^a-z0-9_-]/g, '_')}`,
        paystackReference: cleanRef,
        paymentStatus: updatedOrder.paymentType === 'safe_pay' ? 'held_escrow' : 'paid',
        payoutStatus: updatedOrder.paymentType === 'safe_pay' ? 'pending' : 'not_applicable',
        updatedAtMs: nowMs,
      };

      try {
        await upsertFinancialRecordStrict('transactions', serializeTransactionRow(confirmedTx));
      } catch {
        // Non-blocking if ledger row already exists or offline
      }

      await Promise.allSettled([
        upsertResilient('deliveries', serializeDeliveryRow(updatedOrder)),
        upsertResilient('orders', serializeDeliveryRow(updatedOrder)),
      ]);

      setFsOrders((prev) =>
        prev.some((o) => o.id === updatedOrder.id)
          ? prev.map((o) => (o.id === updatedOrder.id ? updatedOrder : o))
          : [updatedOrder, ...prev]
      );
      setLocalOrders((prev) => {
        const next = [updatedOrder, ...prev.filter((o) => o.id !== updatedOrder.id)].slice(0, 100);
        writeLocalJson(LOCAL_ORDERS_KEY, next);
        return next;
      });
      setTransactions((prev) =>
        prev.some((t) => t.id === confirmedTx.id || t.orderId === updatedOrder.id)
          ? prev.map((t) =>
              t.id === confirmedTx.id || t.orderId === updatedOrder.id ? confirmedTx : t
            )
          : [confirmedTx, ...prev]
      );

      logAdminAuditEvent({
        action: 'CONFIRM_SAFE_PAY_PAYMENT',
        actorId: activeActorId || 'admin',
        actorName: isAppOwner ? 'Owner' : 'Admin',
        actorRole: isAppOwner ? 'owner' : 'admin',
        targetType: 'order',
        targetId: updatedOrder.id,
        summary: `Confirmed Safe Pay payment (${cleanRef}) for ${updatedOrder.orderCode} - ₦${Math.round(updatedOrder.totalAmount).toLocaleString('en-NG')}`,
      });

      const confirmedProductLabel = `${updatedOrder.itemName || 'Product'}${updatedOrder.variantLabel ? ` (${updatedOrder.variantLabel})` : ''}`;
      const confirmedAmountFormatted = Math.max(1, Math.round(Number(updatedOrder.totalAmount) || 0)).toLocaleString('en-NG');
      const confirmedVendorMsg = `EGO OLE has confirmed payment for ${confirmedProductLabel}, ₦${confirmedAmountFormatted}. Prepare order. Chat/call EGO OLE admin to confirm before release.`;
      const confirmedBuyerMsg = 'Payment confirmed by EGO OLE';
      const targetVendorId = updatedOrder.vendorOwnerId || updatedOrder.stallId;

      emitAppNotification({
        id: `notif_sp_adm_escrow_${updatedOrder.orderCode}`,
        type: 'safepay_paid_escrow',
        title: `PAID - HELD BY EGO OLE (${updatedOrder.orderCode})`,
        message: confirmedVendorMsg,
        vendorId: targetVendorId,
        vendorName: updatedOrder.stallName,
        vendorPhone: updatedOrder.vendorPhone,
        stallId: updatedOrder.stallId,
        targetRole: 'vendor',
        targetUserId: targetVendorId,
        targetPhone: updatedOrder.vendorPhone,
        relatedId: updatedOrder.orderCode,
        linkUrl: '/vendor/dashboard?tab=orders',
        dedupeKey: `safepay_escrow_vnd_${updatedOrder.orderCode}`,
        sendPush: true,
      });

      emitAppNotification({
        id: `notif_sp_adm_buyer_${updatedOrder.orderCode}`,
        type: 'order_confirmed',
        title: `Payment Confirmed (${updatedOrder.orderCode})`,
        message: confirmedBuyerMsg,
        vendorName: updatedOrder.stallName,
        stallId: updatedOrder.stallId,
        targetRole: 'buyer',
        targetUserId: updatedOrder.buyerOwnerId,
        targetPhone: updatedOrder.buyerPhone,
        relatedId: updatedOrder.orderCode,
        linkUrl: '/orders',
        dedupeKey: `safepay_escrow_buyer_${updatedOrder.orderCode}`,
        sendPush: true,
      });

      void fetch('/api/push/custom-send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: `EGO OLE: Paid (${updatedOrder.orderCode})`,
          message: confirmedVendorMsg,
          audience: 'vendors',
          targetVendorId,
          targetStallId: updatedOrder.stallId,
          orderCode: updatedOrder.orderCode,
          eventType: 'safepay_confirmed',
          url: `/vendor?tab=orders&order=${encodeURIComponent(updatedOrder.orderCode)}`,
        }),
      }).catch(() => {});

      void fetch('/api/push/custom-send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: `EGO OLE: ${confirmedBuyerMsg}`,
          message: `${confirmedBuyerMsg} for ${confirmedProductLabel} (₦${confirmedAmountFormatted}). Receipt is now PAID - HELD BY EGO OLE.`,
          audience: 'buyers',
          targetUserId: updatedOrder.buyerOwnerId,
          orderCode: updatedOrder.orderCode,
          eventType: 'safepay_confirmed',
          url: '/orders',
        }),
      }).catch(() => {});

      return updatedOrder;
    },
    [isAdmin, isAppOwner, orders, localOrders, activeActorId, emitAppNotification]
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
      const safeQty = Math.max(1, Math.round(payload.quantity || 1));
      const productPrice = Math.max(1, Math.round(payload.unitPrice * safeQty));
      const deliveryFee = Math.max(0, Math.round(payload.deliveryFee || 0));
      const ts = payload.timestampMs || Date.now();
      const order: Order = {
        id: `ord_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        orderCode: payload.orderCode || generateEgoOrderId(),
        stallId: payload.stallId,
        stallName: payload.stallName,
        vendorName: payload.vendorName || payload.stallName,
        vendorPhone: payload.vendorPhone,
        vendorOwnerId: payload.vendorOwnerId || payload.stallId,
        vendorState: payload.vendorState,
        vendorTown: payload.vendorTown,
        stallItemId: payload.stallItemId,
        itemId: payload.itemId || payload.stallItemId,
        itemName: payload.itemName,
        unit: payload.sizeLabel || 'unit',
        variantLabel: payload.sizeLabel,
        quantity: safeQty,
        unitPrice: payload.unitPrice,
        productPrice,
        deliveryType: payload.deliveryType || 'pickup',
        deliveryFee,
        safePayFee: 0,
        totalAmount: productPrice + deliveryFee,
        paymentType: 'direct',
        buyerName: 'WhatsApp Buyer',
        buyerPhone: '',
        buyerState: payload.buyerState,
        buyerTown: payload.buyerTown,
        buyerAddress: payload.buyerAddress,
        deliveryNote: payload.deliveryNote || '',
        buyerOwnerId: activeActorId || guestSubscriberId,
        status: 'pending',
        priceStatus: 'pending',
        deliveryOption: payload.deliveryOption,
        deliveryStatus: 'preparing',
        escrowStatus: 'not_applicable',
        snapshotTimestamp: ts,
      };
      await persistOrderRecord(order);
      return order;
    },
    [activeActorId, guestSubscriberId, persistOrderRecord]
  );

  const vendorRespondToOrder = useCallback(
    async (payload: {
      orderId: string;
      action: 'confirm' | 'price_changed';
      deliveryOption?: string;
    }) => {
      const target = orders.find((o) => o.id === payload.orderId);
      if (!target) throw new Error('Order not found.');
      const next: Order = {
        ...target,
        priceStatus: payload.action === 'confirm' ? 'confirmed' : 'price_changed',
        status: payload.action === 'confirm' ? 'confirmed' : target.status,
        deliveryOption: payload.deliveryOption || target.deliveryOption,
      };
      await persistOrderRecord(next);
      emitAppNotification({
        id: `notif_vnd_resp_${target.orderCode}_${payload.action}`,
        type: 'order_confirmed',
        title:
          payload.action === 'confirm'
            ? `Vendor Accepted Order (${target.orderCode})`
            : `Price Update on Order (${target.orderCode})`,
        message:
          payload.action === 'confirm'
            ? `${target.stallName} accepted your order for ${target.itemName} and is preparing it.`
            : `${target.stallName} updated price/availability on your order ${target.orderCode}. Check your order details.`,
        vendorName: target.stallName,
        stallId: target.stallId,
        targetRole: 'buyer',
        targetUserId: target.buyerOwnerId,
        targetPhone: target.buyerPhone,
        relatedId: target.orderCode,
        linkUrl: '/orders',
        dedupeKey: `buyer_resp_${target.orderCode}_${payload.action}`,
        sendPush: true,
      });
    },
    [orders, persistOrderRecord, emitAppNotification]
  );

  const vendorMarkOrderDelivered = useCallback(
    async (orderId: string) => {
      const target = orders.find((o) => o.id === orderId);
      if (!target) throw new Error('Order not found.');
      const next: Order = {
        ...target,
        deliveryStatus: 'delivered',
        deliveredAtMs: Date.now(),
      };
      await persistOrderRecord(next);
      emitAppNotification({
        id: `notif_deliv_buyer_${target.orderCode}`,
        type: 'order_delivered',
        title: `Order Delivered (${target.orderCode})`,
        message: buildVendorMarkedDeliveredMessage({
          orderId: target.orderCode,
          itemName: target.itemName,
          sizeLabel: target.variantLabel || target.unit,
          totalAmount: target.totalAmount,
          stallName: target.stallName,
        }),
        vendorName: target.stallName,
        stallId: target.stallId,
        targetRole: 'buyer',
        targetUserId: target.buyerOwnerId,
        targetPhone: target.buyerPhone,
        relatedId: target.orderCode,
        linkUrl: '/orders',
        dedupeKey: `buyer_delivered_${target.orderCode}`,
        sendPush: true,
      });
    },
    [orders, persistOrderRecord, emitAppNotification]
  );

  const vendorConfirmDirectPayment = useCallback(
    async (orderId: string) => {
      const target = orders.find((o) => o.id === orderId);
      if (!target) throw new Error('Order not found.');
      const ownsOrder =
        isAdmin ||
        isAppOwner ||
        (Boolean(currentVendor?.id) &&
          (target.vendorOwnerId === currentVendor?.id ||
            stalls.some(
              (s) =>
                s.id === target.stallId &&
                (s.vendorId === currentVendor?.id || s.ownerId === currentVendor?.id)
            )));
      if (!ownsOrder) {
        throw new Error('Only the owning vendor or Admin can confirm payment for this order.');
      }
      const now = Date.now();
      const next: Order = {
        ...target,
        status: 'confirmed',
        priceStatus: 'confirmed',
        directPayStatus: 'paid',
        paymentConfirmedByVendor: true,
        paymentConfirmedAtMs: now,
        paidAtMs: target.paidAtMs || now,
      };
      await persistOrderRecord(next);
      const buyerConfirmMsg = 'Vendor has confirmed your payment and is preparing your order.';
      emitAppNotification({
        id: `notif_direct_ok_${target.orderCode}`,
        type: 'order_confirmed',
        title: `EGO OLE: Payment Confirmed (${target.orderCode})`,
        message: buyerConfirmMsg,
        vendorId: target.vendorOwnerId,
        vendorName: target.stallName,
        stallId: target.stallId,
        targetRole: 'buyer',
        targetUserId: target.buyerOwnerId,
        targetPhone: target.buyerPhone,
        relatedId: target.orderCode,
        linkUrl: '/orders',
        dedupeKey: `buyer_direct_confirmed_${target.orderCode}`,
        sendPush: true,
      });
      void fetch('/api/push/custom-send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: `EGO OLE: Payment Confirmed (${target.orderCode})`,
          message: buyerConfirmMsg,
          audience: 'buyers',
          targetOwnerId: target.buyerOwnerId,
          targetStallId: target.stallId,
          orderCode: target.orderCode,
          eventType: 'payment_confirmed',
          url: '/orders',
        }),
      }).catch(() => {});
    },
    [orders, isAdmin, isAppOwner, currentVendor?.id, stalls, persistOrderRecord, emitAppNotification]
  );

  const vendorReportFakePayment = useCallback(
    async (orderId: string, reason: string) => {
      const target = orders.find((o) => o.id === orderId);
      if (!target) throw new Error('Order not found.');
      const ownsOrder =
        isAdmin ||
        isAppOwner ||
        (Boolean(currentVendor?.id) &&
          (target.vendorOwnerId === currentVendor?.id ||
            stalls.some(
              (s) =>
                s.id === target.stallId &&
                (s.vendorId === currentVendor?.id || s.ownerId === currentVendor?.id)
            )));
      if (!ownsOrder) {
        throw new Error('Only the owning vendor or Admin can report a fake payment.');
      }
      const cleanReason =
        sanitizePlainText(reason, 360) || 'No bank credit alert received for this claimed transfer.';
      const now = Date.now();
      const next: Order = {
        ...target,
        directPayStatus: 'fake_payment_reported',
        deliveryStatus: 'disputed',
        fakePaymentReason: cleanReason,
        fakePaymentReportedAtMs: now,
      };
      await persistOrderRecord(next);
      await reportFakePaymentEvent({
        orderId: target.id,
        orderCode: target.orderCode,
        stallId: target.stallId,
        stallName: target.stallName,
        vendorId: currentVendor?.id || target.vendorOwnerId || '',
        vendorName: currentVendor?.brandName || target.vendorName || target.stallName,
        buyerName: target.buyerName,
        buyerPhone: target.buyerPhone,
        amount: target.totalAmount,
        reason: cleanReason,
        receiptImageUrl: target.receiptImageUrl,
      });
      const alertMsg = `ALERT: Vendor ${target.stallName} reported FAKE PAYMENT on ${target.orderCode} (₦${Math.round(target.totalAmount).toLocaleString('en-NG')}) by ${target.buyerName}. Reason: ${cleanReason}`;
      emitAppNotification({
        id: `notif_fake_pay_${target.orderCode}`,
        type: 'fake_payment_reported',
        title: `Fake Payment Reported (${target.orderCode})`,
        message: alertMsg,
        vendorId: target.vendorOwnerId,
        vendorName: target.stallName,
        stallId: target.stallId,
        targetRole: 'admin',
        relatedId: target.orderCode,
        linkUrl: '/ego-ole-owner-2026?tab=orders_disputes',
        dedupeKey: `admin_fake_payment_${target.orderCode}`,
        sendPush: true,
      });
      void fetch('/api/push/custom-send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: `Fake Payment Alert (${target.orderCode})`,
          message: alertMsg,
          audience: 'all',
          targetRole: 'admin',
          eventType: 'fake_payment_reported',
          url: '/ego-ole-owner-2026?tab=orders_disputes',
        }),
      }).catch(() => {});
    },
    [orders, isAdmin, isAppOwner, currentVendor, stalls, persistOrderRecord, emitAppNotification]
  );

  const buyerConfirmDelivery = useCallback(
    async (orderId: string) => {
      const target = orders.find((o) => o.id === orderId);
      if (!target) throw new Error('Order not found.');
      const next: Order = {
        ...target,
        status: 'completed',
        deliveryStatus: 'confirmed_by_buyer',
        escrowStatus: target.escrowStatus === 'held' ? 'released' : target.escrowStatus,
        buyerConfirmedAtMs: Date.now(),
      };
      await persistOrderRecord(next);
      const confirmMsg = buildBuyerConfirmedDeliveryMessage({
        orderId: target.orderCode,
        totalAmount: target.totalAmount,
      });
      emitAppNotification({
        id: `notif_bconf_vnd_${target.orderCode}`,
        type: 'delivery_confirmed',
        title: `Delivery Confirmed (${target.orderCode})`,
        message: confirmMsg,
        vendorId: target.vendorOwnerId || target.stallId,
        vendorName: target.stallName,
        vendorPhone: target.vendorPhone,
        stallId: target.stallId,
        targetRole: 'vendor',
        targetUserId: target.vendorOwnerId || target.stallId,
        targetPhone: target.vendorPhone,
        relatedId: target.orderCode,
        linkUrl: '/vendor/dashboard?tab=orders',
        dedupeKey: `vendor_delivery_confirmed_${target.orderCode}`,
        sendPush: true,
      });
      if (target.paymentType === 'safe_pay') {
        emitAppNotification({
          id: `notif_payout_req_${target.orderCode}`,
          type: 'payout_requested',
          title: `Safe Pay Ready for Vendor Payout (${target.orderCode})`,
          message: `Buyer confirmed delivery on ${target.orderCode} (₦${Math.round(target.totalAmount).toLocaleString('en-NG')}). Vendor ${target.stallName} is ready for payout release.`,
          vendorId: target.vendorOwnerId || target.stallId,
          vendorName: target.stallName,
          stallId: target.stallId,
          targetRole: 'admin',
          relatedId: target.orderCode,
          linkUrl: '/ego-ole-owner-2026?tab=orders_disputes',
          dedupeKey: `admin_payout_ready_${target.orderCode}`,
          sendPush: true,
        });
      }
    },
    [orders, persistOrderRecord, emitAppNotification]
  );

  const buyerReportOrderIssue = useCallback(
    async (orderId: string, reason: string) => {
      const target = orders.find((o) => o.id === orderId);
      if (!target) throw new Error('Order not found.');
      const next: Order = {
        ...target,
        deliveryStatus: 'disputed',
        escrowStatus: target.escrowStatus === 'held' ? 'on_hold_dispute' : target.escrowStatus,
        disputedAtMs: Date.now(),
        disputeReason: reason,
      };
      await persistOrderRecord(next);
      const disputeMsg = buildBuyerDisputeMessage({
        orderId: target.orderCode,
        itemName: target.itemName,
        sizeLabel: target.variantLabel || target.unit,
        totalAmount: target.totalAmount,
        stallName: target.stallName,
        reason,
      });
      emitAppNotification({
        id: `notif_disp_adm_${target.orderCode}`,
        type: 'dispute_reported',
        title: `Dispute Reported (${target.orderCode})`,
        message: disputeMsg,
        vendorId: target.vendorOwnerId || target.stallId,
        vendorName: target.stallName,
        stallId: target.stallId,
        targetRole: 'admin',
        relatedId: target.orderCode,
        linkUrl: '/ego-ole-owner-2026?tab=orders_disputes',
        dedupeKey: `admin_dispute_${target.orderCode}`,
        sendPush: true,
      });
      emitAppNotification({
        id: `notif_disp_vnd_${target.orderCode}`,
        type: 'dispute_reported',
        title: `Buyer Dispute Open (${target.orderCode})`,
        message: disputeMsg,
        vendorId: target.vendorOwnerId || target.stallId,
        vendorName: target.stallName,
        vendorPhone: target.vendorPhone,
        stallId: target.stallId,
        targetRole: 'vendor',
        targetUserId: target.vendorOwnerId || target.stallId,
        targetPhone: target.vendorPhone,
        relatedId: target.orderCode,
        linkUrl: '/vendor/dashboard?tab=orders',
        dedupeKey: `vendor_dispute_${target.orderCode}`,
      });
    },
    [orders, persistOrderRecord, emitAppNotification]
  );

  const adminResolveOrderDispute = useCallback(
    async (
      orderId: string,
      resolution: 'release_to_vendor' | 'keep_on_hold' | 'refund_cancelled'
    ) => {
      if (!isAdmin) throw new Error('Admin access required.');
      const target = orders.find((o) => o.id === orderId);
      if (!target) throw new Error('Order not found.');
      const next: Order = {
        ...target,
        status:
          resolution === 'release_to_vendor'
            ? 'completed'
            : resolution === 'refund_cancelled'
              ? 'cancelled'
              : target.status,
        escrowStatus:
          resolution === 'release_to_vendor'
            ? 'released'
            : resolution === 'keep_on_hold'
              ? 'on_hold_dispute'
              : 'not_applicable',
      };
      await persistOrderRecord(next);

      if (resolution === 'release_to_vendor') {
        emitAppNotification({
          id: `notif_rel_vnd_${target.orderCode}`,
          type: 'money_released',
          title: `Safe Pay Money Released (${target.orderCode})`,
          message: `₦${Math.round(target.totalAmount).toLocaleString('en-NG')} from order ${target.orderCode} has been released to your vendor payout account.`,
          vendorId: target.vendorOwnerId || target.stallId,
          vendorName: target.stallName,
          vendorPhone: target.vendorPhone,
          stallId: target.stallId,
          targetRole: 'vendor',
          targetUserId: target.vendorOwnerId || target.stallId,
          targetPhone: target.vendorPhone,
          relatedId: target.orderCode,
          linkUrl: '/vendor/dashboard?tab=orders',
          dedupeKey: `vendor_money_released_${target.orderCode}`,
          sendPush: true,
        });
        emitAppNotification({
          id: `notif_rel_buy_${target.orderCode}`,
          type: 'money_released',
          title: `Order Completed & Escrow Released (${target.orderCode})`,
          message: `Admin released Safe Pay funds for order ${target.orderCode} (${target.itemName}) to ${target.stallName}.`,
          vendorName: target.stallName,
          stallId: target.stallId,
          targetRole: 'buyer',
          targetUserId: target.buyerOwnerId,
          targetPhone: target.buyerPhone,
          relatedId: target.orderCode,
          linkUrl: '/orders',
          dedupeKey: `buyer_money_released_${target.orderCode}`,
        });
      } else if (resolution === 'refund_cancelled') {
        emitAppNotification({
          id: `notif_ref_buy_${target.orderCode}`,
          type: 'escrow_refunded',
          title: `Safe Pay Escrow Refunded (${target.orderCode})`,
          message: `Admin approved a Safe Pay refund/cancellation for your order ${target.orderCode} (₦${Math.round(target.totalAmount).toLocaleString('en-NG')}).`,
          vendorName: target.stallName,
          stallId: target.stallId,
          targetRole: 'buyer',
          targetUserId: target.buyerOwnerId,
          targetPhone: target.buyerPhone,
          relatedId: target.orderCode,
          linkUrl: '/orders',
          dedupeKey: `buyer_escrow_refunded_${target.orderCode}`,
          sendPush: true,
        });
      }
    },
    [isAdmin, orders, persistOrderRecord, emitAppNotification]
  );

  const saveVendorPayoutBank = useCallback(
    async (payload: VendorPayoutBankDetails): Promise<VendorPayoutBankDetails> => {
      if (!activeActorId) throw new Error('Please log in first.');
      if (isPureBuyerSession({ isAdmin: isAdmin || isAppOwner, currentVendor, currentBuyer, activeActorId })) {
        throw new Error('Buyers are not allowed to change vendor bank details.');
      }
      if (!currentVendor && !isAdmin && !isAppOwner) {
        throw new Error('Only the logged-in vendor or Admin can change payout bank details.');
      }
      const cleanDigits = cleanAccountDigits(payload.accountNumber);
      const clean: VendorPayoutBankDetails = {
        bankName: sanitizePlainText(payload.bankName, 100),
        accountName: sanitizePlainText(payload.accountName, 120),
        accountNumber: cleanDigits,
        updatedAtMs: Date.now(),
      };
      if (!clean.bankName || clean.accountNumber.length < 10 || !clean.accountName) {
        throw new Error('Enter Bank Name, valid Account Number (10+ digits), and Account Name.');
      }
      if (!isAdmin && !isAppOwner && isOwnerSafePayAccount(clean.accountNumber, paymentSettings.accountNumber)) {
        throw new Error('Enter your own bank account number, not the EGO OLE SafePay account.');
      }
      const isBlacklisted = blacklistedAccounts.some(
        (b) => b.accountNumber === clean.accountNumber || (clean.accountNumber && b.accountNumber.endsWith(clean.accountNumber.slice(-10)))
      );
      if (isBlacklisted) {
        throw new Error('This bank account has been flagged and blacklisted. Payout registration not permitted.');
      }

      const targetVendorId = currentVendor?.id || activeActorId;
      const existingVendor = vendors.find((v) => v.id === targetVendorId) || currentVendor;
      const oldBank = existingVendor?.accountNumber
        ? {
            bankName: existingVendor.bankName || '',
            accountNumber: existingVendor.accountNumber || '',
            accountName: existingVendor.accountName || '',
          }
        : null;
      const linkedStalls = stalls.filter(
        (s) => s.vendorId === targetVendorId || s.ownerId === targetVendorId
      );

      // Save to local cache keyed by vendor ID and linked stall IDs
      const map = readLocalJson<Record<string, VendorPayoutBankDetails>>(LOCAL_VENDOR_PAYOUT_BANKS_KEY, {});
      map[activeActorId] = clean;
      map[targetVendorId] = clean;
      for (const ls of linkedStalls) {
        map[ls.id] = clean;
      }
      writeLocalJson(LOCAL_VENDOR_PAYOUT_BANKS_KEY, map);

      // Sync to Supabase vendors + linked stalls so buyers on ALL devices see vendor's real bank
      const bankPatch = {
        bankName: clean.bankName,
        bank_name: clean.bankName,
        accountNumber: clean.accountNumber,
        account_number: clean.accountNumber,
        accountName: clean.accountName,
        account_name: clean.accountName,
      };
      await updateResilient('vendors', targetVendorId, bankPatch).catch(() => {});
      for (const ls of linkedStalls) {
        await updateResilient('stalls', ls.id, bankPatch).catch(() => {});
      }

      setVendors((prev) => {
        const next = prev.map((v) =>
          v.id === targetVendorId
            ? {
                ...v,
                bankName: clean.bankName,
                accountNumber: clean.accountNumber,
                accountName: clean.accountName,
              }
            : v
        );
        writeLocalJson(LOCAL_VENDORS_KEY, next);
        return next;
      });
      if (linkedStalls.length > 0) {
        const linkedIds = new Set(linkedStalls.map((ls) => ls.id));
        setFsStalls((prev) => {
          const next = prev.map((s) =>
            linkedIds.has(s.id)
              ? {
                  ...s,
                  bankName: clean.bankName,
                  accountNumber: clean.accountNumber,
                  accountName: clean.accountName,
                }
              : s
          );
          writeLocalJson(LOCAL_STALLS_KEY, next);
          return next;
        });
      }

      // Security alert + immutable bank change history log
      const actorRole: 'vendor' | 'admin' | 'owner' = isAppOwner
        ? 'owner'
        : isAdmin
          ? 'admin'
          : 'vendor';
      const actorName =
        activeAdminAccount?.displayName ||
        currentVendor?.fullName ||
        currentVendor?.brandName ||
        user?.displayName ||
        'Vendor';
      void logVendorBankChangeEvent({
        vendorId: targetVendorId,
        vendorName: existingVendor?.brandName || existingVendor?.fullName || actorName,
        stallId: linkedStalls[0]?.id,
        changedById: activeActorId,
        changedByName: actorName,
        changedByRole: actorRole,
        oldBank,
        newBank: {
          bankName: clean.bankName,
          accountNumber: clean.accountNumber,
          accountName: clean.accountName,
        },
      });
      if (actorRole === 'admin' || actorRole === 'owner') {
        void logAdminAuditEvent({
          actorId: activeActorId,
          actorName,
          actorRole,
          action: 'update_vendor_bank',
          targetType: 'vendor',
          targetId: targetVendorId,
          summary: `Changed bank details for ${existingVendor?.brandName || targetVendorId} to ${clean.bankName} (****${clean.accountNumber.slice(-4)}).`,
        });
      }
      emitAppNotification({
        type: 'admin_broadcast',
        title: 'Security Alert: Bank Details Changed',
        message: BANK_CHANGED_ALERT_MESSAGE,
        vendorId: targetVendorId,
        vendorName: existingVendor?.brandName || actorName,
        stallId: linkedStalls[0]?.id,
        targetRole: 'vendor',
        targetUserId: targetVendorId,
        targetPhone: existingVendor?.phone,
        linkUrl: '/vendor/dashboard',
        dedupeKey: `bank_changed_${targetVendorId}_${clean.updatedAtMs}`,
      });
      void fetch('/api/push/custom-send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: 'EGO OLE: Security Alert',
          message: BANK_CHANGED_ALERT_MESSAGE,
          audience: 'vendors',
          targetVendorId,
          eventType: 'bank_changed',
          url: '/vendor',
        }),
      }).catch(() => {});

      return clean;
    },
    [
      activeActorId,
      activeAdminAccount?.displayName,
      blacklistedAccounts,
      currentBuyer,
      currentVendor,
      emitAppNotification,
      isAdmin,
      isAppOwner,
      paymentSettings.accountNumber,
      stalls,
      user?.displayName,
      vendors,
    ]
  );

  const submitVendorKyc = useCallback(
    async (payload: {
      nin: string;
      shopPhotoUrl: string;
      phoneVerified: boolean;
      phone?: string;
      stallId?: string;
      stallName?: string;
    }): Promise<VendorKycSubmission> => {
      if (!activeActorId || (!currentVendor && !isAdmin)) {
        throw new Error('Please log in as a vendor to complete verification.');
      }
      const cleanNin = (payload.nin || '').replace(/\D/g, '');
      if (cleanNin.length !== 11) {
        throw new Error('Please enter a valid 11-digit National Identification Number (NIN).');
      }
      const cleanPhoto = (payload.shopPhotoUrl || '').trim();
      if (!cleanPhoto) {
        throw new Error('Please upload a clear photo of your shop or stall.');
      }
      if (!payload.phoneVerified) {
        throw new Error('Please confirm your phone number verification code first.');
      }

      const vendorId = currentVendor?.id || activeActorId;
      const ninLast4 = cleanNin.slice(-4);
      const nowMs = Date.now();
      const vendorStall = stalls.find(
        (s) => s.id === payload.stallId || s.vendorId === vendorId || s.ownerId === vendorId
      );

      const record: VendorKycSubmission = {
        vendorId,
        stallId: payload.stallId || vendorStall?.id,
        vendorName: currentVendor?.brandName || vendorStall?.vendorName || 'Verified Vendor',
        stallName: payload.stallName || vendorStall?.stallName || currentVendor?.brandName || 'Market Stall',
        phone: payload.phone || currentVendor?.phone || vendorStall?.phone || '',
        ninLast4,
        shopPhotoUrl: cleanPhoto,
        phoneVerified: true,
        status: 'verified',
        submittedAtMs: nowMs,
        reviewedAtMs: nowMs,
        reviewedBy: 'automated_nin_shop_phone_check',
      };

      try {
        await upsertFinancialRecordStrict(
          'vendor_kyc',
          serializeVendorKycRow(record),
          'vendor_id'
        );
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Failed to save KYC verification record to Supabase.';
        setFinancialSyncError(msg);
        throw new Error(msg);
      }

      setVendorKycRecords((prev) => ({
        ...prev,
        [vendorId]: record,
      }));

      setVendors((prev) =>
        prev.map((v) =>
          v.id === vendorId
            ? {
                ...v,
                kycStatus: 'verified',
                kycVerified: true,
                ninLast4,
                ninSubmittedAtMs: nowMs,
                shopPhotoUrl: cleanPhoto,
                phoneVerified: true,
              }
            : v
        )
      );

      if (currentVendor && currentVendor.id === vendorId) {
        const updatedVendor: VendorAccount = {
          ...currentVendor,
          kycStatus: 'verified',
          kycVerified: true,
          ninLast4,
          ninSubmittedAtMs: nowMs,
          shopPhotoUrl: cleanPhoto,
          phoneVerified: true,
        };
        setCurrentVendor(updatedVendor);
        writeLocalJson(VENDOR_SESSION_KEY, updatedVendor);
      }

      if (vendorStall) {
        const updatedStall: Stall = {
          ...vendorStall,
          kycStatus: 'verified',
          kycVerified: true,
          ninLast4,
          ninSubmittedAtMs: nowMs,
          shopPhotoUrl: cleanPhoto,
          phoneVerified: true,
          updatedAtMs: nowMs,
        };
        setFsStalls((prev) =>
          prev.some((s) => s.id === updatedStall.id)
            ? prev.map((s) => (s.id === updatedStall.id ? updatedStall : s))
            : prev
        );
        void upsertResilient('stalls', serializeStallRow(updatedStall)).catch(() => {});
      }

      if (currentVendor) {
        void upsertResilient(
          'vendors',
          serializeVendorRow({
            ...currentVendor,
            kycStatus: 'verified',
            kycVerified: true,
            ninLast4,
            shopPhotoUrl: cleanPhoto,
            phoneVerified: true,
          })
        ).catch(() => {});
      }

      return record;
    },
    [activeActorId, currentVendor, isAdmin, stalls]
  );

  const adminReviewVendorKyc = useCallback(
    async (vendorId: string, status: VendorKycStatus, reviewNote?: string) => {
      if (!isAdmin) throw new Error('Admin access required.');
      const nowMs = Date.now();
      const targetVendor = vendors.find((v) => v.id === vendorId);
      const targetStall = stalls.find((s) => s.vendorId === vendorId || s.ownerId === vendorId);

      const existingKyc = vendorKycRecords[vendorId];
      const nextRec: VendorKycSubmission = existingKyc
        ? {
            ...existingKyc,
            status,
            reviewedAtMs: nowMs,
            reviewedBy: activeActorId || 'admin',
            reviewNote: reviewNote?.trim() || undefined,
          }
        : {
            vendorId,
            stallId: targetStall?.id,
            vendorName: targetVendor?.brandName || targetStall?.vendorName || 'Vendor',
            stallName: targetStall?.stallName || targetVendor?.brandName || 'Market Stall',
            phone: targetVendor?.phone || targetStall?.phone || '',
            ninLast4: targetVendor?.ninLast4 || '0000',
            shopPhotoUrl: targetStall?.shopPhotoUrl || targetStall?.image || '',
            phoneVerified: true,
            status,
            submittedAtMs: nowMs,
            reviewedAtMs: nowMs,
            reviewedBy: activeActorId || 'admin',
            reviewNote: reviewNote?.trim() || undefined,
          };

      try {
        await upsertFinancialRecordStrict(
          'vendor_kyc',
          serializeVendorKycRow(nextRec),
          'vendor_id'
        );
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Failed to update KYC status in Supabase.';
        setFinancialSyncError(msg);
        throw new Error(msg);
      }

      setVendorKycRecords((prev) => ({ ...prev, [vendorId]: nextRec }));

      const verified = status === 'verified';
      setVendors((prev) =>
        prev.map((v) =>
          v.id === vendorId ? { ...v, kycStatus: status, kycVerified: verified } : v
        )
      );
      if (currentVendor?.id === vendorId) {
        const nextV = { ...currentVendor, kycStatus: status, kycVerified: verified };
        setCurrentVendor(nextV);
        writeLocalJson(VENDOR_SESSION_KEY, nextV);
      }
      if (targetStall) {
        const nextStall = { ...targetStall, kycStatus: status, kycVerified: verified, updatedAtMs: nowMs };
        setFsStalls((prev) => prev.map((s) => (s.id === targetStall.id ? nextStall : s)));
        void upsertResilient('stalls', serializeStallRow(nextStall)).catch(() => {});
      }
    },
    [isAdmin, vendors, stalls, activeActorId, currentVendor, vendorKycRecords]
  );

  const submitBankPartnerInquiry = useCallback(
    async (payload: {
      bankName: string;
      contactPerson: string;
      email: string;
      interest: BankPartnerInterestType;
      notes?: string;
    }): Promise<BankPartnerInquiry> => {
      const bankName = (payload.bankName || '').trim().slice(0, 120);
      const contactPerson = (payload.contactPerson || '').trim().slice(0, 100);
      const email = (payload.email || '').trim().toLowerCase().slice(0, 120);
      if (bankName.length < 2) throw new Error('Please enter your Bank or Institution name.');
      if (contactPerson.length < 2) throw new Error('Please enter a Contact Person name.');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        throw new Error('Please enter a valid corporate email address.');
      }
      const inquiry: BankPartnerInquiry = {
        id: `bank_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        bankName,
        contactPerson,
        email,
        interest: payload.interest,
        notes: payload.notes?.trim().slice(0, 500) || undefined,
        status: 'new',
        createdAtMs: Date.now(),
      };
      setBankPartnerInquiries((prev) => [inquiry, ...prev]);
      return inquiry;
    },
    []
  );

  const submitVendorLoanApplication = useCallback(
    async (payload: {
      requestedAmountNaira: number;
      purpose: string;
      repaymentMonths: number;
      monthlySalesNaira: number;
      stallName?: string;
    }): Promise<VendorLoanApplication> => {
      if (!activeActorId || (!currentVendor && !isAdmin)) {
        throw new Error('Please log in to your Verified Vendor account to apply for a vendor loan.');
      }
      const vendorId = currentVendor?.id || activeActorId;
      const myKyc = vendorKycRecords[vendorId];
      const vendorStall = stalls.find((s) => s.vendorId === vendorId || s.ownerId === vendorId);
      const isVerified =
        myKyc?.status === 'verified' ||
        Boolean(currentVendor?.kycVerified) ||
        Boolean(vendorStall?.kycVerified);
      if (!isVerified) {
        throw new Error(
          'Complete NIN + Shop Photo + Phone verification in your Vendor Dashboard first to apply for Vendor Loans.'
        );
      }
      const amount = Math.max(10000, Math.round(Number(payload.requestedAmountNaira) || 0));
      const purpose = (payload.purpose || '').trim().slice(0, 240);
      if (purpose.length < 4) {
        throw new Error('Please describe how the working capital loan will grow your stall.');
      }
      const app: VendorLoanApplication = {
        id: `loan_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        vendorId,
        vendorName: currentVendor?.brandName || vendorStall?.vendorName || 'Verified Vendor',
        stallName: payload.stallName || vendorStall?.stallName || currentVendor?.brandName || 'Market Stall',
        phone: currentVendor?.phone || vendorStall?.phone || '',
        requestedAmountNaira: amount,
        purpose,
        repaymentMonths: Math.max(1, Math.min(24, Math.round(Number(payload.repaymentMonths) || 3))),
        monthlySalesNaira: Math.max(0, Math.round(Number(payload.monthlySalesNaira) || 0)),
        verifiedVendor: true,
        status: 'submitted',
        createdAtMs: Date.now(),
      };
      setVendorLoanApplications((prev) => [app, ...prev]);
      return app;
    },
    [activeActorId, currentVendor, isAdmin, vendorKycRecords, stalls]
  );

  const reportVendorBankAccount = useCallback(
    async (
      vendorId: string,
      reason: BlacklistReason,
      bankDetails?: Partial<VendorPayoutBankDetails>
    ): Promise<void> => {
      if (!isAdmin) throw new Error('Only Admin or Owner can report vendor bank accounts.');
      const vendor = vendors.find((v) => v.id === vendorId);
      if (!vendor) throw new Error('Vendor not found.');

      const bankMap = readLocalJson<Record<string, VendorPayoutBankDetails>>(LOCAL_VENDOR_PAYOUT_BANKS_KEY, {});
      const existingBank = bankMap[vendorId];
      const bankName = (bankDetails?.bankName || existingBank?.bankName || 'Direct Account').trim();
      const accountNumber = (bankDetails?.accountNumber || existingBank?.accountNumber || '').trim();
      const accountName = (bankDetails?.accountName || existingBank?.accountName || vendor.brandName).trim();

      const newBlacklistEntry: BlacklistedBankAccount = {
        id: `blk_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        vendorId,
        vendorName: vendor.brandName,
        stallName: stalls.find((s) => s.vendorId === vendorId || s.ownerId === vendorId)?.stallName,
        bankName,
        accountNumber: accountNumber || `PHONE:${vendor.phone}`,
        accountName,
        reason,
        blacklistedBy: activeActorId || 'Admin',
        createdAtMs: Date.now(),
      };

      // 1. Immediately suspend vendor account & mark blacklisted
      await adminSetVendorStatus(vendorId, 'suspended');
      setVendors((prev) =>
        prev.map((v) =>
          v.id === vendorId
            ? { ...v, status: 'suspended', isBlacklisted: true, blacklistReason: reason, blacklistedAtMs: Date.now() }
            : v
        )
      );

      // 2. Immediately suspend all stalls belonging to this vendor
      const vendorStalls = stalls.filter((s) => s.vendorId === vendorId || s.ownerId === vendorId);
      for (const st of vendorStalls) {
        try {
          await adminSetStallSuspended(st.id, true);
        } catch {
          // non-fatal
        }
      }

      // 3. Save to blacklisted accounts list
      setBlacklistedAccounts((prev) => [
        newBlacklistEntry,
        ...prev.filter((b) => b.accountNumber !== newBlacklistEntry.accountNumber),
      ]);
    },
    [isAdmin, vendors, stalls, adminSetVendorStatus, adminSetStallSuspended, activeActorId]
  );

  const unblacklistBankAccount = useCallback(
    async (id: string): Promise<void> => {
      if (!isAdmin) throw new Error('Only Admin or Owner can manage blacklisted accounts.');
      setBlacklistedAccounts((prev) => prev.filter((b) => b.id !== id));
    },
    [isAdmin]
  );

  // =========================================================================
  // VENDOR PLANS & PAYMENT SETTINGS (ADMIN BUTTONS GUARANTEED ONLINE)
  // =========================================================================

  const openPlanPaymentModal = useCallback(
    (planId: VendorPlanId) => {
      const planDef = getPlanFromCatalog(vendorPlanDefinitions, planId);
      setActivePlanModalPlan(planDef);
    },
    [vendorPlanDefinitions]
  );

  const closePlanPaymentModal = useCallback(() => {
    setActivePlanModalPlan(null);
  }, []);

  const activateStarterPlan = useCallback(
    async (planId: VendorPlanId = 'starter'): Promise<VendorPlanSubscription | null> => {
      if (!activeActorId) throw new Error('Please log in first.');
      const planDef = getPlanFromCatalog(vendorPlanDefinitions, planId);
      const nextExpiresAt = Date.now() + planDef.durationHours * 3600000;
      const sub: VendorPlanSubscription = {
        id: `sub_${activeActorId}_${planDef.id}`,
        planId: planDef.id,
        planName: planDef.name,
        planPrice: planDef.priceDisplay,
        brandName: currentVendor?.brandName || user?.displayName || 'Market Vendor',
        status: 'active',
        planExpiresAt: nextExpiresAt,
        productLimit: planDef.productLimit,
        ownerId: activeActorId,
      };
      setVendorPlans((prev) => [sub, ...prev.filter((p) => p.ownerId !== activeActorId)]);
      writeLocalJson(SELECTED_VENDOR_PLAN_KEY, sub);
      if (currentVendor) {
        const updatedVendor: VendorAccount = {
          ...currentVendor,
          currentPlan: planDef.id,
          plan: planDef.id,
          planExpiresAt: nextExpiresAt,
          productLimit: planDef.productLimit,
        };
        setCurrentVendor(updatedVendor);
        writeLocalJson(VENDOR_SESSION_KEY, updatedVendor);
        setVendors((prev) => prev.map((v) => (v.id === updatedVendor.id ? updatedVendor : v)));
        await updateResilient('vendors', updatedVendor.id, {
          currentPlan: planDef.id,
          current_plan: planDef.id,
          plan: planDef.id,
          planId: planDef.id,
          plan_id: planDef.id,
          planExpiresAt: nextExpiresAt,
          plan_expires_at: nextExpiresAt,
          productLimit: planDef.productLimit,
          product_limit: planDef.productLimit,
        }).catch(() => {});
      }
      return sub;
    },
    [activeActorId, vendorPlanDefinitions, currentVendor, user]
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

  const applyPlanCatalogUpdate = useCallback(
    (nextPlans: VendorPlanDefinition[], nextVersion: number) => {
      const normalized = normalizeVendorPlansArray(nextPlans, EGO_OLE_PLANS);
      vendorPlanDefinitionsRef.current = normalized;
      if (nextVersion > 0) {
        vendorPlansVersionRef.current = nextVersion;
        setVendorPlansVersion(nextVersion);
      }
      setVendorPlanDefinitions(normalized);
      writeLocalJson(LOCAL_VENDOR_PLANS_CONFIG_KEY, normalized);
      // Keep any open payment modal synced to the latest price/limits immediately
      setActivePlanModalPlan((prev) => {
        if (!prev) return null;
        return normalized.find((p) => p.id === prev.id) || prev;
      });
      // Update cached limits on active in-memory vendorPlan subscriptions immediately
      setVendorPlans((prev) =>
        prev.map((sub) => {
          const matched = normalized.find((p) => p.id === sub.planId);
          if (!matched) return sub;
          return {
            ...sub,
            planName: matched.name,
            planPrice: matched.priceDisplay,
            productLimit: matched.productLimit,
          };
        })
      );
      return normalized;
    },
    []
  );

  const refreshVendorPlans = useCallback(async (): Promise<VendorPlanDefinition[]> => {
    let serverSnap: { plans: VendorPlanDefinition[]; version: number } | null = null;
    let supabaseSnap: { plans: VendorPlanDefinition[]; version: number } | null = null;

    try {
      const resp = await fetch('/api/plans', { cache: 'no-store' });
      if (resp.ok) {
        const data = (await resp.json()) as {
          ok?: boolean;
          plans?: unknown;
          version?: number;
        };
        if (data?.ok && Array.isArray(data.plans) && data.plans.length > 0) {
          serverSnap = {
            plans: normalizeVendorPlansArray(data.plans, EGO_OLE_PLANS),
            version: Number(data.version || 0),
          };
        }
      }
    } catch {
      // ignore offline/transient fetch error
    }

    try {
      const supa = await fetchVendorPlansFromSupabase();
      if (supa?.snapshot?.plans?.length) {
        supabaseSnap = {
          plans: normalizeVendorPlansArray(supa.snapshot.plans, EGO_OLE_PLANS),
          version: Number(supa.snapshot.version || 0),
        };
      }
    } catch {
      // ignore offline/transient supabase error
    }

    let winner: { plans: VendorPlanDefinition[]; version: number } | null = null;
    if (serverSnap && supabaseSnap) {
      winner = supabaseSnap.version > serverSnap.version ? supabaseSnap : serverSnap;
    } else {
      winner = serverSnap || supabaseSnap;
    }

    if (winner && winner.plans.length > 0) {
      if (winner.version > 0 && winner.version >= vendorPlansVersionRef.current) {
        return applyPlanCatalogUpdate(winner.plans, winner.version);
      }
      if (winner.version === 0 && vendorPlansVersionRef.current === 0) {
        return applyPlanCatalogUpdate(winner.plans, 0);
      }
    }
    return vendorPlanDefinitionsRef.current;
  }, [applyPlanCatalogUpdate]);

  // Fetch latest saved vendor plans on app mount so reloads always display database values
  useEffect(() => {
    void refreshVendorPlans();
  }, [refreshVendorPlans]);

  const persistFullPlansCatalog = useCallback(
    async (
      targetPlans: VendorPlanDefinition[],
      singlePlanAction?:
        | { type: 'upsert'; plan: VendorPlanDefinition }
        | { type: 'status'; planId: string; isActive: boolean }
        | { type: 'delete'; planId: string }
    ): Promise<{ plans: VendorPlanDefinition[]; version: number }> => {
      const nowVersion = Math.max(Date.now(), vendorPlansVersionRef.current + 1);
      const normalizedTarget = normalizeVendorPlansArray(targetPlans, EGO_OLE_PLANS);

      let serverOk = false;
      let serverError = '';
      let serverPlans = normalizedTarget;
      let serverVersion = nowVersion;

      // 1. Save to durable server JSON store (/api/plans) with verification read-back
      try {
        let resp: Response;
        if (singlePlanAction?.type === 'upsert') {
          resp = await fetch('/api/plans', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ plan: singlePlanAction.plan, version: nowVersion }),
          });
        } else if (singlePlanAction?.type === 'status') {
          resp = await fetch(`/api/plans/${encodeURIComponent(singlePlanAction.planId)}/status`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ isActive: singlePlanAction.isActive, version: nowVersion }),
          });
        } else if (singlePlanAction?.type === 'delete') {
          resp = await fetch(`/api/plans/${encodeURIComponent(singlePlanAction.planId)}`, {
            method: 'DELETE',
          });
        } else {
          resp = await fetch('/api/plans', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ plans: normalizedTarget, version: nowVersion }),
          });
        }

        const data = (await resp.json().catch(() => ({}))) as {
          ok?: boolean;
          plans?: unknown;
          version?: number;
          error?: string;
        };
        if (resp.ok && data.ok && Array.isArray(data.plans) && data.plans.length > 0) {
          serverOk = true;
          serverPlans = normalizeVendorPlansArray(data.plans, EGO_OLE_PLANS);
          serverVersion = Number(data.version || nowVersion);
        } else {
          serverError = data.error || `Server returned HTTP ${resp.status}`;
        }
      } catch (err) {
        serverError = err instanceof Error ? err.message : 'Unable to reach server plans endpoint.';
      }

      // 2. Save to Supabase app_settings / site_settings for cross-device live sync
      let supabaseOk = false;
      let supabaseError = '';
      try {
        const supaRes = await saveVendorPlansToSupabase(
          serverOk ? serverPlans : normalizedTarget,
          serverVersion
        );
        if (supaRes.ok && supaRes.snapshot?.plans?.length) {
          supabaseOk = true;
        } else {
          supabaseError = supaRes.error || 'Supabase did not confirm saving vendor plans.';
        }
      } catch (err) {
        supabaseError = err instanceof Error ? err.message : String(err);
      }

      // Never silently fail! If BOTH stores failed, throw the real error reason
      if (!serverOk && !supabaseOk) {
        const reason = [
          serverError ? `Server: ${serverError}` : '',
          supabaseError ? `Database: ${supabaseError}` : '',
        ]
          .filter(Boolean)
          .join(' | ');
        throw new Error(reason || 'Failed to save plan to database. Please try again.');
      }

      if (serverOk && !supabaseOk && supabaseError) {
        setPlanSyncWarning(
          `Plan saved on server and persisted on reload, but cloud sync reported: ${supabaseError}`
        );
      } else if (!serverOk && supabaseOk && serverError) {
        setPlanSyncWarning(
          `Plan saved to cloud database, but server sync reported: ${serverError}`
        );
      } else {
        setPlanSyncWarning(null);
      }

      const applied = applyPlanCatalogUpdate(
        serverOk ? serverPlans : normalizedTarget,
        serverVersion
      );
      return { plans: applied, version: serverVersion };
    },
    [applyPlanCatalogUpdate]
  );

  const saveVendorPlanDefinition = useCallback(
    async (plan: VendorPlanDefinition): Promise<VendorPlanDefinition[]> => {
      if (!isAdmin && !isAppOwner) {
        throw new Error('Admin access required to save price plans.');
      }
      const normalizedPlan = normalizeVendorPlan(
        { ...plan, updatedAtMs: Date.now() },
        vendorPlanDefinitionsRef.current.find((p) => p.id === plan.id)
      );
      const currentList = vendorPlanDefinitionsRef.current;
      const nextList = currentList.some((p) => p.id === normalizedPlan.id)
        ? currentList.map((p) => (p.id === normalizedPlan.id ? normalizedPlan : p))
        : [...currentList, normalizedPlan];
      const result = await persistFullPlansCatalog(nextList, {
        type: 'upsert',
        plan: normalizedPlan,
      });
      void logAdminAuditEvent({
        actorId: activeActorId || 'admin',
        actorName: activeAdminAccount?.displayName || user?.displayName || 'Admin',
        actorRole: isAppOwner ? 'owner' : 'admin',
        action: 'save_plan',
        targetType: 'plan',
        targetId: normalizedPlan.id,
        summary: `Updated plan "${normalizedPlan.name}" (₦${Math.round(normalizedPlan.amountNaira).toLocaleString('en-NG')}, max ${normalizedPlan.productLimit} products, ${normalizedPlan.maxStalls ?? 1} stalls).`,
      });
      return result.plans;
    },
    [isAdmin, isAppOwner, persistFullPlansCatalog, activeActorId, activeAdminAccount?.displayName, user?.displayName]
  );

  const saveProductModerationSettings = useCallback(
    async (next: ProductModerationSettings): Promise<ProductModerationSettings> => {
      if (!isAdmin && !isAppOwner) {
        throw new Error('Admin access required to update moderation controls.');
      }
      const res = await saveProductModerationSettingsToSupabase(next);
      productModerationSettingsRef.current = res.settings;
      setProductModerationSettings(res.settings);
      writeLocalJson(LOCAL_PRODUCT_MOD_SETTINGS_KEY, res.settings);
      if (!res.ok) {
        throw new Error(res.error || 'Saved locally, but Supabase sync failed.');
      }
      return res.settings;
    },
    [isAdmin, isAppOwner]
  );

  const getStallDailyUploadCount = useCallback(
    (stallId: string): number => {
      if (!stallId) return 0;
      const todayYmd = getTodayIsoDate();
      return stallItems.filter((si) => {
        if (si.stallId !== stallId || si.isDeleted) return false;
        const ts = si.createdAtMs || si.updatedAtMs;
        if (!ts || !Number.isFinite(ts)) return false;
        const d = new Date(ts);
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${y}-${m}-${day}` === todayYmd;
      }).length;
    },
    [stallItems]
  );

  const toggleVendorPlanActive = useCallback(
    async (planId: string, isActive: boolean): Promise<VendorPlanDefinition[]> => {
      if (!isAdmin && !isAppOwner) {
        throw new Error('Admin access required to update plan status.');
      }
      const currentList = vendorPlanDefinitionsRef.current;
      const existing = currentList.find((p) => p.id === planId);
      if (!existing) {
        throw new Error(`Plan "${planId}" not found.`);
      }
      const nextList = currentList.map((p) =>
        p.id === planId ? { ...p, isActive, updatedAtMs: Date.now() } : p
      );
      const result = await persistFullPlansCatalog(nextList, {
        type: 'status',
        planId,
        isActive,
      });
      void logAdminAuditEvent({
        actorId: activeActorId || 'admin',
        actorName: activeAdminAccount?.displayName || user?.displayName || 'Admin',
        actorRole: isAppOwner ? 'owner' : 'admin',
        action: isActive ? 'activate_plan' : 'deactivate_plan',
        targetType: 'plan',
        targetId: planId,
        summary: `${isActive ? 'Activated' : 'Deactivated'} plan "${existing.name}".`,
      });
      return result.plans;
    },
    [isAdmin, isAppOwner, persistFullPlansCatalog, activeActorId, activeAdminAccount?.displayName, user?.displayName]
  );

  const deleteVendorPlanDefinition = useCallback(
    async (
      planId: string,
      mode: 'deactivate' | 'delete' = 'delete'
    ): Promise<VendorPlanDefinition[]> => {
      if (!isAdmin && !isAppOwner) {
        throw new Error('Admin access required to delete price plans.');
      }
      if (mode === 'deactivate') {
        return toggleVendorPlanActive(planId, false);
      }
      const currentList = vendorPlanDefinitionsRef.current;
      if (currentList.length <= 1) {
        throw new Error('Cannot delete the last remaining plan. Deactivate or edit it instead.');
      }
      const removedPlan = currentList.find((p) => p.id === planId);
      const nextList = currentList.filter((p) => p.id !== planId);
      // NEVER delete vendors already on that plan — only update the catalog
      const result = await persistFullPlansCatalog(nextList, {
        type: 'delete',
        planId,
      });
      void logAdminAuditEvent({
        actorId: activeActorId || 'admin',
        actorName: activeAdminAccount?.displayName || user?.displayName || 'Admin',
        actorRole: isAppOwner ? 'owner' : 'admin',
        action: 'delete_plan',
        targetType: 'plan',
        targetId: planId,
        summary: `Deleted plan "${removedPlan?.name || planId}" from catalog.`,
      });
      return result.plans;
    },
    [isAdmin, isAppOwner, persistFullPlansCatalog, toggleVendorPlanActive, activeActorId, activeAdminAccount?.displayName, user?.displayName]
  );

  const submitBankTransferPlanPayment = useCallback(
    async (payload: {
      planId: VendorPlanId;
      senderName: string;
      amount: number;
      reference?: string;
      proofImage: string;
    }): Promise<PlanPayment> => {
      if (!activeActorId) throw new Error('Please log in first before submitting payment.');
      const planDef = getPlanFromCatalog(vendorPlanDefinitions, payload.planId);
      const cleanRef = (payload.reference || '').trim();
      if (cleanRef) {
        await checkDuplicatePaystackReference('plan_payments', cleanRef);
      }
      const record: PlanPayment = {
        id: `pay_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        vendorId: activeActorId,
        vendorName: (currentVendor?.brandName || user?.displayName || payload.senderName).trim(),
        planId: planDef.id,
        planName: planDef.name,
        amount: Math.round(Number(payload.amount) || planDef.amountNaira),
        method: 'bank_transfer',
        senderName: (payload.senderName || '').trim(),
        reference: cleanRef,
        proofImage: (payload.proofImage || '').trim(),
        status: 'pending',
        durationHours: planDef.durationHours,
        productLimit: planDef.productLimit,
        ownerId: activeActorId,
        createdAt: Date.now(),
      };
      try {
        await upsertFinancialRecordStrict('plan_payments', serializePlanPaymentRow(record));
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Failed to save plan payment to Supabase.';
        setFinancialSyncError(msg);
        throw new Error(msg);
      }
      setPlanPayments((prev) => [record, ...prev.filter((p) => p.id !== record.id)]);
      emitAppNotification({
        id: `notif_plan_sub_${record.id}`,
        type: 'plan_payment_submitted',
        title: `Plan Payment Submitted (${planDef.name})`,
        message: `${record.vendorName} submitted ₦${Math.round(record.amount).toLocaleString('en-NG')} transfer for ${planDef.name}. Review & confirm in Payments.`,
        vendorId: record.vendorId,
        vendorName: record.vendorName,
        targetRole: 'admin',
        relatedId: record.id,
        linkUrl: '/ego-ole-owner-2026?tab=payments',
        createdBy: record.vendorId,
        dedupeKey: `admin_plan_pay_sub_${record.id}`,
        sendPush: true,
      });
      return record;
    },
    [activeActorId, vendorPlanDefinitions, currentVendor, user, emitAppNotification]
  );

  const completePaystackPlanPayment = useCallback(
    async (payload: {
      planId: VendorPlanId;
      reference: string;
      senderName?: string;
    }): Promise<PlanPayment> => {
      if (!activeActorId) throw new Error('Please log in first to activate your plan.');
      const cleanRef = (payload.reference || '').trim();
      if (!cleanRef) {
        throw new Error('Payment reference is required.');
      }

      // Mandatory server-side Paystack verification — NEVER activate plan from frontend callback alone
      const verification = await verifyPaystackTransaction(cleanRef);
      if (!verification.verified) {
        throw new Error(
          verification.message ||
            verification.error ||
            'Payment could not be verified by Paystack. Plan was NOT activated.'
        );
      }

      // If webhook/verify already saved this reference on server, do NOT duplicate it
      if (!verification.alreadyProcessed) {
        try {
          await checkDuplicatePaystackReference('plan_payments', cleanRef);
        } catch {
          // Reference already recorded by webhook/server — treat as idempotent success
          const existingLocal = planPayments.find(
            (p) => (p.reference || '').toLowerCase() === cleanRef.toLowerCase()
          );
          if (existingLocal) {
            await activateStarterPlan(payload.planId);
            return existingLocal;
          }
        }
      }

      const planDef = getPlanFromCatalog(vendorPlanDefinitions, payload.planId);
      const record: PlanPayment = {
        id: `pay_psk_${cleanRef.toLowerCase().replace(/[^a-z0-9_-]/g, '_')}`,
        vendorId: activeActorId,
        vendorName: (currentVendor?.brandName || user?.displayName || 'Vendor').trim(),
        planId: planDef.id,
        planName: planDef.name,
        amount: verification.amountNaira || planDef.amountNaira,
        method: 'paystack',
        senderName: payload.senderName || currentVendor?.brandName || 'Vendor',
        reference: cleanRef,
        proofImage: '',
        status: 'approved',
        durationHours: planDef.durationHours,
        productLimit: planDef.productLimit,
        ownerId: activeActorId,
        createdAt: Date.now(),
      };
      const txRecord: TransactionLedgerRecord = {
        id: `tx_psk_${cleanRef.toLowerCase().replace(/[^a-z0-9_-]/g, '_')}`,
        orderId: `PLAN-${record.id}`,
        paystackReference: cleanRef,
        customer: record.vendorName,
        vendorId: record.vendorId,
        grossAmount: Number(record.amount) || 0,
        deliveryFee: 0,
        commission3Percent: 0,
        netVendorEarning: 0,
        paymentStatus: 'paid',
        payoutStatus: 'not_applicable',
        refundStatus: 'none',
        createdAt: new Date().toISOString(),
        updatedAtMs: Date.now(),
      };

      try {
        await upsertFinancialRecordStrict(
          'plan_payments',
          serializePlanPaymentRow({ ...record, paystackReference: cleanRef })
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (!/duplicate/i.test(msg)) {
          setFinancialSyncError(msg || 'Failed to save Paystack plan payment to Supabase.');
          throw new Error(msg || 'Failed to save Paystack plan payment to Supabase.');
        }
      }

      try {
        await upsertFinancialRecordStrict('transactions', serializeTransactionRow(txRecord));
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (!/duplicate/i.test(msg)) {
          setFinancialSyncError(msg || 'Failed to save Paystack ledger record to Supabase.');
          throw new Error(msg || 'Failed to save Paystack ledger record to Supabase.');
        }
      }

      await activateStarterPlan(planDef.id);
      setPlanPayments((prev) =>
        prev.some((p) => p.id === record.id || (p.reference || '').toLowerCase() === cleanRef.toLowerCase())
          ? prev
          : [record, ...prev]
      );
      setTransactions((prev) =>
        prev.some((t) => t.id === txRecord.id || t.paystackReference.toLowerCase() === cleanRef.toLowerCase())
          ? prev
          : [txRecord, ...prev]
      );
      emitAppNotification({
        id: `notif_plan_paystack_v_${record.id}`,
        type: 'plan_payment_approved',
        title: `${planDef.name} Activated!`,
        message: `Your Paystack payment of ₦${Math.round(Number(record.amount) || 0).toLocaleString('en-NG')} succeeded. Your ${planDef.name} is now live.`,
        vendorId: activeActorId,
        vendorName: record.vendorName,
        vendorPhone: currentVendor?.phone || '',
        targetRole: 'vendor',
        targetUserId: activeActorId,
        targetPhone: currentVendor?.phone || '',
        relatedId: record.id,
        linkUrl: '/vendor/dashboard',
        dedupeKey: `vendor_plan_approved_${cleanRef.toLowerCase()}`,
        sendPush: true,
      });
      emitAppNotification({
        id: `notif_plan_paystack_a_${record.id}`,
        type: 'plan_payment_submitted',
        title: `Paystack Plan Paid: ${record.vendorName}`,
        message: `${record.vendorName} paid ₦${Math.round(Number(record.amount) || 0).toLocaleString('en-NG')} via Paystack for ${planDef.name}.`,
        vendorId: activeActorId,
        vendorName: record.vendorName,
        vendorPhone: currentVendor?.phone || '',
        targetRole: 'admin',
        relatedId: record.id,
        linkUrl: '/ego-ole-owner-2026?tab=payments',
        dedupeKey: `admin_plan_paid_${cleanRef.toLowerCase()}`,
        sendPush: true,
      });
      return record;
    },
    [activeActorId, vendorPlanDefinitions, activateStarterPlan, currentVendor, user, planPayments, emitAppNotification]
  );

  const adminConfirmPlanPayment = useCallback(
    async (paymentId: string) => {
      if (!isAdmin) throw new Error('Admin access required to confirm payments.');
      const pData = planPayments.find((p) => p.id === paymentId);
      if (!pData) throw new Error('Payment record not found.');
      const planDef = getPlanFromCatalog(vendorPlanDefinitions, pData.planId);
      const nextExpiresAt = Date.now() + planDef.durationHours * 3600000;
      const reviewedBy = activeActorId || SUPER_ADMIN_EMAIL;

      const updatedPayment: PlanPayment = {
        ...pData,
        status: 'approved',
        reviewedBy,
      };
      const txRecord: TransactionLedgerRecord = {
        id: `tx_plan_${pData.id}`,
        orderId: `PLAN-${pData.id}`,
        paystackReference: pData.method === 'paystack' ? pData.reference || '' : '',
        customer: pData.vendorName || pData.senderName || 'Vendor',
        vendorId: pData.vendorId,
        grossAmount: Number(pData.amount) || 0,
        deliveryFee: 0,
        commission3Percent: 0,
        netVendorEarning: 0,
        paymentStatus: 'paid',
        payoutStatus: 'not_applicable',
        refundStatus: 'none',
        createdAt: new Date().toISOString(),
        updatedAtMs: Date.now(),
      };

      try {
        await updateFinancialRecordStrict('plan_payments', paymentId, {
          status: 'approved',
          reviewed_by: reviewedBy,
          payload: updatedPayment,
          updated_at: new Date().toISOString(),
        });
        await upsertFinancialRecordStrict('transactions', serializeTransactionRow(txRecord));
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Failed to confirm plan payment in Supabase.';
        setFinancialSyncError(msg);
        throw new Error(msg);
      }

      setVendors((prev) =>
        prev.map((v) =>
          v.id === pData.vendorId
            ? {
                ...v,
                currentPlan: planDef.id,
                plan: planDef.id,
                planExpiresAt: nextExpiresAt,
                productLimit: planDef.productLimit,
              }
            : v
        )
      );
      await updateResilient('vendors', pData.vendorId, {
        currentPlan: planDef.id,
        current_plan: planDef.id,
        plan: planDef.id,
        planId: planDef.id,
        plan_id: planDef.id,
        planExpiresAt: nextExpiresAt,
        plan_expires_at: nextExpiresAt,
        productLimit: planDef.productLimit,
        product_limit: planDef.productLimit,
      }).catch(() => {});
      setPlanPayments((prev) =>
        prev.map((p) => (p.id === paymentId ? updatedPayment : p))
      );
      setTransactions((prev) =>
        prev.some((t) => t.id === txRecord.id)
          ? prev.map((t) => (t.id === txRecord.id ? txRecord : t))
          : [txRecord, ...prev]
      );
      emitAppNotification({
        id: `notif_plan_ok_${paymentId}`,
        type: 'plan_payment_approved',
        title: `${planDef.name} Approved & Active!`,
        message: `Admin confirmed your transfer of ₦${Math.round(Number(pData.amount) || 0).toLocaleString('en-NG')} for ${planDef.name}.`,
        vendorId: pData.vendorId,
        vendorName: pData.vendorName || 'Vendor',
        targetRole: 'vendor',
        targetUserId: pData.vendorId,
        relatedId: paymentId,
        linkUrl: '/vendor/dashboard',
        dedupeKey: `vendor_plan_approved_${paymentId}`,
        sendPush: true,
      });
    },
    [isAdmin, planPayments, vendorPlanDefinitions, activeActorId, emitAppNotification]
  );

  const adminRejectPlanPayment = useCallback(
    async (paymentId: string) => {
      if (!isAdmin) throw new Error('Admin access required.');
      const reviewedBy = activeActorId || SUPER_ADMIN_EMAIL;
      const existing = planPayments.find((p) => p.id === paymentId);
      try {
        await updateFinancialRecordStrict('plan_payments', paymentId, {
          status: 'rejected',
          reviewed_by: reviewedBy,
          ...(existing ? { payload: { ...existing, status: 'rejected', reviewedBy } } : {}),
          updated_at: new Date().toISOString(),
        });
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Failed to reject plan payment in Supabase.';
        setFinancialSyncError(msg);
        throw new Error(msg);
      }
      setPlanPayments((prev) =>
        prev.map((p) =>
          p.id === paymentId ? { ...p, status: 'rejected', reviewedBy } : p
        )
      );
      if (existing) {
        emitAppNotification({
          id: `notif_plan_rej_${paymentId}`,
          type: 'plan_payment_rejected',
          title: `Plan Payment Rejected (${existing.planName})`,
          message: `Your plan payment transfer for ${existing.planName} could not be confirmed. Check details and re-submit in My Stall.`,
          vendorId: existing.vendorId,
          vendorName: existing.vendorName || 'Vendor',
          targetRole: 'vendor',
          targetUserId: existing.vendorId,
          relatedId: paymentId,
          linkUrl: '/vendor/dashboard',
          dedupeKey: `vendor_plan_rejected_${paymentId}`,
          sendPush: true,
        });
      }
    },
    [isAdmin, activeActorId, planPayments, emitAppNotification]
  );

  const adminApproveAllPendingPayments = useCallback(async (): Promise<{ count: number }> => {
    if (!isAdmin) throw new Error('Admin access required.');
    const pending = planPayments.filter((p) => p.status === 'pending');
    for (const p of pending) {
      await adminConfirmPlanPayment(p.id);
    }
    return { count: pending.length };
  }, [isAdmin, planPayments, adminConfirmPlanPayment]);

  const refreshPaymentSettings = useCallback(async (): Promise<PaymentSettings> => {
    try {
      const remote = await fetchPaymentSettingsFromSupabase();
      if (remote?.settings) {
        if (paymentSettingsSaveInFlightRef.current === 0) {
          setPaymentSettings((prev) => {
            const prevVer = Number(prev.version || 0);
            const remoteVer = Number(remote.settings.version || 0);
            if ((prevVer === 0 && remoteVer === 0) || (remoteVer > 0 && remoteVer >= prevVer)) {
              paymentSettingsRef.current = remote.settings;
              return remote.settings;
            }
            return prev;
          });
        }
        return remote.settings;
      }
    } catch {
      // keep current state on transient network failure
    }
    return paymentSettingsRef.current;
  }, []);

  // Immediate Supabase sync on mount for payment settings so Product/Cart/Checkout reflect latest mode right away
  useEffect(() => {
    void refreshPaymentSettings();
  }, [refreshPaymentSettings]);

  const updatePaymentSettings = useCallback(
    async (payload: Partial<PaymentSettings>): Promise<PaymentSettings> => {
      if (!isAdmin && !isAppOwner) {
        throw new Error('Admin access required to update payment settings.');
      }

      const previousSnapshot = paymentSettingsRef.current;
      const mergedImmediate = { ...previousSnapshot, ...payload };
      const cleanBank = (mergedImmediate.bankName || '').trim().slice(0, 100);
      const cleanAccName = (mergedImmediate.accountName || '').trim().slice(0, 100);
      const cleanAccNo = (mergedImmediate.accountNumber || '').trim().slice(0, 24);
      const cleanPaystack = (mergedImmediate.paystackPublicKey || '').trim().slice(0, 160);
      const resolvedImmediate = resolvePaymentSettings(mergedImmediate);

      if (cleanBank.length < 2) throw new Error('Bank Name must be at least 2 characters.');
      if (cleanAccName.length < 2) throw new Error('Account Name must be at least 2 characters.');
      if (!/^[0-9\-\s]{6,24}$/.test(cleanAccNo)) {
        throw new Error('Account Number must be 6-24 digits.');
      }

      const optimisticNext: PaymentSettings = {
        bankName: cleanBank,
        accountName: cleanAccName,
        accountNumber: cleanAccNo,
        paystackPublicKey: cleanPaystack,
        planLockEnabled: Boolean(resolvedImmediate.planLockEnabled),
        paymentMode: resolvedImmediate.paymentMode || 'whatsapp_only',
        showVendorAccountToBuyer: resolvedImmediate.showVendorAccountToBuyer !== false,
        paymentMessagesEnabled: resolvedImmediate.paymentMessagesEnabled !== false,
        showDigitalReceipt: resolvedImmediate.showDigitalReceipt !== false,
        sendReceiptToWhatsApp: resolvedImmediate.sendReceiptToWhatsApp !== false,
        safePayCommissionPercent: resolvedImmediate.safePayCommissionPercent ?? 5,
        version: Date.now(),
        updatedAt: new Date().toISOString(),
      };

      // Optimistically update UI immediately so toggles flip ON/OFF without waiting on network
      paymentSettingsRef.current = optimisticNext;
      setPaymentSettings(optimisticNext);

      paymentSettingsSaveInFlightRef.current += 1;

      const runSave = async (): Promise<PaymentSettings> => {
        try {
          const baseForSave = paymentSettingsRef.current;
          const resolvedForSave = resolvePaymentSettings({
            ...baseForSave,
            ...payload,
          });
          const candidate: PaymentSettings = {
            bankName: (resolvedForSave.bankName || '').trim().slice(0, 100),
            accountName: (resolvedForSave.accountName || '').trim().slice(0, 100),
            accountNumber: (resolvedForSave.accountNumber || '').trim().slice(0, 24),
            paystackPublicKey: (resolvedForSave.paystackPublicKey || '').trim().slice(0, 160),
            planLockEnabled: Boolean(resolvedForSave.planLockEnabled),
            paymentMode: resolvedForSave.paymentMode || 'whatsapp_only',
            showVendorAccountToBuyer: resolvedForSave.showVendorAccountToBuyer !== false,
            paymentMessagesEnabled: resolvedForSave.paymentMessagesEnabled !== false,
            showDigitalReceipt: resolvedForSave.showDigitalReceipt !== false,
            sendReceiptToWhatsApp: resolvedForSave.sendReceiptToWhatsApp !== false,
            safePayCommissionPercent: resolvedForSave.safePayCommissionPercent ?? 5,
          };

          const { settings: persisted } = await savePaymentSettingsToSupabase(candidate);
          try {
            localStorage.removeItem('ego_ole_payment_controls_v1');
          } catch {
            // ignore
          }
          // Only overwrite state with DB snapshot if no newer optimistic update is still queued
          if (paymentSettingsSaveInFlightRef.current <= 1) {
            paymentSettingsRef.current = persisted;
            setPaymentSettings(persisted);
          }
          return persisted;
        } catch (err) {
          // Revert changed fields back to pre-click values on error
          const revertedKeys: Partial<PaymentSettings> = {};
          (Object.keys(payload) as Array<keyof PaymentSettings>).forEach((k) => {
            (revertedKeys as Record<string, unknown>)[k] = previousSnapshot[k];
          });
          const reverted = resolvePaymentSettings({
            ...paymentSettingsRef.current,
            ...revertedKeys,
            version: previousSnapshot.version,
            updatedAt: previousSnapshot.updatedAt,
          });
          paymentSettingsRef.current = reverted;
          setPaymentSettings(reverted);
          throw err;
        } finally {
          paymentSettingsSaveInFlightRef.current = Math.max(
            0,
            paymentSettingsSaveInFlightRef.current - 1
          );
        }
      };

      const queuedPromise = paymentSettingsSaveQueueRef.current.then(runSave, runSave);
      paymentSettingsSaveQueueRef.current = queuedPromise.catch(() => {});
      return queuedPromise;
    },
    [isAdmin, isAppOwner]
  );

  const updateTrendingHero = useCallback(
    async (payload: TrendingHeroConfig): Promise<TrendingHeroConfig> => {
      if (!isAdmin) throw new Error(ONLY_ADMIN_CAN_CHANGE_MSG);

      let imageUrl = (payload.imageUrl || '').trim();
      if (imageUrl.startsWith('data:')) {
        try {
          const resp = await fetch(imageUrl);
          const blob = await resp.blob();
          imageUrl = await uploadStallImageToStorage(blob, 'trending_hero_' + Date.now(), 'cover');
        } catch (err) {
          console.warn('[TrendingHero] Storage upload warning, keeping dataUrl:', err);
        }
      }

      const saved: TrendingHeroConfig = {
        title: (payload.title || '').trim().slice(0, 120),
        description: (payload.description || '').trim().slice(0, 320),
        imageUrl: imageUrl.slice(0, 480000),
      };

      setTrendingHero(saved);
      writeLocalJson(LOCAL_TRENDING_HERO_KEY, saved);

      const siteSettingErr = await upsertResilient('site_settings', {
        key: 'trending_hero',
        value: JSON.stringify(saved),
        updated_at: new Date().toISOString(),
      })
        .then(() => null)
        .catch((err) => err);

      if (siteSettingErr) {
        throw new Error(
          siteSettingErr instanceof Error ? siteSettingErr.message : 'Failed to save Trending Hero to Supabase database.'
        );
      }

      return saved;
    },
    [isAdmin]
  );

  const updateMarketDayPicture = useCallback(
    async (day: MarketDay, imageUrl: string): Promise<string> => {
      if (!isAdmin && !isAppOwner) throw new Error(ONLY_ADMIN_CAN_CHANGE_MSG);
      void MARKET_DAY_META_IDS[day];
      const cleanImage = (imageUrl || '').trim().slice(0, 480000);
      const nextMap: MarketDayPicturesConfig = { ...marketDayPictures, [day]: cleanImage };
      setMarketDayPictures(nextMap);
      writeLocalJson(LOCAL_MARKET_DAY_PICTURES_KEY, nextMap);
      try {
        await upsertResilient('site_settings', {
          id: 'market_day_pictures',
          key: 'market_day_pictures',
          value: JSON.stringify(nextMap),
          updated_at: new Date().toISOString(),
        });
      } catch {
        // ignore if site_settings blocked
      }
      return cleanImage;
    },
    [isAdmin, isAppOwner, marketDayPictures]
  );

  const bulkClearMarketDayPictures = useCallback(
    async (days: MarketDay[]): Promise<{ count: number }> => {
      if (!isAdmin && !isAppOwner) throw new Error(ONLY_ADMIN_CAN_CHANGE_MSG);
      const uniqueDays = Array.from(new Set(days));
      if (uniqueDays.length === 0) return { count: 0 };
      const nextMap: MarketDayPicturesConfig = { ...marketDayPictures };
      for (const day of uniqueDays) {
        nextMap[day] = '';
      }
      setMarketDayPictures(nextMap);
      writeLocalJson(LOCAL_MARKET_DAY_PICTURES_KEY, nextMap);
      try {
        await upsertResilient('site_settings', {
          id: 'market_day_pictures',
          key: 'market_day_pictures',
          value: JSON.stringify(nextMap),
          updated_at: new Date().toISOString(),
        });
      } catch {
        // ignore if site_settings blocked
      }
      return { count: uniqueDays.length };
    },
    [isAdmin, isAppOwner, marketDayPictures]
  );

  // =========================================================================
  // CART
  // =========================================================================

  const persistCart = useCallback((next: CartItem[]) => {
    writeLocalJson(LOCAL_CART_KEY, next);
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
                ci.stallItemId === stallItemId ? { ...ci, quantity: Math.min(999, safeQty) } : ci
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

  const cartCount = useMemo(() => cart.reduce((sum, ci) => sum + ci.quantity, 0), [cart]);

  // =========================================================================
  // ADVERTS MANAGEMENT (SUPABASE `adverts` TABLE)
  // =========================================================================

  const updateAdvertMonthlyPrice = useCallback(
    async (price: number): Promise<number> => {
      if (!isAdmin) throw new Error('Admin access required to update advert price.');
      const cleanPrice = Math.round(Number(price));
      if (!Number.isFinite(cleanPrice) || cleanPrice < 100 || cleanPrice > 100000000) {
        throw new Error('Please enter a valid advert price (minimum ₦100).');
      }
      setAdvertMonthlyPrice(cleanPrice);
      return cleanPrice;
    },
    [isAdmin]
  );

  const saveAdvert = useCallback(
    async (payload: {
      advertId?: string;
      advertiserName: string;
      applicantName?: string;
      businessName?: string;
      sponsorLocation?: string;
      sponsorDuration?: string;
      description?: string;
      contactPhone?: string;
      planMonths?: number;
      imageUrl: string;
      proofOfPaymentUrl?: string;
      linkOrWhatsapp?: string;
      position: AdvertPosition;
      startDate: string;
      endDate: string;
      status?: AdvertStatus;
      monthlyPrice?: number;
      amountPaid?: number;
      submittedAtMs?: number;
    }): Promise<string> => {
      const isPublicPendingSubmission = !payload.advertId && payload.status === 'pending';
      if (!isAdmin && !isPublicPendingSubmission) {
        throw new Error('Admin access required to manage adverts.');
      }
      const cleanName = (payload.advertiserName || '').trim().slice(0, 100);
      const cleanApplicantName = (payload.applicantName || payload.advertiserName || '').trim().slice(0, 100);
      const cleanBusinessName = (payload.businessName || '').trim().slice(0, 100);
      if (cleanName.length < 2 && cleanBusinessName.length < 2) {
        throw new Error('Sponsor Name or Business Name must be at least 2 characters.');
      }
      const safeImage = (payload.imageUrl || '').trim();
      if (!safeImage || !/^https?:\/\//i.test(safeImage)) {
        throw new Error('Please upload the advert image to Supabase Storage first (public URL required).');
      }
      const safeProof = (payload.proofOfPaymentUrl || '').trim();
      if (safeProof && !/^https?:\/\//i.test(safeProof)) {
        throw new Error('Proof of payment image must be uploaded to Supabase Storage first.');
      }

      const startDate = (payload.startDate || '').trim();
      const endDate = (payload.endDate || '').trim();
      const dateRegex = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
      if (!dateRegex.test(startDate) || !dateRegex.test(endDate)) {
        throw new Error('Please enter valid Start Date and End Date (YYYY-MM-DD format required).');
      }
      if (startDate > endDate) {
        throw new Error('End Date must be on or after Start Date.');
      }
      const startYear = parseInt(startDate.slice(0, 4), 10);
      const endYear = parseInt(endDate.slice(0, 4), 10);
      if (startYear < 2024 || startYear > 2035 || endYear < 2024 || endYear > 2035) {
        throw new Error('Advert date must be between years 2024 and 2035.');
      }

      const generatedUuid =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : toDeterministicUuid(`adv_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
      const advertId = payload.advertId || generatedUuid;
      const existing = fsAdverts.find((a) => a.id === advertId);
      const resolvedStatus: AdvertStatus = isPublicPendingSubmission
        ? 'pending'
        : isAdmin
          ? payload.status || existing?.status || 'approved'
          : 'pending';
      const monthlyPrice =
        typeof payload.monthlyPrice === 'number' && payload.monthlyPrice >= 0
          ? Math.round(payload.monthlyPrice)
          : existing?.monthlyPrice ?? advertMonthlyPrice;
      const resolvedPlanMonths = payload.planMonths ?? existing?.planMonths ?? 1;
      const resolvedAmountPaid =
        typeof payload.amountPaid === 'number' && payload.amountPaid >= 0
          ? Math.round(payload.amountPaid)
          : existing?.amountPaid ?? monthlyPrice * Math.max(1, resolvedPlanMonths);

      const resolvedDuration =
        payload.sponsorDuration?.trim() ||
        existing?.sponsorDuration ||
        `${resolvedPlanMonths} Mo`;
      const resolvedLocation =
        payload.sponsorLocation?.trim() ||
        existing?.sponsorLocation ||
        'Awka, Anambra State';

      const rawLinkOrWa = (payload.linkOrWhatsapp || '').trim().slice(0, 300);
      const explicitPhone = (payload.contactPhone || '').trim().slice(0, 40);
      const inferredPhone =
        explicitPhone ||
        (!/^https?:\/\//i.test(rawLinkOrWa) && rawLinkOrWa.replace(/\D/g, '').length >= 7
          ? rawLinkOrWa
          : existing?.contactPhone);

      const resolvedLinkOrWa =
        rawLinkOrWa ||
        (inferredPhone
          ? (() => {
              const digits = inferredPhone.replace(/\D/g, '');
              const normalized = digits.startsWith('234')
                ? digits
                : `234${digits.replace(/^0+/, '').slice(-10)}`;
              return `https://wa.me/${normalized}`;
            })()
          : '');

      const resolvedDescription =
        payload.description !== undefined
          ? payload.description.trim().slice(0, 500) || undefined
          : existing?.description;

      const nowMs = Date.now();
      const nextRecord: Advert = {
        id: advertId,
        advertiserName: cleanName || cleanBusinessName,
        applicantName: cleanApplicantName || existing?.applicantName || cleanName,
        businessName: cleanBusinessName || existing?.businessName || cleanName,
        sponsorLocation: resolvedLocation,
        sponsorDuration: resolvedDuration,
        description: resolvedDescription,
        contactPhone: inferredPhone || undefined,
        planMonths: resolvedPlanMonths,
        imageUrl: safeImage,
        proofOfPaymentUrl: safeProof || existing?.proofOfPaymentUrl,
        linkOrWhatsapp: resolvedLinkOrWa,
        position: payload.position || existing?.position || 'hero_background',
        startDate,
        endDate,
        status: resolvedStatus,
        monthlyPrice,
        amountPaid: resolvedAmountPaid,
        ownerId: existing?.ownerId || activeActorId || 'public_advertiser',
        submittedAtMs: payload.submittedAtMs ?? existing?.submittedAtMs ?? nowMs,
        updatedAtMs: nowMs,
      };

      const serialized = serializeAdvertRow(nextRecord);
      console.log('[MarketContext.saveAdvert] Writing advert to Supabase:', {
        id: serialized.id,
        full_name: serialized.full_name,
        name: serialized.name,
        phone: serialized.phone,
        whatsapp: serialized.whatsapp,
        location: serialized.location,
        duration: serialized.duration,
        amount: serialized.amount,
        status: serialized.status,
        image_url: serialized.image_url,
        banner_url: serialized.banner_url,
        proof_url: serialized.proof_url,
      });

      const savedRows = await upsertResilient('adverts', serialized).catch((err) => {
        throw new Error(
          err instanceof Error ? err.message : 'Failed to save advert to Supabase database. Please check your connection.'
        );
      });

      const persistedRecord = savedRows[0] ? normalizeAdvertRow(savedRows[0]) : nextRecord;
      setFsAdverts((prev) => {
        const next = prev.some((a) => a.id === persistedRecord.id)
          ? prev.map((a) => (a.id === persistedRecord.id ? persistedRecord : a))
          : [persistedRecord, ...prev];
        return next;
      });
      return persistedRecord.id;
    },
    [isAdmin, fsAdverts, advertMonthlyPrice, activeActorId]
  );

  const confirmAdvertPayment = useCallback(
    async (advertId: string): Promise<number> => {
      if (!isAdmin) throw new Error('Admin access required.');
      const target = fsAdverts.find((a) => a.id === advertId);
      const todayYmd = getLocalYmdDate();
      const monthlyPrice = target?.monthlyPrice ?? advertMonthlyPrice;
      const daysSpan =
        target?.startDate && target?.endDate
          ? diffYmdDays(target.startDate, target.endDate)
          : ADVERT_DEFAULT_DURATION_DAYS;
      const months = Math.max(1, target?.planMonths ?? Math.round(daysSpan / ADVERT_DEFAULT_DURATION_DAYS));
      const dueAmount = monthlyPrice * months;
      const nextAmountPaid = Math.max(dueAmount, target?.amountPaid ?? 0);
      const needsFreshDates = !target?.endDate || target.endDate < todayYmd;
      const nextStartDate = needsFreshDates ? todayYmd : target.startDate;
      const nextEndDate = needsFreshDates
        ? addDaysToYmd(todayYmd, months * ADVERT_DEFAULT_DURATION_DAYS)
        : target.endDate;
      const nowMs = Date.now();
      const reviewer =
        activeAdminAccount?.displayName ||
        activeAdminAccount?.email ||
        currentVendor?.brandName ||
        user?.email ||
        'Admin';

      try {
        await updateResilient('adverts', advertId, {
          status: 'approved',
          amount: nextAmountPaid,
          monthlyPrice,
          monthly_price: monthlyPrice,
          amountPaid: nextAmountPaid,
          amount_paid: nextAmountPaid,
          startDate: nextStartDate,
          start_date: nextStartDate,
          endDate: nextEndDate,
          end_date: nextEndDate,
          reviewedBy: reviewer,
          reviewedAtMs: nowMs,
          rejectionReason: '',
          rejection_reason: '',
          updatedAtMs: nowMs,
        });
      } catch (err) {
        throw new Error(
          err instanceof Error ? err.message : 'Unable to sync advert approval to database.'
        );
      }

      setFsAdverts((prev) =>
        prev.map((a) =>
          a.id === advertId
            ? {
                ...a,
                status: 'approved' as const,
                monthlyPrice,
                amountPaid: nextAmountPaid,
                startDate: nextStartDate,
                endDate: nextEndDate,
                reviewedBy: reviewer,
                reviewedAtMs: nowMs,
                rejectionReason: undefined,
                updatedAtMs: nowMs,
              }
            : a
        )
      );
      return nextAmountPaid;
    },
    [isAdmin, fsAdverts, advertMonthlyPrice, activeAdminAccount, currentVendor, user]
  );

  const rejectAdvert = useCallback(
    async (advertId: string, reason?: string): Promise<void> => {
      if (!isAdmin) throw new Error('Admin access required.');
      const nowMs = Date.now();
      const reviewer =
        activeAdminAccount?.displayName ||
        activeAdminAccount?.email ||
        currentVendor?.brandName ||
        user?.email ||
        'Admin';
      const cleanReason =
        (reason || '').trim().slice(0, 300) || 'Rejected by Admin after review';

      try {
        await updateResilient('adverts', advertId, {
          status: 'rejected',
          rejectionReason: cleanReason,
          rejection_reason: cleanReason,
          reviewedBy: reviewer,
          reviewedAtMs: nowMs,
          updatedAtMs: nowMs,
        });
      } catch (err) {
        throw new Error(
          err instanceof Error ? err.message : 'Unable to sync advert rejection to database.'
        );
      }

      setFsAdverts((prev) =>
        prev.map((a) =>
          a.id === advertId
            ? {
                ...a,
                status: 'rejected' as const,
                rejectionReason: cleanReason,
                reviewedBy: reviewer,
                reviewedAtMs: nowMs,
                updatedAtMs: nowMs,
              }
            : a
        )
      );
    },
    [isAdmin, activeAdminAccount, currentVendor, user]
  );

  const renewAdvertOneMonth = useCallback(
    async (advertId: string): Promise<number> => {
      if (!isAdmin) throw new Error('Admin access required.');
      const target = fsAdverts.find((a) => a.id === advertId);
      if (!target) throw new Error('Advert was not found.');
      const todayYmd = getLocalYmdDate();
      const isExpired = !target.endDate || todayYmd > target.endDate;
      const nextStartDate = isExpired ? todayYmd : target.startDate;
      const nextEndDate = isExpired
        ? addDaysToYmd(todayYmd, ADVERT_DEFAULT_DURATION_DAYS)
        : addDaysToYmd(target.endDate, ADVERT_DEFAULT_DURATION_DAYS);
      const currentRate = advertMonthlyPrice;
      const nextAmountPaid = (target.amountPaid ?? 0) + currentRate;
      const nowMs = Date.now();

      try {
        await updateResilient('adverts', advertId, {
          status: 'approved',
          amount: nextAmountPaid,
          startDate: nextStartDate,
          start_date: nextStartDate,
          endDate: nextEndDate,
          end_date: nextEndDate,
          monthlyPrice: currentRate,
          monthly_price: currentRate,
          amountPaid: nextAmountPaid,
          amount_paid: nextAmountPaid,
          rejectionReason: '',
          rejection_reason: '',
          updatedAtMs: nowMs,
        });
      } catch (err) {
        throw new Error(
          err instanceof Error ? err.message : 'Unable to renew advert in database.'
        );
      }

      setFsAdverts((prev) =>
        prev.map((a) =>
          a.id === advertId
            ? {
                ...a,
                status: 'approved' as const,
                startDate: nextStartDate,
                endDate: nextEndDate,
                monthlyPrice: currentRate,
                amountPaid: nextAmountPaid,
                rejectionReason: undefined,
                updatedAtMs: nowMs,
              }
            : a
        )
      );
      return currentRate;
    },
    [isAdmin, fsAdverts, advertMonthlyPrice]
  );

  const toggleAdvertStatus = useCallback(
    async (advertId: string, status: AdvertStatus) => {
      if (!isAdmin) throw new Error('Admin access required.');
      const nowMs = Date.now();
      const shouldClearRejection = status === 'approved' || status === 'active';

      try {
        await updateResilient('adverts', advertId, {
          status,
          ...(shouldClearRejection ? { rejectionReason: '', rejection_reason: '' } : {}),
          updatedAtMs: nowMs,
        });
      } catch (err) {
        throw new Error(
          err instanceof Error ? err.message : 'Unable to update advert status in database.'
        );
      }
      setFsAdverts((prev) =>
        prev.map((a) =>
          a.id === advertId
            ? {
                ...a,
                status,
                ...(shouldClearRejection ? { rejectionReason: undefined } : {}),
                updatedAtMs: nowMs,
              }
            : a
        )
      );
    },
    [isAdmin]
  );

  const deleteAdvert = useCallback(
    async (advertId: string) => {
      if (!isAdmin && !isAppOwner) throw new Error('Admin access required.');
      try {
        await deleteRowConfirmed('adverts', advertId);
      } catch (err) {
        throw new Error(
          err instanceof Error ? err.message : 'Unable to delete advert from database.'
        );
      }
      setFsAdverts((prev) => prev.filter((a) => a.id !== advertId));
    },
    [isAdmin, isAppOwner]
  );

  const deleteAdvertsBulk = useCallback(
    async (advertIds: string[]): Promise<{ deletedCount: number }> => {
      if (!isAdmin && !isAppOwner) throw new Error('Admin access required.');
      const uniqueIds = Array.from(new Set(advertIds.map((id) => (id || '').trim()).filter(Boolean)));
      if (uniqueIds.length === 0) return { deletedCount: 0 };
      for (const id of uniqueIds) {
        await deleteRowConfirmed('adverts', id);
      }
      const deletedSet = new Set(uniqueIds);
      setFsAdverts((prev) => prev.filter((a) => !deletedSet.has(a.id)));
      return { deletedCount: uniqueIds.length };
    },
    [isAdmin, isAppOwner]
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

  const value = useMemo<MarketContextValue>(
    () => ({
      user,
      currentVendor,
      currentBuyer,
      activeAdminAccount,
      adminEmailInfo,
      adminResetNotice,
      setAdminResetNotice,
      activeActorId,
      vendors,
      authReady,
      isOnline,
      lastSyncedAtMs,
      isAppOwner,
      isAdmin,
      adminViewMode,
      setAdminViewMode,
      logoutAdmin,
      adminPhoneClaimed,
      authModalOpen,
      setAuthModalOpen,
      authModalTab,
      setAuthModalTab,
      openBuyerSignIn,
      openVendorLogin,
      signInBuyer,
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
      resendAdminInviteCode,
      createAdminByPhone,
      revokeAdminInvite,
      deleteAdminInvite,
      removeAdmin,
      permanentlyRemoveAdmin,
      removedAdmins,
      acceptAdminInvite,
      acceptAdminInviteByEmailCode,
      getAdminInviteByToken,
      adminResetVendorPin,
      adminBulkResetVendorPins,
      resetPinWithNameCode,
      adminCreateVendorAccount,
      adminUpdateVendorDetails,
      adminSetVendorStatus,
      adminSetVendorPlan,
      adminDeleteVendor,
      signOutUser,
      saveVendorStall,
      approvePendingMarket,
      updateAdminMarket,
      refreshMarketsFromSupabase,
      refreshLiveData,
      rejectPendingMarket,
      vendorPlan,
      vendorPlans,
      selectVendorPlan,
      paymentSettings,
      refreshPaymentSettings,
      updatePaymentSettings,
      trendingHero,
      updateTrendingHero,
      marketDayPictures,
      updateMarketDayPicture,
      bulkClearMarketDayPictures,
      analyticsEvents,
      recordAnalyticsEvent,
      appInstalls,
      downloadClicks,
      appInstallStats,
      recordAppInstall,
      recordDownloadClick,
      refreshAppInstalls,
      planPricingOverrides: null,
      vendorPlanDefinitions,
      vendorPlansVersion,
      planSyncWarning,
      refreshVendorPlans,
      saveVendorPlanDefinition,
      toggleVendorPlanActive,
      deleteVendorPlanDefinition,
      productModerationSettings,
      saveProductModerationSettings,
      getStallDailyUploadCount,
      planPayments,
      transactions,
      financialSyncError,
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
      bulkDeleteProductsToTrash,
      updateProductPhoto,
      adminUpdateProductPhoto,
      approveCategory,
      renameCategory,
      mergeCategories,
      rejectSuggestedCategoriesBulk,
      setStallApproval,
      setStallPictureHidden,
      setStallItemHidden,
      adminSetStallSuspended,
      adminDeleteStall,
      trashedStalls,
      trashedVendors,
      trashedProducts,
      orphanedProducts,
      restoreStallFromTrash,
      restoreVendorFromTrash,
      restoreProductFromTrash,
      permanentlyDeleteStall,
      permanentlyDeleteVendor,
      permanentlyDeleteProduct,
      bulkRestoreFromTrash,
      bulkPermanentlyDeleteFromTrash,
      emptyTrash,
      recreateStallFromOrphanedProducts,
      relinkAllOrphanedProducts,
      relinkProductsToStall,
      vendorRequests,
      submitVendorOnboardingRequest,
      approveVendorOnboardingRequest,
      rejectVendorOnboardingRequest,
      deleteVendorOnboardingRequests,
      adminArchivedRegistry,
      setRecordsArchived,
      orders,
      createOrder,
      uploadDirectPayReceipt,
      markOrderPaidAfterVerification,
      adminConfirmSafePayPayment,
      attachOrderVerificationCode,
      recordWhatsAppInquiryOrder,
      vendorRespondToOrder,
      vendorMarkOrderDelivered,
      vendorConfirmDirectPayment,
      vendorReportFakePayment,
      buyerConfirmDelivery,
      buyerReportOrderIssue,
      adminResolveOrderDispute,
      myVendorPayoutBank,
      saveVendorPayoutBank,
      vendorKycRecords,
      submitVendorKyc,
      adminReviewVendorKyc,
      bankPartnerInquiries,
      submitBankPartnerInquiry,
      vendorLoanApplications,
      submitVendorLoanApplication,
      blacklistedAccounts,
      reportVendorBankAccount,
      unblacklistBankAccount,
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
      rejectAdvert,
      renewAdvertOneMonth,
      toggleAdvertStatus,
      deleteAdvert,
      deleteAdvertsBulk,
      notifications,
      visibleNotifications,
      unreadNotificationCount,
      isNotificationRead,
      resolveNotificationLink,
      refreshNotificationsLive,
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
      deleteNotificationsBulk,
      getNotificationPhotos,
      sendAdminNotificationBroadcast,
    }),
    [
      user,
      currentVendor,
      currentBuyer,
      activeAdminAccount,
      adminEmailInfo,
      adminResetNotice,
      activeActorId,
      vendors,
      authReady,
      isOnline,
      lastSyncedAtMs,
      isAppOwner,
      isAdmin,
      adminViewMode,
      logoutAdmin,
      adminPhoneClaimed,
      authModalOpen,
      authModalTab,
      openBuyerSignIn,
      openVendorLogin,
      signInBuyer,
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
      requestBrowserNotifications,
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
      resendAdminInviteCode,
      createAdminByPhone,
      revokeAdminInvite,
      deleteAdminInvite,
      removeAdmin,
      permanentlyRemoveAdmin,
      removedAdmins,
      acceptAdminInvite,
      acceptAdminInviteByEmailCode,
      getAdminInviteByToken,
      adminResetVendorPin,
      adminBulkResetVendorPins,
      resetPinWithNameCode,
      adminCreateVendorAccount,
      adminUpdateVendorDetails,
      adminSetVendorStatus,
      adminSetVendorPlan,
      adminDeleteVendor,
      signOutUser,
      saveVendorStall,
      approvePendingMarket,
      updateAdminMarket,
      refreshMarketsFromSupabase,
      refreshLiveData,
      rejectPendingMarket,
      vendorPlan,
      vendorPlans,
      selectVendorPlan,
      paymentSettings,
      refreshPaymentSettings,
      updatePaymentSettings,
      trendingHero,
      updateTrendingHero,
      marketDayPictures,
      updateMarketDayPicture,
      bulkClearMarketDayPictures,
      analyticsEvents,
      recordAnalyticsEvent,
      appInstalls,
      downloadClicks,
      appInstallStats,
      recordAppInstall,
      recordDownloadClick,
      refreshAppInstalls,
      vendorPlanDefinitions,
      vendorPlansVersion,
      planSyncWarning,
      refreshVendorPlans,
      saveVendorPlanDefinition,
      toggleVendorPlanActive,
      deleteVendorPlanDefinition,
      productModerationSettings,
      saveProductModerationSettings,
      getStallDailyUploadCount,
      planPayments,
      transactions,
      financialSyncError,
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
      bulkDeleteProductsToTrash,
      updateProductPhoto,
      adminUpdateProductPhoto,
      approveCategory,
      renameCategory,
      mergeCategories,
      rejectSuggestedCategoriesBulk,
      setStallApproval,
      setStallPictureHidden,
      setStallItemHidden,
      adminSetStallSuspended,
      adminDeleteStall,
      trashedStalls,
      trashedVendors,
      trashedProducts,
      orphanedProducts,
      restoreStallFromTrash,
      restoreVendorFromTrash,
      restoreProductFromTrash,
      permanentlyDeleteStall,
      permanentlyDeleteVendor,
      permanentlyDeleteProduct,
      bulkRestoreFromTrash,
      bulkPermanentlyDeleteFromTrash,
      emptyTrash,
      recreateStallFromOrphanedProducts,
      relinkAllOrphanedProducts,
      relinkProductsToStall,
      vendorRequests,
      submitVendorOnboardingRequest,
      approveVendorOnboardingRequest,
      rejectVendorOnboardingRequest,
      deleteVendorOnboardingRequests,
      adminArchivedRegistry,
      setRecordsArchived,
      orders,
      createOrder,
      uploadDirectPayReceipt,
      markOrderPaidAfterVerification,
      adminConfirmSafePayPayment,
      attachOrderVerificationCode,
      recordWhatsAppInquiryOrder,
      vendorRespondToOrder,
      vendorMarkOrderDelivered,
      vendorConfirmDirectPayment,
      vendorReportFakePayment,
      buyerConfirmDelivery,
      buyerReportOrderIssue,
      adminResolveOrderDispute,
      myVendorPayoutBank,
      saveVendorPayoutBank,
      vendorKycRecords,
      submitVendorKyc,
      adminReviewVendorKyc,
      bankPartnerInquiries,
      submitBankPartnerInquiry,
      vendorLoanApplications,
      submitVendorLoanApplication,
      blacklistedAccounts,
      reportVendorBankAccount,
      unblacklistBankAccount,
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
      rejectAdvert,
      renewAdvertOneMonth,
      toggleAdvertStatus,
      deleteAdvert,
      deleteAdvertsBulk,
      notifications,
      visibleNotifications,
      unreadNotificationCount,
      isNotificationRead,
      resolveNotificationLink,
      refreshNotificationsLive,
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
      deleteNotificationsBulk,
      getNotificationPhotos,
      sendAdminNotificationBroadcast,
    ]
  );

  return <MarketContext.Provider value={value}>{children}</MarketContext.Provider>;
};

export function useMarket(): MarketContextValue {
  const ctx = useContext(MarketContext);
  if (!ctx) throw new Error('useMarket must be used inside MarketProvider');
  return ctx;
}
