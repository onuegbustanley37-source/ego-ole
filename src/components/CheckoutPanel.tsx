import React, { useEffect, useState } from 'react';
import { AlertCircle, Check, CheckCircle2, Loader2, MessageCircle, Minus, Plus, ShieldCheck } from 'lucide-react';
import { useMarket } from '../context/MarketContext';
import { formatProductPriceDisplay } from '../lib/pricingUtils';
import { getDefaultCategoryImage, resolveProductImage } from '../lib/trendingMedia';
import { formatNaira, formatWhatsAppUrl } from '../lib/utils';
import { Order, OrderPaymentType, Stall, StallItem } from '../types/market';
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
  const { createOrder, currentVendor, user } = useMarket();

  const [quantity, setQuantity] = useState(() => Math.max(1, Math.round(initialQuantity || 1)));
  const [selectedType, setSelectedType] = useState<TransactionType | null>(null);
  const [buyerName, setBuyerName] = useState('');
  const [buyerPhone, setBuyerPhone] = useState('');
  const [deliveryNote, setDeliveryNote] = useState('');
  const [savingOrder, setSavingOrder] = useState(false);
  const [orderError, setOrderError] = useState('');
  const [savedOrder, setSavedOrder] = useState<Order | null>(null);
  const [orderSubmitted, setOrderSubmitted] = useState(false);

  const priceDisplay = formatProductPriceDisplay(item);
  const variants = priceDisplay.variants;
  const [selectedVariantLabel, setSelectedVariantLabel] = useState<string>(() => {
    if (initialVariantLabel && variants.some((v) => v.label === initialVariantLabel)) {
      return initialVariantLabel;
    }
    return variants[0]?.label || '';
  });

  useEffect(() => {
    setBuyerName((prev) => prev || currentVendor?.brandName || user?.displayName || '');
    setBuyerPhone((prev) => prev || currentVendor?.phone || '');
  }, [currentVendor, user]);

  useEffect(() => {
    setQuantity(Math.max(1, Math.round(initialQuantity || 1)));
    const nextVariants = formatProductPriceDisplay(item).variants;
    if (initialVariantLabel && nextVariants.some((v) => v.label === initialVariantLabel)) {
      setSelectedVariantLabel(initialVariantLabel);
    } else {
      setSelectedVariantLabel(nextVariants[0]?.label || '');
    }
    setOrderSubmitted(false);
    setSavedOrder(null);
    setOrderError('');
  }, [item.id, stall.id, initialQuantity, initialVariantLabel]);

  const activeVariant =
    variants.find((v) => v.label === selectedVariantLabel) || variants[0];
  const effectiveUnitPrice = activeVariant
    ? activeVariant.price
    : priceDisplay.minPrice > 0
      ? priceDisplay.minPrice
      : item.price;
  const effectiveUnitLabel = activeVariant ? activeVariant.label : item.unit;

  const productPrice = effectiveUnitPrice * quantity;
  const safePayFee = Math.round(productPrice * 0.03);
  const finalTotal = selectedType === 'safe_pay' ? productPrice + safePayFee : productPrice;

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
  };

  const handlePay = async () => {
    if (!selectedType || savingOrder) return;
    setOrderError('');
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
        buyerName,
        buyerPhone,
        deliveryNote,
      });
      setSavedOrder(created);
      setOrderSubmitted(true);
    } catch (err) {
      setOrderSubmitted(false);
      setSavedOrder(null);
      setOrderError(
        err instanceof Error
          ? err.message
          : 'Could not save order right now. Check network and try again.'
      );
    } finally {
      setSavingOrder(false);
    }
  };

  const orderRefText = savedOrder ? `Order Ref: #${savedOrder.orderCode}. ` : '';
  const buyerDetailsText = savedOrder
    ? ` Buyer: ${savedOrder.buyerName} (${savedOrder.buyerPhone})${
        savedOrder.deliveryNote ? `, Note: ${savedOrder.deliveryNote}` : ''
      }.`
    : '';

  const whatsappConfirmUrl =
    selectedType === 'direct'
      ? formatWhatsAppUrl(
          stall.phone,
          `Hello ${stall.vendorName}, ${orderRefText}I want to pay direct for ${quantity}x ${item.itemName} (${formatNaira(
            productPrice
          )}) from ${stall.stallName} on EGO OLE.${buyerDetailsText}`
        )
      : selectedType === 'pay_on_delivery'
        ? formatWhatsAppUrl(
            stall.phone,
            `Hello ${stall.vendorName}, ${orderRefText}I booked Pay On Delivery + Weigh for ${quantity}x ${item.itemName} (${formatNaira(
              productPrice
            )}) from ${stall.stallName} on EGO OLE.${buyerDetailsText}`
          )
        : `https://wa.me/${EGO_OLE_SUPPORT_WA}?text=${encodeURIComponent(
            `Hello EGO OLE, ${orderRefText}I selected SAFE PAY for ${quantity}x ${item.itemName} from ${stall.stallName} (${stall.marketName}). Product Price: ${formatNaira(
              productPrice
            )}, 3% Safe Pay Fee: ${formatNaira(safePayFee)}, Total: ${formatNaira(finalTotal)}.${buyerDetailsText}`
          )}`;

  return (
    <div className="space-y-8">
      {/* Order Item Summary */}
      <Card className="p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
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
            <div className="min-w-0 space-y-1">
              <p className="text-xs font-mono font-bold text-[#D9A441]">
                {stall.stallName} · {stall.marketName}
              </p>
              <h2 className="text-lg sm:text-xl font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] truncate">
                {item.itemName}
              </h2>
              <p className="text-xs text-[#333333] dark:text-[#F5F5F5]">
                {activeVariant
                  ? `${activeVariant.label} · ${formatNaira(activeVariant.price)}`
                  : `${priceDisplay.fullText} per ${item.unit}`}{' '}
                · {item.category}
              </p>
              {variants.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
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
                        }}
                        className={`px-2.5 py-1 rounded-md text-xs font-extrabold border cursor-pointer transition-colors ${
                          active
                            ? 'bg-[#D9A441] text-[#0A0A0A] border-[#0A0A0A]'
                            : 'bg-[#F5F5F5] dark:bg-[#333333] text-[#0A0A0A] dark:text-[#FFFFFF] border-transparent hover:border-[#D9A441]'
                        }`}
                      >
                        {v.label} · {formatNaira(v.price)}
                      </button>
                    );
                  })}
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
                className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#D9A441] text-[#0A0A0A] hover:bg-[#D9A441]/90 cursor-pointer"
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
                className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#D9A441] text-[#0A0A0A] hover:bg-[#D9A441]/90 cursor-pointer"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>

            <div className="text-right">
              <p className="text-[11px] uppercase tracking-wider text-[#333333] dark:text-[#F5F5F5]">
                Product Price
              </p>
              <p className="font-mono text-xl font-extrabold text-[#D9A441]">
                {formatNaira(productPrice)}
              </p>
            </div>
          </div>
        </div>
      </Card>

      {/* Transaction Type Selector before Pay button */}
      <section className="space-y-4">
        <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#0A0A0A] dark:text-[#FFFFFF]">
          How Do You Want To Pay?
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-stretch">
          {/* 1. SAFE PAY - Recommended ✅ [Gold border] */}
          <Card
            onClick={() => handleSelectType('safe_pay')}
            className={`p-5 flex flex-col justify-between gap-5 cursor-pointer transition-all border-2 border-[#D9A441] ${
              selectedType === 'safe_pay'
                ? 'ring-2 ring-[#D9A441] ring-offset-2 ring-offset-[#FFFFFF] dark:ring-offset-[#0A0A0A]'
                : ''
            }`}
          >
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-base font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                  SAFE PAY - Recommended ✅
                </h3>
                {selectedType === 'safe_pay' && (
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#D9A441] text-[#0A0A0A] shrink-0">
                    <Check className="h-3.5 w-3.5" />
                  </span>
                )}
              </div>

              <p className="text-sm text-[#333333] dark:text-[#F5F5F5] leading-relaxed">
                Pay to EGO OLE. We hold your money. Vendor delivers, you confirm, we pay vendor.
              </p>

              <p className="text-xs font-semibold text-[#D9A441]">
                EGO OLE Fee: 3% - Only on completed orders
              </p>
            </div>

            <Button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleSelectType('safe_pay');
              }}
              className="w-full"
            >
              Pay with Safe Pay
            </Button>
          </Card>

          {/* 2. PAY ON DELIVERY + WEIGH */}
          <Card
            onClick={() => handleSelectType('pay_on_delivery')}
            className={`p-5 flex flex-col justify-between gap-5 cursor-pointer transition-all ${
              selectedType === 'pay_on_delivery'
                ? 'border-2 border-[#D9A441] ring-2 ring-[#D9A441] ring-offset-2 ring-offset-[#FFFFFF] dark:ring-offset-[#0A0A0A]'
                : 'border border-[#F5F5F5] dark:border-[#333333] hover:border-[#D9A441]'
            }`}
          >
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-base font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                  PAY ON DELIVERY + WEIGH
                </h3>
                {selectedType === 'pay_on_delivery' && (
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#D9A441] text-[#0A0A0A] shrink-0">
                    <Check className="h-3.5 w-3.5" />
                  </span>
                )}
              </div>

              <p className="text-sm text-[#333333] dark:text-[#F5F5F5] leading-relaxed">
                Pay cash / transfer when goods arrive. We weigh together, you confirm before you pay.
              </p>

              <p className="text-xs font-semibold text-[#333333] dark:text-[#F5F5F5]">
                No EGO OLE fee. You pay vendor direct on delivery.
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

          {/* 3. PAY VENDOR DIRECT */}
          <Card
            onClick={() => handleSelectType('direct')}
            className={`p-5 flex flex-col justify-between gap-5 cursor-pointer transition-all ${
              selectedType === 'direct'
                ? 'border-2 border-[#D9A441] ring-2 ring-[#D9A441] ring-offset-2 ring-offset-[#FFFFFF] dark:ring-offset-[#0A0A0A]'
                : 'border border-[#F5F5F5] dark:border-[#333333] hover:border-[#D9A441]'
            }`}
          >
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-base font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                  PAY VENDOR DIRECT
                </h3>
                {selectedType === 'direct' && (
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#D9A441] text-[#0A0A0A] shrink-0">
                    <Check className="h-3.5 w-3.5" />
                  </span>
                )}
              </div>

              <p className="text-sm text-[#333333] dark:text-[#F5F5F5] leading-relaxed">
                Pay vendor direct on WhatsApp. Fast, but EGO OLE cannot protect you.
              </p>

              <p className="text-xs font-semibold text-[#333333] dark:text-[#F5F5F5]">
                Warning: No protection
              </p>
            </div>

            <Button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleSelectType('direct');
              }}
              className="w-full"
            >
              Pay Vendor Direct
            </Button>
          </Card>
        </div>

        <p className="text-center text-xs text-[#333333] dark:text-[#F5F5F5] pt-1">
          Know Before You Buy. WhatsApp Support: 0911 658 6105
        </p>
      </section>

      {/* Total Breakdown, Buyer Details & Pay Button */}
      <Card className="p-5 sm:p-6 space-y-5 border-2 border-[#F5F5F5] dark:border-[#333333]">
        {!selectedType ? (
          <p className="text-sm font-semibold text-[#333333] dark:text-[#F5F5F5]">
            Please pick 1 payment option above to enter your details, see your total, and save your order.
          </p>
        ) : (
          <div className="space-y-5">
            <div className="space-y-3">
              <div className="flex items-center justify-between text-sm text-[#333333] dark:text-[#F5F5F5]">
                <span>Product Price ({quantity} {effectiveUnitLabel}{quantity > 1 && !activeVariant ? 's' : ''})</span>
                <span className="font-mono font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]">
                  {formatNaira(productPrice)}
                </span>
              </div>

              {selectedType === 'safe_pay' ? (
                <div className="flex items-center justify-between text-sm text-[#333333] dark:text-[#F5F5F5]">
                  <span>3% Safe Pay Fee</span>
                  <span className="font-mono font-semibold text-[#D9A441]">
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
                      ? 'Total = Product Price + 3% Fee'
                      : 'Total = Product Price only'}
                  </p>
                  <p className="text-xs text-[#333333] dark:text-[#F5F5F5]">
                    {selectedType === 'safe_pay'
                      ? 'Held safely by EGO OLE until you confirm delivery.'
                      : selectedType === 'pay_on_delivery'
                        ? 'Pay vendor direct when goods arrive and are weighed together.'
                        : 'Pay vendor direct via WhatsApp.'}
                  </p>
                </div>
                <span className="font-mono text-2xl font-extrabold text-[#D9A441] shrink-0">
                  {formatNaira(finalTotal)}
                </span>
              </div>
            </div>

            {/* Buyer Contact Details saved to order before WhatsApp */}
            <div className="pt-4 border-t border-[#F5F5F5] dark:border-[#333333] space-y-3">
              <p className="text-sm font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                Your Order Details (Saved before WhatsApp)
              </p>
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
                    placeholder="e.g. Mama Chisom"
                    className="w-full h-11 rounded-lg border border-[#333333]/30 dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#0A0A0A] px-3 text-sm font-medium text-[#0A0A0A] dark:text-[#FFFFFF] focus:border-[#D9A441] focus:outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="checkout-buyer-phone"
                    className="block text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF]"
                  >
                    Your WhatsApp / Phone Number *
                  </label>
                  <input
                    id="checkout-buyer-phone"
                    type="tel"
                    value={buyerPhone}
                    onChange={(e) => {
                      setBuyerPhone(e.target.value);
                      setOrderError('');
                    }}
                    placeholder="e.g. 0803 123 4567"
                    className="w-full h-11 rounded-lg border border-[#333333]/30 dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#0A0A0A] px-3 text-sm font-medium text-[#0A0A0A] dark:text-[#FFFFFF] focus:border-[#D9A441] focus:outline-none"
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <label
                  htmlFor="checkout-delivery-note"
                  className="block text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF]"
                >
                  Delivery Address or Note (Optional)
                </label>
                <input
                  id="checkout-delivery-note"
                  type="text"
                  value={deliveryNote}
                  onChange={(e) => setDeliveryNote(e.target.value)}
                  placeholder="e.g. Drop at UNIZIK Temp Site gate before 4pm"
                  className="w-full h-11 rounded-lg border border-[#333333]/30 dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#0A0A0A] px-3 text-sm font-medium text-[#0A0A0A] dark:text-[#FFFFFF] focus:border-[#D9A441] focus:outline-none"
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
          disabled={!selectedType || savingOrder}
          onClick={handlePay}
          className="w-full"
        >
          {savingOrder ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <ShieldCheck className="h-4 w-4" />
          )}
          {savingOrder
            ? 'Saving Order...'
            : !selectedType
              ? 'Select Payment Type Above'
              : selectedType === 'safe_pay'
                ? `Save & Pay ${formatNaira(finalTotal)} with Safe Pay`
                : selectedType === 'pay_on_delivery'
                  ? `Save & Confirm Pay On Delivery (${formatNaira(finalTotal)})`
                  : `Save & Pay Vendor Direct (${formatNaira(finalTotal)})`}
        </Button>

        {orderSubmitted && savedOrder && selectedType && (
          <div className="rounded-xl border-2 border-[#D9A441] bg-[#F5F5F5] dark:bg-[#333333]/50 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="inline-flex items-center gap-2 text-sm font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                <CheckCircle2 className="h-5 w-5 text-[#D9A441]" />
                <span>Order Saved! Ref: #{savedOrder.orderCode}</span>
              </div>
              <span className="font-mono text-xs font-bold px-2.5 py-1 rounded bg-[#0A0A0A] text-[#D9A441]">
                SAVED TO EGO OLE
              </span>
            </div>
            <p className="text-sm font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
              {selectedType === 'safe_pay'
                ? `Safe Pay Order Ready — Total ${formatNaira(finalTotal)} (includes ${formatNaira(safePayFee)} Safe Pay fee)`
                : selectedType === 'pay_on_delivery'
                  ? `Pay On Delivery + Weigh Saved — Total ${formatNaira(finalTotal)} due on delivery`
                  : `Direct Vendor Order Saved — Total ${formatNaira(finalTotal)}`}
            </p>
            <a
              href={whatsappConfirmUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-lg bg-[#25D366] px-5 py-3 text-sm font-bold text-[#FFFFFF] hover:bg-[#25D366]/90 transition-colors"
            >
              <MessageCircle className="h-4 w-4" />
              {selectedType === 'safe_pay'
                ? 'Continue to Safe Pay on WhatsApp (0911 658 6105)'
                : `Continue to Message ${stall.vendorName} on WhatsApp`}
            </a>
          </div>
        )}
      </Card>
    </div>
  );
};
