export type MarketDay = 'Eke' | 'Orie' | 'Afor' | 'Nkwo';

export type SEState = 'Abia' | 'Anambra' | 'Ebonyi' | 'Enugu' | 'Imo';

export type SECity =
  | 'Awka'
  | 'Onitsha'
  | 'Nnewi'
  | 'Enugu'
  | 'Owerri'
  | 'Aba'
  | 'Umuahia'
  | 'Abakaliki';

export type SECityFilter = 'All SE' | SECity;

export type ItemCategory = string;

export interface CategoryRecord {
  id: string;
  name: string;
  normalizedKey: string;
  status: 'official' | 'suggested' | 'merged' | 'rejected';
  mergedInto?: string;
  suggestedBy?: string;
  ownerId: string;
}

export interface Market {
  id: string;
  name: string;
  market_name?: string;
  town: string;
  lga: string;
  state: SEState;
  marketDay: MarketDay;
  market_day?: MarketDay;
  marketDays?: MarketDay[];
  market_days?: MarketDay[];
  isDaily?: boolean;
  is_daily?: boolean;
  address?: string;
  location: string;
  latitude?: number;
  longitude?: number;
  city?: SECity;
  image?: string;
  imageUrl?: string;
  coverImage?: string;
  gallery?: string[];
  status: 'active' | 'pending' | 'archived';
  ownerId?: string;
  updatedBy?: string;
}

export interface MarketItem {
  id: string;
  name: string;
  category: ItemCategory;
  unit: string;
  status: 'active' | 'archived';
  ownerId?: string;
}

export interface PriceEntry {
  id: string;
  itemId: string;
  itemName: string;
  category: ItemCategory;
  unit: string;
  marketId: string;
  marketName: string;
  state: SEState;
  lga: string;
  marketDay: MarketDay;
  price: number;
  previousPrice: number;
  date: string;
  vendorId: string;
  stallId: string;
  status: 'active' | 'archived';
  ownerId?: string;
}

export type StallLocationType = 'in_market' | 'home_shop' | 'online_only';
export type VendorKycStatus = 'unverified' | 'pending' | 'verified' | 'rejected';

export interface Stall {
  id: string;
  slug?: string;
  vendorId?: string;
  vendorName: string;
  stallName: string;
  brandName?: string;
  phone: string;
  marketId: string;
  marketName: string;
  state: SEState;
  lga: string;
  marketDay: MarketDay;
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
  openingHours?: string;
  description: string;
  categories: ItemCategory[];
  approvalStatus?: 'pending' | 'approved' | 'rejected';
  pictureHidden?: boolean;
  townOrMarket?: string;
  town?: string;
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
  status: 'active' | 'pending' | 'suspended' | 'archived';
  isActive?: boolean;
  ownerId: string;
  updatedAtMs?: number;
  kycStatus?: VendorKycStatus;
  kycVerified?: boolean;
  ninLast4?: string;
  ninSubmittedAtMs?: number;
  shopPhotoUrl?: string;
  phoneVerified?: boolean;
  trustScore?: number;
  salesCount?: number;
  rating?: number;
  plan?: string;
  planId?: string;
  planName?: string;
  planStartedAt?: number;
  planExpiresAt?: number;
  rejectionReason?: string;
  isSample?: boolean;
  isOwnerStall?: boolean;
  isDeleted?: boolean;
  deletedAt?: string;
  bankName?: string;
  accountNumber?: string;
  accountName?: string;
}

export type ProductPricingMode = 'single' | 'variants';

export interface ProductPriceVariant {
  label: string;
  price: number;
}

export interface StallItem {
  id: string;
  stallId: string;
  itemId: string;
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
  hiddenByAdmin?: boolean;
  aiRedesigned?: boolean;
  marketId: string;
  marketName: string;
  state: SEState;
  availableDays: MarketDay[];
  status: 'active' | 'archived';
  ownerId: string;
  updatedAtMs?: number;
  createdAtMs?: number;
  approvalStatus?: 'pending' | 'approved' | 'rejected';
  editCountToday?: number;
  editCountDate?: string;
  isDeleted?: boolean;
  deletedAt?: string;
}

