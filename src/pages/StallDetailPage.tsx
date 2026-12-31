import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  Calendar,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  EyeOff,
  Heart,
  Lock,
  MapPin,
  MessageCircle,
  Minus,
  Navigation,
  Package,
  Pencil,
  Phone,
  Plus,
  Search,
  ShieldCheck,
  ShoppingCart,
  Trash2,
  Truck,
  WifiOff,
  Landmark,
} from 'lucide-react';
import { DirectPayModal } from '../components/DirectPayModal';
import { useMarket } from '../context/MarketContext';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import {
  getAvailableDeliveryOptions,
  getEffectiveVendorTown,
  getTargetAudienceLabel,
  resolveStallDeliveryConfig,
  stallOffersDelivery,
} from '../lib/deliveryUtils';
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
import { uploadProductImageToStorage } from '../lib/supabase';
import {
  getDisplayCoordinates,
  getGoogleMapsDirectionsUrl,
  getGoogleMapsViewUrl,
  getSeedAreaCoords,
} from '../lib/locationUtils';
import {
  formatProductPriceDisplay,
  getEffectivePriceBounds,
  matchesPriceFilter,
  MISSING_PRICE_ERROR_MSG,
  PRICE_BRACKET_OPTIONS,
  PriceBracketFilter,
} from '../lib/pricingUtils';
import {
  buildLockedWhatsAppMessage,
  createAndSavePriceSnapshot,
  generateEgoOrderId,
} from '../lib/orderSnapshot';
import {
  getDefaultCategoryImage,
  getPriceItemImage,
  resolveProductImage,
} from '../lib/trendingMedia';
import {
  formatLastUpdatedTime,
  formatNaira,
  formatWhatsAppUrl,
  getStallDisplayLocation,
  getStallLocationBadgeText,
  getStoreDisplayInfo,
  isOnlineStall,
  isStallPubliclyVisible,
  makeStallSlug,
} from '../lib/utils';
import { getVendorTrustSummary } from '../lib/trustAndWallet';
import { computeVendorPlanStatus, getDerivedPaymentControls } from '../lib/vendorPlans';
import type { ProductPriceVariant, ProductPricingMode, StallItem } from '../types/market';
import {
  BuyerProtectionNotice,
  EscrowProgressStepper,
  VendorTrustLine,
} from '../components/TrustSignals';
import { StallMapPreview } from '../components/LocationMapPicker';
import { MarketImage, StallProfileAvatar, isCroppedStallCoverUrl } from '../components/MarketImage';
import { OfflinePricesBadge } from '../components/OfflineIndicator';
import { PlanExpiryBanner } from '../components/PlanExpiryBanner';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '../components/ui/dialog';
import { Input } from '../components/ui/input';

