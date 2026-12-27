import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileCheck2,
  ImagePlus,
  Landmark,
  MessageCircle,
  Minus,
  Plus,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import { useMarket } from '../context/MarketContext';
import {
  getAvailableDeliveryOptions,
  SOUTH_EAST_STATES,
} from '../lib/deliveryUtils';
import {
  buildCopyAllPaymentText,
  getBankAppLaunchInfo,
  launchBankAppDeepLink,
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
    user,
    vendors,
  } = useMarket();
  const deliveryOptions = useMemo(() => getAvailableDeliveryOptions(stall), [stall]);
  const scrollBodyRef = useRef<HTMLDivElement | null>(null);

  const [qty, setQty] = useState(Math.max(1, initialQty));
  const [deliveryType, setDeliveryType] = useState<OrderDeliveryType>(
    () => deliveryOptions[0]?.type || 'pickup'
  );
  const [buyerName, setBuyerName] = useState(
    () => currentVendor?.brandName || user?.displayName || ''
  );
  const [buyerPhone, setBuyerPhone] = useState(() => currentVendor?.phone || '');
  const [buyerState, setBuyerState] = useState<SEState>(stall.state || 'Anambra');
  const [buyerTown, setBuyerTown] = useState('');
  const [buyerAddress, setBuyerAddress] = useState('');
  const [orderCode, setOrderCode] = useState(() => generateEgoOrderId());
  const [revealed, setRevealed] = useState(false);
  const [receiptDataUrl, setReceiptDataUrl] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [paidSubmitted, setPaidSubmitted] = useState(false);
  const [receiptModalOpen, setReceiptModalOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState(false);
  const [copiedAcct, setCopiedAcct] = useState(false);
  const [copiedAll, setCopiedAll] = useState(false);
  const [bankAppNotice, setBankAppNotice] = useState<string | null>(null);
  const [createdOrder, setCreatedOrder] = useState<Order | null>(null);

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
  const bankAppInfo = useMemo(() => getBankAppLaunchInfo(bankName), [bankName]);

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

  const handlePayWithBankApp = async () => {
    if (!vendorBank) return;
    try {
      await navigator.clipboard.writeText(`${accountNumber} | ${orderCode}`);
    } catch {
      // ignore
    }
    setCopiedAcct(true);
    setCopiedId(true);
    window.setTimeout(() => {
      setCopiedAcct(false);
      setCopiedId(false);
    }, 2200);
    setBankAppNotice(
      bankAppInfo.deepLink
        ? `Copied ${accountNumber} & ${orderCode}. Opening ${bankAppInfo.bankShortName}...`
        : `Copied ${accountNumber} & ${orderCode}. Open your banking app to transfer.`
    );
    launchBankAppDeepLink(bankName);
  };

  const handleReceiptUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please upload a clear screenshot/image of your transfer receipt.');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setError('Receipt image must be smaller than 4MB.');
      return;
    }
    setError(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setReceiptDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleRevealAccount = async () => {
    setError(null);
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

    setSubmitting(true);
    try {
      const effectiveItem: StallItem = selectedVariant
        ? { ...item, price: selectedVariant.price, unit: selectedVariant.label }
        : item;
      const saved = await createOrder({
        stall,
        item: effectiveItem,
        quantity: qty,
        paymentType: 'direct',
        buyerName: buyerName.trim(),
        buyerPhone: normalizedBuyerPhone,
        deliveryType,
        deliveryFee,
        deliveryOption: activeDelivery?.shortLabel || 'Pickup FREE',
        buyerState: deliveryType === 'pickup' ? stall.state : buyerState,
        buyerTown: buyerTown.trim() || undefined,
        buyerAddress: buyerAddress.trim() || undefined,
        orderCode,
        variantLabel: selectedVariant?.label,
        priceStatus: 'confirmed',
        directPayStatus: 'awaiting_transfer',
      });
      setCreatedOrder(saved);
      setRevealed(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate Order ID and save order.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmBuyerPaid = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!createdOrder) return;
    setSubmitting(true);
    setError(null);
    try {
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
      setError(err instanceof Error ? err.message : 'Unable to save payment confirmation.');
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
      setBankAppNotice(null);
      setOrderCode(generateEgoOrderId());
      setError(null);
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
        )}) on EGO OLE. Please verify bank alert before releasing goods.`
      : lockedWaText
  );

  return (
    <>
      <Dialog open={open} onOpenChange={resetAndClose}>
        <DialogContent className="!flex !flex-col gap-0 p-0 overflow-hidden bg-[#FFFFFF] dark:bg-[#0A0A0A] border-2 border-[#D4AF37] w-[calc(100%-1rem)] sm:w-[calc(100%-2rem)] max-w-lg max-h-[94dvh]">
          {/* Compact Fixed Header */}
          <div className="shrink-0 bg-[#0A0A0A] text-[#FFFFFF] px-3.5 py-2.5 pr-14 border-b-2 border-[#D4AF37]">
            <DialogHeader className="space-y-0.5 pr-0">
              <DialogTitle className="text-[#D4AF37] text-sm sm:text-base font-extrabold flex items-center gap-1.5 leading-tight">
                <Landmark className="h-4 w-4 shrink-0" />
                <span>PAY DIRECT TO VENDOR</span>
              </DialogTitle>
              <DialogDescription className="text-[11px] text-[#F5F5F5]/85 leading-tight">
                Pay vendor directly · Order ID:{' '}
                <span className="font-mono font-extrabold text-[#FFFFFF]">{activeOrderCode}</span>
              </DialogDescription>
            </DialogHeader>
          </div>

          {/* Scrollable Body (fits one screen cleanly; scrolls when mobile keyboard opens) */}
          <div
            ref={scrollBodyRef}
            className="flex-1 min-h-0 overflow-y-auto px-3 py-2 space-y-2"
          >
            {/* Compact Scam Warning Box (max 2 lines) */}
            <div
              role="alert"
              className="rounded-lg border border-[#D4AF37] bg-[#FFFBEB] dark:bg-[#1E1A0D] px-2.5 py-1.5 text-[11px] leading-tight font-bold text-[#78350F] dark:text-[#FDE68A] flex items-center gap-1.5"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-[#B45309] dark:text-[#D4AF37] shrink-0" />
              <span className="line-clamp-2">
                EGO OLE will never ask for your bank PIN, OTP, or password.
              </span>
            </div>

            {!showVendorAccountToBuyer ? (
              <div className="rounded-xl border-2 border-[#DC2626]/60 bg-[#FEF2F2] dark:bg-[#2A0E0E] p-3 space-y-1.5 text-center">
                <p className="text-xs font-extrabold text-[#DC2626] dark:text-[#FCA5A5]">
                  Direct Bank Transfers Temporarily Disabled by Admin
                </p>
                <p className="text-[11px] text-[#7F1D1D] dark:text-[#FECACA]">
                  Vendor account details cannot be revealed at this time. Please use WhatsApp Order or Safe Pay instead.
                </p>
              </div>
            ) : createdOrder && revealed ? (
              <div className="space-y-2">
                {/* Compact Order Generated & Saved + Order ID row */}
                <div className="flex items-center justify-between gap-2 rounded-lg border border-[#16A34A]/35 bg-[#16A34A]/10 px-2.5 py-1.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <CheckCircle2 className="h-5 w-5 text-[#16A34A] shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] leading-tight">
                        Order Generated &amp; Saved!
                      </p>
                      <p className="text-[10px] text-[#555555] dark:text-[#CCCCCC] leading-tight truncate">
                        Transfer to {vendorDisplayName} · use Order ID as narration
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopyText(createdOrder.orderCode, 'id')}
                    className="shrink-0 inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-[#0A0A0A] border border-[#D4AF37] font-mono text-xs font-extrabold text-[#D4AF37] cursor-pointer"
                  >
                    <span>{createdOrder.orderCode}</span>
                    {copiedId ? (
                      <Check className="h-3.5 w-3.5 text-[#25D366]" />
                    ) : (
                      <Copy className="h-3.5 w-3.5 text-[#FFFFFF]" />
                    )}
                  </button>
                </div>

                {/* Compact Vendor Bank Details Slip */}
                {vendorBank && (
                  <div className="rounded-xl border-2 border-[#D4AF37] bg-[#FFFBEB] dark:bg-[#191506] p-2.5 space-y-1.5 text-left">
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="min-w-0">
                        <span className="text-[10px] text-[#666666] dark:text-[#AAAAAA] block leading-tight">
                          Bank
                        </span>
                        <span className="font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] text-xs leading-tight block truncate">
                          {bankName}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <span className="text-[10px] text-[#666666] dark:text-[#AAAAAA] block leading-tight">
                          Account Name
                        </span>
                        <span className="font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] text-xs leading-tight block truncate">
                          {accountName}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 rounded-lg bg-[#FFFFFF] dark:bg-[#0A0A0A] border border-[#D4AF37]/50 px-2.5 py-1.5">
                      <div className="min-w-0">
                        <span className="text-[10px] text-[#666666] dark:text-[#AAAAAA] block leading-tight">
                          Account Number
                        </span>
                        <span className="font-mono text-sm sm:text-base font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] leading-tight">
                          {accountNumber}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleCopyText(accountNumber, 'acct')}
                        className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded bg-[#D4AF37]/15 text-[11px] font-extrabold text-[#8A6213] dark:text-[#D4AF37] cursor-pointer"
                      >
                        {copiedAcct ? (
                          <Check className="h-3 w-3 text-[#16A34A]" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        {copiedAcct ? 'Copied' : 'Copy'}
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div>
                        <span className="text-[10px] text-[#666666] dark:text-[#AAAAAA] block leading-tight">
                          Amount
                        </span>
                        <span className="font-mono text-xs font-extrabold text-[#0A0A0A] dark:text-[#D4AF37]">
                          ₦{Math.round(activeTotalAmount).toLocaleString('en-NG')}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] text-[#666666] dark:text-[#AAAAAA] block leading-tight">
                          Narration
                        </span>
                        <span className="font-mono text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                          {createdOrder.orderCode}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                      <button
                        type="button"
                        onClick={() => void handleCopyText(copyAllPayload, 'all')}
                        className="h-8 px-2 rounded-lg bg-[#0A0A0A] hover:bg-[#1F1F1F] text-[#D4AF37] text-[10px] sm:text-[11px] font-black tracking-tight inline-flex items-center justify-center gap-1 cursor-pointer truncate"
                      >
                        {copiedAll ? (
                          <Check className="h-3.5 w-3.5 text-[#25D366] shrink-0" />
                        ) : (
                          <Copy className="h-3.5 w-3.5 shrink-0" />
                        )}
                        <span className="truncate">
                          {copiedAll ? 'COPIED ALL!' : 'COPY ALL FOR PAYMENT'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void handlePayWithBankApp()}
                        className="h-8 px-2 rounded-lg border border-[#0A0A0A] dark:border-[#D4AF37] bg-[#FFFFFF] dark:bg-[#0A0A0A] text-[#0A0A0A] dark:text-[#FFFFFF] text-[10px] sm:text-[11px] font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer truncate"
                      >
                        <ExternalLink className="h-3 w-3 shrink-0" />
                        <span className="truncate">{bankAppInfo.label}</span>
                      </button>
                    </div>

                    {bankAppNotice && (
                      <p className="text-[10px] font-bold text-[#15803D] dark:text-[#4ADE80] leading-tight">
                        {bankAppNotice}
                      </p>
                    )}
                  </div>
                )}

                {/* Compact Upload Transfer Receipt Box (Optional) */}
                <form id="direct-pay-confirm-form" onSubmit={handleConfirmBuyerPaid} className="space-y-1.5">
                  <div className="rounded-lg border border-dashed border-[#D4AF37] px-2.5 py-1.5 space-y-1 text-left">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                        <ImagePlus className="h-3.5 w-3.5 text-[#D4AF37] shrink-0" />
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
                        className="max-h-14 mx-auto object-contain rounded border border-[#E5E5E5]"
                      />
                    ) : (
                      <label className="flex items-center justify-center gap-1.5 h-8 rounded-md bg-[#F5F5F5] dark:bg-[#1A1A1A] hover:bg-[#EAEAEA] dark:hover:bg-[#252525] text-[11px] font-bold cursor-pointer">
                        <Upload className="h-3 w-3 text-[#D4AF37]" />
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
                    <p className="rounded-lg border border-[#DC2626]/40 bg-[#DC2626]/10 px-2.5 py-1.5 text-[11px] font-bold text-[#DC2626]">
                      {error}
                    </p>
                  )}

                  {(paidSubmitted || createdOrder.directPayStatus === 'receipt_uploaded' || createdOrder.receiptImageUrl) && (
                    <div className="rounded-lg border border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
                      <span className="leading-tight">
                        Status: BUYER PAID - AWAITING VENDOR CONFIRMATION
                      </span>
                      {showDigitalReceipt && (
                        <button
                          type="button"
                          onClick={() => setReceiptModalOpen(true)}
                          className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded bg-[#0A0A0A] text-[#D4AF37] text-[10px] font-extrabold cursor-pointer"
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
                {/* Compact Product + Qty + Delivery Summary */}
                <div className="rounded-xl border border-[#E5E5E5] dark:border-[#333333] p-2.5 space-y-2 bg-[#F9F9F9] dark:bg-[#141414]">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] truncate">
                        {item.itemName}
                        {selectedVariant ? ` (${selectedVariant.label})` : ''}
                      </p>
                      <p className="text-[11px] text-[#666666] dark:text-[#AAAAAA] truncate">
                        {formatNaira(unitPrice)} each · {payStoreDisp.mainName}
                      </p>
                    </div>
                    <div className="shrink-0 inline-flex items-center gap-1.5 rounded-lg border border-[#333333]/30 bg-[#FFFFFF] dark:bg-[#0A0A0A] px-1 py-0.5">
                      <button
                        type="button"
                        onClick={() => setQty((q) => Math.max(1, q - 1))}
                        className="h-6 w-6 rounded flex items-center justify-center hover:bg-[#E5E5E5] dark:hover:bg-[#222222] cursor-pointer"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="font-mono text-xs font-extrabold min-w-[1.25rem] text-center">
                        {qty}
                      </span>
                      <button
                        type="button"
                        onClick={() => setQty((q) => q + 1)}
                        className="h-6 w-6 rounded flex items-center justify-center hover:bg-[#E5E5E5] dark:hover:bg-[#222222] cursor-pointer"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] font-extrabold uppercase tracking-wider text-[#555555] dark:text-[#BBBBBB] block">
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
                                ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#0A0A0A] dark:text-[#FFFFFF]'
                                : 'border-[#DDDDDD] dark:border-[#333333] text-[#444444] dark:text-[#CCCCCC]'
                            }`}
                          >
                            <span className="block truncate">{opt.shortLabel}</span>
                            <span className="font-mono text-[10px] text-[#8A6213] dark:text-[#D4AF37]">
                              {opt.fee > 0 ? formatNaira(opt.fee) : 'FREE'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="pt-1.5 border-t border-[#E5E5E5] dark:border-[#333333] flex items-center justify-between">
                    <span className="text-xs font-bold text-[#333333] dark:text-[#CCCCCC]">
                      Total Amount
                    </span>
                    <span className="font-mono text-lg font-extrabold text-[#0A0A0A] dark:text-[#D4AF37]">
                      {formatNaira(totalAmount)}
                    </span>
                  </div>
                </div>

                {/* Buyer Info Form (2-col on all screen sizes so inputs stay visible) */}
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] font-bold text-[#333333] dark:text-[#CCCCCC] block mb-0.5">
                        Your Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={buyerName}
                        onFocus={handleInputFocusScroll}
                        onChange={(e) => setBuyerName(e.target.value)}
                        placeholder="Chinedu Okafor"
                        className="w-full h-9 px-2.5 rounded-lg border border-[#CCCCCC] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#141414] text-xs"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-[#333333] dark:text-[#CCCCCC] block mb-0.5">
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
                        className="w-full h-9 px-2.5 rounded-lg border border-[#CCCCCC] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#141414] text-xs font-mono"
                      />
                    </div>
                  </div>

                  {deliveryType !== 'pickup' && (
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[10px] font-bold text-[#333333] dark:text-[#CCCCCC] block mb-0.5">
                          State
                        </label>
                        <select
                          value={buyerState}
                          onFocus={handleInputFocusScroll}
                          onChange={(e) => setBuyerState(e.target.value as SEState)}
                          className="w-full h-9 px-2 rounded-lg border border-[#CCCCCC] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#141414] text-xs"
                        >
                          {SOUTH_EAST_STATES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-[#333333] dark:text-[#CCCCCC] block mb-0.5">
                          Town / Area
                        </label>
                        <input
                          type="text"
                          value={buyerTown}
                          onFocus={handleInputFocusScroll}
                          onChange={(e) => setBuyerTown(e.target.value)}
                          placeholder="e.g. Ifite Awka"
                          className="w-full h-9 px-2.5 rounded-lg border border-[#CCCCCC] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#141414] text-xs"
                        />
                      </div>
                      <div className="col-span-2">
                        <label className="text-[10px] font-bold text-[#333333] dark:text-[#CCCCCC] block mb-0.5">
                          Delivery Address
                        </label>
                        <input
                          type="text"
                          value={buyerAddress}
                          onFocus={handleInputFocusScroll}
                          onChange={(e) => setBuyerAddress(e.target.value)}
                          placeholder="Street, bus stop, or landmark"
                          className="w-full h-9 px-2.5 rounded-lg border border-[#CCCCCC] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#141414] text-xs"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {error && (
                  <p className="rounded-lg border border-[#DC2626]/40 bg-[#DC2626]/10 px-2.5 py-1.5 text-[11px] font-bold text-[#DC2626]">
                    {error}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Sticky / Fixed Bottom Action Footer (Always Visible) */}
          <div className="shrink-0 sticky bottom-0 border-t border-[#E5E5E5] dark:border-[#262626] bg-[#FFFFFF] dark:bg-[#0A0A0A] px-3 py-2 space-y-1.5">
            {!showVendorAccountToBuyer ? (
              showWhatsAppOrder ? (
                <a
                  href={formatWhatsAppUrl(stall.phone, lockedWaText)}
                  target="_blank"
                  rel="noreferrer"
                  className="w-full inline-flex items-center justify-center gap-1.5 h-9 rounded-lg bg-[#25D366] text-[#FFFFFF] text-xs font-extrabold"
                >
                  <MessageCircle className="h-4 w-4" />
                  ORDER VIA WHATSAPP
                </a>
              ) : null
            ) : createdOrder && revealed ? (
              <>
                <button
                  type="submit"
                  form="direct-pay-confirm-form"
                  disabled={submitting}
                  className="w-full h-10 rounded-lg bg-[#D4AF37] hover:bg-[#D4AF37]/90 text-[#0A0A0A] text-xs sm:text-sm font-extrabold cursor-pointer disabled:opacity-50"
                >
                  {submitting
                    ? 'Saving Payment...'
                    : paidSubmitted
                      ? receiptDataUrl
                        ? 'I Have Paid (Update Receipt)'
                        : 'I Have Paid'
                      : 'I Have Paid'}
                </button>
                {(showWhatsAppOrder || sendReceiptToWhatsApp) && (
                  <a
                    href={whatsAppHref}
                    target="_blank"
                    rel="noreferrer"
                    className="w-full inline-flex items-center justify-center gap-1.5 h-8 rounded-lg bg-[#25D366] hover:bg-[#20BD5A] text-[#FFFFFF] text-[11px] font-extrabold"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    Send Order ID on WhatsApp
                  </a>
                )}
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => void handleRevealAccount()}
                  disabled={submitting}
                  className="w-full h-10 rounded-lg bg-[#D4AF37] hover:bg-[#D4AF37]/90 text-[#0A0A0A] text-xs sm:text-sm font-extrabold cursor-pointer disabled:opacity-50"
                >
                  {submitting
                    ? 'Generating Order & Revealing...'
                    : 'Generate Order ID & Reveal Vendor Account'}
                </button>
                {showWhatsAppOrder && (
                  <a
                    href={lockedWaText ? formatWhatsAppUrl(stall.phone, lockedWaText) : '#'}
                    target="_blank"
                    rel="noreferrer"
                    className="w-full inline-flex items-center justify-center gap-1.5 h-8 rounded-lg border border-[#25D366] text-[#15803D] dark:text-[#25D366] hover:bg-[#25D366]/10 text-[11px] font-extrabold"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    ORDER VIA WHATSAPP
                  </a>
                )}
              </>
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