export interface ProductModerationSettings {
  requireProductApproval: boolean;
  maxEditsPerDay: number;
  graceDays: number;
  updatedAt?: string;
  version?: number;
}

export const DEFAULT_PRODUCT_MODERATION_SETTINGS: ProductModerationSettings = {
  requireProductApproval: false,
  maxEditsPerDay: 5,
  graceDays: 3,
};

export interface PriceAlert {
  id: string;
  ownerId: string;
  type: 'price_drop' | 'market_day';
  itemId: string;
  itemName: string;
  targetPrice: number;
  marketDay: MarketDay | 'Any';
  notifyHour: number;
  enabled: boolean;
}

export interface UserProfile {
  ownerId: string;
  displayName: string;
  selectedState: SEState | 'All';
  selectedLga: string;
  favorites: string[];
  subscribedMarketDays: MarketDay[];
  notifyHour: number;
}

export interface AdminRoleRecord {
  id: string;
  email: string;
  displayName: string;
  role: 'owner' | 'super_admin';
  status: 'active' | 'revoked';
  addedBy: string;
  ownerId: string;
}

export interface AdminCredentialSession {
  id: string;
  email: string;
  displayName: string;
  role: 'admin';
  status: 'active';
}

export interface AdminEmailInfo {
  currentAdminEmail: string;
  adminEmails: string[];
  hasPasswordAdmin: boolean;
}

export type AdminInviteStatus = 'pending' | 'accepted' | 'expired' | 'revoked';

export interface AdminInvite {
  id: string;
  token: string;
  email: string;
  name: string;
  inviteCode?: string;
  invitedBy: string;
  status: AdminInviteStatus;
  expiresAtMs: number;
  createdAtMs: number;
  acceptedAtMs?: number;
  revokedAtMs?: number;
}

export interface ManagedAdminItem {
  id: string;
  email: string;
  displayName: string;
  role: 'owner' | 'admin';
  status: 'active' | 'pending' | 'expired' | 'revoked';
  dateAdded: string;
  createdAtMs: number;
  isOwner: boolean;
  inviteToken?: string;
  inviteCode?: string;
  expiresAtMs?: number;
  phone?: string;
  accountType?: 'email' | 'phone';
  vendorStatus?: 'active' | 'suspended';
}


export interface VendorAccount {
  id: string;
  fullName?: string;
  displayName?: string;
  brandName: string;
  email?: string;
  needsNameFix?: boolean;
  phone: string;
  whatsapp?: string;
  marketId?: string;
  marketName?: string;
  stallId?: string;
  role: 'vendor' | 'admin';
  status: 'active' | 'suspended';
  ownerId: string;
  pinResetCount?: number;
  currentPlan?: VendorPlanId;
  plan?: 'platinum' | 'gold' | 'silver' | 'free' | string;
  planExpiresAt?: number;
  productLimit?: number;
  kycStatus?: VendorKycStatus;
  kycVerified?: boolean;
  ninLast4?: string;
  ninSubmittedAtMs?: number;
  shopPhotoUrl?: string;
  phoneVerified?: boolean;
  trustScore?: number;
  salesCount?: number;
  rating?: number;
  isBlacklisted?: boolean;
  blacklistReason?: 'Default' | 'Scam' | 'Fraud';
  blacklistedAtMs?: number;
  isDeleted?: boolean;
  deletedAt?: string;
  bankName?: string;
  accountNumber?: string;
  accountName?: string;
}

export type BlacklistReason = 'Default' | 'Scam' | 'Fraud';

export interface BlacklistedBankAccount {
  id: string;
  vendorId: string;
  vendorName: string;
  stallName?: string;
  bankName: string;
  accountNumber: string;
  accountName: string;
  reason: BlacklistReason;
  blacklistedBy: string;
  createdAtMs: number;
}

