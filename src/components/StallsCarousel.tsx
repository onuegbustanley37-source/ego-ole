import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { BadgeCheck, ChevronDown, ChevronLeft, ChevronRight, MapPin } from 'lucide-react';
import { SE_CITY_FILTERS, resolveMarketCity } from '../data/igboMarkets';
import { SECityFilter, Stall, StallItem, VendorAccount } from '../types/market';
import { stallOffersDelivery } from '../lib/deliveryUtils';
import {
  getStallDisplayLocation,
  getStoreDisplayInfo,
  isOnlineStall,
  isStallPubliclyVisible,
} from '../lib/utils';
import { getDefaultCategoryImage } from '../lib/trendingMedia';
import { MarketImage } from './MarketImage';

interface StallsCarouselProps {
  stalls: Stall[];
  stallItems: StallItem[];
  vendors?: VendorAccount[];
  activeLocation: SECityFilter;
  onLocationChange: (next: SECityFilter) => void;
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

const LOCATION_LABELS: Record<SECityFilter, string> = {
  'All SE': 'All SE',
  Awka: 'Awka',
  Onitsha: 'Onitsha',
  Nnewi: 'Nnewi',
  Enugu: 'Enugu',
  Owerri: 'Owerri',
  Aba: 'Aba',
  Umuahia: 'Umuahia',
  Abakaliki: 'Abakaliki',
};

export const StallsCarousel: React.FC<StallsCarouselProps> = ({
  stalls,
  stallItems,
  vendors = [],
  activeLocation,
  onLocationChange,
}) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const touchStartXRef = useRef<number | null>(null);
  const draggedRef = useRef(false);

  const [visibleCount, setVisibleCount] = useState(() => {
    if (typeof window === 'undefined') return 2;
    if (window.innerWidth >= 1280) return 5;
    if (window.innerWidth >= 1024) return 4;
    if (window.innerWidth >= 640) return 3;
    return 2;
  });

