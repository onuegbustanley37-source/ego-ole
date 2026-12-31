import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  FileCheck2,
  ImagePlus,
  Landmark,
  MessageCircle,
  Minus,
  Plus,
  RefreshCw,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import { useMarket } from '../context/MarketContext';
import {
  getAvailableDeliveryOptions,
  getEffectiveVendorTown,
  SOUTH_EAST_STATES,
} from '../lib/deliveryUtils';
import {
  buildCopyAllPaymentText,
  resolveVendorDirectPayBank,
  VENDOR_MISSING_BANK_MSG,
} from '../lib/bankUtils';
import { generateEgoOrderId } from '../lib/orderSnapshot';
import {
  isValidNigerianPhone,
  normalizePhone,
  PHONE_VALIDATION_ERROR,
} from '../lib/phoneAuth';
import { formatNaira, formatWhatsAppUrl, getStoreDisplayInfo } from '../lib/utils';
import { getDerivedPaymentControls } from '../lib/vendorPlans';
import {
  Order,
  OrderDeliveryType,
  ProductPriceVariant,
  SEState,
  Stall,
  StallItem,
} from '../types/market';
import { OrderReceiptModal } from './OrderReceiptModal';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './ui/dialog';

interface DirectPayModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  stall: Stall;
  item: StallItem;
  initialQty?: number;
  selectedVariant?: ProductPriceVariant | null;
}

const SAVE_FAILED_RETRY_MSG = 'Order could not be saved. Please tap Retry.';

function toFriendlySaveError(err: unknown): string {
  const msg = err instanceof Error ? err.message.trim() : '';
  if (!msg) return SAVE_FAILED_RETRY_MSG;
  if (
    /supabase|row-level security|rls|42501|pgrst|postgres|sql|deliveries|table orders|storage error|failed to fetch|network|timeout|timed out|unavailable|500|502|503/i.test(
      msg
    )
  ) {
    return SAVE_FAILED_RETRY_MSG;
  }
  return msg;
}