export interface VendorKycSubmission {
  vendorId: string;
  stallId?: string;
  vendorName: string;
  stallName?: string;
  phone: string;
  ninLast4: string;
  shopPhotoUrl: string;
  phoneVerified: boolean;
  status: VendorKycStatus;
  submittedAtMs: number;
  reviewedAtMs?: number;
  reviewedBy?: string;
  reviewNote?: string;
  archived?: boolean;
  archivedAtMs?: number;
}

export type BankPartnerInterestType = 'Loans' | 'Payments' | 'Escrow';

export interface BankPartnerInquiry {
  id: string;
  bankName: string;
  contactPerson: string;
  email: string;
  interest: BankPartnerInterestType;
  notes?: string;
  status: 'new' | 'contacted';
  createdAtMs: number;
  archived?: boolean;
  archivedAtMs?: number;
}

export interface VendorLoanApplication {
  id: string;
  vendorId: string;
  vendorName: string;
  stallName: string;
  phone: string;
  requestedAmountNaira: number;
  purpose: string;
  repaymentMonths: number;
  monthlySalesNaira: number;
  verifiedVendor: boolean;
  status: 'submitted' | 'under_review' | 'approved' | 'declined';
  createdAtMs: number;
  archived?: boolean;
  archivedAtMs?: number;
}

export interface VendorPayoutBankDetails {
  bankName: string;
  accountName: string;
  accountNumber: string;
  updatedAtMs?: number;
}

export type OrderPaymentType = 'safe_pay' | 'pay_on_delivery' | 'direct';
export type OrderBankPaymentMethod = 'bank_transfer' | 'card' | 'ussd' | 'opay_moniepoint';
export type OrderStatus = 'pending' | 'confirmed' | 'completed' | 'cancelled';
export type OrderPriceStatus = 'pending' | 'confirmed' | 'price_changed';
export type OrderDeliveryStatus = 'preparing' | 'delivered' | 'confirmed_by_buyer' | 'disputed';
export type OrderEscrowStatus = 'not_applicable' | 'held' | 'released' | 'on_hold_dispute';
export type DeliveryCoverageLevel =
  | 'market_only'
  | 'town_only'
  | 'lga_only'
  | 'state_only'
  | 'all_south_east';

export type OrderDeliveryType =
  | 'pickup'
  | 'in_market'
  | 'in_town'
  | 'in_lga'
  | 'in_state'
  | 'other_se_state';

export interface TellerOcrData {
  amount?: number | null;
  dateText?: string;
  dateIso?: string;
  recipientName?: string;
  recipientAccount?: string;
  narration?: string;
  reference?: string;
  duplicateOrderCode?: string;
  ocrEngine?: string;
  analyzedAtMs?: number;
}

export interface Order {
  id: string;
  orderCode: string;
  stallId: string;
  stallName: string;
  vendorName: string;
  vendorPhone: string;
  vendorOwnerId: string;
  vendorState?: string;
  vendorTown?: string;
  stallItemId: string;
  itemId: string;
  itemName: string;
  productImageUrl?: string;
  unit: string;
  variantLabel?: string;
  quantity: number;
  unitPrice: number;
  productPrice: number;
  deliveryType?: OrderDeliveryType;
  deliveryFee?: number;
  safePayFee: number;
  totalAmount: number;
  paymentType: OrderPaymentType;
  paymentMethod?: OrderBankPaymentMethod;
  escrowBankName?: string;
  buyerName: string;
  buyerPhone: string;
  buyerAccountPhone?: string;
  buyerState?: string;
  buyerTown?: string;
  buyerAddress?: string;
  deliveryNote: string;
  buyerOwnerId: string;
  status: OrderStatus;
  priceStatus?: OrderPriceStatus;
  deliveryOption?: string;
  deliveryStatus?: OrderDeliveryStatus;
  escrowStatus?: OrderEscrowStatus;
  deliveredAtMs?: number;
  buyerConfirmedAtMs?: number;
  disputedAtMs?: number;
  disputeReason?: string;
  paidAtMs?: number;
  snapshotTimestamp?: number;
  receiptImageUrl?: string;
  receiptImageHash?: string;
  tellerSuspect?: boolean;
  tellerFlagReasons?: string[];
  tellerOcrData?: TellerOcrData;
  paymentConfirmedByVendor?: boolean;
  paymentConfirmedAtMs?: number;
  directPayStatus?: 'awaiting_transfer' | 'receipt_uploaded' | 'paid' | 'fake_payment_reported';
  fakePaymentReason?: string;
  fakePaymentReportedAtMs?: number;
  verificationCode?: string;
  paymentReference?: string;
  paymentVerifiedBy?: string;
  archived?: boolean;
  archivedAtMs?: number;
}

