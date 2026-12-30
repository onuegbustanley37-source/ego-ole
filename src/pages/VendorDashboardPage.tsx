import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AlertTriangle, ArrowRight, Banknote, Bell, Camera, Check, Clock, Copy, Download, ExternalLink, FileCheck2, FileText, ImagePlus, Landmark, Link2, Lock, LogOut, MessageCircle, Pencil, Phone, PhoneCall, Plus, Printer, ShieldAlert, ShieldCheck, Sparkles, Tag, Trash2, Wallet, X, XCircle } from 'lucide-react';
import { useMarket } from '../context/MarketContext';
import {
  formatCategoryDisplay,
  normalizeCategoryKey,
  OTHER_CATEGORY_SENTINEL,
  parseTagsInput,
} from '../lib/categoryUtils';
import {
  ADMIN_SUPPORT_PHONE_DISPLAY,
  ADMIN_SUPPORT_TEL,
  cleanDigits,
  isValidNigerianPhone,
  normalizePhone,
  normalizeVendorPhone,
  PHONE_VALIDATION_ERROR,
} from '../lib/phoneAuth';
import {
  getMarketsForStateAndLga,
  getTownsForStateAndLga,
  resolveMarketCity,
  SE_CITIES,
  SE_CITY_STATE_MAP,
  SE_STATES,
  SE_STATES_IN_ORDER,
  STATE_LGAS,
} from '../data/igboMarkets';
import { MARKET_DAYS } from '../lib/igboCalendar';
import { isOwnerSafePayAccount, NIGERIAN_BANKS } from '../lib/bankUtils';
import { VENDOR_SAFETY_WARNING_TEXT } from '../lib/security';
import {
  compressImageForStorageUpload,
  formatUploadErrorMessage,
} from '../lib/imageUpload';
import {
  BUYER_CANNOT_CHANGE_PICTURE_MSG,
  canVendorOrAdminEditStall,
  isPureBuyerSession,
  VENDOR_OWN_STALL_ONLY_MSG,
} from '../lib/picturePermissions';
import { uploadProductImageToStorage, uploadProfileImageToStorage } from '../lib/supabase';
import {
  formatProductPriceDisplay,
  isLegacyUnpricedProduct,
  MISSING_PRICE_ERROR_MSG,
  MISSING_PRICE_VENDOR_WARNING,
  normalizeVariants,
} from '../lib/pricingUtils';
import {
  buildAfterSafePayVendorMessage,
  buildBuyerConfirmedDeliveryMessage,
  buildBuyerDisputeMessage,
  buildVendorConfirmMessage,
  buildVendorMarkedDeliveredMessage,
  formatSnapshotTimestamp,
} from '../lib/orderSnapshot';
import { formatReceiptDateTime } from '../lib/receipt';
import {
  DELIVERY_RESPONSIBILITY_NOTE,
  formatDeliveryTypeDisplay,
  getEffectiveVendorTown,
  stallOffersDelivery,
} from '../lib/deliveryUtils';
import { getDefaultCategoryImage, resolveProductImage } from '../lib/trendingMedia';
import { formatNaira, formatWhatsAppUrl, getEffectiveStallLocationType, makeSafeId } from '../lib/utils';
import { computeVendorPlanStatus } from '../lib/vendorPlans';
import {
  requestAiStallRedesign,
  renderEnhancedSquareStallCard,
} from '../lib/aiStallRedesign';
import {
  ItemCategory,
  MarketDay,
  ProductPriceVariant,
  ProductPricingMode,
  SECity,
  SEState,
  StallItem,
  StallLocationType,
  VENDOR_WHATSAPP_NUMBER_DISPLAY,
  VENDOR_WHATSAPP_ONBOARDING_URL,
} from '../types/market';
import {
  getShortPaymentMethodLabel,
  getVendorTrustSummary,
  getVendorWalletMetrics,
} from '../lib/trustAndWallet';
import { downloadTransactionsCsv } from '../lib/statementExport';
import { AiStallRedesignDraft, AiStallRedesignModal } from '../components/AiStallRedesignModal';
import { BrandLogo } from '../components/BrandLogo';
import { VendorLocationPicker } from '../components/LocationMapPicker';
import { MarketImage } from '../components/MarketImage';
import { PlanExpiryBanner } from '../components/PlanExpiryBanner';
import { PrintableStatementModal } from '../components/PrintableStatementModal';
import { StallPictureUploader } from '../components/StallPictureUploader';
import {
  EMPTY_SOUTH_EAST_DELIVERY_VALUE,
  SouthEastDeliveryFields,
  SouthEastDeliveryFormValue,
} from '../components/SouthEastDeliveryFields';
import { EscrowProgressStepper, VendorTrustLine } from '../components/TrustSignals';
import { OrderReceiptModal } from '../components/OrderReceiptModal';
import { VerifyReceiptBox } from '../components/VerifyReceiptBox';
import { getUnifiedOrderPaymentState } from '../lib/receipt';
import { VendorOnboardingCard } from '../components/VendorOnboardingCard';
import { VendorPricingSection } from '../components/VendorPricingSection';
import { VendorSalesChart } from '../components/VendorSalesChart';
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

interface VendorDashboardPageProps {
  initialMode?: 'dashboard' | 'add-product' | 'edit-product';
}

