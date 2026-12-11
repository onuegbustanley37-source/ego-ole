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
  RotateCw,
  Sparkles,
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
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';

const SLIDE_TRACK_TRANSFORMS = [
  'translate-x-0',
  '-translate-x-full',
  '-translate-x-[200%]',
  '-translate-x-[300%]',
  '-translate-x-[400%]',
  '-translate-x-[500%]',
  '-translate-x-[600%]',
  '-translate-x-[700%]',
  '-translate-x-[800%]',
  '-translate-x-[900%]',
  '-translate-x-[1000%]',
  '-translate-x-[1100%]',
  '-translate-x-[1200%]',
  '-translate-x-[1300%]',
  '-translate-x-[1400%]',
  '-translate-x-[1500%]',
] as const;

export type VendorPlanTier = 'platinum' | 'gold' | 'silver' | 'free';

export const PLAN_WEIGHTS: Record<VendorPlanTier, number> = {
  platinum: 50,
  gold: 30,
  silver: 15,
  free: 5,
};

export const getVendorPlanTier = (
  entity?: unknown
): VendorPlanTier => {
  if (!entity || typeof entity !== 'object') return 'free';
  const rec = entity as Record<string, unknown>;
  const raw = String(rec.plan ?? rec.currentPlan ?? rec.current_plan ?? '').toLowerCase().trim();
  if (raw === 'platinum' || raw.includes('platinum')) return 'platinum';
  if (raw === 'gold' || raw.includes('gold')) return 'gold';
  if (raw === 'silver' || raw.includes('silver')) return 'silver';
  return 'free';
};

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
  const [lastUpdatedMs, setLastUpdatedMs] = useState(() => Date.now() - 2 * 60 * 1000);
  const [rotationTick, setRotationTick] = useState(0);
  const [isShuffling, setIsShuffling] = useState(false);
  const mountTimeRef = useRef<number>(Date.now());
  const touchStartXRef = useRef<number | null>(null);
  const didSwipeRef = useRef(false);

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
    if (activeHeroAdverts.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveAdIndex((prev) => (prev + 1) % activeHeroAdverts.length);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [activeHeroAdverts.length, safeAdIndex]);

  // Plan-Based Featured Rotation: Auto-rotate featured vendors and price drops every 15 seconds
  useEffect(() => {
    const timer = window.setInterval(() => {
      setRotationTick((prev) => prev + 1);
    }, 15000);
    return () => window.clearInterval(timer);
  }, []);

  const handleManualShuffle = () => {
    setIsShuffling(true);
    setRotationTick((prev) => prev + 1);
    window.setTimeout(() => setIsShuffling(false), 600);
  };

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

  // Dynamic Plan-Based Featured Rotation: ONLY 6 products on Home
  const priceDropsToday = useMemo(() => {
    void rotationTick;
    if (rankedForRegion.length === 0) return [];

    // Weighted sampling for price drops based on vendor plan:
    // Platinum stalls (weight 50) show most often, Gold (30), Silver (15), Free (5)
    const scoredDeals = rankedForRegion.map((deal) => {
      const matchStall = stalls.find(
        (s) => s.id === deal.cheapestStallId || deal.offers?.some((o) => o.stallId === s.id)
      );
      const matchVendor = matchStall
        ? vendors.find((v) => v.id === (matchStall.vendorId || matchStall.ownerId))
        : null;
      const tier = getVendorPlanTier(matchVendor || matchStall);
      const weight = PLAN_WEIGHTS[tier] || 5;
      const u = Math.max(0.0001, Math.random());
      const score = Math.pow(u, 1 / weight);
      return { deal, tier, weight, score };
    });

    scoredDeals.sort((a, b) => b.score - a.score);
    const chosenDeals = scoredDeals.slice(0, 6);

    const tierPriority: Record<VendorPlanTier, number> = {
      platinum: 4,
      gold: 3,
      silver: 2,
      free: 1,
    };
    chosenDeals.sort((a, b) => {
      const diff = tierPriority[b.tier] - tierPriority[a.tier];
      if (diff !== 0) return diff;
      return b.score - a.score;
    });

    return chosenDeals.map((c) => c.deal);
  }, [rankedForRegion, stalls, vendors, rotationTick]);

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

  // Dynamic Plan-Based Featured Rotation: ONLY 6 top vendors on Home
  const topVendors = useMemo(() => {
    void rotationTick;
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

    const pool =
      selectedCity !== 'All SE'
        ? matching
        : stallLocationFilter !== 'all'
          ? matching
          : matching.length > 0
            ? matching
            : baseStalls;

    if (pool.length === 0) return [];

    // Weighted random lottery based on vendor plan:
    // Platinum: 50 (top position, 5x-10x more frequent than Free)
    // Gold: 30 (middle position, frequent)
    // Silver: 15 (sometimes)
    // Free: 5 (bottom position, rare)
    const scoredStalls = pool.map((s) => {
      const v = vendors.find((vn) => vn.id === (s.vendorId || s.ownerId));
      const tier = getVendorPlanTier(v || s);
      const weight = PLAN_WEIGHTS[tier] || 5;
      const u = Math.max(0.0001, Math.random());
      const score = Math.pow(u, 1 / weight);
      return { stall: s, tier, weight, score };
    });

    scoredStalls.sort((a, b) => b.score - a.score);
    const chosenStalls = scoredStalls.slice(0, 6);

    // Arrange: Platinum always top position, Gold middle, Silver next, Free bottom
    const tierPriority: Record<VendorPlanTier, number> = {
      platinum: 4,
      gold: 3,
      silver: 2,
      free: 1,
    };
    chosenStalls.sort((a, b) => {
      const diff = tierPriority[b.tier] - tierPriority[a.tier];
      if (diff !== 0) return diff;
      return b.score - a.score;
    });

    return chosenStalls.map((c) => c.stall);
  }, [cityVisibleStalls, vendors, stallLocationFilter, selectedCity, selectedState, selectedLga, rotationTick]);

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

    const marketSlides = [
      {
        id: 'trending-drop',
        isSponsored: false as const,
        kicker: 'TRENDING PRICE DROP',
        headline: primaryTrendingTitle,
        detail: primaryTrendingDetail,
        cta: 'See live prices',
        to: '/prices',
        externalHref: null as string | null,
        imageUrl: primaryTrendingImage,
        imageAlt: primaryTrendingTitle,
      },
      {
        id: 'market-day',
        isSponsored: false as const,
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
        externalHref: null as string | null,
        imageUrl: DEFAULT_TRENDING_MARKET_IMAGE,
        imageAlt: `${todayMarketDay} market day stalls Across South East`,
      },
      {
        id: 'cheapest-today',
        isSponsored: false as const,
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
        externalHref: null as string | null,
        imageUrl: garriImage,
        imageAlt: garriDeal?.itemName || 'Market foodstuff prices Across South East',
      },
      {
        id: 'trending-drop-more',
        isSponsored: false as const,
        kicker: 'PRICE WATCH',
        headline: secondaryTitle,
        detail: secondaryDetail,
        cta: 'See price trends',
        to: '/prices',
        externalHref: null as string | null,
        imageUrl: secondaryImage,
        imageAlt: secondaryTitle,
      },
      {
        id: 'new-stalls',
        isSponsored: false as const,
        kicker: 'ONLINE STALLS',
        headline: `${newVendorsThisWeek} active vendors ${selectedCity !== 'All SE' ? `in ${selectedCity}` : 'joined'}`,
        detail: `${cityVisibleStalls.length} verified stalls open for WhatsApp orders.`,
        cta: 'Meet vendors',
        to: '/stalls',
        externalHref: null as string | null,
        imageUrl: stallHeroImage,
        imageAlt: 'Verified online Nigerian market stalls on EGO OLE',
      },
    ];

    const buildAdvertSlide = (
      ad: typeof currentAdvert,
      slotIndex: number,
      isPaidAd: boolean
    ) => ({
      id: `sponsored-ad-${ad.id}-slot-${slotIndex}`,
      isSponsored: true as const,
      kicker: 'SPONSORED AD',
      headline: ad.advertiserName,
      detail: isPaidAd
        ? 'Featured partner across EGO OLE South East markets.'
        : 'Promote your stall, products or business across all 5 South East states.',
      cta: isPaidAd ? "I'm Interested" : 'Advertise Here',
      to: '/vendor/dashboard',
      externalHref: formatAdvertHref(ad.linkOrWhatsapp),
      imageUrl: ad.imageUrl,
      imageAlt: ad.advertiserName,
    });

    const advertPool = hasActiveAdverts ? activeHeroAdverts : [currentAdvert];
    const combinedSlides: Array<
      typeof marketSlides[number] | ReturnType<typeof buildAdvertSlide>
    > = [];
    let adCursor = 0;

    marketSlides.forEach((slide, idx) => {
      combinedSlides.push(slide);
      if ((idx + 1) % 2 === 0 && advertPool.length > 0) {
        const ad = advertPool[adCursor % advertPool.length];
        adCursor += 1;
        combinedSlides.push(buildAdvertSlide(ad, adCursor, hasActiveAdverts));
      }
    });

    while (hasActiveAdverts && adCursor < activeHeroAdverts.length) {
      const ad = activeHeroAdverts[adCursor];
      adCursor += 1;
      combinedSlides.push(buildAdvertSlide(ad, adCursor, true));
    }

    return combinedSlides;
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
    hasActiveAdverts,
    activeHeroAdverts,
    currentAdvert,
  ]);

  const trendingSlideCount = bannerSlides.length;

  useEffect(() => {
    if (activeSlide >= trendingSlideCount && trendingSlideCount > 0) {
      setActiveSlide(0);
    }
  }, [activeSlide, trendingSlideCount]);

  useEffect(() => {
    if (isPaused || trendingSlideCount <= 1) return;
    const timer = window.setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % trendingSlideCount);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [isPaused, activeSlide, trendingSlideCount]);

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

  return (
    <div className="space-y-4 sm:space-y-6 pt-2 pb-16 sm:pb-20">
      {/* Part 1: TOP HEADER - Big Centered Glowing Logo Hero Showcase */}
      <section className="ego-hero-container mx-auto max-w-7xl px-3 sm:px-6">
        <div className="rounded-[28px] overflow-hidden p-5 sm:p-8 bg-[#111111] border-2 border-[#D9A441] text-[#FFFFFF] shadow-2xl flex flex-col items-center text-center">
          {/* Row 1: Big Centered Logo with Soft Golden Glow */}
          <div className="w-[120px] h-[120px] sm:w-[160px] sm:h-[160px] rounded-full overflow-hidden bg-[#FFFFFF] border-4 border-[#D9A441] ring-4 ring-[#D9A441]/40 shadow-2xl flex items-center justify-center p-2 shrink-0">
            <BrandLogo sizeClass="w-full h-full object-cover rounded-full" />
          </div>

          {/* Row 2: "EGO OLE" in big bold white letters */}
          <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-[#FFFFFF] mt-4">
            EGO OLE
          </h1>

          {/* Row 3: "Know Before You Buy" in yellow */}
          <p className="text-sm sm:text-base font-extrabold text-[#D9A441] tracking-wide mt-1">
            Know Before You Buy
          </p>

          {/* Row 4: Paragraph "Live market prices..." centered, max-width 600px */}
          <p className="text-xs sm:text-sm font-medium text-[#F5F5F5] leading-relaxed max-w-xl mx-auto mt-3">
            Live market prices for Eke, Orie, Afor, Nkwo across Awka, Onitsha, Enugu, Owerri, Aba, Abakaliki, Umuahia &amp; all South East.
          </p>

          {/* Row 5: "Shop Safe. Shop Ego Ole." bold yellow Tahoma, centered */}
          <p className="text-xs sm:text-sm font-bold text-[#FFC107] mt-2" style={{ fontFamily: 'Tahoma, sans-serif' }}>
            Shop Safe. Shop Ego Ole.
          </p>

          {/* Bottom Row: Sponsored Advert Box & Browse Markets button separated cleanly below */}
          <div className="w-full mt-6 pt-5 border-t border-[#333333] flex flex-col sm:flex-row items-center justify-between gap-4">
            {currentAdvert && (
              <div className="w-full sm:max-w-md rounded-2xl bg-[#0A0A0A] border border-[#D9A441]/60 p-3 flex items-center justify-between gap-3 shadow">
                <div className="min-w-0 flex-1 text-left space-y-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="inline-block rounded bg-[#0A0A0A] border border-[#D9A441] px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-[#D9A441]">
                      Sponsored
                    </span>
                    {activeHeroAdverts.length > 1 && (
                      <div className="flex items-center gap-1">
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
                          className="h-5 w-5 inline-flex items-center justify-center rounded border border-[#333333] bg-[#161616] text-[#FFFFFF] hover:border-[#D9A441] cursor-pointer"
                        >
                          <ChevronLeft className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          aria-label="Next header advert"
                          onClick={() =>
                            setActiveAdIndex(
                              (prev) => (prev + 1) % activeHeroAdverts.length
                            )
                          }
                          className="h-5 w-5 inline-flex items-center justify-center rounded border border-[#333333] bg-[#161616] text-[#FFFFFF] hover:border-[#D9A441] cursor-pointer"
                        >
                          <ChevronRight className="h-3 w-3" />
                        </button>
                      </div>
                    )}
                  </div>
                  <p className="text-xs sm:text-sm font-bold text-[#FFFFFF] leading-snug line-clamp-1 m-0">
                    {currentAdvert.advertiserName}
                  </p>
                  {currentAdvertHref && (
                    <a
                      href={currentAdvertHref}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg bg-[#D9A441] px-2.5 py-1 text-[10px] sm:text-xs font-extrabold text-[#0A0A0A] hover:bg-[#D9A441]/90 transition-colors"
                    >
                      <span>{hasActiveAdverts ? "I'm Interested" : 'Advertise Here'}</span>
                      <ExternalLink className="h-3 w-3 shrink-0" />
                    </a>
                  )}
                </div>
                {currentAdvertHref ? (
                  <a
                    href={currentAdvertHref}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={`Sponsored advert by ${currentAdvert.advertiserName}`}
                    className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl overflow-hidden bg-[#161616] border border-[#333333] shrink-0 block"
                  >
                    <img
                      src={currentAdvert.imageUrl}
                      alt={currentAdvert.advertiserName}
                      className="w-full h-full object-cover"
                    />
                  </a>
                ) : (
                  <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl overflow-hidden bg-[#161616] border border-[#333333] shrink-0">
                    <img
                      src={currentAdvert.imageUrl}
                      alt={currentAdvert.advertiserName}
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}
              </div>
            )}

            <Button asChild className="h-auto py-2.5 px-6 rounded-full bg-[#D9A441] text-[#0A0A0A] hover:bg-[#D9A441]/90 font-extrabold text-xs sm:text-sm shrink-0">
              <Link to="/markets">Browse Markets →</Link>
            </Button>
          </div>
        </div>
      </section>

      {/* Part 2: TRENDING HEADER / BANNER CAROUSEL (with interleaved Sponsored Adverts) - Directly after top header */}
      <section className="mx-auto max-w-7xl px-3 sm:px-6 space-y-3">
        {/* Top Progress Bar */}
        <div className="w-full bg-[#333333]/30 dark:bg-[#333333] h-1 rounded-full overflow-hidden">
          <div
            className="bg-[#D9A441] h-full transition-all duration-300 ease-linear"
            style={{
              width: isPaused ? '0%' : `${((activeSlide + 1) / bannerSlides.length) * 100}%`,
            }}
          />
        </div>

        <div
          data-testid="hero-banner-card"
          className="ego-banner-card relative w-full mb-5 rounded-[24px] overflow-hidden border border-[#0A0A0A]/20 dark:border-[#333333] bg-[#111111] text-[#FFFFFF] shadow-lg"
          style={{ aspectRatio: '16 / 9' }}
          onMouseEnter={() => setIsPaused(true)}
          onMouseLeave={() => setIsPaused(false)}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
        >
          <div className="absolute inset-0 overflow-hidden">
            <div
              className={`flex h-full transition-transform duration-700 ease-[cubic-bezier(0.25,1,0.5,1)] motion-reduce:transition-none ${
                SLIDE_TRACK_TRANSFORMS[activeSlide] ?? 'translate-x-0'
              }`}
            >
              {bannerSlides.map((slide) => {
                const hasTextInImage = slide.isSponsored || slide.id.includes('advert');
                const slideInner = (
                  <>
                    <img
                      src={slide.imageUrl}
                      alt={slide.imageAlt}
                      referrerPolicy="no-referrer"
                      className="absolute inset-0 h-full w-full object-cover transform transition-transform duration-700 hover:scale-105"
                    />
                    {!hasTextInImage && (
                      <div
                        aria-hidden="true"
                        className="absolute inset-0 bg-[linear-gradient(to_top,rgba(0,0,0,0.85)_0%,rgba(0,0,0,0.65)_22%,rgba(0,0,0,0)_42%)] pointer-events-none"
                      />
                    )}

                    {!hasTextInImage && (
                      <div className="relative z-20 w-full pl-3.5 pr-[92px] pb-2.5 pt-2 sm:pl-5 sm:pr-[108px] sm:pb-4 sm:pt-3 flex flex-col gap-0.5 sm:gap-1">
                        {slide.isSponsored ? (
                          <span
                            data-testid="carousel-sponsored-badge"
                            className="inline-block w-fit rounded bg-[#F97316] px-1.5 py-0.5 text-[9px] sm:text-[10px] font-mono font-extrabold uppercase tracking-[1px] text-[#FFFFFF] leading-none m-0"
                          >
                            SPONSORED AD
                          </span>
                        ) : (
                          <p className="text-[9px] sm:text-[11px] font-mono font-extrabold uppercase tracking-[1px] text-[#D9A441] leading-none m-0">
                            {slide.kicker}
                          </p>
                        )}
                        <h2 className="text-xs sm:text-xl font-bold text-[#FFFFFF] leading-tight m-0 line-clamp-1">
                          {slide.headline}
                        </h2>
                        <p className="text-[11px] sm:text-[13px] text-[#FFFFFF] leading-tight m-0 line-clamp-1">
                          {slide.detail}
                        </p>
                        <span className="inline-flex items-center gap-1 text-[11px] sm:text-xs font-extrabold text-[#FFFFFF] leading-none mt-0.5">
                          {slide.cta}
                          {slide.isSponsored && (slide as any).externalHref ? (
                            <ExternalLink className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                          ) : (
                            <ArrowRight className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                          )}
                        </span>
                      </div>
                    )}
                  </>
                );

                const extHref = (slide as any).externalHref;
                if (extHref) {
                  return (
                    <a
                      key={slide.id}
                      href={extHref}
                      target="_blank"
                      rel="noreferrer"
                      onClick={(e) => {
                        if (didSwipeRef.current) {
                          e.preventDefault();
                          didSwipeRef.current = false;
                        }
                      }}
                      className="relative w-full h-full shrink-0 flex items-end group"
                    >
                      {slideInner}
                    </a>
                  );
                }

                return (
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
                    {slideInner}
                  </Link>
                );
              })}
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
            className="absolute top-[12px] right-[12px] z-30 flex items-center gap-1.5 bg-[#0A0A0A]/60 backdrop-blur-sm px-2 py-1 rounded-full"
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
                className="p-0.5 cursor-pointer"
              >
                <span
                  className={`block h-2 rounded-full transition-all duration-300 ${
                    index === activeSlide ? 'w-6 bg-[#D9A441]' : 'w-2 bg-[#FFFFFF]/50'
                  }`}
                />
              </button>
            ))}
          </div>
        </div>

        {/* Quick Action Row: 2x2 grid on mobile, horizontal row on sm+ */}
        <div className="grid grid-cols-2 sm:flex sm:flex-row items-center gap-2 mt-[20px]">
          <Link
            to="/markets"
            className="inline-flex items-center justify-center gap-1.5 h-9 sm:h-8 px-3 rounded-lg bg-[#D9A441] text-[#0A0A0A] text-xs font-extrabold whitespace-nowrap shrink-0 w-full sm:w-auto"
          >
            <Calendar className="h-3.5 w-3.5" />
            Markets
          </Link>
          <button
            type="button"
            onClick={() => setAlertsDrawerOpen(true)}
            className="inline-flex items-center justify-center gap-1.5 h-9 sm:h-8 px-3 rounded-lg border border-[#333333]/25 dark:border-[#333333] bg-[#F5F5F5] dark:bg-[#161616] text-[#0A0A0A] dark:text-[#FFFFFF] text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer w-full sm:w-auto"
          >
            <Bell className="h-3.5 w-3.5 text-[#D9A441]" />
            Set Alerts
          </button>
          <Link
            to="/vendor/dashboard"
            className="inline-flex items-center justify-center gap-1.5 h-9 sm:h-8 px-3 rounded-lg border border-[#333333]/25 dark:border-[#333333] bg-[#F5F5F5] dark:bg-[#161616] text-[#0A0A0A] dark:text-[#FFFFFF] text-xs font-bold whitespace-nowrap shrink-0 w-full sm:w-auto"
          >
            <Store className="h-3.5 w-3.5 text-[#D9A441]" />
            My Stall
          </Link>
          <a
            href="#become-a-vendor"
            className="inline-flex items-center justify-center gap-1.5 h-9 sm:h-8 px-3 rounded-lg bg-gradient-to-r from-[#EA580C] to-[#16A34A] text-[#FFFFFF] text-xs font-extrabold whitespace-nowrap shrink-0 w-full sm:w-auto"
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
          className="flex items-center gap-1.5 overflow-x-auto pb-1 -mx-3 px-3 sm:mx-0 sm:px-0 scrollbar-none"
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

      {/* 5. Top Vendors: ONLY 6 vendors in Horizontal Scroll */}
      <section className="mx-auto max-w-7xl px-3 sm:px-6 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base sm:text-xl font-extrabold tracking-tight text-[#0A0A0A] dark:text-[#FFFFFF]">
                {selectedCity !== 'All SE' ? `Vendors in ${selectedCity}` : 'Top Vendors Across South East'}
              </h2>
              <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-[#D9A441]/10 px-2 py-0.5 text-[10px] font-bold text-[#D9A441] border border-[#D9A441]/30">
                <Clock className="h-2.5 w-2.5" />
                Rotates 15s
              </span>
            </div>
            <p className="text-[11px] sm:text-xs text-[#333333] dark:text-[#F5F5F5]">
              Featured & verified stalls with direct WhatsApp order
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleManualShuffle}
              title="Shuffle featured rotation"
              className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-extrabold bg-[#D9A441]/15 hover:bg-[#D9A441]/25 border border-[#D9A441]/40 text-[#D9A441] transition-all cursor-pointer active:scale-95"
            >
              <RotateCw className={`h-3.5 w-3.5 ${isShuffling ? 'animate-spin' : ''}`} />
              <span className="hidden xs:inline">Shuffle</span>
            </button>
            <Button asChild size="sm" className="h-8 px-3 text-xs font-extrabold shrink-0">
              <Link to="/stalls">See All ({cityVisibleStalls.length})</Link>
            </Button>
          </div>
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
          <div
            key={`vendors-rot-${rotationTick}`}
            className="flex overflow-x-auto snap-x snap-mandatory gap-2.5 pb-1 lg:grid lg:grid-cols-6 lg:gap-3 lg:overflow-visible animate-rotate-in"
          >
            {topVendors.map((stall) => {
              const count = stallItems.filter(
                (si) => si.stallId === stall.id && si.status === 'active' && !si.hiddenByAdmin
              ).length;
              const safeCover = stall.pictureHidden ? '' : stall.image;
              const safeProfile = stall.pictureHidden ? '' : stall.profileImage;
              const locBadge = getStallLocationBadgeText(stall);
              const locType = getEffectiveStallLocationType(stall);
              const ownerVendor = vendors.find((v) => v.id === (stall.vendorId || stall.ownerId));
              const stallTier = getVendorPlanTier(ownerVendor || stall);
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
                      {stallTier !== 'free' ? (
                        <span
                          className={`absolute top-1.5 left-1.5 inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider shadow-md ${
                            stallTier === 'platinum'
                              ? 'bg-gradient-to-r from-slate-100 via-sky-100 to-indigo-100 text-slate-950 border border-white/80 ring-1 ring-white/50'
                              : stallTier === 'gold'
                              ? 'bg-gradient-to-r from-amber-300 via-yellow-400 to-[#FFC107] text-slate-950 border border-amber-200'
                              : 'bg-slate-300 text-slate-900 border border-slate-200'
                          }`}
                        >
                          <Sparkles className="h-2.5 w-2.5" />
                          {stallTier.toUpperCase()}
                        </span>
                      ) : ownerPlanStatus?.isVerifiedPremium ? (
                        <span className="absolute top-1.5 left-1.5 inline-flex items-center gap-0.5 rounded bg-[#D9A441] px-1.5 py-0.5 text-[9px] font-extrabold uppercase text-[#0A0A0A]">
                          <BadgeCheck className="h-2.5 w-2.5" />
                          Verified
                        </span>
                      ) : null}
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

        <div
          key={`pricedrops-rot-${rotationTick}`}
          className="grid grid-cols-2 md:grid-cols-3 gap-2.5 sm:gap-3.5 animate-rotate-in"
        >
          {priceDropsToday.map((deal) => {
            const matchStall = stalls.find(
              (s) => s.id === deal.cheapestStallId || deal.offers?.some((o) => o.stallId === s.id)
            );
            const matchVendor = matchStall
              ? vendors.find((v) => v.id === (matchStall.vendorId || matchStall.ownerId))
              : null;
            const dealTier = getVendorPlanTier(matchVendor || matchStall);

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
                  {dealTier !== 'free' && (
                    <span
                      className={`absolute top-1.5 left-1.5 inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[8px] font-black uppercase tracking-wider z-10 shadow-sm ${
                        dealTier === 'platinum'
                          ? 'bg-gradient-to-r from-slate-100 via-sky-100 to-indigo-100 text-slate-950 border border-white/80'
                          : dealTier === 'gold'
                          ? 'bg-[#FFC107] text-slate-950 border border-amber-200 font-extrabold'
                          : 'bg-slate-300 text-slate-900 border border-slate-200'
                      }`}
                    >
                      <Sparkles className="h-2 w-2" />
                      {dealTier.toUpperCase()}
                    </span>
                  )}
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

      {/* 5. Become a Vendor Onboarding Card */}
      <VendorOnboardingCard />
    </div>
  );
};
