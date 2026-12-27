import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  FileCheck2,
  ImagePlus,
  Loader2,
  Lock,
  MessageCircle,
  Minus,
  Plus,
  ShieldCheck,
  Upload,
  WifiOff,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useMarket } from '../context/MarketContext';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import {
  FRIENDLY_PAYMENT_CONFIRM_MSG,
  fetchPaystackConfig,
  initializePaystackTransaction,
  loadPaystackScript,
  normalizePaystackEmail,
  verifyPaystackTransaction,
} from '../lib/paystack';
import {
  EGO_OLE_SUPPORT_PHONE_DISPLAY,
  buildWhatsAppReceiptSupportUrl,
  getUnifiedOrderPaymentState,
} from '../lib/receipt';
import {
  isValidNigerianPhone,
  normalizePhone,
  PHONE_VALIDATION_ERROR,
} from '../lib/phoneAuth';
import {
  DELIVERY_RESPONSIBILITY_NOTE,
  getAvailableDeliveryOptions,
  getEffectiveVendorTown,
  resolveStallDeliveryConfig,
  SOUTH_EAST_STATES,
} from '../lib/deliveryUtils';
import {
  buildAfterSafePayVendorMessage,
  buildBuyerConfirmedDeliveryMessage,
  buildBuyerDisputeMessage,
  buildLockedWhatsAppMessage,
  buildVendorMarkedDeliveredMessage,
  createAndSavePriceSnapshot,
  formatSnapshotTimestamp,
  generateEgoOrderId,
} from '../lib/orderSnapshot';
import { formatProductPriceDisplay } from '../lib/pricingUtils';
import {
  buildCopyAllPaymentText,
  getBankAppLaunchInfo,
  launchBankAppDeepLink,
  maskAccountNumber,
  resolveVendorDirectPayBank,
  VENDOR_MISSING_BANK_MSG,
} from '../lib/bankUtils';
import { VENDOR_SAFETY_WARNING_TEXT } from '../lib/security';
import { getDefaultCategoryImage, resolveProductImage } from '../lib/trendingMedia';
import { formatNaira, formatWhatsAppUrl, getStoreDisplayInfo } from '../lib/utils';
import {
  Order,
  OrderBankPaymentMethod,
  OrderDeliveryType,
  OrderPaymentType,
  SEState,
  Stall,
  StallItem,
} from '../types/market';
import { getShortPaymentMethodLabel } from '../lib/trustAndWallet';
import { BuyerProtectionNotice, EscrowProgressStepper } from './TrustSignals';
import { OrderReceiptModal } from './OrderReceiptModal';
import { MarketImage } from './MarketImage';
import { Button } from './ui/button';
import { Card } from './ui/card';

export type TransactionType = OrderPaymentType;

interface CheckoutPanelProps {
  item: StallItem;
  stall: Stall;
  initialQuantity?: number;
  initialVariantLabel?: string;
}

const EGO_OLE_SUPPORT_WA = '2349116586105';