export type BuiltInVendorPlanId = 'starter' | 'daily' | 'weekly' | 'pro' | 'premium';
export type VendorPlanId = string;

export interface VendorPlanSubscription {
  id: string;
  planId: VendorPlanId;
  planName: string;
  planPrice: string;
  brandName: string;
  status: 'active' | 'pending' | 'cancelled';
  planExpiresAt?: number;
  productLimit?: number;
  ownerId: string;
}

export interface PlanPricingOverrides {
  starterPrice?: number;
  dailyPrice?: number;
  weeklyPrice?: number;
  proPrice?: number;
  premiumPrice?: number;
}

export type CheckoutPaymentMode = 'safe_pay_only' | 'safe_pay_whatsapp' | 'whatsapp_only';

export interface PaymentSettings {
  bankName: string;
  accountName: string;
  accountNumber: string;
  paystackPublicKey: string;
  planLockEnabled?: boolean;
  paymentMode?: CheckoutPaymentMode;
  paymentMessagesEnabled?: boolean;
  showVendorAccountToBuyer?: boolean;
  showDigitalReceipt?: boolean;
  sendReceiptToWhatsApp?: boolean;
  safePayCommissionPercent?: number;
  version?: number;
  updatedAt?: string;
}

export const DEFAULT_PAYMENT_SETTINGS: PaymentSettings = {
  bankName: 'UBA Bank',
  accountName: 'Stanley Onuegbu',
  accountNumber: '2087484005',
  paystackPublicKey: '',
  planLockEnabled: false,
  paymentMode: 'whatsapp_only',
  paymentMessagesEnabled: true,
  showVendorAccountToBuyer: true,
  showDigitalReceipt: true,
  sendReceiptToWhatsApp: true,
  safePayCommissionPercent: 5,
  version: 0,
  updatedAt: '',
};

export interface TrendingHeroConfig {
  title: string;
  description: string;
  imageUrl: string;
}

export const DEFAULT_TRENDING_HERO_CONFIG: TrendingHeroConfig = {
  title: '',
  description: '',
  imageUrl: '',
};

export type MarketDayPicturesConfig = Record<MarketDay, string>;

export const DEFAULT_MARKET_DAY_PICTURES_CONFIG: MarketDayPicturesConfig = {
  Eke: '',
  Orie: '',
  Afor: '',
  Nkwo: '',
};

export type PlanPaymentMethod = 'bank_transfer' | 'paystack';
export type PlanPaymentStatus = 'pending' | 'approved' | 'rejected';

export interface PlanPayment {
  id: string;
  vendorId: string;
  vendorName: string;
  planId: VendorPlanId;
  planName: string;
  amount: number;
  method: PlanPaymentMethod;
  senderName: string;
  reference: string;
  proofImage: string;
  status: PlanPaymentStatus;
  durationHours: number;
  productLimit: number;
  reviewedBy?: string;
  ownerId: string;
  createdAt?: unknown;
  archived?: boolean;
  archivedAtMs?: number;
}

export type AdminArchiveScope =
  | 'payments'
  | 'safepay'
  | 'kyc'
  | 'security';

export type AdminArchivedRegistry = Record<AdminArchiveScope, Record<string, string | number>>;

export type TransactionPaymentStatus =
  | 'pending'
  | 'held_escrow'
  | 'paid'
  | 'failed'
  | 'cancelled'
  | 'refunded';

export type TransactionPayoutStatus =
  | 'pending'
  | 'on_hold'
  | 'released'
  | 'not_applicable'
  | 'cancelled';