export const StallDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    activeActorId,
    currentVendor,
    currentBuyer,
    isAdmin,
    stalls,
    stallItems,
    vendors,
    rankedItems,
    todayMarketDay,
    resolveCategory,
    updateProductPhoto,
    saveStallItem,
    deleteVendorStallItem,
    setStallItemHidden,
    cartCount,
    addToCart,
    setCartDrawerOpen,
    vendorExpiryBanner,
    openPlanPaymentModal,
    recordAnalyticsEvent,
    vendorPlanDefinitions,
    userNotificationPrefs,
    toggleFollowVendor,
    toggleNotifyVendor,
    recordProductView,
    recordWhatsAppInquiryOrder,
    paymentSettings,
    refreshPaymentSettings,
    orders,
    vendorKycRecords,
  } = useMarket();

  const paymentControls = getDerivedPaymentControls(paymentSettings);
  const paymentMessagesEnabled = paymentControls.paymentMessagesEnabled;
  const showSafePay = paymentControls.showSafePay;
  const showDirectPay = paymentControls.showDirectPay;
  const showWhatsApp = paymentControls.showWhatsApp;
  const showCartAndQty = showSafePay || showDirectPay;
  const [directPayTarget, setDirectPayTarget] = useState<{
    item: StallItem;
    qty: number;
    variant: ProductPriceVariant | null;
  } | null>(null);
  const isOnline = useOnlineStatus();
  const [offlineActionNotice, setOfflineActionNotice] = useState(false);

  const [searchText, setSearchText] = useState('');
  const [priceBracket, setPriceBracket] = useState<PriceBracketFilter>('all');
  const [sortBy, setSortBy] = useState<'default' | 'lowest' | 'highest'>('default');
  const [showAllItems, setShowAllItems] = useState(false);
  const [activePhotoIdx, setActivePhotoIdx] = useState<Record<string, number>>({});
  const [cardVariantIdx, setCardVariantIdx] = useState<Record<string, number>>({});
  const cardTouchStartXRef = useRef<Record<string, number>>({});
  const detailTouchStartXRef = useRef<number | null>(null);
  const swipeBlockedClickRef = useRef<Record<string, boolean>>({});
  const [detailQty, setDetailQty] = useState(1);
  const [detailPhotoIdx, setDetailPhotoIdx] = useState(0);
  const [selectedVariantIdx, setSelectedVariantIdx] = useState<number | null>(null);
  const [addedToCartMsg, setAddedToCartMsg] = useState<string | null>(null);
  const [busyItemId, setBusyItemId] = useState<string | null>(null);
  const [deleteTargetProduct, setDeleteTargetProduct] = useState<StallItem | null>(null);
  const [deleteProductBusy, setDeleteProductBusy] = useState(false);
  const [adminEditItemId, setAdminEditItemId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editPricingMode, setEditPricingMode] = useState<ProductPricingMode>('single');
  const [editPrice, setEditPrice] = useState('');
  const [editUnit, setEditUnit] = useState('');
  const [editInStock, setEditInStock] = useState(true);
  const [itemFeedback, setItemFeedback] = useState<
    Record<string, { type: 'ok' | 'err'; text: string }>
  >({});

  const stall = useMemo(
    () =>
      stalls.find(
        (s) => s.id === id || s.slug === id || makeStallSlug(s.stallName, s.id) === id
      ),
    [stalls, id]
  );

  useEffect(() => {
    if (stall) {
      recordAnalyticsEvent({
        type: 'stall_view',
        title: stall.stallName,
        marketName: stall.marketName,
        marketDay: stall.marketDay,
        ownerName: stall.vendorName || stall.stallName,
        status: stall.approvalStatus || 'approved',
      });
    }
  }, [stall?.id, recordAnalyticsEvent]);

  const isPureBuyer = isPureBuyerSession({
    isAdmin,
    currentVendor,
    currentBuyer,
    activeActorId,
  });

  const isStallOwner = Boolean(
    stall &&
      !isAdmin &&
      !isPureBuyer &&
      canVendorOrAdminEditStall({
        isAdmin,
        currentVendor,
        currentBuyer,
        activeActorId,
        stall,
      }).allowed
  );
  const ownerVendor = stall
    ? vendors.find((v) => v.id === (stall.vendorId || stall.ownerId))
    : undefined;
  const ownerPlanStatus = ownerVendor
    ? computeVendorPlanStatus(ownerVendor, null, Date.now(), vendorPlanDefinitions)
    : null;
  const stallTrust = stall
    ? getVendorTrustSummary({
        stall,
        vendor: ownerVendor,
        kycRecord:
          vendorKycRecords[stall.vendorId || stall.ownerId] ||
          vendorKycRecords[stall.ownerId],
        orders,
      })
    : null;
  const isExpiredForPublic = Boolean(ownerPlanStatus?.isExpired && !isStallOwner && !isAdmin);
  const canViewRejected = Boolean(stall) && (isAdmin || isStallOwner);
  const canManageProducts = Boolean(!isPureBuyer && (isAdmin || isStallOwner));
  const isHiddenStall =
    !stall ||
    isExpiredForPublic ||
    (!isStallPubliclyVisible(stall) && !canViewRejected);

  const items = useMemo(() => {
    if (!stall) return [];
    const q = searchText.trim().toLowerCase();

    const filtered = stallItems
      .filter((si) => {
        if (si.status !== 'active' || si.isDeleted || si.hiddenByAdmin) return false;
        return si.stallId === stall.id;
      })
      .filter((si) => {
        if (q) {
          const cat = resolveCategory(si.category) || si.category;
          const matchesQuery =
            si.itemName.toLowerCase().includes(q) ||
            cat.toLowerCase().includes(q) ||
            (si.tags && si.tags.some((t) => t.toLowerCase().includes(q))) ||
            (si.description && si.description.toLowerCase().includes(q));
          if (!matchesQuery) return false;
        }
        return matchesPriceFilter(si, priceBracket);
      });

    if (sortBy === 'lowest') {
      return [...filtered].sort(
        (a, b) => getEffectivePriceBounds(a).minPrice - getEffectivePriceBounds(b).minPrice
      );
    }
    if (sortBy === 'highest') {
      return [...filtered].sort(
        (a, b) => getEffectivePriceBounds(b).maxPrice - getEffectivePriceBounds(a).maxPrice
      );
    }
    return filtered;
  }, [stall, stallItems, searchText, priceBracket, sortBy, resolveCategory]);

  const selectedProductId = searchParams.get('product');
  useEffect(() => {
    void refreshPaymentSettings();
  }, [id, selectedProductId, refreshPaymentSettings]);
  const selectedProduct = useMemo(() => {
    if (!selectedProductId || !stall) return null;
    return (
      stallItems.find(
        (si) =>
          si.id === selectedProductId &&
          si.status === 'active' &&
          !si.isDeleted &&
          !si.hiddenByAdmin &&
          si.stallId === stall.id
      ) || null
    );
  }, [selectedProductId, stall, stallItems]);

  useEffect(() => {
    if (selectedProduct) {
      recordProductView(selectedProduct.id);
      const variants = formatProductPriceDisplay(selectedProduct).variants;
      const prePicked = cardVariantIdx[selectedProduct.id];
      if (typeof prePicked === 'number' && prePicked >= 0 && prePicked < variants.length) {
        setSelectedVariantIdx(prePicked);
      } else if (variants.length === 1) {
        setSelectedVariantIdx(0);
      } else {
        setSelectedVariantIdx(null);
      }
    }
  }, [selectedProduct?.id, recordProductView]);

  const openProductDetail = (item: StallItem) => {
    recordProductView(item.id);
    setDetailQty(1);
    const variants = formatProductPriceDisplay(item).variants;
    const prePicked = cardVariantIdx[item.id];
    if (typeof prePicked === 'number' && prePicked >= 0 && prePicked < variants.length) {
      setSelectedVariantIdx(prePicked);
    } else if (variants.length === 1) {
      setSelectedVariantIdx(0);
    } else {
      setSelectedVariantIdx(null);
    }
    setDetailPhotoIdx(activePhotoIdx[item.id] ?? 0);
    setAddedToCartMsg(null);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('product', item.id);
      return next;
    });
  };

  const closeProductDetail = () => {
    setAddedToCartMsg(null);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete('product');
      return next;
    });
  };

  if (isHiddenStall) {
    return (
      <div className="min-h-[60vh] bg-[#FFFFFF] text-[#0A0A0A]">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 py-16 text-center space-y-4">
          <h1 className="text-2xl font-bold text-[#0A0A0A]">
            {isExpiredForPublic ? 'Temporarily Closed' : 'Stall Not Found'}
          </h1>
          <p className="text-sm text-[#333333]">
            {isExpiredForPublic
              ? "This stall's plan has expired and it is temporarily closed until renewed."
              : 'This online stall may have moved or been closed.'}
          </p>
          <Link
            to="/stalls"
            className="inline-flex items-center justify-center h-11 px-5 rounded-lg bg-[#D4AF37] text-[#0A0A0A] text-sm font-bold hover:bg-[#D4AF37]/90"
          >
            Back to All Stalls
          </Link>
        </div>
      </div>
    );
  }

  const cheapestMap = new Map(rankedItems.map((r) => [r.itemId, r]));
  const fallbackCoords = getSeedAreaCoords(stall.marketName, stall.state);
  const rawLat = typeof stall.latitude === 'number' ? stall.latitude : fallbackCoords.lat;
  const rawLng = typeof stall.longitude === 'number' ? stall.longitude : fallbackCoords.lng;
  const displayCoords = getDisplayCoordinates({
    id: stall.id,
    areaName: stall.areaName || stall.marketName,
    latitude: rawLat,
    longitude: rawLng,
    showExactLocation: stall.showExactLocation,
  });
  const stallIsOnline = isOnlineStall(stall);
  const displayLocationText = getStallDisplayLocation(stall);
  const displayArea = stallIsOnline ? displayLocationText : stall.areaName || stall.lga || stall.marketName;
  const stallTypeLabel = getStallLocationBadgeText(stall);
  const mapQueryFallback = stallIsOnline
    ? [displayLocationText, stall.state, 'Nigeria'].filter(Boolean).join(', ')
    : [displayArea, stall.landmark, stall.marketName, stall.state, 'Nigeria']
        .filter(Boolean)
        .join(', ');
  const viewOnMapUrl = getGoogleMapsViewUrl({
    lat: displayCoords?.lat,
    lng: displayCoords?.lng,
    queryFallback: mapQueryFallback,
  });
  const directionsUrl = getGoogleMapsDirectionsUrl({
    lat: displayCoords?.lat,
    lng: displayCoords?.lng,
    queryFallback: mapQueryFallback,
  });

  const displayStallCategories = Array.from(
    new Set([
      ...stall.categories.map((c) => resolveCategory(c) || c),
      ...items.map((it) => resolveCategory(it.category) || it.category),
    ])
  );

  const firstCheckoutItem = items.find(
    (it) => it.inStock !== false && getEffectivePriceBounds(it).hasValidPrice
  );

  const handleCardPhotoChange = async (
    stallItemId: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!canManageProducts) {
      setItemFeedback((prev) => ({
        ...prev,
        [stallItemId]: {
          type: 'err',
          text: isPureBuyer ? BUYER_CANNOT_CHANGE_PICTURE_MSG : VENDOR_OWN_STALL_ONLY_MSG,
        },
      }));
      return;
    }
    if (!file) return;
    setBusyItemId(stallItemId);
    setItemFeedback((prev) => {
      const next = { ...prev };
      delete next[stallItemId];
      return next;
    });
    try {
      setItemFeedback((prev) => ({
        ...prev,
        [stallItemId]: { type: 'ok', text: 'Compressing & uploading to Supabase Storage... 50%' },
      }));
      const compressed = await compressImageForStorageUpload(file, 'product');
      const publicUrl = await uploadProductImageToStorage(compressed.blob, stallItemId, 'main');
      await updateProductPhoto(stallItemId, publicUrl);
      setActivePhotoIdx((prev) => ({ ...prev, [stallItemId]: 0 }));
      setItemFeedback((prev) => ({
        ...prev,
        [stallItemId]: { type: 'ok', text: 'Saved Successfully' },
      }));
    } catch (err) {
      setItemFeedback((prev) => ({
        ...prev,
        [stallItemId]: { type: 'err', text: formatUploadErrorMessage(err) },
      }));
    } finally {
      setBusyItemId(null);
    }
  };

  const handleConfirmDeleteProduct = async () => {
    if (!deleteTargetProduct) return;
    const targetId = deleteTargetProduct.id;
    setDeleteProductBusy(true);
    setBusyItemId(targetId);
    try {
      await deleteVendorStallItem(targetId);
      setDeleteTargetProduct(null);
      if (adminEditItemId === targetId) {
        setAdminEditItemId(null);
      }
    } catch (err) {
      setDeleteTargetProduct(null);
      setItemFeedback((prev) => ({
        ...prev,
        [targetId]: {
          type: 'err',
          text: err instanceof Error ? err.message : 'Unable to delete product.',
        },
      }));
    } finally {
      setDeleteProductBusy(false);
      setBusyItemId(null);
    }
  };

  const openAdminEdit = (item: StallItem) => {
    if (adminEditItemId === item.id) {
      setAdminEditItemId(null);
      return;
    }
    const bounds = getEffectivePriceBounds(item);
    setAdminEditItemId(item.id);
    setEditName(item.itemName);
    setEditUnit(item.unit);
    setEditInStock(item.inStock !== false);
    setEditPricingMode('single');
    setEditPrice(bounds.minPrice > 0 ? String(bounds.minPrice) : '');
  };

  const handleAdminSaveEdit = async (item: StallItem) => {
    const cleanName = editName.trim();
    if (cleanName.length < 2) {
      setItemFeedback((prev) => ({
        ...prev,
        [item.id]: { type: 'err', text: 'Product name must be at least 2 characters.' },
      }));
      return;
    }

    const numericPrice = Math.round(Number(editPrice));
    if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
      setItemFeedback((prev) => ({
        ...prev,
        [item.id]: { type: 'err', text: MISSING_PRICE_ERROR_MSG },
      }));
      return;
    }

    setBusyItemId(item.id);
    try {
      await saveStallItem({
        stallItemId: item.id,
        stallId: item.stallId,
        itemId: item.itemId,
        itemName: cleanName,
        category: item.category,
        unit: editUnit.trim() || item.unit,
        price: numericPrice,
        previousPrice: item.previousPrice > 0 ? item.previousPrice : numericPrice,
        priceVaries: false,
        pricingMode: 'single',
        minPrice: numericPrice,
        maxPrice: numericPrice,
        priceRangeNote: '',
        priceVariants: [],
        inStock: editInStock,
        qty: editInStock ? Math.max(1, item.qty || 1) : 0,
        photo: item.photo,
        extraPhotos: item.extraPhotos,
        tags: item.tags,
        description: item.description,
        availableDays: item.availableDays,
      });
      setAdminEditItemId(null);
      setItemFeedback((prev) => ({
        ...prev,
        [item.id]: { type: 'ok', text: 'Product updated.' },
      }));
    } catch (err) {
      setItemFeedback((prev) => ({
        ...prev,
        [item.id]: {
          type: 'err',
          text: err instanceof Error ? err.message : 'Unable to update product.',
        },
      }));
    } finally {
      setBusyItemId(null);
    }
  };

  const handleAdminToggleHideItem = async (stallItemId: string, hidden: boolean) => {
    setBusyItemId(stallItemId);
    try {
      await setStallItemHidden(stallItemId, !hidden);
      setItemFeedback((prev) => ({
        ...prev,
        [stallItemId]: {
          type: 'ok',
          text: !hidden ? 'Product hidden from buyers.' : 'Product visible to buyers.',
        },
      }));
    } catch (err) {
      setItemFeedback((prev) => ({
        ...prev,
        [stallItemId]: {
          type: 'err',
          text: err instanceof Error ? err.message : 'Unable to update visibility.',
        },
      }));
    } finally {
      setBusyItemId(null);
    }
  };

  // LOCKED UNIFORM STALL TEMPLATE: Black (#0A0A0A) Header + White (#FFFFFF) Body + Gold (#D4AF37) I'M INTERESTED Button
  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#0A0A0A]">
      {isStallOwner && !isAdmin && vendorExpiryBanner.level !== 'none' && (
        <div className="bg-[#0A0A0A] border-b border-[#333333] py-3">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <PlanExpiryBanner
              banner={vendorExpiryBanner}
              onRenew={() =>
                openPlanPaymentModal(
                  !ownerPlanStatus || ownerPlanStatus.plan.id === 'starter'
                    ? 'weekly'
                    : ownerPlanStatus.plan.id
                )
              }
            />
          </div>
        </div>
      )}
      {/* LOCKED BLACK HEADER */}
      <header className="bg-[#0A0A0A] text-[#FFFFFF] border-b-2 border-[#D4AF37]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 py-6 sm:py-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              to="/stalls"
              className="inline-flex items-center gap-2 text-xs font-semibold text-[#FFFFFF]/80 hover:text-[#D4AF37]"
            >
              <ArrowLeft className="h-4 w-4" />
              All Online Stalls
            </Link>
            <div className="flex flex-wrap items-center gap-2">
              {isAdmin && (
                <>
                  <Link
                    to={`/admin?tab=stalls&stallId=${encodeURIComponent(stall.id)}&editStall=1`}
                    className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-[#D4AF37] bg-[#141414] text-[#D4AF37] hover:bg-[#D4AF37] hover:text-[#0A0A0A] text-xs font-extrabold transition-colors shrink-0"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit Stall
                  </Link>
                  <Link
                    to={`/admin?tab=stalls&stallId=${encodeURIComponent(stall.id)}&manageProducts=1`}
                    className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 text-xs font-extrabold transition-colors shrink-0"
                  >
                    <Package className="h-4 w-4" />
                    Manage Products
                  </Link>
                </>
              )}
              {!isAdmin && isStallOwner && !isPureBuyer && (
                <Link
                  to="/vendor/dashboard#edit-stall"
                  className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 text-xs font-extrabold transition-colors shrink-0"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Edit Stall
                </Link>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <div className="relative lg:col-span-5 rounded-2xl overflow-hidden border border-[#D4AF37]/40 bg-[#0A0A0A] aspect-[16/10] min-h-[220px]">
              <MarketImage
                key={`cover-${stall.id}-${stall.pictureHidden ? 'hidden' : stall.image || 'empty'}`}
                src={stall.pictureHidden ? '' : stall.image}
                alt={stall.stallName}
                fallbackLabel="No Picture Yet"
                fitMode={
                  !stall.pictureHidden && isCroppedStallCoverUrl(stall.image)
                    ? 'cover'
                    : 'contain-blur'
                }
                className={
                  !stall.pictureHidden && isCroppedStallCoverUrl(stall.image)
                    ? 'w-full h-full object-cover object-center'
                    : 'w-full h-full'
                }
              />
              {!stall.pictureHidden && stall.profileImage && (
                <div className="absolute bottom-3 left-3">
                  <StallProfileAvatar
                    key={`avatar-${stall.id}-${stall.profileImage}`}
                    src={stall.profileImage}
                    alt={`${stall.stallName} profile`}
                    sizeClass="h-16 w-16"
                  />
                </div>
              )}
            </div>

            <div className="lg:col-span-7 flex flex-col justify-between gap-6">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2 text-xs font-mono font-bold text-[#D4AF37]">
                  <span>{stall.marketDay.toUpperCase()} MARKET</span>
                  {stall.marketDay === todayMarketDay && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>OPEN TODAY</span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <span>{stall.state.toUpperCase()}</span>
                  {stallOffersDelivery(stall) && (
                    <span className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2 py-0.5 text-[10px] font-extrabold text-white">
                      <Truck className="h-3 w-3" />
                      Delivers
                    </span>
                  )}
                </div>

                {(() => {
                  const detailDisp = getStoreDisplayInfo({
                    realName: stall.vendorName,
                    brandName: stall.brandName || stall.stallName,
                    stallName: stall.stallName,
                  });
                  return (
                    <div className="space-y-0.5">
                      <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#FFFFFF]">
                        {detailDisp.mainName}
                      </h1>
                      {detailDisp.byline && (
                        <p className="text-sm font-semibold text-[#D4AF37]">
                          {detailDisp.byline}
                        </p>
                      )}
                    </div>
                  );
                })()}

                {stallTrust && (
                  <div className="space-y-2">
                    <VendorTrustLine
                      trustScore={stallTrust.trustScore}
                      salesCount={stallTrust.salesCount}
                      rating={stallTrust.rating}
                      className="!text-[#E2E8F0]"
                    />
                    {showSafePay && <BuyerProtectionNotice />}
                  </div>
                )}

                {ownerPlanStatus?.isExpired && (
                  <div
                    role="alert"
                    className="rounded-lg border border-[#D4AF37] bg-[#DC2626]/20 px-3 py-2 text-xs font-extrabold text-[#FFFFFF]"
                  >
                    Temporarily Closed
                  </div>
                )}

                {stall.status === 'suspended' && (
                  <div
                    role="alert"
                    className="rounded-lg border border-[#DC2626] bg-[#DC2626]/20 px-3 py-2 text-xs font-extrabold text-[#FFFFFF]"
                  >
                    THIS STALL IS CURRENTLY SUSPENDED AND HIDDEN FROM BUYERS.
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-4 text-sm text-[#FFFFFF]/90">
                  {stallIsOnline ? (
                    <>
                      <span className="inline-flex items-center rounded-full bg-[#D4AF37] px-3 py-0.5 text-xs font-extrabold text-[#0A0A0A]">
                        {stallTypeLabel}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin className="h-4 w-4 text-[#D4AF37]" />
                        {displayLocationText}
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="inline-flex items-center gap-1.5 font-semibold text-[#FFFFFF]">
                        <span>
                          📍 {getEffectiveVendorTown(stall)} • {stallTypeLabel}
                        </span>
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin className="h-4 w-4 text-[#D4AF37]" />
                        {stall.marketName}, {stall.lga}, {stall.state} State
                      </span>
                    </>
                  )}
                  {(() => {
                    const vendorLine = getStoreDisplayInfo({
                      realName: stall.vendorName,
                      brandName: stall.brandName || stall.stallName,
                      stallName: stall.stallName,
                    });
                    if (!vendorLine.byline) return null;
                    return (
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar className="h-4 w-4 text-[#D4AF37]" />
                        {vendorLine.byline}
                      </span>
                    );
                  })()}
                  {stall.stallNumber && (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FFFFFF]/90">
                      <Package className="h-3.5 w-3.5 text-[#D4AF37]" />
                      Stall: {stall.stallNumber}
                    </span>
                  )}
                  {stall.openingHours && (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FFFFFF]/90">
                      <Clock className="h-3.5 w-3.5 text-[#D4AF37]" />
                      {stall.openingHours}
                    </span>
                  )}
                </div>

                {(stall.landmark || stall.showExactLocation === false) && (
                  <p className="text-xs text-[#FFFFFF]/80">
                    {stall.landmark ? `Nearby landmark: ${stall.landmark}` : ''}
                    {stall.landmark && stall.showExactLocation === false ? ' · ' : ''}
                    {stall.showExactLocation === false
                      ? 'Approximate junction location shown for vendor privacy'
                      : ''}
                  </p>
                )}

                <p className="text-sm sm:text-base text-[#FFFFFF]/90 leading-relaxed pt-1">
                  {stall.description}
                </p>

                {displayStallCategories.length > 0 && (
                  <p className="text-xs font-semibold text-[#D4AF37]">
                    Categories: {displayStallCategories.join(' · ')}
                  </p>
                )}

                {/* Delivery & Pickup Options Card */}
                {(() => {
                  const cfg = resolveStallDeliveryConfig(stall);
                  const options = getAvailableDeliveryOptions(stall);
                  const audienceLabel = getTargetAudienceLabel(cfg.targetAudienceArea);
                  return (
                    <div className="rounded-xl border border-[#D4AF37]/50 bg-[#141414] p-3.5 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-extrabold uppercase tracking-wider text-[#D4AF37]">
                          Delivery &amp; Pickup ({cfg.vendorTown}, {cfg.vendorLga}, {cfg.vendorState})
                        </p>
                        <div className="flex flex-wrap items-center gap-2">
                          {audienceLabel && (
                            <span className="rounded bg-[#16A34A]/20 border border-[#16A34A]/50 px-2 py-0.5 text-[11px] font-bold text-[#86EFAC]">
                              Target Audience: {audienceLabel}
                            </span>
                          )}
                          {cfg.pickupAvailable && cfg.pickupLocation && (
                            <span className="text-[11px] font-semibold text-[#FFFFFF]/80">
                              Pickup point: {cfg.pickupLocation}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {!cfg.pickupAvailable && (
                          <span className="rounded-md border border-[#FFFFFF]/20 bg-[#0A0A0A] px-2.5 py-1 text-xs font-semibold text-[#FFFFFF]/70">
                            Pickup: Not available
                          </span>
                        )}
                        {options.map((opt) => (
                          <span
                            key={`stall-delivery-${opt.type}`}
                            className={`rounded-md px-2.5 py-1 text-xs font-bold ${
                              opt.type === 'pickup'
                                ? 'bg-[#D4AF37] text-[#0A0A0A]'
                                : 'border border-[#D4AF37]/40 bg-[#0A0A0A] text-[#FFFFFF]'
                            }`}
                          >
                            {opt.label}
                          </span>
                        ))}
                      </div>
                      {(cfg.deliveryAreas || cfg.estimatedDeliveryTime) && (
                        <div className="flex flex-wrap gap-3 text-[11px] text-[#FFFFFF]/85">
                          {cfg.deliveryAreas && (
                            <span>
                              <strong className="text-[#D4AF37]">Delivery Areas:</strong> {cfg.deliveryAreas}
                            </span>
                          )}
                          {cfg.estimatedDeliveryTime && (
                            <span>
                              <strong className="text-[#D4AF37]">Estimated Time:</strong> {cfg.estimatedDeliveryTime}
                            </span>
                          )}
                        </div>
                      )}
                      {cfg.deliveryNote && (
                        <p className="text-[11px] text-[#FFFFFF]/80">
                          Note: {cfg.deliveryNote}
                        </p>
                      )}
                    </div>
                  );
                })()}

                {/* Map Preview & Directions */}
                <div className="pt-1 space-y-2">
                  <StallMapPreview
                    stallId={stall.id}
                    areaName={displayArea}
                    landmark={stall.landmark}
                    latitude={rawLat}
                    longitude={rawLng}
                    showExactLocation={stall.showExactLocation}
                    heightClass="h-[160px] max-h-[160px] sm:h-[176px] sm:max-h-[176px]"
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={viewOnMapUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#D4AF37] hover:bg-[#D4AF37]/90 text-[#0A0A0A] text-xs font-bold transition-colors"
                    >
                      <MapPin className="h-3.5 w-3.5" />
                      View on Map
                    </a>
                    <a
                      href={directionsUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#FFFFFF] hover:bg-[#F5F5F5] text-[#0A0A0A] text-xs font-bold transition-colors"
                    >
                      <Navigation className="h-3.5 w-3.5" />
                      Get Directions
                    </a>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-[#FFFFFF]/15">
                {showWhatsApp && firstCheckoutItem && (() => {
                  const firstDisp = formatProductPriceDisplay(firstCheckoutItem);
                  const firstHasMultiVariants = firstDisp.variants.length > 1;
                  if (firstHasMultiVariants) {
                    return (
                      <button
                        type="button"
                        onClick={() => openProductDetail(firstCheckoutItem)}
                        className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-lg bg-[#D4AF37] hover:bg-[#D4AF37]/90 text-[#0A0A0A] text-sm font-extrabold transition-colors cursor-pointer"
                      >
                        <MessageCircle className="h-4 w-4" />
                        I&apos;M INTERESTED (Pick Size)
                      </button>
                    );
                  }
                  const firstLockedOrder = generateEgoOrderId();
                  const firstLockedUnit = firstDisp.variants[0]?.label || firstCheckoutItem.unit;
                  const firstLockedPrice = firstDisp.variants[0]?.price || firstDisp.minPrice;
                  const firstTimestampMs = Date.now();
                  const headerWaMsg = buildLockedWhatsAppMessage({
                    itemName: firstCheckoutItem.itemName,
                    sizeLabel: firstLockedUnit,
                    stallName: stall.stallName,
                    unitPrice: firstLockedPrice,
                    lockedTotalPrice: firstLockedPrice,
                    qty: 1,
                    orderId: firstLockedOrder,
                    timestampMs: firstTimestampMs,
                  });
                  return (
                    <a
                      href={formatWhatsAppUrl(stall.phone, headerWaMsg)}
                      target="_blank"
                      rel="noreferrer"
                      onClick={(e) => {
                        if (!isOnline) {
                          e.preventDefault();
                          setOfflineActionNotice(true);
                          window.setTimeout(() => setOfflineActionNotice(false), 3000);
                          return;
                        }
                        createAndSavePriceSnapshot({
                          orderId: firstLockedOrder,
                          stallId: stall.id,
                          stallName: stall.stallName,
                          itemId: firstCheckoutItem.id,
                          itemName: firstCheckoutItem.itemName,
                          sizeLabel: firstLockedUnit,
                          lockedUnitPrice: firstLockedPrice,
                          qty: 1,
                          timestampMs: firstTimestampMs,
                        });
                        void recordWhatsAppInquiryOrder({
                          orderCode: firstLockedOrder,
                          stallId: stall.id,
                          stallName: stall.stallName,
                          vendorName: stall.vendorName,
                          vendorPhone: stall.phone,
                          vendorOwnerId: stall.ownerId || stall.vendorId,
                          vendorState: stall.state,
                          vendorTown: getEffectiveVendorTown(stall),
                          stallItemId: firstCheckoutItem.id,
                          itemId: firstCheckoutItem.itemId || firstCheckoutItem.id,
                          itemName: firstCheckoutItem.itemName,
                          sizeLabel: firstLockedUnit,
                          unitPrice: firstLockedPrice,
                          quantity: 1,
                          timestampMs: firstTimestampMs,
                        });
                        recordAnalyticsEvent({
                          type: 'whatsapp_click',
                          title: stall.stallName,
                          marketName: stall.marketName,
                          marketDay: stall.marketDay,
                          ownerName: stall.vendorName || stall.stallName,
                          status: stall.approvalStatus || 'approved',
                        });
                      }}
                      className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-lg bg-[#D4AF37] hover:bg-[#D4AF37]/90 text-[#0A0A0A] text-sm font-extrabold transition-colors"
                    >
                      <MessageCircle className="h-4 w-4" />
                      I&apos;M INTERESTED
                    </a>
                  );
                })()}
                {showSafePay && firstCheckoutItem && (
                  isOnline ? (
                    <Link
                      to={`/checkout?stallId=${stall.id}&itemId=${firstCheckoutItem.id}&method=safe_pay`}
                      className="inline-flex items-center justify-center h-11 px-5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-[#FFFFFF] text-sm font-extrabold whitespace-nowrap transition-colors"
                    >
                      Pay Safely via EGO OLE
                    </Link>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setOfflineActionNotice(true);
                        window.setTimeout(() => setOfflineActionNotice(false), 3000);
                      }}
                      className="inline-flex items-center justify-center gap-1.5 h-11 px-5 rounded-lg bg-[#333333] text-[#FFFFFF] text-sm font-extrabold whitespace-nowrap cursor-pointer"
                    >
                      <WifiOff className="h-4 w-4 text-[#D4AF37]" />
                      Internet Needed for Order
                    </button>
                  )
                )}
                <a
                  href={`tel:${stall.phone}`}
                  className="inline-flex items-center justify-center gap-2 h-11 px-4 rounded-lg border border-[#D4AF37] text-[#D4AF37] hover:bg-[#D4AF37]/10 text-sm font-semibold transition-colors"
                >
                  <Phone className="h-4 w-4" />
                  {stall.phone}
                </a>
                {(() => {
                  const vendorKey = stall.ownerId || stall.vendorId || stall.id;
                  const isFollowing =
                    userNotificationPrefs.followedVendorIds.includes(vendorKey) ||
                    userNotificationPrefs.followedVendorIds.includes(stall.id);
                  const isNotifying =
                    userNotificationPrefs.notifyVendorIds.includes(vendorKey) ||
                    userNotificationPrefs.notifyVendorIds.includes(stall.id);
                  return (
                    <>
                      <button
                        type="button"
                        onClick={() => void toggleFollowVendor(vendorKey)}
                        className={`inline-flex items-center justify-center gap-1.5 h-11 px-4 rounded-lg text-sm font-bold border transition-colors cursor-pointer ${
                          isFollowing
                            ? 'bg-[#D4AF37] text-[#0A0A0A] border-[#D4AF37]'
                            : 'border-[#FFFFFF]/30 text-[#FFFFFF] hover:border-[#D4AF37] hover:text-[#D4AF37]'
                        }`}
                      >
                        <Heart className={`h-4 w-4 ${isFollowing ? 'fill-current' : ''}`} />
                        <span>{isFollowing ? 'Following' : 'Follow Vendor'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void toggleNotifyVendor(vendorKey)}
                        className={`inline-flex items-center justify-center gap-1.5 h-11 px-4 rounded-lg text-sm font-bold border transition-colors cursor-pointer ${
                          isNotifying
                            ? 'bg-[#25D366] text-[#FFFFFF] border-[#25D366]'
                            : 'border-[#FFFFFF]/30 text-[#FFFFFF] hover:border-[#25D366] hover:text-[#25D366]'
                        }`}
                      >
                        <Bell className="h-4 w-4" />
                        <span>{isNotifying ? 'Alerts ON' : 'Notify Me'}</span>
                      </button>
                    </>
                  );
                })()}
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* LOCKED WHITE BODY */}
      <main className="bg-[#FFFFFF] text-[#0A0A0A]">
        <section className="mx-auto max-w-7xl px-4 sm:px-6 py-8 sm:py-10 space-y-6">
          {(!isOnline || offlineActionNotice) && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#D4AF37] bg-[#0A0A0A] px-3.5 py-2.5 text-xs font-bold text-[#FFFFFF]">
              <OfflinePricesBadge className="border-0 px-0 py-0 shadow-none" />
              <span className="text-[#D4AF37]">
                Internet connection is required for Orders &amp; WhatsApp Chat.
              </span>
            </div>
          )}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="text-xl font-extrabold text-[#0A0A0A]">
                Items in this Stall ({items.length})
              </h2>
              {isStallOwner && (
                ownerPlanStatus?.isExpired ? (
                  <button
                    type="button"
                    disabled
                    className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#D4AF37]/50 text-[#0A0A0A] text-xs font-extrabold opacity-60 cursor-not-allowed"
                  >
                    <Lock className="h-3.5 w-3.5" />
                    Add Product
                  </button>
                ) : (
                  <Link
                    to="/vendor/add-product"
                    className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 text-xs font-extrabold transition-colors"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Product
                  </Link>
                )
              )}
              {showCartAndQty && cartCount > 0 && (
                <button
                  type="button"
                  onClick={() => setCartDrawerOpen(true)}
                  className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#0A0A0A] text-[#D4AF37] border border-[#D4AF37] hover:bg-[#0A0A0A]/90 text-xs font-extrabold cursor-pointer transition-colors"
                >
                  <ShoppingCart className="h-3.5 w-3.5" />
                  View Cart ({cartCount})
                </button>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <div className="relative flex-1 sm:w-64">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#333333]" />
                <input
                  type="text"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="Search products, category, or tags..."
                  className="w-full h-11 rounded-lg border-2 border-[#0A0A0A]/15 bg-[#FFFFFF] pl-10 pr-3.5 text-sm text-[#0A0A0A] placeholder:text-[#333333]/60 focus:border-[#D4AF37] focus:outline-none"
                />
              </div>
              <select
                aria-label="Filter Stall Items by Price"
                value={priceBracket}
                onChange={(e) => setPriceBracket(e.target.value as PriceBracketFilter)}
                className="h-11 rounded-lg border-2 border-[#0A0A0A]/15 bg-[#FFFFFF] px-3 text-xs font-bold text-[#0A0A0A] focus:border-[#D4AF37] focus:outline-none"
              >
                {PRICE_BRACKET_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <select
                aria-label="Sort Stall Items"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'default' | 'lowest' | 'highest')}
                className="h-11 rounded-lg border-2 border-[#0A0A0A]/15 bg-[#FFFFFF] px-3 text-xs font-bold text-[#0A0A0A] focus:border-[#D4AF37] focus:outline-none"
              >
                <option value="default">Sort: Featured</option>
                <option value="lowest">Price: Low to High</option>
                <option value="highest">Price: High to Low</option>
              </select>
            </div>
          </div>

          {items.length === 0 ? (
            <div className="rounded-xl border border-[#0A0A0A]/15 bg-[#FFFFFF] p-6 text-center text-sm text-[#333333] space-y-3">
              <p>No matching products listed in this stall yet.</p>
              {isAdmin && (
                <Link
                  to={`/admin?tab=stalls&stallId=${encodeURIComponent(stall.id)}&manageProducts=1`}
                  className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 text-xs font-extrabold transition-colors"
                >
                  <Package className="h-4 w-4" />
                  Manage Products
                </Link>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-4">
                {(showAllItems ? items : items.slice(0, 12)).map((item) => {
                const rank = cheapestMap.get(item.itemId);
                const priceDisplay = formatProductPriceDisplay(item);
                const isCheapestOverall =
                  priceDisplay.hasValidPrice &&
                  item.inStock !== false &&
                  rank &&
                  rank.cheapestStallId === stall.id;
                const displayCat = resolveCategory(item.category) || item.category;
                const isInStock = item.inStock !== false;
                const cardVarIdx = cardVariantIdx[item.id];
                const cardSelectedVariant =
                  priceDisplay.variants.length === 1
                    ? priceDisplay.variants[0]
                    : typeof cardVarIdx === 'number' &&
                        cardVarIdx >= 0 &&
                        cardVarIdx < priceDisplay.variants.length
                      ? priceDisplay.variants[cardVarIdx]
                      : undefined;
                const cardRequiresPick = priceDisplay.variants.length > 1 && !cardSelectedVariant;
                const cardLockedPrice = cardSelectedVariant
                  ? cardSelectedVariant.price
                  : priceDisplay.minPrice;
                const cardLockedUnit = cardSelectedVariant ? cardSelectedVariant.label : item.unit;
                const cardOrderCode = generateEgoOrderId();
                const cardTimestampMs = Date.now();
                const whatsappMessage = buildLockedWhatsAppMessage({
                  itemName: item.itemName,
                  sizeLabel: cardLockedUnit,
                  stallName: stall.stallName,
                  unitPrice: cardLockedPrice,
                  lockedTotalPrice: cardLockedPrice,
                  qty: 1,
                  orderId: cardOrderCode,
                  timestampMs: cardTimestampMs,
                });

                const galleryPhotos = [
                  item.photo,
                  ...(Array.isArray(item.extraPhotos) ? item.extraPhotos : []),
                ].filter((p) => Boolean(p && p.trim()));
                const selectedPhotoIdx = Math.min(
                  activePhotoIdx[item.id] ?? 0,
                  Math.max(0, galleryPhotos.length - 1)
                );
                const displayProductPhoto =
                  galleryPhotos[selectedPhotoIdx] ||
                  resolveProductImage({
                    itemName: item.itemName,
                    category: displayCat,
                    photo: item.photo,
                    extraPhotos: item.extraPhotos,
                  });
                const isCardBusy = busyItemId === item.id;
                const isAdminEditing = adminEditItemId === item.id;
                const feedback = itemFeedback[item.id];

                return (
                  <div
                    key={item.id}
                    role="button"
                    tabIndex={0}
                    aria-label={`View details for ${item.itemName}`}
                    onClick={() => {
                      if (swipeBlockedClickRef.current[item.id]) {
                        swipeBlockedClickRef.current[item.id] = false;
                        return;
                      }
                      openProductDetail(item);
                    }}
                    onKeyDown={(e) => {
                      if (e.currentTarget === e.target && (e.key === 'Enter' || e.key === ' ')) {
                        e.preventDefault();
                        openProductDetail(item);
                      }
                    }}
                    className="rounded-xl border border-[#0A0A0A]/15 hover:border-[#D4AF37] bg-[#FFFFFF] overflow-hidden flex flex-col justify-between shadow-sm hover:shadow-md transition-all cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37]"
                  >
                    <div>
                      <div
                        className="relative w-full aspect-[3/4] bg-[#0A0A0A] overflow-hidden touch-pan-y select-none"
                        onTouchStart={(e) => {
                          if (galleryPhotos.length <= 1) return;
                          cardTouchStartXRef.current[item.id] = e.touches[0].clientX;
                        }}
                        onTouchEnd={(e) => {
                          if (galleryPhotos.length <= 1) return;
                          const startX = cardTouchStartXRef.current[item.id];
                          delete cardTouchStartXRef.current[item.id];
                          if (typeof startX !== 'number') return;
                          const deltaX = e.changedTouches[0].clientX - startX;
                          if (Math.abs(deltaX) > 36) {
                            swipeBlockedClickRef.current[item.id] = true;
                            window.setTimeout(() => {
                              swipeBlockedClickRef.current[item.id] = false;
                            }, 250);
                            const nextIdx =
                              deltaX < 0
                                ? (selectedPhotoIdx + 1) % galleryPhotos.length
                                : (selectedPhotoIdx - 1 + galleryPhotos.length) %
                                  galleryPhotos.length;
                            setActivePhotoIdx((prev) => ({ ...prev, [item.id]: nextIdx }));
                          }
                        }}
                      >
                        <MarketImage
                          src={displayProductPhoto}
                          fallbackSrc={getDefaultCategoryImage(displayCat)}
                          alt={item.itemName}
                          fallbackLabel={displayCat}
                          fitMode="contain-blur"
                          className="w-full h-full"
                        />
                        {galleryPhotos.length > 1 && (
                          <>
                            <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md bg-[#0A0A0A]/80 text-[#D4AF37] font-mono text-[10px] font-extrabold border border-[#D4AF37]/40">
                              {selectedPhotoIdx + 1} / {galleryPhotos.length}
                            </span>
                            <button
                              type="button"
                              aria-label={`Previous picture for ${item.itemName}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                setActivePhotoIdx((prev) => ({
                                  ...prev,
                                  [item.id]:
                                    (selectedPhotoIdx - 1 + galleryPhotos.length) %
                                    galleryPhotos.length,
                                }));
                              }}
                              className="absolute left-2 top-1/2 -translate-y-1/2 h-8 w-8 rounded-full bg-[#0A0A0A]/75 hover:bg-[#D4AF37] text-[#FFFFFF] hover:text-[#0A0A0A] flex items-center justify-center transition-colors cursor-pointer"
                            >
                              <ChevronLeft className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Next picture for ${item.itemName}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                setActivePhotoIdx((prev) => ({
                                  ...prev,
                                  [item.id]: (selectedPhotoIdx + 1) % galleryPhotos.length,
                                }));
                              }}
                              className="absolute right-2 top-1/2 -translate-y-1/2 h-8 w-8 rounded-full bg-[#0A0A0A]/75 hover:bg-[#D4AF37] text-[#FFFFFF] hover:text-[#0A0A0A] flex items-center justify-center transition-colors cursor-pointer"
                            >
                              <ChevronRight className="h-4 w-4" />
                            </button>
                          </>
                        )}
                        <span
                          className={`absolute top-2.5 right-2.5 px-2.5 py-1 rounded-md text-[10px] font-extrabold ${
                            isInStock
                              ? 'bg-[#D4AF37] text-[#0A0A0A]'
                              : 'bg-[#0A0A0A] text-[#FFFFFF] border border-[#D4AF37]'
                          }`}
                        >
                          {isInStock ? 'IN STOCK' : 'OUT OF STOCK'}
                        </span>
                      </div>

                      {galleryPhotos.length > 1 && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="px-3 pt-2.5 flex items-center justify-center gap-1.5 flex-wrap"
                        >
                          {galleryPhotos.map((_, idx) => (
                            <button
                              key={`${item.id}-dot-${idx}`}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setActivePhotoIdx((prev) => ({ ...prev, [item.id]: idx }));
                              }}
                              aria-label={`View ${item.itemName} picture ${idx + 1}`}
                              className={`h-2 rounded-full cursor-pointer transition-all ${
                                selectedPhotoIdx === idx
                                  ? 'w-5 bg-[#D4AF37]'
                                  : 'w-2 bg-[#0A0A0A]/25 hover:bg-[#0A0A0A]/55'
                              }`}
                            />
                          ))}
                        </div>
                      )}

                      <div className="p-2.5 sm:p-4 space-y-1.5 sm:space-y-2">
                        <div className="flex items-center justify-between gap-1 text-[10px] sm:text-xs text-[#333333]">
                          <span className="font-medium truncate">
                            {displayCat} · {item.unit}
                          </span>
                        </div>

                        <h3 className="text-xs sm:text-base font-extrabold text-[#0A0A0A] group-hover:text-[#D4AF37] transition-colors line-clamp-1">
                          {item.itemName}
                        </h3>

                        {item.description && (
                          <p className="hidden sm:block text-xs text-[#333333] line-clamp-2">
                            {item.description}
                          </p>
                        )}

                        {item.tags && item.tags.length > 0 && (
                          <div className="hidden sm:flex flex-wrap gap-1 pt-0.5">
                            {item.tags.map((tag) => (
                              <span
                                key={tag}
                                className="px-2 py-0.5 rounded bg-[#F5F5F5] text-[10px] font-semibold text-[#333333]"
                              >
                                #{tag}
                              </span>
                            ))}
                          </div>
                        )}

                        <div className="space-y-1 pt-0.5">
                          <div className="flex flex-wrap items-baseline gap-1.5">
                            <span
                              className={`font-mono text-sm sm:text-xl font-extrabold ${
                                priceDisplay.hasValidPrice ? 'text-[#0A0A0A]' : 'text-[#DC2626]'
                              }`}
                            >
                              {cardSelectedVariant
                                ? formatNaira(cardSelectedVariant.price)
                                : priceDisplay.headline}
                            </span>
                            {priceDisplay.tagLabel && !cardSelectedVariant && (
                              <span className="rounded bg-[#0A0A0A] px-1.5 py-0.5 text-[9px] font-bold text-[#D4AF37]">
                                {priceDisplay.tagLabel}
                              </span>
                            )}
                            {showSafePay && cardSelectedVariant && (
                              <span className="rounded bg-[#0A0A0A] px-1.5 py-0.5 text-[9px] font-bold text-[#D4AF37]">
                                {cardSelectedVariant.label} Locked
                              </span>
                            )}
                            {!showSafePay && cardSelectedVariant && (
                              <span className="rounded bg-[#F5F5F5] px-1.5 py-0.5 text-[9px] font-bold text-[#0A0A0A]">
                                {cardSelectedVariant.label}
                              </span>
                            )}
                          </div>
                          {priceDisplay.variants.length > 0 && (
                            <div
                              className="flex flex-wrap gap-1"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {priceDisplay.variants.slice(0, 3).map((v, vIdx) => {
                                const isActiveVar =
                                  cardSelectedVariant?.label === v.label;
                                return (
                                  <button
                                    key={`${item.id}-pv-${v.label}`}
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setCardVariantIdx((prev) => ({ ...prev, [item.id]: vIdx }));
                                    }}
                                    className={`rounded border px-1.5 py-0.5 text-[9px] sm:text-[10px] font-bold cursor-pointer transition-colors ${
                                      isActiveVar
                                        ? 'bg-[#D4AF37] text-[#0A0A0A] border-[#0A0A0A]'
                                        : 'border-[#0A0A0A]/20 bg-[#F5F5F5] text-[#0A0A0A] hover:border-[#D4AF37]'
                                    }`}
                                  >
                                    {v.label}: {formatNaira(v.price)}
                                  </button>
                                );
                              })}
                              {priceDisplay.variants.length > 3 && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openProductDetail(item);
                                  }}
                                  className="text-[9px] sm:text-[10px] font-bold text-[#D4AF37] cursor-pointer"
                                >
                                  +{priceDisplay.variants.length - 3} more
                                </button>
                              )}
                            </div>
                          )}
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-0.5">
                          <p className="text-[10px] sm:text-xs font-mono text-[#666666] truncate">
                            Last updated: {formatLastUpdatedTime(item.updatedAtMs)}
                          </p>
                          <span className="hidden sm:inline text-[11px] font-bold text-[#D4AF37] whitespace-nowrap">
                            Details →
                          </span>
                        </div>
                        <p className="hidden sm:block text-xs text-[#333333] truncate">
                          Days: {item.availableDays.join(', ')}
                        </p>
                        {showSafePay && <BuyerProtectionNotice compact />}
                      </div>
                    </div>

                    <div className="px-2.5 pb-2.5 sm:px-4 sm:pb-4 pt-1 flex flex-col gap-1.5 sm:gap-2">
                      {canManageProducts && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="rounded-xl border border-[#0A0A0A]/15 bg-[#F5F5F5] p-2.5 space-y-2 mb-1 cursor-default"
                        >
                          <div className="flex flex-wrap items-center gap-1.5">
                            <label
                              className={`flex-1 min-w-[115px] inline-flex items-center justify-center gap-1 h-9 px-2.5 rounded-lg bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 text-xs font-extrabold transition-colors ${
                                isCardBusy ? 'opacity-50 pointer-events-none' : 'cursor-pointer'
                              }`}
                            >
                              <Camera className="h-3.5 w-3.5 shrink-0" />
                              <span>{isCardBusy ? 'Saving...' : 'Change Picture'}</span>
                              <input
                                type="file"
                                accept="image/jpeg,image/png,image/heic,image/heif,image/*"
                                disabled={isCardBusy}
                                onChange={(e) => handleCardPhotoChange(item.id, e)}
                                className="sr-only"
                              />
                            </label>

                            {isStallOwner ? (
                              <Link
                                to={`/vendor/edit-product/${item.id}`}
                                className="inline-flex items-center justify-center gap-1 h-9 px-3 rounded-lg bg-[#FFFFFF] border border-[#0A0A0A]/20 text-[#0A0A0A] hover:border-[#D4AF37] text-xs font-bold"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                                Edit
                              </Link>
                            ) : (
                              <button
                                type="button"
                                disabled={isCardBusy}
                                onClick={() => openAdminEdit(item)}
                                className="inline-flex items-center justify-center gap-1 h-9 px-3 rounded-lg bg-[#FFFFFF] border border-[#0A0A0A]/20 text-[#0A0A0A] hover:border-[#D4AF37] text-xs font-bold cursor-pointer"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                                Edit
                              </button>
                            )}

                            <button
                              type="button"
                              disabled={isCardBusy || deleteProductBusy}
                              onClick={() => setDeleteTargetProduct(item)}
                              className="inline-flex items-center justify-center gap-1 h-9 px-3 rounded-lg bg-[#DC2626] hover:bg-[#DC2626]/90 text-[#FFFFFF] text-xs font-extrabold cursor-pointer disabled:opacity-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Delete Product
                            </button>
                          </div>

                          {isAdminEditing && isAdmin && !isStallOwner && (
                            <div className="pt-2 border-t border-[#0A0A0A]/10 space-y-2.5">
                              <div className="grid grid-cols-1 gap-2">
                                <Input
                                  value={editName}
                                  onChange={(e) => setEditName(e.target.value)}
                                  placeholder="Product name"
                                  className="h-8 text-xs bg-[#FFFFFF] text-[#0A0A0A]"
                                />
                                <div className="grid grid-cols-2 gap-2">
                                  <Input
                                    type="number"
                                    min="1"
                                    value={editPrice}
                                    onChange={(e) => setEditPrice(e.target.value)}
                                    placeholder="Exact Price (₦)"
                                    className="h-8 text-xs bg-[#FFFFFF] text-[#0A0A0A]"
                                  />
                                  <Input
                                    value={editUnit}
                                    onChange={(e) => setEditUnit(e.target.value)}
                                    placeholder="Unit"
                                    className="h-8 text-xs bg-[#FFFFFF] text-[#0A0A0A]"
                                  />
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-3 text-xs text-[#0A0A0A]">
                                <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={editInStock}
                                    onChange={(e) => setEditInStock(e.target.checked)}
                                    className="h-3.5 w-3.5 accent-[#D4AF37]"
                                  />
                                  In Stock
                                </label>
                              </div>

                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  disabled={isCardBusy}
                                  onClick={() => handleAdminSaveEdit(item)}
                                  className="inline-flex items-center gap-1 h-8 px-3 rounded-lg bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 text-xs font-extrabold cursor-pointer disabled:opacity-50"
                                >
                                  <Check className="h-3.5 w-3.5" />
                                  Save
                                </button>
                                <button
                                  type="button"
                                  disabled={isCardBusy}
                                  onClick={() =>
                                    handleAdminToggleHideItem(item.id, Boolean(item.hiddenByAdmin))
                                  }
                                  className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-[#0A0A0A] text-[#FFFFFF] text-xs font-bold cursor-pointer"
                                >
                                  {item.hiddenByAdmin ? (
                                    <>
                                      <Eye className="h-3.5 w-3.5 text-[#D4AF37]" />
                                      Unhide
                                    </>
                                  ) : (
                                    <>
                                      <EyeOff className="h-3.5 w-3.5 text-[#D4AF37]" />
                                      Hide Product
                                    </>
                                  )}
                                </button>
                                <Link
                                  to={`/ego-ole-owner-2026?stallId=${stall.id}`}
                                  className="inline-flex items-center h-8 px-2.5 rounded-lg bg-[#FFFFFF] border border-[#0A0A0A]/20 text-[#0A0A0A] text-xs font-bold"
                                >
                                  Manage in Admin →
                                </Link>
                              </div>
                            </div>
                          )}

                          {feedback && (
                            <p
                              className={`text-xs font-bold flex items-center gap-1 ${
                                feedback.type === 'ok' ? 'text-[#0A0A0A]' : 'text-[#DC2626]'
                              }`}
                            >
                              {feedback.type === 'ok' && (
                                <Check className="h-3.5 w-3.5 text-[#D4AF37] shrink-0" />
                              )}
                              {feedback.text}
                            </p>
                          )}
                        </div>
                      )}

                      {priceDisplay.hasValidPrice &&
                        ((isInStock && (showSafePay || showDirectPay)) || showWhatsApp) && (
                          <p className="text-[11px] font-extrabold text-[#0A0A0A] pt-0.5">
                            Tap how you want to pay:
                          </p>
                        )}

                      {showSafePay && isInStock && priceDisplay.hasValidPrice && (
                        cardRequiresPick ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openProductDetail(item);
                            }}
                            className="w-full inline-flex flex-col items-center justify-center py-2 px-2.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-[#FFFFFF] shadow-sm transition-colors cursor-pointer"
                          >
                            <span className="text-[10px] sm:text-xs font-extrabold leading-tight text-center">
                              🛡️ TAP TO PAY WITH EGO OLE SAFEPAY
                            </span>
                            <span className="text-[9px] text-[#FFFFFF]/95 leading-tight mt-0.5 text-center">
                              Recommended for extra protection. We hold your money safely until you confirm delivery.
                            </span>
                          </button>
                        ) : isOnline ? (
                          <Link
                            to={`/checkout?stallId=${stall.id}&itemId=${item.id}&method=safe_pay${
                              cardSelectedVariant
                                ? `&variant=${encodeURIComponent(cardSelectedVariant.label)}`
                                : ''
                            }`}
                            onClick={(e) => e.stopPropagation()}
                            className="w-full inline-flex flex-col items-center justify-center py-2 px-2.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-[#FFFFFF] shadow-sm transition-colors"
                          >
                            <span className="text-[10px] sm:text-xs font-extrabold leading-tight text-center">
                              🛡️ TAP TO PAY WITH EGO OLE SAFEPAY
                            </span>
                            <span className="text-[9px] text-[#FFFFFF]/95 leading-tight mt-0.5 text-center">
                              Recommended for extra protection. We hold your money safely until you confirm delivery.
                            </span>
                          </Link>
                        ) : (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setOfflineActionNotice(true);
                              window.setTimeout(() => setOfflineActionNotice(false), 3000);
                            }}
                            className="w-full inline-flex items-center justify-center gap-1 h-8 sm:h-9 px-2 sm:px-3 rounded-lg bg-[#333333] text-[#FFFFFF]/85 text-[10px] sm:text-xs font-extrabold whitespace-nowrap cursor-pointer"
                          >
                            <WifiOff className="h-3 w-3 text-[#D4AF37]" />
                            <span>Order (Online Only)</span>
                          </button>
                        )
                      )}

                      {showDirectPay && isInStock && priceDisplay.hasValidPrice && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (!isOnline) {
                              setOfflineActionNotice(true);
                              window.setTimeout(() => setOfflineActionNotice(false), 3000);
                              return;
                            }
                            setDirectPayTarget({
                              item,
                              qty: 1,
                              variant: cardSelectedVariant || null,
                            });
                          }}
                          className="w-full inline-flex flex-col items-center justify-center py-2 px-2.5 rounded-lg bg-[#D4AF37] hover:bg-[#D4AF37]/90 text-[#0A0A0A] shadow-sm transition-colors cursor-pointer"
                        >
                          <span className="text-[10px] sm:text-xs font-extrabold leading-tight text-center">
                            🏦 TAP TO PAY VENDOR DIRECTLY
                          </span>
                          <span className="text-[9px] text-[#0A0A0A]/85 leading-tight mt-0.5 text-center">
                            Pay our verified vendor directly and arrange delivery with them.
                          </span>
                        </button>
                      )}

                      {showWhatsApp && priceDisplay.hasValidPrice && (
                        cardRequiresPick ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openProductDetail(item);
                            }}
                            className="w-full inline-flex items-center justify-center gap-1 py-1 text-[11px] font-bold text-[#15803D] underline underline-offset-2 hover:text-[#16A34A] transition-colors cursor-pointer"
                          >
                            <MessageCircle className="h-3 w-3 shrink-0" />
                            <span>Chat vendor on WhatsApp</span>
                          </button>
                        ) : (
                          <a
                            href={formatWhatsAppUrl(
                              stall.phone,
                              `Hello ${stall.vendorName || stall.stallName}, I want to order ${item.itemName} for ${formatNaira(
                                cardLockedPrice
                              )} from EGO OLE? (Order ID: ${cardOrderCode})`
                            )}
                            target="_blank"
                            rel="noreferrer"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (!isOnline) {
                                e.preventDefault();
                                setOfflineActionNotice(true);
                                window.setTimeout(() => setOfflineActionNotice(false), 3000);
                                return;
                              }
                              createAndSavePriceSnapshot({
                                orderId: cardOrderCode,
                                stallId: stall.id,
                                stallName: stall.stallName,
                                itemId: item.id,
                                itemName: item.itemName,
                                sizeLabel: cardLockedUnit,
                                lockedUnitPrice: cardLockedPrice,
                                qty: 1,
                                timestampMs: cardTimestampMs,
                              });
                              void recordWhatsAppInquiryOrder({
                                orderCode: cardOrderCode,
                                stallId: stall.id,
                                stallName: stall.stallName,
                                vendorName: stall.vendorName,
                                vendorPhone: stall.phone,
                                vendorOwnerId: stall.ownerId || stall.vendorId,
                                vendorState: stall.state,
                                vendorTown: getEffectiveVendorTown(stall),
                                stallItemId: item.id,
                                itemId: item.itemId || item.id,
                                itemName: item.itemName,
                                sizeLabel: cardLockedUnit,
                                unitPrice: cardLockedPrice,
                                quantity: 1,
                                timestampMs: cardTimestampMs,
                              });
                              recordAnalyticsEvent({
                                type: 'whatsapp_click',
                                title: item.itemName,
                                marketName: stall.marketName,
                                marketDay: stall.marketDay,
                                price: cardLockedPrice,
                                ownerName: stall.vendorName || stall.stallName,
                              });
                            }}
                            className="w-full inline-flex items-center justify-center gap-1 py-1 text-[11px] font-bold text-[#15803D] underline underline-offset-2 hover:text-[#16A34A] transition-colors"
                          >
                            <MessageCircle className="h-3 w-3 shrink-0" />
                            <span>
                              {isOnline ? 'Chat vendor on WhatsApp' : 'Chat (Online Only)'}
                            </span>
                          </a>
                        )
                      )}
                    </div>
                  </div>
                );
              })}
              </div>

              {items.length > 12 && (
                <div className="flex justify-center pt-1">
                  <button
                    type="button"
                    onClick={() => setShowAllItems((prev) => !prev)}
                    className="h-9 px-5 rounded-lg bg-[#0A0A0A] text-[#D4AF37] border border-[#D4AF37] text-xs font-extrabold cursor-pointer hover:bg-[#D4AF37] hover:text-[#0A0A0A] transition-colors"
                  >
                    {showAllItems ? 'Show Fewer Items' : `See All (${items.length} items)`}
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      </main>

      {/* Product Detail Dialog with Add to Cart */}
      <Dialog
        open={Boolean(selectedProduct)}
        onOpenChange={(open) => {
          if (!open) closeProductDetail();
        }}
      >
        <DialogContent className="p-0 overflow-hidden bg-[#FFFFFF] border-2 border-[#0A0A0A] max-w-2xl">
          {selectedProduct && (() => {
            const detailCategory =
              resolveCategory(selectedProduct.category) || selectedProduct.category;
            const detailPhotos = [
              selectedProduct.photo,
              ...(Array.isArray(selectedProduct.extraPhotos) ? selectedProduct.extraPhotos : []),
            ].filter((p) => Boolean(p && p.trim()));
            const activeIdx = Math.min(detailPhotoIdx, Math.max(0, detailPhotos.length - 1));
            const mainPhoto =
              detailPhotos[activeIdx] ||
              getPriceItemImage(selectedProduct.itemName, detailCategory, selectedProduct.photo);
            const isDetailInStock = selectedProduct.inStock !== false;
            const detailPriceDisplay = formatProductPriceDisplay(selectedProduct);
            const detailVariants = detailPriceDisplay.variants;
            const activeVariant =
              detailVariants.length === 1
                ? detailVariants[0]
                : typeof selectedVariantIdx === 'number' &&
                    selectedVariantIdx >= 0 &&
                    selectedVariantIdx < detailVariants.length
                  ? detailVariants[selectedVariantIdx]
                  : undefined;
            const detailRequiresVariantPick = detailVariants.length > 1 && !activeVariant;
            const detailIsPriceLocked = detailPriceDisplay.hasValidPrice && !detailRequiresVariantPick;
            const activeUnitPrice = activeVariant
              ? activeVariant.price
              : detailVariants.length === 0
                ? detailPriceDisplay.minPrice
                : 0;
            const detailLockedUnit = activeVariant ? activeVariant.label : selectedProduct.unit;
            const detailTotalPrice = activeUnitPrice * detailQty;
            const detailRank = cheapestMap.get(selectedProduct.itemId);
            const isDetailCheapest =
              detailPriceDisplay.hasValidPrice &&
              isDetailInStock &&
              detailRank &&
              detailRank.cheapestStallId === stall.id;
            const detailOrderCode = generateEgoOrderId();
            const detailTimestampMs = Date.now();
            const detailWaMessage = buildLockedWhatsAppMessage({
              itemName: selectedProduct.itemName,
              sizeLabel: detailLockedUnit,
              stallName: stall.stallName,
              unitPrice: activeUnitPrice,
              lockedTotalPrice: detailTotalPrice > 0 ? detailTotalPrice : activeUnitPrice,
              qty: detailQty,
              orderId: detailOrderCode,
              timestampMs: detailTimestampMs,
            });

            return (
              <>
                <div className="bg-[#0A0A0A] text-[#FFFFFF] px-6 py-4 border-b-2 border-[#D4AF37]">
                  <DialogHeader>
                    <DialogTitle className="text-lg sm:text-xl font-extrabold text-[#FFFFFF] pr-8">
                      {selectedProduct.itemName}
                    </DialogTitle>
                    <DialogDescription className="text-xs text-[#D4AF37] font-semibold">
                      {stall.stallName} · {detailCategory} · {selectedProduct.unit}
                    </DialogDescription>
                  </DialogHeader>
                </div>

                <div className="p-5 sm:p-6 space-y-5 bg-[#FFFFFF] text-[#0A0A0A] max-h-[78vh] overflow-y-auto">
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-start">
                    <div className="sm:col-span-6 space-y-2.5">
                      <div
                        className="relative w-full aspect-[3/4] rounded-xl overflow-hidden bg-[#FFFFFF] border border-[#0A0A0A]/15 touch-pan-y select-none"
                        onTouchStart={(e) => {
                          if (detailPhotos.length <= 1) return;
                          detailTouchStartXRef.current = e.touches[0].clientX;
                        }}
                        onTouchEnd={(e) => {
                          if (detailPhotos.length <= 1) return;
                          const startX = detailTouchStartXRef.current;
                          detailTouchStartXRef.current = null;
                          if (typeof startX !== 'number') return;
                          const deltaX = e.changedTouches[0].clientX - startX;
                          if (Math.abs(deltaX) > 36) {
                            setDetailPhotoIdx(
                              deltaX < 0
                                ? (activeIdx + 1) % detailPhotos.length
                                : (activeIdx - 1 + detailPhotos.length) % detailPhotos.length
                            );
                          }
                        }}
                      >
                        <MarketImage
                          src={mainPhoto}
                          fallbackSrc={getDefaultCategoryImage(detailCategory)}
                          alt={selectedProduct.itemName}
                          fallbackLabel={detailCategory}
                          fitMode="contain-blur"
                          className="w-full h-full"
                        />
                        {detailPhotos.length > 1 && (
                          <>
                            <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md bg-[#0A0A0A]/80 text-[#D4AF37] font-mono text-[10px] font-extrabold border border-[#D4AF37]/40">
                              {activeIdx + 1} / {detailPhotos.length}
                            </span>
                            <button
                              type="button"
                              aria-label="Previous product picture"
                              onClick={() =>
                                setDetailPhotoIdx(
                                  (activeIdx - 1 + detailPhotos.length) % detailPhotos.length
                                )
                              }
                              className="absolute left-2 top-1/2 -translate-y-1/2 h-8 w-8 rounded-full bg-[#0A0A0A]/75 hover:bg-[#D4AF37] text-[#FFFFFF] hover:text-[#0A0A0A] flex items-center justify-center transition-colors cursor-pointer"
                            >
                              <ChevronLeft className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              aria-label="Next product picture"
                              onClick={() =>
                                setDetailPhotoIdx((activeIdx + 1) % detailPhotos.length)
                              }
                              className="absolute right-2 top-1/2 -translate-y-1/2 h-8 w-8 rounded-full bg-[#0A0A0A]/75 hover:bg-[#D4AF37] text-[#FFFFFF] hover:text-[#0A0A0A] flex items-center justify-center transition-colors cursor-pointer"
                            >
                              <ChevronRight className="h-4 w-4" />
                            </button>
                          </>
                        )}
                        <span
                          className={`absolute top-2.5 right-2.5 px-2.5 py-1 rounded-md text-[10px] font-extrabold ${
                            isDetailInStock
                              ? 'bg-[#D4AF37] text-[#0A0A0A]'
                              : 'bg-[#0A0A0A] text-[#FFFFFF] border border-[#D4AF37]'
                          }`}
                        >
                          {isDetailInStock ? 'IN STOCK' : 'OUT OF STOCK'}
                        </span>
                      </div>

                      {detailPhotos.length > 1 && (
                        <>
                          <div className="flex items-center justify-center gap-1.5 pt-0.5">
                            {detailPhotos.map((_, idx) => (
                              <button
                                key={`${selectedProduct.id}-detail-dot-${idx}`}
                                type="button"
                                onClick={() => setDetailPhotoIdx(idx)}
                                aria-label={`Select picture ${idx + 1}`}
                                className={`h-2 rounded-full cursor-pointer transition-all ${
                                  activeIdx === idx
                                    ? 'w-5 bg-[#D4AF37]'
                                    : 'w-2 bg-[#0A0A0A]/25 hover:bg-[#0A0A0A]/55'
                                }`}
                              />
                            ))}
                          </div>
                          <div className="flex items-center gap-2 overflow-x-auto pb-1">
                            {detailPhotos.map((srcUrl, idx) => (
                              <button
                                key={`${selectedProduct.id}-detail-thumb-${idx}`}
                                type="button"
                                onClick={() => setDetailPhotoIdx(idx)}
                                aria-label={`View picture ${idx + 1}`}
                                className={`h-14 w-14 rounded-lg overflow-hidden border-2 shrink-0 cursor-pointer transition-all ${
                                  activeIdx === idx
                                    ? 'border-[#D4AF37] ring-1 ring-[#D4AF37]'
                                    : 'border-[#0A0A0A]/15 opacity-75 hover:opacity-100'
                                }`}
                              >
                                <MarketImage
                                  src={srcUrl}
                                  fallbackSrc={getDefaultCategoryImage(detailCategory)}
                                  alt={`${selectedProduct.itemName} ${idx + 1}`}
                                  fitMode="contain-blur"
                                  className="w-full h-full"
                                />
                              </button>
                            ))}
                          </div>
                        </>
                      )}
                    </div>

                    <div className="sm:col-span-6 space-y-3.5">
                      <div className="space-y-1.5">
                        <div className="flex items-baseline gap-2.5 flex-wrap">
                          <span className="font-mono text-2xl sm:text-3xl font-extrabold text-[#0A0A0A]">
                            {activeVariant
                              ? formatNaira(activeVariant.price)
                              : detailRequiresVariantPick
                                ? detailPriceDisplay.headline
                                : detailPriceDisplay.headline}
                          </span>
                          <span className="text-xs font-semibold text-[#333333]">
                            / {activeVariant ? activeVariant.label : selectedProduct.unit}
                          </span>
                          {showSafePay && detailIsPriceLocked ? (
                            <span className="inline-flex items-center gap-1 rounded bg-[#0A0A0A] px-2 py-0.5 text-[10px] font-bold text-[#D4AF37]">
                              <Lock className="h-3 w-3" />
                              Price Locked
                            </span>
                          ) : showSafePay && detailPriceDisplay.tagLabel ? (
                            <span className="rounded bg-[#DC2626] px-2 py-0.5 text-[10px] font-bold text-[#FFFFFF]">
                              {detailPriceDisplay.tagLabel}
                            </span>
                          ) : null}
                          {detailPriceDisplay.mode === 'single' &&
                            detailPriceDisplay.hasValidPrice &&
                            selectedProduct.previousPrice > detailPriceDisplay.minPrice && (
                              <span className="font-mono text-sm line-through text-[#333333]/60">
                                {formatNaira(selectedProduct.previousPrice)}
                              </span>
                            )}
                        </div>
                      </div>

                      {detailVariants.length > 0 && (
                        <div className="space-y-1.5">
                          <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#0A0A0A]">
                            {showSafePay
                              ? 'Select Size / Variant (Required to Lock Price)'
                              : 'Select Size / Variant'}
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {detailVariants.map((variant, vIdx) => {
                              const active = selectedVariantIdx === vIdx;
                              return (
                                <button
                                  key={`${selectedProduct.id}-detail-var-${vIdx}`}
                                  type="button"
                                  onClick={() => {
                                    setSelectedVariantIdx(vIdx);
                                    setCardVariantIdx((prev) => ({
                                      ...prev,
                                      [selectedProduct.id]: vIdx,
                                    }));
                                  }}
                                  className={`px-3 py-1.5 rounded-lg text-xs font-extrabold border-2 cursor-pointer transition-colors ${
                                    active
                                      ? 'bg-[#D4AF37] text-[#0A0A0A] border-[#0A0A0A]'
                                      : 'bg-[#F5F5F5] text-[#0A0A0A] border-transparent hover:border-[#D4AF37]'
                                  }`}
                                >
                                  {variant.label} · {formatNaira(variant.price)}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {selectedProduct.description && (
                        <p className="text-sm text-[#333333] leading-relaxed">
                          {selectedProduct.description}
                        </p>
                      )}

                      {selectedProduct.tags && selectedProduct.tags.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {selectedProduct.tags.map((tag) => (
                            <span
                              key={tag}
                              className="px-2 py-0.5 rounded bg-[#F5F5F5] text-xs font-semibold text-[#333333]"
                            >
                              #{tag}
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="rounded-lg bg-[#F5F5F5] p-3 text-xs text-[#333333] space-y-1.5">
                        <p>
                          <strong className="text-[#0A0A0A]">Market Days:</strong>{' '}
                          {selectedProduct.availableDays.join(', ')}
                        </p>
                        <p>
                          <strong className="text-[#0A0A0A]">Vendor Location:</strong>{' '}
                          {stallIsOnline
                            ? `Online Stall - Delivery / Events · ${displayLocationText}`
                            : `${getEffectiveVendorTown(stall)} · ${stall.marketName}, ${stall.state} State`}
                        </p>
                        <p>
                          <strong className="text-[#0A0A0A]">Pickup &amp; Delivery:</strong>{' '}
                          {getAvailableDeliveryOptions(stall).map((opt) => opt.label).join(' · ')}
                        </p>
                      </div>

                      {showSafePay && (
                        <>
                          <BuyerProtectionNotice compact />
                          <EscrowProgressStepper previewMode compact />
                        </>
                      )}

                      {showCartAndQty && isDetailInStock && (
                        <div className="flex items-center justify-between gap-3 pt-1">
                          <span className="text-xs font-extrabold uppercase tracking-wider text-[#0A0A0A]">
                            Quantity
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              aria-label="Decrease quantity"
                              onClick={() => setDetailQty((q) => Math.max(1, q - 1))}
                              className="h-9 w-9 rounded-lg bg-[#F5F5F5] hover:bg-[#D4AF37] text-[#0A0A0A] flex items-center justify-center cursor-pointer transition-colors"
                            >
                              <Minus className="h-4 w-4" />
                            </button>
                            <span className="w-8 text-center font-mono text-base font-extrabold text-[#0A0A0A]">
                              {detailQty}
                            </span>
                            <button
                              type="button"
                              aria-label="Increase quantity"
                              onClick={() => setDetailQty((q) => Math.min(999, q + 1))}
                              className="h-9 w-9 rounded-lg bg-[#F5F5F5] hover:bg-[#D4AF37] text-[#0A0A0A] flex items-center justify-center cursor-pointer transition-colors"
                            >
                              <Plus className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {showCartAndQty && addedToCartMsg && (
                    <div className="rounded-xl border-2 border-[#D4AF37] bg-[#D4AF37]/15 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <span className="inline-flex items-center gap-2 text-xs sm:text-sm font-extrabold text-[#0A0A0A]">
                        <Check className="h-4 w-4 text-[#D4AF37] shrink-0" />
                        {addedToCartMsg}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          closeProductDetail();
                          setCartDrawerOpen(true);
                        }}
                        className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#0A0A0A] text-[#D4AF37] text-xs font-extrabold cursor-pointer shrink-0"
                      >
                        <ShoppingCart className="h-3.5 w-3.5" />
                        View Cart ({cartCount})
                      </button>
                    </div>
                  )}

                  <div className="flex flex-col sm:flex-row gap-2.5 pt-2 border-t border-[#0A0A0A]/10">
                    {showCartAndQty && (
                      <button
                        type="button"
                        disabled={!isDetailInStock || !detailIsPriceLocked}
                        onClick={() => {
                          addToCart(stall, selectedProduct, detailQty, activeVariant);
                          setAddedToCartMsg(
                            `Added ${detailQty} × ${selectedProduct.itemName}${
                              activeVariant ? ` (${activeVariant.label})` : ''
                            } to your cart.`
                          );
                        }}
                        className="flex-1 inline-flex items-center justify-center gap-2 h-12 px-5 rounded-lg bg-[#D4AF37] hover:bg-[#D4AF37]/90 text-[#0A0A0A] text-sm font-extrabold cursor-pointer disabled:opacity-50 transition-colors"
                      >
                        <ShoppingCart className="h-4 w-4" />
                        {!isDetailInStock
                          ? 'Out of Stock'
                          : detailRequiresVariantPick
                            ? 'Pick Size First'
                            : activeUnitPrice > 0
                              ? `Add to Cart · ${formatNaira(activeUnitPrice * detailQty)}`
                              : 'Add to Cart'}
                      </button>
                    )}

                    {detailIsPriceLocked &&
                      ((isDetailInStock && (showSafePay || showDirectPay)) || showWhatsApp) && (
                        <div className="w-full space-y-2.5 pt-1">
                          <p className="text-xs sm:text-sm font-extrabold text-[#0A0A0A]">
                            Tap how you want to pay:
                          </p>

                          {showSafePay && isDetailInStock && (
                            isOnline ? (
                              <Link
                                to={`/checkout?stallId=${stall.id}&itemId=${selectedProduct.id}&qty=${detailQty}&method=safe_pay${
                                  activeVariant
                                    ? `&variant=${encodeURIComponent(activeVariant.label)}`
                                    : ''
                                }`}
                                className="w-full inline-flex flex-col items-center justify-center py-3 px-4 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-[#FFFFFF] shadow-sm transition-colors text-center"
                              >
                                <span className="text-xs sm:text-sm font-extrabold leading-tight">
                                  🛡️ TAP TO PAY WITH EGO OLE SAFEPAY
                                </span>
                                <span className="text-[11px] text-[#FFFFFF]/95 leading-snug mt-1">
                                  Recommended for extra protection. We hold your money safely until you confirm delivery.
                                </span>
                              </Link>
                            ) : (
                              <button
                                type="button"
                                disabled
                                className="w-full inline-flex items-center justify-center gap-1.5 h-12 px-5 rounded-xl bg-[#333333] text-[#FFFFFF]/80 text-sm font-extrabold whitespace-nowrap opacity-75 cursor-not-allowed"
                              >
                                <WifiOff className="h-4 w-4 text-[#D4AF37]" />
                                Order Needs Internet
                              </button>
                            )
                          )}

                          {showDirectPay && isDetailInStock && (
                            <button
                              type="button"
                              onClick={() => {
                                if (!isOnline) return;
                                setDirectPayTarget({
                                  item: selectedProduct,
                                  qty: detailQty,
                                  variant: activeVariant || null,
                                });
                              }}
                              className="w-full inline-flex flex-col items-center justify-center py-3 px-4 rounded-xl bg-[#D4AF37] hover:bg-[#D4AF37]/90 text-[#0A0A0A] shadow-sm cursor-pointer transition-colors text-center"
                            >
                              <span className="text-xs sm:text-sm font-extrabold leading-tight">
                                🏦 TAP TO PAY VENDOR DIRECTLY
                              </span>
                              <span className="text-[11px] text-[#0A0A0A]/85 leading-snug mt-1">
                                Pay our verified vendor directly and arrange delivery with them.
                              </span>
                            </button>
                          )}

                          {showWhatsApp && (
                            isOnline ? (
                              <div className="pt-0.5 text-center">
                                <a
                                  href={formatWhatsAppUrl(
                                    stall.phone,
                                    `Hello ${stall.vendorName || stall.stallName}, I want to order ${selectedProduct.itemName} for ${formatNaira(
                                      detailTotalPrice
                                    )} from EGO OLE? (Order ID: ${detailOrderCode})`
                                  )}
                                  target="_blank"
                                  rel="noreferrer"
                                  onClick={() => {
                                    createAndSavePriceSnapshot({
                                      orderId: detailOrderCode,
                                      stallId: stall.id,
                                      stallName: stall.stallName,
                                      itemId: selectedProduct.id,
                                      itemName: selectedProduct.itemName,
                                      sizeLabel: detailLockedUnit,
                                      lockedUnitPrice: activeUnitPrice,
                                      qty: detailQty,
                                      timestampMs: detailTimestampMs,
                                    });
                                    void recordWhatsAppInquiryOrder({
                                      orderCode: detailOrderCode,
                                      stallId: stall.id,
                                      stallName: stall.stallName,
                                      vendorName: stall.vendorName,
                                      vendorPhone: stall.phone,
                                      vendorOwnerId: stall.ownerId || stall.vendorId,
                                      vendorState: stall.state,
                                      vendorTown: getEffectiveVendorTown(stall),
                                      stallItemId: selectedProduct.id,
                                      itemId: selectedProduct.itemId || selectedProduct.id,
                                      itemName: selectedProduct.itemName,
                                      sizeLabel: detailLockedUnit,
                                      unitPrice: activeUnitPrice,
                                      quantity: detailQty,
                                      timestampMs: detailTimestampMs,
                                    });
                                    recordAnalyticsEvent({
                                      type: 'whatsapp_click',
                                      title: selectedProduct.itemName,
                                      marketName: stall.marketName,
                                      marketDay: stall.marketDay,
                                      price: detailTotalPrice,
                                      ownerName: stall.vendorName || stall.stallName,
                                    });
                                  }}
                                  className="inline-flex items-center justify-center gap-1.5 text-xs font-bold text-[#15803D] underline underline-offset-2 hover:text-[#16A34A] transition-colors"
                                >
                                  <MessageCircle className="h-3.5 w-3.5" />
                                  Chat vendor on WhatsApp
                                </a>
                              </div>
                            ) : (
                              <p className="text-center text-xs font-semibold text-[#666666] inline-flex w-full items-center justify-center gap-1">
                                <WifiOff className="h-3.5 w-3.5 text-[#D4AF37]" />
                                Chat Needs Internet
                              </p>
                            )
                          )}
                        </div>
                      )}

                    {showWhatsApp && !showSafePay && !detailIsPriceLocked && (
                      <button
                        type="button"
                        disabled
                        className="flex-1 inline-flex items-center justify-center gap-2 h-12 px-5 rounded-lg bg-[#F5F5F5] text-[#0A0A0A]/60 text-sm font-extrabold cursor-not-allowed"
                      >
                        Pick Size Above First
                      </button>
                    )}
                  </div>
                </div>
              </>
            );
          })()}
        </DialogContent>
      </Dialog>

      {/* Delete Product Warning Popup */}
      <Dialog
        open={Boolean(deleteTargetProduct)}
        onOpenChange={(open) => {
          if (!open && !deleteProductBusy) setDeleteTargetProduct(null);
        }}
      >
        <DialogContent className="p-0 overflow-hidden bg-[#FFFFFF] border-2 border-[#DC2626]">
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

          <div className="p-6 space-y-5 bg-[#FFFFFF] text-[#0A0A0A]">
            <p className="text-sm sm:text-base font-bold text-[#0A0A0A] leading-relaxed">
              {deleteTargetProduct
                ? `Delete ${deleteTargetProduct.itemName}? This will remove it from the stall.`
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

      {directPayTarget && (
        <DirectPayModal
          open={Boolean(directPayTarget)}
          onOpenChange={(open) => {
            if (!open) setDirectPayTarget(null);
          }}
          stall={stall}
          item={directPayTarget.item}
          initialQty={directPayTarget.qty}
          selectedVariant={directPayTarget.variant}
        />
      )}
    </div>
  );
};
