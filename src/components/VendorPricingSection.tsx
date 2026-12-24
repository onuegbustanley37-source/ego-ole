import React, { useMemo, useState } from 'react';
import { Camera, Check, Clock, Crown, Package, Store } from 'lucide-react';
import { useMarket } from '../context/MarketContext';
import {
  computeVendorPlanStatus,
  formatDurationLabelFromHours,
  getBillingTypeLabel,
  inferBillingTypeFromPlan,
  VendorPlanDefinition,
} from '../lib/vendorPlans';
import { Button } from './ui/button';
import { Card } from './ui/card';

export { EGO_OLE_PLANS as VENDOR_PLANS } from '../lib/vendorPlans';

interface VendorPricingSectionProps {
  redirectToDashboard?: boolean;
  collapsible?: boolean;
}

export const VendorPricingSection: React.FC<VendorPricingSectionProps> = ({
  collapsible = false,
}) => {
  const {
    activeActorId,
    currentVendor,
    vendorPlan,
    openPlanPaymentModal,
    activateStarterPlan,
    vendorPlanDefinitions,
  } = useMarket();

  const [activatingPlanId, setActivatingPlanId] = useState<string | null>(null);
  const [confirmationMsg, setConfirmationMsg] = useState<string | null>(null);
  const [planError, setPlanError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(!collapsible);

  const visiblePlans = useMemo(
    () => vendorPlanDefinitions.filter((p) => p.isActive !== false),
    [vendorPlanDefinitions]
  );

  const planStatus = useMemo(
    () => computeVendorPlanStatus(currentVendor, vendorPlan, Date.now(), vendorPlanDefinitions),
    [currentVendor, vendorPlan, vendorPlanDefinitions]
  );

  const firstFreePlan = visiblePlans.find((p) => p.amountNaira <= 0) || visiblePlans[0];
  const maxPhotosAcrossPlans = Math.max(
    1,
    ...visiblePlans.map((p) => p.maxPhotosPerProduct || 1)
  );

  const gridColsClass =
    visiblePlans.length === 1
      ? 'md:grid-cols-1 max-w-md mx-auto'
      : visiblePlans.length === 2
        ? 'md:grid-cols-2'
        : visiblePlans.length === 3
          ? 'md:grid-cols-3'
          : visiblePlans.length === 4
            ? 'md:grid-cols-2 lg:grid-cols-4'
            : visiblePlans.length === 5
              ? 'md:grid-cols-3 lg:grid-cols-5'
              : 'md:grid-cols-3 xl:grid-cols-4';

  const handlePlanClick = async (plan: VendorPlanDefinition) => {
    setPlanError(null);
    setConfirmationMsg(null);

    if (plan.amountNaira <= 0) {
      if (!activeActorId) {
        openPlanPaymentModal(plan.id);
        return;
      }
      setActivatingPlanId(plan.id);
      try {
        await activateStarterPlan(plan.id);
        const durText = plan.durationLabel || formatDurationLabelFromHours(plan.durationHours);
        setConfirmationMsg(`${plan.name} (${durText}) activated on your vendor account.`);
      } catch (err) {
        setPlanError(err instanceof Error ? err.message : `Unable to activate ${plan.name}.`);
      } finally {
        setActivatingPlanId(null);
      }
      return;
    }

    openPlanPaymentModal(plan.id);
  };

  if (visiblePlans.length === 0) {
    return null;
  }

  return (
    <section className={`mx-auto max-w-7xl ${expanded ? 'space-y-4 px-4 sm:px-6 py-4' : 'px-4 sm:px-6 py-1'}`}>
      <div
        className={`flex flex-wrap items-center justify-between gap-2 transition-all ${
          !expanded && collapsible
            ? 'rounded-xl border border-[#D4AF37]/40 bg-[#0A0A0A] p-3 sm:p-4 text-[#FFFFFF]'
            : 'pb-1'
        }`}
      >
        <div>
          <h2 className="text-base sm:text-xl font-extrabold tracking-tight text-[#0A0A0A] dark:text-[#FFFFFF]">
            Stall &amp; Vendor Pricing
          </h2>
          <p className="text-xs sm:text-sm text-[#333333] dark:text-[#CCCCCC]">
            {visiblePlans.length} {visiblePlans.length === 1 ? 'plan' : 'plans'} from{' '}
            {firstFreePlan?.priceDisplay || '₦0'} · Bank Transfer or Paystack
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {activeActorId && (
            <span className="hidden sm:inline text-xs font-mono font-bold text-[#D4AF37]">
              {planStatus.plan.name.toUpperCase()} ({planStatus.isExpired ? 'EXPIRED' : planStatus.remainingLabel})
            </span>
          )}
          {collapsible && (
            <Button
              type="button"
              size="sm"
              onClick={() => setExpanded((prev) => !prev)}
              className="h-8 px-3 text-xs font-extrabold bg-[#D4AF37] hover:bg-[#D4AF37]/90 text-[#0A0A0A]"
            >
              {expanded ? 'Hide Plans' : 'View Plans'}
            </Button>
          )}
        </div>
      </div>

      {!expanded ? null : (
        <>
          {planError && (
            <div
              role="alert"
              className="rounded-xl border-2 border-[#DC2626] bg-[#DC2626]/10 px-4 py-3 text-xs sm:text-sm font-bold text-[#DC2626]"
            >
              {planError}
            </div>
          )}

          {confirmationMsg && (
            <div className="rounded-xl border border-[#D4AF37] bg-[#FFFFFF] dark:bg-[#0A0A0A] px-4 py-3 text-xs sm:text-sm font-semibold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-2">
              <Check className="h-4 w-4 text-[#D4AF37] shrink-0" />
              <span>{confirmationMsg}</span>
            </div>
          )}

          <div className={`flex overflow-x-auto snap-x snap-mandatory gap-3 pb-2 md:grid ${gridColsClass} md:overflow-visible md:gap-4 items-stretch`}>
            {visiblePlans.map((plan) => {
              const isCurrentPlan = Boolean(
                activeActorId && planStatus.plan.id === plan.id && !planStatus.isExpired
              );
              const popularBadge = plan.badge || (plan.highlight ? 'MOST POPULAR' : undefined);
              const durationText = plan.durationLabel || formatDurationLabelFromHours(plan.durationHours);
              const isActivating = activatingPlanId === plan.id;

              return (
                <Card
                  key={plan.id}
                  className={`relative min-w-[250px] w-[74vw] max-w-[290px] md:w-auto md:min-w-0 md:max-w-none shrink-0 snap-start p-4 sm:p-5 flex flex-col justify-between gap-4 ${
                    plan.highlight
                  ? 'border-2 border-[#D4AF37]'
                  : isCurrentPlan
                    ? 'border-2 border-[#0A0A0A] dark:border-[#D4AF37]'
                    : 'border border-[#F5F5F5] dark:border-[#333333]'
              }`}
            >
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-1.5 min-h-[20px]">
                    {popularBadge && (
                      <span className="inline-block rounded-md bg-[#D4AF37] px-2.5 py-0.5 text-[10px] font-mono font-extrabold tracking-wider text-[#0A0A0A]">
                        {popularBadge}
                      </span>
                    )}
                    {plan.verifiedBadge && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-[#0A0A0A] text-[#D4AF37] border border-[#D4AF37] px-2 py-0.5 text-[10px] font-mono font-extrabold tracking-wider">
                        <Crown className="h-3 w-3" />
                        VERIFIED + TOP
                      </span>
                    )}
                    {isCurrentPlan && (
                      <span className="inline-block rounded-md bg-[#0A0A0A] text-[#D4AF37] border border-[#D4AF37] px-2 py-0.5 text-[10px] font-mono font-extrabold tracking-wider">
                        ACTIVE
                      </span>
                    )}
                  </div>
                  <h3 className="text-lg font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                    {plan.name}
                  </h3>
                  <div className="flex items-baseline gap-1">
                    <span className="font-mono text-2xl font-extrabold text-[#D4AF37]">
                      {plan.priceDisplay}
                    </span>
                    <span className="text-xs font-bold text-[#333333] dark:text-[#F5F5F5]">
                      {plan.periodLabel}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <div className="inline-flex items-center gap-1.5 rounded-md bg-[#F5F5F5] dark:bg-[#1A1A1A] border border-[#D4AF37]/50 px-2.5 py-1 text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                      <Camera className="h-3.5 w-3.5 text-[#D4AF37] shrink-0" />
                      <span>
                        {plan.maxPhotosPerProduct}{' '}
                        {plan.maxPhotosPerProduct === 1 ? 'photo' : 'photos'} / product
                      </span>
                    </div>
                    <div className="inline-flex items-center gap-1 rounded-md bg-[#F5F5F5] dark:bg-[#1A1A1A] px-2 py-1 text-[11px] font-bold text-[#333333] dark:text-[#F5F5F5]">
                      <Package className="h-3 w-3 text-[#D4AF37] shrink-0" />
                      <span>
                        {plan.productLimit < 0
                          ? 'Unlimited products'
                          : `Max ${plan.productLimit} ${plan.productLimit === 1 ? 'product' : 'products'}`}
                      </span>
                    </div>
                    <div className="inline-flex items-center gap-1 rounded-md bg-[#D4AF37]/15 border border-[#D4AF37]/40 px-2 py-1 text-[11px] font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                      <span>
                        {plan.dailyUploadLimit < 0
                          ? 'Unlimited/day'
                          : `${plan.dailyUploadLimit}/day upload`}
                      </span>
                    </div>
                    <div className="inline-flex items-center gap-1 rounded-md bg-[#F5F5F5] dark:bg-[#1A1A1A] px-2 py-1 text-[11px] font-bold text-[#333333] dark:text-[#F5F5F5]">
                      <Store className="h-3 w-3 text-[#D4AF37] shrink-0" />
                      <span>
                        {(plan.maxStalls ?? 1) < 0
                          ? 'Unlimited stalls'
                          : `Max ${plan.maxStalls ?? 1} ${(plan.maxStalls ?? 1) === 1 ? 'stall' : 'stalls'}`}
                      </span>
                    </div>
                    <div className="inline-flex items-center gap-1 rounded-md bg-[#F5F5F5] dark:bg-[#1A1A1A] px-2 py-1 text-[11px] font-bold text-[#333333] dark:text-[#F5F5F5]">
                      <Clock className="h-3 w-3 text-[#D4AF37] shrink-0" />
                      <span>{getBillingTypeLabel(inferBillingTypeFromPlan(plan))} · {durationText}</span>
                    </div>
                  </div>
                </div>

                <ul className="space-y-2 pt-2 border-t border-[#F5F5F5] dark:border-[#333333]">
                  {plan.bullets.map((feat, idx) => (
                    <li
                      key={`${plan.id}_feat_${idx}`}
                      className="flex items-start gap-2 text-xs sm:text-sm text-[#333333] dark:text-[#F5F5F5]"
                    >
                      <Check className="h-4 w-4 text-[#D4AF37] shrink-0 mt-0.5" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>

                {plan.afterExpiryAction && (
                  <p className="text-[11px] leading-snug text-[#333333]/85 dark:text-[#F5F5F5]/75 pt-1 border-t border-dashed border-[#333333]/15 dark:border-[#FFFFFF]/15">
                    <span className="font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">After expiry:</span>{' '}
                    {plan.afterExpiryAction}
                  </p>
                )}
              </div>

              <Button
                type="button"
                disabled={isActivating}
                onClick={() => void handlePlanClick(plan)}
                className="w-full"
              >
                {isActivating
                  ? 'Activating...'
                  : isCurrentPlan
                    ? plan.amountNaira <= 0
                      ? 'Current Plan'
                      : `Renew (${plan.priceDisplay})`
                    : activeActorId && plan.amountNaira > planStatus.plan.amountNaira
                      ? `Upgrade — ${plan.buttonLabel}`
                      : activeActorId && plan.amountNaira < planStatus.plan.amountNaira
                        ? `Downgrade — ${plan.buttonLabel}`
                        : plan.buttonLabel}
              </Button>
            </Card>
          );
        })}
      </div>

          {firstFreePlan && (
            <p className="rounded-xl border border-[#F5F5F5] dark:border-[#333333] bg-[#F5F5F5] dark:bg-[#0A0A0A] px-4 py-3 text-center text-xs font-medium text-[#333333] dark:text-[#F5F5F5]">
              {firstFreePlan.name} includes{' '}
              {firstFreePlan.productLimit < 0
                ? 'unlimited products'
                : `${firstFreePlan.productLimit} ${firstFreePlan.productLimit === 1 ? 'product' : 'products'} total`}{' '}
              ({firstFreePlan.dailyUploadLimit < 0 ? 'unlimited/day' : `${firstFreePlan.dailyUploadLimit}/day upload`}) for{' '}
              {firstFreePlan.durationLabel || formatDurationLabelFromHours(firstFreePlan.durationHours)}.{' '}
              All plans include a <strong>3 days grace period</strong> with Push &amp; In-App expiry reminder before stall hides.{' '}
              <strong>3% Safe Pay commission</strong> applies to Safe Pay orders. Up to {maxPhotosAcrossPlans} photos / product.
            </p>
          )}
        </>
      )}
    </section>
  );
};
