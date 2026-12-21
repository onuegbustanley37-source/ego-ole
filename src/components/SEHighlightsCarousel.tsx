import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, MapPin, Sparkles, Store } from 'lucide-react';
import { Stall, StallItem } from '../types/market';
import { formatProductPriceDisplay, getEffectivePriceBounds } from '../lib/pricingUtils';
import { getDefaultCategoryImage, isVendorUploadedPhoto } from '../lib/trendingMedia';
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

  // Build fair round-robin rotation across ALL 5 SE states & vendors
  const slides = useMemo<HighlightSlide[]>(() => {
    const stallMap = new Map<string, Stall>();
    for (const s of stalls) {
      if (s && s.id) stallMap.set(s.id, s);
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
        vendorBrandName: stall.stallName || stall.vendorName || `Vendor in ${stateKey}`,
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

  const handlePrev = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setActiveIndex((prev) => (prev - 1 + slides.length) % slides.length);
  };

  const handleNext = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setActiveIndex((prev) => (prev + 1) % slides.length);
  };

  const maxDots = Math.min(slides.length, 10);
  const dotIndex = activeIndex % maxDots;

  return (
    <section
      aria-label="SE Highlights — Products From All South East"
      className="mx-auto w-full max-w-7xl px-3 sm:px-6 space-y-2.5 overflow-x-hidden box-border"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-base sm:text-xl font-extrabold tracking-tight text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-1.5">
            <Sparkles className="h-4 w-4 sm:h-5 sm:w-5 text-[#D4AF37] shrink-0" />
            <span className="truncate">SE Highlights — Products From All South East</span>
          </h2>
          <p className="text-[11px] sm:text-xs text-[#444444] dark:text-[#CCCCCC]">
            Rotating fairly across Anambra, Imo, Enugu, Abia &amp; Ebonyi vendors
          </p>
        </div>
        <span className="hidden sm:inline-flex items-center rounded-full bg-[#D4AF37]/15 border border-[#D4AF37]/40 px-2.5 py-0.5 text-[10px] font-extrabold text-[#8A6213] dark:text-[#D4AF37] whitespace-nowrap shrink-0">
          {activeIndex + 1} / {slides.length}
        </span>
      </div>

      <div
        className="relative w-full rounded-2xl border-2 border-[#D4AF37]/50 bg-[#FFFFFF] dark:bg-[#111111] shadow-md overflow-hidden"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onTouchStart={() => setPaused(true)}
        onTouchEnd={() => setPaused(false)}
      >
        <Link
          to={active.stallLink}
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
          <div className="sm:col-span-7 p-4 sm:p-6 flex flex-col justify-between gap-3 min-w-0">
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

              {slides.length > 1 && (
                <div
                  className="flex items-center gap-1.5"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                  }}
                >
                  {Array.from({ length: maxDots }).map((_, idx) => (
                    <button
                      key={idx}
                      type="button"
                      aria-label={`Highlight slide ${idx + 1}`}
                      onClick={() => setActiveIndex(idx)}
                      className={`h-2 rounded-full transition-all cursor-pointer ${
                        idx === dotIndex
                          ? 'w-5 bg-[#D4AF37]'
                          : 'w-2 bg-[#D4D4D4] dark:bg-[#444444] hover:bg-[#D4AF37]/60'
                      }`}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        </Link>

        {/* Manual Prev / Next Arrows */}
        {slides.length > 1 && (
          <>
            <button
              type="button"
              aria-label="Previous highlight"
              onClick={handlePrev}
              className="absolute left-2 top-24 sm:top-1/2 sm:-translate-y-1/2 h-8 w-8 rounded-full bg-[#0A0A0A]/75 hover:bg-[#0A0A0A] text-[#FFFFFF] flex items-center justify-center border border-[#D4AF37]/50 cursor-pointer z-10"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="Next highlight"
              onClick={handleNext}
              className="absolute right-2 top-24 sm:top-1/2 sm:-translate-y-1/2 h-8 w-8 rounded-full bg-[#0A0A0A]/75 hover:bg-[#0A0A0A] text-[#FFFFFF] flex items-center justify-center border border-[#D4AF37]/50 cursor-pointer z-10"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </>
        )}
      </div>
    </section>
  );
};
