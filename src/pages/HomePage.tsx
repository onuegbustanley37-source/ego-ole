import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BadgeCheck,
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Megaphone,
  MessageCircle,
  Phone,
  Search,
  ShieldCheck,
  Store,
  X,
} from 'lucide-react';
import { useMarket } from '../context/MarketContext';
import { SEHighlightsCarousel } from '../components/SEHighlightsCarousel';
import { StallsCarousel } from '../components/StallsCarousel';
import { VendorOnboardingCard } from '../components/VendorOnboardingCard';
import { MarketCoverVisual, MarketImage } from '../components/MarketImage';
import {
  resolveMarketCity,
  SE_CITY_FILTERS,
} from '../data/igboMarkets';
import {
  getLagosTodayParts,
  getMarketDayForDate,
  getMarketScheduleSummary,
  isMarketOpenOnDay,
} from '../lib/igboCalendar';
import {
  buildAdvertContactLinks,
  formatAdvertHref,
  formatLastUpdatedTime,
  getLocalYmdDate,
  getStoreDisplayInfo,
  isAdvertCurrentlyActive,
  isStallPubliclyVisible,
} from '../lib/utils';
import { computeVendorPlanStatus } from '../lib/vendorPlans';
import { formatProductPriceDisplay, getEffectivePriceBounds } from '../lib/pricingUtils';
import { getDefaultCategoryImage, isVendorUploadedPhoto } from '../lib/trendingMedia';
import { getVendorTrustSummary } from '../lib/trustAndWallet';
import {
  type SECityFilter,
  type Stall,
  VENDOR_WHATSAPP_ONBOARDING_URL,
} from '../types/market';

const HERO_MARKET_BG = '/src/assets/images/hero_se_market_dark_1798554403759.jpg';
const BECOME_VENDOR_IMG = '/src/assets/images/become_vendor_woman_stall_1798554404248.jpg';

const OFFICIAL_LOGO_CHAIN = [
  '/assets/aistudio/EGO_OLE__LOGO_2_dd9e0e98.jpeg',
  '/icon-512.png',
  '/logo-512.png',
  '/logo.png',
];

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

type BannerSlide =
  | {
      id: string;
      kind: 'advert';
      imageUrl: string;
      imageAlt: string;
      externalHref: string | null;
      to: string;
      whatsappUrl: string | null;
      telUrl: string | null;
    }
  | {
      id: string;
      kind: 'drop' | 'new_product';
      label: string;
      title: string;
      priceText: string;
      unit: string;
      vendorName: string;
      marketName: string;
      dropPct?: number;
      imageUrl: string;
      fallbackImg: string;
      to: string;
      isVerifiedVendor?: boolean;
      whatsappUrl: string | null;
      telUrl: string | null;
    };

