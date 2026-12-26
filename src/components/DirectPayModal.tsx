import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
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
import { VENDOR_SAFETY_WARNING_TEXT } from '../lib/security';
import { formatNaira, formatWhatsAppUrl, getStoreDisplayInfo } from '../lib/utils';
import {
  Order,
  OrderDeliveryType,
  ProductPriceVariant,
  SEState,
  Stall,
  StallItem,
} from '../types/market';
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
    currentVendor,
    user,
    vendors,
  } = useMarket();
  const deliveryOptions = useMemo(() => getAvailableDeliveryOptions(stall), [stall]);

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

  const showWhatsAppOrder = paymentSettings.showWhatsAppOrder !== false;
  const showVendorAccountToBuyer = paymentSettings.showVendorAccountToBuyer !== false;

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
  )} from EGO OLE? (EGOLE ID: ${orderCode}${qty > 1 ? `, Qty: ${qty}` : ''})`;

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
        ? `Account ${accountNumber} & EGOLE ID ${orderCode} copied. Opening ${bankAppInfo.bankShortName}...`
        : `Account ${accountNumber} & EGOLE ID ${orderCode} copied. Open your banking app to transfer.`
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
      setError('Direct bank transfer account details are currently disabled by Admin. Please use WhatsApp order.');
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

  const handleSubmitReceipt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createdOrder) return;
    if (!receiptDataUrl) {
      setError('Please attach a screenshot or image of your payment receipt before submitting.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const updated = await uploadDirectPayReceipt({
        orderCode: createdOrder.orderCode,
        receiptImageUrl: receiptDataUrl,
      });
      setCreatedOrder(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to upload receipt.');
    } finally {
      setSubmitting(false);
    }
  };

  const resetAndClose = (nextOpen: boolean) => {
    if (!nextOpen) {
      setCreatedOrder(null);
      setRevealed(false);
      setOrderCode(generateEgoOrderId());
      setReceiptDataUrl('');
      setError(null);
    }
    onOpenChange(nextOpen);
  };

  return (
    <Dialog open={open} onOpenChange={resetAndClose}>
      <DialogContent className="p-0 overflow-hidden bg-[#FFFFFF] dark:bg-[#0A0A0A] border-2 border-[#D4AF37] max-w-lg max-h-[92vh] overflow-y-auto">
        <div className="bg-[#0A0A0A] text-[#FFFFFF] px-5 py-4 border-b-2 border-[#D4AF37]">
          <DialogHeader>
            <DialogTitle className="text-[#D4AF37] text-lg font-extrabold flex items-center gap-2">
              <Landmark className="h-5 w-5" />
              PAY DIRECT TO VENDOR
            </DialogTitle>
            <DialogDescription className="text-xs text-[#F5F5F5]/85">
              Pay vendor directly · Order ID:{' '}
              <span className="font-mono font-extrabold text-[#FFFFFF]">{orderCode}</span>
            </DialogDescription>
          </DialogHeader>
        </div>

        <div className="p-5 space-y-4">
          <div
            role="alert"
            className="rounded-xl border border-[#D4AF37] bg-[#FFFBEB] dark:bg-[#1E1A0D] px-3.5 py-2.5 text-[11px] font-extrabold text-[#78350F] dark:text-[#FDE68A] flex items-start gap-2"
          >
            <ShieldCheck className="h-4 w-4 text-[#B45309] dark:text-[#D4AF37] shrink-0 mt-0.5" />
            <span>{VENDOR_SAFETY_WARNING_TEXT}</span>
          </div>

          {!showVendorAccountToBuyer ? (
            <div className="rounded-xl border-2 border-[#DC2626]/60 bg-[#FEF2F2] dark:bg-[#2A0E0E] p-4 space-y-2 text-center">
              <p className="text-sm font-extrabold text-[#DC2626] dark:text-[#FCA5A5]">
                Direct Bank Transfers Temporarily Disabled by Admin
              </p>
              <p className="text-xs text-[#7F1D1D] dark:text-[#FECACA]">
                Vendor account details cannot be revealed at this time. Please use WhatsApp Order or Safe Pay instead.
              </p>
              {showWhatsAppOrder && (
                <a
                  href={formatWhatsAppUrl(stall.phone, lockedWaText)}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-3 inline-flex items-center justify-center gap-2 h-10 px-4 rounded-lg bg-[#25D366] text-[#FFFFFF] text-xs font-extrabold"
                >
                  <MessageCircle className="h-4 w-4" />
                  ORDER VIA WHATSAPP
                </a>
              )}
            </div>
          ) : createdOrder && revealed ? (
            <div className="space-y-4 text-center py-2">
              <div className="mx-auto h-12 w-12 rounded-full bg-[#16A34A]/15 flex items-center justify-center">
                <CheckCircle2 className="h-7 w-7 text-[#16A34A]" />
              </div>
              <div>
                <h3 className="text-lg font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                  Order Generated &amp; Saved!
                </h3>
                <p className="text-xs text-[#555555] dark:text-[#CCCCCC] mt-1">
                  Transfer exact amount to {vendorDisplayName} using Order ID as narration:
                </p>
                <div className="mt-2 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0A0A0A] border border-[#D4AF37] font-mono text-base font-extrabold text-[#D4AF37]">
                  <span>{createdOrder.orderCode}</span>
                  <button
                    type="button"
                    onClick={() => void handleCopyText(createdOrder.orderCode, 'id')}
                    className="text-[#FFFFFF] hover:text-[#D4AF37] cursor-pointer"
                  >
                    {copiedId ? <Check className="h-4 w-4 text-[#25D366]" /> : <Copy className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {/* Vendor Bank Details Printout Slip */}
              {vendorBank && (
                <div className="rounded-xl border-2 border-[#D4AF37] bg-[#FFFBEB] dark:bg-[#191506] p-3.5 space-y-2.5 text-left">
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className="text-[10px] text-[#666666] dark:text-[#AAAAAA] block">Bank</span>
                      <span className="font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">{bankName}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-[#666666] dark:text-[#AAAAAA] block">Account Name</span>
                      <span className="font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">{accountName}</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between rounded-lg bg-[#FFFFFF] dark:bg-[#0A0A0A] border border-[#D4AF37]/50 px-3 py-2">
                    <div>
                      <span className="text-[10px] text-[#666666] dark:text-[#AAAAAA] block">Account Number</span>
                      <span className="font-mono text-base font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                        {accountNumber}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleCopyText(accountNumber, 'acct')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#D4AF37]/15 text-xs font-extrabold text-[#8A6213] dark:text-[#D4AF37] cursor-pointer"
                    >
                      {copiedAcct ? <Check className="h-3.5 w-3.5 text-[#16A34A]" /> : <Copy className="h-3.5 w-3.5" />}
                      {copiedAcct ? 'Copied' : 'Copy Account'}
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs pt-0.5">
                    <div>
                      <span className="text-[10px] text-[#666666] dark:text-[#AAAAAA] block">Amount</span>
                      <span className="font-mono font-extrabold text-[#0A0A0A] dark:text-[#D4AF37]">
                        ₦{Math.round(totalAmount).toLocaleString('en-NG')}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-[#666666] dark:text-[#AAAAAA] block">Narration</span>
                      <span className="font-mono font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                        {orderCode}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleCopyText(copyAllPayload, 'all')}
                    className="w-full h-10 rounded-lg bg-[#0A0A0A] hover:bg-[#1F1F1F] text-[#D4AF37] text-xs font-black tracking-wide inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {copiedAll ? <Check className="h-4 w-4 text-[#25D366]" /> : <Copy className="h-4 w-4" />}
                    {copiedAll ? 'COPIED ALL FOR PAYMENT!' : 'COPY ALL FOR PAYMENT'}
                  </button>

                  <button
                    type="button"
                    onClick={() => void handlePayWithBankApp()}
                    className="w-full h-10 rounded-lg border-2 border-[#0A0A0A] dark:border-[#D4AF37] bg-[#FFFFFF] dark:bg-[#0A0A0A] text-[#0A0A0A] dark:text-[#FFFFFF] text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    {bankAppInfo.label}
                  </button>

                  {bankAppNotice && (
                    <p className="text-[11px] font-bold text-[#15803D] dark:text-[#4ADE80]">
                      {bankAppNotice}
                    </p>
                  )}
                </div>
              )}

              {/* Upload Receipt Section (Appears only after reveal) */}
              <form onSubmit={handleSubmitReceipt} className="space-y-3 pt-2">
                <div className="rounded-xl border border-dashed border-[#D4AF37] p-3 space-y-2 text-left">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                      <ImagePlus className="h-4 w-4 text-[#D4AF37]" />
                      Upload Transfer Receipt / Screenshot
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
                      alt="Receipt preview"
                      className="max-h-36 mx-auto object-contain rounded border border-[#E5E5E5]"
                    />
                  ) : (
                    <label className="flex items-center justify-center gap-2 h-10 rounded-lg bg-[#F5F5F5] dark:bg-[#1A1A1A] hover:bg-[#EAEAEA] dark:hover:bg-[#252525] text-xs font-bold cursor-pointer">
                      <Upload className="h-3.5 w-3.5 text-[#D4AF37]" />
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
                  <p className="rounded-lg border border-[#DC2626]/40 bg-[#DC2626]/10 px-3 py-2 text-xs font-bold text-[#DC2626]">
                    {error}
                  </p>
                )}

                {createdOrder.receiptImageUrl && (
                  <div className="rounded-lg border border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 p-2.5 text-center text-xs font-bold text-emerald-800 dark:text-emerald-300">
                    Receipt uploaded! Vendor has been notified to verify bank alert before releasing goods.
                  </div>
                )}

                <div className="flex flex-col gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full h-11 rounded-lg bg-[#D4AF37] hover:bg-[#D4AF37]/90 text-[#0A0A0A] text-sm font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    {submitting
                      ? 'Saving Receipt...'
                      : createdOrder.receiptImageUrl
                        ? 'Update Uploaded Receipt'
                        : 'I Don Pay, Upload Receipt'}
                  </button>
                  {showWhatsAppOrder && (
                    <a
                      href={formatWhatsAppUrl(
                        stall.phone,
                        `Hello ${vendorDisplayName}, I have placed Direct Pay order ${createdOrder.orderCode} for ${item.itemName} (${formatNaira(
                          createdOrder.totalAmount
                        )}) on EGO OLE?. Vendor: please verify bank alert before releasing goods.`
                      )}
                      target="_blank"
                      rel="noreferrer"
                      className="w-full inline-flex items-center justify-center gap-1.5 h-10 rounded-lg bg-[#25D366] text-[#FFFFFF] text-xs font-extrabold"
                    >
                      <MessageCircle className="h-4 w-4" />
                      Send Order ID on WhatsApp
                    </a>
                  )}
                </div>
              </form>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Product + Qty + Delivery Summary */}
              <div className="rounded-xl border border-[#E5E5E5] dark:border-[#333333] p-3.5 space-y-3 bg-[#F9F9F9] dark:bg-[#141414]">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                      {item.itemName}
                      {selectedVariant ? ` (${selectedVariant.label})` : ''}
                    </p>
                    <p className="text-xs text-[#666666] dark:text-[#AAAAAA]">
                      {formatNaira(unitPrice)} each · {payStoreDisp.mainName}
                      {payStoreDisp.byline ? ` (${payStoreDisp.byline})` : ''}
                    </p>
                  </div>
                  <div className="inline-flex items-center gap-2 rounded-lg border border-[#333333]/30 bg-[#FFFFFF] dark:bg-[#0A0A0A] px-1.5 py-1">
                    <button
                      type="button"
                      onClick={() => setQty((q) => Math.max(1, q - 1))}
                      className="h-6 w-6 rounded flex items-center justify-center hover:bg-[#E5E5E5] dark:hover:bg-[#222222] cursor-pointer"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="font-mono text-sm font-extrabold min-w-[1.5rem] text-center">
                      {qty}
                    </span>
                    <button
                      type="button"
                      onClick={() => setQty((q) => q + 1)}
                      className="h-6 w-6 rounded flex items-center justify-center hover:bg-[#E5E5E5] dark:hover:bg-[#222222] cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-extrabold uppercase tracking-wider text-[#555555] dark:text-[#BBBBBB] block">
                    Delivery / Pickup Option
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {deliveryOptions.map((opt) => {
                      const active = opt.type === deliveryType;
                      return (
                        <button
                          key={opt.type}
                          type="button"
                          onClick={() => setDeliveryType(opt.type)}
                          className={`px-3 py-2 rounded-lg border text-left text-xs font-bold transition-colors cursor-pointer ${
                            active
                              ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#0A0A0A] dark:text-[#FFFFFF]'
                              : 'border-[#DDDDDD] dark:border-[#333333] text-[#444444] dark:text-[#CCCCCC]'
                          }`}
                        >
                          <span className="block">{opt.shortLabel}</span>
                          <span className="font-mono text-[11px] text-[#8A6213] dark:text-[#D4AF37]">
                            {opt.fee > 0 ? formatNaira(opt.fee) : 'FREE'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="pt-2 border-t border-[#E5E5E5] dark:border-[#333333] flex items-center justify-between">
                  <span className="text-xs font-bold text-[#333333] dark:text-[#CCCCCC]">
                    Total Amount
                  </span>
                  <span className="font-mono text-xl font-extrabold text-[#0A0A0A] dark:text-[#D4AF37]">
                    {formatNaira(totalAmount)}
                  </span>
                </div>
              </div>

              {/* Buyer Info Form */}
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-[11px] font-bold text-[#333333] dark:text-[#CCCCCC] block mb-1">
                      Your Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={buyerName}
                      onChange={(e) => setBuyerName(e.target.value)}
                      placeholder="e.g. Chinedu Okafor"
                      className="w-full h-10 px-3 rounded-lg border border-[#CCCCCC] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#141414] text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-[#333333] dark:text-[#CCCCCC] block mb-1">
                      Your Phone *
                    </label>
                    <input
                      type="tel"
                      inputMode="tel"
                      required
                      value={buyerPhone}
                      onChange={(e) => setBuyerPhone(normalizePhone(e.target.value))}
                      placeholder="e.g. 0813 861 1234"
                      className="w-full h-10 px-3 rounded-lg border border-[#CCCCCC] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#141414] text-sm font-mono"
                    />
                  </div>
                </div>

                {deliveryType !== 'pickup' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="text-[11px] font-bold text-[#333333] dark:text-[#CCCCCC] block mb-1">
                        State
                      </label>
                      <select
                        value={buyerState}
                        onChange={(e) => setBuyerState(e.target.value as SEState)}
                        className="w-full h-10 px-3 rounded-lg border border-[#CCCCCC] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#141414] text-sm"
                      >
                        {SOUTH_EAST_STATES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-[#333333] dark:text-[#CCCCCC] block mb-1">
                        Town / Area
                      </label>
                      <input
                        type="text"
                        value={buyerTown}
                        onChange={(e) => setBuyerTown(e.target.value)}
                        placeholder="e.g. Ifite Awka"
                        className="w-full h-10 px-3 rounded-lg border border-[#CCCCCC] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#141414] text-sm"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="text-[11px] font-bold text-[#333333] dark:text-[#CCCCCC] block mb-1">
                        Delivery Address
                      </label>
                      <input
                        type="text"
                        value={buyerAddress}
                        onChange={(e) => setBuyerAddress(e.target.value)}
                        placeholder="Street, bus stop, or landmark"
                        className="w-full h-10 px-3 rounded-lg border border-[#CCCCCC] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#141414] text-sm"
                      />
                    </div>
                  </div>
                )}
              </div>

              {error && (
                <p className="rounded-lg border border-[#DC2626]/40 bg-[#DC2626]/10 px-3 py-2 text-xs font-bold text-[#DC2626]">
                  {error}
                </p>
              )}

              <div className="flex flex-col gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => void handleRevealAccount()}
                  disabled={submitting}
                  className="w-full h-11 rounded-lg bg-[#D4AF37] hover:bg-[#D4AF37]/90 text-[#0A0A0A] text-sm font-extrabold cursor-pointer disabled:opacity-50"
                >
                  {submitting ? 'Generating Order & Revealing...' : 'Generate Order ID & Reveal Vendor Account'}
                </button>
                {showWhatsAppOrder && (
                  <a
                    href={formatWhatsAppUrl(stall.phone, lockedWaText)}
                    target="_blank"
                    rel="noreferrer"
                    className="w-full inline-flex items-center justify-center gap-1.5 h-10 rounded-lg border border-[#25D366] text-[#15803D] dark:text-[#25D366] hover:bg-[#25D366]/10 text-xs font-extrabold"
                  >
                    <MessageCircle className="h-4 w-4" />
                    ORDER VIA WHATSAPP
                  </a>
                )}
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};
