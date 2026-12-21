import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  ImagePlus,
  MessageCircle,
  Minus,
  Plus,
  Upload,
  X,
} from 'lucide-react';
import { useMarket } from '../context/MarketContext';
import {
  getAvailableDeliveryOptions,
  SOUTH_EAST_STATES,
} from '../lib/deliveryUtils';
import { generateEgoOrderId } from '../lib/orderSnapshot';
import { formatNaira, formatWhatsAppUrl } from '../lib/utils';
import {
  Order,
  OrderDeliveryType,
  ProductPriceVariant,
  SEState,
  Stall,
  StallItem,
  VendorPayoutBankDetails,
} from '../types/market';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './ui/dialog';

const LOCAL_VENDOR_PAYOUT_BANKS_KEY = 'ego_ole_vendor_payout_banks_v1';

interface DirectPayModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  stall: Stall;
  item: StallItem;
  initialQty?: number;
  selectedVariant?: ProductPriceVariant | null;
}

function readVendorBankDetails(stall: Stall): VendorPayoutBankDetails | null {
  try {
    const raw = localStorage.getItem(LOCAL_VENDOR_PAYOUT_BANKS_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, VendorPayoutBankDetails>;
    const keys = [stall.ownerId, stall.vendorId, stall.id].filter(Boolean) as string[];
    for (const k of keys) {
      if (map[k]?.accountNumber && map[k]?.bankName) return map[k];
    }
    return null;
  } catch {
    return null;
  }
}

export const DirectPayModal: React.FC<DirectPayModalProps> = ({
  open,
  onOpenChange,
  stall,
  item,
  initialQty = 1,
  selectedVariant,
}) => {
  const { paymentSettings, createOrder, currentVendor, user } = useMarket();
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
  const [receiptDataUrl, setReceiptDataUrl] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState(false);
  const [copiedAcct, setCopiedAcct] = useState(false);
  const [createdOrder, setCreatedOrder] = useState<Order | null>(null);

  const unitPrice = selectedVariant ? selectedVariant.price : item.price;
  const activeDelivery =
    deliveryOptions.find((d) => d.type === deliveryType) || deliveryOptions[0];
  const deliveryFee = activeDelivery?.fee || 0;
  const subtotal = unitPrice * qty;
  const totalAmount = subtotal + deliveryFee;

  const showVendorAcct = paymentSettings.showVendorAccountToBuyer !== false;
  const showWhatsAppOrder = paymentSettings.showWhatsAppOrder !== false;

  const vendorBank = useMemo(() => readVendorBankDetails(stall), [stall]);
  const bankName = vendorBank?.bankName || paymentSettings.bankName || 'UBA Bank';
  const accountNumber = vendorBank?.accountNumber || paymentSettings.accountNumber || '2087484005';
  const accountName =
    vendorBank?.accountName ||
    stall.vendorName ||
    stall.stallName ||
    paymentSettings.accountName;

  const vendorDisplayName = stall.vendorName || stall.stallName;
  const lockedWaText = `Hello ${vendorDisplayName}, I want to order ${item.itemName} for ${formatNaira(
    totalAmount
  )} from EGO OLE? (Order ID: ${orderCode}${qty > 1 ? `, Qty: ${qty}` : ''})`;

  const narrationInstruction = `Transfer ${formatNaira(
    totalAmount
  )} to ${vendorDisplayName} Account: ${accountNumber}, ${bankName}. VERY IMPORTANT: Put this for Transfer Narration / Remark: ${orderCode}. If you no put am, vendor no go know say na you.`;

  const handleCopyText = async (val: string, kind: 'id' | 'acct') => {
    try {
      await navigator.clipboard.writeText(val);
      if (kind === 'id') {
        setCopiedId(true);
        window.setTimeout(() => setCopiedId(false), 2000);
      } else {
        setCopiedAcct(true);
        window.setTimeout(() => setCopiedAcct(false), 2000);
      }
    } catch {
      // ignore clipboard errors
    }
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

  const handleSubmitDirectPay = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!buyerName.trim()) {
      setError('Please enter your name so the vendor knows who paid.');
      return;
    }
    if (!buyerPhone.trim() || buyerPhone.replace(/\D/g, '').length < 10) {
      setError('Please enter a valid phone number.');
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
        buyerPhone: buyerPhone.trim(),
        deliveryType,
        deliveryFee,
        deliveryOption: activeDelivery?.shortLabel || 'Pickup FREE',
        buyerState: deliveryType === 'pickup' ? stall.state : buyerState,
        buyerTown: buyerTown.trim() || undefined,
        buyerAddress: buyerAddress.trim() || undefined,
        orderCode,
        variantLabel: selectedVariant?.label,
        priceStatus: 'confirmed',
        receiptImageUrl: receiptDataUrl || undefined,
        directPayStatus: receiptDataUrl ? 'receipt_uploaded' : 'awaiting_transfer',
      });
      setCreatedOrder(saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save Direct Pay order.');
    } finally {
      setSubmitting(false);
    }
  };

  const resetAndClose = (nextOpen: boolean) => {
    if (!nextOpen) {
      setCreatedOrder(null);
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
            <DialogTitle className="text-[#D4AF37] text-lg font-extrabold">
              PAY DIRECT TO VENDOR
            </DialogTitle>
            <DialogDescription className="text-xs text-[#F5F5F5]/85">
              Pay vendor directly / Chat vendor on WhatsApp · Order ID:{' '}
              <span className="font-mono font-extrabold text-[#FFFFFF]">{orderCode}</span>
            </DialogDescription>
          </DialogHeader>
        </div>

        <div className="p-5 space-y-4">
          {createdOrder ? (
            <div className="space-y-4 text-center py-2">
              <div className="mx-auto h-12 w-12 rounded-full bg-[#16A34A]/15 flex items-center justify-center">
                <CheckCircle2 className="h-7 w-7 text-[#16A34A]" />
              </div>
              <div>
                <h3 className="text-lg font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                  Order Submitted!
                </h3>
                <p className="text-xs text-[#555555] dark:text-[#CCCCCC] mt-1">
                  Share this Order ID with {vendorDisplayName} so they can confirm your transfer:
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

              {createdOrder.receiptImageUrl && (
                <div className="rounded-xl border border-[#E5E5E5] dark:border-[#333333] p-2 bg-[#FFFFFF]">
                  <p className="text-[11px] font-bold text-[#16A34A] mb-1.5">
                    Transfer Receipt Uploaded
                  </p>
                  <img
                    src={createdOrder.receiptImageUrl}
                    alt="Uploaded transfer receipt"
                    className="max-h-44 mx-auto object-contain rounded"
                  />
                </div>
              )}

              <div className="flex flex-col gap-2 pt-2">
                {showWhatsAppOrder && (
                  <a
                    href={formatWhatsAppUrl(
                      stall.phone,
                      `Hello ${vendorDisplayName}, I have placed Direct Pay order ${createdOrder.orderCode} for ${item.itemName} (${formatNaira(
                        createdOrder.totalAmount
                      )}) on EGO OLE?. Please confirm payment received.`
                    )}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center justify-center gap-2 h-11 px-4 rounded-lg bg-[#25D366] hover:bg-[#25D366]/90 text-[#FFFFFF] text-sm font-extrabold"
                  >
                    <MessageCircle className="h-4 w-4" />
                    Send Order ID on WhatsApp
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => resetAndClose(false)}
                  className="h-10 rounded-lg border border-[#333333] text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF] cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmitDirectPay} className="space-y-4">
              {/* Product + Qty + Delivery Summary */}
              <div className="rounded-xl border border-[#E5E5E5] dark:border-[#333333] p-3.5 space-y-3 bg-[#F9F9F9] dark:bg-[#141414]">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                      {item.itemName}
                      {selectedVariant ? ` (${selectedVariant.label})` : ''}
                    </p>
                    <p className="text-xs text-[#666666] dark:text-[#AAAAAA]">
                      {formatNaira(unitPrice)} each · {stall.stallName}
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
                    Total to Transfer
                  </span>
                  <span className="font-mono text-xl font-extrabold text-[#0A0A0A] dark:text-[#D4AF37]">
                    {formatNaira(totalAmount)}
                  </span>
                </div>
              </div>

              {/* Account Details & Narration Warning */}
              {showVendorAcct ? (
                <div className="rounded-xl border-2 border-[#D4AF37] bg-[#FFFBEB] dark:bg-[#191506] p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-black uppercase tracking-wider text-[#8A6213] dark:text-[#D4AF37]">
                      Bank Transfer Details
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopyText(orderCode, 'id')}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#0A0A0A] text-[#D4AF37] text-[10px] font-extrabold cursor-pointer"
                    >
                      {copiedId ? <Check className="h-3 w-3 text-[#25D366]" /> : <Copy className="h-3 w-3" />}
                      Copy ID: {orderCode}
                    </button>
                  </div>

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
                    <span className="font-mono text-base font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                      {accountNumber}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopyText(accountNumber, 'acct')}
                      className="inline-flex items-center gap-1 text-xs font-extrabold text-[#8A6213] dark:text-[#D4AF37] cursor-pointer"
                    >
                      {copiedAcct ? <Check className="h-3.5 w-3.5 text-[#16A34A]" /> : <Copy className="h-3.5 w-3.5" />}
                      {copiedAcct ? 'Copied' : 'Copy'}
                    </button>
                  </div>

                  <p className="text-xs font-bold leading-relaxed text-[#7C2D12] dark:text-[#FDE68A] bg-[#FEF3C7] dark:bg-[#291E05] border border-[#D4AF37]/40 rounded-lg p-2.5">
                    {narrationInstruction}
                  </p>
                </div>
              ) : (
                <div className="rounded-xl border border-[#D4AF37]/50 bg-[#F9F9F9] dark:bg-[#141414] p-3 text-xs font-semibold text-[#333333] dark:text-[#E5E5E5]">
                  Vendor bank account details are currently hidden by Admin. Submit your order with Order ID{' '}
                  <span className="font-mono font-extrabold text-[#0A0A0A] dark:text-[#D4AF37]">{orderCode}</span>{' '}
                  or tap Order via WhatsApp below to complete payment directly with the vendor.
                </div>
              )}

              {/* Buyer Info */}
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
                    required
                    value={buyerPhone}
                    onChange={(e) => setBuyerPhone(e.target.value)}
                    placeholder="e.g. 08012345678"
                    className="w-full h-10 px-3 rounded-lg border border-[#CCCCCC] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#141414] text-sm"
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

              {/* Receipt Upload */}
              <div className="rounded-xl border border-dashed border-[#D4AF37] p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                    <ImagePlus className="h-4 w-4 text-[#D4AF37]" />
                    Upload Payment Receipt / Screenshot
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
                    <span>Tap to attach transfer receipt (Optional)</span>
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

              <div className="flex flex-col gap-2 pt-1">
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full h-11 rounded-lg bg-[#D4AF37] hover:bg-[#D4AF37]/90 text-[#0A0A0A] text-sm font-extrabold cursor-pointer disabled:opacity-50"
                >
                  {submitting
                    ? 'Submitting Order...'
                    : `I Have Paid · Submit Order ${orderCode}`}
                </button>
                {showWhatsAppOrder && (
                  <a
                    href={formatWhatsAppUrl(stall.phone, lockedWaText)}
                    target="_blank"
                    rel="noreferrer"
                    className="w-full inline-flex items-center justify-center gap-1.5 h-9 rounded-lg border border-[#25D366] text-[#15803D] dark:text-[#25D366] hover:bg-[#25D366]/10 text-xs font-extrabold"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    ORDER VIA WHATSAPP
                  </a>
                )}
              </div>
            </form>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};
