import React from 'react';
import { BadgeCheck, Check, ShieldCheck, Star } from 'lucide-react';
import { Order } from '../types/market';
import { getUnifiedOrderPaymentState } from '../lib/receipt';

export const VerifiedVendorBadge: React.FC<{
  compact?: boolean;
  label?: string;
  className?: string;
}> = ({ compact = false, label = 'Verified Vendor', className = '' }) => (
  <span
    className={`inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-md bg-[#16A34A]/12 text-[#15803D] dark:bg-[#16A34A]/20 dark:text-[#4ADE80] border border-[#16A34A]/30 ${
      compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-[11px]'
    } font-bold ${className}`}
    title="NIN, Shop Photo & Phone Verified"
  >
    <BadgeCheck className={`${compact ? 'h-3 w-3' : 'h-3.5 w-3.5'} text-[#16A34A] dark:text-[#4ADE80] shrink-0`} />
    <span>{label}</span>
  </span>
);

export const VendorTrustLine: React.FC<{
  trustScore: number;
  salesCount: number;
  rating: number;
  compact?: boolean;
  className?: string;
}> = ({ trustScore, salesCount, rating, compact = false, className = '' }) => (
  <span
    className={`inline-flex flex-wrap items-center gap-1.5 tabular-nums ${
      compact ? 'text-[11px]' : 'text-xs'
    } font-semibold text-[#334155] dark:text-[#CBD5E1] ${className}`}
  >
    <span className="font-bold text-[#15803D] dark:text-[#4ADE80]">{trustScore}% Trusted</span>
    <span aria-hidden="true" className="text-[#94A3B8]">·</span>
    <span>{salesCount} {salesCount === 1 ? 'Sale' : 'Sales'}</span>
    <span aria-hidden="true" className="text-[#94A3B8]">·</span>
    <span className="inline-flex items-center gap-0.5">
      <Star className="h-3 w-3 fill-[#16A34A] text-[#16A34A] dark:fill-[#4ADE80] dark:text-[#4ADE80] shrink-0" />
      <span>{rating.toFixed(1)} Stars</span>
    </span>
  </span>
);

export const BuyerProtectionNotice: React.FC<{
  compact?: boolean;
  className?: string;
}> = ({ compact = false, className = '' }) => {
  if (compact) {
    return (
      <p
        className={`flex items-center gap-1.5 text-[11px] font-medium text-[#15803D] dark:text-[#4ADE80] leading-snug ${className}`}
      >
        <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#16A34A] dark:text-[#4ADE80]" />
        <span>Buyer Protected - Money held safely until you confirm delivery</span>
      </p>
    );
  }

  return (
    <div
      className={`rounded-xl border border-[#16A34A]/25 bg-[#F0FDF4] dark:bg-[#052E16]/40 px-3.5 py-2.5 flex items-start gap-2.5 ${className}`}
    >
      <ShieldCheck className="h-4 w-4 shrink-0 text-[#16A34A] dark:text-[#4ADE80] mt-0.5" />
      <div className="text-xs leading-relaxed">
        <span className="font-bold text-[#14532D] dark:text-[#86EFAC]">Buyer Protected</span>
        <span className="text-[#166534] dark:text-[#BBF7D0]">
          {' '}
          - Money held safely until you confirm delivery
        </span>
      </div>
    </div>
  );
};

export interface EscrowStepState {
  currentStepIndex: number; // -1: Buyer paid - awaiting vendor confirmation, 0: Paid, 1: In Escrow, 2: Delivered, 3: Released
  isDisputed: boolean;
  isCancelled: boolean;
  isAwaitingVerification: boolean;
}

export function getEscrowStepState(order?: Partial<Order> | null): EscrowStepState {
  if (!order) {
    return {
      currentStepIndex: -1,
      isDisputed: false,
      isCancelled: false,
      isAwaitingVerification: true,
    };
  }
  const unified = getUnifiedOrderPaymentState(order);
  return {
    currentStepIndex: unified.escrowStepIndex,
    isDisputed: unified.isDisputed,
    isCancelled: unified.isCancelled,
    isAwaitingVerification: !unified.isPaid && !unified.isCancelled,
  };
}

