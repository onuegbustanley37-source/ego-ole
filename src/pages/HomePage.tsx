import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDownRight,
  ArrowRight,
  BadgeCheck,
  Bell,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  MapPin,
  MessageCircle,
  Store,
} from 'lucide-react';
import { useMarket } from '../context/MarketContext';
import { resolveMarketCity, SE_CITY_FILTERS } from '../data/igboMarkets';
import {
  getCountdownToNextMarketDay,
  getMarketScheduleSummary,
  isMarketOpenOnDay,
  MARKET_DAYS,
} from '../lib/igboCalendar';
import {
  formatAdvertHref,
  formatNaira,
  getEffectiveStallLocationType,
  getLocalYmdDate,
  getStallLocationBadgeText,
  isAdvertCurrentlyActive,
} from '../lib/utils';
import { computeVendorPlanStatus } from '../lib/vendorPlans';
import { SE_STATES } from '../data/igboMarkets';
import { VENDOR_WHATSAPP_ONBOARDING_URL, type SEState, type StallLocationType } from '../types/market';
import { rankCheapestItems } from '../lib/cheapestEngine';
import { formatProductPriceDisplay, getEffectivePriceBounds } from '../lib/pricingUtils';
import {
  DEFAULT_MARKET_DAY_PICTURES,
  DEFAULT_TRENDING_MARKET_IMAGE,
  getDefaultCategoryImage,
  getTrendingItemImage,
  isVendorUploadedPhoto,
  pickOfferProductImage,
} from '../lib/trendingMedia';
import { BrandLogo } from '../components/BrandLogo';
import { MarketCoverVisual, MarketImage, StallProfileAvatar } from '../components/MarketImage';
import { VendorOnboardingCard } from '../components/VendorOnboardingCard';
import { VendorPricingSection } from '../components/VendorPricingSection';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';

const SLIDE_TRACK_TRANSFORMS = [
  'translate-x-0',
  '-translate-x-full',
  '-translate-x-[200%]',
  '-translate-x-[300%]',
  '-translate-x-[400%]',
  '-translate-x-[500%]',
] as const;