export type TransactionRefundStatus = 'none' | 'requested' | 'refunded' | 'cancelled';

export interface TransactionLedgerRecord {
  id: string;
  orderId: string;
  paystackReference: string;
  customer: string;
  vendorId: string;
  grossAmount: number;
  deliveryFee: number;
  commission3Percent: number;
  netVendorEarning: number;
  paymentStatus: TransactionPaymentStatus;
  payoutStatus: TransactionPayoutStatus;
  refundStatus: TransactionRefundStatus;
  createdAt: string;
  updatedAtMs?: number;
  archived?: boolean;
  archivedAtMs?: number;
}

export interface CartItem {
  stallItemId: string;
  stallId: string;
  stallName: string;
  vendorName: string;
  vendorPhone: string;
  itemId: string;
  itemName: string;
  unit: string;
  price: number;
  priceVaries?: boolean;
  pricingMode?: ProductPricingMode;
  minPrice?: number;
  maxPrice?: number;
  priceRangeNote?: string;
  variantLabel?: string;
  photo: string;
  quantity: number;
}

export type AdvertPosition = 'hero_background' | 'featured_carousel' | 'sponsored_grid';
export type AdvertStatus = 'pending' | 'approved' | 'active' | 'paused' | 'rejected';
export type AdvertComputedStatus = 'Pending' | 'Active' | 'Paused' | 'Expired' | 'Rejected';

export const DEFAULT_ADVERT_MONTHLY_PRICE = 5000;
export const ADVERT_DEFAULT_DURATION_DAYS = 30;
export const ADVERT_PAYMENT_DETAILS = {
  bankName: 'UBA',
  accountNumber: '2087484005',
  accountName: 'Ego Ole',
} as const;

export interface AdvertPlanOption {
  months: number;
  days: number;
  title: string;
  durationLabel: string;
  price: number;
  subtitle: string;
  badge?: string;
  accent: 'gold' | 'green';
}

export const EGO_OLE_ADVERT_PLANS: readonly AdvertPlanOption[] = [
  {
    months: 1,
    days: 30,
    title: '1 Month Plan',
    durationLabel: '1 Month (30 days)',
    price: 5000,
    subtitle: 'Standard Hero Digital Display (30 Days)',
    accent: 'gold',
  },
  {
    months: 2,
    days: 60,
    title: '2 Months Plan',
    durationLabel: '2 Months (60 days)',
    price: 10000,
    subtitle: 'Priority Rotating Hero Digital Display (60 Days)',
    badge: 'Best Value',
    accent: 'green',
  },
  {
    months: 3,
    days: 90,
    title: '3 Months Plan',
    durationLabel: '3 Months (90 days)',
    price: 15000,
    subtitle: 'Featured Partner Hero Digital Display (90 Days)',
    accent: 'gold',
  },
  {
    months: 6,
    days: 180,
    title: '6 Months Plan',
    durationLabel: '6 Months (180 days)',
    price: 30000,
    subtitle: 'Half-Year Featured Hero Partner Display (180 Days)',
    badge: 'Popular',
    accent: 'green',
  },
  {
    months: 12,
    days: 360,
    title: '12 Months Plan',
    durationLabel: '12 Months (360 days)',
    price: 60000,
    subtitle: 'Full-Year Flagship Hero Digital Display (360 Days)',
    badge: 'Annual VIP',
    accent: 'gold',
  },
] as const;

export interface Advert {
  id: string;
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
  linkOrWhatsapp: string;
  position: AdvertPosition;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  status: AdvertStatus;
  monthlyPrice?: number;
  amountPaid?: number;
  ownerId: string;
  submittedAtMs?: number;
  updatedAtMs?: number;
  reviewedBy?: string;
  reviewedAtMs?: number;
  rejectionReason?: string;
}

export type VendorRequestStatus = 'pending' | 'approved' | 'rejected';

