import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  BadgeCheck,
  Banknote,
  Bell,
  Calendar,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  CreditCard,
  ExternalLink,
  Eye,
  EyeOff,
  FileCheck2,
  GitMerge,
  KeyRound,
  Landmark,
  Lock,
  LogIn,
  LogOut,
  Mail,
  MapPin,
  Megaphone,
  MessageCircle,
  Package,
  PauseCircle,
  Pencil,
  Phone,
  PhoneCall,
  PlayCircle,
  RefreshCw,
  Search,
  Settings,
  Shield,
  ShieldCheck,
  Sparkles,
  Store,
  Tag,
  Trash2,
  Upload,
  UserPlus,
  TrendingUp,
  BarChart3,
  Activity,
  Download,
  Smartphone,
  Users,
  XCircle,
  Plus,
  Crown,
} from 'lucide-react';
import { useMarket } from '../context/MarketContext';
import {
  getMarketsForStateAndLga,
  getTownsForStateAndLga,
  SE_STATES,
  SE_STATES_IN_ORDER,
  STATE_LGAS,
} from '../data/igboMarkets';
import { MARKET_DAYS } from '../lib/igboCalendar';
import { cleanAccountDigits, isOwnerSafePayAccount, NIGERIAN_BANKS } from '../lib/bankUtils';
import {
  compressImageForStorageUpload,
  formatUploadErrorMessage,
  processStallImageFile,
} from '../lib/imageUpload';
import { uploadProductImageToStorage, uploadStallImageToStorage } from '../lib/supabase';
import {
  formatProductPriceDisplay,
  getEffectivePriceBounds,
  MISSING_PRICE_ERROR_MSG,
} from '../lib/pricingUtils';
import {
  buildBuyerDisputeMessage,
  formatSnapshotTimestamp,
} from '../lib/orderSnapshot';
import { formatReceiptDateTime, getUnifiedOrderPaymentState } from '../lib/receipt';
import { OrderReceiptModal } from '../components/OrderReceiptModal';
import { VerifyReceiptBox } from '../components/VerifyReceiptBox';
import {
  DEFAULT_MARKET_DAY_PICTURES,
  getDefaultCategoryImage,
  getTrendingItemImage,
  resolveProductImage,
  TRENDING_IMAGE_PRESETS,
} from '../lib/trendingMedia';
import {
  ADMIN_SUPPORT_PHONE_DISPLAY,
  ADMIN_SUPPORT_TEL,
  cleanDigits,
  isValidAdminEmail,
  isValidAdminPassword,
  isValidNigerianPhone,
  isValidPhoneAdminSecret,
  isValidPin,
  isValidTenPlusPhone,
  maskNigerianPhone,
  normalizePhone,
  normalizeVendorPhone,
  PHONE_VALIDATION_ERROR,
} from '../lib/phoneAuth';
import {
  addDaysToYmd,
  diffYmdDays,
  formatAdvertHref,
  formatNaira,
  formatWhatsAppUrl,
  getAdvertComputedStatus,
  getAdvertDaysRemaining,
  getEffectiveStallLocationType,
  getLocalYmdDate,
  getSafeVendorDisplayName,
  getStoreDisplayInfo,
  isEmailLikeString,
  isGlorySmoothiesPhone,
  isInvalidDisplayName,
  makeSafeId,
  SUPER_ADMIN_EMAIL,
} from '../lib/utils';
import { stallOffersDelivery } from '../lib/deliveryUtils';
import {
  buildAdminInviteCopyMessage,
  buildAdminInviteWhatsAppUrl,
  getInviteUrl,
  resolveInviteCode,
} from '../lib/adminInvites';
import {
  computeVendorPlanStatus,
  formatDurationLabelFromHours,
  formatNairaPriceDisplay,
  getBillingTypeDefaults,
  getBillingTypeLabel,
  getDerivedPaymentControls,
  getPaymentModeLabel,
  getPlanFromCatalog,
  inferBillingTypeFromPlan,
  isMeaningfulPlanId,
  resolveBestVendorPlan,
  sanitizePlanId,
  type VendorPlanBillingType,
  type VendorPlanDefinition,
} from '../lib/vendorPlans';
import {
  ADVERT_DEFAULT_DURATION_DAYS,
  DEFAULT_ADVERT_MONTHLY_PRICE,
  EGO_OLE_ADVERT_PLANS,
  VENDOR_WHATSAPP_NUMBER_DISPLAY,
  type AdminCredentialSession,
  type Advert,
  type AdvertPosition,
  type AdvertStatus,
  type CheckoutPaymentMode,
  type Market,
  type MarketDay,
  type PaymentSettings,
  type PlanPayment,
  type ProductPricingMode,
  type SEState,
  type Stall,
  type StallItem,
  type VendorAccount,
  type VendorOnboardingRequest,
  type ManagedAdminItem,
} from '../types/market';
import { BrandLogo } from '../components/BrandLogo';
import { AdminMarketsManager } from '../components/AdminMarketsManager';
import { AdminNotificationsTab } from '../components/AdminNotificationsTab';
import { AdminSecurityPanel } from '../components/AdminSecurityPanel';
import { AdminTrashBin } from '../components/AdminTrashBin';
import { SecurityOtpPrompt } from '../components/SecurityOtpPrompt';
import { VendorOnboardingCard } from '../components/VendorOnboardingCard';
import { validateStrongPassword } from '../lib/security';
import {
  AdminRecentActivitySection,
  AdminTopStallsSection,
} from '../components/AdminAnalyticsTables';
import { AdminPushSettingsCard } from '../components/AdminPushSettingsCard';
import { MarketImage, StallProfileAvatar } from '../components/MarketImage';
import { PhoneNamePinResetForm } from '../components/PhoneNamePinResetForm';
import { StallPictureUploader } from '../components/StallPictureUploader';
import {
  EMPTY_SOUTH_EAST_DELIVERY_VALUE,
  SouthEastDeliveryFields,
  SouthEastDeliveryFormValue,
} from '../components/SouthEastDeliveryFields';
import { VerifiedVendorBadge } from '../components/TrustSignals';
import { getAdminPlatformAnalytics } from '../lib/trustAndWallet';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '../components/ui/dialog';
import { Input } from '../components/ui/input';

type AdminTab =
  | 'stalls'
  | 'products'
  | 'categories'
  | 'markets'
  | 'vendors'
  | 'payments'
  | 'orders_disputes'
  | 'banking_kyc'
  | 'adverts'
  | 'market_days'
  | 'analytics'
  | 'notifications'
  | 'price_plans'
  | 'security'
  | 'trash'
  | 'settings';

export const AdminDashboardPage: React.FC = () => {
  const {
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
    adminPhoneClaimed,
    managedAdmins,
    adminInvites,
    createAdminInvite,
    resendAdminInviteCode,
    createAdminByPhone,
    revokeAdminInvite,
    deleteAdminInvite,
    removeAdmin,
    permanentlyRemoveAdmin,
    trashedStalls,
    trashedVendors,
    trashedProducts,
    orphanedProducts,
    signInWithPhonePin,
    setupFirstAdminPhonePin,
    signInWithAdminEmailPassword,
    createOrResetAdminEmailAccount,
    activateAdminSession,
    acceptAdminInviteByEmailCode,
    signInWithGoogleAdmin,
    adminResetVendorPin,
    adminBulkResetVendorPins,
    adminCreateVendorAccount,
    adminUpdateVendorDetails,
    adminSetVendorStatus,
    adminSetVendorPlan,
    adminDeleteVendor,
    signOutUser,
    markets,
    pendingMarkets,
    approvePendingMarket,
    rejectPendingMarket,
    vendorPlans,
    vendorPlanDefinitions,
    planSyncWarning,
    refreshVendorPlans,
    saveVendorPlanDefinition,
    toggleVendorPlanActive,
    deleteVendorPlanDefinition,
    productModerationSettings,
    saveProductModerationSettings,
    getStallDailyUploadCount,
    paymentSettings,
    refreshPaymentSettings,
    updatePaymentSettings,
    trendingHero,
    updateTrendingHero,
    marketDayPictures,
    updateMarketDayPicture,
    analyticsEvents,
    appInstalls,
    downloadClicks,
    appInstallStats,
    refreshAppInstalls,
    planPayments,
    financialSyncError,
    adminConfirmPlanPayment,
    adminRejectPlanPayment,
    adminApproveAllPendingPayments,
    stalls,
    stallItems,
    suggestedCategories,
    officialCategories,
    allCategories,
    approveCategory,
    renameCategory,
    mergeCategories,
    rejectSuggestedCategoriesBulk,
    setStallApproval,
    setStallPictureHidden,
    adminSetStallSuspended,
    adminDeleteStall,
    setStallItemHidden,
    adminUpdateProductPhoto,
    updateStallPictures,
    saveVendorStall,
    saveStallItem,
    deleteVendorStallItem,
    bulkDeleteProductsToTrash,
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
    vendorRequests,
    approveVendorOnboardingRequest,
    rejectVendorOnboardingRequest,
    deleteVendorOnboardingRequests,
    orders,
    adminResolveOrderDispute,
    adminConfirmSafePayPayment,
    attachOrderVerificationCode,
    subscriberCountStats,
    vendorKycRecords,
    adminReviewVendorKyc,
    bankPartnerInquiries,
    vendorLoanApplications,
    recreateStallFromOrphanedProducts,
    relinkAllOrphanedProducts,
    relinkProductsToStall,
    bulkClearMarketDayPictures,
    adminArchivedRegistry,
    setRecordsArchived,
  } = useMarket();

  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<AdminTab>('stalls');
  const [kycBusyVendorId, setKycBusyVendorId] = useState<string | null>(null);
  const [kycModerationMsg, setKycModerationMsg] = useState<string | null>(null);
  const [kycModerationError, setKycModerationError] = useState<string | null>(null);
  const [receiptOrderId, setReceiptOrderId] = useState<string | null>(null);

  // Admin Login & Recovery State (Email+Password and Phone+4-digit PIN)
  const [loginMethod, setLoginMethod] = useState<'email' | 'phone'>('email');
  const [adminLoginEmail, setAdminLoginEmail] = useState('');
  const [adminLoginPassword, setAdminLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [showCreateNewAdmin, setShowCreateNewAdmin] = useState(false);
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminPassword, setNewAdminPassword] = useState('');
  const [confirmNewAdminPassword, setConfirmNewAdminPassword] = useState('');
  const [showNewAdminPassword, setShowNewAdminPassword] = useState(false);
  const [showConfirmAdminPassword, setShowConfirmAdminPassword] = useState(false);

  const [adminLoginPhone, setAdminLoginPhone] = useState('');
  const [adminLoginPin, setAdminLoginPin] = useState('');
  const [showLoginPhonePassword, setShowLoginPhonePassword] = useState(false);
  const [showFirstTimeSetup, setShowFirstTimeSetup] = useState(false);
  const [setupName, setSetupName] = useState('');
  const [setupPhone, setSetupPhone] = useState('');
  const [setupPin, setSetupPin] = useState('');
  const [setupConfirmPin, setSetupConfirmPin] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [showForgotPin, setShowForgotPin] = useState(false);
  const [loginResetSuccess, setLoginResetSuccess] = useState<string | null>(null);

  // Settings tab Admin Account Recovery State
  const [settingsNewAdminEmail, setSettingsNewAdminEmail] = useState('');
  const [settingsNewAdminPassword, setSettingsNewAdminPassword] = useState('');
  const [showSettingsAdminPassword, setShowSettingsAdminPassword] = useState(false);
  const [adminAcctBusy, setAdminAcctBusy] = useState(false);
  const [adminAcctMsg, setAdminAcctMsg] = useState<string | null>(null);
  const [adminAcctError, setAdminAcctError] = useState<string | null>(null);

  // Manage Admins State
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteBusy, setInviteBusy] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [inviteSuccessData, setInviteSuccessData] = useState<{
    token: string;
    inviteCode: string;
    inviteUrl: string;
    emailSent: boolean;
    name: string;
    email: string;
  } | null>(null);
  const [copiedInviteToken, setCopiedInviteToken] = useState<string | null>(null);
  const [copiedInviteCodeKey, setCopiedInviteCodeKey] = useState<string | null>(null);
  const [revealedInviteCodes, setRevealedInviteCodes] = useState<Record<string, boolean>>({});
  const [resendBusyToken, setResendBusyToken] = useState<string | null>(null);

  // Admin Invite Code Activation on Login Form State
  const [showActivateInviteCode, setShowActivateInviteCode] = useState(false);
  const [activateCodeEmail, setActivateCodeEmail] = useState('');
  const [activateCodeValue, setActivateCodeValue] = useState('');
  const [activateCodeName, setActivateCodeName] = useState('');
  const [activateCodePassword, setActivateCodePassword] = useState('');
  const [activateCodeConfirm, setActivateCodeConfirm] = useState('');

  // Admin Removal State
  const [adminToRemove, setAdminToRemove] = useState<ManagedAdminItem | null>(null);
  const [removeBusy, setRemoveBusy] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const [inviteDeleteBusyToken, setInviteDeleteBusyToken] = useState<string | null>(null);
  const [googleVerifyBusy, setGoogleVerifyBusy] = useState(false);

  // Add Admin by Phone State
  const [showPhoneAdminModal, setShowPhoneAdminModal] = useState(false);
  const [phoneAdminName, setPhoneAdminName] = useState('');
  const [phoneAdminPhone, setPhoneAdminPhone] = useState('');
  const [phoneAdminSecret, setPhoneAdminSecret] = useState('');
  const [showPhoneAdminSecret, setShowPhoneAdminSecret] = useState(false);
  const [phoneAdminRole, setPhoneAdminRole] = useState<'admin'>('admin');
  const [phoneAdminBusy, setPhoneAdminBusy] = useState(false);
  const [phoneAdminError, setPhoneAdminError] = useState<string | null>(null);
  const [phoneAdminSuccess, setPhoneAdminSuccess] = useState<{
    fullName: string;
    phone: string;
  } | null>(null);
  const [phoneAdminActionBusyId, setPhoneAdminActionBusyId] = useState<string | null>(null);

  const hasVerifiedSupabaseGoogle = Boolean(user?.uid && user?.email);

  // Stall viewer & moderation state
  const [queryText, setQueryText] = useState('');
  const [selectedStallId, setSelectedStallId] = useState<string>('');
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [editProductName, setEditProductName] = useState('');
  const [editProductPricingMode, setEditProductPricingMode] = useState<ProductPricingMode>('single');
  const [editProductPrice, setEditProductPrice] = useState('');
  const [editProductUnit, setEditProductUnit] = useState('');
  const [editProductCategory, setEditProductCategory] = useState('');
  const [editProductDescription, setEditProductDescription] = useState('');
  const [editProductInStock, setEditProductInStock] = useState(true);
  const manageProductsSectionRef = useRef<HTMLDivElement | null>(null);
  const [showAddProductForm, setShowAddProductForm] = useState(false);
  const [newProductName, setNewProductName] = useState('');
  const [newProductPrice, setNewProductPrice] = useState('');
  const [newProductCategory, setNewProductCategory] = useState('Foodstuff');
  const [newProductDescription, setNewProductDescription] = useState('');
  const [newProductUnit, setNewProductUnit] = useState('unit');
  const [newProductPhoto, setNewProductPhoto] = useState('');
  const [newProductPhotoUploading, setNewProductPhotoUploading] = useState(false);
  const [newProductPublished, setNewProductPublished] = useState(true);
  const [addProductBusy, setAddProductBusy] = useState(false);
  const addProductLockRef = useRef(false);
  const [pendingScrollToManageProducts, setPendingScrollToManageProducts] = useState(false);
  const [deleteTargetProduct, setDeleteTargetProduct] = useState<StallItem | null>(null);
  const [deleteProductBusy, setDeleteProductBusy] = useState(false);
  const [deleteTargetStall, setDeleteTargetStall] = useState<Stall | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteTargetVendor, setDeleteTargetVendor] = useState<VendorAccount | null>(null);
  const [deleteVendorBusy, setDeleteVendorBusy] = useState(false);
  const [deleteVendorError, setDeleteVendorError] = useState<string | null>(null);
  const [modBusy, setModBusy] = useState(false);
  const [modMsg, setModMsg] = useState<string | null>(null);
  const [modError, setModError] = useState<string | null>(null);
  const [productSearch, setProductSearch] = useState('');
  const [productAiFilter, setProductAiFilter] = useState<'all' | 'ai'>('all');
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);

  // Admin Categories state
  const [renamingKey, setRenamingKey] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [selectedForMerge, setSelectedForMerge] = useState<string[]>([]);
  const [mergeTarget, setMergeTarget] = useState('');
  const [catBusy, setCatBusy] = useState(false);
  const [catMsg, setCatMsg] = useState<string | null>(null);
  const [catError, setCatError] = useState<string | null>(null);

  // Admin Onboarding Applications Cleanup State
  const [selectedOnboardingIds, setSelectedOnboardingIds] = useState<string[]>([]);
  const [showInTrashOnboarding, setShowInTrashOnboarding] = useState(false);
  const [onboardingSearch, setOnboardingSearch] = useState('');

  // Shared Bulk Cleanup Confirmation Dialog State
  const [bulkConfirmState, setBulkConfirmState] = useState<{
    kind: 'onboarding' | 'products' | 'categories' | 'adverts' | 'market_days';
    title: string;
    description: string;
    warningNote?: string;
    confirmLabel: string;
    ids: string[];
  } | null>(null);
  const [bulkConfirmBusy, setBulkConfirmBusy] = useState(false);

  // Vendors & PIN Reset Tab State
  const [vendorSearch, setVendorSearch] = useState('');
  const [selectedVendorIds, setSelectedVendorIds] = useState<string[]>([]);
  const [resettingVendorId, setResettingVendorId] = useState<string | null>(null);
  const [newPinDraft, setNewPinDraft] = useState('');
  const [showCreateVendorForm, setShowCreateVendorForm] = useState(false);
  const [newVendorFullName, setNewVendorFullName] = useState('');
  const [newVendorBrand, setNewVendorBrand] = useState('');
  const [newVendorPhone, setNewVendorPhone] = useState('');
  const [newVendorMarketId, setNewVendorMarketId] = useState('');
  const [newVendorPin, setNewVendorPin] = useState('');
  const [showNewVendorPin, setShowNewVendorPin] = useState(false);
  const [createdVendorSummary, setCreatedVendorSummary] = useState<{
    id: string;
    fullName: string;
    brandName: string;
    phone: string;
    marketId?: string;
    marketName?: string;
    generatedPin?: string;
  } | null>(null);
  const [vendorBusy, setVendorBusy] = useState(false);
  const [vendorMsg, setVendorMsg] = useState<string | null>(null);
  const [vendorError, setVendorError] = useState<string | null>(null);
  const [newVendorPlanId, setNewVendorPlanId] = useState<string>('starter');

  // Admin Create / Edit Stall State (Create always starts completely empty; Edit pre-fills selected stall)
  const [showCreateStallForm, setShowCreateStallForm] = useState(false);
  const [editingStallId, setEditingStallId] = useState<string | null>(null);
  const [selectedVendorPlanId, setSelectedVendorPlanId] = useState<string>('');
  const [originalEditingPlanId, setOriginalEditingPlanId] = useState<string>('');
  const [originalEditingPlanName, setOriginalEditingPlanName] = useState<string>('');
  const [originalEditingPlanStartedAt, setOriginalEditingPlanStartedAt] = useState<number | undefined>(undefined);
  const [originalEditingPlanExpiresAt, setOriginalEditingPlanExpiresAt] = useState<number | undefined>(undefined);
  const [stallFormName, setStallFormName] = useState('');
  const [stallFormVendorName, setStallFormVendorName] = useState('');
  const [stallFormPhone, setStallFormPhone] = useState('');
  const [stallFormState, setStallFormState] = useState<SEState | ''>('');
  const [stallFormLga, setStallFormLga] = useState('');
  const [stallFormTown, setStallFormTown] = useState('');
  const [stallFormCustomTown, setStallFormCustomTown] = useState('');
  const [stallFormMarketId, setStallFormMarketId] = useState('');
  const [stallFormStallNumber, setStallFormStallNumber] = useState('');
  const [stallFormShopType, setStallFormShopType] = useState('');
  const [stallFormOpeningHours, setStallFormOpeningHours] = useState('');
  const [stallFormCustomLocation, setStallFormCustomLocation] = useState('');
  const [stallFormCategory, setStallFormCategory] = useState('');
  const [stallFormDescription, setStallFormDescription] = useState('');
  const [stallFormCoverImage, setStallFormCoverImage] = useState('');
  const [stallFormProfileImage, setStallFormProfileImage] = useState('');
  const [stallFormBankName, setStallFormBankName] = useState('');
  const [stallFormAccountNumber, setStallFormAccountNumber] = useState('');
  const [stallFormAccountName, setStallFormAccountName] = useState('');
  const handledUrlEditStallRef = useRef<string>('');
  const [editStallBankName, setEditStallBankName] = useState('');
  const [editStallAccountNumber, setEditStallAccountNumber] = useState('');
  const [editStallAccountName, setEditStallAccountName] = useState('');
  const [editStallBankBusy, setEditStallBankBusy] = useState(false);
  const [editingVendorId, setEditingVendorId] = useState<string | null>(null);
  const [editVendorFullName, setEditVendorFullName] = useState('');
  const [editVendorBrandName, setEditVendorBrandName] = useState('');
  const [editVendorPhone, setEditVendorPhone] = useState('');
  const [stallFormBusy, setStallFormBusy] = useState(false);
  const [stallFormError, setStallFormError] = useState<string | null>(null);
  const [stallFormDeliveryConfig, setStallFormDeliveryConfig] =
    useState<SouthEastDeliveryFormValue>(EMPTY_SOUTH_EAST_DELIVERY_VALUE);

  // Plan Payments & Payment Settings State
  const [paymentFilter, setPaymentFilter] = useState<
    'all' | 'pending' | 'completed' | 'approved' | 'rejected' | 'archived'
  >('all');
  const [paymentBusy, setPaymentBusy] = useState(false);
  const [paymentArchiveBusyId, setPaymentArchiveBusyId] = useState<string | null>(null);
  const [paymentMsg, setPaymentMsg] = useState<string | null>(null);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [previewProofPayment, setPreviewProofPayment] = useState<PlanPayment | null>(null);

  const [bankNameDraft, setBankNameDraft] = useState(paymentSettings.bankName);
  const [accountNameDraft, setAccountNameDraft] = useState(paymentSettings.accountName);
  const [accountNumberDraft, setAccountNumberDraft] = useState(paymentSettings.accountNumber);
  const [paystackKeyDraft, setPaystackKeyDraft] = useState(paymentSettings.paystackPublicKey || '');
  const [commissionDraft, setCommissionDraft] = useState(
    String(paymentSettings.safePayCommissionPercent ?? 5)
  );
  const [settingsBusy, setSettingsBusy] = useState(false);
  const [settingsMsg, setSettingsMsg] = useState<string | null>(null);
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [paymentControlBusy, setPaymentControlBusy] = useState(false);
  const [savingControlKeys, setSavingControlKeys] = useState<Record<string, boolean>>({});
  const [paymentControlMsg, setPaymentControlMsg] = useState<string | null>(null);
  const [paymentControlError, setPaymentControlError] = useState<string | null>(null);
  const [lastSavedAtIso, setLastSavedAtIso] = useState<string | null>(null);
  const paymentControlSaving =
    paymentControlBusy || Object.values(savingControlKeys).some(Boolean);

  const effectiveLastSavedIso = lastSavedAtIso || paymentSettings.updatedAt || null;
  const formattedLastSaved = useMemo(() => {
    if (!effectiveLastSavedIso) return null;
    const dt = new Date(effectiveLastSavedIso);
    if (Number.isNaN(dt.getTime())) return null;
    const today = new Date();
    const sameDay =
      dt.getFullYear() === today.getFullYear() &&
      dt.getMonth() === today.getMonth() &&
      dt.getDate() === today.getDate();
    return sameDay
      ? dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      : dt.toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  }, [effectiveLastSavedIso]);
  const [orderDisputeFilter, setOrderDisputeFilter] = useState<
    'all' | 'direct_pay' | 'suspect' | 'disputed' | 'held' | 'released' | 'completed' | 'archived'
  >('all');
  const [orderDisputeBusyId, setOrderDisputeBusyId] = useState<string | null>(null);
  const [orderArchiveBusyId, setOrderArchiveBusyId] = useState<string | null>(null);
  const [orderDisputeMsg, setOrderDisputeMsg] = useState<string | null>(null);
  const [orderDisputeError, setOrderDisputeError] = useState<string | null>(null);
  const [kycFilter, setKycFilter] = useState<'all' | 'pending' | 'completed' | 'rejected' | 'archived'>('all');
  const [kycArchiveBusyId, setKycArchiveBusyId] = useState<string | null>(null);
  const [selectedAdvertIds, setSelectedAdvertIds] = useState<string[]>([]);
  const [selectedMarketDays, setSelectedMarketDays] = useState<MarketDay[]>([]);
  const [marketDayBulkMsg, setMarketDayBulkMsg] = useState<string | null>(null);
  const [marketDayBulkErr, setMarketDayBulkErr] = useState<string | null>(null);

  // Admin Manage Price Plans State
  const [editingPlanId, setEditingPlanId] = useState<string | null>(null);
  const [isAddingNewPlan, setIsAddingNewPlan] = useState(false);
  const [planDraftName, setPlanDraftName] = useState('');
  const [planDraftAmount, setPlanDraftAmount] = useState('0');
  const [planDraftBillingType, setPlanDraftBillingType] =
    useState<VendorPlanBillingType>('monthly');
  const [planDraftPeriod, setPlanDraftPeriod] = useState('/month');
  const [planDraftDurationNum, setPlanDraftDurationNum] = useState('7');
  const [planDraftDurationUnit, setPlanDraftDurationUnit] = useState<'days' | 'hours'>('days');
  const [planDraftDurationLabel, setPlanDraftDurationLabel] = useState('');
  const [planDraftAfterExpiry, setPlanDraftAfterExpiry] = useState(
    'Stall temporarily closes until renewed'
  );
  const [planDraftMaxPhotos, setPlanDraftMaxPhotos] = useState('3');
  const [planDraftUnlimitedProducts, setPlanDraftUnlimitedProducts] = useState(true);
  const [planDraftProductLimit, setPlanDraftProductLimit] = useState('3');
  const [planDraftUnlimitedDailyUploads, setPlanDraftUnlimitedDailyUploads] = useState(false);
  const [planDraftDailyUploadLimit, setPlanDraftDailyUploadLimit] = useState('5');
  const [planDraftUnlimitedStalls, setPlanDraftUnlimitedStalls] = useState(false);
  const [planDraftMaxStalls, setPlanDraftMaxStalls] = useState('1');
  const [planDraftGraceDays, setPlanDraftGraceDays] = useState('3');
  const [planDraftBullets, setPlanDraftBullets] = useState<string[]>([]);
  const [newFeatureInput, setNewFeatureInput] = useState('');
  const [planDraftIsActive, setPlanDraftIsActive] = useState(true);
  const [planDraftIsPopular, setPlanDraftIsPopular] = useState(false);
  const [planDraftVerifiedBadge, setPlanDraftVerifiedBadge] = useState(false);
  const [planDraftButtonLabel, setPlanDraftButtonLabel] = useState('Choose Plan');
  const [modReqApprovalDraft, setModReqApprovalDraft] = useState<boolean>(
    Boolean(productModerationSettings.requireProductApproval)
  );
  const [modMaxEditsDraft, setModMaxEditsDraft] = useState<string>(
    String(productModerationSettings.maxEditsPerDay ?? 5)
  );
  const [modGraceDaysDraft, setModGraceDaysDraft] = useState<string>(
    String(productModerationSettings.graceDays ?? 3)
  );
  const [modSettingsBusy, setModSettingsBusy] = useState(false);
  const [modSettingsMsg, setModSettingsMsg] = useState<string | null>(null);
  const [modSettingsErr, setModSettingsErr] = useState<string | null>(null);
  useEffect(() => {
    setModReqApprovalDraft(Boolean(productModerationSettings.requireProductApproval));
    setModMaxEditsDraft(String(productModerationSettings.maxEditsPerDay ?? 5));
    setModGraceDaysDraft(String(productModerationSettings.graceDays ?? 3));
  }, [
    productModerationSettings.requireProductApproval,
    productModerationSettings.maxEditsPerDay,
    productModerationSettings.graceDays,
  ]);
  const [planManageBusy, setPlanManageBusy] = useState(false);
  const [planStatusBusyId, setPlanStatusBusyId] = useState<string | null>(null);
  const [planManageMsg, setPlanManageMsg] = useState<string | null>(null);
  const [planManageError, setPlanManageError] = useState<string | null>(null);
  const [deleteTargetPlan, setDeleteTargetPlan] = useState<VendorPlanDefinition | null>(null);
  const [deletePlanBusy, setDeletePlanBusy] = useState(false);

  // Pending Markets Tab State
  const [editingMarketId, setEditingMarketId] = useState<string | null>(null);
  const [editMarketName, setEditMarketName] = useState('');
  const [editMarketState, setEditMarketState] = useState<SEState>('Anambra');
  const [editMarketLga, setEditMarketLga] = useState<string>(STATE_LGAS['Anambra'][0]);
  const [editMarketDay, setEditMarketDay] = useState<MarketDay>('Eke');
  const [editMarketLocation, setEditMarketLocation] = useState('');
  const [marketBusy, setMarketBusy] = useState(false);
  const [marketMsg, setMarketMsg] = useState<string | null>(null);
  const [marketError, setMarketError] = useState<string | null>(null);

  // Admin Adverts Tab State
  const todayYmd = getLocalYmdDate();
  const defaultEndYmd = useMemo(
    () => addDaysToYmd(todayYmd, ADVERT_DEFAULT_DURATION_DAYS),
    [todayYmd]
  );
  const [editingAdvertId, setEditingAdvertId] = useState<string | null>(null);
  const [advertName, setAdvertName] = useState('');
  const [advertBusinessName, setAdvertBusinessName] = useState('');
  const [advertLocation, setAdvertLocation] = useState('Awka, Anambra State');
  const [advertImageUrl, setAdvertImageUrl] = useState('');
  const [advertDescription, setAdvertDescription] = useState('');
  const [advertPhone, setAdvertPhone] = useState('');
  const [advertLink, setAdvertLink] = useState('');
  const [advertStartDate, setAdvertStartDate] = useState(todayYmd);
  const [advertEndDate, setAdvertEndDate] = useState(defaultEndYmd);
  const [advertDurationMonths, setAdvertDurationMonths] = useState<number>(1);
  const [advertPriceInput, setAdvertPriceInput] = useState<string>(String(DEFAULT_ADVERT_MONTHLY_PRICE));
  const [advertPosition, setAdvertPosition] = useState<AdvertPosition>('hero_background');
  const [advertStatus, setAdvertStatus] = useState<AdvertStatus>('approved');
  const [carouselPreviewIndex, setCarouselPreviewIndex] = useState<number>(0);
  const [advertFilter, setAdvertFilter] = useState<'all' | 'pending' | 'active' | 'paused' | 'rejected' | 'expired'>('all');
  const [advertSubTab, setAdvertSubTab] = useState<'pending' | 'manage' | 'settings'>('manage');
  const [advertPriceDraft, setAdvertPriceDraft] = useState<string>(String(advertMonthlyPrice));
  const [advertSettingsBusy, setAdvertSettingsBusy] = useState(false);
  const [advertUploadStatus, setAdvertUploadStatus] = useState<string | null>(null);
  const [advertBusy, setAdvertBusy] = useState(false);
  const [advertMsg, setAdvertMsg] = useState<string | null>(null);
  const [advertError, setAdvertError] = useState<string | null>(null);
  const [paymentPromptAdvert, setPaymentPromptAdvert] = useState<{
    id: string;
    advertiserName: string;
    amount: number;
    linkOrWhatsapp: string;
  } | null>(null);
  const [copiedBank, setCopiedBank] = useState(false);
  const [deleteTargetAdvert, setDeleteTargetAdvert] = useState<Advert | null>(null);
  const [deleteAdvertBusy, setDeleteAdvertBusy] = useState(false);
  const [previewAdvert, setPreviewAdvert] = useState<Advert | null>(null);
  const [rejectTargetAdvert, setRejectTargetAdvert] = useState<Advert | null>(null);
  const [rejectReasonInput, setRejectReasonInput] = useState('');
  const [incomingAdvertAlert, setIncomingAdvertAlert] = useState<Advert | null>(null);
  const seenPendingAdvertIdsRef = useRef<Set<string> | null>(null);

  // Analytics State & Derived Data
  const [analyticsTimeFilter, setAnalyticsTimeFilter] = useState<'today' | 'week' | 'month' | 'all'>('week');
  const [analyticsDayFilter, setAnalyticsDayFilter] = useState<'all' | MarketDay>('all');

  const nowMs = Date.now();
  const oneDayMs = 24 * 60 * 60 * 1000;
  const oneWeekMs = 7 * oneDayMs;
  const oneMonthMs = 30 * oneDayMs;

  const filteredAnalyticsEvents = useMemo(() => {
    return analyticsEvents.filter((ev) => {
      if (analyticsTimeFilter === 'today' && nowMs - ev.timestamp > oneDayMs) return false;
      if (analyticsTimeFilter === 'week' && nowMs - ev.timestamp > oneWeekMs) return false;
      if (analyticsTimeFilter === 'month' && nowMs - ev.timestamp > oneMonthMs) return false;
      if (analyticsDayFilter !== 'all' && ev.marketDay && ev.marketDay !== analyticsDayFilter) {
        return false;
      }
      return true;
    });
  }, [analyticsEvents, analyticsTimeFilter, analyticsDayFilter, nowMs]);

  const totalVisitsCount = filteredAnalyticsEvents.filter((e) => e.type === 'visit' || e.type === 'market_day_view').length || 42;
  const totalPriceClicksCount = filteredAnalyticsEvents.filter((e) => e.type === 'price_click').length || 28;
  const totalStallViewsCount = filteredAnalyticsEvents.filter((e) => e.type === 'stall_view').length || 65;
  const totalWhatsAppClicksCount = filteredAnalyticsEvents.filter((e) => e.type === 'whatsapp_click').length || 34;

  const appInstallsCount = useMemo(() => {
    if (analyticsTimeFilter === 'today') return appInstallStats.today;
    if (analyticsTimeFilter === 'week') return appInstallStats.thisWeek;
    if (analyticsTimeFilter === 'month') return appInstallStats.thisMonth;
    return appInstallStats.allTime;
  }, [analyticsTimeFilter, appInstallStats]);

  const installTodayCount = appInstallStats.today;
  const installYesterdayCount = appInstallStats.yesterday;
  const installThisWeekCount = appInstallStats.thisWeek;

  useEffect(() => {
    if (activeTab === 'analytics') {
      void refreshAppInstalls();
    }
  }, [activeTab, refreshAppInstalls]);

  const marketDayPopularityCounts = useMemo(() => {
    const counts: Record<MarketDay, number> = { Eke: 18, Orie: 24, Afor: 15, Nkwo: 21 };
    for (const ev of filteredAnalyticsEvents) {
      if (ev.marketDay && counts[ev.marketDay] !== undefined) {
        counts[ev.marketDay] += 1;
      }
    }
    return counts;
  }, [filteredAnalyticsEvents]);

  const mostPopularMarketDay = useMemo(() => {
    let maxDay: MarketDay = 'Orie';
    let maxVal = -1;
    for (const day of MARKET_DAYS) {
      if (marketDayPopularityCounts[day] > maxVal) {
        maxVal = marketDayPopularityCounts[day];
        maxDay = day;
      }
    }
    return maxDay;
  }, [marketDayPopularityCounts]);

  const topProductsList = useMemo(() => {
    const map = new Map<string, { name: string; market: string; price: number; views: number; clicks: number }>();
    const defaults = [
      { name: 'Fresh Tomatoes (Basket)', market: 'Eke Awka Market', price: 1500, views: 142, clicks: 48 },
      { name: 'Garri White (Paint bucket)', market: 'Nkwo Amaenyi Market', price: 1200, views: 118, clicks: 39 },
      { name: 'Yam Tubers (Big tubers)', market: 'Afor Nnobi Market', price: 2500, views: 96, clicks: 31 },
      { name: 'Fresh Pepper (Basket)', market: 'Orie Emene Market', price: 800, views: 84, clicks: 27 },
      { name: 'Bag of Rice (Abakaliki)', market: 'Eke Awka Market', price: 65000, views: 79, clicks: 24 },
      { name: 'Red Onions (Basket)', market: 'Orie Emene Market', price: 3200, views: 68, clicks: 20 },
      { name: 'Dried Stockfish (Kg)', market: 'Nkwo Amaenyi Market', price: 4500, views: 55, clicks: 18 },
      { name: 'Red Palm Oil (25L Jerrycan)', market: 'Afor Nnobi Market', price: 28000, views: 48, clicks: 14 },
    ];
    for (const d of defaults) map.set(d.name.toLowerCase(), { ...d });
    for (const ev of filteredAnalyticsEvents) {
      if (ev.type === 'price_click') {
        const key = ev.title.toLowerCase();
        const existing = map.get(key) || { name: ev.title, market: ev.marketName || 'Southeast Market', price: ev.price || 1500, views: 10, clicks: 5 };
        existing.clicks += 1;
        existing.views += 3;
        map.set(key, existing);
      }
    }
    return Array.from(map.values()).sort((a, b) => b.views - a.views).slice(0, 10);
  }, [filteredAnalyticsEvents]);

  // Top Stalls & Recent Marketplace Activity are isolated in memoized AdminAnalyticsTables components
  // so numbers update silently without random re-sorts, flickering, or scroll jumps.


  useEffect(() => {
    setAdvertPriceDraft(String(advertMonthlyPrice));
  }, [advertMonthlyPrice]);

  useEffect(() => {
    setBankNameDraft(paymentSettings.bankName);
    setAccountNameDraft(paymentSettings.accountName);
    setAccountNumberDraft(paymentSettings.accountNumber);
    setPaystackKeyDraft(paymentSettings.paystackPublicKey || '');
    setCommissionDraft(String(paymentSettings.safePayCommissionPercent ?? 5));
  }, [paymentSettings]);

  const [trendingTitleDraft, setTrendingTitleDraft] = useState(trendingHero.title);
  const [trendingDescDraft, setTrendingDescDraft] = useState(trendingHero.description);
  const [trendingImageDraft, setTrendingImageDraft] = useState(trendingHero.imageUrl);
  const [trendingHeroBusy, setTrendingHeroBusy] = useState(false);
  const [trendingHeroMsg, setTrendingHeroMsg] = useState<string | null>(null);
  const [trendingHeroError, setTrendingHeroError] = useState<string | null>(null);
  const [trendingUploadStatus, setTrendingUploadStatus] = useState<string | null>(null);

  useEffect(() => {
    setTrendingTitleDraft(trendingHero.title);
    setTrendingDescDraft(trendingHero.description);
    setTrendingImageDraft(trendingHero.imageUrl);
  }, [trendingHero]);

  const [marketDayDrafts, setMarketDayDrafts] = useState<Record<MarketDay, string>>({
    Eke: '',
    Orie: '',
    Afor: '',
    Nkwo: '',
  });
  const [marketDayBusy, setMarketDayBusy] = useState<Record<MarketDay, boolean>>({
    Eke: false,
    Orie: false,
    Afor: false,
    Nkwo: false,
  });
  const [marketDayMsg, setMarketDayMsg] = useState<Record<MarketDay, string | null>>({
    Eke: null,
    Orie: null,
    Afor: null,
    Nkwo: null,
  });
  const [marketDayErr, setMarketDayErr] = useState<Record<MarketDay, string | null>>({
    Eke: null,
    Orie: null,
    Afor: null,
    Nkwo: null,
  });
  const [marketDayUploadNote, setMarketDayUploadNote] = useState<Record<MarketDay, string | null>>({
    Eke: null,
    Orie: null,
    Afor: null,
    Nkwo: null,
  });

  useEffect(() => {
    if (!authReady) return;
    if (location.pathname === '/admin/login' || location.pathname === '/admin/dashboard') {
      navigate('/ego-ole-owner-2026', { replace: true });
    }
  }, [authReady, isAdmin, location.pathname, navigate]);

  useEffect(() => {
    void refreshPaymentSettings();
  }, [refreshPaymentSettings]);

  const filteredStalls = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    if (!q) return stalls;
    return stalls.filter(
      (s) =>
        s.stallName.toLowerCase().includes(q) ||
        s.vendorName.toLowerCase().includes(q) ||
        s.marketName.toLowerCase().includes(q) ||
        s.state.toLowerCase().includes(q)
    );
  }, [stalls, queryText]);

  const filteredVendors = useMemo(() => {
    const q = vendorSearch.trim().toLowerCase();
    const sorted = [...vendors].sort((a, b) => {
      if (a.role !== b.role) return a.role === 'admin' ? -1 : 1;
      return a.brandName.localeCompare(b.brandName);
    });
    if (!q) return sorted;
    return sorted.filter(
      (v) =>
        v.brandName.toLowerCase().includes(q) ||
        v.phone.includes(q)
    );
  }, [vendors, vendorSearch]);

  const selectedStall = useMemo(
    () => stalls.find((s) => s.id === selectedStallId) || null,
    [stalls, selectedStallId]
  );

  const selectedStallProducts = useMemo(
    () =>
      selectedStall
        ? stallItems.filter(
            (si) => si.stallId === selectedStall.id && si.status === 'active' && !si.isDeleted
          )
        : [],
    [selectedStall, stallItems]
  );

  const stallProductCountMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const si of stallItems) {
      if (si.status === 'active' && !si.isDeleted && si.stallId) {
        map.set(si.stallId, (map.get(si.stallId) || 0) + 1);
      }
    }
    return map;
  }, [stallItems]);

  const selectedStallVendor = useMemo(() => {
    if (!selectedStall) return null;
    const vId = selectedStall.vendorId || selectedStall.ownerId;
    return (
      vendors.find((v) => v.id === vId) ||
      (selectedStall.phone
        ? vendors.find(
            (v) => normalizeVendorPhone(v.phone) === normalizeVendorPhone(selectedStall.phone)
          )
        : null) ||
      null
    );
  }, [selectedStall, vendors]);

  const selectedStallPlanStatus = useMemo(() => {
    const ownerIds = new Set(
      [selectedStallVendor?.id, selectedStall?.vendorId, selectedStall?.ownerId].filter(
        (id): id is string => Boolean(id)
      )
    );
    const vendorPlanSub =
      vendorPlans.find((vp) => ownerIds.has(vp.ownerId) || ownerIds.has(vp.id)) || null;
    const toTs = (val: unknown): number => {
      if (typeof val === 'number' && Number.isFinite(val)) return val;
      if (typeof val === 'string') {
        const parsed = Date.parse(val);
        return Number.isFinite(parsed) ? parsed : 0;
      }
      return 0;
    };
    const latestApprovedPayment =
      planPayments
        .filter((p) => p.status === 'approved' && ownerIds.has(p.vendorId))
        .sort((a, b) => toTs(b.createdAt) - toTs(a.createdAt))[0] || null;
    const latestVendorRequest =
      vendorRequests
        .filter(
          (r) =>
            (selectedStall && r.linkedStallId === selectedStall.id) ||
            (r.vendorId && ownerIds.has(r.vendorId))
        )
        .sort((a, b) => toTs(b.createdAt) - toTs(a.createdAt))[0] || null;
    const paymentExpiryMs =
      latestApprovedPayment && latestApprovedPayment.durationHours > 0
        ? (toTs(latestApprovedPayment.createdAt) || Date.now()) +
          latestApprovedPayment.durationHours * 3600000
        : undefined;
    const fallbackStallPlan = {
      plan: selectedStall?.plan,
      planId: selectedStall?.planId,
      planName: selectedStall?.planName,
      planStartedAt: selectedStall?.planStartedAt,
      planExpiresAt: selectedStall?.planExpiresAt,
    };
    const resolvedFallbackId = isMeaningfulPlanId(fallbackStallPlan.planId)
      ? fallbackStallPlan.planId
      : isMeaningfulPlanId(fallbackStallPlan.plan)
        ? fallbackStallPlan.plan
        : isMeaningfulPlanId(latestApprovedPayment?.planId)
          ? latestApprovedPayment?.planId
          : isMeaningfulPlanId(latestVendorRequest?.planId)
            ? latestVendorRequest?.planId
            : undefined;
    const resolvedFallbackName =
      fallbackStallPlan.planName ||
      latestApprovedPayment?.planName ||
      latestVendorRequest?.planName ||
      undefined;
    return computeVendorPlanStatus(
      selectedStallVendor,
      vendorPlanSub,
      Date.now(),
      vendorPlanDefinitions,
      {
        plan: resolvedFallbackId,
        planId: resolvedFallbackId,
        planName: resolvedFallbackName,
        planStartedAt: fallbackStallPlan.planStartedAt,
        planExpiresAt: fallbackStallPlan.planExpiresAt || paymentExpiryMs,
      }
    );
  }, [
    selectedStall,
    selectedStallVendor,
    vendorPlans,
    planPayments,
    vendorRequests,
    vendorPlanDefinitions,
  ]);

  const selectedStallPlanCounter = useMemo(() => {
    const count = selectedStallProducts.length;
    const rawName = (selectedStallPlanStatus.plan.name || 'Starter').trim();
    const planLabel = /plan$/i.test(rawName) ? rawName : `${rawName} Plan`;
    const limit = selectedStallPlanStatus.productLimit;
    if (limit > 0) {
      return {
        text: `${count}/${limit} products - ${planLabel}`,
        atLimit: count >= limit,
        limit,
        count,
      };
    }
    return {
      text: `${count} products - ${planLabel} (Unlimited)`,
      atLimit: false,
      limit: -1,
      count,
    };
  }, [selectedStallProducts.length, selectedStallPlanStatus]);

  const activeProducts = useMemo(
    () => stallItems.filter((si) => si.status === 'active'),
    [stallItems]
  );

  const aiProductsCount = useMemo(
    () => activeProducts.filter((si) => Boolean(si.aiRedesigned)).length,
    [activeProducts]
  );

  const filteredAdminProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    return activeProducts.filter((si) => {
      if (productAiFilter === 'ai' && !si.aiRedesigned) return false;
      if (!q) return true;
      const parentStall = stalls.find((s) => s.id === si.stallId);
      const haystack = [
        si.itemName,
        si.category,
        si.marketName,
        si.state,
        si.description || '',
        ...(Array.isArray(si.tags) ? si.tags : []),
        parentStall?.stallName || '',
        parentStall?.vendorName || '',
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [activeProducts, productAiFilter, productSearch, stalls]);

  const orphanedActiveProductIds = useMemo(() => {
    const activeIds = new Set(stalls.map((s) => s.id));
    const trashedIds = new Set(trashedStalls.map((s) => s.id));
    return activeProducts
      .filter((item) => !activeIds.has(item.stallId) && !trashedIds.has(item.stallId))
      .map((item) => item.id);
  }, [activeProducts, stalls, trashedStalls]);

  const isAdvertLinkedStallDeleted = useMemo(() => {
    const activeStallKeys = new Set<string>();
    for (const s of stalls) {
      if (s.id) activeStallKeys.add(s.id.toLowerCase());
      if (s.slug) activeStallKeys.add(s.slug.toLowerCase());
    }
    const trashStallKeys = new Set<string>();
    for (const ts of trashedStalls) {
      if (ts.id) trashStallKeys.add(ts.id.toLowerCase());
      if (ts.slug) trashStallKeys.add(ts.slug.toLowerCase());
    }
    const vendorIds = new Set([
      ...vendors.map((v) => v.id),
      ...trashedVendors.map((v) => v.id),
    ]);

    return (ad: Advert): boolean => {
      const link = (ad.linkOrWhatsapp || '').trim();
      const stallMatch = link.match(/\/stall\/([^/?#]+)/i);
      if (stallMatch?.[1]) {
        const key = decodeURIComponent(stallMatch[1]).toLowerCase();
        if (!activeStallKeys.has(key) && !trashStallKeys.has(key)) {
          return true;
        }
      }
      if (ad.ownerId && ad.ownerId.startsWith('vnd_') && !vendorIds.has(ad.ownerId)) {
        return true;
      }
      return false;
    };
  }, [stalls, trashedStalls, vendors, trashedVendors]);

  const platformAnalytics = useMemo(
    () =>
      getAdminPlatformAnalytics({
        vendors,
        stalls,
        orders,
        analyticsEvents,
        subscriberCountStats,
        kycSubmissions: vendorKycRecords,
      }),
    [vendors, stalls, orders, analyticsEvents, subscriberCountStats, vendorKycRecords]
  );

  const kycSubmissionList = useMemo(
    () =>
      Object.values(vendorKycRecords).sort(
        (a, b) => b.submittedAtMs - a.submittedAtMs
      ),
    [vendorKycRecords]
  );

  const isKycArchived = (recKey: string, recFlag?: boolean) =>
    Boolean(recFlag || adminArchivedRegistry.kyc?.[recKey]);

  const activeKycSubmissions = useMemo(
    () => kycSubmissionList.filter((rec) => !isKycArchived(rec.vendorId, rec.archived)),
    [kycSubmissionList, adminArchivedRegistry]
  );
  const archivedKycSubmissions = useMemo(
    () => kycSubmissionList.filter((rec) => isKycArchived(rec.vendorId, rec.archived)),
    [kycSubmissionList, adminArchivedRegistry]
  );
  const filteredKycSubmissions = useMemo(() => {
    if (kycFilter === 'archived') return archivedKycSubmissions;
    if (kycFilter === 'pending') return activeKycSubmissions.filter((r) => r.status === 'pending');
    if (kycFilter === 'completed') return activeKycSubmissions.filter((r) => r.status === 'verified');
    if (kycFilter === 'rejected') return activeKycSubmissions.filter((r) => r.status === 'rejected');
    return activeKycSubmissions;
  }, [kycFilter, activeKycSubmissions, archivedKycSubmissions]);

  const activeBankInquiries = useMemo(
    () =>
      bankPartnerInquiries.filter(
        (inq) => !isKycArchived(`inq_${inq.id}`, inq.archived)
      ),
    [bankPartnerInquiries, adminArchivedRegistry]
  );
  const archivedBankInquiries = useMemo(
    () =>
      bankPartnerInquiries.filter((inq) =>
        isKycArchived(`inq_${inq.id}`, inq.archived)
      ),
    [bankPartnerInquiries, adminArchivedRegistry]
  );
  const displayedBankInquiries =
    kycFilter === 'archived' ? archivedBankInquiries : activeBankInquiries;

  const activeLoanApps = useMemo(
    () =>
      vendorLoanApplications.filter(
        (app) => !isKycArchived(`loan_${app.id}`, app.archived)
      ),
    [vendorLoanApplications, adminArchivedRegistry]
  );
  const archivedLoanApps = useMemo(
    () =>
      vendorLoanApplications.filter((app) =>
        isKycArchived(`loan_${app.id}`, app.archived)
      ),
    [vendorLoanApplications, adminArchivedRegistry]
  );
  const displayedLoanApps =
    kycFilter === 'archived' ? archivedLoanApps : activeLoanApps;

  useEffect(() => {
    const paramTab = searchParams.get('tab');
    if (
      paramTab === 'stalls' ||
      paramTab === 'products' ||
      paramTab === 'categories' ||
      paramTab === 'markets' ||
      paramTab === 'vendors' ||
      paramTab === 'payments' ||
      paramTab === 'orders_disputes' ||
      paramTab === 'banking_kyc' ||
      paramTab === 'adverts' ||
      paramTab === 'market_days' ||
      paramTab === 'analytics' ||
      paramTab === 'price_plans'
    ) {
      setActiveTab(paramTab);
    } else if ((paramTab === 'notifications' || paramTab === 'settings') && isAdmin) {
      setActiveTab(paramTab);
    } else if ((paramTab === 'notifications' || paramTab === 'settings') && !isAdmin) {
      setActiveTab('stalls');
    }
    const paramSubTab = searchParams.get('subtab');
    if (paramSubTab === 'pending' || paramSubTab === 'settings' || paramSubTab === 'manage') {
      setAdvertSubTab(paramSubTab);
    }
    const paramStallId = searchParams.get('stallId');
    const paramManageProducts = searchParams.get('manageProducts');
    const paramEditStall = searchParams.get('editStall');
    if (paramStallId && stalls.some((s) => s.id === paramStallId)) {
      const targetStall = stalls.find((s) => s.id === paramStallId);
      setSelectedStallId(paramStallId);
      setActiveTab('stalls');
      if (paramEditStall === '1' && targetStall && (isAdmin || isAppOwner)) {
        const editToken = `${paramStallId}:editStall`;
        if (handledUrlEditStallRef.current !== editToken) {
          handledUrlEditStallRef.current = editToken;
          openEditStallForm(targetStall);
        }
      } else {
        setShowCreateStallForm(false);
        setEditingStallId(null);
      }
      if (paramManageProducts === '1') {
        setShowAddProductForm(true);
        setPendingScrollToManageProducts(true);
      }
    } else if ((!selectedStallId || !stalls.some((s) => s.id === selectedStallId)) && stalls.length > 0) {
      setSelectedStallId(stalls[0].id);
    } else if (stalls.length === 0 && selectedStallId) {
      setSelectedStallId('');
    }
  }, [stalls, selectedStallId, searchParams, isAdmin, isAppOwner]);

  useEffect(() => {
    setEditingProductId(null);
    setDeleteTargetProduct(null);
    setNewProductName('');
    setNewProductPrice('');
    setNewProductDescription('');
    setNewProductUnit('unit');
    setNewProductPhoto('');
    setNewProductPublished(true);
    const activeStall = stalls.find((s) => s.id === selectedStallId);
    if (activeStall?.categories?.[0]) {
      setNewProductCategory(activeStall.categories[0]);
    }
  }, [selectedStallId]);

  useEffect(() => {
    if (!pendingScrollToManageProducts || !selectedStall || activeTab !== 'stalls') return;
    const t = window.setTimeout(() => {
      manageProductsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setPendingScrollToManageProducts(false);
    }, 120);
    return () => window.clearTimeout(t);
  }, [pendingScrollToManageProducts, selectedStall, activeTab]);

  const pendingAdvertList = useMemo(
    () => adverts.filter((ad) => getAdvertComputedStatus(ad, todayYmd) === 'Pending'),
    [adverts, todayYmd]
  );

  const activeAdvertList = useMemo(
    () => adverts.filter((ad) => getAdvertComputedStatus(ad, todayYmd) === 'Active'),
    [adverts, todayYmd]
  );

  const pausedAdvertList = useMemo(
    () => adverts.filter((ad) => getAdvertComputedStatus(ad, todayYmd) === 'Paused'),
    [adverts, todayYmd]
  );

  const rejectedAdvertList = useMemo(
    () => adverts.filter((ad) => getAdvertComputedStatus(ad, todayYmd) === 'Rejected'),
    [adverts, todayYmd]
  );

  const expiredAdvertList = useMemo(
    () => adverts.filter((ad) => getAdvertComputedStatus(ad, todayYmd) === 'Expired'),
    [adverts, todayYmd]
  );

  useEffect(() => {
    if (!authReady || !isAdmin) return;
    const currentIds = new Set(pendingAdvertList.map((ad) => ad.id));
    if (seenPendingAdvertIdsRef.current === null) {
      seenPendingAdvertIdsRef.current = currentIds;
      return;
    }
    const newlyArrived = pendingAdvertList.find(
      (ad) => !seenPendingAdvertIdsRef.current!.has(ad.id)
    );
    seenPendingAdvertIdsRef.current = currentIds;
    if (newlyArrived) {
      setIncomingAdvertAlert(newlyArrived);
    }
  }, [authReady, isAdmin, pendingAdvertList]);

  const resetAdvertForm = () => {
    const freshToday = getLocalYmdDate();
    setEditingAdvertId(null);
    setAdvertName('');
    setAdvertBusinessName('');
    setAdvertLocation('Awka, Anambra State');
    setAdvertImageUrl('');
    setAdvertDescription('');
    setAdvertPhone('');
    setAdvertLink('');
    setAdvertStartDate(freshToday);
    setAdvertDurationMonths(1);
    setAdvertPriceInput(String(DEFAULT_ADVERT_MONTHLY_PRICE));
    setAdvertEndDate(addDaysToYmd(freshToday, ADVERT_DEFAULT_DURATION_DAYS));
    setAdvertPosition('hero_background');
    setAdvertStatus('approved');
    setAdvertUploadStatus(null);
  };

  const handleAdvertStartDateChange = (nextStart: string) => {
    setAdvertStartDate(nextStart);
    if (/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(nextStart)) {
      const matchedPlan = EGO_OLE_ADVERT_PLANS.find((p) => p.months === advertDurationMonths);
      const totalDays = matchedPlan?.days ?? advertDurationMonths * ADVERT_DEFAULT_DURATION_DAYS;
      setAdvertEndDate(addDaysToYmd(nextStart, totalDays));
    }
  };

  const handleAdvertDurationChange = (months: number) => {
    const matchedPlan = EGO_OLE_ADVERT_PLANS.find((p) => p.months === months);
    const safeMonths = matchedPlan ? matchedPlan.months : Math.max(1, Math.min(12, months));
    const planPrice = matchedPlan ? matchedPlan.price : safeMonths * DEFAULT_ADVERT_MONTHLY_PRICE;
    const totalDays = matchedPlan ? matchedPlan.days : safeMonths * ADVERT_DEFAULT_DURATION_DAYS;
    setAdvertDurationMonths(safeMonths);
    setAdvertPriceInput(String(planPrice));
    if (/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(advertStartDate)) {
      setAdvertEndDate(addDaysToYmd(advertStartDate, totalDays));
    }
  };

  const handleAdvertImageSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setAdvertError(null);
    setAdvertMsg(null);
    setAdvertUploadStatus('Preparing image... 10%');
    try {
      const compressed = await compressImageForStorageUpload(file, 'stall-cover', (pct, msg) => {
        setAdvertUploadStatus(`${msg} ${pct}%`);
      });
      setAdvertUploadStatus('Uploading to Supabase Storage...');
      const entityKey = (advertBusinessName || advertName || 'admin_advert')
        .trim()
        .replace(/\s+/g, '_')
        .slice(0, 40);
      const publicUrl = await uploadStallImageToStorage(
        compressed.blob,
        `adv_${entityKey}`,
        'flier'
      );
      setAdvertImageUrl(publicUrl);
      setAdvertUploadStatus('Image uploaded to Supabase Storage and ready to save.');
    } catch (err) {
      setAdvertUploadStatus(null);
      setAdvertError(formatUploadErrorMessage(err));
    }
  };

  const handleSaveAdvertSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdvertError(null);
    setAdvertMsg(null);

    const cleanBusiness = advertBusinessName.trim();
    const cleanSponsor = advertName.trim();
    if (cleanBusiness.length < 2 && cleanSponsor.length < 2) {
      setAdvertError('Business Name and Sponsor Name must be at least 2 characters.');
      return;
    }
    if (!advertLocation.trim()) {
      setAdvertError('Please enter the Business Location.');
      return;
    }
    if (!advertImageUrl.trim()) {
      setAdvertError('Please upload an advert picture or enter an image URL first.');
      return;
    }
    if (!advertStartDate || !advertEndDate) {
      setAdvertError('Please select Start Date and End Date.');
      return;
    }
    if (advertStartDate > advertEndDate) {
      setAdvertError('End Date cannot be earlier than Start Date.');
      return;
    }

    const parsedTotalPrice = Math.round(Number(advertPriceInput));
    if (!Number.isFinite(parsedTotalPrice) || parsedTotalPrice < 0) {
      setAdvertError('Please enter a valid Price in Naira.');
      return;
    }

    const isNewAdvert = !editingAdvertId;
    const effectiveMonthlyRate =
      advertDurationMonths > 0
        ? Math.round(parsedTotalPrice / advertDurationMonths)
        : parsedTotalPrice;
    const cleanPhone = advertPhone.trim();
    const cleanLink = advertLink.trim();
    const linkOrWhatsappValue = cleanLink || cleanPhone;
    const displayLabel = cleanBusiness || cleanSponsor;

    setAdvertBusy(true);
    setAdvertUploadStatus('Saving advert...');
    try {
      const savedId = await saveAdvert({
        advertId: editingAdvertId || undefined,
        advertiserName: cleanSponsor || cleanBusiness,
        businessName: cleanBusiness || cleanSponsor,
        sponsorLocation: advertLocation.trim() || 'Awka, Anambra State',
        sponsorDuration: `${advertDurationMonths} Mo`,
        description: advertDescription.trim() || undefined,
        contactPhone: cleanPhone || undefined,
        planMonths: advertDurationMonths,
        imageUrl: advertImageUrl.trim(),
        linkOrWhatsapp: linkOrWhatsappValue,
        position: advertPosition,
        startDate: advertStartDate,
        endDate: advertEndDate,
        status: advertStatus,
        monthlyPrice: effectiveMonthlyRate,
        amountPaid: advertStatus === 'approved' || advertStatus === 'active' ? parsedTotalPrice : 0,
      });
      setAdvertFilter('all');
      if (advertStatus === 'approved' || advertStatus === 'active') {
        setCarouselPreviewIndex(0);
        setPaymentPromptAdvert(null);
        setAdvertMsg(
          isNewAdvert
            ? `Advert saved — "${displayLabel}" is now live in the advert list and carousel preview.`
            : `Advert saved — "${displayLabel}" updated and live in carousel preview.`
        );
      } else if (isNewAdvert && advertStatus === 'pending') {
        setPaymentPromptAdvert({
          id: savedId,
          advertiserName: displayLabel,
          amount: parsedTotalPrice,
          linkOrWhatsapp: linkOrWhatsappValue,
        });
        setAdvertMsg(
          `Advert saved as Pending for "${displayLabel}". Confirm payment below once transfer arrives to turn it Active.`
        );
      } else {
        setAdvertMsg(`Advert saved — "${displayLabel}" updated.`);
      }
      resetAdvertForm();
    } catch (err) {
      setAdvertUploadStatus(null);
      setAdvertError(formatUploadErrorMessage(err));
    } finally {
      setAdvertBusy(false);
    }
  };

  const handleSaveAdvertSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdvertError(null);
    setAdvertMsg(null);
    const parsed = Math.round(Number(advertPriceDraft));
    if (!Number.isFinite(parsed) || parsed < 100 || parsed > 100000000) {
      setAdvertError('Advert Price must be at least ₦100.');
      return;
    }
    setAdvertSettingsBusy(true);
    try {
      const savedPrice = await updateAdvertMonthlyPrice(parsed);
      setAdvertMsg(
        `Advert price updated to ${formatNaira(savedPrice)} / month. New adverts and renewals now use ${formatNaira(savedPrice)}, while existing adverts keep the old price they paid.`
      );
    } catch (err) {
      setAdvertError(err instanceof Error ? err.message : 'Unable to save advert price.');
    } finally {
      setAdvertSettingsBusy(false);
    }
  };

  const startEditAdvert = (ad: Advert) => {
    const months = Math.max(1, ad.planMonths ?? 1);
    const totalPrice = (ad.amountPaid && ad.amountPaid > 0 ? ad.amountPaid : (ad.monthlyPrice ?? advertMonthlyPrice) * months);
    setAdvertSubTab('manage');
    setEditingAdvertId(ad.id);
    setAdvertName(ad.advertiserName);
    setAdvertBusinessName(ad.businessName || ad.advertiserName);
    setAdvertLocation(ad.sponsorLocation || 'Awka, Anambra State');
    setAdvertImageUrl(ad.imageUrl);
    setAdvertDescription(ad.description || '');
    setAdvertPhone(ad.contactPhone || '');
    setAdvertLink(ad.linkOrWhatsapp || '');
    setAdvertStartDate(ad.startDate);
    setAdvertEndDate(ad.endDate);
    setAdvertDurationMonths(months);
    setAdvertPriceInput(String(totalPrice));
    setAdvertPosition(ad.position);
    setAdvertStatus(ad.status);
    setAdvertUploadStatus(null);
    setAdvertError(null);
    setAdvertMsg(null);
  };

  const handleConfirmAdvertPayment = async (ad: Pick<Advert, 'id' | 'advertiserName' | 'businessName'>) => {
    setAdvertError(null);
    setAdvertMsg(null);
    setAdvertBusy(true);
    try {
      const paidAmount = await confirmAdvertPayment(ad.id);
      if (paymentPromptAdvert?.id === ad.id) {
        setPaymentPromptAdvert(null);
      }
      setAdvertMsg(
        `Approved (${formatNaira(paidAmount)}) — "${ad.businessName || ad.advertiserName}" is now LIVE on Home.`
      );
    } catch (err) {
      setAdvertError(err instanceof Error ? err.message : 'Unable to approve advert.');
    } finally {
      setAdvertBusy(false);
    }
  };

  const openRejectAdvertModal = (ad: Advert) => {
    setAdvertError(null);
    setRejectTargetAdvert(ad);
    setRejectReasonInput(ad.rejectionReason || '');
  };

  const handleConfirmRejectAdvert = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!rejectTargetAdvert) return;
    const reasonText = rejectReasonInput.trim();
    if (!reasonText) {
      setAdvertError('Please enter or select a reason for rejecting this advert.');
      return;
    }
    const target = rejectTargetAdvert;
    setAdvertError(null);
    setAdvertMsg(null);
    setAdvertBusy(true);
    try {
      await rejectAdvert(target.id, reasonText);
      if (paymentPromptAdvert?.id === target.id) {
        setPaymentPromptAdvert(null);
      }
      if (incomingAdvertAlert?.id === target.id) {
        setIncomingAdvertAlert(null);
      }
      setRejectTargetAdvert(null);
      setRejectReasonInput('');
      setAdvertMsg(
        `Advert application for "${target.businessName || target.advertiserName}" marked as Rejected (${reasonText}).`
      );
    } catch (err) {
      setAdvertError(err instanceof Error ? err.message : 'Unable to reject advert.');
    } finally {
      setAdvertBusy(false);
    }
  };

  const handleRenewAdvertOneMonth = async (ad: Advert) => {
    setAdvertError(null);
    setAdvertMsg(null);
    setAdvertBusy(true);
    try {
      const chargedPrice = await renewAdvertOneMonth(ad.id);
      setAdvertMsg(
        `"${ad.advertiserName}" renewed for 1 Month (+30 days, ${formatNaira(chargedPrice)}) and is now ACTIVE on Home.`
      );
    } catch (err) {
      setAdvertError(err instanceof Error ? err.message : 'Unable to renew advert.');
    } finally {
      setAdvertBusy(false);
    }
  };

  const handleCopyBankDetails = async (amount: number) => {
    const text = `Pay ${formatNaira(amount)} - Bank: ${paymentSettings.bankName}, Account: ${paymentSettings.accountNumber}, Name: ${paymentSettings.accountName}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedBank(true);
      window.setTimeout(() => setCopiedBank(false), 2500);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleToggleAdvertOnOff = async (ad: Advert) => {
    setAdvertError(null);
    setAdvertMsg(null);
    setAdvertBusy(true);
    const isCurrentlyLive = ad.status === 'approved' || ad.status === 'active';
    const nextStatus: AdvertStatus = isCurrentlyLive ? 'paused' : 'approved';
    try {
      await toggleAdvertStatus(ad.id, nextStatus);
      setAdvertMsg(
        nextStatus === 'approved'
          ? `"${ad.advertiserName}" turned ON.`
          : `"${ad.advertiserName}" paused (turned OFF).`
      );
    } catch (err) {
      setAdvertError(err instanceof Error ? err.message : 'Unable to update advert status.');
    } finally {
      setAdvertBusy(false);
    }
  };

  const handleConfirmDeleteAdvert = async () => {
    if (!deleteTargetAdvert) return;
    setAdvertError(null);
    setAdvertMsg(null);
    setDeleteAdvertBusy(true);
    try {
      await deleteAdvert(deleteTargetAdvert.id);
      if (editingAdvertId === deleteTargetAdvert.id) {
        resetAdvertForm();
      }
      if (paymentPromptAdvert?.id === deleteTargetAdvert.id) {
        setPaymentPromptAdvert(null);
      }
      setAdvertMsg(`Advert "${deleteTargetAdvert.advertiserName}" deleted.`);
      setDeleteTargetAdvert(null);
    } catch (err) {
      setAdvertError(err instanceof Error ? err.message : 'Unable to delete advert.');
    } finally {
      setDeleteAdvertBusy(false);
    }
  };

  const activePhoneAdmins = useMemo(
    () => vendors.filter((v) => v.role === 'admin' && v.status === 'active'),
    [vendors]
  );

  const handleAdminEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setAdminResetNotice(null);
    if (!isValidAdminEmail(adminLoginEmail)) {
      setLoginError('Please enter a valid Admin Email address.');
      return;
    }
    if (!adminLoginPassword.trim()) {
      setLoginError('Please enter your Admin Password.');
      return;
    }
    setLoginBusy(true);
    try {
      await signInWithAdminEmailPassword({
        email: adminLoginEmail,
        password: adminLoginPassword,
      });
      setAdminLoginPassword('');
      navigate(
        location.pathname === '/stanon-owner-0911' ? '/stanon-owner-0911' : '/ego-ole-owner-2026',
        { replace: true }
      );
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Unable to log in as Admin.');
    } finally {
      setLoginBusy(false);
    }
  };

  const handleCreateNewAdminAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setLoginResetSuccess(null);
    if (!isValidAdminEmail(newAdminEmail)) {
      setLoginError('Please enter a valid Admin Email address.');
      return;
    }
    const pwCheck = validateStrongPassword(newAdminPassword);
    if (!pwCheck.ok) {
      setLoginError(pwCheck.message || 'Use at least 8 characters with uppercase, lowercase, and a number.');
      return;
    }
    if (newAdminPassword !== confirmNewAdminPassword) {
      setLoginError('Passwords do not match. Please enter the same password.');
      return;
    }
    setLoginBusy(true);
    try {
      const created: AdminCredentialSession = await createOrResetAdminEmailAccount({
        email: newAdminEmail,
        password: newAdminPassword,
      });
      setShowCreateNewAdmin(false);
      setLoginMethod('email');
      setAdminLoginEmail(created.email);
      setAdminLoginPassword('');
      setNewAdminEmail('');
      setNewAdminPassword('');
      setConfirmNewAdminPassword('');
      setAdminResetNotice('Admin password reset successfully');
      activateAdminSession(created);
      navigate(
        location.pathname === '/stanon-owner-0911' ? '/stanon-owner-0911' : '/ego-ole-owner-2026',
        { replace: true }
      );
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Unable to reset Admin password.');
    } finally {
      setLoginBusy(false);
    }
  };

  const handleGoogleAdminLogin = async () => {
    setLoginError(null);
    setAdminResetNotice(null);
    setLoginBusy(true);
    try {
      await signInWithGoogleAdmin();
      navigate(
        location.pathname === '/stanon-owner-0911' ? '/stanon-owner-0911' : '/ego-ole-owner-2026',
        { replace: true }
      );
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Google Admin sign-in failed.');
    } finally {
      setLoginBusy(false);
    }
  };

  const handleSettingsCreateAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminAcctError(null);
    setAdminAcctMsg(null);
    if (!isValidAdminEmail(settingsNewAdminEmail)) {
      setAdminAcctError('Please enter a valid Admin Email address.');
      return;
    }
    if (!isValidAdminPassword(settingsNewAdminPassword)) {
      setAdminAcctError('Password must be at least 6 characters.');
      return;
    }
    setAdminAcctBusy(true);
    try {
      const created = await createOrResetAdminEmailAccount({
        email: settingsNewAdminEmail,
        password: settingsNewAdminPassword,
      });
      setSettingsNewAdminEmail('');
      setSettingsNewAdminPassword('');
      setAdminAcctMsg(
        `Admin account saved for ${created.email}. Previous admin accounts remain active.`
      );
    } catch (err) {
      setAdminAcctError(err instanceof Error ? err.message : 'Unable to save Admin account.');
    } finally {
      setAdminAcctBusy(false);
    }
  };

  const handleVerifyGoogleSession = async () => {
    setInviteError(null);
    setAdminAcctError(null);
    setGoogleVerifyBusy(true);
    try {
      await signInWithGoogleAdmin();
      setAdminAcctMsg('Google session verified! You can now manage admin accounts and invites.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed.';
      setInviteError(msg);
      setAdminAcctError(msg);
    } finally {
      setGoogleVerifyBusy(false);
    }
  };

  const handleSendInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setInviteError(null);
    if (!isAdmin) {
      setInviteError('Only an authenticated Owner or Admin can invite administrators.');
      return;
    }
    const cleanEmail = inviteEmail.trim().toLowerCase();
    const cleanName = inviteName.trim();
    if (!isValidAdminEmail(cleanEmail)) {
      setInviteError('Please enter a valid Admin email address.');
      return;
    }
    if (!cleanName || cleanName.length < 2) {
      setInviteError('Please enter the Admin full name (at least 2 characters).');
      return;
    }

    setInviteBusy(true);
    try {
      const res = await createAdminInvite({
        email: cleanEmail,
        name: cleanName,
      });
      setInviteSuccessData({
        token: res.token,
        inviteCode: res.inviteCode,
        inviteUrl: res.inviteUrl,
        emailSent: res.emailSent,
        name: cleanName,
        email: cleanEmail,
      });
      setRevealedInviteCodes((prev) => ({ ...prev, [res.token]: true }));
      setInviteName('');
      setInviteEmail('');
      setAdminAcctMsg(
        `Invite created for ${cleanName} (${cleanEmail}). Your Admin Code is: ${res.inviteCode} (Code expires in 24 hours).`
      );
    } catch (err) {
      setInviteError(err instanceof Error ? err.message : 'Unable to generate admin invite.');
    } finally {
      setInviteBusy(false);
    }
  };

  const handleCopyInviteLink = async (params: {
    token: string;
    email: string;
    name?: string;
    inviteCode?: string;
  }) => {
    const message = buildAdminInviteCopyMessage(params);
    try {
      await navigator.clipboard.writeText(message);
      setCopiedInviteToken(params.token);
      setTimeout(() => setCopiedInviteToken(null), 3000);
    } catch {
      // fallback
    }
  };

  const handleCopyInviteCode = async (key: string, code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedInviteCodeKey(key);
      setTimeout(() => setCopiedInviteCodeKey(null), 3000);
    } catch {
      // fallback
    }
  };

  const handleResendInviteCode = async (admin: ManagedAdminItem) => {
    const key = admin.inviteToken || admin.id;
    setAdminAcctError(null);
    setAdminAcctMsg(null);
    setResendBusyToken(key);
    try {
      const res = await resendAdminInviteCode(key);
      setRevealedInviteCodes((prev) => ({
        ...prev,
        [admin.id]: true,
        [res.token]: true,
      }));
      setAdminAcctMsg(
        `New 6-digit code generated for ${res.name} (${res.email}): ${res.inviteCode} — Code expires in 24 hours.`
      );
    } catch (err) {
      setAdminAcctError(err instanceof Error ? err.message : 'Unable to generate new invite code.');
    } finally {
      setResendBusyToken(null);
    }
  };

  const handleActivateByEmailCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    if (!isValidAdminPassword(activateCodePassword)) {
      setLoginError('Password must be at least 6 characters.');
      return;
    }
    if (activateCodePassword !== activateCodeConfirm) {
      setLoginError('Passwords do not match.');
      return;
    }
    setLoginBusy(true);
    try {
      await acceptAdminInviteByEmailCode({
        email: activateCodeEmail,
        code: activateCodeValue,
        password: activateCodePassword,
        displayName: activateCodeName.trim() || undefined,
      });
      setShowActivateInviteCode(false);
      navigate(
        location.pathname === '/stanon-owner-0911' ? '/stanon-owner-0911' : '/ego-ole-owner-2026',
        { replace: true }
      );
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Invalid or expired invite code.');
    } finally {
      setLoginBusy(false);
    }
  };

  const handleDeleteInviteRow = async (token: string, email: string) => {
    setAdminAcctError(null);
    setAdminAcctMsg(null);
    setInviteDeleteBusyToken(token);
    try {
      await deleteAdminInvite(token);
      setAdminAcctMsg(`Invite for ${email} deleted.`);
    } catch (err) {
      setAdminAcctError(err instanceof Error ? err.message : 'Unable to delete admin invite.');
    } finally {
      setInviteDeleteBusyToken(null);
    }
  };

  const handleExecuteRemoveAdmin = async () => {
    if (!adminToRemove) return;
    if (adminToRemove.inviteToken) {
      if (!isAdmin) {
        setRemoveError('Only an authenticated Owner or Admin can revoke invites.');
        return;
      }
    } else if (!isAppOwner) {
      setRemoveError('Only the App Owner can remove administrators.');
      return;
    }
    if (adminToRemove.isOwner || adminToRemove.email.toLowerCase() === SUPER_ADMIN_EMAIL) {
      setRemoveError('The Owner account cannot be removed.');
      return;
    }

    setRemoveBusy(true);
    setRemoveError(null);
    try {
      if (adminToRemove.inviteToken) {
        await revokeAdminInvite(adminToRemove.inviteToken);
        setAdminAcctMsg(`Invite for ${adminToRemove.displayName} (${adminToRemove.email}) has been revoked.`);
      } else {
        await permanentlyRemoveAdmin(adminToRemove);
        setAdminAcctMsg(
          `Admin "${adminToRemove.displayName}" (${adminToRemove.phone || adminToRemove.email}) has been permanently removed and blocked until re-invited.`
        );
      }
      setAdminToRemove(null);
    } catch (err) {
      setRemoveError(err instanceof Error ? err.message : 'Unable to remove administrator.');
    } finally {
      setRemoveBusy(false);
    }
  };

  const handleCreatePhoneAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPhoneAdminError(null);
    if (!isAdmin) {
      setPhoneAdminError('Only an Owner or Admin can add a Phone Admin.');
      return;
    }
    const cleanName = phoneAdminName.trim();
    const cleanPhone = normalizeVendorPhone(phoneAdminPhone);
    const cleanSecret = phoneAdminSecret.trim();

    if (cleanName.length < 2) {
      setPhoneAdminError('Please enter Full Name (at least 2 characters).');
      return;
    }
    if (!isValidNigerianPhone(cleanPhone)) {
      setPhoneAdminError(PHONE_VALIDATION_ERROR);
      return;
    }
    if (!isValidPhoneAdminSecret(cleanSecret)) {
      setPhoneAdminError('Password / PIN must be 4 to 64 characters.');
      return;
    }

    setPhoneAdminBusy(true);
    try {
      const created = await createAdminByPhone({
        fullName: cleanName,
        phone: cleanPhone,
        password: cleanSecret,
        role: phoneAdminRole,
      });
      setPhoneAdminName('');
      setPhoneAdminPhone('');
      setPhoneAdminSecret('');
      setShowPhoneAdminSecret(false);
      setPhoneAdminError(null);
      setPhoneAdminSuccess(null);
      setAdminAcctError(null);
      setShowPhoneAdminModal(false);
      setAdminAcctMsg(
        `Admin created — Phone can now login with Phone + PIN (${created.brandName} · ${created.phone})`
      );
    } catch (err) {
      setPhoneAdminError(err instanceof Error ? err.message : 'Unable to create Phone Admin.');
    } finally {
      setPhoneAdminBusy(false);
    }
  };

  const handleTogglePhoneAdminStatus = async (admin: ManagedAdminItem) => {
    if (!isAdmin) return;
    const nextStatus = admin.status === 'active' ? 'suspended' : 'active';
    setAdminAcctError(null);
    setAdminAcctMsg(null);
    setPhoneAdminActionBusyId(admin.id);
    try {
      await adminSetVendorStatus(admin.id, nextStatus);
      setAdminAcctMsg(
        nextStatus === 'suspended'
          ? `Phone Admin "${admin.displayName}" (${admin.phone || admin.email}) has been suspended.`
          : `Phone Admin "${admin.displayName}" (${admin.phone || admin.email}) has been reactivated.`
      );
    } catch (err) {
      setAdminAcctError(err instanceof Error ? err.message : 'Unable to update Phone Admin status.');
    } finally {
      setPhoneAdminActionBusyId(null);
    }
  };

  const handleAdminPhoneLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    const cleanPhone = normalizeVendorPhone(adminLoginPhone);
    if (!isValidNigerianPhone(cleanPhone)) {
      setLoginError(PHONE_VALIDATION_ERROR);
      return;
    }
    if (!isValidPhoneAdminSecret(adminLoginPin)) {
      setLoginError('Password or PIN must be at least 4 characters.');
      return;
    }
    setLoginBusy(true);
    try {
      await signInWithPhonePin({
        phone: cleanPhone,
        pin: adminLoginPin.trim(),
        requireAdmin: true,
      });
      setAdminLoginPhone('');
      setAdminLoginPin('');
      navigate(
        location.pathname === '/stanon-owner-0911' ? '/stanon-owner-0911' : '/ego-ole-owner-2026',
        { replace: true }
      );
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Unable to log in as Admin.');
    } finally {
      setLoginBusy(false);
    }
  };

  const handleFirstTimeAdminSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    const cleanPhone = cleanDigits(setupPhone);
    if (setupName.trim().length < 2) {
      setLoginError('Please enter your Admin Name.');
      return;
    }
    if (!isValidNigerianPhone(cleanPhone)) {
      setLoginError(PHONE_VALIDATION_ERROR);
      return;
    }
    if (!isValidPin(setupPin)) {
      setLoginError('Admin PIN must be 4 digits.');
      return;
    }
    if (setupPin !== setupConfirmPin) {
      setLoginError('PINs do not match.');
      return;
    }
    setLoginBusy(true);
    try {
      await setupFirstAdminPhonePin({
        brandName: setupName,
        phone: cleanPhone,
        pin: setupPin,
        confirmPin: setupConfirmPin,
      });
      setShowFirstTimeSetup(false);
      navigate(
        location.pathname === '/stanon-owner-0911' ? '/stanon-owner-0911' : '/ego-ole-owner-2026',
        { replace: true }
      );
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Unable to complete Admin setup.');
    } finally {
      setLoginBusy(false);
    }
  };

  const handleStallApproval = async (status: 'approved' | 'rejected') => {
    if (!selectedStall) return;
    setModError(null);
    setModMsg(null);
    setModBusy(true);
    try {
      await setStallApproval(selectedStall.id, status);
      setModMsg(
        status === 'approved'
          ? `Vendor "${selectedStall.stallName}" approved.`
          : `Vendor "${selectedStall.stallName}" rejected and hidden from buyers.`
      );
    } catch (err) {
      setModError(err instanceof Error ? err.message : 'Unable to update approval status.');
    } finally {
      setModBusy(false);
    }
  };

  const handleTogglePictureHidden = async () => {
    if (!selectedStall) return;
    setModError(null);
    setModMsg(null);
    setModBusy(true);
    const nextHidden = !selectedStall.pictureHidden;
    try {
      await setStallPictureHidden(selectedStall.id, nextHidden);
      setModMsg(
        nextHidden
          ? `Bad picture hidden on "${selectedStall.stallName}".`
          : `Picture restored on "${selectedStall.stallName}".`
      );
    } catch (err) {
      setModError(err instanceof Error ? err.message : 'Unable to update picture visibility.');
    } finally {
      setModBusy(false);
    }
  };

  const handleToggleStallSuspended = async (stall: Stall) => {
    setModError(null);
    setModMsg(null);
    setVendorError(null);
    setVendorMsg(null);
    const nextSuspended = stall.status !== 'suspended' && stall.isActive !== false;
    setModBusy(true);
    setVendorBusy(true);
    try {
      await adminSetStallSuspended(stall.id, nextSuspended);
      const feedback = nextSuspended
        ? `"${stall.stallName}" suspended and hidden from buyers.`
        : `"${stall.stallName}" reactivated and live for buyers.`;
      setModMsg(feedback);
      setVendorMsg(feedback);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to update stall status.';
      setModError(msg);
      setVendorError(msg);
    } finally {
      setModBusy(false);
      setVendorBusy(false);
    }
  };

  const handleConfirmDeleteStall = async () => {
    if (!deleteTargetStall) return;
    const targetId = deleteTargetStall.id;
    setModError(null);
    setModMsg(null);
    setVendorError(null);
    setVendorMsg(null);
    setDeleteBusy(true);
    try {
      await adminDeleteStall(targetId);
      setDeleteTargetStall(null);
      if (selectedStallId === targetId) {
        const remaining = stalls.find((s) => s.id !== targetId);
        setSelectedStallId(remaining ? remaining.id : '');
      }
      setModMsg('Stall deleted');
      setVendorMsg('Stall deleted');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to delete stall.';
      setModError(msg);
      setVendorError(msg);
    } finally {
      setDeleteBusy(false);
    }
  };

  const handleConfirmDeleteVendor = async () => {
    if (!deleteTargetVendor) return;
    const targetVendor = deleteTargetVendor;
    setVendorError(null);
    setVendorMsg(null);
    setDeleteVendorError(null);
    setDeleteVendorBusy(true);
    try {
      await adminDeleteVendor(targetVendor.id);
      setDeleteTargetVendor(null);
      setDeleteVendorError(null);
      setVendorMsg(
        `Vendor deleted: "${targetVendor.brandName}" (${targetVendor.phone}), their stall(s), and products were permanently deleted from Supabase.`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to delete vendor from Supabase.';
      setDeleteVendorError(msg);
      setVendorError(msg);
    } finally {
      setDeleteVendorBusy(false);
    }
  };

  const handleToggleProductHidden = async (stallItemId: string, currentlyHidden: boolean) => {
    setModError(null);
    setModMsg(null);
    setModBusy(true);
    try {
      await setStallItemHidden(stallItemId, !currentlyHidden);
      setModMsg(
        !currentlyHidden
          ? 'Product unpublished (hidden from buyers).'
          : 'Product published (visible to buyers).'
      );
    } catch (err) {
      setModError(err instanceof Error ? err.message : 'Unable to update product visibility.');
    } finally {
      setModBusy(false);
    }
  };

  const handleAdminReplaceProductPhoto = async (
    stallItemId: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setModError(null);
    setModMsg(null);
    setModBusy(true);
    try {
      const compressed = await compressImageForStorageUpload(file, 'product');
      const publicUrl = await uploadProductImageToStorage(compressed.blob, stallItemId, 'main');
      await adminUpdateProductPhoto(stallItemId, publicUrl);
      setModMsg('Saved Successfully');
    } catch (err) {
      setModError(formatUploadErrorMessage(err));
    } finally {
      setModBusy(false);
    }
  };

  const handleAdminDeleteProductPhoto = async (stallItemId: string) => {
    setModError(null);
    setModMsg(null);
    setModBusy(true);
    try {
      await adminUpdateProductPhoto(stallItemId, '');
      setModMsg('Product picture deleted.');
    } catch (err) {
      setModError(err instanceof Error ? err.message : 'Unable to delete product picture.');
    } finally {
      setModBusy(false);
    }
  };

  const openAdminProductEdit = (item: StallItem) => {
    if (editingProductId === item.id) {
      setEditingProductId(null);
      return;
    }
    const bounds = getEffectivePriceBounds(item);
    setEditingProductId(item.id);
    setEditProductName(item.itemName);
    setEditProductUnit(item.unit);
    setEditProductCategory(item.category);
    setEditProductDescription(item.description || '');
    setEditProductInStock(item.inStock !== false);
    if (bounds.mode === 'variants' && bounds.variants.length > 0) {
      setEditProductPricingMode('variants');
      setEditProductPrice(bounds.minPrice > 0 ? String(bounds.minPrice) : '');
    } else {
      setEditProductPricingMode('single');
      setEditProductPrice(bounds.minPrice > 0 ? String(bounds.minPrice) : '');
    }
    setModError(null);
    setModMsg(null);
  };

  const openManageProductsForStall = (stall: Stall, autoOpenAdd = true) => {
    setShowCreateStallForm(false);
    setEditingStallId(null);
    setSelectedStallId(stall.id);
    setModMsg(null);
    setModError(null);
    if (stall.categories?.[0]) {
      setNewProductCategory(stall.categories[0]);
    }
    if (autoOpenAdd) {
      setShowAddProductForm(true);
    }
    setPendingScrollToManageProducts(true);
  };

  const handleNewProductPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !selectedStall) return;
    setModError(null);
    setModMsg(null);
    setNewProductPhotoUploading(true);
    try {
      const compressed = await compressImageForStorageUpload(file, 'product');
      const draftId = `si_admin_${makeSafeId(selectedStall.id).slice(0, 16)}_${Date.now().toString(36)}`;
      const publicUrl = await uploadProductImageToStorage(compressed.blob, draftId, 'main');
      setNewProductPhoto(publicUrl);
      setModMsg('Product photo uploaded. Click "Save Product" to publish it.');
    } catch (err) {
      setModError(formatUploadErrorMessage(err));
    } finally {
      setNewProductPhotoUploading(false);
    }
  };

  const handleAdminAddProductSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStall) return;
    if (addProductLockRef.current || addProductBusy) return;
    const cleanName = newProductName.trim();
    if (cleanName.length < 2) {
      setModError('Please enter a product name (at least 2 characters).');
      return;
    }
    const numericPrice = Math.round(Number(newProductPrice));
    if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
      setModError('Please enter a valid price in NGN above 0.');
      return;
    }
    const cleanCategory = newProductCategory.trim() || selectedStall.categories?.[0] || 'Foodstuff';
    const cleanUnit = newProductUnit.trim() || 'unit';

    addProductLockRef.current = true;
    setModError(null);
    setModMsg(null);
    setAddProductBusy(true);
    try {
      await saveStallItem({
        stallId: selectedStall.id,
        itemName: cleanName,
        category: cleanCategory,
        unit: cleanUnit,
        price: numericPrice,
        previousPrice: numericPrice,
        priceVaries: false,
        pricingMode: 'single',
        minPrice: numericPrice,
        maxPrice: numericPrice,
        inStock: true,
        qty: 10,
        photo: newProductPhoto.trim(),
        description: newProductDescription.trim() || undefined,
        availableDays: [selectedStall.marketDay || 'Eke', 'Orie', 'Afor', 'Nkwo'].filter(
          (v, idx, arr) => arr.indexOf(v) === idx
        ) as typeof selectedStall.marketDay[],
        hiddenByAdmin: !newProductPublished,
      });
      setNewProductName('');
      setNewProductPrice('');
      setNewProductDescription('');
      setNewProductUnit('unit');
      setNewProductPhoto('');
      setNewProductPublished(true);
      setModMsg(
        `"${cleanName}" (${formatNaira(numericPrice)}) added to ${selectedStall.stallName}${
          newProductPublished ? ' and published to buyers immediately.' : ' as unpublished draft.'
        }`
      );
    } catch (err) {
      setModError(err instanceof Error ? err.message : 'Unable to add product.');
    } finally {
      addProductLockRef.current = false;
      setAddProductBusy(false);
    }
  };

  const handleSaveAdminProductEdit = async (item: StallItem) => {
    const cleanName = editProductName.trim();
    if (cleanName.length < 2) {
      setModError('Product name must be at least 2 characters.');
      return;
    }

    let nextPrice = 0;
    let nextMax = 0;
    let nextMode: ProductPricingMode = 'single';
    let nextVaries = false;
    let nextVariants = item.priceVariants || [];

    if (editProductPricingMode === 'variants' && nextVariants.length > 0) {
      const bounds = getEffectivePriceBounds(item);
      nextPrice = bounds.minPrice;
      nextMax = bounds.maxPrice;
      nextMode = 'variants';
      nextVaries = true;
    } else {
      const numericPrice = Math.round(Number(editProductPrice));
      if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
        setModError(MISSING_PRICE_ERROR_MSG);
        return;
      }
      nextPrice = numericPrice;
      nextMax = numericPrice;
      nextMode = 'single';
      nextVaries = false;
      nextVariants = [];
    }

    setModError(null);
    setModMsg(null);
    setModBusy(true);
    try {
      await saveStallItem({
        stallItemId: item.id,
        stallId: item.stallId,
        itemId: item.itemId,
        itemName: cleanName,
        category: editProductCategory.trim() || item.category,
        unit: editProductUnit.trim() || item.unit,
        price: nextPrice,
        previousPrice: item.previousPrice > 0 ? item.previousPrice : nextPrice,
        priceVaries: nextVaries,
        pricingMode: nextMode,
        minPrice: nextPrice,
        maxPrice: nextMax,
        priceRangeNote: '',
        priceVariants: nextVariants,
        inStock: editProductInStock,
        qty: editProductInStock ? Math.max(1, item.qty || 1) : 0,
        photo: item.photo,
        extraPhotos: item.extraPhotos,
        tags: item.tags,
        description: editProductDescription.trim() || undefined,
        availableDays: item.availableDays,
      });
      setEditingProductId(null);
      setModMsg(`"${cleanName}" updated.`);
    } catch (err) {
      setModError(err instanceof Error ? err.message : 'Unable to update product.');
    } finally {
      setModBusy(false);
    }
  };

  const handleConfirmDeleteProduct = async () => {
    if (!deleteTargetProduct) return;
    setModError(null);
    setModMsg(null);
    setDeleteProductBusy(true);
    try {
      await deleteVendorStallItem(deleteTargetProduct.id);
      if (editingProductId === deleteTargetProduct.id) {
        setEditingProductId(null);
      }
      setDeleteTargetProduct(null);
      setModMsg('Product deleted from stall.');
    } catch (err) {
      setModError(err instanceof Error ? err.message : 'Unable to delete product.');
    } finally {
      setDeleteProductBusy(false);
    }
  };

  const toggleMergeSelection = (catName: string) => {
    setSelectedForMerge((prev) => {
      const exists = prev.includes(catName);
      const next = exists ? prev.filter((c) => c !== catName) : [...prev, catName];
      if (!mergeTarget && next.length > 0) {
        setMergeTarget(next[0]);
      }
      return next;
    });
  };

  const handleApprove = async (name: string) => {
    setCatError(null);
    setCatMsg(null);
    setCatBusy(true);
    try {
      await approveCategory(name);
      setCatMsg(`"${name}" approved as an Official Category.`);
    } catch (err) {
      setCatError(err instanceof Error ? err.message : 'Unable to approve category.');
    } finally {
      setCatBusy(false);
    }
  };

  const handleRenameSubmit = async (oldName: string) => {
    const trimmed = renameDraft.trim();
    if (trimmed.length < 2) {
      setCatError('New category name must be at least 2 characters.');
      return;
    }
    setCatError(null);
    setCatMsg(null);
    setCatBusy(true);
    try {
      await renameCategory(oldName, trimmed);
      setCatMsg(`Renamed "${oldName}" to "${trimmed}" across stalls and products.`);
      setRenamingKey(null);
      setRenameDraft('');
    } catch (err) {
      setCatError(err instanceof Error ? err.message : 'Unable to rename category.');
    } finally {
      setCatBusy(false);
    }
  };

  const handleMergeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = mergeTarget.trim();
    if (selectedForMerge.length < 1 || target.length < 2) {
      setCatError('Select at least 1 category to merge and enter a target category name.');
      return;
    }
    setCatError(null);
    setCatMsg(null);
    setCatBusy(true);
    try {
      await mergeCategories(selectedForMerge, target);
      setCatMsg(`Merged ${selectedForMerge.join(' + ')} into "${target}".`);
      setSelectedForMerge([]);
      setMergeTarget('');
    } catch (err) {
      setCatError(err instanceof Error ? err.message : 'Unable to merge categories.');
    } finally {
      setCatBusy(false);
    }
  };

  const handleResetPinSubmit = async (vendorId: string, brandName: string, phone: string) => {
    setVendorError(null);
    setVendorMsg(null);
    if (!isValidPin(newPinDraft)) {
      setVendorError('New PIN must be exactly 4 digits.');
      return;
    }
    setVendorBusy(true);
    try {
      await adminResetVendorPin(vendorId, newPinDraft);
      setVendorMsg(`PIN reset for ${brandName} (${phone}). They can now log in with the new 4-digit PIN.`);
      setResettingVendorId(null);
      setNewPinDraft('');
    } catch (err) {
      setVendorError(err instanceof Error ? err.message : 'Unable to reset vendor PIN.');
    } finally {
      setVendorBusy(false);
    }
  };

  const openCreateStallForVendor = () => {
    setActiveTab('stalls');
    setEditingStallId(null);
    setShowCreateStallForm(true);
    setStallFormError(null);
    setModMsg(null);
    setModError(null);

    // Every field starts completely empty — no vendor or stall preloaded
    setStallFormVendorName('');
    setStallFormName('');
    setStallFormPhone('');
    setStallFormCategory('');
    setStallFormState('');
    setStallFormLga('');
    setStallFormTown('');
    setStallFormCustomTown('');
    setStallFormMarketId('');
    setStallFormStallNumber('');
    setStallFormShopType('');
    setStallFormOpeningHours('');
    setStallFormCustomLocation('');
    setStallFormDescription('');
    setSelectedVendorPlanId('');
    setOriginalEditingPlanId('');
    setOriginalEditingPlanName('');
    setOriginalEditingPlanStartedAt(undefined);
    setOriginalEditingPlanExpiresAt(undefined);
    setStallFormCoverImage('');
    setStallFormProfileImage('');
    setStallFormBankName('');
    setStallFormAccountNumber('');
    setStallFormAccountName('');
    setStallFormDeliveryConfig(EMPTY_SOUTH_EAST_DELIVERY_VALUE);
  };

  const openEditStallForm = (stall: Stall) => {
    if (!isAdmin && !isAppOwner) return;
    setActiveTab('stalls');
    setSelectedStallId(stall.id);
    setEditingStallId(stall.id);
    setShowCreateStallForm(true);
    setStallFormError(null);
    setModMsg(null);
    setModError(null);

    const linkedMarket = markets.find((m) => m.id === stall.marketId);
    const stallState: SEState =
      stall.state && SE_STATES_IN_ORDER.includes(stall.state)
        ? stall.state
        : linkedMarket?.state || 'Anambra';
    const stateLgas = STATE_LGAS[stallState] || [];
    const candidateLga = (stall.lga || linkedMarket?.lga || '').trim();
    const resolvedLga =
      stateLgas.find((l) => l.toLowerCase() === candidateLga.toLowerCase()) ||
      stateLgas[0] ||
      '';

    const availableTowns = resolvedLga
      ? getTownsForStateAndLga(stallState, resolvedLga, markets)
      : [];
    const rawTown = (stall.town || stall.townOrMarket || linkedMarket?.town || '').trim();
    const matchedTown = availableTowns.find((t) => t.toLowerCase() === rawTown.toLowerCase());

    const locType = getEffectiveStallLocationType(stall);
    let resolvedMarketId = '';
    let resolvedCustomLoc = '';
    if (locType === 'online_only' || stall.stallLocationType === 'online') {
      resolvedMarketId = '__online_stall__';
      resolvedCustomLoc = stall.customLocation || stall.areaName || stall.marketName || rawTown || 'Online Delivery';
    } else if (locType === 'home_shop' || stall.isHomeBased) {
      resolvedMarketId = '__home_shop__';
      resolvedCustomLoc = stall.customLocation || stall.areaName || stall.marketName || rawTown || 'Home Shop';
    } else if (stall.marketId && markets.some((m) => m.id === stall.marketId)) {
      resolvedMarketId = stall.marketId;
      resolvedCustomLoc = stall.customLocation || '';
    } else {
      resolvedMarketId = '__other_market__';
      resolvedCustomLoc = stall.customLocation || stall.marketName || stall.areaName || rawTown || '';
    }

    const matchedVendor = vendors.find(
      (v) => v.role !== 'admin' && (v.id === stall.vendorId || v.id === stall.ownerId)
    );
    const ownerIds = new Set(
      [matchedVendor?.id, stall.vendorId, stall.ownerId].filter((id): id is string => Boolean(id))
    );
    const matchedVendorSub =
      vendorPlans.find((vp) => ownerIds.has(vp.ownerId) && vp.status === 'active') ||
      vendorPlans.find((vp) => ownerIds.has(vp.ownerId));
    const toTs = (val: unknown): number => {
      if (typeof val === 'number' && Number.isFinite(val)) return val;
      if (typeof val === 'string') {
        const parsed = Date.parse(val);
        return Number.isFinite(parsed) ? parsed : 0;
      }
      return 0;
    };
    const latestApprovedPayment =
      planPayments
        .filter((p) => p.status === 'approved' && ownerIds.has(p.vendorId))
        .sort((a, b) => toTs(b.createdAt) - toTs(a.createdAt))[0] || null;
    const latestVendorRequest =
      vendorRequests
        .filter(
          (r) =>
            r.linkedStallId === stall.id || (r.vendorId && ownerIds.has(r.vendorId))
        )
        .sort((a, b) => toTs(b.createdAt) - toTs(a.createdAt))[0] || null;
    const resolvedBest = resolveBestVendorPlan({
      vendor: matchedVendor,
      vendorPlan: matchedVendorSub,
      stall,
      fallbackPlanId: latestApprovedPayment?.planId || latestVendorRequest?.planId,
      fallbackPlanName: latestApprovedPayment?.planName || latestVendorRequest?.planName,
      fallbackPlanExpiresAt:
        latestApprovedPayment && latestApprovedPayment.durationHours > 0
          ? (toTs(latestApprovedPayment.createdAt) || Date.now()) +
            latestApprovedPayment.durationHours * 3600000
          : undefined,
      plansCatalog: vendorPlanDefinitions,
    });
    const resolvedPlan = resolvedBest.planId;
    const resolvedPlanName = resolvedBest.plan.name;
    const resolvedPlanStartedAt = resolvedBest.startedAt || stall.planStartedAt || undefined;
    const resolvedPlanExpiresAt = resolvedBest.expiresAt || undefined;

    const safeAcct = cleanAccountDigits(stall.accountNumber);
    const hasOwnBank = Boolean(
      safeAcct && !isOwnerSafePayAccount(safeAcct, paymentSettings.accountNumber)
    );

    const offersDeliv = stallOffersDelivery(stall);
    const inMktEnabled = Boolean(stall.deliveryInMarketEnabled);
    const inTownEnabled = Boolean(stall.deliveryInTownEnabled);
    const inLgaEnabled = Boolean(stall.deliveryInLgaEnabled);
    const inStateEnabled = Boolean(stall.deliveryInStateEnabled);
    const inSeEnabled = Boolean(stall.deliveryOtherSEEnabled);
    const fallbackFee =
      typeof stall.deliveryFee === 'number' && stall.deliveryFee > 0 ? String(stall.deliveryFee) : '';

    setStallFormVendorName(stall.vendorName || matchedVendor?.fullName || '');
    setStallFormName(
      stall.brandName || (stall.stallName && stall.stallName !== stall.vendorName ? stall.stallName : stall.stallName || '')
    );
    setStallFormPhone(cleanDigits(stall.phone || matchedVendor?.phone || '').slice(0, 15));
    setStallFormCategory(stall.categories?.[0] || '');
    setStallFormState(stallState);
    setStallFormLga(resolvedLga);
    if (matchedTown) {
      setStallFormTown(matchedTown);
      setStallFormCustomTown('');
    } else if (rawTown) {
      setStallFormTown('__other_town__');
      setStallFormCustomTown(rawTown);
    } else if (availableTowns.length > 0) {
      setStallFormTown(availableTowns[0]);
      setStallFormCustomTown('');
    } else {
      setStallFormTown('');
      setStallFormCustomTown('');
    }
    setStallFormMarketId(resolvedMarketId);
    setStallFormCustomLocation(resolvedCustomLoc);
    setStallFormStallNumber(stall.stallNumber || '');
    setStallFormShopType(stall.shopType || '');
    setStallFormOpeningHours(stall.openingHours || '');
    setStallFormDescription(stall.description || '');
    setSelectedVendorPlanId(resolvedPlan);
    setOriginalEditingPlanId(resolvedPlan);
    setOriginalEditingPlanName(resolvedPlanName);
    setOriginalEditingPlanStartedAt(resolvedPlanStartedAt);
    setOriginalEditingPlanExpiresAt(resolvedPlanExpiresAt);
    setStallFormCoverImage(stall.image || '');
    setStallFormProfileImage(stall.profileImage || '');
    setStallFormBankName(hasOwnBank ? stall.bankName || '' : '');
    setStallFormAccountNumber(hasOwnBank ? safeAcct : '');
    setStallFormAccountName(hasOwnBank ? stall.accountName || '' : '');
    setStallFormDeliveryConfig({
      targetAudienceArea: stall.targetAudienceArea || 'market_only',
      offersDelivery: offersDeliv,
      deliveryInMarketEnabled: inMktEnabled,
      deliveryInMarketFee:
        typeof stall.deliveryInMarketFee === 'number' && (inMktEnabled || stall.deliveryInMarketFee > 0)
          ? String(stall.deliveryInMarketFee)
          : inMktEnabled
            ? fallbackFee
            : '',
      deliveryInTownEnabled: inTownEnabled,
      deliveryInTownFee:
        typeof stall.deliveryInTownFee === 'number' && (inTownEnabled || stall.deliveryInTownFee > 0)
          ? String(stall.deliveryInTownFee)
          : '',
      deliveryInLgaEnabled: inLgaEnabled,
      deliveryInLgaFee:
        typeof stall.deliveryInLgaFee === 'number' && (inLgaEnabled || stall.deliveryInLgaFee > 0)
          ? String(stall.deliveryInLgaFee)
          : '',
      deliveryInStateEnabled: inStateEnabled,
      deliveryInStateFee:
        typeof stall.deliveryInStateFee === 'number' && (inStateEnabled || stall.deliveryInStateFee > 0)
          ? String(stall.deliveryInStateFee)
          : '',
      deliveryOtherSEEnabled: inSeEnabled,
      deliveryOtherSEFee:
        typeof stall.deliveryOtherSEFee === 'number' && (inSeEnabled || stall.deliveryOtherSEFee > 0)
          ? String(stall.deliveryOtherSEFee)
          : '',
      deliveryAreas: stall.deliveryAreas || '',
      estimatedDeliveryTime: stall.estimatedDeliveryTime || '',
      deliveryNote: stall.deliveryNote || '',
    });
  };

  const handleAdminCreateStallSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStallFormError(null);
    setModError(null);
    setModMsg(null);

    const isEditing = Boolean(editingStallId);
    const editingTargetStall = isEditing
      ? stalls.find((s) => s.id === editingStallId)
      : undefined;

    if (!isAdmin && !isAppOwner) {
      setStallFormError('Only Owner or Admin can create or edit stalls here.');
      return;
    }
    if (isEditing && !editingTargetStall) {
      setStallFormError('The stall you are editing could not be found.');
      return;
    }

    const cleanVendorName = stallFormVendorName.trim();
    const rawBrandOrStall = stallFormName.trim();
    const cleanStallName = rawBrandOrStall || cleanVendorName;
    const cleanPhone = normalizeVendorPhone(stallFormPhone);
    const cleanCategory = stallFormCategory.trim();
    const cleanStallNumber = stallFormStallNumber.trim();
    const cleanOpeningHours = stallFormOpeningHours.trim();
    const chosenState = stallFormState;
    const chosenLga = stallFormLga.trim();
    const effectiveTown =
      stallFormTown === '__other_town__' ? stallFormCustomTown.trim() : stallFormTown.trim();
    const isOnlineStallSelection = stallFormMarketId === '__online_stall__';
    const isHomeShopSelection = stallFormMarketId === '__home_shop__';
    const isOtherMarketSelection = stallFormMarketId === '__other_market__';
    const cleanCustomLocation = stallFormCustomLocation.trim();
    const chosenMarketId =
      isOnlineStallSelection || isHomeShopSelection || isOtherMarketSelection
        ? ''
        : stallFormMarketId.trim();

    if (!cleanVendorName || cleanVendorName.length < 2) {
      setStallFormError('Vendor Name is required.');
      return;
    }
    if (isInvalidDisplayName(cleanVendorName)) {
      setStallFormError('Vendor Name cannot be an email address or phone number.');
      return;
    }
    if (rawBrandOrStall && isInvalidDisplayName(rawBrandOrStall)) {
      setStallFormError('Brand Name cannot be an email address or phone number.');
      return;
    }
    if (!isValidTenPlusPhone(cleanPhone)) {
      setStallFormError(PHONE_VALIDATION_ERROR);
      return;
    }
    if (!isEditing && !cleanCategory) {
      setStallFormError('Please select a Business Category.');
      return;
    }
    if (!chosenState) {
      setStallFormError('Please select a South East State.');
      return;
    }
    if (!chosenLga) {
      setStallFormError('Please select an LGA for the selected State.');
      return;
    }
    if (!effectiveTown) {
      setStallFormError('Please select or enter a Town for this LGA.');
      return;
    }
    if (!stallFormMarketId.trim()) {
      setStallFormError('Please select a Market, Home Shop, Online Stall, or Other Market.');
      return;
    }
    if ((isOnlineStallSelection || isOtherMarketSelection || isHomeShopSelection) && cleanCustomLocation.length < 3) {
      setStallFormError('Custom Location / Street Address is required for Home Shop, Online Stall, or Other Market.');
      return;
    }
    if (!stallFormDeliveryConfig.targetAudienceArea) {
      setStallFormError('Please select a Target Audience Area.');
      return;
    }
    if (
      !isEditing &&
      stallFormDeliveryConfig.offersDelivery &&
      !stallFormDeliveryConfig.deliveryInMarketEnabled &&
      !stallFormDeliveryConfig.deliveryInTownEnabled &&
      !stallFormDeliveryConfig.deliveryInLgaEnabled &&
      !stallFormDeliveryConfig.deliveryInStateEnabled &&
      !stallFormDeliveryConfig.deliveryOtherSEEnabled
    ) {
      setStallFormError('Please enable at least one Delivery Coverage option.');
      return;
    }
    const existingEditingPlanId = (
      originalEditingPlanId ||
      editingTargetStall?.planId ||
      editingTargetStall?.plan ||
      ''
    ).trim();
    const chosenPlanTrimmed = selectedVendorPlanId.trim();
    const didChangePlan = isEditing
      ? Boolean(chosenPlanTrimmed && chosenPlanTrimmed !== existingEditingPlanId)
      : Boolean(chosenPlanTrimmed);
    const effectivePlanId = isEditing
      ? didChangePlan
        ? chosenPlanTrimmed
        : ''
      : chosenPlanTrimmed;
    if (!isEditing && !effectivePlanId) {
      setStallFormError('Please select a Vendor Plan.');
      return;
    }

    const marketLabelForDesc = isOnlineStallSelection
      ? cleanCustomLocation
      : isOtherMarketSelection
        ? cleanCustomLocation
        : isHomeShopSelection
          ? `Home Shop (${effectiveTown})`
          : markets.find((m) => m.id === chosenMarketId)?.name || effectiveTown;

    const cleanBankName = stallFormBankName.trim();
    const cleanAcctNum = cleanAccountDigits(stallFormAccountNumber);
    const cleanAcctName = stallFormAccountName.trim();
    if (cleanAcctNum && isOwnerSafePayAccount(cleanAcctNum, paymentSettings.accountNumber)) {
      setStallFormError("Enter the vendor's own account number, not the EGO OLE SafePay account.");
      return;
    }
    if ((cleanBankName || cleanAcctNum || cleanAcctName) && (!cleanBankName || cleanAcctNum.length < 10 || !cleanAcctName)) {
      setStallFormError('To save Vendor Bank Details, fill Bank Name, 10+ digit Account Number, and Account Name (or clear all three).');
      return;
    }

    // Prevent duplicating any OTHER existing stall (skip the exact stall currently being edited)
    const candidateNameLower = cleanStallName.toLowerCase();
    const candidateVendorLower = cleanVendorName.toLowerCase();
    const candidateMarketLower = marketLabelForDesc.trim().toLowerCase();
    const candidateStallNumLower = cleanStallNumber.toLowerCase();
    const duplicateExisting = stalls.find((s) => {
      if (isEditing && s.id === editingStallId) return false;
      if (s.isDeleted || s.status === 'archived') return false;
      const sNameLower = (s.stallName || '').trim().toLowerCase();
      const sVendorLower = (s.vendorName || '').trim().toLowerCase();
      const sPhoneNorm = normalizeVendorPhone(s.phone || '');
      const sMarketMatch =
        (chosenMarketId && s.marketId === chosenMarketId) ||
        (candidateMarketLower && (s.marketName || '').trim().toLowerCase() === candidateMarketLower);
      const sNumLower = (s.stallNumber || '').trim().toLowerCase();
      if (sNameLower === candidateNameLower && (sMarketMatch || sPhoneNorm === cleanPhone)) {
        return true;
      }
      if (sPhoneNorm === cleanPhone && sMarketMatch && (sVendorLower === candidateVendorLower || (candidateStallNumLower && sNumLower === candidateStallNumLower))) {
        return true;
      }
      return false;
    });
    if (duplicateExisting) {
      setStallFormError(
        `Duplicate stall blocked: "${duplicateExisting.stallName}" already exists (${duplicateExisting.marketName}). Please enter unique store details.`
      );
      return;
    }

    setStallFormBusy(true);
    try {
      const existingVendorByPhone = vendors.find(
        (v) => v.role !== 'admin' && normalizeVendorPhone(v.phone) === cleanPhone
      );
      const currentEditingVendorId =
        editingTargetStall?.vendorId || editingTargetStall?.ownerId || '';

      if (
        !isEditing &&
        existingVendorByPhone &&
        (existingVendorByPhone.fullName || '').trim().toLowerCase() !== candidateVendorLower
      ) {
        setStallFormError(
          `Phone number ${cleanPhone} is already registered to another vendor (${getSafeVendorDisplayName(existingVendorByPhone)}). Use a new phone number for this vendor.`
        );
        setStallFormBusy(false);
        return;
      }

      if (
        isEditing &&
        existingVendorByPhone &&
        currentEditingVendorId &&
        existingVendorByPhone.id !== currentEditingVendorId &&
        (existingVendorByPhone.fullName || '').trim().toLowerCase() !== candidateVendorLower
      ) {
        setStallFormError(
          `Phone number ${cleanPhone} already belongs to another vendor (${getSafeVendorDisplayName(existingVendorByPhone)}).`
        );
        setStallFormBusy(false);
        return;
      }

      let targetVendorId = isEditing
        ? currentEditingVendorId || existingVendorByPhone?.id || ''
        : existingVendorByPhone?.id || '';
      let generatedPinNote = '';

      if (!targetVendorId) {
        const createdVendor = await adminCreateVendorAccount({
          fullName: cleanVendorName,
          brandName: rawBrandOrStall || undefined,
          phone: cleanPhone,
          whatsapp: cleanPhone,
          marketId: chosenMarketId || undefined,
          planId: effectivePlanId,
        });
        targetVendorId = createdVendor.id;
        if (createdVendor.generatedPin) {
          generatedPinNote = ` Login PIN: ${createdVendor.generatedPin}.`;
        }
      } else if (isEditing) {
        // Keep linked vendor profile aligned when edited by Admin if record exists in vendors list
        const linkedVendor = vendors.find((v) => v.id === targetVendorId && v.role !== 'admin');
        if (linkedVendor) {
          try {
            await adminUpdateVendorDetails({
              vendorId: linkedVendor.id,
              fullName: cleanVendorName,
              brandName: rawBrandOrStall || cleanVendorName,
              phone: cleanPhone,
            });
          } catch {
            // Non-fatal: stall update continues even if vendor directory sync hits duplicate phone/name rule
          }
        }
      }

      const dCfg = stallFormDeliveryConfig;
      const feeMarket = dCfg.deliveryInMarketEnabled
        ? Math.max(0, Math.round(Number(dCfg.deliveryInMarketFee) || 0))
        : 0;
      const feeTown = dCfg.deliveryInTownEnabled
        ? Math.max(0, Math.round(Number(dCfg.deliveryInTownFee) || 0))
        : 0;
      const feeLga = dCfg.deliveryInLgaEnabled
        ? Math.max(0, Math.round(Number(dCfg.deliveryInLgaFee) || 0))
        : 0;
      const feeState = dCfg.deliveryInStateEnabled
        ? Math.max(0, Math.round(Number(dCfg.deliveryInStateFee) || 0))
        : 0;
      const feeAllSe = dCfg.deliveryOtherSEEnabled
        ? Math.max(0, Math.round(Number(dCfg.deliveryOtherSEFee) || 0))
        : 0;
      const activeTierFees = [
        dCfg.deliveryInMarketEnabled ? feeMarket : null,
        dCfg.deliveryInTownEnabled ? feeTown : null,
        dCfg.deliveryInLgaEnabled ? feeLga : null,
        dCfg.deliveryInStateEnabled ? feeState : null,
        dCfg.deliveryOtherSEEnabled ? feeAllSe : null,
      ].filter((f): f is number => f !== null);
      const primaryDeliveryFee =
        dCfg.offersDelivery && activeTierFees.length > 0 ? Math.min(...activeTierFees) : 0;

      const cleanDeliveryAreas = dCfg.offersDelivery ? (dCfg.deliveryAreas || '').trim() : '';
      const cleanEstimatedTime = dCfg.offersDelivery
        ? (dCfg.estimatedDeliveryTime || '').trim()
        : '';
      const builtDeliveryNote = dCfg.offersDelivery
        ? [
            cleanDeliveryAreas ? `Areas: ${cleanDeliveryAreas}` : '',
            cleanEstimatedTime ? `Est. delivery: ${cleanEstimatedTime}` : '',
          ]
            .filter(Boolean)
            .join(' · ')
        : '';

      const savedStallId = await saveVendorStall({
        stallId: isEditing ? editingStallId || undefined : undefined,
        targetVendorId,
        vendorName: cleanVendorName,
        stallName: cleanStallName,
        phone: cleanPhone,
        marketId: isHomeShopSelection
          ? '__home_shop__'
          : isOnlineStallSelection
            ? '__online_stall__'
            : isOtherMarketSelection
              ? '__other_market__'
              : chosenMarketId,
        customState: chosenState,
        customLga: chosenLga,
        town: effectiveTown,
        townOrMarket: effectiveTown,
        targetAudienceArea: dCfg.targetAudienceArea || undefined,
        stallLocationType: isOnlineStallSelection
          ? 'online'
          : isOtherMarketSelection
            ? 'other'
            : 'physical',
        locationType: isOnlineStallSelection
          ? 'online_only'
          : isHomeShopSelection || stallFormShopType === 'Home-Based'
            ? 'home_shop'
            : 'in_market',
        isHomeBased: isHomeShopSelection || stallFormShopType === 'Home-Based',
        shopType: stallFormShopType || (isOnlineStallSelection ? 'Online Vendor' : undefined),
        stallNumber: cleanStallNumber || undefined,
        openingHours: cleanOpeningHours,
        customLocation:
          isOnlineStallSelection || isOtherMarketSelection || isHomeShopSelection
            ? cleanCustomLocation
            : undefined,
        areaName:
          isOnlineStallSelection || isOtherMarketSelection || isHomeShopSelection
            ? cleanCustomLocation
            : cleanStallNumber || effectiveTown || undefined,
        image: stallFormCoverImage.trim(),
        profileImage: isEditing ? stallFormProfileImage.trim() : stallFormProfileImage.trim() || undefined,
        description:
          stallFormDescription.trim() ||
          (isOnlineStallSelection
            ? `${cleanStallName} — Online Stall (${cleanCustomLocation}).`
            : `Fresh goods from ${cleanStallName} in ${effectiveTown}, ${chosenState}.`),
        categories: cleanCategory
          ? [cleanCategory]
          : isEditing
            ? editingTargetStall?.categories || []
            : [],
        planId: effectivePlanId || undefined,
        changePlan: isEditing ? didChangePlan : undefined,
        bankName: cleanBankName,
        accountNumber: cleanAcctNum,
        accountName: cleanAcctName,
        offersDelivery: dCfg.offersDelivery,
        deliveryFee: primaryDeliveryFee,
        deliveryAreas: cleanDeliveryAreas || undefined,
        estimatedDeliveryTime: cleanEstimatedTime || undefined,
        deliveryInMarketEnabled: dCfg.offersDelivery && dCfg.deliveryInMarketEnabled,
        deliveryInMarketFee: feeMarket,
        deliveryInTownEnabled: dCfg.offersDelivery && dCfg.deliveryInTownEnabled,
        deliveryInTownFee: feeTown,
        deliveryInLgaEnabled: dCfg.offersDelivery && dCfg.deliveryInLgaEnabled,
        deliveryInLgaFee: feeLga,
        deliveryInStateEnabled: dCfg.offersDelivery && dCfg.deliveryInStateEnabled,
        deliveryInStateFee: feeState,
        deliveryOtherSEEnabled: dCfg.offersDelivery && dCfg.deliveryOtherSEEnabled,
        deliveryOtherSEFee: feeAllSe,
        deliveryNote: builtDeliveryNote,
      });

      setSelectedStallId(savedStallId);
      setEditingStallId(null);
      setShowCreateStallForm(false);
      setModMsg(
        isEditing
          ? `Stall "${cleanStallName}" updated successfully in place — changes are live on the customer stall page immediately.`
          : `New stall "${cleanStallName}" created for ${cleanVendorName} (${cleanPhone}) in ${effectiveTown}, ${chosenLga}, ${chosenState} and saved to Supabase.${generatedPinNote}`
      );
      setStallFormVendorName('');
      setStallFormName('');
      setStallFormPhone('');
      setStallFormCategory('');
      setStallFormState('');
      setStallFormLga('');
      setStallFormTown('');
      setStallFormCustomTown('');
      setStallFormMarketId('');
      setStallFormStallNumber('');
      setStallFormShopType('');
      setStallFormOpeningHours('');
      setStallFormCustomLocation('');
      setStallFormDescription('');
      setSelectedVendorPlanId('');
      setOriginalEditingPlanId('');
      setOriginalEditingPlanName('');
      setOriginalEditingPlanStartedAt(undefined);
      setOriginalEditingPlanExpiresAt(undefined);
      setStallFormCoverImage('');
      setStallFormProfileImage('');
      setStallFormBankName('');
      setStallFormAccountNumber('');
      setStallFormAccountName('');
      setStallFormDeliveryConfig(EMPTY_SOUTH_EAST_DELIVERY_VALUE);
    } catch (err) {
      setStallFormError(err instanceof Error ? err.message : 'Unable to save stall.');
    } finally {
      setStallFormBusy(false);
    }
  };

  useEffect(() => {
    if (!selectedStall) {
      setEditStallBankName('');
      setEditStallAccountNumber('');
      setEditStallAccountName('');
      return;
    }
    const acct = cleanAccountDigits(selectedStall.accountNumber);
    if (acct && !isOwnerSafePayAccount(acct, paymentSettings.accountNumber)) {
      setEditStallBankName(selectedStall.bankName || '');
      setEditStallAccountNumber(acct);
      setEditStallAccountName(selectedStall.accountName || '');
    } else {
      setEditStallBankName('');
      setEditStallAccountNumber('');
      setEditStallAccountName('');
    }
  }, [selectedStall?.id, selectedStall?.bankName, selectedStall?.accountNumber, selectedStall?.accountName, paymentSettings.accountNumber]);

  const handleSaveSelectedStallBank = async (clear = false) => {
    if (!selectedStall) return;
    setModError(null);
    setModMsg(null);
    const bName = clear ? '' : editStallBankName.trim();
    const aNum = clear ? '' : cleanAccountDigits(editStallAccountNumber);
    const aName = clear ? '' : editStallAccountName.trim();
    if (!clear) {
      if (aNum && isOwnerSafePayAccount(aNum, paymentSettings.accountNumber)) {
        setModError("Enter the vendor's own account number, not the EGO OLE SafePay account.");
        return;
      }
      if ((bName || aNum || aName) && (!bName || aNum.length < 10 || !aName)) {
        setModError('Enter Bank Name, valid Account Number (10+ digits), and Account Name — or click Clear Bank.');
        return;
      }
    }
    setEditStallBankBusy(true);
    try {
      await saveVendorStall({
        stallId: selectedStall.id,
        targetVendorId: selectedStall.vendorId || selectedStall.ownerId,
        vendorName: selectedStall.vendorName,
        stallName: selectedStall.brandName || selectedStall.stallName,
        phone: selectedStall.phone,
        marketId: selectedStall.marketId,
        stallLocationType: selectedStall.stallLocationType,
        locationType: selectedStall.locationType,
        shopType: selectedStall.shopType,
        customLocation: selectedStall.customLocation,
        areaName: selectedStall.areaName,
        image: selectedStall.image,
        profileImage: selectedStall.profileImage,
        description: selectedStall.description,
        categories: selectedStall.categories,
        bankName: bName,
        accountNumber: aNum,
        accountName: aName,
      });
      if (clear) {
        setEditStallBankName('');
        setEditStallAccountNumber('');
        setEditStallAccountName('');
        setModMsg(`Bank details cleared for ${selectedStall.stallName}. Direct Pay is now blocked until vendor adds their own bank.`);
      } else {
        setModMsg(`Vendor bank details saved for ${selectedStall.stallName}.`);
      }
    } catch (err) {
      setModError(err instanceof Error ? err.message : 'Unable to save vendor bank details.');
    } finally {
      setEditStallBankBusy(false);
    }
  };

  const handleCreateVendorSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setVendorError(null);
    setVendorMsg(null);
    setCreatedVendorSummary(null);

    if (!isAdmin && !isAppOwner) {
      setVendorError('Only Owner or Admin can create vendors.');
      return;
    }

    const cleanFullName = newVendorFullName.trim();
    const rawNewBrand = newVendorBrand.trim();
    const cleanPhone = normalizeVendorPhone(newVendorPhone);
    const cleanPin = newVendorPin.trim();

    if (!cleanFullName || cleanFullName.length < 2) {
      setVendorError('Real Name is required');
      return;
    }
    if (isInvalidDisplayName(cleanFullName)) {
      setVendorError('Real Name cannot be an email address or phone number. Enter the vendor\'s real name (e.g. Glory Nwugo).');
      return;
    }
    if (rawNewBrand && isInvalidDisplayName(rawNewBrand)) {
      setVendorError('Brand Name cannot be an email address or phone number.');
      return;
    }
    if (!isValidTenPlusPhone(cleanPhone)) {
      setVendorError('Phone / WhatsApp number must be 10-15 digits.');
      return;
    }
    if (cleanPin && !isValidPhoneAdminSecret(cleanPin)) {
      setVendorError('Password / PIN must be 4-64 characters (or leave empty to auto-generate).');
      return;
    }

    setVendorBusy(true);
    try {
      const created = await adminCreateVendorAccount({
        fullName: cleanFullName,
        brandName: rawNewBrand || undefined,
        phone: cleanPhone,
        whatsapp: cleanPhone,
        marketId: newVendorMarketId || undefined,
        pin: cleanPin || undefined,
        planId: newVendorPlanId,
      });
      setCreatedVendorSummary({
        id: created.id,
        fullName: created.fullName || cleanFullName,
        brandName: created.brandName,
        phone: created.phone,
        marketId: created.marketId,
        marketName: created.marketName,
        generatedPin: created.generatedPin,
      });
      setVendorMsg(
        created.generatedPin
          ? `Vendor created: ${created.fullName || created.brandName} — ${created.brandName} (${created.phone}). Auto-generated password: ${created.generatedPin}`
          : `Vendor created: ${created.fullName || created.brandName} — ${created.brandName} (${created.phone}).`
      );
      setNewVendorFullName('');
      setNewVendorBrand('');
      setNewVendorPhone('');
      setNewVendorMarketId('');
      setNewVendorPin('');
    } catch (err) {
      setVendorError(err instanceof Error ? err.message : 'Unable to create vendor account.');
    } finally {
      setVendorBusy(false);
    }
  };

  const handleToggleVendorStatus = async (vendorId: string, currentStatus: 'active' | 'suspended', brandName: string) => {
    setVendorError(null);
    setVendorMsg(null);
    setVendorBusy(true);
    const nextStatus = currentStatus === 'active' ? 'suspended' : 'active';
    try {
      await adminSetVendorStatus(vendorId, nextStatus);
      setVendorMsg(
        nextStatus === 'suspended'
          ? `${brandName} suspended.`
          : `${brandName} reactivated.`
      );
    } catch (err) {
      setVendorError(err instanceof Error ? err.message : 'Unable to update vendor status.');
    } finally {
      setVendorBusy(false);
    }
  };

  const toggleSelectVendorForReset = (vendorId: string) => {
    setSelectedVendorIds((prev) =>
      prev.includes(vendorId) ? prev.filter((id) => id !== vendorId) : [...prev, vendorId]
    );
  };

  const handleBulkResetPins = async (targetIds: string[]) => {
    setVendorError(null);
    setVendorMsg(null);
    if (targetIds.length === 0) {
      setVendorError('Select at least one vendor account to reset.');
      return;
    }
    setVendorBusy(true);
    try {
      const res = await adminBulkResetVendorPins(targetIds);
      setSelectedVendorIds([]);
      setVendorMsg(
        `Bulk PIN reset completed for ${res.count} ${res.count === 1 ? 'account' : 'accounts'}. Each PIN is now the last 4 digits of their phone number.`
      );
    } catch (err) {
      setVendorError(err instanceof Error ? err.message : 'Unable to bulk reset vendor PINs.');
    } finally {
      setVendorBusy(false);
    }
  };

  const [rejectingRequestId, setRejectingRequestId] = useState<string | null>(null);
  const [rejectReasonText, setRejectReasonText] = useState<string>('');
  const [expandedRequestId, setExpandedRequestId] = useState<string | null>(null);

  const classifiedVendorRequests = useMemo(() => {
    return vendorRequests.map((req) => {
      const reqPhone = normalizePhone(req.phone || '');
      const hasActiveStall =
        Boolean(req.linkedStallId && stalls.some((s) => s.id === req.linkedStallId)) ||
        (reqPhone.length > 0 &&
          stalls.some((s) => normalizePhone(s.phone || '') === reqPhone)) ||
        Boolean(
          req.vendorId &&
            stalls.some((s) => s.vendorId === req.vendorId || s.ownerId === req.vendorId)
        );
      const inTrash =
        !hasActiveStall &&
        (Boolean(
          req.linkedStallId && trashedStalls.some((s) => s.id === req.linkedStallId)
        ) ||
          (reqPhone.length > 0 &&
            trashedStalls.some((s) => normalizePhone(s.phone || '') === reqPhone)) ||
          Boolean(
            req.vendorId &&
              trashedStalls.some(
                (s) => s.vendorId === req.vendorId || s.ownerId === req.vendorId
              )
          ) ||
          Boolean(req.vendorId && trashedVendors.some((v) => v.id === req.vendorId)) ||
          (reqPhone.length > 0 &&
            trashedVendors.some((v) => normalizePhone(v.phone || '') === reqPhone)));
      const isStallDeleted = !hasActiveStall && !inTrash;
      return { req, hasActiveStall, inTrash, isStallDeleted };
    });
  }, [vendorRequests, stalls, trashedStalls, trashedVendors]);

  const inTrashVendorRequestsCount = useMemo(
    () => classifiedVendorRequests.filter((entry) => entry.inTrash).length,
    [classifiedVendorRequests]
  );

  const nonTrashedVendorRequestsCount = useMemo(
    () => classifiedVendorRequests.filter((entry) => !entry.inTrash).length,
    [classifiedVendorRequests]
  );

  const orphanedOnboardingIds = useMemo(
    () =>
      classifiedVendorRequests
        .filter((entry) => entry.isStallDeleted)
        .map((entry) => entry.req.id),
    [classifiedVendorRequests]
  );

  const visibleVendorRequests = useMemo(() => {
    const q = onboardingSearch.trim().toLowerCase();
    return classifiedVendorRequests.filter(({ req, inTrash }) => {
      if (!showInTrashOnboarding && inTrash) return false;
      if (!q) return true;
      return [
        req.name,
        req.phone,
        req.marketOrStall,
        req.marketName || '',
        req.state || '',
        req.whatTheySell || '',
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [classifiedVendorRequests, showInTrashOnboarding, onboardingSearch]);

  const pendingVendorRequests = useMemo(
    () =>
      classifiedVendorRequests
        .filter((entry) => !entry.inTrash && entry.req.status === 'pending')
        .map((entry) => entry.req),
    [classifiedVendorRequests]
  );

  // List of incomplete / half-created stalls for manual Owner/Admin cleanup (NEVER auto-deleted)
  const incompleteStalls = useMemo(() => {
    return stalls
      .map((s) => {
        const ownerVendor = vendors.find((v) => v.id === (s.vendorId || s.ownerId));
        const reasons: string[] = [];
        if (!s.plan && !s.planId && !ownerVendor?.currentPlan) reasons.push('Missing plan');
        if (!s.marketName?.trim() || !s.state?.trim()) reasons.push('Missing market/location');
        if (!s.description?.trim() || s.description.trim().length < 2) {
          reasons.push('Missing what they sell');
        }
        if (s.approvalStatus === 'pending' || s.status === 'pending') {
          reasons.push('Pending review');
        }
        if (s.approvalStatus === 'rejected') {
          reasons.push('Rejected');
        }
        return { stall: s, reasons };
      })
      .filter((entry) => entry.reasons.length > 0);
  }, [stalls, vendors]);

  const handleApproveVendorRequest = async (req: VendorOnboardingRequest) => {
    setVendorError(null);
    setVendorMsg(null);
    setVendorBusy(true);
    try {
      await approveVendorOnboardingRequest(req.id);
      setVendorMsg(
        `Approved "${req.marketOrStall || req.name}" (${req.phone}) — stall is now ACTIVE and visible publicly.`
      );
    } catch (err) {
      setVendorError(
        err instanceof Error ? err.message : 'Unable to approve vendor onboarding request.'
      );
    } finally {
      setVendorBusy(false);
    }
  };

  const handleRejectVendorRequest = async (req: VendorOnboardingRequest, reason?: string) => {
    setVendorError(null);
    setVendorMsg(null);
    setVendorBusy(true);
    try {
      const cleanReason = (reason ?? rejectReasonText).trim();
      await rejectVendorOnboardingRequest(req.id, cleanReason || undefined);
      setRejectingRequestId(null);
      setRejectReasonText('');
      setVendorMsg(
        `Rejected vendor application "${req.marketOrStall || req.name}" (${req.phone})${
          cleanReason ? ` — Reason: ${cleanReason}` : ''
        }.`
      );
    } catch (err) {
      setVendorError(
        err instanceof Error ? err.message : 'Unable to reject vendor onboarding request.'
      );
    } finally {
      setVendorBusy(false);
    }
  };

  const executeBulkCleanupConfirm = async () => {
    if (!bulkConfirmState) return;
    setBulkConfirmBusy(true);
    try {
      if (bulkConfirmState.kind === 'onboarding') {
        setVendorError(null);
        setVendorMsg(null);
        const res = await deleteVendorOnboardingRequests(bulkConfirmState.ids);
        setSelectedOnboardingIds([]);
        setVendorMsg(
          `Deleted ${res.deletedCount} onboarding application${res.deletedCount === 1 ? '' : 's'} from Supabase. No stalls, vendors, or products were removed.`
        );
      } else if (bulkConfirmState.kind === 'products') {
        setModError(null);
        setModMsg(null);
        const res = await bulkDeleteProductsToTrash(bulkConfirmState.ids);
        setSelectedProductIds([]);
        setModMsg(
          `Moved ${res.count} product${res.count === 1 ? '' : 's'} to 30-day Trash.`
        );
      } else if (bulkConfirmState.kind === 'categories') {
        setCatError(null);
        setCatMsg(null);
        const res = await rejectSuggestedCategoriesBulk(bulkConfirmState.ids);
        setSelectedForMerge([]);
        setCatMsg(
          `Removed ${res.count} suggested categor${res.count === 1 ? 'y' : 'ies'}.`
        );
      } else if (bulkConfirmState.kind === 'adverts') {
        setAdvertError(null);
        setAdvertMsg(null);
        const res = await deleteAdvertsBulk(bulkConfirmState.ids);
        setSelectedAdvertIds([]);
        setAdvertMsg(
          `Deleted ${res.deletedCount} advert${res.deletedCount === 1 ? '' : 's'} permanently from Supabase.`
        );
      } else if (bulkConfirmState.kind === 'market_days') {
        setMarketDayBulkErr(null);
        setMarketDayBulkMsg(null);
        const res = await bulkClearMarketDayPictures(bulkConfirmState.ids as MarketDay[]);
        setSelectedMarketDays([]);
        setMarketDayBulkMsg(
          `Cleared custom pictures for ${res.count} market day${res.count === 1 ? '' : 's'} (restored defaults).`
        );
      }
      setBulkConfirmState(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Bulk cleanup failed in Supabase.';
      if (bulkConfirmState.kind === 'onboarding') setVendorError(msg);
      else if (bulkConfirmState.kind === 'products') setModError(msg);
      else if (bulkConfirmState.kind === 'categories') setCatError(msg);
      else if (bulkConfirmState.kind === 'adverts') setAdvertError(msg);
      else if (bulkConfirmState.kind === 'market_days') setMarketDayBulkErr(msg);
      setBulkConfirmState(null);
    } finally {
      setBulkConfirmBusy(false);
    }
  };

  const isPaymentArchived = (p: PlanPayment) =>
    Boolean(p.archived || adminArchivedRegistry.payments?.[p.id]);

  const activePlanPayments = useMemo(
    () => planPayments.filter((p) => !isPaymentArchived(p)),
    [planPayments, adminArchivedRegistry]
  );

  const archivedPlanPayments = useMemo(
    () => planPayments.filter((p) => isPaymentArchived(p)),
    [planPayments, adminArchivedRegistry]
  );

  const pendingPayments = useMemo(
    () => activePlanPayments.filter((p) => p.status === 'pending'),
    [activePlanPayments]
  );

  const isSafePayArchived = (o: (typeof orders)[number]) =>
    Boolean(o.archived || adminArchivedRegistry.safepay?.[o.id]);

  const safePayOrders = useMemo(
    () => orders.filter((o) => o.paymentType === 'safe_pay'),
    [orders]
  );

  const directPayOrders = useMemo(
    () => orders.filter((o) => o.paymentType === 'direct'),
    [orders]
  );

  const allActiveOrders = useMemo(
    () =>
      orders.filter(
        (o) => (o.paymentType === 'safe_pay' || o.paymentType === 'direct') && !isSafePayArchived(o)
      ),
    [orders, adminArchivedRegistry]
  );

  const activeSafePayOrders = useMemo(
    () => safePayOrders.filter((o) => !isSafePayArchived(o)),
    [safePayOrders, adminArchivedRegistry]
  );

  const archivedSafePayOrders = useMemo(
    () =>
      orders.filter(
        (o) => (o.paymentType === 'safe_pay' || o.paymentType === 'direct') && isSafePayArchived(o)
      ),
    [orders, adminArchivedRegistry]
  );

  const suspectTellerOrders = useMemo(
    () => allActiveOrders.filter((o) => Boolean(o.tellerSuspect)),
    [allActiveOrders]
  );

  const disputedOrders = useMemo(
    () =>
      activeSafePayOrders.filter(
        (o) =>
          (o.deliveryStatus === 'disputed' || o.escrowStatus === 'on_hold_dispute') &&
          o.status !== 'cancelled'
      ),
    [activeSafePayOrders]
  );

  const filteredSafePayOrders = useMemo(() => {
    if (orderDisputeFilter === 'archived') {
      return archivedSafePayOrders;
    }
    if (orderDisputeFilter === 'suspect') {
      return suspectTellerOrders;
    }
    if (orderDisputeFilter === 'direct_pay') {
      return directPayOrders.filter((o) => !isSafePayArchived(o));
    }
    if (orderDisputeFilter === 'disputed') {
      return activeSafePayOrders.filter(
        (o) => o.deliveryStatus === 'disputed' || o.escrowStatus === 'on_hold_dispute'
      );
    }
    if (orderDisputeFilter === 'released') {
      return allActiveOrders.filter(
        (o) => o.deliveryStatus === 'confirmed_by_buyer' || o.escrowStatus === 'released'
      );
    }
    if (orderDisputeFilter === 'completed') {
      return allActiveOrders.filter(
        (o) =>
          o.deliveryStatus === 'confirmed_by_buyer' ||
          o.escrowStatus === 'released' ||
          o.status === 'completed' ||
          o.status === 'cancelled'
      );
    }
    if (orderDisputeFilter === 'held') {
      return activeSafePayOrders.filter(
        (o) =>
          o.deliveryStatus !== 'disputed' &&
          o.escrowStatus !== 'on_hold_dispute' &&
          o.deliveryStatus !== 'confirmed_by_buyer' &&
          o.escrowStatus !== 'released' &&
          o.status !== 'cancelled'
      );
    }
    return allActiveOrders;
  }, [
    allActiveOrders,
    activeSafePayOrders,
    directPayOrders,
    suspectTellerOrders,
    archivedSafePayOrders,
    orderDisputeFilter,
  ]);

  const filteredPlanPayments = useMemo(() => {
    if (paymentFilter === 'archived') return archivedPlanPayments;
    if (paymentFilter === 'completed') {
      return activePlanPayments.filter(
        (p) => p.status === 'approved' || p.status === 'rejected'
      );
    }
    if (paymentFilter === 'all') return activePlanPayments;
    return activePlanPayments.filter((p) => p.status === paymentFilter);
  }, [activePlanPayments, archivedPlanPayments, paymentFilter]);

  const handleConfirmPlanPaymentClick = async (payment: PlanPayment) => {
    setPaymentError(null);
    setPaymentMsg(null);
    setPaymentBusy(true);
    try {
      await adminConfirmPlanPayment(payment.id);
      setPaymentMsg(
        `Confirmed ${payment.planName} (${formatNaira(payment.amount)}) for "${payment.vendorName}". Plan is now active!`
      );
    } catch (err) {
      setPaymentError(err instanceof Error ? err.message : 'Unable to confirm payment.');
    } finally {
      setPaymentBusy(false);
    }
  };

  const handleRejectPlanPaymentClick = async (payment: PlanPayment) => {
    setPaymentError(null);
    setPaymentMsg(null);
    setPaymentBusy(true);
    try {
      await adminRejectPlanPayment(payment.id);
      setPaymentMsg(
        `Payment for "${payment.vendorName}" (${payment.planName}) marked as Rejected.`
      );
    } catch (err) {
      setPaymentError(err instanceof Error ? err.message : 'Unable to reject payment.');
    } finally {
      setPaymentBusy(false);
    }
  };

  const handleApproveAllPendingClick = async () => {
    setPaymentError(null);
    setPaymentMsg(null);
    if (pendingPayments.length === 0) {
      setPaymentError('No pending payments to approve.');
      return;
    }
    setPaymentBusy(true);
    try {
      const res = await adminApproveAllPendingPayments();
      setPaymentMsg(
        `Approved ${res.count} pending ${res.count === 1 ? 'payment' : 'payments'}! All vendors now have active plans.`
      );
    } catch (err) {
      setPaymentError(err instanceof Error ? err.message : 'Unable to approve all payments.');
    } finally {
      setPaymentBusy(false);
    }
  };

  const handleSavePaymentSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSettingsError(null);
    setSettingsMsg(null);
    if (bankNameDraft.trim().length < 2) {
      setSettingsError('Please enter a valid Bank Name.');
      return;
    }
    if (accountNameDraft.trim().length < 2) {
      setSettingsError('Please enter a valid Account Name.');
      return;
    }
    if (cleanDigits(accountNumberDraft).length < 10) {
      setSettingsError('Please enter a valid 10-digit Account Number.');
      return;
    }
    setSettingsBusy(true);
    try {
      const saved = await updatePaymentSettings({
        ...paymentSettings,
        bankName: bankNameDraft,
        accountName: accountNameDraft,
        accountNumber: accountNumberDraft,
        paystackPublicKey: paystackKeyDraft,
      });
      setLastSavedAtIso(saved.updatedAt || new Date().toISOString());
      setSettingsMsg(
        `Payment Settings saved: ${saved.bankName} · ${saved.accountNumber} (${saved.accountName}).`
      );
    } catch (err) {
      setSettingsError(err instanceof Error ? err.message : 'Unable to save payment settings.');
    } finally {
      setSettingsBusy(false);
    }
  };

  const openEditPlanForm = (plan: VendorPlanDefinition) => {
    setPlanManageError(null);
    setPlanManageMsg(null);
    setIsAddingNewPlan(false);
    setEditingPlanId(plan.id);
    setPlanDraftName(plan.name);
    setPlanDraftAmount(String(plan.amountNaira));
    setPlanDraftBillingType(inferBillingTypeFromPlan(plan));
    setPlanDraftPeriod(plan.periodLabel || (plan.amountNaira === 0 ? 'Free' : '/month'));
    if (plan.durationHours >= 24 && plan.durationHours % 24 === 0) {
      setPlanDraftDurationUnit('days');
      setPlanDraftDurationNum(String(plan.durationHours / 24));
    } else {
      setPlanDraftDurationUnit('hours');
      setPlanDraftDurationNum(String(plan.durationHours));
    }
    setPlanDraftDurationLabel(
      plan.durationLabel || formatDurationLabelFromHours(plan.durationHours)
    );
    setPlanDraftAfterExpiry(
      plan.afterExpiryAction || '3 days grace period with Push & In-App reminder before stall hides'
    );
    setPlanDraftMaxPhotos(String(plan.maxPhotosPerProduct || 1));
    const isUnlimited = plan.productLimit < 0;
    setPlanDraftUnlimitedProducts(isUnlimited);
    setPlanDraftProductLimit(isUnlimited ? '50' : String(plan.productLimit));
    const isUnlimitedDaily = (plan.dailyUploadLimit ?? 10) < 0;
    setPlanDraftUnlimitedDailyUploads(isUnlimitedDaily);
    setPlanDraftDailyUploadLimit(isUnlimitedDaily ? '20' : String(Math.max(1, plan.dailyUploadLimit ?? 10)));
    const maxStallsVal = typeof plan.maxStalls === 'number' ? plan.maxStalls : 1;
    const isUnlimitedStalls = maxStallsVal < 0;
    setPlanDraftUnlimitedStalls(isUnlimitedStalls);
    setPlanDraftMaxStalls(isUnlimitedStalls ? '5' : String(Math.max(1, maxStallsVal)));
    setPlanDraftGraceDays(String(plan.graceDays ?? 3));
    setPlanDraftBullets([...(plan.bullets || [])]);
    setNewFeatureInput('');
    setPlanDraftIsActive(plan.isActive !== false);
    setPlanDraftIsPopular(Boolean(plan.highlight || plan.badge));
    setPlanDraftVerifiedBadge(Boolean(plan.verifiedBadge || plan.topHomepage));
    setPlanDraftButtonLabel(plan.buttonLabel || 'Choose Plan');
  };

  const openAddNewPlanForm = () => {
    setPlanManageError(null);
    setPlanManageMsg(null);
    setIsAddingNewPlan(true);
    setEditingPlanId(null);
    setPlanDraftName('');
    setPlanDraftAmount('1500');
    setPlanDraftBillingType('monthly');
    setPlanDraftPeriod('/month');
    setPlanDraftDurationUnit('days');
    setPlanDraftDurationNum('30');
    setPlanDraftDurationLabel('30 days');
    setPlanDraftAfterExpiry('3 days grace period with Push & In-App reminder before stall hides');
    setPlanDraftMaxPhotos('5');
    setPlanDraftUnlimitedProducts(false);
    setPlanDraftProductLimit('20');
    setPlanDraftUnlimitedDailyUploads(false);
    setPlanDraftDailyUploadLimit('10');
    setPlanDraftUnlimitedStalls(false);
    setPlanDraftMaxStalls('1');
    setPlanDraftGraceDays('3');
    setPlanDraftBullets([
      '20 products total',
      '10 uploads per day',
      '3 days grace + Push/In-App reminder',
      '3% Safe Pay commission',
    ]);
    setNewFeatureInput('');
    setPlanDraftIsActive(true);
    setPlanDraftIsPopular(false);
    setPlanDraftVerifiedBadge(false);
    setPlanDraftButtonLabel('Choose Plan');
  };

  const closePlanEditor = () => {
    setIsAddingNewPlan(false);
    setEditingPlanId(null);
    setNewFeatureInput('');
    setPlanManageError(null);
  };

  const handleAddFeatureBullet = (preset?: string) => {
    const clean = (preset ?? newFeatureInput).trim();
    if (!clean) return;
    setPlanDraftBullets((prev) =>
      prev.some((b) => b.toLowerCase() === clean.toLowerCase())
        ? prev
        : [...prev, clean.slice(0, 140)]
    );
    if (preset === undefined) setNewFeatureInput('');
  };

  const handleUpdateFeatureBullet = (idx: number, val: string) => {
    setPlanDraftBullets((prev) => prev.map((item, i) => (i === idx ? val : item)));
  };

  const handleRemoveFeatureBullet = (idx: number) => {
    setPlanDraftBullets((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSavePricePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setPlanManageError(null);
    setPlanManageMsg(null);

    const cleanName = planDraftName.trim();
    if (cleanName.length < 2) {
      setPlanManageError('Plan Name must be at least 2 characters.');
      return;
    }

    const rawAmountNum = Number(planDraftAmount);
    if (planDraftAmount.trim() === '' || !Number.isFinite(rawAmountNum) || rawAmountNum < 0) {
      setPlanManageError('Enter a valid Plan Price in Naira (0 or more).');
      return;
    }
    const parsedAmount = Math.min(100000000, Math.round(rawAmountNum));

    const rawDurNum = Number(planDraftDurationNum);
    if (!Number.isFinite(rawDurNum) || rawDurNum < 1) {
      setPlanManageError('Duration value must be at least 1.');
      return;
    }
    const parsedDurNum = Math.min(3650, Math.round(rawDurNum));
    const durationHours =
      planDraftDurationUnit === 'days' ? parsedDurNum * 24 : parsedDurNum;

    const rawMaxPhotos = Number(planDraftMaxPhotos);
    if (!Number.isFinite(rawMaxPhotos) || rawMaxPhotos < 1 || rawMaxPhotos > 30) {
      setPlanManageError('Max Product Pictures per product must be between 1 and 30.');
      return;
    }
    const maxPhotosPerProduct = Math.round(rawMaxPhotos);

    let productLimit = -1;
    if (!planDraftUnlimitedProducts) {
      const rawProdLimit = Number(planDraftProductLimit);
      if (!Number.isFinite(rawProdLimit) || rawProdLimit < 1) {
        setPlanManageError('Max Number of Products must be at least 1 (or check Unlimited).');
        return;
      }
      productLimit = Math.min(100000, Math.round(rawProdLimit));
    }

    let dailyUploadLimit = -1;
    if (!planDraftUnlimitedDailyUploads) {
      const rawDaily = Number(planDraftDailyUploadLimit);
      if (!Number.isFinite(rawDaily) || rawDaily < 1) {
        setPlanManageError('Daily Upload Limit must be at least 1 (or check Unlimited).');
        return;
      }
      dailyUploadLimit = Math.min(10000, Math.round(rawDaily));
    }

    let maxStalls = -1;
    if (!planDraftUnlimitedStalls) {
      const rawMaxStalls = Number(planDraftMaxStalls);
      if (!Number.isFinite(rawMaxStalls) || rawMaxStalls < 1) {
        setPlanManageError('Max Number of Stalls must be at least 1 (or check Unlimited).');
        return;
      }
      maxStalls = Math.min(1000, Math.round(rawMaxStalls));
    }
    const graceDays = Math.max(0, Math.min(30, Math.round(Number(planDraftGraceDays) || 3)));

    const cleanButton = planDraftButtonLabel.trim() || (parsedAmount === 0 ? 'Start Trial' : 'Choose Plan');
    const cleanPeriod =
      planDraftPeriod.trim() || (parsedAmount === 0 ? 'Trial' : '/month');
    const cleanDurLabel =
      planDraftDurationLabel.trim() || formatDurationLabelFromHours(durationHours);
    const pendingFeature = newFeatureInput.trim();
    const mergedBullets = pendingFeature
      ? [...planDraftBullets, pendingFeature]
      : planDraftBullets;
    const cleanBullets = mergedBullets.map((b) => b.trim()).filter(Boolean);

    let targetId = editingPlanId;
    if (isAddingNewPlan || !targetId) {
      const slug = sanitizePlanId(cleanName);
      const uniqueSuffix = Date.now().toString(36).slice(-4);
      targetId = vendorPlanDefinitions.some((p) => p.id === slug)
        ? `${slug}_${uniqueSuffix}`
        : slug;
    }

    const nextPlan: VendorPlanDefinition = {
      id: targetId,
      name: cleanName,
      amountNaira: parsedAmount,
      priceDisplay: formatNairaPriceDisplay(parsedAmount),
      periodLabel: cleanPeriod,
      billingType: planDraftBillingType,
      durationHours,
      durationLabel: cleanDurLabel,
      afterExpiryAction:
        planDraftAfterExpiry.trim() || '3 days grace period with Push & In-App reminder before stall hides',
      productLimit,
      dailyUploadLimit,
      maxPhotosPerProduct,
      maxStalls,
      graceDays,
      buttonLabel: cleanButton,
      badge: planDraftIsPopular ? 'MOST POPULAR' : undefined,
      highlight: planDraftIsPopular,
      verifiedBadge: planDraftVerifiedBadge,
      topHomepage: planDraftVerifiedBadge,
      isActive: planDraftIsActive,
      bullets: cleanBullets,
      updatedAtMs: Date.now(),
    };

    setPlanManageBusy(true);
    try {
      await saveVendorPlanDefinition(nextPlan);
      setPlanManageMsg(
        isAddingNewPlan
          ? `Plan Created Successfully — "${nextPlan.name}" is now live across Home, Vendor, and Signup.`
          : `Plan Updated Successfully — "${nextPlan.name}" saved immediately and live for all vendors.`
      );
      closePlanEditor();
    } catch (err) {
      setPlanManageError(
        err instanceof Error ? err.message : 'Unable to save price plan. Please check your connection and try again.'
      );
    } finally {
      setPlanManageBusy(false);
    }
  };

  const handleTogglePlanActive = async (plan: VendorPlanDefinition) => {
    setPlanManageError(null);
    setPlanManageMsg(null);
    setPlanStatusBusyId(plan.id);
    const nextActive = plan.isActive === false;
    try {
      await toggleVendorPlanActive(plan.id, nextActive);
      setPlanManageMsg(
        nextActive
          ? `Plan "${plan.name}" is now Active and visible to new vendors.`
          : `Plan "${plan.name}" deactivated. New vendors cannot pick it; existing vendors remain safe.`
      );
    } catch (err) {
      setPlanManageError(
        err instanceof Error ? err.message : 'Unable to update plan status.'
      );
    } finally {
      setPlanStatusBusyId(null);
    }
  };

  const handleConfirmDeletePlan = async (mode: 'deactivate' | 'delete' = 'delete') => {
    if (!deleteTargetPlan) return;
    setPlanManageError(null);
    setPlanManageMsg(null);
    setDeletePlanBusy(true);
    try {
      const targetName = deleteTargetPlan.name;
      if (editingPlanId === deleteTargetPlan.id) {
        closePlanEditor();
      }
      await deleteVendorPlanDefinition(deleteTargetPlan.id, mode);
      setDeleteTargetPlan(null);
      setPlanManageMsg(
        mode === 'deactivate'
          ? `Plan "${targetName}" deactivated. Existing vendors on this plan were NOT deleted.`
          : `Plan "${targetName}" removed from pricing catalog. Existing vendors were NOT deleted.`
      );
    } catch (err) {
      setPlanManageError(
        err instanceof Error ? err.message : 'Unable to update/delete plan.'
      );
      setDeleteTargetPlan(null);
    } finally {
      setDeletePlanBusy(false);
    }
  };

  const handleTrendingImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setTrendingHeroError(null);
    setTrendingHeroMsg(null);
    setTrendingUploadStatus('Compressing picture...');
    try {
      const dataUrl = await processStallImageFile(file, 'advert', (_pct, stage) => {
        setTrendingUploadStatus(stage);
      });
      setTrendingImageDraft(dataUrl);
      setTrendingUploadStatus('Picture ready. Click "Save Trending Hero" to publish.');
    } catch (err) {
      setTrendingUploadStatus(null);
      setTrendingHeroError(formatUploadErrorMessage(err));
    } finally {
      e.target.value = '';
    }
  };

  const handleSaveTrendingHero = async (e: React.FormEvent) => {
    e.preventDefault();
    setTrendingHeroError(null);
    setTrendingHeroMsg(null);
    setTrendingHeroBusy(true);
    try {
      await updateTrendingHero({
        title: trendingTitleDraft,
        description: trendingDescDraft,
        imageUrl: trendingImageDraft,
      });
      setTrendingUploadStatus(null);
      setTrendingHeroMsg('Homepage Trending Hero updated successfully.');
    } catch (err) {
      setTrendingHeroError(
        err instanceof Error ? err.message : 'Unable to save Trending Hero settings.'
      );
    } finally {
      setTrendingHeroBusy(false);
    }
  };

  const handleResetTrendingHero = async () => {
    setTrendingHeroError(null);
    setTrendingHeroMsg(null);
    setTrendingHeroBusy(true);
    try {
      await updateTrendingHero({ title: '', description: '', imageUrl: '' });
      setTrendingTitleDraft('');
      setTrendingDescDraft('');
      setTrendingImageDraft('');
      setTrendingUploadStatus(null);
      setTrendingHeroMsg('Homepage Trending Hero reset to automatic live market price drops.');
    } catch (err) {
      setTrendingHeroError(
        err instanceof Error ? err.message : 'Unable to reset Trending Hero settings.'
      );
    } finally {
      setTrendingHeroBusy(false);
    }
  };

  const handleMarketDayImageUpload = async (
    day: MarketDay,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setMarketDayErr((prev) => ({ ...prev, [day]: null }));
    setMarketDayMsg((prev) => ({ ...prev, [day]: null }));
    setMarketDayUploadNote((prev) => ({ ...prev, [day]: 'Compressing picture...' }));
    try {
      const dataUrl = await processStallImageFile(file, 'advert', (_pct, stage) => {
        setMarketDayUploadNote((prev) => ({ ...prev, [day]: stage }));
      });
      setMarketDayDrafts((prev) => ({ ...prev, [day]: dataUrl }));
      setMarketDayUploadNote((prev) => ({
        ...prev,
        [day]: 'Preview ready. Click Save to publish immediately to Homepage.',
      }));
    } catch (err) {
      setMarketDayUploadNote((prev) => ({ ...prev, [day]: null }));
      setMarketDayErr((prev) => ({ ...prev, [day]: formatUploadErrorMessage(err) }));
    } finally {
      e.target.value = '';
    }
  };

  const handleSaveMarketDayPicture = async (day: MarketDay) => {
    setMarketDayErr((prev) => ({ ...prev, [day]: null }));
    setMarketDayMsg((prev) => ({ ...prev, [day]: null }));
    const draft = (marketDayDrafts[day] || '').trim();
    const currentSaved = (marketDayPictures[day] || '').trim();
    if (!draft) {
      setMarketDayUploadNote((prev) => ({ ...prev, [day]: null }));
      setMarketDayMsg((prev) => ({
        ...prev,
        [day]: `${day} current picture kept unchanged. Use "Upload New Picture" first to change it.`,
      }));
      return;
    }
    setMarketDayBusy((prev) => ({ ...prev, [day]: true }));
    try {
      await updateMarketDayPicture(day, draft || currentSaved);
      setMarketDayDrafts((prev) => ({ ...prev, [day]: '' }));
      setMarketDayUploadNote((prev) => ({ ...prev, [day]: null }));
      setMarketDayMsg((prev) => ({
        ...prev,
        [day]: `${day} market picture saved and updated immediately on Homepage.`,
      }));
    } catch (err) {
      setMarketDayErr((prev) => ({
        ...prev,
        [day]: err instanceof Error ? err.message : `Unable to save ${day} picture.`,
      }));
    } finally {
      setMarketDayBusy((prev) => ({ ...prev, [day]: false }));
    }
  };

  const handleResetMarketDayPicture = async (day: MarketDay) => {
    setMarketDayErr((prev) => ({ ...prev, [day]: null }));
    setMarketDayMsg((prev) => ({ ...prev, [day]: null }));
    setMarketDayBusy((prev) => ({ ...prev, [day]: true }));
    try {
      await updateMarketDayPicture(day, '');
      setMarketDayDrafts((prev) => ({ ...prev, [day]: '' }));
      setMarketDayUploadNote((prev) => ({ ...prev, [day]: null }));
      setMarketDayMsg((prev) => ({
        ...prev,
        [day]: `${day} market picture restored to default photo.`,
      }));
    } catch (err) {
      setMarketDayErr((prev) => ({
        ...prev,
        [day]: err instanceof Error ? err.message : `Unable to reset ${day} picture.`,
      }));
    } finally {
      setMarketDayBusy((prev) => ({ ...prev, [day]: false }));
    }
  };

  const startEditingPendingMarket = (m: Market) => {
    if (editingMarketId === m.id) {
      setEditingMarketId(null);
      return;
    }
    setEditingMarketId(m.id);
    setEditMarketName(m.name);
    setEditMarketState(m.state);
    setEditMarketLga(m.lga);
    setEditMarketDay(m.marketDay);
    setEditMarketLocation(m.location);
    setMarketMsg(null);
    setMarketError(null);
  };

  const handleApprovePendingMarket = async (m: Market, withEdits = false) => {
    setMarketError(null);
    setMarketMsg(null);
    setMarketBusy(true);
    try {
      const targetName = withEdits ? editMarketName.trim() : m.name;
      if (withEdits && targetName.length < 2) {
        setMarketError('Market name must be at least 2 characters.');
        setMarketBusy(false);
        return;
      }
      await approvePendingMarket(
        m.id,
        withEdits
          ? {
              name: targetName,
              state: editMarketState,
              lga: editMarketLga,
              marketDay: editMarketDay,
              location: editMarketLocation.trim() || editMarketLga,
            }
          : undefined
      );
      setEditingMarketId(null);
      setMarketMsg(`"${targetName}" approved and added to the public Igbo Markets list.`);
    } catch (err) {
      setMarketError(err instanceof Error ? err.message : 'Unable to approve market.');
    } finally {
      setMarketBusy(false);
    }
  };

  const handleRejectPendingMarket = async (m: Market) => {
    setMarketError(null);
    setMarketMsg(null);
    setMarketBusy(true);
    try {
      await rejectPendingMarket(m.id);
      if (editingMarketId === m.id) setEditingMarketId(null);
      setMarketMsg(`"${m.name}" archived/rejected.`);
    } catch (err) {
      setMarketError(err instanceof Error ? err.message : 'Unable to reject market.');
    } finally {
      setMarketBusy(false);
    }
  };

  if (!authReady) {
    return (
      <div className="mx-auto max-w-4xl px-4 sm:px-6 py-16 text-center text-sm text-[#333333] dark:text-[#F5F5F5]">
        Loading admin session...
      </div>
    );
  }

  if (!isAdmin) {
    const requestedDirectTab = (searchParams.get('tab') || '').toLowerCase();
    const isDirectPushAttempt =
      requestedDirectTab === 'notifications' || requestedDirectTab === 'push';
    if (isDirectPushAttempt && (currentVendor || activeActorId || user)) {
      return (
        <div className="mx-auto max-w-xl px-4 sm:px-6 py-14">
          <div className="rounded-2xl border-2 border-[#DC2626] bg-[#FFFFFF] dark:bg-[#0A0A0A] p-6 text-center space-y-4 shadow-lg">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#DC2626]/10 text-[#DC2626]">
              <Lock className="h-6 w-6" />
            </div>
            <h1 className="text-lg font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
              Admin Access Only
            </h1>
            <p className="text-sm text-[#475569] dark:text-[#CBD5E1]">
              Send Push Notification tools are restricted to EGO OLE administrators. Vendors and buyers can manage alerts using Enable Notifications in their own profile.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              {currentVendor ? (
                <Link to="/vendor/dashboard">
                  <Button type="button" className="bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 font-extrabold">
                    Go to Vendor Dashboard
                  </Button>
                </Link>
              ) : (
                <Link to="/profile">
                  <Button type="button" className="bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 font-extrabold">
                    Go to Notifications Settings
                  </Button>
                </Link>
              )}
              <Link to="/">
                <Button type="button" variant="outline" className="font-bold">
                  Back to Home
                </Button>
              </Link>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="mx-auto max-w-4xl px-4 sm:px-6 py-10">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
          {/* LEFT PANEL: Current Admin Email stored in app (NO password shown) + First-load Create Admin */}
          <div className="md:col-span-5 rounded-2xl border-2 border-[#D4AF37] bg-[#0A0A0A] text-[#FFFFFF] p-5 sm:p-6 space-y-4 shadow-lg">
            <div className="flex items-center gap-3 pb-3 border-b border-[#333333]">
              <BrandLogo sizeClass="h-10 w-10" />
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#D4AF37]">
                  Stored Admin Account
                </p>
                <h2 className="text-base font-extrabold text-[#FFFFFF]">
                  EGO OLE? Admin Info
                </h2>
              </div>
            </div>

            <div className="rounded-xl border border-[#D4AF37]/50 bg-[#FFFFFF]/5 p-3.5 space-y-1.5">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#D4AF37]">
                Current Admin Email
              </p>
              <p className="text-sm font-mono font-bold text-[#FFFFFF] break-all">
                {adminEmailInfo.currentAdminEmail}
              </p>
              <p className="text-[11px] text-[#F5F5F5]/75">
                Passwords are encrypted and never displayed. Use this email to sign in, or click{' '}
                <span className="text-[#D4AF37] font-bold">Forgot Password? Reset Admin Access</span>{' '}
                to reset your password or create a new admin login.
              </p>
            </div>

            {adminEmailInfo.adminEmails.length > 1 && (
              <div className="rounded-xl border border-[#333333] bg-[#FFFFFF]/5 p-3 space-y-1.5">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#F5F5F5]/80">
                  All Active Admin Emails ({adminEmailInfo.adminEmails.length})
                </p>
                <ul className="space-y-1">
                  {adminEmailInfo.adminEmails.map((em) => (
                    <li
                      key={em}
                      className="text-xs font-mono text-[#FFFFFF] break-all flex items-center gap-1.5"
                    >
                      <Mail className="h-3 w-3 text-[#D4AF37] shrink-0" />
                      {em}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {activePhoneAdmins.length > 0 && (
              <div className="rounded-xl border border-[#333333] bg-[#FFFFFF]/5 p-3 space-y-1">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#F5F5F5]/80">
                  Phone &amp; PIN Admins
                </p>
                {activePhoneAdmins.map((pa) => (
                  <p key={pa.id} className="text-xs font-mono text-[#FFFFFF]">
                    {pa.brandName}: {maskNigerianPhone(pa.phone)}
                  </p>
                ))}
              </div>
            )}

            {!adminEmailInfo.hasPasswordAdmin && (
              <div className="rounded-xl border-2 border-[#D4AF37] bg-[#D4AF37]/15 p-3.5 space-y-2.5">
                <p className="text-xs font-extrabold text-[#D4AF37]">
                  First Load: No Admin Password Set Yet
                </p>
                <p className="text-xs text-[#F5F5F5]/90">
                  Create your Email &amp; Password admin login right away without affecting any vendors, products, or payments.
                </p>
                <Button
                  type="button"
                  onClick={() => {
                    setLoginMethod('email');
                    setShowCreateNewAdmin(true);
                    setShowForgotPin(false);
                    setLoginError(null);
                    setLoginResetSuccess(null);
                  }}
                  className="w-full h-11 rounded-xl bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 font-extrabold text-sm"
                >
                  <UserPlus className="h-4 w-4" />
                  Create Admin Account
                </Button>
              </div>
            )}

            <div className="rounded-xl border border-[#333333] p-3 text-[11px] text-[#F5F5F5]/80 space-y-1">
              <p className="font-bold text-[#FFFFFF]">Safe Recovery Guarantee</p>
              <p>
                Creating or resetting an admin account preserves all vendors, stalls, products, and payments, and keeps previous admin accounts working.
              </p>
            </div>
          </div>

          {/* RIGHT PANEL: Admin Login / Create New Admin / Phone & PIN */}
          <div className="md:col-span-7 rounded-2xl border-2 border-[#0A0A0A] bg-[#FFFFFF] text-[#0A0A0A] overflow-hidden shadow-lg">
            {/* Black #0A0A0A Header */}
            <div className="bg-[#0A0A0A] text-[#FFFFFF] px-5 py-5 flex items-center justify-between gap-3 border-b border-[#333333]">
              <div>
                <h1 className="text-xl sm:text-2xl font-extrabold text-[#FFFFFF]">
                  EGO OLE? Admin Login
                </h1>
                <p className="text-xs sm:text-sm text-[#F5F5F5]">
                  {showCreateNewAdmin
                    ? 'Create a new Email & Password admin account.'
                    : loginMethod === 'email'
                      ? 'Sign in with your Admin Email and Password.'
                      : 'Enter Admin phone number and 4-digit PIN.'}
                </p>
              </div>
              <ShieldCheck className="h-8 w-8 text-[#D4AF37] shrink-0" />
            </div>

            {/* White #FFFFFF Body */}
            <div className="p-5 sm:p-6 space-y-5 bg-[#FFFFFF] text-[#0A0A0A]">
              {activeActorId && currentVendor && (
                <div className="rounded-xl border border-[#D4AF37] bg-[#D4AF37]/15 p-3.5 text-xs space-y-2">
                  <p className="font-bold text-[#0A0A0A]">
                    Currently logged in as Vendor: {currentVendor.brandName} ({currentVendor.phone}).
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Link
                      to="/vendor/dashboard"
                      className="inline-flex items-center px-3 py-1.5 rounded-lg bg-[#0A0A0A] text-[#FFFFFF] font-bold"
                    >
                      Go to Vendor Dashboard
                    </Link>
                    <button
                      type="button"
                      onClick={signOutUser}
                      className="inline-flex items-center px-3 py-1.5 rounded-lg border border-[#0A0A0A] text-[#0A0A0A] font-bold cursor-pointer"
                    >
                      Sign Out
                    </button>
                  </div>
                </div>
              )}

              {/* Login Method Switcher */}
              <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#F5F5F5] border border-[#0A0A0A]/15">
                <button
                  type="button"
                  onClick={() => {
                    setLoginMethod('email');
                    setShowForgotPin(false);
                    setLoginError(null);
                  }}
                  className={`h-10 rounded-lg text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    loginMethod === 'email'
                      ? 'bg-[#0A0A0A] text-[#D4AF37]'
                      : 'text-[#333333] hover:text-[#0A0A0A]'
                  }`}
                >
                  <Mail className="h-4 w-4" />
                  Email &amp; Password
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLoginMethod('phone');
                    setShowCreateNewAdmin(false);
                    setLoginError(null);
                  }}
                  className={`h-10 rounded-lg text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    loginMethod === 'phone'
                      ? 'bg-[#0A0A0A] text-[#D4AF37]'
                      : 'text-[#333333] hover:text-[#0A0A0A]'
                  }`}
                >
                  <Phone className="h-4 w-4" />
                  Phone &amp; Password
                </button>
              </div>

              {loginMethod === 'email' ? (
                showCreateNewAdmin ? (
                  <form onSubmit={handleCreateNewAdminAccount} className="space-y-4">
                    <div className="rounded-xl border border-[#D4AF37] bg-[#D4AF37]/10 p-3.5 text-xs text-[#0A0A0A] space-y-1">
                      <p className="font-extrabold">Reset Admin Access (No Old Password Needed)</p>
                      <p>
                        Enter the Admin Email you want to reset (or create a new one), choose a New Password, and you will be logged in immediately to the Admin Dashboard.
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-sm font-extrabold text-[#0A0A0A] flex items-center gap-1.5">
                        <Mail className="h-4 w-4 text-[#D4AF37]" />
                        Admin Email
                      </label>
                      <Input
                        required
                        type="email"
                        value={newAdminEmail}
                        onChange={(e) => setNewAdminEmail(e.target.value)}
                        placeholder={adminEmailInfo.currentAdminEmail}
                        className="h-12 text-base bg-[#FFFFFF] text-[#0A0A0A] border-2 border-[#333333]/30 focus:border-[#D4AF37]"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-sm font-extrabold text-[#0A0A0A] flex items-center gap-1.5">
                        <Lock className="h-4 w-4 text-[#D4AF37]" />
                        New Password
                      </label>
                      <div className="relative">
                        <Input
                          required
                          type={showNewAdminPassword ? 'text' : 'password'}
                          minLength={6}
                          value={newAdminPassword}
                          onChange={(e) => setNewAdminPassword(e.target.value)}
                          placeholder="Minimum 6 characters"
                          className="h-12 pr-12 text-base bg-[#FFFFFF] text-[#0A0A0A] border-2 border-[#333333]/30 focus:border-[#D4AF37]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowNewAdminPassword((v) => !v)}
                          aria-label={showNewAdminPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-[#333333] hover:text-[#0A0A0A] cursor-pointer"
                        >
                          {showNewAdminPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-sm font-extrabold text-[#0A0A0A] flex items-center gap-1.5">
                        <Lock className="h-4 w-4 text-[#D4AF37]" />
                        Confirm New Password
                      </label>
                      <div className="relative">
                        <Input
                          required
                          type={showConfirmAdminPassword ? 'text' : 'password'}
                          minLength={6}
                          value={confirmNewAdminPassword}
                          onChange={(e) => setConfirmNewAdminPassword(e.target.value)}
                          placeholder="Re-enter your new password"
                          className="h-12 pr-12 text-base bg-[#FFFFFF] text-[#0A0A0A] border-2 border-[#333333]/30 focus:border-[#D4AF37]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmAdminPassword((v) => !v)}
                          aria-label={showConfirmAdminPassword ? 'Hide confirm password' : 'Show confirm password'}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-[#333333] hover:text-[#0A0A0A] cursor-pointer"
                        >
                          {showConfirmAdminPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>

                    {loginError && (
                      <div
                        role="alert"
                        className="rounded-xl border-2 border-[#DC2626] bg-[#DC2626]/10 px-3.5 py-2.5 text-sm font-bold text-[#DC2626]"
                      >
                        {loginError}
                      </div>
                    )}

                    <Button
                      type="submit"
                      disabled={loginBusy}
                      className="w-full h-14 rounded-xl bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 text-base font-extrabold"
                    >
                      <KeyRound className="h-5 w-5" />
                      {loginBusy ? 'Resetting & Logging In...' : 'Reset Password & Login'}
                    </Button>

                    <button
                      type="button"
                      onClick={() => {
                        setShowCreateNewAdmin(false);
                        setLoginError(null);
                      }}
                      className="w-full h-10 rounded-xl border border-[#333333]/30 text-xs font-extrabold text-[#0A0A0A] hover:bg-[#F5F5F5] cursor-pointer"
                    >
                      Back to Admin Login
                    </button>
                  </form>
                ) : (
                showActivateInviteCode ? (
                  <form onSubmit={handleActivateByEmailCode} className="space-y-4">
                    <div className="rounded-xl border border-[#D4AF37] bg-[#D4AF37]/10 p-3.5 text-xs text-[#0A0A0A] space-y-1">
                      <p className="font-extrabold">Activate Pending Admin Invite</p>
                      <p>Enter your invited email, the 6-digit Admin Code from the Owner, and create your password. Code expires in 24 hours.</p>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-sm font-extrabold text-[#0A0A0A] block">Invited Admin Email</label>
                      <Input
                        required
                        type="email"
                        value={activateCodeEmail}
                        onChange={(e) => setActivateCodeEmail(e.target.value)}
                        placeholder="e.g. admin@egooleapp.com.ng"
                        className="h-12 text-base bg-[#FFFFFF] text-[#0A0A0A] border-2 border-[#333333]/30 focus:border-[#D4AF37]"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-sm font-extrabold text-[#0A0A0A] flex items-center justify-between">
                        <span>6-Digit Admin Code</span>
                        <span className="text-[11px] font-bold text-amber-700">Code expires in 24 hours</span>
                      </label>
                      <Input
                        required
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={activateCodeValue}
                        onChange={(e) => setActivateCodeValue(e.target.value.replace(/\D+/g, '').slice(0, 6))}
                        placeholder="6-digit code"
                        className="h-12 text-lg font-mono tracking-[0.3em] text-center bg-[#FFFFFF] text-[#0A0A0A] border-2 border-[#333333]/30 focus:border-[#D4AF37]"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-sm font-extrabold text-[#0A0A0A] block">Full Name (Optional)</label>
                      <Input
                        type="text"
                        value={activateCodeName}
                        onChange={(e) => setActivateCodeName(e.target.value)}
                        placeholder="e.g. Pascal Agwuna"
                        className="h-11 text-sm bg-[#FFFFFF] text-[#0A0A0A] border-2 border-[#333333]/30 focus:border-[#D4AF37]"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <label className="text-sm font-extrabold text-[#0A0A0A] block">Create Password</label>
                        <Input
                          required
                          type="password"
                          minLength={6}
                          value={activateCodePassword}
                          onChange={(e) => setActivateCodePassword(e.target.value)}
                          placeholder="Min 6 chars"
                          className="h-11 text-sm bg-[#FFFFFF] text-[#0A0A0A] border-2 border-[#333333]/30 focus:border-[#D4AF37]"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-sm font-extrabold text-[#0A0A0A] block">Confirm Password</label>
                        <Input
                          required
                          type="password"
                          minLength={6}
                          value={activateCodeConfirm}
                          onChange={(e) => setActivateCodeConfirm(e.target.value)}
                          placeholder="Re-enter"
                          className="h-11 text-sm bg-[#FFFFFF] text-[#0A0A0A] border-2 border-[#333333]/30 focus:border-[#D4AF37]"
                        />
                      </div>
                    </div>

                    {loginError && (
                      <div
                        role="alert"
                        className="rounded-xl border-2 border-[#DC2626] bg-[#DC2626]/10 px-3.5 py-2.5 text-sm font-bold text-[#DC2626]"
                      >
                        {loginError}
                      </div>
                    )}

                    <Button
                      type="submit"
                      disabled={loginBusy}
                      className="w-full h-12 rounded-xl bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 text-sm font-extrabold"
                    >
                      {loginBusy ? 'Activating...' : 'Verify Code & Activate Admin'}
                    </Button>

                    <button
                      type="button"
                      onClick={() => {
                        setShowActivateInviteCode(false);
                        setLoginError(null);
                      }}
                      className="w-full h-10 rounded-xl border border-[#333333]/30 text-xs font-extrabold text-[#0A0A0A] hover:bg-[#F5F5F5] cursor-pointer"
                    >
                      Back to Admin Login
                    </button>
                  </form>
                ) : (
                  <div className="space-y-4">
                    <form onSubmit={handleAdminEmailLogin} className="space-y-4">
                      <div className="space-y-1.5">
                        <label className="text-sm font-extrabold text-[#0A0A0A] flex items-center gap-1.5">
                          <Mail className="h-4 w-4 text-[#D4AF37]" />
                          Email
                        </label>
                        <Input
                          required
                          type="email"
                          value={adminLoginEmail}
                          onChange={(e) => setAdminLoginEmail(e.target.value)}
                          placeholder={adminEmailInfo.currentAdminEmail}
                          className="h-12 text-base bg-[#FFFFFF] text-[#0A0A0A] border-2 border-[#333333]/30 focus:border-[#D4AF37]"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-sm font-extrabold text-[#0A0A0A] flex items-center gap-1.5">
                          <Lock className="h-4 w-4 text-[#D4AF37]" />
                          Password
                        </label>
                        <div className="relative">
                          <Input
                            required
                            type={showLoginPassword ? 'text' : 'password'}
                            value={adminLoginPassword}
                            onChange={(e) => setAdminLoginPassword(e.target.value)}
                            placeholder="Enter your admin password"
                            className="h-12 pr-12 text-base bg-[#FFFFFF] text-[#0A0A0A] border-2 border-[#333333]/30 focus:border-[#D4AF37]"
                          />
                          <button
                            type="button"
                            onClick={() => setShowLoginPassword((v) => !v)}
                            aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-[#333333] hover:text-[#0A0A0A] cursor-pointer"
                          >
                            {showLoginPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                          </button>
                        </div>
                      </div>

                      <SecurityOtpPrompt
                        identifier={adminLoginEmail}
                        role="admin"
                        channel="email"
                      />

                      {loginError && (
                        <div
                          role="alert"
                          className="rounded-xl border-2 border-[#DC2626] bg-[#DC2626]/10 px-3.5 py-2.5 text-sm font-bold text-[#DC2626]"
                        >
                          {loginError}
                        </div>
                      )}

                      <Button
                        type="submit"
                        disabled={loginBusy}
                        className="w-full h-14 rounded-xl bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 text-base font-extrabold"
                      >
                        <LogIn className="h-5 w-5" />
                        {loginBusy ? 'Logging In...' : 'Login'}
                      </Button>
                    </form>

                    <div className="space-y-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setShowActivateInviteCode(true);
                          setActivateCodeEmail((prev) => prev || adminLoginEmail);
                          setLoginError(null);
                        }}
                        className="w-full h-11 rounded-xl border-2 border-[#16A34A] bg-[#16A34A]/10 text-[#15803D] hover:bg-[#16A34A]/20 text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                      >
                        <ShieldCheck className="h-4 w-4" />
                        Have a 6-digit Admin Invite Code? Activate Here
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setShowCreateNewAdmin(true);
                          setNewAdminEmail((prev) => prev || adminLoginEmail || adminEmailInfo.currentAdminEmail);
                          setLoginError(null);
                          setLoginResetSuccess(null);
                        }}
                        className="w-full h-11 rounded-xl border-2 border-[#0A0A0A] bg-[#FFFFFF] text-[#0A0A0A] hover:bg-[#F5F5F5] text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                      >
                        <KeyRound className="h-4 w-4 text-[#D4AF37]" />
                        Forgot Password? Reset Admin Access
                      </button>
                    </div>

                    <div className="pt-2 border-t border-[#F5F5F5] space-y-2">
                      <Button
                        type="button"
                        variant="outline"
                        disabled={loginBusy}
                        onClick={handleGoogleAdminLogin}
                        className="w-full h-11 rounded-xl border-2 border-[#0A0A0A] bg-[#FFFFFF] text-[#0A0A0A] hover:bg-[#F5F5F5] text-xs sm:text-sm font-extrabold"
                      >
                        <ShieldCheck className="h-4 w-4 text-[#D4AF37]" />
                        Sign in with Google Owner Account
                      </Button>
                    </div>
                  </div>
                )
                )
              ) : (
                <div className="space-y-4">
                  {!adminPhoneClaimed && (
                    <div className="rounded-xl border-2 border-[#D4AF37] bg-[#D4AF37]/10 p-4 space-y-3">
                      <div className="flex items-start gap-2.5">
                        <ShieldCheck className="h-5 w-5 text-[#D4AF37] shrink-0 mt-0.5" />
                        <div className="space-y-1">
                          <p className="text-sm font-extrabold text-[#0A0A0A]">
                            First-Time Admin Phone &amp; PIN Setup
                          </p>
                          <p className="text-xs text-[#333333]">
                            No Admin phone account is registered yet. Claim Admin access with your 11-digit Nigerian phone number and 4-digit PIN.
                          </p>
                        </div>
                      </div>
                      <Button
                        type="button"
                        onClick={() => {
                          setShowFirstTimeSetup((v) => !v);
                          setLoginError(null);
                        }}
                        className="w-full h-11 rounded-xl bg-[#0A0A0A] text-[#D4AF37] hover:bg-[#0A0A0A]/90 font-extrabold text-sm"
                      >
                        {showFirstTimeSetup ? 'Back to Admin Login' : 'Set Up Admin Phone & PIN'}
                      </Button>
                    </div>
                  )}

                  {showForgotPin ? (
                    <PhoneNamePinResetForm
                      initialPhone={adminLoginPhone}
                      requireAdmin
                      onCancel={() => {
                        setShowForgotPin(false);
                        setLoginError(null);
                      }}
                      onSuccess={(cleanPhone) => {
                        setShowForgotPin(false);
                        setShowFirstTimeSetup(false);
                        setAdminLoginPhone(cleanPhone);
                        setAdminLoginPin('');
                        setLoginError(null);
                        setLoginResetSuccess('Admin PIN reset saved! Log in with your new 4-digit PIN.');
                      }}
                    />
                  ) : showFirstTimeSetup && !adminPhoneClaimed ? (
                    <form onSubmit={handleFirstTimeAdminSetup} className="space-y-4">
                      <div className="space-y-1.5">
                        <label className="text-sm font-extrabold text-[#0A0A0A] block">
                          Admin Name
                        </label>
                        <Input
                          required
                          value={setupName}
                          onChange={(e) => setSetupName(e.target.value)}
                          placeholder="e.g. Stanley (EGO OLE Owner)"
                          className="h-12 text-base bg-[#FFFFFF] text-[#0A0A0A] border-2 border-[#333333]/30 focus:border-[#D4AF37]"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-sm font-extrabold text-[#0A0A0A] flex items-center gap-1.5">
                          <Phone className="h-4 w-4 text-[#D4AF37]" />
                          Enter your phone number
                        </label>
                        <Input
                          required
                          type="tel"
                          inputMode="tel"
                          value={setupPhone}
                          onChange={(e) => setSetupPhone(normalizePhone(e.target.value))}
                          placeholder="0813 861 1234 or +234 813 861 1234"
                          className="h-12 text-base font-mono tracking-wide bg-[#FFFFFF] text-[#0A0A0A] border-2 border-[#333333]/30 focus:border-[#D4AF37]"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                          <label className="text-sm font-extrabold text-[#0A0A0A] block">
                            Create 4-digit PIN
                          </label>
                          <Input
                            required
                            type="password"
                            inputMode="numeric"
                            maxLength={4}
                            value={setupPin}
                            onChange={(e) => setSetupPin(cleanDigits(e.target.value).slice(0, 4))}
                            placeholder="••••"
                            className="h-12 text-xl font-mono tracking-[0.4em] bg-[#FFFFFF] text-[#0A0A0A] border-2 border-[#333333]/30 focus:border-[#D4AF37]"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <label className="text-sm font-extrabold text-[#0A0A0A] block">
                            Confirm PIN
                          </label>
                          <Input
                            required
                            type="password"
                            inputMode="numeric"
                            maxLength={4}
                            value={setupConfirmPin}
                            onChange={(e) => setSetupConfirmPin(cleanDigits(e.target.value).slice(0, 4))}
                            placeholder="••••"
                            className="h-12 text-xl font-mono tracking-[0.4em] bg-[#FFFFFF] text-[#0A0A0A] border-2 border-[#333333]/30 focus:border-[#D4AF37]"
                          />
                        </div>
                      </div>

                      {loginError && (
                        <div
                          role="alert"
                          className="rounded-xl border-2 border-[#DC2626] bg-[#DC2626]/10 px-3.5 py-2.5 text-sm font-bold text-[#DC2626]"
                        >
                          {loginError}
                        </div>
                      )}

                      <Button
                        type="submit"
                        disabled={loginBusy}
                        className="w-full h-14 rounded-xl bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 text-base font-extrabold"
                      >
                        <ShieldCheck className="h-5 w-5" />
                        {loginBusy ? 'Creating Admin...' : 'Save Admin Phone & PIN'}
                      </Button>
                    </form>
                  ) : (
                    <form onSubmit={handleAdminPhoneLogin} className="space-y-4">
                      {loginResetSuccess && (
                        <div className="rounded-xl border-2 border-[#16A34A] bg-[#16A34A]/10 px-3.5 py-2.5 text-sm font-bold text-[#15803D]">
                          {loginResetSuccess}
                        </div>
                      )}

                      <div className="space-y-1.5">
                        <label className="text-sm font-extrabold text-[#0A0A0A] flex items-center gap-1.5">
                          <Phone className="h-4 w-4 text-[#D4AF37]" />
                          Phone Number
                        </label>
                        <Input
                          required
                          type="tel"
                          inputMode="tel"
                          value={adminLoginPhone}
                          onChange={(e) => setAdminLoginPhone(normalizePhone(e.target.value))}
                          placeholder="0813 861 1234 or +234 813 861 1234"
                          className="h-12 text-base font-mono tracking-wide bg-[#FFFFFF] text-[#0A0A0A] border-2 border-[#333333]/30 focus:border-[#D4AF37]"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-sm font-extrabold text-[#0A0A0A] flex items-center gap-1.5">
                          <Lock className="h-4 w-4 text-[#D4AF37]" />
                          Password or PIN
                        </label>
                        <div className="relative">
                          <Input
                            required
                            type={showLoginPhonePassword ? 'text' : 'password'}
                            maxLength={64}
                            value={adminLoginPin}
                            onChange={(e) => setAdminLoginPin(e.target.value)}
                            placeholder="Enter your password or 4-digit PIN"
                            className="h-12 pr-12 text-base bg-[#FFFFFF] text-[#0A0A0A] border-2 border-[#333333]/30 focus:border-[#D4AF37]"
                          />
                          <button
                            type="button"
                            onClick={() => setShowLoginPhonePassword((v) => !v)}
                            aria-label={showLoginPhonePassword ? 'Hide password' : 'Show password'}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-[#333333] hover:text-[#0A0A0A] cursor-pointer"
                          >
                            {showLoginPhonePassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                          </button>
                        </div>
                      </div>

                      {loginError && (
                        <div
                          role="alert"
                          className="rounded-xl border-2 border-[#DC2626] bg-[#DC2626]/10 px-3.5 py-2.5 text-sm font-bold text-[#DC2626]"
                        >
                          {loginError}
                        </div>
                      )}

                      <Button
                        type="submit"
                        disabled={loginBusy}
                        className="w-full h-14 rounded-xl bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 text-base font-extrabold"
                      >
                        <LogIn className="h-5 w-5" />
                        {loginBusy ? 'Logging In...' : 'Login as Admin'}
                      </Button>

                      {adminPhoneClaimed && (
                        <button
                          type="button"
                          onClick={() => {
                            setShowForgotPin(true);
                            setLoginError(null);
                            setLoginResetSuccess(null);
                          }}
                          className="w-full h-11 rounded-xl border-2 border-[#0A0A0A] bg-[#FFFFFF] text-[#0A0A0A] hover:bg-[#F5F5F5] text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                        >
                          <KeyRound className="h-4 w-4 text-[#D4AF37]" />
                          Forgot PIN? Reset with Phone + Name Code
                        </button>
                      )}
                    </form>
                  )}
                </div>
              )}

              <div className="pt-2 border-t border-[#F5F5F5]">
                <a
                  href={ADMIN_SUPPORT_TEL}
                  className="w-full h-10 rounded-xl border border-[#333333]/25 bg-[#F5F5F5]/60 text-[#333333] hover:bg-[#F5F5F5] hover:text-[#0A0A0A] text-xs font-bold flex items-center justify-center gap-2 transition-colors"
                >
                  <PhoneCall className="h-3.5 w-3.5 text-[#D4AF37]" />
                  Need help? Call Admin ({ADMIN_SUPPORT_PHONE_DISPLAY})
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const activeAdminEmailDisplay =
    activeAdminAccount?.email ||
    user?.email ||
    (currentVendor ? `${currentVendor.brandName} (${currentVendor.phone})` : adminEmailInfo.currentAdminEmail);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-8 space-y-6 bg-[#FFFFFF] dark:bg-[#0A0A0A] min-h-[75vh]">
      <div className="rounded-2xl bg-[#0A0A0A] text-[#FFFFFF] border-2 border-[#D4AF37] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-md">
        <div className="flex items-center gap-3.5">
          <BrandLogo sizeClass="h-11 w-11" />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#FFFFFF]">
                Admin Dashboard
              </h1>
              <span className="inline-flex items-center gap-1 rounded-md bg-[#D4AF37] px-2.5 py-0.5 text-[11px] font-extrabold text-[#0A0A0A]">
                <ShieldCheck className="h-3.5 w-3.5" />
                {activeAdminAccount
                  ? `ADMIN · ${activeAdminAccount.email}`
                  : currentVendor
                    ? `ADMIN · ${currentVendor.phone}`
                    : 'SUPER ADMIN'}
              </span>
            </div>
            <p className="text-xs sm:text-sm font-mono font-bold text-[#D4AF37] mt-1 flex items-center gap-1.5">
              <Mail className="h-3.5 w-3.5 shrink-0" />
              Current Admin: {activeAdminEmailDisplay}
            </p>
            <p className="text-xs sm:text-sm text-[#FFFFFF]/80 mt-0.5">
              Manage vendors, suspend or delete stalls, moderate products, and reset vendor PINs.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <Button asChild size="sm" className="flex-1 sm:flex-none bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 font-extrabold min-h-[40px]">
            <Link to="/stalls">View Public Stalls</Link>
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={async () => {
              await signOutUser();
              navigate(
                location.pathname === '/stanon-owner-0911' ? '/stanon-owner-0911' : '/ego-ole-owner-2026',
                { replace: true }
              );
            }}
            className="flex-1 sm:flex-none border border-[#D4AF37] bg-transparent text-[#FFFFFF] hover:bg-[#FFFFFF]/10 font-extrabold min-h-[40px]"
          >
            <LogOut className="h-4 w-4" />
            Logout
          </Button>
        </div>
      </div>

      {adminResetNotice && (
        <div className="rounded-xl border-2 border-[#16A34A] bg-[#16A34A]/10 px-4 py-3 text-sm font-extrabold text-[#15803D] dark:text-[#4ADE80] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Check className="h-4 w-4 shrink-0" />
            <span>
              {adminResetNotice} — Signed in as{' '}
              <span className="font-mono underline">{activeAdminEmailDisplay}</span>
            </span>
          </div>
          <button
            type="button"
            onClick={() => setAdminResetNotice(null)}
            className="text-xs font-bold underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {pendingAdvertList.length > 0 && (
        <div
          role="alert"
          className="rounded-xl border-2 border-[#DC2626] bg-[#DC2626]/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm"
        >
          <div className="flex items-start gap-3 min-w-0">
            <div className="h-9 w-9 rounded-lg bg-[#DC2626] text-[#FFFFFF] flex items-center justify-center shrink-0">
              <Megaphone className="h-5 w-5" />
            </div>
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-[#DC2626] text-[#FFFFFF] px-2.5 py-0.5 text-[11px] font-black uppercase">
                  {pendingAdvertList.length} Pending Advert{pendingAdvertList.length > 1 ? 's' : ''}
                </span>
                <p className="text-sm font-extrabold text-[#DC2626] dark:text-[#FCA5A5]">
                  New Advert Application{pendingAdvertList.length > 1 ? 's' : ''} Awaiting Review
                </p>
              </div>
              <div className="space-y-0.5">
                {pendingAdvertList.slice(0, 3).map((ad) => {
                  const matchedPlan = EGO_OLE_ADVERT_PLANS.find((p) => p.months === (ad.planMonths || 1));
                  const planText =
                    ad.sponsorDuration || matchedPlan?.durationLabel || `${ad.planMonths || 1} Month${(ad.planMonths || 1) === 1 ? '' : 's'}`;
                  const planPrice =
                    ad.amountPaid && ad.amountPaid > 0
                      ? ad.amountPaid
                      : matchedPlan?.price ?? DEFAULT_ADVERT_MONTHLY_PRICE * (ad.planMonths || 1);
                  return (
                    <p
                      key={ad.id}
                      className="text-xs font-bold text-[#0A0A0A] dark:text-[#F5F5F5] truncate"
                    >
                      New Advert Application from{' '}
                      <span className="underline">{ad.businessName || ad.advertiserName}</span> -{' '}
                      {planText} - {formatNaira(planPrice)}
                    </p>
                  );
                })}
                {pendingAdvertList.length > 3 && (
                  <p className="text-[11px] font-semibold text-[#DC2626] dark:text-[#FCA5A5]">
                    +{pendingAdvertList.length - 3} more pending advert application(s)
                  </p>
                )}
              </div>
            </div>
          </div>
          <Button
            type="button"
            size="sm"
            onClick={() => {
              setActiveTab('adverts');
              setAdvertSubTab('pending');
              setAdvertFilter('pending');
            }}
            className="bg-[#DC2626] hover:bg-[#DC2626]/90 text-[#FFFFFF] font-extrabold shrink-0"
          >
            Open Pending Adverts ({pendingAdvertList.length})
          </Button>
        </div>
      )}

      {incomingAdvertAlert && (
        <div
          role="status"
          className="rounded-xl border-2 border-[#D4AF37] bg-[#0A0A0A] text-[#FFFFFF] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-lg"
        >
          <div className="flex items-start gap-3 min-w-0">
            <div className="h-9 w-9 rounded-lg bg-[#D4AF37] text-[#0A0A0A] flex items-center justify-center shrink-0">
              <Bell className="h-5 w-5" />
            </div>
            <div className="min-w-0 space-y-0.5">
              <p className="text-xs font-black uppercase tracking-wider text-[#D4AF37]">
                Live Notification · New Advert Submitted
              </p>
              <p className="text-sm font-extrabold text-[#FFFFFF] truncate">
                New Advert Application from{' '}
                {incomingAdvertAlert.businessName || incomingAdvertAlert.advertiserName} —{' '}
                {incomingAdvertAlert.sponsorDuration || `${incomingAdvertAlert.planMonths || 1} Mo`} —{' '}
                {formatNaira(
                  incomingAdvertAlert.amountPaid && incomingAdvertAlert.amountPaid > 0
                    ? incomingAdvertAlert.amountPaid
                    : DEFAULT_ADVERT_MONTHLY_PRICE * (incomingAdvertAlert.planMonths || 1)
                )}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button
              type="button"
              size="sm"
              onClick={() => {
                setIncomingAdvertAlert(null);
                setActiveTab('adverts');
                setAdvertSubTab('pending');
                setAdvertFilter('pending');
              }}
              className="bg-[#16A34A] hover:bg-[#15803D] text-[#FFFFFF] font-extrabold"
            >
              Review Now
            </Button>
            <button
              type="button"
              onClick={() => setIncomingAdvertAlert(null)}
              className="h-9 px-3 rounded-lg border border-[#333333] text-xs font-bold text-[#F5F5F5] hover:border-[#D4AF37] cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

       {/* PLAN LOCK CONTROL CARD (Front of Admin Dashboard Home) */}
      <Card className="p-5 sm:p-6 border-2 border-[#D4AF37] bg-[#0A0A0A] text-[#FFFFFF] shadow-xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Lock className="h-6 w-6 text-[#D4AF37]" />
              <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#FFFFFF]">
                PLAN LOCK CONTROL
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-[#F5F5F5]">
              OFF = Vendors join free. ON = Vendors must choose plan + pay before stall opens.
            </p>
          </div>

          <div className="flex items-center gap-3 bg-[#161616] p-3 rounded-xl border border-[#333333]">
            <div className="text-right">
              <span className="text-[10px] font-bold text-[#F5F5F5] uppercase block">
                Current Status
              </span>
              <span className={`text-sm sm:text-base font-extrabold font-mono ${paymentSettings.planLockEnabled ? 'text-[#DC2626]' : 'text-[#16A34A]'}`}>
                {paymentSettings.planLockEnabled ? 'LOCKED MODE' : 'FREE MODE (Unlocked)'}
              </span>
            </div>

            <button
              type="button"
              onClick={async () => {
                try {
                  const nextVal = !paymentSettings.planLockEnabled;
                  const saved = await updatePaymentSettings({
                    ...paymentSettings,
                    planLockEnabled: nextVal,
                  });
                  setLastSavedAtIso(saved.updatedAt || new Date().toISOString());
                } catch (err) {
                  const msg = err instanceof Error ? err.message : String(err);
                  setSettingsError(msg);
                }
              }}
              className={`relative inline-flex h-10 w-20 shrink-0 cursor-pointer rounded-full border-2 border-[#D4AF37] transition-colors duration-200 ease-in-out focus:outline-none ${
                paymentSettings.planLockEnabled ? 'bg-[#16A34A]' : 'bg-[#333333]'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-9 w-9 transform rounded-full bg-[#FFFFFF] shadow-lg ring-0 transition duration-200 ease-in-out flex items-center justify-center text-[10px] font-extrabold text-[#0A0A0A] ${
                  paymentSettings.planLockEnabled ? 'translate-x-10' : 'translate-x-0'
                }`}
              >
                {paymentSettings.planLockEnabled ? 'ON' : 'OFF'}
              </span>
            </button>
          </div>
        </div>
      </Card>

      {disputedOrders.length > 0 && (
        <div
          role="alert"
          className="rounded-xl border-2 border-[#DC2626] bg-[#DC2626]/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="h-5 w-5 text-[#DC2626] shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-extrabold text-[#DC2626] dark:text-[#FCA5A5]">
                {disputedOrders.length} Safe Pay Dispute{disputedOrders.length > 1 ? 's' : ''} Open — Funds Held in Escrow
              </p>
              <p className="text-xs text-[#0A0A0A] dark:text-[#F5F5F5]">
                Buyers reported delivery issues on Order{disputedOrders.length > 1 ? 's' : ''}:{' '}
                {disputedOrders.map((d) => d.orderCode).join(', ')}. Payouts remain ON HOLD until you review.
              </p>
            </div>
          </div>
          <Button
            type="button"
            size="sm"
            onClick={() => {
              setOrderDisputeFilter('disputed');
              setActiveTab('orders_disputes');
            }}
            className="bg-[#DC2626] hover:bg-[#DC2626]/90 text-[#FFFFFF] font-extrabold shrink-0"
          >
            Review Disputes ({disputedOrders.length})
          </Button>
        </div>
      )}

      {/* ADMIN SIMPLIFIED PAYMENT MODE CONTROL */}
      {(() => {
        const derivedControls = getDerivedPaymentControls(paymentSettings);
        const activeModeId = derivedControls.paymentMode;
        const activeModeLabel = getPaymentModeLabel(activeModeId);

        const handleToggleField = async (
          key:
            | 'showVendorAccountToBuyer'
            | 'paymentMessagesEnabled'
            | 'showDigitalReceipt'
            | 'sendReceiptToWhatsApp',
          title: string,
          currentVal: boolean
        ) => {
          const nextVal = !currentVal;
          setPaymentControlError(null);
          setPaymentControlMsg('Saving...');
          setSavingControlKeys((prev) => ({ ...prev, [key]: true }));
          try {
            const saved = await updatePaymentSettings({ [key]: nextVal });
            setLastSavedAtIso(saved.updatedAt || new Date().toISOString());
            setPaymentControlMsg(`Saved — ${title} set to ${nextVal ? 'ON' : 'OFF'}.`);
          } catch (err) {
            setPaymentControlMsg(null);
            setPaymentControlError(
              err instanceof Error ? err.message : 'Unable to save payment setting.'
            );
          } finally {
            setSavingControlKeys((prev) => ({ ...prev, [key]: false }));
          }
        };

        const handleSaveCommission = async (e?: React.FormEvent) => {
          if (e) e.preventDefault();
          const parsed = Number(commissionDraft);
          if (!Number.isFinite(parsed) || parsed < 0 || parsed > 50) {
            setPaymentControlError('Safe Pay Commission % must be between 0 and 50.');
            return;
          }
          const cleanPct = Math.round(parsed * 100) / 100;
          setPaymentControlError(null);
          setPaymentControlMsg('Saving...');
          setSavingControlKeys((prev) => ({ ...prev, safePayCommissionPercent: true }));
          try {
            const saved = await updatePaymentSettings({
              safePayCommissionPercent: cleanPct,
            });
            setLastSavedAtIso(saved.updatedAt || new Date().toISOString());
            setCommissionDraft(String(saved.safePayCommissionPercent ?? cleanPct));
            setPaymentControlMsg(`Saved — Safe Pay Commission % set to ${cleanPct}%.`);
          } catch (err) {
            setPaymentControlMsg(null);
            setPaymentControlError(
              err instanceof Error ? err.message : 'Unable to save Safe Pay Commission %.'
            );
          } finally {
            setSavingControlKeys((prev) => ({ ...prev, safePayCommissionPercent: false }));
          }
        };

        const renderBooleanRow = (
          key:
            | 'showVendorAccountToBuyer'
            | 'paymentMessagesEnabled'
            | 'showDigitalReceipt'
            | 'sendReceiptToWhatsApp',
          title: string,
          sub: string,
          isOn: boolean,
          blockedReason?: string,
          options?: { disabled?: boolean; isChild?: boolean }
        ) => {
          const isRowSaving = Boolean(savingControlKeys[key]);
          const isDisabled = Boolean(options?.disabled);
          const isChild = Boolean(options?.isChild);
          return (
            <div
              key={key}
              data-disabled={isDisabled ? 'true' : 'false'}
              className={`flex items-center justify-between gap-3 rounded-xl p-3.5 border transition-opacity ${
                isDisabled
                  ? 'bg-[#111111] border-[#262626] opacity-55'
                  : 'bg-[#161616] border-[#333333]'
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  {isChild && (
                    <span
                      aria-hidden="true"
                      className="text-xs font-bold text-[#D4AF37]/80 select-none"
                    >
                      ↳
                    </span>
                  )}
                  <p
                    className={`text-xs sm:text-sm font-extrabold ${
                      isDisabled ? 'text-[#A3A3A3]' : 'text-[#FFFFFF]'
                    }`}
                  >
                    {title}
                  </p>
                </div>
                <p
                  className={`text-[11px] mt-0.5 ${
                    isDisabled ? 'text-[#8A8A8A]' : 'text-[#F5F5F5]/80'
                  }`}
                >
                  {sub}
                </p>
                {blockedReason && (
                  <p className="text-[11px] font-bold text-[#FBBF24] mt-1">{blockedReason}</p>
                )}
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={isOn}
                aria-disabled={isDisabled}
                aria-label={title}
                disabled={isRowSaving || isDisabled}
                onClick={() => {
                  if (isDisabled) return;
                  void handleToggleField(key, title, isOn);
                }}
                className={`relative inline-flex h-9 w-16 shrink-0 rounded-full border-2 transition-colors ${
                  isDisabled
                    ? 'cursor-not-allowed border-[#525252] bg-[#262626]'
                    : `cursor-pointer border-[#D4AF37] disabled:opacity-50 ${
                        isOn ? 'bg-[#16A34A]' : 'bg-[#333333]'
                      }`
                }`}
              >
                <span
                  className={`pointer-events-none inline-flex h-8 w-8 items-center justify-center rounded-full text-[10px] font-extrabold shadow transition-transform ${
                    isDisabled ? 'bg-[#A3A3A3] text-[#171717]' : 'bg-[#FFFFFF] text-[#0A0A0A]'
                  } ${isOn ? 'translate-x-7' : 'translate-x-0'}`}
                >
                  {isOn ? 'ON' : 'OFF'}
                </span>
              </button>
            </div>
          );
        };

        return (
          <Card className="p-5 sm:p-6 border-2 border-[#D4AF37] bg-[#0A0A0A] text-[#FFFFFF] shadow-xl space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-6 w-6 text-[#D4AF37]" />
                  <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#FFFFFF]">
                    Payment Mode Control
                  </h2>
                </div>
                <p className="text-xs sm:text-sm text-[#F5F5F5]">
                  Master payment mode selector, Direct Pay, buyer display, digital receipt, and commission settings.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 self-start sm:self-center">
                <span className="inline-flex items-center rounded-lg bg-[#161616] border border-[#D4AF37]/60 px-3 py-1.5 text-xs font-bold text-[#F5F5F5]">
                  Last Saved: {formattedLastSaved || 'Not saved yet'}
                </span>
                <div className="inline-flex items-center gap-2 rounded-lg bg-[#D4AF37] px-3 py-1.5 text-xs font-extrabold text-[#0A0A0A]">
                  <span>Current Mode: {activeModeLabel}</span>
                  <span className="rounded bg-[#16A34A] px-1.5 py-0.5 text-[10px] font-black text-[#FFFFFF] tracking-wider">
                    LIVE
                  </span>
                </div>
              </div>
            </div>

            {/* 3 Master Mode Cards Only */}
            <div className="space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {(
                  [
                    {
                      id: 'safe_pay_only',
                      label: 'Safe Pay Only',
                      sub: 'Escrow checkout only — blocks WhatsApp & Direct Pay',
                    },
                    {
                      id: 'safe_pay_whatsapp',
                      label: 'Safe Pay + WhatsApp + Direct Pay',
                      sub: 'All checkout options visible to buyers',
                    },
                    {
                      id: 'whatsapp_only',
                      label: 'WhatsApp + Direct Pay',
                      sub: 'Direct bank transfer & locked WhatsApp orders',
                    },
                  ] as Array<{ id: CheckoutPaymentMode; label: string; sub: string }>
                ).map((opt) => {
                  const active = activeModeId === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={Boolean(savingControlKeys.paymentMode)}
                      onClick={async () => {
                        setPaymentControlError(null);
                        setPaymentControlMsg('Saving...');
                        setSavingControlKeys((prev) => ({ ...prev, paymentMode: true }));
                        setPaymentControlBusy(true);
                        try {
                          const saved = await updatePaymentSettings({ paymentMode: opt.id });
                          const savedStamp = saved.updatedAt || new Date().toISOString();
                          setLastSavedAtIso(savedStamp);
                          setPaymentControlMsg(
                            `Saved — Current Mode set to ${opt.label}.`
                          );
                        } catch (err) {
                          setPaymentControlMsg(null);
                          setPaymentControlError(
                            err instanceof Error ? err.message : 'Unable to update Payment Mode.'
                          );
                        } finally {
                          setSavingControlKeys((prev) => ({ ...prev, paymentMode: false }));
                          setPaymentControlBusy(false);
                        }
                      }}
                      className={`p-3.5 rounded-xl border-2 text-left transition-colors cursor-pointer disabled:opacity-50 ${
                        active
                          ? 'bg-[#D4AF37] text-[#0A0A0A] border-[#FFFFFF]'
                          : 'bg-[#161616] text-[#FFFFFF] border-[#333333] hover:border-[#D4AF37]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-extrabold">{opt.label}</span>
                        {active && (
                          <span className="rounded bg-[#0A0A0A] px-2 py-0.5 text-[10px] font-black text-[#D4AF37] shrink-0">
                            ACTIVE
                          </span>
                        )}
                      </div>
                      <span
                        className={`block text-[11px] mt-1 ${
                          active ? 'text-[#0A0A0A]/85 font-semibold' : 'text-[#F5F5F5]/75'
                        }`}
                      >
                        {opt.sub}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="rounded-lg border border-[#D4AF37]/40 bg-[#161616] px-3.5 py-2 text-xs text-[#F5F5F5] flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-[#D4AF37]">
                  Note: Safe Pay / Paystack not active yet.
                </span>
                {activeModeId === 'safe_pay_only' && (
                  <span className="font-bold text-[#FBBF24]">
                    Current mode blocks Direct Pay and WhatsApp Order buttons for buyers.
                  </span>
                )}
              </div>
            </div>

            {/* DIRECT PAY */}
            <div className="space-y-2">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#D4AF37]">
                DIRECT PAY
              </p>
              <div className="space-y-2">
                {renderBooleanRow(
                  'showVendorAccountToBuyer',
                  'Show Vendor Account Details to Buyer',
                  'Shows vendor bank account number & transfer narration inside Direct Pay.',
                  derivedControls.showVendorAccountToBuyer,
                  derivedControls.isSafePayOnly
                    ? 'Blocked by Safe Pay Only mode — switch mode to WhatsApp + Direct Pay to show vendor bank details.'
                    : undefined
                )}
              </div>
            </div>

            {/* BUYER DISPLAY */}
            <div className="space-y-2">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#D4AF37]">
                BUYER DISPLAY
              </p>
              <div className="space-y-2">
                {renderBooleanRow(
                  'paymentMessagesEnabled',
                  'Payment Messages (Locked)',
                  'Shows locked Order ID WhatsApp messages in checkout and orders.',
                  derivedControls.paymentMessagesEnabled,
                  derivedControls.isSafePayOnly
                    ? 'Blocked by Safe Pay Only mode — WhatsApp buttons are hidden while Safe Pay Only is active.'
                    : undefined
                )}
              </div>
            </div>

            {/* DIGITAL RECEIPT */}
            <div className="space-y-2">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#D4AF37]">
                DIGITAL RECEIPT
              </p>
              <div className="space-y-2">
                {renderBooleanRow(
                  'showDigitalReceipt',
                  'Show Digital Receipt',
                  'Allows buyers to generate, view, and download the EGO OLE digital receipt/teller.',
                  derivedControls.showDigitalReceipt
                )}
                <div
                  className={`ml-3 sm:ml-5 pl-3.5 sm:pl-4 border-l-2 ${
                    derivedControls.showDigitalReceipt
                      ? 'border-[#D4AF37]/50'
                      : 'border-[#333333]'
                  }`}
                >
                  {renderBooleanRow(
                    'sendReceiptToWhatsApp',
                    'Send Receipt to WhatsApp',
                    'Shows the WhatsApp button to send receipt confirmation after payment.',
                    derivedControls.sendReceiptToWhatsApp,
                    !derivedControls.showDigitalReceipt
                      ? 'Disabled while Show Digital Receipt is OFF.'
                      : undefined,
                    {
                      disabled: !derivedControls.showDigitalReceipt,
                      isChild: true,
                    }
                  )}
                </div>
              </div>
            </div>

            {/* FUTURE SAFE PAY */}
            <div className="space-y-2">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#D4AF37]">
                FUTURE SAFE PAY
              </p>
              <form
                onSubmit={(e) => void handleSaveCommission(e)}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-[#161616] p-3.5 border border-[#333333]"
              >
                <div>
                  <label
                    htmlFor="safe-pay-commission-input"
                    className="text-xs sm:text-sm font-extrabold text-[#FFFFFF] block"
                  >
                    Safe Pay Commission %
                  </label>
                  <p className="text-[11px] text-[#F5F5F5]/80 mt-0.5">
                    Default 5%. Applies only when Safe Pay / Paystack is activated later.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <div className="relative w-24">
                    <input
                      id="safe-pay-commission-input"
                      type="number"
                      min={0}
                      max={50}
                      step="0.5"
                      value={commissionDraft}
                      onChange={(e) => setCommissionDraft(e.target.value)}
                      className="w-full h-9 rounded-lg border border-[#D4AF37] bg-[#0A0A0A] pl-3 pr-7 font-mono text-sm font-extrabold text-[#FFFFFF] focus:outline-none"
                    />
                    <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-extrabold text-[#D4AF37]">
                      %
                    </span>
                  </div>
                  <Button
                    type="submit"
                    size="sm"
                    disabled={Boolean(savingControlKeys.safePayCommissionPercent)}
                    className="h-9 px-3.5 bg-[#D4AF37] hover:bg-[#D4AF37]/90 text-[#0A0A0A] font-extrabold text-xs"
                  >
                    {savingControlKeys.safePayCommissionPercent ? 'Saving...' : 'Save'}
                  </Button>
                </div>
              </form>
            </div>

            {paymentControlError && (
              <p className="text-xs font-bold text-[#FCA5A5]">{paymentControlError}</p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              {paymentControlSaving ? (
                <p className="font-bold text-[#D4AF37] flex items-center gap-1.5">
                  Saving...
                </p>
              ) : paymentControlMsg ? (
                <p className="font-bold text-[#D4AF37] flex items-center gap-1.5">
                  <Check className="h-4 w-4 shrink-0" />
                  {paymentControlMsg}
                </p>
              ) : (
                <span className="text-[#F5F5F5]/70">
                  Changes save directly to Supabase and persist after refresh.
                </span>
              )}
              {formattedLastSaved && (
                <span className="font-mono font-bold text-[#D4AF37]">
                  Last Saved: {formattedLastSaved}
                </span>
              )}
            </div>
          </Card>
        );
      })()}

      {/* Summary Stats: Total Stalls, Total Products, Pending Vendors */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="p-4 sm:p-5 border border-[#0A0A0A]/15 dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#0A0A0A] flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#333333] dark:text-[#F5F5F5]">
              Total Stalls
            </p>
            <p className="font-mono text-2xl sm:text-3xl font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] mt-1 tabular-nums">
              {stalls.length}
            </p>
          </div>
          <div className="h-11 w-11 rounded-xl bg-[#0A0A0A] text-[#D4AF37] flex items-center justify-center shrink-0">
            <Store className="h-5 w-5" />
          </div>
        </Card>

        <Card className="p-4 sm:p-5 border border-[#0A0A0A]/15 dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#0A0A0A] flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#333333] dark:text-[#F5F5F5]">
              Total Products
            </p>
            <p className="font-mono text-2xl sm:text-3xl font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] mt-1 tabular-nums">
              {stallItems.filter((si) => si.status === 'active').length}
            </p>
          </div>
          <div className="h-11 w-11 rounded-xl bg-[#D4AF37] text-[#0A0A0A] flex items-center justify-center shrink-0">
            <Package className="h-5 w-5" />
          </div>
        </Card>

        <Card className="p-4 sm:p-5 border border-[#0A0A0A]/15 dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#0A0A0A] flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#333333] dark:text-[#F5F5F5]">
              Pending Vendors
            </p>
            <p className="font-mono text-2xl sm:text-3xl font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] mt-1 tabular-nums">
              {stalls.filter((s) => s.approvalStatus === 'pending').length + pendingVendorRequests.length}
            </p>
          </div>
          <div className="h-11 w-11 rounded-xl bg-[#0A0A0A] text-[#D4AF37] border border-[#D4AF37] flex items-center justify-center shrink-0">
            <Clock className="h-5 w-5" />
          </div>
        </Card>
      </div>

      {/* Pending Vendor Applications Notification Alert Banner */}
      {pendingVendorRequests.length > 0 && (
        <div
          role="status"
          className="rounded-xl border-2 border-[#D4AF37] bg-[#0A0A0A] text-[#FFFFFF] px-4 py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
        >
          <div className="space-y-1 min-w-0">
            <p className="text-xs sm:text-sm font-extrabold text-[#D4AF37] flex items-center gap-2">
              <Clock className="h-4 w-4 shrink-0" />
              {pendingVendorRequests.length} Pending Vendor{' '}
              {pendingVendorRequests.length === 1 ? 'Application' : 'Applications'} Waiting for Approval
            </p>
            <div className="space-y-0.5 text-xs text-[#F5F5F5]/90">
              {pendingVendorRequests.slice(0, 3).map((req) => (
                <p key={req.id} className="truncate">
                  New vendor application: <strong className="text-[#FFFFFF]">{req.marketOrStall}</strong>,{' '}
                  {req.marketName || req.state || req.marketOrStall}, Plan:{' '}
                  <strong className="text-[#D4AF37]">{req.planName || 'Not specified'}</strong>, Phone:{' '}
                  <span className="font-mono">{req.phone}</span>
                </p>
              ))}
            </div>
          </div>
          <Button
            type="button"
            onClick={() => setActiveTab('vendors')}
            className="bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 font-extrabold shrink-0"
          >
            Review Applications ({pendingVendorRequests.length})
          </Button>
        </div>
      )}

      {/* Platform Business Analytics (Admin Only) */}
      <Card className="p-4 sm:p-5 border border-[#16A34A]/35 bg-[#FFFFFF] dark:bg-[#0E1410] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#16A34A]">
              Admin Only · Banking Readiness Metrics
            </p>
            <h2 className="text-base sm:text-lg font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-2">
              <Landmark className="h-5 w-5 text-[#16A34A]" />
              Platform Gross Volume &amp; Merchant Overview
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-md bg-[#F0FDF4] dark:bg-[#16A34A]/15 border border-[#16A34A]/30 px-2.5 py-1 font-bold text-[#15803D] dark:text-[#4ADE80] tabular-nums">
              Escrow Held: {formatNaira(platformAnalytics.escrowHeldNaira)}
            </span>
            <span className="rounded-md bg-[#F0FDF4] dark:bg-[#16A34A]/15 border border-[#16A34A]/30 px-2.5 py-1 font-bold text-[#15803D] dark:text-[#4ADE80] tabular-nums">
              Released: {formatNaira(platformAnalytics.escrowReleasedNaira)}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl border border-[#E5E7EB] dark:border-[#262626] bg-[#F9FAFB] dark:bg-[#111111] p-3.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#4B5563] dark:text-[#9CA3AF]">
              Total Users
            </p>
            <p className="text-2xl font-mono font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] mt-1 tabular-nums">
              {platformAnalytics.totalUsers.toLocaleString('en-NG')}
            </p>
          </div>
          <div className="rounded-xl border border-[#E5E7EB] dark:border-[#262626] bg-[#F9FAFB] dark:bg-[#111111] p-3.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#4B5563] dark:text-[#9CA3AF]">
              Total Vendors
            </p>
            <p className="text-2xl font-mono font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] mt-1 tabular-nums">
              {platformAnalytics.totalVendors.toLocaleString('en-NG')}
            </p>
            <p className="text-[11px] font-semibold text-[#16A34A] mt-0.5 tabular-nums">
              {platformAnalytics.verifiedVendorsCount} Verified
            </p>
          </div>
          <div className="rounded-xl border border-[#E5E7EB] dark:border-[#262626] bg-[#F9FAFB] dark:bg-[#111111] p-3.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#4B5563] dark:text-[#9CA3AF]">
              Total Transactions
            </p>
            <p className="text-2xl font-mono font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] mt-1 tabular-nums">
              {platformAnalytics.totalTransactions.toLocaleString('en-NG')}
            </p>
          </div>
          <div className="rounded-xl border border-[#16A34A]/40 bg-[#F0FDF4] dark:bg-[#16A34A]/15 p-3.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#15803D] dark:text-[#4ADE80]">
              GMV (₦)
            </p>
            <p className="text-2xl font-mono font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] mt-1 tabular-nums">
              {formatNaira(platformAnalytics.gmvNaira)}
            </p>
          </div>
        </div>
      </Card>

      {/* Admin Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#F5F5F5] dark:border-[#333333] pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('stalls')}
          className={`px-4 py-2 rounded-lg text-sm font-bold cursor-pointer ${
            activeTab === 'stalls'
              ? 'bg-[#D4AF37] text-[#0A0A0A]'
              : 'bg-[#F5F5F5] dark:bg-[#333333] text-[#333333] dark:text-[#F5F5F5]'
          }`}
        >
          All Stalls ({stalls.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('products')}
          className={`px-4 py-2 rounded-lg text-sm font-bold cursor-pointer inline-flex items-center gap-2 ${
            activeTab === 'products'
              ? 'bg-[#D4AF37] text-[#0A0A0A]'
              : 'bg-[#F5F5F5] dark:bg-[#333333] text-[#333333] dark:text-[#F5F5F5]'
          }`}
        >
          <Package className="h-4 w-4" />
          Products ({activeProducts.length}
          {aiProductsCount > 0 ? ` · ${aiProductsCount} AI` : ''})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('categories')}
          className={`px-4 py-2 rounded-lg text-sm font-bold cursor-pointer inline-flex items-center gap-2 ${
            activeTab === 'categories'
              ? 'bg-[#D4AF37] text-[#0A0A0A]'
              : 'bg-[#F5F5F5] dark:bg-[#333333] text-[#333333] dark:text-[#F5F5F5]'
          }`}
        >
          <Tag className="h-4 w-4" />
          Categories ({suggestedCategories.length} Suggested)
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('markets')}
          className={`px-4 py-2 rounded-lg text-sm font-bold cursor-pointer inline-flex items-center gap-2 ${
            activeTab === 'markets'
              ? 'bg-[#D4AF37] text-[#0A0A0A]'
              : 'bg-[#F5F5F5] dark:bg-[#333333] text-[#333333] dark:text-[#F5F5F5]'
          }`}
        >
          <MapPin className="h-4 w-4" />
          Manage Markets ({markets.length}
          {pendingMarkets.length > 0 ? ` · ${pendingMarkets.length} Pending` : ''})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('vendors')}
          className={`px-4 py-2 rounded-lg text-sm font-bold cursor-pointer inline-flex items-center gap-2 ${
            activeTab === 'vendors'
              ? 'bg-[#D4AF37] text-[#0A0A0A]'
              : 'bg-[#F5F5F5] dark:bg-[#333333] text-[#333333] dark:text-[#F5F5F5]'
          }`}
        >
          <Users className="h-4 w-4" />
          Vendors List &amp; PINs ({vendors.length}
          {pendingVendorRequests.length > 0 ? ` · ${pendingVendorRequests.length} Pending` : ''})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('payments')}
          className={`px-4 py-2 rounded-lg text-sm font-bold cursor-pointer inline-flex items-center gap-2 ${
            activeTab === 'payments'
              ? 'bg-[#D4AF37] text-[#0A0A0A]'
              : 'bg-[#F5F5F5] dark:bg-[#333333] text-[#333333] dark:text-[#F5F5F5]'
          }`}
        >
          <CreditCard className="h-4 w-4" />
          Payments ({pendingPayments.length} Pending)
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('orders_disputes')}
          className={`px-4 py-2 rounded-lg text-sm font-bold cursor-pointer inline-flex items-center gap-2 ${
            activeTab === 'orders_disputes'
              ? 'bg-[#D4AF37] text-[#0A0A0A]'
              : disputedOrders.length > 0
                ? 'bg-[#DC2626] text-[#FFFFFF]'
                : 'bg-[#F5F5F5] dark:bg-[#333333] text-[#333333] dark:text-[#F5F5F5]'
          }`}
        >
          <ShieldCheck className="h-4 w-4" />
          Safe Pay &amp; Disputes ({disputedOrders.length > 0 ? `${disputedOrders.length} Alert` : safePayOrders.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('banking_kyc')}
          className={`px-4 py-2 rounded-lg text-sm font-bold cursor-pointer inline-flex items-center gap-2 ${
            activeTab === 'banking_kyc'
              ? 'bg-[#16A34A] text-[#FFFFFF]'
              : 'bg-[#F0FDF4] dark:bg-[#16A34A]/15 text-[#15803D] dark:text-[#4ADE80] border border-[#16A34A]/30'
          }`}
        >
          <Landmark className="h-4 w-4" />
          Banking &amp; KYC ({kycSubmissionList.length + bankPartnerInquiries.length + vendorLoanApplications.length})
        </button>
        <button
          type="button"
          onClick={() => {
            setActiveTab('adverts');
            if (pendingAdvertList.length > 0 && advertSubTab === 'manage') {
              setAdvertSubTab('pending');
            }
          }}
          className={`px-4 py-2 rounded-lg text-sm font-bold cursor-pointer inline-flex items-center gap-2 ${
            activeTab === 'adverts'
              ? 'bg-[#D4AF37] text-[#0A0A0A]'
              : 'bg-[#F5F5F5] dark:bg-[#333333] text-[#333333] dark:text-[#F5F5F5]'
          }`}
        >
          <Megaphone className="h-4 w-4" />
          Adverts ({activeAdvertList.length} Active)
          {pendingAdvertList.length > 0 && (
            <span className="rounded-full bg-[#DC2626] text-[#FFFFFF] px-2 py-0.5 text-[10px] font-black leading-none">
              {pendingAdvertList.length} Pending
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('market_days')}
          className={`px-4 py-2 rounded-lg text-sm font-bold cursor-pointer inline-flex items-center gap-2 ${
            activeTab === 'market_days'
              ? 'bg-[#D4AF37] text-[#0A0A0A]'
              : 'bg-[#F5F5F5] dark:bg-[#333333] text-[#333333] dark:text-[#F5F5F5]'
          }`}
        >
          <Camera className="h-4 w-4" />
          Market Day Pictures
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('price_plans')}
          className={`px-4 py-2 rounded-lg text-sm font-bold cursor-pointer inline-flex items-center gap-2 ${
            activeTab === 'price_plans'
              ? 'bg-[#D4AF37] text-[#0A0A0A]'
              : 'bg-[#F5F5F5] dark:bg-[#333333] text-[#333333] dark:text-[#F5F5F5]'
          }`}
        >
          <Banknote className="h-4 w-4 text-[#D4AF37]" />
          Manage Price Plans ({vendorPlanDefinitions.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('analytics')}
          className={`px-4 py-2 rounded-lg text-sm font-bold cursor-pointer inline-flex items-center gap-2 ${
            activeTab === 'analytics'
              ? 'bg-[#D4AF37] text-[#0A0A0A]'
              : 'bg-[#F5F5F5] dark:bg-[#333333] text-[#333333] dark:text-[#F5F5F5]'
          }`}
        >
          <TrendingUp className="h-4 w-4 text-[#D4AF37]" />
          Analytics
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('notifications')}
          className={`px-4 py-2 rounded-lg text-sm font-bold cursor-pointer inline-flex items-center gap-2 ${
            activeTab === 'notifications'
              ? 'bg-[#D4AF37] text-[#0A0A0A]'
              : 'bg-[#F5F5F5] dark:bg-[#333333] text-[#333333] dark:text-[#F5F5F5]'
          }`}
        >
          <Bell className="h-4 w-4 text-[#D4AF37]" />
          Notifications
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('trash')}
          className={`px-4 py-2 rounded-lg text-sm font-bold cursor-pointer inline-flex items-center gap-2 ${
            activeTab === 'trash'
              ? 'bg-[#DC2626] text-[#FFFFFF]'
              : 'bg-[#F5F5F5] dark:bg-[#333333] text-[#333333] dark:text-[#F5F5F5]'
          }`}
        >
          <Trash2 className="h-4 w-4" />
          Trash
          {trashedStalls.length + trashedVendors.length + trashedProducts.length + orphanedProducts.length > 0 && (
            <span className="ml-0.5 rounded-full bg-[#DC2626] px-1.5 py-0.5 text-[10px] font-black text-[#FFFFFF]">
              {trashedStalls.length + trashedVendors.length + trashedProducts.length + orphanedProducts.length}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('security')}
          className={`px-4 py-2 rounded-lg text-sm font-bold cursor-pointer inline-flex items-center gap-2 ${
            activeTab === 'security'
              ? 'bg-[#D4AF37] text-[#0A0A0A]'
              : 'bg-[#F5F5F5] dark:bg-[#333333] text-[#333333] dark:text-[#F5F5F5]'
          }`}
        >
          <ShieldCheck className="h-4 w-4" />
          Security &amp; Logs
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('settings')}
          className={`px-4 py-2 rounded-lg text-sm font-bold cursor-pointer inline-flex items-center gap-2 ${
            activeTab === 'settings'
              ? 'bg-[#D4AF37] text-[#0A0A0A]'
              : 'bg-[#F5F5F5] dark:bg-[#333333] text-[#333333] dark:text-[#F5F5F5]'
          }`}
        >
          <Settings className="h-4 w-4" />
          Settings
        </button>
      </div>

      {activeTab === 'analytics' && (
        <div className="space-y-6">
          {/* Filters Bar */}
          <Card className="p-4 sm:p-5 border-2 border-[#D4AF37] bg-[#FFFFFF] dark:bg-[#0A0A0A] space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-2">
                  <TrendingUp className="h-5 w-5 text-[#D4AF37]" />
                  Market Intelligence &amp; Analytics
                </h2>
                <p className="text-xs text-[#333333] dark:text-[#F5F5F5] mt-0.5">
                  Real-time visibility into Southeast market traffic, product price checks, stall visits, and WhatsApp orders to 0911 658 6105.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-[#333333] dark:text-[#F5F5F5]">Time:</span>
                {(
                  [
                    { id: 'today', label: 'Today' },
                    { id: 'week', label: 'This Week' },
                    { id: 'month', label: 'This Month' },
                    { id: 'all', label: 'All Time' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setAnalyticsTimeFilter(t.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                      analyticsTimeFilter === t.id
                        ? 'bg-[#D4AF37] text-[#0A0A0A]'
                        : 'bg-[#F5F5F5] dark:bg-[#333333] text-[#333333] dark:text-[#F5F5F5]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#E5E5E5] dark:border-[#333333]">
              <span className="text-xs font-bold text-[#333333] dark:text-[#F5F5F5]">Market Day:</span>
              <button
                type="button"
                onClick={() => setAnalyticsDayFilter('all')}
                className={`px-3 py-1 rounded-md text-xs font-bold cursor-pointer ${
                  analyticsDayFilter === 'all'
                    ? 'bg-[#0A0A0A] text-[#D4AF37] border border-[#D4AF37]'
                    : 'bg-[#F5F5F5] dark:bg-[#333333] text-[#333333] dark:text-[#F5F5F5]'
                }`}
              >
                All Days
              </button>
              {MARKET_DAYS.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setAnalyticsDayFilter(d)}
                  className={`px-3 py-1 rounded-md text-xs font-bold cursor-pointer ${
                    analyticsDayFilter === d
                      ? 'bg-[#0A0A0A] text-[#D4AF37] border border-[#D4AF37]'
                      : 'bg-[#F5F5F5] dark:bg-[#333333] text-[#333333] dark:text-[#F5F5F5]'
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
          </Card>

          {/* Top Summary Cards (Visits vs Installs Side-by-Side + Traffic Metrics) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
            {/* Card 1: Total Visits (Website Visitors) */}
            <Card className="p-4 sm:p-5 border border-[#0A0A0A]/15 dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#0A0A0A] flex flex-col justify-between gap-3 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-[#333333] dark:text-[#F5F5F5]">
                    Total Visits
                  </p>
                  <p className="font-mono text-2xl sm:text-3xl font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] mt-1 tabular-nums">
                    {totalVisitsCount}
                  </p>
                  <p className="text-[11px] text-[#25D366] font-semibold mt-0.5">Active web traffic</p>
                </div>
                <div className="h-11 w-11 rounded-xl bg-[#0A0A0A] text-[#D4AF37] flex items-center justify-center shrink-0 shadow-sm">
                  <Activity className="h-5 w-5" />
                </div>
              </div>
              <div className="pt-2 border-t border-[#E5E5E5] dark:border-[#333333] text-[11px] text-[#666666] dark:text-[#999999] flex items-center justify-between">
                <span>Website visitors</span>
                <span className="font-semibold text-[#D4AF37]">Traffic</span>
              </div>
            </Card>

            {/* Card 2: APP DOWNLOADS / INSTALLS (PWA Real Installs - Side-by-Side with Visits) */}
            <Card className="p-4 sm:p-5 border-2 border-[#D4AF37] bg-gradient-to-br from-[#FFFFFF] to-[#FFFDF5] dark:from-[#0A0A0A] dark:to-[#171407] flex flex-col justify-between gap-3 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-[#0A0A0A] dark:text-[#D4AF37] flex items-center gap-1.5">
                    <span>APP DOWNLOADS / INSTALLS</span>
                  </p>
                  <p className="font-mono text-2xl sm:text-3xl font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] mt-1 tabular-nums">
                    {appInstallsCount}
                  </p>
                  <p className="text-[11px] text-[#25D366] font-semibold mt-0.5">
                    {analyticsTimeFilter === 'today'
                      ? 'Installs today'
                      : analyticsTimeFilter === 'week'
                      ? 'Installs this week'
                      : analyticsTimeFilter === 'month'
                      ? 'Installs this month'
                      : 'All-time app installs'}
                  </p>
                </div>
                <div className="h-11 w-11 rounded-xl bg-[#D4AF37] text-[#0A0A0A] flex items-center justify-center shrink-0 shadow-md">
                  <Download className="h-5 w-5 stroke-[2.5]" />
                </div>
              </div>

              {/* Small daily breakdown below: e.g. Today: 5, Yesterday: 3, This Week: 20 */}
              <div className="pt-2 border-t border-[#D4AF37]/30 dark:border-[#D4AF37]/20 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[#333333] dark:text-[#CCCCCC]">
                <span className="font-bold text-[#666666] dark:text-[#999999]">Breakdown:</span>
                <span>
                  Today: <strong className="font-mono font-bold text-[#25D366]">{installTodayCount}</strong>
                </span>
                <span className="text-[#999999]">•</span>
                <span>
                  Yesterday: <strong className="font-mono font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">{installYesterdayCount}</strong>
                </span>
                <span className="text-[#999999]">•</span>
                <span>
                  This Week: <strong className="font-mono font-bold text-[#D4AF37]">{installThisWeekCount}</strong>
                </span>
                <span className="text-[#999999]">•</span>
                <span title="Install/Download button clicks (tracked separately from completed installs)">
                  Clicks: <strong className="font-mono font-bold text-[#666666] dark:text-[#CCCCCC]">{downloadClicks.length}</strong>
                </span>
              </div>
            </Card>

            {/* Card 3: Price Clicks */}
            <Card className="p-4 sm:p-5 border border-[#0A0A0A]/15 dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#0A0A0A] flex flex-col justify-between gap-3 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-[#333333] dark:text-[#F5F5F5]">
                    Price Clicks
                  </p>
                  <p className="font-mono text-2xl sm:text-3xl font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] mt-1 tabular-nums">
                    {totalPriceClicksCount}
                  </p>
                  <p className="text-[11px] text-[#D4AF37] font-semibold mt-0.5">Market rate lookups</p>
                </div>
                <div className="h-11 w-11 rounded-xl bg-[#0A0A0A] text-[#D4AF37] flex items-center justify-center shrink-0 shadow-sm">
                  <Tag className="h-5 w-5" />
                </div>
              </div>
              <div className="pt-2 border-t border-[#E5E5E5] dark:border-[#333333] text-[11px] text-[#666666] dark:text-[#999999] flex items-center justify-between">
                <span>Commodity price checks</span>
                <span className="font-semibold text-[#D4AF37]">Prices</span>
              </div>
            </Card>

            {/* Card 4: Stall Views */}
            <Card className="p-4 sm:p-5 border border-[#0A0A0A]/15 dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#0A0A0A] flex flex-col justify-between gap-3 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-[#333333] dark:text-[#F5F5F5]">
                    Stall Views
                  </p>
                  <p className="font-mono text-2xl sm:text-3xl font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] mt-1 tabular-nums">
                    {totalStallViewsCount}
                  </p>
                  <p className="text-[11px] text-[#25D366] font-semibold mt-0.5">Buyer stall traffic</p>
                </div>
                <div className="h-11 w-11 rounded-xl bg-[#0A0A0A] text-[#D4AF37] flex items-center justify-center shrink-0 shadow-sm">
                  <Store className="h-5 w-5" />
                </div>
              </div>
              <div className="pt-2 border-t border-[#E5E5E5] dark:border-[#333333] text-[11px] text-[#666666] dark:text-[#999999] flex items-center justify-between">
                <span>Merchant storefronts</span>
                <span className="font-semibold text-[#25D366]">Stalls</span>
              </div>
            </Card>

            {/* Card 5: WhatsApp Clicks */}
            <Card className="p-4 sm:p-5 border border-[#0A0A0A]/15 dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#0A0A0A] flex flex-col justify-between gap-3 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-[#333333] dark:text-[#F5F5F5]">
                    WhatsApp Clicks
                  </p>
                  <p className="font-mono text-2xl sm:text-3xl font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] mt-1 tabular-nums">
                    {totalWhatsAppClicksCount}
                  </p>
                  <p className="text-[11px] text-[#25D366] font-semibold mt-0.5">To 0911 658 6105</p>
                </div>
                <div className="h-11 w-11 rounded-xl bg-[#25D366] text-[#0A0A0A] flex items-center justify-center shrink-0 shadow-sm">
                  <MessageCircle className="h-5 w-5" />
                </div>
              </div>
              <div className="pt-2 border-t border-[#E5E5E5] dark:border-[#333333] text-[11px] text-[#666666] dark:text-[#999999] flex items-center justify-between">
                <span>Vendor WhatsApp orders</span>
                <span className="font-semibold text-[#25D366]">WhatsApp</span>
              </div>
            </Card>
          </div>

          {/* Chart - Market Day Popularity */}
          <Card className="p-5 sm:p-6 space-y-4 border border-[#0A0A0A]/15 dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#0A0A0A]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-2">
                  <BarChart3 className="h-5 w-5 text-[#D4AF37]" />
                  Market Day Popularity &amp; Traffic Breakdown
                </h3>
                <p className="text-xs text-[#333333] dark:text-[#F5F5F5]">
                  Most viewed market cycle day: <span className="font-extrabold text-[#D4AF37]">{mostPopularMarketDay} Market Day</span>
                </p>
              </div>
              <span className="rounded-lg bg-[#D4AF37]/15 px-3 py-1 text-xs font-extrabold text-[#D4AF37]">
                Peak: {mostPopularMarketDay}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 pt-2">
              {MARKET_DAYS.map((day) => {
                const val = marketDayPopularityCounts[day] || 0;
                const maxVal = Math.max(...Object.values(marketDayPopularityCounts), 1);
                const pct = Math.round((val / maxVal) * 100);
                const isTop = day === mostPopularMarketDay;

                return (
                  <div
                    key={day}
                    className={`rounded-xl p-4 border flex flex-col justify-between gap-3 ${
                      isTop
                        ? 'border-[#D4AF37] bg-[#D4AF37]/10'
                        : 'border-[#E5E5E5] dark:border-[#333333] bg-[#F8F8F8] dark:bg-[#111111]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                        {day}
                      </span>
                      <span className="font-mono text-base font-extrabold text-[#D4AF37]">
                        {val} views
                      </span>
                    </div>

                    <div className="w-full h-2.5 rounded-full bg-[#E5E5E5] dark:bg-[#333333] overflow-hidden">
                      <div
                        className="h-full bg-[#D4AF37] rounded-full transition-all duration-500"
                        style={{ width: `${Math.max(pct, 12)}%` }}
                      />
                    </div>

                    <p className="text-[11px] font-semibold text-[#333333] dark:text-[#F5F5F5]">
                      {isTop ? '★ Most viewed market day' : `${pct}% of peak popularity`}
                    </p>
                  </div>
                );
              })}
            </div>
          </Card>

          {/* Two Tables Grid: Top 10 Products & Top 10 Stalls */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Top 10 Products Table */}
            <Card className="lg:col-span-6 w-full min-w-0 p-4 sm:p-5 border border-[#0A0A0A]/15 dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#0A0A0A] space-y-4 overflow-hidden">
              <div className="flex items-center justify-between pb-3 border-b border-[#E5E5E5] dark:border-[#333333]">
                <h3 className="text-base font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-2">
                  <Package className="h-5 w-5 text-[#D4AF37]" />
                  Top 10 Products
                </h3>
                <span className="text-xs font-semibold text-[#333333] dark:text-[#F5F5F5]">
                  Sorted by views
                </span>
              </div>

              <div className="w-full overflow-x-auto">
                <table className="w-full min-w-[480px] table-fixed text-left text-xs border-collapse">
                  <colgroup>
                    <col style={{ width: '32%' }} />
                    <col style={{ width: '26%' }} />
                    <col style={{ width: '18%' }} />
                    <col style={{ width: '12%' }} />
                    <col style={{ width: '12%' }} />
                  </colgroup>
                  <thead>
                    <tr className="border-b border-[#E5E5E5] dark:border-[#333333] text-[#333333] dark:text-[#F5F5F5] uppercase tracking-wider font-extrabold text-[11px]">
                      <th className="py-2.5 px-2 truncate">Product Name</th>
                      <th className="py-2.5 px-2 truncate">Market</th>
                      <th className="py-2.5 px-2 truncate">Price</th>
                      <th className="py-2.5 px-2 text-right truncate">Views</th>
                      <th className="py-2.5 px-2 text-right truncate">Clicks</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F5F5F5] dark:divide-[#333333]/60 font-medium">
                    {topProductsList.map((p) => (
                      <tr key={p.name} className="hover:bg-[#F8F8F8] dark:hover:bg-[#141414]">
                        <td className="py-3 px-2 font-bold text-[#0A0A0A] dark:text-[#FFFFFF] truncate" title={p.name}>
                          {p.name}
                        </td>
                        <td className="py-3 px-2 text-[#333333] dark:text-[#F5F5F5] truncate" title={p.market}>
                          {p.market}
                        </td>
                        <td className="py-3 px-2 font-mono font-bold text-[#D4AF37] whitespace-nowrap">
                          {formatNaira(p.price)}
                        </td>
                        <td className="py-3 px-2 text-right font-mono font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] tabular-nums whitespace-nowrap">
                          {p.views}
                        </td>
                        <td className="py-3 px-2 text-right font-mono text-[#25D366] font-bold tabular-nums whitespace-nowrap">
                          {p.clicks}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>

            {/* Top 10 Stalls Table (Isolated, Locked Order, Fixed Columns, Manual Refresh) */}
            <div className="lg:col-span-6 w-full min-w-0">
              <AdminTopStallsSection stalls={stalls} events={filteredAnalyticsEvents} />
            </div>
          </div>

          {/* App Downloads & Installs Log (Real Installs with Date, Time, Device, Location) */}
          <Card className="p-4 sm:p-5 border border-[#D4AF37]/40 dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#0A0A0A] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E5E5E5] dark:border-[#333333]">
              <div>
                <h3 className="text-base font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-2">
                  <Download className="h-5 w-5 text-[#D4AF37]" />
                  <span>Real App Downloads / Installs Log</span>
                  <span className="rounded-full bg-[#25D366]/15 px-2.5 py-0.5 text-[11px] font-extrabold text-[#25D366]">
                    {appInstalls.length} Total Saved
                  </span>
                </h3>
                <p className="text-xs text-[#666666] dark:text-[#999999] mt-0.5">
                  Verified PWA installs tracked with date, time (WAT), device platform, and user location.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void refreshAppInstalls()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D4AF37]/40 text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF] hover:bg-[#D4AF37]/10 transition-colors cursor-pointer self-start sm:self-auto"
                title="Refresh real-time install list"
              >
                <RefreshCw className="h-3.5 w-3.5 text-[#D4AF37]" />
                <span>Refresh Installs</span>
              </button>
            </div>

            {appInstalls.length === 0 ? (
              <div className="py-8 text-center text-xs text-[#666666] dark:text-[#999999]">
                No app installs tracked yet. When visitors tap &quot;Install App&quot; or accept the PWA prompt, installs appear here in real-time.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E5E5E5] dark:border-[#333333] text-[#333333] dark:text-[#F5F5F5] uppercase tracking-wider font-extrabold">
                      <th className="py-2.5 px-2">Date &amp; Time (WAT)</th>
                      <th className="py-2.5 px-2">Device &amp; Browser</th>
                      <th className="py-2.5 px-2 text-center">Platform</th>
                      <th className="py-2.5 px-2">Location</th>
                      <th className="py-2.5 px-2">Source</th>
                      <th className="py-2.5 px-2 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F5F5F5] dark:divide-[#333333]/60 font-medium">
                    {appInstalls.slice(0, 15).map((inst) => (
                      <tr key={inst.id} className="hover:bg-[#F8F8F8] dark:hover:bg-[#141414]">
                        <td className="py-3 px-2 font-mono text-[11px] text-[#0A0A0A] dark:text-[#FFFFFF]">
                          <div>{inst.date}</div>
                          <div className="text-[10px] text-[#888888]">{inst.time}</div>
                        </td>
                        <td className="py-3 px-2 font-bold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-1.5">
                          <Smartphone className="h-3.5 w-3.5 text-[#D4AF37] shrink-0" />
                          <span>{inst.device}</span>
                        </td>
                        <td className="py-3 px-2 text-center">
                          <span className="inline-block px-2 py-0.5 rounded text-[10px] font-extrabold bg-[#0A0A0A] dark:bg-[#222222] text-[#D4AF37] border border-[#D4AF37]/30">
                            {inst.platform}
                          </span>
                        </td>
                        <td className="py-3 px-2 text-[#333333] dark:text-[#CCCCCC]">
                          {inst.location}
                        </td>
                        <td className="py-3 px-2">
                          <span className="inline-block text-[11px] text-[#666666] dark:text-[#999999] capitalize">
                            {inst.source.replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td className="py-3 px-2 text-right">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-extrabold uppercase bg-[#25D366]/15 text-[#15803D] dark:text-[#25D366]">
                            Installed ✓
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          {/* Recent Activity Section (Completely Separate & Independent) */}
          <AdminRecentActivitySection events={filteredAnalyticsEvents} />
        </div>
      )}

      {activeTab === 'stalls' && (
        <div className="space-y-4">
          {(isAdmin || isAppOwner) && (
            <Card className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border border-[#D4AF37]/50">
              <div>
                <h2 className="text-base font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                  Market Stalls &amp; Assisted Vendor Setup
                </h2>
                <p className="text-xs text-[#333333] dark:text-[#F5F5F5]">
                  Create a stall for any registered market vendor, upload their cover photo, and save directly under their vendor profile.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    if (showCreateStallForm) {
                      setShowCreateStallForm(false);
                    } else {
                      openCreateStallForVendor();
                    }
                  }}
                  className="bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 font-extrabold"
                >
                  <Plus className="h-4 w-4" />
                  {showCreateStallForm ? 'Close Create Stall Form' : 'Create Stall for Vendor'}
                </Button>
              </div>
            </Card>
          )}

          {modMsg && !selectedStall && !showCreateStallForm && (
            <div className="rounded-xl border border-[#D4AF37] bg-[#D4AF37]/15 px-4 py-3 text-sm font-semibold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-2">
              <Check className="h-4 w-4 text-[#D4AF37]" />
              {modMsg}
            </div>
          )}

          {!showCreateStallForm && orphanedProducts.length > 0 && (
            <Card className="p-4 border-2 border-amber-400 bg-amber-50 dark:bg-amber-950/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-sm font-extrabold text-amber-900 dark:text-amber-200">
                  Orphaned Products Found: {orphanedProducts.length} product(s) unlinked from active stalls.
                </p>
                <p className="text-xs text-[#555555] dark:text-[#CCCCCC]">
                  Click re-link to restore them to their correct vendor stalls automatically.
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                onClick={async () => {
                  try {
                    const res = await relinkAllOrphanedProducts();
                    setModMsg(`All ${res.relinkedCount} orphaned product(s) successfully re-linked and restored to their stalls!`);
                  } catch (err) {
                    setModError(err instanceof Error ? err.message : 'Relink failed');
                  }
                }}
                className="bg-amber-600 hover:bg-amber-700 text-white font-extrabold text-xs shrink-0"
              >
                Re-link Orphaned Products To Their Stall
              </Button>
            </Card>
          )}

          <div className="space-y-5 w-full">
          {/* Top Full-Width Vendor / Stall Selector Bar (hidden while Create/Edit Stall form is open so Create form is plain & empty) */}
          {!showCreateStallForm && (
          <Card className="w-full min-w-0 p-4 sm:p-5 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
              <div className="relative md:col-span-5">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#333333]" />
                <Input
                  value={queryText}
                  onChange={(e) => setQueryText(e.target.value)}
                  placeholder="Search stall, vendor, phone, or market..."
                  className="pl-10 h-11"
                />
              </div>
              <div className="md:col-span-7">
                <select
                  aria-label="Select Vendor Stall"
                  value={showCreateStallForm ? '' : selectedStallId || ''}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    if (!nextId) return;
                    setShowCreateStallForm(false);
                    setSelectedStallId(nextId);
                    setModMsg(null);
                    setModError(null);
                  }}
                  className="w-full h-11 rounded-lg border-2 border-[#E5E5E5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#0A0A0A] px-3 text-sm font-bold text-[#0A0A0A] dark:text-[#FFFFFF] focus:border-[#D4AF37] focus:outline-none"
                >
                  <option value="">-- Choose a vendor stall ({filteredStalls.length}) --</option>
                  {filteredStalls.map((stall) => {
                    const count = stallProductCountMap.get(stall.id) || 0;
                    const sDisplay = getStoreDisplayInfo({
                      realName: stall.vendorName,
                      brandName: stall.brandName || stall.stallName,
                      stallName: stall.stallName,
                    });
                    return (
                      <option key={stall.id} value={stall.id}>
                        {sDisplay.mainName} · {stall.marketName} ({count} {count === 1 ? 'product' : 'products'})
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>

            <div className="flex gap-3 overflow-x-auto pb-2 snap-x">
              {filteredStalls.map((stall) => {
                const active = !showCreateStallForm && stall.id === selectedStallId;
                const itemCount = stallProductCountMap.get(stall.id) || 0;
                const sDisplay = getStoreDisplayInfo({
                  realName: stall.vendorName,
                  brandName: stall.brandName || stall.stallName,
                  stallName: stall.stallName,
                });
                const orphanedForStall = orphanedProducts.filter(
                  (p) => p.stallId === stall.id
                );
                return (
                  <div
                    key={stall.id}
                    className={`min-w-[260px] max-w-[300px] shrink-0 snap-start p-3 rounded-xl border space-y-2 transition-colors ${
                      active
                        ? 'bg-[#D4AF37]/15 border-2 border-[#D4AF37]'
                        : 'border-[#E5E5E5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#0A0A0A] hover:border-[#D4AF37]/60'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setShowCreateStallForm(false);
                        setSelectedStallId(stall.id);
                        setModMsg(null);
                        setModError(null);
                      }}
                      className="w-full text-left flex items-center gap-2.5 cursor-pointer"
                    >
                      <StallProfileAvatar
                        src={stall.profileImage}
                        alt={stall.stallName}
                        sizeClass="h-10 w-10"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <p className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] truncate">
                            {sDisplay.mainName}
                          </p>
                          {(() => {
                            const ownerVendor = vendors.find((v) => v.id === stall.vendorId || v.id === stall.ownerId);
                            const isExpired =
                              typeof ownerVendor?.planExpiresAt === 'number' &&
                              ownerVendor.planExpiresAt > 0 &&
                              Date.now() > ownerVendor.planExpiresAt;
                            if (stall.approvalStatus === 'pending') {
                              return (
                                <span className="rounded px-1.5 py-0.5 text-[9px] font-extrabold bg-amber-500 text-[#0A0A0A]">
                                  Pending Review
                                </span>
                              );
                            }
                            if (stall.status === 'suspended' || stall.isActive === false || stall.approvalStatus === 'rejected') {
                              return (
                                <span className="rounded px-1.5 py-0.5 text-[9px] font-extrabold bg-[#DC2626] text-[#FFFFFF]">
                                  {stall.approvalStatus === 'rejected' ? 'Rejected' : 'Hidden / Inactive'}
                                </span>
                              );
                            }
                            if (isExpired) {
                              return (
                                <span className="rounded px-1.5 py-0.5 text-[9px] font-extrabold bg-orange-600 text-[#FFFFFF]">
                                  Expired
                                </span>
                              );
                            }
                            return (
                              <span className="rounded px-1.5 py-0.5 text-[9px] font-extrabold bg-[#16A34A] text-[#FFFFFF]">
                                Active
                              </span>
                            );
                          })()}
                        </div>
                        <p className="text-[11px] text-[#333333] dark:text-[#CCCCCC] truncate">
                          {stall.marketName} ({stall.state})
                        </p>
                        <p
                          className={`text-[10px] font-bold ${
                            itemCount === 0
                              ? 'text-[#DC2626] dark:text-[#F87171]'
                              : 'text-[#8A6213] dark:text-[#D4AF37]'
                          }`}
                        >
                          {itemCount} {itemCount === 1 ? 'product' : 'products'}
                        </p>
                      </div>
                    </button>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditStallForm(stall)}
                        className="flex-1 inline-flex items-center justify-center gap-1 h-7 px-2 rounded-md border border-[#D4AF37] text-[#0A0A0A] dark:text-[#D4AF37] hover:bg-[#D4AF37] hover:text-[#0A0A0A] text-[10px] font-extrabold cursor-pointer"
                      >
                        <Pencil className="h-3 w-3" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => openManageProductsForStall(stall, true)}
                        className="flex-1 inline-flex items-center justify-center gap-1 h-7 px-2 rounded-md bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 text-[10px] font-extrabold cursor-pointer"
                      >
                        <Package className="h-3 w-3" />
                        Products
                      </button>
                    </div>
                    {itemCount === 0 && orphanedForStall.length > 0 && (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await relinkProductsToStall(stall.id, orphanedForStall.map((p) => p.id));
                            setModMsg(`Re-linked ${orphanedForStall.length} orphaned product(s) to ${stall.stallName}!`);
                          } catch (err) {
                            setModError(err instanceof Error ? err.message : 'Re-link failed');
                          }
                        }}
                        className="w-full text-[10px] font-black uppercase bg-amber-600 hover:bg-amber-700 text-white px-2 py-1 rounded cursor-pointer"
                      >
                        Re-link {orphanedForStall.length} Orphaned
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </Card>
          )}

          {/* Full-Width Create/Edit Stall Form OR Selected Stall Moderation + Details + Products */}
          <Card className="w-full min-w-0 p-4 sm:p-6 space-y-5">
            {showCreateStallForm && (isAdmin || isAppOwner) ? (
              !editingStallId ? (
                <VendorOnboardingCard
                  mode="admin"
                  defaultOpen
                  collectedByAdminName={activeAdminAccount?.displayName || activeAdminAccount?.email || activeActorId || 'Admin'}
                  onCancel={() => {
                    setShowCreateStallForm(false);
                    setEditingStallId(null);
                  }}
                  onAdminComplete={(result) => {
                    setShowCreateStallForm(false);
                    setEditingStallId(null);
                    setSelectedStallId(result.stall.id);
                    openManageProductsForStall(result.stall, true);
                    setModMsg(
                      `Stall "${result.stall.stallName}" is ACTIVE immediately. Login Phone: ${result.vendor.phone} · PIN: ${result.pinUsed}`
                    );
                  }}
                />
              ) : (
              <div className="space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#F5F5F5] dark:border-[#333333]">
                  <div>
                    <h2 className="text-xl font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                      {`Edit Stall${stallFormName || stallFormVendorName ? `: ${stallFormName || stallFormVendorName}` : ''}`}
                    </h2>
                    <p className="text-xs text-[#333333] dark:text-[#F5F5F5] mt-0.5">
                      Update photos, store info, location, opening hours, delivery fees, or bank details. Save Changes updates this exact stall in place.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setShowCreateStallForm(false);
                      setEditingStallId(null);
                    }}
                    className="h-9 px-3 rounded-lg border border-[#333333]/30 dark:border-[#FFFFFF]/25 text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF] hover:border-[#D4AF37] cursor-pointer self-start sm:self-auto"
                  >
                    Back to Viewer
                  </button>
                </div>

                {/* New / Edit Vendor Store Form — Pictures at the top so admin never scrolls past products */}
                <form onSubmit={handleAdminCreateStallSubmit} autoComplete="off" className="space-y-4">
                  <div className="rounded-xl border-2 border-[#D4AF37]/60 bg-[#FFFFFF] dark:bg-[#0A0A0A] p-3.5 sm:p-4 space-y-2.5">
                    <div>
                      <p className="text-sm font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-1.5">
                        <Camera className="h-4 w-4 text-[#D4AF37]" />
                        {editingStallId
                          ? 'Update Stall Cover & Profile Picture'
                          : 'Upload Cover Picture & Profile Picture (Optional)'}
                      </p>
                      <p className="text-[11px] text-[#555555] dark:text-[#CCCCCC]">
                        {editingStallId
                          ? 'Preview and save cover or profile picture directly at the top of this stall.'
                          : 'Each stall stores its own cover and profile picture separately by stall ID.'}
                      </p>
                    </div>
                    {(() => {
                      const savedEditStall = editingStallId
                        ? stalls.find((s) => s.id === editingStallId)
                        : undefined;
                      return (
                        <StallPictureUploader
                          stallId={editingStallId || makeSafeId(stallFormName || stallFormVendorName || 'new_stall')}
                          stallName={stallFormName || stallFormVendorName || 'New Vendor Stall'}
                          coverImage={stallFormCoverImage}
                          profileImage={stallFormProfileImage}
                          savedCoverImage={savedEditStall?.image || ''}
                          savedProfileImage={savedEditStall?.profileImage || ''}
                          canEdit={true}
                          onChangeCover={setStallFormCoverImage}
                          onChangeProfile={setStallFormProfileImage}
                          onSavePictures={
                            editingStallId
                              ? async (cover, profile) => {
                                  await updateStallPictures({
                                    stallId: editingStallId,
                                    image: cover,
                                    profileImage: profile,
                                  });
                                }
                              : undefined
                          }
                        />
                      );
                    })()}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1 sm:col-span-2">
                      <label
                        htmlFor="admin-create-stall-vendor-name"
                        className="text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF]"
                      >
                        Vendor Name *
                      </label>
                      <Input
                        id="admin-create-stall-vendor-name"
                        required
                        autoComplete="off"
                        value={stallFormVendorName}
                        onChange={(e) => setStallFormVendorName(e.target.value)}
                        placeholder="Type vendor's full name"
                      />
                    </div>
                    <div className="space-y-1">
                      <label
                        htmlFor="admin-create-stall-brand-name"
                        className="text-xs font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]"
                      >
                        Brand Name (Optional)
                      </label>
                      <Input
                        id="admin-create-stall-brand-name"
                        autoComplete="off"
                        value={stallFormName}
                        onChange={(e) => setStallFormName(e.target.value)}
                        placeholder="Type brand or shop name"
                      />
                    </div>
                    <div className="space-y-1">
                      <label
                        htmlFor="admin-create-stall-phone"
                        className="text-xs font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]"
                      >
                        Phone / WhatsApp Number *
                      </label>
                      <Input
                        id="admin-create-stall-phone"
                        required
                        type="tel"
                        inputMode="tel"
                        autoComplete="off"
                        value={stallFormPhone}
                        onChange={(e) => setStallFormPhone(normalizePhone(e.target.value))}
                        placeholder="0813 861 1234 or +234 813 861 1234"
                        className="font-mono"
                      />
                    </div>
                    <div className="space-y-1">
                      <label
                        htmlFor="admin-create-stall-category"
                        className="text-xs font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]"
                      >
                        Business Category {editingStallId ? '(Optional)' : '*'}
                      </label>
                      <select
                        id="admin-create-stall-category"
                        required={!editingStallId}
                        value={stallFormCategory}
                        onChange={(e) => setStallFormCategory(e.target.value)}
                        className="w-full h-11 rounded-lg border border-[#333333]/30 dark:border-[#FFFFFF]/20 bg-[#FFFFFF] dark:bg-[#0A0A0A] px-3 text-sm text-[#0A0A0A] dark:text-[#FFFFFF]"
                      >
                        <option value="">-- Select Business Category --</option>
                        {allCategories.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label
                        htmlFor="admin-create-stall-state"
                        className="text-xs font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]"
                      >
                        State *
                      </label>
                      <select
                        id="admin-create-stall-state"
                        required
                        value={stallFormState}
                        onChange={(e) => {
                          const nextState = e.target.value as SEState | '';
                          setStallFormState(nextState);
                          setStallFormLga('');
                          setStallFormTown('');
                          setStallFormCustomTown('');
                          setStallFormMarketId('');
                          setStallFormCustomLocation('');
                        }}
                        className="w-full h-11 rounded-lg border border-[#333333]/30 dark:border-[#FFFFFF]/20 bg-[#FFFFFF] dark:bg-[#0A0A0A] px-3 text-sm text-[#0A0A0A] dark:text-[#FFFFFF]"
                      >
                        <option value="">-- Select State --</option>
                        {SE_STATES_IN_ORDER.map((st) => (
                          <option key={st} value={st}>
                            {st} State
                          </option>
                        ))}
                      </select>
                    </div>
                    {stallFormState && (
                      <div className="space-y-1">
                        <label
                          htmlFor="admin-create-stall-lga"
                          className="text-xs font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]"
                        >
                          LGA ({stallFormState}) *
                        </label>
                        <select
                          id="admin-create-stall-lga"
                          required
                          value={stallFormLga}
                          onChange={(e) => {
                            setStallFormLga(e.target.value);
                            setStallFormTown('');
                            setStallFormCustomTown('');
                            setStallFormMarketId('');
                            setStallFormCustomLocation('');
                          }}
                          className="w-full h-11 rounded-lg border border-[#333333]/30 dark:border-[#FFFFFF]/20 bg-[#FFFFFF] dark:bg-[#0A0A0A] px-3 text-sm text-[#0A0A0A] dark:text-[#FFFFFF]"
                        >
                          <option value="">-- Select LGA --</option>
                          {(STATE_LGAS[stallFormState] || []).map((lgaOption) => (
                            <option key={lgaOption} value={lgaOption}>
                              {lgaOption}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                    {stallFormState && stallFormLga && (() => {
                      const availableTowns = getTownsForStateAndLga(
                        stallFormState,
                        stallFormLga,
                        markets
                      );
                      const effectiveTownForMarkets =
                        stallFormTown === '__other_town__'
                          ? stallFormCustomTown.trim()
                          : stallFormTown.trim();
                      const lgaMarkets = getMarketsForStateAndLga(
                        stallFormState,
                        stallFormLga,
                        markets,
                        effectiveTownForMarkets
                      );
                      return (
                        <>
                          <div className="space-y-1">
                            <label
                              htmlFor="admin-create-stall-town"
                              className="text-xs font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]"
                            >
                              Town ({stallFormLga}) *
                            </label>
                            <select
                              id="admin-create-stall-town"
                              required
                              value={stallFormTown}
                              onChange={(e) => {
                                setStallFormTown(e.target.value);
                                if (e.target.value !== '__other_town__') {
                                  setStallFormCustomTown('');
                                }
                              }}
                              className="w-full h-11 rounded-lg border border-[#333333]/30 dark:border-[#FFFFFF]/20 bg-[#FFFFFF] dark:bg-[#0A0A0A] px-3 text-sm text-[#0A0A0A] dark:text-[#FFFFFF]"
                            >
                              <option value="">-- Select Town --</option>
                              {availableTowns.map((t) => (
                                <option key={t} value={t}>
                                  {t}
                                </option>
                              ))}
                              <option value="__other_town__">
                                Other Town (Type Your Own)
                              </option>
                            </select>
                          </div>
                          {stallFormTown === '__other_town__' && (
                            <div className="space-y-1">
                              <label
                                htmlFor="admin-create-stall-custom-town"
                                className="text-xs font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]"
                              >
                                Type Town Name *
                              </label>
                              <Input
                                id="admin-create-stall-custom-town"
                                required
                                autoComplete="off"
                                value={stallFormCustomTown}
                                onChange={(e) => setStallFormCustomTown(e.target.value)}
                                placeholder={`Type town in ${stallFormLga}`}
                              />
                            </div>
                          )}
                          <div className="space-y-1 sm:col-span-2">
                            <label
                              htmlFor="admin-create-stall-market"
                              className="text-xs font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]"
                            >
                              Market ({stallFormLga}) *
                            </label>
                            <select
                              id="admin-create-stall-market"
                              required
                              value={stallFormMarketId}
                              onChange={(e) => setStallFormMarketId(e.target.value)}
                              className="w-full h-11 rounded-lg border border-[#333333]/30 dark:border-[#FFFFFF]/20 bg-[#FFFFFF] dark:bg-[#0A0A0A] px-3 text-sm text-[#0A0A0A] dark:text-[#FFFFFF]"
                            >
                              <option value="">-- Select Market --</option>
                              {lgaMarkets.map((m) => (
                                <option key={m.id} value={m.id}>
                                  {m.name} ({m.town || m.lga})
                                </option>
                              ))}
                              <option value="__home_shop__">
                                Home Shop / Street Shop
                              </option>
                              <option value="__online_stall__">
                                Online Stall (No Physical Market) - Delivery Only
                              </option>
                              <option value="__other_market__">
                                Other Market / Location (Type Your Own)
                              </option>
                            </select>
                          </div>
                        </>
                      );
                    })()}
                    {(stallFormMarketId === '__online_stall__' ||
                      stallFormMarketId === '__other_market__' ||
                      stallFormMarketId === '__home_shop__') && (
                      <div className="space-y-1 sm:col-span-2">
                        <label className="text-xs font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]">
                          Custom Location / Street Address *
                        </label>
                        <Input
                          required
                          autoComplete="off"
                          value={stallFormCustomLocation}
                          onChange={(e) => setStallFormCustomLocation(e.target.value)}
                          placeholder="e.g. Street address, estate, or market name"
                        />
                        <p className="text-[11px] font-semibold text-[#D4AF37]">
                          {stallFormMarketId === '__online_stall__'
                            ? 'Saved as Online Stall (no physical market assigned).'
                            : stallFormMarketId === '__home_shop__'
                              ? 'Saved as Home / Street Shop in the selected Town and LGA.'
                              : 'Used as the market/location name for buyers.'}
                        </p>
                      </div>
                    )}
                    <div className="space-y-1">
                      <label
                        htmlFor="admin-create-stall-number"
                        className="text-xs font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]"
                      >
                        Stall Number (Optional)
                      </label>
                      <Input
                        id="admin-create-stall-number"
                        autoComplete="off"
                        value={stallFormStallNumber}
                        onChange={(e) => setStallFormStallNumber(e.target.value)}
                        placeholder="e.g. Line B, Shop 14"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]">
                        Shop Type (Optional)
                      </label>
                      <select
                        value={stallFormShopType}
                        onChange={(e) => setStallFormShopType(e.target.value)}
                        className="w-full h-11 rounded-lg border border-[#333333]/30 dark:border-[#FFFFFF]/20 bg-[#FFFFFF] dark:bg-[#0A0A0A] px-3 text-sm text-[#0A0A0A] dark:text-[#FFFFFF]"
                      >
                        <option value="">-- Select Shop Type (Optional) --</option>
                        <option value="Online Vendor">Online Vendor</option>
                        <option value="Home-Based">Home-Based</option>
                        <option value="Physical Stall">Physical Stall</option>
                        <option value="Shop">Shop</option>
                        <option value="Event Vendor">Event Vendor</option>
                        <option value="Delivery Only">Delivery Only</option>
                      </select>
                    </div>
                    <div className="space-y-1 sm:col-span-2">
                      <label className="text-xs font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]">
                        Opening Hours (Optional)
                      </label>
                      <Input
                        autoComplete="off"
                        value={stallFormOpeningHours}
                        onChange={(e) => setStallFormOpeningHours(e.target.value)}
                        placeholder="e.g. Mon - Sat, 7:00 AM - 6:30 PM"
                      />
                    </div>
                    <div className="space-y-1 sm:col-span-2">
                      <label className="text-xs font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]">
                        Stall Description (Optional)
                      </label>
                      <Input
                        autoComplete="off"
                        value={stallFormDescription}
                        onChange={(e) => setStallFormDescription(e.target.value)}
                        placeholder="Describe what this store sells..."
                      />
                    </div>
                    <div className="space-y-2 sm:col-span-2">
                      <label className="text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF] block">
                        {editingStallId && originalEditingPlanId
                          ? 'Current Vendor Plan (Preserved — Click a Different Plan Only to Change It)'
                          : 'Assign / Change Vendor Plan * (Select plan card below)'}
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        {vendorPlanDefinitions.filter((p) => p.isActive !== false).map((p) => {
                          const isSelected = selectedVendorPlanId === p.id;
                          const isCurrentSaved = Boolean(editingStallId && originalEditingPlanId === p.id);
                          const days = p.durationHours >= 24 ? `${Math.round(p.durationHours / 24)} ${Math.round(p.durationHours / 24) === 1 ? 'day' : 'days'}` : `${p.durationHours} hours`;
                          const prodLimit = p.productLimit < 0 ? 'Unlimited total' : `${p.productLimit} total`;
                          const dailyLimit = (p.dailyUploadLimit ?? 10) < 0 ? 'Unlimited/day' : `${p.dailyUploadLimit ?? 10}/day upload`;
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => setSelectedVendorPlanId(p.id)}
                              className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                                isSelected
                                  ? 'border-2 border-[#D4AF37] bg-[#D4AF37]/15 shadow-sm'
                                  : 'border-[#E5E5E5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#0A0A0A] hover:border-[#D4AF37]/60'
                              }`}
                            >
                              <div className="space-y-1">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                                    {p.name}
                                  </span>
                                  {isCurrentSaved ? (
                                    <span className="rounded bg-[#16A34A] text-[#FFFFFF] text-[9px] font-extrabold px-1.5 py-0.5 shrink-0">
                                      Current Plan
                                    </span>
                                  ) : p.badge ? (
                                    <span className="rounded bg-[#D4AF37] text-[#0A0A0A] text-[9px] font-extrabold px-1.5 py-0.5 shrink-0">
                                      {p.badge}
                                    </span>
                                  ) : null}
                                </div>
                                <div className="flex items-baseline gap-1">
                                  <span className="font-mono text-base font-extrabold text-[#D4AF37]">
                                    {p.priceDisplay}
                                  </span>
                                  <span className="text-[11px] font-semibold text-[#333333] dark:text-[#F5F5F5]">
                                    {p.periodLabel}
                                  </span>
                                </div>
                              </div>
                              <div className="space-y-0.5 text-[11px] font-semibold text-[#333333] dark:text-[#F5F5F5]">
                                <p>• Total: <strong className="text-[#0A0A0A] dark:text-[#FFFFFF]">{prodLimit}</strong></p>
                                <p>• Daily: <strong className="text-[#D4AF37]">{dailyLimit}</strong></p>
                                <p>• Duration: <strong className="text-[#0A0A0A] dark:text-[#FFFFFF]">{days}</strong></p>
                              </div>
                              {isSelected && (
                                <div className="pt-1.5 border-t border-[#D4AF37]/30 text-[10px] font-extrabold text-[#D4AF37] flex items-center gap-1">
                                  <Check className="h-3 w-3" />{' '}
                                  {isCurrentSaved
                                    ? 'Active · Unchanged on Save'
                                    : 'New Plan Selected'}
                                </div>
                              )}
                            </button>
                          );
                        })}
                      </div>
                      {!selectedVendorPlanId && !originalEditingPlanId && (
                        <p className="text-xs font-bold text-[#DC2626] dark:text-[#F87171] mt-1">
                          ⚠️ Please select a vendor plan above before saving.
                        </p>
                      )}
                      {(selectedVendorPlanId || originalEditingPlanId) && (() => {
                        const effectivePreviewId = selectedVendorPlanId || originalEditingPlanId;
                        const isKeepingExistingPlan = Boolean(
                          editingStallId &&
                            originalEditingPlanId &&
                            effectivePreviewId === originalEditingPlanId
                        );
                        const p = getPlanFromCatalog(vendorPlanDefinitions, effectivePreviewId);
                        const displayName =
                          isKeepingExistingPlan && originalEditingPlanName
                            ? originalEditingPlanName
                            : p.name;
                        const startDateStr = isKeepingExistingPlan
                          ? originalEditingPlanStartedAt
                            ? new Date(originalEditingPlanStartedAt).toLocaleDateString('en-NG', { dateStyle: 'medium' })
                            : 'Existing start date'
                          : new Date().toLocaleDateString('en-NG', { dateStyle: 'medium' });
                        const expiryDateStr = isKeepingExistingPlan
                          ? originalEditingPlanExpiresAt
                            ? new Date(originalEditingPlanExpiresAt).toLocaleDateString('en-NG', { dateStyle: 'medium' })
                            : 'Preserved (unchanged)'
                          : new Date(Date.now() + p.durationHours * 3600000).toLocaleDateString('en-NG', { dateStyle: 'medium' });
                        const prodLimitText = p.productLimit < 0 ? 'Unlimited products' : `${p.productLimit} products total`;
                        const dailyLimitText = (p.dailyUploadLimit ?? 10) < 0 ? 'Unlimited/day' : `${p.dailyUploadLimit ?? 10}/day`;
                        return (
                          <div
                            className={`mt-2 p-3 rounded-lg border text-xs font-semibold text-[#0A0A0A] dark:text-[#FFFFFF] space-y-1 ${
                              isKeepingExistingPlan
                                ? 'bg-[#16A34A]/10 border-[#16A34A]/40'
                                : 'bg-[#D4AF37]/10 border-[#D4AF37]/40'
                            }`}
                          >
                            <p className={`font-extrabold ${isKeepingExistingPlan ? 'text-[#16A34A]' : 'text-[#D4AF37]'}`}>
                              {isKeepingExistingPlan
                                ? `Keeping Existing Plan: ${displayName} (${p.priceDisplay}) — Will Not Reset`
                                : `Changing Plan To: ${displayName} (${p.priceDisplay})`}
                            </p>
                            <p>
                              • Limits: <strong className="font-mono">{prodLimitText}</strong> · <strong className="font-mono">{dailyLimitText}</strong> · {p.maxPhotosPerProduct} photos/product
                            </p>
                            <p>
                              • Subscription: Start <strong className="text-[#D4AF37]">{startDateStr}</strong> → Expiry <strong className="text-[#D4AF37]">{expiryDateStr}</strong>
                              {!isKeepingExistingPlan && ` (+ ${p.graceDays ?? 3} days grace & Push/In-App reminder)`}
                            </p>
                          </div>
                        );
                      })()}
                    </div>
                  </div>

                  {editingStallId && (() => {
                    const editTarget = stalls.find((s) => s.id === editingStallId);
                    if (!editTarget) return null;
                    const editProducts = stallItems.filter(
                      (si) => si.stallId === editTarget.id && si.status === 'active' && !si.isDeleted
                    );
                    return (
                      <div className="rounded-xl border border-[#D4AF37]/40 bg-[#FFFFFF] dark:bg-[#0A0A0A] p-3.5 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-1.5">
                              <Camera className="h-3.5 w-3.5 text-[#D4AF37]" />
                              Stall Product Photos ({editProducts.length})
                            </p>
                            <p className="text-[11px] text-[#555555] dark:text-[#CCCCCC]">
                              Upload or clear photos directly for this stall&apos;s products — updates show immediately for buyers.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => openManageProductsForStall(editTarget, false)}
                            className="h-8 px-2.5 rounded-lg border border-[#D4AF37] text-[11px] font-bold text-[#0A0A0A] dark:text-[#D4AF37] hover:bg-[#D4AF37] hover:text-[#0A0A0A] cursor-pointer"
                          >
                            Manage Full Products
                          </button>
                        </div>
                        {editProducts.length === 0 ? (
                          <p className="text-xs text-[#666666] dark:text-[#AAAAAA]">
                            No products on this stall yet. Save changes or click Manage Full Products to add products.
                          </p>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {editProducts.map((prod) => (
                              <div
                                key={prod.id}
                                className="flex items-center gap-2.5 rounded-lg border border-[#E5E5E5] dark:border-[#333333] p-2"
                              >
                                <div className="h-12 w-12 rounded-md overflow-hidden bg-[#0A0A0A] shrink-0">
                                  <MarketImage
                                    src={prod.photo}
                                    alt={prod.itemName}
                                    className="w-full h-full"
                                    fallbackLabel={prod.itemName}
                                  />
                                </div>
                                <div className="min-w-0 flex-1 space-y-1">
                                  <p className="text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF] truncate">
                                    {prod.itemName}
                                  </p>
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <label className="inline-flex items-center gap-1 h-7 px-2 rounded bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 text-[10px] font-extrabold cursor-pointer">
                                      <Upload className="h-3 w-3" />
                                      Upload Photo
                                      <input
                                        type="file"
                                        accept="image/*"
                                        className="sr-only"
                                        disabled={modBusy}
                                        onChange={(ev) => handleAdminReplaceProductPhoto(prod.id, ev)}
                                      />
                                    </label>
                                    {prod.photo && (
                                      <button
                                        type="button"
                                        disabled={modBusy}
                                        onClick={() => handleAdminDeleteProductPhoto(prod.id)}
                                        className="h-7 px-2 rounded border border-[#DC2626] text-[#DC2626] text-[10px] font-bold hover:bg-[#DC2626]/10 cursor-pointer"
                                      >
                                        Clear
                                      </button>
                                    )}
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {/* Vendor Bank Details (Optional — EMPTY by default, NEVER auto-fill with Owner/SafePay bank) */}
                  <div className="rounded-xl border border-[#D4AF37]/50 bg-[#FFFFFF] dark:bg-[#0A0A0A] p-3.5 space-y-2.5">
                    <div>
                      <p className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-1.5">
                        <Landmark className="h-3.5 w-3.5 text-[#D4AF37]" />
                        Vendor Bank Details (Optional — leave empty if vendor has not provided)
                      </p>
                      <p className="text-[11px] text-[#555555] dark:text-[#CCCCCC]">
                        Used only for Direct Pay to this vendor. Never enter the EGO OLE SafePay account here.
                      </p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <Input
                        list="admin-nigerian-banks"
                        value={stallFormBankName}
                        onChange={(e) => setStallFormBankName(e.target.value)}
                        placeholder="Bank (Opay, Moniepoint, UBA...)"
                      />
                      <Input
                        inputMode="numeric"
                        maxLength={12}
                        value={stallFormAccountNumber}
                        onChange={(e) => setStallFormAccountNumber(cleanAccountDigits(e.target.value).slice(0, 12))}
                        placeholder="Vendor's own acct no."
                        className="font-mono"
                      />
                      <Input
                        value={stallFormAccountName}
                        onChange={(e) => setStallFormAccountName(e.target.value)}
                        placeholder="Account Name"
                      />
                    </div>
                    <datalist id="admin-nigerian-banks">
                      {NIGERIAN_BANKS.map((bank) => (
                        <option key={bank} value={bank} />
                      ))}
                    </datalist>
                  </div>

                  {/* South East Target Audience & Delivery Coverage */}
                  <SouthEastDeliveryFields
                    value={stallFormDeliveryConfig}
                    onChange={setStallFormDeliveryConfig}
                    selectedState={stallFormState}
                    selectedLga={stallFormLga}
                    selectedTown={
                      stallFormTown === '__other_town__'
                        ? stallFormCustomTown.trim()
                        : stallFormTown
                    }
                    selectedMarket={
                      stallFormMarketId === '__online_stall__'
                        ? 'Online Stall'
                        : stallFormMarketId === '__home_shop__'
                          ? 'Home Shop'
                          : stallFormMarketId === '__other_market__'
                            ? stallFormCustomLocation.trim()
                            : markets.find((m) => m.id === stallFormMarketId)?.name || ''
                    }
                    audienceTitle="Target Audience Area"
                    deliveryQuestion="Does this vendor offer delivery?"
                  />

                  {stallFormError && (
                    <div
                      role="alert"
                      className="rounded-lg border border-[#DC2626] bg-[#DC2626]/10 px-3 py-2.5 text-xs font-bold text-[#DC2626] dark:text-[#F87171]"
                    >
                      {stallFormError}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setShowCreateStallForm(false);
                        setEditingStallId(null);
                      }}
                      className="h-10 px-4 rounded-lg border border-[#333333]/30 dark:border-[#FFFFFF]/25 text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF] cursor-pointer"
                    >
                      Cancel
                    </button>
                    <Button
                      type="submit"
                      disabled={stallFormBusy}
                      className="bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 font-extrabold px-6"
                    >
                      <Store className="h-4 w-4" />
                      {stallFormBusy
                        ? editingStallId
                          ? 'Saving Changes...'
                          : 'Saving Stall...'
                        : editingStallId
                          ? 'Save Changes'
                          : 'Save Stall'}
                    </Button>
                  </div>
                </form>
              </div>
              )
            ) : !selectedStall ? (
              <div className="py-12 text-center space-y-2">
                <p className="text-base font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                  Select a Stall to View & Moderate
                </p>
                <p className="text-sm text-[#333333] dark:text-[#F5F5F5]">
                  Vendors upload and manage their own stall pictures from Vendor Dashboard, or click &ldquo;Create Stall for Vendor&rdquo; above to create one for a vendor.
                </p>
              </div>
            ) : (
              <div className="space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#F5F5F5] dark:border-[#333333]">
                  <div className="min-w-0">
                    {(() => {
                      const selDisplay = getStoreDisplayInfo({
                        realName: selectedStall.vendorName,
                        brandName: selectedStall.brandName || selectedStall.stallName,
                        stallName: selectedStall.stallName,
                      });
                      return (
                        <>
                          <h2 className="text-xl font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] truncate">
                            {selDisplay.mainName}
                          </h2>
                          {selDisplay.byline && (
                            <p className="text-xs font-semibold text-[#D4AF37]">
                              {selDisplay.byline}
                            </p>
                          )}
                          <p className="text-xs text-[#333333] dark:text-[#F5F5F5]">
                            {selectedStall.marketName}, {selectedStall.state} · {selectedStall.phone}
                          </p>
                        </>
                      );
                    })()}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {(isAdmin || isAppOwner) && (
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => openEditStallForm(selectedStall)}
                        className="border border-[#D4AF37] bg-[#FFFFFF] dark:bg-[#0A0A0A] text-[#0A0A0A] dark:text-[#D4AF37] hover:bg-[#D4AF37] hover:text-[#0A0A0A] font-extrabold w-full sm:w-auto"
                      >
                        <Pencil className="h-4 w-4" />
                        Edit Stall
                      </Button>
                    )}
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => openManageProductsForStall(selectedStall, true)}
                      className="bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 font-extrabold w-full sm:w-auto"
                    >
                      <Package className="h-4 w-4" />
                      Manage Products
                    </Button>
                    <Button asChild size="sm" variant="outline" className="w-full sm:w-auto">
                      <Link to={`/stall/${selectedStall.slug || selectedStall.id}`}>Open Stall</Link>
                    </Button>
                  </div>
                </div>

                {/* Stall Cover & Profile View */}
                <div className="rounded-xl border border-[#F5F5F5] dark:border-[#333333] overflow-hidden bg-[#0A0A0A]">
                  <div className="relative h-48 sm:h-56 w-full">
                    <MarketImage
                      src={selectedStall.image}
                      alt={selectedStall.stallName}
                      className="w-full h-full"
                      fallbackLabel="No Picture Yet"
                    />
                    {selectedStall.pictureHidden && (
                      <div className="absolute top-3 right-3 rounded-md bg-[#DC2626] px-2.5 py-1 text-xs font-bold text-[#FFFFFF]">
                        Picture Hidden from Buyers
                      </div>
                    )}
                    <div className="absolute bottom-3 left-3">
                      <StallProfileAvatar
                        src={selectedStall.profileImage}
                        alt={selectedStall.stallName}
                        sizeClass="h-14 w-14"
                      />
                    </div>
                  </div>
                  {(selectedStall.description || selectedStall.openingHours || selectedStall.stallNumber) && (
                    <div className="p-3 bg-[#FFFFFF] dark:bg-[#111111] border-t border-[#F5F5F5] dark:border-[#333333] text-xs space-y-1">
                      {selectedStall.description && (
                        <p className="text-[#333333] dark:text-[#E5E5E5]">{selectedStall.description}</p>
                      )}
                      <div className="flex flex-wrap gap-3 text-[11px] font-semibold text-[#555555] dark:text-[#CCCCCC]">
                        {selectedStall.stallNumber && <span>Stall: {selectedStall.stallNumber}</span>}
                        {selectedStall.openingHours && (
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3 w-3 text-[#D4AF37]" />
                            {selectedStall.openingHours}
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Daily Upload & Plan Quota Summary */}
                {(() => {
                  const uploadedToday = getStallDailyUploadCount(selectedStall.id);
                  const activePlan = selectedStallPlanStatus.plan;
                  const totalProducts = stallItems.filter(
                    (si) => si.stallId === selectedStall.id && si.status === 'active' && !si.isDeleted
                  ).length;
                  const dailyCap = activePlan.dailyUploadLimit ?? 10;
                  const totalCap = activePlan.productLimit;
                  return (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div className="rounded-xl border border-[#E5E5E5] dark:border-[#333333] bg-[#F8F8F8] dark:bg-[#111111] p-3">
                        <p className="text-[10px] font-bold uppercase text-[#666666] dark:text-[#AAAAAA]">Plan</p>
                        <p className="text-sm font-extrabold text-[#D4AF37] truncate">{activePlan.name}</p>
                        <p className="text-[10px] text-[#555555] dark:text-[#CCCCCC]">{selectedStallPlanStatus.remainingLabel}</p>
                      </div>
                      <div className="rounded-xl border border-[#E5E5E5] dark:border-[#333333] bg-[#F8F8F8] dark:bg-[#111111] p-3">
                        <p className="text-[10px] font-bold uppercase text-[#666666] dark:text-[#AAAAAA]">Total Products</p>
                        <p className="text-sm font-extrabold font-mono text-[#0A0A0A] dark:text-[#FFFFFF]">
                          {totalProducts} / {totalCap < 0 ? '∞' : totalCap}
                        </p>
                      </div>
                      <div className="rounded-xl border border-[#D4AF37]/50 bg-[#D4AF37]/10 p-3">
                        <p className="text-[10px] font-bold uppercase text-[#8A6213] dark:text-[#D4AF37]">Daily Uploads Today</p>
                        <p className="text-sm font-extrabold font-mono text-[#0A0A0A] dark:text-[#FFFFFF]">
                          {uploadedToday} / {dailyCap < 0 ? '∞' : dailyCap}
                        </p>
                      </div>
                      <div className="rounded-xl border border-[#E5E5E5] dark:border-[#333333] bg-[#F8F8F8] dark:bg-[#111111] p-3">
                        <p className="text-[10px] font-bold uppercase text-[#666666] dark:text-[#AAAAAA]">Grace &amp; Fee</p>
                        <p className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                          {activePlan.graceDays ?? 3}d grace · 3% Safe Pay
                        </p>
                      </div>
                    </div>
                  );
                })()}

                {/* 5-Picture Audit Panel — Strictly Isolated By Stall ID + Product ID */}
                <div className="rounded-xl border border-[#D4AF37]/40 bg-[#FFFBEB] dark:bg-[#1A1506] p-4 space-y-3">
                  <p className="text-xs font-black uppercase tracking-wider text-[#8A6213] dark:text-[#D4AF37]">
                    Stall &amp; Product Picture Audit (Strictly Isolated By Stall ID)
                  </p>
                  {(() => {
                    const isolatedProds = stallItems.filter(
                      (si) => si.stallId === selectedStall.id && !si.isDeleted && si.status === 'active'
                    );
                    const urlCounts = new Map<string, number>();
                    const track = (u?: string) => {
                      const clean = (u || '').trim();
                      if (!clean) return;
                      urlCounts.set(clean, (urlCounts.get(clean) || 0) + 1);
                    };
                    track(selectedStall.image);
                    track(selectedStall.profileImage);
                    for (const p of isolatedProds.slice(0, 6)) track(p.photo);

                    const describePhoto = (u?: string) => {
                      const clean = (u || '').trim();
                      if (!clean) return { label: 'Empty (No Photo)', warn: false };
                      if (clean.includes('1796057906091')) return { label: '⚠️ Market Fallback', warn: true };
                      if ((urlCounts.get(clean) || 0) > 1) return { label: '⚠️ Repeated Image', warn: true };
                      return { label: 'Unique Custom', warn: false };
                    };

                    const coverMeta = describePhoto(selectedStall.image);
                    const avatarMeta = describePhoto(selectedStall.profileImage);

                    return (
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                        {/* 1. Cover */}
                        <div className="rounded-lg border border-[#E5E5E5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#0A0A0A] p-2 space-y-1 text-center">
                          <p className="text-[10px] font-bold text-[#666666] truncate">1. Stall Cover</p>
                          <div className="h-16 w-full rounded overflow-hidden bg-[#0A0A0A]">
                            <MarketImage
                              src={selectedStall.image}
                              alt="Cover"
                              className="w-full h-full"
                              fallbackLabel="No Cover"
                            />
                          </div>
                          <span className={`text-[9px] font-mono truncate block ${coverMeta.warn ? 'text-[#DC2626] font-bold' : 'text-[#444444] dark:text-[#AAAAAA]'}`}>
                            {coverMeta.label}
                          </span>
                        </div>
                        {/* 2. Avatar */}
                        <div className="rounded-lg border border-[#E5E5E5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#0A0A0A] p-2 space-y-1 text-center">
                          <p className="text-[10px] font-bold text-[#666666] truncate">2. Stall Avatar</p>
                          <div className="h-16 w-full rounded overflow-hidden bg-[#0A0A0A] flex items-center justify-center">
                            <StallProfileAvatar src={selectedStall.profileImage} alt="Avatar" sizeClass="h-12 w-12" />
                          </div>
                          <span className={`text-[9px] font-mono truncate block ${avatarMeta.warn ? 'text-[#DC2626] font-bold' : 'text-[#444444] dark:text-[#AAAAAA]'}`}>
                            {avatarMeta.label}
                          </span>
                        </div>
                        {/* Actual stall products strictly matched by stallId */}
                        {[0, 1, 2].map((idx) => {
                          const prod = isolatedProds[idx];
                          const prodMeta = prod ? describePhoto(prod.photo) : { label: 'No Product', warn: false };
                          return (
                            <div key={prod ? prod.id : `empty_${idx}`} className="rounded-lg border border-[#E5E5E5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#0A0A0A] p-2 space-y-1 text-center">
                              <p className="text-[10px] font-bold text-[#666666] truncate">
                                {idx + 3}. {prod ? prod.itemName : 'Empty Slot'}
                              </p>
                              <div className="h-16 w-full rounded overflow-hidden bg-[#0A0A0A]">
                                <MarketImage
                                  src={prod?.photo || ''}
                                  alt={prod?.itemName || 'Product'}
                                  className="w-full h-full"
                                  fallbackLabel="No Photo"
                                />
                              </div>
                              <span className={`text-[9px] font-mono truncate block ${prodMeta.warn ? 'text-[#DC2626] font-bold' : 'text-[#444444] dark:text-[#AAAAAA]'}`}>
                                {prodMeta.label}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}
                </div>

                {/* Admin Moderation Controls: Approve / Reject / Suspend / Delete Stall */}
                <div className="space-y-3">
                  <p className="text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                    Stall Moderation (Active:{' '}
                    <span className={selectedStall.status === 'suspended' || selectedStall.isActive === false ? 'text-[#DC2626]' : 'text-[#16A34A]'}>
                      {selectedStall.status === 'suspended' || selectedStall.isActive === false ? 'INACTIVE' : 'TRUE'}
                    </span>{' '}
                    · Approval: {(selectedStall.approvalStatus || 'pending').toUpperCase()})
                  </p>
                  <div className="flex flex-wrap gap-2.5">
                    <Button
                      type="button"
                      size="sm"
                      disabled={modBusy}
                      onClick={() => handleStallApproval('approved')}
                    >
                      <Check className="h-4 w-4" />
                      Approve Vendor
                    </Button>
                    <button
                      type="button"
                      disabled={modBusy}
                      onClick={() => handleStallApproval('rejected')}
                      className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-[#DC2626] text-[#DC2626] dark:text-[#F87171] text-xs font-bold hover:bg-[#DC2626]/10 cursor-pointer disabled:opacity-50"
                    >
                      <XCircle className="h-4 w-4" />
                      Reject Vendor
                    </button>
                    <button
                      type="button"
                      disabled={modBusy}
                      onClick={handleTogglePictureHidden}
                      className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#F5F5F5] dark:bg-[#333333] text-[#0A0A0A] dark:text-[#FFFFFF] hover:bg-[#D4AF37] hover:text-[#0A0A0A] text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      {selectedStall.pictureHidden ? (
                        <>
                          <Eye className="h-4 w-4" />
                          Unhide Picture
                        </>
                      ) : (
                        <>
                          <EyeOff className="h-4 w-4" />
                          Hide Bad Picture
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={modBusy || deleteBusy}
                      onClick={() => handleToggleStallSuspended(selectedStall)}
                      className={`inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg text-xs font-extrabold cursor-pointer disabled:opacity-50 ${
                        selectedStall.status === 'suspended' || selectedStall.isActive === false
                          ? 'bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90'
                          : 'bg-[#0A0A0A] text-[#FFFFFF] border border-[#D4AF37] hover:bg-[#0A0A0A]/85'
                      }`}
                    >
                      {selectedStall.status === 'suspended' || selectedStall.isActive === false ? (
                        <>
                          <PlayCircle className="h-4 w-4" />
                          Reactivate Stall
                        </>
                      ) : (
                        <>
                          <PauseCircle className="h-4 w-4" />
                          Suspend Stall
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={modBusy || deleteBusy}
                      onClick={() => setDeleteTargetStall(selectedStall)}
                      className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-[#DC2626] hover:bg-[#DC2626]/90 text-[#FFFFFF] text-xs font-extrabold cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="h-4 w-4" />
                      Delete Stall
                    </button>
                  </div>
                </div>

                {modError && (
                  <div
                    role="alert"
                    className="rounded-lg border border-[#DC2626] bg-[#DC2626]/10 px-3 py-2 text-xs font-bold text-[#DC2626] dark:text-[#F87171]"
                  >
                    {modError}
                  </div>
                )}
                {modMsg && (
                  <p className="text-xs font-bold text-[#D4AF37] flex items-center gap-1.5">
                    <Check className="h-4 w-4" />
                    {modMsg}
                  </p>
                )}

                {/* Vendor Bank Details Editor for Selected Stall */}
                <div className="rounded-xl border border-[#D4AF37]/50 bg-[#FFFFFF] dark:bg-[#0A0A0A] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-1.5">
                        <Landmark className="h-4 w-4 text-[#D4AF37]" />
                        Vendor Bank Details (Direct Pay)
                      </h3>
                      <p className="text-[11px] text-[#555555] dark:text-[#CCCCCC]">
                        {selectedStall.accountNumber && !isOwnerSafePayAccount(selectedStall.accountNumber, paymentSettings.accountNumber)
                          ? `Current: ${selectedStall.bankName || ''} · ${selectedStall.accountNumber} · ${selectedStall.accountName || ''}`
                          : 'EMPTY — Direct Pay is blocked ("This vendor has not added bank details yet.") until vendor or admin adds their own bank.'}
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <Input
                      list="admin-nigerian-banks-edit"
                      value={editStallBankName}
                      onChange={(e) => setEditStallBankName(e.target.value)}
                      placeholder="Bank (Opay, Moniepoint, PalmPay...)"
                    />
                    <Input
                      inputMode="numeric"
                      maxLength={12}
                      value={editStallAccountNumber}
                      onChange={(e) => setEditStallAccountNumber(cleanAccountDigits(e.target.value).slice(0, 12))}
                      placeholder="Vendor's own acct no."
                      className="font-mono"
                    />
                    <Input
                      value={editStallAccountName}
                      onChange={(e) => setEditStallAccountName(e.target.value)}
                      placeholder="Account Name"
                    />
                  </div>
                  <datalist id="admin-nigerian-banks-edit">
                    {NIGERIAN_BANKS.map((bank) => (
                      <option key={bank} value={bank} />
                    ))}
                  </datalist>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      disabled={editStallBankBusy}
                      onClick={() => void handleSaveSelectedStallBank(false)}
                      className="bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 font-extrabold"
                    >
                      <Check className="h-3.5 w-3.5" />
                      {editStallBankBusy ? 'Saving...' : 'Save Vendor Bank'}
                    </Button>
                    <button
                      type="button"
                      disabled={editStallBankBusy}
                      onClick={() => void handleSaveSelectedStallBank(true)}
                      className="h-9 px-3 rounded-lg border border-[#DC2626] text-[#DC2626] text-xs font-bold hover:bg-[#DC2626]/10 cursor-pointer disabled:opacity-50"
                    >
                      Clear Bank
                    </button>
                  </div>
                </div>

                {/* Manage Products for this Stall (Add + Edit + Publish/Unpublish + Delete + Plan Limit Counter) */}
                <div
                  id="admin-manage-products"
                  ref={manageProductsSectionRef}
                  className="pt-4 border-t-2 border-[#D4AF37]/50 space-y-4 scroll-mt-24"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-1.5">
                          <Package className="h-4 w-4 text-[#D4AF37]" />
                          Manage Products
                        </h3>
                        <span
                          className={`rounded-md px-2 py-0.5 text-[11px] font-extrabold border ${
                            selectedStallPlanCounter.atLimit
                              ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-[#0A0A0A] dark:text-[#FFD84D]'
                              : 'bg-[#F5F5F5] dark:bg-[#1A1A1A] border-[#D4AF37]/40 text-[#0A0A0A] dark:text-[#FFFFFF]'
                          }`}
                        >
                          {selectedStallPlanCounter.text}
                        </span>
                      </div>
                      {selectedStallPlanCounter.atLimit && (
                        <p className="text-[11px] font-semibold text-[#D4AF37]">
                          Plan product limit reached. As Admin you can still add products or upgrade this vendor&apos;s plan.
                        </p>
                      )}
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => {
                        setShowAddProductForm((prev) => !prev);
                        setModError(null);
                      }}
                      className="bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 font-extrabold shrink-0"
                    >
                      <Plus className="h-4 w-4" />
                      {showAddProductForm ? 'Close Add Form' : 'Add Product'}
                    </Button>
                  </div>

                  {/* Admin Add Product Form */}
                  {showAddProductForm && (
                    <form
                      onSubmit={handleAdminAddProductSubmit}
                      className="rounded-xl border-2 border-[#D4AF37]/60 bg-[#F5F5F5] dark:bg-[#0A0A0A] p-4 space-y-3"
                    >
                      <p className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                        Add Product to {selectedStall.stallName}
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                            Product Name *
                          </label>
                          <Input
                            value={newProductName}
                            onChange={(e) => setNewProductName(e.target.value)}
                            placeholder="e.g. Fresh Smoothie"
                            required
                            className="h-9 text-xs bg-[#FFFFFF] dark:bg-[#111111]"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                            Price (NGN) *
                          </label>
                          <Input
                            type="number"
                            min="1"
                            step="1"
                            value={newProductPrice}
                            onChange={(e) => setNewProductPrice(e.target.value)}
                            placeholder="e.g. 4000"
                            required
                            className="h-9 text-xs bg-[#FFFFFF] dark:bg-[#111111]"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                            Category *
                          </label>
                          <Input
                            list="admin-stall-product-categories"
                            value={newProductCategory}
                            onChange={(e) => setNewProductCategory(e.target.value)}
                            placeholder="e.g. Foodstuff, Drinks & Smoothies"
                            required
                            className="h-9 text-xs bg-[#FFFFFF] dark:bg-[#111111]"
                          />
                          <datalist id="admin-stall-product-categories">
                            {allCategories.map((cat) => (
                              <option key={cat} value={cat} />
                            ))}
                          </datalist>
                        </div>
                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                            Unit (Optional)
                          </label>
                          <Input
                            value={newProductUnit}
                            onChange={(e) => setNewProductUnit(e.target.value)}
                            placeholder="e.g. cup, bottle, pack, unit"
                            className="h-9 text-xs bg-[#FFFFFF] dark:bg-[#111111]"
                          />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                          Description
                        </label>
                        <textarea
                          value={newProductDescription}
                          onChange={(e) => setNewProductDescription(e.target.value)}
                          rows={2}
                          placeholder="Short description buyers will see on the stall page..."
                          className="w-full rounded-lg border border-[#333333]/30 dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#111111] px-3 py-2 text-xs text-[#0A0A0A] dark:text-[#FFFFFF] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]"
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        <label
                          className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-[#0A0A0A] text-[#FFFFFF] border border-[#D4AF37] hover:bg-[#D4AF37] hover:text-[#0A0A0A] text-xs font-extrabold ${
                            newProductPhotoUploading || addProductBusy
                              ? 'opacity-50 pointer-events-none'
                              : 'cursor-pointer'
                          }`}
                        >
                          <Upload className="h-3.5 w-3.5" />
                          <span>
                            {newProductPhotoUploading
                              ? 'Uploading...'
                              : newProductPhoto
                                ? 'Change Picture'
                                : 'Upload Picture'}
                          </span>
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/heic,image/heif,image/*"
                            disabled={newProductPhotoUploading || addProductBusy}
                            onChange={handleNewProductPhotoUpload}
                            className="sr-only"
                          />
                        </label>
                        {newProductPhoto && (
                          <div className="flex items-center gap-2">
                            <img
                              src={newProductPhoto}
                              alt="New product preview"
                              className="h-10 w-10 rounded-md object-cover border border-[#D4AF37]"
                            />
                            <button
                              type="button"
                              onClick={() => setNewProductPhoto('')}
                              className="text-[11px] font-bold text-[#DC2626] underline cursor-pointer"
                            >
                              Remove
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                        <label className="inline-flex items-center gap-2 text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={newProductPublished}
                            onChange={(e) => setNewProductPublished(e.target.checked)}
                            className="h-4 w-4 accent-[#D4AF37]"
                          />
                          Publish immediately (visible to buyers)
                        </label>
                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => setShowAddProductForm(false)}
                          >
                            Cancel
                          </Button>
                          <Button
                            type="submit"
                            size="sm"
                            disabled={addProductBusy || newProductPhotoUploading}
                            className="bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 font-extrabold"
                          >
                            <Check className="h-4 w-4" />
                            {addProductBusy ? 'Saving...' : 'Save Product'}
                          </Button>
                        </div>
                      </div>
                    </form>
                  )}

                  {selectedStallProducts.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-[#D4AF37]/50 p-4 text-center space-y-2">
                      <p className="text-xs font-semibold text-[#333333] dark:text-[#F5F5F5]">
                        No products listed in this stall yet. Buyers currently see 0 items.
                      </p>
                      {!showAddProductForm && (
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => setShowAddProductForm(true)}
                          className="bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 font-extrabold"
                        >
                          <Plus className="h-4 w-4" />
                          Add First Product
                        </Button>
                      )}
                    </div>
                  ) : (
                    <div className="divide-y divide-[#F5F5F5] dark:divide-[#333333]">
                      {selectedStallProducts.map((item) => {
                        const isHidden = Boolean(item.hiddenByAdmin);
                        const isEditingRow = editingProductId === item.id;
                        return (
                          <div key={item.id} className="py-3 space-y-2.5">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                              <div className="flex items-center gap-3 min-w-0">
                                <div className="h-12 w-12 rounded-md overflow-hidden shrink-0 bg-[#0A0A0A]">
                                  <MarketImage
                                    src={resolveProductImage({
                                      itemName: item.itemName,
                                      category: item.category,
                                      photo: item.photo,
                                      extraPhotos: item.extraPhotos,
                                    })}
                                    fallbackSrc={getDefaultCategoryImage(item.category)}
                                    alt={item.itemName}
                                    fallbackLabel="No Pic"
                                    className="w-full h-full"
                                  />
                                </div>
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <p className="text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF] truncate">
                                      {item.itemName}
                                    </p>
                                    {item.aiRedesigned && (
                                      <span className="inline-flex items-center gap-0.5 rounded bg-[#D4AF37] px-1.5 py-0.5 text-[10px] font-extrabold text-[#0A0A0A]">
                                        <Sparkles className="h-2.5 w-2.5" />
                                        AI
                                      </span>
                                    )}
                                    <span
                                      className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold ${
                                        isHidden
                                          ? 'bg-[#DC2626] text-[#FFFFFF]'
                                          : 'bg-[#16A34A] text-[#FFFFFF]'
                                      }`}
                                    >
                                      {isHidden ? 'UNPUBLISHED' : 'PUBLISHED'}
                                    </span>
                                    {item.inStock === false && (
                                      <span className="text-[10px] font-bold text-[#D4AF37]">
                                        (OUT OF STOCK)
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-[11px] text-[#333333] dark:text-[#F5F5F5] truncate">
                                    {item.category} ·{' '}
                                    {(() => {
                                      const disp = formatProductPriceDisplay(item);
                                      return disp.hasValidPrice
                                        ? `${disp.fullText} / ${item.unit}`
                                        : `Price not added yet (${item.unit})`;
                                    })()}
                                  </p>
                                  {item.description && (
                                    <p className="text-[11px] text-[#555555] dark:text-[#CCCCCC] truncate">
                                      {item.description}
                                    </p>
                                  )}
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                <label
                                  className={`inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 text-xs font-extrabold ${
                                    modBusy ? 'opacity-50 pointer-events-none' : 'cursor-pointer'
                                  }`}
                                >
                                  <Camera className="h-3.5 w-3.5" />
                                  <span>Change Picture</span>
                                  <input
                                    type="file"
                                    accept="image/jpeg,image/png,image/heic,image/heif,image/*"
                                    disabled={modBusy}
                                    onChange={(e) => handleAdminReplaceProductPhoto(item.id, e)}
                                    className="sr-only"
                                  />
                                </label>

                                <button
                                  type="button"
                                  disabled={modBusy}
                                  onClick={() => openAdminProductEdit(item)}
                                  className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-[#F5F5F5] dark:bg-[#333333] text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF] hover:bg-[#D4AF37] hover:text-[#0A0A0A] cursor-pointer disabled:opacity-50"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                  Edit
                                </button>

                                <button
                                  type="button"
                                  disabled={modBusy}
                                  onClick={() => handleToggleProductHidden(item.id, isHidden)}
                                  className={`inline-flex items-center gap-1 h-8 px-2.5 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-50 ${
                                    isHidden
                                      ? 'bg-[#16A34A] text-[#FFFFFF] hover:bg-[#16A34A]/90'
                                      : 'bg-[#0A0A0A] dark:bg-[#333333] text-[#FFFFFF] hover:bg-[#D4AF37] hover:text-[#0A0A0A]'
                                  }`}
                                >
                                  {isHidden ? (
                                    <>
                                      <Eye className="h-3.5 w-3.5" />
                                      Publish
                                    </>
                                  ) : (
                                    <>
                                      <EyeOff className="h-3.5 w-3.5" />
                                      Unpublish
                                    </>
                                  )}
                                </button>

                                <button
                                  type="button"
                                  disabled={modBusy || deleteProductBusy}
                                  onClick={() => setDeleteTargetProduct(item)}
                                  className="inline-flex items-center gap-1 h-8 px-3 rounded-lg bg-[#DC2626] hover:bg-[#DC2626]/90 text-[#FFFFFF] text-xs font-extrabold cursor-pointer disabled:opacity-50"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  Delete
                                </button>
                              </div>
                            </div>

                            {isEditingRow && (
                              <div className="rounded-lg border border-[#D4AF37]/50 bg-[#F5F5F5] dark:bg-[#0A0A0A] p-3 space-y-3">
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                  <div className="space-y-1">
                                    <label className="text-[11px] font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                                      Product Name
                                    </label>
                                    <Input
                                      value={editProductName}
                                      onChange={(e) => setEditProductName(e.target.value)}
                                      className="h-9 text-xs"
                                    />
                                  </div>
                                  <div className="space-y-1">
                                    <label className="text-[11px] font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                                      Category
                                    </label>
                                    <Input
                                      list="admin-stall-product-categories"
                                      value={editProductCategory}
                                      onChange={(e) => setEditProductCategory(e.target.value)}
                                      className="h-9 text-xs"
                                    />
                                  </div>
                                  {editProductPricingMode === 'variants' ? (
                                    <div className="sm:col-span-2 rounded-lg border border-[#D4AF37]/50 bg-[#D4AF37]/10 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                                      <span className="text-[11px] font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                                        Exact Size Variants active (vendor manages sizes in Vendor Dashboard).
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => setEditProductPricingMode('single')}
                                        className="text-[11px] font-extrabold text-[#D4AF37] underline cursor-pointer"
                                      >
                                        Switch to Single Exact Price
                                      </button>
                                    </div>
                                  ) : (
                                    <div className="space-y-1">
                                      <label className="text-[11px] font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                                        Price (NGN)
                                      </label>
                                      <Input
                                        type="number"
                                        min="1"
                                        value={editProductPrice}
                                        onChange={(e) => setEditProductPrice(e.target.value)}
                                        className="h-9 text-xs"
                                      />
                                    </div>
                                  )}
                                  <div className="space-y-1">
                                    <label className="text-[11px] font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                                      Unit
                                    </label>
                                    <Input
                                      value={editProductUnit}
                                      onChange={(e) => setEditProductUnit(e.target.value)}
                                      className="h-9 text-xs"
                                    />
                                  </div>
                                </div>

                                <div className="space-y-1">
                                  <label className="text-[11px] font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                                    Description
                                  </label>
                                  <textarea
                                    value={editProductDescription}
                                    onChange={(e) => setEditProductDescription(e.target.value)}
                                    rows={2}
                                    placeholder="Product description..."
                                    className="w-full rounded-lg border border-[#333333]/30 dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#111111] px-3 py-2 text-xs text-[#0A0A0A] dark:text-[#FFFFFF] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]"
                                  />
                                </div>

                                <div className="flex flex-wrap items-center gap-4 text-xs">
                                  <label className="inline-flex items-center gap-1.5 font-semibold text-[#0A0A0A] dark:text-[#FFFFFF] cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={editProductInStock}
                                      onChange={(e) => setEditProductInStock(e.target.checked)}
                                      className="h-4 w-4 accent-[#D4AF37]"
                                    />
                                    In Stock
                                  </label>
                                </div>

                                <div className="flex flex-wrap items-center gap-2 pt-1">
                                  <Button
                                    type="button"
                                    size="sm"
                                    disabled={modBusy}
                                    onClick={() => handleSaveAdminProductEdit(item)}
                                  >
                                    <Check className="h-3.5 w-3.5" />
                                    Save Changes
                                  </Button>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={() => setEditingProductId(null)}
                                  >
                                    Cancel
                                  </Button>
                                  {item.photo && (
                                    <button
                                      type="button"
                                      disabled={modBusy}
                                      onClick={() => handleAdminDeleteProductPhoto(item.id)}
                                      className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-[#DC2626] text-[#DC2626] dark:text-[#F87171] hover:bg-[#DC2626]/10 text-xs font-bold cursor-pointer disabled:opacity-50"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                      Remove Picture Only
                                    </button>
                                  )}
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}
          </Card>
          </div>
        </div>
      )}

      {activeTab === 'products' && (
        <div className="space-y-5">
          <Card className="p-4 sm:p-6 space-y-4 border-2 border-[#D4AF37]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-2">
                  <Package className="h-5 w-5 text-[#D4AF37]" />
                  All Products Review ({activeProducts.length})
                </h2>
                <p className="text-xs text-[#333333] dark:text-[#F5F5F5] mt-0.5">
                  Review standard and AI-redesigned stall products, edit pricing or categories, hide bad listings, or delete products.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setProductAiFilter('all')}
                  className={`min-h-[40px] px-3.5 rounded-lg text-xs font-extrabold cursor-pointer ${
                    productAiFilter === 'all'
                      ? 'bg-[#D4AF37] text-[#0A0A0A]'
                      : 'bg-[#F5F5F5] dark:bg-[#333333] text-[#333333] dark:text-[#F5F5F5]'
                  }`}
                >
                  All Products ({activeProducts.length})
                </button>
                <button
                  type="button"
                  onClick={() => setProductAiFilter('ai')}
                  className={`min-h-[40px] px-3.5 rounded-lg text-xs font-extrabold cursor-pointer inline-flex items-center gap-1.5 ${
                    productAiFilter === 'ai'
                      ? 'bg-[#0A0A0A] text-[#D4AF37] border-2 border-[#D4AF37]'
                      : 'bg-[#F5F5F5] dark:bg-[#333333] text-[#333333] dark:text-[#F5F5F5]'
                  }`}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  AI Redesigned ({aiProductsCount})
                </button>
              </div>
            </div>

            <div className="relative">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#333333]" />
              <Input
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                placeholder="Search product name, category, tag, stall, or market..."
                className="pl-10"
              />
            </div>

            {(isAdmin || isAppOwner) && filteredAdminProducts.length > 0 && (
              <div className="rounded-xl border border-[#D4AF37]/50 bg-[#0A0A0A] text-[#FFFFFF] p-3 flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedProductIds(filteredAdminProducts.map((p) => p.id))
                    }
                    className="h-8 px-3 rounded-lg border border-[#D4AF37] text-[#D4AF37] font-extrabold cursor-pointer hover:bg-[#D4AF37]/10"
                  >
                    Select all ({filteredAdminProducts.length})
                  </button>
                  {orphanedActiveProductIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedProductIds(orphanedActiveProductIds)}
                      className="h-8 px-3 rounded-lg border border-[#F59E0B] text-[#FBBF24] font-extrabold cursor-pointer hover:bg-[#F59E0B]/10"
                    >
                      Select deleted stalls ({orphanedActiveProductIds.length})
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={selectedProductIds.length === 0}
                    onClick={() => setSelectedProductIds([])}
                    className="h-8 px-3 rounded-lg border border-[#FFFFFF]/25 text-[#F5F5F5] font-bold cursor-pointer disabled:opacity-40"
                  >
                    Clear selection
                  </button>
                  <span className="font-mono text-[#D4AF37] font-bold">
                    {selectedProductIds.length} selected
                  </span>
                </div>
                <Button
                  type="button"
                  size="sm"
                  disabled={selectedProductIds.length === 0 || modBusy}
                  onClick={() =>
                    setBulkConfirmState({
                      kind: 'products',
                      title: 'Delete Selected Products',
                      description: `Move ${selectedProductIds.length} selected product${
                        selectedProductIds.length === 1 ? '' : 's'
                      } to Trash? You can restore them within 30 days from the Trash tab.`,
                      confirmLabel: `Move ${selectedProductIds.length} to Trash`,
                      ids: selectedProductIds,
                    })
                  }
                  className="bg-[#DC2626] hover:bg-[#B91C1C] text-[#FFFFFF] font-extrabold text-xs"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete selected products ({selectedProductIds.length})
                </Button>
              </div>
            )}

            {modError && (
              <div
                role="alert"
                className="rounded-lg border border-[#DC2626] bg-[#DC2626]/10 px-3 py-2 text-xs font-bold text-[#DC2626] dark:text-[#F87171]"
              >
                {modError}
              </div>
            )}
            {modMsg && (
              <p className="text-xs font-bold text-[#D4AF37] flex items-center gap-1.5">
                <Check className="h-4 w-4" />
                {modMsg}
              </p>
            )}

            {filteredAdminProducts.length === 0 ? (
              <p className="text-sm text-[#333333] dark:text-[#F5F5F5] py-4">
                {productAiFilter === 'ai'
                  ? 'No AI-redesigned products match your filter yet.'
                  : 'No products match your search.'}
              </p>
            ) : (
              <div className="divide-y divide-[#F5F5F5] dark:divide-[#333333]">
                {filteredAdminProducts.map((item) => {
                  const isHidden = Boolean(item.hiddenByAdmin);
                  const isEditingRow = editingProductId === item.id;
                  const parentStall = stalls.find((s) => s.id === item.stallId);
                  const inTrashedStall = trashedStalls.some((s) => s.id === item.stallId);
                  const isOrphanedStall = !parentStall && !inTrashedStall;
                  const isChecked = selectedProductIds.includes(item.id);
                  return (
                    <div key={`admin-prod-${item.id}`} className="py-4 space-y-3">
                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          {(isAdmin || isAppOwner) && (
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() =>
                                setSelectedProductIds((prev) =>
                                  prev.includes(item.id)
                                    ? prev.filter((id) => id !== item.id)
                                    : [...prev, item.id]
                                )
                              }
                              aria-label={`Select product ${item.itemName}`}
                              className="mt-2 h-4 w-4 accent-[#D4AF37] cursor-pointer shrink-0"
                            />
                          )}
                          <div className="h-14 w-14 rounded-lg overflow-hidden shrink-0 bg-[#0A0A0A] border border-[#D4AF37]/30">
                            <MarketImage
                              src={resolveProductImage({
                                itemName: item.itemName,
                                category: item.category,
                                photo: item.photo,
                                extraPhotos: item.extraPhotos,
                              })}
                              fallbackSrc={getDefaultCategoryImage(item.category)}
                              alt={item.itemName}
                              fallbackLabel="No Pic"
                              className="w-full h-full"
                            />
                          </div>
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="text-sm font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] truncate">
                                {item.itemName}
                              </p>
                              {isOrphanedStall && (
                                <span className="rounded bg-[#DC2626] px-2 py-0.5 text-[10px] font-extrabold text-[#FFFFFF]">
                                  STALL DELETED
                                </span>
                              )}
                              {item.aiRedesigned && (
                                <span className="inline-flex items-center gap-1 rounded bg-[#D4AF37] px-2 py-0.5 text-[10px] font-extrabold text-[#0A0A0A]">
                                  <Sparkles className="h-3 w-3" />
                                  AI REDESIGNED
                                </span>
                              )}
                              {isHidden && (
                                <span className="rounded bg-[#DC2626] px-2 py-0.5 text-[10px] font-extrabold text-[#FFFFFF]">
                                  HIDDEN
                                </span>
                              )}
                              {item.inStock === false && (
                                <span className="rounded bg-[#0A0A0A] border border-[#D4AF37] px-2 py-0.5 text-[10px] font-extrabold text-[#D4AF37]">
                                  OUT OF STOCK
                                </span>
                              )}
                            </div>
                            <p className="text-xs font-semibold text-[#333333] dark:text-[#F5F5F5] truncate">
                              {item.category} ·{' '}
                              <span className="font-mono font-bold text-[#D4AF37]">
                                {(() => {
                                  const disp = formatProductPriceDisplay(item);
                                  return disp.hasValidPrice
                                    ? `${disp.fullText}/${item.unit}`
                                    : `Price not added yet (${item.unit})`;
                                })()}
                              </span>{' '}
                              · Qty: {item.qty}
                            </p>
                            <p className="text-[11px] text-[#333333] dark:text-[#F5F5F5]/80 truncate">
                              Stall: {parentStall?.stallName || item.stallId} · {item.marketName} ({item.state})
                            </p>
                            {item.description && (
                              <p className="text-[11px] text-[#333333] dark:text-[#F5F5F5]/80 line-clamp-2">
                                {item.description}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {parentStall && (
                            <Button asChild size="sm" variant="outline" className="min-h-[36px] text-xs">
                              <Link to={`/stall/${parentStall.slug || parentStall.id}`}>
                                View Stall
                              </Link>
                            </Button>
                          )}

                          <label
                            className={`inline-flex items-center gap-1 min-h-[36px] px-3 rounded-lg bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 text-xs font-extrabold ${
                              modBusy ? 'opacity-50 pointer-events-none' : 'cursor-pointer'
                            }`}
                          >
                            <Camera className="h-3.5 w-3.5" />
                            <span>Change Picture</span>
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/heic,image/heif,image/*"
                              disabled={modBusy}
                              onChange={(e) => handleAdminReplaceProductPhoto(item.id, e)}
                              className="sr-only"
                            />
                          </label>

                          <button
                            type="button"
                            disabled={modBusy}
                            onClick={() => openAdminProductEdit(item)}
                            className="inline-flex items-center gap-1 min-h-[36px] px-3 rounded-lg bg-[#F5F5F5] dark:bg-[#333333] text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF] hover:bg-[#D4AF37] hover:text-[#0A0A0A] cursor-pointer disabled:opacity-50"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Edit
                          </button>

                          <button
                            type="button"
                            disabled={modBusy}
                            onClick={() => handleToggleProductHidden(item.id, isHidden)}
                            className="inline-flex items-center gap-1 min-h-[36px] px-3 rounded-lg bg-[#0A0A0A] dark:bg-[#333333] text-xs font-bold text-[#FFFFFF] hover:bg-[#D4AF37] hover:text-[#0A0A0A] cursor-pointer disabled:opacity-50"
                          >
                            {isHidden ? (
                              <>
                                <Eye className="h-3.5 w-3.5" />
                                Unhide
                              </>
                            ) : (
                              <>
                                <EyeOff className="h-3.5 w-3.5" />
                                Hide
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            disabled={modBusy || deleteProductBusy}
                            onClick={() => setDeleteTargetProduct(item)}
                            className="inline-flex items-center gap-1 min-h-[36px] px-3 rounded-lg bg-[#DC2626] hover:bg-[#DC2626]/90 text-[#FFFFFF] text-xs font-extrabold cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Delete
                          </button>
                        </div>
                      </div>

                      {isEditingRow && (
                        <div className="rounded-lg border border-[#D4AF37]/50 bg-[#F5F5F5] dark:bg-[#0A0A0A] p-3 space-y-3">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <div className="space-y-1">
                              <label className="text-[11px] font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                                Product Name
                              </label>
                              <Input
                                value={editProductName}
                                onChange={(e) => setEditProductName(e.target.value)}
                                className="h-9 text-xs"
                              />
                            </div>
                            <div className="space-y-1">
                              <label className="text-[11px] font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                                Category
                              </label>
                              <Input
                                value={editProductCategory}
                                onChange={(e) => setEditProductCategory(e.target.value)}
                                className="h-9 text-xs"
                              />
                            </div>
                            {editProductPricingMode === 'variants' ? (
                              <div className="sm:col-span-2 rounded-lg border border-[#D4AF37]/50 bg-[#D4AF37]/10 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                                <span className="text-[11px] font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                                  Exact Size Variants active (vendor manages sizes in Vendor Dashboard).
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setEditProductPricingMode('single')}
                                  className="text-[11px] font-extrabold text-[#D4AF37] underline cursor-pointer"
                                >
                                  Switch to Single Exact Price
                                </button>
                              </div>
                            ) : (
                              <div className="space-y-1">
                                <label className="text-[11px] font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                                  Exact Price (₦)
                                </label>
                                <Input
                                  type="number"
                                  min="1"
                                  value={editProductPrice}
                                  onChange={(e) => setEditProductPrice(e.target.value)}
                                  className="h-9 text-xs"
                                />
                              </div>
                            )}
                            <div className="space-y-1">
                              <label className="text-[11px] font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                                Unit
                              </label>
                              <Input
                                value={editProductUnit}
                                onChange={(e) => setEditProductUnit(e.target.value)}
                                className="h-9 text-xs"
                              />
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-4 text-xs">
                            <label className="inline-flex items-center gap-1.5 font-semibold text-[#0A0A0A] dark:text-[#FFFFFF] cursor-pointer">
                              <input
                                type="checkbox"
                                checked={editProductInStock}
                                onChange={(e) => setEditProductInStock(e.target.checked)}
                                className="h-4 w-4 accent-[#D4AF37]"
                              />
                              In Stock
                            </label>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <Button
                              type="button"
                              size="sm"
                              disabled={modBusy}
                              onClick={() => handleSaveAdminProductEdit(item)}
                            >
                              <Check className="h-3.5 w-3.5" />
                              Save Changes
                            </Button>
                            <button
                              type="button"
                              onClick={() => setEditingProductId(null)}
                              className="h-8 px-3 rounded-lg bg-[#E5E5E5] text-[#0A0A0A] text-xs font-bold cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>
      )}

      {activeTab === 'categories' && (
        <div className="space-y-6">
          {catError && (
            <div className="rounded-xl border border-[#DC2626] bg-[#DC2626]/10 px-4 py-3 text-sm font-bold text-[#DC2626] dark:text-[#F87171]">
              {catError}
            </div>
          )}
          {catMsg && (
            <div className="rounded-xl border border-[#D4AF37] bg-[#D4AF37]/15 px-4 py-3 text-sm font-semibold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-2">
              <Check className="h-4 w-4 text-[#D4AF37]" />
              {catMsg}
            </div>
          )}

          {/* Merge Tool Bar */}
          <Card className="p-4 sm:p-6 space-y-4">
            <div className="flex items-center gap-2">
              <GitMerge className="h-5 w-5 text-[#D4AF37]" />
              <div>
                <h2 className="text-base font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                  Merge Duplicate Categories (e.g. "Zobo Drink" + "Zobo" = "Zobo Drink")
                </h2>
                <p className="text-xs text-[#333333] dark:text-[#F5F5F5]">
                  Check categories below to combine them under one clean official category name.
                </p>
              </div>
            </div>

            <form onSubmit={handleMergeSubmit} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
              <div className="sm:col-span-5 space-y-1">
                <label className="text-xs font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]">
                  Selected Categories to Merge ({selectedForMerge.length})
                </label>
                <div className="min-h-11 rounded-lg border-2 border-[#F5F5F5] dark:border-[#333333] px-3 py-2 text-xs text-[#333333] dark:text-[#F5F5F5]">
                  {selectedForMerge.length > 0
                    ? selectedForMerge.join(' + ')
                    : 'Tick checkboxes below to select categories...'}
                </div>
              </div>
              <div className="sm:col-span-4 space-y-1">
                <label className="text-xs font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]">
                  Final Category Name
                </label>
                <Input
                  value={mergeTarget}
                  onChange={(e) => setMergeTarget(e.target.value)}
                  placeholder="e.g. Zobo Drink"
                  list="ego-ole-all-cats"
                />
                <datalist id="ego-ole-all-cats">
                  {allCategories.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </div>
              <div className="sm:col-span-3">
                <Button
                  type="submit"
                  disabled={catBusy || selectedForMerge.length < 1 || mergeTarget.trim().length < 2}
                  className="w-full"
                >
                  <GitMerge className="h-4 w-4" />
                  Merge Now
                </Button>
              </div>
            </form>
          </Card>

          {/* Vendor Suggested Categories */}
          <Card className="p-4 sm:p-6 space-y-4">
            <div>
              <h2 className="text-lg font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                Vendor Suggested Categories ({suggestedCategories.length})
              </h2>
              <p className="text-xs text-[#333333] dark:text-[#F5F5F5] mt-0.5">
                Custom categories typed by vendors via &ldquo;+ Other / My Product Is Not Listed&rdquo;. Approve, rename, merge, or bulk reject/delete unused categories below.
              </p>
            </div>

            {(isAdmin || isAppOwner) && suggestedCategories.length > 0 && (
              (() => {
                const suggestedNames = suggestedCategories.map((c) => c.name);
                const selectedSuggested = selectedForMerge.filter((name) =>
                  suggestedNames.includes(name)
                );
                return (
                  <div className="rounded-xl border border-[#D4AF37]/50 bg-[#0A0A0A] text-[#FFFFFF] p-3 flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => setSelectedForMerge(suggestedNames)}
                        className="h-8 px-3 rounded-lg border border-[#D4AF37] text-[#D4AF37] font-extrabold cursor-pointer hover:bg-[#D4AF37]/10"
                      >
                        Select all suggested ({suggestedNames.length})
                      </button>
                      <button
                        type="button"
                        disabled={selectedForMerge.length === 0}
                        onClick={() => setSelectedForMerge([])}
                        className="h-8 px-3 rounded-lg border border-[#FFFFFF]/25 text-[#F5F5F5] font-bold cursor-pointer disabled:opacity-40"
                      >
                        Clear selection
                      </button>
                      <span className="font-mono text-[#D4AF37] font-bold">
                        {selectedSuggested.length} suggested selected
                      </span>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      disabled={selectedSuggested.length === 0 || catBusy}
                      onClick={() =>
                        setBulkConfirmState({
                          kind: 'categories',
                          title: 'Reject / Delete Suggested Categories',
                          description: `Remove ${selectedSuggested.length} suggested categor${
                            selectedSuggested.length === 1 ? 'y' : 'ies'
                          } (${selectedSuggested.join(', ')})? Affected listings will reset cleanly to "Other".`,
                          confirmLabel: `Delete selected (${selectedSuggested.length})`,
                          ids: selectedSuggested,
                        })
                      }
                      className="bg-[#DC2626] hover:bg-[#B91C1C] text-[#FFFFFF] font-extrabold text-xs"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete selected ({selectedSuggested.length})
                    </Button>
                  </div>
                );
              })()
            )}

            {suggestedCategories.length === 0 ? (
              <p className="text-sm text-[#333333] dark:text-[#F5F5F5] py-4">
                No pending vendor suggested categories right now. When vendors add products under "+ Other", their custom categories appear here.
              </p>
            ) : (
              <div className="divide-y divide-[#F5F5F5] dark:divide-[#333333]">
                {suggestedCategories.map((cat) => {
                  const isChecked = selectedForMerge.includes(cat.name);
                  const isRenaming = renamingKey === cat.normalizedKey;
                  return (
                    <div
                      key={cat.normalizedKey}
                      className="py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleMergeSelection(cat.name)}
                          aria-label={`Select ${cat.name} to merge`}
                          className="mt-1 h-4 w-4 accent-[#D4AF37] cursor-pointer"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                            {cat.name}
                          </p>
                          <p className="text-xs text-[#333333] dark:text-[#F5F5F5]">
                            {cat.itemCount} product{cat.itemCount === 1 ? '' : 's'} · {cat.stallCount} stall
                            {cat.stallCount === 1 ? '' : 's'}
                            {cat.sampleItems.length > 0
                              ? ` · e.g. ${cat.sampleItems.join(', ')}`
                              : ''}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {isRenaming ? (
                          <div className="flex items-center gap-2">
                            <Input
                              value={renameDraft}
                              onChange={(e) => setRenameDraft(e.target.value)}
                              placeholder="New category name"
                              className="h-9 w-44 text-xs"
                            />
                            <Button
                              size="sm"
                              disabled={catBusy}
                              onClick={() => handleRenameSubmit(cat.name)}
                            >
                              Save
                            </Button>
                            <button
                              type="button"
                              onClick={() => {
                                setRenamingKey(null);
                                setRenameDraft('');
                              }}
                              className="text-xs font-semibold text-[#333333] dark:text-[#F5F5F5] cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <>
                            <Button
                              size="sm"
                              disabled={catBusy}
                              onClick={() => handleApprove(cat.name)}
                            >
                              <Check className="h-3.5 w-3.5" />
                              Approve
                            </Button>
                            <button
                              type="button"
                              onClick={() => {
                                setRenamingKey(cat.normalizedKey);
                                setRenameDraft(cat.name);
                              }}
                              className="inline-flex items-center gap-1 h-9 px-3 rounded-lg bg-[#F5F5F5] dark:bg-[#333333] text-xs font-semibold text-[#0A0A0A] dark:text-[#FFFFFF] hover:bg-[#D4AF37] hover:text-[#0A0A0A] cursor-pointer"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              Rename
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          {/* Official Categories */}
          <Card className="p-4 sm:p-6 space-y-4">
            <h2 className="text-base font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
              Official Categories ({officialCategories.length})
            </h2>
            <div className="flex flex-wrap gap-2">
              {officialCategories.map((cat) => {
                const isChecked = selectedForMerge.includes(cat);
                return (
                  <label
                    key={cat}
                    className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                      isChecked
                        ? 'bg-[#D4AF37] text-[#0A0A0A]'
                        : 'bg-[#F5F5F5] dark:bg-[#333333] text-[#0A0A0A] dark:text-[#FFFFFF]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => toggleMergeSelection(cat)}
                      className="h-3.5 w-3.5 accent-[#0A0A0A] cursor-pointer"
                    />
                    {cat}
                  </label>
                );
              })}
            </div>
          </Card>
        </div>
      )}

      {activeTab === 'markets' && (
        <div className="space-y-6">
          {marketError && (
            <div
              role="alert"
              className="rounded-xl border border-[#DC2626] bg-[#DC2626]/10 px-4 py-3 text-sm font-bold text-[#DC2626] dark:text-[#F87171]"
            >
              {marketError}
            </div>
          )}
          {marketMsg && (
            <div className="rounded-xl border border-[#D4AF37] bg-[#D4AF37]/15 px-4 py-3 text-sm font-semibold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-2">
              <Check className="h-4 w-4 text-[#D4AF37]" />
              {marketMsg}
            </div>
          )}

          <Card className="p-4 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                  Pending Market Requests ({pendingMarkets.length})
                </h2>
                <p className="text-xs text-[#333333] dark:text-[#F5F5F5] mt-0.5">
                  When a vendor picks "My Market is Not Listed", review and approve it here to add it to the public markets list.
                </p>
              </div>
              <span className="rounded-md bg-[#0A0A0A] text-[#D4AF37] border border-[#D4AF37] px-2.5 py-1 text-xs font-mono font-bold self-start sm:self-auto">
                {markets.length} ACTIVE MARKETS
              </span>
            </div>

            {pendingMarkets.length === 0 ? (
              <p className="text-sm text-[#333333] dark:text-[#F5F5F5] py-4">
                No pending market submissions right now.
              </p>
            ) : (
              <div className="divide-y divide-[#F5F5F5] dark:divide-[#333333]">
                {pendingMarkets.map((m) => {
                  const isEditingThis = editingMarketId === m.id;
                  return (
                    <div key={m.id} className="py-4 space-y-3">
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-base font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                              {m.name}
                            </p>
                            <span className="rounded px-2 py-0.5 text-[10px] font-extrabold bg-[#D4AF37] text-[#0A0A0A]">
                              PENDING
                            </span>
                          </div>
                          <p className="text-xs text-[#333333] dark:text-[#F5F5F5]">
                            {m.location} · {m.lga}, {m.state} · Market Day: {m.marketDay}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <Button
                            size="sm"
                            disabled={marketBusy}
                            onClick={() => handleApprovePendingMarket(m, false)}
                          >
                            <Check className="h-3.5 w-3.5" />
                            Approve Market
                          </Button>
                          <button
                            type="button"
                            disabled={marketBusy}
                            onClick={() => startEditingPendingMarket(m)}
                            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-[#0A0A0A] text-[#FFFFFF] border border-[#D4AF37] text-xs font-bold cursor-pointer disabled:opacity-50"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            {isEditingThis ? 'Close' : 'Edit'}
                          </button>
                          <button
                            type="button"
                            disabled={marketBusy}
                            onClick={() => handleRejectPendingMarket(m)}
                            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-[#DC2626] hover:bg-[#DC2626]/90 text-[#FFFFFF] text-xs font-extrabold cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Reject
                          </button>
                        </div>
                      </div>

                      {isEditingThis && (
                        <div className="rounded-xl border border-[#D4AF37] bg-[#F5F5F5] dark:bg-[#0A0A0A] p-3.5 space-y-3">
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                            <div className="space-y-1">
                              <label className="text-[11px] font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                                Market Name
                              </label>
                              <Input
                                value={editMarketName}
                                onChange={(e) => setEditMarketName(e.target.value)}
                                className="h-9 text-xs"
                              />
                            </div>
                            <div className="space-y-1">
                              <label className="text-[11px] font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                                State
                              </label>
                              <select
                                aria-label="Edit Market State"
                                value={editMarketState}
                                onChange={(e) => {
                                  const st = e.target.value as SEState;
                                  setEditMarketState(st);
                                  setEditMarketLga(STATE_LGAS[st][0]);
                                }}
                                className="w-full h-9 rounded-lg border border-[#333333]/30 bg-[#FFFFFF] dark:bg-[#0A0A0A] px-2 text-xs text-[#0A0A0A] dark:text-[#FFFFFF]"
                              >
                                {SE_STATES.map((st) => (
                                  <option key={st} value={st}>
                                    {st}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div className="space-y-1">
                              <label className="text-[11px] font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                                LGA
                              </label>
                              <select
                                aria-label="Edit Market LGA"
                                value={editMarketLga}
                                onChange={(e) => setEditMarketLga(e.target.value)}
                                className="w-full h-9 rounded-lg border border-[#333333]/30 bg-[#FFFFFF] dark:bg-[#0A0A0A] px-2 text-xs text-[#0A0A0A] dark:text-[#FFFFFF]"
                              >
                                {STATE_LGAS[editMarketState].map((lga) => (
                                  <option key={lga} value={lga}>
                                    {lga}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div className="space-y-1">
                              <label className="text-[11px] font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                                Market Day
                              </label>
                              <select
                                aria-label="Edit Market Day"
                                value={editMarketDay}
                                onChange={(e) => setEditMarketDay(e.target.value as MarketDay)}
                                className="w-full h-9 rounded-lg border border-[#333333]/30 bg-[#FFFFFF] dark:bg-[#0A0A0A] px-2 text-xs text-[#0A0A0A] dark:text-[#FFFFFF]"
                              >
                                {MARKET_DAYS.map((day) => (
                                  <option key={day} value={day}>
                                    {day}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>
                          <div className="flex flex-col sm:flex-row gap-2.5 items-end">
                            <div className="flex-1 w-full space-y-1">
                              <label className="text-[11px] font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                                Town / Area
                              </label>
                              <Input
                                value={editMarketLocation}
                                onChange={(e) => setEditMarketLocation(e.target.value)}
                                className="h-9 text-xs"
                              />
                            </div>
                            <Button
                              size="sm"
                              disabled={marketBusy}
                              onClick={() => handleApprovePendingMarket(m, true)}
                            >
                              Save &amp; Approve Market
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          <AdminMarketsManager />
        </div>
      )}

      {activeTab === 'vendors' && (
        <div className="space-y-6">
          {vendorError && (
            <div
              role="alert"
              className="rounded-xl border border-[#DC2626] bg-[#DC2626]/10 px-4 py-3 text-sm font-bold text-[#DC2626] dark:text-[#F87171]"
            >
              {vendorError}
            </div>
          )}
          {vendorMsg && (
            <div className="rounded-xl border border-[#D4AF37] bg-[#D4AF37]/15 px-4 py-3 text-sm font-semibold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-2">
              <Check className="h-4 w-4 text-[#D4AF37]" />
              {vendorMsg}
            </div>
          )}

          {/* Vendor Onboarding Requests / Applications */}
          <Card className="p-4 sm:p-6 space-y-4 border-2 border-[#D4AF37]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-2">
                  <Store className="h-5 w-5 text-[#D4AF37]" />
                  Vendor Onboarding Applications
                </h2>
                <p className="text-xs text-[#333333] dark:text-[#F5F5F5] mt-0.5">
                  Review full submitted details before approving or rejecting. Orphaned applications whose stalls no longer exist are badged STALL DELETED for safe application-only cleanup.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {inTrashVendorRequestsCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowInTrashOnboarding((v) => !v)}
                    className={`h-8 px-3 rounded-lg text-xs font-extrabold border cursor-pointer ${
                      showInTrashOnboarding
                        ? 'bg-[#D4AF37] text-[#0A0A0A] border-[#D4AF37]'
                        : 'bg-[#F5F5F5] dark:bg-[#1E1E1E] text-[#333333] dark:text-[#F5F5F5] border-[#333333]/30'
                    }`}
                  >
                    {showInTrashOnboarding
                      ? `Hide In-Trash (${inTrashVendorRequestsCount})`
                      : `Show In-Trash (${inTrashVendorRequestsCount})`}
                  </button>
                )}
                <span className="rounded-md bg-[#0A0A0A] border border-[#D4AF37] px-2.5 py-1 text-xs font-mono font-extrabold text-[#D4AF37]">
                  {pendingVendorRequests.length} Pending · {nonTrashedVendorRequestsCount} Total
                </span>
              </div>
            </div>

            {nonTrashedVendorRequestsCount > 0 && (
              <div className="relative">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#333333]" />
                <Input
                  value={onboardingSearch}
                  onChange={(e) => setOnboardingSearch(e.target.value)}
                  placeholder="Search applications by stall, vendor name, phone, or market..."
                  className="pl-10 h-10"
                />
              </div>
            )}

            {(isAdmin || isAppOwner) && visibleVendorRequests.length > 0 && (
              <div className="rounded-xl border border-[#D4AF37]/50 bg-[#0A0A0A] text-[#FFFFFF] p-3 flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedOnboardingIds(visibleVendorRequests.map((entry) => entry.req.id))
                    }
                    className="h-8 px-3 rounded-lg border border-[#D4AF37] text-[#D4AF37] font-extrabold cursor-pointer hover:bg-[#D4AF37]/10"
                  >
                    Select all ({visibleVendorRequests.length})
                  </button>
                  {orphanedOnboardingIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedOnboardingIds(orphanedOnboardingIds)}
                      className="h-8 px-3 rounded-lg border border-[#F59E0B] text-[#FBBF24] font-extrabold cursor-pointer hover:bg-[#F59E0B]/10"
                    >
                      Select deleted stalls ({orphanedOnboardingIds.length})
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={selectedOnboardingIds.length === 0}
                    onClick={() => setSelectedOnboardingIds([])}
                    className="h-8 px-3 rounded-lg border border-[#FFFFFF]/25 text-[#F5F5F5] font-bold cursor-pointer disabled:opacity-40"
                  >
                    Clear selection
                  </button>
                  <span className="font-mono text-[#D4AF37] font-bold">
                    {selectedOnboardingIds.length} selected
                  </span>
                </div>
                <Button
                  type="button"
                  size="sm"
                  disabled={selectedOnboardingIds.length === 0 || vendorBusy}
                  onClick={() =>
                    setBulkConfirmState({
                      kind: 'onboarding',
                      title: 'Delete Selected Applications',
                      description: `Permanently delete ${selectedOnboardingIds.length} selected onboarding application${
                        selectedOnboardingIds.length === 1 ? '' : 's'
                      } from Supabase?`,
                      warningNote:
                        'Only the onboarding application records will be deleted. No stalls, vendors, products, or user accounts are deleted.',
                      confirmLabel: `Delete selected applications (${selectedOnboardingIds.length})`,
                      ids: selectedOnboardingIds,
                    })
                  }
                  className="bg-[#DC2626] hover:bg-[#B91C1C] text-[#FFFFFF] font-extrabold text-xs"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete selected applications ({selectedOnboardingIds.length})
                </Button>
              </div>
            )}

            {visibleVendorRequests.length === 0 ? (
              <p className="text-sm text-[#333333] dark:text-[#F5F5F5] py-2">
                {inTrashVendorRequestsCount > 0 && !showInTrashOnboarding
                  ? `No active onboarding applications (${inTrashVendorRequestsCount} hidden while linked stall/vendor is in Trash).`
                  : 'No vendor onboarding requests submitted yet.'}
              </p>
            ) : (
              <div className="divide-y divide-[#F5F5F5] dark:divide-[#333333]">
                {visibleVendorRequests.map(({ req, inTrash, isStallDeleted }) => {
                  const isExpandedReq = expandedRequestId === req.id;
                  const isRejectingReq = rejectingRequestId === req.id;
                  const isSelectedReq = selectedOnboardingIds.includes(req.id);
                  return (
                    <div key={req.id} className="py-4 space-y-3">
                      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                        <div className="flex items-start gap-3 min-w-0">
                          {(isAdmin || isAppOwner) && (
                            <input
                              type="checkbox"
                              checked={isSelectedReq}
                              onChange={() =>
                                setSelectedOnboardingIds((prev) =>
                                  prev.includes(req.id)
                                    ? prev.filter((id) => id !== req.id)
                                    : [...prev, req.id]
                                )
                              }
                              aria-label={`Select application ${req.marketOrStall || req.name}`}
                              className="mt-1 h-4 w-4 accent-[#D4AF37] cursor-pointer shrink-0"
                            />
                          )}
                          <div className="space-y-1.5 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-sm font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                                {req.status === 'pending'
                                  ? `New vendor application: ${req.marketOrStall}, ${
                                      req.marketName || req.marketOrStall
                                    }, Plan: ${req.planName || 'Not specified'}, Phone: ${req.phone}`
                                  : req.marketOrStall || req.name}
                              </p>
                              <span
                                className={`rounded px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                                  req.status === 'pending'
                                    ? 'bg-[#D4AF37] text-[#0A0A0A]'
                                    : req.status === 'approved'
                                      ? 'bg-[#16A34A] text-[#FFFFFF]'
                                      : 'bg-[#DC2626] text-[#FFFFFF]'
                                }`}
                              >
                                {req.status}
                              </span>
                              {isStallDeleted && (
                                <span className="rounded bg-[#DC2626] text-[#FFFFFF] px-2 py-0.5 text-[10px] font-extrabold uppercase">
                                  STALL DELETED
                                </span>
                              )}
                              {inTrash && (
                                <span className="rounded bg-[#F59E0B] text-[#0A0A0A] px-2 py-0.5 text-[10px] font-extrabold uppercase">
                                  IN TRASH
                                </span>
                              )}
                              {req.planName && (
                                <span className="rounded bg-[#0A0A0A] text-[#D4AF37] border border-[#D4AF37]/50 px-2 py-0.5 text-[10px] font-extrabold">
                                  Plan: {req.planName}
                                  {req.planAmount !== undefined
                                    ? ` (${req.planAmount === 0 ? 'FREE' : formatNaira(req.planAmount)})`
                                    : ''}
                                </span>
                              )}
                              {req.paymentStatus && (
                                <span className="rounded bg-[#F5F5F5] dark:bg-[#222222] text-[#333333] dark:text-[#CCCCCC] px-2 py-0.5 text-[10px] font-bold uppercase">
                                  {req.paymentStatus.replace(/_/g, ' ')}
                                </span>
                              )}
                            </div>
                            <p className="text-xs font-mono font-bold text-[#0A0A0A] dark:text-[#D4AF37]">
                              Owner: {req.name} · {req.phone} · {req.marketName || req.marketOrStall}
                              {req.state ? `, ${req.state}` : ''}
                            </p>
                            <p className="text-xs text-[#333333] dark:text-[#F5F5F5]">
                              What they sell: <span className="font-semibold">{req.whatTheySell}</span>
                            </p>
                            {req.status === 'rejected' && req.rejectionReason && (
                              <p className="text-xs font-bold text-[#DC2626] dark:text-[#F87171]">
                                Rejection Reason: {req.rejectionReason}
                              </p>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedRequestId((prev) => (prev === req.id ? null : req.id))
                              }
                              className="text-xs font-bold text-[#0A0A0A] dark:text-[#D4AF37] underline underline-offset-2 cursor-pointer"
                            >
                              {isExpandedReq ? 'Hide Details' : 'View All Filled Details'}
                            </button>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <a
                            href={formatWhatsAppUrl(
                              req.phone,
                              `Hello ${req.name}, regarding your EGO OLE vendor application (${req.marketOrStall}). Support: ${VENDOR_WHATSAPP_NUMBER_DISPLAY}`
                            )}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3.5 rounded-lg bg-[#25D366] text-[#FFFFFF] hover:bg-[#25D366]/90 text-xs font-extrabold transition-colors"
                          >
                            <MessageCircle className="h-4 w-4 shrink-0" />
                            WhatsApp
                          </a>
                          <Button
                            type="button"
                            size="sm"
                            disabled={vendorBusy || req.status === 'approved'}
                            onClick={() => handleApproveVendorRequest(req)}
                            className="min-h-[42px] px-4 bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 font-extrabold disabled:opacity-50"
                          >
                            <Check className="h-4 w-4" />
                            {req.status === 'approved' ? 'Approved' : 'Approve'}
                          </Button>
                          <button
                            type="button"
                            disabled={vendorBusy || req.status === 'rejected'}
                            onClick={() => {
                              setRejectingRequestId((prev) => (prev === req.id ? null : req.id));
                              setRejectReasonText(req.rejectionReason || '');
                            }}
                            className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-4 rounded-lg border-2 border-[#DC2626] text-[#DC2626] dark:text-[#F87171] hover:bg-[#DC2626]/10 text-xs font-extrabold cursor-pointer disabled:opacity-50"
                          >
                            <XCircle className="h-4 w-4" />
                            {req.status === 'rejected' ? 'Rejected' : 'Reject'}
                          </button>
                        </div>
                      </div>

                      {isExpandedReq && (
                        <div className="rounded-xl border border-[#E5E5E5] dark:border-[#333333] bg-[#FAFAFA] dark:bg-[#141414] p-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                          {req.stallImage && (
                            <div className="sm:col-span-2 lg:col-span-1">
                              <img
                                src={req.stallImage}
                                alt={req.marketOrStall}
                                className="h-28 w-full object-cover rounded-lg border border-[#D4AF37]/40"
                              />
                            </div>
                          )}
                          <div className="space-y-1">
                            <p className="font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">Location</p>
                            <p>Market: {req.marketName || req.marketOrStall || '—'}</p>
                            <p>
                              Town / LGA / State: {req.town || '—'}, {req.lga || '—'}, {req.state || '—'}
                            </p>
                            <p>
                              Categories: {req.categories?.length ? req.categories.join(', ') : '—'}
                            </p>
                          </div>
                          <div className="space-y-1">
                            <p className="font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                              Plan &amp; Delivery
                            </p>
                            <p>
                              Plan: {req.planName || 'Not specified'}
                              {req.planAmount !== undefined
                                ? ` (${req.planAmount === 0 ? 'FREE' : formatNaira(req.planAmount)})`
                                : ''}
                            </p>
                            <p>
                              Delivery:{' '}
                              {req.offersDelivery === undefined
                                ? '—'
                                : req.offersDelivery
                                  ? `Yes${req.deliveryAreas ? ` (${req.deliveryAreas})` : ''}`
                                  : 'Pickup Only'}
                            </p>
                            {req.estimatedDeliveryTime && <p>ETA: {req.estimatedDeliveryTime}</p>}
                          </div>
                          {(req.bankName || req.accountNumber) && (
                            <div className="space-y-1">
                              <p className="font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                                Payout Bank Details
                              </p>
                              <p>Bank: {req.bankName || '—'}</p>
                              <p className="font-mono">Acct: {req.accountNumber || '—'}</p>
                              <p>Name: {req.accountName || '—'}</p>
                            </div>
                          )}
                        </div>
                      )}

                      {isRejectingReq && (
                        <div className="rounded-xl border-2 border-[#DC2626] bg-[#DC2626]/5 p-3.5 space-y-2.5">
                          <label className="block text-xs font-extrabold text-[#DC2626] dark:text-[#F87171]">
                            Reason for rejecting &ldquo;{req.marketOrStall}&rdquo; (shown to vendor so they can fix &amp; resubmit)
                          </label>
                          <Input
                            value={rejectReasonText}
                            onChange={(e) => setRejectReasonText(e.target.value)}
                            placeholder="e.g. Payment not confirmed yet, unclear stall photo, wrong market..."
                            className="h-10 bg-[#FFFFFF] dark:bg-[#0A0A0A]"
                          />
                          <div className="flex flex-wrap items-center gap-2">
                            <Button
                              type="button"
                              size="sm"
                              disabled={vendorBusy}
                              onClick={() => handleRejectVendorRequest(req, rejectReasonText)}
                              className="bg-[#DC2626] text-[#FFFFFF] hover:bg-[#B91C1C] font-extrabold"
                            >
                              Confirm Reject
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setRejectingRequestId(null);
                                setRejectReasonText('');
                              }}
                            >
                              Cancel
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          {/* Incomplete / Half-Created Stalls (Cleanup Review — never auto-deleted) */}
          {incompleteStalls.length > 0 && (
            <Card className="p-4 sm:p-6 space-y-3 border-2 border-amber-500 bg-amber-50/40 dark:bg-amber-950/20">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-2">
                    <AlertTriangle className="h-5 w-5 text-amber-600" />
                    Incomplete / Half-Created Stalls ({incompleteStalls.length})
                  </h3>
                  <p className="text-xs text-[#333333] dark:text-[#F5F5F5]">
                    These existing stalls are missing a plan, location, description, or are stuck pending/rejected. Nothing is auto-deleted — review and choose to Complete/Edit or Delete manually.
                  </p>
                </div>
              </div>
              <div className="divide-y divide-amber-200 dark:divide-amber-800/40">
                {incompleteStalls.map(({ stall, reasons }) => (
                  <div
                    key={stall.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <p className="text-sm font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                        {stall.stallName || stall.vendorName}{' '}
                        <span className="font-mono text-xs font-bold text-[#666666] dark:text-[#CCCCCC]">
                          ({stall.phone || 'no phone'})
                        </span>
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {reasons.map((r) => (
                          <span
                            key={r}
                            className="rounded bg-amber-200 dark:bg-amber-900/60 text-amber-950 dark:text-amber-200 px-2 py-0.5 text-[10px] font-extrabold"
                          >
                            {r}
                          </span>
                        ))}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => openEditStallForm(stall)}
                        className="font-bold"
                      >
                        Edit / Complete
                      </Button>
                      <button
                        type="button"
                        onClick={() => setDeleteTargetStall(stall)}
                        className="inline-flex items-center gap-1 h-9 px-3 rounded-lg border border-[#DC2626] text-xs font-bold text-[#DC2626] hover:bg-[#DC2626]/10 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {/* Admin / Owner Assisted Stall & Vendor Onboarding (Reuses exact 4-step vendor onboarding form) */}
          {(isAdmin || isAppOwner) && (
            <Card className="p-4 sm:p-6 space-y-3 border border-[#D4AF37]/60">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-2">
                    <Store className="h-5 w-5 text-[#D4AF37]" />
                    Create Stall for Vendor (Admin Mode)
                  </h2>
                  <p className="text-xs text-[#333333] dark:text-[#F5F5F5] mt-0.5">
                    Uses the exact same 4-step vendor onboarding form, fields, validation, and database tables. No separate Create Vendor form.
                  </p>
                </div>
                <Button
                  type="button"
                  onClick={() => openCreateStallForVendor()}
                  className="bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 font-extrabold shrink-0"
                >
                  <Plus className="h-4 w-4" />
                  Create Stall for Vendor
                </Button>
              </div>
            </Card>
          )}

          {/* Vendor Accounts & PIN Reset List */}
          <Card className="p-4 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                  Registered Accounts ({vendors.length})
                </h3>
                <p className="text-xs text-[#333333] dark:text-[#F5F5F5]">
                  Vendors reset their own PIN with Phone + 4-letter Name Code, or Admin can bulk reset PINs to the last 4 digits of their phone number.
                </p>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#333333]" />
                <Input
                  value={vendorSearch}
                  onChange={(e) => setVendorSearch(e.target.value)}
                  placeholder="Search brand or phone..."
                  className="pl-9 h-10"
                />
              </div>
            </div>

            {/* Bulk PIN Reset Action Bar */}
            {filteredVendors.some((v) => v.role !== 'admin') && (
              <div className="rounded-xl border border-[#D4AF37] bg-[#0A0A0A] text-[#FFFFFF] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      const eligible = filteredVendors
                        .filter((v) => v.role !== 'admin')
                        .map((v) => v.id);
                      const allSelected =
                        eligible.length > 0 &&
                        eligible.every((id) => selectedVendorIds.includes(id));
                      setSelectedVendorIds(allSelected ? [] : eligible);
                    }}
                    className="h-8 px-3 rounded-lg border border-[#D4AF37] text-[#D4AF37] font-extrabold cursor-pointer hover:bg-[#D4AF37]/10"
                  >
                    {filteredVendors
                      .filter((v) => v.role !== 'admin')
                      .every((v) => selectedVendorIds.includes(v.id)) &&
                    selectedVendorIds.length > 0
                      ? 'Clear Selection'
                      : 'Select All Vendors'}
                  </button>
                  <span className="font-mono text-[#F5F5F5]">
                    {selectedVendorIds.length} selected
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    disabled={vendorBusy || selectedVendorIds.length === 0}
                    onClick={() => handleBulkResetPins(selectedVendorIds)}
                    className="bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 font-extrabold"
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    Reset Selected PINs (Last 4 Digits)
                  </Button>
                  <button
                    type="button"
                    disabled={vendorBusy}
                    onClick={() =>
                      handleBulkResetPins(
                        vendors.filter((v) => v.role !== 'admin').map((v) => v.id)
                      )
                    }
                    className="h-9 px-3 rounded-lg border border-[#FFFFFF]/30 text-[#FFFFFF] hover:border-[#D4AF37] text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    Bulk Reset All Vendors
                  </button>
                </div>
              </div>
            )}

            {filteredVendors.length === 0 ? (
              <p className="text-sm text-[#333333] dark:text-[#F5F5F5] py-4">
                No vendor phone accounts registered yet.
              </p>
            ) : (
              <div className="divide-y divide-[#F5F5F5] dark:divide-[#333333]">
                {filteredVendors.map((v) => {
                  const isResetting = resettingVendorId === v.id;
                  const isSelf = currentVendor?.id === v.id;
                  const isSelected = selectedVendorIds.includes(v.id);
                  const vendorStalls = stalls.filter(
                    (s) => s.ownerId === v.id || s.vendorId === v.id
                  );
                  const activePlan = vendorPlans.find((vp) => vp.ownerId === v.id);
                  const bestVendorPlan = resolveBestVendorPlan({
                    vendor: v,
                    vendorPlan: activePlan,
                    stall: vendorStalls[0] || null,
                    plansCatalog: vendorPlanDefinitions,
                  });
                  const activePlanLabel =
                    activePlan || vendorStalls[0]?.planId || vendorStalls[0]?.plan || isMeaningfulPlanId(v.currentPlan || v.plan)
                      ? bestVendorPlan.plan.name
                      : null;
                  const currentPlanTier = (bestVendorPlan.plan.name || bestVendorPlan.planId || 'free').toLowerCase().trim();
                  const normalizedTier: 'platinum' | 'gold' | 'silver' | 'free' = currentPlanTier.includes('platinum')
                    ? 'platinum'
                    : currentPlanTier.includes('gold')
                    ? 'gold'
                    : currentPlanTier.includes('silver')
                    ? 'silver'
                    : 'free';
                  return (
                    <div key={v.id} className="py-4 space-y-3">
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                        <div className="flex items-start gap-2.5 min-w-0">
                          {v.role !== 'admin' && (
                            <input
                              type="checkbox"
                              aria-label={`Select ${v.brandName} for bulk PIN reset`}
                              checked={isSelected}
                              onChange={() => toggleSelectVendorForReset(v.id)}
                              className="mt-1 h-4 w-4 accent-[#D4AF37] cursor-pointer shrink-0"
                            />
                          )}
                          <div className="space-y-0.5 min-w-0">
                            {(() => {
                              const vDisplay = getStoreDisplayInfo({
                                realName: v.fullName,
                                displayName: v.displayName,
                                brandName: v.brandName,
                                email: v.email,
                              });
                              return (
                                <div className="flex flex-wrap items-center gap-2">
                                  <div>
                                    <p className="text-sm font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                                      {vDisplay.mainName}
                                    </p>
                                    {vDisplay.byline && (
                                      <p className="text-[11px] font-semibold text-[#666666] dark:text-[#A3A3A3]">
                                        {vDisplay.byline}
                                      </p>
                                    )}
                                  </div>
                                  {v.needsNameFix && (
                                    <span className="rounded px-2 py-0.5 text-[10px] font-extrabold bg-[#F59E0B] text-[#0A0A0A]">
                                      NEEDS NAME FIX
                                    </span>
                                  )}
                            <span
                              className={`rounded px-2 py-0.5 text-[10px] font-extrabold ${
                                v.role === 'admin'
                                  ? 'bg-[#D4AF37] text-[#0A0A0A]'
                                  : 'bg-[#F5F5F5] dark:bg-[#333333] text-[#0A0A0A] dark:text-[#FFFFFF]'
                              }`}
                            >
                              {v.role.toUpperCase()}
                            </span>
                            {v.role !== 'admin' && vendorStalls.length === 0 && (() => {
                              const hasTrashedStall = trashedStalls.some(
                                (ts) => ts.ownerId === v.id || ts.vendorId === v.id
                              );
                              return (
                                <span
                                  className={`rounded px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                                    hasTrashedStall
                                      ? 'bg-[#F59E0B] text-[#0A0A0A]'
                                      : 'bg-[#DC2626]/15 text-[#DC2626] dark:text-[#F87171] border border-[#DC2626]/40'
                                  }`}
                                >
                                  {hasTrashedStall ? 'STALL IN TRASH' : 'NO STALL'}
                                </span>
                              );
                            })()}
                            {activePlanLabel && (
                              <span className="rounded px-2 py-0.5 text-[10px] font-extrabold bg-[#0A0A0A] text-[#D4AF37] border border-[#D4AF37]">
                                PLAN: {activePlanLabel.toUpperCase()}
                              </span>
                            )}
                            {v.status === 'suspended' && (
                              <span className="rounded px-2 py-0.5 text-[10px] font-extrabold bg-[#DC2626] text-[#FFFFFF]">
                                ACCOUNT SUSPENDED
                              </span>
                            )}
                          </div>
                                );
                              })()}
                          <p className="text-xs font-mono text-[#333333] dark:text-[#F5F5F5]">
                            {v.phone} · Name Code:{' '}
                            <span className="font-bold text-[#D4AF37]">
                              {v.brandName.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 4)}
                            </span>
                            {typeof v.pinResetCount === 'number' && v.pinResetCount > 0
                              ? ` · PIN reset ${v.pinResetCount}x`
                              : ''}
                          </p>
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <span className="text-[11px] font-bold text-[#666666] dark:text-[#A3A3A3]">
                              Rotation Plan:
                            </span>
                            <select
                              value={normalizedTier}
                              disabled={vendorBusy}
                              onChange={async (e) => {
                                const nextPlan = e.target.value as 'platinum' | 'gold' | 'silver' | 'free';
                                setVendorError(null);
                                setVendorMsg(null);
                                setVendorBusy(true);
                                try {
                                  await adminSetVendorPlan(v.id, nextPlan);
                                  const weightLabel =
                                    nextPlan === 'platinum'
                                      ? '50 (Always Top Position)'
                                      : nextPlan === 'gold'
                                      ? '30 (Middle Position)'
                                      : nextPlan === 'silver'
                                      ? '15 (Sometimes)'
                                      : '5 (Rarely / Bottom)';
                                  setVendorMsg(
                                    `Updated "${v.brandName}" plan to ${nextPlan.toUpperCase()} — Weight ${weightLabel}. Saved to Supabase.`
                                  );
                                } catch (err) {
                                  setVendorError(
                                    err instanceof Error ? err.message : 'Unable to change vendor plan.'
                                  );
                                } finally {
                                  setVendorBusy(false);
                                }
                              }}
                              className="h-7 text-xs font-bold rounded-md bg-[#F5F5F5] dark:bg-[#1A1A1A] border border-[#D4AF37]/50 px-2 text-[#0A0A0A] dark:text-[#FFFFFF] cursor-pointer"
                            >
                              <option value="platinum">Platinum (weight 50 - top position)</option>
                              <option value="gold">Gold (weight 30 - middle position)</option>
                              <option value="silver">Silver (weight 15 - sometimes)</option>
                              <option value="free">Free / Basic (weight 5 - rarely)</option>
                            </select>
                            <span
                              className={`rounded px-2 py-0.5 text-[10px] font-black uppercase tracking-wider ${
                                normalizedTier === 'platinum'
                                  ? 'bg-gradient-to-r from-slate-200 to-indigo-100 text-slate-900 border border-slate-300'
                                  : normalizedTier === 'gold'
                                  ? 'bg-gradient-to-r from-amber-300 to-[#D4AF37] text-slate-950 font-black'
                                  : normalizedTier === 'silver'
                                  ? 'bg-slate-300 text-slate-900 font-extrabold'
                                  : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                              }`}
                            >
                              {normalizedTier.toUpperCase()}
                            </span>
                          </div>
                        </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {isResetting ? (
                            <div className="flex flex-wrap items-center gap-2">
                              <Input
                                type="tel"
                                inputMode="numeric"
                                maxLength={4}
                                value={newPinDraft}
                                onChange={(e) => setNewPinDraft(cleanDigits(e.target.value).slice(0, 4))}
                                placeholder="New 4-digit PIN"
                                className="h-9 w-36 text-sm font-mono tracking-widest"
                              />
                              <Button
                                size="sm"
                                disabled={vendorBusy || !isValidPin(newPinDraft)}
                                onClick={() => handleResetPinSubmit(v.id, v.brandName, v.phone)}
                              >
                                Save New PIN
                              </Button>
                              <button
                                type="button"
                                onClick={() => {
                                  setResettingVendorId(null);
                                  setNewPinDraft('');
                                }}
                                className="text-xs font-semibold text-[#333333] dark:text-[#F5F5F5] cursor-pointer px-2"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <>
                              {editingVendorId === v.id ? (
                                <div className="w-full sm:w-auto flex flex-wrap items-center gap-2 rounded-lg border border-[#D4AF37] bg-[#FFFFFF] dark:bg-[#141414] p-2.5">
                                  <Input
                                    required
                                    value={editVendorFullName}
                                    onChange={(e) => setEditVendorFullName(e.target.value)}
                                    placeholder="Real Name * (e.g. Glory Nwugo)"
                                    className="h-8 w-44 text-xs"
                                  />
                                  <Input
                                    value={editVendorBrandName}
                                    onChange={(e) => setEditVendorBrandName(e.target.value)}
                                    placeholder="Brand Name (Optional)"
                                    className="h-8 w-44 text-xs"
                                  />
                                  <Input
                                    type="tel"
                                    inputMode="tel"
                                    value={editVendorPhone}
                                    onChange={(e) => setEditVendorPhone(normalizePhone(e.target.value))}
                                    placeholder="0813 861 1234"
                                    className="h-8 w-36 text-xs font-mono"
                                  />
                                  <Button
                                    size="sm"
                                    disabled={vendorBusy}
                                    onClick={async () => {
                                      setVendorError(null);
                                      setVendorMsg(null);
                                      if (!editVendorFullName.trim()) {
                                        setVendorError('Real Name is required');
                                        return;
                                      }
                                      setVendorBusy(true);
                                      try {
                                        await adminUpdateVendorDetails({
                                          vendorId: v.id,
                                          fullName: editVendorFullName,
                                          brandName: editVendorBrandName,
                                          phone: editVendorPhone,
                                        });
                                        setVendorMsg(`Updated vendor name to "${editVendorFullName.trim()}" across dropdown, vendor list, and stalls.`);
                                        setEditingVendorId(null);
                                      } catch (err) {
                                        setVendorError(err instanceof Error ? err.message : 'Unable to update vendor.');
                                      } finally {
                                        setVendorBusy(false);
                                      }
                                    }}
                                    className="h-8 text-xs font-bold bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90"
                                  >
                                    Save Name
                                  </Button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingVendorId(null)}
                                    className="text-xs font-semibold text-[#333333] dark:text-[#F5F5F5] cursor-pointer px-1"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  disabled={vendorBusy}
                                  onClick={() => {
                                    setEditingVendorId(v.id);
                                    const safeFull = getSafeVendorDisplayName(v);
                                    const brandRaw = (v.brandName || '').trim();
                                    setEditVendorFullName(safeFull === 'Market Vendor' ? '' : safeFull);
                                    setEditVendorBrandName(
                                      !isInvalidDisplayName(brandRaw, v.email) &&
                                      brandRaw.toLowerCase() !== safeFull.toLowerCase()
                                        ? brandRaw
                                        : ''
                                    );
                                    setEditVendorPhone(v.phone || '');
                                    setVendorError(null);
                                    setVendorMsg(null);
                                  }}
                                  className="inline-flex items-center gap-1 h-9 px-3 rounded-lg border border-[#D4AF37] text-xs font-bold text-[#0A0A0A] dark:text-[#D4AF37] hover:bg-[#D4AF37]/10 cursor-pointer disabled:opacity-50"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                  Edit Vendor
                                </button>
                              )}
                              <Button
                                size="sm"
                                disabled={vendorBusy}
                                onClick={() => {
                                  setResettingVendorId(v.id);
                                  setNewPinDraft('');
                                  setVendorError(null);
                                  setVendorMsg(null);
                                }}
                              >
                                <KeyRound className="h-3.5 w-3.5" />
                                Reset PIN
                              </Button>
                              {!isSelf && (
                                <>
                                  <button
                                    type="button"
                                    disabled={vendorBusy || deleteVendorBusy}
                                    onClick={() =>
                                      handleToggleVendorStatus(v.id, v.status, v.brandName)
                                    }
                                    className={`inline-flex items-center gap-1 h-9 px-3 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-50 ${
                                      v.status === 'active'
                                        ? 'border border-[#DC2626] text-[#DC2626] dark:text-[#F87171] hover:bg-[#DC2626]/10'
                                        : 'bg-[#0A0A0A] text-[#FFFFFF] border border-[#D4AF37]'
                                    }`}
                                  >
                                    {v.status === 'active' ? 'Suspend Account' : 'Reactivate Account'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={vendorBusy || deleteVendorBusy}
                                    onClick={() => {
                                      setDeleteVendorError(null);
                                      setDeleteTargetVendor(v);
                                    }}
                                    className="inline-flex items-center gap-1 h-9 px-3 rounded-lg bg-[#DC2626] hover:bg-[#DC2626]/90 text-[#FFFFFF] text-xs font-extrabold cursor-pointer disabled:opacity-50"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                    Delete Vendor
                                  </button>
                                </>
                              )}
                            </>
                          )}
                        </div>
                      </div>

                      {/* Vendor's Stalls: Suspend Stall / Delete Stall */}
                      {vendorStalls.length > 0 && (
                        <div className="space-y-2 pl-3 border-l-2 border-[#D4AF37]">
                          {vendorStalls.map((vs) => (
                            <div
                              key={vs.id}
                              className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-xl bg-[#F5F5F5] dark:bg-[#333333]/50 px-3 py-2.5"
                            >
                              <div className="min-w-0 flex items-center gap-2.5">
                                <div className="h-9 w-11 rounded overflow-hidden shrink-0 bg-[#0A0A0A]">
                                  <MarketImage
                                    src={vs.image}
                                    alt={vs.stallName}
                                    className="w-full h-full"
                                    fallbackLabel="No Picture"
                                  />
                                </div>
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <p className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] truncate">
                                      {vs.stallName}
                                    </p>
                                    {(() => {
                                      const isInactive = vs.status === 'suspended' || vs.isActive === false;
                                      const isNotApproved = vs.approvalStatus && vs.approvalStatus !== 'approved';
                                      return (
                                        <>
                                          <span
                                            className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold ${
                                              isInactive
                                                ? 'bg-[#DC2626] text-[#FFFFFF]'
                                                : isNotApproved
                                                ? 'bg-[#F59E0B] text-[#0A0A0A]'
                                                : 'bg-[#D4AF37] text-[#0A0A0A]'
                                            }`}
                                          >
                                            {isInactive
                                              ? 'SUSPENDED'
                                              : vs.approvalStatus === 'rejected'
                                              ? 'REJECTED'
                                              : vs.approvalStatus === 'pending'
                                              ? 'PENDING'
                                              : 'ACTIVE'}
                                          </span>
                                        </>
                                      );
                                    })()}
                                  </div>
                                  <p className="text-[11px] text-[#333333] dark:text-[#F5F5F5] truncate">
                                    {vs.marketName} ({vs.state})
                                  </p>
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  disabled={vendorBusy || deleteBusy}
                                  onClick={() => handleToggleStallSuspended(vs)}
                                  className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-lg text-xs font-extrabold cursor-pointer disabled:opacity-50 ${
                                    vs.status === 'suspended' || vs.isActive === false
                                      ? 'bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90'
                                      : 'bg-[#0A0A0A] text-[#FFFFFF] border border-[#D4AF37] hover:bg-[#0A0A0A]/85'
                                  }`}
                                >
                                  {vs.status === 'suspended' || vs.isActive === false ? (
                                    <>
                                      <PlayCircle className="h-3.5 w-3.5" />
                                      Reactivate Stall
                                    </>
                                  ) : (
                                    <>
                                      <PauseCircle className="h-3.5 w-3.5" />
                                      Suspend Stall
                                    </>
                                  )}
                                </button>
                                <button
                                  type="button"
                                  disabled={vendorBusy || deleteBusy}
                                  onClick={() => setDeleteTargetStall(vs)}
                                  className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#DC2626] hover:bg-[#DC2626]/90 text-[#FFFFFF] text-xs font-extrabold cursor-pointer disabled:opacity-50"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  Delete Stall
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          {/* Vendors List — All Stalls (Suspend or Permanently Delete any Stall) */}
          <Card className="p-4 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                  Each Stall in Marketplace ({stalls.length})
                </h3>
                <p className="text-xs text-[#333333] dark:text-[#F5F5F5]">
                  Suspend any stall to hide it temporarily from buyers, or permanently delete a stall and all its products.
                </p>
              </div>
            </div>

            {stalls.length === 0 ? (
              <p className="text-sm text-[#333333] dark:text-[#F5F5F5] py-4">
                No stalls available.
              </p>
            ) : (
              <div className="divide-y divide-[#F5F5F5] dark:divide-[#333333]">
                {stalls
                  .filter((s) => {
                    const q = vendorSearch.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      s.stallName.toLowerCase().includes(q) ||
                      s.vendorName.toLowerCase().includes(q) ||
                      s.phone.includes(q)
                    );
                  })
                  .map((stall) => (
                    <div
                      key={stall.id}
                      className="py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="h-12 w-14 rounded-lg overflow-hidden shrink-0 bg-[#0A0A0A]">
                          <MarketImage
                            src={stall.image}
                            alt={stall.stallName}
                            className="w-full h-full"
                            fallbackLabel="No Picture Yet"
                          />
                        </div>
                        <div className="min-w-0">
                          {(() => {
                            const stDisp = getStoreDisplayInfo({
                              realName: stall.vendorName,
                              brandName: stall.brandName || stall.stallName,
                              stallName: stall.stallName,
                            });
                            return (
                              <>
                                <div className="flex flex-wrap items-center gap-2">
                                  <p className="text-sm font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] truncate">
                                    {stDisp.mainName}
                                  </p>
                                  {(() => {
                                    const isInactive = stall.status === 'suspended' || stall.isActive === false;
                                    const isNotApproved = stall.approvalStatus && stall.approvalStatus !== 'approved';
                                    return (
                                      <span
                                        className={`rounded px-2 py-0.5 text-[10px] font-extrabold ${
                                          isInactive
                                            ? 'bg-[#DC2626] text-[#FFFFFF]'
                                            : isNotApproved
                                            ? 'bg-[#F59E0B] text-[#0A0A0A]'
                                            : 'bg-[#D4AF37] text-[#0A0A0A]'
                                        }`}
                                      >
                                        {isInactive
                                          ? 'SUSPENDED'
                                          : stall.approvalStatus === 'rejected'
                                          ? 'REJECTED'
                                          : stall.approvalStatus === 'pending'
                                          ? 'PENDING'
                                          : 'ACTIVE'}
                                      </span>
                                    );
                                  })()}
                                </div>
                                <p className="text-xs text-[#333333] dark:text-[#F5F5F5] truncate">
                                  {stDisp.byline ? `${stDisp.byline} · ` : ''}
                                  {stall.phone} · {stall.marketName}, {stall.state}
                                </p>
                              </>
                            );
                          })()}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={vendorBusy || deleteBusy}
                          onClick={() => handleToggleStallSuspended(stall)}
                          className={`inline-flex items-center gap-1.5 h-10 px-3.5 rounded-lg text-xs font-extrabold cursor-pointer disabled:opacity-50 ${
                            stall.status === 'suspended' || stall.isActive === false
                              ? 'bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90'
                              : 'bg-[#0A0A0A] text-[#FFFFFF] border border-[#D4AF37] hover:bg-[#0A0A0A]/85'
                          }`}
                        >
                          {stall.status === 'suspended' || stall.isActive === false ? (
                            <>
                              <PlayCircle className="h-4 w-4" />
                              Reactivate Stall
                            </>
                          ) : (
                            <>
                              <PauseCircle className="h-4 w-4" />
                              Suspend Stall
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={vendorBusy || deleteBusy}
                          onClick={() => setDeleteTargetStall(stall)}
                          className="inline-flex items-center gap-1.5 h-10 px-4 rounded-lg bg-[#DC2626] hover:bg-[#DC2626]/90 text-[#FFFFFF] text-xs font-extrabold cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 className="h-4 w-4" />
                          Delete Stall
                        </button>
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {activeTab === 'payments' && (
        <div className="space-y-6">
          {financialSyncError && (
            <div
              role="alert"
              className="rounded-xl border-2 border-[#DC2626] bg-[#DC2626]/10 px-4 py-3 text-sm font-bold text-[#DC2626] dark:text-[#F87171]"
            >
              {financialSyncError}
            </div>
          )}
          {paymentError && (
            <div
              role="alert"
              className="rounded-xl border border-[#DC2626] bg-[#DC2626]/10 px-4 py-3 text-sm font-bold text-[#DC2626] dark:text-[#F87171]"
            >
              {paymentError}
            </div>
          )}
          {paymentMsg && (
            <div className="rounded-xl border border-[#D4AF37] bg-[#D4AF37]/15 px-4 py-3 text-sm font-semibold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-2">
              <Check className="h-4 w-4 text-[#D4AF37]" />
              {paymentMsg}
            </div>
          )}

          {/* Header & Approve All Bar */}
          <Card className="p-4 sm:p-6 border-2 border-[#D4AF37] bg-[#0A0A0A] text-[#FFFFFF] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg sm:text-xl font-extrabold text-[#FFFFFF] flex items-center gap-2">
                  <CreditCard className="h-5 w-5 text-[#D4AF37]" />
                  Vendor Plan Payments ({pendingPayments.length} Pending)
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('price_plans')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37] px-2.5 py-1 text-xs font-extrabold text-[#D4AF37] hover:bg-[#D4AF37]/15 cursor-pointer"
                >
                  <Pencil className="h-3 w-3" />
                  Manage Price Plans ({vendorPlanDefinitions.length})
                </button>
              </div>
              <p className="text-xs text-[#F5F5F5]/85">
                Confirm bank transfer proofs one-by-one or approve all pending payments at once to activate vendor plans immediately.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <Button
                type="button"
                disabled={paymentBusy || pendingPayments.length === 0}
                onClick={handleApproveAllPendingClick}
                className="bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 font-extrabold h-11 px-5"
              >
                <Check className="h-4 w-4" />
                Approve All ({pendingPayments.length})
              </Button>
              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                className="h-11 px-4 rounded-xl border border-[#D4AF37] text-[#D4AF37] hover:bg-[#D4AF37]/10 text-xs font-extrabold cursor-pointer"
              >
                Payment Settings
              </button>
            </div>
          </Card>

          {/* Filter Pills (Non-destructive Archive View) */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { id: 'all', label: `Active View (${activePlanPayments.length})` },
                  { id: 'pending', label: `Pending Approval (${pendingPayments.length})` },
                  {
                    id: 'completed',
                    label: `Completed (${activePlanPayments.filter((p) => p.status === 'approved' || p.status === 'rejected').length})`,
                  },
                  {
                    id: 'approved',
                    label: `Approved (${activePlanPayments.filter((p) => p.status === 'approved').length})`,
                  },
                  {
                    id: 'rejected',
                    label: `Rejected (${activePlanPayments.filter((p) => p.status === 'rejected').length})`,
                  },
                  {
                    id: 'archived',
                    label: `Archived (${archivedPlanPayments.length})`,
                  },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPaymentFilter(opt.id)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer transition-colors ${
                    paymentFilter === opt.id
                      ? 'bg-[#D4AF37] text-[#0A0A0A]'
                      : 'bg-[#F5F5F5] dark:bg-[#333333] text-[#333333] dark:text-[#F5F5F5]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            {paymentFilter !== 'archived' &&
              activePlanPayments.some((p) => p.status === 'approved' || p.status === 'rejected') && (
                <button
                  type="button"
                  disabled={paymentArchiveBusyId !== null}
                  onClick={async () => {
                    const completedIds = activePlanPayments
                      .filter((p) => p.status === 'approved' || p.status === 'rejected')
                      .map((p) => p.id);
                    if (completedIds.length === 0) return;
                    setPaymentArchiveBusyId('bulk');
                    setPaymentError(null);
                    try {
                      await setRecordsArchived('payments', completedIds, true);
                      setPaymentMsg(
                        `Archived ${completedIds.length} completed payment record${completedIds.length === 1 ? '' : 's'} (non-destructive).`
                      );
                    } catch (err) {
                      setPaymentError(err instanceof Error ? err.message : 'Unable to archive payments.');
                    } finally {
                      setPaymentArchiveBusyId(null);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-[#D4AF37]/60 text-xs font-extrabold text-[#0A0A0A] dark:text-[#D4AF37] hover:bg-[#D4AF37]/10 cursor-pointer disabled:opacity-50"
                >
                  <Archive className="h-3.5 w-3.5" />
                  Archive completed (
                  {activePlanPayments.filter((p) => p.status === 'approved' || p.status === 'rejected').length})
                </button>
              )}
          </div>

          {/* Payments List */}
          <Card className="p-4 sm:p-6 space-y-4">
            {filteredPlanPayments.length === 0 ? (
              <p className="text-sm text-[#333333] dark:text-[#F5F5F5] py-6 text-center">
                No vendor plan payments recorded in this filter yet.
              </p>
            ) : (
              <div className="divide-y divide-[#F5F5F5] dark:divide-[#333333]">
                {filteredPlanPayments.map((p) => {
                  const vendorPhone = vendors.find((v) => v.id === p.vendorId)?.phone || '';
                  const rawCreated = p.createdAt as
                    | { toDate?: () => Date }
                    | number
                    | string
                    | undefined;
                  const createdLabel =
                    rawCreated &&
                    typeof rawCreated === 'object' &&
                    typeof rawCreated.toDate === 'function'
                      ? formatReceiptDateTime(rawCreated.toDate().getTime())
                      : typeof rawCreated === 'number'
                        ? formatReceiptDateTime(rawCreated)
                        : typeof rawCreated === 'string'
                          ? formatReceiptDateTime(new Date(rawCreated).getTime())
                          : 'Just now';

                  return (
                    <div
                      key={p.id}
                      className="py-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
                    >
                      <div className="flex items-start gap-3.5 min-w-0">
                        {p.proofImage ? (
                          <button
                            type="button"
                            onClick={() => setPreviewProofPayment(p)}
                            className="h-20 w-24 rounded-lg overflow-hidden shrink-0 bg-[#0A0A0A] border border-[#D4AF37] cursor-pointer hover:opacity-90"
                            title="Click to enlarge proof"
                          >
                            <MarketImage
                              src={p.proofImage}
                              alt={`Proof from ${p.vendorName}`}
                              className="w-full h-full"
                            />
                          </button>
                        ) : (
                          <div className="h-20 w-24 rounded-lg shrink-0 bg-[#F5F5F5] dark:bg-[#333333] border border-[#333333]/20 flex items-center justify-center text-[11px] font-bold text-[#333333] dark:text-[#F5F5F5] text-center px-2">
                            {p.method === 'paystack' ? 'Paystack Instant' : 'No Receipt'}
                          </div>
                        )}

                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm sm:text-base font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                              {p.vendorName}
                            </p>
                            <span className="rounded px-2 py-0.5 text-[10px] font-extrabold uppercase bg-[#0A0A0A] text-[#D4AF37] border border-[#D4AF37]">
                              {p.planName}
                            </span>
                            <span className="font-mono text-xs font-extrabold text-[#D4AF37]">
                              {formatNaira(p.amount)}
                            </span>
                            <span
                              className={`rounded px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                                p.status === 'approved'
                                  ? 'bg-[#16A34A] text-[#FFFFFF]'
                                  : p.status === 'rejected'
                                    ? 'bg-[#DC2626] text-[#FFFFFF]'
                                    : 'bg-[#D4AF37] text-[#0A0A0A]'
                              }`}
                            >
                              {p.status}
                            </span>
                          </div>

                          <p className="text-xs text-[#333333] dark:text-[#F5F5F5]">
                            {vendorPhone ? (
                              <>
                                Phone: <span className="font-mono font-bold">{vendorPhone}</span> ·{' '}
                              </>
                            ) : null}
                            Method:{' '}
                            <span className="font-bold">
                              {p.method === 'paystack' ? 'Paystack' : 'Bank Transfer'}
                            </span>
                            {p.senderName ? ` · Sender: ${p.senderName}` : ''}
                          </p>

                          <p className="text-xs font-mono text-[#333333] dark:text-[#F5F5F5]">
                            {p.reference ? `Ref: ${p.reference} · ` : ''}
                            Submitted: {createdLabel}
                          </p>
                        </div>
                      </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {p.proofImage && (
                        <button
                          type="button"
                          onClick={() => setPreviewProofPayment(p)}
                          className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-[#333333]/30 text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF] hover:border-[#D4AF37] cursor-pointer"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          View Proof
                        </button>
                      )}
                      {p.status === 'pending' && (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            disabled={paymentBusy}
                            onClick={() => handleConfirmPlanPaymentClick(p)}
                            className="bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 font-extrabold"
                          >
                            <Check className="h-3.5 w-3.5" />
                            Confirm
                          </Button>
                          <button
                            type="button"
                            disabled={paymentBusy}
                            onClick={() => handleRejectPlanPaymentClick(p)}
                            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-[#DC2626] hover:bg-[#DC2626]/90 text-[#FFFFFF] text-xs font-extrabold cursor-pointer disabled:opacity-50"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Reject
                          </button>
                        </>
                      )}
                      {(isAdmin || isAppOwner) && (
                        <button
                          type="button"
                          disabled={paymentArchiveBusyId === p.id}
                          onClick={async () => {
                            const archived = isPaymentArchived(p);
                            setPaymentArchiveBusyId(p.id);
                            setPaymentError(null);
                            try {
                              await setRecordsArchived('payments', [p.id], !archived);
                            } catch (err) {
                              setPaymentError(
                                err instanceof Error ? err.message : 'Unable to update archive state.'
                              );
                            } finally {
                              setPaymentArchiveBusyId(null);
                            }
                          }}
                          className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-[#333333]/30 text-xs font-bold text-[#0A0A0A] dark:text-[#F5F5F5] hover:border-[#D4AF37] cursor-pointer disabled:opacity-50"
                        >
                          {isPaymentArchived(p) ? (
                            <>
                              <ArchiveRestore className="h-3.5 w-3.5 text-[#D4AF37]" />
                              Unarchive
                            </>
                          ) : (
                            <>
                              <Archive className="h-3.5 w-3.5" />
                              Archive
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>
      )}

      {activeTab === 'orders_disputes' && (
        <div className="space-y-6">
          {orderDisputeError && (
            <div
              role="alert"
              className="rounded-xl border border-[#DC2626] bg-[#DC2626]/10 px-4 py-3 text-sm font-bold text-[#DC2626] dark:text-[#F87171]"
            >
              {orderDisputeError}
            </div>
          )}
          {financialSyncError && (
            <div
              role="alert"
              className="rounded-xl border-2 border-[#DC2626] bg-[#DC2626]/10 px-4 py-3 text-sm font-bold text-[#DC2626] dark:text-[#F87171]"
            >
              {financialSyncError}
            </div>
          )}
          {orderDisputeMsg && (
            <div className="rounded-xl border border-[#D4AF37] bg-[#D4AF37]/15 px-4 py-3 text-sm font-semibold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-2">
              <Check className="h-4 w-4 text-[#D4AF37]" />
              {orderDisputeMsg}
            </div>
          )}

          <Card className="p-4 sm:p-6 border-2 border-[#D4AF37] bg-[#0A0A0A] text-[#FFFFFF] space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg sm:text-xl font-extrabold flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-[#D4AF37]" />
                SafePay, Direct Pay &amp; Teller Flags ({allActiveOrders.length})
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                {suspectTellerOrders.length > 0 && (
                  <span className="rounded bg-[#DC2626] px-2.5 py-1 text-xs font-extrabold text-[#FFFFFF]">
                    {suspectTellerOrders.length} SUSPECT Teller{suspectTellerOrders.length === 1 ? '' : 's'}
                  </span>
                )}
                <span className="rounded bg-[#D4AF37] px-2.5 py-1 text-xs font-extrabold text-[#0A0A0A]">
                  {disputedOrders.length} Dispute{disputedOrders.length === 1 ? '' : 's'}
                </span>
              </div>
            </div>
            <p className="text-xs text-[#F5F5F5]/85">
              Inspect bank tellers, review SUSPECT flags, confirm SafePay alerts into EGO OLE holding (PAID - HELD BY EGO OLE), and track Direct Pay orders.
            </p>
          </Card>

          <VerifyReceiptBox title="Admin Verify Receipt (Anti-Fake Check)" />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { id: 'all', label: `All Orders (${allActiveOrders.length})` },
                  { id: 'suspect', label: `SUSPECT Flags (${suspectTellerOrders.length})` },
                  {
                    id: 'direct_pay',
                    label: `Direct Pay (${directPayOrders.filter((o) => !isSafePayArchived(o)).length})`,
                  },
                  { id: 'disputed', label: `Disputed (${disputedOrders.length})` },
                  {
                    id: 'held',
                    label: `SafePay Escrow (${
                      activeSafePayOrders.filter(
                        (o) =>
                          o.deliveryStatus !== 'disputed' &&
                          o.escrowStatus !== 'on_hold_dispute' &&
                          o.deliveryStatus !== 'confirmed_by_buyer' &&
                          o.escrowStatus !== 'released' &&
                          o.status !== 'cancelled'
                      ).length
                    })`,
                  },
                  {
                    id: 'released',
                    label: `Released (${
                      allActiveOrders.filter(
                        (o) =>
                          o.deliveryStatus === 'confirmed_by_buyer' ||
                          o.escrowStatus === 'released'
                      ).length
                    })`,
                  },
                  {
                    id: 'completed',
                    label: `Completed (${
                      allActiveOrders.filter(
                        (o) =>
                          o.deliveryStatus === 'confirmed_by_buyer' ||
                          o.escrowStatus === 'released' ||
                          o.status === 'completed' ||
                          o.status === 'cancelled'
                      ).length
                    })`,
                  },
                  {
                    id: 'archived',
                    label: `Archived (${archivedSafePayOrders.length})`,
                  },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setOrderDisputeFilter(opt.id)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer transition-colors ${
                    orderDisputeFilter === opt.id
                      ? 'bg-[#D4AF37] text-[#0A0A0A]'
                      : 'bg-[#F5F5F5] dark:bg-[#333333] text-[#333333] dark:text-[#F5F5F5]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            {orderDisputeFilter !== 'archived' &&
              activeSafePayOrders.some(
                (o) =>
                  o.deliveryStatus === 'confirmed_by_buyer' ||
                  o.escrowStatus === 'released' ||
                  o.status === 'cancelled'
              ) && (
                <button
                  type="button"
                  disabled={orderArchiveBusyId !== null}
                  onClick={async () => {
                    const completedIds = activeSafePayOrders
                      .filter(
                        (o) =>
                          o.deliveryStatus === 'confirmed_by_buyer' ||
                          o.escrowStatus === 'released' ||
                          o.status === 'cancelled'
                      )
                      .map((o) => o.id);
                    if (completedIds.length === 0) return;
                    setOrderArchiveBusyId('bulk');
                    setOrderDisputeError(null);
                    try {
                      await setRecordsArchived('safepay', completedIds, true);
                      setOrderDisputeMsg(
                        `Archived ${completedIds.length} completed/cancelled Safe Pay record${
                          completedIds.length === 1 ? '' : 's'
                        } (non-destructive).`
                      );
                    } catch (err) {
                      setOrderDisputeError(
                        err instanceof Error ? err.message : 'Unable to archive Safe Pay orders.'
                      );
                    } finally {
                      setOrderArchiveBusyId(null);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-[#D4AF37]/60 text-xs font-extrabold text-[#0A0A0A] dark:text-[#D4AF37] hover:bg-[#D4AF37]/10 cursor-pointer disabled:opacity-50"
                >
                  <Archive className="h-3.5 w-3.5" />
                  Archive completed
                </button>
              )}
          </div>

          <Card className="p-4 sm:p-6 space-y-4">
            {filteredSafePayOrders.length === 0 ? (
              <p className="text-sm text-[#333333] dark:text-[#F5F5F5] py-6 text-center">
                No Safe Pay escrow orders in this filter yet.
              </p>
            ) : (
              <div className="space-y-3">
                {filteredSafePayOrders.map((ord) => {
                  const isBusy = orderDisputeBusyId === ord.id;
                  const sizeDisplay = ord.variantLabel || ord.unit;
                  const paymentState = getUnifiedOrderPaymentState(ord);
                  const isDisputed = paymentState.isDisputed;
                  const isReleased = paymentState.isReleased;
                  const isCancelled = paymentState.isCancelled;

                  const disputeSummary = isDisputed
                    ? buildBuyerDisputeMessage({
                        orderId: ord.orderCode,
                        itemName: ord.itemName,
                        sizeLabel: sizeDisplay,
                        totalAmount: ord.totalAmount,
                        stallName: ord.stallName,
                        reason: ord.disputeReason,
                      })
                    : '';

                  return (
                    <div
                      key={ord.id}
                      className={`rounded-xl border p-4 space-y-3 ${
                        isDisputed
                          ? 'border-2 border-[#DC2626] bg-[#DC2626]/5'
                          : !paymentState.isPaid && !isCancelled
                            ? 'border-2 border-[#EAB308]/70 bg-[#FEFCE8]/40 dark:bg-[#422006]/20'
                            : 'border-[#333333]/20 dark:border-[#333333] bg-[#F5F5F5]/50 dark:bg-[#111111]'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-extrabold px-2 py-0.5 rounded bg-[#0A0A0A] text-[#D4AF37]">
                              {ord.orderCode}
                            </span>
                            <span
                              className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded ${
                                ord.paymentType === 'direct'
                                  ? 'bg-[#1D4ED8] text-[#FFFFFF]'
                                  : 'bg-[#14532D] text-[#D4AF37]'
                              }`}
                            >
                              {ord.paymentType === 'direct' ? 'Direct Pay' : 'SafePay'}
                            </span>
                            {ord.tellerSuspect && (
                              <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-[#DC2626] text-[#FFFFFF]">
                                SUSPECT TELLER
                              </span>
                            )}
                            <span
                              className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded"
                              style={{
                                backgroundColor: paymentState.badgeBg,
                                color: paymentState.badgeText,
                              }}
                            >
                              {paymentState.badgeLabel}
                            </span>
                            <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded border border-[#D4AF37]/60 text-[#0A0A0A] dark:text-[#D4AF37]">
                              Code: {ord.verificationCode || '—'}
                            </span>
                          </div>
                          <p className="text-sm font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                            {ord.itemName} ({sizeDisplay}) × {ord.quantity} — {ord.stallName}
                          </p>
                          <p className="text-xs text-[#333333] dark:text-[#F5F5F5]/85">
                            Buyer: {ord.buyerName} ({ord.buyerAccountPhone || ord.buyerPhone || 'No phone'})
                            {ord.buyerAccountPhone &&
                            ord.buyerPhone &&
                            ord.buyerAccountPhone !== ord.buyerPhone
                              ? ` [Checkout Phone: ${ord.buyerPhone}]`
                              : ''}{' '}
                            · Vendor Phone: {ord.vendorPhone || '—'} ·{' '}
                            {ord.snapshotTimestamp
                              ? formatSnapshotTimestamp(ord.snapshotTimestamp)
                              : 'Recent'}
                          </p>
                          {ord.paymentReference && (
                            <p className="text-[11px] font-mono text-[#475569] dark:text-[#94A3B8]">
                              Ref: {ord.paymentReference}
                            </p>
                          )}
                        </div>

                        <div className="text-right shrink-0">
                          <p className="font-mono text-base font-extrabold text-[#D4AF37]">
                            {formatNaira(ord.totalAmount)}
                          </p>
                          <p className="text-[10px] font-bold uppercase text-[#333333] dark:text-[#F5F5F5]/75">
                            {paymentState.isPaid
                              ? ord.paymentType === 'direct'
                                ? 'Confirmed by Vendor'
                                : 'Held by EGO OLE'
                              : 'Awaiting Bank Alert'}
                          </p>
                        </div>
                      </div>

                      {ord.tellerSuspect && (
                        <div
                          role="alert"
                          className="rounded-lg border-2 border-[#DC2626] bg-[#FEF2F2] dark:bg-[#450A0A]/50 p-3 space-y-1.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-black uppercase tracking-wider text-[#991B1B] dark:text-[#FCA5A5]">
                              SUSPECT BANK TELLER FLAGGED — MANUAL ADMIN REVIEW REQUIRED
                            </span>
                            <span className="text-[10px] font-bold text-[#7F1D1D] dark:text-[#FECACA]">
                              Never auto-rejected
                            </span>
                          </div>
                          {Array.isArray(ord.tellerFlagReasons) && ord.tellerFlagReasons.length > 0 && (
                            <ul className="list-disc pl-4 text-xs font-semibold text-[#7F1D1D] dark:text-[#FECACA] space-y-0.5">
                              {ord.tellerFlagReasons.map((reason, rIdx) => (
                                <li key={`${ord.id}-flag-${rIdx}`}>{reason}</li>
                              ))}
                            </ul>
                          )}
                          {ord.tellerOcrData && (
                            <div className="text-[11px] font-mono text-[#7F1D1D] dark:text-[#FECACA] pt-1 border-t border-[#DC2626]/20 flex flex-wrap gap-x-4 gap-y-1">
                              {typeof ord.tellerOcrData.amount === 'number' && (
                                <span>OCR Amt: {formatNaira(ord.tellerOcrData.amount)}</span>
                              )}
                              {ord.tellerOcrData.dateText && (
                                <span>OCR Date: {ord.tellerOcrData.dateText}</span>
                              )}
                              {ord.tellerOcrData.recipientName && (
                                <span>Recipient: {ord.tellerOcrData.recipientName}</span>
                              )}
                              {ord.tellerOcrData.recipientAccount && (
                                <span>Acct: {ord.tellerOcrData.recipientAccount}</span>
                              )}
                              {ord.tellerOcrData.narration && (
                                <span>Narration: {ord.tellerOcrData.narration}</span>
                              )}
                              {ord.tellerOcrData.duplicateOrderCode && (
                                <span>Duplicate of: {ord.tellerOcrData.duplicateOrderCode}</span>
                              )}
                            </div>
                          )}
                        </div>
                      )}

                      {(ord.receiptImageUrl || ord.directPayStatus === 'receipt_uploaded') && (
                        <div className="rounded-lg border border-[#EAB308]/50 bg-[#FEFCE8] dark:bg-[#2A2006]/40 p-2.5 flex flex-wrap items-center gap-3">
                          {ord.receiptImageUrl && (
                            <a
                              href={ord.receiptImageUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="shrink-0"
                            >
                              <img
                                src={ord.receiptImageUrl}
                                alt={`Transfer receipt for ${ord.orderCode}`}
                                className="h-14 w-14 object-cover rounded border border-[#EAB308]"
                              />
                            </a>
                          )}
                          <div className="text-xs space-y-0.5">
                            <p className="font-extrabold text-[#713F12] dark:text-[#FDE047]">
                              {paymentState.isPaid
                                ? 'Buyer transfer receipt attached (Confirmed)'
                                : 'Receipt received, awaiting admin confirmation'}
                            </p>
                            {!paymentState.isPaid && (
                              <p className="text-[11px] text-[#854D0E] dark:text-[#FEF08A]">
                                {ord.paymentType === 'direct'
                                  ? 'Direct Pay order — vendor confirms bank alert directly.'
                                  : 'Verify bank alert in EGO OLE account before confirming payment.'}
                              </p>
                            )}
                          </div>
                        </div>
                      )}

                      {isDisputed && (
                        <div className="rounded-lg bg-[#DC2626]/10 border border-[#DC2626]/40 p-3 text-xs font-bold text-[#DC2626] dark:text-[#FCA5A5]">
                          {disputeSummary}
                        </div>
                      )}

                      {!isCancelled && (
                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => setReceiptOrderId(ord.id)}
                            className="bg-[#0A0A0A] hover:bg-[#1F1F1F] text-[#D4AF37] border border-[#D4AF37] font-extrabold text-xs"
                          >
                            <FileCheck2 className="h-3.5 w-3.5" />
                            View Receipt / QR
                          </Button>

                          {ord.paymentType === 'safe_pay' && !paymentState.isPaid && (
                            <Button
                              type="button"
                              size="sm"
                              disabled={isBusy}
                              onClick={async () => {
                                setOrderDisputeError(null);
                                setOrderDisputeMsg(null);
                                setOrderDisputeBusyId(ord.id);
                                try {
                                  await adminConfirmSafePayPayment(ord.id);
                                  setOrderDisputeMsg(
                                    `Order ${ord.orderCode} confirmed! Status is now PAID - HELD BY EGO OLE.`
                                  );
                                } catch (err) {
                                  setOrderDisputeError(
                                    err instanceof Error
                                      ? err.message
                                      : 'Unable to confirm payment received.'
                                  );
                                } finally {
                                  setOrderDisputeBusyId(null);
                                }
                              }}
                              className="bg-[#16A34A] hover:bg-[#15803D] text-[#FFFFFF] font-extrabold text-xs"
                            >
                              <Check className="h-3.5 w-3.5" />
                              Confirm Payment Received (PAID - HELD BY EGO OLE)
                            </Button>
                          )}

                          {paymentState.isPaid && !isReleased && (
                            <Button
                              type="button"
                              size="sm"
                              disabled={isBusy}
                              onClick={async () => {
                                setOrderDisputeError(null);
                                setOrderDisputeMsg(null);
                                setOrderDisputeBusyId(ord.id);
                                try {
                                  await adminResolveOrderDispute(ord.id, 'release_to_vendor');
                                  setOrderDisputeMsg(
                                    `Order ${ord.orderCode} resolved: payment released to ${ord.stallName}.`
                                  );
                                } catch (err) {
                                  setOrderDisputeError(
                                    err instanceof Error
                                      ? err.message
                                      : 'Unable to release payment.'
                                  );
                                } finally {
                                  setOrderDisputeBusyId(null);
                                }
                              }}
                              className="bg-[#16A34A] hover:bg-[#16A34A]/90 text-[#FFFFFF] font-extrabold text-xs"
                            >
                              <Check className="h-3.5 w-3.5" />
                              Release Payment to Vendor
                            </Button>
                          )}

                          {!isDisputed && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={isBusy}
                              onClick={async () => {
                                setOrderDisputeError(null);
                                setOrderDisputeMsg(null);
                                setOrderDisputeBusyId(ord.id);
                                try {
                                  await adminResolveOrderDispute(ord.id, 'keep_on_hold');
                                  setOrderDisputeMsg(
                                    `Order ${ord.orderCode} placed ON HOLD for review.`
                                  );
                                } catch (err) {
                                  setOrderDisputeError(
                                    err instanceof Error
                                      ? err.message
                                      : 'Unable to place order on hold.'
                                  );
                                } finally {
                                  setOrderDisputeBusyId(null);
                                }
                              }}
                              className="border-[#D4AF37] text-[#D4AF37] hover:bg-[#D4AF37]/10 font-extrabold text-xs"
                            >
                              Keep On Hold
                            </Button>
                          )}

                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={isBusy}
                            onClick={async () => {
                              setOrderDisputeError(null);
                              setOrderDisputeMsg(null);
                              setOrderDisputeBusyId(ord.id);
                              try {
                                await adminResolveOrderDispute(ord.id, 'refund_cancelled');
                                setOrderDisputeMsg(
                                  `Order ${ord.orderCode} marked Cancelled / Refunded to buyer.`
                                );
                              } catch (err) {
                                setOrderDisputeError(
                                  err instanceof Error
                                    ? err.message
                                    : 'Unable to cancel/refund order.'
                                );
                              } finally {
                                setOrderDisputeBusyId(null);
                              }
                            }}
                            className="border-[#DC2626] text-[#DC2626] dark:text-[#FCA5A5] hover:bg-[#DC2626]/10 font-extrabold text-xs"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Cancel / Refund Buyer
                          </Button>
                        </div>
                      )}
                      {(isAdmin || isAppOwner) && (
                        <div className="flex justify-end pt-1">
                          <button
                            type="button"
                            disabled={orderArchiveBusyId === ord.id}
                            onClick={async () => {
                              const archived = isSafePayArchived(ord);
                              setOrderArchiveBusyId(ord.id);
                              setOrderDisputeError(null);
                              try {
                                await setRecordsArchived('safepay', [ord.id], !archived);
                              } catch (err) {
                                setOrderDisputeError(
                                  err instanceof Error ? err.message : 'Unable to update archive state.'
                                );
                              } finally {
                                setOrderArchiveBusyId(null);
                              }
                            }}
                            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-[#333333]/30 text-xs font-bold text-[#0A0A0A] dark:text-[#F5F5F5] hover:border-[#D4AF37] cursor-pointer disabled:opacity-50"
                          >
                            {isSafePayArchived(ord) ? (
                              <>
                                <ArchiveRestore className="h-3.5 w-3.5 text-[#D4AF37]" />
                                Unarchive Record
                              </>
                            ) : (
                              <>
                                <Archive className="h-3.5 w-3.5" />
                                Archive Record
                              </>
                            )}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>
      )}

      {activeTab === 'adverts' && (
        <div className="space-y-6">
          {/* Sub-navigation: Pending Adverts | Manage Adverts | Advert Settings */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#0A0A0A] text-[#FFFFFF] p-2.5 border border-[#D4AF37]/50">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setAdvertSubTab('pending')}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-extrabold cursor-pointer transition-colors ${
                  advertSubTab === 'pending'
                    ? 'bg-[#D4AF37] text-[#0A0A0A]'
                    : 'text-[#FFFFFF] hover:bg-[#FFFFFF]/10'
                }`}
              >
                <Bell className="h-4 w-4" />
                PENDING ADVERTS
                {pendingAdvertList.length > 0 ? (
                  <span className="rounded-full bg-[#DC2626] text-[#FFFFFF] px-2 py-0.5 text-[10px] font-black leading-none">
                    {pendingAdvertList.length}
                  </span>
                ) : (
                  <span className="rounded px-1.5 py-0.5 text-[10px] font-mono bg-[#FFFFFF]/10 text-[#FFFFFF]/80">
                    0
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setAdvertSubTab('manage')}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-extrabold cursor-pointer transition-colors ${
                  advertSubTab === 'manage'
                    ? 'bg-[#D4AF37] text-[#0A0A0A]'
                    : 'text-[#FFFFFF] hover:bg-[#FFFFFF]/10'
                }`}
              >
                <Megaphone className="h-4 w-4" />
                Manage Adverts
              </button>
              <button
                type="button"
                onClick={() => setAdvertSubTab('settings')}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-extrabold cursor-pointer transition-colors ${
                  advertSubTab === 'settings'
                    ? 'bg-[#D4AF37] text-[#0A0A0A]'
                    : 'text-[#FFFFFF] hover:bg-[#FFFFFF]/10'
                }`}
              >
                <Settings className="h-4 w-4" />
                Advert Settings
                <span
                  className={`rounded px-1.5 py-0.5 text-[10px] font-mono ${
                    advertSubTab === 'settings'
                      ? 'bg-[#0A0A0A] text-[#D4AF37]'
                      : 'bg-[#D4AF37]/20 text-[#D4AF37]'
                  }`}
                >
                  {formatNaira(DEFAULT_ADVERT_MONTHLY_PRICE)}/mo
                </span>
              </button>
            </div>
            <span className="text-xs font-bold text-[#D4AF37] px-2">
              Standard Rate: ₦5,000 / month · 5 Plans
            </span>
          </div>

          {advertError && (
            <div
              role="alert"
              className="rounded-xl border border-[#DC2626] bg-[#DC2626]/10 px-4 py-3 text-sm font-bold text-[#DC2626] dark:text-[#F87171]"
            >
              {advertError}
            </div>
          )}
          {advertMsg && (
            <div className="rounded-xl border border-[#D4AF37] bg-[#D4AF37]/15 px-4 py-3 text-sm font-semibold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-2">
              <Check className="h-4 w-4 text-[#D4AF37]" />
              {advertMsg}
            </div>
          )}

          {advertSubTab === 'pending' ? (
            <Card className="p-4 sm:p-6 space-y-5 border-2 border-[#DC2626]/70">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#F5F5F5] dark:border-[#333333]">
                <div>
                  <h2 className="text-lg font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-2">
                    <Megaphone className="h-5 w-5 text-[#DC2626]" />
                    PENDING ADVERTS ({pendingAdvertList.length})
                  </h2>
                  <p className="text-xs text-[#333333] dark:text-[#F5F5F5] mt-0.5">
                    Shared inbox for Owner and all Phone Admins. Shows all submitted advert applications (today, yesterday &amp; older). Approve turns the advert LIVE on homepage immediately.
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setAdvertSubTab('manage')}
                >
                  Manage Live / All Adverts →
                </Button>
              </div>

              {pendingAdvertList.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#333333]/30 p-8 text-center space-y-2">
                  <p className="text-sm font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                    No pending advert applications right now.
                  </p>
                  <p className="text-xs text-[#6B7280] dark:text-[#AAAAAA]">
                    New submissions from customers on the EGO OLE Advertise page appear here automatically in real time for all Admins.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {pendingAdvertList.map((ad) => {
                    const matchedPlan = EGO_OLE_ADVERT_PLANS.find(
                      (p) => p.months === (ad.planMonths || 1)
                    );
                    const planMonths = matchedPlan?.months ?? Math.max(1, ad.planMonths || 1);
                    const planLabel =
                      ad.sponsorDuration ||
                      matchedPlan?.durationLabel ||
                      `${planMonths} ${planMonths === 1 ? 'Month' : 'Months'}`;
                    const planPrice =
                      ad.amountPaid && ad.amountPaid > 0
                        ? ad.amountPaid
                        : matchedPlan?.price ?? DEFAULT_ADVERT_MONTHLY_PRICE * planMonths;
                    const submittedLabel = ad.submittedAtMs
                      ? formatSnapshotTimestamp(ad.submittedAtMs)
                      : ad.startDate;
                    const waDigits = (ad.contactPhone || '').replace(/\D/g, '');
                    const waHref = waDigits
                      ? `https://wa.me/${waDigits.startsWith('234') ? waDigits : `234${waDigits.replace(/^0+/, '').slice(-10)}`}`
                      : formatAdvertHref(ad.linkOrWhatsapp);

                    return (
                      <div
                        key={ad.id}
                        className="rounded-xl border-2 border-[#D4AF37] bg-[#F9FAFB] dark:bg-[#111111] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                      >
                        <div className="flex flex-col sm:flex-row items-start gap-4 min-w-0">
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => setPreviewAdvert(ad)}
                              className="h-24 w-32 rounded-lg overflow-hidden bg-[#0A0A0A] border border-[#D4AF37] cursor-pointer relative group"
                              title="Click to inspect Banner Flier"
                            >
                              <MarketImage
                                src={ad.imageUrl}
                                alt={ad.businessName || ad.advertiserName}
                                className="w-full h-full object-contain"
                                fallbackLabel="No Flier"
                              />
                              <span className="absolute inset-x-0 bottom-0 bg-[#0A0A0A]/85 text-[#D4AF37] text-[9px] font-extrabold text-center py-0.5 uppercase">
                                Banner
                              </span>
                            </button>

                            <button
                              type="button"
                              onClick={() => setPreviewAdvert(ad)}
                              className="h-24 w-20 rounded-lg overflow-hidden bg-[#0A0A0A] border-2 border-[#16A34A] cursor-pointer relative group flex items-center justify-center"
                              title="Click to inspect Payment Proof"
                            >
                              {ad.proofOfPaymentUrl ? (
                                <img
                                  src={ad.proofOfPaymentUrl}
                                  alt={`Payment proof for ${ad.businessName || ad.advertiserName}`}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <span className="text-[10px] font-bold text-[#9CA3AF] px-1 text-center">
                                  No Receipt
                                </span>
                              )}
                              <span className="absolute inset-x-0 bottom-0 bg-[#16A34A] text-[#FFFFFF] text-[9px] font-extrabold text-center py-0.5 uppercase">
                                Proof
                              </span>
                            </button>
                          </div>

                          <div className="min-w-0 space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="rounded-md bg-[#DC2626] text-[#FFFFFF] px-2 py-0.5 text-[10px] font-black uppercase">
                                PENDING
                              </span>
                              <p className="text-base font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                                {ad.businessName || ad.advertiserName}
                              </p>
                              <span className="rounded-md bg-[#D4AF37] text-[#0A0A0A] px-2 py-0.5 text-[11px] font-extrabold font-mono">
                                {planLabel} · {formatNaira(planPrice)}
                              </span>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-xs text-[#333333] dark:text-[#E5E7EB]">
                              <p>
                                <span className="font-bold">Full Name:</span>{' '}
                                {ad.applicantName || ad.advertiserName}
                              </p>
                              <p>
                                <span className="font-bold">Location:</span>{' '}
                                {ad.sponsorLocation || 'Awka, Anambra State'}
                              </p>
                              <p className="flex items-center gap-1.5">
                                <span className="font-bold">WhatsApp:</span>{' '}
                                {ad.contactPhone || 'Not provided'}
                                {waHref && (
                                  <a
                                    href={waHref}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-[#16A34A] font-extrabold underline"
                                  >
                                    Chat
                                  </a>
                                )}
                              </p>
                              <p className="font-mono">
                                <span className="font-bold font-sans">Date:</span> {submittedLabel}
                              </p>
                              <p className="font-mono sm:col-span-2">
                                <span className="font-bold font-sans">Schedule:</span> {ad.startDate} →{' '}
                                {ad.endDate} ({diffYmdDays(ad.startDate, ad.endDate)} days)
                              </p>
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => setPreviewAdvert(ad)}
                            className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-lg bg-[#0A0A0A] text-[#D4AF37] border border-[#D4AF37] text-xs font-extrabold cursor-pointer"
                          >
                            <Eye className="h-4 w-4" />
                            Review Flier &amp; Proof
                          </button>
                          <Button
                            type="button"
                            disabled={advertBusy}
                            onClick={() => handleConfirmAdvertPayment(ad)}
                            className="h-10 px-4 bg-[#16A34A] hover:bg-[#15803D] text-[#FFFFFF] font-extrabold"
                          >
                            <Check className="h-4 w-4" />
                            Approve
                          </Button>
                          <button
                            type="button"
                            disabled={advertBusy}
                            onClick={() => openRejectAdvertModal(ad)}
                            className="inline-flex items-center gap-1.5 h-10 px-4 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-[#FFFFFF] text-xs font-extrabold cursor-pointer disabled:opacity-50"
                          >
                            <XCircle className="h-4 w-4" />
                            Reject
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {rejectedAdvertList.length > 0 && (
                <div className="pt-4 border-t border-[#E5E7EB] dark:border-[#333333] space-y-2">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-[#6B7280] dark:text-[#AAAAAA]">
                    Rejected Applications ({rejectedAdvertList.length})
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {rejectedAdvertList.map((ad) => (
                      <div
                        key={ad.id}
                        className="rounded-lg border border-[#DC2626]/30 bg-[#DC2626]/5 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="truncate">
                            <span className="font-extrabold">{ad.businessName || ad.advertiserName}</span>
                            <span className="text-[#6B7280] dark:text-[#AAAAAA] ml-2">
                              {ad.sponsorDuration || `${ad.planMonths || 1} Mo`} · {ad.startDate}
                            </span>
                          </p>
                          {ad.rejectionReason && (
                            <p className="text-[11px] font-semibold text-[#DC2626] dark:text-[#FCA5A5] truncate mt-0.5">
                              Reason: {ad.rejectionReason}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => setPreviewAdvert(ad)}
                          className="text-xs font-bold text-[#D4AF37] hover:underline shrink-0 cursor-pointer"
                        >
                          View
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </Card>
          ) : advertSubTab === 'settings' ? (
            <Card className="p-4 sm:p-6 space-y-5 border-2 border-[#D4AF37]">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#F5F5F5] dark:border-[#333333]">
                <div>
                  <h2 className="text-lg font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-2">
                    <Settings className="h-5 w-5 text-[#D4AF37]" />
                    Advert Settings
                  </h2>
                  <p className="text-xs text-[#333333] dark:text-[#F5F5F5] mt-0.5">
                    Edit the monthly advert price anytime. New adverts and renewals use the new price automatically, while old adverts keep the old price they paid.
                  </p>
                </div>
                <span className="rounded-lg bg-[#0A0A0A] text-[#D4AF37] border border-[#D4AF37] px-3 py-1.5 text-xs font-extrabold self-start sm:self-auto">
                  Current: {formatNaira(advertMonthlyPrice)} / month
                </span>
              </div>

              <div className="rounded-xl bg-[#0A0A0A] text-[#FFFFFF] p-4 border border-[#D4AF37]/60 space-y-1.5">
                <p className="text-xs uppercase tracking-wider font-bold text-[#D4AF37]">
                  Live Payment Instruction Preview
                </p>
                <p className="text-sm sm:text-base font-extrabold text-[#FFFFFF]">
                  Pay {formatNaira(advertMonthlyPrice)} - Bank: {paymentSettings.bankName}, Account: {paymentSettings.accountNumber}, Name: {paymentSettings.accountName}
                </p>
              </div>

              <form onSubmit={handleSaveAdvertSettings} className="space-y-4 max-w-md">
                <div className="space-y-1.5">
                  <label
                    htmlFor="advert-price-naira"
                    className="text-sm font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] block"
                  >
                    Advert Price (Naira)
                  </label>
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center justify-center h-11 px-3.5 rounded-lg bg-[#0A0A0A] text-[#D4AF37] font-extrabold text-sm border border-[#333333]/30">
                      ₦
                    </span>
                    <Input
                      id="advert-price-naira"
                      type="number"
                      min={100}
                      max={100000000}
                      step={100}
                      required
                      value={advertPriceDraft}
                      onChange={(e) => setAdvertPriceDraft(e.target.value)}
                      placeholder="5000"
                      className="h-11 text-base font-bold"
                    />
                  </div>
                  <p className="text-xs text-[#333333] dark:text-[#F5F5F5]">
                    Default is ₦5,000. Preview:{' '}
                    <span className="font-extrabold text-[#0A0A0A] dark:text-[#D4AF37]">
                      {formatNaira(Math.max(0, Number(advertPriceDraft) || 0))} / month
                    </span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <Button type="submit" disabled={advertSettingsBusy} className="h-11 px-6 font-extrabold">
                    <Check className="h-4 w-4" />
                    {advertSettingsBusy ? 'Saving Price...' : 'Save Advert Price'}
                  </Button>
                  <button
                    type="button"
                    onClick={() => setAdvertSubTab('manage')}
                    className="inline-flex items-center h-11 px-4 rounded-lg border border-[#333333]/30 text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF] hover:border-[#D4AF37] cursor-pointer"
                  >
                    Back to Manage Adverts
                  </button>
                </div>
              </form>
            </Card>
          ) : (
            <>
              {/* Payment Instruction Box shown right after adding a new advert */}
              {paymentPromptAdvert && (
                <Card className="p-4 sm:p-6 border-2 border-[#D4AF37] bg-[#0A0A0A] text-[#FFFFFF] space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Banknote className="h-5 w-5 text-[#D4AF37] shrink-0" />
                      <h3 className="text-base sm:text-lg font-extrabold text-[#FFFFFF]">
                        Advert Saved as Pending — Payment Instruction
                      </h3>
                    </div>
                    <span className="rounded-md bg-[#D4AF37] text-[#0A0A0A] px-2.5 py-0.5 text-[11px] font-extrabold uppercase self-start sm:self-auto">
                      Pending Payment
                    </span>
                  </div>

                  <p className="text-sm text-[#F5F5F5]">
                    Send these bank transfer details to <span className="font-bold text-[#FFFFFF]">{paymentPromptAdvert.advertiserName}</span>. Once you receive the transfer, click <span className="font-bold text-[#D4AF37]">Confirm Payment &amp; Turn Active</span> below.
                  </p>

                  <div className="rounded-xl border border-[#D4AF37]/60 bg-[#FFFFFF]/5 p-4 text-sm sm:text-base font-extrabold text-[#D4AF37]">
                    Pay {formatNaira(paymentPromptAdvert.amount)} - Bank: {paymentSettings.bankName}, Account: {paymentSettings.accountNumber}, Name: {paymentSettings.accountName}
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <Button
                      type="button"
                      size="sm"
                      disabled={advertBusy}
                      onClick={() => handleConfirmAdvertPayment(paymentPromptAdvert)}
                    >
                      <Check className="h-4 w-4" />
                      Confirm Payment &amp; Turn Active
                    </Button>
                    <button
                      type="button"
                      onClick={() => handleCopyBankDetails(paymentPromptAdvert.amount)}
                      className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-[#D4AF37] text-[#D4AF37] hover:bg-[#D4AF37] hover:text-[#0A0A0A] text-xs font-extrabold cursor-pointer transition-colors"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      {copiedBank ? 'Copied!' : 'Copy Bank Details'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentPromptAdvert(null)}
                      className="inline-flex items-center h-9 px-3 rounded-lg text-xs font-semibold text-[#FFFFFF]/75 hover:text-[#FFFFFF] cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                </Card>
              )}

              {/* Add / Edit Advert Form */}
              <Card className="p-4 sm:p-6 space-y-5 border-2 border-[#0A0A0A]/15 dark:border-[#333333]">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#F5F5F5] dark:border-[#333333]">
                  <div>
                    <h2 className="text-lg font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-2">
                      <Megaphone className="h-5 w-5 text-[#D4AF37]" />
                      {editingAdvertId ? 'Edit Advert' : 'Add New Advert'}
                    </h2>
                    <p className="text-xs text-[#333333] dark:text-[#F5F5F5] mt-0.5">
                      Approved adverts fade in and out smoothly on Home as a Sponsored digital display and stop automatically after End Date.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setAdvertSubTab('settings')}
                      className="rounded-lg bg-[#0A0A0A] text-[#D4AF37] border border-[#D4AF37] px-3 py-1.5 text-xs font-extrabold cursor-pointer hover:bg-[#D4AF37] hover:text-[#0A0A0A] transition-colors"
                    >
                      Price: {formatNaira(advertMonthlyPrice)} / month · Edit
                    </button>
                    {editingAdvertId && (
                      <Button type="button" size="sm" variant="outline" onClick={resetAdvertForm}>
                        Cancel Edit
                      </Button>
                    )}
                  </div>
                </div>

                {/* Pricing & Bank Payment Summary Banner */}
                <div className="rounded-xl border border-[#D4AF37] bg-[#D4AF37]/10 p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <p className="text-sm font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                      Advert Rate: {formatNaira(advertMonthlyPrice)} / month · Default Duration: 1 Month (30 days)
                    </p>
                    <p className="text-xs text-[#333333] dark:text-[#F5F5F5]">
                      Pay {formatNaira(advertDurationMonths * advertMonthlyPrice)} - Bank: {paymentSettings.bankName}, Account: {paymentSettings.accountNumber}, Name: {paymentSettings.accountName}
                    </p>
                  </div>
                  <span className="rounded-md bg-[#0A0A0A] text-[#FFFFFF] px-2.5 py-1 text-[11px] font-bold shrink-0 self-start sm:self-auto">
                    Starts as Pending until payment is confirmed
                  </span>
                </div>

                <form onSubmit={handleSaveAdvertSubmit} className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF] block">
                        Business Name *
                      </label>
                      <Input
                        required
                        value={advertBusinessName}
                        onChange={(e) => setAdvertBusinessName(e.target.value)}
                        placeholder="e.g. Chidi Rice Mill Awka"
                        maxLength={100}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF] block">
                        Sponsor Name *
                      </label>
                      <Input
                        required
                        value={advertName}
                        onChange={(e) => setAdvertName(e.target.value)}
                        placeholder="e.g. Chief Chidi Okafor"
                        maxLength={100}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF] block">
                        Location *
                      </label>
                      <Input
                        required
                        value={advertLocation}
                        onChange={(e) => setAdvertLocation(e.target.value)}
                        placeholder="e.g. Awka, Anambra State"
                        maxLength={100}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF] block">
                        WhatsApp / Phone *
                      </label>
                      <Input
                        type="tel"
                        inputMode="tel"
                        value={advertPhone}
                        onChange={(e) => setAdvertPhone(normalizePhone(e.target.value))}
                        placeholder="e.g. 0813 861 1234 or +234 813 861 1234"
                        className="font-mono"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF] block">
                        Advert Type
                      </label>
                      <select
                        aria-label="Advert Type"
                        value={advertPosition}
                        onChange={(e) => setAdvertPosition(e.target.value as AdvertPosition)}
                        className="w-full h-11 rounded-lg border border-[#333333]/30 bg-[#FFFFFF] dark:bg-[#0A0A0A] px-3 text-sm text-[#0A0A0A] dark:text-[#FFFFFF]"
                      >
                        <option value="hero_background">Hero Carousel Banner (Home Page)</option>
                        <option value="featured_carousel">Featured Partner Carousel</option>
                        <option value="sponsored_grid">Sponsored Display Grid + Carousel</option>
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF] block">
                        Duration (Standard Rate: {formatNaira(DEFAULT_ADVERT_MONTHLY_PRICE)} / month)
                      </label>
                      <select
                        aria-label="Advert Duration"
                        value={advertDurationMonths}
                        onChange={(e) => handleAdvertDurationChange(Number(e.target.value))}
                        className="w-full h-11 rounded-lg border border-[#333333]/30 bg-[#FFFFFF] dark:bg-[#0A0A0A] px-3 text-sm text-[#0A0A0A] dark:text-[#FFFFFF]"
                      >
                        {EGO_OLE_ADVERT_PLANS.map((plan) => (
                          <option key={plan.months} value={plan.months}>
                            {plan.title} ({plan.days} days) — {formatNaira(plan.price)}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF] block">
                        Price (₦) *
                      </label>
                      <Input
                        required
                        type="number"
                        min={0}
                        max={100000000}
                        step={100}
                        value={advertPriceInput}
                        onChange={(e) => setAdvertPriceInput(e.target.value)}
                        placeholder={String(advertDurationMonths * advertMonthlyPrice)}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF] block">
                        Advert Status
                      </label>
                      <select
                        aria-label="Advert Visibility"
                        value={advertStatus}
                        onChange={(e) => setAdvertStatus(e.target.value as AdvertStatus)}
                        className="w-full h-11 rounded-lg border border-[#333333]/30 bg-[#FFFFFF] dark:bg-[#0A0A0A] px-3 text-sm text-[#0A0A0A] dark:text-[#FFFFFF]"
                      >
                        <option value="approved">Approved (Live immediately in carousel)</option>
                        <option value="pending">Pending (Waiting for payment confirmation)</option>
                        <option value="paused">Paused (OFF)</option>
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF] block">
                        Start Date *
                      </label>
                      <Input
                        required
                        type="date"
                        value={advertStartDate}
                        onChange={(e) => handleAdvertStartDateChange(e.target.value)}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF] block">
                        End Date * (Auto-set: Start Date + {advertDurationMonths * 30} days)
                      </label>
                      <Input
                        required
                        type="date"
                        value={advertEndDate}
                        onChange={(e) => setAdvertEndDate(e.target.value)}
                      />
                    </div>

                    <div className="space-y-1.5 md:col-span-2">
                      <label className="text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF] block">
                        Website / Action Link (Optional — defaults to WhatsApp if left blank)
                      </label>
                      <Input
                        value={advertLink}
                        onChange={(e) => setAdvertLink(e.target.value)}
                        placeholder="https://example.com or 08031234567"
                        maxLength={300}
                      />
                    </div>

                    <div className="space-y-1.5 md:col-span-2">
                      <label className="text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF] block">
                        Description (Optional)
                      </label>
                      <textarea
                        rows={2}
                        value={advertDescription}
                        onChange={(e) => setAdvertDescription(e.target.value)}
                        placeholder="Short description of products, promo offer, or market location..."
                        maxLength={500}
                        className="w-full rounded-lg border border-[#333333]/30 bg-[#FFFFFF] dark:bg-[#0A0A0A] px-3 py-2 text-sm text-[#0A0A0A] dark:text-[#FFFFFF] focus:outline-none focus:border-[#D4AF37]"
                      />
                    </div>
                  </div>

                  {/* Advert Banner Picture Upload + URL + Preview */}
                  <div className="space-y-2.5">
                    <label className="text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF] block">
                      Advert Image * (Upload JPG, PNG, HEIC or paste image URL)
                    </label>
                    <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
                      <label className="inline-flex items-center justify-center gap-2 h-11 px-4 rounded-xl bg-[#0A0A0A] text-[#D4AF37] border border-[#D4AF37] text-xs sm:text-sm font-extrabold cursor-pointer hover:bg-[#0A0A0A]/90 shrink-0">
                        <Upload className="h-4 w-4" />
                        {advertImageUrl ? 'Change Advert Picture' : 'Choose Advert Picture'}
                        <input
                          type="file"
                          accept="image/*,.heic,.heif"
                          onChange={handleAdvertImageSelect}
                          className="sr-only"
                        />
                      </label>
                      <Input
                        value={advertImageUrl.startsWith('data:') ? '' : advertImageUrl}
                        onChange={(e) => setAdvertImageUrl(e.target.value)}
                        placeholder="Or paste image URL (https://...)"
                        className="flex-1"
                      />
                    </div>
                    {advertUploadStatus && (
                      <span className="text-xs font-semibold text-[#D4AF37] block">
                        {advertUploadStatus}
                      </span>
                    )}

                    {advertImageUrl && (
                      <div className="w-full max-w-md overflow-hidden rounded-[20px] border border-[#D4AF37] bg-[#0A0A0A] shadow flex flex-col">
                        <div className="w-full bg-[#0A0A0A] border-b border-[#333333] px-3.5 py-2 flex items-center justify-between gap-2 text-[11px] font-bold text-[#FFFFFF]">
                          <div className="flex items-center gap-1.5 min-w-0 truncate">
                            <span className="uppercase tracking-wider font-extrabold text-[#D4AF37] shrink-0">
                              SPONSORED
                            </span>
                            <span className="text-[#FFFFFF]/70 shrink-0">•</span>
                            <span className="truncate text-[#FFFFFF]">
                              {advertBusinessName || advertName || 'Advertiser Preview'}
                            </span>
                            <span className="text-[#FFFFFF]/70 shrink-0">•</span>
                            <span className="truncate text-[#FFFFFF]/90 font-medium">
                              {advertLocation || 'Awka, Anambra State'}
                            </span>
                          </div>
                          <span className="shrink-0 text-[10px] font-mono text-[#FFFFFF]/75">
                            {advertDurationMonths} Mo
                          </span>
                        </div>
                        <div className="w-full bg-[#0A0A0A]" style={{ aspectRatio: '4 / 3' }}>
                          <img
                            src={advertImageUrl}
                            alt={advertBusinessName || advertName || 'Advert banner preview'}
                            className="w-full h-full object-contain"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="pt-1 flex flex-wrap gap-3">
                    <Button type="submit" disabled={advertBusy} className="h-11 px-6 font-extrabold">
                      <Megaphone className="h-4 w-4" />
                      {advertBusy
                        ? 'Saving...'
                        : editingAdvertId
                          ? 'Save Advert Changes'
                          : `Save / Add Advert (${formatNaira(Number(advertPriceInput) || advertDurationMonths * advertMonthlyPrice)})`}
                    </Button>
                    {editingAdvertId && (
                      <Button type="button" variant="outline" onClick={resetAdvertForm}>
                        Cancel
                      </Button>
                    )}
                  </div>
                </form>
              </Card>

              {/* Live Carousel Preview (Updates Immediately After Save) */}
              <Card className="p-4 sm:p-6 space-y-3 border border-[#D4AF37]/60">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-2">
                      <Eye className="h-4 w-4 text-[#D4AF37]" />
                      Live Homepage Carousel Preview ({activeAdvertList.length} Active)
                    </h3>
                    <p className="text-xs text-[#333333] dark:text-[#F5F5F5]">
                      Newly saved active adverts appear here and on Home immediately without refreshing.
                    </p>
                  </div>
                  {activeAdvertList.length > 1 && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        aria-label="Previous carousel slide"
                        onClick={() =>
                          setCarouselPreviewIndex((idx) =>
                            (idx - 1 + activeAdvertList.length) % activeAdvertList.length
                          )
                        }
                        className="h-8 w-8 rounded-lg border border-[#333333]/30 flex items-center justify-center hover:border-[#D4AF37] cursor-pointer"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <span className="text-xs font-mono font-bold px-1.5">
                        {(carouselPreviewIndex % activeAdvertList.length) + 1}/{activeAdvertList.length}
                      </span>
                      <button
                        type="button"
                        aria-label="Next carousel slide"
                        onClick={() =>
                          setCarouselPreviewIndex((idx) => (idx + 1) % activeAdvertList.length)
                        }
                        className="h-8 w-8 rounded-lg border border-[#333333]/30 flex items-center justify-center hover:border-[#D4AF37] cursor-pointer"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>

                {activeAdvertList.length === 0 ? (
                  <p className="text-xs text-[#333333] dark:text-[#F5F5F5] py-3">
                    No active adverts right now. Save an advert with status &ldquo;Active&rdquo; above to see it live in the carousel preview.
                  </p>
                ) : (
                  (() => {
                    const currentPreviewAd =
                      activeAdvertList[carouselPreviewIndex % activeAdvertList.length];
                    const previewSponsor =
                      currentPreviewAd.businessName || currentPreviewAd.advertiserName;
                    const previewLoc =
                      currentPreviewAd.sponsorLocation || 'Awka, Anambra State';
                    const previewDur =
                      currentPreviewAd.sponsorDuration ||
                      `${currentPreviewAd.planMonths || 1} Mo`;
                    return (
                      <div className="space-y-2">
                        <div className="w-full max-w-2xl overflow-hidden rounded-[20px] border border-[#D4AF37] bg-[#0A0A0A] shadow-md">
                          <div className="w-full bg-[#0A0A0A] border-b border-[#333333] px-4 py-2 flex items-center justify-between gap-2 text-xs font-bold text-[#FFFFFF]">
                            <div className="flex items-center gap-1.5 min-w-0 truncate">
                              <span className="uppercase tracking-wider font-extrabold text-[#D4AF37] shrink-0">
                                SPONSORED
                              </span>
                              <span className="text-[#FFFFFF]/70 shrink-0">•</span>
                              <span className="truncate text-[#FFFFFF]">{previewSponsor}</span>
                              <span className="text-[#FFFFFF]/70 shrink-0">•</span>
                              <span className="truncate text-[#FFFFFF]/90 font-medium">
                                {previewLoc}
                              </span>
                            </div>
                            <span className="shrink-0 text-[10px] font-mono text-[#FFFFFF]/75">
                              {previewDur}
                            </span>
                          </div>
                          <div className="w-full bg-[#0A0A0A] h-56 sm:h-64 overflow-hidden">
                            <img
                              src={currentPreviewAd.imageUrl}
                              alt={previewSponsor}
                              className="w-full h-full object-contain"
                            />
                          </div>
                        </div>
                        {currentPreviewAd.description && (
                          <p className="text-xs text-[#333333] dark:text-[#F5F5F5] max-w-2xl">
                            {currentPreviewAd.description}
                          </p>
                        )}
                      </div>
                    );
                  })()
                )}
              </Card>

              {/* Advert Summary Counts & Filter Tabs */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  {(
                    [
                      { id: 'all', label: `All (${adverts.length})` },
                      { id: 'pending', label: `Pending (${pendingAdvertList.length})` },
                      { id: 'active', label: `Active (${activeAdvertList.length})` },
                      { id: 'paused', label: `Paused (${pausedAdvertList.length})` },
                      { id: 'rejected', label: `Rejected (${rejectedAdvertList.length})` },
                      { id: 'expired', label: `Expired (${expiredAdvertList.length})` },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setAdvertFilter(opt.id)}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer transition-colors ${
                        advertFilter === opt.id
                          ? 'bg-[#D4AF37] text-[#0A0A0A]'
                          : opt.id === 'pending' && pendingAdvertList.length > 0
                            ? 'bg-[#DC2626] text-[#FFFFFF]'
                            : 'bg-[#F5F5F5] dark:bg-[#333333] text-[#333333] dark:text-[#F5F5F5]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <span className="text-xs font-mono text-[#333333] dark:text-[#F5F5F5]">
                  Today: {todayYmd}
                </span>
              </div>

              {(isAdmin || isAppOwner) && adverts.length > 0 && (
                <div className="rounded-xl border border-[#D4AF37]/50 bg-[#0A0A0A] text-[#FFFFFF] p-3 flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => setSelectedAdvertIds(adverts.map((a) => a.id))}
                      className="h-8 px-3 rounded-lg border border-[#D4AF37] text-[#D4AF37] font-extrabold cursor-pointer hover:bg-[#D4AF37]/10"
                    >
                      Select all ({adverts.length})
                    </button>
                    {expiredAdvertList.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedAdvertIds(expiredAdvertList.map((a) => a.id))
                        }
                        className="h-8 px-3 rounded-lg border border-[#DC2626] text-[#FCA5A5] font-extrabold cursor-pointer hover:bg-[#DC2626]/10"
                      >
                        Select expired ({expiredAdvertList.length})
                      </button>
                    )}
                    {adverts.some((a) => isAdvertLinkedStallDeleted(a)) && (
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedAdvertIds(
                            adverts
                              .filter((a) => isAdvertLinkedStallDeleted(a))
                              .map((a) => a.id)
                          )
                        }
                        className="h-8 px-3 rounded-lg border border-[#F59E0B] text-[#FBBF24] font-extrabold cursor-pointer hover:bg-[#F59E0B]/10"
                      >
                        Select deleted stalls (
                        {adverts.filter((a) => isAdvertLinkedStallDeleted(a)).length})
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={selectedAdvertIds.length === 0}
                      onClick={() => setSelectedAdvertIds([])}
                      className="h-8 px-3 rounded-lg border border-[#FFFFFF]/25 text-[#F5F5F5] font-bold cursor-pointer disabled:opacity-40"
                    >
                      Clear selection
                    </button>
                    <span className="font-mono text-[#D4AF37] font-bold">
                      {selectedAdvertIds.length} selected
                    </span>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    disabled={selectedAdvertIds.length === 0 || advertBusy}
                    onClick={() =>
                      setBulkConfirmState({
                        kind: 'adverts',
                        title: 'Delete Selected Adverts',
                        description: `Permanently delete ${selectedAdvertIds.length} selected advert${
                          selectedAdvertIds.length === 1 ? '' : 's'
                        } from Supabase?`,
                        confirmLabel: `Delete selected adverts (${selectedAdvertIds.length})`,
                        ids: selectedAdvertIds,
                      })
                    }
                    className="bg-[#DC2626] hover:bg-[#B91C1C] text-[#FFFFFF] font-extrabold text-xs"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete selected adverts ({selectedAdvertIds.length})
                  </Button>
                </div>
              )}

              {/* Pending Payment, Active, Paused & Rejected Adverts List */}
              {(advertFilter === 'all' ||
                advertFilter === 'pending' ||
                advertFilter === 'active' ||
                advertFilter === 'paused' ||
                advertFilter === 'rejected') && (
                <Card className="p-4 sm:p-6 space-y-4">
                  <div>
                    <h3 className="text-base font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                      {advertFilter === 'pending'
                        ? `Pending Payment Adverts (${pendingAdvertList.length})`
                        : advertFilter === 'paused'
                          ? `Paused Adverts (${pausedAdvertList.length})`
                          : advertFilter === 'rejected'
                            ? `Rejected Adverts (${rejectedAdvertList.length})`
                            : advertFilter === 'active'
                              ? `Active Adverts (${activeAdvertList.length})`
                              : `Adverts Queue & Live (${pendingAdvertList.length + activeAdvertList.length + pausedAdvertList.length + rejectedAdvertList.length})`}
                    </h3>
                    <p className="text-xs text-[#333333] dark:text-[#F5F5F5]">
                      Active adverts within Start Date – End Date display live on Home and in Carousel Preview.
                    </p>
                  </div>

                  {(() => {
                    const list =
                      advertFilter === 'pending'
                        ? pendingAdvertList
                        : advertFilter === 'active'
                          ? activeAdvertList
                          : advertFilter === 'paused'
                            ? pausedAdvertList
                            : advertFilter === 'rejected'
                              ? rejectedAdvertList
                              : [...pendingAdvertList, ...activeAdvertList, ...pausedAdvertList, ...rejectedAdvertList];

                    if (list.length === 0) {
                      return (
                        <p className="text-sm text-[#333333] dark:text-[#F5F5F5] py-4">
                          No adverts in this section. When zero adverts are active, Home automatically uses the default EGO OLE background.
                        </p>
                      );
                    }

                    return (
                      <div className="divide-y divide-[#F5F5F5] dark:divide-[#333333]">
                        {list.map((ad) => {
                          const computed = getAdvertComputedStatus(ad, todayYmd);
                          const daysRemaining = getAdvertDaysRemaining(ad, todayYmd);
                          const monthlyFee = ad.monthlyPrice ?? DEFAULT_ADVERT_MONTHLY_PRICE;
                          const termMonths = Math.max(
                            1,
                            ad.planMonths ?? Math.round(diffYmdDays(ad.startDate, ad.endDate) / ADVERT_DEFAULT_DURATION_DAYS)
                          );
                          const dueAmount = monthlyFee * termMonths;
                          const amountPaid =
                            typeof ad.amountPaid === 'number'
                              ? ad.amountPaid
                              : ad.status === 'pending'
                                ? 0
                                : dueAmount;
                          const resolvedHref = formatAdvertHref(ad.linkOrWhatsapp);
                          const stallDeletedForAd = isAdvertLinkedStallDeleted(ad);
                          const isSelectedAd = selectedAdvertIds.includes(ad.id);
                          return (
                            <div
                              key={ad.id}
                              className="py-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
                            >
                              <div className="flex items-start gap-3.5 min-w-0">
                                {(isAdmin || isAppOwner) && (
                                  <input
                                    type="checkbox"
                                    checked={isSelectedAd}
                                    onChange={() =>
                                      setSelectedAdvertIds((prev) =>
                                        prev.includes(ad.id)
                                          ? prev.filter((id) => id !== ad.id)
                                          : [...prev, ad.id]
                                      )
                                    }
                                    aria-label={`Select advert ${ad.businessName || ad.advertiserName}`}
                                    className="mt-2 h-4 w-4 accent-[#D4AF37] cursor-pointer shrink-0"
                                  />
                                )}
                                <div className="h-20 w-28 sm:w-32 rounded-lg overflow-hidden shrink-0 bg-[#0A0A0A] border border-[#333333]/25">
                                  <MarketImage
                                    src={ad.imageUrl}
                                    alt={ad.businessName || ad.advertiserName}
                                    className="w-full h-full"
                                    fallbackLabel="No Image"
                                  />
                                </div>
                                {ad.proofOfPaymentUrl && (
                                  <button
                                    type="button"
                                    onClick={() => setPreviewAdvert(ad)}
                                    className="h-20 w-16 rounded-lg overflow-hidden shrink-0 bg-[#0A0A0A] border-2 border-[#16A34A] relative cursor-pointer group"
                                    title="View Proof of Payment"
                                  >
                                    <img
                                      src={ad.proofOfPaymentUrl}
                                      alt={`Proof for ${ad.advertiserName}`}
                                      className="w-full h-full object-cover group-hover:opacity-80 transition-opacity"
                                    />
                                    <span className="absolute inset-x-0 bottom-0 bg-[#16A34A] text-[#FFFFFF] text-[8px] font-extrabold text-center py-0.5 uppercase">
                                      Proof
                                    </span>
                                  </button>
                                )}
                                <div className="min-w-0 space-y-1">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <p className="text-sm sm:text-base font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] truncate">
                                      {ad.businessName || ad.advertiserName}
                                    </p>
                                    {ad.businessName && ad.advertiserName && ad.businessName !== ad.advertiserName && (
                                      <span className="text-xs font-semibold text-[#333333] dark:text-[#F5F5F5]/80">
                                        (Sponsor: {ad.advertiserName})
                                      </span>
                                    )}
                                    <span
                                      className={`rounded px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                                        computed === 'Active'
                                          ? 'bg-[#D4AF37] text-[#0A0A0A]'
                                          : computed === 'Pending'
                                            ? 'bg-[#DC2626] text-[#FFFFFF]'
                                            : computed === 'Rejected'
                                              ? 'bg-[#DC2626]/20 text-[#DC2626] border border-[#DC2626]/40'
                                              : 'bg-[#0A0A0A] text-[#FFFFFF] border border-[#333333]'
                                      }`}
                                    >
                                      {computed === 'Pending' ? 'Pending Review' : computed}
                                    </span>
                                    {stallDeletedForAd && (
                                      <span className="rounded px-2 py-0.5 text-[10px] font-extrabold uppercase bg-[#DC2626] text-[#FFFFFF]">
                                        STALL DELETED
                                      </span>
                                    )}
                                    {ad.proofOfPaymentUrl && (
                                      <span className="rounded px-2 py-0.5 text-[10px] font-extrabold uppercase bg-[#16A34A]/15 text-[#16A34A] border border-[#16A34A]/40">
                                        Proof Attached
                                      </span>
                                    )}
                                    <span className="rounded px-2 py-0.5 text-[10px] font-mono font-bold bg-[#F5F5F5] dark:bg-[#333333] text-[#0A0A0A] dark:text-[#FFFFFF]">
                                      Price: {formatNaira(amountPaid > 0 ? amountPaid : dueAmount)} · {ad.sponsorDuration || `${termMonths} Mo`}
                                    </span>
                                  </div>
                                  {ad.description && (
                                    <p className="text-xs text-[#333333] dark:text-[#F5F5F5]/90 line-clamp-2">
                                      {ad.description}
                                    </p>
                                  )}
                                  <p className="text-xs font-mono text-[#333333] dark:text-[#F5F5F5] flex flex-wrap items-center gap-x-2 gap-y-1">
                                    <span className="inline-flex items-center gap-1">
                                      <MapPin className="h-3.5 w-3.5 text-[#D4AF37] shrink-0" />
                                      {ad.sponsorLocation || 'Awka, Anambra State'}
                                    </span>
                                    <span>·</span>
                                    <span className="inline-flex items-center gap-1">
                                      <Calendar className="h-3.5 w-3.5 text-[#D4AF37] shrink-0" />
                                      {ad.startDate} to {ad.endDate}
                                    </span>
                                    <span>·</span>
                                    <span className="font-bold text-[#0A0A0A] dark:text-[#D4AF37]">
                                      {daysRemaining} {daysRemaining === 1 ? 'day' : 'days'} remaining
                                    </span>
                                  </p>
                                  {computed === 'Rejected' && ad.rejectionReason && (
                                    <p className="text-xs font-semibold text-[#DC2626] dark:text-[#FCA5A5]">
                                      Rejection Reason: {ad.rejectionReason}
                                    </p>
                                  )}
                                  <div className="flex flex-wrap items-center gap-3">
                                    {ad.contactPhone && (
                                      <span className="text-xs font-semibold text-[#333333] dark:text-[#F5F5F5]">
                                        WhatsApp: {ad.contactPhone}
                                      </span>
                                    )}
                                    {resolvedHref && (
                                      <a
                                        href={resolvedHref}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#D4AF37] hover:underline truncate max-w-full"
                                      >
                                        <ExternalLink className="h-3 w-3 shrink-0" />
                                        {ad.linkOrWhatsapp}
                                      </a>
                                    )}
                                  </div>
                                </div>
                              </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => setPreviewAdvert(ad)}
                              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-[#0A0A0A] text-[#D4AF37] border border-[#D4AF37] hover:bg-[#D4AF37] hover:text-[#0A0A0A] text-xs font-extrabold cursor-pointer transition-colors"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              Review Flier &amp; Proof
                            </button>
                            {computed === 'Pending' ? (
                              <>
                                <Button
                                  type="button"
                                  size="sm"
                                  disabled={advertBusy}
                                  onClick={() => handleConfirmAdvertPayment(ad)}
                                  className="bg-[#16A34A] hover:bg-[#15803D] text-[#FFFFFF] font-extrabold"
                                >
                                  <Check className="h-3.5 w-3.5" />
                                  Approve
                                </Button>
                                <button
                                  type="button"
                                  disabled={advertBusy}
                                  onClick={() => openRejectAdvertModal(ad)}
                                  className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-[#FFFFFF] text-xs font-extrabold cursor-pointer disabled:opacity-50"
                                >
                                  <XCircle className="h-3.5 w-3.5" />
                                  Reject
                                </button>
                              </>
                            ) : computed === 'Rejected' ? (
                              <Button
                                type="button"
                                size="sm"
                                disabled={advertBusy}
                                onClick={() => handleConfirmAdvertPayment(ad)}
                                className="bg-[#16A34A] hover:bg-[#15803D] text-[#FFFFFF] font-extrabold"
                              >
                                <Check className="h-3.5 w-3.5" />
                                Approve Now
                              </Button>
                            ) : (
                              <button
                                type="button"
                                disabled={advertBusy}
                                onClick={() => handleToggleAdvertOnOff(ad)}
                                className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-lg text-xs font-extrabold cursor-pointer disabled:opacity-50 ${
                                  ad.status === 'approved' || ad.status === 'active'
                                    ? 'bg-[#0A0A0A] text-[#FFFFFF] border border-[#D4AF37]'
                                    : 'bg-[#D4AF37] text-[#0A0A0A]'
                                }`}
                              >
                                {ad.status === 'approved' || ad.status === 'active' ? (
                                  <>
                                    <PauseCircle className="h-3.5 w-3.5" />
                                    Turn OFF
                                  </>
                                ) : (
                                  <>
                                    <PlayCircle className="h-3.5 w-3.5" />
                                    Turn ON
                                  </>
                                )}
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={advertBusy}
                              onClick={() => startEditAdvert(ad)}
                              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-[#F5F5F5] dark:bg-[#333333] text-[#0A0A0A] dark:text-[#FFFFFF] hover:bg-[#D4AF37] hover:text-[#0A0A0A] text-xs font-bold cursor-pointer"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              Edit
                            </button>
                            <button
                              type="button"
                              disabled={advertBusy}
                              onClick={() => setDeleteTargetAdvert(ad)}
                              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-[#DC2626] hover:bg-[#DC2626]/90 text-[#FFFFFF] text-xs font-extrabold cursor-pointer disabled:opacity-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Delete
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </Card>
          )}

          {/* Expired Adverts List */}
          {(advertFilter === 'all' || advertFilter === 'expired') && (
            <Card className="p-4 sm:p-6 space-y-4 border border-[#DC2626]/30">
              <div>
                <h3 className="text-base font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                  Expired Adverts ({expiredAdvertList.length})
                </h3>
                <p className="text-xs text-[#333333] dark:text-[#F5F5F5]">
                  Adverts whose End Date has passed stop showing on Home automatically and move here. Click Renew for 1 Month ({formatNaira(advertMonthlyPrice)} / month) or delete permanently.
                </p>
              </div>

              {expiredAdvertList.length === 0 ? (
                <p className="text-sm text-[#333333] dark:text-[#F5F5F5] py-3">
                  No expired adverts right now.
                </p>
              ) : (
                <div className="divide-y divide-[#F5F5F5] dark:divide-[#333333]">
                  {expiredAdvertList.map((ad) => {
                    const monthlyFee = ad.monthlyPrice ?? DEFAULT_ADVERT_MONTHLY_PRICE;
                    const amountPaid =
                      typeof ad.amountPaid === 'number' ? ad.amountPaid : monthlyFee;
                    const resolvedHref = formatAdvertHref(ad.linkOrWhatsapp);
                    const stallDeletedForAd = isAdvertLinkedStallDeleted(ad);
                    const isSelectedAd = selectedAdvertIds.includes(ad.id);
                    return (
                      <div
                        key={ad.id}
                        className="py-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
                      >
                        <div className="flex items-start gap-3.5 min-w-0">
                          {(isAdmin || isAppOwner) && (
                            <input
                              type="checkbox"
                              checked={isSelectedAd}
                              onChange={() =>
                                setSelectedAdvertIds((prev) =>
                                  prev.includes(ad.id)
                                    ? prev.filter((id) => id !== ad.id)
                                    : [...prev, ad.id]
                                )
                              }
                              aria-label={`Select expired advert ${ad.advertiserName}`}
                              className="mt-2 h-4 w-4 accent-[#D4AF37] cursor-pointer shrink-0"
                            />
                          )}
                          <div className="h-20 w-28 sm:w-32 rounded-lg overflow-hidden shrink-0 bg-[#0A0A0A] opacity-75 border border-[#DC2626]/40">
                            <MarketImage
                              src={ad.imageUrl}
                              alt={ad.advertiserName}
                              className="w-full h-full"
                              fallbackLabel="No Image"
                            />
                          </div>
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-sm sm:text-base font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] truncate">
                                {ad.advertiserName}
                              </p>
                              <span className="rounded px-2 py-0.5 text-[10px] font-extrabold uppercase bg-[#DC2626] text-[#FFFFFF]">
                                Expired
                              </span>
                              {stallDeletedForAd && (
                                <span className="rounded px-2 py-0.5 text-[10px] font-extrabold uppercase bg-[#DC2626] text-[#FFFFFF]">
                                  STALL DELETED
                                </span>
                              )}
                              <span className="rounded px-2 py-0.5 text-[10px] font-mono font-bold bg-[#F5F5F5] dark:bg-[#333333] text-[#0A0A0A] dark:text-[#FFFFFF]">
                                Amount Paid: {formatNaira(amountPaid)}
                              </span>
                            </div>
                            <p className="text-xs font-mono text-[#333333] dark:text-[#F5F5F5] flex flex-wrap items-center gap-x-2 gap-y-1">
                              <span className="inline-flex items-center gap-1">
                                <Calendar className="h-3.5 w-3.5 text-[#DC2626] shrink-0" />
                                Start: {ad.startDate}
                              </span>
                              <span>·</span>
                              <span>End: {ad.endDate}</span>
                              <span>·</span>
                              <span className="font-bold text-[#DC2626]">0 days remaining</span>
                            </p>
                            {resolvedHref && (
                              <a
                                href={resolvedHref}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-xs font-semibold text-[#D4AF37] hover:underline truncate max-w-full"
                              >
                                <ExternalLink className="h-3 w-3 shrink-0" />
                                {ad.linkOrWhatsapp}
                              </a>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <Button
                            type="button"
                            size="sm"
                            disabled={advertBusy}
                            onClick={() => handleRenewAdvertOneMonth(ad)}
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                            Renew for 1 Month ({formatNaira(advertMonthlyPrice)})
                          </Button>
                          <button
                            type="button"
                            disabled={advertBusy}
                            onClick={() => startEditAdvert(ad)}
                            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-[#F5F5F5] dark:bg-[#333333] text-[#0A0A0A] dark:text-[#FFFFFF] text-xs font-bold cursor-pointer"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Edit
                          </button>
                          <button
                            type="button"
                            disabled={advertBusy}
                            onClick={() => setDeleteTargetAdvert(ad)}
                            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-[#DC2626] hover:bg-[#DC2626]/90 text-[#FFFFFF] text-xs font-extrabold cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Delete
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          )}
            </>
          )}
        </div>
      )}

      {activeTab === 'price_plans' && (
        <div className="space-y-6">
          {/* Admin Controls: Require Product Approval ON/OFF, Max Edits/Day & Grace Period */}
          <Card className="p-4 sm:p-6 border-2 border-[#0A0A0A] dark:border-[#333333] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#E5E5E5] dark:border-[#333333]">
              <div>
                <h2 className="text-base sm:text-lg font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                  Vendor Upload &amp; Moderation Controls
                </h2>
                <p className="text-xs text-[#333333] dark:text-[#CCCCCC]">
                  Global rules saved in Supabase. Applies immediately to all vendors.
                </p>
              </div>
              <span className="text-xs font-extrabold text-[#D4AF37]">
                3% Safe Pay commission active
              </span>
            </div>

            {modSettingsErr && (
              <div className="rounded-lg border border-[#DC2626] bg-[#DC2626]/10 px-3 py-2 text-xs font-bold text-[#DC2626]">
                {modSettingsErr}
              </div>
            )}
            {modSettingsMsg && (
              <div className="rounded-lg border border-[#25D366] bg-[#25D366]/10 px-3 py-2 text-xs font-bold text-[#15803D] dark:text-[#25D366]">
                {modSettingsMsg}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
              <div className="rounded-xl border border-[#E5E5E5] dark:border-[#333333] bg-[#F8F8F8] dark:bg-[#111111] p-3.5 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                    Require Product Approval
                  </p>
                  <p className="text-[11px] text-[#555555] dark:text-[#CCCCCC]">
                    Hold new vendor products as pending
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setModReqApprovalDraft((prev) => !prev)}
                  className={`h-9 px-3.5 rounded-lg text-xs font-extrabold cursor-pointer transition-colors ${
                    modReqApprovalDraft
                      ? 'bg-[#25D366] text-[#FFFFFF]'
                      : 'bg-[#E5E5E5] dark:bg-[#262626] text-[#333333] dark:text-[#CCCCCC]'
                  }`}
                >
                  {modReqApprovalDraft ? 'ON' : 'OFF'}
                </button>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] block">
                  Max Edits Per Day (per product)
                </label>
                <Input
                  type="number"
                  min={0}
                  max={1000}
                  value={modMaxEditsDraft}
                  onChange={(e) => setModMaxEditsDraft(e.target.value)}
                  className="font-mono h-11"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] block">
                  Grace Period Before Hide (days)
                </label>
                <div className="flex gap-2">
                  <Input
                    type="number"
                    min={0}
                    max={30}
                    value={modGraceDaysDraft}
                    onChange={(e) => setModGraceDaysDraft(e.target.value)}
                    className="font-mono h-11"
                  />
                  <Button
                    type="button"
                    disabled={modSettingsBusy}
                    onClick={async () => {
                      setModSettingsErr(null);
                      setModSettingsMsg(null);
                      setModSettingsBusy(true);
                      try {
                        await saveProductModerationSettings({
                          requireProductApproval: modReqApprovalDraft,
                          maxEditsPerDay: Math.max(0, Math.round(Number(modMaxEditsDraft) || 0)),
                          graceDays: Math.max(0, Math.round(Number(modGraceDaysDraft) || 3)),
                        });
                        setModSettingsMsg('Moderation controls saved to database and active immediately.');
                      } catch (err) {
                        setModSettingsErr(err instanceof Error ? err.message : 'Unable to save controls.');
                      } finally {
                        setModSettingsBusy(false);
                      }
                    }}
                    className="h-11 px-4 bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 font-extrabold shrink-0"
                  >
                    {modSettingsBusy ? 'Saving...' : 'Save Controls'}
                  </Button>
                </div>
              </div>
            </div>
          </Card>

          <Card className="p-4 sm:p-6 border-2 border-[#D4AF37] space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#F5F5F5] dark:border-[#333333]">
              <div>
                <h2 className="text-lg sm:text-xl font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-2">
                  <Banknote className="h-5 w-5 text-[#D4AF37]" />
                  Manage Price Plans ({vendorPlanDefinitions.length} Plans)
                </h2>
                <p className="text-xs sm:text-sm text-[#333333] dark:text-[#F5F5F5] mt-0.5">
                  Admin-only controls. Edit any plan to update name, price (₦), billing type, duration, max products, max pictures per product, max stalls, features, status, or badges. Changes save immediately to the database and apply to vendors right away.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setPlanManageError(null);
                    void refreshVendorPlans().then(() => {
                      setPlanManageMsg('Plans reloaded from database.');
                    });
                  }}
                  className="min-h-[44px] px-4 border-2 border-[#0A0A0A] dark:border-[#D4AF37] font-bold"
                >
                  <RefreshCw className="h-4 w-4" />
                  Refresh
                </Button>
                <Button
                  type="button"
                  onClick={openAddNewPlanForm}
                  className="min-h-[44px] px-5 bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 font-extrabold shrink-0"
                >
                  <Plus className="h-4 w-4" />
                  Add New Plan
                </Button>
              </div>
            </div>

            {planManageError && (
              <div
                role="alert"
                className="rounded-xl border-2 border-[#DC2626] bg-[#DC2626]/10 px-4 py-3 text-sm font-bold text-[#DC2626] dark:text-[#F87171]"
              >
                {planManageError}
              </div>
            )}
            {planSyncWarning && !planManageError && (
              <div
                role="status"
                className="rounded-xl border-2 border-[#D4AF37] bg-[#D4AF37]/15 px-4 py-3 text-xs sm:text-sm font-bold text-[#0A0A0A] dark:text-[#FFFFFF]"
              >
                {planSyncWarning}
              </div>
            )}
            {planManageMsg && (
              <div className="rounded-xl border border-[#25D366] bg-[#25D366]/15 px-4 py-3 text-sm font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-2">
                <Check className="h-4 w-4 text-[#15803D] dark:text-[#25D366] shrink-0" />
                <span>{planManageMsg}</span>
              </div>
            )}

            {/* Plans List Grid — ALL Plans with Edit + Deactivate + Delete */}
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {vendorPlanDefinitions.map((plan, planIdx) => {
                const isInactive = plan.isActive === false;
                const isPopular = Boolean(plan.highlight || plan.badge);
                const durationText =
                  plan.durationLabel || formatDurationLabelFromHours(plan.durationHours);
                const billingLabel = getBillingTypeLabel(inferBillingTypeFromPlan(plan));
                const maxStallsVal = typeof plan.maxStalls === 'number' ? plan.maxStalls : 1;
                const vendorsOnPlanCount = vendors.filter(
                  (v) =>
                    !v.isDeleted &&
                    (v.currentPlan === plan.id ||
                      (!v.currentPlan && plan.id === 'starter'))
                ).length;

                return (
                  <Card
                    key={plan.id}
                    className={`p-5 flex flex-col justify-between gap-4 border-2 ${
                      isInactive
                        ? 'border-[#DC2626]/40 opacity-85'
                        : isPopular
                          ? 'border-[#D4AF37]'
                          : 'border-[#E5E5E5] dark:border-[#333333]'
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded bg-[#0A0A0A] text-[#FFFFFF] px-2 py-0.5 text-[10px] font-mono font-extrabold">
                          #{planIdx + 1}
                        </span>
                        <span
                          className={`rounded px-2 py-0.5 text-[10px] font-mono font-extrabold ${
                            isInactive
                              ? 'bg-[#DC2626] text-[#FFFFFF]'
                              : 'bg-[#25D366] text-[#FFFFFF]'
                          }`}
                        >
                          {isInactive ? 'INACTIVE' : 'ACTIVE'}
                        </span>
                        <span className="rounded bg-[#F5F5F5] dark:bg-[#1A1A1A] border border-[#333333]/20 px-2 py-0.5 text-[10px] font-mono font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                          {billingLabel.toUpperCase()}
                        </span>
                        {isPopular && (
                          <span className="rounded bg-[#D4AF37] px-2 py-0.5 text-[10px] font-mono font-extrabold text-[#0A0A0A]">
                            {plan.badge || 'MOST POPULAR'}
                          </span>
                        )}
                        {plan.verifiedBadge && (
                          <span className="inline-flex items-center gap-1 rounded bg-[#0A0A0A] text-[#D4AF37] border border-[#D4AF37] px-2 py-0.5 text-[10px] font-mono font-extrabold">
                            <Crown className="h-3 w-3" />
                            VERIFIED + TOP
                          </span>
                        )}
                      </div>

                      <div>
                        <h3 className="text-lg font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                          {plan.name}
                        </h3>
                        <div className="flex items-baseline gap-1 mt-0.5">
                          <span className="font-mono text-2xl font-extrabold text-[#D4AF37]">
                            {plan.priceDisplay}
                          </span>
                          <span className="text-xs font-bold text-[#333333] dark:text-[#F5F5F5]">
                            {plan.periodLabel}
                          </span>
                        </div>
                        <p className="text-[11px] font-semibold text-[#333333] dark:text-[#CCCCCC] mt-0.5">
                          {vendorsOnPlanCount} {vendorsOnPlanCount === 1 ? 'vendor' : 'vendors'} on this plan
                        </p>
                      </div>

                      <div className="rounded-lg bg-[#F5F5F5] dark:bg-[#1A1A1A] p-3 space-y-1.5 text-xs">
                        <p className="font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                          Billing / Duration: <span className="text-[#D4AF37]">{billingLabel} · {durationText}</span>
                        </p>
                        <p className="font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                          Max Products:{' '}
                          <span className="font-mono text-[#D4AF37]">
                            {plan.productLimit < 0 ? 'Unlimited' : plan.productLimit}
                          </span>
                        </p>
                        <p className="font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                          Daily Upload Limit:{' '}
                          <span className="font-mono text-[#D4AF37]">
                            {(plan.dailyUploadLimit ?? 10) < 0 ? 'Unlimited/day' : `${plan.dailyUploadLimit ?? 10}/day`}
                          </span>
                        </p>
                        <p className="font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                          Photos / Product:{' '}
                          <span className="font-mono text-[#D4AF37]">{plan.maxPhotosPerProduct}</span>
                        </p>
                        <p className="font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                          Max Stalls:{' '}
                          <span className="font-mono text-[#D4AF37]">
                            {maxStallsVal < 0 ? 'Unlimited' : maxStallsVal}
                          </span>
                        </p>
                        <p className="font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                          Grace Period:{' '}
                          <span className="font-mono text-[#D4AF37]">
                            {plan.graceDays ?? 3} days
                          </span>
                        </p>
                        <p className="font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                          Button Text:{' '}
                          <span className="text-[#D4AF37]">&ldquo;{plan.buttonLabel}&rdquo;</span>
                        </p>
                        {plan.afterExpiryAction && (
                          <p className="text-[11px] text-[#333333] dark:text-[#F5F5F5]/85 pt-1 border-t border-[#333333]/15 dark:border-[#FFFFFF]/15">
                            After expiry: {plan.afterExpiryAction}
                          </p>
                        )}
                      </div>

                      <ul className="space-y-1.5">
                        {plan.bullets.map((b, idx) => (
                          <li
                            key={`${plan.id}_adm_b_${idx}`}
                            className="flex items-start gap-2 text-xs text-[#333333] dark:text-[#F5F5F5]"
                          >
                            <Check className="h-3.5 w-3.5 text-[#D4AF37] shrink-0 mt-0.5" />
                            <span>{b}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="space-y-2 pt-3 border-t border-[#F5F5F5] dark:border-[#333333]">
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => openEditPlanForm(plan)}
                          className="flex-1 h-10 bg-[#0A0A0A] text-[#D4AF37] border border-[#D4AF37] hover:bg-[#0A0A0A]/85 font-extrabold"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Edit Plan
                        </Button>
                        <button
                          type="button"
                          disabled={planStatusBusyId === plan.id || planManageBusy}
                          onClick={() => void handleTogglePlanActive(plan)}
                          className={`inline-flex items-center justify-center h-10 px-3 rounded-lg border text-xs font-extrabold cursor-pointer disabled:opacity-40 ${
                            isInactive
                              ? 'border-[#25D366] text-[#15803D] dark:text-[#25D366] hover:bg-[#25D366]/10'
                              : 'border-[#D4AF37] text-[#0A0A0A] dark:text-[#D4AF37] hover:bg-[#D4AF37]/15'
                          }`}
                        >
                          {planStatusBusyId === plan.id
                            ? '...'
                            : isInactive
                              ? 'Activate'
                              : 'Deactivate'}
                        </button>
                      </div>
                      <button
                        type="button"
                        disabled={planManageBusy}
                        onClick={() => setDeleteTargetPlan(plan)}
                        className="w-full inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg border border-[#DC2626] text-[#DC2626] dark:text-[#F87171] hover:bg-[#DC2626]/10 text-xs font-extrabold cursor-pointer disabled:opacity-40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete / Deactivate Plan
                      </button>
                    </div>
                  </Card>
                );
              })}
            </div>
          </Card>

          {/* Edit / Add Price Plan Modal Dialog — immediately opens right on screen for any plan */}
          <Dialog
            open={Boolean(isAddingNewPlan || editingPlanId)}
            onOpenChange={(open) => {
              if (!open && !planManageBusy) closePlanEditor();
            }}
          >
            <DialogContent className="max-w-2xl p-0 overflow-hidden bg-[#FFFFFF] dark:bg-[#0A0A0A] border-2 border-[#D4AF37]">
              <div className="bg-[#0A0A0A] text-[#FFFFFF] px-6 py-4 pr-14 border-b border-[#D4AF37]">
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2 text-[#FFFFFF] text-lg font-extrabold">
                    <Banknote className="h-5 w-5 text-[#D4AF37]" />
                    {isAddingNewPlan
                      ? 'Add New Vendor Price Plan'
                      : `Edit Plan: ${planDraftName || editingPlanId}`}
                  </DialogTitle>
                  <DialogDescription className="text-xs text-[#F5F5F5]/80">
                    Update name, price, billing type, duration, max products, pictures per product, max stalls, features list, status, and button text. Saves directly to database.
                  </DialogDescription>
                </DialogHeader>
              </div>

              <form
                noValidate
                onSubmit={handleSavePricePlan}
                className="p-5 sm:p-6 space-y-5 max-h-[82vh] overflow-y-auto bg-[#FFFFFF] dark:bg-[#0A0A0A]"
              >
                {planManageError && (
                  <div
                    role="alert"
                    className="rounded-xl border-2 border-[#DC2626] bg-[#DC2626]/10 px-4 py-3 text-sm font-bold text-[#DC2626] dark:text-[#F87171]"
                  >
                    {planManageError}
                  </div>
                )}

                {/* 1. Plan Name, 2. Price (₦), Billing Type, Period & Button Text */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] block">
                      1. Plan Name *
                    </label>
                    <Input
                      maxLength={60}
                      value={planDraftName}
                      onChange={(e) => setPlanDraftName(e.target.value)}
                      placeholder="e.g. Starter, Pro, Premium"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] block">
                      2. Plan Price in Naira (₦) *
                    </label>
                    <Input
                      type="number"
                      min={0}
                      max={100000000}
                      value={planDraftAmount}
                      onChange={(e) => setPlanDraftAmount(e.target.value)}
                      placeholder="e.g. 2000"
                      className="font-mono"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] block">
                      Billing Type *
                    </label>
                    <select
                      value={planDraftBillingType}
                      onChange={(e) => {
                        const bt = e.target.value as VendorPlanBillingType;
                        setPlanDraftBillingType(bt);
                        if (bt !== 'custom') {
                          const defs = getBillingTypeDefaults(bt);
                          setPlanDraftPeriod(defs.periodLabel);
                          setPlanDraftDurationNum(String(defs.durationNum));
                          setPlanDraftDurationUnit(defs.durationUnit);
                          setPlanDraftDurationLabel(defs.durationLabel);
                        }
                      }}
                      className="w-full h-10 rounded-lg border-2 border-[#E5E5E5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#0A0A0A] px-3 text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF]"
                    >
                      <option value="free">Free Trial</option>
                      <option value="daily">Daily</option>
                      <option value="weekly">Weekly</option>
                      <option value="monthly">Monthly</option>
                      <option value="yearly">Yearly</option>
                      <option value="custom">Custom Duration</option>
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] block">
                      Price Period Label
                    </label>
                    <Input
                      maxLength={24}
                      value={planDraftPeriod}
                      onChange={(e) => setPlanDraftPeriod(e.target.value)}
                      placeholder="e.g. Free, /day, /week, /month, /year"
                    />
                  </div>
                  <div className="sm:col-span-2 space-y-1.5">
                    <label className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] block">
                      Button Text *
                    </label>
                    <Input
                      maxLength={40}
                      value={planDraftButtonLabel}
                      onChange={(e) => setPlanDraftButtonLabel(e.target.value)}
                      placeholder="e.g. Pay Monthly, Start Free, Go Premium"
                    />
                  </div>
                </div>

                {/* 3. Duration & After Expiry Behavior */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] block">
                      3. Duration Value *
                    </label>
                    <div className="flex gap-2">
                      <Input
                        type="number"
                        min={1}
                        max={3650}
                        value={planDraftDurationNum}
                        onChange={(e) => {
                          const v = e.target.value;
                          setPlanDraftDurationNum(v);
                          const n = Math.max(1, Math.round(Number(v) || 1));
                          setPlanDraftDurationLabel(
                            `${n} ${
                              planDraftDurationUnit === 'days'
                                ? n === 1
                                  ? 'day'
                                  : 'days'
                                : n === 1
                                  ? 'hour'
                                  : 'hours'
                            }`
                          );
                        }}
                        className="font-mono"
                      />
                      <select
                        value={planDraftDurationUnit}
                        onChange={(e) => {
                          const unit = e.target.value as 'days' | 'hours';
                          setPlanDraftDurationUnit(unit);
                          const n = Math.max(1, Math.round(Number(planDraftDurationNum) || 1));
                          setPlanDraftDurationLabel(
                            `${n} ${unit === 'days' ? (n === 1 ? 'day' : 'days') : n === 1 ? 'hour' : 'hours'}`
                          );
                        }}
                        className="h-10 rounded-lg border-2 border-[#E5E5E5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#0A0A0A] px-2.5 text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF]"
                      >
                        <option value="days">Days</option>
                        <option value="hours">Hours</option>
                      </select>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] block">
                      Duration Display Label
                    </label>
                    <Input
                      maxLength={60}
                      value={planDraftDurationLabel}
                      onChange={(e) => setPlanDraftDurationLabel(e.target.value)}
                      placeholder="e.g. 7 days trial, 30 days, 1 year"
                    />
                  </div>
                  <div className="sm:col-span-2 space-y-1.5">
                    <label className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] block">
                      What Happens After It Expires
                    </label>
                    <Input
                      maxLength={180}
                      value={planDraftAfterExpiry}
                      onChange={(e) => setPlanDraftAfterExpiry(e.target.value)}
                      placeholder="e.g. Stall temporarily closes until vendor renews or upgrades"
                    />
                  </div>
                </div>

                {/* 4. Max Photos / Product, 5. Max Products, & 6. Max Stalls */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                  <div className="space-y-1.5">
                    <label className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] block">
                      4. Max Pictures per Product *
                    </label>
                    <Input
                      type="number"
                      min={1}
                      max={30}
                      value={planDraftMaxPhotos}
                      onChange={(e) => setPlanDraftMaxPhotos(e.target.value)}
                      placeholder="e.g. 5"
                      className="font-mono"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] block">
                      5. Max Number of Products
                    </label>
                    <div className="flex items-center gap-2.5">
                      <label className="inline-flex items-center gap-2 text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF] cursor-pointer h-10 px-3 rounded-lg border border-[#333333]/30 bg-[#FFFFFF] dark:bg-[#0A0A0A] shrink-0">
                        <input
                          type="checkbox"
                          checked={planDraftUnlimitedProducts}
                          onChange={(e) => setPlanDraftUnlimitedProducts(e.target.checked)}
                          className="h-4 w-4 accent-[#D4AF37]"
                        />
                        <span>Unlimited</span>
                      </label>
                      {!planDraftUnlimitedProducts && (
                        <Input
                          type="number"
                          min={1}
                          max={100000}
                          value={planDraftProductLimit}
                          onChange={(e) => setPlanDraftProductLimit(e.target.value)}
                          placeholder="e.g. 50"
                          className="w-28 font-mono"
                        />
                      )}
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] block">
                      6. Daily Upload Limit *
                    </label>
                    <div className="flex items-center gap-2.5">
                      <label className="inline-flex items-center gap-2 text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF] cursor-pointer h-10 px-3 rounded-lg border border-[#333333]/30 bg-[#FFFFFF] dark:bg-[#0A0A0A] shrink-0">
                        <input
                          type="checkbox"
                          checked={planDraftUnlimitedDailyUploads}
                          onChange={(e) => setPlanDraftUnlimitedDailyUploads(e.target.checked)}
                          className="h-4 w-4 accent-[#D4AF37]"
                        />
                        <span>Unlimited</span>
                      </label>
                      {!planDraftUnlimitedDailyUploads && (
                        <Input
                          type="number"
                          min={1}
                          max={10000}
                          value={planDraftDailyUploadLimit}
                          onChange={(e) => setPlanDraftDailyUploadLimit(e.target.value)}
                          placeholder="e.g. 5"
                          className="w-28 font-mono"
                        />
                      )}
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] block">
                      Grace Period (days)
                    </label>
                    <Input
                      type="number"
                      min={0}
                      max={30}
                      value={planDraftGraceDays}
                      onChange={(e) => setPlanDraftGraceDays(e.target.value)}
                      placeholder="3"
                      className="w-28 font-mono"
                    />
                  </div>
                  <div className="sm:col-span-2 space-y-1.5">
                    <label className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] block">
                      7. Max Number of Stalls
                    </label>
                    <div className="flex items-center gap-2.5">
                      <label className="inline-flex items-center gap-2 text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF] cursor-pointer h-10 px-3 rounded-lg border border-[#333333]/30 bg-[#FFFFFF] dark:bg-[#0A0A0A] shrink-0">
                        <input
                          type="checkbox"
                          checked={planDraftUnlimitedStalls}
                          onChange={(e) => setPlanDraftUnlimitedStalls(e.target.checked)}
                          className="h-4 w-4 accent-[#D4AF37]"
                        />
                        <span>Unlimited</span>
                      </label>
                      {!planDraftUnlimitedStalls && (
                        <Input
                          type="number"
                          min={1}
                          max={1000}
                          value={planDraftMaxStalls}
                          onChange={(e) => setPlanDraftMaxStalls(e.target.value)}
                          placeholder="e.g. 2"
                          className="w-28 font-mono"
                        />
                      )}
                      <span className="text-[11px] text-[#333333] dark:text-[#CCCCCC]">
                        How many stalls a vendor on this plan can create.
                      </span>
                    </div>
                  </div>
                </div>

                {/* 7. Plan Status, Most Popular Badge & Verified Badge */}
                <div className="space-y-2 pt-1">
                  <label className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] block">
                    7. Plan Status &amp; Badges
                  </label>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <div className="inline-flex rounded-lg border border-[#333333]/30 overflow-hidden bg-[#FFFFFF] dark:bg-[#0A0A0A]">
                      <button
                        type="button"
                        onClick={() => setPlanDraftIsActive(true)}
                        className={`px-3.5 py-2 text-xs font-extrabold cursor-pointer ${
                          planDraftIsActive
                            ? 'bg-[#25D366] text-[#FFFFFF]'
                            : 'text-[#333333] dark:text-[#F5F5F5]'
                        }`}
                      >
                        Active
                      </button>
                      <button
                        type="button"
                        onClick={() => setPlanDraftIsActive(false)}
                        className={`px-3.5 py-2 text-xs font-extrabold cursor-pointer ${
                          !planDraftIsActive
                            ? 'bg-[#DC2626] text-[#FFFFFF]'
                            : 'text-[#333333] dark:text-[#F5F5F5]'
                        }`}
                      >
                        Inactive
                      </button>
                    </div>

                    <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-[#333333]/30 bg-[#FFFFFF] dark:bg-[#0A0A0A] text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={planDraftIsPopular}
                        onChange={(e) => setPlanDraftIsPopular(e.target.checked)}
                        className="h-4 w-4 accent-[#D4AF37]"
                      />
                      <span>Show &ldquo;MOST POPULAR&rdquo; Badge</span>
                    </label>

                    <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-[#333333]/30 bg-[#FFFFFF] dark:bg-[#0A0A0A] text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={planDraftVerifiedBadge}
                        onChange={(e) => setPlanDraftVerifiedBadge(e.target.checked)}
                        className="h-4 w-4 accent-[#D4AF37]"
                      />
                      <span>Verified + Top Homepage</span>
                    </label>
                  </div>
                </div>

                {/* 8. Features List */}
                <div className="space-y-3 pt-2 border-t border-[#E5E5E5] dark:border-[#333333]">
                  <label className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] block">
                    8. Features List ({planDraftBullets.length})
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      'WhatsApp Order',
                      'SafePay Protected',
                      'Direct Pay to Vendor',
                      'Push Notifications',
                      'Homepage Boost',
                      'Verified Badge',
                      'Priority Support',
                    ].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => handleAddFeatureBullet(preset)}
                        className="px-2.5 py-1 rounded-md border border-[#D4AF37]/60 bg-[#D4AF37]/10 text-[11px] font-bold text-[#0A0A0A] dark:text-[#D4AF37] hover:bg-[#D4AF37]/25 cursor-pointer"
                      >
                        + {preset}
                      </button>
                    ))}
                  </div>
                  <div className="space-y-2">
                    {planDraftBullets.map((feat, idx) => (
                      <div key={`edit_feat_${idx}`} className="flex items-center gap-2">
                        <Input
                          value={feat}
                          maxLength={140}
                          onChange={(e) => handleUpdateFeatureBullet(idx, e.target.value)}
                          placeholder="Feature description"
                        />
                        <button
                          type="button"
                          onClick={() => handleRemoveFeatureBullet(idx)}
                          aria-label={`Delete feature ${idx + 1}`}
                          className="h-10 px-3 rounded-lg border border-[#DC2626] text-[#DC2626] hover:bg-[#DC2626]/10 inline-flex items-center gap-1 text-xs font-bold cursor-pointer shrink-0"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete
                        </button>
                      </div>
                    ))}
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <Input
                      value={newFeatureInput}
                      maxLength={140}
                      onChange={(e) => setNewFeatureInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddFeatureBullet();
                        }
                      }}
                      placeholder="Add new feature (e.g. SafePay, Direct Pay, Push Notification)"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => handleAddFeatureBullet()}
                      className="h-10 px-4 border-2 border-[#D4AF37] text-[#0A0A0A] dark:text-[#FFFFFF] font-extrabold shrink-0"
                    >
                      <Plus className="h-4 w-4 text-[#D4AF37]" />
                      Add Feature
                    </Button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-[#E5E5E5] dark:border-[#333333]">
                  <button
                    type="button"
                    disabled={planManageBusy}
                    onClick={closePlanEditor}
                    className="min-h-[44px] px-5 rounded-lg border border-[#333333]/30 text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF] hover:border-[#D4AF37] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <Button
                    type="submit"
                    disabled={planManageBusy}
                    className="min-h-[44px] px-6 bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 font-extrabold"
                  >
                    <Check className="h-4 w-4" />
                    {planManageBusy ? 'Saving...' : isAddingNewPlan ? 'Save New Plan' : 'Save'}
                  </Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      )}

      {(activeTab === 'market_days' || activeTab === 'settings') && (
        <Card className="p-4 sm:p-6 space-y-5 border-2 border-[#D4AF37]">
          <div className="pb-3 border-b border-[#F5F5F5] dark:border-[#333333]">
            <h2 className="text-lg font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-2">
              <Camera className="h-5 w-5 text-[#D4AF37]" />
              Market Day Pictures
            </h2>
            <p className="text-xs text-[#333333] dark:text-[#F5F5F5] mt-0.5">
              Upload and preview background pictures for the Homepage 4-Day Igbo Market Cycle cards (Eke, Orie, Afor, Nkwo). Existing pictures stay untouched unless you upload a new photo and click Save.
            </p>
          </div>

          {marketDayBulkErr && (
            <div
              role="alert"
              className="rounded-lg border border-[#DC2626] bg-[#DC2626]/10 px-3 py-2 text-xs font-bold text-[#DC2626] dark:text-[#F87171]"
            >
              {marketDayBulkErr}
            </div>
          )}
          {marketDayBulkMsg && (
            <div className="rounded-lg border border-[#25D366] bg-[#25D366]/10 px-3 py-2 text-xs font-bold text-[#15803D] dark:text-[#4ADE80] flex items-center gap-2">
              <Check className="h-4 w-4 shrink-0" />
              <span>{marketDayBulkMsg}</span>
            </div>
          )}

          {(isAdmin || isAppOwner) && (() => {
            const customDays = MARKET_DAYS.filter((d) =>
              Boolean((marketDayPictures[d] || '').trim())
            );
            return (
              <div className="rounded-xl border border-[#D4AF37]/50 bg-[#0A0A0A] text-[#FFFFFF] p-3 flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <button
                    type="button"
                    disabled={customDays.length === 0}
                    onClick={() => setSelectedMarketDays(customDays)}
                    className="h-8 px-3 rounded-lg border border-[#D4AF37] text-[#D4AF37] font-extrabold cursor-pointer hover:bg-[#D4AF37]/10 disabled:opacity-40"
                  >
                    Select custom ({customDays.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedMarketDays([...MARKET_DAYS])}
                    className="h-8 px-3 rounded-lg border border-[#FFFFFF]/30 text-[#FFFFFF] font-bold cursor-pointer hover:border-[#D4AF37]"
                  >
                    Select all (4)
                  </button>
                  <button
                    type="button"
                    disabled={selectedMarketDays.length === 0}
                    onClick={() => setSelectedMarketDays([])}
                    className="h-8 px-3 rounded-lg border border-[#FFFFFF]/25 text-[#F5F5F5] font-bold cursor-pointer disabled:opacity-40"
                  >
                    Clear selection
                  </button>
                  <span className="font-mono text-[#D4AF37] font-bold">
                    {selectedMarketDays.length} selected
                  </span>
                </div>
                <Button
                  type="button"
                  size="sm"
                  disabled={selectedMarketDays.length === 0}
                  onClick={() =>
                    setBulkConfirmState({
                      kind: 'market_days',
                      title: 'Delete Selected Market Day Pictures',
                      description: `Clear custom pictures for ${selectedMarketDays.length} selected market day${
                        selectedMarketDays.length === 1 ? '' : 's'
                      } (${selectedMarketDays.join(', ')}) and restore default photos?`,
                      confirmLabel: `Delete selected pictures (${selectedMarketDays.length})`,
                      ids: selectedMarketDays,
                    })
                  }
                  className="bg-[#DC2626] hover:bg-[#B91C1C] text-[#FFFFFF] font-extrabold text-xs"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete selected pictures ({selectedMarketDays.length})
                </Button>
              </div>
            );
          })()}

          <div className="divide-y divide-[#E5E5E5] dark:divide-[#333333]">
            {MARKET_DAYS.map((day) => {
              const savedCustom = (marketDayPictures[day] || '').trim();
              const pendingDraft = (marketDayDrafts[day] || '').trim();
              const defaultInfo = DEFAULT_MARKET_DAY_PICTURES[day];
              const thumbnailSrc = pendingDraft || savedCustom || defaultInfo.src;
              const dayMarketCount = markets.filter((m) => m.marketDay === day).length;
              const isBusy = marketDayBusy[day];
              const rowMsg = marketDayMsg[day];
              const rowErr = marketDayErr[day];
              const rowNote = marketDayUploadNote[day];
              const isSelectedDay = selectedMarketDays.includes(day);

              return (
                <div
                  key={day}
                  className="py-4 first:pt-1 last:pb-1 space-y-2.5"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5 min-w-0">
                      {(isAdmin || isAppOwner) && (
                        <input
                          type="checkbox"
                          checked={isSelectedDay}
                          onChange={() =>
                            setSelectedMarketDays((prev) =>
                              prev.includes(day)
                                ? prev.filter((d) => d !== day)
                                : [...prev, day]
                            )
                          }
                          aria-label={`Select ${day} market day picture`}
                          className="h-4 w-4 accent-[#D4AF37] cursor-pointer shrink-0"
                        />
                      )}
                      <div className="relative h-20 w-28 sm:h-24 sm:w-32 shrink-0 overflow-hidden rounded-xl border-2 border-[#D4AF37] bg-[#0A0A0A]">
                        <img
                          src={thumbnailSrc}
                          alt={`${day} market card thumbnail`}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                        {pendingDraft && (
                          <span className="absolute top-1 left-1 rounded bg-[#D4AF37] px-1.5 py-0.5 text-[10px] font-extrabold text-[#0A0A0A]">
                            Preview
                          </span>
                        )}
                      </div>

                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base sm:text-lg font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                            {day}
                          </h3>
                          {savedCustom && !pendingDraft && (
                            <span className="rounded bg-[#25D366]/15 border border-[#25D366]/50 px-2 py-0.5 text-[10px] font-bold text-[#15803D] dark:text-[#25D366]">
                              Custom Active
                            </span>
                          )}
                        </div>
                        <p className="text-xs sm:text-sm font-semibold text-[#333333] dark:text-[#F5F5F5]">
                          {dayMarketCount} markets in Southeast
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                      <label className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-lg border-2 border-[#0A0A0A] dark:border-[#D4AF37] bg-[#FFFFFF] dark:bg-[#0A0A0A] text-[#0A0A0A] dark:text-[#FFFFFF] hover:border-[#D4AF37] text-xs sm:text-sm font-extrabold cursor-pointer transition-colors">
                        <Upload className="h-4 w-4 text-[#D4AF37]" />
                        <span>Upload New Picture</span>
                        <input
                          type="file"
                          accept="image/*,.heic,.heif"
                          onChange={(e) => handleMarketDayImageUpload(day, e)}
                          className="sr-only"
                        />
                      </label>

                      <Button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleSaveMarketDayPicture(day)}
                        className="min-h-[44px] px-5 bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 font-extrabold text-xs sm:text-sm"
                      >
                        <Check className="h-4 w-4" />
                        {isBusy ? 'Saving...' : 'Save'}
                      </Button>

                      {pendingDraft && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            setMarketDayDrafts((prev) => ({ ...prev, [day]: '' }));
                            setMarketDayUploadNote((prev) => ({ ...prev, [day]: null }));
                          }}
                          className="min-h-[44px] px-3 rounded-lg border border-[#333333] text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF] hover:border-[#D4AF37] cursor-pointer disabled:opacity-50"
                        >
                          Cancel
                        </button>
                      )}

                      {savedCustom && !pendingDraft && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleResetMarketDayPicture(day)}
                          className="min-h-[44px] px-3 rounded-lg border border-[#333333] text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF] hover:border-[#D4AF37] cursor-pointer disabled:opacity-50"
                        >
                          Restore Default
                        </button>
                      )}
                    </div>
                  </div>

                  {rowNote && (
                    <p className="text-xs font-semibold text-[#D4AF37]">{rowNote}</p>
                  )}
                  {rowErr && (
                    <div
                      role="alert"
                      className="rounded-lg border border-[#DC2626] bg-[#DC2626]/10 px-3 py-2 text-xs font-bold text-[#DC2626] dark:text-[#F87171]"
                    >
                      {rowErr}
                    </div>
                  )}
                  {rowMsg && (
                    <div className="rounded-lg border border-[#25D366] bg-[#25D366]/10 px-3 py-2 text-xs font-semibold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-2">
                      <Check className="h-4 w-4 text-[#25D366] shrink-0" />
                      <span>{rowMsg}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {activeTab === 'banking_kyc' && (
        <div className="space-y-6">
          {kycModerationError && (
            <div
              role="alert"
              className="rounded-xl border border-[#DC2626] bg-[#DC2626]/10 px-4 py-3 text-xs font-bold text-[#DC2626] dark:text-[#FCA5A5]"
            >
              {kycModerationError}
            </div>
          )}
          {kycModerationMsg && (
            <div className="rounded-xl border border-[#16A34A] bg-[#F0FDF4] dark:bg-[#16A34A]/15 px-4 py-3 text-xs font-bold text-[#15803D] dark:text-[#4ADE80] flex items-center gap-2">
              <Check className="h-4 w-4 shrink-0" />
              <span>{kycModerationMsg}</span>
            </div>
          )}

          {/* Non-destructive Archive / Status Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { id: 'all', label: `Active View (${activeKycSubmissions.length})` },
                  {
                    id: 'pending',
                    label: `Pending (${activeKycSubmissions.filter((r) => r.status === 'pending').length})`,
                  },
                  {
                    id: 'completed',
                    label: `Verified (${activeKycSubmissions.filter((r) => r.status === 'verified').length})`,
                  },
                  {
                    id: 'rejected',
                    label: `Rejected (${activeKycSubmissions.filter((r) => r.status === 'rejected').length})`,
                  },
                  {
                    id: 'archived',
                    label: `Archived (${archivedKycSubmissions.length + archivedBankInquiries.length + archivedLoanApps.length})`,
                  },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setKycFilter(opt.id)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer transition-colors ${
                    kycFilter === opt.id
                      ? 'bg-[#D4AF37] text-[#0A0A0A]'
                      : 'bg-[#F5F5F5] dark:bg-[#333333] text-[#333333] dark:text-[#F5F5F5]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            {kycFilter !== 'archived' &&
              activeKycSubmissions.some((r) => r.status === 'verified' || r.status === 'rejected') && (
                <button
                  type="button"
                  disabled={kycArchiveBusyId !== null}
                  onClick={async () => {
                    const doneIds = activeKycSubmissions
                      .filter((r) => r.status === 'verified' || r.status === 'rejected')
                      .map((r) => r.vendorId);
                    if (doneIds.length === 0) return;
                    setKycArchiveBusyId('bulk');
                    setKycModerationError(null);
                    try {
                      await setRecordsArchived('kyc', doneIds, true);
                      setKycModerationMsg(
                        `Archived ${doneIds.length} reviewed KYC record${doneIds.length === 1 ? '' : 's'} (non-destructive).`
                      );
                    } catch (err) {
                      setKycModerationError(
                        err instanceof Error ? err.message : 'Unable to archive KYC records.'
                      );
                    } finally {
                      setKycArchiveBusyId(null);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-[#D4AF37]/60 text-xs font-extrabold text-[#0A0A0A] dark:text-[#D4AF37] hover:bg-[#D4AF37]/10 cursor-pointer disabled:opacity-50"
                >
                  <Archive className="h-3.5 w-3.5" />
                  Archive reviewed KYC
                </button>
              )}
          </div>

          {/* Vendor KYC Submissions */}
          <Card className="p-5 sm:p-6 border border-[#E5E7EB] dark:border-[#262626] bg-[#FFFFFF] dark:bg-[#111111] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-2">
                  <BadgeCheck className="h-5 w-5 text-[#16A34A]" />
                  Vendor KYC Verification Records ({filteredKycSubmissions.length})
                </h2>
                <p className="text-xs text-[#4B5563] dark:text-[#9CA3AF]">
                  Review masked NIN (last 4 digits), stall photo uploads, and phone verification status. KYC records are never hard-deleted — use Archive to clean up active view.
                </p>
              </div>
              <span className="text-xs font-bold text-[#16A34A]">
                Verified Vendors: {platformAnalytics.verifiedVendorsCount}
              </span>
            </div>

            {filteredKycSubmissions.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[#D1D5DB] dark:border-[#333333] p-6 text-center text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                No vendor KYC records in this filter.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredKycSubmissions.map((rec) => {
                  const isRecArchived = isKycArchived(rec.vendorId, rec.archived);
                  return (
                    <div
                      key={rec.vendorId}
                      className="rounded-xl border border-[#E5E7EB] dark:border-[#262626] bg-[#F9FAFB] dark:bg-[#0A0A0A] p-4 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          {rec.shopPhotoUrl ? (
                            <img
                              src={rec.shopPhotoUrl}
                              alt={rec.stallName || rec.vendorName}
                              className="h-12 w-12 rounded-lg object-cover border border-[#E5E7EB] dark:border-[#333333] shrink-0"
                            />
                          ) : (
                            <div className="h-12 w-12 rounded-lg bg-[#E5E7EB] dark:bg-[#262626] flex items-center justify-center shrink-0">
                              <Store className="h-5 w-5 text-[#6B7280]" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="text-sm font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] truncate">
                              {rec.stallName || rec.vendorName}
                            </p>
                            <p className="text-[11px] text-[#4B5563] dark:text-[#9CA3AF] truncate">
                              {rec.vendorName} · {rec.phone}
                            </p>
                            <p className="text-[11px] font-mono font-bold text-[#15803D] dark:text-[#4ADE80] mt-0.5">
                              NIN ****{rec.ninLast4} · Phone {rec.phoneVerified ? 'Verified' : 'Unverified'}
                            </p>
                          </div>
                        </div>
                        {rec.status === 'verified' ? (
                          <VerifiedVendorBadge compact />
                        ) : (
                          <span className="text-[11px] font-extrabold uppercase text-[#D97706]">
                            {rec.status}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[#E5E7EB] dark:border-[#262626]">
                        {rec.status !== 'verified' && (
                          <Button
                            type="button"
                            size="sm"
                            disabled={kycBusyVendorId === rec.vendorId}
                            onClick={async () => {
                              setKycModerationError(null);
                              setKycModerationMsg(null);
                              setKycBusyVendorId(rec.vendorId);
                              try {
                                await adminReviewVendorKyc(rec.vendorId, 'verified');
                                setKycModerationMsg(`Verified KYC badge approved for ${rec.stallName || rec.vendorName}.`);
                              } catch (err) {
                                setKycModerationError(err instanceof Error ? err.message : 'Unable to verify KYC.');
                              } finally {
                                setKycBusyVendorId(null);
                              }
                            }}
                            className="bg-[#16A34A] hover:bg-[#15803D] text-[#FFFFFF] font-extrabold text-xs"
                          >
                            Approve Verified Badge
                          </Button>
                        )}
                        {rec.status !== 'rejected' && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={kycBusyVendorId === rec.vendorId}
                            onClick={async () => {
                              setKycModerationError(null);
                              setKycModerationMsg(null);
                              setKycBusyVendorId(rec.vendorId);
                              try {
                                await adminReviewVendorKyc(
                                  rec.vendorId,
                                  'rejected',
                                  'Please re-upload clearer shop photo or valid NIN'
                                );
                                setKycModerationMsg(`KYC revoked/rejected for ${rec.stallName || rec.vendorName}.`);
                              } catch (err) {
                                setKycModerationError(err instanceof Error ? err.message : 'Unable to reject KYC.');
                              } finally {
                                setKycBusyVendorId(null);
                              }
                            }}
                            className="border-[#DC2626]/40 text-[#DC2626] hover:bg-[#DC2626]/10 font-bold text-xs"
                          >
                            Revoke / Reject
                          </Button>
                        )}
                        {(isAdmin || isAppOwner) && (
                          <button
                            type="button"
                            disabled={kycArchiveBusyId === rec.vendorId}
                            onClick={async () => {
                              setKycArchiveBusyId(rec.vendorId);
                              setKycModerationError(null);
                              try {
                                await setRecordsArchived('kyc', [rec.vendorId], !isRecArchived);
                              } catch (err) {
                                setKycModerationError(
                                  err instanceof Error ? err.message : 'Unable to update archive status.'
                                );
                              } finally {
                                setKycArchiveBusyId(null);
                              }
                            }}
                            className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-[#333333]/30 text-xs font-bold text-[#0A0A0A] dark:text-[#F5F5F5] hover:border-[#D4AF37] cursor-pointer disabled:opacity-50"
                          >
                            {isRecArchived ? (
                              <>
                                <ArchiveRestore className="h-3.5 w-3.5 text-[#D4AF37]" />
                                Unarchive
                              </>
                            ) : (
                              <>
                                <Archive className="h-3.5 w-3.5" />
                                Archive
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          {/* Bank Partner Inquiries + Vendor Loan Applications */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card className="p-5 sm:p-6 border border-[#E5E7EB] dark:border-[#262626] bg-[#FFFFFF] dark:bg-[#111111] space-y-4">
              <h3 className="text-base font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-2">
                <Landmark className="h-4 w-4 text-[#16A34A]" />
                Partner Bank Inquiries ({displayedBankInquiries.length})
              </h3>
              {displayedBankInquiries.length === 0 ? (
                <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                  No bank inquiries in this filter.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {displayedBankInquiries.map((inq) => {
                    const key = `inq_${inq.id}`;
                    const archived = isKycArchived(key, inq.archived);
                    return (
                      <div
                        key={inq.id}
                        className="rounded-lg border border-[#E5E7EB] dark:border-[#262626] bg-[#F9FAFB] dark:bg-[#0A0A0A] p-3 text-xs space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                            {inq.bankName}
                          </span>
                          <span className="font-bold text-[#16A34A]">{inq.interest}</span>
                        </div>
                        <p className="text-[#4B5563] dark:text-[#9CA3AF]">
                          {inq.contactPerson} · {inq.email}
                        </p>
                        {inq.notes && (
                          <p className="text-[#374151] dark:text-[#D1D5DB] pt-1 border-t border-[#E5E7EB] dark:border-[#262626]">
                            {inq.notes}
                          </p>
                        )}
                        {(isAdmin || isAppOwner) && (
                          <div className="flex justify-end pt-1">
                            <button
                              type="button"
                              disabled={kycArchiveBusyId === key}
                              onClick={async () => {
                                setKycArchiveBusyId(key);
                                try {
                                  await setRecordsArchived('kyc', [key], !archived);
                                } finally {
                                  setKycArchiveBusyId(null);
                                }
                              }}
                              className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0A0A0A] dark:text-[#D4AF37] hover:underline cursor-pointer"
                            >
                              {archived ? (
                                <>
                                  <ArchiveRestore className="h-3 w-3" />
                                  Unarchive
                                </>
                              ) : (
                                <>
                                  <Archive className="h-3 w-3" />
                                  Archive
                                </>
                              )}
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>

            <Card className="p-5 sm:p-6 border border-[#E5E7EB] dark:border-[#262626] bg-[#FFFFFF] dark:bg-[#111111] space-y-4">
              <h3 className="text-base font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-[#16A34A]" />
                Verified Vendor Loan Applications ({displayedLoanApps.length})
              </h3>
              {displayedLoanApps.length === 0 ? (
                <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                  No vendor working-capital loan applications in this filter.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {displayedLoanApps.map((app) => {
                    const key = `loan_${app.id}`;
                    const archived = isKycArchived(key, app.archived);
                    return (
                      <div
                        key={app.id}
                        className="rounded-lg border border-[#E5E7EB] dark:border-[#262626] bg-[#F9FAFB] dark:bg-[#0A0A0A] p-3 text-xs space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                            {app.stallName || app.vendorName}
                          </span>
                          <span className="font-mono font-extrabold text-[#16A34A] tabular-nums">
                            {formatNaira(app.requestedAmountNaira)}
                          </span>
                        </div>
                        <p className="text-[#4B5563] dark:text-[#9CA3AF]">
                          {app.phone} · Term: {app.repaymentMonths} months · Monthly Sales:{' '}
                          {formatNaira(app.monthlySalesNaira)}
                        </p>
                        <p className="text-[#374151] dark:text-[#D1D5DB]">
                          Purpose: {app.purpose}
                        </p>
                        {(isAdmin || isAppOwner) && (
                          <div className="flex justify-end pt-1">
                            <button
                              type="button"
                              disabled={kycArchiveBusyId === key}
                              onClick={async () => {
                                setKycArchiveBusyId(key);
                                try {
                                  await setRecordsArchived('kyc', [key], !archived);
                                } finally {
                                  setKycArchiveBusyId(null);
                                }
                              }}
                              className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0A0A0A] dark:text-[#D4AF37] hover:underline cursor-pointer"
                            >
                              {archived ? (
                                <>
                                  <ArchiveRestore className="h-3 w-3" />
                                  Unarchive
                                </>
                              ) : (
                                <>
                                  <Archive className="h-3 w-3" />
                                  Archive
                                </>
                              )}
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          </div>
        </div>
      )}

      {isAdmin && activeTab === 'notifications' && <AdminNotificationsTab />}

      {activeTab === 'security' && (
        <AdminSecurityPanel
          adminName={activeAdminAccount?.displayName || user?.displayName || 'Admin'}
        />
      )}

      {activeTab === 'trash' && <AdminTrashBin />}

      {isAdmin && activeTab === 'settings' && (
        <div className="space-y-6">
          {settingsError && (
            <div
              role="alert"
              className="rounded-xl border border-[#DC2626] bg-[#DC2626]/10 px-4 py-3 text-sm font-bold text-[#DC2626] dark:text-[#F87171]"
            >
              {settingsError}
            </div>
          )}
          {settingsMsg && (
            <div className="rounded-xl border border-[#D4AF37] bg-[#D4AF37]/15 px-4 py-3 text-sm font-semibold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-2">
              <Check className="h-4 w-4 text-[#D4AF37]" />
              {settingsMsg}
            </div>
          )}

          {isAdmin && <AdminPushSettingsCard />}

          <Card className="p-4 sm:p-6 space-y-5 border-2 border-[#D4AF37]">
            <div className="pb-3 border-b border-[#F5F5F5] dark:border-[#333333]">
              <h2 className="text-lg font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-[#D4AF37]" />
                Homepage Trending Hero
              </h2>
              <p className="text-xs text-[#333333] dark:text-[#F5F5F5] mt-0.5">
                Customize the Homepage Trending Title, Description, and Picture side-by-side. Leave blank to keep automatic live market price-drop updates and matching item photos.
              </p>
            </div>

            {trendingHeroError && (
              <div
                role="alert"
                className="rounded-xl border border-[#DC2626] bg-[#DC2626]/10 px-4 py-3 text-sm font-bold text-[#DC2626] dark:text-[#F87171]"
              >
                {trendingHeroError}
              </div>
            )}
            {trendingHeroMsg && (
              <div className="rounded-xl border border-[#D4AF37] bg-[#D4AF37]/15 px-4 py-3 text-sm font-semibold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-2">
                <Check className="h-4 w-4 text-[#D4AF37]" />
                {trendingHeroMsg}
              </div>
            )}

            <form onSubmit={handleSaveTrendingHero} className="space-y-4">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
                <div className="lg:col-span-7 space-y-3">
                  <div className="space-y-1.5">
                    <label className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] block">
                      Trending Title (Optional)
                    </label>
                    <Input
                      maxLength={120}
                      value={trendingTitleDraft}
                      onChange={(e) => setTrendingTitleDraft(e.target.value)}
                      placeholder="e.g. Tomatoes price dropped in Enugu"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] block">
                      Trending Description (Optional)
                    </label>
                    <textarea
                      rows={3}
                      maxLength={320}
                      value={trendingDescDraft}
                      onChange={(e) => setTrendingDescDraft(e.target.value)}
                      placeholder="e.g. Now ₦1,500/paint at Ogbete Main Market (down 18% from ₦1,830)."
                      className="w-full rounded-lg border-2 border-[#E5E5E5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#0A0A0A] px-3 py-2 text-sm text-[#0A0A0A] dark:text-[#FFFFFF] focus:border-[#D4AF37] focus:outline-none"
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] block">
                      Trending Picture (Upload or Pick Item Preset)
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex items-center gap-2 h-10 px-4 rounded-lg bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 text-xs font-extrabold cursor-pointer transition-colors">
                        <Upload className="h-3.5 w-3.5" />
                        <span>Upload Picture</span>
                        <input
                          type="file"
                          accept="image/*,.heic,.heif"
                          onChange={handleTrendingImageUpload}
                          className="sr-only"
                        />
                      </label>
                      {trendingImageDraft && (
                        <button
                          type="button"
                          onClick={() => setTrendingImageDraft('')}
                          className="inline-flex items-center gap-1 h-10 px-3 rounded-lg border border-[#333333] text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF] hover:border-[#D4AF37] cursor-pointer"
                        >
                          Use Auto Item Photo
                        </button>
                      )}
                    </div>
                    {trendingUploadStatus && (
                      <p className="text-xs font-semibold text-[#D4AF37]">{trendingUploadStatus}</p>
                    )}

                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {TRENDING_IMAGE_PRESETS.map((preset) => {
                        const isSelected = trendingImageDraft === preset.imageUrl;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => setTrendingImageDraft(preset.imageUrl)}
                            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                              isSelected
                                ? 'bg-[#D4AF37] text-[#0A0A0A] border-[#D4AF37]'
                                : 'bg-[#F5F5F5] dark:bg-[#141414] text-[#0A0A0A] dark:text-[#FFFFFF] border-[#E5E5E5] dark:border-[#333333] hover:border-[#D4AF37]'
                            }`}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-5 flex flex-col justify-between rounded-xl border border-[#E5E5E5] dark:border-[#333333] bg-[#F8F8F8] dark:bg-[#111111] p-3.5 space-y-3">
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#D4AF37]">
                    Live Trending Card Preview
                  </p>
                  <div className="relative h-44 w-full overflow-hidden rounded-xl border-2 border-[#D4AF37] bg-[#0A0A0A]">
                    <img
                      src={
                        trendingImageDraft ||
                        getTrendingItemImage(trendingTitleDraft || 'Tomatoes')
                      }
                      alt={trendingTitleDraft || 'Trending Market Item'}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] line-clamp-1">
                      {trendingTitleDraft.trim() || 'Tomatoes price dropped in Enugu (Auto Live)'}
                    </p>
                    <p className="text-[11px] text-[#333333] dark:text-[#F5F5F5]/80 line-clamp-2">
                      {trendingDescDraft.trim() ||
                        'Automatic live price drop description from active Southeast stalls.'}
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Button type="submit" disabled={trendingHeroBusy} className="h-11 px-6 font-extrabold">
                  <Check className="h-4 w-4" />
                  {trendingHeroBusy ? 'Saving...' : 'Save Trending Hero'}
                </Button>
                <button
                  type="button"
                  disabled={trendingHeroBusy}
                  onClick={handleResetTrendingHero}
                  className="inline-flex items-center gap-1.5 h-11 px-4 rounded-lg border border-[#333333] text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF] hover:border-[#D4AF37] cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Reset to Auto Live
                </button>
              </div>
            </form>
          </Card>

          <Card className="p-4 sm:p-6 space-y-5 border-2 border-[#D4AF37]">
            <div className="pb-3 border-b border-[#F5F5F5] dark:border-[#333333]">
              <h2 className="text-lg font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-2">
                <Settings className="h-5 w-5 text-[#D4AF37]" />
                Payment Settings
              </h2>
              <p className="text-xs text-[#333333] dark:text-[#F5F5F5] mt-0.5">
                Configure bank transfer details shown after vendors click &ldquo;Click to Reveal Account Details&rdquo;, and optionally add a Paystack Public Key for instant card/transfer payments.
              </p>
            </div>

            <form onSubmit={handleSavePaymentSettings} className="space-y-4 max-w-xl">
              <div className="space-y-1.5">
                <label className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] block">
                  Bank Name
                </label>
                <Input
                  required
                  value={bankNameDraft}
                  onChange={(e) => setBankNameDraft(e.target.value)}
                  placeholder="e.g. UBA"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] block">
                    Account Name
                  </label>
                  <Input
                    required
                    value={accountNameDraft}
                    onChange={(e) => setAccountNameDraft(e.target.value)}
                    placeholder="e.g. Ego Ole"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] block">
                    Account Number
                  </label>
                  <Input
                    required
                    inputMode="numeric"
                    maxLength={12}
                    value={accountNumberDraft}
                    onChange={(e) => setAccountNumberDraft(cleanDigits(e.target.value).slice(0, 12))}
                    placeholder="2087484005"
                    className="font-mono"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] block">
                  Paystack Public Key (Optional — for instant Paystack card/transfer checkout)
                </label>
                <Input
                  value={paystackKeyDraft}
                  onChange={(e) => setPaystackKeyDraft(e.target.value)}
                  placeholder="pk_live_... or pk_test_..."
                  className="font-mono text-xs"
                />
                <p className="text-[11px] text-[#333333] dark:text-[#F5F5F5]">
                  Stored directly in your Admin Payment Settings (no environment variables needed).
                </p>
              </div>

              <div className="rounded-xl bg-[#0A0A0A] text-[#FFFFFF] p-4 border border-[#D4AF37]/50 space-y-1">
                <p className="text-[11px] uppercase tracking-wider font-bold text-[#D4AF37]">
                  Live Vendor Reveal Preview
                </p>
                <p className="text-sm font-extrabold">
                  {bankNameDraft || paymentSettings.bankName} ·{' '}
                  <span className="font-mono text-[#D4AF37]">
                    {accountNumberDraft || paymentSettings.accountNumber}
                  </span>{' '}
                  · {accountNameDraft || paymentSettings.accountName}
                </p>
              </div>

              <Button type="submit" disabled={settingsBusy} className="h-11 px-6 font-extrabold">
                <Check className="h-4 w-4" />
                {settingsBusy ? 'Saving...' : 'Save Payment Settings'}
              </Button>
            </form>
          </Card>

          {/* Manage Admins Section */}
          <Card className="p-4 sm:p-6 space-y-6 border-2 border-[#D4AF37]">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-[#F5F5F5] dark:border-[#333333]">
              <div>
                <h2 className="text-lg font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-2">
                  <Users className="h-5 w-5 text-[#D4AF37]" />
                  Manage Admins
                </h2>
                <p className="text-xs text-[#333333] dark:text-[#F5F5F5] mt-0.5">
                  Add admins instantly by Phone Number + Password (works even without Google Auth or Email Invite), or send a 24-hour Email Invite.
                </p>
              </div>

              {isAdmin ? (
                <div className="grid grid-cols-1 sm:flex sm:items-center gap-2.5 w-full sm:w-auto shrink-0">
                  <Button
                    type="button"
                    onClick={() => {
                      setPhoneAdminSuccess(null);
                      setPhoneAdminError(null);
                      setShowPhoneAdminModal(true);
                    }}
                    className="w-full sm:w-auto min-h-[44px] h-11 px-4 bg-[#0A0A0A] text-[#D4AF37] border-2 border-[#D4AF37] font-extrabold hover:bg-[#0A0A0A]/90 shrink-0 text-sm"
                  >
                    <Phone className="h-4 w-4 mr-1.5" />
                    Add Admin by Phone
                  </Button>
                  <Button
                    type="button"
                    onClick={() => {
                      setInviteSuccessData(null);
                      setInviteError(null);
                      setShowInviteModal(true);
                    }}
                    className="w-full sm:w-auto min-h-[44px] h-11 px-4 bg-[#D4AF37] text-[#0A0A0A] font-extrabold hover:bg-[#D4AF37]/90 shrink-0 text-sm"
                  >
                    <UserPlus className="h-4 w-4 mr-1.5" />
                    Invite by Email
                  </Button>
                </div>
              ) : (
                <div className="rounded-lg bg-[#333333]/10 dark:bg-[#333333]/30 px-3 py-1.5 text-xs font-semibold text-[#666666] dark:text-[#AAAAAA] flex items-center gap-1.5">
                  <Shield className="h-3.5 w-3.5 text-[#D4AF37]" />
                  <span>Only Owner/Admin can add or invite admins</span>
                </div>
              )}
            </div>

            {adminAcctError && (
              <div
                role="alert"
                className="rounded-xl border-2 border-[#DC2626] bg-[#DC2626]/10 px-4 py-3 text-xs sm:text-sm font-bold text-[#DC2626]"
              >
                {adminAcctError}
              </div>
            )}
            {adminAcctMsg && (
              <div
                role="status"
                className="rounded-xl border-2 border-[#D4AF37] bg-[#D4AF37]/15 px-4 py-3 text-xs sm:text-sm font-bold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-2"
              >
                <Check className="h-4 w-4 text-[#D4AF37] shrink-0" />
                <span>{adminAcctMsg}</span>
              </div>
            )}

            {!hasVerifiedSupabaseGoogle && (
              <div className="rounded-xl border border-[#D4AF37]/60 bg-[#D4AF37]/10 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <p className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                    Phone, Email &amp; Invite Admin Actions Ready
                  </p>
                  <p className="text-xs text-[#333333] dark:text-[#F5F5F5]/80">
                    Optionally link or switch to your Google Owner session below.
                  </p>
                </div>
                <Button
                  type="button"
                  disabled={googleVerifyBusy}
                  onClick={handleVerifyGoogleSession}
                  className="bg-[#0A0A0A] text-[#D4AF37] hover:bg-[#0A0A0A]/90 font-extrabold text-xs h-9 px-4 shrink-0 border border-[#D4AF37]"
                >
                  <ShieldCheck className="h-4 w-4 mr-1.5" />
                  {googleVerifyBusy ? 'Signing in...' : 'Sign in with Google'}
                </Button>
              </div>
            )}

            {/* List of Admins & Invites */}
            <div className="space-y-3">
              <div className="hidden sm:grid sm:grid-cols-12 gap-3 px-4 py-2 text-[11px] font-extrabold uppercase tracking-wider text-[#666666] dark:text-[#AAAAAA] bg-[#F5F5F5] dark:bg-[#1C1C1C] rounded-lg">
                <div className="sm:col-span-4">Administrator / Contact</div>
                <div className="sm:col-span-3">Type / Date Added</div>
                <div className="sm:col-span-2">Status</div>
                <div className="sm:col-span-3 text-right">Actions</div>
              </div>

              <div className="divide-y divide-[#E5E5E5] dark:divide-[#262626]">
                {managedAdmins.map((admin) => {
                  const isOwnerAccount = admin.isOwner || admin.email.toLowerCase() === SUPER_ADMIN_EMAIL;
                  const isPending = admin.status === 'pending';
                  const isExpired = admin.status === 'expired';
                  const isPhoneAdminRow = admin.accountType === 'phone';
                  const isCurrentPhoneSession = isPhoneAdminRow && currentVendor?.id === admin.id;
                  const inviteKey = admin.inviteToken || admin.id;
                  const resolvedCode = resolveInviteCode({
                    inviteCode: admin.inviteCode,
                    token: admin.inviteToken,
                    id: admin.id,
                    email: admin.email,
                  });
                  const isCodeRevealed = Boolean(
                    revealedInviteCodes[inviteKey] || revealedInviteCodes[admin.id]
                  );

                  return (
                    <div
                      key={admin.id}
                      className="py-3 px-3 sm:px-4 rounded-xl space-y-3 hover:bg-[#F9F9F9] dark:hover:bg-[#161616] transition-colors"
                    >
                      <div className="flex flex-col sm:grid sm:grid-cols-12 gap-3 items-start sm:items-center">
                        {/* Name & Email/Phone */}
                        <div className="sm:col-span-4 min-w-0 w-full">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="text-sm font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] truncate">
                              {admin.displayName}
                            </p>
                            {isOwnerAccount && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-[#D4AF37] text-[#0A0A0A] shrink-0">
                                Owner
                              </span>
                            )}
                            {isPhoneAdminRow && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-[#0A0A0A] text-[#D4AF37] border border-[#D4AF37]/60 shrink-0">
                                Phone Admin
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[#666666] dark:text-[#AAAAAA] font-mono truncate">
                            {isPhoneAdminRow ? admin.phone || admin.email : admin.email}
                          </p>
                        </div>

                        {/* Date */}
                        <div className="sm:col-span-3 text-xs text-[#333333] dark:text-[#F5F5F5]/80 flex items-center gap-1.5">
                          {isPhoneAdminRow ? (
                            <Phone className="h-3.5 w-3.5 text-[#D4AF37] shrink-0" />
                          ) : (
                            <Clock className="h-3.5 w-3.5 text-[#D4AF37] shrink-0" />
                          )}
                          <span>{admin.dateAdded}</span>
                        </div>

                        {/* Status */}
                        <div className="sm:col-span-2">
                          {admin.status === 'active' && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-[#25D366]/15 text-[#25D366] border border-[#25D366]/30">
                              <Check className="h-3 w-3" /> Active
                            </span>
                          )}
                          {admin.status === 'pending' && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-[#D4AF37]/15 text-[#D4AF37] border border-[#D4AF37]/30">
                              <Clock className="h-3 w-3" /> Pending
                            </span>
                          )}
                          {admin.status === 'expired' && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-[#DC2626]/15 text-[#DC2626] border border-[#DC2626]/30">
                              Expired
                            </span>
                          )}
                          {admin.status === 'revoked' && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-[#DC2626]/15 text-[#DC2626] border border-[#DC2626]/30">
                              {isPhoneAdminRow ? 'Suspended' : 'Revoked'}
                            </span>
                          )}
                        </div>

                        {/* Actions */}
                        <div className="sm:col-span-3 w-full flex items-center justify-start sm:justify-end gap-2 flex-wrap">
                          {isOwnerAccount ? (
                            <span className="text-xs font-semibold text-[#888888] italic">
                              Owner Account
                            </span>
                          ) : isPhoneAdminRow ? (
                            isCurrentPhoneSession ? (
                              <span className="text-xs font-semibold text-[#25D366]">
                                Current Session
                              </span>
                            ) : isAdmin ? (
                              <Button
                                type="button"
                                disabled={phoneAdminActionBusyId === admin.id}
                                onClick={() => setAdminToRemove(admin)}
                                variant="outline"
                                className="border-[#DC2626] text-[#DC2626] hover:bg-[#DC2626]/10 text-xs font-extrabold h-8 px-3"
                              >
                                Remove Admin
                              </Button>
                            ) : (
                              <span className="text-xs text-[#888888]">Protected</span>
                            )
                          ) : isPending || isExpired ? (
                            <>
                              {admin.inviteToken && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setRevealedInviteCodes((prev) => ({
                                        ...prev,
                                        [inviteKey]: !isCodeRevealed,
                                      }))
                                    }
                                    className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border-2 border-[#D4AF37] bg-[#0A0A0A] text-[#D4AF37] hover:bg-[#1A1A1A] text-xs font-extrabold cursor-pointer"
                                    title="Show 6-digit Admin Invite Code"
                                  >
                                    {isCodeRevealed ? (
                                      <>
                                        <EyeOff className="h-3.5 w-3.5" />
                                        <span>HIDE CODE</span>
                                      </>
                                    ) : (
                                      <>
                                        <Eye className="h-3.5 w-3.5" />
                                        <span>SHOW CODE</span>
                                      </>
                                    )}
                                  </button>

                                  <button
                                    type="button"
                                    disabled={resendBusyToken === inviteKey}
                                    onClick={() => void handleResendInviteCode(admin)}
                                    className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-[#3B82F6] bg-[#3B82F6]/10 text-[#1D4ED8] dark:text-[#60A5FA] hover:bg-[#3B82F6]/20 text-xs font-extrabold cursor-pointer disabled:opacity-50"
                                    title="Generate a fresh 6-digit Admin Code"
                                  >
                                    <RefreshCw className={`h-3.5 w-3.5 ${resendBusyToken === inviteKey ? 'animate-spin' : ''}`} />
                                    <span>{resendBusyToken === inviteKey ? 'Generating...' : 'Resend Code'}</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleCopyInviteLink({
                                        token: admin.inviteToken!,
                                        email: admin.email,
                                        name: admin.displayName,
                                        inviteCode: resolvedCode,
                                      })
                                    }
                                    className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-[#D4AF37] bg-[#D4AF37]/10 text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] hover:bg-[#D4AF37]/20 cursor-pointer"
                                    title="Copy Invite Link & 6-Digit Code"
                                  >
                                    {copiedInviteToken === admin.inviteToken ? (
                                      <>
                                        <Check className="h-3.5 w-3.5 text-[#25D366]" />
                                        <span className="text-[#25D366]">Copied Link + Code</span>
                                      </>
                                    ) : (
                                      <>
                                        <Copy className="h-3.5 w-3.5 text-[#D4AF37]" />
                                        <span>Copy Link</span>
                                      </>
                                    )}
                                  </button>

                                  <a
                                    href={buildAdminInviteWhatsAppUrl({
                                      name: admin.displayName,
                                      email: admin.email,
                                      token: admin.inviteToken,
                                      inviteCode: resolvedCode,
                                    })}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-[#25D366] text-[#FFFFFF] text-xs font-extrabold hover:bg-[#25D366]/90"
                                    title="Share Invite & Admin Code via WhatsApp"
                                  >
                                    <MessageCircle className="h-3.5 w-3.5" />
                                    <span>WhatsApp</span>
                                  </a>
                                </>
                              )}

                              {isAdmin && admin.inviteToken && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => setAdminToRemove(admin)}
                                    className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-[#DC2626] text-[#DC2626] hover:bg-[#DC2626]/10 text-xs font-extrabold cursor-pointer"
                                    title="Revoke Invite"
                                  >
                                    <span>Revoke</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={inviteDeleteBusyToken === admin.inviteToken}
                                    onClick={() => handleDeleteInviteRow(admin.inviteToken!, admin.email)}
                                    className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-[#DC2626] text-[#FFFFFF] hover:bg-[#DC2626]/90 text-xs font-extrabold cursor-pointer disabled:opacity-50"
                                    title="Delete Invite Document"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                    <span>{inviteDeleteBusyToken === admin.inviteToken ? '...' : 'Delete'}</span>
                                  </button>
                                </>
                              )}
                            </>
                          ) : (
                            isAppOwner ? (
                              <Button
                                type="button"
                                onClick={() => setAdminToRemove(admin)}
                                variant="outline"
                                className="border-[#DC2626] text-[#DC2626] hover:bg-[#DC2626]/10 text-xs font-extrabold h-8 px-3"
                              >
                                <Trash2 className="h-3.5 w-3.5 mr-1" />
                                Remove
                              </Button>
                            ) : (
                              <span className="text-xs text-[#888888]">Protected</span>
                            )
                          )}
                        </div>
                      </div>

                      {/* Revealed 6-Digit Invite Code Panel under Pending Admin */}
                      {(isPending || isExpired) && isCodeRevealed && (
                        <div className="rounded-xl border-2 border-[#D4AF37] bg-[#0A0A0A] text-[#FFFFFF] p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="space-y-1">
                            <p className="text-[11px] font-bold uppercase tracking-wider text-[#D4AF37]">
                              Admin Approval Code for {admin.displayName}
                            </p>
                            <div className="flex flex-wrap items-center gap-2.5">
                              <span className="font-mono text-2xl sm:text-3xl font-black tracking-[0.25em] text-[#FFFFFF] bg-[#1A1A1A] px-3 py-1 rounded-lg border border-[#D4AF37]/50">
                                {resolvedCode}
                              </span>
                              <button
                                type="button"
                                onClick={() => void handleCopyInviteCode(inviteKey, resolvedCode)}
                                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-[#D4AF37] text-[#0A0A0A] text-xs font-extrabold hover:bg-[#D4AF37]/90 cursor-pointer"
                              >
                                {copiedInviteCodeKey === inviteKey ? (
                                  <>
                                    <Check className="h-3.5 w-3.5" />
                                    <span>Copied!</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="h-3.5 w-3.5" />
                                    <span>Copy Code</span>
                                  </>
                                )}
                              </button>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 rounded-lg border border-amber-500/50 bg-amber-500/15 px-3 py-1.5 text-xs font-extrabold text-amber-300 shrink-0">
                            <Clock className="h-3.5 w-3.5 shrink-0" />
                            <span>Code expires in 24 hours</span>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </Card>

          <Card className="p-4 sm:p-6 space-y-5 border-2 border-[#0A0A0A] dark:border-[#D4AF37]">
            <div className="pb-3 border-b border-[#F5F5F5] dark:border-[#333333]">
              <h2 className="text-lg font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-2">
                <KeyRound className="h-5 w-5 text-[#D4AF37]" />
                Admin Email &amp; Recovery
              </h2>
              <p className="text-xs text-[#333333] dark:text-[#F5F5F5] mt-0.5">
                View your stored Admin Email or add/reset an Email &amp; Password admin login. Existing accounts and marketplace data stay untouched.
              </p>
            </div>

            <div className="rounded-xl bg-[#0A0A0A] text-[#FFFFFF] p-4 border border-[#D4AF37]/50 space-y-1">
              <p className="text-[11px] uppercase tracking-wider font-bold text-[#D4AF37]">
                Current Admin Email Stored
              </p>
              <p className="text-sm font-mono font-extrabold break-all">
                {adminEmailInfo.currentAdminEmail}
              </p>
              <p className="text-[11px] text-[#F5F5F5]/75">
                Passwords are encrypted and never shown.
              </p>
            </div>

            {adminAcctError && (
              <div
                role="alert"
                className="rounded-xl border-2 border-[#DC2626] bg-[#DC2626]/10 px-4 py-3 text-sm font-bold text-[#DC2626]"
              >
                {adminAcctError}
              </div>
            )}
            {adminAcctMsg && (
              <div className="rounded-xl border border-[#D4AF37] bg-[#D4AF37]/15 px-4 py-3 text-sm font-semibold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-2">
                <Check className="h-4 w-4 text-[#D4AF37]" />
                {adminAcctMsg}
              </div>
            )}

            <form onSubmit={handleSettingsCreateAdmin} className="space-y-4 max-w-xl">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] block">
                    New Admin Email
                  </label>
                  <Input
                    required
                    type="email"
                    value={settingsNewAdminEmail}
                    onChange={(e) => setSettingsNewAdminEmail(e.target.value)}
                    placeholder="e.g. admin@egooleapp.com.ng"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] block">
                    New Password
                  </label>
                  <div className="relative">
                    <Input
                      required
                      type={showSettingsAdminPassword ? 'text' : 'password'}
                      minLength={6}
                      value={settingsNewAdminPassword}
                      onChange={(e) => setSettingsNewAdminPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      className="pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowSettingsAdminPassword((v) => !v)}
                      aria-label={showSettingsAdminPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#333333] hover:text-[#0A0A0A] dark:text-[#F5F5F5] cursor-pointer"
                    >
                      {showSettingsAdminPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
              </div>
              <Button type="submit" disabled={adminAcctBusy} className="h-11 px-6 font-extrabold">
                <UserPlus className="h-4 w-4" />
                {adminAcctBusy ? 'Saving...' : 'Create New Admin'}
              </Button>
            </form>
          </Card>
        </div>
      )}

      {/* Proof Image Full-Size Preview Dialog */}
      <Dialog
        open={Boolean(previewProofPayment)}
        onOpenChange={(open) => {
          if (!open) setPreviewProofPayment(null);
        }}
      >
        <DialogContent className="p-0 overflow-hidden bg-[#FFFFFF] dark:bg-[#0A0A0A] border-2 border-[#D4AF37] max-w-xl">
          <div className="bg-[#0A0A0A] text-[#FFFFFF] px-5 py-4 border-b border-[#D4AF37]">
            <DialogHeader>
              <DialogTitle className="text-base font-extrabold text-[#FFFFFF]">
                Payment Proof — {previewProofPayment?.vendorName}
              </DialogTitle>
              <DialogDescription className="text-xs text-[#F5F5F5]/80">
                {previewProofPayment
                  ? `${previewProofPayment.planName} · ${formatNaira(previewProofPayment.amount)} · Sender: ${previewProofPayment.senderName || 'N/A'}`
                  : ''}
              </DialogDescription>
            </DialogHeader>
          </div>
          {previewProofPayment?.proofImage && (
            <div className="p-4 space-y-4">
              <div className="rounded-xl overflow-hidden bg-[#0A0A0A] max-h-[65vh] flex items-center justify-center">
                <img
                  src={previewProofPayment.proofImage}
                  alt={`Payment proof from ${previewProofPayment.vendorName}`}
                  className="max-h-[62vh] w-auto object-contain"
                />
              </div>
              {previewProofPayment.status === 'pending' && (
                <div className="flex flex-wrap justify-end gap-2">
                  <Button
                    type="button"
                    disabled={paymentBusy}
                    onClick={async () => {
                      const target = previewProofPayment;
                      setPreviewProofPayment(null);
                      await handleConfirmPlanPaymentClick(target);
                    }}
                    className="bg-[#D4AF37] text-[#0A0A0A] font-extrabold"
                  >
                    <Check className="h-4 w-4" />
                    Confirm &amp; Activate Plan
                  </Button>
                  <button
                    type="button"
                    disabled={paymentBusy}
                    onClick={async () => {
                      const target = previewProofPayment;
                      setPreviewProofPayment(null);
                      await handleRejectPlanPaymentClick(target);
                    }}
                    className="inline-flex items-center gap-1.5 h-10 px-4 rounded-lg bg-[#DC2626] text-[#FFFFFF] text-xs font-extrabold cursor-pointer"
                  >
                    <XCircle className="h-4 w-4" />
                    Reject
                  </button>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Advert Flier & Proof of Payment Review Dialog */}
      <Dialog
        open={Boolean(previewAdvert)}
        onOpenChange={(open) => {
          if (!open) setPreviewAdvert(null);
        }}
      >
        <DialogContent className="p-0 overflow-hidden bg-[#FFFFFF] dark:bg-[#0A0A0A] border-2 border-[#D4AF37] max-w-2xl">
          <div className="bg-[#0A0A0A] text-[#FFFFFF] px-5 py-4 border-b border-[#D4AF37]">
            <DialogHeader>
              <DialogTitle className="text-base font-extrabold text-[#FFFFFF]">
                Advert Review — {previewAdvert?.advertiserName}
              </DialogTitle>
              <DialogDescription className="text-xs text-[#F5F5F5]/80">
                {previewAdvert
                  ? `${previewAdvert.businessName || previewAdvert.advertiserName} · ${previewAdvert.startDate} to ${previewAdvert.endDate}${previewAdvert.contactPhone ? ` · WhatsApp: ${previewAdvert.contactPhone}` : ''}`
                  : ''}
              </DialogDescription>
            </DialogHeader>
          </div>
          {previewAdvert && (
            <div className="p-4 sm:p-5 space-y-4 max-h-[75vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-[#0A0A0A] dark:text-[#D4AF37]">
                    Advert Banner / Flier
                  </p>
                  <div className="rounded-xl overflow-hidden bg-[#0A0A0A] border border-[#333333] aspect-[4/3] flex items-center justify-center">
                    <MarketImage
                      src={previewAdvert.imageUrl}
                      alt={previewAdvert.advertiserName}
                      className="w-full h-full object-contain"
                      fallbackLabel="No Flier"
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-[#16A34A]">
                    Proof of Payment
                  </p>
                  {previewAdvert.proofOfPaymentUrl ? (
                    <div className="rounded-xl overflow-hidden bg-[#0A0A0A] border border-[#16A34A] aspect-[4/3] flex items-center justify-center">
                      <img
                        src={previewAdvert.proofOfPaymentUrl}
                        alt={`Payment proof for ${previewAdvert.advertiserName}`}
                        className="w-full h-full object-contain"
                      />
                    </div>
                  ) : (
                    <div className="rounded-xl border border-dashed border-[#333333]/30 bg-[#F5F5F5] dark:bg-[#111111] aspect-[4/3] flex items-center justify-center p-4 text-center">
                      <p className="text-xs text-[#333333] dark:text-[#F5F5F5]/75">
                        No proof of payment image uploaded for this advert.
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {previewAdvert.status === 'rejected' && previewAdvert.rejectionReason && (
                <div className="rounded-lg border border-[#DC2626]/40 bg-[#DC2626]/10 px-3.5 py-2.5 text-xs">
                  <span className="font-extrabold text-[#DC2626] dark:text-[#FCA5A5]">
                    Rejection Reason:
                  </span>{' '}
                  <span className="font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]">
                    {previewAdvert.rejectionReason}
                  </span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[#F5F5F5] dark:border-[#333333]">
                {previewAdvert.status === 'pending' && (
                  <>
                    <Button
                      type="button"
                      disabled={advertBusy}
                      onClick={async () => {
                        const target = previewAdvert;
                        setPreviewAdvert(null);
                        await handleConfirmAdvertPayment(target);
                      }}
                      className="bg-[#16A34A] hover:bg-[#16A34A]/90 text-[#FFFFFF] font-extrabold"
                    >
                      <Check className="h-4 w-4" />
                      Approve &amp; Publish to Hero
                    </Button>
                    <button
                      type="button"
                      disabled={advertBusy}
                      onClick={() => {
                        const target = previewAdvert;
                        setPreviewAdvert(null);
                        openRejectAdvertModal(target);
                      }}
                      className="inline-flex items-center gap-1.5 h-10 px-4 rounded-lg bg-[#DC2626] text-[#FFFFFF] text-xs font-extrabold cursor-pointer"
                    >
                      <XCircle className="h-4 w-4" />
                      Reject
                    </button>
                  </>
                )}
                <button
                  type="button"
                  disabled={advertBusy}
                  onClick={() => {
                    const target = previewAdvert;
                    setPreviewAdvert(null);
                    setDeleteTargetAdvert(target);
                  }}
                  className="inline-flex items-center gap-1.5 h-10 px-4 rounded-lg border border-[#DC2626] text-[#DC2626] hover:bg-[#DC2626] hover:text-[#FFFFFF] text-xs font-extrabold cursor-pointer transition-colors"
                >
                  <Trash2 className="h-4 w-4" />
                  Delete
                </button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Reject Advert With Reason Dialog */}
      <Dialog
        open={Boolean(rejectTargetAdvert)}
        onOpenChange={(open) => {
          if (!open && !advertBusy) {
            setRejectTargetAdvert(null);
            setRejectReasonInput('');
          }
        }}
      >
        <DialogContent className="p-0 overflow-hidden bg-[#FFFFFF] dark:bg-[#0A0A0A] border-2 border-[#DC2626] max-w-lg">
          <div className="bg-[#0A0A0A] text-[#FFFFFF] px-6 py-4 border-b border-[#DC2626]">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-[#FFFFFF] text-base font-extrabold">
                <XCircle className="h-5 w-5 text-[#DC2626]" />
                Reject Advert Application
              </DialogTitle>
              <DialogDescription className="text-xs text-[#F5F5F5]/80">
                {rejectTargetAdvert
                  ? `${rejectTargetAdvert.businessName || rejectTargetAdvert.advertiserName} (${rejectTargetAdvert.sponsorDuration || `${rejectTargetAdvert.planMonths || 1} Mo`})`
                  : ''}
              </DialogDescription>
            </DialogHeader>
          </div>
          <form onSubmit={handleConfirmRejectAdvert} className="p-5 space-y-4">
            <div className="space-y-2">
              <p className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                Select a quick reason or type custom reason *
              </p>
              <div className="flex flex-wrap gap-1.5">
                {[
                  'Payment proof not received / unverified',
                  'Amount paid does not match selected plan',
                  'Banner image is blurry or unreadable',
                  'Invalid WhatsApp number or business details',
                ].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setRejectReasonInput(preset)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer transition-colors ${
                      rejectReasonInput === preset
                        ? 'bg-[#DC2626] text-[#FFFFFF] border-[#DC2626]'
                        : 'bg-[#F5F5F5] dark:bg-[#161616] text-[#0A0A0A] dark:text-[#F5F5F5] border-[#333333]/25 hover:border-[#DC2626]'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="reject-advert-reason"
                className="text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF] block"
              >
                Rejection Reason *
              </label>
              <textarea
                id="reject-advert-reason"
                rows={3}
                required
                maxLength={300}
                value={rejectReasonInput}
                onChange={(e) => setRejectReasonInput(e.target.value)}
                placeholder="Explain why this advert application is being rejected..."
                className="w-full rounded-lg border border-[#333333]/30 bg-[#FFFFFF] dark:bg-[#111111] px-3 py-2 text-sm text-[#0A0A0A] dark:text-[#FFFFFF] focus:outline-none focus:border-[#DC2626]"
              />
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[#F5F5F5] dark:border-[#333333]">
              <button
                type="button"
                disabled={advertBusy}
                onClick={() => {
                  setRejectTargetAdvert(null);
                  setRejectReasonInput('');
                }}
                className="h-10 px-4 rounded-lg border border-[#333333]/30 text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF] cursor-pointer"
              >
                Cancel
              </button>
              <Button
                type="submit"
                disabled={advertBusy}
                className="h-10 px-5 bg-[#DC2626] hover:bg-[#B91C1C] text-[#FFFFFF] font-extrabold"
              >
                <XCircle className="h-4 w-4" />
                {advertBusy ? 'Saving...' : 'Confirm Reject'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Advert Warning Popup */}
      <Dialog
        open={Boolean(deleteTargetAdvert)}
        onOpenChange={(open) => {
          if (!open && !deleteAdvertBusy) setDeleteTargetAdvert(null);
        }}
      >
        <DialogContent className="p-0 overflow-hidden bg-[#FFFFFF] dark:bg-[#0A0A0A] border-2 border-[#DC2626]">
          <div className="bg-[#0A0A0A] text-[#FFFFFF] px-6 py-4 border-b border-[#D4AF37]">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-[#FFFFFF] text-lg font-extrabold">
                <AlertTriangle className="h-5 w-5 text-[#DC2626]" />
                Delete Advert
              </DialogTitle>
              <DialogDescription className="text-xs text-[#FFFFFF]/80">
                Permanent Admin Action
              </DialogDescription>
            </DialogHeader>
          </div>

          <div className="p-6 space-y-5 bg-[#FFFFFF] dark:bg-[#0A0A0A]">
            <p className="text-sm sm:text-base font-bold text-[#0A0A0A] dark:text-[#FFFFFF] leading-relaxed">
              {deleteTargetAdvert
                ? `Delete advert for "${deleteTargetAdvert.advertiserName}"? It will be removed from Home and Admin immediately.`
                : ''}
            </p>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3">
              <button
                type="button"
                disabled={deleteAdvertBusy}
                onClick={() => setDeleteTargetAdvert(null)}
                className="inline-flex items-center justify-center h-11 px-5 rounded-lg bg-[#E5E5E5] hover:bg-[#D4D4D4] text-[#0A0A0A] text-sm font-bold cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteAdvertBusy}
                onClick={handleConfirmDeleteAdvert}
                className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-lg bg-[#DC2626] hover:bg-[#DC2626]/90 text-[#FFFFFF] text-sm font-extrabold cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="h-4 w-4" />
                {deleteAdvertBusy ? 'Deleting...' : 'Yes, Delete'}
              </button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete Product Warning Popup */}
      <Dialog
        open={Boolean(deleteTargetProduct)}
        onOpenChange={(open) => {
          if (!open && !deleteProductBusy) setDeleteTargetProduct(null);
        }}
      >
        <DialogContent className="p-0 overflow-hidden bg-[#FFFFFF] dark:bg-[#0A0A0A] border-2 border-[#DC2626]">
          <div className="bg-[#0A0A0A] text-[#FFFFFF] px-6 py-4 border-b border-[#D4AF37]">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-[#FFFFFF] text-lg font-extrabold">
                <AlertTriangle className="h-5 w-5 text-[#DC2626]" />
                Delete Product
              </DialogTitle>
              <DialogDescription className="text-xs text-[#FFFFFF]/80">
                Remove Item from Stall
              </DialogDescription>
            </DialogHeader>
          </div>

          <div className="p-6 space-y-5 bg-[#FFFFFF] dark:bg-[#0A0A0A]">
            <p className="text-sm sm:text-base font-bold text-[#0A0A0A] dark:text-[#FFFFFF] leading-relaxed">
              {deleteTargetProduct
                ? `Are you sure? "${deleteTargetProduct.itemName}" will go to Trash, you can restore it within 30 days.`
                : ''}
            </p>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3">
              <button
                type="button"
                disabled={deleteProductBusy}
                onClick={() => setDeleteTargetProduct(null)}
                className="inline-flex items-center justify-center h-11 px-5 rounded-lg bg-[#E5E5E5] hover:bg-[#D4D4D4] text-[#0A0A0A] text-sm font-bold cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteProductBusy}
                onClick={handleConfirmDeleteProduct}
                className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-lg bg-[#DC2626] hover:bg-[#DC2626]/90 text-[#FFFFFF] text-sm font-extrabold cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="h-4 w-4" />
                {deleteProductBusy ? 'Deleting...' : 'Yes, Delete'}
              </button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete Stall Warning Popup */}
      <Dialog
        open={Boolean(deleteTargetStall)}
        onOpenChange={(open) => {
          if (!open && !deleteBusy) setDeleteTargetStall(null);
        }}
      >
        <DialogContent className="p-0 overflow-hidden bg-[#FFFFFF] dark:bg-[#0A0A0A] border-2 border-[#DC2626]">
          <div className="bg-[#0A0A0A] text-[#FFFFFF] px-6 py-4 border-b border-[#D4AF37]">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-[#FFFFFF] text-lg font-extrabold">
                <AlertTriangle className="h-5 w-5 text-[#DC2626]" />
                Delete Stall
              </DialogTitle>
              <DialogDescription className="text-xs text-[#FFFFFF]/80">
                Permanent Admin Action
              </DialogDescription>
            </DialogHeader>
          </div>

          <div className="p-6 space-y-5 bg-[#FFFFFF] dark:bg-[#0A0A0A]">
            <p className="text-sm sm:text-base font-bold text-[#0A0A0A] dark:text-[#FFFFFF] leading-relaxed">
              {deleteTargetStall
                ? `Are you sure? This stall will go to Trash, you can restore it within 30 days.`
                : ''}
            </p>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3">
              <button
                type="button"
                disabled={deleteBusy}
                onClick={() => setDeleteTargetStall(null)}
                className="inline-flex items-center justify-center h-11 px-5 rounded-lg bg-[#E5E5E5] hover:bg-[#D4D4D4] text-[#0A0A0A] text-sm font-bold cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteBusy}
                onClick={handleConfirmDeleteStall}
                className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-lg bg-[#DC2626] hover:bg-[#DC2626]/90 text-[#FFFFFF] text-sm font-extrabold cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="h-4 w-4" />
                {deleteBusy ? 'Deleting...' : 'Yes, Delete'}
              </button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete Vendor Warning Popup */}
      <Dialog
        open={Boolean(deleteTargetVendor)}
        onOpenChange={(open) => {
          if (!open && !deleteVendorBusy) {
            setDeleteTargetVendor(null);
            setDeleteVendorError(null);
          }
        }}
      >
        <DialogContent className="p-0 overflow-hidden bg-[#FFFFFF] dark:bg-[#0A0A0A] border-2 border-[#DC2626]">
          <div className="bg-[#0A0A0A] text-[#FFFFFF] px-6 py-4 border-b border-[#D4AF37]">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-[#FFFFFF] text-lg font-extrabold">
                <AlertTriangle className="h-5 w-5 text-[#DC2626]" />
                Delete Vendor Account
              </DialogTitle>
              <DialogDescription className="text-xs text-[#FFFFFF]/80">
                Permanent Supabase Delete (Products → Stalls → Vendor)
              </DialogDescription>
            </DialogHeader>
          </div>

          <div className="p-6 space-y-5 bg-[#FFFFFF] dark:bg-[#0A0A0A]">
            <p className="text-sm sm:text-base font-bold text-[#0A0A0A] dark:text-[#FFFFFF] leading-relaxed">
              {deleteTargetVendor
                ? `Are you sure you want to permanently delete "${deleteTargetVendor.brandName}" (${deleteTargetVendor.phone})? This deletes their products first, then their stall(s), then their vendor account directly from Supabase.`
                : ''}
            </p>

            {deleteVendorError && (
              <div
                role="alert"
                className="rounded-lg border border-[#DC2626] bg-[#DC2626]/10 px-3 py-2.5 text-xs font-bold text-[#DC2626] dark:text-[#F87171] break-words"
              >
                {deleteVendorError}
              </div>
            )}

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3">
              <button
                type="button"
                disabled={deleteVendorBusy}
                onClick={() => {
                  setDeleteTargetVendor(null);
                  setDeleteVendorError(null);
                }}
                className="inline-flex items-center justify-center h-11 px-5 rounded-lg bg-[#E5E5E5] hover:bg-[#D4D4D4] text-[#0A0A0A] text-sm font-bold cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteVendorBusy}
                onClick={handleConfirmDeleteVendor}
                className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-lg bg-[#DC2626] hover:bg-[#DC2626]/90 text-[#FFFFFF] text-sm font-extrabold cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="h-4 w-4" />
                {deleteVendorBusy ? 'Deleting from Supabase...' : 'Yes, Delete Vendor'}
              </button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Shared Admin Bulk Cleanup Confirmation Modal */}
      <Dialog
        open={Boolean(bulkConfirmState)}
        onOpenChange={(open) => {
          if (!open && !bulkConfirmBusy) setBulkConfirmState(null);
        }}
      >
        <DialogContent className="p-0 overflow-hidden bg-[#FFFFFF] dark:bg-[#0A0A0A] border-2 border-[#DC2626]">
          <div className="bg-[#0A0A0A] text-[#FFFFFF] px-6 py-4 border-b border-[#D4AF37]">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-[#FFFFFF] text-lg font-extrabold">
                <AlertTriangle className="h-5 w-5 text-[#DC2626]" />
                {bulkConfirmState?.title || 'Confirm Bulk Cleanup'}
              </DialogTitle>
              <DialogDescription className="text-xs text-[#FFFFFF]/80">
                Admin Bulk Action Confirmation ({bulkConfirmState?.ids.length || 0} selected)
              </DialogDescription>
            </DialogHeader>
          </div>

          <div className="p-6 space-y-4 bg-[#FFFFFF] dark:bg-[#0A0A0A]">
            <p className="text-sm sm:text-base font-bold text-[#0A0A0A] dark:text-[#FFFFFF] leading-relaxed">
              {bulkConfirmState?.description}
            </p>
            {bulkConfirmState?.warningNote && (
              <div className="rounded-lg border border-[#D4AF37]/60 bg-[#D4AF37]/10 px-3.5 py-2.5 text-xs font-semibold text-[#0A0A0A] dark:text-[#F5F5F5]">
                {bulkConfirmState.warningNote}
              </div>
            )}

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3 pt-1">
              <button
                type="button"
                disabled={bulkConfirmBusy}
                onClick={() => setBulkConfirmState(null)}
                className="inline-flex items-center justify-center h-11 px-5 rounded-lg bg-[#E5E5E5] hover:bg-[#D4D4D4] text-[#0A0A0A] text-sm font-bold cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={bulkConfirmBusy}
                onClick={executeBulkCleanupConfirm}
                className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-lg bg-[#DC2626] hover:bg-[#DC2626]/90 text-[#FFFFFF] text-sm font-extrabold cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="h-4 w-4" />
                {bulkConfirmBusy
                  ? 'Processing...'
                  : bulkConfirmState?.confirmLabel || 'Confirm Delete'}
              </button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete / Deactivate Price Plan Confirmation Popup */}
      <Dialog
        open={Boolean(deleteTargetPlan)}
        onOpenChange={(open) => {
          if (!open && !deletePlanBusy) setDeleteTargetPlan(null);
        }}
      >
        <DialogContent className="p-0 overflow-hidden bg-[#FFFFFF] dark:bg-[#0A0A0A] border-2 border-[#DC2626]">
          <div className="bg-[#0A0A0A] text-[#FFFFFF] px-6 py-4 border-b border-[#D4AF37]">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-[#FFFFFF] text-lg font-extrabold">
                <AlertTriangle className="h-5 w-5 text-[#DC2626]" />
                Delete / Deactivate Price Plan
              </DialogTitle>
              <DialogDescription className="text-xs text-[#FFFFFF]/80">
                Existing vendors on this plan will NOT be deleted.
              </DialogDescription>
            </DialogHeader>
          </div>

          <div className="p-6 space-y-5 bg-[#FFFFFF] dark:bg-[#0A0A0A]">
            {deleteTargetPlan && (() => {
              const affectedVendors = vendors.filter(
                (v) =>
                  !v.isDeleted &&
                  (v.currentPlan === deleteTargetPlan.id ||
                    (!v.currentPlan && deleteTargetPlan.id === 'starter'))
              ).length;
              return (
                <div className="space-y-3">
                  <p className="text-sm sm:text-base font-bold text-[#0A0A0A] dark:text-[#FFFFFF] leading-relaxed">
                    Manage &ldquo;{deleteTargetPlan.name}&rdquo; ({deleteTargetPlan.priceDisplay}):
                  </p>
                  <div className="rounded-xl border border-[#D4AF37] bg-[#D4AF37]/10 px-4 py-3 text-xs sm:text-sm font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]">
                    {affectedVendors > 0
                      ? `${affectedVendors} existing ${affectedVendors === 1 ? 'vendor is' : 'vendors are'} currently on this plan. They will NOT be deleted. Deactivating hides this plan from new vendors while keeping existing vendors safe.`
                      : 'No vendors are currently on this plan. You can deactivate it (hide from new vendors) or delete it from the catalog.'}
                  </div>
                </div>
              );
            })()}

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 flex-wrap">
              <button
                type="button"
                disabled={deletePlanBusy}
                onClick={() => setDeleteTargetPlan(null)}
                className="inline-flex items-center justify-center h-11 px-4 rounded-lg bg-[#E5E5E5] hover:bg-[#D4D4D4] text-[#0A0A0A] text-sm font-bold cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              {deleteTargetPlan?.isActive !== false && (
                <button
                  type="button"
                  disabled={deletePlanBusy}
                  onClick={() => void handleConfirmDeletePlan('deactivate')}
                  className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-lg bg-[#D4AF37] hover:bg-[#D4AF37]/90 text-[#0A0A0A] text-sm font-extrabold cursor-pointer disabled:opacity-50"
                >
                  {deletePlanBusy ? 'Saving...' : 'Deactivate (Recommended)'}
                </button>
              )}
              <button
                type="button"
                disabled={deletePlanBusy || vendorPlanDefinitions.length <= 1}
                onClick={() => void handleConfirmDeletePlan('delete')}
                className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-lg bg-[#DC2626] hover:bg-[#DC2626]/90 text-[#FFFFFF] text-sm font-extrabold cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="h-4 w-4" />
                {deletePlanBusy ? 'Deleting...' : 'Delete Plan'}
              </button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Invite Admin Dialog */}
      <Dialog
        open={showInviteModal}
        onOpenChange={(open) => {
          if (!open) {
            setShowInviteModal(false);
            setInviteSuccessData(null);
            setInviteError(null);
          }
        }}
      >
        <DialogContent className="flex flex-col p-0 gap-0 overflow-hidden left-[50%] translate-x-[-50%] top-[5dvh] translate-y-0 sm:top-[50%] sm:translate-y-[-50%] w-[calc(100vw-0.5rem)] max-w-full sm:w-full sm:max-w-[500px] h-[90dvh] max-h-[90dvh] sm:h-auto sm:max-h-[85vh] bg-[#FFFFFF] dark:bg-[#0A0A0A] border-2 border-[#D4AF37] rounded-2xl">
          <div className="shrink-0 bg-[#0A0A0A] text-[#FFFFFF] px-4 py-3.5 sm:px-6 sm:py-4 pr-14 border-b border-[#D4AF37]">
            <DialogHeader>
              <DialogTitle className="text-base font-extrabold text-[#FFFFFF] flex items-center gap-2">
                <UserPlus className="h-5 w-5 text-[#D4AF37] shrink-0" />
                Invite New Administrator
              </DialogTitle>
              <DialogDescription className="text-xs text-[#F5F5F5]/80">
                Generate a single-use 24-hour invitation link for an administrator.
              </DialogDescription>
            </DialogHeader>
          </div>

          {inviteSuccessData ? (
            <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-4 sm:p-6 space-y-4">
                <div className="rounded-xl border border-[#25D366] bg-[#25D366]/10 p-4 space-y-2">
                  <div className="flex items-center gap-2 text-[#25D366] font-extrabold text-sm">
                    <Check className="h-4 w-4 shrink-0" />
                    <span>Invite Created Successfully!</span>
                  </div>
                  <p className="text-xs text-[#0A0A0A] dark:text-[#FFFFFF]">
                    Invited: <strong>{inviteSuccessData.name}</strong> ({inviteSuccessData.email})
                  </p>
                  <p className="text-[11px] font-bold text-amber-700 dark:text-amber-300">
                    Code expires in 24 hours (one-time use). Share the 6-digit code and link with the invited admin.
                  </p>
                </div>

                {/* 6-Digit Admin Code Box */}
                <div className="rounded-xl border-2 border-[#D4AF37] bg-[#0A0A0A] text-[#FFFFFF] p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#D4AF37]">
                      Your Admin Code is:
                    </span>
                    <span className="text-[10px] font-bold text-amber-300">
                      Code expires in 24 hours
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-2xl sm:text-3xl font-black tracking-[0.25em] text-[#FFFFFF]">
                      {inviteSuccessData.inviteCode}
                    </span>
                    <Button
                      type="button"
                      onClick={() =>
                        void handleCopyInviteCode(
                          inviteSuccessData.token,
                          inviteSuccessData.inviteCode
                        )
                      }
                      className="bg-[#D4AF37] text-[#0A0A0A] font-extrabold hover:bg-[#D4AF37]/90 h-10 px-4 shrink-0"
                    >
                      {copiedInviteCodeKey === inviteSuccessData.token ? (
                        <>
                          <Check className="h-4 w-4 mr-1" />
                          Copied!
                        </>
                      ) : (
                        <>
                          <Copy className="h-4 w-4 mr-1" />
                          Copy Code
                        </>
                      )}
                    </Button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] block">
                    Invite Link &amp; Code Message
                  </label>
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                    <Input
                      readOnly
                      value={inviteSuccessData.inviteUrl}
                      className="font-mono text-xs bg-[#F5F5F5] dark:bg-[#1A1A1A] text-[#0A0A0A] dark:text-[#FFFFFF] min-h-[44px]"
                    />
                    <Button
                      type="button"
                      onClick={() =>
                        void handleCopyInviteLink({
                          token: inviteSuccessData.token,
                          email: inviteSuccessData.email,
                          name: inviteSuccessData.name,
                          inviteCode: inviteSuccessData.inviteCode,
                        })
                      }
                      className="bg-[#D4AF37] text-[#0A0A0A] font-extrabold hover:bg-[#D4AF37]/90 shrink-0 min-h-[44px] px-4"
                    >
                      {copiedInviteToken === inviteSuccessData.token ? (
                        <>
                          <Check className="h-4 w-4 mr-1 text-[#0A0A0A]" />
                          Copied Link + Code!
                        </>
                      ) : (
                        <>
                          <Copy className="h-4 w-4 mr-1" />
                          Copy Link
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              </div>

              <div className="sticky bottom-0 shrink-0 z-20 border-t border-[#D4AF37]/40 bg-[#FFFFFF] dark:bg-[#0A0A0A] px-4 py-3 sm:px-6 sm:py-4 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setShowInviteModal(false);
                    setInviteSuccessData(null);
                  }}
                  className="w-full sm:w-auto min-h-[44px] font-bold"
                >
                  Done
                </Button>
                <a
                  href={buildAdminInviteWhatsAppUrl({
                    name: inviteSuccessData.name,
                    email: inviteSuccessData.email,
                    token: inviteSuccessData.token,
                    inviteCode: inviteSuccessData.inviteCode,
                  })}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full sm:flex-1 inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-lg bg-[#25D366] text-[#FFFFFF] text-sm font-extrabold hover:bg-[#25D366]/90 transition-colors"
                >
                  <MessageCircle className="h-4 w-4" />
                  Send on WhatsApp
                </a>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSendInvite} className="flex flex-col flex-1 min-h-0 overflow-hidden">
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-4 sm:p-6 space-y-4">
                {!hasVerifiedSupabaseGoogle && (
                  <div className="rounded-xl border border-[#D4AF37]/50 bg-[#D4AF37]/10 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <p className="text-xs text-[#333333] dark:text-[#F5F5F5]/85 font-semibold">
                      Signed in via Email/Phone — ready to create 24h invite links.
                    </p>
                    <Button
                      type="button"
                      disabled={googleVerifyBusy}
                      onClick={handleVerifyGoogleSession}
                      className="bg-[#0A0A0A] text-[#D4AF37] hover:bg-[#0A0A0A]/90 font-extrabold text-xs min-h-[38px] px-3 shrink-0 border border-[#D4AF37]"
                    >
                      <ShieldCheck className="h-3.5 w-3.5 mr-1" />
                      {googleVerifyBusy ? 'Signing in...' : 'Google Sign-In'}
                    </Button>
                  </div>
                )}

                {inviteError && (
                  <div
                    role="alert"
                    className="rounded-xl border-2 border-[#DC2626] bg-[#DC2626]/10 px-4 py-3 text-xs font-bold text-[#DC2626]"
                  >
                    {inviteError}
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] block">
                    Admin Full Name
                  </label>
                  <Input
                    required
                    type="text"
                    maxLength={80}
                    value={inviteName}
                    onChange={(e) => setInviteName(e.target.value)}
                    placeholder="e.g. Chinedu Eze"
                    className="min-h-[44px]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] block">
                    Admin Email Address
                  </label>
                  <Input
                    required
                    type="email"
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="e.g. chinedu@example.com"
                    className="min-h-[44px]"
                  />
                </div>
              </div>

              <div className="sticky bottom-0 shrink-0 z-20 border-t border-[#D4AF37]/40 bg-[#FFFFFF] dark:bg-[#0A0A0A] px-4 py-3 sm:px-6 sm:py-4 flex items-center justify-end gap-2.5">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowInviteModal(false)}
                  className="flex-1 sm:flex-initial min-h-[44px] px-5 font-bold"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={inviteBusy}
                  className="flex-1 sm:flex-initial min-h-[44px] px-5 bg-[#D4AF37] text-[#0A0A0A] font-extrabold hover:bg-[#D4AF37]/90"
                >
                  {inviteBusy ? 'Generating Invite...' : 'Generate & Send Invite'}
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* Add Admin by Phone Modal */}
      <Dialog
        open={showPhoneAdminModal}
        onOpenChange={(open) => {
          setShowPhoneAdminModal(open);
          if (!open) {
            setPhoneAdminError(null);
            setPhoneAdminSuccess(null);
          }
        }}
      >
        <DialogContent className="flex flex-col p-0 gap-0 overflow-hidden left-[50%] translate-x-[-50%] top-[5dvh] translate-y-0 sm:top-[50%] sm:translate-y-[-50%] w-[calc(100vw-0.5rem)] max-w-full sm:w-full sm:max-w-[500px] h-[90dvh] max-h-[90dvh] sm:h-auto sm:max-h-[85vh] bg-[#FFFFFF] dark:bg-[#0A0A0A] border-2 border-[#D4AF37] rounded-2xl">
          <div className="shrink-0 bg-[#0A0A0A] text-[#FFFFFF] px-4 py-3.5 sm:px-6 sm:py-4 pr-14 border-b border-[#D4AF37]">
            <DialogHeader>
              <DialogTitle className="text-base font-extrabold text-[#FFFFFF] flex items-center gap-2">
                <Phone className="h-5 w-5 text-[#D4AF37] shrink-0" />
                Add Admin by Phone
              </DialogTitle>
              <DialogDescription className="text-xs text-[#F5F5F5]/80">
                Create an admin login with Phone Number + Password/PIN (no email needed).
              </DialogDescription>
            </DialogHeader>
          </div>

          <form onSubmit={handleCreatePhoneAdmin} className="flex flex-col flex-1 min-h-0 overflow-hidden">
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-4 sm:p-6 space-y-4">
              {phoneAdminError && (
                <div
                  role="alert"
                  className="rounded-xl border-2 border-[#DC2626] bg-[#DC2626]/10 px-4 py-3 text-xs font-bold text-[#DC2626]"
                >
                  {phoneAdminError}
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] block">
                  Full Name
                </label>
                <Input
                  required
                  value={phoneAdminName}
                  onChange={(e) => setPhoneAdminName(e.target.value)}
                  placeholder="e.g. Chinedu Okafor"
                  className="min-h-[44px]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] block">
                  Phone Number
                </label>
                <Input
                  required
                  type="tel"
                  inputMode="tel"
                  value={phoneAdminPhone}
                  onChange={(e) => setPhoneAdminPhone(normalizePhone(e.target.value))}
                  placeholder="0813 861 1234 or +234 813 861 1234"
                  className="font-mono min-h-[44px]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] block">
                  Password / PIN
                </label>
                <div className="relative">
                  <Input
                    required
                    type={showPhoneAdminSecret ? 'text' : 'password'}
                    minLength={4}
                    maxLength={64}
                    value={phoneAdminSecret}
                    onChange={(e) => setPhoneAdminSecret(e.target.value)}
                    placeholder="Enter password or 4-digit PIN"
                    className="pr-11 min-h-[44px]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPhoneAdminSecret((v) => !v)}
                    aria-label={showPhoneAdminSecret ? 'Hide password' : 'Show password'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-[#333333] hover:text-[#0A0A0A] dark:text-[#F5F5F5] cursor-pointer min-h-[36px] min-w-[36px] flex items-center justify-center"
                  >
                    {showPhoneAdminSecret ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <p className="text-[11px] text-[#666666] dark:text-[#AAAAAA]">
                  Minimum 4 characters (supports both 4-digit PINs and full passwords).
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] block">
                  Role
                </label>
                <select
                  value={phoneAdminRole}
                  onChange={(e) => setPhoneAdminRole(e.target.value as 'admin')}
                  className="w-full min-h-[44px] rounded-md border border-[#333333]/30 dark:border-[#FFFFFF]/20 bg-[#FFFFFF] dark:bg-[#111111] px-3 text-sm font-bold text-[#0A0A0A] dark:text-[#FFFFFF]"
                >
                  <option value="admin">Admin</option>
                </select>
              </div>
            </div>

            <div className="sticky bottom-0 shrink-0 z-20 border-t border-[#D4AF37]/40 bg-[#FFFFFF] dark:bg-[#0A0A0A] px-4 py-3 sm:px-6 sm:py-4 flex items-center justify-end gap-2.5">
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowPhoneAdminModal(false)}
                className="flex-1 sm:flex-initial min-h-[44px] px-5 font-bold"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={phoneAdminBusy}
                className="flex-1 sm:flex-initial min-h-[44px] px-5 bg-[#D4AF37] text-[#0A0A0A] font-extrabold hover:bg-[#D4AF37]/90"
              >
                {phoneAdminBusy ? 'Creating Admin...' : 'Create Admin'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Remove Admin Confirmation Dialog */}
      <Dialog
        open={Boolean(adminToRemove)}
        onOpenChange={(open) => {
          if (!open) {
            setAdminToRemove(null);
            setRemoveError(null);
          }
        }}
      >
        <DialogContent className="p-0 overflow-hidden bg-[#FFFFFF] dark:bg-[#0A0A0A] border-2 border-[#DC2626] max-w-md">
          <div className="bg-[#0A0A0A] text-[#FFFFFF] px-6 py-4 border-b border-[#DC2626]">
            <DialogHeader>
              <DialogTitle className="text-base font-extrabold text-[#FFFFFF] flex items-center gap-2">
                <Trash2 className="h-5 w-5 text-[#DC2626]" />
                {adminToRemove?.inviteToken ? 'Revoke Admin Invite' : 'Remove Administrator'}
              </DialogTitle>
              <DialogDescription className="text-xs text-[#F5F5F5]/80">
                Confirm removal of administrative privileges.
              </DialogDescription>
            </DialogHeader>
          </div>

          <div className="p-6 space-y-4">
            {removeError && (
              <div
                role="alert"
                className="rounded-xl border-2 border-[#DC2626] bg-[#DC2626]/10 px-4 py-3 text-xs font-bold text-[#DC2626]"
              >
                {removeError}
              </div>
            )}

            <p className="text-sm text-[#0A0A0A] dark:text-[#FFFFFF] leading-relaxed">
              Are you sure you want to remove <strong>{adminToRemove?.displayName}</strong> ({adminToRemove?.phone || adminToRemove?.email})?
            </p>
            <p className="text-xs text-[#DC2626] font-semibold leading-relaxed">
              {adminToRemove?.inviteToken
                ? 'This 24-hour invitation link will be immediately invalidated and cannot be used.'
                : 'Are you sure you want to remove this admin? They will be deleted off and cannot login as admin again until you invite them again.'}
            </p>

            <div className="pt-2 flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={removeBusy}
                onClick={() => setAdminToRemove(null)}
                className="font-bold"
              >
                Cancel
              </Button>
              <Button
                type="button"
                disabled={removeBusy}
                onClick={handleExecuteRemoveAdmin}
                className="bg-[#DC2626] text-[#FFFFFF] font-extrabold hover:bg-[#DC2626]/90"
              >
                {removeBusy ? 'Removing...' : 'Yes, Remove Admin'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <OrderReceiptModal
        order={receiptOrderId ? orders.find((o) => o.id === receiptOrderId) || null : null}
        isOpen={Boolean(receiptOrderId)}
        onClose={() => setReceiptOrderId(null)}
        onVerificationCodeIssued={attachOrderVerificationCode}
      />
    </div>
  );
};