export const HomePage: React.FC = () => {
  const {
    todayMarketDay,
    selectedCity,
    setSelectedCity,
    selectedState,
    setSelectedState,
    selectedLga,
    markets,
    stalls,
    stallItems,
    vendors,
    prices,
    adverts,
    trendingHero,
    marketDayPictures,
    subscribedMarketDays,
    toggleMarketDaySubscription,
    userNotificationPrefs,
    toggleMarketNotifyMe,
    setAlertsDrawerOpen,
    vendorPlanDefinitions,
  } = useMarket();

  const [selectedMarketId, setSelectedMarketId] = useState<string>('All');
  const [stallLocationFilter, setStallLocationFilter] = useState<'all' | StallLocationType>('all');
  const [now, setNow] = useState(() => new Date());
  const [activeSlide, setActiveSlide] = useState(0);
  const [activeAdIndex, setActiveAdIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [isAdPaused, setIsAdPaused] = useState(false);
  const [lastUpdatedMs, setLastUpdatedMs] = useState(() => Date.now() - 2 * 60 * 1000);
  const mountTimeRef = useRef<number>(Date.now());
  const touchStartXRef = useRef<number | null>(null);
  const didSwipeRef = useRef(false);
  const adTouchStartXRef = useRef<number | null>(null);
  const didAdSwipeRef = useRef(false);

  const todayYmd = getLocalYmdDate(now);
  const activeHeroAdverts = useMemo(
    () =>
      adverts.filter(
        (ad) =>
          ad.position === 'hero_background' && isAdvertCurrentlyActive(ad, todayYmd)
      ),
    [adverts, todayYmd]
  );
  const hasActiveAdverts = activeHeroAdverts.length > 0;
  const safeAdIndex = hasActiveAdverts ? activeAdIndex % activeHeroAdverts.length : 0;
  const currentAdvert = hasActiveAdverts
    ? activeHeroAdverts[safeAdIndex]
    : {
        id: 'default_advert_slot',
        advertiserName: 'Advertise Your Business on EGO OLE',
        imageUrl: DEFAULT_TRENDING_MARKET_IMAGE,
        linkOrWhatsapp: VENDOR_WHATSAPP_ONBOARDING_URL,
        position: 'hero_background' as const,
        startDate: todayYmd,
        endDate: todayYmd,
        status: 'active' as const,
        ownerId: 'system',
      };
  const currentAdvertHref = currentAdvert
    ? formatAdvertHref(currentAdvert.linkOrWhatsapp)
    : null;

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (Date.now() - mountTimeRef.current > 4000) {
      setLastUpdatedMs(Date.now());
    }
  }, [markets.length, stallItems.length, prices.length, stalls.length]);

  const trendingSlideCount = 5;

  useEffect(() => {
    if (isPaused) return;
    const timer = window.setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % trendingSlideCount);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [isPaused, activeSlide, trendingSlideCount]);

  useEffect(() => {
    if (activeHeroAdverts.length === 0) {
      setActiveAdIndex(0);
      return;
    }
    if (activeAdIndex >= activeHeroAdverts.length) {
      setActiveAdIndex(0);
    }
  }, [activeHeroAdverts.length, activeAdIndex]);

  useEffect(() => {
    if (isAdPaused || activeHeroAdverts.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveAdIndex((prev) => (prev + 1) % activeHeroAdverts.length);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [isAdPaused, activeHeroAdverts.length, safeAdIndex]);

  const availableMarketsForDropdown = useMemo(() => {
    const active = markets.filter((m) => m.status === 'active');
    if (selectedState !== 'All') {
      return active.filter((m) => m.state === selectedState);
    }
    if (selectedCity !== 'All SE') {
      return active.filter((m) => resolveMarketCity(m) === selectedCity);
    }
    return active;
  }, [markets, selectedState, selectedCity]);

  const cityMarkets = useMemo(() => {
    const active = markets.filter((m) => m.status === 'active');
    if (selectedMarketId !== 'All') {
      return active.filter((m) => m.id === selectedMarketId);
    }
    if (selectedCity !== 'All SE') {
      return active.filter((m) => resolveMarketCity(m) === selectedCity);
    }
    if (selectedLga !== 'All') {
      return active.filter(
        (m) => m.lga === selectedLga && (selectedState === 'All' || m.state === selectedState)
      );
    }
    if (selectedState !== 'All') {
      return active.filter((m) => m.state === selectedState);
    }
    return active;
  }, [markets, selectedMarketId, selectedCity, selectedState, selectedLga]);

  const openMarketsInfo = useMemo(() => {
    const activeToday = markets.filter(
      (m) => m.status === 'active' && isMarketOpenOnDay(m, todayMarketDay)
    );

    if (selectedMarketId !== 'All') {
      const target = markets.find((m) => m.id === selectedMarketId);
      const marketMatches = activeToday.filter((m) => m.id === selectedMarketId);
      return { list: marketMatches, scope: target?.name || 'Selected Market' };
    }

    if (selectedCity !== 'All SE') {
      const cityMatches = activeToday.filter((m) => resolveMarketCity(m) === selectedCity);
      return { list: cityMatches, scope: selectedCity };
    }

    if (selectedLga !== 'All') {
      const lgaMatches = activeToday.filter(
        (m) =>
          m.lga === selectedLga &&
          (selectedState === 'All' || m.state === selectedState)
      );
      if (lgaMatches.length > 0) {
        return { list: lgaMatches, scope: lgaMatches[0]?.lga || selectedLga };
      }
    }

    if (selectedState !== 'All') {
      const stateMatches = activeToday.filter((m) => m.state === selectedState);
      if (stateMatches.length > 0) {
        return { list: stateMatches, scope: `${selectedState} State` };
      }
    }

    return {
      list: activeToday,
      scope:
        selectedLga !== 'All'
          ? `${selectedLga} Across South East`
          : selectedState !== 'All'
            ? `${selectedState} Across South East`
            : 'Across South East',
    };
  }, [markets, todayMarketDay, selectedMarketId, selectedCity, selectedState, selectedLga]);

  const marketsOpenToday = openMarketsInfo.list;

  // Show 1 featured market on Home respecting active South East filter (Today OR DAILY)
  const featuredTodayMarket = useMemo(() => {
    if (selectedMarketId !== 'All' || selectedCity !== 'All SE' || selectedState !== 'All') {
      return marketsOpenToday[0] || cityMarkets[0] || null;
    }
    const ekeAwkaOpen = marketsOpenToday.find((m) => m.id === 'mkt_eke_awka');
    return ekeAwkaOpen || marketsOpenToday[0] || null;
  }, [selectedMarketId, selectedCity, selectedState, marketsOpenToday, cityMarkets]);

  const rankedAll = useMemo(
    () => rankCheapestItems(stallItems, stalls, markets, prices),
    [stallItems, stalls, markets, prices]
  );

  const rankedForRegion = useMemo(() => {
    const regional = rankCheapestItems(stallItems, stalls, markets, prices, {
      city: selectedCity,
      state: selectedState,
      lga: selectedLga,
      marketId: selectedMarketId,
    });
    if (selectedMarketId !== 'All' || selectedCity !== 'All SE' || selectedState !== 'All') {
      return regional;
    }
    return regional.length > 0 ? regional : rankedAll;
  }, [stallItems, stalls, markets, prices, selectedCity, selectedState, selectedLga, selectedMarketId, rankedAll]);

  const garriDeal = useMemo(
    () =>
      rankedForRegion.find((r) => r.itemId === 'item_garri_white') ||
      rankedForRegion.find((r) => r.itemId.includes('garri')) ||
      rankedForRegion[0] ||
      (selectedCity === 'All SE' && selectedState === 'All' && selectedMarketId === 'All'
        ? rankedAll[0]
        : undefined),
    [rankedForRegion, rankedAll, selectedCity, selectedState, selectedMarketId]
  );

  const { trendingDrop, secondaryTrendingDrop } = useMemo(() => {
    const activeStallIds = new Set(
      stalls
        .filter((s) => s.status === 'active' && s.approvalStatus !== 'rejected')
        .map((s) => s.id)
    );

    const activeDrops = stallItems
      .filter((si) => {
        if (
          si.status !== 'active' ||
          si.hiddenByAdmin ||
          si.inStock === false ||
          !getEffectivePriceBounds(si).hasValidPrice ||
          si.previousPrice <= si.price ||
          !activeStallIds.has(si.stallId)
        ) {
          return false;
        }
        if (selectedMarketId !== 'All' && si.marketId !== selectedMarketId) {
          return false;
        }
        if (selectedState !== 'All' && si.state !== selectedState) {
          return false;
        }
        if (selectedCity !== 'All SE') {
          const itemCity = resolveMarketCity({
            id: si.marketId,
            marketName: si.marketName,
            state: si.state,
          });
          if (itemCity !== selectedCity) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const dropA = (a.previousPrice - a.price) / a.previousPrice;
        const dropB = (b.previousPrice - b.price) / b.previousPrice;
        return dropB - dropA;
      });

    const preferredTomatoDrop =
      activeDrops.find(
        (d) =>
          (d.itemId === 'item_tomatoes' || d.itemName.toLowerCase().includes('tomato')) &&
          (selectedCity !== 'All SE' || d.state === 'Enugu')
      ) ||
      activeDrops.find(
        (d) => d.itemId === 'item_tomatoes' || d.itemName.toLowerCase().includes('tomato')
      ) ||
      activeDrops[0];

    const formatDropEntry = (entry: typeof activeDrops[number]) => {
      const shortName = entry.itemName.toLowerCase().includes('tomato')
        ? 'Tomatoes'
        : entry.itemName.split(' (')[0];
      const dropPct = Math.round(
        ((entry.previousPrice - entry.price) / entry.previousPrice) * 100
      );
      return {
        itemId: entry.itemId,
        shortName,
        itemName: entry.itemName,
        state: entry.state,
        marketName: entry.marketName,
        price: entry.price,
        previousPrice: entry.previousPrice,
        unit: entry.unit,
        dropPct,
        photo: entry.photo,
      };
    };

    const primary = preferredTomatoDrop
      ? formatDropEntry(preferredTomatoDrop)
      : (() => {
          const fallback = rankedForRegion.find((r) => r.trend === 'down') || rankedForRegion[0] || rankedAll[0];
          if (!fallback) return null;
          const fallbackVendorPhoto =
            fallback.offers.find((o) => isVendorUploadedPhoto(o.photo))?.photo ||
            fallback.offers[0]?.photo ||
            '';
          return {
            itemId: fallback.itemId,
            shortName: fallback.itemName.split(' (')[0],
            itemName: fallback.itemName,
            state: fallback.cheapestState,
            marketName: fallback.cheapestMarketName,
            price: fallback.cheapestPrice,
            previousPrice: fallback.previousPrice,
            unit: fallback.unit,
            dropPct: fallback.trendPercent,
            photo: fallbackVendorPhoto,
          };
        })();

    const secondaryRaw =
      activeDrops.find(
        (d) =>
          d.itemId !== primary?.itemId &&
          ['yam', 'pepper', 'ose', 'rice', 'stockfish', 'garri', 'cement', 'oil'].some((kw) =>
            d.itemName.toLowerCase().includes(kw)
          )
      ) || activeDrops.find((d) => d.itemId !== primary?.itemId);

    const secondary = secondaryRaw ? formatDropEntry(secondaryRaw) : null;

    return { trendingDrop: primary, secondaryTrendingDrop: secondary };
  }, [stallItems, stalls, rankedForRegion, rankedAll, selectedCity, selectedState, selectedMarketId]);

  // ONLY 6 products on Home
  const priceDropsToday = useMemo(() => rankedForRegion.slice(0, 6), [rankedForRegion]);

  const visibleStalls = useMemo(
    () =>
      stalls.filter((s) => {
        if (s.status !== 'active' || s.approvalStatus === 'rejected') return false;
        const ownerVendor = vendors.find((v) => v.id === (s.vendorId || s.ownerId));
        if (ownerVendor && computeVendorPlanStatus(ownerVendor, null, Date.now(), vendorPlanDefinitions).isExpired) return false;
        return true;
      }),
    [stalls, vendors, vendorPlanDefinitions]
  );

  const cityVisibleStalls = useMemo(() => {
    return visibleStalls.filter((s) => {
      if (selectedMarketId !== 'All' && s.marketId !== selectedMarketId) return false;
      if (selectedState !== 'All' && s.state !== selectedState) return false;
      if (selectedCity !== 'All SE') {
        const city = resolveMarketCity({
          id: s.marketId,
          marketName: s.marketName,
          lga: s.lga,
          state: s.state,
          areaName: s.areaName,
          landmark: s.landmark,
        });
        if (city !== selectedCity) return false;
      }
      return true;
    });
  }, [visibleStalls, selectedCity, selectedState, selectedMarketId]);

  const newVendorsThisWeek = useMemo(() => {
    const customVendorCount = cityVisibleStalls.filter((s) => !s.id.startsWith('stall_')).length;
    const baseWeeklyCount = Math.min(cityVisibleStalls.length, 5);
    return Math.max(baseWeeklyCount, customVendorCount + baseWeeklyCount);
  }, [cityVisibleStalls]);

  // ONLY 6 top vendors on Home (strictly scoped to selectedCity when active)
  const topVendors = useMemo(() => {
    const baseStalls = cityVisibleStalls;
    const byLocationType =
      stallLocationFilter === 'all'
        ? baseStalls
        : baseStalls.filter((s) => getEffectiveStallLocationType(s) === stallLocationFilter);

    const matching = byLocationType.filter((s) => {
      if (selectedCity === 'All SE') {
        if (selectedState !== 'All' && s.state !== selectedState) return false;
        if (selectedLga !== 'All' && s.lga !== selectedLga) return false;
      }
      return true;
    });

    const isPrem = (s: typeof baseStalls[number]) => {
      const v = vendors.find((vn) => vn.id === (s.vendorId || s.ownerId));
      return Boolean(v && computeVendorPlanStatus(v, null, Date.now(), vendorPlanDefinitions).isVerifiedPremium);
    };

    const pool =
      selectedCity !== 'All SE'
        ? matching
        : stallLocationFilter !== 'all'
          ? matching
          : matching.length > 0
            ? matching
            : baseStalls;

    return [...pool].sort((a, b) => Number(isPrem(b)) - Number(isPrem(a))).slice(0, 6);
  }, [cityVisibleStalls, vendors, stallLocationFilter, selectedCity, selectedState, selectedLga, vendorPlanDefinitions]);

  const updatedAgoLabel = useMemo(() => {
    const diffMins = Math.max(0, Math.floor((now.getTime() - lastUpdatedMs) / 60000));
    if (diffMins < 1) return 'Updated just now';
    if (diffMins === 1) return '1m ago';
    return `${diffMins}m ago`;
  }, [now, lastUpdatedMs]);

  const bannerSlides = useMemo(() => {
    const customTrendingTitle = trendingHero.title.trim();
    const customTrendingDesc = trendingHero.description.trim();
    const customTrendingImage = trendingHero.imageUrl.trim();

    const primaryTrendingTitle =
      customTrendingTitle ||
      (trendingDrop
        ? `${trendingDrop.shortName} price dropped in ${trendingDrop.state}`
        : 'Tomatoes price dropped in Enugu');

    const primaryTrendingDetail =
      customTrendingDesc ||
      (trendingDrop
        ? `Now ${formatNaira(trendingDrop.price)}/${trendingDrop.unit} at ${
            trendingDrop.marketName
          } (down ${trendingDrop.dropPct}%).`
        : 'Track fresh produce and foodstuff price drops across the Southeast.');

    const primaryTrendingImage =
      customTrendingImage ||
      getTrendingItemImage(
        customTrendingTitle || trendingDrop?.itemName || trendingDrop?.shortName || 'Tomatoes',
        trendingDrop?.photo
      );

    const secondaryTitle = secondaryTrendingDrop
      ? `${secondaryTrendingDrop.shortName} price dropped in ${secondaryTrendingDrop.state}`
      : 'White Yam price dropped in Ebonyi';

    const secondaryDetail = secondaryTrendingDrop
      ? `Now ${formatNaira(secondaryTrendingDrop.price)}/${secondaryTrendingDrop.unit} at ${
          secondaryTrendingDrop.marketName
        } (down ${secondaryTrendingDrop.dropPct}%).`
      : 'Compare fresh yam, pepper, rice, garri, and stockfish prices.';

    const secondaryImage = getTrendingItemImage(
      secondaryTrendingDrop?.itemName || secondaryTrendingDrop?.shortName || 'Yam',
      secondaryTrendingDrop?.photo
    );

    const garriPhoto =
      garriDeal?.offers?.find((o) => isVendorUploadedPhoto(o.photo))?.photo ||
      garriDeal?.offers?.[0]?.photo;
    const garriImage = getTrendingItemImage(garriDeal?.itemName || 'Garri', garriPhoto);
    const stallHeroImage =
      topVendors[0] && !topVendors[0].pictureHidden && topVendors[0].image
        ? topVendors[0].image
        : '/src/assets/images/stall_foodstuff_grains_1796057905689.jpg';

    return [
      {
        id: 'trending-drop',
        kicker: 'TRENDING PRICE DROP',
        headline: primaryTrendingTitle,
        detail: primaryTrendingDetail,
        cta: 'See live prices',
        to: '/prices',
        imageUrl: primaryTrendingImage,
        imageAlt: primaryTrendingTitle,
      },
      {
        id: 'market-day',
        kicker: `TODAY IS ${todayMarketDay.toUpperCase()}`,
        headline: `${marketsOpenToday.length} ${
          marketsOpenToday.length === 1 ? 'Market' : 'Markets'
        } Open ${selectedCity !== 'All SE' ? `in ${selectedCity}` : openMarketsInfo.scope}`,
        detail:
          marketsOpenToday.length > 0
            ? `Open today: ${marketsOpenToday
                .slice(0, 2)
                .map((m) => m.name)
                .join(' · ')}`
            : 'See active markets trading Across South East today.',
        cta: "See today's markets",
        to: `/markets?day=${todayMarketDay}`,
        imageUrl: DEFAULT_TRENDING_MARKET_IMAGE,
        imageAlt: `${todayMarketDay} market day stalls Across South East`,
      },
      {
        id: 'cheapest-today',
        kicker: 'CHEAPEST TODAY',
        headline: garriDeal
          ? `${garriDeal.itemName.split(' (')[0]} ${formatNaira(
              garriDeal.cheapestPrice
            )}/${garriDeal.unit}`
          : 'Live Garri, Yam & Tomato Prices',
        detail: garriDeal
          ? `Lowest at ${garriDeal.cheapestMarketName} (${garriDeal.cheapestState}).`
          : 'Compare verified trader prices Across South East.',
        cta: 'Compare prices',
        to: '/prices',
        imageUrl: garriImage,
        imageAlt: garriDeal?.itemName || 'Market foodstuff prices Across South East',
      },
      {
        id: 'trending-drop-more',
        kicker: 'PRICE WATCH',
        headline: secondaryTitle,
        detail: secondaryDetail,
        cta: 'See price trends',
        to: '/prices',
        imageUrl: secondaryImage,
        imageAlt: secondaryTitle,
      },
      {
        id: 'new-stalls',
        kicker: 'ONLINE STALLS',
        headline: `${newVendorsThisWeek} active vendors ${selectedCity !== 'All SE' ? `in ${selectedCity}` : 'joined'}`,
        detail: `${cityVisibleStalls.length} verified stalls open for WhatsApp orders.`,
        cta: 'Meet vendors',
        to: '/stalls',
        imageUrl: stallHeroImage,
        imageAlt: 'Verified online Nigerian market stalls on EGO OLE',
      },
    ];
  }, [
    todayMarketDay,
    marketsOpenToday,
    openMarketsInfo.scope,
    selectedCity,
    garriDeal,
    trendingDrop,
    secondaryTrendingDrop,
    trendingHero,
    newVendorsThisWeek,
    cityVisibleStalls.length,
    topVendors,
  ]);

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
    didSwipeRef.current = false;
    setIsPaused(true);
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const startX = touchStartXRef.current;
    const endX = e.changedTouches[0]?.clientX ?? null;
    touchStartXRef.current = null;
    setIsPaused(false);
    if (startX === null || endX === null) return;
    const delta = startX - endX;
    if (Math.abs(delta) > 40) {
      didSwipeRef.current = true;
      setActiveSlide((prev) =>
        delta > 0
          ? (prev + 1) % bannerSlides.length
          : (prev - 1 + bannerSlides.length) % bannerSlides.length
      );
    }
  };

  const handleAdTouchStart = (e: React.TouchEvent) => {
    adTouchStartXRef.current = e.touches[0]?.clientX ?? null;
    didAdSwipeRef.current = false;
    setIsAdPaused(true);
  };

  const handleAdTouchEnd = (e: React.TouchEvent) => {
    const startX = adTouchStartXRef.current;
    const endX = e.changedTouches[0]?.clientX ?? null;
    adTouchStartXRef.current = null;
    setIsAdPaused(false);
    if (startX === null || endX === null) return;
    const delta = startX - endX;
    if (Math.abs(delta) > 40 && activeHeroAdverts.length > 1) {
      didAdSwipeRef.current = true;
      setActiveAdIndex((prev) =>
        delta > 0
          ? (prev + 1) % activeHeroAdverts.length
          : (prev - 1 + activeHeroAdverts.length) % activeHeroAdverts.length
      );
    }
  };

  return (
    <div className="space-y-4 sm:space-y-6 pt-2 pb-4">
      {/* Part 1: TOP HEADER - Logo + "Know Before You Buy" + Description Top Left, Compact Advert Card Opposite at Top Right */}
      <section className="ego-hero-container mx-auto max-w-7xl px-3 sm:px-6">
        <div className="rounded-[24px] overflow-hidden p-3 sm:p-4 bg-[#111111] border border-[#D9A441] text-[#FFFFFF] shadow-lg">
          <div className="flex flex-row items-start justify-between gap-2.5 sm:gap-5">
            {/* Top Left: Bold Compact Logo + EGO OLE + "Know Before You Buy" + Description */}
            <div className="flex-1 min-w-0 flex flex-col items-start text-left">
              <div className="w-[68px] h-[68px] sm:w-[84px] sm:h-[84px] rounded-full overflow-hidden bg-[#FFFFFF] border-2 border-[#D9A441] flex items-center justify-center p-1 shadow-md shrink-0">
                <BrandLogo sizeClass="w-full h-full object-cover rounded-full" />
              </div>
              <h1 className="text-base sm:text-2xl font-extrabold leading-tight text-[#FFFFFF] mt-1.5">
                EGO OLE
              </h1>
              <p className="text-[11px] sm:text-sm font-extrabold text-[#D9A441] leading-tight">
                Know Before You Buy
              </p>
              <p className="text-[11px] sm:text-xs font-medium text-[#FFFFFF] leading-[1.45] mt-1.5 max-w-xl">
                Live market prices for Eke, Orie, Afor, Nkwo across Awka, Onitsha, Enugu, Owerri, Aba, Abakaliki, Umuahia &amp; all South East. Shop Fresh. Shop Safe. Shop Ego Ole.
              </p>
              <div className="mt-2">
                <Button asChild className="h-auto py-1.5 px-4 sm:py-2 sm:px-5 rounded-full bg-[#D9A441] text-[#0A0A0A] hover:bg-[#D9A441]/90 font-extrabold text-[11px] sm:text-xs">
                  <Link to="/markets">Browse Markets</Link>
                </Button>
              </div>
            </div>

            {/* Top Right: Compact Advertise Here Card aligned to Logo Area Height */}
            {currentAdvert && (
              <div className="w-[156px] sm:w-[290px] md:w-[320px] shrink-0 flex flex-col items-end">
                <div className="w-full rounded-xl sm:rounded-2xl bg-[#0A0A0A] border border-[#D9A441]/60 p-2 sm:p-2.5 flex items-center justify-between gap-2 sm:gap-2.5 shadow">
                  <div className="min-w-0 flex-1 text-left space-y-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="inline-block rounded bg-[#0A0A0A] border border-[#D9A441] px-1.5 py-0.5 text-[8px] sm:text-[9px] font-extrabold uppercase tracking-wider text-[#D9A441]">
                        Sponsored
                      </span>
                      {activeHeroAdverts.length > 1 && (
                        <div className="flex items-center gap-0.5 sm:gap-1">
                          <button
                            type="button"
                            aria-label="Previous header advert"
                            onClick={() =>
                              setActiveAdIndex(
                                (prev) =>
                                  (prev - 1 + activeHeroAdverts.length) %
                                  activeHeroAdverts.length
                              )
                            }
                            className="h-4 w-4 sm:h-5 sm:w-5 inline-flex items-center justify-center rounded border border-[#333333] bg-[#161616] text-[#FFFFFF] hover:border-[#D9A441] cursor-pointer"
                          >
                            <ChevronLeft className="h-2.5 w-2.5 sm:h-3 sm:w-3" />
                          </button>
                          <button
                            type="button"
                            aria-label="Next header advert"
                            onClick={() =>
                              setActiveAdIndex(
                                (prev) => (prev + 1) % activeHeroAdverts.length
                              )
                            }
                            className="h-4 w-4 sm:h-5 sm:w-5 inline-flex items-center justify-center rounded border border-[#333333] bg-[#161616] text-[#FFFFFF] hover:border-[#D9A441] cursor-pointer"
                          >
                            <ChevronRight className="h-2.5 w-2.5 sm:h-3 sm:w-3" />
                          </button>
                        </div>
                      )}
                    </div>

                    <p className="text-[11px] sm:text-xs font-bold text-[#FFFFFF] leading-tight line-clamp-1 m-0">
                      {currentAdvert.advertiserName}
                    </p>

                    {currentAdvertHref && (
                      <a
                        href={currentAdvertHref}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg bg-[#D9A441] px-2 py-0.5 sm:px-2.5 sm:py-1 text-[9px] sm:text-[11px] font-extrabold text-[#0A0A0A] hover:bg-[#D9A441]/90 transition-colors"
                      >
                        <span>{hasActiveAdverts ? "I'm Interested" : 'Advertise Here'}</span>
                        <ExternalLink className="h-2.5 w-2.5 sm:h-3 sm:w-3 shrink-0" />
                      </a>
                    )}
                  </div>

                  {currentAdvertHref ? (
                    <a
                      href={currentAdvertHref}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`Sponsored advert by ${currentAdvert.advertiserName}`}
                      className="w-11 h-11 sm:w-14 sm:h-14 rounded-lg sm:rounded-xl overflow-hidden bg-[#161616] border border-[#333333] shrink-0 block"
                    >
                      <img
                        src={currentAdvert.imageUrl}
                        alt={currentAdvert.advertiserName}
                        className="w-full h-full object-cover"
                      />
                    </a>
                  ) : (
                    <div className="w-11 h-11 sm:w-14 sm:h-14 rounded-lg sm:rounded-xl overflow-hidden bg-[#161616] border border-[#333333] shrink-0">
                      <img
                        src={currentAdvert.imageUrl}
                        alt={currentAdvert.advertiserName}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Part 2: TRENDING HEADER / BANNER CAROUSEL - Directly after top header */}
      <section className="mx-auto max-w-7xl px-3 sm:px-6 space-y-5">
        <div
          data-testid="hero-banner-card"
          className="ego-banner-card relative w-[calc(100%-32px)] max-w-4xl mx-auto mb-5 rounded-[24px] overflow-hidden border border-[#0A0A0A]/20 dark:border-[#333333] bg-[#111111] text-[#FFFFFF] shadow-lg"
          style={{ aspectRatio: '16 / 9' }}
          onMouseEnter={() => setIsPaused(true)}
          onMouseLeave={() => setIsPaused(false)}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
        >
          <div className="absolute inset-0 overflow-hidden">
            <div
              className={`flex h-full transition-transform duration-500 ease-out motion-reduce:transition-none ${
                SLIDE_TRACK_TRANSFORMS[activeSlide] ?? 'translate-x-0'
              }`}
            >
              {bannerSlides.map((slide) => (
                <Link
                  key={slide.id}
                  to={slide.to}
                  onClick={(e) => {
                    if (didSwipeRef.current) {
                      e.preventDefault();
                      didSwipeRef.current = false;
                    }
                  }}
                  className="relative w-full h-full shrink-0 flex items-end group"
                >
                  <img
                    src={slide.imageUrl}
                    alt={slide.imageAlt}
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-[linear-gradient(to_top,rgba(0,0,0,0.75)_0%,rgba(0,0,0,0.75)_38%,rgba(0,0,0,0)_80%)]"
                  />

                  <div className="relative z-20 w-full p-[16px_16px_48px_16px] sm:p-[20px_20px_56px_20px] flex flex-col gap-[4px] sm:gap-[6px]">
                    <p className="text-[11px] font-mono font-extrabold uppercase tracking-[1px] text-[#D9A441] m-0">
                      {slide.kicker}
                    </p>
                    <h2 className="text-base sm:text-xl font-bold text-[#FFFFFF] leading-[1.3] m-0 line-clamp-2">
                      {slide.headline}
                    </h2>
                    <p className="text-xs sm:text-[13px] text-[#FFFFFF] leading-[1.45] m-0 line-clamp-2">
                      {slide.detail}
                    </p>
                    <span className="inline-flex items-center gap-1 text-xs font-extrabold text-[#FFFFFF] mt-0.5 sm:mt-1">
                      {slide.cta}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </div>

          {/* Carousel Controls */}
          <div className="absolute bottom-[12px] right-[12px] z-30 flex items-center gap-[8px]">
            <button
              type="button"
              aria-label="Previous slide"
              onClick={() =>
                setActiveSlide(
                  (prev) => (prev - 1 + bannerSlides.length) % bannerSlides.length
                )
              }
              className="w-[32px] h-[32px] rounded-full bg-[rgba(0,0,0,0.5)] border border-[#FFFFFF]/30 text-[#FFFFFF] flex items-center justify-center hover:bg-[rgba(0,0,0,0.8)] cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="Next slide"
              onClick={() => setActiveSlide((prev) => (prev + 1) % bannerSlides.length)}
              className="w-[32px] h-[32px] rounded-full bg-[rgba(0,0,0,0.5)] border border-[#FFFFFF]/30 text-[#FFFFFF] flex items-center justify-center hover:bg-[rgba(0,0,0,0.8)] cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <div
            className="absolute top-[12px] right-[12px] z-30 flex items-center gap-1"
            role="tablist"
            aria-label="Trending slides"
          >
            {bannerSlides.map((slide, index) => (
              <button
                key={slide.id}
                type="button"
                role="tab"
                aria-selected={index === activeSlide}
                aria-label={`Slide ${index + 1}`}
                onClick={() => setActiveSlide(index)}
                className="p-1 cursor-pointer"
              >
                <span
                  className={`block h-1.5 rounded-full transition-all ${
                    index === activeSlide ? 'w-4 bg-[#D9A441]' : 'w-1.5 bg-[#FFFFFF]/45'
                  }`}
                />
              </button>
            ))}
          </div>
        </div>

        {/* Single Horizontal Quick Action Row (with 20px gap) */}
        <div className="flex items-center gap-2 overflow-x-auto pb-0.5 mt-[20px]">
          <Link
            to="/markets"
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#D9A441] text-[#0A0A0A] text-xs font-extrabold whitespace-nowrap shrink-0"
          >
            <Calendar className="h-3.5 w-3.5" />
            Markets
          </Link>
          <button
            type="button"
            onClick={() => setAlertsDrawerOpen(true)}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-[#333333]/25 dark:border-[#333333] bg-[#F5F5F5] dark:bg-[#161616] text-[#0A0A0A] dark:text-[#FFFFFF] text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Bell className="h-3.5 w-3.5 text-[#D9A441]" />
            Set Alerts
          </button>
          <Link
            to="/vendor/dashboard"
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-[#333333]/25 dark:border-[#333333] bg-[#F5F5F5] dark:bg-[#161616] text-[#0A0A0A] dark:text-[#FFFFFF] text-xs font-bold whitespace-nowrap shrink-0"
          >
            <Store className="h-3.5 w-3.5 text-[#D9A441]" />
            My Stall
          </Link>
          <a
            href="#become-a-vendor"
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-gradient-to-r from-[#EA580C] to-[#16A34A] text-[#FFFFFF] text-xs font-extrabold whitespace-nowrap shrink-0"
          >
            <Store className="h-3.5 w-3.5" />
            Open Stall
          </a>
        </div>
      </section>

      {/* Top South East City Market Filter */}
      <section
        aria-label="Filter markets and prices by South East city"
        className="mx-auto max-w-7xl px-3 sm:px-6 space-y-2.5"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <MapPin className="h-4 w-4 text-[#D9A441] shrink-0" />
            <h2 className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-[#0A0A0A] dark:text-[#FFFFFF]">
              {selectedCity === 'All SE' ? 'Live Prices Across South East' : `${selectedCity} Markets & Live Prices`}
            </h2>
          </div>
          <Link
            to="/markets"
            className="text-xs font-extrabold text-[#D9A441] hover:underline whitespace-nowrap shrink-0"
          >
            All {markets.filter((m) => m.status === 'active').length} Markets →
          </Link>
        </div>

        <div
          data-testid="se-city-filter-bar"
          className="flex items-center gap-1.5 overflow-x-auto pb-1"
        >
          {SE_CITY_FILTERS.map((city) => {
            const isSelected = selectedCity === city;
            return (
              <button
                key={city}
                type="button"
                aria-pressed={isSelected}
                onClick={() => {
                  setSelectedCity(city);
                  setSelectedMarketId('All');
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap shrink-0 cursor-pointer transition-colors border ${
                  isSelected
                    ? 'bg-[#D9A441] text-[#0A0A0A] border-[#D9A441] shadow-sm'
                    : 'bg-[#FFFFFF] dark:bg-[#111111] text-[#0A0A0A] dark:text-[#FFFFFF] border-[#333333]/25 dark:border-[#333333] hover:border-[#D9A441]'
                }`}
              >
                {city}
              </button>
            );
          })}
        </div>

        {/* Live State -> Market Filter Bar */}
        <div
          data-testid="state-market-filter-bar"
          className="grid grid-cols-1 sm:grid-cols-2 gap-2"
        >
          <select
            aria-label="Filter by South East State"
            value={selectedState}
            onChange={(e) => {
              const nextState = e.target.value as SEState | 'All';
              setSelectedCity('All SE');
              setSelectedState(nextState);
              setSelectedMarketId('All');
            }}
            className="h-9 rounded-xl border border-[#333333]/30 dark:border-[#D9A441]/40 bg-[#FFFFFF] dark:bg-[#111111] px-3 text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF] focus:outline-none focus:border-[#D9A441]"
          >
            <option value="All">All 5 South East States</option>
            {SE_STATES.map((st) => (
              <option key={st} value={st}>
                {st} State
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by Market"
            value={selectedMarketId}
            onChange={(e) => setSelectedMarketId(e.target.value)}
            className="h-9 rounded-xl border border-[#333333]/30 dark:border-[#D9A441]/40 bg-[#FFFFFF] dark:bg-[#111111] px-3 text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF] focus:outline-none focus:border-[#D9A441]"
          >
            <option value="All">
              {selectedState === 'All'
                ? `All Markets (${availableMarketsForDropdown.length})`
                : `All ${selectedState} Markets (${availableMarketsForDropdown.length})`}
            </option>
            {availableMarketsForDropdown.map((mkt) => (
              <option key={mkt.id} value={mkt.id}>
                {mkt.name} ({mkt.marketDay})
              </option>
            ))}
          </select>
        </div>

        {selectedCity !== 'All SE' && cityMarkets.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
            {cityMarkets.map((mkt) => (
              <Link
                key={mkt.id}
                to={`/market/${mkt.id}`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D9A441]/50 bg-[#F5F5F5] dark:bg-[#161616] text-[11px] font-bold text-[#0A0A0A] dark:text-[#FFFFFF] hover:border-[#D9A441] hover:text-[#D9A441] whitespace-nowrap shrink-0 transition-colors"
              >
                <span className="font-mono text-[10px] font-extrabold text-[#D9A441]">
                  {mkt.marketDay.toUpperCase()}
                </span>
                <span>{mkt.name}</span>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Part 3: ADVERT COLUMN - 4:3 + Curvy + Space */}
      {currentAdvert && (
        <section
          data-testid="home-advert-section"
          className="mx-auto max-w-7xl px-3 sm:px-6 mt-[16px]"
          onMouseEnter={() => setIsAdPaused(true)}
          onMouseLeave={() => setIsAdPaused(false)}
          onTouchStart={handleAdTouchStart}
          onTouchEnd={handleAdTouchEnd}
        >
          <div
            className="ego-ad-card relative w-[calc(100%-32px)] max-w-3xl mx-auto mb-5 rounded-[24px] overflow-hidden border border-[#0A0A0A]/15 dark:border-[#333333] bg-[#111111] flex flex-col shadow-lg"
            style={{ aspectRatio: '4 / 3' }}
          >
            {/* Smart-Fit Blurred Background Fill */}
            <div className="absolute inset-0 overflow-hidden pointer-events-none">
              <img
                src={currentAdvert.imageUrl}
                alt=""
                className="w-full h-full object-cover filter blur-[30px] scale-125 opacity-60"
              />
            </div>

            {/* Flyer Image (top) */}
            <div className="relative flex-1 min-h-0 w-full h-full overflow-hidden flex items-center justify-center p-2 z-10">
              {currentAdvertHref ? (
                <a
                  href={currentAdvertHref}
                  target="_blank"
                  rel="noreferrer"
                  data-testid="advert-slide-link"
                  onClick={(e) => {
                    if (didAdSwipeRef.current) {
                      e.preventDefault();
                      didAdSwipeRef.current = false;
                    }
                  }}
                  aria-label={`Sponsored advert by ${currentAdvert.advertiserName}`}
                  className="w-full h-full min-h-0 cursor-pointer flex items-center justify-center"
                >
                  <img
                    src={currentAdvert.imageUrl}
                    alt={currentAdvert.advertiserName}
                    className="ego-ad-image max-w-full max-h-full object-contain rounded-xl shadow-md"
                  />
                </a>
              ) : (
                <img
                  src={currentAdvert.imageUrl}
                  alt={currentAdvert.advertiserName}
                  className="ego-ad-image max-w-full max-h-full object-contain rounded-xl shadow-md"
                />
              )}
            </div>

            {/* Text & CTA Footer (bottom inside card) */}
            <div className="ego-ad-footer relative z-20 shrink-0 bg-[#0A0A0A]/95 backdrop-blur-md px-4 py-3 flex items-center justify-between gap-3 border-t border-[#333333]">
              <div className="space-y-0.5 min-w-0 flex-1">
                <span
                  data-testid="advert-sponsored-badge"
                  className="ego-ad-badge inline-block rounded bg-[#0A0A0A] border border-[#D9A441] px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-[#D9A441]"
                >
                  Sponsored
                </span>
                <p className="ego-ad-title text-xs sm:text-sm font-bold text-[#FFFFFF] whitespace-normal break-words line-clamp-2 m-0">
                  {currentAdvert.advertiserName}
                </p>
              </div>

              {currentAdvertHref ? (
                <a
                  href={currentAdvertHref}
                  target="_blank"
                  rel="noreferrer"
                  className="ego-ad-cta shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-[#D9A441] px-3.5 py-2 text-xs font-extrabold text-[#0A0A0A] hover:bg-[#D9A441]/90 transition-colors shadow"
                >
                  <span>{hasActiveAdverts ? "I'm Interested" : 'Advertise Here'}</span>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                </a>
              ) : null}
            </div>
          </div>

          {activeHeroAdverts.length > 1 && (
            <div className="flex items-center justify-end gap-1.5 mt-2 max-w-3xl mx-auto px-4">
              <button
                type="button"
                aria-label="Previous advert slide"
                onClick={() =>
                  setActiveAdIndex(
                    (prev) =>
                      (prev - 1 + activeHeroAdverts.length) %
                      activeHeroAdverts.length
                  )
                }
                className="h-7 w-7 inline-flex items-center justify-center rounded-lg border border-[#0A0A0A]/20 dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#0A0A0A] text-[#0A0A0A] dark:text-[#FFFFFF] cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Next advert slide"
                onClick={() =>
                  setActiveAdIndex(
                    (prev) => (prev + 1) % activeHeroAdverts.length
                  )
                }
                className="h-7 w-7 inline-flex items-center justify-center rounded-lg border border-[#0A0A0A]/20 dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#0A0A0A] text-[#0A0A0A] dark:text-[#FFFFFF] cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </section>
      )}

      {/* 2. Markets: 4 Small Cards in 1 Horizontal Scroll Row (Eke, Orie, Afor, Nkwo) */}
      <section className="mx-auto max-w-7xl px-3 sm:px-6 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base sm:text-xl font-extrabold tracking-tight text-[#0A0A0A] dark:text-[#FFFFFF]">
              Markets
            </h2>
            <p className="market-cycle-text text-[10px] font-semibold text-[#333333] dark:text-[#F5F5F5]">
              EKE • ORIE • AFOR • NKWO
            </p>
          </div>
          <Link
            to="/markets"
            className="text-xs font-extrabold text-[#D9A441] hover:underline whitespace-nowrap shrink-0"
          >
            See All →
          </Link>
        </div>

        <div className="flex overflow-x-auto snap-x snap-mandatory gap-2.5 pb-1 lg:grid lg:grid-cols-4 lg:gap-3 lg:overflow-visible">
          {MARKET_DAYS.map((day) => {
            const cd = getCountdownToNextMarketDay(day, now);
            const isToday = day === todayMarketDay;
            const dayMarketCount = cityMarkets.filter((m) => isMarketOpenOnDay(m, day)).length;
            const subscribed = subscribedMarketDays.includes(day);
            const defaultMedia = DEFAULT_MARKET_DAY_PICTURES[day];
            const customSrc = (marketDayPictures?.[day] || '').trim();
            const bgMedia = {
              src: customSrc || defaultMedia.src,
              alt: defaultMedia.alt,
            };

            return (
              <Card
                key={day}
                className={`relative overflow-hidden min-w-[172px] w-[46vw] max-w-[210px] lg:w-auto lg:min-w-0 lg:max-w-none shrink-0 snap-start min-h-[155px] sm:min-h-[175px] p-3 flex flex-col justify-between gap-2 bg-[#0A0A0A] transition-colors ${
                  isToday ? 'border-[#D9A441] border-2' : 'border-[#333333] hover:border-[#D9A441]/70'
                }`}
              >
                <img
                  src={bgMedia.src}
                  alt={bgMedia.alt}
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 h-full w-full object-cover"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-[#0A0A0A]/95 via-[#0A0A0A]/65 to-[#0A0A0A]/25"
                />

                {/* Top Header: Market Day Name + OPEN TODAY badge */}
                <div className="relative z-10 flex items-center justify-between gap-1.5">
                  <span className="text-base sm:text-lg font-extrabold tracking-tight text-[#FFFFFF]">
                    {day}
                  </span>
                  {isToday ? (
                    <span className="rounded bg-[#D9A441] px-1.5 py-0.5 text-[9px] font-mono font-extrabold text-[#0A0A0A] whitespace-nowrap">
                      OPEN TODAY
                    </span>
                  ) : (
                    <span className="rounded bg-[#0A0A0A]/80 border border-[#D9A441]/50 px-1.5 py-0.5 text-[9px] font-mono font-bold text-[#D9A441] whitespace-nowrap">
                      {cd.days}D {String(cd.hours).padStart(2, '0')}H
                    </span>
                  )}
                </div>

                {/* Bottom Details + Actions */}
                <div className="relative z-10 mt-auto pt-4 space-y-1.5">
                  <p className="text-[11px] font-semibold text-[#F5F5F5] truncate">
                    {dayMarketCount} {day} {dayMarketCount === 1 ? 'market' : 'markets'}{' '}
                    {selectedCity !== 'All SE'
                      ? `in ${selectedCity}`
                      : selectedState === 'All'
                        ? 'Across South East'
                        : `in ${selectedState}`}
                  </p>
                  <p className="font-mono tabular-nums text-[10px] font-semibold text-[#D9A441] truncate">
                    Next: {String(cd.days).padStart(2, '0')}d : {String(cd.hours).padStart(2, '0')}h :{' '}
                    {String(cd.minutes).padStart(2, '0')}m : {String(cd.seconds).padStart(2, '0')}s
                  </p>

                  <div className="flex items-center justify-between gap-1.5 pt-1.5 border-t border-[#FFFFFF]/20">
                    <Link
                      to={`/markets?day=${day}`}
                      className="inline-flex items-center justify-center rounded-md h-7 px-2 text-[10px] font-bold bg-[#D9A441] text-[#0A0A0A] hover:bg-[#D9A441]/90 whitespace-nowrap"
                    >
                      See markets
                    </Link>
                    <button
                      type="button"
                      onClick={() => toggleMarketDaySubscription(day)}
                      className={`inline-flex items-center justify-center gap-1 rounded-md h-7 px-2 text-[10px] font-bold transition-colors cursor-pointer shrink-0 ${
                        subscribed
                          ? 'bg-[#25D366] text-[#0A0A0A]'
                          : 'bg-[#0A0A0A]/85 text-[#FFFFFF] border border-[#D9A441]/70 hover:bg-[#D9A441] hover:text-[#0A0A0A]'
                      }`}
                    >
                      {subscribed ? <Check className="h-3 w-3" /> : 'Notify me'}
                    </button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      </section>

      {/* 3. Today's Market: Horizontal Card (LEFT 40% Picture, RIGHT Details) */}
      {featuredTodayMarket && (
        <section className="mx-auto max-w-7xl px-3 sm:px-6 space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-base sm:text-lg font-extrabold tracking-tight text-[#0A0A0A] dark:text-[#FFFFFF]">
              {selectedCity !== 'All SE' ? `${selectedCity} Today's Market` : "Today's Market"}
            </h2>
            <Link
              to={`/markets?day=${todayMarketDay}`}
              className="text-xs font-extrabold text-[#D9A441] hover:underline"
            >
              See All ({marketsOpenToday.length}) →
            </Link>
          </div>

          {(() => {
            const sched = getMarketScheduleSummary(featuredTodayMarket, now);
            const mCity = resolveMarketCity(featuredTodayMarket);
            const isNotifying = userNotificationPrefs.notifyMarketIds.includes(
              featuredTodayMarket.id
            );

            return (
              <Card className="p-3 sm:p-4 border-2 border-[#D9A441] flex flex-row items-stretch gap-3 sm:gap-5">
                {/* LEFT: Big Market Picture (40% width, rounded) */}
                <Link
                  to={`/market/${featuredTodayMarket.id}`}
                  className="w-[40%] shrink-0 min-h-[126px] sm:min-h-[168px] rounded-xl overflow-hidden block"
                >
                  <MarketCoverVisual market={featuredTodayMarket} />
                </Link>

                {/* RIGHT: Details */}
                <div className="w-[60%] flex-1 min-w-0 flex flex-col justify-between gap-2 py-0.5">
                  <div className="space-y-1.5 min-w-0">
                    {sched.isDaily ? (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center rounded-md bg-[#16A34A] px-2 py-0.5 text-[10px] sm:text-xs font-extrabold text-white">
                          OPEN TODAY • EVERYDAY
                        </span>
                        <span className="text-[10px] sm:text-xs font-bold text-[#333333] dark:text-[#F5F5F5]/85">
                          {mCity} • {featuredTodayMarket.state}
                        </span>
                      </div>
                    ) : sched.isOpenToday ? (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center rounded-md bg-[#F97316] px-2 py-0.5 text-[10px] sm:text-xs font-extrabold text-white">
                          OPEN TODAY • {sched.todayDay.toUpperCase()} • {mCity} • {featuredTodayMarket.state}
                        </span>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center rounded-md bg-amber-500/15 border border-amber-500/40 px-2 py-0.5 text-[10px] sm:text-xs font-extrabold text-amber-700 dark:text-amber-300">
                          Opens on {sched.nextDay.toUpperCase()}
                        </span>
                        <span className="text-[10px] sm:text-xs font-extrabold text-[#D9A441]">
                          {sched.nextDay.toUpperCase()} • NEXT: {sched.nextDateFormatted}
                        </span>
                      </div>
                    )}

                    <Link
                      to={`/market/${featuredTodayMarket.id}`}
                      className="block text-base sm:text-xl font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] hover:text-[#D9A441] leading-snug line-clamp-2"
                    >
                      {featuredTodayMarket.name}
                    </Link>

                    <p className="text-xs sm:text-sm text-[#666666] dark:text-neutral-400 flex items-center gap-1.5 min-w-0">
                      <MapPin className="h-3.5 w-3.5 text-[#D9A441] shrink-0" />
                      <span className="truncate">
                        {featuredTodayMarket.lga} - {featuredTodayMarket.location}
                      </span>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {!sched.isOpenToday && (
                      <button
                        type="button"
                        onClick={() =>
                          void toggleMarketNotifyMe(
                            featuredTodayMarket.id,
                            featuredTodayMarket.marketDay
                          )
                        }
                        className={`inline-flex items-center gap-1 h-9 px-3 rounded-lg text-xs font-bold cursor-pointer ${
                          isNotifying
                            ? 'bg-[#25D366] text-[#FFFFFF]'
                            : 'border border-[#D9A441] text-[#8A6213] dark:text-[#D9A441] hover:bg-[#D9A441]/15'
                        }`}
                      >
                        <Bell className="h-3.5 w-3.5" />
                        <span>{isNotifying ? 'Notifying' : 'Notify Me'}</span>
                      </button>
                    )}

                    <Button asChild size="sm" className="h-9 px-3.5 text-xs font-extrabold">
                      <Link to={`/market/${featuredTodayMarket.id}`}>
                        See Market →
                      </Link>
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })()}
        </section>
      )}

      {/* 4. Price Drops Today: ONLY 6 products, 2 per row on phone, compact card height */}
      <section className="mx-auto max-w-7xl px-3 sm:px-6 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base sm:text-xl font-extrabold tracking-tight text-[#0A0A0A] dark:text-[#FFFFFF]">
              {selectedCity !== 'All SE' ? `Live Prices in ${selectedCity}` : 'Price Drops Today'}
            </h2>
            <p className="text-[11px] sm:text-xs text-[#333333] dark:text-[#F5F5F5]">
              {selectedCity !== 'All SE'
                ? `Verified vendor prices across ${selectedCity}`
                : 'Lowest verified vendor prices Across South East'}
            </p>
          </div>
          <Button asChild size="sm" className="h-8 px-3 text-xs font-extrabold shrink-0">
            <Link to="/prices">See All ({rankedForRegion.length})</Link>
          </Button>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5 sm:gap-3.5">
          {priceDropsToday.map((deal) => {
            const dealPhoto = pickOfferProductImage(deal.itemName, deal.category, deal.offers);
            const dealPriceDisplay = formatProductPriceDisplay({
              price: deal.cheapestPrice,
              previousPrice: deal.previousPrice,
              pricingMode: deal.cheapestPricingMode,
              minPrice: deal.cheapestPrice,
              maxPrice: deal.cheapestMaxPrice,
              priceRangeNote: deal.cheapestPriceRangeNote,
              priceVariants: deal.cheapestPriceVariants,
              priceVaries: deal.cheapestPriceVaries,
              unit: deal.unit,
            });

            return (
              <Card
                key={deal.itemId}
                className="overflow-hidden flex flex-col justify-between hover:border-[#D9A441] transition-colors"
              >
                <div className="relative h-24 sm:h-28 w-full bg-[#0A0A0A] overflow-hidden">
                  <MarketImage
                    src={dealPhoto}
                    fallbackSrc={getDefaultCategoryImage(deal.category)}
                    alt={deal.itemName}
                    fallbackLabel={deal.category}
                    className="w-full h-full"
                  />
                  {deal.trend === 'down' && deal.trendPercent > 0 && (
                    <span className="absolute top-1.5 right-1.5 inline-flex items-center gap-0.5 rounded bg-[#0A0A0A]/85 border border-[#D9A441] px-1.5 py-0.5 text-[10px] font-mono font-extrabold text-[#D9A441]">
                      <ArrowDownRight className="h-3 w-3" />
                      -{deal.trendPercent}%
                    </span>
                  )}
                </div>

                <div className="p-2.5 sm:p-3 flex-1 flex flex-col justify-between gap-1.5">
                  <div className="space-y-0.5 min-w-0">
                    <h3 className="text-xs sm:text-sm font-bold leading-snug text-[#0A0A0A] dark:text-[#FFFFFF] line-clamp-1">
                      {deal.itemName}
                    </h3>
                    <div className="flex flex-wrap items-baseline gap-1">
                      <span className="font-mono text-sm sm:text-base font-extrabold text-[#D9A441]">
                        {dealPriceDisplay.headline}
                      </span>
                      {dealPriceDisplay.mode === 'single' &&
                        deal.previousPrice > deal.cheapestPrice && (
                          <span className="font-mono text-[10px] line-through text-[#333333] dark:text-[#F5F5F5]/60">
                            {formatNaira(deal.previousPrice)}
                          </span>
                        )}
                    </div>
                    {dealPriceDisplay.tagLabel && (
                      <span className="inline-block rounded bg-[#0A0A0A] dark:bg-[#FFFFFF]/15 px-1 py-0.5 text-[9px] font-bold text-[#FFFFFF]">
                        {dealPriceDisplay.tagLabel}
                      </span>
                    )}
                    <p className="text-[10px] sm:text-[11px] text-[#333333] dark:text-[#F5F5F5]/85 truncate">
                      {deal.cheapestMarketName} · {deal.unit}
                    </p>
                  </div>

                  <Button asChild size="sm" className="w-full h-7 text-[11px] font-bold mt-1">
                    <Link to={`/stall/${deal.cheapestStallId}`}>Visit Stall</Link>
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      </section>

      {/* 5. Top Vendors: ONLY 6 vendors in Horizontal Scroll */}
      <section className="mx-auto max-w-7xl px-3 sm:px-6 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base sm:text-xl font-extrabold tracking-tight text-[#0A0A0A] dark:text-[#FFFFFF]">
              {selectedCity !== 'All SE' ? `Vendors in ${selectedCity}` : 'Top Vendors Across South East'}
            </h2>
            <p className="text-[11px] sm:text-xs text-[#333333] dark:text-[#F5F5F5]">
              Verified stalls with direct WhatsApp order
            </p>
          </div>
          <Button asChild size="sm" className="h-8 px-3 text-xs font-extrabold shrink-0">
            <Link to="/stalls">See All ({cityVisibleStalls.length})</Link>
          </Button>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {(
            [
              { value: 'all', label: 'All' },
              { value: 'in_market', label: 'In Market' },
              { value: 'home_shop', label: 'Home Shop' },
              { value: 'online_only', label: 'Online Only' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setStallLocationFilter(opt.value)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-bold whitespace-nowrap cursor-pointer transition-colors ${
                stallLocationFilter === opt.value
                  ? 'bg-[#D9A441] text-[#0A0A0A]'
                  : 'bg-[#F5F5F5] dark:bg-[#333333] text-[#333333] dark:text-[#F5F5F5]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {topVendors.length === 0 ? (
          <Card className="p-4 text-center space-y-2">
            <p className="text-xs font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]">
              No stalls listed in this shop type yet.
            </p>
            <Button size="sm" onClick={() => setStallLocationFilter('all')}>
              Show All Stalls
            </Button>
          </Card>
        ) : (
          <div className="flex overflow-x-auto snap-x snap-mandatory gap-2.5 pb-1 lg:grid lg:grid-cols-6 lg:gap-3 lg:overflow-visible">
            {topVendors.map((stall) => {
              const count = stallItems.filter(
                (si) => si.stallId === stall.id && si.status === 'active' && !si.hiddenByAdmin
              ).length;
              const safeCover = stall.pictureHidden ? '' : stall.image;
              const safeProfile = stall.pictureHidden ? '' : stall.profileImage;
              const locBadge = getStallLocationBadgeText(stall);
              const locType = getEffectiveStallLocationType(stall);
              const ownerVendor = vendors.find((v) => v.id === (stall.vendorId || stall.ownerId));
              const ownerPlanStatus = ownerVendor
                ? computeVendorPlanStatus(ownerVendor, null, Date.now(), vendorPlanDefinitions)
                : null;

              return (
                <Card
                  key={stall.id}
                  className="min-w-[158px] w-[44vw] max-w-[190px] lg:w-auto lg:min-w-0 lg:max-w-none shrink-0 snap-start overflow-hidden flex flex-col justify-between"
                >
                  <div>
                    <div className="relative h-24 w-full overflow-hidden bg-[#0A0A0A]">
                      <MarketImage
                        src={safeCover}
                        alt={stall.stallName}
                        fallbackLabel="No Picture Yet"
                        className="w-full h-full"
                      />
                      {safeProfile && (
                        <div className="absolute bottom-1.5 left-1.5">
                          <StallProfileAvatar
                            src={safeProfile}
                            alt={`${stall.stallName} profile`}
                            sizeClass="h-8 w-8"
                          />
                        </div>
                      )}
                      {ownerPlanStatus?.isVerifiedPremium && (
                        <span className="absolute top-1.5 left-1.5 inline-flex items-center gap-0.5 rounded bg-[#D9A441] px-1.5 py-0.5 text-[9px] font-extrabold uppercase text-[#0A0A0A]">
                          <BadgeCheck className="h-2.5 w-2.5" />
                          Verified
                        </span>
                      )}
                      <span
                        className={`absolute top-1.5 right-1.5 rounded px-1.5 py-0.5 text-[9px] font-extrabold uppercase ${
                          locType === 'in_market'
                            ? 'bg-[#0A0A0A]/85 text-[#FFFFFF] border border-[#D9A441]'
                            : 'bg-[#D9A441] text-[#0A0A0A]'
                        }`}
                      >
                        {locBadge}
                      </span>
                    </div>
                    <div className="p-2.5 space-y-0.5">
                      <h3 className="text-xs font-extrabold leading-snug line-clamp-1 text-[#0A0A0A] dark:text-[#FFFFFF]">
                        {stall.stallName}
                      </h3>
                      <p className="text-[10px] text-[#333333] dark:text-[#F5F5F5] truncate">
                        {stall.marketName} · {stall.state}
                      </p>
                      <p className="text-[10px] font-mono text-[#D9A441] font-bold">
                        {count} items
                      </p>
                    </div>
                  </div>

                  <div className="px-2.5 pb-2.5 flex items-center gap-1.5">
                    <Button asChild size="sm" className="h-7 flex-1 text-[11px] font-bold px-2">
                      <Link to={`/stall/${stall.slug || stall.id}`}>Open</Link>
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      {/* 6. Collapsed Vendor Onboarding & Collapsible Vendor Pricing */}
      <VendorOnboardingCard />

      <VendorPricingSection redirectToDashboard collapsible />
    </div>
  );
};
