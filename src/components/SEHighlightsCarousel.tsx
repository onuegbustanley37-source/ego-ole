import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { BadgeCheck, ChevronLeft, ChevronRight, MapPin } from 'lucide-react';
import { Stall, StallItem, VendorAccount } from '../types/market';
import { stallOffersDelivery } from '../lib/deliveryUtils';
import { resolveMarketCity } from '../data/igboMarkets';
import { getDefaultCategoryImage } from '../lib/trendingMedia';
import {
  getStallDisplayLocation,
  getStoreDisplayInfo,
  isOnlineStall,
  isStallPubliclyVisible,
} from '../lib/utils';
import { MarketImage, StallProfileAvatar } from './MarketImage';

interface SEHighlightsCarouselProps {
  stalls: Stall[];
  stallItems?: StallItem[];
  vendors?: VendorAccount[];
}

interface HighlightStoreSlide {
  id: string;
  name: string;
  cityLabel: string;
  state: string;
  whatTheySell: string;
  photo: string;
  avatarPhoto?: string;
  fallbackPhoto: string;
  verified: boolean;
  delivers: boolean;
  stallLink: string;
}

function getStallPlanRank(stall: Stall, vendors: VendorAccount[]): number {
  const ownerVendor = vendors.find((v) => v.id === (stall.vendorId || stall.ownerId));
  const raw = String(
    ownerVendor?.plan ??
      ownerVendor?.currentPlan ??
      (stall as { plan?: string }).plan ??
      ''
  )
    .toLowerCase()
    .trim();
  if (raw.includes('platinum')) return 4;
  if (raw.includes('gold')) return 3;
  if (raw.includes('silver')) return 2;
  return 1;
}

const SE_STATES_ORDER = ['Anambra', 'Imo', 'Enugu', 'Abia', 'Ebonyi'] as const;

function normalizeStateKey(state?: string): string {
  const s = (state || '').trim().toLowerCase();
  if (s.includes('anambra')) return 'Anambra';
  if (s.includes('imo')) return 'Imo';
  if (s.includes('enugu')) return 'Enugu';
  if (s.includes('abia')) return 'Abia';
  if (s.includes('ebonyi')) return 'Ebonyi';
  return state?.trim() || 'South East';
}

/**
 * South East Highlight Stores
 * Displays ONE featured verified store at a time, rotating fairly across
 * Anambra, Imo, Enugu, Abia & Ebonyi regardless of the active location filter.
 */
