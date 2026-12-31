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
import { MarketImage, isCroppedStallCoverUrl } from './MarketImage';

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
 * Highlights VERIFIED STORES (NOT products) rotating fairly across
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

  const [visibleCount, setVisibleCount] = useState(() => {
    if (typeof window === 'undefined') return 2;
    if (window.innerWidth >= 1024) return 4;
    if (window.innerWidth >= 640) return 3;
    return 2;
  });

  useEffect(() => {
    const onResize = () => {
      const w = window.innerWidth;
      if (w >= 1024) setVisibleCount(4);
      else if (w >= 640) setVisibleCount(3);
      else setVisibleCount(2);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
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

  const effectiveCols = Math.max(1, Math.min(visibleCount, slides.length));
  const maxIndex = Math.max(0, slides.length - effectiveCols);

  useEffect(() => {
    if (activeIndex > maxIndex) setActiveIndex(0);
  }, [activeIndex, maxIndex]);

  useEffect(() => {
    if (paused || slides.length <= effectiveCols) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev >= maxIndex ? 0 : prev + 1));
    }, 5500);
    return () => window.clearInterval(timer);
  }, [paused, slides.length, effectiveCols, maxIndex]);

  if (slides.length === 0) return null;

  const goPrev = () => setActiveIndex((prev) => (prev <= 0 ? maxIndex : prev - 1));
  const goNext = () => setActiveIndex((prev) => (prev >= maxIndex ? 0 : prev + 1));

  const handleTouchStart = (e: React.TouchEvent) => {
    setPaused(true);
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
    draggedRef.current = false;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    setPaused(false);
    const startX = touchStartXRef.current;
    touchStartXRef.current = null;
    if (startX === null) return;
    const endX = e.changedTouches[0]?.clientX;
    if (typeof endX !== 'number') return;
    const diff = endX - startX;
    if (Math.abs(diff) >= 35 && slides.length > effectiveCols) {
      draggedRef.current = true;
      if (diff < 0) goNext();
      else goPrev();
      window.setTimeout(() => {
        draggedRef.current = false;
      }, 150);
    }
  };

  const totalDots = Math.min(maxIndex + 1, 8);
  const dotActive = activeIndex % Math.max(1, totalDots);
  const cardWidthPercent = 100 / effectiveCols;

  return (
    <section
      aria-label="South East Highlight Stores"
      className="mx-auto w-full max-w-7xl px-4 sm:px-6 space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-display text-lg sm:text-xl font-bold tracking-tight text-[#FFFFFF]">
            South East Highlight Stores
          </h2>
          <p className="text-xs text-[#A3A3A3]">
            Verified stores across Anambra, Enugu, Imo, Abia &amp; Ebonyi
          </p>
        </div>
        <Link
          to="/stalls"
          className="text-xs sm:text-sm font-semibold text-[#D4AF37] hover:underline whitespace-nowrap shrink-0"
        >
          Explore Stores
        </Link>
      </div>

      <div
        className="relative"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <div className="overflow-hidden -mx-1.5">
          <div
            className="flex transition-transform duration-500 ease-out motion-reduce:transition-none"
            style={{
              transform: `translateX(-${activeIndex * cardWidthPercent}%)`,
            }}
          >
            {slides.map((store) => (
              <div
                key={store.id}
                className="shrink-0 px-1.5"
                style={{ width: `${cardWidthPercent}%` }}
              >
                <article className="h-full rounded-xl border border-[#D4AF37]/30 hover:border-[#D4AF37] bg-[#121212] overflow-hidden flex flex-col transition-colors">
                  <Link
                    to={store.stallLink}
                    onClick={(e) => {
                      if (draggedRef.current) e.preventDefault();
                    }}
                    className="block w-full aspect-[4/3] bg-[#0A0A0A] overflow-hidden"
                  >
                    <MarketImage
                      src={store.photo}
                      fallbackSrc={store.fallbackPhoto}
                      alt={store.name}
                      fallbackLabel={store.name}
                      fitMode={isCroppedStallCoverUrl(store.photo) ? 'cover' : 'contain-blur'}
                      className={
                        isCroppedStallCoverUrl(store.photo)
                          ? 'w-full h-full object-cover object-center'
                          : 'w-full h-full'
                      }
                    />
                  </Link>

                  <div className="p-3.5 flex-1 flex flex-col justify-between gap-3 min-w-0">
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex items-start justify-between gap-1.5">
                        <Link
                          to={store.stallLink}
                          className="font-display text-sm sm:text-base font-bold text-[#FFFFFF] hover:text-[#D4AF37] leading-snug line-clamp-1 transition-colors"
                        >
                          {store.name}
                        </Link>
                        {store.verified && (
                          <BadgeCheck
                            className="h-4 w-4 text-[#4ADE80] shrink-0 mt-0.5"
                            aria-label="Verified Store"
                          />
                        )}
                      </div>

                      <p className="text-xs text-[#D4AF37] flex items-center gap-1 min-w-0">
                        <MapPin className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{store.cityLabel}</span>
                      </p>

                      <p className="text-xs text-[#A3A3A3] line-clamp-1">
                        {store.whatTheySell}
                        {store.delivers ? (
                          <>
                            <span aria-hidden="true"> · </span>
                            <span className="text-[#4ADE80] font-semibold">Delivers</span>
                          </>
                        ) : null}
                      </p>
                    </div>

                    <Link
                      to={store.stallLink}
                      className="inline-flex items-center justify-center h-9 w-full rounded-lg border border-[#D4AF37] bg-[#0A0A0A] hover:bg-[#D4AF37] text-[#D4AF37] hover:text-[#0A0A0A] text-xs font-bold transition-colors"
                    >
                      Visit Stall
                    </Link>
                  </div>
                </article>
              </div>
            ))}
          </div>
        </div>

        {slides.length > effectiveCols && (
          <>
            <button
              type="button"
              aria-label="Previous highlight store"
              onClick={goPrev}
              className="hidden sm:flex absolute left-2 top-[34%] -translate-y-1/2 h-9 w-9 rounded-full bg-[#0A0A0A]/90 border border-[#D4AF37]/70 text-[#D4AF37] hover:bg-[#D4AF37] hover:text-[#0A0A0A] items-center justify-center transition-colors cursor-pointer z-10"
            >
              <ChevronLeft className="h-4.5 w-4.5" />
            </button>
            <button
              type="button"
              aria-label="Next highlight store"
              onClick={goNext}
              className="hidden sm:flex absolute right-2 top-[34%] -translate-y-1/2 h-9 w-9 rounded-full bg-[#0A0A0A]/90 border border-[#D4AF37]/70 text-[#D4AF37] hover:bg-[#D4AF37] hover:text-[#0A0A0A] items-center justify-center transition-colors cursor-pointer z-10"
            >
              <ChevronRight className="h-4.5 w-4.5" />
            </button>
          </>
        )}

        {slides.length > effectiveCols && (
          <div
            className="flex items-center justify-center gap-1.5 pt-3"
            role="tablist"
            aria-label="Highlight stores carousel pages"
          >
            {Array.from({ length: totalDots }).map((_, idx) => {
              const isActive = idx === dotActive;
              return (
                <button
                  key={idx}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  aria-label={`Show store group ${idx + 1}`}
                  onClick={() => setActiveIndex(Math.min(idx, maxIndex))}
                  className={`rounded-full transition-all cursor-pointer ${
                    isActive
                      ? 'h-2 w-6 bg-[#D4AF37]'
                      : 'h-2 w-2 bg-[#404040] hover:bg-[#D4AF37]/60'
                  }`}
                />
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