function compressReceiptImage(dataUrl: string): Promise<string> {
  return new Promise((resolve) => {
    if (dataUrl.length <= 280_000 || typeof Image === 'undefined') {
      resolve(dataUrl);
      return;
    }
    const img = new Image();
    img.onload = () => {
      try {
        const maxDim = 1200;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.max(1, Math.round(width * ratio));
          height = Math.max(1, Math.round(height * ratio));
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        let compressed = '';
        try {
          const webpUrl = canvas.toDataURL('image/webp', 0.75);
          if (webpUrl.startsWith('data:image/webp')) {
            compressed = webpUrl;
          }
        } catch {
          // fallback to JPEG below
        }
        if (!compressed) {
          compressed = canvas.toDataURL('image/jpeg', 0.75);
        }
        resolve(compressed && compressed.length < dataUrl.length ? compressed : dataUrl);
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

export const DirectPayModal: React.FC<DirectPayModalProps> = ({
  open,
  onOpenChange,
  stall,
  item,
  initialQty = 1,
  selectedVariant,
}) => {
  const {
    paymentSettings,
    createOrder,
    uploadDirectPayReceipt,
    attachOrderVerificationCode,
    currentVendor,
    currentBuyer,
    user,
    vendors,
    activeActorId,
  } = useMarket();
  const deliveryOptions = useMemo(() => getAvailableDeliveryOptions(stall), [stall]);
  const scrollBodyRef = useRef<HTMLDivElement | null>(null);
  const prevModalItemKeyRef = useRef<string>(`${stall.id}::${item.id}`);

  const accountBuyerName = (
    currentBuyer?.name ||
    currentVendor?.brandName ||
    user?.displayName ||
    ''
  ).trim();
  const accountBuyerPhone = (
    currentBuyer?.phone ||
    currentVendor?.phone ||
    user?.phone ||
    ''
  ).trim();

  const [qty, setQty] = useState(Math.max(1, initialQty));
  const [deliveryType, setDeliveryType] = useState<OrderDeliveryType>(
    () => deliveryOptions[0]?.type || 'pickup'
  );
  const [buyerName, setBuyerName] = useState(() => accountBuyerName);
  const [buyerPhone, setBuyerPhone] = useState(() => accountBuyerPhone);
  const [buyerState, setBuyerState] = useState<SEState>(stall.state || 'Anambra');
  const [buyerTown, setBuyerTown] = useState('');
  const [buyerAddress, setBuyerAddress] = useState('');
  const [orderCode, setOrderCode] = useState(() => generateEgoOrderId());
  const [revealed, setRevealed] = useState(false);
  const [receiptDataUrl, setReceiptDataUrl] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'failed' | 'offline'>('idle');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [paidSubmitted, setPaidSubmitted] = useState(false);
  const [receiptModalOpen, setReceiptModalOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [canRetry, setCanRetry] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const [copiedAcct, setCopiedAcct] = useState(false);
  const [copiedAll, setCopiedAll] = useState(false);
  const [createdOrder, setCreatedOrder] = useState<Order | null>(null);

  // Prefill buyer name and phone cleanly from logged-in account whenever modal opens or auth updates
  useEffect(() => {
    if (!open) return;
    if (accountBuyerName) {
      setBuyerName((prev) => prev || accountBuyerName);
    }
    if (accountBuyerPhone) {
      setBuyerPhone((prev) => prev || accountBuyerPhone);
    }
  }, [open, accountBuyerName, accountBuyerPhone]);

  // Reset only when switching to a different product/stall; never regenerate Order ID on qty/edit/retry
  useEffect(() => {
    const key = `${stall.id}::${item.id}`;
    if (prevModalItemKeyRef.current !== key) {
      prevModalItemKeyRef.current = key;
      setQty(Math.max(1, initialQty));
      setBuyerState(stall.state || 'Anambra');
      setCreatedOrder(null);
      setRevealed(false);
      setPaidSubmitted(false);
      setReceiptDataUrl('');
      setSaveStatus('idle');
      setSaveError(null);
      setError(null);
      setCanRetry(false);
      setOrderCode(generateEgoOrderId());
    } else if (open && !revealed) {
      setQty(Math.max(1, initialQty));
    }
  }, [open, revealed, stall.id, stall.state, item.id, initialQty]);

  const unitPrice = selectedVariant ? selectedVariant.price : item.price;
  const activeDelivery =
    deliveryOptions.find((d) => d.type === deliveryType) || deliveryOptions[0];
  const deliveryFee = activeDelivery?.fee || 0;
  const subtotal = unitPrice * qty;
  const totalAmount = subtotal + deliveryFee;

  const paymentControls = getDerivedPaymentControls(paymentSettings);
  const showWhatsAppOrder = paymentControls.showWhatsApp;
  const showVendorAccountToBuyer = paymentControls.showVendorAccountToBuyer;
  const showDigitalReceipt = paymentControls.showDigitalReceipt;
  const sendReceiptToWhatsApp = paymentControls.sendReceiptToWhatsApp;

  const ownerVendor = useMemo(
    () => vendors.find((v) => v.id === stall.vendorId || v.id === stall.ownerId) || null,
    [vendors, stall.vendorId, stall.ownerId]
  );
  const vendorBank = useMemo(
    () => resolveVendorDirectPayBank(stall, ownerVendor, paymentSettings.accountNumber),
    [stall, ownerVendor, paymentSettings.accountNumber]
  );
  const bankName = vendorBank?.bankName || '';
  const accountNumber = vendorBank?.accountNumber || '';
  const accountName = vendorBank?.accountName || '';

  const payStoreDisp = getStoreDisplayInfo({
    realName: stall.vendorName,
    brandName: stall.brandName || stall.stallName,
    stallName: stall.stallName,
  });
  const vendorDisplayName = payStoreDisp.mainName;
  const lockedWaText = `Hello ${vendorDisplayName}, I want to order ${item.itemName} for ${formatNaira(
    totalAmount
  )} from EGO OLE (Order ID: ${orderCode}${qty > 1 ? `, Qty: ${qty}` : ''})`;

  const copyAllPayload = useMemo(
    () =>
      vendorBank
        ? buildCopyAllPaymentText({
            orderCode,
            bankName,
            accountName,
            accountNumber,
            amount: totalAmount,
          })
        : '',
    [vendorBank, orderCode, bankName, accountName, accountNumber, totalAmount]
  );

  const handleInputFocusScroll = (
    e: React.FocusEvent<HTMLInputElement | HTMLSelectElement>
  ) => {
    const el = e.currentTarget;
    window.setTimeout(() => {
      try {
        el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      } catch {
        // ignore
      }
    }, 150);
  };

  const handleCopyText = async (val: string, kind: 'id' | 'acct' | 'all') => {
    try {
      await navigator.clipboard.writeText(val);
      if (kind === 'id') {
        setCopiedId(true);
        window.setTimeout(() => setCopiedId(false), 2000);
      } else if (kind === 'acct') {
        setCopiedAcct(true);
        window.setTimeout(() => setCopiedAcct(false), 2000);
      } else {
        setCopiedAll(true);
        window.setTimeout(() => setCopiedAll(false), 2200);
      }
    } catch {
      // ignore
    }
  };

  const handleReceiptUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setCanRetry(false);
      setError('Please select a clear image screenshot of your transfer receipt.');
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      setCanRetry(false);
      setError('Receipt image must be smaller than 6MB.');
      return;
    }
    setError(null);
    setCanRetry(false);
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result === 'string') {
        const compressed = await compressReceiptImage(reader.result);
        setReceiptDataUrl(compressed);
      }
    };
    reader.readAsDataURL(file);
  };

  const runBackgroundSave = async (targetOrder: Order): Promise<Order | null> => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setSaveStatus('offline');
      setSaveError('You appear offline. Account details shown below — reconnect and tap Retry to save order.');
      return null;
    }

    setSaveStatus('saving');
    setSaveError(null);
    try {
      const effectiveItem: StallItem = selectedVariant
        ? { ...item, price: selectedVariant.price, unit: selectedVariant.label }
        : item;
      const saved = await createOrder({
        stall,
        item: effectiveItem,
        productImageUrl: item.photo || item.extraPhotos?.[0] || '',
        quantity: targetOrder.quantity,
        paymentType: 'direct',
        buyerName: targetOrder.buyerName,
        buyerPhone: targetOrder.buyerPhone,
        deliveryType: targetOrder.deliveryType,
        deliveryFee: targetOrder.deliveryFee,
        deliveryOption: targetOrder.deliveryOption,
        buyerState: targetOrder.buyerState as SEState | undefined,
        buyerTown: targetOrder.buyerTown,
        buyerAddress: targetOrder.buyerAddress,
        orderCode: targetOrder.orderCode,
        variantLabel: targetOrder.variantLabel,
        priceStatus: 'confirmed',
        directPayStatus: 'awaiting_transfer',
        snapshotTimestamp: targetOrder.snapshotTimestamp,
      });
      setCreatedOrder(saved);
      setSaveStatus('saved');
      setSaveError(null);
      return saved;
    } catch (err) {
      setSaveStatus(
        typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'failed'
      );
      setSaveError(toFriendlySaveError(err));
      return null;
    }
  };

  const handleRevealAccount = () => {
    setError(null);
    setCanRetry(false);
    if (!showVendorAccountToBuyer) {
      setError(
        'Direct bank transfer account details are currently disabled by Admin. Please use WhatsApp Order.'
      );
      return;
    }
    if (!vendorBank) {
      setError(VENDOR_MISSING_BANK_MSG);
      return;
    }
    if (!buyerName.trim()) {
      setError('Please enter your name so the vendor knows who paid.');
      return;
    }
    const normalizedBuyerPhone = normalizePhone(buyerPhone);
    if (!isValidNigerianPhone(normalizedBuyerPhone)) {
      setError(PHONE_VALIDATION_ERROR);
      return;
    }

    // Build order immediately with the single locked orderCode and reveal vendor bank details instantly
    const nowMs = Date.now();
    const resolvedProdImg = (item.photo || item.extraPhotos?.[0] || '').trim() || undefined;
    const optimisticOrder: Order = {
      id: `ord_${orderCode}`,
      orderCode,
      stallId: stall.id,
      stallName: stall.stallName,
      vendorName: stall.vendorName,
      vendorPhone: stall.phone || ownerVendor?.phone || '',
      vendorOwnerId: stall.ownerId,
      vendorState: stall.state,
      vendorTown: getEffectiveVendorTown(stall),
      stallItemId: item.id,
      itemId: item.itemId,
      itemName: item.itemName,
      productImageUrl: resolvedProdImg,
      unit: selectedVariant ? selectedVariant.label : item.unit,
      variantLabel: selectedVariant?.label,
      quantity: qty,
      unitPrice,
      productPrice: subtotal,
      deliveryType,
      deliveryFee,
      safePayFee: 0,
      totalAmount,
      paymentType: 'direct',
      buyerName: buyerName.trim(),
      buyerPhone: normalizedBuyerPhone,
      ...(accountBuyerPhone ? { buyerAccountPhone: normalizePhone(accountBuyerPhone) } : {}),
      buyerState: deliveryType === 'pickup' ? stall.state : buyerState,
      buyerTown: buyerTown.trim() || undefined,
      buyerAddress: buyerAddress.trim() || undefined,
      deliveryNote: '',
      buyerOwnerId: activeActorId || 'guest',
      status: 'pending',
      priceStatus: 'confirmed',
      deliveryOption: activeDelivery?.shortLabel || 'Pickup FREE',
      deliveryStatus: 'preparing',
      escrowStatus: 'not_applicable',
      snapshotTimestamp: nowMs,
      directPayStatus: 'awaiting_transfer',
    };

    setCreatedOrder(optimisticOrder);
    setRevealed(true);
    void runBackgroundSave(optimisticOrder);
  };

  const handleConfirmBuyerPaid = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!createdOrder) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setCanRetry(true);
      setError('You appear offline. Reconnect and tap Retry.');
      return;
    }

    setSubmitting(true);
    setError(null);
    setCanRetry(false);
    try {
      if (saveStatus !== 'saved') {
        const saved = await runBackgroundSave(createdOrder);
        if (!saved) {
          setCanRetry(true);
          setError(SAVE_FAILED_RETRY_MSG);
          return;
        }
      }
      const updated = await uploadDirectPayReceipt({
        orderCode: createdOrder.orderCode,
        receiptImageUrl: receiptDataUrl || undefined,
      });
      setCreatedOrder(updated);
      setPaidSubmitted(true);
      if (showDigitalReceipt) {
        setReceiptModalOpen(true);
      }
    } catch (err) {
      setCanRetry(true);
      setError(toFriendlySaveError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const resetAndClose = (nextOpen: boolean) => {
    if (!nextOpen) {
      setCreatedOrder(null);
      setRevealed(false);
      setPaidSubmitted(false);
      setReceiptModalOpen(false);
      setReceiptDataUrl('');
      setSaveStatus('idle');
      setSaveError(null);
      setOrderCode(generateEgoOrderId());
      setError(null);
      setCanRetry(false);
    }
    onOpenChange(nextOpen);
  };

  const activeOrderCode = createdOrder?.orderCode || orderCode;
  const activeTotalAmount = createdOrder?.totalAmount ?? totalAmount;
  const whatsAppHref = formatWhatsAppUrl(
    stall.phone,
    createdOrder
      ? `Hello ${vendorDisplayName}, I have placed Direct Pay order ${createdOrder.orderCode} for ${item.itemName} (${formatNaira(
          createdOrder.totalAmount
        )}) on EGO OLE. Please confirm my bank transfer before releasing goods.`
      : lockedWaText
  );

  return (
    <>
      <Dialog open={open} onOpenChange={resetAndClose}>
        <DialogContent className="!flex !flex-col gap-0 p-0 overflow-hidden bg-[#FFFFFF] text-[#0A0A0A] border-2 border-[#16A34A] w-[calc(100%-1rem)] sm:w-[calc(100%-2rem)] max-w-lg max-h-[94dvh]">
          {/* EGO OLE Green & Gold Header */}
          <div className="shrink-0 bg-[#14532D] text-[#FFFFFF] px-3.5 py-2 pr-14 border-b-2 border-[#D4AF37]">
            <DialogHeader className="space-y-0.5 pr-0">
              <DialogTitle className="text-[#D4AF37] text-sm sm:text-base font-extrabold flex items-center gap-1.5 leading-tight">
                <Landmark className="h-4 w-4 shrink-0" />
                <span>PAY DIRECT TO VENDOR</span>
              </DialogTitle>
              <DialogDescription className="text-[11px] text-[#FFFFFF]/90 leading-tight">
                Pay vendor directly · Order ID:{' '}
                <span className="font-mono font-extrabold text-[#FFFFFF]">{activeOrderCode}</span>
              </DialogDescription>
            </DialogHeader>
          </div>

          {/* Crisp White Scrollable Body */}
          <div
            ref={scrollBodyRef}
            className="flex-1 min-h-0 overflow-y-auto bg-[#FFFFFF] text-[#0A0A0A] px-3 py-2 space-y-2"
          >
            {/* Compact Light Yellow Warning Box */}
            <div
              role="alert"
              className="rounded-lg border border-[#EAB308] bg-[#FEF9C3] px-2.5 py-1.5 text-[11px] leading-tight font-bold text-[#1F2937] flex items-center gap-1.5"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-[#854D0E] shrink-0" />
              <span className="line-clamp-2">
                EGO OLE will never ask for your bank PIN, OTP, or password.
              </span>
            </div>

            {!showVendorAccountToBuyer ? (
              <div className="rounded-xl border border-[#DC2626] bg-[#FEF2F2] p-3 space-y-1.5 text-center">
                <p className="text-xs font-extrabold text-[#991B1B]">
                  Direct Bank Transfers Temporarily Disabled by Admin
                </p>
                <p className="text-[11px] text-[#7F1D1D]">
                  Vendor account details cannot be revealed at this time. Please use WhatsApp Order instead.
                </p>
              </div>
            ) : createdOrder && revealed ? (
              <div className="space-y-2">
                {/* Honest Order Save Status Strip (Only shows Saved! after Supabase persists) */}
                <div
                  className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 ${
                    saveStatus === 'saved'
                      ? 'border-[#16A34A] bg-[#FFFFFF]'
                      : saveStatus === 'failed' || saveStatus === 'offline'
                        ? 'border-[#DC2626]/60 bg-[#FEF2F2]'
                        : 'border-[#EAB308] bg-[#FEFCE8]'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {saveStatus === 'saved' ? (
                      <CheckCircle2 className="h-4 w-4 text-[#16A34A] shrink-0" />
                    ) : (
                      <Clock className="h-4 w-4 text-[#B45309] shrink-0" />
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-[#0A0A0A] leading-tight">
                        {saveStatus === 'saved'
                          ? 'Order Generated & Saved!'
                          : saveStatus === 'failed' || saveStatus === 'offline'
                            ? saveError || SAVE_FAILED_RETRY_MSG
                            : 'Order ID Generated · Saving order...'}
                      </p>
                      <p className="text-[10px] text-[#4B5563] leading-tight truncate">
                        Pay directly to {vendorDisplayName}
                      </p>
                    </div>
                  </div>
                  {saveStatus === 'failed' || saveStatus === 'offline' ? (
                    <button
                      type="button"
                      onClick={() => void runBackgroundSave(createdOrder)}
                      className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#16A34A] text-[#FFFFFF] text-[11px] font-extrabold cursor-pointer"
                    >
                      <RefreshCw className="h-3 w-3" />
                      Retry
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleCopyText(createdOrder.orderCode, 'id')}
                      className="shrink-0 inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-[#F9FAFB] border border-[#D4AF37] font-mono text-xs font-extrabold text-[#0A0A0A] cursor-pointer"
                    >
                      <span>{createdOrder.orderCode}</span>
                      {copiedId ? (
                        <Check className="h-3.5 w-3.5 text-[#16A34A]" />
                      ) : (
                        <Copy className="h-3.5 w-3.5 text-[#14532D]" />
                      )}
                    </button>
                  )}
                </div>

                {/* Clean White Vendor Bank Details Card */}
                {vendorBank && (
                  <div className="rounded-xl border-2 border-[#D4AF37] bg-[#FFFFFF] p-2.5 space-y-1.5 text-left">
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="min-w-0">
                        <span className="text-[10px] font-semibold text-[#4B5563] block leading-tight">
                          Bank
                        </span>
                        <span className="font-extrabold text-[#0A0A0A] text-xs leading-tight block truncate">
                          {bankName}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <span className="text-[10px] font-semibold text-[#4B5563] block leading-tight">
                          Account Name
                        </span>
                        <span className="font-extrabold text-[#0A0A0A] text-xs leading-tight block truncate">
                          {accountName}
                        </span>
                      </div>
                    </div>

                    {/* Account Number + Copy Account Number Button */}
                    <div className="flex items-center justify-between gap-2 rounded-lg bg-[#F9FAFB] border border-[#D1D5DB] px-2.5 py-1.5">
                      <div className="min-w-0">
                        <span className="text-[10px] font-semibold text-[#4B5563] block leading-tight">
                          Account Number
                        </span>
                        <span className="font-mono text-sm sm:text-base font-extrabold text-[#0A0A0A] leading-tight">
                          {accountNumber}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleCopyText(accountNumber, 'acct')}
                        className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#FFFFFF] border border-[#16A34A] text-[11px] font-extrabold text-[#14532D] hover:bg-[#F0FDF4] cursor-pointer"
                      >
                        {copiedAcct ? (
                          <Check className="h-3 w-3 text-[#16A34A]" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        {copiedAcct ? 'Copied Account' : 'Copy Account Number'}
                      </button>
                    </div>

                    {/* Amount (Bold & Clear) + Narration */}
                    <div className="grid grid-cols-2 gap-2 text-xs pt-0.5">
                      <div>
                        <span className="text-[10px] font-semibold text-[#4B5563] block leading-tight">
                          Amount to Transfer
                        </span>
                        <span className="font-mono text-base sm:text-lg font-extrabold text-[#0A0A0A] leading-tight">
                          ₦{Math.round(activeTotalAmount).toLocaleString('en-NG')}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] font-semibold text-[#4B5563] block leading-tight">
                          Narration (Required)
                        </span>
                        <span className="font-mono text-xs sm:text-sm font-extrabold text-[#0A0A0A] leading-tight">
                          {createdOrder.orderCode}
                        </span>
                      </div>
                    </div>

                    {/* Copy All Payment Details Button */}
                    <button
                      type="button"
                      onClick={() => void handleCopyText(copyAllPayload, 'all')}
                      className="w-full h-8 px-2.5 rounded-lg border border-[#16A34A] bg-[#FFFFFF] hover:bg-[#F0FDF4] text-[#14532D] text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      {copiedAll ? (
                        <Check className="h-3.5 w-3.5 text-[#16A34A] shrink-0" />
                      ) : (
                        <Copy className="h-3.5 w-3.5 shrink-0" />
                      )}
                      <span>{copiedAll ? 'Copied All Payment Details!' : 'Copy All Payment Details'}</span>
                    </button>

                    <p className="text-[11px] font-semibold text-[#374151] leading-snug">
                      Open your bank app and transfer to the account above. Use Order ID as narration.
                    </p>
                  </div>
                )}

                {/* Compact Upload Transfer Receipt Box (Optional) */}
                <form id="direct-pay-confirm-form" onSubmit={handleConfirmBuyerPaid} className="space-y-1.5">
                  <div className="rounded-lg border border-dashed border-[#D4AF37] bg-[#FFFFFF] px-2.5 py-1.5 space-y-1 text-left">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#0A0A0A]">
                        <ImagePlus className="h-3.5 w-3.5 text-[#16A34A] shrink-0" />
                        Upload transfer receipt (optional)
                      </span>
                      {receiptDataUrl && (
                        <button
                          type="button"
                          onClick={() => setReceiptDataUrl('')}
                          className="text-[11px] font-bold text-[#DC2626] inline-flex items-center gap-0.5 cursor-pointer"
                        >
                          <X className="h-3 w-3" /> Remove
                        </button>
                      )}
                    </div>
                    {receiptDataUrl ? (
                      <img
                        src={receiptDataUrl}
                        alt="Receipt preview"
                        className="max-h-14 mx-auto object-contain rounded border border-[#E5E7EB]"
                      />
                    ) : (
                      <label className="flex items-center justify-center gap-1.5 h-8 rounded-md bg-[#F9FAFB] hover:bg-[#F3F4F6] border border-[#E5E7EB] text-[11px] font-bold text-[#1F2937] cursor-pointer">
                        <Upload className="h-3 w-3 text-[#16A34A]" />
                        <span>Tap to attach transfer receipt</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleReceiptUpload}
                          className="hidden"
                        />
                      </label>
                    )}
                  </div>

                  {error && (
                    <div
                      role="alert"
                      className="rounded-lg border border-[#DC2626]/40 bg-[#FEF2F2] px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px] font-bold text-[#B91C1C]"
                    >
                      <span>{error}</span>
                      {canRetry && (
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => void handleConfirmBuyerPaid()}
                          className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#16A34A] text-[#FFFFFF] text-[11px] font-extrabold cursor-pointer disabled:opacity-50"
                        >
                          <RefreshCw className="h-3 w-3" />
                          Retry
                        </button>
                      )}
                    </div>
                  )}

                  {(paidSubmitted || createdOrder.directPayStatus === 'receipt_uploaded' || createdOrder.receiptImageUrl) && (
                    <div className="rounded-lg border border-[#16A34A] bg-[#F0FDF4] px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px] font-bold text-[#14532D]">
                      <span className="leading-tight">
                        Status: AWAITING VENDOR CONFIRMATION
                      </span>
                      {showDigitalReceipt && (
                        <button
                          type="button"
                          onClick={() => setReceiptModalOpen(true)}
                          className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded bg-[#16A34A] text-[#FFFFFF] text-[10px] font-extrabold cursor-pointer"
                        >
                          <FileCheck2 className="h-3 w-3" />
                          View Receipt
                        </button>
                      )}
                    </div>
                  )}
                </form>
              </div>
            ) : (
              <div className="space-y-2">
                {/* Compact Product + Qty + Delivery Summary on Clean White */}
                <div className="rounded-xl border border-[#D4AF37] p-2.5 space-y-2 bg-[#FFFFFF]">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-extrabold text-[#0A0A0A] truncate">
                        {item.itemName}
                        {selectedVariant ? ` (${selectedVariant.label})` : ''}
                      </p>
                      <p className="text-[11px] text-[#4B5563] truncate">
                        {formatNaira(unitPrice)} each · {payStoreDisp.mainName}
                      </p>
                    </div>
                    <div className="shrink-0 inline-flex items-center gap-1.5 rounded-lg border border-[#D1D5DB] bg-[#FFFFFF] px-1 py-0.5">
                      <button
                        type="button"
                        onClick={() => setQty((q) => Math.max(1, q - 1))}
                        className="h-6 w-6 rounded flex items-center justify-center hover:bg-[#F3F4F6] text-[#0A0A0A] cursor-pointer"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="font-mono text-xs font-extrabold min-w-[1.25rem] text-center text-[#0A0A0A]">
                        {qty}
                      </span>
                      <button
                        type="button"
                        onClick={() => setQty((q) => q + 1)}
                        className="h-6 w-6 rounded flex items-center justify-center hover:bg-[#F3F4F6] text-[#0A0A0A] cursor-pointer"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] font-extrabold uppercase tracking-wider text-[#4B5563] block">
                      Delivery / Pickup Option
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      {deliveryOptions.map((opt) => {
                        const active = opt.type === deliveryType;
                        return (
                          <button
                            key={opt.type}
                            type="button"
                            onClick={() => setDeliveryType(opt.type)}
                            className={`px-2 py-1 rounded-lg border text-left text-[11px] font-bold transition-colors cursor-pointer ${
                              active
                                ? 'border-[#16A34A] bg-[#F0FDF4] text-[#0A0A0A]'
                                : 'border-[#D1D5DB] bg-[#FFFFFF] text-[#374151]'
                            }`}
                          >
                            <span className="block truncate">{opt.shortLabel}</span>
                            <span className="font-mono text-[10px] font-extrabold text-[#14532D]">
                              {opt.type !== 'pickup' && opt.fee == null
                                ? 'Delivery: Discuss with seller'
                                : (opt.fee ?? 0) > 0
                                  ? formatNaira(opt.fee!)
                                  : 'FREE'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="pt-1.5 border-t border-[#E5E7EB] flex items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-bold text-[#374151] block">
                        Total Amount
                      </span>
                      {activeDelivery && activeDelivery.type !== 'pickup' && activeDelivery.fee == null && (
                        <span className="text-[10px] font-semibold text-[#14532D] block">
                          Delivery: Discuss with seller
                        </span>
                      )}
                    </div>
                    <span className="font-mono text-lg font-extrabold text-[#0A0A0A]">
                      {formatNaira(totalAmount)}
                    </span>
                  </div>
                </div>

                {/* Buyer Info Form (2-col so inputs & CTA fit cleanly without hiding) */}
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] font-bold text-[#1F2937] block mb-0.5">
                        Your Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={buyerName}
                        onFocus={handleInputFocusScroll}
                        onChange={(e) => setBuyerName(e.target.value)}
                        placeholder="Chinedu Okafor"
                        className="w-full h-9 px-2.5 rounded-lg border border-[#D1D5DB] bg-[#FFFFFF] text-[#0A0A0A] text-xs focus:border-[#16A34A] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-[#1F2937] block mb-0.5">
                        Your Phone *
                      </label>
                      <input
                        type="tel"
                        inputMode="tel"
                        required
                        value={buyerPhone}
                        onFocus={handleInputFocusScroll}
                        onChange={(e) => setBuyerPhone(normalizePhone(e.target.value))}
                        placeholder="0813 861 1234"
                        className="w-full h-9 px-2.5 rounded-lg border border-[#D1D5DB] bg-[#FFFFFF] text-[#0A0A0A] text-xs font-mono focus:border-[#16A34A] focus:outline-none"
                      />
                    </div>
                  </div>

                  {deliveryType !== 'pickup' && (
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[10px] font-bold text-[#1F2937] block mb-0.5">
                          State
                        </label>
                        <select
                          value={buyerState}
                          onFocus={handleInputFocusScroll}
                          onChange={(e) => setBuyerState(e.target.value as SEState)}
                          className="w-full h-9 px-2 rounded-lg border border-[#D1D5DB] bg-[#FFFFFF] text-[#0A0A0A] text-xs focus:border-[#16A34A] focus:outline-none"
                        >
                          {SOUTH_EAST_STATES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-[#1F2937] block mb-0.5">
                          Town / Area
                        </label>
                        <input
                          type="text"
                          value={buyerTown}
                          onFocus={handleInputFocusScroll}
                          onChange={(e) => setBuyerTown(e.target.value)}
                          placeholder="e.g. Ifite Awka"
                          className="w-full h-9 px-2.5 rounded-lg border border-[#D1D5DB] bg-[#FFFFFF] text-[#0A0A0A] text-xs focus:border-[#16A34A] focus:outline-none"
                        />
                      </div>
                      <div className="col-span-2">
                        <label className="text-[10px] font-bold text-[#1F2937] block mb-0.5">
                          Delivery Address
                        </label>
                        <input
                          type="text"
                          value={buyerAddress}
                          onFocus={handleInputFocusScroll}
                          onChange={(e) => setBuyerAddress(e.target.value)}
                          placeholder="Street, bus stop, or landmark"
                          className="w-full h-9 px-2.5 rounded-lg border border-[#D1D5DB] bg-[#FFFFFF] text-[#0A0A0A] text-xs focus:border-[#16A34A] focus:outline-none"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {error && (
                  <div
                    role="alert"
                    className="rounded-lg border border-[#DC2626]/40 bg-[#FEF2F2] px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px] font-bold text-[#B91C1C]"
                  >
                    <span>{error}</span>
                    {canRetry && (
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => void handleRevealAccount()}
                        className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#16A34A] text-[#FFFFFF] text-[11px] font-extrabold cursor-pointer disabled:opacity-50"
                      >
                        <RefreshCw className="h-3 w-3" />
                        Retry
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Sticky Bottom Action Footer (White background, EGO OLE green/gold main CTA, WhatsApp green button) */}
          <div className="shrink-0 sticky bottom-0 border-t border-[#E5E7EB] bg-[#FFFFFF] px-3 py-2 space-y-1.5">
            {!showVendorAccountToBuyer ? (
              showWhatsAppOrder ? (
                <a
                  href={formatWhatsAppUrl(stall.phone, lockedWaText)}
                  target="_blank"
                  rel="noreferrer"
                  className="w-full inline-flex items-center justify-center gap-1 py-1 text-xs font-bold text-[#15803D] underline underline-offset-2 hover:text-[#16A34A]"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  Chat vendor on WhatsApp
                </a>
              ) : null
            ) : createdOrder && revealed ? (
              <>
                <button
                  type="submit"
                  form="direct-pay-confirm-form"
                  disabled={submitting}
                  className="w-full h-10 rounded-lg bg-[#16A34A] hover:bg-[#15803D] border-b-2 border-[#D4AF37] text-[#FFFFFF] text-xs sm:text-sm font-extrabold cursor-pointer disabled:opacity-50"
                >
                  {submitting ? 'Saving Payment...' : 'I Have Paid'}
                </button>
                {paidSubmitted && sendReceiptToWhatsApp && (
                  <a
                    href={whatsAppHref}
                    target="_blank"
                    rel="noreferrer"
                    className="w-full inline-flex items-center justify-center gap-1.5 h-8 rounded-lg bg-[#25D366] hover:bg-[#20BD5A] text-[#FFFFFF] text-[11px] font-extrabold"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    Send Receipt Notice on WhatsApp
                  </a>
                )}
              </>
            ) : (
              <button
                type="button"
                onClick={handleRevealAccount}
                disabled={submitting}
                className="w-full h-10 rounded-lg bg-[#16A34A] hover:bg-[#15803D] border-b-2 border-[#D4AF37] text-[#FFFFFF] text-xs sm:text-sm font-extrabold cursor-pointer disabled:opacity-50"
              >
                Generate Order ID &amp; Reveal Vendor Account
              </button>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <OrderReceiptModal
        order={createdOrder}
        isOpen={receiptModalOpen && Boolean(createdOrder)}
        onClose={() => setReceiptModalOpen(false)}
        onVerificationCodeIssued={attachOrderVerificationCode}
      />
    </>
  );
};
