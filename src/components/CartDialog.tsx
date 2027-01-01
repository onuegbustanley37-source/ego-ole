import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { MessageCircle, Minus, Plus, ShoppingCart, Trash2, WifiOff } from 'lucide-react';
import { useMarket } from '../context/MarketContext';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { getEffectiveVendorTown } from '../lib/deliveryUtils';
import { buildLockedWhatsAppMessage, createAndSavePriceSnapshot, generateEgoOrderId } from '../lib/orderSnapshot';
import { formatProductPriceDisplay } from '../lib/pricingUtils';
import { getDefaultCategoryImage, resolveProductImage } from '../lib/trendingMedia';
import { formatNaira, formatWhatsAppUrl, getStoreDisplayInfo } from '../lib/utils';
import { getDerivedPaymentControls } from '../lib/vendorPlans';
import { BuyerProtectionNotice } from './TrustSignals';
import { MarketImage } from './MarketImage';
import { Button } from './ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './ui/dialog';

export const CartDialog: React.FC = () => {
  const {
    cart,
    cartCount,
    cartDrawerOpen,
    setCartDrawerOpen,
    updateCartQuantity,
    removeFromCart,
    clearCart,
    stallItems,
    stalls,
    paymentSettings,
    refreshPaymentSettings,
    recordWhatsAppInquiryOrder,
  } = useMarket();
  const isOnline = useOnlineStatus();

  const paymentControls = getDerivedPaymentControls(paymentSettings);
  const showSafePay = paymentControls.showSafePay;
  const showDirectPay = paymentControls.showDirectPay;
  const showWhatsApp = paymentControls.showWhatsApp;
  const canCheckoutInApp = showSafePay || showDirectPay;

  useEffect(() => {
    if (cartDrawerOpen) {
      void refreshPaymentSettings();
    }
  }, [cartDrawerOpen]);

  const pricedTotal = cart.reduce(
    (sum, item) => sum + (item.price > 0 ? item.price * item.quantity : 0),
    0
  );

  return (
    <Dialog open={cartDrawerOpen} onOpenChange={setCartDrawerOpen}>
      <DialogContent className="p-0 overflow-hidden bg-[#FFFFFF] dark:bg-[#0A0A0A] border-2 border-[#0A0A0A] dark:border-[#D4AF37] max-w-xl">
        <div className="bg-[#0A0A0A] text-[#FFFFFF] px-6 py-4 border-b-2 border-[#D4AF37]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg font-extrabold text-[#FFFFFF]">
              <ShoppingCart className="h-5 w-5 text-[#D4AF37]" />
              My Market Cart ({cartCount})
            </DialogTitle>
            <DialogDescription className="text-xs text-[#FFFFFF]/80">
              {showSafePay
                ? 'Review locked item prices and check out securely.'
                : 'Review items and send your inquiry on WhatsApp.'}
            </DialogDescription>
          </DialogHeader>
        </div>

        <div className="p-5 sm:p-6 space-y-4 max-h-[75vh] overflow-y-auto">
          {!isOnline && (
            <div
              role="status"
              aria-live="polite"
              className="rounded-lg border border-[#D4AF37] bg-[#0A0A0A] px-3.5 py-2.5 text-xs font-bold text-[#FFFFFF] flex items-center gap-2"
            >
              <WifiOff className="h-3.5 w-3.5 text-[#D4AF37] shrink-0" />
              <span>
                Internet connection is required for Orders &amp; WhatsApp Chat. Your saved cart works offline.
              </span>
            </div>
          )}
          {cart.length === 0 ? (
            <div className="py-8 text-center space-y-3">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#F5F5F5] dark:bg-[#333333] text-[#D4AF37]">
                <ShoppingCart className="h-6 w-6" />
              </div>
              <p className="text-sm font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                Your cart is empty
              </p>
              <p className="text-xs text-[#333333] dark:text-[#F5F5F5]">
                {!canCheckoutInApp
                  ? "Tap any product card in a stall to message the vendor with I'm Interested."
                  : 'Tap any product card in a stall to pick size & tap Add to Cart.'}
              </p>
              <Button asChild size="sm" onClick={() => setCartDrawerOpen(false)}>
                <Link to="/stalls">Browse Stalls</Link>
              </Button>
            </div>
          ) : (
            <>
              <div className="divide-y divide-[#F5F5F5] dark:divide-[#333333]">
                {cart.map((ci) => {
                  const lineTotal = ci.price > 0 ? ci.price * ci.quantity : 0;
                  const priceDisp = formatProductPriceDisplay({
                    price: ci.price,
                    priceVaries: false,
                    pricingMode: 'single',
                    unit: ci.unit,
                  });
                  const unitLabel = ci.variantLabel || ci.unit;
                  const lockedOrderId = generateEgoOrderId();
                  const lockedTimeMs = Date.now();
                  const waMessage = buildLockedWhatsAppMessage({
                    itemName: ci.itemName,
                    sizeLabel: unitLabel,
                    stallName: ci.stallName,
                    unitPrice: ci.price,
                    lockedTotalPrice: lineTotal > 0 ? lineTotal : ci.price,
                    qty: ci.quantity,
                    orderId: lockedOrderId,
                    timestampMs: lockedTimeMs,
                  });
                  const liveItem = stallItems.find((si) => si.id === ci.stallItemId);
                  const liveStall = stalls.find((st) => st.id === ci.stallId);
                  const livePhoto = resolveProductImage({
                    itemName: liveItem?.itemName || ci.itemName,
                    category: liveItem?.category || '',
                    photo: liveItem?.photo || ci.photo,
                    extraPhotos: liveItem?.extraPhotos,
                  });
                  const variantQuery = ci.variantLabel
                    ? `&variant=${encodeURIComponent(ci.variantLabel)}`
                    : '';

                  return (
                    <div key={ci.stallItemId} className="py-3.5 space-y-3">
                      <div className="flex items-start gap-3">
                        <div className="w-16 aspect-[4/3] rounded-xl overflow-hidden bg-[#1B1B1B] border border-[#E5E5E5] shrink-0">
                          <MarketImage
                            src={livePhoto}
                            fallbackSrc={getDefaultCategoryImage(liveItem?.category)}
                            alt={ci.itemName}
                            fallbackLabel="No Picture"
                            fitMode="cover"
                            objectPosition="center"
                            className="w-full h-full"
                          />
                        </div>

                        <div className="min-w-0 flex-1 space-y-1">
                          {(() => {
                            const cartDisp = getStoreDisplayInfo({
                              realName: liveStall?.vendorName,
                              brandName: liveStall?.brandName || ci.stallName,
                              stallName: liveStall?.stallName || ci.stallName,
                            });
                            return (
                              <p className="text-[11px] font-bold text-[#D4AF37] truncate">
                                {cartDisp.mainName}
                                {cartDisp.byline ? (
                                  <span className="font-semibold text-[#666666] dark:text-[#BBBBBB]">
                                    {' '}{cartDisp.byline}
                                  </span>
                                ) : null}
                              </p>
                            );
                          })()}
                          <p className="text-sm font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] truncate">
                            {ci.itemName}
                            {ci.variantLabel ? ` (${ci.variantLabel})` : ''}
                          </p>
                          <p className="text-xs text-[#333333] dark:text-[#F5F5F5]">
                            {priceDisp.hasValidPrice
                              ? showSafePay
                                ? `${formatNaira(ci.price)} / ${unitLabel} (Locked)`
                                : `${formatNaira(ci.price)} / ${unitLabel}`
                              : `Price not added yet (${unitLabel})`}
                          </p>
                        </div>

                        <button
                          type="button"
                          aria-label={`Remove ${ci.itemName} from cart`}
                          onClick={() => removeFromCart(ci.stallItemId)}
                          className="h-8 w-8 rounded-lg flex items-center justify-center text-[#DC2626] hover:bg-[#DC2626]/10 cursor-pointer shrink-0"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2.5">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            aria-label={`Decrease quantity of ${ci.itemName}`}
                            onClick={() => updateCartQuantity(ci.stallItemId, ci.quantity - 1)}
                            className="h-8 w-8 rounded-lg bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 flex items-center justify-center cursor-pointer"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="w-8 text-center font-mono text-sm font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                            {ci.quantity}
                          </span>
                          <button
                            type="button"
                            aria-label={`Increase quantity of ${ci.itemName}`}
                            onClick={() => updateCartQuantity(ci.stallItemId, ci.quantity + 1)}
                            className="h-8 w-8 rounded-lg bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 flex items-center justify-center cursor-pointer"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                          {lineTotal > 0 && (
                            <span className="ml-2 font-mono text-sm font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                              {formatNaira(lineTotal)}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          {showWhatsApp && ci.price > 0 && (
                            isOnline ? (
                              <a
                                href={formatWhatsAppUrl(ci.vendorPhone, waMessage)}
                                target="_blank"
                                rel="noreferrer"
                                onClick={() => {
                                  createAndSavePriceSnapshot({
                                    orderId: lockedOrderId,
                                    stallId: ci.stallId,
                                    stallName: ci.stallName,
                                    itemId: ci.stallItemId,
                                    itemName: ci.itemName,
                                    sizeLabel: unitLabel,
                                    lockedUnitPrice: ci.price,
                                    qty: ci.quantity,
                                    timestampMs: lockedTimeMs,
                                  });
                                  void recordWhatsAppInquiryOrder({
                                    orderCode: lockedOrderId,
                                    stallId: ci.stallId,
                                    stallName: ci.stallName,
                                    vendorName: liveStall?.vendorName || ci.stallName,
                                    vendorPhone: ci.vendorPhone,
                                    vendorOwnerId: liveStall?.ownerId || liveStall?.vendorId,
                                    vendorState: liveStall?.state,
                                    vendorTown: liveStall ? getEffectiveVendorTown(liveStall) : undefined,
                                    stallItemId: ci.stallItemId,
                                    itemId: liveItem?.itemId || ci.stallItemId,
                                    itemName: ci.itemName,
                                    sizeLabel: unitLabel,
                                    unitPrice: ci.price,
                                    quantity: ci.quantity,
                                    timestampMs: lockedTimeMs,
                                  });
                                }}
                                className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-[#25D366] text-[#FFFFFF] text-xs font-bold hover:bg-[#25D366]/90"
                              >
                                <MessageCircle className="h-3.5 w-3.5" />
                                I&apos;m Interested
                              </a>
                            ) : (
                              <span className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-[#333333]/80 text-[#FFFFFF]/80 text-[11px] font-bold">
                                <WifiOff className="h-3 w-3 text-[#D4AF37]" />
                                Offline
                              </span>
                            )
                          )}
                          {canCheckoutInApp && ci.price > 0 && (
                            isOnline ? (
                              <Link
                                to={`/checkout?stallId=${ci.stallId}&itemId=${ci.stallItemId}&qty=${ci.quantity}&method=${showSafePay ? 'safe_pay' : 'direct'}${variantQuery}`}
                                onClick={() => setCartDrawerOpen(false)}
                                className="inline-flex items-center justify-center h-8 px-3 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-[#FFFFFF] text-xs font-extrabold whitespace-nowrap shrink-0 transition-colors"
                              >
                                {showSafePay ? 'Pay Safely via EGO OLE' : 'Pay Direct / Checkout'}
                              </Link>
                            ) : (
                              <button
                                type="button"
                                disabled
                                className="inline-flex items-center justify-center h-8 px-3 rounded-lg bg-[#333333] text-[#FFFFFF]/70 text-xs font-extrabold whitespace-nowrap shrink-0 opacity-75 cursor-not-allowed"
                              >
                                Internet Needed
                              </button>
                            )
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="pt-3 border-t border-[#F5F5F5] dark:border-[#333333] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-xs text-[#333333] dark:text-[#F5F5F5]">
                    {showSafePay ? 'Cart Total (Exact Locked Prices)' : 'Cart Total'}
                  </p>
                  <p className="font-mono text-xl font-extrabold text-[#D4AF37]">
                    {pricedTotal > 0 ? formatNaira(pricedTotal) : 'Price not added yet'}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={clearCart}
                    className="h-10 px-3.5 rounded-lg border border-[#DC2626] text-[#DC2626] hover:bg-[#DC2626]/10 text-xs font-bold cursor-pointer"
                  >
                    Clear Cart
                  </button>
                  {canCheckoutInApp && (() => {
                    const firstPriced = cart.find((ci) => ci.price > 0);
                    if (!firstPriced) return null;
                    if (!isOnline) {
                      return (
                        <Button
                          type="button"
                          disabled
                          className="bg-[#333333] text-[#FFFFFF] opacity-75 whitespace-nowrap"
                        >
                          <WifiOff className="h-3.5 w-3.5" />
                          Internet Needed for Order
                        </Button>
                      );
                    }
                    const variantQuery = firstPriced.variantLabel
                      ? `&variant=${encodeURIComponent(firstPriced.variantLabel)}`
                      : '';
                    return (
                      <Button asChild onClick={() => setCartDrawerOpen(false)} className="bg-[#16A34A] hover:bg-[#15803D] text-[#FFFFFF] whitespace-nowrap">
                        <Link
                          to={`/checkout?stallId=${firstPriced.stallId}&itemId=${firstPriced.stallItemId}&qty=${firstPriced.quantity}&method=${showSafePay ? 'safe_pay' : 'direct'}${variantQuery}`}
                        >
                          {showSafePay ? 'Pay Safely via EGO OLE' : 'Proceed to Direct Pay'}
                        </Link>
                      </Button>
                    );
                  })()}
                </div>
              </div>

              {showSafePay && <BuyerProtectionNotice compact />}
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};