export const HomePage: React.FC = () => {
  const {
    todayMarketDay,
    selectedCity,
    setSelectedCity,
    selectedState,
    setSelectedState,
    selectedLga,
    setSelectedLga,
    markets,
    stalls,
    stallItems,
    vendors,
    adverts,
    trendingHero,
    vendorPlanDefinitions,
    orders,
    vendorKycRecords,
  } = useMarket();

  const navigate = useNavigate();

  // Default Home display location to Awka unless user explicitly selects another city, state, or All SE
  const [explicitAllSe, setExplicitAllSe] = useState(false);
  const hasStateOrLgaFilter = selectedCity === 'All SE' && (selectedState !== 'All' || selectedLga !== 'All');
  const activeLocation: SECityFilter =
    selectedCity !== 'All SE'
      ? selectedCity
      : explicitAllSe || hasStateOrLgaFilter
        ? 'All SE'
        : 'Awka';

  const handleLocationChange = (next: SECityFilter) => {
    if (next === 'All SE') {
      setExplicitAllSe(true);
      setSelectedCity('All SE');
      setSelectedState('All');
      setSelectedLga('All');
    } else {
      setExplicitAllSe(false);
      setSelectedCity(next);
      setSelectedState('All');
      setSelectedLga('All');
    }
  };

  const [searchQuery, setSearchQuery] = useState('');
  const [now, setNow] = useState(() => new Date());
  const [logoIdx, setLogoIdx] = useState(0);
  const [showOnboardingForm, setShowOnboardingForm] = useState(false);
  const [showAllPrices, setShowAllPrices] = useState(false);

  // Secret 5-tap logo navigation preserved
  const tapCountRef = useRef(0);
  const tapTimerRef = useRef<number | null>(null);
  const handleLogoTap = () => {
    tapCountRef.current += 1;
    if (tapTimerRef.current) window.clearTimeout(tapTimerRef.current);
    if (tapCountRef.current >= 5) {
      tapCountRef.current = 0;
      navigate('/stanon-owner-0911');
      return;
    }
    tapTimerRef.current = window.setTimeout(() => {
      tapCountRef.current = 0;
    }, 1500);
  };

  // Sponsored banner state
  const [activeSlide, setActiveSlide] = useState(0);
  const [isBannerPaused, setIsBannerPaused] = useState(false);
  const bannerTouchStartRef = useRef<number | null>(null);
  const bannerDraggedRef = useRef(false);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60000);
    return () => window.clearInterval(id);
  }, []);

  const todayYmd = getLocalYmdDate(now);
  const activeHeroAdverts = useMemo(
    () => adverts.filter((ad) => isAdvertCurrentlyActive(ad, todayYmd)),
    [adverts, todayYmd]
  );

  // Live Lagos date + Igbo market day (e.g. "Today: AFOR - Tue 29 Dec")
  const lagosToday = useMemo(() => getLagosTodayParts(now), [now]);
  const marketDayShortDate = `${lagosToday.weekdayLong.slice(0, 3)} ${lagosToday.dayOfMonth} ${lagosToday.monthShort}`;

  // Tomorrow's Igbo market day (for honest "Tomorrow: ..." note)
  const tomorrowMarketDay = useMemo(() => {
    const tomorrowDate = new Date(now.getTime() + 86400000);
    return getMarketDayForDate(tomorrowDate);
  }, [now]);

  // Publicly visible stalls with non-expired plans
  const visibleStalls = useMemo(
    () =>
      stalls.filter((s) => {
        if (!isStallPubliclyVisible(s)) return false;
        const ownerVendor = vendors.find((v) => v.id === (s.vendorId || s.ownerId));
        if (
          ownerVendor &&
          computeVendorPlanStatus(ownerVendor, null, Date.now(), vendorPlanDefinitions).isExpired
        ) {
          return false;
        }
        return true;
      }),
    [stalls, vendors, vendorPlanDefinitions]
  );

  // Markets Selling Today (strictly honest real calendar check)
  const marketsSellingTodayInfo = useMemo(() => {
    const activeMarkets = markets.filter((m) => m.status === 'active');
    const openTodayAll = activeMarkets.filter((m) => isMarketOpenOnDay(m, todayMarketDay));

    if (activeLocation === 'All SE') {
      const scopedMarkets = activeMarkets.filter((m) => {
        if (selectedState !== 'All' && m.state !== selectedState) return false;
        if (selectedLga !== 'All' && m.lga !== selectedLga) return false;
        return true;
      });
      const scopedOpenToday = scopedMarkets.filter((m) => isMarketOpenOnDay(m, todayMarketDay));
      if (scopedOpenToday.length > 0) {
        return {
          featuredMarket: scopedOpenToday[0],
          hasLocalMarketToday: true,
          honestNote: null as string | null,
        };
      }
      const primary = openTodayAll[0] || null;
      const scopeLabel = selectedLga !== 'All' ? selectedLga : selectedState !== 'All' ? `${selectedState} State` : null;
      return {
        featuredMarket: primary,
        hasLocalMarketToday: Boolean(primary && !scopeLabel),
        honestNote: scopeLabel
          ? `No ${todayMarketDay} market in ${scopeLabel} today.${primary ? ` Open today: ${primary.name}` : ''}`
          : null,
      };
    }

    const localMarkets = activeMarkets.filter((m) => resolveMarketCity(m) === activeLocation);
    const localOpenToday = localMarkets.filter((m) => isMarketOpenOnDay(m, todayMarketDay));

    if (localOpenToday.length > 0) {
      return {
        featuredMarket: localOpenToday[0],
        hasLocalMarketToday: true,
        honestNote: null as string | null,
      };
    }

    // No market in this exact city matches today's Igbo day — be completely honest!
    const localTomorrow = localMarkets.find((m) => isMarketOpenOnDay(m, tomorrowMarketDay));
    // Pick nearest same-state market open today (e.g. Afor Adazi in Anambra for Awka on Afor day)
    const targetState = localMarkets[0]?.state;
    const sameStateOpenToday = targetState
      ? openTodayAll.find((m) => m.state === targetState)
      : undefined;
    const fallbackOpenToday = sameStateOpenToday || openTodayAll[0] || null;

    const noteParts = [`No ${todayMarketDay} market in ${activeLocation} today.`];
    if (localTomorrow) {
      noteParts.push(`Tomorrow: ${localTomorrow.name}`);
    } else if (fallbackOpenToday) {
      noteParts.push(`Nearest open today: ${fallbackOpenToday.name}`);
    }

    return {
      featuredMarket: fallbackOpenToday,
      hasLocalMarketToday: false,
      honestNote: noteParts.join(' '),
    };
  }, [markets, todayMarketDay, tomorrowMarketDay, activeLocation, selectedState, selectedLga]);

  // Sponsored banner slides: approved adverts (ZERO overlay, object-contain) + admin trendingHero + real price drops & new products
  const bannerSlides = useMemo<BannerSlide[]>(() => {
    const out: BannerSlide[] = [];

    for (const ad of activeHeroAdverts) {
      const cleanImg = (ad.imageUrl || '').trim();
      if (!cleanImg) continue;
      const adTitle = ad.businessName || ad.advertiserName || 'this advert';
      const contact = buildAdvertContactLinks([ad.contactPhone, ad.linkOrWhatsapp], adTitle);
      out.push({
        id: `ad-${ad.id}`,
        kind: 'advert',
        imageUrl: cleanImg,
        imageAlt: ad.businessName || ad.advertiserName || 'Sponsored advert on EGO OLE',
        externalHref: formatAdvertHref(ad.linkOrWhatsapp),
        to: '/advertise',
        whatsappUrl: contact.whatsappUrl,
        telUrl: contact.telUrl,
      });
    }

    const customHeroTitle = (trendingHero?.title || '').trim();
    const customHeroImg = (trendingHero?.imageUrl || '').trim();
    if (customHeroTitle && customHeroImg) {
      out.push({
        id: 'admin-trending-hero',
        kind: 'new_product',
        label: 'Featured Highlight',
        title: customHeroTitle,
        priceText: (trendingHero?.description || '').trim() || 'Live market update',
        unit: '',
        vendorName: 'EGO OLE Market Desk',
        marketName: 'South East Markets',
        imageUrl: customHeroImg,
        fallbackImg: HERO_MARKET_BG,
        to: '/prices',
        isVerifiedVendor: false,
        whatsappUrl: null,
        telUrl: null,
      });
    }

    const stallMap = new Map<string, Stall>();
    for (const s of visibleStalls) stallMap.set(s.id, s);

    const vendorMap = new Map(vendors.map((v) => [v.id, v]));

    const eligibleProducts = stallItems
      .filter((si) => {
        if (!si || si.status !== 'active' || si.hiddenByAdmin || si.inStock === false) return false;
        if (!stallMap.has(si.stallId)) return false;
        const isSponsoredTag = Boolean(
          si.tags?.some((t) => /\b(sponsored|advert|ad)\b/i.test(t)) ||
            /sponsored|advert/i.test(si.category) ||
            /^\[?sponsored\b/i.test((si.itemName || '').trim())
        );
        if (isSponsoredTag) return false;
        return getEffectivePriceBounds(si).hasValidPrice;
      })
      .map((si) => {
        const stall = stallMap.get(si.stallId)!;
        const bounds = getEffectivePriceBounds(si);
        const hasDrop = si.previousPrice > bounds.minPrice && si.previousPrice > 0;
        const dropPct = hasDrop
          ? Math.round(((si.previousPrice - bounds.minPrice) / si.previousPrice) * 100)
          : 0;
        const photo =
          (isVendorUploadedPhoto(si.photo) ? si.photo : '') ||
          si.photo ||
          si.extraPhotos?.[0] ||
          getDefaultCategoryImage(si.category);
        const storeDisp = getStoreDisplayInfo({
          realName: stall.vendorName,
          brandName: stall.brandName || stall.stallName,
          stallName: stall.stallName,
        });
        return {
          si,
          stall,
          bounds,
          hasDrop,
          dropPct,
          photo,
          vendorName: storeDisp.mainName,
          priceHeadline: formatProductPriceDisplay({
            price: bounds.minPrice,
            previousPrice: si.previousPrice,
            pricingMode: si.pricingMode,
            minPrice: bounds.minPrice,
            maxPrice: bounds.maxPrice,
            priceRangeNote: si.priceRangeNote,
            priceVariants: si.priceVariants,
            priceVaries: si.priceVaries,
            unit: si.unit,
          }).headline,
        };
      });

    const priceDrops = eligibleProducts
      .filter((p) => p.hasDrop)
      .sort((a, b) => b.dropPct - a.dropPct)
      .slice(0, 3);

    const dropIds = new Set(priceDrops.map((p) => p.si.id));
    const newestProducts = eligibleProducts
      .filter((p) => !dropIds.has(p.si.id))
      .sort((a, b) => (b.si.updatedAtMs || 0) - (a.si.updatedAtMs || 0))
      .slice(0, 3);

    for (const p of priceDrops) {
      const productTitle = (p.si.itemName || 'Market Item').split(' (')[0];
      const ownerVendor = vendorMap.get(p.stall.vendorId || p.stall.ownerId);
      const contact = buildAdvertContactLinks(
        [p.stall.phone, ownerVendor?.whatsapp, ownerVendor?.phone],
        productTitle
      );
      out.push({
        id: `drop-${p.si.id}`,
        kind: 'drop',
        label: `Price Drop · -${p.dropPct}%`,
        title: productTitle,
        priceText: p.priceHeadline,
        unit: p.si.unit || '',
        vendorName: p.vendorName,
        marketName: p.si.marketName || p.stall.marketName || p.stall.state,
        dropPct: p.dropPct,
        imageUrl: p.photo,
        fallbackImg: getDefaultCategoryImage(p.si.category),
        to: `/stall/${p.stall.slug || p.stall.id}?product=${encodeURIComponent(p.si.id)}`,
        isVerifiedVendor: Boolean(p.stall.kycVerified || ownerVendor?.kycVerified),
        whatsappUrl: contact.whatsappUrl,
        telUrl: contact.telUrl,
      });
    }

    for (const p of newestProducts) {
      const productTitle = (p.si.itemName || 'Market Item').split(' (')[0];
      const ownerVendor = vendorMap.get(p.stall.vendorId || p.stall.ownerId);
      const contact = buildAdvertContactLinks(
        [p.stall.phone, ownerVendor?.whatsapp, ownerVendor?.phone],
        productTitle
      );
      out.push({
        id: `new-${p.si.id}`,
        kind: 'new_product',
        label: 'New Product',
        title: productTitle,
        priceText: p.priceHeadline,
        unit: p.si.unit || '',
        vendorName: p.vendorName,
        marketName: p.si.marketName || p.stall.marketName || p.stall.state,
        imageUrl: p.photo,
        fallbackImg: getDefaultCategoryImage(p.si.category),
        to: `/stall/${p.stall.slug || p.stall.id}?product=${encodeURIComponent(p.si.id)}`,
        isVerifiedVendor: Boolean(p.stall.kycVerified || ownerVendor?.kycVerified),
        whatsappUrl: contact.whatsappUrl,
        telUrl: contact.telUrl,
      });
    }

    return out;
  }, [activeHeroAdverts, trendingHero, visibleStalls, stallItems, vendors]);

  useEffect(() => {
    if (activeSlide >= bannerSlides.length && bannerSlides.length > 0) {
      setActiveSlide(0);
    }
  }, [activeSlide, bannerSlides.length]);

  useEffect(() => {
    if (isBannerPaused || bannerSlides.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % bannerSlides.length);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [isBannerPaused, bannerSlides.length]);

  // Preload the next slide image quietly so switching slides never flashes
  useEffect(() => {
    if (bannerSlides.length <= 1) return;
    const nextSlide = bannerSlides[(activeSlide + 1) % bannerSlides.length];
    if (!nextSlide?.imageUrl) return;
    const img = new Image();
    img.src = nextSlide.imageUrl;
  }, [activeSlide, bannerSlides]);

  const handleBannerTouchStart = (e: React.TouchEvent) => {
    setIsBannerPaused(true);
    bannerTouchStartRef.current = e.touches[0]?.clientX ?? null;
    bannerDraggedRef.current = false;
  };

  const handleBannerTouchEnd = (e: React.TouchEvent) => {
    setIsBannerPaused(false);
    const startX = bannerTouchStartRef.current;
    bannerTouchStartRef.current = null;
    if (startX === null) return;
    const endX = e.changedTouches[0]?.clientX;
    if (typeof endX !== 'number') return;
    const diff = endX - startX;
    if (Math.abs(diff) >= 40 && bannerSlides.length > 1) {
      bannerDraggedRef.current = true;
      setActiveSlide((prev) =>
        diff < 0
          ? (prev + 1) % bannerSlides.length
          : (prev - 1 + bannerSlides.length) % bannerSlides.length
      );
      window.setTimeout(() => {
        bannerDraggedRef.current = false;
      }, 150);
    }
  };

  // Live Prices filtered strictly by activeLocation
  const livePriceProducts = useMemo(() => {
    const stallMap = new Map<string, Stall>();
    for (const s of visibleStalls) {
      if (activeLocation !== 'All SE') {
        const city = resolveMarketCity({
          id: s.marketId,
          marketName: s.marketName,
          lga: s.lga,
          state: s.state,
          areaName: s.areaName,
          landmark: s.landmark,
        });
        if (city !== activeLocation) continue;
      } else {
        if (selectedState !== 'All' && s.state !== selectedState) continue;
        if (selectedLga !== 'All' && s.lga !== selectedLga) continue;
      }
      stallMap.set(s.id, s);
    }

    return stallItems
      .filter((si) => {
        if (!si || si.status !== 'active' || si.hiddenByAdmin || si.inStock === false) return false;
        if (!stallMap.has(si.stallId)) return false;
        const isSponsoredTag = Boolean(
          si.tags?.some((t) => /\b(sponsored|advert|ad)\b/i.test(t)) ||
            /sponsored|advert/i.test(si.category) ||
            /^\[?sponsored\b/i.test((si.itemName || '').trim())
        );
        if (isSponsoredTag) return false;
        return getEffectivePriceBounds(si).hasValidPrice;
      })
      .map((si) => {
        const stall = stallMap.get(si.stallId)!;
        const ownerVendor = vendors.find((v) => v.id === (stall.vendorId || stall.ownerId));
        const bounds = getEffectivePriceBounds(si);
        const priceDisplay = formatProductPriceDisplay({
          price: bounds.minPrice,
          previousPrice: si.previousPrice,
          pricingMode: si.pricingMode,
          minPrice: bounds.minPrice,
          maxPrice: bounds.maxPrice,
          priceRangeNote: si.priceRangeNote,
          priceVariants: si.priceVariants,
          priceVaries: si.priceVaries,
          unit: si.unit,
        });
        const trust = getVendorTrustSummary({
          stall,
          vendor: ownerVendor,
          kycRecord:
            vendorKycRecords[stall.vendorId || stall.ownerId] ||
            vendorKycRecords[stall.ownerId],
          orders,
        });
        const storeDisp = getStoreDisplayInfo({
          realName: stall.vendorName,
          brandName: stall.brandName || stall.stallName,
          stallName: stall.stallName,
        });
        const photo =
          (isVendorUploadedPhoto(si.photo) ? si.photo : '') ||
          si.photo ||
          si.extraPhotos?.[0] ||
          getDefaultCategoryImage(si.category);

        const changePct =
          si.previousPrice > 0 && bounds.minPrice > 0 && si.previousPrice !== bounds.minPrice
            ? Math.round(((bounds.minPrice - si.previousPrice) / si.previousPrice) * 100)
            : 0;

        return {
          id: si.id,
          name: (si.itemName || 'Product').split(' (')[0],
          category: si.category,
          unit: si.unit || '',
          marketName: si.marketName || stall.marketName || stall.state || 'South East',
          priceHeadline: priceDisplay.headline,
          changePct,
          photo,
          vendorName: storeDisp.mainName,
          isVerifiedVendor: Boolean(trust.isVerified || stall.kycVerified),
          updatedAtMs: si.updatedAtMs || 0,
          buyLink: `/stall/${stall.slug || stall.id}?product=${encodeURIComponent(si.id)}`,
        };
      })
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  }, [visibleStalls, stallItems, vendors, vendorKycRecords, orders, activeLocation, selectedState, selectedLga]);

  const displayedPrices = showAllPrices ? livePriceProducts : livePriceProducts.slice(0, 10);

  // Horizontal circular market strip: open today first (full colour, gold ring, green dot),
  // not selling today after (dimmed/desaturated, grey ring, next market day label)
  const marketCircles = useMemo(() => {
    const activeMarkets = markets.filter((m) => m.status === 'active');
    return activeMarkets
      .map((market) => {
        const schedule = getMarketScheduleSummary(market, now);
        const isLocalMatch =
          activeLocation !== 'All SE'
            ? resolveMarketCity(market) === activeLocation
            : selectedState !== 'All'
              ? market.state === selectedState && (selectedLga === 'All' || market.lga === selectedLga)
              : false;
        return { market, schedule, isLocalMatch };
      })
      .sort((a, b) => {
        if (a.schedule.isOpenToday !== b.schedule.isOpenToday) {
          return a.schedule.isOpenToday ? -1 : 1;
        }
        if (a.isLocalMatch !== b.isLocalMatch) {
          return a.isLocalMatch ? -1 : 1;
        }
        if (a.schedule.daysUntil !== b.schedule.daysUntil) {
          return a.schedule.daysUntil - b.schedule.daysUntil;
        }
        return a.market.name.localeCompare(b.market.name);
      })
      .slice(0, 24);
  }, [markets, now, activeLocation, selectedState, selectedLga]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    navigate(q ? `/prices?q=${encodeURIComponent(q)}` : '/prices');
  };

  const handleOpenStallClick = () => {
    setShowOnboardingForm((prev) => {
      const next = !prev;
      if (next) {
        window.setTimeout(() => {
          document
            .getElementById('become-a-vendor-wrapper')
            ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 80);
      }
      return next;
    });
  };

  return (
    <div className="w-full max-w-full overflow-x-clip bg-[#0A0A0A] text-[#FFFFFF] space-y-3 sm:space-y-4 pt-1.5 sm:pt-2 pb-0">
      {/* Search Bar */}
      <section aria-label="Search market prices and stalls" className="mx-auto max-w-7xl px-3 sm:px-6 mb-1.5! sm:mb-2!">
        <form onSubmit={handleSearchSubmit} className="relative flex items-center">
          <Search
            className="pointer-events-none absolute left-3 h-3.5 w-3.5 sm:h-4 sm:w-4 text-[#D4AF37]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search garri, yam, stalls..."
            aria-label="Search garri, yam, stalls"
            className="h-9 sm:h-10 w-full rounded-xl border border-[#2C2C2C] bg-[#141414] pl-9 pr-18 text-xs sm:text-sm text-[#FFFFFF] placeholder:text-[#8C8C8C] focus:border-[#D4AF37] focus:outline-none transition-colors"
          />
          <button
            type="submit"
            className="absolute right-1 h-7 sm:h-7.5 px-3 rounded-lg bg-[#D4AF37] hover:bg-[#E5C251] text-[#0A0A0A] text-[11px] sm:text-xs font-bold cursor-pointer transition-colors"
          >
            Search
          </button>
        </form>
      </section>

      {/* 4. Hero: Dark Nigerian Market Items Photo + Larger Official Black EGO OLE Logo LEFT + Smaller Headline RIGHT + Badges Bottom-Right */}
      <section aria-label="EGO OLE Hero" className="mx-auto max-w-7xl px-4 sm:px-6 mb-2.5! sm:mb-3!">
        <div className="relative overflow-hidden rounded-2xl border border-[#D4AF37]/40 bg-[#0A0A0A]">
          <img
            src={HERO_MARKET_BG}
            alt="Nigerian market yam, garri, pepper, okro and palm oil"
            referrerPolicy="no-referrer"
            className="absolute inset-0 h-full w-full object-cover object-center opacity-50"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-[#0A0A0A]/88 via-[#0A0A0A]/65 to-[#0A0A0A]/50"
          />

          <div className="relative z-10 flex flex-col gap-2.5 p-3.5 sm:p-6 lg:p-8">
            <div className="flex flex-row items-center gap-3 sm:gap-6 lg:gap-8">
              {/* Official Black EGO OLE Logo on the LEFT — Centerpiece with one-time flash/slide entrance */}
              <div className="shrink-0 flex flex-col items-center justify-center gap-1.5">
                {logoIdx < OFFICIAL_LOGO_CHAIN.length ? (
                  <img
                    src={OFFICIAL_LOGO_CHAIN[logoIdx]}
                    alt="EGO OLE"
                    onClick={handleLogoTap}
                    onError={() => setLogoIdx((i) => i + 1)}
                    className="h-36 w-36 sm:h-52 sm:w-52 lg:h-60 lg:w-60 rounded-full object-contain bg-[#000000] cursor-pointer select-none animate-hero-logo"
                  />
                ) : (
                  <div
                    onClick={handleLogoTap}
                    className="h-36 w-36 sm:h-52 sm:w-52 lg:h-60 lg:w-60 rounded-full bg-[#0A0A0A] border-2 border-[#D4AF37] flex items-center justify-center text-[#D4AF37] font-display font-extrabold text-2xl cursor-pointer animate-hero-logo"
                  >
                    EGO OLE
                  </div>
                )}
                <div className="overflow-hidden px-1">
                  <p className="font-lora text-center font-bold italic text-[#D4AF37] text-[11px] sm:text-sm lg:text-[15px] leading-tight whitespace-nowrap animate-slogan-loop">
                    Know Before You Buy!
                  </p>
                </div>
              </div>

              {/* Right Side Headline */}
              <div className="flex-1 min-w-0 pl-2 sm:pl-6 lg:pl-10">
                <h1 className="font-display text-[13px] sm:text-lg lg:text-xl font-bold leading-snug text-[#FFFFFF] text-balance">
                  Live Market Prices Across All Markets In South East
                </h1>
              </div>
            </div>

            {/* Trust Badges positioned on the LEFT directly under Know Before You Buy! */}
            <div className="flex flex-wrap items-center justify-start gap-1.5 sm:gap-2">
              <Link
                to="/refund-policy"
                className="inline-flex items-center gap-1 rounded-full border border-[#4ADE80]/70 bg-[#052E16]/85 px-2.5 py-0.5 sm:py-1 text-[10px] sm:text-xs font-semibold text-[#4ADE80] cursor-pointer hover:bg-[#16A34A]/25 hover:border-[#4ADE80] active:scale-[0.98] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4ADE80]"
              >
                <ShieldCheck className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>SafePay Escrow</span>
              </Link>
              <Link
                to="/stalls"
                className="inline-flex items-center gap-1 rounded-full border border-[#4ADE80]/60 bg-[#0A0A0A]/85 px-2.5 py-0.5 sm:py-1 text-[10px] sm:text-xs font-semibold text-[#4ADE80] cursor-pointer hover:bg-[#4ADE80]/15 hover:border-[#4ADE80] active:scale-[0.98] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4ADE80]"
              >
                <BadgeCheck className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>Verified Traders</span>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 5. Market Day: Slim Compact Strip + Green View Calendar */}
      <section aria-label="Today's Igbo Market Day" className="mx-auto max-w-7xl px-3 sm:px-6 mb-1.5! sm:mb-2!">
        <div className="flex items-center justify-between gap-2 rounded-lg border border-[#D4AF37]/40 bg-[#121212] px-2.5 py-1 sm:px-3.5 sm:py-1.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <Calendar className="h-3.5 w-3.5 text-[#D4AF37] shrink-0" aria-hidden="true" />
            <p className="text-[11px] sm:text-xs font-bold text-[#FFFFFF] truncate">
              Today:{' '}
              <span className="text-[#D4AF37]">{lagosToday.marketDay.toUpperCase()}</span>
              <span className="text-[#A3A3A3] font-normal"> - {marketDayShortDate}</span>
            </p>
          </div>

          <Link
            to="/markets"
            className="inline-flex items-center gap-1 text-[10.5px] sm:text-xs font-bold text-[#4ADE80] hover:text-[#86EFAC] hover:underline whitespace-nowrap shrink-0 transition-colors"
          >
            <span>View Calendar</span>
            <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </Link>
        </div>
      </section>

      {/* 6. Sponsored / New Product / Price Drop Banner (single active slide, full image + lower-third bar for products) */}
      <section aria-label="Sponsored adverts, new products and price drops" className="mx-auto max-w-7xl px-3 sm:px-6 space-y-1.5 mb-1.5! sm:mb-2!">
        {bannerSlides.length > 0 ? (() => {
          const safeSlideIndex = activeSlide < bannerSlides.length ? activeSlide : 0;
          const currentSlide = bannerSlides[safeSlideIndex];

          const preventIfDragged = (e: React.MouseEvent) => {
            if (bannerDraggedRef.current) e.preventDefault();
          };

          const hasSlideContact = Boolean(currentSlide.whatsappUrl || currentSlide.telUrl);

          return (
            <div className="space-y-1.5">
              <div
                data-testid="sponsored-16x9-banner"
                className="relative w-full h-[228px] sm:h-[268px] lg:h-[312px] overflow-hidden rounded-xl sm:rounded-2xl bg-[#1B1B1B]"
                onMouseEnter={() => setIsBannerPaused(true)}
                onMouseLeave={() => setIsBannerPaused(false)}
                onTouchStart={handleBannerTouchStart}
                onTouchEnd={handleBannerTouchEnd}
              >
                {currentSlide.kind === 'advert' ? (
                  <div
                    key={currentSlide.id}
                    className="flex h-full w-full flex-col overflow-hidden bg-[#1B1B1B] animate-banner-single motion-reduce:animate-none"
                  >
                    {/* Pure Sponsored flyer image: ZERO badges, icons, arrows, or text overlay */}
                    <div className="flex-1 min-h-0 w-full overflow-hidden bg-[#1B1B1B]">
                      {currentSlide.externalHref ? (
                        <a
                          href={currentSlide.externalHref}
                          target="_blank"
                          rel="noreferrer"
                          onClick={preventIfDragged}
                          className="block h-full w-full"
                          aria-label={currentSlide.imageAlt}
                        >
                          <MarketImage
                            src={currentSlide.imageUrl}
                            alt={currentSlide.imageAlt}
                            fallbackLabel={currentSlide.imageAlt || 'Sponsored Advert'}
                            fitMode="contain-branded"
                            className="h-full w-full"
                          />
                        </a>
                      ) : (
                        <Link
                          to={currentSlide.to}
                          onClick={preventIfDragged}
                          className="block h-full w-full"
                          aria-label={currentSlide.imageAlt}
                        >
                          <MarketImage
                            src={currentSlide.imageUrl}
                            alt={currentSlide.imageAlt}
                            fallbackLabel={currentSlide.imageAlt || 'Sponsored Advert'}
                            fitMode="contain-branded"
                            className="h-full w-full"
                          />
                        </Link>
                      )}
                    </div>

                    {/* Slim strip directly BELOW sponsored flyer, outside the image */}
                    <div
                      data-testid="banner-advert-strip"
                      className="shrink-0 flex items-center justify-between gap-2 h-[34px] sm:h-[38px] px-3 sm:px-4 bg-[#1B1B1B]"
                    >
                      <span
                        data-testid="banner-sponsored-pill"
                        className="text-[10.5px] sm:text-xs font-semibold text-[#D4AF37] whitespace-nowrap"
                      >
                        Sponsored
                      </span>

                      {hasSlideContact && (
                        <div
                          data-testid="banner-advert-contact"
                          className="inline-flex items-center gap-1.5"
                        >
                          {currentSlide.whatsappUrl && (
                            <a
                              href={currentSlide.whatsappUrl}
                              target="_blank"
                              rel="noreferrer"
                              aria-label={`Chat ${currentSlide.imageAlt} on WhatsApp`}
                              onClick={(e) => e.stopPropagation()}
                              className="inline-flex h-6 w-6 sm:h-6.5 sm:w-6.5 items-center justify-center rounded-full bg-[#25D366] text-[#0A0A0A] transition-transform hover:scale-105 active:scale-95"
                            >
                              <MessageCircle className="h-3 w-3 sm:h-3.5 sm:w-3.5" strokeWidth={2.3} aria-hidden="true" />
                            </a>
                          )}
                          {currentSlide.telUrl && (
                            <a
                              href={currentSlide.telUrl}
                              aria-label={`Call ${currentSlide.imageAlt}`}
                              onClick={(e) => e.stopPropagation()}
                              className="inline-flex h-6 w-6 sm:h-6.5 sm:w-6.5 items-center justify-center rounded-full bg-[#D4AF37] text-[#0A0A0A] transition-transform hover:scale-105 active:scale-95"
                            >
                              <Phone className="h-3 w-3 sm:h-3.5 sm:w-3.5" strokeWidth={2.2} aria-hidden="true" />
                            </a>
                          )}
                          <span className="text-[9.5px] sm:text-[10.5px] font-semibold text-[#E5E5E5] whitespace-nowrap">
                            Chat / Call
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div
                    key={currentSlide.id}
                    className="flex h-full w-full overflow-hidden bg-[#1B1B1B] animate-banner-single motion-reduce:animate-none"
                  >
                    {/* Left ~38%: EXACT same solid #1B1B1B as image container — zero seam or border */}
                    <div className="w-[38%] min-w-[128px] max-w-[260px] lg:max-w-[340px] shrink-0 flex flex-col justify-between gap-1.5 bg-[#1B1B1B] p-2.5 sm:p-4 lg:p-5">
                      <Link
                        to={currentSlide.to}
                        onClick={preventIfDragged}
                        className="flex-1 min-h-0 flex flex-col justify-between gap-1.5 group"
                      >
                        <div className="space-y-1 sm:space-y-1.5 min-w-0">
                          <span
                            data-testid="banner-product-pill"
                            className="inline-flex items-center rounded-full border border-[#D4AF37]/80 bg-[#0A0A0A]/70 px-1.5 sm:px-2 py-0.5 text-[8.5px] sm:text-[10px] font-bold text-[#D4AF37] leading-none whitespace-nowrap"
                          >
                            {currentSlide.kind === 'drop'
                              ? 'Price Drop'
                              : currentSlide.id === 'admin-trending-hero'
                                ? 'Highlight'
                                : 'New Product'}
                          </span>

                          <h3 className="font-display text-[12px] sm:text-[15.5px] lg:text-[18px] font-bold text-[#FFFFFF] leading-[1.18] line-clamp-2 group-hover:text-[#F5E6B3] transition-colors">
                            {currentSlide.title}
                          </h3>

                          <div className="flex flex-wrap items-baseline gap-x-1 gap-y-0.5 min-w-0">
                            <span className="font-mono tabular-nums text-[12px] sm:text-[15px] lg:text-[18px] font-extrabold text-[#FACC15] leading-tight truncate max-w-full">
                              {currentSlide.priceText}
                            </span>
                            {currentSlide.kind === 'drop' && currentSlide.dropPct ? (
                              <span className="text-[9.5px] sm:text-[11px] font-extrabold text-[#4ADE80] shrink-0 whitespace-nowrap">
                                -{currentSlide.dropPct}%
                              </span>
                            ) : null}
                          </div>

                          <p className="text-[9.5px] sm:text-[11px] lg:text-xs text-[#E6DEC8]/90 flex items-start gap-1 leading-tight min-w-0">
                            {currentSlide.isVerifiedVendor && (
                              <BadgeCheck
                                className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-[#4ADE80] shrink-0 mt-[1px]"
                                aria-label="Verified Seller"
                              />
                            )}
                            <span className="line-clamp-2 min-w-0">
                              {currentSlide.vendorName}
                              {currentSlide.marketName ? (
                                <>
                                  <span className="text-[#D4AF37]"> · </span>
                                  {currentSlide.marketName}
                                </>
                              ) : null}
                            </span>
                          </p>
                        </div>

                        <span className="inline-flex self-start items-center gap-1 rounded-md sm:rounded-lg bg-[#D4AF37] group-hover:bg-[#E5C251] px-2 sm:px-3.5 h-6.5 sm:h-8 text-[10px] sm:text-xs font-extrabold text-[#0A0A0A] transition-colors whitespace-nowrap">
                          View Deal
                          <ArrowRight className="h-3 w-3 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
                        </span>
                      </Link>

                      {hasSlideContact && (
                        <div
                          data-testid="banner-product-contact"
                          className="shrink-0 flex items-center gap-1 sm:gap-1.5 pt-0.5"
                        >
                          {currentSlide.whatsappUrl && (
                            <a
                              href={currentSlide.whatsappUrl}
                              target="_blank"
                              rel="noreferrer"
                              aria-label={`Chat seller about ${currentSlide.title} on WhatsApp`}
                              onClick={(e) => e.stopPropagation()}
                              className="inline-flex h-6 w-6 sm:h-7.5 sm:w-7.5 shrink-0 items-center justify-center rounded-full bg-[#25D366] text-[#0A0A0A] transition-transform hover:scale-105 active:scale-95"
                            >
                              <MessageCircle className="h-3 w-3 sm:h-3.5 sm:w-3.5" strokeWidth={2.3} aria-hidden="true" />
                            </a>
                          )}
                          {currentSlide.telUrl && (
                            <a
                              href={currentSlide.telUrl}
                              aria-label={`Call seller about ${currentSlide.title}`}
                              onClick={(e) => e.stopPropagation()}
                              className="inline-flex h-6 w-6 sm:h-7.5 sm:w-7.5 shrink-0 items-center justify-center rounded-full bg-[#D4AF37] text-[#0A0A0A] transition-transform hover:scale-105 active:scale-95"
                            >
                              <Phone className="h-3 w-3 sm:h-3.5 sm:w-3.5" strokeWidth={2.2} aria-hidden="true" />
                            </a>
                          )}
                          <span className="text-[8.5px] sm:text-[10px] font-semibold text-[#F5E6B3]/95 leading-none whitespace-nowrap">
                            Chat / Call
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Right ~62%: seamless solid #1B1B1B with complete uncropped product image ONLY */}
                    <div className="flex-1 min-w-0 h-full overflow-hidden bg-[#1B1B1B]">
                      <Link
                        to={currentSlide.to}
                        onClick={preventIfDragged}
                        className="block h-full w-full"
                        aria-label={currentSlide.title}
                      >
                        <MarketImage
                          src={currentSlide.imageUrl}
                          fallbackSrc={currentSlide.fallbackImg}
                          alt={currentSlide.title}
                          fallbackLabel={currentSlide.title}
                          fitMode="contain-branded"
                          className="h-full w-full"
                        />
                      </Link>
                    </div>
                  </div>
                )}
              </div>

              {bannerSlides.length > 1 && (
                <div className="flex items-center justify-center gap-2">
                  <button
                    type="button"
                    aria-label="Previous banner"
                    onClick={() =>
                      setActiveSlide((p) => (p - 1 + bannerSlides.length) % bannerSlides.length)
                    }
                    className="hidden sm:inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#1B1B1B] text-[#D4AF37] hover:bg-[#D4AF37] hover:text-[#0A0A0A] transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>

                  <div
                    className="flex items-center justify-center gap-1.5"
                    role="tablist"
                    aria-label="Banner slides"
                  >
                    {bannerSlides.map((slide, idx) => (
                      <button
                        key={slide.id}
                        type="button"
                        role="tab"
                        aria-selected={idx === safeSlideIndex}
                        aria-label={`Slide ${idx + 1}`}
                        onClick={() => setActiveSlide(idx)}
                        className={`rounded-full transition-all cursor-pointer ${
                          idx === safeSlideIndex
                            ? 'h-1.5 w-5 bg-[#D4AF37]'
                            : 'h-1.5 w-1.5 bg-[#404040] hover:bg-[#D4AF37]/60'
                        }`}
                      />
                    ))}
                  </div>

                  <button
                    type="button"
                    aria-label="Next banner"
                    onClick={() => setActiveSlide((p) => (p + 1) % bannerSlides.length)}
                    className="hidden sm:inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#1B1B1B] text-[#D4AF37] hover:bg-[#D4AF37] hover:text-[#0A0A0A] transition-colors cursor-pointer"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          );
        })() : (
          <Link
            to="/advertise"
            className="flex w-full h-[228px] sm:h-[268px] lg:h-[312px] flex-col items-center justify-center gap-1.5 rounded-xl sm:rounded-2xl border border-dashed border-[#D4AF37]/50 bg-[#140E08] p-4 sm:p-6 text-center hover:border-[#D4AF37] transition-colors"
          >
            <p className="font-display text-sm sm:text-lg font-bold text-[#D4AF37]">
              Advertise Your Business on EGO OLE
            </p>
            <p className="text-[11px] sm:text-sm text-[#A3A3A3] max-w-md">
              Reach shoppers across South East markets every day. Tap to book this banner space.
            </p>
          </Link>
        )}

        <Link
          to="/advertise"
          className="flex w-full min-h-[46px] sm:min-h-[50px] items-center justify-between gap-2 sm:gap-3 rounded-xl sm:rounded-2xl border border-[#F59E0B]/40 bg-gradient-to-r from-[#8F2D0B] via-[#C2410C] to-[#D96B16] px-2.5 sm:px-4 py-1.5 shadow-md shadow-black/40 hover:brightness-105 active:scale-[0.99] transition-[filter,transform]"
        >
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            <span className="flex h-7.5 w-7.5 sm:h-8.5 sm:w-8.5 shrink-0 items-center justify-center rounded-full bg-black/25 border border-white/15 text-[#FFFFFF]">
              <Megaphone className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
            </span>
            <span className="text-[11px] sm:text-[13px] font-bold text-[#FFFFFF] leading-tight line-clamp-2 sm:truncate">
              Book a space to advertise here on EGO OLE
            </span>
          </div>

          <span className="inline-flex h-7 sm:h-7.5 shrink-0 items-center gap-1 rounded-full bg-[#FFFFFF] px-2.5 sm:px-3.5 text-[10.5px] sm:text-xs font-extrabold text-[#9A3412] shadow-sm whitespace-nowrap">
            <span>Advertise</span>
            <ArrowRight className="h-3 w-3 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
          </span>
        </Link>
      </section>

      {/* 7. Markets Selling Today — Horizontal Circular Market Strip */}
      <section aria-label="Markets Selling Today" className="mx-auto max-w-7xl px-3 sm:px-6 space-y-2 mb-2! sm:mb-3!">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-[15px] sm:text-base lg:text-lg font-bold tracking-tight text-[#FFFFFF]">
            Markets Selling Today
          </h2>
          <Link
            to={`/markets?day=${todayMarketDay}`}
            className="text-[11.5px] sm:text-xs font-semibold text-[#D4AF37] hover:underline whitespace-nowrap shrink-0"
          >
            See All
          </Link>
        </div>

        {marketCircles.length > 0 ? (
          <div className="flex items-start gap-3 sm:gap-4 overflow-x-auto pb-1.5 pt-1 snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {marketCircles.map(({ market, schedule }) => {
              const isOpenToday = schedule.isOpenToday;
              const statusLabel = isOpenToday
                ? 'Today'
                : schedule.daysUntil === 1
                  ? `${schedule.nextDay} · Tmw`
                  : `${schedule.nextDay} · In ${schedule.daysUntil}d`;

              return (
                <Link
                  key={market.id}
                  to={`/market/${market.id}`}
                  data-testid={isOpenToday ? 'market-circle-open' : 'market-circle-closed'}
                  className="group flex w-[76px] sm:w-[88px] shrink-0 snap-start flex-col items-center gap-1.5 focus-visible:outline-none"
                >
                  <div className="relative">
                    <div
                      className={`h-[64px] w-[64px] sm:h-[74px] sm:w-[74px] rounded-full overflow-hidden ring-2 ring-offset-2 ring-offset-[#0A0A0A] transition-transform duration-150 group-hover:scale-105 ${
                        isOpenToday
                          ? 'ring-[#F5C542] shadow-[0_0_12px_rgba(245,197,66,0.35)] bg-[#140F0A]'
                          : 'ring-[#4B5563]/80 bg-[#1A1A1A]'
                      }`}
                    >
                      <MarketCoverVisual
                        market={market}
                        className={`h-full w-full object-cover object-center ${
                          isOpenToday ? '' : 'grayscale opacity-45 brightness-75'
                        }`}
                      />
                    </div>
                    {isOpenToday && (
                      <span
                        aria-label="Selling today"
                        className="absolute bottom-0 right-0 flex h-3.5 w-3.5 sm:h-4 sm:w-4 items-center justify-center rounded-full bg-[#22C55E] border-2 border-[#0A0A0A] shadow-sm"
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-[#DCFCE7]" />
                      </span>
                    )}
                  </div>

                  <div className="w-full text-center space-y-0.5">
                    <p
                      className={`text-[10.5px] sm:text-[11.5px] leading-tight line-clamp-2 ${
                        isOpenToday
                          ? 'font-bold text-[#FFFFFF]'
                          : 'font-semibold text-[#9CA3AF]'
                      }`}
                    >
                      {market.name}
                    </p>
                    <p
                      className={`text-[9.5px] sm:text-[10px] leading-none whitespace-nowrap ${
                        isOpenToday
                          ? 'font-extrabold text-[#4ADE80]'
                          : 'font-medium text-[#6B7280]'
                      }`}
                    >
                      {statusLabel}
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        ) : (
          <div className="rounded-xl border border-[#262626] bg-[#121212] p-3 text-center space-y-1">
            <p className="text-xs sm:text-sm font-semibold text-[#FFFFFF]">
              No markets loaded yet.
            </p>
            <Link
              to="/markets"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#D4AF37] hover:underline"
            >
              <span>View full market calendar</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        )}

        {marketsSellingTodayInfo.honestNote && (
          <p className="text-[11px] sm:text-xs text-[#D4D4D4] px-0.5 leading-snug">
            {marketsSellingTodayInfo.honestNote}
          </p>
        )}
      </section>

      {/* 8. Live Prices (Green LIVE pill, View All, 2/3/4-5 cols, solid Ego Ole dark colour fill) */}
      <section aria-label={`Live Prices in ${activeLocation}`} className="mx-auto max-w-7xl px-3 sm:px-6 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            <h2 className="font-display text-base sm:text-lg font-bold tracking-tight text-[#FFFFFF] whitespace-nowrap">
              Live Prices
            </h2>
            <span className="inline-flex items-center gap-1 rounded-full bg-[#14532D]/90 border border-[#4ADE80]/60 px-2 py-0.5 text-[9.5px] sm:text-[10px] font-extrabold tracking-wide text-[#4ADE80] shrink-0">
              <span className="h-1.5 w-1.5 rounded-full bg-[#4ADE80] animate-pulse" aria-hidden="true" />
              LIVE
            </span>
            <div className="relative inline-flex items-center shrink-0">
              <select
                aria-label="Filter live prices by location"
                data-testid="live-prices-location-dropdown"
                value={activeLocation}
                onChange={(e) => handleLocationChange(e.target.value as SECityFilter)}
                className="appearance-none h-7 sm:h-7.5 rounded-lg border border-[#D4AF37]/60 bg-[#141414] pl-2 pr-5.5 text-[10.5px] sm:text-xs font-semibold text-[#D4AF37] focus:outline-none focus:border-[#D4AF37] cursor-pointer"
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
            to="/prices"
            className="text-[11.5px] sm:text-xs font-semibold text-[#D4AF37] hover:underline whitespace-nowrap shrink-0"
          >
            View All
          </Link>
        </div>

        {livePriceProducts.length === 0 ? (
          <div className="rounded-xl border border-[#262626] bg-[#121212] p-4 sm:p-5 text-center space-y-2">
            <p className="text-xs sm:text-sm text-[#D4D4D4]">
              No live prices posted in {activeLocation} yet.
            </p>
            <button
              type="button"
              onClick={() => handleLocationChange('All SE')}
              className="inline-flex items-center justify-center h-8 px-3.5 rounded-lg bg-[#D4AF37] text-[#0A0A0A] text-xs font-bold hover:bg-[#E5C251] transition-colors cursor-pointer"
            >
              Show All South East Prices
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            <div
              className={`grid w-full gap-2 sm:gap-3 ${
                displayedPrices.length === 1
                  ? 'grid-cols-1'
                  : displayedPrices.length === 2
                    ? 'grid-cols-2'
                    : displayedPrices.length === 3
                      ? 'grid-cols-2 sm:grid-cols-3'
                      : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5'
              }`}
            >
              {displayedPrices.map((prod) => {
                const updatedLabel = prod.updatedAtMs
                  ? formatLastUpdatedTime(prod.updatedAtMs)
                  : '';

                return (
                  <article
                    key={prod.id}
                    className="h-full rounded-xl border border-[#262626] hover:border-[#D4AF37]/60 bg-[#121212] overflow-hidden flex flex-col transition-colors"
                  >
                    <Link
                      to={prod.buyLink}
                      className="flex-1 flex flex-col min-w-0"
                    >
                      <div className="w-full aspect-[4/3] bg-[#1B1B1B] overflow-hidden shrink-0">
                        <MarketImage
                          src={prod.photo}
                          fallbackSrc={getDefaultCategoryImage(prod.category)}
                          alt={prod.name}
                          fallbackLabel={prod.name}
                          fitMode="contain-branded"
                          className="w-full h-full"
                        />
                      </div>

                      <div className="p-2 sm:p-2.5 flex-1 flex flex-col justify-between gap-1.5 min-w-0">
                        <div className="space-y-0.5 min-w-0">
                          <h3 className="text-[12px] sm:text-[13px] font-bold text-[#FFFFFF] leading-snug line-clamp-2 min-h-[2.5em]">
                            {prod.name}
                          </h3>
                          <p className="text-[10px] sm:text-[11px] text-[#A3A3A3] flex items-center gap-1 min-w-0 leading-tight">
                            <MapPin className="h-2.5 w-2.5 sm:h-3 sm:w-3 text-[#D4AF37] shrink-0" aria-hidden="true" />
                            <span className="truncate">{prod.marketName}</span>
                          </p>
                          <p className="font-mono tabular-nums text-[13px] sm:text-sm font-extrabold text-[#FACC15] leading-tight truncate pt-0.5">
                            {prod.priceHeadline}
                            {prod.unit && (
                              <span className="font-sans text-[10px] sm:text-[11px] font-normal text-[#A3A3A3]">
                                {' '}/ {prod.unit}
                              </span>
                            )}
                          </p>
                          {(prod.changePct !== 0 || updatedLabel) && (
                            <p className="flex items-center gap-1.5 text-[10px] leading-tight truncate">
                              {prod.changePct < 0 && (
                                <span className="font-extrabold text-[#4ADE80] shrink-0">
                                  {prod.changePct}%
                                </span>
                              )}
                              {prod.changePct > 0 && (
                                <span className="font-extrabold text-[#F87171] shrink-0">
                                  +{prod.changePct}%
                                </span>
                              )}
                              {updatedLabel && (
                                <span className="text-[#8C8C8C] truncate">
                                  {updatedLabel}
                                </span>
                              )}
                            </p>
                          )}
                        </div>

                        <div className="space-y-0.5 pt-1 border-t border-[#222222] min-w-0">
                          <p className="text-[10.5px] sm:text-xs text-[#D4D4D4] flex items-center gap-1 min-w-0 leading-tight">
                            {prod.isVerifiedVendor && (
                              <BadgeCheck
                                className="h-3 w-3 text-[#4ADE80] shrink-0"
                                aria-label="Verified Vendor"
                              />
                            )}
                            <span className="truncate">{prod.vendorName}</span>
                          </p>
                          <p className="inline-flex items-center gap-1 text-[10px] sm:text-[11px] font-semibold text-[#4ADE80] leading-tight">
                            <ShieldCheck className="h-3 w-3 shrink-0" aria-hidden="true" />
                            <span>SafePay</span>
                          </p>
                        </div>
                      </div>
                    </Link>

                    <div className="mt-auto px-2 pb-2 sm:px-2.5 sm:pb-2.5">
                      <Link
                        to={prod.buyLink}
                        className="inline-flex items-center justify-center h-8 w-full rounded-lg bg-[#D4AF37] hover:bg-[#E5C251] text-[#0A0A0A] text-[11px] sm:text-xs font-bold transition-colors"
                      >
                        Buy Now
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>

            {livePriceProducts.length > 10 && (
              <div className="flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setShowAllPrices((v) => !v)}
                  className="inline-flex items-center justify-center h-8.5 px-4 rounded-lg border border-[#D4AF37]/60 text-[#D4AF37] hover:bg-[#D4AF37]/10 text-xs font-bold cursor-pointer transition-colors"
                >
                  {showAllPrices
                    ? 'Show Fewer'
                    : `Show More (${livePriceProducts.length - 10} more)`}
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {/* 9. Stalls (Rotating Carousel + Location Dropdown + Dots/Swipe) */}
      <StallsCarousel
        stalls={visibleStalls}
        stallItems={stallItems}
        vendors={vendors}
        activeLocation={activeLocation}
        onLocationChange={handleLocationChange}
      />

      {/* 10. South East Highlight Stores (Rotating Stores Carousel) */}
      <SEHighlightsCarousel
        stalls={visibleStalls}
        stallItems={stallItems}
        vendors={vendors}
      />

      {/* 11. Become a Vendor */}
      <section aria-label="Become a Vendor" className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="relative overflow-hidden rounded-2xl border border-[#D4AF37]/50 bg-[#121212]">
          <img
            src={BECOME_VENDOR_IMG}
            alt="Nigerian market woman standing at her stall with fresh foodstuff"
            referrerPolicy="no-referrer"
            className="absolute inset-0 h-full w-full object-cover object-[70%_25%] sm:object-right"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-[#0A0A0A]/95 via-[#0A0A0A]/80 to-[#0A0A0A]/25"
          />

          {/* Small EGO OLE logo in corner for branding */}
          <img
            src={OFFICIAL_LOGO_CHAIN[Math.min(logoIdx, OFFICIAL_LOGO_CHAIN.length - 1)]}
            alt="EGO OLE"
            className="absolute top-3 right-3 sm:top-4 sm:right-4 z-10 h-10 w-10 sm:h-12 sm:w-12 rounded-full object-contain bg-[#000000] border border-[#D4AF37]/70 shadow-md"
          />

          <div className="relative z-10 p-5 sm:p-9 max-w-xl space-y-3">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#FFFFFF] leading-tight pr-12 sm:pr-0">
              Become a Vendor on EGO OLE
            </h2>
            <p className="text-sm sm:text-base text-[#E5E5E5] leading-relaxed">
              Reach thousands of buyers across South East markets. Open your stall today.
            </p>
            <div className="pt-1 flex flex-col items-start gap-2.5">
              <button
                type="button"
                aria-expanded={showOnboardingForm}
                aria-controls="become-a-vendor-wrapper"
                onClick={handleOpenStallClick}
                className={`inline-flex items-center justify-center gap-2 h-11 px-6 rounded-lg text-sm font-bold transition-colors cursor-pointer ${
                  showOnboardingForm
                    ? 'bg-[#1A1A1A] hover:bg-[#262626] text-[#F5D77A] border-2 border-[#D4AF37]'
                    : 'bg-[#D4AF37] hover:bg-[#E5C251] text-[#0A0A0A]'
                }`}
              >
                {showOnboardingForm ? (
                  <>
                    <X className="h-4 w-4" aria-hidden="true" />
                    <span>Close Form</span>
                  </>
                ) : (
                  <>
                    <Store className="h-4 w-4" aria-hidden="true" />
                    <span>Apply Here</span>
                  </>
                )}
              </button>

              <a
                href={VENDOR_WHATSAPP_ONBOARDING_URL}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E5E5E5] hover:text-[#4ADE80] underline underline-offset-2 transition-colors"
              >
                <MessageCircle className="h-4 w-4 text-[#25D366] shrink-0" aria-hidden="true" />
                <span>Need help to apply? Chat with us on WhatsApp</span>
              </a>
            </div>
          </div>
        </div>

        <div
          id="become-a-vendor-wrapper"
          className={`grid transition-[grid-template-rows,opacity,margin] duration-300 ease-out ${
            showOnboardingForm
              ? 'grid-rows-[1fr] opacity-100 visible mt-3'
              : 'grid-rows-[0fr] opacity-0 invisible pointer-events-none mt-0'
          }`}
          aria-hidden={!showOnboardingForm}
        >
          <div className="min-h-0 overflow-hidden">
            <VendorOnboardingCard
              isOpen={showOnboardingForm}
              onOpenChange={setShowOnboardingForm}
              hideIntroHeader
            />
          </div>
        </div>
      </section>
    </div>
  );
};