export const VendorDashboardPage: React.FC<VendorDashboardPageProps> = ({
  initialMode = 'dashboard',
}) => {
  const { itemId: routeItemId } = useParams<{ itemId?: string }>();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const productFormRef = useRef<HTMLDivElement | null>(null);
  const editStallSectionRef = useRef<HTMLDivElement | null>(null);

  const {
    user,
    currentVendor,
    currentBuyer,
    activeActorId,
    authReady,
    isAdmin,
    enterVendorWithPhone,
    signOutUser,
    vendorExpiryBanner,
    selectedCity,
    selectedState,
    markets,
    pendingMarkets,
    vendorPlan,
    vendorPlans,
    vendors,
    planPayments,
    openPlanPaymentModal,
    items,
    stalls,
    stallItems,
    allCategories,
    resolveCategory,
    saveVendorStall,
    updateStallPictures,
    saveStallItem,
    updateProductPhoto,
    deleteVendorStallItem,
    vendorRequests,
    vendorPlanDefinitions,
    updateUserNotificationPrefs,
    myVendorPayoutBank,
    saveVendorPayoutBank,
    orders,
    vendorRespondToOrder,
    vendorMarkOrderDelivered,
    vendorConfirmDirectPayment,
    vendorReportFakePayment,
    paymentSettings,
    vendorKycRecords,
    submitVendorKyc,
    getStallDailyUploadCount,
    attachOrderVerificationCode,
  } = useMarket();
  const [receiptOrderId, setReceiptOrderId] = useState<string | null>(null);

  const STATE_DEFAULT_CITY: Record<SEState, SECity> = {
    Anambra: 'Awka',
    Enugu: 'Enugu',
    Imo: 'Owerri',
    Abia: 'Aba',
    Ebonyi: 'Abakaliki',
  };
  const initialVendorState: SEState =
    selectedState !== 'All' && SE_STATES.includes(selectedState as SEState)
      ? (selectedState as SEState)
      : selectedCity !== 'All SE' && SE_CITY_STATE_MAP[selectedCity as SECity]
        ? SE_CITY_STATE_MAP[selectedCity as SECity].state
        : 'Anambra';
  const initialVendorCity: SECity =
    selectedCity !== 'All SE' && SE_CITIES.includes(selectedCity as SECity)
      ? (selectedCity as SECity)
      : STATE_DEFAULT_CITY[initialVendorState];
  const initialVendorMarket =
    markets.find((m) => m.status === 'active' && m.state === initialVendorState) ||
    markets[0];

  const isPureBuyer = useMemo(
    () => isPureBuyerSession({ isAdmin, currentVendor, currentBuyer, activeActorId }),
    [isAdmin, currentVendor, currentBuyer, activeActorId]
  );

  const canManageVendorPictures = Boolean(isAdmin || (currentVendor && !isPureBuyer));

  const myStall = useMemo(
    () => {
      if (!activeActorId || isPureBuyer || (!currentVendor && !isAdmin)) {
        return undefined;
      }
      return stalls.find((s) =>
        canVendorOrAdminEditStall({
          isAdmin,
          currentVendor,
          currentBuyer,
          activeActorId,
          stall: s,
        }).allowed
      );
    },
    [activeActorId, isPureBuyer, currentVendor, currentBuyer, isAdmin, stalls]
  );

  const myItems = useMemo(
    () =>
      myStall
        ? stallItems.filter((si) => si.stallId === myStall.id && si.status === 'active')
        : [],
    [myStall, stallItems]
  );

  const latestVendorRequest = useMemo(
    () =>
      activeActorId
        ? vendorRequests.find(
            (vr) => vr.vendorId === activeActorId || vr.ownerId === activeActorId
          ) || null
        : null,
    [activeActorId, vendorRequests]
  );

  const onboardingPending =
    !isAdmin &&
    (latestVendorRequest?.status === 'pending' || myStall?.approvalStatus === 'pending');
  const onboardingRejected =
    !isAdmin &&
    (latestVendorRequest?.status === 'rejected' || myStall?.approvalStatus === 'rejected');
  const onboardingBlocked = onboardingPending || onboardingRejected;

  const stallOwnerVendor = useMemo(() => {
    if (myStall) {
      const ownerId = myStall.vendorId || myStall.ownerId;
      return vendors.find((v) => v.id === ownerId) || currentVendor;
    }
    return currentVendor;
  }, [myStall, vendors, currentVendor]);

  const stallOwnerPlanSub = useMemo(() => {
    const targetId = stallOwnerVendor?.id || activeActorId;
    return vendorPlans.find((p) => p.ownerId === targetId && p.status === 'active') || vendorPlan;
  }, [stallOwnerVendor, activeActorId, vendorPlans, vendorPlan]);

  const planStatus = useMemo(
    () =>
      computeVendorPlanStatus(
        stallOwnerVendor || currentVendor,
        stallOwnerPlanSub,
        Date.now(),
        vendorPlanDefinitions,
        myStall
      ),
    [stallOwnerVendor, currentVendor, stallOwnerPlanSub, vendorPlanDefinitions, myStall]
  );

  const topPhotoPlan = useMemo(
    () =>
      [...vendorPlanDefinitions]
        .filter((p) => p.isActive !== false)
        .sort((a, b) => (b.maxPhotosPerProduct || 0) - (a.maxPhotosPerProduct || 0))[0] ||
      planStatus.plan,
    [vendorPlanDefinitions, planStatus.plan]
  );

  const nextUpgradePlan = useMemo(
    () =>
      vendorPlanDefinitions.find(
        (p) =>
          p.isActive !== false &&
          p.amountNaira > 0 &&
          p.id !== planStatus.plan.id &&
          (p.productLimit < 0 || p.productLimit > planStatus.productLimit)
      ) ||
      vendorPlanDefinitions.find((p) => p.isActive !== false && p.amountNaira > 0) ||
      planStatus.plan,
    [vendorPlanDefinitions, planStatus.plan, planStatus.productLimit]
  );

  const paidUpgradePlansSummary = useMemo(() => {
    const options = vendorPlanDefinitions.filter(
      (p) =>
        p.isActive !== false &&
        p.amountNaira > 0 &&
        (p.productLimit < 0 || p.productLimit > planStatus.productLimit)
    );
    if (options.length === 0) return 'a paid plan';
    return options.map((p) => `${p.name} (${p.priceDisplay})`).join(', ');
  }, [vendorPlanDefinitions, planStatus.productLimit]);

  const myPlanPayments = useMemo(
    () =>
      activeActorId
        ? planPayments.filter((p) => p.vendorId === activeActorId)
        : [],
    [planPayments, activeActorId]
  );
  const latestPayment = myPlanPayments[0] || null;
  const planExpired = planStatus.isExpired;

  // Stall Form State
  const [isStallEditorOpen, setIsStallEditorOpen] = useState(true);
  const [stallName, setStallName] = useState('');
  const [vendorName, setVendorName] = useState('');
  const [phone, setPhone] = useState('+234');

  const [customState, setCustomState] = useState<SEState>(initialVendorState);
  const [customLga, setCustomLga] = useState<string>(STATE_LGAS[initialVendorState][0]);
  const [selectedTown, setSelectedTown] = useState<string>(
    getTownsForStateAndLga(initialVendorState, STATE_LGAS[initialVendorState][0], markets)[0] || ''
  );
  const [customTownInput, setCustomTownInput] = useState('');
  const [marketId, setMarketId] = useState(initialVendorMarket?.id || 'mkt_eke_awka');
  const [stallNumber, setStallNumber] = useState('');
  const [openingHours, setOpeningHours] = useState('');
  const [pickupAvailable, setPickupAvailable] = useState(true);
  const [pickupLocation, setPickupLocation] = useState('');
  const [deliveryConfig, setDeliveryConfig] = useState<SouthEastDeliveryFormValue>(
    EMPTY_SOUTH_EAST_DELIVERY_VALUE
  );
  const [deliveryNote, setDeliveryNote] = useState('');
  const [pendingMarketName, setPendingMarketName] = useState('');
  const [pendingMarketDay, setPendingMarketDay] = useState<MarketDay>('Eke');
  const [pendingMarketLocation, setPendingMarketLocation] = useState('');
  const [image, setImage] = useState('');
  const [profileImage, setProfileImage] = useState('');
  const [areaName, setAreaName] = useState('');
  const [landmark, setLandmark] = useState('');
  const [latitude, setLatitude] = useState<number | undefined>(undefined);
  const [longitude, setLongitude] = useState<number | undefined>(undefined);
  const [showExactLocation, setShowExactLocation] = useState(true);
  const [isHomeBased, setIsHomeBased] = useState(false);
  const [description, setDescription] = useState('');
  const [selectedCats, setSelectedCats] = useState<ItemCategory[]>(['Foodstuff']);
  const [showCustomStallCatInput, setShowCustomStallCatInput] = useState(false);
  const [customStallCatInput, setCustomStallCatInput] = useState('');
  const [stallSaving, setStallSaving] = useState(false);
  const [stallStatusMsg, setStallStatusMsg] = useState<string | null>(null);

  // Item Form State (Add + Edit Product)
  const [editingStallItemId, setEditingStallItemId] = useState<string | null>(null);
  const [selectedPresetItemId, setSelectedPresetItemId] = useState<string>('custom');
  const [itemName, setItemName] = useState('');
  const [itemCategory, setItemCategory] = useState<ItemCategory>('Cakes');
  const [customItemCategory, setCustomItemCategory] = useState('');
  const [itemTags, setItemTags] = useState<string[]>([]);
  const [tagDraft, setTagDraft] = useState('');
  const [itemDescription, setItemDescription] = useState('');
  const [itemUnit, setItemUnit] = useState('unit');
  const [pricingMode, setPricingMode] = useState<ProductPricingMode>('single');
  const [itemPrice, setItemPrice] = useState('');
  const [itemPrevPrice, setItemPrevPrice] = useState('');
  const [priceRangeNote, setPriceRangeNote] = useState('');
  const [priceVariantsDraft, setPriceVariantsDraft] = useState<
    Array<{ label: string; priceText: string }>
  >([
    { label: 'Small', priceText: '' },
    { label: 'Medium', priceText: '' },
    { label: 'Large', priceText: '' },
  ]);
  const [inStock, setInStock] = useState(true);
  const [itemQty, setItemQty] = useState('25');
  const [itemPhoto, setItemPhoto] = useState('');
  const [extraPhotos, setExtraPhotos] = useState<string[]>([]);
  const [productPhotoUploading, setProductPhotoUploading] = useState(false);
  const [productPhotoProgress, setProductPhotoProgress] = useState<string | null>(null);
  const [extraUploadingIdx, setExtraUploadingIdx] = useState<number | null>(null);
  const [productPhotoError, setProductPhotoError] = useState<string | null>(null);
  const [productImageLinkDraft, setProductImageLinkDraft] = useState('');
  const [photoLimitModalOpen, setPhotoLimitModalOpen] = useState(false);
  const [availableDays, setAvailableDays] = useState<MarketDay[]>(['Eke', 'Orie', 'Afor', 'Nkwo']);
  const [itemSaving, setItemSaving] = useState(false);
  const saveProductLockRef = useRef(false);
  const [itemStatusMsg, setItemStatusMsg] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [inventoryBusyId, setInventoryBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [inventoryMsg, setInventoryMsg] = useState<string | null>(null);

  // Optional AI Stall Redesign State
  const [itemAiRedesigned, setItemAiRedesigned] = useState(false);
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiSaving, setAiSaving] = useState(false);
  const aiSaveLockRef = useRef(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiDraft, setAiDraft] = useState<AiStallRedesignDraft | null>(null);

  // Phone-Only Vendor Login State
  const [authPhone, setAuthPhone] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Private Vendor Payout Bank Details (Safe Pay payouts only — hidden from buyers)
  const [payoutBankName, setPayoutBankName] = useState('');
  const [payoutAccountNumber, setPayoutAccountNumber] = useState('');
  const [payoutAccountName, setPayoutAccountName] = useState('');
  const [payoutSaving, setPayoutSaving] = useState(false);
  const [payoutMsg, setPayoutMsg] = useState<string | null>(null);
  const [payoutError, setPayoutError] = useState<string | null>(null);

  // Incoming Orders & Price Confirmations (Locked Message 2)
  const [orderDeliveryOptions, setOrderDeliveryOptions] = useState<Record<string, string>>({});
  const [orderActionBusyId, setOrderActionBusyId] = useState<string | null>(null);
  const [orderActionError, setOrderActionError] = useState<string | null>(null);
  const [orderSearchQuery, setOrderSearchQuery] = useState('');
  const [copiedConfirmOrderId, setCopiedConfirmOrderId] = useState<string | null>(null);
  const [fakePayReportOrderId, setFakePayReportOrderId] = useState<string | null>(null);
  const [fakePayReason, setFakePayReason] = useState('');

  // Vendor Wallet Statement Modal & KYC Verification State
  const [statementModalOpen, setStatementModalOpen] = useState(false);
  const [kycNin, setKycNin] = useState('');
  const [kycShopPhotoUrl, setKycShopPhotoUrl] = useState('');
  const [kycPhone, setKycPhone] = useState('');
  const [kycPhoneVerified, setKycPhoneVerified] = useState(false);
  const [kycOtpSentCode, setKycOtpSentCode] = useState<string | null>(null);
  const [kycOtpInput, setKycOtpInput] = useState('');
  const [kycPhotoUploading, setKycPhotoUploading] = useState(false);
  const [kycBusy, setKycBusy] = useState(false);
  const [kycMsg, setKycMsg] = useState<string | null>(null);
  const [kycError, setKycError] = useState<string | null>(null);

  const myStallOrders = useMemo(() => {
    if (!myStall && !activeActorId) return [];
    return orders.filter(
      (o) =>
        (myStall && o.stallId === myStall.id) ||
        (activeActorId && o.vendorOwnerId === activeActorId)
    );
  }, [orders, myStall, activeActorId]);

  type VendorInAppAlert = {
    id: string;
    title: string;
    message: string;
    orderCode?: string;
    read: boolean;
    createdAtMs: number;
    fromServer: boolean;
    isConfirmed?: boolean;
  };
  const [serverVendorAlerts, setServerVendorAlerts] = useState<VendorInAppAlert[]>([]);
  const [localReadAlertIds, setLocalReadAlertIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('ego_ole_vendor_read_alerts_v1');
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    const vendorIdParam = myStall?.vendorId || currentVendor?.id || activeActorId || '';
    const stallIdParam = myStall?.id || '';
    if (!vendorIdParam && !stallIdParam) return;
    let cancelled = false;
    const loadAlerts = async () => {
      try {
        const qs = new URLSearchParams();
        if (vendorIdParam) qs.set('vendorId', vendorIdParam);
        if (stallIdParam) qs.set('stallId', stallIdParam);
        const resp = await fetch(`/api/notifications/in-app?${qs.toString()}`);
        if (!resp.ok) return;
        const data = (await resp.json()) as {
          ok?: boolean;
          notifications?: Array<{
            id: string;
            eventType?: string;
            title: string;
            message: string;
            orderCode?: string;
            read?: boolean;
            createdAtMs?: number;
          }>;
        };
        if (!cancelled && Array.isArray(data.notifications)) {
          setServerVendorAlerts(
            data.notifications
              .filter((n) => n.eventType !== 'payment_confirmed')
              .map((n) => ({
                id: n.id,
                title: n.title,
                message: n.message,
                orderCode: n.orderCode,
                read: Boolean(n.read),
                createdAtMs: n.createdAtMs || Date.now(),
                fromServer: true,
              }))
          );
        }
      } catch {
        // offline fallback handled by Supabase-synced myStallOrders below
      }
    };
    void loadAlerts();
    const timer = window.setInterval(() => void loadAlerts(), 30000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [myStall?.id, myStall?.vendorId, currentVendor?.id, activeActorId]);

  const vendorNotifications = useMemo<VendorInAppAlert[]>(() => {
    const readSet = new Set(localReadAlertIds);
    const byOrder = new Map<string, VendorInAppAlert>();
    for (const srv of serverVendorAlerts) {
      const key = srv.orderCode || srv.id;
      byOrder.set(key, {
        ...srv,
        read: srv.read || readSet.has(srv.id),
      });
    }
    for (const ord of myStallOrders) {
      if (ord.paymentType !== 'direct') continue;
      if (byOrder.has(ord.orderCode)) {
        const existing = byOrder.get(ord.orderCode)!;
        byOrder.set(ord.orderCode, {
          ...existing,
          isConfirmed: ord.directPayStatus === 'paid' || ord.paymentConfirmedByVendor,
        });
        continue;
      }
      const alertId = `ord_alert_${ord.orderCode}`;
      const isConfirmed = ord.directPayStatus === 'paid' || Boolean(ord.paymentConfirmedByVendor);
      const hasReceipt = ord.directPayStatus === 'receipt_uploaded' || Boolean(ord.receiptImageUrl);

      let alertTitle = `EGO OLE: New Order (${ord.orderCode})`;
      let alertMsg = `New order ${ord.orderCode} created for ${ord.itemName}. Awaiting payment. Do not release goods.`;

      if (isConfirmed) {
        alertTitle = `EGO OLE: Payment Confirmed (${ord.orderCode})`;
        alertMsg = `Payment confirmed for ${ord.orderCode}, ${ord.itemName} (₦${Math.round(ord.totalAmount).toLocaleString('en-NG')}). Order is ready for fulfillment.`;
      } else if (hasReceipt) {
        alertTitle = `EGO OLE: Receipt Uploaded (${ord.orderCode})`;
        alertMsg = `Receipt uploaded for ${ord.orderCode}, ${ord.itemName}, ₦${Math.round(ord.totalAmount).toLocaleString('en-NG')}. Verify bank alert before releasing goods.`;
      }

      byOrder.set(ord.orderCode, {
        id: alertId,
        title: alertTitle,
        message: alertMsg,
        orderCode: ord.orderCode,
        read: readSet.has(alertId) || Boolean(ord.paymentConfirmedByVendor),
        createdAtMs: ord.paidAtMs || ord.snapshotTimestamp || Date.now(),
        fromServer: false,
        isConfirmed,
      });
    }
    return Array.from(byOrder.values()).sort((a, b) => b.createdAtMs - a.createdAtMs);
  }, [serverVendorAlerts, myStallOrders, localReadAlertIds]);

  const unreadVendorAlertCount = useMemo(
    () => vendorNotifications.filter((n) => !n.read && !n.isConfirmed).length,
    [vendorNotifications]
  );

  const handleMarkVendorAlertRead = (alert: VendorInAppAlert) => {
    setLocalReadAlertIds((prev) => {
      if (prev.includes(alert.id)) return prev;
      const next = [alert.id, ...prev].slice(0, 200);
      try {
        localStorage.setItem('ego_ole_vendor_read_alerts_v1', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
    if (alert.fromServer) {
      setServerVendorAlerts((prev) =>
        prev.map((a) => (a.id === alert.id ? { ...a, read: true } : a))
      );
      void fetch('/api/notifications/in-app/read', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: alert.id }),
      }).catch(() => {});
    }
  };

  const ownerIdsForWallet = useMemo(
    () =>
      Array.from(
        new Set(
          [activeActorId, currentVendor?.id, currentVendor?.ownerId, myStall?.ownerId, myStall?.vendorId].filter(
            (x): x is string => Boolean(x)
          )
        )
      ),
    [activeActorId, currentVendor, myStall]
  );

  const myKycRecord = useMemo(
    () => ownerIdsForWallet.map((id) => vendorKycRecords[id]).find(Boolean) || null,
    [ownerIdsForWallet, vendorKycRecords]
  );

  const myTrustSummary = useMemo(
    () =>
      getVendorTrustSummary({
        stall: myStall,
        vendor: currentVendor,
        kycRecord: myKycRecord,
        orders: myStallOrders,
      }),
    [myStall, currentVendor, myKycRecord, myStallOrders]
  );

  const myWalletMetrics = useMemo(
    () =>
      getVendorWalletMetrics({
        orders: myStallOrders,
        stallIds: myStall ? [myStall.id] : [],
        vendorOwnerIds: ownerIdsForWallet,
      }),
    [myStallOrders, myStall, ownerIdsForWallet]
  );

  useEffect(() => {
    const fallbackPhone = myKycRecord?.phone || myStall?.phone || currentVendor?.phone || '';
    if (fallbackPhone && !kycPhone) {
      setKycPhone(fallbackPhone);
    }
    const existingShopPhoto = myKycRecord?.shopPhotoUrl || myStall?.shopPhotoUrl || myStall?.image || '';
    if (existingShopPhoto && !kycShopPhotoUrl) {
      setKycShopPhotoUrl(existingShopPhoto);
    }
    if (myKycRecord?.phoneVerified || currentVendor?.phoneVerified || myStall?.phoneVerified) {
      setKycPhoneVerified(true);
    }
  }, [myKycRecord, myStall, currentVendor, kycPhone, kycShopPhotoUrl]);

  const handleKycShopPhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setKycError(null);
    setKycMsg(null);
    setKycPhotoUploading(true);
    try {
      const compressed = await compressImageForStorageUpload(file, 'profile');
      const entityKey = myStall?.id || currentVendor?.id || activeActorId || 'vendor-kyc';
      const url = await uploadProfileImageToStorage(compressed.blob, entityKey, 'shop-kyc');
      setKycShopPhotoUrl(url);
      setKycMsg('Shop verification photo uploaded.');
    } catch (err) {
      setKycError(formatUploadErrorMessage(err));
    } finally {
      setKycPhotoUploading(false);
    }
  };

  const handleSendKycOtp = () => {
    setKycError(null);
    const digits = cleanDigits(kycPhone || phone || currentVendor?.phone || '');
    if (digits.length < 10) {
      setKycError('Enter a valid 10+ digit vendor phone number first.');
      return;
    }
    const code = String(Math.floor(100000 + Math.random() * 900000));
    setKycOtpSentCode(code);
    setKycOtpInput(code);
    setKycMsg(`Verification code ready for ${digits}: ${code}. Tap Confirm Phone Code.`);
  };

  const handleConfirmKycOtp = () => {
    setKycError(null);
    const entered = cleanDigits(kycOtpInput);
    if (!kycOtpSentCode || entered !== kycOtpSentCode) {
      setKycError('Please enter the 6-digit phone verification code shown above.');
      return;
    }
    setKycPhoneVerified(true);
    setKycOtpSentCode(null);
    setKycMsg('Vendor phone number verified.');
  };

  const handleSubmitKyc = async (e: React.FormEvent) => {
    e.preventDefault();
    setKycError(null);
    setKycMsg(null);
    const ninDigits = cleanDigits(kycNin);
    if (ninDigits.length !== 11) {
      setKycError('Please enter your 11-digit NIN (only the last 4 digits are retained).');
      return;
    }
    const effectiveShopPhoto = (kycShopPhotoUrl || image || myStall?.image || '').trim();
    if (!effectiveShopPhoto) {
      setKycError('Please upload your Shop Photo (or upload your Stall Cover photo above).');
      return;
    }
    if (!kycPhoneVerified) {
      setKycError('Please complete Phone Verification above before submitting KYC.');
      return;
    }
    setKycBusy(true);
    try {
      const saved = await submitVendorKyc({
        nin: ninDigits,
        shopPhotoUrl: effectiveShopPhoto,
        phoneVerified: true,
        phone: (kycPhone || phone || currentVendor?.phone || '').trim(),
        stallId: myStall?.id,
        stallName: myStall?.stallName || stallName,
      });
      setKycNin('');
      setKycMsg(
        `Verified Vendor badge active (NIN ending in ••••${saved.ninLast4}). Your stall now displays the green Verified tick.`
      );
    } catch (err) {
      setKycError(err instanceof Error ? err.message : 'Unable to submit verification right now.');
    } finally {
      setKycBusy(false);
    }
  };

  const paymentMessagesEnabled = paymentSettings.paymentMessagesEnabled !== false;

  useEffect(() => {
    const orderParam = (searchParams.get('order') || '').trim();
    if (orderParam) {
      setOrderSearchQuery(orderParam);
      window.setTimeout(() => {
        const el = document.getElementById('vendor-orders-section');
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 250);
    }
  }, [searchParams]);

  useEffect(() => {
    if (location.hash === '#edit-stall') {
      setIsStallEditorOpen(true);
      window.setTimeout(() => {
        editStallSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 180);
    }
  }, [location.hash]);

  useEffect(() => {
    const srcBankName = myVendorPayoutBank?.bankName || myStall?.bankName || '';
    const srcAcctNum = myVendorPayoutBank?.accountNumber || myStall?.accountNumber || '';
    const srcAcctName = myVendorPayoutBank?.accountName || myStall?.accountName || '';
    if (srcAcctNum && !isOwnerSafePayAccount(srcAcctNum, paymentSettings.accountNumber)) {
      setPayoutBankName(srcBankName);
      setPayoutAccountNumber(srcAcctNum);
      setPayoutAccountName(srcAcctName);
    } else {
      setPayoutBankName('');
      setPayoutAccountNumber('');
      setPayoutAccountName('');
    }
  }, [myVendorPayoutBank, myStall?.bankName, myStall?.accountNumber, myStall?.accountName, paymentSettings.accountNumber]);

  const handleSavePayoutBank = async (e: React.FormEvent) => {
    e.preventDefault();
    setPayoutError(null);
    setPayoutMsg(null);
    if (payoutBankName.trim().length < 2) {
      setPayoutError('Please enter your bank name.');
      return;
    }
    const cleanNum = cleanDigits(payoutAccountNumber);
    if (cleanNum.length < 10) {
      setPayoutError('Please enter a valid 10-digit account number (or Opay/Moniepoint/PalmPay number).');
      return;
    }
    if (isOwnerSafePayAccount(cleanNum, paymentSettings.accountNumber)) {
      setPayoutError('Enter your own bank account number, not the EGO OLE SafePay account.');
      return;
    }
    if (payoutAccountName.trim().length < 2) {
      setPayoutError('Please enter the account name.');
      return;
    }
    setPayoutSaving(true);
    try {
      await saveVendorPayoutBank({
        bankName: payoutBankName.trim(),
        accountNumber: cleanNum.slice(0, 12),
        accountName: payoutAccountName.trim(),
      });
      setPayoutMsg('Vendor bank details saved for Direct Pay transfers and EGO OLE Safe Pay payouts.');
    } catch (err) {
      setPayoutError(err instanceof Error ? err.message : 'Unable to save bank details.');
    } finally {
      setPayoutSaving(false);
    }
  };

  // Combined list of categories for Stall multi-select pills
  const stallCategoryChoices = useMemo(() => {
    const out: string[] = [];
    const seen = new Set<string>();
    for (const c of [...allCategories, ...selectedCats]) {
      const resolved = resolveCategory(c) || formatCategoryDisplay(c);
      const key = normalizeCategoryKey(resolved);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      out.push(resolved);
    }
    return out;
  }, [allCategories, selectedCats, resolveCategory]);

  const availableLgaTowns = useMemo(
    () => getTownsForStateAndLga(customState, customLga, markets),
    [customState, customLga, markets]
  );

  const effectiveTownValue =
    selectedTown === '__other_town__' ? customTownInput.trim() : selectedTown.trim();

  const lgaFilteredMarkets = useMemo(
    () =>
      getMarketsForStateAndLga(customState, customLga, markets, effectiveTownValue).filter(
        (m) => m.status === 'active'
      ),
    [customState, customLga, markets, effectiveTownValue]
  );

  const syncedStallIdRef = useRef<string | null>(null);
  const prefilledFromParamsRef = useRef(false);
  const prevServerCoverRef = useRef<string>('');
  const prevServerProfileRef = useRef<string>('');
  const prevServerMarketIdRef = useRef<string>('');

  const mapStallToSelectValue = (s: NonNullable<typeof myStall>): string => {
    const locType = getEffectiveStallLocationType(s);
    if (locType === 'home_shop') return '__home_shop__';
    if (locType === 'online_only') return '__online_only__';
    if (s.stallLocationType === 'other' && !s.marketId) return '__unlisted_market__';
    return s.marketId;
  };

  useEffect(() => {
    if (myStall || prefilledFromParamsRef.current) return;
    const paramMarketId = searchParams.get('marketId');
    const paramCity = searchParams.get('city');
    if (!paramMarketId && !paramCity) return;
    prefilledFromParamsRef.current = true;

    const matchedMarket = paramMarketId ? markets.find((m) => m.id === paramMarketId) : undefined;
    const nextCity: SECity = matchedMarket
      ? resolveMarketCity(matchedMarket) || 'Awka'
      : SE_CITIES.includes(paramCity as SECity)
        ? (paramCity as SECity)
        : 'Awka';

    if (matchedMarket) {
      setMarketId(matchedMarket.id);
      setIsHomeBased(false);
      setCustomState(matchedMarket.state);
      setCustomLga(matchedMarket.lga);
      const tList = getTownsForStateAndLga(matchedMarket.state, matchedMarket.lga, markets);
      const matchedTown = (matchedMarket.town || '').trim();
      if (matchedTown && tList.includes(matchedTown)) {
        setSelectedTown(matchedTown);
        setCustomTownInput('');
      } else if (matchedTown) {
        setSelectedTown('__other_town__');
        setCustomTownInput(matchedTown);
      } else {
        setSelectedTown(tList[0] || '');
      }
    } else {
      const cityMeta = SE_CITY_STATE_MAP[nextCity];
      setCustomState(cityMeta.state);
      setCustomLga(cityMeta.defaultLga);
      const tList = getTownsForStateAndLga(cityMeta.state, cityMeta.defaultLga, markets);
      setSelectedTown(tList[0] || '');
      setCustomTownInput('');
      const firstCityMarket = markets.find(
        (m) => m.status === 'active' && m.state === cityMeta.state && m.lga === cityMeta.defaultLga
      );
      if (firstCityMarket) {
        setMarketId(firstCityMarket.id);
      }
    }
  }, [myStall, searchParams, markets]);

  useEffect(() => {
    if (myStall) {
      const serverCover = myStall.image || '';
      const serverProfile = myStall.profileImage || '';
      const serverSelectValue = mapStallToSelectValue(myStall);
      if (syncedStallIdRef.current !== myStall.id) {
        syncedStallIdRef.current = myStall.id;
        prevServerCoverRef.current = serverCover;
        prevServerProfileRef.current = serverProfile;
        prevServerMarketIdRef.current = serverSelectValue;
        setStallName(myStall.stallName);
        setVendorName(myStall.vendorName);
        setPhone(myStall.phone);
        setMarketId(serverSelectValue);
        const stallState: SEState = myStall.state || initialVendorState;
        const stallLga =
          myStall.lga && (STATE_LGAS[stallState] || []).includes(myStall.lga)
            ? myStall.lga
            : STATE_LGAS[stallState][0];
        setCustomState(stallState);
        setCustomLga(stallLga);
        const townsForLga = getTownsForStateAndLga(stallState, stallLga, markets);
        const rawStallTown = (myStall.town || myStall.townOrMarket || getEffectiveVendorTown(myStall)).trim();
        const matchedExistingTown = townsForLga.find(
          (t) => t.toLowerCase() === rawStallTown.toLowerCase()
        );
        if (matchedExistingTown) {
          setSelectedTown(matchedExistingTown);
          setCustomTownInput('');
        } else if (rawStallTown) {
          setSelectedTown('__other_town__');
          setCustomTownInput(rawStallTown);
        } else {
          setSelectedTown(townsForLga[0] || '');
          setCustomTownInput('');
        }
        setStallNumber(myStall.stallNumber || '');
        setOpeningHours(myStall.openingHours || '');
        setPickupAvailable(myStall.pickupAvailable !== false);
        setPickupLocation(myStall.pickupLocation || myStall.landmark || '');
        setDeliveryConfig({
          targetAudienceArea: myStall.targetAudienceArea || '',
          offersDelivery: stallOffersDelivery(myStall),
          deliveryInMarketEnabled: Boolean(myStall.deliveryInMarketEnabled),
          deliveryInMarketFee:
            typeof myStall.deliveryInMarketFee === 'number' && myStall.deliveryInMarketFee > 0
              ? String(myStall.deliveryInMarketFee)
              : '',
          deliveryInTownEnabled: Boolean(myStall.deliveryInTownEnabled),
          deliveryInTownFee:
            typeof myStall.deliveryInTownFee === 'number' && myStall.deliveryInTownFee > 0
              ? String(myStall.deliveryInTownFee)
              : '',
          deliveryInLgaEnabled: Boolean(myStall.deliveryInLgaEnabled),
          deliveryInLgaFee:
            typeof myStall.deliveryInLgaFee === 'number' && myStall.deliveryInLgaFee > 0
              ? String(myStall.deliveryInLgaFee)
              : '',
          deliveryInStateEnabled: Boolean(myStall.deliveryInStateEnabled),
          deliveryInStateFee:
            typeof myStall.deliveryInStateFee === 'number' && myStall.deliveryInStateFee > 0
              ? String(myStall.deliveryInStateFee)
              : '',
          deliveryOtherSEEnabled: Boolean(myStall.deliveryOtherSEEnabled),
          deliveryOtherSEFee:
            typeof myStall.deliveryOtherSEFee === 'number' && myStall.deliveryOtherSEFee > 0
              ? String(myStall.deliveryOtherSEFee)
              : '',
          deliveryAreas: myStall.deliveryAreas || '',
          estimatedDeliveryTime: myStall.estimatedDeliveryTime || '',
          deliveryNote: myStall.deliveryNote || '',
        });
        setDeliveryNote(myStall.deliveryNote || '');
        setImage(serverCover);
        setProfileImage(serverProfile);
        setAreaName(myStall.areaName || '');
        setLandmark(myStall.landmark || '');
        setLatitude(typeof myStall.latitude === 'number' ? myStall.latitude : undefined);
        setLongitude(typeof myStall.longitude === 'number' ? myStall.longitude : undefined);
        setShowExactLocation(myStall.showExactLocation !== false);
        setIsHomeBased(Boolean(myStall.isHomeBased));
        setDescription(myStall.description);
        setSelectedCats(myStall.categories);
      } else {
        if (prevServerCoverRef.current !== serverCover) {
          prevServerCoverRef.current = serverCover;
          setImage(serverCover);
        }
        if (prevServerProfileRef.current !== serverProfile) {
          prevServerProfileRef.current = serverProfile;
          setProfileImage(serverProfile);
        }
        if (prevServerMarketIdRef.current !== serverSelectValue) {
          prevServerMarketIdRef.current = serverSelectValue;
          setMarketId(serverSelectValue);
        }
        if (myStall.openingHours !== undefined && myStall.openingHours !== openingHours) {
          setOpeningHours(myStall.openingHours || '');
        }
        if (myStall.stallNumber !== undefined && myStall.stallNumber !== stallNumber) {
          setStallNumber(myStall.stallNumber || '');
        }
      }
    } else if (currentVendor) {
      syncedStallIdRef.current = null;
      setVendorName((prev) => prev || latestVendorRequest?.name || currentVendor.brandName);
      setStallName((prev) => prev || latestVendorRequest?.marketOrStall || currentVendor.brandName);
      setPhone((prev) => (prev === '+234' || !prev ? currentVendor.phone : prev));
      if (latestVendorRequest?.whatTheySell) {
        setDescription((prev) => prev || `What we sell: ${latestVendorRequest.whatTheySell}`);
      }
    } else if (user) {
      syncedStallIdRef.current = null;
      setVendorName(user.displayName || '');
    }
  }, [myStall, currentVendor, user, latestVendorRequest]);

  const toggleCategory = (cat: ItemCategory) => {
    const targetKey = normalizeCategoryKey(cat);
    setSelectedCats((prev) => {
      const exists = prev.some((c) => normalizeCategoryKey(c) === targetKey);
      if (exists) {
        return prev.length > 1 ? prev.filter((c) => normalizeCategoryKey(c) !== targetKey) : prev;
      }
      if (prev.length >= 12) return prev;
      return [...prev, cat];
    });
  };

  const handleAddCustomStallCategory = () => {
    const formatted = formatCategoryDisplay(customStallCatInput).slice(0, 60);
    if (formatted.length < 2) return;
    const key = normalizeCategoryKey(formatted);
    setSelectedCats((prev) => {
      if (prev.some((c) => normalizeCategoryKey(c) === key)) return prev;
      return [...prev, formatted].slice(0, 12);
    });
    setCustomStallCatInput('');
    setShowCustomStallCatInput(false);
  };

  const toggleAvailableDay = (day: MarketDay) => {
    setAvailableDays((prev) =>
      prev.includes(day) ? (prev.length > 1 ? prev.filter((d) => d !== day) : prev) : [...prev, day]
    );
  };

  const handlePresetItemChange = (id: string) => {
    setSelectedPresetItemId(id);
    if (id === 'custom') return;
    const found = items.find((i) => i.id === id);
    if (found) {
      setItemName(found.name);
      const resolved = resolveCategory(found.category);
      if (allCategories.some((c) => normalizeCategoryKey(c) === normalizeCategoryKey(resolved))) {
        setItemCategory(resolved);
        setCustomItemCategory('');
      } else {
        setItemCategory(OTHER_CATEGORY_SENTINEL);
        setCustomItemCategory(resolved);
      }
      setItemUnit(found.unit);
    }
  };

  const handleAddTag = () => {
    if (!tagDraft.trim()) return;
    const parsed = parseTagsInput(tagDraft, 5);
    setItemTags((prev) => {
      const seen = new Set(prev.map((t) => t.toLowerCase()));
      const next = [...prev];
      for (const t of parsed) {
        if (!seen.has(t.toLowerCase()) && next.length < 5) {
          seen.add(t.toLowerCase());
          next.push(t);
        }
      }
      return next;
    });
    setTagDraft('');
  };

  const handleRemoveTag = (tagToRemove: string) => {
    setItemTags((prev) => prev.filter((t) => t !== tagToRemove));
  };

  const startEditingItem = (si: StallItem, scrollToForm = true) => {
    setEditingStallItemId(si.id);
    setSelectedPresetItemId('custom');
    setItemName(si.itemName);
    const resolvedCat = resolveCategory(si.category) || si.category;
    const matched = allCategories.find((c) => normalizeCategoryKey(c) === normalizeCategoryKey(resolvedCat));
    if (matched) {
      setItemCategory(matched);
      setCustomItemCategory('');
    } else {
      setItemCategory(OTHER_CATEGORY_SENTINEL);
      setCustomItemCategory(resolvedCat);
    }
    setItemUnit(si.unit);
    const existingVariants = normalizeVariants(si.priceVariants);
    if (si.pricingMode === 'variants' || existingVariants.length > 0) {
      setPricingMode('variants');
      setPriceVariantsDraft(
        existingVariants.length > 0
          ? existingVariants.map((v) => ({ label: v.label, priceText: String(v.price) }))
          : [{ label: '', priceText: si.price > 0 ? String(si.price) : '' }]
      );
      setPriceRangeNote('');
      setItemPrice(si.price > 0 ? String(si.price) : '');
      setItemPrevPrice(si.previousPrice > 0 ? String(si.previousPrice) : '');
    } else {
      const exactVal = si.price > 0 ? si.price : si.minPrice || 0;
      setPricingMode('single');
      setItemPrice(exactVal > 0 ? String(exactVal) : '');
      setItemPrevPrice(si.previousPrice > 0 ? String(si.previousPrice) : '');
      setPriceRangeNote('');
    }
    setInStock(si.inStock !== false);
    setItemQty(String(si.qty));
    setItemPhoto(si.photo || '');
    setExtraPhotos(Array.isArray(si.extraPhotos) ? si.extraPhotos.slice(0, 9) : []);
    setProductPhotoError(null);
    setProductImageLinkDraft('');
    setItemTags(Array.isArray(si.tags) ? si.tags.slice(0, 5) : []);
    setTagDraft('');
    setItemDescription(si.description || '');
    setItemAiRedesigned(Boolean(si.aiRedesigned));
    setAvailableDays(si.availableDays.length > 0 ? si.availableDays : ['Eke']);
    setItemStatusMsg(null);
    setFormError(null);
    if (scrollToForm) {
      setTimeout(() => {
        productFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 40);
    }
  };

  const resetProductForm = () => {
    setEditingStallItemId(null);
    setSelectedPresetItemId('custom');
    setItemName('');
    setItemCategory('Cakes');
    setCustomItemCategory('');
    setItemTags([]);
    setTagDraft('');
    setItemDescription('');
    setPricingMode('single');
    setItemPrice('');
    setItemPrevPrice('');
    setPriceRangeNote('');
    setPriceVariantsDraft([
      { label: 'Small', priceText: '' },
      { label: 'Medium', priceText: '' },
      { label: 'Large', priceText: '' },
    ]);
    setInStock(true);
    setItemQty('25');
    setItemPhoto('');
    setExtraPhotos([]);
    setProductPhotoError(null);
    setProductImageLinkDraft('');
    setItemAiRedesigned(false);
  };

  useEffect(() => {
    if (initialMode === 'edit-product' && routeItemId && myItems.length > 0) {
      const target = myItems.find((si) => si.id === routeItemId);
      if (target && editingStallItemId !== target.id) {
        startEditingItem(target, false);
      }
    } else if (initialMode === 'add-product' && editingStallItemId) {
      resetProductForm();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialMode, routeItemId, myItems]);

  const handleProductPhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (isPureBuyer || !canManageVendorPictures) {
      setProductPhotoError(BUYER_CANNOT_CHANGE_PICTURE_MSG);
      return;
    }
    if (!myStall && !isAdmin) {
      setProductPhotoError(VENDOR_OWN_STALL_ONLY_MSG);
      return;
    }
    if (!file) return;
    setProductPhotoError(null);
    setFormError(null);
    setProductPhotoUploading(true);
    setProductPhotoProgress('Compressing to max 800KB... 25%');
    try {
      const compressed = await compressImageForStorageUpload(file, 'product', (pct, stage) => {
        setProductPhotoProgress(`${stage} ${pct}%`);
      });
      setProductPhotoProgress('Uploading to Supabase Storage (product-images)... 80%');
      const entityKey = myStall?.id || editingStallItemId || 'product';
      const publicUrl = await uploadProductImageToStorage(compressed.blob, entityKey, 'main');
      setItemPhoto(publicUrl);
      setProductPhotoProgress(null);
    } catch (err) {
      setProductPhotoProgress(null);
      setProductPhotoError(formatUploadErrorMessage(err));
    } finally {
      setProductPhotoUploading(false);
    }
  };

  const handleExtraPhotoSelect = async (
    slotIdx: number | null,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (isPureBuyer || !canManageVendorPictures) {
      setProductPhotoError(BUYER_CANNOT_CHANGE_PICTURE_MSG);
      return;
    }
    if (!myStall && !isAdmin) {
      setProductPhotoError(VENDOR_OWN_STALL_ONLY_MSG);
      return;
    }
    if (files.length === 0) return;
    setProductPhotoError(null);

    const maxAllowed = planStatus.maxPhotosPerProduct;
    const isReplacingExisting = slotIdx !== null && slotIdx < extraPhotos.length;

    // Replacing an existing slot keeps total count unchanged; adding new photos must respect plan limit
    if (!isReplacingExisting) {
      const currentTotal = (itemPhoto ? 1 : 0) + extraPhotos.length;
      if (currentTotal + files.length > maxAllowed) {
        setProductPhotoError(
          maxAllowed === 1
            ? 'Upgrade Plan to add more pictures. Your current plan allows only 1 picture per product.'
            : `Upgrade Plan to add more pictures. Your current plan allows up to ${maxAllowed} pictures per product.`
        );
        setPhotoLimitModalOpen(true);
        return;
      }
    }

    const entityKey = myStall?.id || editingStallItemId || 'product';
    setExtraUploadingIdx(slotIdx !== null ? slotIdx : extraPhotos.length);
    try {
      if (isReplacingExisting && slotIdx !== null) {
        const compressed = await compressImageForStorageUpload(files[0], 'product-extra');
        const publicUrl = await uploadProductImageToStorage(
          compressed.blob,
          entityKey,
          `extra-${slotIdx + 1}`
        );
        setExtraPhotos((prev) => {
          const next = [...prev];
          next[slotIdx] = publicUrl;
          return next.filter(Boolean);
        });
      } else {
        const maxNewSlots = Math.max(0, maxAllowed - (itemPhoto ? 1 : 0) - extraPhotos.length);
        const filesToProcess = files.slice(0, maxNewSlots);
        if (filesToProcess.length === 0) {
          setProductPhotoError(
            maxAllowed === 1
              ? 'Upgrade Plan to add more pictures. Your current plan allows only 1 picture per product.'
              : `Upgrade Plan to add more pictures. Your current plan allows up to ${maxAllowed} pictures per product.`
          );
          setPhotoLimitModalOpen(true);
          return;
        }
        const processedList: string[] = [];
        for (let i = 0; i < filesToProcess.length; i++) {
          const f = filesToProcess[i];
          const compressed = await compressImageForStorageUpload(f, 'product-extra');
          const publicUrl = await uploadProductImageToStorage(
            compressed.blob,
            entityKey,
            `extra-${extraPhotos.length + i + 1}`
          );
          processedList.push(publicUrl);
        }
        const maxExtraCount = Math.max(0, maxAllowed - 1);
        if (!itemPhoto && processedList.length > 0) {
          setItemPhoto(processedList[0]);
          if (processedList.length > 1) {
            setExtraPhotos((prev) =>
              [...prev, ...processedList.slice(1)].filter(Boolean).slice(0, maxExtraCount)
            );
          }
        } else {
          setExtraPhotos((prev) =>
            [...prev, ...processedList].filter(Boolean).slice(0, maxExtraCount)
          );
        }
      }
    } catch (err) {
      setProductPhotoError(formatUploadErrorMessage(err));
    } finally {
      setExtraUploadingIdx(null);
    }
  };

  const handleRemoveExtraPhoto = (slotIdx: number) => {
    setExtraPhotos((prev) => prev.filter((_, idx) => idx !== slotIdx));
  };

  const handleInventoryChangePhoto = async (
    si: StallItem,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (isPureBuyer || !canManageVendorPictures) {
      setFormError(BUYER_CANNOT_CHANGE_PICTURE_MSG);
      return;
    }
    if (!isAdmin && (!myStall || si.stallId !== myStall.id)) {
      setFormError(VENDOR_OWN_STALL_ONLY_MSG);
      return;
    }
    if (!file) return;
    setFormError(null);
    setInventoryMsg(null);
    setInventoryBusyId(si.id);
    try {
      const compressed = await compressImageForStorageUpload(file, 'product');
      const publicUrl = await uploadProductImageToStorage(
        compressed.blob,
        si.id || myStall?.id || 'product',
        'main'
      );
      await updateProductPhoto(si.id, publicUrl);
      setInventoryMsg(`Saved Successfully! "${si.itemName}" picture updated in Supabase.`);
      if (editingStallItemId === si.id) {
        setItemPhoto(publicUrl);
      }
    } catch (err) {
      setFormError(formatUploadErrorMessage(err));
    } finally {
      setInventoryBusyId(null);
    }
  };

  const handleInventoryConfirmDelete = async (si: StallItem) => {
    setFormError(null);
    setInventoryMsg(null);
    setInventoryBusyId(si.id);
    try {
      await deleteVendorStallItem(si.id);
      setConfirmDeleteId(null);
      setInventoryMsg(`"${si.itemName}" deleted from your stall.`);
      if (editingStallItemId === si.id) {
        resetProductForm();
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to delete product.');
    } finally {
      setInventoryBusyId(null);
    }
  };

  const derivedLocationType: StallLocationType =
    marketId === '__home_shop__'
      ? 'home_shop'
      : marketId === '__online_only__'
        ? 'online_only'
        : 'in_market';

  const effectiveMarketIdForSave =
    marketId === '__home_shop__'
      ? '__home_shop__'
      : marketId === '__online_only__'
        ? '__online_only__'
        : marketId === '__unlisted_market__'
          ? '__other_market__'
          : marketId;

  const myPendingMarket = useMemo(
    () =>
      myStall
        ? pendingMarkets.find((pm) => pm.id === myStall.marketId) || null
        : null,
    [myStall, pendingMarkets]
  );

  const buildDeliverySaveFields = () => {
    const dCfg = deliveryConfig;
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
    const activeFees = [
      dCfg.deliveryInMarketEnabled ? feeMarket : null,
      dCfg.deliveryInTownEnabled ? feeTown : null,
      dCfg.deliveryInLgaEnabled ? feeLga : null,
      dCfg.deliveryInStateEnabled ? feeState : null,
      dCfg.deliveryOtherSEEnabled ? feeAllSe : null,
    ].filter((f): f is number => f !== null);
    const lowestFee = dCfg.offersDelivery && activeFees.length > 0 ? Math.min(...activeFees) : 0;

    return {
      targetAudienceArea: dCfg.targetAudienceArea || undefined,
      offersDelivery: dCfg.offersDelivery,
      deliveryFee: lowestFee,
      deliveryAreas: dCfg.offersDelivery ? (dCfg.deliveryAreas || '').trim() || undefined : undefined,
      estimatedDeliveryTime: dCfg.offersDelivery
        ? (dCfg.estimatedDeliveryTime || '').trim() || undefined
        : undefined,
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
      deliveryNote: deliveryNote.trim(),
    };
  };

  const handleSaveStall = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setStallStatusMsg(null);
    if (!vendorName.trim() || vendorName.trim().length < 2) {
      setFormError('Real Name is required');
      return;
    }
    if (!isValidNigerianPhone(normalizePhone(phone))) {
      setFormError(PHONE_VALIDATION_ERROR);
      return;
    }
    if (!customState) {
      setFormError('Please select your State.');
      return;
    }
    if (!customLga) {
      setFormError('Please select your LGA.');
      return;
    }
    if (!effectiveTownValue) {
      setFormError('Please select or type your Town.');
      return;
    }

    if (marketId === '__unlisted_market__' && pendingMarketName.trim().length < 2) {
      setFormError('Please type your Market Name (at least 2 characters).');
      return;
    }

    if (marketId === '__home_shop__') {
      if (areaName.trim().length < 2) {
        setFormError('Please enter your Shop Address (e.g. No. 5 Market Road / Shop 14) below.');
        return;
      }
      if (landmark.trim().length < 2) {
        setFormError('Please enter your Landmark / Junction (e.g. Near UNIZIK Gate) below.');
        return;
      }
      if (typeof latitude !== 'number' || typeof longitude !== 'number') {
        setFormError('Please pin your shop or nearby junction on the map below so buyers can find you.');
        return;
      }
    }

    if (!deliveryConfig.targetAudienceArea) {
      setFormError('Please select your Target Audience Area.');
      return;
    }
    if (
      deliveryConfig.offersDelivery &&
      !deliveryConfig.deliveryInMarketEnabled &&
      !deliveryConfig.deliveryInTownEnabled &&
      !deliveryConfig.deliveryInLgaEnabled &&
      !deliveryConfig.deliveryInStateEnabled &&
      !deliveryConfig.deliveryOtherSEEnabled
    ) {
      setFormError('Please select at least one Delivery Coverage level and set its Delivery Fee.');
      return;
    }
    if (
      Number(deliveryConfig.deliveryInMarketFee) < 0 ||
      Number(deliveryConfig.deliveryInTownFee) < 0 ||
      Number(deliveryConfig.deliveryInLgaFee) < 0 ||
      Number(deliveryConfig.deliveryInStateFee) < 0 ||
      Number(deliveryConfig.deliveryOtherSEFee) < 0
    ) {
      setFormError('Delivery fee cannot be negative.');
      return;
    }

    const extraCustom =
      showCustomStallCatInput && customStallCatInput.trim().length >= 2
        ? [formatCategoryDisplay(customStallCatInput)]
        : [];
    const finalCategories = [...selectedCats, ...extraCustom];

    const submittedPendingMarketName = pendingMarketName.trim();
    const isSubmittingUnlisted = marketId === '__unlisted_market__';

    const effectiveTown =
      effectiveTownValue ||
      areaName.trim() ||
      markets.find((m) => m.id === effectiveMarketIdForSave)?.town ||
      customLga;

    const cleanBankName = payoutBankName.trim();
    const cleanBankNum = cleanDigits(payoutAccountNumber).slice(0, 12);
    const cleanBankAcctName = payoutAccountName.trim();
    if (cleanBankNum && isOwnerSafePayAccount(cleanBankNum, paymentSettings.accountNumber)) {
      setFormError('Enter your own bank account number, not the EGO OLE SafePay account.');
      return;
    }
    if (
      (cleanBankName || cleanBankNum || cleanBankAcctName) &&
      (!cleanBankName || cleanBankNum.length < 10 || !cleanBankAcctName)
    ) {
      setFormError('To update Bank Details, fill Bank Name, 10-digit Account Number, and Account Name.');
      return;
    }

    const deliverySaveFields = buildDeliverySaveFields();

    setStallSaving(true);
    try {
      await saveVendorStall({
        stallId: myStall?.id,
        vendorName: vendorName.trim(),
        stallName: stallName.trim() || vendorName.trim(),
        phone,
        marketId: effectiveMarketIdForSave,
        stallLocationType:
          marketId === '__online_only__'
            ? 'online'
            : marketId === '__unlisted_market__'
              ? 'other'
              : 'physical',
        image,
        profileImage,
        areaName,
        landmark,
        latitude,
        longitude,
        showExactLocation,
        isHomeBased: derivedLocationType === 'home_shop' ? true : isHomeBased,
        locationType: derivedLocationType,
        stallNumber: stallNumber.trim() || undefined,
        openingHours: openingHours.trim(),
        customLocation:
          marketId === '__unlisted_market__' ? submittedPendingMarketName : undefined,
        customState,
        customLga,
        town: effectiveTown,
        townOrMarket: effectiveTown,
        pickupAvailable,
        pickupLocation: pickupLocation.trim() || landmark.trim() || effectiveTown,
        ...(cleanBankName && cleanBankNum.length >= 10 && cleanBankAcctName
          ? {
              bankName: cleanBankName,
              accountNumber: cleanBankNum,
              accountName: cleanBankAcctName,
            }
          : {}),
        ...deliverySaveFields,
        unlistedMarket: isSubmittingUnlisted
          ? {
              name: submittedPendingMarketName,
              state: customState,
              lga: customLga,
              marketDay: pendingMarketDay,
              location: pendingMarketLocation.trim() || effectiveTown || customLga,
            }
          : undefined,
        description:
          description.trim().length >= 4
            ? description
            : `${stallName.trim()} selling quality goods at fair market prices.`,
        categories: finalCategories,
      });
      await updateUserNotificationPrefs({
        displayName: vendorName.trim() || stallName.trim(),
        whatsappNumber: phone.trim(),
      });
      if (extraCustom.length > 0) {
        setSelectedCats(finalCategories.slice(0, 12));
        setCustomStallCatInput('');
        setShowCustomStallCatInput(false);
      }
      if (isSubmittingUnlisted) {
        setPendingMarketName('');
        setPendingMarketLocation('');
        setStallStatusMsg(
          `Stall saved! "${submittedPendingMarketName}" saved as Pending for Admin approval.`
        );
      } else {
        setStallStatusMsg(
          image || profileImage
            ? 'Stall saved and picture is live.'
            : 'Stall saved to live directory.'
        );
      }
    } catch (err) {
      setFormError(formatUploadErrorMessage(err));
    } finally {
      setStallSaving(false);
    }
  };

  const dailyUploadsToday = myStall ? getStallDailyUploadCount(myStall.id) : 0;
  const atDailyUploadLimit =
    !isAdmin &&
    !editingStallItemId &&
    planStatus.dailyUploadLimit >= 0 &&
    dailyUploadsToday >= planStatus.dailyUploadLimit;
  const atStarterLimit =
    !editingStallItemId &&
    planStatus.productLimit >= 0 &&
    myItems.length >= planStatus.productLimit;
  const productAddBlocked =
    !editingStallItemId && (onboardingBlocked || planExpired || atStarterLimit || atDailyUploadLimit);
  const maxPhotosAllowed = planStatus.maxPhotosPerProduct;
  const totalPhotosCount = (itemPhoto ? 1 : 0) + extraPhotos.length;
  const atPhotoLimit = totalPhotosCount >= maxPhotosAllowed;
  const isOverDowngradedLimit = totalPhotosCount > maxPhotosAllowed;

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!myStall) return;
    if (saveProductLockRef.current || itemSaving) return;
    setFormError(null);
    setProductPhotoError(null);
    setItemStatusMsg(null);

    if (onboardingPending && !editingStallItemId) {
      setFormError(
        `Your vendor request is awaiting Admin approval. Admin will contact you on WhatsApp ${VENDOR_WHATSAPP_NUMBER_DISPLAY}.`
      );
      return;
    }

    if (onboardingRejected && !editingStallItemId) {
      setFormError(
        `Your vendor onboarding request was rejected. Contact Admin on WhatsApp ${VENDOR_WHATSAPP_NUMBER_DISPLAY}.`
      );
      return;
    }

    if (planExpired && !editingStallItemId) {
      setFormError('Temporarily Closed - Renew Plan. Renew your vendor plan to add products.');
      openPlanPaymentModal(planStatus.plan.amountNaira <= 0 ? nextUpgradePlan.id : planStatus.plan.id);
      return;
    }

    if (atStarterLimit) {
      setFormError('You have reached your plan limit, upgrade to add more products');
      openPlanPaymentModal(nextUpgradePlan.id);
      return;
    }

    if (atDailyUploadLimit) {
      setFormError('Daily upload limit reached. You can add more tomorrow.');
      return;
    }

    const maxAllowedExtras = Math.max(0, maxPhotosAllowed - 1);
    const effectiveMainPhoto = itemPhoto.trim() || extraPhotos.find(Boolean)?.trim() || '';
    const rawRemainingExtras = itemPhoto.trim()
      ? extraPhotos.filter(Boolean)
      : extraPhotos.filter(Boolean).slice(1);
    const editingExistingTarget = editingStallItemId
      ? myItems.find((si) => si.id === editingStallItemId)
      : undefined;
    const prevSavedPhotoCount = editingExistingTarget
      ? (editingExistingTarget.photo?.trim() ? 1 : 0) +
        (Array.isArray(editingExistingTarget.extraPhotos)
          ? editingExistingTarget.extraPhotos.filter(Boolean).length
          : 0)
      : 0;
    const totalSubmittedPhotos = (effectiveMainPhoto ? 1 : 0) + rawRemainingExtras.length;
    if (!isAdmin && totalSubmittedPhotos > maxPhotosAllowed && totalSubmittedPhotos > prevSavedPhotoCount) {
      setProductPhotoError(
        `Your ${planStatus.plan.name} plan allows up to ${maxPhotosAllowed} ${
          maxPhotosAllowed === 1 ? 'picture' : 'pictures'
        } per product. Remove extra pictures or upgrade your plan.`
      );
      setFormError(
        `Your ${planStatus.plan.name} plan allows up to ${maxPhotosAllowed} ${
          maxPhotosAllowed === 1 ? 'picture' : 'pictures'
        } per product.`
      );
      setPhotoLimitModalOpen(true);
      return;
    }
    const remainingExtras =
      !isAdmin && !editingExistingTarget
        ? rawRemainingExtras.slice(0, maxAllowedExtras)
        : rawRemainingExtras;
    const editingLegacyWithoutPhoto = Boolean(
      editingExistingTarget &&
        !editingExistingTarget.photo?.trim() &&
        (!Array.isArray(editingExistingTarget.extraPhotos) ||
          editingExistingTarget.extraPhotos.length === 0)
    );

    if (!effectiveMainPhoto && !editingLegacyWithoutPhoto) {
      setProductPhotoError('Please add photo of this product');
      setFormError('Please add photo of this product');
      productFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }

    if (itemName.trim().length < 2) {
      setFormError('Please provide a product name (at least 2 characters).');
      return;
    }

    const buildPricingPayload = ():
      | {
          ok: true;
          pricingMode: ProductPricingMode;
          price: number;
          previousPrice: number;
          priceVaries: boolean;
          minPrice: number;
          maxPrice: number;
          priceRangeNote: string;
          priceVariants: ProductPriceVariant[];
        }
      | { ok: false; error: string } => {
      if (pricingMode === 'variants') {
        const hasIncompleteRow = priceVariantsDraft.some(
          (row) =>
            (row.label.trim().length > 0 && (!Number.isFinite(Number(row.priceText)) || Number(row.priceText) <= 0)) ||
            (row.label.trim().length === 0 && Number(row.priceText) > 0)
        );
        const normalized = normalizeVariants(
          priceVariantsDraft.map((row) => ({
            label: row.label,
            price: Number(row.priceText) || 0,
          }))
        );
        if (normalized.length === 0 || hasIncompleteRow) {
          return { ok: false, error: MISSING_PRICE_ERROR_MSG };
        }
        const pricesOnly = normalized.map((v) => v.price);
        const minNum = Math.min(...pricesOnly);
        const maxNum = Math.max(...pricesOnly);
        return {
          ok: true,
          pricingMode: 'variants',
          price: minNum,
          previousPrice: minNum,
          priceVaries: true,
          minPrice: minNum,
          maxPrice: maxNum,
          priceRangeNote: '',
          priceVariants: normalized,
        };
      }

      const priceNum = Math.round(Number(itemPrice));
      if (!Number.isFinite(priceNum) || priceNum <= 0) {
        return { ok: false, error: MISSING_PRICE_ERROR_MSG };
      }
      const prevNum = Math.round(Number(itemPrevPrice));
      return {
        ok: true,
        pricingMode: 'single',
        price: priceNum,
        previousPrice: Number.isFinite(prevNum) && prevNum > 0 ? prevNum : priceNum,
        priceVaries: false,
        minPrice: priceNum,
        maxPrice: priceNum,
        priceRangeNote: '',
        priceVariants: [],
      };
    };

    const pricingResult = buildPricingPayload();
    if (!pricingResult.ok) {
      setFormError(pricingResult.error);
      productFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    const effectiveCategory =
      itemCategory === OTHER_CATEGORY_SENTINEL ? customItemCategory.trim() : itemCategory.trim();

    if (effectiveCategory.length < 2) {
      setFormError('Please type what you sell in the custom category box (at least 2 characters).');
      return;
    }

    // Merge any un-submitted draft tags typed in the textbox (up to 5 total)
    const draftParsed = tagDraft.trim() ? parseTagsInput(tagDraft, 5) : [];
    const combinedTags: string[] = [];
    const seenTags = new Set<string>();
    for (const t of [...itemTags, ...draftParsed]) {
      const k = t.toLowerCase();
      if (!seenTags.has(k) && combinedTags.length < 5) {
        seenTags.add(k);
        combinedTags.push(t);
      }
    }

    const savedName = itemName.trim();
    saveProductLockRef.current = true;
    setItemSaving(true);
    try {
      await saveStallItem({
        stallItemId: editingStallItemId || undefined,
        stallId: myStall.id,
        itemId:
          !editingStallItemId && selectedPresetItemId !== 'custom'
            ? selectedPresetItemId
            : undefined,
        itemName: savedName,
        category: effectiveCategory,
        unit: itemUnit.trim() || 'unit',
        price: pricingResult.price,
        previousPrice: pricingResult.previousPrice,
        priceVaries: pricingResult.priceVaries,
        pricingMode: pricingResult.pricingMode,
        minPrice: pricingResult.minPrice,
        maxPrice: pricingResult.maxPrice,
        priceRangeNote: pricingResult.priceRangeNote,
        priceVariants: pricingResult.priceVariants,
        inStock,
        qty: inStock ? Math.max(1, Number(itemQty) || 1) : 0,
        photo: effectiveMainPhoto,
        extraPhotos: remainingExtras,
        tags: combinedTags,
        description: itemDescription.trim(),
        availableDays,
        aiRedesigned: itemAiRedesigned,
      });
      setItemStatusMsg(
        editingStallItemId
          ? `"${savedName}" updated and live on your stall right now.`
          : `"${savedName}" added and live on your stall under "${formatCategoryDisplay(effectiveCategory)}".`
      );
      resetProductForm();
      if (initialMode === 'edit-product' && routeItemId) {
        navigate('/vendor/dashboard', { replace: true });
      }
    } catch (err) {
      const friendly = formatUploadErrorMessage(err);
      setFormError(
        friendly === 'Upload failed - Please try again' && err instanceof Error
          ? err.message
          : friendly
      );
    } finally {
      saveProductLockRef.current = false;
      setItemSaving(false);
    }
  };

  const applyAiDraftToForm = (draft: AiStallRedesignDraft) => {
    const { enhancedPhoto, suggestion } = draft;
    setItemPhoto(enhancedPhoto);
    setItemName(suggestion.suggestedTitle);
    setItemDescription(suggestion.suggestedDescription);
    const resolvedCat =
      resolveCategory(suggestion.suggestedCategory) || suggestion.suggestedCategory;
    const matchedCat = allCategories.find(
      (c) => normalizeCategoryKey(c) === normalizeCategoryKey(resolvedCat)
    );
    if (matchedCat) {
      setItemCategory(matchedCat);
      setCustomItemCategory('');
    } else {
      setItemCategory(OTHER_CATEGORY_SENTINEL);
      setCustomItemCategory(resolvedCat);
    }
    setItemTags(suggestion.suggestedTags.slice(0, 5));
    setTagDraft('');
    if (pricingMode === 'single' && suggestion.suggestedFairPrice > 0) {
      setItemPrice(String(suggestion.suggestedFairPrice));
    }
    setItemAiRedesigned(true);
    setProductPhotoError(null);
    setFormError(null);
  };

  const handleOpenAiRedesign = async () => {
    if (!myStall) return;
    if (productAddBlocked) return;
    if (!itemPhoto.trim()) {
      setProductPhotoError('Please add photo of this product first before using AI Redesign.');
      setFormError('Please add photo of this product first before using AI Redesign.');
      return;
    }

    setProductPhotoError(null);
    setFormError(null);
    setAiError(null);
    setAiDraft(null);
    setAiModalOpen(true);
    setAiLoading(true);

    try {
      const rawPhoto = itemPhoto;
      const effectiveCat =
        itemCategory === OTHER_CATEGORY_SENTINEL ? customItemCategory.trim() : itemCategory.trim();
      const suggestion = await requestAiStallRedesign({
        photoDataUrl: rawPhoto,
        itemName: itemName.trim(),
        description: itemDescription.trim(),
        category: effectiveCat,
        unit: itemUnit || 'unit',
        currentPrice: Number(itemPrice) || 0,
        stallName: myStall.stallName,
        marketName: myStall.marketName,
        state: myStall.state,
        availableCategories: allCategories,
      });
      const enhancedPhoto = await renderEnhancedSquareStallCard(rawPhoto, suggestion.photoAnalysis);
      setAiDraft({
        rawPhoto,
        enhancedPhoto,
        suggestion,
      });
    } catch (err) {
      setAiError(
        err instanceof Error ? err.message : 'Unable to run AI Redesign right now. Please try again.'
      );
    } finally {
      setAiLoading(false);
    }
  };

  const handleAiAccept = async (draft: AiStallRedesignDraft) => {
    if (!myStall) return;
    if (aiSaveLockRef.current || aiSaving) return;
    const { enhancedPhoto, suggestion } = draft;
    applyAiDraftToForm(draft);

    const effectiveCat = (
      resolveCategory(suggestion.suggestedCategory) ||
      suggestion.suggestedCategory ||
      'Foodstuff'
    ).trim();

    const normalizedDraftVariants = normalizeVariants(
      priceVariantsDraft.map((row) => ({
        label: row.label,
        price: Number(row.priceText) || 0,
      }))
    );
    const fallbackSinglePrice = Math.max(
      1,
      Math.round(suggestion.suggestedFairPrice || Number(itemPrice) || 1000)
    );

    let acceptMode: ProductPricingMode = 'single';
    let acceptPrice = fallbackSinglePrice;
    let acceptPrevPrice =
      Number(itemPrevPrice) > 0 ? Math.round(Number(itemPrevPrice)) : fallbackSinglePrice;
    let acceptMin = fallbackSinglePrice;
    let acceptMax = fallbackSinglePrice;
    let acceptNote = '';
    let acceptVariants: ProductPriceVariant[] = [];
    let acceptVaries = false;

    if (pricingMode === 'variants' && normalizedDraftVariants.length > 0) {
      const pricesOnly = normalizedDraftVariants.map((v) => v.price);
      acceptMode = 'variants';
      acceptMin = Math.min(...pricesOnly);
      acceptMax = Math.max(...pricesOnly);
      acceptPrice = acceptMin;
      acceptPrevPrice = acceptMin;
      acceptNote = '';
      acceptVariants = normalizedDraftVariants;
      acceptVaries = true;
    }

    aiSaveLockRef.current = true;
    setAiSaving(true);
    setAiError(null);
    try {
      await saveStallItem({
        stallItemId: editingStallItemId || undefined,
        stallId: myStall.id,
        itemId:
          !editingStallItemId && selectedPresetItemId !== 'custom'
            ? selectedPresetItemId
            : undefined,
        itemName: suggestion.suggestedTitle.trim(),
        category: effectiveCat,
        unit: itemUnit.trim() || 'unit',
        price: acceptPrice,
        previousPrice: acceptPrevPrice,
        priceVaries: acceptVaries,
        pricingMode: acceptMode,
        minPrice: acceptMin,
        maxPrice: acceptMax,
        priceRangeNote: acceptNote,
        priceVariants: acceptVariants,
        inStock,
        qty: inStock ? Math.max(1, Number(itemQty) || 1) : 0,
        photo: enhancedPhoto,
        extraPhotos: extraPhotos.filter(Boolean).slice(0, Math.max(0, maxPhotosAllowed - 1)),
        tags: suggestion.suggestedTags.slice(0, 5),
        description: suggestion.suggestedDescription.trim(),
        availableDays,
        aiRedesigned: true,
      });
      setAiModalOpen(false);
      setAiDraft(null);
      setItemStatusMsg(
        editingStallItemId
          ? `AI Redesign accepted — "${suggestion.suggestedTitle}" updated in place (no duplicate created).`
          : `AI Redesign accepted — "${suggestion.suggestedTitle}" added and live on your stall.`
      );
      resetProductForm();
      if (initialMode === 'edit-product' && routeItemId) {
        navigate('/vendor/dashboard', { replace: true });
      }
    } catch (err) {
      setAiError(
        err instanceof Error ? err.message : 'Unable to save AI Redesigned product right now.'
      );
    } finally {
      aiSaveLockRef.current = false;
      setAiSaving(false);
    }
  };

  const handleAiEditInForm = (draft: AiStallRedesignDraft) => {
    applyAiDraftToForm(draft);
    setAiModalOpen(false);
    setAiDraft(null);
    setItemStatusMsg(
      'AI Redesign loaded into the form below. Edit any field and tap Save to publish.'
    );
  };

  const handleAiCancel = () => {
    setAiModalOpen(false);
    setAiDraft(null);
    setAiError(null);
  };

  const handleVendorAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    const normalizedPhone = normalizePhone(authPhone);
    if (!isValidNigerianPhone(normalizedPhone)) {
      setAuthError(PHONE_VALIDATION_ERROR);
      return;
    }

    setAuthBusy(true);
    try {
      await enterVendorWithPhone(normalizedPhone);
      setAuthPhone('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to enter stall. Please try again.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogoutSwitchStall = async () => {
    await signOutUser();
    setAuthPhone('');
    setAuthError(null);
    navigate('/vendor/login', { replace: true });
  };

  if (!authReady) {
    return (
      <div className="mx-auto max-w-4xl px-4 sm:px-6 py-16 text-center text-sm text-[#333333] dark:text-[#F5F5F5]">
        Loading vendor session...
      </div>
    );
  }

  if (!activeActorId || (!currentVendor && !isAdmin)) {
    return (
      <div className="space-y-12 py-8 sm:py-10">
        <div className="mx-auto max-w-lg px-4 sm:px-6">
          <div className="rounded-2xl border-2 border-[#0A0A0A] bg-[#FFFFFF] text-[#0A0A0A] overflow-hidden shadow-lg">
            {/* Black #0A0A0A Header */}
            <div className="bg-[#0A0A0A] text-[#FFFFFF] px-5 py-5 flex items-center gap-3.5 border-b border-[#333333]">
              <BrandLogo sizeClass="h-12 w-12" />
              <div>
                <h1 className="text-xl sm:text-2xl font-extrabold text-[#FFFFFF]">
                  Vendor Login - For Sellers
                </h1>
                <p className="text-xs sm:text-sm text-[#F5F5F5]">
                  Enter your phone number once — no password, email, or OTP needed.
                </p>
              </div>
            </div>

            {/* White #FFFFFF Body */}
            <div className="p-5 sm:p-6 space-y-5 bg-[#FFFFFF] text-[#0A0A0A]">
              {isPureBuyer && (
                <div
                  role="alert"
                  className="rounded-xl border-2 border-[#DC2626] bg-[#DC2626]/10 px-3.5 py-2.5 text-xs sm:text-sm font-bold text-[#DC2626] flex items-center gap-2"
                >
                  <Lock className="h-4 w-4 shrink-0" />
                  <span>
                    {BUYER_CANNOT_CHANGE_PICTURE_MSG} Sign in with your Vendor phone number below to manage your own stall &amp; product pictures.
                  </span>
                </div>
              )}
              <form onSubmit={handleVendorAuthSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-sm font-extrabold text-[#0A0A0A] flex items-center gap-1.5">
                    <Phone className="h-4 w-4 text-[#D4AF37]" />
                    Phone Number
                  </label>
                  <Input
                    required
                    type="tel"
                    inputMode="tel"
                    value={authPhone}
                    onChange={(e) => {
                      setAuthPhone(normalizePhone(e.target.value));
                      if (authError) setAuthError(null);
                    }}
                    placeholder="e.g. 0813 861 1234 or +234 813 861 1234"
                    className="h-12 text-base font-mono tracking-wide bg-[#FFFFFF] text-[#0A0A0A] border-2 border-[#333333]/30 focus:border-[#D4AF37]"
                  />
                </div>

                {authError && (
                  <div
                    role="alert"
                    className="rounded-xl border-2 border-[#DC2626] bg-[#DC2626]/10 px-3.5 py-2.5 text-sm font-bold text-[#DC2626]"
                  >
                    {authError}
                  </div>
                )}

                <Button
                  type="submit"
                  disabled={authBusy}
                  className="w-full h-14 rounded-xl bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 text-base font-extrabold"
                >
                  <span>{authBusy ? 'Entering Stall...' : 'Enter My Stall'}</span>
                  <ArrowRight className="h-5 w-5" />
                </Button>
              </form>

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

        <VendorOnboardingCard compact />

        <VendorPricingSection />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-8 space-y-8">
      {/* Anti-Scam Safety Banner */}
      <div
        role="alert"
        className="rounded-xl border-2 border-[#D4AF37] bg-[#FFFBEB] dark:bg-[#1E1A0D] px-4 py-3 text-xs sm:text-sm font-extrabold text-[#78350F] dark:text-[#FDE68A] flex items-start gap-2.5"
      >
        <ShieldCheck className="h-5 w-5 text-[#B45309] dark:text-[#D4AF37] shrink-0 mt-0.5" />
        <span>{VENDOR_SAFETY_WARNING_TEXT}</span>
      </div>
      {/* Vendor Dashboard Header — Black #0A0A0A with Gold #D4AF37 CTA */}
      <div className="rounded-2xl bg-[#0A0A0A] text-[#FFFFFF] border-b-2 border-[#D4AF37] p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <BrandLogo sizeClass="h-11 w-11" />
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#FFFFFF]">
              {initialMode === 'add-product'
                ? 'Add New Product'
                : initialMode === 'edit-product' || editingStallItemId
                  ? 'Edit Product'
                  : 'Vendor Dashboard'}
            </h1>
            <p className="text-xs sm:text-sm text-[#F5F5F5] mt-0.5">
              Logged in as{' '}
              <span className="font-semibold text-[#D4AF37]">
                {currentVendor
                  ? `${currentVendor.phone} - ${currentVendor.brandName}`
                  : user?.email || 'Vendor'}
              </span>
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {myStall && (
            planExpired || onboardingBlocked ? (
              <Button
                type="button"
                size="sm"
                disabled
                className="bg-[#D4AF37]/50 text-[#0A0A0A] font-extrabold opacity-60 cursor-not-allowed"
              >
                <Lock className="h-3.5 w-3.5" />
                Add Product
              </Button>
            ) : (
              <Button asChild size="sm" className="bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 font-extrabold">
                <Link to="/vendor/add-product">
                  <Plus className="h-4 w-4" />
                  Add Product
                </Link>
              </Button>
            )
          )}
          {initialMode !== 'dashboard' && (
            <Button asChild size="sm" className="bg-[#FFFFFF] text-[#0A0A0A] hover:bg-[#F5F5F5] font-bold">
              <Link to="/vendor/dashboard">My Stall & Inventory</Link>
            </Button>
          )}
          {isAdmin && (
            <Button asChild size="sm" className="bg-[#FFFFFF] text-[#0A0A0A] hover:bg-[#F5F5F5] font-bold">
              <Link to="/ego-ole-owner-2026">Admin Dashboard</Link>
            </Button>
          )}
          {myStall && (
            <Button
              type="button"
              size="sm"
              onClick={() => {
                setIsStallEditorOpen(true);
                window.setTimeout(() => {
                  editStallSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }, 60);
              }}
              className="border border-[#D4AF37] bg-[#1A1A1A] text-[#D4AF37] hover:bg-[#D4AF37] hover:text-[#0A0A0A] font-extrabold"
            >
              <Pencil className="h-3.5 w-3.5" />
              Edit Stall
            </Button>
          )}
          {myStall && (
            <Button asChild size="sm" className="border border-[#D4AF37] bg-transparent text-[#D4AF37] hover:bg-[#D4AF37]/10 font-bold">
              <Link to={`/stall/${myStall.slug || myStall.id}`}>
                View Public Stall
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            onClick={handleLogoutSwitchStall}
            className="border border-[#FFFFFF]/30 bg-transparent text-[#FFFFFF] hover:bg-[#FFFFFF]/10 font-bold"
          >
            <LogOut className="h-3.5 w-3.5" />
            Logout / Switch Stall
          </Button>
        </div>
      </div>

      {/* Live Plan Expiry Notification Banner (3 days Yellow / 1 day Orange / Expired Red) */}
      <PlanExpiryBanner
        banner={vendorExpiryBanner}
        onRenew={() =>
          openPlanPaymentModal(planStatus.plan.id === 'starter' ? 'weekly' : planStatus.plan.id)
        }
      />

      {/* Vendor Rent & Plan Status Card (Pay to Activate / Renew / Upgrade) */}
      <div className="rounded-2xl border-2 border-[#D4AF37] bg-[#0A0A0A] text-[#FFFFFF] p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-sm">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`rounded-md px-2 py-0.5 text-[11px] font-extrabold ${
                planExpired
                  ? 'bg-[#DC2626] text-[#FFFFFF]'
                  : 'bg-[#FFFFFF]/10 text-[#D4AF37] border border-[#D4AF37]/40'
              }`}
            >
              {planExpired ? 'EXPIRED' : 'ACTIVE'}
            </span>
            {latestPayment && (
              <span
                className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-extrabold ${
                  latestPayment.status === 'pending'
                    ? 'bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/50'
                    : latestPayment.status === 'approved'
                      ? 'bg-[#16A34A]/20 text-[#86EFAC] border border-[#16A34A]/50'
                      : 'bg-[#DC2626]/20 text-[#FCA5A5] border border-[#DC2626]/50'
                }`}
              >
                {latestPayment.status === 'pending' ? (
                  <>
                    <Clock className="h-3 w-3" />
                    Payment Pending ({latestPayment.planName})
                  </>
                ) : latestPayment.status === 'approved' ? (
                  <>
                    <Check className="h-3 w-3" />
                    Payment Approved
                  </>
                ) : (
                  <>
                    <XCircle className="h-3 w-3" />
                    Payment Rejected
                  </>
                )}
              </span>
            )}
          </div>

          <p className="text-base sm:text-lg font-extrabold text-[#FFFFFF]">
            Your Plan: {planStatus.plan.name} -{' '}
            {planExpired ? (
              <span className="text-[#F87171]">Expired (Temporarily Closed - Renew Plan)</span>
            ) : (
              <span className="text-[#D4AF37]">Expires in {planStatus.remainingLabel}</span>
            )}
          </p>

          <p className="text-xs text-[#F5F5F5]/85">
            {planStatus.productLimit >= 0
              ? `Products used: ${myItems.length}/${planStatus.productLimit}`
              : `Unlimited products active (${myItems.length} published)`}
            {' · '}
            {planStatus.dailyUploadLimit >= 0
              ? `Today: ${dailyUploadsToday}/${planStatus.dailyUploadLimit} uploads`
              : `Today: ${dailyUploadsToday} uploads (Unlimited)`}
            {' · '}
            {`${planStatus.maxPhotosPerProduct} ${planStatus.maxPhotosPerProduct === 1 ? 'photo' : 'photos'} / product · 3 days grace`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Button
            type="button"
            onClick={() =>
              openPlanPaymentModal(
                planStatus.plan.id === 'starter' ? 'weekly' : planStatus.plan.id
              )
            }
            className="bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 font-extrabold h-11 px-4"
          >
            {planStatus.plan.id === 'starter' || planExpired ? 'Pay to Activate / Upgrade' : 'Renew / Upgrade'}
          </Button>
          <a
            href="#vendor-plans"
            className="inline-flex items-center justify-center h-11 px-4 rounded-xl border border-[#D4AF37] text-[#D4AF37] hover:bg-[#D4AF37]/10 text-xs font-extrabold transition-colors"
          >
            Compare All Plans
          </a>
        </div>
      </div>

      {/* Vendor Wallet & Business Dashboard (Bank-Ready Clean White + Emerald) */}
      <section className="rounded-2xl border border-[#E2E8F0] dark:border-[#262626] bg-[#FFFFFF] dark:bg-[#0A0A0A] p-4 sm:p-6 shadow-sm space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#F0FDF4] dark:bg-[#052E16] border border-[#16A34A]/30 text-[#16A34A]">
                <Wallet className="h-4 w-4" />
              </span>
              <h2 className="text-lg sm:text-xl font-extrabold text-[#0F172A] dark:text-[#FFFFFF]">
                Vendor Wallet &amp; Business Dashboard
              </h2>
              {!myTrustSummary.isVerified && (
                <a
                  href="#kyc-verification"
                  className="inline-flex items-center gap-1 rounded-md border border-[#CBD5E1] dark:border-[#333333] px-2 py-0.5 text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1] hover:border-[#16A34A]"
                >
                  Verify NIN + Shop + Phone
                </a>
              )}
            </div>
            <VendorTrustLine
              trustScore={myTrustSummary.trustScore}
              salesCount={myTrustSummary.salesCount}
              rating={myTrustSummary.rating}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              asChild
              size="sm"
              variant="outline"
              className="whitespace-nowrap shrink-0 border-[#CBD5E1] dark:border-[#333333] font-bold"
            >
              <Link to="/vendor/transactions">
                <FileText className="h-3.5 w-3.5" />
                Transactions History
              </Link>
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() =>
                downloadTransactionsCsv({
                  vendorName: currentVendor?.brandName || vendorName || 'Vendor',
                  stallName: myStall?.stallName || stallName || 'My Stall',
                  orders: myStallOrders,
                  wallet: myWalletMetrics,
                })
              }
              className="whitespace-nowrap shrink-0 border-[#CBD5E1] dark:border-[#333333] font-bold"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => setStatementModalOpen(true)}
              className="whitespace-nowrap shrink-0 bg-[#16A34A] hover:bg-[#15803D] text-[#FFFFFF] font-bold"
            >
              <Printer className="h-3.5 w-3.5" />
              Statement (PDF)
            </Button>
            <Button
              asChild
              size="sm"
              variant="outline"
              className="whitespace-nowrap shrink-0 border-[#16A34A]/40 text-[#15803D] dark:text-[#4ADE80] font-bold"
            >
              <Link to="/partners#vendor-loans">
                <Landmark className="h-3.5 w-3.5" />
                Vendor Loans
              </Link>
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {[
            { label: 'Total Sales Today', val: formatNaira(myWalletMetrics.todaySales), emerald: false },
            { label: 'This Week', val: formatNaira(myWalletMetrics.weekSales), emerald: false },
            { label: 'This Month', val: formatNaira(myWalletMetrics.monthSales), emerald: false },
            {
              label: 'Pending Balance (Escrow)',
              val: formatNaira(myWalletMetrics.pendingBalance),
              emerald: false,
            },
            {
              label: 'Available Balance',
              val: formatNaira(myWalletMetrics.availableBalance),
              emerald: true,
            },
          ].map((stat) => (
            <div
              key={stat.label}
              className={`rounded-xl border p-3.5 space-y-1 ${
                stat.emerald
                  ? 'border-[#16A34A]/40 bg-[#F0FDF4] dark:bg-[#052E16]/35'
                  : 'border-[#E2E8F0] dark:border-[#262626] bg-[#F8FAFC] dark:bg-[#111827]/40'
              }`}
            >
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
                {stat.label}
              </p>
              <p
                className={`font-mono text-lg sm:text-xl font-extrabold tabular-nums ${
                  stat.emerald
                    ? 'text-[#15803D] dark:text-[#4ADE80]'
                    : 'text-[#0F172A] dark:text-[#FFFFFF]'
                }`}
              >
                {stat.val}
              </p>
            </div>
          ))}
        </div>

        <VendorSalesChart series={myWalletMetrics.dailySeries} />
      </section>

      {formError && (
        <div
          role="alert"
          className="rounded-xl border-2 border-[#DC2626] bg-[#DC2626]/10 px-4 py-3 text-sm font-bold text-[#DC2626] dark:text-[#F87171]"
        >
          {formError}
        </div>
      )}

      {onboardingPending && (
        <div
          role="status"
          className="rounded-xl border-2 border-[#D4AF37] bg-[#0A0A0A] text-[#FFFFFF] px-4 py-4 space-y-3"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <p className="text-sm font-extrabold text-[#D4AF37] flex items-center gap-1.5">
                <Clock className="h-4 w-4 shrink-0" />
                Status: PENDING REVIEW — Waiting for Admin Approval
              </p>
              <p className="text-xs text-[#F5F5F5]/90">
                Your stall is hidden from public buyers until Admin approves.
                {latestVendorRequest?.planName && (
                  <>
                    {' '}
                    Selected Plan:{' '}
                    <strong className="text-[#FFFFFF]">
                      {latestVendorRequest.planName}
                      {latestVendorRequest.planAmount !== undefined
                        ? ` (${
                            latestVendorRequest.planAmount === 0
                              ? 'FREE'
                              : formatNaira(latestVendorRequest.planAmount)
                          })`
                        : ''}
                    </strong>
                    .
                  </>
                )}{' '}
                {latestVendorRequest?.planAmount && latestVendorRequest.planAmount > 0
                  ? 'Paid plan stays Pending Review until payment is confirmed AND Admin approves.'
                  : 'Starter Trial na free — only Admin approval is needed.'}
              </p>
            </div>
            <p className="text-xs text-[#9CA3AF] shrink-0">
              Need help?{' '}
              <a
                href={VENDOR_WHATSAPP_ONBOARDING_URL}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[#9CA3AF] hover:text-[#25D366] underline underline-offset-2"
              >
                <MessageCircle className="h-3.5 w-3.5 text-[#25D366] shrink-0" />
                Chat with us on WhatsApp
              </a>
            </p>
          </div>
          {latestVendorRequest?.planAmount !== undefined && latestVendorRequest.planAmount > 0 && (
            <div className="rounded-lg border border-[#D4AF37]/60 bg-[#1A1608] p-3 text-xs space-y-1">
              <p className="font-extrabold text-[#D4AF37] uppercase tracking-wider">
                Bank Transfer Payment Instructions ({formatNaira(latestVendorRequest.planAmount)})
              </p>
              <p className="text-[#F5F5F5]/90">
                Bank: <strong>{paymentSettings.bankName}</strong> · Account Number:{' '}
                <strong className="font-mono text-[#D4AF37]">{paymentSettings.accountNumber}</strong> · Name:{' '}
                <strong>{paymentSettings.accountName}</strong>
              </p>
              <p className="text-[#CCCCCC]">
                Use your phone number ({currentVendor?.phone || latestVendorRequest.phone}) as narration. Your stall activates after payment confirmation AND Admin approval.
              </p>
            </div>
          )}
        </div>
      )}

      {!myVendorPayoutBank && (!myStall?.accountNumber || isOwnerSafePayAccount(myStall.accountNumber, paymentSettings.accountNumber)) && (
        <div
          role="alert"
          className="rounded-xl border-2 border-amber-500 bg-amber-50 dark:bg-amber-950/35 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="space-y-0.5">
            <p className="text-xs sm:text-sm font-extrabold text-amber-950 dark:text-amber-200 flex items-center gap-1.5">
              <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
              Add your Payout Bank Details to enable Direct Pay &amp; Safe Pay payouts
            </p>
            <p className="text-[11px] sm:text-xs text-amber-900 dark:text-amber-100/90">
              Buyers currently see &ldquo;Vendor has not added bank details yet. Please use Safe Pay or WhatsApp Order.&rdquo; at checkout until you save your own bank account below.
            </p>
          </div>
          <a
            href="#vendor-bank-details"
            className="inline-flex items-center justify-center min-h-[38px] px-4 rounded-lg bg-amber-600 hover:bg-amber-700 text-[#FFFFFF] text-xs font-extrabold shrink-0"
          >
            Add Bank Details
          </a>
        </div>
      )}

      {onboardingRejected && (
        <div
          role="alert"
          className="rounded-xl border-2 border-[#DC2626] bg-[#DC2626]/10 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="space-y-1">
            <p className="text-xs sm:text-sm font-extrabold text-[#DC2626] dark:text-[#F87171]">
              Status: REJECTED — Your application was rejected by Admin
            </p>
            {(latestVendorRequest?.rejectionReason || myStall?.rejectionReason) ? (
              <p className="text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                Reason: {latestVendorRequest?.rejectionReason || myStall?.rejectionReason}
              </p>
            ) : (
              <p className="text-xs text-[#333333] dark:text-[#F5F5F5]">
                Update your stall details below or contact Admin on WhatsApp {VENDOR_WHATSAPP_NUMBER_DISPLAY}.
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {myStall && (
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setIsStallEditorOpen(true);
                  editStallSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
                className="bg-[#0A0A0A] text-[#D4AF37] hover:bg-[#0A0A0A]/90 font-extrabold"
              >
                Edit Stall Details
              </Button>
            )}
            <a
              href={VENDOR_WHATSAPP_ONBOARDING_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center gap-2 min-h-[40px] px-4 rounded-xl bg-[#25D366] text-[#FFFFFF] hover:bg-[#25D366]/90 text-xs font-extrabold transition-colors shrink-0"
            >
              <MessageCircle className="h-4 w-4 shrink-0" />
              Chat Admin ({VENDOR_WHATSAPP_NUMBER_DISPLAY})
            </a>
          </div>
        </div>
      )}

      {myStall?.status === 'suspended' && (
        <div
          role="alert"
          className="rounded-xl border-2 border-[#DC2626] bg-[#DC2626]/10 px-4 py-3 text-xs sm:text-sm font-bold text-[#DC2626] dark:text-[#F87171]"
        >
          Your stall is currently suspended by Admin and is hidden from buyers. Contact support on 0911 658 6105 to reactivate it.
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Create / Edit Stall + Private Payout Bank Details */}
        <div
          className={`lg:col-span-5 min-w-0 space-y-6 ${
            initialMode !== 'dashboard' && myStall ? 'order-2 lg:order-1' : ''
          }`}
        >
        <Card id="edit-stall" ref={editStallSectionRef} className="p-4 sm:p-6 space-y-5 scroll-mt-24">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <BrandLogo sizeClass="h-9 w-9" />
              <div>
                <h2 className="text-lg font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                  {myStall ? 'My Stall' : '1. My Stall — Create Stall'}
                </h2>
                <p className="text-xs text-[#333333] dark:text-[#F5F5F5] mt-0.5">
                  {myStall
                    ? 'Edit your cover photo, avatar, hours, delivery coverage, or bank details anytime.'
                    : 'Connect your online storefront to a physical Igbo market.'}
                </p>
              </div>
            </div>
            {myStall && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsStallEditorOpen((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-[#D4AF37] bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 text-xs font-extrabold cursor-pointer"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  {isStallEditorOpen ? 'Hide Editor' : 'Edit Stall'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const inv = document.getElementById('vendor-inventory');
                    if (inv) inv.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }}
                  className="inline-flex items-center gap-1 h-9 px-3 rounded-lg border border-[#333333]/25 dark:border-[#FFFFFF]/25 text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF] hover:border-[#D4AF37] cursor-pointer"
                >
                  <Camera className="h-3.5 w-3.5 text-[#D4AF37]" />
                  Product Photos ({myItems.length})
                </button>
              </div>
            )}
          </div>

          {(!myStall || isStallEditorOpen) && (
          <>

          <StallPictureUploader
            stallId={myStall?.id || makeSafeId(stallName || phone || vendorName || 'stall')}
            stallName={stallName || myStall?.stallName || 'My Stall'}
            coverImage={image}
            profileImage={profileImage}
            savedCoverImage={myStall?.image || ''}
            savedProfileImage={myStall?.profileImage || ''}
            pictureHidden={Boolean(myStall?.pictureHidden)}
            canEdit={canManageVendorPictures}
            lockedMessage={BUYER_CANNOT_CHANGE_PICTURE_MSG}
            onChangeCover={setImage}
            onChangeProfile={setProfileImage}
            onSavePictures={
              myStall
                ? async (cover, profile) => {
                    await updateStallPictures({
                      stallId: myStall.id,
                      image: cover,
                      profileImage: profile,
                    });
                  }
                : stallName.trim().length >= 2 &&
                    vendorName.trim().length >= 2 &&
                    phone.trim().length >= 7 &&
                    (marketId !== '__unlisted_market__' || pendingMarketName.trim().length >= 2)
                  ? async (cover, profile) => {
                      await saveVendorStall({
                        vendorName,
                        stallName,
                        phone,
                        marketId: effectiveMarketIdForSave,
                        image: cover,
                        profileImage: profile,
                        areaName,
                        landmark,
                        latitude,
                        longitude,
                        showExactLocation,
                        isHomeBased: derivedLocationType === 'home_shop' ? true : isHomeBased,
                        locationType: derivedLocationType,
                        customState,
                        customLga,
                        town: effectiveTownValue || customLga,
                        townOrMarket: effectiveTownValue || areaName.trim() || customLga,
                        pickupAvailable,
                        pickupLocation: pickupLocation.trim() || landmark.trim(),
                        ...buildDeliverySaveFields(),
                        unlistedMarket:
                          marketId === '__unlisted_market__'
                            ? {
                                name: pendingMarketName.trim(),
                                state: customState,
                                lga: customLga,
                                marketDay: pendingMarketDay,
                                location: pendingMarketLocation.trim() || effectiveTownValue || customLga,
                              }
                            : undefined,
                        description:
                          description.trim().length >= 4
                            ? description
                            : `${stallName.trim()} selling quality goods at fair market prices.`,
                        categories: selectedCats,
                      });
                    }
                  : undefined
            }
          />

          <form
            onSubmit={handleSaveStall}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                const target = e.target as HTMLElement | null;
                const tag = target?.tagName?.toLowerCase() || '';
                const type = (target as HTMLInputElement | HTMLButtonElement | null)?.type?.toLowerCase() || '';
                if (tag !== 'textarea' && !(tag === 'button' && type === 'submit')) {
                  e.preventDefault();
                }
              }
            }}
            className="space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]">Real Name *</label>
                <Input
                  required
                  value={vendorName}
                  onChange={(e) => setVendorName(e.target.value)}
                  placeholder="e.g. Glory Nwugo"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]">WhatsApp / Phone *</label>
                <Input
                  required
                  type="tel"
                  inputMode="tel"
                  value={phone}
                  onChange={(e) => setPhone(normalizePhone(e.target.value))}
                  placeholder="0813 861 1234 or +234 813 861 1234"
                  className="font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]">
                  Brand Name (Optional - leave empty if you no get brand name)
                </label>
                <Input
                  value={stallName}
                  onChange={(e) => setStallName(e.target.value)}
                  placeholder="e.g. Glory's Fresh Smoothies"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]">
                  Stall Number (Optional)
                </label>
                <Input
                  value={stallNumber}
                  onChange={(e) => setStallNumber(e.target.value)}
                  placeholder="e.g. Line B, Shop 14"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-[#D4AF37]" />
                Opening Hours (Optional)
              </label>
              <Input
                value={openingHours}
                onChange={(e) => setOpeningHours(e.target.value)}
                placeholder="e.g. Mon - Sat, 7:00 AM - 6:30 PM"
              />
            </div>



            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]">
                    State (South East Nigeria) *
                  </label>
                  <select
                    aria-label="Vendor State"
                    value={customState}
                    onChange={(e) => {
                      const nextState = e.target.value as SEState;
                      const nextLga = STATE_LGAS[nextState]?.[0] || '';
                      const nextTowns = getTownsForStateAndLga(nextState, nextLga, markets);
                      const nextTown = nextTowns[0] || '';
                      setCustomState(nextState);
                      setCustomLga(nextLga);
                      setSelectedTown(nextTown);
                      setCustomTownInput('');
                      if (
                        marketId !== '__home_shop__' &&
                        marketId !== '__online_only__' &&
                        marketId !== '__unlisted_market__'
                      ) {
                        const lgaMarkets = getMarketsForStateAndLga(
                          nextState,
                          nextLga,
                          markets,
                          nextTown
                        ).filter((m) => m.status === 'active');
                        setMarketId(lgaMarkets[0]?.id || '__home_shop__');
                      }
                    }}
                    className="w-full h-11 rounded-lg border-2 border-[#F5F5F5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#0A0A0A] px-3 text-sm font-semibold text-[#0A0A0A] dark:text-[#FFFFFF] focus:border-[#D4AF37] focus:outline-none"
                  >
                    {SE_STATES_IN_ORDER.map((st) => (
                      <option key={st} value={st}>
                        {st} State
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]">
                    LGA ({customState}) *
                  </label>
                  <select
                    aria-label="Vendor LGA"
                    value={customLga}
                    onChange={(e) => {
                      const nextLga = e.target.value;
                      const nextTowns = getTownsForStateAndLga(customState, nextLga, markets);
                      const nextTown = nextTowns[0] || '';
                      setCustomLga(nextLga);
                      setSelectedTown(nextTown);
                      setCustomTownInput('');
                      if (
                        marketId !== '__home_shop__' &&
                        marketId !== '__online_only__' &&
                        marketId !== '__unlisted_market__'
                      ) {
                        const lgaMarkets = getMarketsForStateAndLga(
                          customState,
                          nextLga,
                          markets,
                          nextTown
                        ).filter((m) => m.status === 'active');
                        setMarketId(lgaMarkets[0]?.id || '__home_shop__');
                      }
                    }}
                    className="w-full h-11 rounded-lg border-2 border-[#F5F5F5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#0A0A0A] px-3 text-sm font-semibold text-[#0A0A0A] dark:text-[#FFFFFF] focus:border-[#D4AF37] focus:outline-none"
                  >
                    {(STATE_LGAS[customState] || []).map((lgaOption) => (
                      <option key={lgaOption} value={lgaOption}>
                        {lgaOption}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]">
                    Town ({customLga}) *
                  </label>
                  <select
                    aria-label="Vendor Town"
                    value={selectedTown}
                    onChange={(e) => {
                      setSelectedTown(e.target.value);
                      if (e.target.value !== '__other_town__') {
                        setCustomTownInput('');
                      }
                    }}
                    className="w-full h-11 rounded-lg border-2 border-[#F5F5F5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#0A0A0A] px-3 text-sm font-semibold text-[#0A0A0A] dark:text-[#FFFFFF] focus:border-[#D4AF37] focus:outline-none"
                  >
                    {availableLgaTowns.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                    <option value="__other_town__">Other Town (Type Your Own)</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]">
                    Select Market / Shop Type ({customLga}) *
                  </label>
                  <select
                    aria-label="Physical Market Location"
                    value={marketId}
                    onChange={(e) => {
                      const val = e.target.value;
                      setMarketId(val);
                      if (val === '__home_shop__') {
                        setIsHomeBased(true);
                      } else {
                        setIsHomeBased(false);
                        const chosen = [...markets, ...pendingMarkets].find((m) => m.id === val);
                        if (chosen) {
                          setCustomState(chosen.state);
                          setCustomLga(chosen.lga);
                          if (chosen.town) {
                            const tList = getTownsForStateAndLga(chosen.state, chosen.lga, markets);
                            if (tList.includes(chosen.town)) {
                              setSelectedTown(chosen.town);
                              setCustomTownInput('');
                            } else {
                              setSelectedTown('__other_town__');
                              setCustomTownInput(chosen.town);
                            }
                          }
                        }
                      }
                    }}
                    className="w-full h-11 rounded-lg border-2 border-[#F5F5F5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#0A0A0A] px-3 text-sm text-[#0A0A0A] dark:text-[#FFFFFF] focus:border-[#D4AF37] focus:outline-none"
                  >
                    <optgroup label={`Markets in ${customLga}, ${customState}`}>
                      {myPendingMarket && !markets.some((m) => m.id === myPendingMarket.id) && (
                        <option value={myPendingMarket.id}>
                          {myPendingMarket.name} ({myPendingMarket.state} · {myPendingMarket.marketDay}) — Pending Admin Approval
                        </option>
                      )}
                      {lgaFilteredMarkets.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name} ({m.town || m.lga} · {m.marketDay})
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="Other Shop Options">
                      <option value="__home_shop__">
                        🏠 My Shop is NOT in a Market - Home / Street Shop
                      </option>
                      <option value="__online_only__">
                        🛵 I Sell Online / Delivery Only - No Physical Stall
                      </option>
                      <option value="__unlisted_market__">
                        ➕ My Market is Not Listed - Add It
                      </option>
                    </optgroup>
                  </select>
                </div>

                {selectedTown === '__other_town__' && (
                  <div className="space-y-1.5 sm:col-span-2">
                    <label className="text-xs font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]">
                      Type Your Town Name *
                    </label>
                    <Input
                      required
                      value={customTownInput}
                      onChange={(e) => setCustomTownInput(e.target.value)}
                      placeholder={`Enter town name in ${customLga}`}
                    />
                  </div>
                )}
              </div>

              {myPendingMarket && marketId === myPendingMarket.id && (
                <p className="rounded-lg border border-[#D4AF37] bg-[#D4AF37]/10 px-3 py-2 text-xs font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]">
                  Market "{myPendingMarket.name}" is saved as Pending for Admin approval. Your stall is still active.
                </p>
              )}

              {marketId === '__unlisted_market__' && (
                <div className="rounded-xl border-2 border-[#D4AF37] bg-[#D4AF37]/10 p-3.5 space-y-3">
                  <div className="space-y-1">
                    <label className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                      Type Market Name *
                    </label>
                    <Input
                      required
                      value={pendingMarketName}
                      onChange={(e) => setPendingMarketName(e.target.value)}
                      placeholder="Type Market Name (e.g. Afor Nkpor Market)"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]">
                        Market Day
                      </label>
                      <select
                        aria-label="Unlisted Market Day"
                        value={pendingMarketDay}
                        onChange={(e) => setPendingMarketDay(e.target.value as MarketDay)}
                        className="w-full h-10 rounded-lg border border-[#333333]/30 bg-[#FFFFFF] dark:bg-[#0A0A0A] px-2.5 text-xs text-[#0A0A0A] dark:text-[#FFFFFF]"
                      >
                        {MARKET_DAYS.map((day) => (
                          <option key={day} value={day}>
                            {day}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]">
                        Street / Area
                      </label>
                      <Input
                        value={pendingMarketLocation}
                        onChange={(e) => setPendingMarketLocation(e.target.value)}
                        placeholder={`e.g. ${effectiveTownValue || customLga}`}
                      />
                    </div>
                  </div>
                  <p className="text-[11px] font-semibold text-[#333333] dark:text-[#F5F5F5]">
                    Your new market is saved as Pending so Admin can approve and add it to the public markets list.
                  </p>
                </div>
              )}

              {(marketId === '__home_shop__' || marketId === '__online_only__') && (
                <div className="rounded-xl border border-[#D4AF37] bg-[#D4AF37]/10 p-3 space-y-1">
                  <p className="text-[11px] font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]">
                    {marketId === '__home_shop__'
                      ? `Buyers will see "${effectiveTownValue || customLga}, ${customState} - Home Shop". Fill Shop Address, Landmark & Map Pin below (Required).`
                      : `Buyers will see "${effectiveTownValue || customLga}, ${customState} - Online Only". No physical market stall required.`}
                  </p>
                </div>
              )}
            </div>

            <VendorLocationPicker
              stallId={myStall?.id}
              areaName={areaName}
              landmark={landmark}
              latitude={latitude}
              longitude={longitude}
              showExactLocation={showExactLocation}
              isHomeBased={isHomeBased}
              onChange={(next) => {
                setAreaName(next.areaName);
                setLandmark(next.landmark);
                setLatitude(next.latitude);
                setLongitude(next.longitude);
                setShowExactLocation(next.showExactLocation);
                setIsHomeBased(next.isHomeBased);
              }}
            />

            {/* Target Audience, Delivery Coverage & Pickup Settings (South East Wide) */}
            <div className="rounded-xl border-2 border-[#D4AF37] bg-[#FAFAFA] dark:bg-[#111111] p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                    Target Audience, Delivery &amp; Pickup
                  </h3>
                  <p className="text-[11px] text-[#333333] dark:text-[#F5F5F5]/80">
                    Choose your target audience area, whether you deliver, and delivery fees in ₦ for each coverage level.
                  </p>
                </div>
                <span className="rounded bg-[#0A0A0A] px-2 py-0.5 text-[10px] font-extrabold text-[#D4AF37]">
                  ALL SOUTH EAST
                </span>
              </div>

              {/* Pickup Available? */}
              <div className="rounded-lg border border-[#333333]/20 dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#0A0A0A] p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                      Pickup Available? (FREE for buyers)
                    </p>
                    <p className="text-[11px] text-[#333333] dark:text-[#F5F5F5]/75">
                      Default is Yes — buyers can collect at your shop/market stall for ₦0.
                    </p>
                  </div>
                  <div className="inline-flex rounded-lg border border-[#333333]/25 overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setPickupAvailable(true)}
                      className={`h-8 px-3 text-xs font-extrabold cursor-pointer ${
                        pickupAvailable
                          ? 'bg-[#16A34A] text-[#FFFFFF]'
                          : 'bg-[#F5F5F5] dark:bg-[#1A1A1A] text-[#333333] dark:text-[#F5F5F5]'
                      }`}
                    >
                      Yes
                    </button>
                    <button
                      type="button"
                      onClick={() => setPickupAvailable(false)}
                      className={`h-8 px-3 text-xs font-extrabold cursor-pointer ${
                        !pickupAvailable
                          ? 'bg-[#0A0A0A] text-[#D4AF37]'
                          : 'bg-[#F5F5F5] dark:bg-[#1A1A1A] text-[#333333] dark:text-[#F5F5F5]'
                      }`}
                    >
                      No
                    </button>
                  </div>
                </div>

                {pickupAvailable && (
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                      Pickup Location
                    </label>
                    <Input
                      aria-label="Pickup Location"
                      value={pickupLocation}
                      onChange={(e) => setPickupLocation(e.target.value)}
                      placeholder="e.g. Shop 12, Ogbete Main Market Enugu"
                    />
                  </div>
                )}
              </div>

              <SouthEastDeliveryFields
                value={deliveryConfig}
                onChange={setDeliveryConfig}
                selectedState={customState}
                selectedLga={customLga}
                selectedTown={effectiveTownValue}
                selectedMarket={
                  marketId === '__home_shop__'
                    ? 'Home Shop'
                    : marketId === '__online_only__'
                      ? 'Online Stall'
                      : marketId === '__unlisted_market__'
                        ? pendingMarketName.trim()
                        : markets.find((m) => m.id === marketId)?.name || ''
                }
                audienceTitle="Select Your Target Audience Area"
                deliveryQuestion="Do you offer delivery?"
              />

              <div className="space-y-1">
                <label className="text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                  Delivery Note (Optional)
                </label>
                <Input
                  aria-label="Delivery Note"
                  value={deliveryNote}
                  onChange={(e) => setDeliveryNote(e.target.value)}
                  placeholder="e.g. Delivery within same day, rider fee included"
                />
              </div>

              <p className="text-[11px] font-semibold text-[#333333] dark:text-[#F5F5F5]/80">
                {DELIVERY_RESPONSIBILITY_NOTE}
              </p>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]">
                What You Sell (Categories)
              </label>
              <div className="flex flex-wrap gap-1.5">
                {stallCategoryChoices.map((cat) => {
                  const active = selectedCats.some(
                    (c) => normalizeCategoryKey(c) === normalizeCategoryKey(cat)
                  );
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => toggleCategory(cat)}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                        active
                          ? 'bg-[#D4AF37] text-[#0A0A0A]'
                          : 'bg-[#F5F5F5] dark:bg-[#333333] text-[#333333] dark:text-[#F5F5F5]'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setShowCustomStallCatInput((prev) => !prev)}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-bold border border-[#D4AF37] text-[#0A0A0A] dark:text-[#FFFFFF] cursor-pointer"
                >
                  + Other / Add Category
                </button>
              </div>

              {showCustomStallCatInput && (
                <div className="flex items-center gap-2 pt-1">
                  <Input
                    value={customStallCatInput}
                    onChange={(e) => setCustomStallCatInput(e.target.value)}
                    placeholder="What do you sell? e.g. Zobo Drink, Hair Oil"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddCustomStallCategory();
                      }
                    }}
                  />
                  <Button type="button" size="sm" onClick={handleAddCustomStallCategory}>
                    Add
                  </Button>
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]">Stall Description</label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Fresh cakes, small chops, provisions, or wholesale goods..."
                className="w-full rounded-lg border-2 border-[#F5F5F5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#0A0A0A] px-3.5 py-2.5 text-sm text-[#0A0A0A] dark:text-[#FFFFFF] focus:border-[#D4AF37] focus-visible:outline-none"
              />
            </div>

            {stallStatusMsg && (
              <p className="text-xs font-semibold text-[#D4AF37] flex items-center gap-1.5">
                <Check className="h-4 w-4" />
                {stallStatusMsg}
              </p>
            )}

            <Button type="submit" disabled={stallSaving} className="w-full">
              {stallSaving ? 'Saving Changes...' : myStall ? 'Save Changes' : 'Create Stall'}
            </Button>
          </form>
          </>
          )}
        </Card>

        {/* Vendor Bank Details (Used for Direct Pay Buyer Transfers & Safe Pay Payouts) */}
        <Card id="vendor-bank-details" className="p-4 sm:p-6 space-y-4 border-2 border-[#D4AF37]">
          <div className="flex items-start gap-3">
            <div className="h-9 w-9 rounded-xl bg-[#0A0A0A] text-[#D4AF37] flex items-center justify-center shrink-0">
              <Banknote className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                Vendor Bank Details
              </h2>
              <p className="text-xs text-[#333333] dark:text-[#F5F5F5] mt-0.5">
                Used for{' '}
                <strong className="text-[#0A0A0A] dark:text-[#D4AF37]">
                  Direct Pay transfers from buyers
                </strong>{' '}
                and EGO OLE Safe Pay payouts after delivery. For Opay, Moniepoint, or PalmPay, you can enter your phone-linked account number.
              </p>
            </div>
          </div>

          <form onSubmit={handleSavePayoutBank} className="space-y-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]">
                Bank Name
              </label>
              <Input
                required
                list="egoole-nigerian-banks"
                value={payoutBankName}
                onChange={(e) => setPayoutBankName(e.target.value)}
                placeholder="Select or type (e.g. Opay, Moniepoint, PalmPay, UBA, Access, GTB, FirstBank)"
              />
              <datalist id="egoole-nigerian-banks">
                {NIGERIAN_BANKS.map((bank) => (
                  <option key={bank} value={bank} />
                ))}
              </datalist>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]">
                  Account Number (Your Own)
                </label>
                <Input
                  required
                  inputMode="numeric"
                  maxLength={12}
                  value={payoutAccountNumber}
                  onChange={(e) => setPayoutAccountNumber(cleanDigits(e.target.value).slice(0, 12))}
                  placeholder="Vendor's own account number"
                  className="font-mono"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]">
                  Account Name
                </label>
                <Input
                  required
                  value={payoutAccountName}
                  onChange={(e) => setPayoutAccountName(e.target.value)}
                  placeholder="Exact name on bank account"
                />
              </div>
            </div>

            {payoutError && (
              <p className="text-xs font-bold text-[#DC2626] dark:text-[#F87171]">{payoutError}</p>
            )}
            {payoutMsg && (
              <p className="text-xs font-semibold text-[#15803D] dark:text-[#4ADE80] flex items-center gap-1.5">
                <Check className="h-4 w-4 shrink-0" />
                {payoutMsg}
              </p>
            )}

            <Button type="submit" disabled={payoutSaving} className="w-full">
              <Landmark className="h-4 w-4" />
              {payoutSaving ? 'Saving Bank Details...' : 'Save Vendor Bank Details'}
            </Button>
          </form>
        </Card>

        {/* KYC & Verified Vendor Badge Card (NIN Last 4 + Shop Photo + Phone Verification) */}
        <Card id="kyc-verification" className="p-4 sm:p-6 space-y-4 border border-[#16A34A]/35 bg-[#FFFFFF] dark:bg-[#0A0A0A]">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="h-9 w-9 rounded-xl bg-[#F0FDF4] dark:bg-[#052E16] border border-[#16A34A]/30 text-[#16A34A] flex items-center justify-center shrink-0">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-[#0F172A] dark:text-[#FFFFFF]">
                  Verified Vendor KYC
                </h2>
                <p className="text-xs text-[#475569] dark:text-[#94A3B8] mt-0.5">
                  Unlock your green Verified Vendor badge, higher buyer trust, and bank loan eligibility.
                </p>
              </div>
            </div>
          </div>

          {myTrustSummary.isVerified && (
            <div className="rounded-xl border border-[#16A34A]/30 bg-[#F0FDF4] dark:bg-[#052E16]/40 p-3.5 text-xs space-y-1.5">
              <p className="font-bold text-[#14532D] dark:text-[#86EFAC]">
                KYC Active · {myTrustSummary.trustLine}
              </p>
              <p className="text-[#166534] dark:text-[#BBF7D0] tabular-nums">
                NIN: {myKycRecord?.ninLast4 ? `•••• •••• ${myKycRecord.ninLast4}` : 'Verified'} · Shop Photo: Verified · Phone: Verified
              </p>
            </div>
          )}

          <form onSubmit={handleSubmitKyc} className="space-y-3">
            <div className="space-y-1">
              <label
                htmlFor="vendor-kyc-nin"
                className="text-xs font-semibold text-[#0F172A] dark:text-[#FFFFFF]"
              >
                1. National Identification Number (11-digit NIN) *
              </label>
              <Input
                id="vendor-kyc-nin"
                type="password"
                inputMode="numeric"
                maxLength={11}
                value={kycNin}
                onChange={(e) => setKycNin(cleanDigits(e.target.value).slice(0, 11))}
                placeholder={
                  myKycRecord?.ninLast4
                    ? `Current NIN ending in ${myKycRecord.ninLast4} (enter 11 digits to update)`
                    : 'Enter 11-digit NIN (only last 4 digits stored)'
                }
                className="font-mono"
              />
              <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                Protected privacy: full NIN is never stored or displayed publicly; only the last 4 digits are saved.
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#0F172A] dark:text-[#FFFFFF] block">
                2. Physical Shop / Stall Verification Photo *
              </label>
              <div className="flex flex-wrap items-center gap-3">
                {(kycShopPhotoUrl || image || myStall?.image) ? (
                  <img
                    src={kycShopPhotoUrl || image || myStall?.image}
                    alt="Shop verification"
                    className="h-14 w-14 rounded-lg object-cover border border-[#CBD5E1] shrink-0"
                  />
                ) : null}
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-[#CBD5E1] dark:border-[#333333] bg-[#F8FAFC] dark:bg-[#111827] text-xs font-bold text-[#0F172A] dark:text-[#FFFFFF] cursor-pointer hover:border-[#16A34A]">
                    <Camera className="h-3.5 w-3.5 text-[#16A34A]" />
                    <span>{kycPhotoUploading ? 'Uploading...' : 'Upload Shop Photo'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/heic,image/heif,image/*"
                      disabled={kycPhotoUploading}
                      onChange={handleKycShopPhotoSelect}
                      className="sr-only"
                    />
                  </label>
                  {!kycShopPhotoUrl && (image || myStall?.image) && (
                    <button
                      type="button"
                      onClick={() => setKycShopPhotoUrl(image || myStall?.image || '')}
                      className="h-9 px-3 rounded-lg border border-[#16A34A]/40 text-xs font-bold text-[#15803D] dark:text-[#4ADE80] cursor-pointer"
                    >
                      Use Stall Cover Photo
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="vendor-kyc-phone"
                className="text-xs font-semibold text-[#0F172A] dark:text-[#FFFFFF]"
              >
                3. Phone Verification *
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  id="vendor-kyc-phone"
                  type="tel"
                  inputMode="tel"
                  value={kycPhone}
                  onChange={(e) => {
                    setKycPhone(normalizePhone(e.target.value));
                    setKycPhoneVerified(false);
                  }}
                  placeholder="0813 861 1234 or +234 813 861 1234"
                  className="flex-1 min-w-[160px] font-mono"
                />
                {kycPhoneVerified ? (
                  <span className="inline-flex items-center gap-1 rounded-lg bg-[#DCFCE7] px-3 h-10 text-xs font-bold text-[#15803D]">
                    <Check className="h-3.5 w-3.5" />
                    Verified
                  </span>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={handleSendKycOtp}
                    className="h-10 whitespace-nowrap shrink-0 border-[#16A34A] text-[#15803D] font-bold"
                  >
                    Verify Phone
                  </Button>
                )}
              </div>

              {kycOtpSentCode && !kycPhoneVerified && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <Input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={kycOtpInput}
                    onChange={(e) => setKycOtpInput(cleanDigits(e.target.value).slice(0, 6))}
                    placeholder="6-digit code"
                    className="w-32 h-9 font-mono text-xs"
                  />
                  <Button
                    type="button"
                    size="sm"
                    onClick={handleConfirmKycOtp}
                    className="h-9 bg-[#16A34A] hover:bg-[#15803D] text-[#FFFFFF] font-bold"
                  >
                    Confirm Code
                  </Button>
                </div>
              )}
            </div>

            {kycError && (
              <p className="text-xs font-bold text-[#DC2626] dark:text-[#F87171]">{kycError}</p>
            )}
            {kycMsg && (
              <p className="text-xs font-semibold text-[#15803D] dark:text-[#4ADE80] flex items-center gap-1.5">
                <Check className="h-4 w-4 shrink-0" />
                {kycMsg}
              </p>
            )}

            <Button
              type="submit"
              disabled={kycBusy || kycPhotoUploading}
              className="w-full bg-[#16A34A] hover:bg-[#15803D] text-[#FFFFFF] font-extrabold whitespace-nowrap"
            >
              <ShieldCheck className="h-4 w-4" />
              {kycBusy
                ? 'Verifying Credentials...'
                : myTrustSummary.isVerified
                  ? 'Update Verified KYC'
                  : 'Submit & Unlock Verified Vendor Badge'}
            </Button>
          </form>
        </Card>
        </div>

        {/* Right: Add / Edit Product & Manage Live Inventory */}
        <div
          ref={productFormRef}
          className={`lg:col-span-7 min-w-0 space-y-6 ${
            initialMode !== 'dashboard' && myStall ? 'order-1 lg:order-2' : ''
          }`}
        >
          <div className="rounded-2xl border-2 border-[#0A0A0A] bg-[#FFFFFF] text-[#0A0A0A] overflow-hidden shadow-sm">
            {/* Black #0A0A0A Card Header */}
            <div className="bg-[#0A0A0A] text-[#FFFFFF] px-4 sm:px-6 py-4 flex items-start justify-between gap-3 border-b-2 border-[#D4AF37]">
              <div>
                <h2 className="text-lg font-extrabold text-[#FFFFFF]">
                  {editingStallItemId ? 'Edit Product & Picture' : 'Add Product & Picture'}
                </h2>
                <p className="text-xs text-[#F5F5F5] mt-0.5">
                  {myStall
                    ? 'Add product photo first (required). It shows immediately on all product cards & markets.'
                    : 'Create your stall first before adding products.'}
                </p>
              </div>
              {editingStallItemId && (
                <button
                  type="button"
                  onClick={() => {
                    resetProductForm();
                    if (initialMode === 'edit-product') {
                      navigate('/vendor/add-product');
                    }
                  }}
                  className="text-xs font-extrabold px-3 py-1.5 rounded-lg bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 cursor-pointer shrink-0"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            <form
              onSubmit={handleSaveProduct}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  const target = e.target as HTMLElement | null;
                  const tag = target?.tagName?.toLowerCase() || '';
                  const type = (target as HTMLInputElement | HTMLButtonElement | null)?.type?.toLowerCase() || '';
                  if (tag !== 'textarea' && !(tag === 'button' && type === 'submit')) {
                    e.preventDefault();
                  }
                }
              }}
              className="p-4 sm:p-6 space-y-5 bg-[#FFFFFF] text-[#0A0A0A]"
            >
              {productAddBlocked && (
                <div className="rounded-xl border-2 border-[#D4AF37] bg-[#0A0A0A] text-[#FFFFFF] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <p className="text-sm font-extrabold text-[#D4AF37] flex items-center gap-1.5">
                      <Lock className="h-4 w-4 shrink-0" />
                      {onboardingPending
                        ? 'Awaiting Admin Vendor Approval'
                        : onboardingRejected
                          ? 'Vendor Request Rejected'
                          : planExpired
                            ? 'Temporarily Closed - Renew Plan'
                            : `Upgrade to add more (${planStatus.plan.name} limit: ${planStatus.productLimit} ${
                                planStatus.productLimit === 1 ? 'product' : 'products'
                              })`}
                    </p>
                    <p className="text-xs text-[#F5F5F5]/85">
                      {onboardingPending
                        ? 'Application Sent ✅ We go review in 24hrs. Once approved, you can add products with price, photo, and quantity.'
                        : onboardingRejected
                          ? `Your vendor onboarding request was rejected. Need help? Chat with us on WhatsApp (${VENDOR_WHATSAPP_NUMBER_DISPLAY}).`
                          : planExpired
                            ? 'Your subscription expired. Renew any paid plan to unlock adding products and reopen your stall.'
                            : `You have reached the ${planStatus.productLimit}-product limit on ${planStatus.plan.name}. Upgrade to ${paidUpgradePlansSummary} for more products.`}
                    </p>
                  </div>
                  {onboardingBlocked ? (
                    <a
                      href={VENDOR_WHATSAPP_ONBOARDING_URL}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-[#9CA3AF] hover:text-[#25D366] underline underline-offset-2 shrink-0"
                    >
                      <MessageCircle className="h-3.5 w-3.5 text-[#25D366] shrink-0" />
                      Need help? Chat on WhatsApp
                    </a>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      onClick={() =>
                        openPlanPaymentModal(
                          planStatus.plan.amountNaira <= 0 ? nextUpgradePlan.id : planStatus.plan.id
                        )
                      }
                      className="bg-[#D4AF37] text-[#0A0A0A] font-extrabold shrink-0"
                    >
                      {planExpired ? 'Renew Plan' : 'Upgrade to add more'}
                    </Button>
                  )}
                </div>
              )}

              {/* PRODUCT PICTURE UPLOAD — REQUIRED AT VERY TOP */}
              <div className="rounded-2xl border-2 border-[#D4AF37] bg-[#FFFFFF] p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-sm font-extrabold text-[#0A0A0A] block">
                      Product Picture <span className="text-[#DC2626]">* (Required)</span>
                    </span>
                    <span className="text-xs text-[#333333]">
                      {maxPhotosAllowed === 1
                        ? `${planStatus.plan.name} plan: 1 photo per product. Upgrade for up to ${topPhotoPlan.maxPhotosPerProduct} photos.`
                        : `Your ${planStatus.plan.name} plan allows up to ${maxPhotosAllowed} photos per product.`}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`px-2.5 py-1 rounded-md font-mono text-xs font-extrabold ${
                        isOverDowngradedLimit
                          ? 'bg-[#DC2626]/10 text-[#DC2626] border border-[#DC2626]/40'
                          : 'bg-[#0A0A0A] text-[#D4AF37]'
                      }`}
                    >
                      Photos: {totalPhotosCount} / {maxPhotosAllowed}
                    </span>
                    {itemPhoto && (
                      <button
                        type="button"
                        disabled={!myStall}
                        onClick={() => {
                          if (extraPhotos.length > 0) {
                            setItemPhoto(extraPhotos[0]);
                            setExtraPhotos((prev) => prev.slice(1));
                          } else {
                            setItemPhoto('');
                          }
                        }}
                        className="text-xs font-extrabold text-[#DC2626] hover:underline cursor-pointer disabled:opacity-50"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>

                {!itemPhoto ? (
                  <div className="space-y-2.5">
                    <label
                      className={`w-full min-h-[168px] rounded-2xl border-2 border-dashed border-[#D4AF37] bg-[#F5F5F5] hover:bg-[#D4AF37]/15 p-5 flex flex-col items-center justify-center gap-2.5 text-center transition-colors ${
                        !myStall || productPhotoUploading
                          ? 'opacity-50 pointer-events-none'
                          : 'cursor-pointer'
                      }`}
                    >
                      <span className="h-14 w-14 rounded-full bg-[#D4AF37] text-[#0A0A0A] flex items-center justify-center shadow-sm">
                        <Camera className="h-7 w-7" />
                      </span>
                      <span className="text-base font-extrabold text-[#0A0A0A]">
                        {productPhotoUploading
                          ? productPhotoProgress || 'Compressing Photo... 50%'
                          : 'Add Product Photo'}
                      </span>
                      <span className="text-xs font-semibold text-[#333333]">
                        Choose from gallery or camera (JPG, PNG, HEIC · max 15MB, auto-compressed)
                      </span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/heic,image/heif,image/*"
                        disabled={!myStall || productPhotoUploading}
                        onChange={handleProductPhotoSelect}
                        className="sr-only"
                      />
                    </label>

                    <label
                      className={`w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 font-extrabold text-sm flex items-center justify-center gap-2 transition-colors ${
                        !myStall || productPhotoUploading
                          ? 'opacity-50 pointer-events-none'
                          : 'cursor-pointer'
                      }`}
                    >
                      <Camera className="h-4 w-4 shrink-0" />
                      <span>Take Photo with Camera</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/heic,image/heif,image/*"
                        capture="environment"
                        disabled={!myStall || productPhotoUploading}
                        onChange={handleProductPhotoSelect}
                        className="sr-only"
                      />
                    </label>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="relative aspect-[4/3] max-h-64 w-full rounded-xl overflow-hidden bg-[#0A0A0A] border-2 border-[#D4AF37]">
                      <MarketImage
                        src={itemPhoto}
                        alt={itemName || 'Product picture preview'}
                        fallbackLabel="No Picture Yet"
                        className="w-full h-full"
                      />
                      <span className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-md bg-[#D4AF37] text-[#0A0A0A] text-xs font-extrabold">
                        Main Picture
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <label
                        className={`w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 font-extrabold text-sm flex items-center justify-center gap-2 transition-colors ${
                          !myStall || productPhotoUploading
                            ? 'opacity-50 pointer-events-none'
                            : 'cursor-pointer'
                        }`}
                      >
                        <ImagePlus className="h-4 w-4 shrink-0" />
                        <span>{productPhotoUploading ? 'Preparing...' : 'Change Picture'}</span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/heic,image/heif,image/*"
                          disabled={!myStall || productPhotoUploading}
                          onChange={handleProductPhotoSelect}
                          className="sr-only"
                        />
                      </label>

                      <label
                        className={`w-full min-h-[48px] px-4 py-2.5 rounded-xl border-2 border-[#0A0A0A] bg-[#FFFFFF] text-[#0A0A0A] hover:bg-[#F5F5F5] font-extrabold text-sm flex items-center justify-center gap-2 transition-colors ${
                          !myStall || productPhotoUploading
                            ? 'opacity-50 pointer-events-none'
                            : 'cursor-pointer'
                        }`}
                      >
                        <Camera className="h-4 w-4 shrink-0" />
                        <span>Take New Photo</span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/heic,image/heif,image/*"
                          capture="environment"
                          disabled={!myStall || productPhotoUploading}
                          onChange={handleProductPhotoSelect}
                          className="sr-only"
                        />
                      </label>
                    </div>
                  </div>
                )}

                {/* Backup: Paste Product Image Link */}
                <div className="rounded-lg border border-[#333333]/20 bg-[#F5F5F5]/60 p-2.5 space-y-1.5">
                  <label className="text-[11px] font-extrabold text-[#0A0A0A] flex items-center gap-1.5">
                    <Link2 className="h-3.5 w-3.5 text-[#D4AF37]" />
                    Backup: Paste Product Image Link (optional)
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <Input
                      type="url"
                      value={productImageLinkDraft}
                      onChange={(e) => {
                        setProductImageLinkDraft(e.target.value);
                        if (productPhotoError) setProductPhotoError(null);
                      }}
                      placeholder="https://i.ibb.co/... or https://..."
                      disabled={!myStall || productPhotoUploading}
                      className="h-9 text-xs bg-[#FFFFFF] text-[#0A0A0A] border border-[#333333]/30 flex-1"
                    />
                    <Button
                      type="button"
                      size="sm"
                      disabled={!myStall || productPhotoUploading || !productImageLinkDraft.trim()}
                      onClick={() => {
                        const clean = productImageLinkDraft.trim();
                        if (!/^https?:\/\/\S+/i.test(clean)) {
                          setProductPhotoError('Please enter a valid image URL starting with http:// or https://');
                          return;
                        }
                        setProductPhotoError(null);
                        setItemPhoto(clean);
                        setProductImageLinkDraft('');
                        setProductPhotoProgress('Picture link applied! Click Save Product below to publish.');
                      }}
                      className="h-9 px-3 bg-[#0A0A0A] text-[#FFFFFF] hover:bg-[#333333] text-xs font-bold shrink-0"
                    >
                      Use Picture Link
                    </Button>
                  </div>
                </div>

                {/* Additional Product Gallery Pictures (1-10 total depending on plan; downgraded items preserve saved photos) */}
                <div className="pt-3 border-t border-[#F5F5F5] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-[#0A0A0A]">
                      Additional Pictures (Photos: {totalPhotosCount} / {maxPhotosAllowed})
                    </span>
                    {!isAdmin && planStatus.plan.id !== 'premium' && (
                      <button
                        type="button"
                        onClick={() => openPlanPaymentModal('premium')}
                        className="text-xs font-extrabold text-[#D4AF37] hover:underline cursor-pointer"
                      >
                        Upgrade to Premium (10 photos) →
                      </button>
                    )}
                  </div>

                  {isOverDowngradedLimit && (
                    <div className="rounded-lg border border-[#D4AF37] bg-[#D4AF37]/10 px-3 py-2 text-xs font-semibold text-[#0A0A0A]">
                      This product currently has {totalPhotosCount} saved photos from your previous plan. Existing photos are kept safe, but adding new photos is locked until your count is within {maxPhotosAllowed} or you upgrade.
                    </div>
                  )}

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {extraPhotos.map((slotSrc, slotIdx) => {
                      const isUploading = extraUploadingIdx === slotIdx;
                      return (
                        <div
                          key={`extra-slot-${slotIdx}`}
                          className="rounded-xl border border-[#333333]/25 bg-[#F5F5F5] p-2.5 space-y-2"
                        >
                          <div className="relative aspect-[4/3] w-full rounded-lg overflow-hidden bg-[#0A0A0A]">
                            <MarketImage
                              src={slotSrc}
                              alt={`Extra product picture ${slotIdx + 2}`}
                              className="w-full h-full"
                            />
                            <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-[#0A0A0A]/80 text-[#D4AF37] font-mono text-[10px] font-bold">
                              #{slotIdx + 2}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-1.5">
                            <label
                              className={`flex-1 h-9 rounded-lg bg-[#D4AF37] text-[#0A0A0A] text-xs font-extrabold flex items-center justify-center gap-1 ${
                                !myStall || isUploading
                                  ? 'opacity-50 pointer-events-none'
                                  : 'cursor-pointer'
                              }`}
                            >
                              <span>{isUploading ? 'Saving...' : 'Change'}</span>
                              <input
                                type="file"
                                accept="image/jpeg,image/png,image/heic,image/heif,image/*"
                                disabled={!myStall || isUploading}
                                onChange={(e) => handleExtraPhotoSelect(slotIdx, e)}
                                className="sr-only"
                              />
                            </label>
                            <button
                              type="button"
                              disabled={!myStall}
                              onClick={() => handleRemoveExtraPhoto(slotIdx)}
                              aria-label={`Remove extra picture ${slotIdx + 2}`}
                              className="h-9 px-2.5 rounded-lg border border-[#DC2626] text-[#DC2626] text-xs font-bold cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}

                    {/* Add New Photo Slot: active upload if under plan limit, or limit popup trigger if at/over limit */}
                    {!atPhotoLimit && totalPhotosCount < maxPhotosAllowed ? (
                      <label
                        className={`rounded-xl border-2 border-dashed border-[#0A0A0A]/30 bg-[#FFFFFF] hover:border-[#D4AF37] min-h-[126px] p-3 flex flex-col items-center justify-center gap-1.5 text-center transition-colors ${
                          !myStall || extraUploadingIdx !== null
                            ? 'opacity-50 pointer-events-none'
                            : 'cursor-pointer'
                        }`}
                      >
                        <Plus className="h-5 w-5 text-[#D4AF37]" />
                        <span className="text-xs font-extrabold text-[#0A0A0A]">
                          {extraUploadingIdx !== null
                            ? 'Loading...'
                            : `Add Photo (${totalPhotosCount + 1}/${maxPhotosAllowed})`}
                        </span>
                        <span className="text-[11px] text-[#333333]">
                          {maxPhotosAllowed - totalPhotosCount} more allowed
                        </span>
                        <input
                          type="file"
                          multiple={maxPhotosAllowed - totalPhotosCount > 1}
                          accept="image/jpeg,image/png,image/heic,image/heif,image/*"
                          disabled={!myStall || extraUploadingIdx !== null}
                          onChange={(e) => handleExtraPhotoSelect(null, e)}
                          className="sr-only"
                        />
                      </label>
                    ) : (
                      (!isAdmin || totalPhotosCount < 10) && (
                        <button
                          type="button"
                          disabled={!myStall}
                          onClick={() => setPhotoLimitModalOpen(true)}
                          className="rounded-xl border-2 border-dashed border-[#D4AF37]/60 bg-[#F5F5F5] hover:bg-[#D4AF37]/10 min-h-[126px] p-3 flex flex-col items-center justify-center gap-1.5 text-center transition-colors cursor-pointer disabled:opacity-50"
                        >
                          <Lock className="h-5 w-5 text-[#D4AF37]" />
                          <span className="text-xs font-extrabold text-[#0A0A0A]">
                            Add More Photos
                          </span>
                          <span className="text-[11px] font-semibold text-[#333333]">
                            Limit reached ({totalPhotosCount}/{maxPhotosAllowed})
                          </span>
                        </button>
                      )
                    )}
                  </div>
                </div>

                {productPhotoError && (
                  <div
                    role="alert"
                    className="rounded-xl border-2 border-[#DC2626] bg-[#DC2626]/10 px-3.5 py-2.5 text-sm font-extrabold text-[#DC2626]"
                  >
                    {productPhotoError}
                  </div>
                )}

                {/* Optional EGO OLE AI Stall Redesign Trigger */}
                <div className="pt-3 border-t border-[#F5F5F5] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-extrabold text-[#0A0A0A]">
                        Optional AI Polish
                      </span>
                      {itemAiRedesigned && (
                        <span className="rounded px-1.5 py-0.5 text-[10px] font-extrabold bg-[#D4AF37] text-[#0A0A0A]">
                          AI Enhanced 1:1
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-[#333333]">
                      Brighten, clean &amp; crop to 1:1 stall card + suggest title, description, tags &amp; fair price. Skip if not needed.
                    </p>
                  </div>
                  <Button
                    type="button"
                    disabled={!myStall || productPhotoUploading || productAddBlocked || aiLoading}
                    onClick={handleOpenAiRedesign}
                    className="min-h-[44px] px-4 rounded-xl bg-[#0A0A0A] text-[#D4AF37] border-2 border-[#D4AF37] hover:bg-[#0A0A0A]/90 font-extrabold text-xs shrink-0"
                  >
                    <Sparkles className="h-4 w-4 shrink-0" />
                    AI Redesign My Stall
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]">
                    Quick-Pick Commodity (Optional)
                  </label>
                  <select
                    aria-label="Quick-Pick Commodity"
                    value={selectedPresetItemId}
                    onChange={(e) => handlePresetItemChange(e.target.value)}
                    disabled={!myStall || Boolean(editingStallItemId)}
                    className="w-full h-11 rounded-lg border-2 border-[#F5F5F5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#0A0A0A] px-3 text-sm text-[#0A0A0A] dark:text-[#FFFFFF] focus:border-[#D4AF37] focus:outline-none disabled:opacity-50"
                  >
                    <option value="custom">Custom Product Name</option>
                    {items.map((it) => (
                      <option key={it.id} value={it.id}>
                        {it.name} ({it.unit})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]">Product Name</label>
                  <Input
                    required
                    disabled={!myStall}
                    value={itemName}
                    onChange={(e) => setItemName(e.target.value)}
                    placeholder="e.g. Small Chops Pack, Fresh Zobo"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]">Category</label>
                  <select
                    aria-label="Item Category"
                    disabled={!myStall}
                    value={itemCategory}
                    onChange={(e) => setItemCategory(e.target.value)}
                    className="w-full h-11 rounded-lg border-2 border-[#F5F5F5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#0A0A0A] px-3 text-sm text-[#0A0A0A] dark:text-[#FFFFFF] focus:border-[#D4AF37] focus:outline-none disabled:opacity-50"
                  >
                    {allCategories.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                    <option value={OTHER_CATEGORY_SENTINEL}>
                      + Other / My Product Is Not Listed
                    </option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]">Unit</label>
                  <Input
                    required
                    disabled={!myStall}
                    value={itemUnit}
                    onChange={(e) => setItemUnit(e.target.value)}
                    placeholder="pack / bottle / paint / kg"
                  />
                </div>
              </div>

              {itemCategory === OTHER_CATEGORY_SENTINEL && (
                <div className="rounded-xl border-2 border-[#D4AF37] bg-[#F5F5F5] dark:bg-[#333333]/60 p-3.5 space-y-1.5">
                  <label className="text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                    What do you sell? Type it
                  </label>
                  <Input
                    required
                    disabled={!myStall}
                    value={customItemCategory}
                    onChange={(e) => setCustomItemCategory(e.target.value)}
                    placeholder="e.g. Zobo Drink, Chin Chin, Akara, Hair Oil"
                  />
                  <p className="text-[11px] text-[#333333] dark:text-[#F5F5F5]">
                    Publishes immediately as a live category for buyers and suggests it to Admin.
                  </p>
                </div>
              )}

              {/* 2-Option Exact Product Pricing (No Price Ranges — Buyer Locks Exact Price) */}
              {(() => {
                const parsedVariants = normalizeVariants(
                  priceVariantsDraft.map((row) => ({
                    label: row.label,
                    price: Number(row.priceText) || 0,
                  }))
                );
                const livePricePreview = formatProductPriceDisplay({
                  pricingMode,
                  price:
                    pricingMode === 'single'
                      ? Number(itemPrice) || 0
                      : parsedVariants[0]?.price || 0,
                  previousPrice: Number(itemPrevPrice) || 0,
                  priceVaries: pricingMode === 'variants',
                  minPrice:
                    pricingMode === 'variants' && parsedVariants.length > 0
                      ? Math.min(...parsedVariants.map((v) => v.price))
                      : Number(itemPrice) || 0,
                  maxPrice:
                    pricingMode === 'variants' && parsedVariants.length > 0
                      ? Math.max(...parsedVariants.map((v) => v.price))
                      : Number(itemPrice) || 0,
                  priceRangeNote: '',
                  priceVariants: parsedVariants,
                  unit: itemUnit || 'unit',
                });

                return (
                  <div className="rounded-2xl border-2 border-[#D4AF37] bg-[#FFFFFF] p-4 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <label className="text-sm font-extrabold text-[#0A0A0A] block">
                          Product Price <span className="text-[#DC2626]">* (Exact Price Required)</span>
                        </label>
                        <p className="text-xs text-[#333333]">
                          Set one exact price OR exact price per size/variant (no price ranges). Buyers select size to lock price.
                        </p>
                      </div>
                      <span className="rounded-md bg-[#0A0A0A] text-[#D4AF37] px-2.5 py-1 text-[11px] font-extrabold">
                        Exact Price Only
                      </span>
                    </div>

                    {/* 2 Exact Pricing Mode Buttons */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={!myStall}
                        onClick={() => {
                          setPricingMode('single');
                          setFormError(null);
                        }}
                        className={`min-h-[48px] px-3 py-2 rounded-xl text-left transition-colors cursor-pointer disabled:opacity-50 border-2 ${
                          pricingMode === 'single'
                            ? 'bg-[#D4AF37] text-[#0A0A0A] border-[#0A0A0A]'
                            : 'bg-[#F5F5F5] text-[#0A0A0A] border-transparent hover:border-[#D4AF37]'
                        }`}
                      >
                        <span className="block text-xs font-extrabold">1. Single Exact Price</span>
                        <span className="block text-[11px] font-semibold opacity-80">e.g. ₦4,200</span>
                      </button>

                      <button
                        type="button"
                        disabled={!myStall}
                        onClick={() => {
                          setPricingMode('variants');
                          setFormError(null);
                        }}
                        className={`min-h-[48px] px-3 py-2 rounded-xl text-left transition-colors cursor-pointer disabled:opacity-50 border-2 ${
                          pricingMode === 'variants'
                            ? 'bg-[#D4AF37] text-[#0A0A0A] border-[#0A0A0A]'
                            : 'bg-[#F5F5F5] text-[#0A0A0A] border-transparent hover:border-[#D4AF37]'
                        }`}
                      >
                        <span className="block text-xs font-extrabold">2. Exact Price per Size / Variant</span>
                        <span className="block text-[11px] font-semibold opacity-80">Exact locked price per size or measure</span>
                      </button>
                    </div>

                    {/* Option 1: Single Exact Price */}
                    {pricingMode === 'single' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                          <label className="text-xs font-bold text-[#0A0A0A]">
                            Today&apos;s Exact Price (₦) <span className="text-[#DC2626]">*</span>
                          </label>
                          <Input
                            type="number"
                            min={1}
                            disabled={!myStall}
                            value={itemPrice}
                            onChange={(e) => {
                              setItemPrice(e.target.value);
                              if (formError) setFormError(null);
                            }}
                            placeholder="Enter exact price (₦)"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-xs font-bold text-[#0A0A0A]">
                            Previous Price (₦) (Optional)
                          </label>
                          <Input
                            type="number"
                            min={1}
                            disabled={!myStall}
                            value={itemPrevPrice}
                            onChange={(e) => setItemPrevPrice(e.target.value)}
                            placeholder="Optional old price (₦)"
                          />
                        </div>
                      </div>
                    )}

                    {/* Option 2: Variants / Sizes */}
                    {pricingMode === 'variants' && (
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs font-bold text-[#0A0A0A]">
                            Add Sizes &amp; Exact Prices (e.g. Small, Medium, Large, Paint, Half Bag, Bag)
                          </p>
                          <Button
                            type="button"
                            size="sm"
                            disabled={!myStall || priceVariantsDraft.length >= 15}
                            onClick={() =>
                              setPriceVariantsDraft((prev) => [
                                ...prev,
                                { label: '', priceText: '' },
                              ])
                            }
                            className="h-9 px-3 bg-[#0A0A0A] text-[#D4AF37] hover:bg-[#0A0A0A]/90 font-extrabold text-xs"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            Add Size
                          </Button>
                        </div>

                        <div className="space-y-2">
                          {priceVariantsDraft.map((variant, vIdx) => (
                            <div
                              key={`variant-row-${vIdx}`}
                              className="grid grid-cols-12 gap-2 items-center rounded-xl border border-[#333333]/20 bg-[#F5F5F5] p-2.5"
                            >
                              <div className="col-span-6 sm:col-span-7">
                                <Input
                                  disabled={!myStall}
                                  value={variant.label}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setPriceVariantsDraft((prev) =>
                                      prev.map((row, idx) =>
                                        idx === vIdx ? { ...row, label: val } : row
                                      )
                                    );
                                    if (formError) setFormError(null);
                                  }}
                                  placeholder={
                                    vIdx === 0
                                      ? 'e.g. Small / 1 Paint'
                                      : vIdx === 1
                                        ? 'e.g. Medium / Half Bag'
                                        : 'e.g. Large / Full Bag'
                                  }
                                />
                              </div>
                              <div className="col-span-4 sm:col-span-4">
                                <Input
                                  type="number"
                                  min={1}
                                  disabled={!myStall}
                                  value={variant.priceText}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setPriceVariantsDraft((prev) =>
                                      prev.map((row, idx) =>
                                        idx === vIdx ? { ...row, priceText: val } : row
                                      )
                                    );
                                    if (formError) setFormError(null);
                                  }}
                                  placeholder="Price ₦"
                                />
                              </div>
                              <div className="col-span-2 sm:col-span-1 flex justify-end">
                                <button
                                  type="button"
                                  disabled={!myStall || priceVariantsDraft.length <= 1}
                                  onClick={() =>
                                    setPriceVariantsDraft((prev) =>
                                      prev.length > 1
                                        ? prev.filter((_, idx) => idx !== vIdx)
                                        : prev
                                    )
                                  }
                                  aria-label={`Remove size ${vIdx + 1}`}
                                  className="h-9 w-9 rounded-lg border border-[#DC2626]/40 text-[#DC2626] hover:bg-[#DC2626]/10 flex items-center justify-center cursor-pointer disabled:opacity-40"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Buyer Card Preview */}
                    <div className="rounded-xl border border-[#D4AF37]/60 bg-[#0A0A0A] text-[#FFFFFF] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-[#F5F5F5]/80 uppercase tracking-wider">
                        Buyer Card Preview:
                      </span>
                      {livePricePreview.hasValidPrice ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-extrabold text-[#D4AF37]">
                            {livePricePreview.headline}
                          </span>
                          {livePricePreview.tagLabel && (
                            <span className="rounded bg-[#FFFFFF]/15 px-2 py-0.5 text-[10px] font-bold text-[#FFFFFF]">
                              {livePricePreview.tagLabel}
                            </span>
                          )}
                          {livePricePreview.noteLabel && (
                            <span className="text-[11px] text-[#F5F5F5]/75">
                              ({livePricePreview.noteLabel})
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-xs font-extrabold text-[#F87171]">
                          {MISSING_PRICE_ERROR_MSG}
                        </span>
                      )}
                    </div>

                    {/* Stock Status & Quantity */}
                    <div className="pt-2 border-t border-[#F5F5F5] grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-[#0A0A0A] block">
                          Stock Status
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            disabled={!myStall}
                            onClick={() => setInStock(true)}
                            className={`h-10 px-3 rounded-lg text-xs font-extrabold cursor-pointer disabled:opacity-50 ${
                              inStock
                                ? 'bg-[#D4AF37] text-[#0A0A0A]'
                                : 'bg-[#F5F5F5] text-[#333333]'
                            }`}
                          >
                            In Stock
                          </button>
                          <button
                            type="button"
                            disabled={!myStall}
                            onClick={() => setInStock(false)}
                            className={`h-10 px-3 rounded-lg text-xs font-extrabold cursor-pointer disabled:opacity-50 ${
                              !inStock
                                ? 'bg-[#0A0A0A] text-[#FFFFFF] border border-[#D4AF37]'
                                : 'bg-[#F5F5F5] text-[#333333]'
                            }`}
                          >
                            Out of Stock
                          </button>
                        </div>
                      </div>

                      {inStock && (
                        <div className="space-y-1.5">
                          <label className="text-xs font-bold text-[#0A0A0A]">Qty Available</label>
                          <Input
                            type="number"
                            min={1}
                            disabled={!myStall}
                            value={itemQty}
                            onChange={(e) => setItemQty(e.target.value)}
                          />
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* Tags (up to 5) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-1.5">
                    <Tag className="h-3.5 w-3.5 text-[#D4AF37]" />
                    Product Tags (up to 5)
                  </label>
                  <span className="text-[11px] font-mono text-[#333333] dark:text-[#F5F5F5]">
                    {itemTags.length}/5 tags
                  </span>
                </div>
                <div className="flex gap-2">
                  <Input
                    disabled={!myStall || itemTags.length >= 5}
                    value={tagDraft}
                    onChange={(e) => setTagDraft(e.target.value)}
                    placeholder="e.g. birthday cake, small chops, Ifite"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddTag();
                      }
                    }}
                  />
                  <Button
                    type="button"
                    size="sm"
                    disabled={!myStall || itemTags.length >= 5 || !tagDraft.trim()}
                    onClick={handleAddTag}
                  >
                    Add Tag
                  </Button>
                </div>
                {itemTags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {itemTags.map((t) => (
                      <span
                        key={t}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#F5F5F5] dark:bg-[#333333] text-xs font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]"
                      >
                        #{t}
                        <button
                          type="button"
                          onClick={() => handleRemoveTag(t)}
                          aria-label={`Remove tag ${t}`}
                          className="text-[#333333] dark:text-[#F5F5F5] hover:text-[#D4AF37] cursor-pointer"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Description */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]">
                  Product Description
                </label>
                <textarea
                  rows={2}
                  disabled={!myStall}
                  value={itemDescription}
                  onChange={(e) => setItemDescription(e.target.value)}
                  placeholder="Pack contents, flavour, freshness, or delivery note..."
                  className="w-full rounded-lg border-2 border-[#F5F5F5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#0A0A0A] px-3 py-2 text-sm text-[#0A0A0A] dark:text-[#FFFFFF] focus:border-[#D4AF37] focus-visible:outline-none disabled:opacity-50"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]">
                  Available Market Days
                </label>
                <div className="flex flex-wrap gap-2">
                  {MARKET_DAYS.map((d) => {
                    const active = availableDays.includes(d);
                    return (
                      <button
                        key={d}
                        type="button"
                        disabled={!myStall}
                        onClick={() => toggleAvailableDay(d)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50 ${
                          active
                            ? 'bg-[#D4AF37] text-[#0A0A0A]'
                            : 'bg-[#F5F5F5] dark:bg-[#333333] text-[#333333] dark:text-[#F5F5F5]'
                        }`}
                      >
                        {d}
                      </button>
                    );
                  })}
                </div>
              </div>

              {itemStatusMsg && (
                <div className="rounded-lg border border-[#D4AF37] bg-[#D4AF37]/10 px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-1.5">
                    <Check className="h-4 w-4 text-[#D4AF37] shrink-0" />
                    {itemStatusMsg}
                  </p>
                  {myStall && (
                    <Link
                      to={`/stall/${myStall.slug || myStall.id}`}
                      className="text-xs font-extrabold text-[#D4AF37] hover:underline"
                    >
                      View on Stall →
                    </Link>
                  )}
                </div>
              )}

              <Button
                type="submit"
                disabled={!myStall || itemSaving || productAddBlocked}
                className="w-full h-14 rounded-xl bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 text-base font-extrabold"
              >
                {editingStallItemId ? <Check className="h-5 w-5" /> : <Plus className="h-5 w-5" />}
                {itemSaving
                  ? 'Saving...'
                  : editingStallItemId
                    ? 'Save Product Changes'
                    : onboardingPending
                      ? 'Pending Admin Approval'
                      : onboardingRejected
                        ? 'Vendor Request Rejected'
                        : planExpired
                          ? 'Temporarily Closed - Renew Plan'
                          : atStarterLimit
                            ? 'Upgrade to add more'
                            : 'Save & Publish Product'}
              </Button>
            </form>
          </div>

          {/* Vendor In-App Notifications List (Visible even if phone was offline when buyer paid) */}
          {myStall && (
            <Card id="vendor-notifications-section" className="p-4 sm:p-5 space-y-3 border-2 border-[#D4AF37]/80 bg-[#FFFBEB]/60 dark:bg-[#161206]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="relative h-8 w-8 rounded-lg bg-[#0A0A0A] text-[#D4AF37] flex items-center justify-center shrink-0">
                    <Bell className="h-4 w-4" />
                    {unreadVendorAlertCount > 0 && (
                      <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#DC2626] text-[#FFFFFF] text-[10px] font-mono font-extrabold flex items-center justify-center">
                        {unreadVendorAlertCount}
                      </span>
                    )}
                  </div>
                  <div>
                    <h3 className="text-sm sm:text-base font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                      Notifications ({vendorNotifications.length})
                    </h3>
                    <p className="text-[11px] text-[#555555] dark:text-[#CCCCCC]">
                      Direct Pay &amp; order alerts saved here even if your phone was offline.
                    </p>
                  </div>
                </div>
              </div>

              {vendorNotifications.length === 0 ? (
                <p className="text-xs text-[#555555] dark:text-[#CCCCCC]">
                  No payment notifications yet. When a buyer clicks &ldquo;I Have Paid&rdquo;, their alert shows up here immediately.
                </p>
              ) : (
                <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                  {vendorNotifications.slice(0, 20).map((alert) => (
                    <div
                      key={alert.id}
                      className={`rounded-lg border p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                        alert.isConfirmed
                          ? 'border-[#16A34A]/40 bg-[#F0FDF4] dark:bg-[#052E16]/30'
                          : alert.read
                            ? 'border-[#E5E5E5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#0A0A0A]'
                            : 'border-[#D4AF37] bg-[#FFFFFF] dark:bg-[#0A0A0A]'
                      }`}
                    >
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          {!alert.read && !alert.isConfirmed && (
                            <span className="h-2 w-2 rounded-full bg-[#DC2626] shrink-0" />
                          )}
                          <span className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                            {alert.title}
                          </span>
                          {alert.isConfirmed && (
                            <span className="text-[10px] font-extrabold text-[#15803D] dark:text-[#4ADE80]">
                              CONFIRMED
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#333333] dark:text-[#E5E5E5] leading-snug">
                          {alert.message}
                        </p>
                        <p className="text-[10px] text-[#777777] dark:text-[#AAAAAA]">
                          {formatReceiptDateTime(alert.createdAtMs)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {alert.orderCode && (
                          <button
                            type="button"
                            onClick={() => {
                              handleMarkVendorAlertRead(alert);
                              setOrderSearchQuery(alert.orderCode || '');
                              const el = document.getElementById('vendor-orders-section');
                              if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                            }}
                            className="h-8 px-3 rounded-lg bg-[#D4AF37] hover:bg-[#D4AF37]/90 text-[#0A0A0A] text-[11px] font-extrabold cursor-pointer whitespace-nowrap"
                          >
                            {alert.isConfirmed ? 'View Order' : 'View & Confirm'}
                          </button>
                        )}
                        {!alert.read && (
                          <button
                            type="button"
                            onClick={() => handleMarkVendorAlertRead(alert)}
                            className="h-8 px-2.5 rounded-lg border border-[#CCCCCC] dark:border-[#333333] text-[11px] font-bold text-[#333333] dark:text-[#CCCCCC] cursor-pointer whitespace-nowrap"
                          >
                            Mark read
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )}

          {/* Incoming Orders & Locked Price Confirmation (Message 2) */}
          {myStall && (
            <Card id="vendor-orders-section" className="p-4 sm:p-6 space-y-4 border-2 border-[#D4AF37]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base sm:text-lg font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-2">
                    <Lock className="h-4 w-4 text-[#D4AF37]" />
                    Incoming Orders &amp; Price Confirmations ({myStallOrders.length})
                  </h3>
                  <p className="text-xs text-[#333333] dark:text-[#F5F5F5]/85 mt-0.5">
                    Click CONFIRM PRICE to send locked Message 2 to the buyer. Never quote a new price in WhatsApp — if price changed, click Cannot Confirm and update inventory first.
                  </p>
                </div>
                <span className="rounded bg-[#0A0A0A] px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-[#D4AF37]">
                  NO FREE PRICE EDIT
                </span>
              </div>

              <div className="rounded-xl border-2 border-[#DC2626] bg-[#FEF2F2] dark:bg-[#450A0A]/40 p-3.5 flex items-start gap-2.5">
                <ShieldAlert className="h-5 w-5 text-[#DC2626] shrink-0 mt-0.5" />
                <div className="text-xs leading-snug">
                  <p className="font-extrabold text-[#991B1B] dark:text-[#FCA5A5]">
                    No release goods based on WhatsApp picture. Confirm PAID here or verify code.
                  </p>
                  <p className="text-[#7F1D1D] dark:text-[#FECACA] mt-0.5">
                    Always check that the order badge below says PAID - HELD BY EGO OLE (green) or enter the Verification Code below before handing over goods.
                  </p>
                </div>
              </div>

              <VerifyReceiptBox compact title="Verify Buyer Receipt Code" />

              {orderActionError && (
                <p className="rounded-lg border border-[#DC2626]/40 bg-[#DC2626]/10 px-3 py-2 text-xs font-bold text-[#DC2626] dark:text-[#FCA5A5]">
                  {orderActionError}
                </p>
              )}

              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <Input
                  type="text"
                  value={orderSearchQuery}
                  onChange={(e) => setOrderSearchQuery(e.target.value)}
                  placeholder="Lookup Order ID (e.g. EGO-OLE-84291) or buyer phone..."
                  className="h-9 text-xs font-mono"
                />
                {orderSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setOrderSearchQuery('')}
                    className="text-xs font-bold text-[#DC2626] shrink-0 cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>

              {myStallOrders.length === 0 ? (
                <p className="text-xs sm:text-sm text-[#333333] dark:text-[#F5F5F5]/80">
                  No buyer inquiries or Safe Pay orders yet. When buyers tap I&apos;M INTERESTED or Safe Pay Checkout, their locked Order ID appears here.
                </p>
              ) : (
                <div className="space-y-3">
                  {myStallOrders
                    .filter((ord) => {
                      const q = orderSearchQuery.trim().toLowerCase();
                      if (!q) return true;
                      const isPaid = getUnifiedOrderPaymentState(ord).isPaid;
                      const searchablePhone = isPaid
                        ? (ord.buyerPhone || '').toLowerCase()
                        : (ord.buyerPhone || '').replace(/\D/g, '').slice(-4);
                      return (
                        ord.orderCode.toLowerCase().includes(q) ||
                        (ord.buyerName || '').toLowerCase().includes(q) ||
                        searchablePhone.includes(q) ||
                        (ord.itemName || '').toLowerCase().includes(q)
                      );
                    })
                    .slice(0, 20)
                    .map((ord) => {
                    const orderVendorTown = ord.vendorTown || getEffectiveVendorTown(myStall);
                    const orderVendorState = ord.vendorState || myStall.state;
                    const resolvedOrderDeliveryLabel =
                      ord.deliveryOption ||
                      formatDeliveryTypeDisplay(
                        ord.deliveryType,
                        orderVendorTown,
                        orderVendorState
                      );
                    const deliveryChoice =
                      orderDeliveryOptions[ord.id] || resolvedOrderDeliveryLabel || 'Pickup FREE';
                    const orderDeliveryFee = Number(ord.deliveryFee) || 0;
                    const orderAddressLine = [ord.buyerAddress, ord.buyerTown, ord.buyerState]
                      .filter(Boolean)
                      .join(', ');
                    const isConfirmed =
                      ord.priceStatus === 'confirmed' || ord.status === 'confirmed';
                    const isPriceChanged =
                      ord.priceStatus === 'price_changed' || ord.status === 'cancelled';
                    const isSafePay = ord.paymentType === 'safe_pay';
                    const paymentState = getUnifiedOrderPaymentState(ord);
                    const isBusy = orderActionBusyId === ord.id;
                    const sizeDisplay = ord.variantLabel || ord.unit;
                    const confirmMsg = buildVendorConfirmMessage({
                      stallName: ord.stallName || myStall.stallName,
                      orderId: ord.orderCode,
                      itemName: ord.itemName,
                      sizeLabel: sizeDisplay,
                      lockedPrice: ord.productPrice,
                      deliveryOption: deliveryChoice,
                      deliveryFee: orderDeliveryFee,
                      deliveryAddressSummary: orderAddressLine || undefined,
                      totalAmount: ord.totalAmount,
                      timestampMs: ord.snapshotTimestamp,
                    });
                    const safePayNotice = buildAfterSafePayVendorMessage({
                      orderId: ord.orderCode,
                      itemName: ord.itemName,
                      sizeLabel: sizeDisplay,
                      lockedPrice: ord.productPrice,
                      deliveryOption: resolvedOrderDeliveryLabel,
                      deliveryFee: orderDeliveryFee,
                      deliveryAddressSummary: orderAddressLine || undefined,
                      totalAmount: ord.totalAmount,
                      timestampMs: ord.paidAtMs || ord.snapshotTimestamp,
                    });
                    const hasBuyerWhatsAppPhone =
                      Boolean(ord.buyerPhone) &&
                      ord.buyerPhone.replace(/[^0-9]/g, '') !== '08000000000';
                    const matchingItem = myItems.find(
                      (si) => si.id === ord.stallItemId || si.itemId === ord.itemId
                    );
                    const deliverySelectOptions = Array.from(
                      new Set([
                        deliveryChoice,
                        'Pickup FREE',
                        `Delivery in ${orderVendorTown}`,
                        `Delivery in ${orderVendorState}`,
                        'Delivery to other SE State',
                      ])
                    );

                    return (
                      <div
                        key={ord.id}
                        className="rounded-xl border border-[#333333]/25 dark:border-[#333333] bg-[#F5F5F5]/60 dark:bg-[#111111] p-3.5 space-y-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="space-y-0.5 min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-mono text-xs font-extrabold px-2 py-0.5 rounded bg-[#0A0A0A] text-[#D4AF37]">
                                {ord.orderCode}
                              </span>
                              <span
                                className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded"
                                style={{
                                  backgroundColor: isPriceChanged
                                    ? '#DC2626'
                                    : paymentState.badgeBg,
                                  color: isPriceChanged ? '#FFFFFF' : paymentState.badgeText,
                                }}
                              >
                                {isPriceChanged
                                  ? 'Invalidated · Price Changed'
                                  : paymentState.badgeLabel}
                              </span>
                              {ord.verificationCode && (
                                <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded border border-[#D4AF37]/60 text-[#0A0A0A] dark:text-[#D4AF37]">
                                  Code: {ord.verificationCode}
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={() => setReceiptOrderId(ord.id)}
                                className="inline-flex items-center gap-1 text-[10px] font-extrabold px-2 py-0.5 rounded bg-[#0A0A0A] text-[#D4AF37] border border-[#D4AF37] hover:bg-[#1F1F1F] cursor-pointer"
                              >
                                <FileCheck2 className="h-3 w-3" />
                                View Receipt / Verify
                              </button>
                            </div>
                            <p className="text-sm font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                              {ord.itemName} ({sizeDisplay}) × {ord.quantity}
                            </p>
                            <p className="text-xs text-[#333333] dark:text-[#F5F5F5]/85">
                              Buyer: {ord.buyerName}
                              {ord.buyerPhone
                                ? paymentState.isPaid
                                  ? ` · Phone: ${ord.buyerPhone}`
                                  : ` · Phone: **** ${ord.buyerPhone.replace(/\D/g, '').slice(-4)} (Locked until paid)`
                                : ''}{' '}
                              ·{' '}
                              {ord.snapshotTimestamp
                                ? formatSnapshotTimestamp(ord.snapshotTimestamp)
                                : 'Just now'}
                            </p>
                          </div>

                          <div className="text-right shrink-0">
                            <p className="font-mono text-base font-extrabold text-[#D4AF37]">
                              {formatNaira(ord.totalAmount)}
                            </p>
                            <p className="text-[10px] font-bold uppercase text-[#333333] dark:text-[#F5F5F5]/75">
                              Total ({formatNaira(ord.productPrice)} + {orderDeliveryFee > 0 ? formatNaira(orderDeliveryFee) : 'FREE'} delivery)
                            </p>
                            {isSafePay && (
                              <p className="text-[10px] font-bold text-[#15803D] dark:text-[#4ADE80]">
                                {getShortPaymentMethodLabel(ord.paymentMethod)} · Secured by{' '}
                                {ord.escrowBankName || paymentSettings.bankName || 'Partner Bank'}
                              </p>
                            )}
                          </div>
                        </div>

                        {/* Delivery & Buyer Destination Details */}
                        <div className="rounded-lg border border-[#333333]/20 dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#0A0A0A] p-3 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                          <div>
                            <span className="text-[10px] font-bold uppercase text-[#333333] dark:text-[#F5F5F5]/70 block">
                              Delivery Type &amp; Fee
                            </span>
                            <span className="font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                              {resolvedOrderDeliveryLabel} ·{' '}
                              <span className="font-mono text-[#D4AF37]">
                                {orderDeliveryFee > 0 ? formatNaira(orderDeliveryFee) : 'FREE (₦0)'}
                              </span>
                            </span>
                          </div>
                          <div>
                            <span className="text-[10px] font-bold uppercase text-[#333333] dark:text-[#F5F5F5]/70 block">
                              Items / Delivery / Total
                            </span>
                            <span className="font-mono font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                              {formatNaira(ord.productPrice)} + {formatNaira(orderDeliveryFee)}
                              {ord.safePayFee > 0 ? ` + ${formatNaira(ord.safePayFee)} SafePay` : ''} ={' '}
                              <strong className="text-[#D4AF37]">{formatNaira(ord.totalAmount)}</strong>
                            </span>
                          </div>
                          {(ord.buyerState || ord.buyerTown || ord.buyerAddress) && (
                            <div className="sm:col-span-2 pt-1 border-t border-[#F5F5F5] dark:border-[#222222] space-y-0.5">
                              <span className="text-[10px] font-bold uppercase text-[#333333] dark:text-[#F5F5F5]/70 block">
                                Buyer Delivery Destination
                              </span>
                              <p className="text-xs text-[#0A0A0A] dark:text-[#FFFFFF]">
                                {ord.buyerState && (
                                  <span>
                                    <strong>State:</strong> {ord.buyerState}{' '}
                                  </span>
                                )}
                                {ord.buyerTown && (
                                  <span>
                                    · <strong>Town:</strong> {ord.buyerTown}{' '}
                                  </span>
                                )}
                                {ord.buyerAddress && (
                                  <span>
                                    · <strong>Address:</strong> {ord.buyerAddress}
                                  </span>
                                )}
                              </p>
                            </div>
                          )}
                          <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#F5F5F5] dark:border-[#222222]">
                            {paymentState.isPaid ? (
                              <>
                                <span className="text-xs font-semibold text-[#0A0A0A] dark:text-[#F5F5F5]">
                                  <strong>Buyer Phone:</strong> {ord.buyerPhone || 'Not provided'}
                                </span>
                                <a
                                  href={formatWhatsAppUrl(
                                    hasBuyerWhatsAppPhone ? ord.buyerPhone : '',
                                    `Hello ${ord.buyerName}, regarding your EGO OLE Order ${ord.orderCode} (${ord.itemName}, ${resolvedOrderDeliveryLabel}, Total ${formatNaira(ord.totalAmount)}).`
                                  )}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#25D366] hover:bg-[#25D366]/90 text-[#FFFFFF] text-[11px] font-extrabold"
                                >
                                  <MessageCircle className="h-3.5 w-3.5" />
                                  WhatsApp Buyer
                                </a>
                              </>
                            ) : (
                              <>
                                <span className="text-xs font-semibold text-[#475569] dark:text-[#CBD5E1]">
                                  <strong>Buyer Phone:</strong>{' '}
                                  {ord.buyerPhone
                                    ? `**** ${ord.buyerPhone.replace(/\D/g, '').slice(-4)}`
                                    : 'Hidden'}
                                </span>
                                <span className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-[#EAB308]/60 bg-[#FEFCE8] dark:bg-[#422006]/40 text-[#92400E] dark:text-[#FDE047] text-[11px] font-extrabold">
                                  Full phone unlocks after payment confirmation
                                </span>
                              </>
                            )}
                          </div>
                        </div>

                        {isSafePay && !isPriceChanged && (() => {
                          const deliveredMsg = buildVendorMarkedDeliveredMessage({
                            orderId: ord.orderCode,
                            itemName: ord.itemName,
                            sizeLabel: sizeDisplay,
                            totalAmount: ord.totalAmount,
                            stallName: ord.stallName || myStall.stallName,
                          });
                          const buyerConfirmedMsg = buildBuyerConfirmedDeliveryMessage({
                            orderId: ord.orderCode,
                            totalAmount: ord.totalAmount,
                          });
                          const disputedMsg = buildBuyerDisputeMessage({
                            orderId: ord.orderCode,
                            itemName: ord.itemName,
                            sizeLabel: sizeDisplay,
                            totalAmount: ord.totalAmount,
                            stallName: ord.stallName || myStall.stallName,
                            reason: ord.disputeReason,
                          });
                          const isMarkedDelivered = ord.deliveryStatus === 'delivered';
                          const isConfirmedByBuyer =
                            ord.deliveryStatus === 'confirmed_by_buyer' ||
                            ord.escrowStatus === 'released';
                          const isDisputed =
                            ord.deliveryStatus === 'disputed' ||
                            ord.escrowStatus === 'on_hold_dispute';

                          return (
                            <div className="space-y-2.5">
                              <EscrowProgressStepper order={ord} compact />
                              {!paymentState.isPaid ? (
                                <div className="rounded-lg bg-[#FEFCE8] dark:bg-[#422006]/40 text-[#92400E] dark:text-[#FDE047] p-3 border border-[#EAB308] text-xs font-extrabold">
                                  AWAITING CONFIRMATION — Do NOT release goods yet. Wait until Admin confirms payment and this badge turns green (PAID - HELD BY EGO OLE).
                                </div>
                              ) : (
                                <div className="rounded-lg bg-[#0A0A0A] text-[#FFFFFF] p-3 border border-[#16A34A]/60 text-xs space-y-1">
                                  <p className="font-extrabold text-[#16A34A]">
                                    PAID - HELD BY EGO OLE (Safe to Prepare &amp; Deliver)
                                  </p>
                                  <p className="text-[#F5F5F5]/90 leading-relaxed">{safePayNotice}</p>
                                </div>
                              )}

                              {paymentState.isPaid && !isMarkedDelivered && !isConfirmedByBuyer && !isDisputed && (
                                <Button
                                  type="button"
                                  size="sm"
                                  disabled={isBusy}
                                  onClick={async () => {
                                    setOrderActionError(null);
                                    setOrderActionBusyId(ord.id);
                                    try {
                                      await vendorMarkOrderDelivered(ord.id);
                                    } catch (err) {
                                      setOrderActionError(
                                        err instanceof Error
                                          ? err.message
                                          : 'Could not mark order delivered right now.'
                                      );
                                    } finally {
                                      setOrderActionBusyId(null);
                                    }
                                  }}
                                  className="bg-[#D4AF37] hover:bg-[#D4AF37]/90 text-[#0A0A0A] font-extrabold text-xs"
                                >
                                  <Check className="h-3.5 w-3.5" />
                                  MARK AS DELIVERED
                                </Button>
                              )}

                              {isMarkedDelivered && (
                                <div className="rounded-lg bg-[#0A0A0A] text-[#FFFFFF] p-3 border border-[#D4AF37] space-y-2">
                                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#D4AF37]">
                                    Marked Delivered — Waiting for Buyer CONFIRM DELIVERY
                                  </p>
                                  <p className="text-xs text-[#F5F5F5] leading-relaxed">
                                    {deliveredMsg}
                                  </p>
                                  <div className="flex flex-wrap items-center gap-2">
                                    {paymentMessagesEnabled && (
                                      <a
                                        href={formatWhatsAppUrl(
                                          hasBuyerWhatsAppPhone ? ord.buyerPhone : '',
                                          deliveredMsg
                                        )}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#25D366] hover:bg-[#25D366]/90 text-[#FFFFFF] text-xs font-extrabold"
                                      >
                                        <MessageCircle className="h-3.5 w-3.5" />
                                        Send Delivery Alert to Buyer on WhatsApp
                                      </a>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (typeof navigator !== 'undefined' && navigator.clipboard) {
                                          void navigator.clipboard.writeText(deliveredMsg);
                                          setCopiedConfirmOrderId(ord.id);
                                          window.setTimeout(
                                            () => setCopiedConfirmOrderId(null),
                                            2000
                                          );
                                        }
                                      }}
                                      className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-[#D4AF37] text-[#D4AF37] text-xs font-bold cursor-pointer hover:bg-[#D4AF37]/10"
                                    >
                                      <Copy className="h-3.5 w-3.5" />
                                      {copiedConfirmOrderId === ord.id ? 'Copied!' : 'Copy Alert'}
                                    </button>
                                  </div>
                                </div>
                              )}

                              {isConfirmedByBuyer && (
                                <div className="rounded-lg border border-[#16A34A] bg-[#16A34A]/10 p-3 space-y-1">
                                  <p className="text-xs font-extrabold text-[#16A34A]">
                                    Escrow Released — Buyer Confirmed Delivery
                                  </p>
                                  <p className="text-xs text-[#0A0A0A] dark:text-[#F5F5F5]">
                                    {buyerConfirmedMsg}
                                  </p>
                                </div>
                              )}

                              {isDisputed && (
                                <div className="rounded-lg border-2 border-[#DC2626] bg-[#DC2626]/10 p-3 space-y-1">
                                  <p className="text-xs font-extrabold text-[#DC2626] dark:text-[#FCA5A5]">
                                    DISPUTED — FUNDS ON HOLD (Admin Reviewing)
                                  </p>
                                  <p className="text-xs text-[#0A0A0A] dark:text-[#F5F5F5]">
                                    {disputedMsg}
                                  </p>
                                </div>
                              )}
                            </div>
                          );
                        })()}

                        {/* Direct Pay Receipt Preview & Confirm Payment Received */}
                        {ord.paymentType === 'direct' && (
                          <div className="rounded-lg border border-[#D4AF37]/60 bg-[#FFFBEB] dark:bg-[#1A1506] p-3 space-y-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-[11px] font-black uppercase tracking-wider text-[#8A6213] dark:text-[#D4AF37]">
                                Direct Pay · Transfer Narration ID: {ord.orderCode}
                              </span>
                              <span
                                className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded ${
                                  ord.directPayStatus === 'fake_payment_reported'
                                    ? 'bg-red-700 text-[#FFFFFF]'
                                    : ord.paymentConfirmedByVendor || ord.directPayStatus === 'paid'
                                      ? 'bg-[#16A34A] text-[#FFFFFF]'
                                      : ord.receiptImageUrl
                                        ? 'bg-[#2563EB] text-[#FFFFFF]'
                                        : 'bg-[#D4AF37] text-[#0A0A0A]'
                                }`}
                              >
                                {ord.directPayStatus === 'fake_payment_reported'
                                  ? 'Fake Payment Reported'
                                  : ord.paymentConfirmedByVendor || ord.directPayStatus === 'paid'
                                    ? 'PAID TO VENDOR'
                                    : ord.directPayStatus === 'receipt_uploaded' || ord.receiptImageUrl
                                      ? 'AWAITING VENDOR CONFIRMATION'
                                      : 'Awaiting Payment'}
                              </span>
                            </div>

                            {ord.receiptImageUrl && (
                              <div className="bg-[#FFFFFF] rounded-lg border border-[#E5E5E5] p-2">
                                <p className="text-[10px] font-bold text-[#555555] mb-1">
                                  Buyer Transfer Receipt:
                                </p>
                                <img
                                  src={ord.receiptImageUrl}
                                  alt={`Receipt for ${ord.orderCode}`}
                                  className="max-h-48 object-contain rounded mx-auto"
                                />
                              </div>
                            )}

                            {ord.directPayStatus === 'fake_payment_reported' ? (
                              <div className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs font-bold text-red-800">
                                Fake Payment Reported to Admin
                                {ord.fakePaymentReason ? ` — ${ord.fakePaymentReason}` : ''}
                              </div>
                            ) : !ord.paymentConfirmedByVendor && ord.directPayStatus !== 'paid' && (
                              <div className="space-y-2">
                                <div className="flex flex-wrap gap-2">
                                  <Button
                                    type="button"
                                    size="sm"
                                    disabled={isBusy}
                                    onClick={async () => {
                                      setOrderActionError(null);
                                      setOrderActionBusyId(ord.id);
                                      try {
                                        await vendorConfirmDirectPayment(ord.id);
                                      } catch (err) {
                                        setOrderActionError(
                                          err instanceof Error
                                            ? err.message
                                            : 'Unable to confirm payment received.'
                                        );
                                      } finally {
                                        setOrderActionBusyId(null);
                                      }
                                    }}
                                    className="bg-[#16A34A] hover:bg-[#15803D] text-[#FFFFFF] font-extrabold text-xs"
                                  >
                                    <Check className="h-3.5 w-3.5" />
                                    CONFIRM PAYMENT RECEIVED
                                  </Button>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    disabled={isBusy}
                                    onClick={() => {
                                      setFakePayReportOrderId(
                                        fakePayReportOrderId === ord.id ? null : ord.id
                                      );
                                      setFakePayReason('');
                                    }}
                                    className="border-red-400 text-red-700 hover:bg-red-50 font-extrabold text-xs"
                                  >
                                    <AlertTriangle className="h-3.5 w-3.5" />
                                    Report Fake Payment
                                  </Button>
                                </div>
                                {fakePayReportOrderId === ord.id && (
                                  <div className="rounded-lg border border-red-200 bg-red-50 p-2.5 space-y-2">
                                    <label className="block text-[11px] font-bold text-red-900">
                                      Tell Admin why you suspect fake payment:
                                    </label>
                                    <input
                                      type="text"
                                      value={fakePayReason}
                                      onChange={(e) => setFakePayReason(e.target.value)}
                                      placeholder="e.g. No bank alert received / edited receipt"
                                      className="w-full h-9 rounded-md border border-red-300 bg-white px-2.5 text-xs text-[#0A0A0A]"
                                    />
                                    <div className="flex gap-2">
                                      <Button
                                        type="button"
                                        size="sm"
                                        disabled={isBusy}
                                        onClick={async () => {
                                          setOrderActionError(null);
                                          setOrderActionBusyId(ord.id);
                                          try {
                                            await vendorReportFakePayment(
                                              ord.id,
                                              fakePayReason.trim() ||
                                                'No credit alert received for claimed transfer.'
                                            );
                                            setFakePayReportOrderId(null);
                                            setFakePayReason('');
                                          } catch (err) {
                                            setOrderActionError(
                                              err instanceof Error
                                                ? err.message
                                                : 'Unable to submit fake payment report.'
                                            );
                                          } finally {
                                            setOrderActionBusyId(null);
                                          }
                                        }}
                                        className="bg-red-700 hover:bg-red-800 text-white font-extrabold text-xs"
                                      >
                                        Send Report to Admin
                                      </Button>
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant="ghost"
                                        onClick={() => setFakePayReportOrderId(null)}
                                        className="text-xs"
                                      >
                                        Cancel
                                      </Button>
                                    </div>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        )}

                        {!isPriceChanged && !isSafePay && (
                          <div className="space-y-2.5">
                            {!isConfirmed && (
                              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                                <label className="text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF] shrink-0">
                                  Delivery Option:
                                </label>
                                <select
                                  disabled={isBusy}
                                  value={deliveryChoice}
                                  onChange={(e) =>
                                    setOrderDeliveryOptions((prev) => ({
                                      ...prev,
                                      [ord.id]: e.target.value,
                                    }))
                                  }
                                  className="h-9 flex-1 rounded-lg border border-[#333333]/30 dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#0A0A0A] px-2.5 text-xs font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]"
                                >
                                  {deliverySelectOptions.map((opt) => (
                                    <option key={opt} value={opt}>
                                      {opt}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            )}

                            <div className="flex flex-wrap items-center gap-2">
                              {!isConfirmed && (
                                <Button
                                  type="button"
                                  size="sm"
                                  disabled={isBusy}
                                  onClick={async () => {
                                    setOrderActionError(null);
                                    setOrderActionBusyId(ord.id);
                                    try {
                                      await vendorRespondToOrder({
                                        orderId: ord.id,
                                        action: 'confirm',
                                        deliveryOption: deliveryChoice,
                                      });
                                    } catch (err) {
                                      setOrderActionError(
                                        err instanceof Error
                                          ? err.message
                                          : 'Could not confirm price right now.'
                                      );
                                    } finally {
                                      setOrderActionBusyId(null);
                                    }
                                  }}
                                  className="bg-[#16A34A] hover:bg-[#16A34A]/90 text-[#FFFFFF] font-extrabold text-xs"
                                >
                                  <Check className="h-3.5 w-3.5" />
                                  CONFIRM PRICE
                                </Button>
                              )}

                              {!isConfirmed && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  disabled={isBusy}
                                  onClick={async () => {
                                    setOrderActionError(null);
                                    setOrderActionBusyId(ord.id);
                                    try {
                                      await vendorRespondToOrder({
                                        orderId: ord.id,
                                        action: 'price_changed',
                                      });
                                    } catch (err) {
                                      setOrderActionError(
                                        err instanceof Error
                                          ? err.message
                                          : 'Could not invalidate order right now.'
                                      );
                                    } finally {
                                      setOrderActionBusyId(null);
                                    }
                                  }}
                                  className="border-[#DC2626] text-[#DC2626] dark:text-[#F87171] hover:bg-[#DC2626]/10 font-extrabold text-xs"
                                >
                                  <XCircle className="h-3.5 w-3.5" />
                                  CANNOT CONFIRM / PRICE CHANGED
                                </Button>
                              )}
                            </div>

                            {isConfirmed && (
                              <div className="rounded-lg bg-[#0A0A0A] text-[#FFFFFF] p-3 border border-[#D4AF37]/50 space-y-2">
                                <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#D4AF37]">
                                  Locked Vendor Confirmation Message (Ready to Send to Buyer)
                                </p>
                                <p className="text-xs text-[#F5F5F5] leading-relaxed">
                                  {confirmMsg}
                                </p>
                                <div className="flex flex-wrap items-center gap-2 pt-1">
                                  {paymentMessagesEnabled ? (
                                    <a
                                      href={formatWhatsAppUrl(
                                        hasBuyerWhatsAppPhone ? ord.buyerPhone : '',
                                        confirmMsg
                                      )}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#25D366] hover:bg-[#25D366]/90 text-[#FFFFFF] text-xs font-extrabold"
                                    >
                                      <MessageCircle className="h-3.5 w-3.5" />
                                      Send Confirmation on WhatsApp
                                    </a>
                                  ) : (
                                    <span className="text-[11px] font-bold text-[#D4AF37]">
                                      Payment Messages are turned OFF by Admin.
                                    </span>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (typeof navigator !== 'undefined' && navigator.clipboard) {
                                        void navigator.clipboard.writeText(confirmMsg);
                                        setCopiedConfirmOrderId(ord.id);
                                        window.setTimeout(() => setCopiedConfirmOrderId(null), 2000);
                                      }
                                    }}
                                    className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-[#D4AF37] text-[#D4AF37] text-xs font-bold cursor-pointer hover:bg-[#D4AF37]/10"
                                  >
                                    <Copy className="h-3.5 w-3.5" />
                                    {copiedConfirmOrderId === ord.id ? 'Copied!' : 'Copy Message'}
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        )}

                        {isPriceChanged && (
                          <div className="rounded-lg border border-[#DC2626]/40 bg-[#DC2626]/10 p-3 flex flex-wrap items-center justify-between gap-2">
                            <p className="text-xs font-bold text-[#DC2626] dark:text-[#FCA5A5]">
                              Order {ord.orderCode} is now invalid. You cannot quote a new price in WhatsApp — update the item price in your EGO OLE inventory first so buyers create a fresh Order ID.
                            </p>
                            {matchingItem && (
                              <Button
                                type="button"
                                size="sm"
                                onClick={() => startEditingItem(matchingItem, true)}
                                className="bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 font-extrabold text-xs shrink-0"
                              >
                                Update Price in Inventory →
                              </Button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          )}

          {/* Listed Items */}
          <Card id="vendor-inventory" className="p-4 sm:p-6 space-y-4 scroll-mt-24">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                Your Live Inventory ({myItems.length})
              </h3>
              {inventoryMsg && (
                <span className="text-xs font-bold text-[#D4AF37] flex items-center gap-1">
                  <Check className="h-3.5 w-3.5" />
                  {inventoryMsg}
                </span>
              )}
            </div>
            {myItems.some(isLegacyUnpricedProduct) && (
              <div
                role="alert"
                className="rounded-xl border-2 border-[#D4AF37] bg-[#D4AF37]/15 px-3.5 py-3 flex items-start gap-2.5 text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF]"
              >
                <AlertTriangle className="h-4 w-4 text-[#D4AF37] shrink-0 mt-0.5" />
                <div>
                  <p className="font-extrabold">{MISSING_PRICE_VENDOR_WARNING}</p>
                  <p className="text-[11px] font-semibold opacity-85 mt-0.5">
                    Tap &ldquo;Add Price&rdquo; on any item below to set a Single Exact Price or Size Variants.
                  </p>
                </div>
              </div>
            )}
            {myItems.length === 0 ? (
              <p className="text-sm text-[#333333] dark:text-[#F5F5F5]">
                No items published in your stall yet.
              </p>
            ) : (
              <div className="divide-y divide-[#F5F5F5] dark:divide-[#333333]">
                {myItems.map((si) => {
                  const displayCat = resolveCategory(si.category) || si.category;
                  const isInStock = si.inStock !== false;
                  const extraCount = Array.isArray(si.extraPhotos) ? si.extraPhotos.length : 0;
                  const isBusy = inventoryBusyId === si.id;
                  const isConfirmingDelete = confirmDeleteId === si.id;
                  const priceDisplay = formatProductPriceDisplay(si);
                  const needsPrice = isLegacyUnpricedProduct(si);

                  return (
                    <div key={si.id} className="py-3.5 space-y-3">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="relative h-14 w-14 rounded-lg overflow-hidden shrink-0 bg-[#0A0A0A] border border-[#D4AF37]/30">
                            <MarketImage
                              src={resolveProductImage({
                                itemName: si.itemName,
                                category: displayCat,
                                photo: si.photo,
                                extraPhotos: si.extraPhotos,
                              })}
                              fallbackSrc={getDefaultCategoryImage(displayCat)}
                              alt={si.itemName}
                              fallbackLabel="No Pic"
                              className="w-full h-full"
                            />
                            {extraCount > 0 && (
                              <span className="absolute bottom-0.5 right-0.5 rounded bg-[#0A0A0A]/85 px-1 text-[10px] font-bold text-[#D4AF37]">
                                +{extraCount}
                              </span>
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="text-sm font-bold truncate text-[#0A0A0A] dark:text-[#FFFFFF]">
                                {si.itemName}
                              </p>
                              <span
                                className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded ${
                                  isInStock
                                    ? 'bg-[#D4AF37]/20 text-[#0A0A0A] dark:text-[#D4AF37]'
                                    : 'bg-[#0A0A0A] text-[#FFFFFF] border border-[#D4AF37]'
                                }`}
                              >
                                {isInStock ? 'IN STOCK' : 'OUT OF STOCK'}
                              </span>
                            </div>
                            <p className="text-xs text-[#333333] dark:text-[#F5F5F5] truncate">
                              {displayCat} · {si.unit} · {si.availableDays.join(', ')}
                            </p>
                            {si.tags && si.tags.length > 0 && (
                              <p className="text-[11px] text-[#D4AF37] truncate mt-0.5">
                                {si.tags.map((t) => `#${t}`).join(' ')}
                              </p>
                            )}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <span
                            className={`font-mono text-sm font-bold block ${
                              needsPrice ? 'text-[#DC2626] dark:text-[#F87171]' : 'text-[#D4AF37]'
                            }`}
                          >
                            {priceDisplay.headline}
                          </span>
                          {priceDisplay.tagLabel && (
                            <span className="text-[10px] font-semibold text-[#333333] dark:text-[#F5F5F5]/80 block">
                              {priceDisplay.tagLabel}
                            </span>
                          )}
                        </div>
                      </div>

                      {needsPrice && (
                        <div className="rounded-lg border border-[#DC2626]/40 bg-[#DC2626]/10 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] font-extrabold text-[#DC2626] dark:text-[#FCA5A5] flex items-center gap-1.5">
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                            {MISSING_PRICE_VENDOR_WARNING}
                          </span>
                          <button
                            type="button"
                            onClick={() => startEditingItem(si, true)}
                            className="px-2.5 py-1 rounded bg-[#D4AF37] text-[#0A0A0A] text-[11px] font-extrabold cursor-pointer hover:bg-[#D4AF37]/90"
                          >
                            Add Price
                          </button>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-2">
                        <label
                          className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 text-xs font-extrabold transition-colors ${
                            isBusy ? 'opacity-50 pointer-events-none' : 'cursor-pointer'
                          }`}
                        >
                          <Camera className="h-3.5 w-3.5" />
                          <span>{isBusy ? 'Saving...' : 'Change Picture'}</span>
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/heic,image/heif,image/*"
                            disabled={isBusy}
                            onChange={(e) => handleInventoryChangePhoto(si, e)}
                            className="sr-only"
                          />
                        </label>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => startEditingItem(si, true)}
                          className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-[#F5F5F5] dark:bg-[#333333] text-[#0A0A0A] dark:text-[#FFFFFF] hover:bg-[#D4AF37] hover:text-[#0A0A0A] text-xs font-bold cursor-pointer disabled:opacity-50"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Edit
                        </button>

                        {isConfirmingDelete ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleInventoryConfirmDelete(si)}
                              className="h-9 px-3 rounded-lg bg-[#DC2626] text-[#FFFFFF] text-xs font-extrabold cursor-pointer disabled:opacity-50"
                            >
                              Confirm Delete
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setConfirmDeleteId(null)}
                              className="h-9 px-2.5 rounded-lg bg-[#F5F5F5] text-[#0A0A0A] text-xs font-bold cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmDeleteId(si.id)}
                            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-[#DC2626] text-[#DC2626] dark:text-[#F87171] hover:bg-[#DC2626]/10 text-xs font-bold cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Delete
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
      </div>

      {/* Vendor Plans */}
      <div id="vendor-plans" className="pt-4">
        <VendorPricingSection />
      </div>

      {/* Photo Limit Upgrade Popup */}
      <Dialog open={photoLimitModalOpen} onOpenChange={setPhotoLimitModalOpen}>
        <DialogContent className="p-0 overflow-hidden bg-[#FFFFFF] border-2 border-[#0A0A0A] max-w-md">
          <div className="bg-[#0A0A0A] text-[#FFFFFF] px-6 py-4 border-b-2 border-[#D4AF37]">
            <DialogHeader>
              <DialogTitle className="text-lg font-extrabold text-[#FFFFFF]">
                Photo Limit Reached ({maxPhotosAllowed}{' '}
                {maxPhotosAllowed === 1 ? 'Photo' : 'Photos'})
              </DialogTitle>
              <DialogDescription className="text-xs text-[#D4AF37] font-semibold">
                {planStatus.plan.name} Plan
              </DialogDescription>
            </DialogHeader>
          </div>
          <div className="p-6 space-y-5 bg-[#FFFFFF] text-[#0A0A0A]">
            <p className="text-sm font-semibold text-[#0A0A0A] leading-relaxed">
              {maxPhotosAllowed === 1
                ? `Upgrade Plan to add more pictures. Your ${planStatus.plan.name} plan allows only 1 picture per product.`
                : planStatus.plan.id === topPhotoPlan.id ||
                  maxPhotosAllowed >= topPhotoPlan.maxPhotosPerProduct
                  ? `Your ${planStatus.plan.name} plan allows up to ${maxPhotosAllowed} photos per product.`
                  : `Your ${planStatus.plan.name} plan allows only ${maxPhotosAllowed} photos. Upgrade to ${topPhotoPlan.name} to add up to ${topPhotoPlan.maxPhotosPerProduct} photos.`}
            </p>
            <div className="flex flex-wrap items-center justify-end gap-2.5">
              <Button
                type="button"
                variant="outline"
                onClick={() => setPhotoLimitModalOpen(false)}
                className="border-[#0A0A0A]/25 text-[#0A0A0A]"
              >
                Close
              </Button>
              {planStatus.plan.id !== topPhotoPlan.id &&
                maxPhotosAllowed < topPhotoPlan.maxPhotosPerProduct && (
                <Button
                  type="button"
                  onClick={() => {
                    setPhotoLimitModalOpen(false);
                    openPlanPaymentModal(topPhotoPlan.id);
                  }}
                  className="bg-[#D4AF37] hover:bg-[#D4AF37]/90 text-[#0A0A0A] font-extrabold"
                >
                  Upgrade Plan to add more pictures
                </Button>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Optional EGO OLE AI Stall Redesign Before/After Preview Modal */}
      <AiStallRedesignModal
        open={aiModalOpen}
        loading={aiLoading}
        saving={aiSaving}
        error={aiError}
        draft={aiDraft}
        currentTitle={itemName}
        currentDescription={itemDescription}
        currentCategory={
          itemCategory === OTHER_CATEGORY_SENTINEL ? customItemCategory : itemCategory
        }
        currentPrice={Number(itemPrice) || 0}
        currentPriceVaries={pricingMode === 'variants'}
        currentPricingMode={pricingMode}
        currentMinPrice={Number(itemPrice) || 0}
        currentMaxPrice={Number(itemPrice) || 0}
        currentPriceRangeNote=""
        currentPriceVariants={normalizeVariants(
          priceVariantsDraft.map((row) => ({
            label: row.label,
            price: Number(row.priceText) || 0,
          }))
        )}
        unit={itemUnit || 'unit'}
        isEditingExisting={Boolean(editingStallItemId)}
        onRetry={handleOpenAiRedesign}
        onAccept={handleAiAccept}
        onEditInForm={handleAiEditInForm}
        onCancel={handleAiCancel}
      />

      <PrintableStatementModal
        open={statementModalOpen}
        onOpenChange={setStatementModalOpen}
        vendorName={currentVendor?.brandName || vendorName || 'Registered Vendor'}
        stallName={myStall?.stallName || stallName || 'My Market Stall'}
        vendorPhone={currentVendor?.phone || myStall?.phone || phone || ''}
        marketName={myStall?.marketName || 'South East Market'}
        trustSummary={myTrustSummary}
        wallet={myWalletMetrics}
        orders={myStallOrders}
      />

      <OrderReceiptModal
        order={receiptOrderId ? orders.find((o) => o.id === receiptOrderId) || null : null}
        isOpen={Boolean(receiptOrderId)}
        onClose={() => setReceiptOrderId(null)}
        onVerificationCodeIssued={attachOrderVerificationCode}
      />
    </div>
  );
};