export interface VendorOnboardingRequest {
  id: string;
  name: string;
  phone: string;
  marketOrStall: string;
  whatTheySell: string;
  status: VendorRequestStatus;
  vendorId: string;
  linkedStallId?: string;
  planId?: string;
  planName?: string;
  planAmount?: number;
  paymentStatus?: string;
  state?: string;
  lga?: string;
  town?: string;
  marketName?: string;
  categories?: string[];
  stallImage?: string;
  offersDelivery?: boolean;
  deliveryAreas?: string;
  estimatedDeliveryTime?: string;
  deliveryNote?: string;
  bankName?: string;
  accountNumber?: string;
  accountName?: string;
  rejectionReason?: string;
  reviewedBy?: string;
  ownerId: string;
  createdAt?: unknown;
}

export const VENDOR_WHATSAPP_NUMBER_DISPLAY = '0911 658 6105';
export const VENDOR_WHATSAPP_ONBOARDING_URL =
  'https://wa.me/2349116586105?text=Hello%20EGO%20OLE%2C%20I%20want%20to%20become%20a%20vendor';

export type AnalyticsEventType =
  | 'visit'
  | 'price_click'
  | 'stall_view'
  | 'whatsapp_click'
  | 'market_day_view'
  | 'app_install'
  | 'download_click';

export interface AnalyticsEvent {
  id: string;
  type: AnalyticsEventType;
  title: string;
  targetName?: string;
  marketName?: string;
  marketDay?: MarketDay;
  price?: number;
  ownerName?: string;
  status?: string;
  userId?: string;
  device?: string;
  createdAt?: string;
  timestamp: number; // ms
}

export interface AppInstallRecord {
  id: string;
  timestamp: number; // ms
  date: string; // YYYY-MM-DD (WAT)
  time: string; // HH:mm:ss (WAT)
  device: string; // e.g. "Android (Chrome)", "iPhone (Safari)"
  platform: 'Android' | 'iOS' | 'Windows' | 'Mac' | 'Desktop' | 'Mobile' | 'Other';
  location: string; // e.g. "Awka, Anambra", "Enugu, Nigeria"
  source: 'pwa_prompt' | 'install_button' | 'appinstalled' | 'ios_guide' | 'manual';
  type?: 'app_install' | 'download_click';
  userId?: string;
  ip?: string;
  userAgent?: string;
}

export interface AppInstallStats {
  today: number;
  yesterday: number;
  thisWeek: number;
  thisMonth: number;
  allTime: number;
  dailyBreakdown: Array<{ date: string; label: string; count: number }>;
}

export type AppNotificationType =
  | 'price_drop'
  | 'price_change'
  | 'new_item'
  | 'out_of_stock'
  | 'back_in_stock'
  | 'location_change'
  | 'market_day_change'
  | 'market_reminder'
  | 'new_vendor'
  | 'vendor_application'
  | 'stall_approved'
  | 'stall_rejected'
  | 'plan_payment_submitted'
  | 'plan_payment_approved'
  | 'plan_payment_rejected'
  | 'plan_expiring'
  | 'order_placed'
  | 'receipt_uploaded'
  | 'order_confirmed'
  | 'safepay_awaiting_confirmation'
  | 'safepay_paid_escrow'
  | 'order_out_for_delivery'
  | 'order_delivered'
  | 'delivery_confirmed'
  | 'payout_requested'
  | 'money_released'
  | 'escrow_refunded'
  | 'dispute_reported'
  | 'fake_payment_reported'
  | 'admin_broadcast';

export type NotificationTargetAudience =
  | 'all'
  | 'market'
  | 'vendor_followers'
  | 'product_watchers';

export type NotificationTargetRole = 'admin' | 'owner' | 'vendor' | 'buyer' | 'all';