const ESCROW_STEPS = [
  { id: 'paid', label: 'Paid', sub: 'Buyer funds received' },
  { id: 'escrow', label: 'In Escrow', sub: 'Safely held' },
  { id: 'delivered', label: 'Delivered', sub: 'Item handed over' },
  { id: 'released', label: 'Released', sub: 'Vendor paid out' },
] as const;

export const EscrowProgressStepper: React.FC<{
  order?: Partial<Order> | null;
  previewMode?: boolean;
  compact?: boolean;
  className?: string;
}> = ({ order, previewMode = false, compact = false, className = '' }) => {
  const { currentStepIndex, isDisputed, isCancelled, isAwaitingVerification } = previewMode
    ? {
        currentStepIndex: 1,
        isDisputed: false,
        isCancelled: false,
        isAwaitingVerification: false,
      }
    : getEscrowStepState(order);

  return (
    <div
      className={`rounded-xl border border-[#E2E8F0] dark:border-[#262626] bg-[#FFFFFF] dark:bg-[#0A0A0A] ${
        compact ? 'p-3' : 'p-4'
      } space-y-2.5 ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[#15803D] dark:text-[#4ADE80] inline-flex items-center gap-1.5">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
          EGO OLE Escrow Flow
        </span>
        {isCancelled ? (
          <span className="text-[11px] font-bold text-[#DC2626]">Cancelled / Refunded</span>
        ) : isDisputed ? (
          <span className="text-[11px] font-bold text-[#DC2626]">Disputed · Held Safely</span>
        ) : isAwaitingVerification ? (
          <span className="text-[11px] font-extrabold text-[#A16207] dark:text-[#FACC15]">
            BUYER PAID - AWAITING VENDOR CONFIRMATION
          </span>
        ) : previewMode ? (
          <span className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
            Paid &rarr; In Escrow &rarr; Delivered &rarr; Released
          </span>
        ) : null}
      </div>

      <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
        {ESCROW_STEPS.map((step, idx) => {
          const completed = !isCancelled && currentStepIndex >= 0 && idx <= currentStepIndex;
          const isCurrent = !isCancelled && currentStepIndex >= 0 && idx === currentStepIndex;
          const disputedPause = isDisputed && idx === 1;

          return (
            <div key={step.id} className="space-y-1.5">
              <div className="flex items-center gap-1">
                <div
                  className={`h-5 w-5 sm:h-6 sm:w-6 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 tabular-nums transition-colors ${
                    disputedPause
                      ? 'bg-[#DC2626] text-[#FFFFFF]'
                      : completed
                        ? 'bg-[#16A34A] text-[#FFFFFF]'
                        : 'bg-[#F1F5F9] dark:bg-[#1E293B] text-[#64748B] dark:text-[#94A3B8]'
                  } ${isCurrent && !disputedPause ? 'ring-2 ring-[#16A34A]/30' : ''}`}
                >
                  {completed && idx < currentStepIndex ? (
                    <Check className="h-3 w-3" />
                  ) : (
                    idx + 1
                  )}
                </div>
                <div
                  className={`h-0.5 flex-1 rounded-full ${
                    idx === ESCROW_STEPS.length - 1
                      ? 'bg-transparent'
                      : !isCancelled && currentStepIndex >= 0 && idx < currentStepIndex
                        ? 'bg-[#16A34A]'
                        : 'bg-[#E2E8F0] dark:bg-[#262626]'
                  }`}
                />
              </div>
              <div>
                <p
                  className={`text-[11px] font-bold leading-tight ${
                    disputedPause
                      ? 'text-[#DC2626]'
                      : completed
                        ? 'text-[#0F172A] dark:text-[#FFFFFF]'
                        : 'text-[#64748B] dark:text-[#94A3B8]'
                  }`}
                >
                  {step.label}
                </p>
                {!compact && (
                  <p className="hidden sm:block text-[10px] text-[#64748B] dark:text-[#94A3B8] leading-tight mt-0.5">
                    {step.sub}
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
