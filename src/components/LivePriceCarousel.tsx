import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDownRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  MessageCircle,
  Pause,
  Play,
  Sparkles,
  Store,
  WifiOff,
} from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { BuyerProtectionNotice, VerifiedVendorBadge } from './TrustSignals';
import { MarketImage } from './MarketImage';
import { Button } from './ui/button';
import { Card } from './ui/card';
import { FormattedProductPrice } from '../lib/pricingUtils';
import { getDefaultCategoryImage } from '../lib/trendingMedia';
import { formatNaira, formatLastUpdatedTime } from '../lib/utils';

export type LivePriceVendorTier = 'platinum' | 'gold' | 'silver' | 'free' | string;

export interface LivePriceCardItem {
  key: string;
  itemName: string;
  category: string;
  unit: string;
  stallId: string;
  stallSlug?: string;
  stallName: string;
  vendorName?: string;
  photo?: string;
  priceDisplay: FormattedProductPrice | {
    headline: string;
    mode?: string;
    variants?: Array<{ label: string; price: number }>;
    tagLabel?: string | null;
  };
  previousPrice?: number;
  minPrice?: number;
  pctChange?: number;
  marketName?: string;
  tier?: LivePriceVendorTier;
  stallPhone?: string;
  inStock?: boolean;
  updatedAtMs?: number;
  isVerifiedVendor?: boolean;
  trustLine?: string;
}

interface LivePriceCarouselProps {
  items: LivePriceCardItem[];
  title?: string;
  subtitle?: string;
  seeAllLink?: string;
  emptyState?: React.ReactNode;
  idPrefix?: string;
}

const AUTO_SCROLL_INTERVAL = 6000; // 6 seconds auto-scroll
const SLIDE_TRANSITION_MS = 1000; // 1 second smooth slide
const RESUME_DELAY_MS = 10000; // Resume 10 seconds after user finishes reading/hovering/touching