export interface AppNotification {
  id: string;
  type: AppNotificationType;
  title: string;
  message: string;
  whatsappMessage: string;
  vendorId: string;
  vendorName: string;
  vendorPhoto: string;
  vendorPhone: string;
  stallId: string;
  stallSlug: string;
  stallLocation: string;
  marketId: string;
  marketName: string;
  marketDay: MarketDay | 'All';
  stallItemId: string;
  productName: string;
  productPhoto: string;
  oldPrice: number;
  newPrice: number;
  targetAudience: NotificationTargetAudience;
  targetRole?: NotificationTargetRole;
  targetUserId?: string;
  targetPhone?: string;
  relatedId?: string;
  linkUrl?: string;
  isRead?: boolean;
  readByUserIds?: string[];
  createdBy?: string;
  sendApp: boolean;
  sendWhatsapp: boolean;
  appSentCount: number;
  whatsappSentCount: number;
  groupedUpdateCount: number;
  dedupeKey: string;
  createdAtMs: number;
  ownerId: string;
}

export interface AdminNotificationSettings {
  whatsappPriceDrops: boolean;
  whatsappNewItems: boolean;
  whatsappStockUpdates: boolean;
  whatsappLocationChanges: boolean;
  whatsappMarketReminders: boolean;
  whatsappBroadcasts: boolean;
}

export const DEFAULT_ADMIN_NOTIFICATION_SETTINGS: AdminNotificationSettings = {
  whatsappPriceDrops: true,
  whatsappNewItems: true,
  whatsappStockUpdates: true,
  whatsappLocationChanges: true,
  whatsappMarketReminders: true,
  whatsappBroadcasts: true,
};

export interface NotificationChannelPrefs {
  priceDrops: boolean;
  newItems: boolean;
  stockUpdates: boolean;
  locationChanges: boolean;
  marketDayReminders: boolean;
}

export type PushProviderMode = 'auto' | 'webpush' | 'onesignal' | 'fcm';

export interface PushSettingsConfig {
  pushEnabled: boolean;
  pushProvider: PushProviderMode;
  onesignalAppId: string;
  fcmVapidKey: string;
  updatedBy?: string;
}

export const DEFAULT_PUSH_SETTINGS_CONFIG: PushSettingsConfig = {
  pushEnabled: true,
  pushProvider: 'auto',
  onesignalAppId: '999470f4-2962-496c-b7d6-7bf3ccd5b6fc',
  fcmVapidKey: '',
};

export interface UserNotificationPreferences {
  displayName: string;
  whatsappNumber: string;
  whatsappOptIn: boolean;
  pushOptIn: boolean;
  pushToken: string;
  pushProvider: 'webpush' | 'fcm' | 'onesignal';
  whatsappFrequency: 'smart_limit' | 'all'; // smart_limit = max 3/day + 1hr vendor grouping
  scope: 'followed_only' | 'all_markets';
  app: NotificationChannelPrefs;
  whatsapp: NotificationChannelPrefs;
  marketRemindersByMarketId: Record<string, boolean>;
  followedVendorIds: string[];
  notifyVendorIds: string[];
  savedProductIds: string[];
  viewedProductIds: string[];
  notifyMarketIds: string[];
  readNotificationIds: string[];
  clearedNotificationIds: string[];
  waDailyDate: string; // YYYY-MM-DD
  waDailyCount: number;
  lastVendorWaAt: Record<string, number>; // vendorId -> ms timestamp
}

export const DEFAULT_USER_NOTIFICATION_PREFERENCES: UserNotificationPreferences = {
  displayName: 'Market Shopper',
  whatsappNumber: '',
  whatsappOptIn: false,
  pushOptIn: false,
  pushToken: '',
  pushProvider: 'webpush',
  whatsappFrequency: 'smart_limit',
  scope: 'all_markets',
  app: {
    priceDrops: true,
    newItems: true,
    stockUpdates: true,
    locationChanges: true,
    marketDayReminders: true,
  },
  whatsapp: {
    priceDrops: true,
    newItems: true,
    stockUpdates: true,
    locationChanges: true,
    marketDayReminders: true,
  },
  marketRemindersByMarketId: {},
  followedVendorIds: [],
  notifyVendorIds: [],
  savedProductIds: [],
  viewedProductIds: [],
  notifyMarketIds: [],
  readNotificationIds: [],
  clearedNotificationIds: [],
  waDailyDate: '',
  waDailyCount: 0,
  lastVendorWaAt: {},
};