export const SEHighlightsCarousel: React.FC<SEHighlightsCarouselProps> = ({
  stalls,
  stallItems = [],
  vendors = [],
}) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchStartXRef = useRef<number | null>(null);
  const draggedRef = useRef(false);
  const resumeTimerRef = useRef<number | null>(null);

  const clearResumeTimer = () => {
    if (resumeTimerRef.current !== null) {
      window.clearTimeout(resumeTimerRef.current);
      resumeTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      clearResumeTimer();
    };
  }, []);

  const slides = useMemo<HighlightStoreSlide[]>(() => {
    const itemsByStall = new Map<string, StallItem[]>();
    for (const item of stallItems) {
      if (!item || item.status !== 'active' || item.hiddenByAdmin) continue;
      const arr = itemsByStall.get(item.stallId) || [];
      arr.push(item);
      itemsByStall.set(item.stallId, arr);
    }

    const byState = new Map<string, HighlightStoreSlide[]>();
    for (const st of SE_STATES_ORDER) byState.set(st, []);

    const publicStalls = stalls.filter((s) => s && s.id && isStallPubliclyVisible(s));

    // Preserve paid plan priority, then verified stores and uploaded photos
    const ordered = [...publicStalls].sort((a, b) => {
      const planDiff = getStallPlanRank(b, vendors) - getStallPlanRank(a, vendors);
      if (planDiff !== 0) return planDiff;
      const vDiff = (b.kycVerified ? 1 : 0) - (a.kycVerified ? 1 : 0);
      if (vDiff !== 0) return vDiff;
      const imgDiff = (b.image && !b.pictureHidden ? 1 : 0) - (a.image && !a.pictureHidden ? 1 : 0);
      if (imgDiff !== 0) return imgDiff;
      return (b.salesCount || 0) - (a.salesCount || 0);
    });

    for (const stall of ordered) {
      const stateKey = normalizeStateKey(stall.state);
      const city = resolveMarketCity({
        id: stall.marketId,
        marketName: stall.marketName,
        lga: stall.lga,
        state: stall.state,
        areaName: stall.areaName,
        landmark: stall.landmark,
      });

      const stallProducts = itemsByStall.get(stall.id) || [];
      const whatTheySell =
        stallProducts
          .slice(0, 3)
          .map((i) => i.itemName.split(' (')[0].trim())
          .filter(Boolean)
          .join(', ') ||
        stall.description?.trim() ||
        stall.categories?.slice(0, 3).join(', ') ||
        'Market goods & essentials';

      const storeDisp = getStoreDisplayInfo({
        realName: stall.vendorName,
        brandName: stall.brandName || stall.stallName,
        stallName: stall.stallName,
      });

      const cityLabel = isOnlineStall(stall)
        ? `${getStallDisplayLocation(stall)} · ${stateKey}`
        : `${city || stall.town || stall.marketName || stateKey} · ${stateKey}`;

      const slide: HighlightStoreSlide = {
        id: `se-store-${stall.id}`,
        name: storeDisp.mainName,
        cityLabel,
        state: stateKey,
        whatTheySell,
        photo: stall.pictureHidden ? '' : stall.image || '',
        avatarPhoto: stall.profileImage || stall.shopPhotoUrl || '',
        fallbackPhoto: getDefaultCategoryImage(stall.categories?.[0]),
        verified: Boolean(stall.kycVerified),
        delivers: stallOffersDelivery(stall),
        stallLink: `/stall/${stall.slug || stall.id}`,
      };

      if (!byState.has(stateKey)) byState.set(stateKey, []);
      byState.get(stateKey)!.push(slide);
    }

    // Interleave round-robin across states so all South East states are represented
    const queues = Array.from(byState.values()).filter((q) => q.length > 0);
    const out: HighlightStoreSlide[] = [];
    let round = 0;
    let added = true;
    while (added && out.length < 18) {
      added = false;
      for (const q of queues) {
        if (round < q.length && out.length < 18) {
          out.push(q[round]);
          added = true;
        }
      }
      round += 1;
    }
    return out;
  }, [stalls, stallItems, vendors]);

  useEffect(() => {
    if (activeIndex >= slides.length && slides.length > 0) setActiveIndex(0);
  }, [activeIndex, slides.length]);

  useEffect(() => {
    if (paused || slides.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % slides.length);
    }, 5500);
    return () => window.clearInterval(timer);
  }, [paused, slides.length]);

  // Quietly preload next store cover so transitions never flash
  useEffect(() => {
    if (slides.length <= 1) return;
    const nextStore = slides[(activeIndex + 1) % slides.length];
    if (!nextStore?.photo) return;
    const img = new Image();
    img.src = nextStore.photo;
  }, [activeIndex, slides]);

  if (slides.length === 0) return null;

  const safeIndex = activeIndex < slides.length ? activeIndex : 0;
  const currentStore = slides[safeIndex];

  const scheduleResume = () => {
    clearResumeTimer();
    resumeTimerRef.current = window.setTimeout(() => {
      setPaused(false);
      resumeTimerRef.current = null;
    }, 4500);
  };

  const goPrev = () => {
    setPaused(true);
    setActiveIndex((prev) => (prev - 1 + slides.length) % slides.length);
    scheduleResume();
  };

  const goNext = () => {
    setPaused(true);
    setActiveIndex((prev) => (prev + 1) % slides.length);
    scheduleResume();
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    clearResumeTimer();
    setPaused(true);
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
    draggedRef.current = false;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const startX = touchStartXRef.current;
    touchStartXRef.current = null;
    if (startX !== null) {
      const endX = e.changedTouches[0]?.clientX;
      if (typeof endX === 'number') {
        const diff = endX - startX;
        if (Math.abs(diff) >= 35 && slides.length > 1) {
          draggedRef.current = true;
          if (diff < 0) setActiveIndex((prev) => (prev + 1) % slides.length);
          else setActiveIndex((prev) => (prev - 1 + slides.length) % slides.length);
          window.setTimeout(() => {
            draggedRef.current = false;
          }, 150);
        }
      }
    }
    scheduleResume();
  };

  const totalDots = Math.min(slides.length, 10);
  const dotActive =
    slides.length <= totalDots
      ? safeIndex
      : Math.floor((safeIndex / slides.length) * totalDots);

  return (
    <section
      aria-label="South East Highlight Stores"
      className="mx-auto w-full max-w-7xl px-3 sm:px-6 space-y-2.5"
    >
      <div className="flex items-center justify-between gap-2 w-full min-w-0">
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-[15px] sm:text-xl font-bold tracking-tight text-[#FFFFFF] truncate sm:whitespace-normal">
            South East Highlight Stores
          </h2>
          <p className="text-[10.5px] sm:text-xs text-[#A3A3A3] truncate">
            Verified stores across Anambra, Enugu, Imo, Abia &amp; Ebonyi
          </p>
        </div>
        <Link
          to="/stalls"
          className="text-[11.5px] sm:text-sm font-semibold text-[#D4AF37] hover:underline whitespace-nowrap shrink-0"
        >
          <span className="sm:hidden">See All</span>
          <span className="hidden sm:inline">Explore Stores</span>
        </Link>
      </div>

      <div
        className="relative w-full lg:max-w-4xl lg:mx-auto"
        onMouseEnter={() => {
          clearResumeTimer();
          setPaused(true);
        }}
        onMouseLeave={() => {
          clearResumeTimer();
          setPaused(false);
        }}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <article
          key={currentStore.id}
          className="rounded-2xl border border-[#D4AF37]/35 hover:border-[#D4AF37] bg-[#1B1B1B] overflow-hidden flex flex-col transition-colors animate-banner-single motion-reduce:animate-none"
        >
          {/* Full-width ~4:3 cover: complete uncropped image centered on seamless #1B1B1B with zero overlay */}
          <div className="w-full aspect-[4/3] max-h-[340px] sm:max-h-[440px] lg:max-h-[500px] bg-[#1B1B1B] overflow-hidden rounded-t-2xl">
            <Link
              to={currentStore.stallLink}
              onClick={(e) => {
                if (draggedRef.current) e.preventDefault();
              }}
              className="block h-full w-full"
              aria-label={`Visit ${currentStore.name}`}
            >
              <MarketImage
                src={currentStore.photo}
                fallbackSrc={currentStore.fallbackPhoto}
                alt={currentStore.name}
                fallbackLabel={currentStore.name}
                fitMode="contain-branded"
                className="w-full h-full"
              />
            </Link>
          </div>

          <div className="p-3 sm:p-4 flex flex-col justify-between gap-2.5 min-w-0 bg-[#1B1B1B]">
            <div className="flex items-start gap-2.5 sm:gap-3 min-w-0">
              <Link
                to={currentStore.stallLink}
                onClick={(e) => {
                  if (draggedRef.current) e.preventDefault();
                }}
                className="shrink-0"
                aria-label={`${currentStore.name} profile`}
              >
                <StallProfileAvatar
                  src={currentStore.avatarPhoto}
                  alt={currentStore.name}
                  sizeClass="h-11 w-11 sm:h-12 sm:w-12"
                />
              </Link>

              <div className="flex-1 space-y-1 min-w-0">
                <div className="flex items-center justify-between gap-2 min-w-0">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Link
                      to={currentStore.stallLink}
                      onClick={(e) => {
                        if (draggedRef.current) e.preventDefault();
                      }}
                      className="font-display text-[15px] sm:text-lg font-bold text-[#FFFFFF] hover:text-[#D4AF37] leading-snug truncate transition-colors"
                    >
                      {currentStore.name}
                    </Link>
                    {currentStore.verified && (
                      <BadgeCheck
                        className="h-4 w-4 sm:h-4.5 sm:w-4.5 text-[#4ADE80] shrink-0"
                        aria-label="Verified Store"
                      />
                    )}
                  </div>

                  <span
                    data-testid="se-highlight-featured-badge"
                    className="inline-flex shrink-0 items-center rounded-full border border-[#D4AF37]/70 bg-[#0A0A0A]/80 px-2 py-0.5 text-[9.5px] sm:text-[10.5px] font-bold text-[#D4AF37] whitespace-nowrap"
                  >
                    Featured Store
                  </span>
                </div>

                <p className="text-xs sm:text-[13px] text-[#D4AF37] flex items-center gap-1 min-w-0">
                  <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{currentStore.cityLabel}</span>
                </p>

                <p className="text-[11.5px] sm:text-xs text-[#B8B0A4] line-clamp-1 leading-snug">
                  {currentStore.whatTheySell}
                  {currentStore.delivers ? (
                    <>
                      <span aria-hidden="true"> · </span>
                      <span className="text-[#4ADE80] font-semibold">Delivers</span>
                    </>
                  ) : null}
                </p>
              </div>
            </div>

            <Link
              to={currentStore.stallLink}
              onClick={(e) => {
                if (draggedRef.current) e.preventDefault();
              }}
              className="inline-flex items-center justify-center h-9.5 sm:h-10 w-full rounded-lg bg-[#D4AF37] hover:bg-[#E5C251] text-[#0A0A0A] text-xs sm:text-sm font-extrabold transition-colors"
            >
              Visit Stall
            </Link>
          </div>
        </article>

        {slides.length > 1 && (
          <div className="flex items-center justify-center gap-2 pt-2.5">
            <button
              type="button"
              aria-label="Previous highlight store"
              onClick={goPrev}
              className="hidden sm:inline-flex h-7 w-7 rounded-full bg-[#1B1B1B] text-[#D4AF37] hover:bg-[#D4AF37] hover:text-[#0A0A0A] items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <div
              className="flex items-center justify-center gap-1.5"
              role="tablist"
              aria-label="Highlight stores carousel"
            >
              {Array.from({ length: totalDots }).map((_, idx) => {
                const isActive = idx === dotActive;
                const targetSlide =
                  slides.length <= totalDots
                    ? idx
                    : Math.round((idx / Math.max(1, totalDots - 1)) * (slides.length - 1));
                return (
                  <button
                    key={idx}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    aria-label={`Show store ${targetSlide + 1} of ${slides.length}`}
                    onClick={() => {
                      setPaused(true);
                      setActiveIndex(targetSlide);
                      scheduleResume();
                    }}
                    className={`rounded-full transition-all cursor-pointer ${
                      isActive
                        ? 'h-2 w-6 bg-[#D4AF37]'
                        : 'h-2 w-2 bg-[#404040] hover:bg-[#D4AF37]/60'
                    }`}
                  />
                );
              })}
            </div>

            <button
              type="button"
              aria-label="Next highlight store"
              onClick={goNext}
              className="hidden sm:inline-flex h-7 w-7 rounded-full bg-[#1B1B1B] text-[#D4AF37] hover:bg-[#D4AF37] hover:text-[#0A0A0A] items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    </section>
  );
};