  useEffect(() => {
    let rafId: number | null = null;
    const onResize = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        const w = window.innerWidth;
        const next = w >= 1280 ? 5 : w >= 1024 ? 4 : w >= 640 ? 3 : 2;
        setVisibleCount((prev) => (prev === next ? prev : next));
      });
    };
    window.addEventListener('resize', onResize, { passive: true });
    return () => {
      window.removeEventListener('resize', onResize);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, []);

  const filteredStalls = useMemo(() => {
    const list = stalls.filter((s) => {
      if (!isStallPubliclyVisible(s)) return false;
      if (activeLocation === 'All SE') return true;
      const city = resolveMarketCity({
        id: s.marketId,
        marketName: s.marketName,
        lga: s.lga,
        state: s.state,
        areaName: s.areaName,
        landmark: s.landmark,
      });
      return city === activeLocation;
    });

    // Preserve paid plan priority (platinum > gold > silver > free), then verified & pictured stalls
    return [...list].sort((a, b) => {
      const planDiff = getStallPlanRank(b, vendors) - getStallPlanRank(a, vendors);
      if (planDiff !== 0) return planDiff;
      const vDiff = (b.kycVerified ? 1 : 0) - (a.kycVerified ? 1 : 0);
      if (vDiff !== 0) return vDiff;
      const imgDiff = (b.image && !b.pictureHidden ? 1 : 0) - (a.image && !a.pictureHidden ? 1 : 0);
      if (imgDiff !== 0) return imgDiff;
      return (b.salesCount || 0) - (a.salesCount || 0);
    });
  }, [stalls, vendors, activeLocation]);

  const itemsByStall = useMemo(() => {
    const map = new Map<string, StallItem[]>();
    for (const si of stallItems) {
      if (!si || si.status !== 'active' || si.hiddenByAdmin) continue;
      const arr = map.get(si.stallId) || [];
      arr.push(si);
      map.set(si.stallId, arr);
    }
    return map;
  }, [stallItems]);

  const effectiveCols = Math.max(1, Math.min(visibleCount, filteredStalls.length));
  const maxIndex = Math.max(0, filteredStalls.length - effectiveCols);

  useEffect(() => {
    setActiveIndex(0);
    scrollRef.current?.scrollTo({ left: 0, behavior: 'auto' });
  }, [activeLocation, filteredStalls.length, effectiveCols]);

  const scrollToStep = (nextIdx: number) => {
    const el = scrollRef.current;
    setActiveIndex(nextIdx);
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    const ratio = maxIndex > 0 ? nextIdx / maxIndex : 0;
    el.scrollTo({ left: ratio * maxScroll, behavior: 'smooth' });
  };

  // Auto-advance smoothly every 5 seconds when not paused
  useEffect(() => {
    if (paused || filteredStalls.length <= effectiveCols) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => {
        const next = prev >= maxIndex ? 0 : prev + 1;
        const el = scrollRef.current;
        if (el) {
          const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
          const ratio = maxIndex > 0 ? next / maxIndex : 0;
          el.scrollTo({ left: ratio * maxScroll, behavior: 'smooth' });
        }
        return next;
      });
    }, 5000);
    return () => window.clearInterval(timer);
  }, [paused, filteredStalls.length, effectiveCols, maxIndex]);

  const goPrev = () => scrollToStep(activeIndex <= 0 ? maxIndex : activeIndex - 1);
  const goNext = () => scrollToStep(activeIndex >= maxIndex ? 0 : activeIndex + 1);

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
    if (Math.abs(endX - startX) >= 12) {
      draggedRef.current = true;
      window.setTimeout(() => {
        draggedRef.current = false;
      }, 150);
    }
  };

  const totalDots = Math.min(maxIndex + 1, 8);
  const dotActive = activeIndex % Math.max(1, totalDots);

  const getWhatTheySell = (stall: Stall): string => {
    const items = itemsByStall.get(stall.id) || [];
    if (items.length > 0) {
      const names = items
        .slice(0, 3)
        .map((i) => i.itemName.split(' (')[0].trim())
        .filter(Boolean);
      if (names.length > 0) return names.join(', ');
    }
    if (stall.description && stall.description.trim().length > 0) {
      return stall.description.trim();
    }
    if (Array.isArray(stall.categories) && stall.categories.length > 0) {
      return stall.categories.slice(0, 3).join(', ');
    }
    return 'Verified local market goods';
  };

  return (
    <section
      aria-label={`Stalls in ${activeLocation}`}
      className="mx-auto w-full max-w-7xl px-3 sm:px-6 space-y-2"
    >
      {/* Header Row: "Stalls in [Awka ▾]" + "See All Stalls" */}
      <div className="flex items-center justify-between gap-2 w-full min-w-0">
        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 sm:gap-2 min-w-0 flex-1">
          <h2 className="font-display text-[15px] sm:text-lg font-bold tracking-tight text-[#FFFFFF] whitespace-nowrap">
            Stalls in
          </h2>
          <div className="relative inline-flex items-center min-w-0 shrink-0">
            <select
              aria-label="Filter stalls by location"
              data-testid="stalls-location-dropdown"
              value={activeLocation}
              onChange={(e) => onLocationChange(e.target.value as SECityFilter)}
              className="appearance-none h-7 sm:h-8 max-w-[104px] sm:max-w-none rounded-lg border border-[#D4AF37]/60 bg-[#141414] pl-2 pr-5.5 text-[11px] sm:text-xs font-semibold text-[#D4AF37] focus:outline-none focus:border-[#D4AF37] cursor-pointer truncate"
            >
              {SE_CITY_FILTERS.map((city) => (
                <option key={city} value={city} className="bg-[#0A0A0A] text-[#FFFFFF]">
                  {LOCATION_LABELS[city]}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-1.5 h-3 w-3 text-[#D4AF37]" />
          </div>
        </div>

        <Link
          to="/stalls"
          className="text-[11.5px] sm:text-xs font-semibold text-[#D4AF37] hover:underline whitespace-nowrap shrink-0"
        >
          <span className="sm:hidden">See All</span>
          <span className="hidden sm:inline">See All Stalls</span>
        </Link>
      </div>

      {filteredStalls.length === 0 ? (
        <div className="rounded-xl border border-[#262626] bg-[#121212] p-6 text-center space-y-3">
          <p className="text-sm text-[#D4D4D4]">
            No stalls listed in {activeLocation} yet.
          </p>
          <button
            type="button"
            onClick={() => onLocationChange('All SE')}
            className="inline-flex items-center justify-center h-9 px-4 rounded-lg bg-[#D4AF37] text-[#0A0A0A] text-xs font-bold hover:bg-[#E5C251] transition-colors cursor-pointer"
          >
            View All South East Stalls
          </button>
        </div>
      ) : (
        <div
          className="relative w-full min-w-0"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
        >
          <div
            ref={scrollRef}
            onScroll={() => {
              const el = scrollRef.current;
              if (!el || maxIndex <= 0) return;
              const maxScroll = Math.max(1, el.scrollWidth - el.clientWidth);
              const approx = Math.round((el.scrollLeft / maxScroll) * maxIndex);
              if (approx !== activeIndex) setActiveIndex(approx);
            }}
            className="overflow-x-auto snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden pb-1 pr-6"
          >
            <div className="flex gap-2.5 sm:gap-3">
              {filteredStalls.map((stall) => {
                const storeDisp = getStoreDisplayInfo({
                  realName: stall.vendorName,
                  brandName: stall.brandName || stall.stallName,
                  stallName: stall.stallName,
                });
                const locationText = isOnlineStall(stall)
                  ? getStallDisplayLocation(stall)
                  : `${stall.marketName || stall.town || stall.state} · ${stall.state}`;
                const safeCover = stall.pictureHidden ? '' : stall.image;
                const fallbackImg = getDefaultCategoryImage(stall.categories?.[0]);
                const whatTheySell = getWhatTheySell(stall);

                return (
                  <div
                    key={stall.id}
                    className="shrink-0 snap-start w-[44%] sm:w-[30%] lg:w-[23%] xl:w-[19%] min-w-[152px]"
                  >
                    <article className="h-full rounded-2xl border border-[#2C2C2C] hover:border-[#D4AF37]/60 bg-[#1B1B1B] overflow-hidden flex flex-col transition-colors">
                      <Link
                        to={`/stall/${stall.slug || stall.id}`}
                        onClick={(e) => {
                          if (draggedRef.current) e.preventDefault();
                        }}
                        className="block w-full aspect-[16/10] bg-[#1B1B1B] overflow-hidden rounded-t-2xl"
                      >
                        <MarketImage
                          src={safeCover}
                          fallbackSrc={fallbackImg}
                          alt={storeDisp.mainName}
                          fallbackLabel={storeDisp.mainName}
                          fitMode="contain-branded"
                          className="w-full h-full"
                        />
                      </Link>

                      <div className="p-2.5 flex-1 flex flex-col justify-between gap-1.5 sm:gap-2 min-w-0">
                        <div className="space-y-0.5 sm:space-y-1 min-w-0">
                          <div className="flex items-start justify-between gap-1">
                            <Link
                              to={`/stall/${stall.slug || stall.id}`}
                              className="font-display text-[13px] sm:text-sm font-bold text-[#FFFFFF] hover:text-[#D4AF37] leading-snug line-clamp-1 transition-colors"
                            >
                              {storeDisp.mainName}
                            </Link>
                            {stall.kycVerified && (
                              <BadgeCheck
                                className="h-3.5 w-3.5 text-[#4ADE80] shrink-0 mt-0.5"
                                aria-label="Verified Trader"
                              />
                            )}
                          </div>

                          <p className="text-[10.5px] sm:text-[11.5px] text-[#A3A3A3] flex items-center gap-1 min-w-0 leading-tight">
                            <MapPin className="h-3 w-3 text-[#D4AF37] shrink-0" />
                            <span className="truncate">{locationText}</span>
                          </p>

                          <p className="text-[11px] sm:text-xs text-[#D4D4D4] line-clamp-1 leading-tight">
                            {whatTheySell}
                          </p>
                          {(storeDisp.byline || stallOffersDelivery(stall)) && (
                            <p className="text-[10px] sm:text-[10.5px] text-[#A3A3A3] flex items-center gap-1 truncate leading-tight">
                              {storeDisp.byline && <span className="truncate">{storeDisp.byline}</span>}
                              {storeDisp.byline && stallOffersDelivery(stall) && (
                                <span aria-hidden="true">·</span>
                              )}
                              {stallOffersDelivery(stall) && (
                                <span className="text-[#4ADE80] font-semibold shrink-0">Delivers</span>
                              )}
                            </p>
                          )}
                        </div>

                        <Link
                          to={`/stall/${stall.slug || stall.id}`}
                          className="inline-flex items-center justify-center h-7.5 sm:h-8 w-full rounded-lg bg-[#D4AF37] hover:bg-[#E5C251] text-[#0A0A0A] text-[11px] sm:text-xs font-bold transition-colors"
                        >
                          Visit Stall
                        </Link>
                      </div>
                    </article>
                  </div>
                );
              })}
            </div>
          </div>

          {filteredStalls.length > 1 && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-0 w-9 sm:w-12 bg-gradient-to-l from-[#0A0A0A] via-[#0A0A0A]/75 to-transparent"
            />
          )}

          {filteredStalls.length > effectiveCols && (
            <>
              <button
                type="button"
                aria-label="Previous stall"
                onClick={goPrev}
                className="hidden sm:flex absolute left-2 top-[30%] -translate-y-1/2 h-8.5 w-8.5 rounded-full bg-[#0A0A0A]/90 border border-[#D4AF37]/70 text-[#D4AF37] hover:bg-[#D4AF37] hover:text-[#0A0A0A] items-center justify-center transition-colors cursor-pointer z-10"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Next stall"
                onClick={goNext}
                className="hidden sm:flex absolute right-2 top-[30%] -translate-y-1/2 h-8.5 w-8.5 rounded-full bg-[#0A0A0A]/90 border border-[#D4AF37]/70 text-[#D4AF37] hover:bg-[#D4AF37] hover:text-[#0A0A0A] items-center justify-center transition-colors cursor-pointer z-10"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </>
          )}

          {filteredStalls.length > effectiveCols && (
            <div
              className="flex items-center justify-center gap-1.5 pt-2"
              role="tablist"
              aria-label="Stalls carousel pages"
            >
              {Array.from({ length: totalDots }).map((_, idx) => {
                const isActive = idx === dotActive;
                return (
                  <button
                    key={idx}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    aria-label={`Show stall group ${idx + 1}`}
                    onClick={() => scrollToStep(Math.min(idx, maxIndex))}
                    className={`rounded-full transition-all cursor-pointer ${
                      isActive
                        ? 'h-1.5 w-5 bg-[#D4AF37]'
                        : 'h-1.5 w-1.5 bg-[#404040] hover:bg-[#D4AF37]/60'
                    }`}
                  />
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