export const CheckoutPanel: React.FC<CheckoutPanelProps> = ({
  item,
  stall,
  initialQuantity = 1,
  initialVariantLabel,
}) => {
  const {
    createOrder,
    markOrderPaidAfterVerification,
    recordWhatsAppInquiryOrder,
    orders,
    vendors,
    currentVendor,
    user,
    paymentSettings,
    refreshPaymentSettings,
    buyerConfirmDelivery,
    buyerReportOrderIssue,
    attachOrderVerificationCode,
  } = useMarket();
  const isOnline = useOnlineStatus();

  useEffect(() => {
    void refreshPaymentSettings();
  }, [item.id, stall.id, refreshPaymentSettings]);

  const paymentMode = paymentSettings.paymentMode || 'safe_pay_whatsapp';
  const allowDirectPay =
    paymentSettings.allowDirectPay !== false && paymentSettings.showDirectPay !== false;
  const paymentMessagesEnabled = paymentSettings.paymentMessagesEnabled !== false;

  const isWhatsAppOnly = paymentMode === 'whatsapp_only';
  const isSafePayOnly = paymentMode === 'safe_pay_only';
  const showSafePayOption = paymentSettings.showSafePay !== false && !isWhatsAppOnly;
  const showWhatsAppOption =
    paymentSettings.showWhatsAppOrder !== false &&
    (isWhatsAppOnly || (paymentMessagesEnabled && !isSafePayOnly));
  const showDirectPayCard = paymentMessagesEnabled && !isSafePayOnly && allowDirectPay;
  const showPayOnDeliveryCard = !isSafePayOnly && allowDirectPay;

  const [quantity, setQuantity] = useState(() => Math.max(1, Math.round(initialQuantity || 1)));
  const [selectedType, setSelectedType] = useState<TransactionType | null>(() => {
    if (paymentMode === 'safe_pay_only') return 'safe_pay';
    if (paymentMode === 'whatsapp_only') return 'direct';
    return 'safe_pay';
  });
  const [selectedPaymentMethod, setSelectedPaymentMethod] =
    useState<OrderBankPaymentMethod>('bank_transfer');
  const deliveryConfig = useMemo(() => resolveStallDeliveryConfig(stall), [stall]);
  const deliveryOptions = useMemo(() => getAvailableDeliveryOptions(stall), [stall]);
  const vendorTown = useMemo(() => getEffectiveVendorTown(stall), [stall]);

  const [selectedDeliveryType, setSelectedDeliveryType] = useState<OrderDeliveryType>(
    () => deliveryOptions[0]?.type || 'pickup'
  );
  const [buyerName, setBuyerName] = useState('');
  const [buyerPhone, setBuyerPhone] = useState('');
  const [buyerState, setBuyerState] = useState<SEState>(() => deliveryConfig.vendorState);
  const [buyerTown, setBuyerTown] = useState('');
  const [buyerAddress, setBuyerAddress] = useState('');
  const [deliveryNote, setDeliveryNote] = useState('');
  const [savingOrder, setSavingOrder] = useState(false);
  const [orderError, setOrderError] = useState('');
  const [savedOrder, setSavedOrder] = useState<Order | null>(null);
  const [orderSubmitted, setOrderSubmitted] = useState(false);
  const isSubmittingOrderRef = useRef(false);
  const [snapshotCode, setSnapshotCode] = useState<string>(() => generateEgoOrderId());
  const [snapshotTimeMs, setSnapshotTimeMs] = useState<number>(() => Date.now());
  const [deliveryActionBusy, setDeliveryActionBusy] = useState(false);
  const [disputeOpen, setDisputeOpen] = useState(false);
  const [disputeReasonText, setDisputeReasonText] = useState('');
  const [copiedMsg4b, setCopiedMsg4b] = useState(false);
  const [receiptDataUrl, setReceiptDataUrl] = useState('');
  const [copiedPayId, setCopiedPayId] = useState(false);
  const [copiedPayAcct, setCopiedPayAcct] = useState(false);
  const [copiedPayAll, setCopiedPayAll] = useState(false);
  const [bankAppNotice, setBankAppNotice] = useState<string | null>(null);
  const [paystackBusy, setPaystackBusy] = useState(false);
  const [paystackStatus, setPaystackStatus] = useState<'idle' | 'verifying' | 'paid' | 'unpaid' | 'failed'>('idle');
  const [paystackRef, setPaystackRef] = useState('');
  const [paystackNotice, setPaystackNotice] = useState('');
  const [paystackConfigured, setPaystackConfigured] = useState(false);
  const [receiptModalOpen, setReceiptModalOpen] = useState(false);

  useEffect(() => {
    let active = true;
    void fetchPaystackConfig().then((cfg) => {
      if (active) setPaystackConfigured(Boolean(cfg.configured));
    });
    return () => {
      active = false;
    };
  }, []);

  const friendlyPaymentError = (err: unknown): string => {
    const raw = err instanceof Error ? err.message : '';
    if (!raw || /unexpected token|json|html|page could not be found|failed to fetch/i.test(raw)) {
      return FRIENDLY_PAYMENT_CONFIRM_MSG;
    }
    return raw;
  };

  const ownerVendor = useMemo(
    () => vendors.find((v) => v.id === stall.vendorId || v.id === stall.ownerId) || null,
    [vendors, stall.vendorId, stall.ownerId]
  );
  const vendorDirectBank = useMemo(
    () => resolveVendorDirectPayBank(stall, ownerVendor, paymentSettings.accountNumber),
    [stall, ownerVendor, paymentSettings.accountNumber]
  );

  const priceDisplay = formatProductPriceDisplay(item);
  const variants = priceDisplay.variants;
  const requiresVariantPick = variants.length > 1;

  const [selectedVariantLabel, setSelectedVariantLabel] = useState<string>(() => {
    if (initialVariantLabel && variants.some((v) => v.label === initialVariantLabel)) {
      return initialVariantLabel;
    }
    if (variants.length === 1) {
      return variants[0].label;
    }
    return '';
  });

  useEffect(() => {
    setBuyerName((prev) => prev || currentVendor?.brandName || user?.displayName || '');
    setBuyerPhone((prev) => prev || currentVendor?.phone || '');
  }, [currentVendor, user]);

  useEffect(() => {
    if (paymentMode === 'safe_pay_only') {
      setSelectedType('safe_pay');
    } else if (paymentMode === 'whatsapp_only') {
      setSelectedType('direct');
    } else if (!allowDirectPay && (selectedType === 'direct' || selectedType === 'pay_on_delivery')) {
      setSelectedType('safe_pay');
    }
  }, [paymentMode, allowDirectPay, selectedType]);

  useEffect(() => {
    setQuantity(Math.max(1, Math.round(initialQuantity || 1)));
    const nextVariants = formatProductPriceDisplay(item).variants;
    if (initialVariantLabel && nextVariants.some((v) => v.label === initialVariantLabel)) {
      setSelectedVariantLabel(initialVariantLabel);
    } else if (nextVariants.length === 1) {
      setSelectedVariantLabel(nextVariants[0].label);
    } else {
      setSelectedVariantLabel('');
    }
    setOrderSubmitted(false);
    setSavedOrder(null);
    setOrderError('');
    setSnapshotCode(generateEgoOrderId());
    setSnapshotTimeMs(Date.now());
  }, [item.id, stall.id, initialQuantity, initialVariantLabel]);

  useEffect(() => {
    const allowed = deliveryOptions.map((o) => o.type);
    if (!allowed.includes(selectedDeliveryType)) {
      setSelectedDeliveryType(deliveryOptions[0]?.type || 'pickup');
    }
  }, [deliveryOptions, selectedDeliveryType]);

  useEffect(() => {
    setBuyerState(deliveryConfig.vendorState);
  }, [stall.id, deliveryConfig.vendorState]);

  const activeVariant = variants.find((v) => v.label === selectedVariantLabel);
  const isPriceLocked = variants.length > 0 ? Boolean(activeVariant) : priceDisplay.hasValidPrice;

  const effectiveUnitPrice = activeVariant
    ? activeVariant.price
    : variants.length === 0 && priceDisplay.minPrice > 0
      ? priceDisplay.minPrice
      : 0;
  const effectiveUnitLabel = activeVariant ? activeVariant.label : item.unit;

  const activeDeliveryChoice = useMemo(
    () => deliveryOptions.find((o) => o.type === selectedDeliveryType) || deliveryOptions[0],
    [deliveryOptions, selectedDeliveryType]
  );
  const isDeliveryOrder = activeDeliveryChoice?.type !== 'pickup';
  const deliveryFee = isPriceLocked && activeDeliveryChoice ? activeDeliveryChoice.fee : 0;

  const productPrice = isPriceLocked ? effectiveUnitPrice * quantity : 0;
  const safePayFee = selectedType === 'safe_pay' ? Math.round(productPrice * 0.03) : 0;
  const finalTotal = productPrice + deliveryFee + safePayFee;

  const liveSavedOrder = useMemo(
    () => (savedOrder ? orders.find((o) => o.id === savedOrder.id) || savedOrder : null),
    [orders, savedOrder]
  );

  const displayOrderCode = liveSavedOrder?.orderCode || snapshotCode;

  const hasInvalidatedOldOrder = useMemo(
    () =>
      orders.some(
        (o) =>
          o.stallId === stall.id &&
          o.stallItemId === item.id &&
          o.priceStatus === 'price_changed'
      ),
    [orders, stall.id, item.id]
  );

  const handleSelectType = (type: TransactionType) => {
    setSelectedType(type);
    setOrderSubmitted(false);
    setSavedOrder(null);
    setOrderError('');
  };

  const handleQuantityChange = (nextQty: number) => {
    setQuantity(Math.max(1, nextQty));
    setOrderSubmitted(false);
    setSavedOrder(null);
    setOrderError('');
    setSnapshotTimeMs(Date.now());
  };

  const deliveryAddressSummary = useMemo(() => {
    if (!isDeliveryOrder) {
      return deliveryConfig.pickupLocation
        ? `Pickup at ${deliveryConfig.pickupLocation}`
        : `Pickup in ${vendorTown}, ${deliveryConfig.vendorState}`;
    }
    const parts = [buyerAddress.trim(), buyerTown.trim(), `${buyerState} State`].filter(Boolean);
    return parts.join(', ');
  }, [isDeliveryOrder, deliveryConfig.pickupLocation, deliveryConfig.vendorState, vendorTown, buyerAddress, buyerTown, buyerState]);

  const handlePay = async () => {
    if (!selectedType || savingOrder || paystackBusy || isSubmittingOrderRef.current) return;
    if (orderSubmitted && savedOrder) {
      if (selectedType === 'safe_pay') {
        await launchPaystackForOrder(savedOrder);
      }
      return;
    }
    if (!isOnline) {
      setOrderError('Internet connection is required to place an order or open WhatsApp chat.');
      return;
    }
    if (!isPriceLocked || effectiveUnitPrice <= 0) {
      setOrderError('Please select a size/variant first to lock the exact price.');
      return;
    }
    if (selectedType === 'direct' && !vendorDirectBank) {
      setOrderError(VENDOR_MISSING_BANK_MSG);
      return;
    }
    if (isDeliveryOrder) {
      if (!buyerState) {
        setOrderError('Please select your delivery State.');
        return;
      }
      if (buyerTown.trim().length < 2) {
        setOrderError('Please enter your delivery Town / City.');
        return;
      }
      if (buyerAddress.trim().length < 4) {
        setOrderError('Please enter your full delivery address.');
        return;
      }
      const normalizedBuyerPhone = normalizePhone(buyerPhone);
      if (buyerPhone.trim() && !isValidNigerianPhone(normalizedBuyerPhone)) {
        setOrderError(PHONE_VALIDATION_ERROR);
        return;
      }
      if (isDeliveryOrder && !isValidNigerianPhone(normalizedBuyerPhone)) {
        setOrderError(PHONE_VALIDATION_ERROR);
        return;
      }
    }
    const finalBuyerPhone = normalizePhone(buyerPhone);
    if (buyerPhone.trim() && !isValidNigerianPhone(finalBuyerPhone)) {
      setOrderError(PHONE_VALIDATION_ERROR);
      return;
    }
    setOrderError('');
    isSubmittingOrderRef.current = true;
    setSavingOrder(true);
    try {
      const effectiveItem: StallItem = activeVariant
        ? { ...item, price: activeVariant.price, unit: activeVariant.label }
        : { ...item, price: effectiveUnitPrice };
      const created = await createOrder({
        stall,
        item: effectiveItem,
        quantity,
        paymentType: selectedType,
        paymentMethod: selectedType === 'safe_pay' ? selectedPaymentMethod : undefined,
        escrowBankName:
          selectedType === 'safe_pay' ? paymentSettings.bankName || 'Partner Bank' : undefined,
        buyerName,
        buyerPhone: finalBuyerPhone,
        deliveryType: activeDeliveryChoice.type,
        deliveryFee,
        deliveryOption: activeDeliveryChoice.shortLabel,
        buyerState: isDeliveryOrder ? buyerState : deliveryConfig.vendorState,
        buyerTown: isDeliveryOrder ? buyerTown.trim() : vendorTown,
        buyerAddress: isDeliveryOrder ? buyerAddress.trim() : deliveryConfig.pickupLocation,
        deliveryNote,
        orderCode: snapshotCode,
        variantLabel: effectiveUnitLabel,
        receiptImageUrl: selectedType === 'direct' && receiptDataUrl ? receiptDataUrl : undefined,
        directPayStatus:
          selectedType === 'direct'
            ? receiptDataUrl
              ? 'receipt_uploaded'
              : 'awaiting_transfer'
            : undefined,
        awaitingPaystack: selectedType === 'safe_pay',
      });
      setSavedOrder(created);
      setOrderSubmitted(true);
      if (selectedType === 'safe_pay') {
        const isBankTransfer =
          !selectedPaymentMethod ||
          selectedPaymentMethod === 'bank_transfer' ||
          selectedPaymentMethod === 'opay_moniepoint';
        setPaystackStatus('unpaid');
        if (!isBankTransfer && paystackConfigured) {
          setPaystackNotice('');
          await launchPaystackForOrder(created);
        } else {
          setPaystackNotice(
            `Order ${created.orderCode} saved as BUYER PAID - AWAITING VENDOR CONFIRMATION. Transfer to EGO OLE bank account, send your receipt on WhatsApp (${EGO_OLE_SUPPORT_PHONE_DISPLAY}), and Admin will confirm to update your receipt.`
          );
        }
      }
    } catch (err) {
      setOrderSubmitted(false);
      setSavedOrder(null);
      setOrderError(friendlyPaymentError(err));
    } finally {
      setSavingOrder(false);
      isSubmittingOrderRef.current = false;
    }
  };

  const launchPaystackForOrder = async (orderToPay: Order) => {
    setPaystackBusy(true);
    setOrderError('');
    setPaystackNotice('');
    try {
      const init = await initializePaystackTransaction({
        purpose: 'order',
        email: normalizePaystackEmail(user?.email, orderToPay.buyerPhone || buyerPhone),
        amountNaira: orderToPay.totalAmount,
        orderId: orderToPay.id,
        orderCode: orderToPay.orderCode,
        vendorId: orderToPay.vendorOwnerId || orderToPay.stallId,
        customer: orderToPay.buyerName || buyerName || 'Customer',
        productPrice: orderToPay.productPrice,
        deliveryFee: orderToPay.deliveryFee || 0,
        commission3Percent: orderToPay.safePayFee,
        paymentType: orderToPay.paymentType,
      });

      setPaystackRef(init.reference);
      const loaded = await loadPaystackScript();
      if (!loaded || !window.PaystackPop) {
        setPaystackStatus('unpaid');
        setOrderError('Unable to load Paystack popup. Your order is saved as UNPAID — retry when connected.');
        setPaystackBusy(false);
        return;
      }

      const handler = window.PaystackPop.setup({
        key: init.publicKey,
        email: normalizePaystackEmail(user?.email, orderToPay.buyerPhone || buyerPhone),
        amount: init.amountKobo,
        currency: 'NGN',
        ref: init.reference,
        metadata: {
          purpose: 'order',
          orderId: orderToPay.id,
          orderCode: orderToPay.orderCode,
          vendorId: orderToPay.vendorOwnerId || orderToPay.stallId,
          mode: init.mode,
        },
        callback: (response) => {
          void (async () => {
            const verifyRef = response.reference || init.reference;
            setPaystackStatus('verifying');
            setPaystackNotice('Verifying payment with server...');
            try {
              const verification = await verifyPaystackTransaction(verifyRef);
              if (!verification.verified) {
                setPaystackStatus('failed');
                setPaystackNotice('');
                setOrderError(
                  verification.message ||
                    verification.error ||
                    'Payment could not be verified. Order stays UNPAID — you can retry.'
                );
                return;
              }
              const confirmedOrder = await markOrderPaidAfterVerification(
                orderToPay.id,
                verifyRef,
                verification.ledger
              );
              setSavedOrder(confirmedOrder);
              setPaystackStatus('paid');
              setPaystackNotice(
                `Payment verified (${verifyRef}) · ${init.mode === 'live' ? 'Live' : 'Test Mode'} · Funds held safely in escrow.`
              );
            } catch (err) {
              setPaystackStatus('failed');
              setPaystackNotice(FRIENDLY_PAYMENT_CONFIRM_MSG);
              setOrderError(friendlyPaymentError(err));
            } finally {
              setPaystackBusy(false);
            }
          })();
        },
        onClose: () => {
          setPaystackBusy(false);
          setPaystackStatus((prev) => (prev === 'paid' || prev === 'verifying' ? prev : 'unpaid'));
          setPaystackNotice(
            `Payment window closed. Order ${orderToPay.orderCode} stays BUYER PAID - AWAITING VENDOR CONFIRMATION — you can pay by Bank Transfer or retry anytime.`
          );
        },
      });
      handler.openIframe();
    } catch (err) {
      setPaystackBusy(false);
      setPaystackStatus('unpaid');
      setPaystackNotice(FRIENDLY_PAYMENT_CONFIRM_MSG);
      setOrderError(friendlyPaymentError(err));
    }
  };

  const lockedWhatsAppText = useMemo(
    () =>
      buildLockedWhatsAppMessage({
        itemName: item.itemName,
        sizeLabel: activeVariant ? activeVariant.label : item.unit,
        stallName: stall.stallName,
        unitPrice: effectiveUnitPrice,
        lockedTotalPrice: productPrice,
        qty: quantity,
        deliveryLabel: activeDeliveryChoice?.shortLabel,
        deliveryFee,
        deliveryAddressSummary,
        orderId: displayOrderCode,
        timestampMs: snapshotTimeMs,
      }),
    [
      item.itemName,
      item.unit,
      activeVariant,
      stall.stallName,
      effectiveUnitPrice,
      productPrice,
      quantity,
      activeDeliveryChoice,
      deliveryFee,
      deliveryAddressSummary,
      displayOrderCode,
      snapshotTimeMs,
    ]
  );

  const whatsappVendorInterestedUrl = formatWhatsAppUrl(stall.phone, lockedWhatsAppText);

  const afterSafePayVendorMsg = useMemo(
    () =>
      buildAfterSafePayVendorMessage({
        orderId: displayOrderCode,
        itemName: item.itemName,
        sizeLabel: effectiveUnitLabel,
        lockedPrice: productPrice + deliveryFee,
        deliveryOption: activeDeliveryChoice?.label,
        deliveryAddressSummary,
        timestampMs: savedOrder?.paidAtMs || savedOrder?.snapshotTimestamp || snapshotTimeMs,
      }),
    [
      displayOrderCode,
      item.itemName,
      effectiveUnitLabel,
      productPrice,
      deliveryFee,
      activeDeliveryChoice,
      deliveryAddressSummary,
      savedOrder,
      snapshotTimeMs,
    ]
  );

  const afterSafePayVendorWhatsAppUrl = formatWhatsAppUrl(stall.phone, afterSafePayVendorMsg);

  const safePayWhatsAppUrl = `https://wa.me/${EGO_OLE_SUPPORT_WA}?text=${encodeURIComponent(
    `Hello EGO OLE Safe Pay, Order ID: ${displayOrderCode}. Item: ${item.itemName}${
      activeVariant ? ` (${activeVariant.label})` : ` (${item.unit})`
    }, Stall: ${stall.stallName} (${vendorTown}, ${stall.state}), Items: ${formatNaira(
      productPrice
    )}, Delivery (${activeDeliveryChoice?.shortLabel || 'Pickup FREE'}): ${formatNaira(
      deliveryFee
    )}, 3% Safe Pay Fee: ${formatNaira(safePayFee)}, Total Held: ${formatNaira(
      finalTotal
    )}, Qty: ${quantity}. ${deliveryAddressSummary}.${
      savedOrder ? ` Buyer: ${savedOrder.buyerName} (${savedOrder.buyerPhone}).` : ''
    }`
  )}`;

  const handleWhatsAppInterestedClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!isOnline) {
      e.preventDefault();
      setOrderError('Internet connection is required for Orders & WhatsApp Chat.');
      return;
    }
    if (!isPriceLocked || effectiveUnitPrice <= 0) return;
    createAndSavePriceSnapshot({
      orderId: displayOrderCode,
      stallId: stall.id,
      stallName: stall.stallName,
      itemId: item.id,
      itemName: item.itemName,
      sizeLabel: effectiveUnitLabel,
      lockedUnitPrice: effectiveUnitPrice,
      qty: quantity,
      timestampMs: snapshotTimeMs,
    });
    void recordWhatsAppInquiryOrder({
      orderCode: displayOrderCode,
      stallId: stall.id,
      stallName: stall.stallName,
      vendorName: stall.vendorName,
      vendorPhone: stall.phone,
      vendorOwnerId: stall.ownerId || stall.vendorId,
      vendorState: stall.state,
      vendorTown,
      stallItemId: item.id,
      itemId: item.itemId || item.id,
      itemName: item.itemName,
      sizeLabel: effectiveUnitLabel,
      unitPrice: effectiveUnitPrice,
      quantity,
      deliveryType: activeDeliveryChoice?.type || 'pickup',
      deliveryFee,
      deliveryOption: activeDeliveryChoice?.shortLabel || 'Pickup FREE',
      buyerState: isDeliveryOrder ? buyerState : deliveryConfig.vendorState,
      buyerTown: isDeliveryOrder ? buyerTown.trim() : vendorTown,
      buyerAddress: isDeliveryOrder ? buyerAddress.trim() : deliveryConfig.pickupLocation,
      deliveryNote,
      timestampMs: snapshotTimeMs,
    });
  };

  return (
    <div className="space-y-6">
      {!isOnline && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-xl border border-[#D4AF37] bg-[#0A0A0A] px-4 py-3 text-xs font-bold text-[#FFFFFF] flex items-center gap-2.5"
        >
          <WifiOff className="h-4 w-4 text-[#D4AF37] shrink-0" />
          <span>
            Showing saved prices - Offline Mode · Internet connection is required for Orders &amp; WhatsApp Chat.
          </span>
        </div>
      )}
      <div
        role="alert"
        className="rounded-xl border-2 border-[#D4AF37] bg-[#FFFBEB] dark:bg-[#1E1A0D] px-4 py-3 text-xs font-extrabold text-[#78350F] dark:text-[#FDE68A] flex items-start gap-2.5"
      >
        <ShieldCheck className="h-4 w-4 text-[#B45309] dark:text-[#D4AF37] shrink-0 mt-0.5" />
        <span>{VENDOR_SAFETY_WARNING_TEXT}</span>
      </div>
      {/* Order Item & Size Lock Card */}
      <Card className="p-5 sm:p-6 border-2 border-[#D4AF37]/50">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="flex items-start gap-4 min-w-0">
            <div className="h-20 w-20 rounded-xl overflow-hidden bg-[#0A0A0A] shrink-0">
              <MarketImage
                src={resolveProductImage({
                  itemName: item.itemName,
                  category: item.category,
                  photo: item.photo,
                  extraPhotos: item.extraPhotos,
                })}
                fallbackSrc={getDefaultCategoryImage(item.category)}
                alt={item.itemName}
                className="w-full h-full"
              />
            </div>
            <div className="min-w-0 space-y-1.5">
              {(() => {
                const coDisp = getStoreDisplayInfo({
                  realName: stall.vendorName,
                  brandName: stall.brandName || stall.stallName,
                  stallName: stall.stallName,
                });
                return (
                  <p className="text-xs font-mono font-bold text-[#D4AF37]">
                    {coDisp.mainName}
                    {coDisp.byline ? ` (${coDisp.byline})` : ''} · {vendorTown} · {stall.marketName} · {stall.state}
                  </p>
                );
              })()}
              <h2 className="text-lg sm:text-xl font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] truncate">
                {item.itemName}
              </h2>

              {isWhatsAppOnly ? (
                isPriceLocked ? (
                  <p className="inline-flex items-center gap-1.5 rounded-md bg-[#0A0A0A] px-2.5 py-1 text-xs font-extrabold text-[#D4AF37]">
                    {formatNaira(effectiveUnitPrice)} / {effectiveUnitLabel}
                  </p>
                ) : (
                  <p className="inline-flex items-center gap-1.5 rounded-md bg-[#DC2626]/10 border border-[#DC2626]/40 px-2.5 py-1 text-xs font-extrabold text-[#DC2626] dark:text-[#F87171]">
                    Select a size below
                  </p>
                )
              ) : isPriceLocked ? (
                <p className="inline-flex items-center gap-1.5 rounded-md bg-[#0A0A0A] px-2.5 py-1 text-xs font-extrabold text-[#D4AF37]">
                  <Lock className="h-3.5 w-3.5 shrink-0" />
                  Price Locked: {formatNaira(effectiveUnitPrice)} / {effectiveUnitLabel}
                </p>
              ) : (
                <p className="inline-flex items-center gap-1.5 rounded-md bg-[#DC2626]/10 border border-[#DC2626]/40 px-2.5 py-1 text-xs font-extrabold text-[#DC2626] dark:text-[#F87171]">
                  Select a size below to lock exact price
                </p>
              )}

              {variants.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#0A0A0A] dark:text-[#FFFFFF]">
                    {isWhatsAppOnly
                      ? requiresVariantPick
                        ? 'Pick Size / Variant'
                        : 'Size / Variant'
                      : requiresVariantPick
                        ? '1. Pick Size / Variant (Required to Lock Price)'
                        : 'Size / Variant'}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {variants.map((v) => {
                      const active = activeVariant?.label === v.label;
                      return (
                        <button
                          key={`checkout-var-${v.label}`}
                          type="button"
                          onClick={() => {
                            setSelectedVariantLabel(v.label);
                            setOrderSubmitted(false);
                            setSavedOrder(null);
                            setOrderError('');
                            setSnapshotTimeMs(Date.now());
                          }}
                          className={`px-3 py-1.5 rounded-lg text-xs font-extrabold border-2 cursor-pointer transition-colors ${
                            active
                              ? 'bg-[#D4AF37] text-[#0A0A0A] border-[#0A0A0A]'
                              : 'bg-[#F5F5F5] dark:bg-[#1A1A1A] text-[#0A0A0A] dark:text-[#FFFFFF] border-transparent hover:border-[#D4AF37]'
                          }`}
                        >
                          {v.label} · {formatNaira(v.price)}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-5 pt-3 sm:pt-0 border-t sm:border-t-0 border-[#F5F5F5] dark:border-[#333333]">
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Decrease quantity"
                onClick={() => handleQuantityChange(quantity - 1)}
                className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 cursor-pointer"
              >
                <Minus className="h-4 w-4" />
              </button>
              <span className="w-8 text-center font-mono text-sm font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                {quantity}
              </span>
              <button
                type="button"
                aria-label="Increase quantity"
                onClick={() => handleQuantityChange(quantity + 1)}
                className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 cursor-pointer"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>

            <div className="text-right">
              <p className="text-[11px] uppercase tracking-wider text-[#333333] dark:text-[#F5F5F5]">
                {isWhatsAppOnly ? 'Total Price' : 'Locked Price'}
              </p>
              <p className="font-mono text-xl font-extrabold text-[#D4AF37]">
                {isPriceLocked ? formatNaira(productPrice) : 'Pick Size'}
              </p>
            </div>
          </div>
        </div>
      </Card>

      {/* Immutable Price Snapshot Summary (hidden in WhatsApp Only mode) */}
      {!isWhatsAppOnly && isPriceLocked && (
        <Card className="p-4 sm:p-5 bg-[#0A0A0A] text-[#FFFFFF] border-2 border-[#D4AF37] space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#FFFFFF]/15 pb-2.5">
            <div className="flex items-center gap-2">
              <Lock className="h-4 w-4 text-[#D4AF37]" />
              <span className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-[#D4AF37]">
                EGO OLE Locked Price Snapshot
              </span>
            </div>
            <span className="font-mono text-xs font-extrabold px-2.5 py-0.5 rounded bg-[#D4AF37] text-[#0A0A0A]">
              Order ID: {displayOrderCode}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div>
              <span className="text-[#F5F5F5]/65 block">Item &amp; Size</span>
              <span className="font-bold text-[#FFFFFF]">
                {item.itemName} ({effectiveUnitLabel})
              </span>
            </div>
            <div>
              <span className="text-[#F5F5F5]/65 block">Stall</span>
              <span className="font-bold text-[#FFFFFF]">{stall.stallName}</span>
            </div>
            <div>
              <span className="text-[#F5F5F5]/65 block">Exact Price × Qty</span>
              <span className="font-mono font-extrabold text-[#D4AF37]">
                {formatNaira(effectiveUnitPrice)} × {quantity} = {formatNaira(productPrice)}
              </span>
            </div>
            <div>
              <span className="text-[#F5F5F5]/65 block flex items-center gap-1">
                <Clock className="h-3 w-3" /> Timestamp
              </span>
              <span className="font-semibold text-[#FFFFFF]">
                {formatSnapshotTimestamp(savedOrder?.snapshotTimestamp || snapshotTimeMs)}
              </span>
            </div>
          </div>
          <p className="text-[11px] text-[#F5F5F5]/80">
            This price is locked at checkout and cannot be changed by vendor in chat.
          </p>
          {hasInvalidatedOldOrder && (
            <p className="rounded-lg bg-[#D4AF37]/15 border border-[#D4AF37] px-3 py-2 text-[11px] font-bold text-[#D4AF37]">
              Previous Order ID for this item was invalidated after a price update — this new Order ID carries the latest locked price.
            </p>
          )}
        </Card>
      )}

      {/* Delivery & Pickup Method Selector (hidden in WhatsApp Only mode) */}
      {!isWhatsAppOnly && (
        <Card className="p-5 sm:p-6 border-2 border-[#0A0A0A]/15 dark:border-[#333333] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
              Delivery or Pickup Option ({vendorTown}, {deliveryConfig.vendorState})
            </h2>
            <p className="text-xs text-[#333333] dark:text-[#F5F5F5]/80">
              Choose how you want to receive this order from {stall.stallName}.
            </p>
          </div>
          <span className="rounded bg-[#0A0A0A] px-2.5 py-1 text-[10px] font-extrabold text-[#D4AF37]">
            {deliveryConfig.vendorState.toUpperCase()}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {deliveryOptions.map((opt) => {
            const active = activeDeliveryChoice?.type === opt.type;
            return (
              <button
                key={`checkout-deliv-${opt.type}`}
                type="button"
                onClick={() => {
                  setSelectedDeliveryType(opt.type);
                  setOrderSubmitted(false);
                  setSavedOrder(null);
                  setOrderError('');
                }}
                className={`text-left rounded-xl p-3.5 border-2 transition-all cursor-pointer flex items-start justify-between gap-3 ${
                  active
                    ? 'border-[#D4AF37] bg-[#D4AF37]/15'
                    : 'border-[#E5E5E5] dark:border-[#333333] hover:border-[#D4AF37]/60'
                }`}
              >
                <div className="space-y-0.5 min-w-0">
                  <p className="text-sm font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                    {opt.label}
                  </p>
                  <p className="text-xs text-[#333333] dark:text-[#F5F5F5]/80">
                    {opt.description}
                  </p>
                </div>
                {active && (
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#D4AF37] text-[#0A0A0A] shrink-0 mt-0.5">
                    <Check className="h-3.5 w-3.5" />
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {deliveryConfig.deliveryNote && (
          <p className="text-xs font-semibold text-[#333333] dark:text-[#F5F5F5]/90">
            Vendor delivery note: {deliveryConfig.deliveryNote}
          </p>
        )}

        <p className="rounded-lg bg-[#0A0A0A] text-[#D4AF37] px-3.5 py-2.5 text-xs font-bold">
          {DELIVERY_RESPONSIBILITY_NOTE}
        </p>
        </Card>
      )}

      {/* Payment Option Selector */}
      <section className="space-y-4">
        <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#0A0A0A] dark:text-[#FFFFFF]">
          {isSafePayOnly
            ? 'Safe Pay Checkout (Escrow Protected)'
            : isWhatsAppOnly
              ? "I'm Interested"
              : 'Choose Checkout Option (Same Locked Price)'}
        </h2>

        <div
          className={`grid grid-cols-1 ${
            showSafePayOption && (showWhatsAppOption || showDirectPayCard || showPayOnDeliveryCard)
              ? showDirectPayCard || showPayOnDeliveryCard
                ? 'md:grid-cols-3'
                : 'md:grid-cols-2'
              : 'max-w-xl'
          } gap-5 items-stretch`}
        >
          {/* 1. SAFE PAY CHECKOUT */}
          {showSafePayOption && (
            <Card
              onClick={() => handleSelectType('safe_pay')}
              className={`p-5 flex flex-col justify-between gap-5 cursor-pointer transition-all border-2 border-[#D4AF37] ${
                selectedType === 'safe_pay'
                  ? 'ring-2 ring-[#D4AF37] ring-offset-2 ring-offset-[#FFFFFF] dark:ring-offset-[#0A0A0A]'
                  : ''
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-base font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                    Pay Safely via EGO OLE
                  </h3>
                  {selectedType === 'safe_pay' && (
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#16A34A] text-[#FFFFFF] shrink-0">
                      <Check className="h-3.5 w-3.5" />
                    </span>
                  )}
                </div>

                <p className="text-sm text-[#333333] dark:text-[#F5F5F5] leading-relaxed">
                  Buyer pays &rarr; Money held in Escrow &rarr; Vendor delivers &rarr; Buyer confirms &rarr; Money released to Vendor.
                </p>

                <p className="text-xs font-semibold text-[#15803D] dark:text-[#4ADE80]">
                  3% Safe Pay Protection Fee · Secured by {paymentSettings.bankName || 'Partner Bank'}
                </p>
              </div>

              <Button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleSelectType('safe_pay');
                }}
                className="w-full bg-[#16A34A] hover:bg-[#15803D] text-[#FFFFFF] font-extrabold whitespace-nowrap"
              >
                Pay Safely via EGO OLE
              </Button>
            </Card>
          )}

          {/* 2. I'M INTERESTED (WHATSAPP) */}
          {showWhatsAppOption && (isWhatsAppOnly || !allowDirectPay) && (
            <Card className="p-5 flex flex-col justify-between gap-5 border-2 border-[#25D366]/60 bg-[#FFFFFF] dark:bg-[#111111]">
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-base font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                    {isWhatsAppOnly ? "I'm Interested" : "I'm Interested (WhatsApp)"}
                  </h3>
                  {!isWhatsAppOnly && (
                    <span className="px-2 py-0.5 rounded bg-[#0A0A0A] text-[#D4AF37] text-[10px] font-extrabold">
                      LOCKED PRICE
                    </span>
                  )}
                </div>

                <p className="text-sm text-[#333333] dark:text-[#F5F5F5] leading-relaxed">
                  {isWhatsAppOnly
                    ? `Message ${stall.stallName} directly on WhatsApp about ${item.itemName}.`
                    : `Opens vendor WhatsApp with your exact locked price, size, and Order ID (${displayOrderCode}) pre-filled.`}
                </p>

                {!isWhatsAppOnly && (
                  <p className="text-xs font-semibold text-[#333333] dark:text-[#F5F5F5]">
                    Price locked at {isPriceLocked ? formatNaira(productPrice) : 'selected size'} — no account number bypass.
                  </p>
                )}
              </div>

              {isPriceLocked ? (
                isOnline ? (
                  <a
                    href={whatsappVendorInterestedUrl}
                    target="_blank"
                    rel="noreferrer"
                    onClick={handleWhatsAppInterestedClick}
                    className="inline-flex w-full items-center justify-center gap-2 h-10 px-4 rounded-lg bg-[#25D366] hover:bg-[#25D366]/90 text-[#FFFFFF] text-sm font-extrabold transition-colors"
                  >
                    <MessageCircle className="h-4 w-4" />
                    I&apos;m Interested
                  </a>
                ) : (
                  <Button
                    type="button"
                    disabled
                    className="w-full h-10 bg-[#333333] text-[#FFFFFF] opacity-75"
                  >
                    <WifiOff className="h-4 w-4" />
                    Internet Needed for Chat
                  </Button>
                )
              ) : (
                <Button type="button" disabled className="w-full opacity-50">
                  Pick Size First
                </Button>
              )}
            </Card>
          )}

          {/* Optional Direct / POD Cards ONLY when Admin explicitly turns Allow Direct Pay ON */}
          {showPayOnDeliveryCard && (
            <Card
              onClick={() => handleSelectType('pay_on_delivery')}
              className={`p-5 flex flex-col justify-between gap-5 cursor-pointer transition-all ${
                selectedType === 'pay_on_delivery'
                  ? 'border-2 border-[#D4AF37] ring-2 ring-[#D4AF37] ring-offset-2 ring-offset-[#FFFFFF] dark:ring-offset-[#0A0A0A]'
                  : 'border border-[#F5F5F5] dark:border-[#333333] hover:border-[#D4AF37]'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-base font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                    PAY ON DELIVERY + WEIGH
                  </h3>
                  {selectedType === 'pay_on_delivery' && (
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#D4AF37] text-[#0A0A0A] shrink-0">
                      <Check className="h-3.5 w-3.5" />
                    </span>
                  )}
                </div>
                <p className="text-sm text-[#333333] dark:text-[#F5F5F5] leading-relaxed">
                  Pay when goods arrive and are weighed together using the exact locked price.
                </p>
              </div>
              <Button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleSelectType('pay_on_delivery');
                }}
                className="w-full"
              >
                Choose Pay On Delivery
              </Button>
            </Card>
          )}

          {showDirectPayCard && (
            <Card
              onClick={() => {
                if (!vendorDirectBank) return;
                handleSelectType('direct');
              }}
              className={`p-5 flex flex-col justify-between gap-5 transition-all ${
                !vendorDirectBank
                  ? 'opacity-75 border border-[#DC2626]/40 cursor-not-allowed'
                  : selectedType === 'direct'
                    ? 'cursor-pointer border-2 border-[#D4AF37] ring-2 ring-[#D4AF37] ring-offset-2 ring-offset-[#FFFFFF] dark:ring-offset-[#0A0A0A]'
                    : 'cursor-pointer border border-[#F5F5F5] dark:border-[#333333] hover:border-[#D4AF37]'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-base font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                    Pay Vendor Directly
                  </h3>
                  {selectedType === 'direct' && vendorDirectBank && (
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#D4AF37] text-[#0A0A0A] shrink-0">
                      <Check className="h-3.5 w-3.5" />
                    </span>
                  )}
                </div>
                <p className="text-sm text-[#333333] dark:text-[#F5F5F5] leading-relaxed">
                  Transfer directly to vendor&apos;s own bank account (money does NOT enter EGO OLE). EGOLE ID: {displayOrderCode}.
                </p>
                {!vendorDirectBank && (
                  <p className="text-xs font-extrabold text-[#DC2626] dark:text-[#FCA5A5]">
                    {VENDOR_MISSING_BANK_MSG}
                  </p>
                )}
              </div>
              <Button
                type="button"
                disabled={!vendorDirectBank}
                onClick={(e) => {
                  e.stopPropagation();
                  if (!vendorDirectBank) return;
                  handleSelectType('direct');
                }}
                className="w-full"
              >
                {vendorDirectBank ? 'Pay Vendor Directly' : 'Direct Pay Unavailable'}
              </Button>
            </Card>
          )}
        </div>
      </section>

      {/* Order Summary, Buyer Details & Confirm Button (hidden in WhatsApp Only mode) */}
      {!isWhatsAppOnly && (showSafePayOption || allowDirectPay) && (
        <Card className="p-5 sm:p-6 space-y-5 border-2 border-[#F5F5F5] dark:border-[#333333]">
          {!isPriceLocked ? (
            <p className="text-sm font-bold text-[#DC2626] dark:text-[#F87171]">
              Please select a size/variant above to lock your exact price before checkout.
            </p>
          ) : !selectedType ? (
            <p className="text-sm font-semibold text-[#333333] dark:text-[#F5F5F5]">
              Please pick a checkout option above to review your total and place your order.
            </p>
          ) : (
            <div className="space-y-5">
              <div className="space-y-3">
                <div className="flex items-center justify-between text-sm text-[#333333] dark:text-[#F5F5F5]">
                  <span>
                    Items: {item.itemName} ({effectiveUnitLabel}) × {quantity}
                  </span>
                  <span className="font-mono font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]">
                    {formatNaira(productPrice)}
                  </span>
                </div>

                <div className="flex items-center justify-between text-sm text-[#333333] dark:text-[#F5F5F5]">
                  <span>
                    Delivery Fee ({activeDeliveryChoice?.shortLabel || 'Pickup FREE'})
                  </span>
                  <span className="font-mono font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]">
                    {deliveryFee > 0 ? formatNaira(deliveryFee) : 'FREE (₦0)'}
                  </span>
                </div>

                {selectedType === 'safe_pay' ? (
                  <div className="flex items-center justify-between text-sm text-[#333333] dark:text-[#F5F5F5]">
                    <span>3% Safe Pay Escrow Fee</span>
                    <span className="font-mono font-semibold text-[#D4AF37]">
                      {formatNaira(safePayFee)}
                    </span>
                  </div>
                ) : (
                  <div className="flex items-center justify-between text-sm text-[#333333] dark:text-[#F5F5F5]">
                    <span>EGO OLE Fee</span>
                    <span className="font-mono font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]">
                      ₦0
                    </span>
                  </div>
                )}

                <div className="pt-3 border-t border-[#F5F5F5] dark:border-[#333333] flex items-center justify-between gap-4">
                  <div>
                    <p className="text-base font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                      {selectedType === 'safe_pay'
                        ? 'Total (Items + Delivery + Safe Pay)'
                        : 'Total (Items + Delivery Fee)'}
                    </p>
                    <p className="text-xs text-[#333333] dark:text-[#F5F5F5]">
                      {formatNaira(productPrice)} + {formatNaira(deliveryFee)}
                      {selectedType === 'safe_pay' ? ` + ${formatNaira(safePayFee)}` : ''} ={' '}
                      {formatNaira(finalTotal)}
                    </p>
                  </div>
                  <span className="font-mono text-2xl font-extrabold text-[#D4AF37] shrink-0">
                    {formatNaira(finalTotal)}
                  </span>
                </div>

                <p className="text-[11px] font-semibold text-[#333333] dark:text-[#F5F5F5]/85">
                  {DELIVERY_RESPONSIBILITY_NOTE}
                </p>
              </div>

              {/* Safe Pay EGO OLE Escrow Info + Bank Payment Methods */}
              {selectedType === 'safe_pay' && (
                <div className="space-y-3">
                  <BuyerProtectionNotice />
                  <EscrowProgressStepper previewMode compact />

                  <div className="rounded-xl border border-[#E2E8F0] dark:border-[#262626] bg-[#F8FAFC] dark:bg-[#0F172A]/40 p-4 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-extrabold uppercase tracking-wider text-[#0F172A] dark:text-[#FFFFFF]">
                        Choose Payment Method
                      </p>
                      <span className="text-[11px] font-bold text-[#15803D] dark:text-[#4ADE80]">
                        Secured by {paymentSettings.bankName || 'Partner Bank'}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {(
                        [
                          { id: 'bank_transfer', label: 'Bank Transfer' },
                          { id: 'card', label: 'Card' },
                          { id: 'ussd', label: 'USSD' },
                          { id: 'opay_moniepoint', label: 'Opay / Moniepoint' },
                        ] as const
                      ).map((pm) => {
                        const active = selectedPaymentMethod === pm.id;
                        return (
                          <button
                            key={pm.id}
                            type="button"
                            onClick={() => setSelectedPaymentMethod(pm.id)}
                            className={`h-10 px-2.5 rounded-lg text-xs font-bold border text-center transition-colors cursor-pointer whitespace-nowrap ${
                              active
                                ? 'bg-[#16A34A] text-[#FFFFFF] border-[#16A34A]'
                                : 'bg-[#FFFFFF] dark:bg-[#0A0A0A] text-[#0F172A] dark:text-[#F8FAFC] border-[#CBD5E1] dark:border-[#333333] hover:border-[#16A34A]'
                            }`}
                          >
                            {pm.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="rounded-xl bg-[#FFFFFF] dark:bg-[#0A0A0A] text-[#0F172A] dark:text-[#FFFFFF] p-4 border-2 border-[#16A34A]/50 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#15803D] dark:text-[#4ADE80]">
                        EGO OLE SafePay Escrow · EGOLE ID: {displayOrderCode}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard?.writeText(displayOrderCode).catch(() => {});
                          setCopiedPayId(true);
                          window.setTimeout(() => setCopiedPayId(false), 1800);
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#0A0A0A] text-[#D4AF37] text-[10px] font-extrabold cursor-pointer"
                      >
                        {copiedPayId ? <Check className="h-3 w-3 text-[#25D366]" /> : <Copy className="h-3 w-3" />}
                        {copiedPayId ? 'Copied ID' : 'Copy ID'}
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div>
                        <span className="text-[10px] text-[#64748B] block">Bank</span>
                        <span className="font-extrabold">{paymentSettings.bankName}</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-[#64748B] block">Account Name</span>
                        <span className="font-extrabold">{paymentSettings.accountName}</span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between rounded-lg bg-[#F0FDF4] dark:bg-[#052E16]/40 border border-[#16A34A]/40 px-3 py-2">
                      <div>
                        <span className="text-[10px] text-[#15803D] dark:text-[#4ADE80] block">Account Number</span>
                        <span className="font-mono text-base font-extrabold tabular-nums text-[#15803D] dark:text-[#4ADE80]">
                          {paymentSettings.accountNumber}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard?.writeText(paymentSettings.accountNumber).catch(() => {});
                          setCopiedPayAcct(true);
                          window.setTimeout(() => setCopiedPayAcct(false), 1800);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#16A34A] text-[#FFFFFF] text-xs font-extrabold cursor-pointer"
                      >
                        {copiedPayAcct ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                        {copiedPayAcct ? 'Copied' : 'Copy Account'}
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div>
                        <span className="text-[10px] text-[#64748B] block">Amount</span>
                        <span className="font-mono font-extrabold">₦{Math.round(finalTotal).toLocaleString('en-NG')}</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-[#64748B] block">Narration</span>
                        <span className="font-mono font-extrabold">{displayOrderCode}</span>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          const txt = buildCopyAllPaymentText({
                            orderCode: displayOrderCode,
                            bankName: paymentSettings.bankName,
                            accountName: paymentSettings.accountName,
                            accountNumber: paymentSettings.accountNumber,
                            amount: finalTotal,
                          });
                          void navigator.clipboard?.writeText(txt).catch(() => {});
                          setCopiedPayAll(true);
                          window.setTimeout(() => setCopiedPayAll(false), 2000);
                        }}
                        className="h-10 rounded-lg bg-[#0A0A0A] text-[#D4AF37] text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        {copiedPayAll ? <Check className="h-3.5 w-3.5 text-[#25D366]" /> : <Copy className="h-3.5 w-3.5" />}
                        {copiedPayAll ? 'COPIED ALL!' : 'COPY ALL FOR PAYMENT'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const info = getBankAppLaunchInfo(paymentSettings.bankName);
                          void navigator.clipboard?.writeText(`${paymentSettings.accountNumber} | ${displayOrderCode}`).catch(() => {});
                          setBankAppNotice(`Copied account & ${displayOrderCode}. Opening ${info.bankShortName}...`);
                          launchBankAppDeepLink(paymentSettings.bankName);
                        }}
                        className="h-10 rounded-lg border border-[#16A34A] text-[#15803D] dark:text-[#4ADE80] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        {getBankAppLaunchInfo(paymentSettings.bankName).label}
                      </button>
                    </div>
                    {bankAppNotice && (
                      <p className="text-[11px] font-bold text-[#15803D] dark:text-[#4ADE80]">{bankAppNotice}</p>
                    )}
                    <p className="text-[11px] text-[#475569] dark:text-[#CBD5E1]">
                      Paid into EGO OLE Escrow ({getShortPaymentMethodLabel(selectedPaymentMethod)}) — never directly to vendor. Funds release only after you confirm delivery.
                    </p>
                  </div>
                </div>
              )}

              {/* Direct Pay to Vendor Bank Info + Copy All + Pay with Bank App + Receipt Upload */}
              {selectedType === 'direct' && (
                <div className="space-y-3">
                  {vendorDirectBank ? (
                    <div className="rounded-xl border-2 border-[#D4AF37] bg-[#FFFBEB] dark:bg-[#191506] p-4 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-[11px] font-black uppercase tracking-wider text-[#8A6213] dark:text-[#D4AF37]">
                          Pay Vendor Directly · EGOLE ID: {displayOrderCode}
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard?.writeText(displayOrderCode).catch(() => {});
                            setCopiedPayId(true);
                            window.setTimeout(() => setCopiedPayId(false), 1800);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#0A0A0A] text-[#D4AF37] text-[10px] font-extrabold cursor-pointer"
                        >
                          {copiedPayId ? <Check className="h-3 w-3 text-[#25D366]" /> : <Copy className="h-3 w-3" />}
                          {copiedPayId ? 'Copied ID' : 'Copy ID'}
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div>
                          <span className="text-[10px] text-[#666666] dark:text-[#AAAAAA] block">Bank</span>
                          <span className="font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">{vendorDirectBank.bankName}</span>
                        </div>
                        <div>
                          <span className="text-[10px] text-[#666666] dark:text-[#AAAAAA] block">Account Name</span>
                          <span className="font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">{vendorDirectBank.accountName}</span>
                        </div>
                      </div>
                      <div className="flex items-center justify-between rounded-lg bg-[#FFFFFF] dark:bg-[#0A0A0A] border border-[#D4AF37]/50 px-3 py-2">
                        <div>
                          <span className="text-[10px] text-[#666666] dark:text-[#AAAAAA] block">
                            Account Number {liveSavedOrder ? '(Unlocked for Order)' : '(Place order to reveal full number)'}
                          </span>
                          <span className="font-mono text-base font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                            {liveSavedOrder
                              ? vendorDirectBank.accountNumber
                              : maskAccountNumber(vendorDirectBank.accountNumber)}
                          </span>
                        </div>
                        {liveSavedOrder ? (
                          <button
                            type="button"
                            onClick={() => {
                              void navigator.clipboard?.writeText(vendorDirectBank.accountNumber).catch(() => {});
                              setCopiedPayAcct(true);
                              window.setTimeout(() => setCopiedPayAcct(false), 1800);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#D4AF37] text-[#0A0A0A] text-xs font-extrabold cursor-pointer"
                          >
                            {copiedPayAcct ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                            {copiedPayAcct ? 'Copied' : 'Copy Account'}
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#F5F5F5] dark:bg-[#1F1F1F] text-[10px] font-bold text-[#666666] dark:text-[#CCCCCC]">
                            <Lock className="h-3 w-3" /> Protected
                          </span>
                        )}
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div>
                          <span className="text-[10px] text-[#666666] dark:text-[#AAAAAA] block">Amount</span>
                          <span className="font-mono font-extrabold text-[#0A0A0A] dark:text-[#D4AF37]">
                            ₦{Math.round(finalTotal).toLocaleString('en-NG')}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-[#666666] dark:text-[#AAAAAA] block">Narration</span>
                          <span className="font-mono font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                            {displayOrderCode}
                          </span>
                        </div>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            const txt = buildCopyAllPaymentText({
                              orderCode: displayOrderCode,
                              bankName: vendorDirectBank.bankName,
                              accountName: vendorDirectBank.accountName,
                              accountNumber: vendorDirectBank.accountNumber,
                              amount: finalTotal,
                            });
                            void navigator.clipboard?.writeText(txt).catch(() => {});
                            setCopiedPayAll(true);
                            window.setTimeout(() => setCopiedPayAll(false), 2200);
                          }}
                          className="h-10 rounded-lg bg-[#0A0A0A] text-[#D4AF37] text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          {copiedPayAll ? <Check className="h-3.5 w-3.5 text-[#25D366]" /> : <Copy className="h-3.5 w-3.5" />}
                          {copiedPayAll ? 'COPIED ALL!' : 'COPY ALL FOR PAYMENT'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const info = getBankAppLaunchInfo(vendorDirectBank.bankName);
                            void navigator.clipboard?.writeText(`${vendorDirectBank.accountNumber} | ${displayOrderCode}`).catch(() => {});
                            setBankAppNotice(`Account ${vendorDirectBank.accountNumber} & ${displayOrderCode} copied. Opening ${info.bankShortName}...`);
                            launchBankAppDeepLink(vendorDirectBank.bankName);
                          }}
                          className="h-10 rounded-lg border-2 border-[#0A0A0A] dark:border-[#D4AF37] bg-[#FFFFFF] dark:bg-[#0A0A0A] text-[#0A0A0A] dark:text-[#FFFFFF] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          {getBankAppLaunchInfo(vendorDirectBank.bankName).label}
                        </button>
                      </div>
                      {bankAppNotice && (
                        <p className="text-[11px] font-bold text-[#15803D] dark:text-[#4ADE80]">{bankAppNotice}</p>
                      )}
                      <p className="text-[11px] font-bold text-[#7C2D12] dark:text-[#FDE68A] bg-[#FEF3C7] dark:bg-[#291E05] border border-[#D4AF37]/40 rounded-lg p-2">
                        Money goes directly to vendor&apos;s account — NOT EGO OLE SafePay. Put <span className="font-mono font-black">{displayOrderCode}</span> in Narration.
                      </p>

                      {/* Optional Receipt Upload */}
                      <div className="rounded-lg border border-dashed border-[#D4AF37] bg-[#FFFFFF] dark:bg-[#0A0A0A] p-3 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                            <ImagePlus className="h-4 w-4 text-[#D4AF37]" />
                            Upload transfer receipt (optional)
                          </span>
                          {receiptDataUrl && (
                            <button
                              type="button"
                              onClick={() => setReceiptDataUrl('')}
                              className="text-xs font-bold text-[#DC2626] inline-flex items-center gap-0.5 cursor-pointer"
                            >
                              <X className="h-3.5 w-3.5" /> Remove
                            </button>
                          )}
                        </div>
                        {receiptDataUrl ? (
                          <img
                            src={receiptDataUrl}
                            alt="Transfer receipt preview"
                            className="max-h-36 mx-auto object-contain rounded border border-[#E5E5E5]"
                          />
                        ) : (
                          <label className="flex items-center justify-center gap-2 h-9 rounded bg-[#F5F5F5] dark:bg-[#1A1A1A] text-xs font-bold cursor-pointer">
                            <Upload className="h-3.5 w-3.5 text-[#D4AF37]" />
                            <span>Tap to attach receipt screenshot</span>
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (!file) return;
                                if (!file.type.startsWith('image/')) {
                                  setOrderError('Please upload an image receipt.');
                                  return;
                                }
                                if (file.size > 4 * 1024 * 1024) {
                                  setOrderError('Receipt image must be smaller than 4MB.');
                                  return;
                                }
                                setOrderError('');
                                const reader = new FileReader();
                                reader.onload = () => {
                                  if (typeof reader.result === 'string') {
                                    setReceiptDataUrl(reader.result);
                                  }
                                };
                                reader.readAsDataURL(file);
                              }}
                            />
                          </label>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-xl border-2 border-[#DC2626]/60 bg-[#FEF2F2] dark:bg-[#2A0E0E] p-4 space-y-2.5 text-center">
                      <p className="text-sm font-extrabold text-[#DC2626] dark:text-[#FCA5A5]">
                        {VENDOR_MISSING_BANK_MSG}
                      </p>
                      <p className="text-xs text-[#7F1D1D] dark:text-[#FECACA]">
                        Direct Pay is blocked until this vendor adds their own bank account details.
                      </p>
                      {showSafePayOption && (
                        <Button
                          type="button"
                          onClick={() => handleSelectType('safe_pay')}
                          className="bg-[#16A34A] hover:bg-[#15803D] text-[#FFFFFF] font-extrabold"
                        >
                          Switch to EGO OLE SafePay
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Buyer Contact & Delivery Details */}
              <div className="pt-4 border-t border-[#F5F5F5] dark:border-[#333333] space-y-3">
                <p className="text-sm font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                  {isDeliveryOrder
                    ? 'Your Delivery Address & Contact Details'
                    : 'Your Pickup & Contact Details'}
                </p>

                {!isDeliveryOrder && (
                  <div className="rounded-lg border border-[#D4AF37]/50 bg-[#D4AF37]/10 px-3.5 py-2.5 text-xs font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]">
                    Pickup Location:{' '}
                    <span className="font-extrabold">
                      {deliveryConfig.pickupLocation || `${vendorTown}, ${deliveryConfig.vendorState}`}
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="checkout-buyer-name"
                      className="block text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF]"
                    >
                      Your Full Name *
                    </label>
                    <input
                      id="checkout-buyer-name"
                      type="text"
                      value={buyerName}
                      onChange={(e) => {
                        setBuyerName(e.target.value);
                        setOrderError('');
                      }}
                      placeholder="e.g. Chinedu Okafor"
                      className="w-full h-11 rounded-lg border border-[#333333]/30 dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#0A0A0A] px-3 text-sm font-medium text-[#0A0A0A] dark:text-[#FFFFFF] focus:border-[#D4AF37] focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="checkout-buyer-phone"
                      className="block text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF]"
                    >
                      Phone / WhatsApp Number *
                    </label>
                    <input
                      id="checkout-buyer-phone"
                      type="tel"
                      inputMode="tel"
                      value={buyerPhone}
                      onChange={(e) => {
                        setBuyerPhone(normalizePhone(e.target.value));
                        setOrderError('');
                      }}
                      placeholder="e.g. 0813 861 1234 or +234 813 861 1234"
                      className="w-full h-11 rounded-lg border border-[#333333]/30 dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#0A0A0A] px-3 text-sm font-mono font-medium text-[#0A0A0A] dark:text-[#FFFFFF] focus:border-[#D4AF37] focus:outline-none"
                    />
                  </div>
                </div>

                {isDeliveryOrder && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <label
                          htmlFor="checkout-buyer-state"
                          className="block text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF]"
                        >
                          Delivery State *
                        </label>
                        <select
                          id="checkout-buyer-state"
                          value={buyerState}
                          onChange={(e) => {
                            setBuyerState(e.target.value as SEState);
                            setOrderError('');
                          }}
                          className="w-full h-11 rounded-lg border border-[#333333]/30 dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#0A0A0A] px-3 text-sm font-medium text-[#0A0A0A] dark:text-[#FFFFFF] focus:border-[#D4AF37] focus:outline-none"
                        >
                          {SOUTH_EAST_STATES.map((st) => (
                            <option key={`buyer-state-${st}`} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-1.5">
                        <label
                          htmlFor="checkout-buyer-town"
                          className="block text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF]"
                        >
                          Delivery Town / City *
                        </label>
                        <input
                          id="checkout-buyer-town"
                          type="text"
                          value={buyerTown}
                          onChange={(e) => {
                            setBuyerTown(e.target.value);
                            setOrderError('');
                          }}
                          placeholder={`e.g. ${vendorTown}`}
                          className="w-full h-11 rounded-lg border border-[#333333]/30 dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#0A0A0A] px-3 text-sm font-medium text-[#0A0A0A] dark:text-[#FFFFFF] focus:border-[#D4AF37] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="checkout-buyer-address"
                        className="block text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF]"
                      >
                        Full Delivery Address *
                      </label>
                      <input
                        id="checkout-buyer-address"
                        type="text"
                        value={buyerAddress}
                        onChange={(e) => {
                          setBuyerAddress(e.target.value);
                          setOrderError('');
                        }}
                        placeholder="House number, street name, nearest bus stop / junction"
                        className="w-full h-11 rounded-lg border border-[#333333]/30 dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#0A0A0A] px-3 text-sm font-medium text-[#0A0A0A] dark:text-[#FFFFFF] focus:border-[#D4AF37] focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label
                    htmlFor="checkout-delivery-note"
                    className="block text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF]"
                  >
                    Rider / Timing Note (Optional)
                  </label>
                  <input
                    id="checkout-delivery-note"
                    type="text"
                    value={deliveryNote}
                    onChange={(e) => setDeliveryNote(e.target.value)}
                    placeholder="e.g. Call when reaching junction before 4pm"
                    className="w-full h-11 rounded-lg border border-[#333333]/30 dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#0A0A0A] px-3 text-sm font-medium text-[#0A0A0A] dark:text-[#FFFFFF] focus:border-[#D4AF37] focus:outline-none"
                  />
                </div>
              </div>
            </div>
          )}

          {orderError && (
            <div className="rounded-lg border border-red-600/40 bg-red-600/10 px-4 py-3 flex items-start gap-2.5 text-sm font-semibold text-red-700 dark:text-red-400">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{orderError}</span>
            </div>
          )}

          <Button
            type="button"
            size="lg"
            disabled={
              !isOnline ||
              !selectedType ||
              !isPriceLocked ||
              savingOrder ||
              paystackBusy ||
              orderSubmitted ||
              (selectedType === 'direct' && !vendorDirectBank)
            }
            onClick={handlePay}
            className="w-full"
          >
            {savingOrder || paystackBusy ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : !isOnline ? (
              <WifiOff className="h-4 w-4" />
            ) : (
              <ShieldCheck className="h-4 w-4" />
            )}
            {!isOnline
              ? 'Internet Required to Place Order'
              : savingOrder || paystackBusy
                ? 'Processing Order & Payment...'
                : orderSubmitted
                  ? `Order ${displayOrderCode} Placed`
                  : !isPriceLocked
                    ? 'Select Size Above First'
                    : !selectedType
                      ? 'Select Checkout Option Above'
                      : selectedType === 'safe_pay'
                        ? `Pay Safely via EGO OLE · ${formatNaira(finalTotal)}`
                        : selectedType === 'direct'
                          ? !vendorDirectBank
                            ? VENDOR_MISSING_BANK_MSG
                            : 'I Have Paid'
                          : `Lock Price & Save Order (${formatNaira(finalTotal)})`}
          </Button>
          {selectedType === 'direct' && vendorDirectBank && !orderSubmitted && (
            <p className="text-[11px] text-center text-[#666666] dark:text-[#AAAAAA]">
              Upload transfer receipt (optional)
            </p>
          )}

          {orderSubmitted && liveSavedOrder && selectedType && (() => {
            const unifiedPayState = getUnifiedOrderPaymentState(liveSavedOrder);
            const receiptWhatsAppHref = buildWhatsAppReceiptSupportUrl(liveSavedOrder);
            return (
            <div className="rounded-xl border-2 border-[#D4AF37] bg-[#FFFFFF] dark:bg-[#111111] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="inline-flex items-center gap-2 text-sm font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                  <CheckCircle2 className="h-5 w-5 text-[#16A34A]" />
                  <span>Order Saved! Order ID: {liveSavedOrder.orderCode}</span>
                </div>
                <span
                  className="font-mono text-xs font-extrabold px-2.5 py-1 rounded uppercase tracking-wide"
                  style={{
                    backgroundColor:
                      paystackStatus === 'verifying' ? '#EAB308' : unifiedPayState.badgeBg,
                    color:
                      paystackStatus === 'verifying' ? '#0A0A0A' : unifiedPayState.badgeText,
                  }}
                >
                  {paystackStatus === 'verifying' ? 'VERIFYING...' : unifiedPayState.badgeLabel}
                </span>
              </div>

              {liveSavedOrder.verificationCode && (
                <div className="rounded-lg bg-[#0A0A0A] px-3 py-2 flex flex-wrap items-center justify-between gap-2 border border-[#D4AF37]/50">
                  <div className="text-xs">
                    <span className="text-[#FFFFFF]/70 font-semibold">Verification Code: </span>
                    <span className="font-mono font-extrabold tracking-wider text-[#D4AF37]">
                      {liveSavedOrder.verificationCode}
                    </span>
                  </div>
                  <Link
                    to={`/verify/${encodeURIComponent(liveSavedOrder.orderCode || liveSavedOrder.id)}?code=${encodeURIComponent(liveSavedOrder.verificationCode)}`}
                    className="text-[11px] font-bold text-[#D4AF37] underline"
                  >
                    Verify Receipt
                  </Link>
                </div>
              )}

              {selectedType === 'safe_pay' && paystackNotice && (
                <p className="rounded-lg border border-[#D4AF37] bg-[#D4AF37]/10 px-3 py-2 text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                  {paystackNotice}
                </p>
              )}

              {/* View / Download Receipt & Retry Paystack */}
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  onClick={() => setReceiptModalOpen(true)}
                  className="bg-[#0A0A0A] hover:bg-[#1F1F1F] text-[#D4AF37] border border-[#D4AF37] font-extrabold text-xs"
                >
                  <FileCheck2 className="h-4 w-4" />
                  View / Download Receipt
                </Button>

                {paystackConfigured && unifiedPayState.showRetryPaystack && (
                  <Button
                    type="button"
                    disabled={paystackBusy || !isOnline}
                    onClick={() => void launchPaystackForOrder(liveSavedOrder)}
                    className="bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 font-extrabold text-xs"
                  >
                    {paystackBusy ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <ShieldCheck className="h-4 w-4" />
                    )}
                    {paystackBusy
                      ? 'Opening Paystack Checkout...'
                      : `Retry Paystack Payment (${formatNaira(liveSavedOrder.totalAmount)})`}
                  </Button>
                )}
              </div>

              {(paystackRef || liveSavedOrder.paymentReference) && (
                <p className="text-[11px] font-mono text-[#333333] dark:text-[#F5F5F5]/80">
                  Reference: {liveSavedOrder.paymentReference || paystackRef}
                </p>
              )}
              <p className="text-sm font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                {selectedType === 'safe_pay'
                  ? `Escrow Order — Total ${formatNaira(finalTotal)} (${unifiedPayState.methodLabel} · Secured by ${liveSavedOrder.escrowBankName || paymentSettings.bankName || 'Partner Bank'})`
                  : `Order Ready — Locked Total ${formatNaira(finalTotal)}`}
              </p>
              <p className="text-xs text-[#333333] dark:text-[#F5F5F5]/90">
                Delivery: {activeDeliveryChoice?.shortLabel} (
                {deliveryFee > 0 ? formatNaira(deliveryFee) : 'FREE'}) · {deliveryAddressSummary}
              </p>

              {selectedType === 'safe_pay' && (
                <EscrowProgressStepper order={liveSavedOrder} compact />
              )}

              {selectedType === 'safe_pay' ? (
                <div className="space-y-3">
                  {paymentMessagesEnabled && (
                    <div className="rounded-lg bg-[#0A0A0A] text-[#FFFFFF] p-3.5 border border-[#D4AF37]/50 space-y-2.5">
                      <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#D4AF37]">
                        Auto Safe Pay Notice to Vendor (Locked Message)
                      </p>
                      <p className="text-xs text-[#F5F5F5] leading-relaxed whitespace-pre-line">
                        {afterSafePayVendorMsg}
                      </p>
                      <a
                        href={afterSafePayVendorWhatsAppUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-lg bg-[#25D366] px-4 py-2.5 text-xs sm:text-sm font-extrabold text-[#FFFFFF] hover:bg-[#25D366]/90 transition-colors"
                      >
                        <MessageCircle className="h-4 w-4" />
                        Send Safe Pay Notice to {stall.stallName} on WhatsApp
                      </a>
                    </div>
                  )}

                  <a
                    href={receiptWhatsAppHref}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-lg bg-[#25D366] px-5 py-3 text-sm font-extrabold text-[#FFFFFF] hover:bg-[#20BD5A] transition-colors"
                  >
                    <MessageCircle className="h-4 w-4" />
                    Send Safe Pay Receipt to EGO OLE ({EGO_OLE_SUPPORT_PHONE_DISPLAY})
                  </a>

                  {/* Message 4 Delivery Confirmation & Dispute Release Controls — only when PAID */}
                  {unifiedPayState.isPaid && liveSavedOrder.deliveryStatus === 'delivered' && (
                    <div className="rounded-lg bg-[#0A0A0A] text-[#FFFFFF] p-3.5 border border-[#D4AF37] space-y-1">
                      <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#D4AF37]">
                        Delivery Alert from {stall.stallName}
                      </p>
                      <p className="text-xs text-[#F5F5F5] leading-relaxed">
                        {buildVendorMarkedDeliveredMessage({
                          orderId: liveSavedOrder.orderCode,
                          itemName: liveSavedOrder.itemName,
                          sizeLabel: liveSavedOrder.variantLabel || effectiveUnitLabel,
                          totalAmount: liveSavedOrder.totalAmount,
                          stallName: liveSavedOrder.stallName,
                        })}
                      </p>
                    </div>
                  )}

                  {unifiedPayState.isPaid &&
                    liveSavedOrder.deliveryStatus !== 'confirmed_by_buyer' &&
                    liveSavedOrder.deliveryStatus !== 'disputed' &&
                    liveSavedOrder.status !== 'cancelled' && (
                      <div className="rounded-lg border border-[#333333]/25 dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#0A0A0A] p-3.5 space-y-2.5">
                        <p className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                          Once you receive your item, confirm delivery to release funds to {stall.stallName}:
                        </p>
                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            type="button"
                            size="sm"
                            disabled={deliveryActionBusy}
                            onClick={async () => {
                              setOrderError('');
                              setDeliveryActionBusy(true);
                              try {
                                await buyerConfirmDelivery(liveSavedOrder.id);
                                setDisputeOpen(false);
                              } catch (err) {
                                setOrderError(
                                  err instanceof Error
                                    ? err.message
                                    : 'Unable to confirm delivery right now.'
                                );
                              } finally {
                                setDeliveryActionBusy(false);
                              }
                            }}
                            className="bg-[#16A34A] hover:bg-[#16A34A]/90 text-[#FFFFFF] font-extrabold text-xs"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            CONFIRM DELIVERY
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={deliveryActionBusy}
                            onClick={() => {
                              setOrderError('');
                              setDisputeOpen((prev) => !prev);
                            }}
                            className="border-[#DC2626] text-[#DC2626] dark:text-[#F87171] hover:bg-[#DC2626]/10 font-extrabold text-xs"
                          >
                            <AlertTriangle className="h-3.5 w-3.5" />
                            NOT DELIVERED / ISSUE
                          </Button>
                        </div>

                        {disputeOpen && (
                          <div className="space-y-2 pt-1">
                            <input
                              type="text"
                              value={disputeReasonText}
                              onChange={(e) => setDisputeReasonText(e.target.value)}
                              placeholder="Describe issue (e.g. Not delivered / wrong item)"
                              className="w-full h-10 rounded-lg border border-[#DC2626]/40 bg-[#F5F5F5] dark:bg-[#111111] px-3 text-xs font-medium text-[#0A0A0A] dark:text-[#FFFFFF] focus:border-[#D4AF37] focus:outline-none"
                            />
                            <Button
                              type="button"
                              size="sm"
                              disabled={deliveryActionBusy}
                              onClick={async () => {
                                if (!disputeReasonText.trim()) {
                                  setOrderError('Please enter the delivery issue reason first.');
                                  return;
                                }
                                setOrderError('');
                                setDeliveryActionBusy(true);
                                try {
                                  await buyerReportOrderIssue(
                                    liveSavedOrder.id,
                                    disputeReasonText.trim()
                                  );
                                  setDisputeOpen(false);
                                  setDisputeReasonText('');
                                } catch (err) {
                                  setOrderError(
                                    err instanceof Error
                                      ? err.message
                                      : 'Unable to open dispute right now.'
                                  );
                                } finally {
                                  setDeliveryActionBusy(false);
                                }
                              }}
                              className="bg-[#DC2626] hover:bg-[#DC2626]/90 text-[#FFFFFF] font-extrabold text-xs"
                            >
                              Submit Issue &amp; Keep Funds On Hold
                            </Button>
                          </div>
                        )}
                      </div>
                    )}

                  {liveSavedOrder.deliveryStatus === 'confirmed_by_buyer' && (() => {
                    const releaseMsg = buildBuyerConfirmedDeliveryMessage({
                      orderId: liveSavedOrder.orderCode,
                      totalAmount: liveSavedOrder.totalAmount,
                    });
                    return (
                      <div className="rounded-lg bg-[#0A0A0A] text-[#FFFFFF] p-3.5 border border-[#16A34A] space-y-2">
                        <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#25D366]">
                          Delivery Confirmed — EGO OLE Will Release Payment
                        </p>
                        <p className="text-xs text-[#F5F5F5] leading-relaxed">{releaseMsg}</p>
                        <div className="flex flex-wrap items-center gap-2">
                          {paymentMessagesEnabled && (
                            <a
                              href={formatWhatsAppUrl(stall.phone, releaseMsg)}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#25D366] hover:bg-[#25D366]/90 text-[#FFFFFF] text-xs font-extrabold"
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                              Send Release Notice to Vendor
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              if (typeof navigator !== 'undefined' && navigator.clipboard) {
                                void navigator.clipboard.writeText(releaseMsg);
                                setCopiedMsg4b(true);
                                window.setTimeout(() => setCopiedMsg4b(false), 2000);
                              }
                            }}
                            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-[#D4AF37] text-[#D4AF37] text-xs font-bold cursor-pointer"
                          >
                            <Copy className="h-3.5 w-3.5" />
                            {copiedMsg4b ? 'Copied!' : 'Copy'}
                          </button>
                        </div>
                      </div>
                    );
                  })()}

                  {liveSavedOrder.deliveryStatus === 'disputed' && (() => {
                    const disputeAlert = buildBuyerDisputeMessage({
                      orderId: liveSavedOrder.orderCode,
                      itemName: liveSavedOrder.itemName,
                      sizeLabel: liveSavedOrder.variantLabel || effectiveUnitLabel,
                      totalAmount: liveSavedOrder.totalAmount,
                      stallName: liveSavedOrder.stallName,
                      reason: liveSavedOrder.disputeReason,
                    });
                    return (
                      <div className="rounded-lg border-2 border-[#DC2626] bg-[#DC2626]/10 p-3.5 space-y-2">
                        <p className="text-xs font-extrabold text-[#DC2626] dark:text-[#FCA5A5]">
                          Dispute Opened — Funds Stay ON HOLD (Admin Alerted)
                        </p>
                        <p className="text-xs text-[#0A0A0A] dark:text-[#F5F5F5]">{disputeAlert}</p>
                        <a
                          href={`https://wa.me/${EGO_OLE_SUPPORT_WA}?text=${encodeURIComponent(disputeAlert)}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#0A0A0A] dark:bg-[#D4AF37] text-[#FFFFFF] dark:text-[#0A0A0A] text-xs font-extrabold"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          Alert EGO OLE Admin on WhatsApp
                        </a>
                      </div>
                    );
                  })()}
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    onClick={() => setReceiptModalOpen(true)}
                    className="bg-[#0A0A0A] hover:bg-[#1F1F1F] text-[#D4AF37] border border-[#D4AF37] font-extrabold text-xs"
                  >
                    <FileCheck2 className="h-4 w-4" />
                    View / Download Receipt
                  </Button>
                  <a
                    href={receiptWhatsAppHref}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-lg bg-[#25D366] px-4 py-2.5 text-xs sm:text-sm font-extrabold text-[#FFFFFF] hover:bg-[#20BD5A] transition-colors"
                  >
                    <MessageCircle className="h-4 w-4" />
                    Send Direct Pay Receipt to EGO OLE ({EGO_OLE_SUPPORT_PHONE_DISPLAY})
                  </a>
                  {paymentMessagesEnabled && (
                    <a
                      href={whatsappVendorInterestedUrl}
                      target="_blank"
                      rel="noreferrer"
                      onClick={handleWhatsAppInterestedClick}
                      className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-lg bg-[#0A0A0A] px-4 py-2.5 text-xs sm:text-sm font-bold text-[#FFFFFF] hover:bg-[#1F1F1F] transition-colors"
                    >
                      <MessageCircle className="h-4 w-4" />
                      Send Locked Order to {stall.vendorName} on WhatsApp
                    </a>
                  )}
                </div>
              )}
            </div>
            );
          })()}
        </Card>
      )}

      <OrderReceiptModal
        order={liveSavedOrder || null}
        isOpen={receiptModalOpen && Boolean(liveSavedOrder)}
        onClose={() => setReceiptModalOpen(false)}
        onVerificationCodeIssued={attachOrderVerificationCode}
      />
    </div>
  );
};