export const LivePriceCarousel: React.FC<LivePriceCarouselProps> = ({
  items,
  title,
  subtitle,
  seeAllLink,
  emptyState,
  idPrefix = 'lpc',
}) => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isManualPaused, setIsManualPaused] = useState(false);
  const [isInteracting, setIsInteracting] = useState(false);
  const [offlineOrderHintKey, setOfflineOrderHintKey] = useState<string | null>(null);
  const isOnline = useOnlineStatus();
  const [visibleCount, setVisibleCount] = useState<number>(() => {
    if (typeof window === 'undefined') return 3;
    if (window.innerWidth >= 1024) return 3;
    if (window.innerWidth >= 640) return 2;
    return 1;
  });

  const resumeTimerRef = useRef<NodeJS.Timeout | null>(null);
  const touchStartXRef = useRef<number | null>(null);
  const touchDeltaXRef = useRef<number>(0);

  // Responsive visible count: 3 on desktop, 2 on tablet, 1 on phone
  useEffect(() => {
    const handleResize = () => {
      const width = window.innerWidth;
      if (width >= 1024) {
        setVisibleCount(3);
      } else if (width >= 640) {
        setVisibleCount(2);
      } else {
        setVisibleCount(1);
      }
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const totalItems = items.length;
  // Maximum starting index so the last slide fills visibleCount cards
  const maxIndex = Math.max(0, totalItems - visibleCount);

  // Reset or adjust index if bounds change
  useEffect(() => {
    if (currentIndex > maxIndex) {
      setCurrentIndex(Math.max(0, maxIndex));
    }
  }, [currentIndex, maxIndex]);

  const goToNext = useCallback(() => {
    if (totalItems <= visibleCount) return;
    setCurrentIndex((prev) => (prev >= maxIndex ? 0 : prev + 1));
  }, [totalItems, visibleCount, maxIndex]);

  const goToPrev = useCallback(() => {
    if (totalItems <= visibleCount) return;
    setCurrentIndex((prev) => (prev <= 0 ? maxIndex : prev - 1));
  }, [totalItems, visibleCount, maxIndex]);

  const goToIndex = useCallback(
    (index: number) => {
      const target = Math.max(0, Math.min(index, maxIndex));
      setCurrentIndex(target);
    },
    [maxIndex]
  );

  // User starts interacting (hover, touch, or click) -> pause auto-scroll immediately
  const handleInteractionStart = useCallback(() => {
    if (resumeTimerRef.current) {
      clearTimeout(resumeTimerRef.current);
      resumeTimerRef.current = null;
    }
    setIsInteracting(true);
  }, []);

  // User stops interacting -> pause for 10 seconds before resuming auto-scroll
  const handleInteractionEnd = useCallback(() => {
    if (resumeTimerRef.current) {
      clearTimeout(resumeTimerRef.current);
    }
    resumeTimerRef.current = setTimeout(() => {
      setIsInteracting(false);
      resumeTimerRef.current = null;
    }, RESUME_DELAY_MS);
  }, []);

  // Cleanup resume timer on unmount
  useEffect(() => {
    return () => {
      if (resumeTimerRef.current) {
        clearTimeout(resumeTimerRef.current);
      }
    };
  }, []);

  // Auto-scroll effect: every 6 seconds if not paused and not interacting
  useEffect(() => {
    if (isManualPaused || isInteracting || totalItems <= visibleCount) {
      return;
    }

    const timer = setInterval(() => {
      goToNext();
    }, AUTO_SCROLL_INTERVAL);

    return () => clearInterval(timer);
  }, [isManualPaused, isInteracting, totalItems, visibleCount, goToNext]);

  // Touch event handlers for mobile swiping
  const handleTouchStart = (e: React.TouchEvent) => {
    handleInteractionStart();
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
    touchDeltaXRef.current = 0;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (touchStartXRef.current === null) return;
    const currentX = e.touches[0]?.clientX ?? 0;
    touchDeltaXRef.current = currentX - touchStartXRef.current;
  };

  const handleTouchEnd = () => {
    const delta = touchDeltaXRef.current;
    if (Math.abs(delta) > 40) {
      if (delta > 0) {
        goToPrev();
      } else {
        goToNext();
      }
    }
    touchStartXRef.current = null;
    touchDeltaXRef.current = 0;
    handleInteractionEnd();
  };

  if (totalItems === 0) {
    return <>{emptyState || null}</>;
  }

  // Calculate indicator dots count (cap to 8 to avoid clutter, or 1 dot per item up to maxIndex + 1)
  const totalSteps = maxIndex + 1;
  const showControls = totalItems > visibleCount;

  // Percentage shift for the sliding flex track
  // Each card occupies (100 / visibleCount)% of the visible container width
  const cardWidthPercent = 100 / visibleCount;
  const translateXPercent = currentIndex * cardWidthPercent;

  return (
    <div
      className="space-y-3"
      onMouseEnter={handleInteractionStart}
      onMouseLeave={handleInteractionEnd}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
    >
      {/* Header bar with Title, Status & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          {title && (
            <h2 className="text-base sm:text-xl font-extrabold tracking-tight text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-2">
              {title}
            </h2>
          )}
          {subtitle && (
            <p className="text-xs text-[#333333] dark:text-[#F5F5F5]/80">{subtitle}</p>
          )}
        </div>

        {/* Carousel controls & actions */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Status pill: Active (6s), Paused (10s reading), or Stopped */}
          {showControls && (
            <span
              className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border transition-colors ${
                isManualPaused
                  ? 'bg-neutral-800 text-neutral-300 border-neutral-700'
                  : isInteracting
                  ? 'bg-amber-950/70 text-[#D4AF37] border-amber-600/50'
                  : 'bg-emerald-950/70 text-emerald-300 border-emerald-600/40'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  isManualPaused
                    ? 'bg-neutral-500'
                    : isInteracting
                    ? 'bg-[#D4AF37] animate-pulse'
                    : 'bg-emerald-400 animate-pulse'
                }`}
              />
              {isManualPaused
                ? 'Paused'
                : isInteracting
                ? 'Reading (resumes in 10s)'
                : 'Auto-scroll: 6s'}
            </span>
          )}

          {/* Pause / Play Button */}
          {showControls && (
            <button
              type="button"
              onClick={() => {
                if (isManualPaused) {
                  setIsManualPaused(false);
                  handleInteractionEnd();
                } else {
                  setIsManualPaused(true);
                  if (resumeTimerRef.current) {
                    clearTimeout(resumeTimerRef.current);
                    resumeTimerRef.current = null;
                  }
                }
              }}
              title={isManualPaused ? 'Play auto-scroll' : 'Pause auto-scroll'}
              aria-label={isManualPaused ? 'Resume auto-scroll' : 'Pause auto-scroll'}
              className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg text-xs font-extrabold bg-[#1A1A1A] hover:bg-[#262626] border border-[#333333] text-[#FFFFFF] hover:border-[#D4AF37] transition-colors cursor-pointer"
            >
              {isManualPaused ? (
                <>
                  <Play className="h-3.5 w-3.5 text-[#25D366] fill-[#25D366]" />
                  <span>Play</span>
                </>
              ) : (
                <>
                  <Pause className="h-3.5 w-3.5 text-[#D4AF37]" />
                  <span>Pause</span>
                </>
              )}
            </button>
          )}

          {/* < and > Arrow Buttons */}
          {showControls && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  handleInteractionStart();
                  goToPrev();
                  handleInteractionEnd();
                }}
                aria-label="Previous price slide"
                className="h-8 w-8 rounded-lg bg-[#1A1A1A] hover:bg-[#262626] border border-[#333333] hover:border-[#D4AF37] text-[#FFFFFF] flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  handleInteractionStart();
                  goToNext();
                  handleInteractionEnd();
                }}
                aria-label="Next price slide"
                className="h-8 w-8 rounded-lg bg-[#1A1A1A] hover:bg-[#262626] border border-[#333333] hover:border-[#D4AF37] text-[#FFFFFF] flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}

          {seeAllLink && (
            <Link
              to={seeAllLink}
              className="text-xs font-extrabold text-[#D4AF37] hover:underline whitespace-nowrap pl-1"
            >
              See All →
            </Link>
          )}
        </div>
      </div>

      {/* Carousel Track Container (Overflow Hidden) */}
      <div className="relative overflow-hidden rounded-2xl">
        <div
          className="flex transition-transform ease-[cubic-bezier(0.25,1,0.5,1)] motion-reduce:transition-none"
          style={{
            transform: `translateX(-${translateXPercent}%)`,
            transitionDuration: `${SLIDE_TRANSITION_MS}ms`,
          }}
        >
          {items.map((prod, index) => {
            const hasDiscount =
              (prod.pctChange && prod.pctChange < 0) ||
              (prod.previousPrice && prod.minPrice && prod.previousPrice > prod.minPrice);

            const displayPct =
              prod.pctChange !== undefined && prod.pctChange !== 0
                ? prod.pctChange
                : prod.previousPrice && prod.minPrice && prod.previousPrice > prod.minPrice
                ? Math.round(((prod.minPrice - prod.previousPrice) / prod.previousPrice) * 100)
                : 0;

            const stallLink = prod.stallSlug ? `/stall/${prod.stallSlug}` : `/stall/${prod.stallId}`;
            const whatsAppNumber = prod.stallPhone || '09116586105';
            const cleanPhone = whatsAppNumber.replace(/\D/g, '');
            const waPhone = cleanPhone.startsWith('0')
              ? `234${cleanPhone.slice(1)}`
              : cleanPhone.startsWith('234')
              ? cleanPhone
              : `234${cleanPhone}`;

            const waText = encodeURIComponent(
              `Hello EGO OLE, I am interested in ${prod.itemName} (${prod.priceDisplay.headline}) at ${prod.stallName}.`
            );
            const waHref = `https://wa.me/${waPhone}?text=${waText}`;

            return (
              <div
                key={`${idPrefix}-${prod.key || index}`}
                className="w-full sm:w-1/2 lg:w-1/3 shrink-0 p-1.5"
                style={{ width: `${cardWidthPercent}%` }}
              >
                <Card className="h-full overflow-hidden flex flex-col justify-between border-2 border-[#333333]/30 dark:border-[#333333] hover:border-[#D4AF37] bg-[#FFFFFF] dark:bg-[#111111] transition-all shadow-md group">
                  {/* Card Media Header */}
                  <div className="relative h-36 sm:h-44 w-full overflow-hidden bg-[#0A0A0A]">
                    <MarketImage
                      src={prod.photo || ''}
                      fallbackSrc={getDefaultCategoryImage(prod.category)}
                      alt={prod.itemName}
                      fallbackLabel={prod.category}
                      className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                    />

                    {/* Tier Badge */}
                    {prod.tier && prod.tier !== 'free' && (
                      <span
                        className={`absolute top-2 left-2 inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[9px] font-black uppercase tracking-wider z-10 shadow-md ${
                          prod.tier === 'platinum'
                            ? 'bg-gradient-to-r from-slate-100 via-sky-100 to-indigo-100 text-slate-950 border border-white/80'
                            : prod.tier === 'gold'
                            ? 'bg-[#D4AF37] text-slate-950 border border-amber-200 font-extrabold'
                            : 'bg-slate-300 text-slate-900 border border-slate-200'
                        }`}
                      >
                        <Sparkles className="h-2.5 w-2.5" />
                        {prod.tier.toUpperCase()}
                      </span>
                    )}

                    {/* Discount Tag */}
                    {hasDiscount && displayPct < 0 && (
                      <span className="absolute top-2 right-2 inline-flex items-center gap-0.5 rounded-md bg-[#0A0A0A]/90 border border-[#25D366] px-2 py-0.5 text-[11px] font-mono font-black text-[#25D366] shadow-md">
                        <ArrowDownRight className="h-3.5 w-3.5" />
                        {displayPct}% DROP
                      </span>
                    )}
                    {displayPct > 0 && (
                      <span className="absolute top-2 right-2 inline-flex items-center gap-0.5 rounded-md bg-[#0A0A0A]/90 border border-[#D4AF37] px-2 py-0.5 text-[11px] font-mono font-bold text-[#D4AF37] shadow-md">
                        <ArrowUpRight className="h-3.5 w-3.5" />
                        +{displayPct}%
                      </span>
                    )}

                    {/* Market overlay pill at bottom of image */}
                    {prod.marketName && (
                      <div className="absolute bottom-2 left-2 right-2">
                        <span className="inline-block rounded-md bg-[#0A0A0A]/85 border border-[#333333] px-2 py-0.5 text-[10px] font-bold text-[#FFFFFF] truncate max-w-full">
                          📍 {prod.marketName}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Card Content & Big Bold Price */}
                  <div className="flex-1 p-3.5 sm:p-4 flex flex-col justify-between gap-2.5">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] text-[#333333] dark:text-[#F5F5F5]/75">
                        <span className="font-bold uppercase tracking-wider">{prod.category}</span>
                        <span className="font-semibold">Unit: {prod.unit}</span>
                      </div>

                      <h3 className="text-sm sm:text-base font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] leading-snug line-clamp-1 group-hover:text-[#D4AF37] transition-colors">
                        {prod.itemName}
                      </h3>

                      {/* BIG AND CLEAR PRICE TEXT (Requirement 6) */}
                      <div className="pt-1 pb-0.5">
                        <div className="flex flex-wrap items-baseline gap-2">
                          <span className="font-mono tabular-nums text-xl sm:text-2xl font-black text-[#D4AF37] tracking-tight">
                            {prod.priceDisplay.headline}
                          </span>
                          {prod.previousPrice &&
                            prod.previousPrice > 0 &&
                            prod.previousPrice !== prod.minPrice && (
                              <span className="font-mono tabular-nums text-xs sm:text-sm line-through text-[#666666] dark:text-[#F5F5F5]/50">
                                {formatNaira(prod.previousPrice)}
                              </span>
                            )}
                        </div>

                        {prod.priceDisplay.variants && prod.priceDisplay.variants.length > 0 && (
                          <p className="text-[10px] font-semibold text-[#666666] dark:text-[#F5F5F5]/80 truncate pt-0.5">
                            {prod.priceDisplay.variants
                              .slice(0, 2)
                              .map((v) => `${v.label}: ${formatNaira(v.price)}`)
                              .join(' · ')}
                          </p>
                        )}
                      </div>

                      {/* Stall and Vendor info */}
                      <div className="space-y-1 pt-0.5">
                        <div className="flex items-center justify-between gap-1.5 text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <Store className="h-3.5 w-3.5 text-[#D4AF37] shrink-0" />
                            <span className="truncate">{prod.stallName}</span>
                            {prod.isVerifiedVendor && (
                              <VerifiedVendorBadge compact label="Verified" />
                            )}
                          </div>
                          <span className="text-[10px] font-mono font-normal text-[#666666] dark:text-[#F5F5F5]/60 shrink-0">
                            Last updated: {formatLastUpdatedTime(prod.updatedAtMs)}
                          </span>
                        </div>
                        {prod.trustLine && (
                          <p className="text-[10px] font-semibold text-[#15803D] dark:text-[#4ADE80] truncate tabular-nums">
                            {prod.trustLine}
                          </p>
                        )}
                        <BuyerProtectionNotice compact />
                      </div>
                    </div>

                    {/* Card Actions: WhatsApp & Visit Stall */}
                    <div className="pt-2.5 border-t border-[#333333]/20 dark:border-[#333333] flex items-center justify-between gap-2">
                      {isOnline ? (
                        <a
                          href={waHref}
                          target="_blank"
                          rel="noreferrer"
                          title="Chat on WhatsApp 0911 658 6105"
                          className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg text-xs font-bold bg-[#25D366]/15 hover:bg-[#25D366]/25 border border-[#25D366]/40 text-[#25D366] transition-colors shrink-0"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          <span className="hidden xs:inline">Order</span>
                        </a>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setOfflineOrderHintKey(prod.key || String(index));
                            window.setTimeout(() => setOfflineOrderHintKey(null), 2500);
                          }}
                          title="Internet connection required for Orders & WhatsApp Chat"
                          className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg text-[11px] font-bold bg-[#0A0A0A]/80 border border-[#D4AF37]/60 text-[#FFFFFF] shrink-0 cursor-pointer"
                        >
                          <WifiOff className="h-3 w-3 text-[#D4AF37]" />
                          <span>
                            {offlineOrderHintKey === (prod.key || String(index))
                              ? 'Internet needed'
                              : 'Order (Online)'}
                          </span>
                        </button>
                      )}

                      <Button
                        asChild
                        size="sm"
                        className="h-8 px-3.5 text-xs font-extrabold bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 rounded-lg shrink-0"
                      >
                        <Link to={stallLink}>Visit Stall →</Link>
                      </Button>
                    </div>
                  </div>
                </Card>
              </div>
            );
          })}
        </div>
      </div>

      {/* Indicator Dots & Pause Status */}
      {showControls && (
        <div className="flex items-center justify-between gap-2 pt-1 px-1">
          <p className="text-[11px] font-semibold text-[#666666] dark:text-[#F5F5F5]/70">
            Showing {currentIndex + 1}–{Math.min(currentIndex + visibleCount, totalItems)} of{' '}
            {totalItems} live prices
          </p>

          <div
            className="flex items-center gap-1.5"
            role="tablist"
            aria-label="Price carousel page selection"
          >
            {Array.from({ length: totalSteps }).map((_, i) => {
              const isActive = i === currentIndex;
              return (
                <button
                  key={`${idPrefix}-dot-${i}`}
                  type="button"
                  onClick={() => {
                    handleInteractionStart();
                    goToIndex(i);
                    handleInteractionEnd();
                  }}
                  aria-label={`Go to slide ${i + 1}`}
                  aria-selected={isActive}
                  role="tab"
                  className={`h-2 transition-all duration-300 rounded-full cursor-pointer ${
                    isActive
                      ? 'w-6 bg-[#D4AF37]'
                      : 'w-2 bg-neutral-400 dark:bg-neutral-700 hover:bg-[#D4AF37]/50'
                  }`}
                />
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
