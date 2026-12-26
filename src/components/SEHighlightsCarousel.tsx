import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, MapPin, Sparkles, Store } from 'lucide-react';
import { Stall, StallItem } from '../types/market';
import { formatProductPriceDisplay, getEffectivePriceBounds } from '../lib/pricingUtils';
import { getDefaultCategoryImage, isVendorUploadedPhoto } from '../lib/trendingMedia';
import { getStoreDisplayInfo, isStallPubliclyVisible } from '../lib/utils';
import { MarketImage } from './MarketImage';

interface SEHighlightsCarouselProps {
  stalls: Stall[];
  stallItems: StallItem[];
}

interface HighlightSlide {
  id: string;
  productId: string;
  productName: string;
  priceLabel: string;
  unit: string;
  photo: string;
  category: string;
  vendorBrandName: string;
  state: string;
  marketName: string;
  stallLink: string;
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

function deterministicShuffle<T>(arr: T[], seed: number): T[] {
  const out = [...arr];
  let s = seed;
  for (let i = out.length - 1; i > 0; i--) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const j = s % (i + 1);
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

/**
 * SE Highlights — Products From All South East
 * Rotates vendor products fairly across ALL 5 South East states
 * (Anambra, Imo, Enugu, Abia, Ebonyi) regardless of active location filter.
 * Displays FULL uncropped product images with object-contain.
 */
export const SEHighlightsCarousel: React.FC<SEHighlightsCarouselProps> = ({
  stalls,
  stallItems,
}) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchStartXRef = React.useRef<number | null>(null);
  const mouseStartXRef = React.useRef<number | null>(null);
  const draggedRef = React.useRef(false);
  const lastWheelAtRef = React.useRef(0);

  // Build fair round-robin rotation across ALL 5 SE states & vendors
  const slides = useMemo<HighlightSlide[]>(() => {
    const stallMap = new Map<string, Stall>();
    for (const s of stalls) {
      if (s && s.id && isStallPubliclyVisible(s)) stallMap.set(s.id, s);
    }

    // Group active, non-sponsored products by state -> vendor so every state/vendor gets a fair turn
    const byState = new Map<string, Map<string, HighlightSlide[]>>();
    for (const st of SE_STATES_ORDER) {
      byState.set(st, new Map());
    }

    const sessionSeed = Math.floor(Date.now() / (1000 * 60 * 10)); // re-mix gently every 10 min

    for (const item of stallItems) {
      if (!item || item.status !== 'active' || item.hiddenByAdmin || item.inStock === false) {
        continue;
      }
      const isSponsoredTag = Boolean(
        item.tags?.some((t) => /\b(sponsored|advert|ad)\b/i.test(t)) ||
          /sponsored|advert/i.test(item.category) ||
          /^\[?sponsored\b/i.test((item.itemName || '').trim())
      );
      if (isSponsoredTag) continue;

      const stall = stallMap.get(item.stallId);
      if (!stall) continue;

      const bounds = getEffectivePriceBounds(item);
      if (!bounds.hasValidPrice) continue;

      const photo =
        (isVendorUploadedPhoto(item.photo) ? item.photo : '') ||
        item.photo ||
        item.extraPhotos?.[0] ||
        getDefaultCategoryImage(item.category);

      const priceDisplay = formatProductPriceDisplay({
        price: bounds.minPrice,
        previousPrice: item.previousPrice,
        pricingMode: item.pricingMode,
        minPrice: bounds.minPrice,
        maxPrice: bounds.maxPrice,
        priceRangeNote: item.priceRangeNote,
        priceVariants: item.priceVariants,
        priceVaries: item.priceVaries,
        unit: item.unit,
      });

      const stateKey = normalizeStateKey(stall.state);
      const isOnline = stall.stallLocationType === 'online';
      const marketLabel = isOnline
        ? 'Online Stall'
        : item.marketName || stall.marketName || `${stateKey} Market`;

      const slide: HighlightSlide = {
        id: `se-hl-${item.id}`,
        productId: item.id,
        productName: (item.itemName || 'Product').split(' (')[0],
        priceLabel: priceDisplay.headline,
        unit: item.unit || '',
        photo,
        category: item.category || 'Market Item',
        vendorBrandName: getStoreDisplayInfo({
          realName: stall.vendorName,
          brandName: stall.brandName || stall.stallName,
          stallName: stall.stallName,
        }).mainName,
        state: stateKey,
        marketName: marketLabel,
        stallLink: `/stall/${stall.slug || stall.id}`,
      };

      if (!byState.has(stateKey)) byState.set(stateKey, new Map());
      const vendorBucket = byState.get(stateKey)!;
      const list = vendorBucket.get(stall.id) || [];
      list.push(slide);
      vendorBucket.set(stall.id, list);
    }

    // Interleave vendors per state, then interleave states round-robin
    const stateQueues: HighlightSlide[][] = [];
    for (const [, vendorMap] of byState.entries()) {
      if (vendorMap.size === 0) continue;
      const vendorLists = deterministicShuffle(Array.from(vendorMap.values()), sessionSeed).map((list) =>
        deterministicShuffle(list, sessionSeed + 7)
      );
      const interleaved: HighlightSlide[] = [];
      let round = 0;
      let added = true;
      while (added) {
        added = false;
        for (const list of vendorLists) {
          if (round < list.length) {
            interleaved.push(list[round]);
            added = true;
          }
        }
        round += 1;
      }
      if (interleaved.length > 0) stateQueues.push(interleaved);
    }

    const combined: HighlightSlide[] = [];
    let sRound = 0;
    let sAdded = true;
    while (sAdded && combined.length < 24) {
      sAdded = false;
      for (const q of stateQueues) {
        if (sRound < q.length && combined.length < 24) {
          combined.push(q[sRound]);
          sAdded = true;
        }
      }
      sRound += 1;
    }

    return combined;
  }, [stalls, stallItems]);

  useEffect(() => {
    if (activeIndex >= slides.length && slides.length > 0) {
      setActiveIndex(0);
    }
  }, [slides.length, activeIndex]);

  // Auto-rotate every 4.5 seconds
  useEffect(() => {
    if (paused || slides.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % slides.length);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [paused, slides.length]);

  if (slides.length === 0) return null;

  const active = slides[activeIndex % slides.length];

  const goPrev = () => {
    setActiveIndex((prev) => (prev - 1 + slides.length) % slides.length);
  };

  const goNext = () => {
    setActiveIndex((prev) => (prev + 1) % slides.length);
  };

  const handlePrev = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    goPrev();
  };

  const handleNext = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    goNext();
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    setPaused(true);
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    setPaused(false);
    const startX = touchStartXRef.current;
    touchStartXRef.current = null;
    if (startX === null) return;
    const endX = e.changedTouches[0]?.clientX;
    if (typeof endX !== 'number') return;
    const diff = endX - startX;
    if (Math.abs(diff) >= 35 && slides.length > 1) {
      if (diff < 0) goNext();
      else goPrev();
    }
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    mouseStartXRef.current = e.clientX;
    draggedRef.current = false;
  };

  const handleMouseUp = (e: React.MouseEvent) => {
    const startX = mouseStartXRef.current;
    mouseStartXRef.current = null;
    if (startX === null) return;
    const diff = e.clientX - startX;
    if (Math.abs(diff) >= 45 && slides.length > 1) {
      draggedRef.current = true;
      if (diff < 0) goNext();
      else goPrev();
      window.setTimeout(() => {
        draggedRef.current = false;
      }, 150);
    }
  };

  const handleWheel = (e: React.WheelEvent) => {
    if (slides.length <= 1) return;
    if (Math.abs(e.deltaX) > 20 && Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
      const now = Date.now();
      if (now - lastWheelAtRef.current < 350) return;
      lastWheelAtRef.current = now;
      if (e.deltaX > 0) goNext();
      else goPrev();
    }
  };

  const maxDots = Math.min(slides.length, 10);
  const dotIndex = activeIndex % maxDots;

  return (
    <section
      aria-label="SE Highlights — Products From All South East"
      className="mx-auto w-full max-w-7xl px-3 sm:px-6 space-y-2.5 overflow-x-hidden box-border"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 space-y-0.5">
          <h2 className="text-base sm:text-xl font-extrabold tracking-tight text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-1.5">
            <Sparkles className="h-4 w-4 sm:h-5 sm:w-5 text-[#D4AF37] shrink-0" />
            <span className="truncate">SE Highlights — Products From All South East</span>
          </h2>
          <p className="text-xs sm:text-sm font-bold text-[#8A6213] dark:text-[#D4AF37]">
            👉 Swipe left / right to see more products from other stalls
          </p>
          <p className="text-[11px] sm:text-xs text-[#444444] dark:text-[#CCCCCC]">
            Rotating fairly across Anambra, Imo, Enugu, Abia &amp; Ebonyi vendors
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
          <span className="inline-flex items-center rounded bg-[#0A0A0A] border border-[#D4AF37] px-2 py-0.5 text-[11px] font-extrabold text-[#D4AF37] whitespace-nowrap">
            Scroll →
          </span>
          <span className="hidden sm:inline-flex items-center rounded bg-[#D4AF37]/15 border border-[#D4AF37]/40 px-2 py-0.5 text-[10px] font-extrabold text-[#8A6213] dark:text-[#D4AF37] whitespace-nowrap">
            {activeIndex + 1} / {slides.length}
          </span>
        </div>
      </div>

      <div
        className="relative w-full rounded-2xl border-2 border-[#D4AF37]/60 bg-[#FFFFFF] dark:bg-[#111111] shadow-md overflow-hidden select-none"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => {
          setPaused(false);
          mouseStartXRef.current = null;
        }}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        onMouseDown={handleMouseDown}
        onMouseUp={handleMouseUp}
        onWheel={handleWheel}
      >
        <Link
          to={active.stallLink}
          onClick={(e) => {
            if (draggedRef.current) e.preventDefault();
          }}
          className="grid grid-cols-1 sm:grid-cols-12 items-stretch group w-full"
        >
          {/* Full-Width 3:4 Product Image (White Background, No Black Bars) */}
          <div className="relative sm:col-span-5 w-full aspect-[3/4] sm:max-h-[360px] bg-[#FFFFFF] flex items-center justify-center overflow-hidden">
            <MarketImage
              key={active.id}
              src={active.photo}
              fallbackSrc={getDefaultCategoryImage(active.category)}
              alt={active.productName}
              fallbackLabel={active.category}
              className="w-full h-full object-cover object-top transition-opacity duration-500"
            />
          </div>

          {/* Product & Vendor Details */}
          <div className="sm:col-span-7 p-4 sm:p-6 pr-14 sm:pr-16 pl-4 sm:pl-6 flex flex-col justify-between gap-3 min-w-0">
            <div className="space-y-2 min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 rounded bg-[#D4AF37] px-2 py-0.5 text-[10px] font-black text-[#0A0A0A]">
                  <MapPin className="h-3 w-3" />
                  {active.state}
                </span>
                <span className="text-[11px] font-semibold text-[#555555] dark:text-[#CCCCCC] truncate">
                  {active.marketName}
                </span>
              </div>

              <h3 className="text-lg sm:text-2xl font-black text-[#0A0A0A] dark:text-[#FFFFFF] leading-tight line-clamp-2 group-hover:text-[#D4AF37] transition-colors">
                {active.productName}
              </h3>

              <div className="flex flex-wrap items-baseline gap-2">
                <span className="font-mono tabular-nums text-xl sm:text-2xl font-black text-[#D4AF37]">
                  {active.priceLabel}
                </span>
                {active.unit && (
                  <span className="text-xs font-semibold text-[#555555] dark:text-[#CCCCCC]">
                    / {active.unit}
                  </span>
                )}
              </div>

              <p className="text-xs sm:text-sm font-bold text-[#333333] dark:text-[#E5E5E5] flex items-center gap-1.5 truncate">
                <Store className="h-4 w-4 text-[#D4AF37] shrink-0" />
                <span className="truncate">{active.vendorBrandName}</span>
              </p>
            </div>

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E5E5E5] dark:border-[#262626]">
              <span className="inline-flex items-center h-9 px-4 rounded-lg bg-[#D4AF37] text-[#0A0A0A] text-xs font-extrabold group-hover:bg-[#D4AF37]/90 transition-colors">
                Visit Stall →
              </span>
              <span className="text-[11px] font-extrabold text-[#555555] dark:text-[#CCCCCC] sm:hidden">
                {activeIndex + 1} / {slides.length}
              </span>
            </div>
          </div>
        </Link>

        {/* BIG, Always-Visible Prev / Next Arrows on Both Sides */}
        {slides.length > 1 && (
          <>
            <button
              type="button"
              aria-label="Previous product"
              onClick={handlePrev}
              className="absolute left-2 top-1/2 -translate-y-1/2 h-11 w-11 sm:h-12 sm:w-12 rounded-full bg-[#0A0A0A] hover:bg-[#1F1F1F] text-[#D4AF37] flex items-center justify-center border-2 border-[#D4AF37] shadow-lg cursor-pointer z-20"
            >
              <ChevronLeft className="h-7 w-7 stroke-[2.75]" />
            </button>
            <button
              type="button"
              aria-label="Next product"
              onClick={handleNext}
              className="absolute right-2 top-1/2 -translate-y-1/2 h-11 w-11 sm:h-12 sm:w-12 rounded-full bg-[#0A0A0A] hover:bg-[#1F1F1F] text-[#D4AF37] flex items-center justify-center border-2 border-[#D4AF37] shadow-lg cursor-pointer z-20"
            >
              <ChevronRight className="h-7 w-7 stroke-[2.75]" />
            </button>
          </>
        )}
      </div>

      {/* Dots Below Card (● ○ ○ ○) — Click to Jump */}
      {slides.length > 1 && (
        <div
          className="flex items-center justify-center gap-2 pt-1"
          role="tablist"
          aria-label="More SE Highlights products"
        >
          {Array.from({ length: maxDots }).map((_, idx) => {
            const isActive = idx === dotIndex;
            return (
              <button
                key={idx}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-label={`Show product ${idx + 1}`}
                onClick={() => setActiveIndex(idx)}
                className={`rounded-full transition-all cursor-pointer ${
                  isActive
                    ? 'h-3 w-7 bg-[#D4AF37] border border-[#0A0A0A]/20'
                    : 'h-3 w-3 bg-[#D4D4D4] dark:bg-[#444444] hover:bg-[#D4AF37]/70'
                }`}
              />
            );
          })}
        </div>
      )}
    </section>
  );
};
