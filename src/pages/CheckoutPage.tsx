import React, { useEffect, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useMarket } from '../context/MarketContext';
import { formatProductPriceDisplay, getEffectivePriceBounds } from '../lib/pricingUtils';
import { CheckoutPanel } from '../components/CheckoutPanel';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';

export const CheckoutPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { stalls, stallItems, refreshPaymentSettings } = useMarket();

  useEffect(() => {
    void refreshPaymentSettings();
  }, [refreshPaymentSettings]);

  const stallIdParam = searchParams.get('stallId');
  const itemIdParam = searchParams.get('itemId');
  const qtyParam = Math.max(1, Number(searchParams.get('qty')) || 1);
  const variantParam = searchParams.get('variant') || undefined;
  const rawMethodParam = searchParams.get('method');
  const lockedMethod =
    rawMethodParam === 'direct'
      ? ('direct' as const)
      : rawMethodParam === 'safe_pay'
        ? ('safe_pay' as const)
        : undefined;

  const activeItems = useMemo(
    () =>
      stallItems.filter(
        (si) =>
          si.status === 'active' &&
          !si.hiddenByAdmin &&
          si.inStock !== false &&
          getEffectivePriceBounds(si).hasValidPrice
      ),
    [stallItems]
  );

  const selectedItem = useMemo(() => {
    if (itemIdParam) {
      const exact = activeItems.find((si) => si.id === itemIdParam);
      if (exact) return exact;
    }
    if (stallIdParam) {
      const firstInStall = activeItems.find((si) => si.stallId === stallIdParam);
      if (firstInStall) return firstInStall;
    }
    return activeItems[0];
  }, [activeItems, itemIdParam, stallIdParam]);

  const selectedStall = useMemo(() => {
    if (!selectedItem) return undefined;
    return stalls.find((s) => s.id === selectedItem.stallId);
  }, [stalls, selectedItem]);

  if (!selectedItem || !selectedStall) {
    return (
      <div className="mx-auto max-w-5xl px-4 sm:px-6 py-12 space-y-8">
        <div className="text-center space-y-4">
          <h1 className="text-2xl font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
            Checkout
          </h1>
          <p className="text-sm text-[#333333] dark:text-[#F5F5F5]">
            No product selected yet. Browse an online stall to choose an item.
          </p>
          <Button asChild>
            <Link to="/stalls">Browse Online Stalls</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-2">
          <Link
            to={`/stall/${selectedStall.slug || selectedStall.id}`}
            className="inline-flex items-center gap-2 text-xs font-semibold text-[#333333] dark:text-[#F5F5F5] hover:text-[#D4AF37]"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to {selectedStall.stallName}
          </Link>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0A0A0A] dark:text-[#FFFFFF]">
            {lockedMethod === 'direct'
              ? 'Pay Direct to Vendor'
              : 'EGO OLE SafePay Checkout'}
          </h1>
        </div>

        {activeItems.length > 1 && (
          <Card className="p-2.5 flex items-center gap-2">
            <label
              htmlFor="checkout-item-select"
              className="text-xs font-semibold text-[#333333] dark:text-[#F5F5F5] whitespace-nowrap"
            >
              Change item:
            </label>
            <select
              id="checkout-item-select"
              value={selectedItem.id}
              onChange={(e) => {
                const next = activeItems.find((it) => it.id === e.target.value);
                if (next) {
                  setSearchParams({
                    stallId: next.stallId,
                    itemId: next.id,
                    ...(lockedMethod ? { method: lockedMethod } : {}),
                  });
                }
              }}
              className="h-8 max-w-[220px] rounded-md border border-[#F5F5F5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#0A0A0A] px-2 text-xs font-semibold text-[#0A0A0A] dark:text-[#FFFFFF] focus:border-[#D4AF37] focus:outline-none"
            >
              {activeItems.map((it) => {
                const disp = formatProductPriceDisplay(it);
                return (
                  <option key={it.id} value={it.id}>
                    {it.itemName} ({disp.headline})
                  </option>
                );
              })}
            </select>
          </Card>
        )}
      </div>

      <CheckoutPanel
        item={selectedItem}
        stall={selectedStall}
        initialQuantity={qtyParam}
        initialVariantLabel={variantParam}
        lockedMethod={lockedMethod}
      />
    </div>
  );
};
