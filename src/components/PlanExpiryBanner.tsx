import React from 'react';
import { AlertTriangle, XCircle } from 'lucide-react';
import { VendorExpiryBannerState } from '../lib/vendorPlans';
import { Button } from './ui/button';

interface PlanExpiryBannerProps {
  banner: VendorExpiryBannerState;
  onRenew: () => void;
  className?: string;
}

export const PlanExpiryBanner: React.FC<PlanExpiryBannerProps> = ({
  banner,
  onRenew,
  className = '',
}) => {
  if (banner.level === 'none') return null;

  const isExpired = banner.level === 'expired';
  const isTomorrow = banner.level === 'tomorrow';

  const containerStyle = isExpired
    ? 'border-2 border-[#DC2626] bg-[#FEE2E2] text-[#7F1D1D] dark:bg-[#450A0A]/85 dark:text-[#FECACA]'
    : isTomorrow
      ? 'border-2 border-[#F97316] bg-[#FFEDD5] text-[#7C2D12] dark:bg-[#431407]/85 dark:text-[#FED7AA]'
      : 'border-2 border-[#EAB308] bg-[#FEF9C3] text-[#713F12] dark:bg-[#422006]/85 dark:text-[#FEF08A]';

  const iconColor = isExpired
    ? 'text-[#DC2626] dark:text-[#FCA5A5]'
    : isTomorrow
      ? 'text-[#C9A227] dark:text-[#FB923C]'
      : 'text-[#CA8A04] dark:text-[#FACC15]';

  return (
    <div
      role="alert"
      className={`rounded-xl px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm ${containerStyle} ${className}`}
    >
      <div className="flex items-start sm:items-center gap-2.5 min-w-0">
        {isExpired ? (
          <XCircle className={`h-5 w-5 shrink-0 mt-0.5 sm:mt-0 ${iconColor}`} />
        ) : (
          <AlertTriangle className={`h-5 w-5 shrink-0 mt-0.5 sm:mt-0 ${iconColor}`} />
        )}
        <p className="text-sm font-extrabold leading-snug">{banner.message}</p>
      </div>
      <Button
        type="button"
        size="sm"
        onClick={onRenew}
        className="bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 font-extrabold shrink-0 h-10 px-4 border border-[#0A0A0A]/20"
      >
        {banner.ctaLabel}
      </Button>
    </div>
  );
};
