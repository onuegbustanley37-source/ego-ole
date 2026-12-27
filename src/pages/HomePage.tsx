import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BadgeCheck,
  Bell,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileCheck2,
  MapPin,
  Megaphone,
  ShieldCheck,
  Store,
  Truck,
} from 'lucide-react';
import { useMarket } from '../context/MarketContext';
import { stallOffersDelivery } from '../lib/deliveryUtils';
import { SEHighlightsCarousel } from '../components/SEHighlightsCarousel';
import { EgoOleSplashLockup } from '../components/EgoOleSplashLockup';
import { HomePWAInstallBanner } from '../components/HomePWAInstallBanner';
import { resolveMarketCity, resolveMarketTown, SE_CITY_FILTERS, SE_STATES } from '../data/igboMarkets';
import {
  formatInDaysLabel,
  getCountdownToNextMarketDay,
  getLagosTodayParts,
  getMarketScheduleSummary,
  getOrderedMarketDaysTodayFirst,
  isMarketOpenOnDay,
} from '../lib/igboCalendar';
import {
  formatAdvertHref,
  formatLastUpdatedTime,
  formatNaira,
  getEffectiveStallLocationType,
  getLocalYmdDate,
  getStallDisplayLocation,
  getStallLocationBadgeText,
  getStoreDisplayInfo,
  isAdvertCurrentlyActive,
  isOnlineStall,
  isStallPubliclyVisible,
} from '../lib/utils';
import { computeVendorPlanStatus } from '../lib/vendorPlans';
import { isValidAdvertRow, normalizeAdvertRow, supabase } from '../lib/supabase';
import { type Advert, type SEState, type Stall, type StallLocationType } from '../types/market';
import { rankCheapestItems } from '../lib/cheapestEngine';
import { formatProductPriceDisplay, getEffectivePriceBounds } from '../lib/pricingUtils';
import {
  DEFAULT_MARKET_DAY_PICTURES,
  DEFAULT_TRENDING_MARKET_IMAGE,
  getDefaultCategoryImage,
  getTrendingItemImage,
  isVendorUploadedPhoto,
} from '../lib/trendingMedia';
import { MarketCoverVisual, MarketImage } from '../components/MarketImage';
import { VendorOnboardingCard } from '../components/VendorOnboardingCard';
import { getVendorTrustSummary } from '../lib/trustAndWallet';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';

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

function resolveStallPlanTier(
  stall: { vendorId?: string; ownerId?: string; plan?: string },
  vendors: Array<{ id: string; plan?: string; currentPlan?: string }>
): VendorPlanTier {
  const ownerVendor = vendors.find((v) => v.id === (stall.vendorId || stall.ownerId));
  if (ownerVendor && (ownerVendor.plan || ownerVendor.currentPlan)) {
    return getVendorPlanTier(ownerVendor);
  }
  return getVendorPlanTier(stall);
}

function rotateArray<T>(list: T[], offset: number): T[] {
  if (list.length <= 1) return list;
  const shift = ((offset % list.length) + list.length) % list.length;
  if (shift === 0) return list;
  return [...list.slice(shift), ...list.slice(0, shift)];
}

function selectPlanWeightedTopVendors<
  T extends {
    id: string;
    vendorId?: string;
    ownerId?: string;
    plan?: string;
    kycVerified?: boolean;
    salesCount?: number;
  }
>(
  pool: T[],
  vendors: Array<{ id: string; plan?: string; currentPlan?: string }>,
  tick: number,
  targetCount = 6
): T[] {
  if (pool.length <= targetCount) {
    const tierOrder: Record<VendorPlanTier, number> = { platinum: 4, gold: 3, silver: 2, free: 1 };
    return [...pool].sort(
      (a, b) =>
        tierOrder[resolveStallPlanTier(b, vendors)] - tierOrder[resolveStallPlanTier(a, vendors)]
    );
  }

  const sortInsideTier = (a: T, b: T) => {
    const verifiedDiff = (b.kycVerified ? 1 : 0) - (a.kycVerified ? 1 : 0);
    if (verifiedDiff !== 0) return verifiedDiff;
    const salesDiff = (b.salesCount || 0) - (a.salesCount || 0);
    if (salesDiff !== 0) return salesDiff;
    return a.id.localeCompare(b.id);
  };

  const buckets: Record<VendorPlanTier, T[]> = {
    platinum: [],
    gold: [],
    silver: [],
    free: [],
  };

  for (const s of pool) {
    buckets[resolveStallPlanTier(s, vendors)].push(s);
  }

  (Object.keys(buckets) as VendorPlanTier[]).forEach((k) => {
    buckets[k].sort(sortInsideTier);
  });

  // Rotate inside each plan tier so displayed 6 stalls periodically change while higher plans get much higher visibility
  const platRot = rotateArray(buckets.platinum, tick);
  const goldRot = rotateArray(buckets.gold, tick * 2);
  const silverRot = rotateArray(buckets.silver, tick * 2);
  const freeRot = rotateArray(buckets.free, tick);

  const chosen: T[] = [];
  const chosenIds = new Set<string>();
  const addFrom = (list: T[], limit: number) => {
    let added = 0;
    for (const item of list) {
      if (chosen.length >= targetCount || added >= limit) break;
      if (!chosenIds.has(item.id)) {
        chosen.push(item);
        chosenIds.add(item.id);
        added += 1;
      }
    }
  };

  // Higher plans claim first slots & appear in more cycles
  addFrom(platRot, tick % 2 === 0 ? 2 : 3);
  addFrom(goldRot, 2);
  if (tick % 3 !== 2) {
    addFrom(silverRot, 2);
    addFrom(freeRot, 1);
  } else {
    addFrom(silverRot, 1);
    addFrom(freeRot, 1);
  }

  // Fill any remaining slots up to targetCount in strict plan priority order
  if (chosen.length < targetCount) addFrom(platRot, targetCount);
  if (chosen.length < targetCount) addFrom(goldRot, targetCount);
  if (chosen.length < targetCount) addFrom(silverRot, targetCount);
  if (chosen.length < targetCount) addFrom(freeRot, targetCount);

  const tierPriority: Record<VendorPlanTier, number> = {
    platinum: 4,
    gold: 3,
    silver: 2,
    free: 1,
  };

  return chosen.sort(
    (a, b) =>
      tierPriority[resolveStallPlanTier(b, vendors)] -
      tierPriority[resolveStallPlanTier(a, vendors)]
  );
}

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
    orders,
    vendorKycRecords,
  } = useMarket();

  const [selectedMarketId, setSelectedMarketId] = useState<string>('All');
  const [stallLocationFilter, setStallLocationFilter] = useState<'all' | StallLocationType>('all');
  const [now, setNow] = useState(() => new Date());
  const [activeSlide, setActiveSlide] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [vendorRotationTick, setVendorRotationTick] = useState(0);
  const [priceRotationTick, setPriceRotationTick] = useState(0);
  const [showAllPriceDrops, setShowAllPriceDrops] = useState(false);
  const [lastUpdatedMs, setLastUpdatedMs] = useState(() => Date.now() - 2 * 60 * 1000);
  const mountTimeRef = useRef<number>(Date.now());
  const touchStartXRef = useRef<number | null>(null);
  const didSwipeRef = useRef(false);
  const bannerResumeTimerRef = useRef<NodeJS.Timeout | null>(null);

  const [supabaseApprovedAdverts, setSupabaseApprovedAdverts] = useState<Advert[]>([]);
  const [approvedFetchDone, setApprovedFetchDone] = useState(false);

  useEffect(() => {
    let active = true;
    const fetchApprovedHeroAdverts = async () => {
      try {
        const { data, error } = await supabase
          .from('adverts')
          .select('*')
          .eq('status', 'approved')
          .order('created_at', { ascending: false });
        if (error || !active) return;
        const rows = Array.isArray(data) ? (data as Record<string, unknown>[]) : [];
        setSupabaseApprovedAdverts(rows.filter(isValidAdvertRow).map(normalizeAdvertRow));
        setApprovedFetchDone(true);
      } catch {
        // fallback cleanly to Supabase-synced context adverts
      }
    };
    void fetchApprovedHeroAdverts();
    return () => {
      active = false;
    };
  }, [adverts]);

  const todayYmd = getLocalYmdDate(now);
  const activeHeroAdverts = useMemo(() => {
    const source = approvedFetchDone ? supabaseApprovedAdverts : adverts;
    return source.filter((ad) => isAdvertCurrentlyActive(ad, todayYmd));
  }, [approvedFetchDone, supabaseApprovedAdverts, adverts, todayYmd]);


  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const vendorTimer = window.setInterval(() => {
      setVendorRotationTick((t) => t + 1);
    }, 10000);
    const priceTimer = window.setInterval(() => {
      setPriceRotationTick((t) => t + 1);
    }, 5 * 60 * 1000);
    return () => {
      window.clearInterval(vendorTimer);
      window.clearInterval(priceTimer);
    };
  }, []);

  useEffect(() => {
    if (Date.now() - mountTimeRef.current > 4000) {
      setLastUpdatedMs(Date.now());
    }
  }, [markets.length, stallItems.length, prices.length, stalls.length]);

  const lagosToday = useMemo(() => getLagosTodayParts(now), [now]);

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
        .filter((s) => isStallPubliclyVisible(s))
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

  const visibleStalls = useMemo(
    () =>
      stalls.filter((s) => {
        if (!isStallPubliclyVisible(s)) return false;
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

  // Dynamic Price Drops Today: pulls directly from all vendor stall items with a price drop and rotates every 5 minutes
  const carouselPriceDeals = useMemo(() => {
    const activeStallMap = new Map(cityVisibleStalls.map((s) => [s.id, s]));
    const allStallMap = new Map(visibleStalls.map((s) => [s.id, s]));

    const tierPriority: Record<VendorPlanTier, number> = {
      platinum: 4,
      gold: 3,
      silver: 2,
      free: 1,
    };

    const buildProductEntries = (stallMap: Map<string, Stall>, onlyDrops: boolean) =>
      stallItems
        .filter((si) => {
          if (si.status !== 'active' || si.hiddenByAdmin || si.inStock === false) return false;
          const stall = stallMap.get(si.stallId);
          if (!stall) return false;
          const isTagSponsored = Boolean(
            si.tags?.some((t) => /\b(sponsored|advert|ad)\b/i.test(t)) ||
              /sponsored|advert/i.test(si.category) ||
              /^\[?sponsored\b/i.test(si.itemName.trim())
          );
          if (isTagSponsored) return false;
          const bounds = getEffectivePriceBounds(si);
          if (!bounds.hasValidPrice) return false;
          if (onlyDrops) {
            return si.previousPrice > bounds.minPrice && si.previousPrice > 0;
          }
          return true;
        })
        .map((si) => {
          const stall = stallMap.get(si.stallId)!;
          const ownerVendor = vendors.find((v) => v.id === (stall.vendorId || stall.ownerId));
          const dealTier = resolveStallPlanTier(stall, vendors);
          const bounds = getEffectivePriceBounds(si);
          const isSponsored = Boolean(
            si.tags?.some((t) => /\b(sponsored|advert|ad)\b/i.test(t)) ||
              /sponsored|advert/i.test(si.category) ||
              /^\[?sponsored\b/i.test(si.itemName.trim())
          );
          const hasDrop = !isSponsored && si.previousPrice > bounds.minPrice && si.previousPrice > 0;
          const dropPct = hasDrop
            ? Math.round(((si.previousPrice - bounds.minPrice) / si.previousPrice) * 100)
            : 0;
          const dealPhoto =
            (isVendorUploadedPhoto(si.photo) ? si.photo : '') ||
            si.photo ||
            si.extraPhotos?.[0] ||
            getDefaultCategoryImage(si.category);
          const dealPriceDisplay = formatProductPriceDisplay({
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

          return {
            key: si.id,
            isSponsored,
            externalHref: null as string | null,
            itemName: si.itemName,
            category: si.category,
            unit: si.unit,
            stallId: stall.id,
            stallSlug: stall.slug || stall.id,
            stallName: stall.stallName,
            vendorName: ownerVendor?.brandName || stall.vendorName,
            photo: dealPhoto,
            priceDisplay: dealPriceDisplay,
            previousPrice: si.previousPrice,
            minPrice: bounds.minPrice,
            pctChange: dropPct > 0 ? -dropPct : 0,
            hasDrop,
            dropPct,
            marketName: si.marketName || stall.marketName,
            tier: dealTier,
            tierWeight: tierPriority[dealTier],
            stallPhone: stall.phone || ownerVendor?.phone,
            updatedAtMs: si.updatedAtMs || 0,
            isVerifiedVendor: Boolean(trust.isVerified),
            trustLine: trust.trustLine,
          };
        })
        .filter((e) => !e.isSponsored);

    const cityDrops = buildProductEntries(activeStallMap, true);
    const cityAllProducts = cityDrops.length > 0 ? cityDrops : buildProductEntries(activeStallMap, false);
    const chosenList =
      cityAllProducts.length > 0
        ? cityAllProducts
        : buildProductEntries(allStallMap, false);
    const actualDrops = chosenList.sort((a, b) => {
      const recentDiff = b.updatedAtMs - a.updatedAtMs;
      if (Math.abs(recentDiff) > 60000) return recentDiff;
      if (b.dropPct !== a.dropPct) return b.dropPct - a.dropPct;
      return b.tierWeight - a.tierWeight;
    });

    if (actualDrops.length === 0) return [];

    // Interleave by stallId so discounted products from different vendor stalls circulate evenly
    const interleaveByStall = <T extends { stallId: string }>(list: T[]): T[] => {
      const queues = new Map<string, T[]>();
      for (const entry of list) {
        const q = queues.get(entry.stallId);
        if (q) q.push(entry);
        else queues.set(entry.stallId, [entry]);
      }
      const stallIds = Array.from(queues.keys());
      const out: T[] = [];
      let remaining = list.length;
      while (remaining > 0) {
        for (const sid of stallIds) {
          const q = queues.get(sid);
          if (q && q.length > 0) {
            out.push(q.shift()!);
            remaining -= 1;
          }
        }
      }
      return out;
    };

    const dropsSpread = interleaveByStall(actualDrops);
    const fiveMinsAgo = Date.now() - 5 * 60 * 1000;
    const freshlyUpdatedDrops = actualDrops.filter((d) => !d.isSponsored && d.updatedAtMs >= fiveMinsAgo);

    // Advance every 5 minutes so different vendor discounted items rotate into view automatically
    const rotationStep = dropsSpread.length > 8 ? 8 : Math.max(2, Math.floor(dropsSpread.length / 2));
    const rotatedDrops = rotateArray(dropsSpread, priceRotationTick * rotationStep);

    const orderedDrops: typeof actualDrops = [];
    const seenKeys = new Set<string>();

    // Reflect freshly updated vendor price drops immediately
    for (const fresh of freshlyUpdatedDrops) {
      if (!seenKeys.has(fresh.key)) {
        orderedDrops.push(fresh);
        seenKeys.add(fresh.key);
      }
    }
    for (const d of rotatedDrops) {
      if (!seenKeys.has(d.key)) {
        orderedDrops.push(d);
        seenKeys.add(d.key);
      }
    }

    // Live Market Prices shows ONLY products — Sponsored adverts live exclusively in Top Header Advert Banner
    return orderedDrops.filter((d) => !d.isSponsored);
  }, [
    cityVisibleStalls,
    visibleStalls,
    stallItems,
    vendors,
    vendorKycRecords,
    orders,
    priceRotationTick,
  ]);

  const newVendorsThisWeek = useMemo(() => {
    const customVendorCount = cityVisibleStalls.filter((s) => !s.id.startsWith('stall_')).length;
    const baseWeeklyCount = Math.min(cityVisibleStalls.length, 5);
    return Math.max(baseWeeklyCount, customVendorCount + baseWeeklyCount);
  }, [cityVisibleStalls]);

  // Exactly 6 vendor stalls on front page (3x2 desktop/tablet, 2x3 phone), rotating periodically weighted by vendor plan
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

    const pool =
      selectedCity !== 'All SE'
        ? matching
        : stallLocationFilter !== 'all'
          ? matching
          : matching.length > 0
            ? matching
            : baseStalls;

    if (pool.length === 0) return [];

    return selectPlanWeightedTopVendors(pool, vendors, vendorRotationTick, 6);
  }, [cityVisibleStalls, vendors, stallLocationFilter, selectedCity, selectedState, selectedLga, vendorRotationTick]);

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
        ? `${trendingDrop.shortName} in ${trendingDrop.state}`
        : 'Tomatoes in Enugu');

    const primaryTrendingDetail =
      customTrendingDesc ||
      (trendingDrop
        ? `Now ${formatNaira(trendingDrop.price)}/${trendingDrop.unit} at ${trendingDrop.marketName}.`
        : 'Track fresh produce and foodstuff prices across the Southeast.');

    const primaryTrendingImage =
      customTrendingImage ||
      getTrendingItemImage(
        customTrendingTitle || trendingDrop?.itemName || trendingDrop?.shortName || 'Tomatoes',
        trendingDrop?.photo
      );

    const secondaryTitle = secondaryTrendingDrop
      ? `${secondaryTrendingDrop.shortName} in ${secondaryTrendingDrop.state}`
      : 'White Yam in Ebonyi';

    const secondaryDetail = secondaryTrendingDrop
      ? `Now ${formatNaira(secondaryTrendingDrop.price)}/${secondaryTrendingDrop.unit} at ${secondaryTrendingDrop.marketName}.`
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
        kicker: 'LIVE MARKET PRICE',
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
        imageUrl:
          marketsOpenToday.find((m) => Boolean((m.image || m.imageUrl || '').trim()))?.image ||
          DEFAULT_TRENDING_MARKET_IMAGE,
        imageAlt: `${todayMarketDay} market day stalls Across South East`,
      },
      {
        id: 'cheapest-today',
        isSponsored: false as const,
        kicker: 'MARKET COMPARISON',
        headline: garriDeal
          ? `${garriDeal.itemName.split(' (')[0]} ${formatNaira(
              garriDeal.cheapestPrice
            )}/${garriDeal.unit}`
          : 'Live Garri, Yam & Tomato Prices',
        detail: garriDeal
          ? `Available at ${garriDeal.cheapestMarketName} (${garriDeal.cheapestState}).`
          : 'Compare trader prices Across South East.',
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
        cta: 'See live prices',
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
      ad: typeof activeHeroAdverts[number],
      slotIndex: number
    ) => {
      const sName = ad.businessName || ad.advertiserName;
      const sLocation = ad.sponsorLocation || 'Awka, Anambra State';
      const sDuration = ad.sponsorDuration || `${ad.planMonths || 1} Mo`;
      const sLink = formatAdvertHref(ad.linkOrWhatsapp);
      return {
        id: `sponsored-ad-${ad.id}-slot-${slotIndex}`,
        isSponsored: true as const,
        sponsor_name: sName,
        sponsor_location: sLocation,
        sponsor_duration: sDuration,
        sponsor_image: ad.imageUrl,
        sponsor_link: sLink,
        sponsorName: sName,
        sponsorLocation: sLocation,
        sponsorDuration: sDuration,
        kicker: 'SPONSORED',
        headline: sName,
        detail: ad.description?.trim() || 'Featured partner across South East markets.',
        cta: "I'm Interested",
        to: '/advertise',
        externalHref: sLink,
        imageUrl: ad.imageUrl,
        imageAlt: sName,
      };
    };

    const hasActiveAdverts = activeHeroAdverts.length > 0;

    // Only Admin-approved active adverts appear on hero digital display
    const combinedSlides: Array<
      typeof marketSlides[number] | ReturnType<typeof buildAdvertSlide>
    > = [];
    let adCursor = 0;

    marketSlides.forEach((slide, idx) => {
      combinedSlides.push(slide);
      if (hasActiveAdverts && idx % 2 === 0) {
        const ad = activeHeroAdverts[adCursor % activeHeroAdverts.length];
        adCursor += 1;
        combinedSlides.push(buildAdvertSlide(ad, adCursor));
      }
    });

    while (hasActiveAdverts && adCursor < activeHeroAdverts.length) {
      const ad = activeHeroAdverts[adCursor];
      adCursor += 1;
      combinedSlides.push(buildAdvertSlide(ad, adCursor));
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
    activeHeroAdverts,
  ]);

  const trendingSlideCount = bannerSlides.length;

  useEffect(() => {
    if (activeSlide >= trendingSlideCount && trendingSlideCount > 0) {
      setActiveSlide(0);
    }
  }, [activeSlide, trendingSlideCount]);

  const handleBannerInteractionStart = () => {
    if (bannerResumeTimerRef.current) {
      clearTimeout(bannerResumeTimerRef.current);
      bannerResumeTimerRef.current = null;
    }
    setIsPaused(true);
  };

  const handleBannerInteractionEnd = () => {
    if (bannerResumeTimerRef.current) {
      clearTimeout(bannerResumeTimerRef.current);
    }
    bannerResumeTimerRef.current = setTimeout(() => {
      setIsPaused(false);
      bannerResumeTimerRef.current = null;
    }, 10000);
  };

  useEffect(() => {
    return () => {
      if (bannerResumeTimerRef.current) {
        clearTimeout(bannerResumeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (isPaused || trendingSlideCount <= 1) return;
    const timer = window.setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % trendingSlideCount);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [isPaused, activeSlide, trendingSlideCount]);

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
    didSwipeRef.current = false;
    handleBannerInteractionStart();
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const startX = touchStartXRef.current;
    const endX = e.changedTouches[0]?.clientX ?? null;
    touchStartXRef.current = null;
    handleBannerInteractionEnd();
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
    <div className="w-full max-w-full overflow-x-hidden box-border space-y-4 sm:space-y-6 pt-2 pb-16 sm:pb-20">
      {/* Part 1: TOP HEADER - Compact Pronounced Big Logo Hero Showcase with Smooth Animations */}
      <section className="ego-hero-container mx-auto max-w-7xl px-2.5 sm:px-6">
        <style>{`
          @keyframes egoFloatAndGlow {
            0%, 100% {
              transform: translateY(0px);
              filter: drop-shadow(0 0 12px rgba(212,175,55,0.45));
            }
            50% {
              transform: translateY(-4px);
              filter: drop-shadow(0 0 20px rgba(212,175,55,0.65));
            }
          }
          @keyframes egoRingRotate {
            from { transform: rotate(0deg); }
            to { transform: rotate(360deg); }
          }
          @keyframes egoZoomInBounce {
            0% { transform: scale(0.4); opacity: 0; }
            60% { transform: scale(1.08); opacity: 1; }
            80% { transform: scale(0.95); }
            100% { transform: scale(1); opacity: 1; }
          }
          @keyframes egoSlideUpFade {
            0% { transform: translateY(20px); opacity: 0; }
            100% { transform: translateY(0); opacity: 1; }
          }
          @keyframes egoShineSweep {
            0% { background-position: -200% 0; }
            100% { background-position: 200% 0; }
          }
          @keyframes egoFadeLine {
            0% { opacity: 0; transform: translateY(10px); }
            100% { opacity: 1; transform: translateY(0); }
          }
          @keyframes egoButtonPulse {
            0%, 100% { transform: scale(1); box-shadow: 0 0 0 rgba(212,175,55,0); }
            50% { transform: scale(1.03); box-shadow: 0 0 16px rgba(212,175,55,0.4); }
          }
          .animate-ego-logo {
            animation: egoZoomInBounce 0.9s cubic-bezier(0.175, 0.885, 0.32, 1.275) forwards, egoFloatAndGlow 4s ease-in-out 0.9s infinite;
            filter: drop-shadow(0 0 14px rgba(212,175,55,0.45));
          }
          .animate-ego-ring {
            animation: egoRingRotate 14s linear infinite;
          }
          .animate-ego-title {
            animation: egoSlideUpFade 0.7s ease-out 0.2s forwards;
            opacity: 0;
          }
          .animate-ego-ole {
            background: linear-gradient(90deg, #D4AF37 0%, #FFF5CC 35%, #D4AF37 70%, #997A15 100%);
            background-size: 200% auto;
            color: transparent;
            -webkit-background-clip: text;
            background-clip: text;
            animation: egoSlideUpFade 0.7s ease-out 0.3s forwards, egoShineSweep 3s linear infinite;
            opacity: 0;
          }
          .animate-ego-tagline {
            animation: egoFadeLine 0.7s ease-out 0.4s forwards;
            opacity: 0;
          }
          .animate-ego-desc {
            animation: egoFadeLine 0.7s ease-out 0.55s forwards;
            opacity: 0;
          }
          .animate-ego-slogan {
            animation: egoZoomInBounce 0.6s cubic-bezier(0.175, 0.885, 0.32, 1.275) 0.7s forwards;
            opacity: 0;
          }
          .animate-ego-footer {
            animation: egoFadeLine 0.7s ease-out 0.85s forwards;
            opacity: 0;
          }
          .animate-ego-browse-pulse {
            animation: egoButtonPulse 4s ease-in-out infinite;
          }
          .font-ego-playfair {
            font-family: 'Playfair Display', Georgia, serif;
            font-style: italic;
          }
          .font-ego-poppins {
            font-family: 'Poppins', system-ui, sans-serif;
            font-style: italic;
          }
        `}</style>

        {/* Small daily date bar above hero box (outside hero) */}
        <div className="mb-1.5 flex items-center justify-start px-1 text-[10px] sm:text-xs font-semibold text-[#666666] dark:text-[#D4AF37]/85">
          <span className="whitespace-nowrap">{lagosToday.formattedDate}</span>
        </div>

        <div className="rounded-2xl overflow-hidden py-3.5 px-4 sm:py-5 sm:px-6 bg-[#0F0F0F] border-2 border-[#D4AF37] text-[#FFFFFF] shadow-xl flex flex-col items-center text-center">
          {/* 1. Sharp Original EGO OLE Logo + Readable Tagline */}
          <EgoOleSplashLockup variant="hero" />

          {/* 2. Main white headline */}
          <p className="text-xs sm:text-sm font-semibold text-[#FFFFFF] mt-2 sm:mt-2.5 animate-ego-desc">
            Live Market Prices Across All Markets in South East
          </p>

          {/* 3. Small compact equal yellow pills (#FFD84D + black bold text) */}
          <div className="flex items-center justify-center gap-1.5 mt-2 flex-nowrap">
            {['EKE', 'ORIE', 'AFOR', 'NKWO'].map((day) => (
              <span
                key={day}
                className="px-2 py-0.5 rounded-full bg-[#FFD84D] text-[#0A0A0A] text-[9px] sm:text-[10px] font-bold leading-tight tracking-wider uppercase whitespace-nowrap"
              >
                {day}
              </span>
            ))}
          </div>

          {/* 4. Single clear button */}
          <Button
            asChild
            size="sm"
            className="mt-2.5 sm:mt-3 h-9 px-5 rounded-full bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#FFD84D] font-extrabold text-xs sm:text-sm tracking-wide shadow-md animate-ego-browse-pulse"
          >
            <Link to="/markets">Browse Markets →</Link>
          </Button>
        </div>

        {/* Compact Prominent Gold App Install Banner (visible without scrolling, auto-hides when installed) */}
        <HomePWAInstallBanner />

        {/* Big-Brand Architectural Trust Bar Directly Under Hero Card */}
        <div
          aria-label="Shop Safe. Shop Ego Ole."
          className="mt-2.5 sm:mt-3.5 w-full rounded-xl border border-[#0A0A0A]/12 dark:border-[#D4AF37]/30 bg-[#FFFFFF] dark:bg-[#0E0E0E] shadow-[0_2px_14px_rgba(10,10,10,0.04)] dark:shadow-none overflow-hidden"
        >
          <div className="flex flex-col lg:flex-row lg:items-stretch">
            {/* Left Brand Anchor Seal */}
            <div className="bg-[#0A0A0A] text-[#FFFFFF] px-4 py-3 sm:px-5 sm:py-3.5 lg:w-[295px] xl:w-[325px] shrink-0 flex items-center gap-3 border-b lg:border-b-0 lg:border-r border-[#D4AF37]/30">
              <div className="h-9 w-9 rounded-lg bg-[#D4AF37]/12 border border-[#D4AF37]/45 flex items-center justify-center shrink-0">
                <ShieldCheck className="h-4.5 w-4.5 text-[#D4AF37]" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="font-display text-[15px] sm:text-base font-bold tracking-tight text-[#FFFFFF] leading-tight whitespace-nowrap truncate">
                  Shop Safe.{' '}
                  <span className="text-[#D4AF37]">Shop Ego Ole.</span>
                </p>
                <p className="text-[11px] font-medium text-[#D4D4D4] leading-snug truncate mt-0.5">
                  Buyer-protected South-East trading
                </p>
              </div>
            </div>

            {/* Right 4-Pillar Trust Strip (Hairline Architectural Grid) */}
            <div className="grid grid-cols-2 md:grid-cols-4 flex-1 gap-px bg-[#0A0A0A]/10 dark:bg-[#FFFFFF]/10">
              <Link
                to="/refund-policy"
                className="group bg-[#FFFFFF] dark:bg-[#0E0E0E] hover:bg-[#FAF7EE] dark:hover:bg-[#161616] transition-colors duration-150 px-3.5 py-3 sm:px-4 sm:py-3.5 flex items-center gap-3 min-h-[56px] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#D4AF37]"
              >
                <span className="h-8 w-8 rounded-lg bg-[#FAF5E4] dark:bg-[#D4AF37]/10 border border-[#D4AF37]/35 flex items-center justify-center shrink-0">
                  <ShieldCheck className="h-4 w-4 text-[#9A6F09] dark:text-[#D4AF37]" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block text-xs sm:text-[13px] font-bold text-[#0A0A0A] dark:text-[#FFFFFF] group-hover:text-[#8A6207] dark:group-hover:text-[#D4AF37] transition-colors duration-150 leading-tight whitespace-nowrap truncate">
                    Safe Pay Escrow
                  </span>
                  <span className="block text-[11px] text-[#525252] dark:text-[#A3A3A3] leading-snug truncate mt-0.5">
                    Protected until delivery
                  </span>
                </span>
              </Link>

              <Link
                to="/verify"
                className="group bg-[#FFFFFF] dark:bg-[#0E0E0E] hover:bg-[#FAF7EE] dark:hover:bg-[#161616] transition-colors duration-150 px-3.5 py-3 sm:px-4 sm:py-3.5 flex items-center gap-3 min-h-[56px] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#D4AF37]"
              >
                <span className="h-8 w-8 rounded-lg bg-[#FAF5E4] dark:bg-[#D4AF37]/10 border border-[#D4AF37]/35 flex items-center justify-center shrink-0">
                  <FileCheck2 className="h-4 w-4 text-[#9A6F09] dark:text-[#D4AF37]" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block text-xs sm:text-[13px] font-bold text-[#0A0A0A] dark:text-[#FFFFFF] group-hover:text-[#8A6207] dark:group-hover:text-[#D4AF37] transition-colors duration-150 leading-tight whitespace-nowrap truncate">
                    Verify Receipt
                  </span>
                  <span className="block text-[11px] text-[#525252] dark:text-[#A3A3A3] leading-snug truncate mt-0.5">
                    Instant anti-fake check
                  </span>
                </span>
              </Link>

              <Link
                to="/stalls"
                className="group bg-[#FFFFFF] dark:bg-[#0E0E0E] hover:bg-[#FAF7EE] dark:hover:bg-[#161616] transition-colors duration-150 px-3.5 py-3 sm:px-4 sm:py-3.5 flex items-center gap-3 min-h-[56px] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#D4AF37]"
              >
                <span className="h-8 w-8 rounded-lg bg-[#F0FDF4] dark:bg-[#16A34A]/10 border border-[#16A34A]/30 flex items-center justify-center shrink-0">
                  <BadgeCheck className="h-4 w-4 text-[#15803D] dark:text-[#4ADE80]" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block text-xs sm:text-[13px] font-bold text-[#0A0A0A] dark:text-[#FFFFFF] group-hover:text-[#15803D] dark:group-hover:text-[#4ADE80] transition-colors duration-150 leading-tight whitespace-nowrap truncate">
                    Verified Traders
                  </span>
                  <span className="block text-[11px] text-[#525252] dark:text-[#A3A3A3] leading-snug truncate mt-0.5">
                    Approved market stalls
                  </span>
                </span>
              </Link>

              <Link
                to="/prices"
                className="group bg-[#FFFFFF] dark:bg-[#0E0E0E] hover:bg-[#FAF7EE] dark:hover:bg-[#161616] transition-colors duration-150 px-3.5 py-3 sm:px-4 sm:py-3.5 flex items-center gap-3 min-h-[56px] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#D4AF37]"
              >
                <span className="h-8 w-8 rounded-lg bg-[#FAF5E4] dark:bg-[#D4AF37]/10 border border-[#D4AF37]/35 flex items-center justify-center shrink-0">
                  <MapPin className="h-4 w-4 text-[#9A6F09] dark:text-[#D4AF37]" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block text-xs sm:text-[13px] font-bold text-[#0A0A0A] dark:text-[#FFFFFF] group-hover:text-[#8A6207] dark:group-hover:text-[#D4AF37] transition-colors duration-150 leading-tight whitespace-nowrap truncate">
                    5 SE States Live
                  </span>
                  <span className="block text-[11px] text-[#525252] dark:text-[#A3A3A3] leading-snug truncate mt-0.5">
                    Eke · Orie · Afor · Nkwo
                  </span>
                </span>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Part 2: TRENDING HEADER & APPROVED SPONSORED DIGITAL DISPLAY (Fade In / Out Dissolve - NO Hard Slide) */}
      <section className="mx-auto max-w-7xl px-3 sm:px-6 space-y-2.5">
        {/* Top Progress Bar */}
        <div className="w-full bg-[#333333]/30 dark:bg-[#333333] h-1 rounded-full overflow-hidden">
          <div
            className="bg-[#D4AF37] h-full transition-all duration-300 ease-linear"
            style={{
              width: isPaused ? '0%' : `${((activeSlide + 1) / bannerSlides.length) * 100}%`,
            }}
          />
        </div>

        {(() => {
          const activeBannerSlide = bannerSlides[activeSlide] as any;
          const isSponsoredActive = Boolean(activeBannerSlide && activeBannerSlide.isSponsored);
          return (
            <div className="mb-5">
              {/* Separate Sponsored Bar OUTSIDE the image, directly ABOVE the carousel image (Hidden completely for non-sponsored slides) */}
              {isSponsoredActive && (
                <div
                  data-testid="external-sponsored-bar"
                  className="w-full rounded-t-[20px] bg-[#0A0A0A] border border-b-0 border-[#333333] px-4 py-2 flex items-center justify-between gap-2 text-[11px] sm:text-xs font-bold text-[#FFFFFF]"
                >
                  <div className="flex items-center gap-1.5 min-w-0 truncate text-[#FFFFFF]">
                    <span className="uppercase tracking-wider font-extrabold text-[#D4AF37] shrink-0">
                      SPONSORED
                    </span>
                    <span className="text-[#FFFFFF]/70 shrink-0">•</span>
                    <span className="truncate text-[#FFFFFF]">
                      {activeBannerSlide.sponsor_name || activeBannerSlide.sponsorName || activeBannerSlide.headline}
                    </span>
                    <span className="text-[#FFFFFF]/70 shrink-0">•</span>
                    <span className="truncate text-[#FFFFFF]/90 font-medium">
                      {activeBannerSlide.sponsor_location || activeBannerSlide.sponsorLocation || 'Awka, Anambra State'}
                    </span>
                  </div>
                  {(activeBannerSlide.sponsor_duration || activeBannerSlide.sponsorDuration) && (
                    <span className="shrink-0 text-[10px] font-mono text-[#FFFFFF]/75">
                      {activeBannerSlide.sponsor_duration || activeBannerSlide.sponsorDuration}
                    </span>
                  )}
                </div>
              )}

              <div
                data-testid="hero-banner-card"
                className={`ego-banner-card relative w-full min-h-[260px] sm:min-h-[340px] md:min-h-[400px] overflow-hidden border border-[#0A0A0A]/20 dark:border-[#333333] bg-[#0A0A0A] text-[#FFFFFF] shadow-lg ${
                  isSponsoredActive ? 'rounded-b-[24px] rounded-t-none' : 'rounded-[24px]'
                }`}
                onMouseEnter={handleBannerInteractionStart}
                onMouseLeave={handleBannerInteractionEnd}
                onTouchStart={handleTouchStart}
                onTouchEnd={handleTouchEnd}
              >
                <div className="relative h-full min-h-[260px] sm:min-h-[340px] md:min-h-[400px] w-full overflow-hidden">
                  {bannerSlides.map((slide, index) => {
                    const isActive = index === activeSlide;
                    const extHref = (slide as any).externalHref;

                    const slideInner = slide.isSponsored ? (
                      /* Approved Sponsored Advert Digital Display: 100% clean full-width advert image, ZERO overlays on any corner */
                      <div className="relative h-full w-full overflow-hidden bg-[#0A0A0A]">
                        <img
                          src={slide.imageUrl}
                          alt={slide.imageAlt}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-contain"
                        />
                      </div>
                    ) : (
                /* Standard Market Trending Slide with readable bottom-left overlay */
                <div className="relative flex items-end h-full w-full">
                  <img
                    src={slide.imageUrl}
                    alt={slide.imageAlt}
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-[linear-gradient(to_top,rgba(0,0,0,0.92)_0%,rgba(0,0,0,0.68)_34%,rgba(0,0,0,0.12)_65%,rgba(0,0,0,0)_100%)] pointer-events-none"
                  />
                  <div className="relative z-20 w-full pl-3.5 pr-[96px] pb-3 pt-2 sm:pl-5 sm:pr-[112px] sm:pb-4 sm:pt-3 flex flex-col gap-0.5 sm:gap-1">
                    <p className="text-[9px] sm:text-[11px] font-mono font-extrabold uppercase tracking-[1px] text-[#D4AF37] leading-none m-0">
                      {slide.kicker}
                    </p>
                    <h2 className="text-sm sm:text-xl font-extrabold text-[#FFFFFF] leading-tight m-0 line-clamp-1">
                      {slide.headline}
                    </h2>
                    <p className="text-[11px] sm:text-[13px] text-[#F5F5F5] leading-tight m-0 line-clamp-1">
                      {slide.detail}
                    </p>
                    <span className="inline-flex items-center gap-1 text-[11px] sm:text-xs font-extrabold text-[#FFFFFF] leading-none mt-0.5">
                      {slide.cta}
                      <ArrowRight className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                    </span>
                  </div>
                </div>
              );

              const wrapperClass = `absolute inset-0 h-full w-full transition-opacity duration-1000 ease-in-out motion-reduce:transition-none ${
                isActive ? 'opacity-100 z-10 pointer-events-auto' : 'opacity-0 z-0 pointer-events-none'
              }`;

              if (extHref) {
                return (
                  <a
                    key={slide.id}
                    href={extHref}
                    target="_blank"
                    rel="noreferrer"
                    aria-hidden={!isActive}
                    tabIndex={isActive ? 0 : -1}
                    onClick={(e) => {
                      if (didSwipeRef.current) {
                        e.preventDefault();
                        didSwipeRef.current = false;
                      }
                    }}
                    className={wrapperClass}
                  >
                    {slideInner}
                  </a>
                );
              }

              return (
                <Link
                  key={slide.id}
                  to={slide.to}
                  aria-hidden={!isActive}
                  tabIndex={isActive ? 0 : -1}
                  onClick={(e) => {
                    if (didSwipeRef.current) {
                      e.preventDefault();
                      didSwipeRef.current = false;
                    }
                  }}
                  className={wrapperClass}
                >
                  {slideInner}
                </Link>
              );
            })}
          </div>

          </div>
            </div>
          );
        })()}

        {/* Centered Pagination Dots Below Advert / Hero Banner Image */}
        <div
          className="flex items-center justify-center gap-2 py-1"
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
              onClick={() => {
                handleBannerInteractionStart();
                setActiveSlide(index);
                handleBannerInteractionEnd();
              }}
              className="p-1 cursor-pointer"
            >
              <span
                className={`block h-2 rounded-full transition-all duration-300 ${
                  index === activeSlide ? 'w-6 bg-[#D4AF37]' : 'w-2 bg-[#666666]/60 dark:bg-[#FFFFFF]/40'
                }`}
              />
            </button>
          ))}
        </div>

        {/* Advertise Here CTA — directly under the advert banner and carousel dots, before Markets / Set Alerts */}
        <div className="mt-2.5">
          <Link
            to="/advertise"
            className="w-full flex items-center justify-between gap-3 rounded-xl border border-[#D4AF37]/70 bg-[#0A0A0A] hover:bg-[#161616] hover:border-[#D4AF37] px-3.5 py-2.5 text-[#FFFFFF] shadow-sm transition-colors"
          >
            <span className="flex items-center gap-2 min-w-0">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#D4AF37]/15 border border-[#D4AF37]/50 text-[#D4AF37] shrink-0">
                <Megaphone className="h-3.5 w-3.5" />
              </span>
              <span className="text-xs sm:text-sm font-extrabold text-[#D4AF37] truncate">
                Advertise Here on EGO OLE
              </span>
            </span>
            <span className="inline-flex items-center gap-1 rounded-lg bg-[#D4AF37] px-2.5 py-1 text-[11px] font-extrabold text-[#0A0A0A] whitespace-nowrap shrink-0">
              Book Space
              <ArrowRight className="h-3 w-3" />
            </span>
          </Link>
        </div>

        {/* Quick Action Row: 2x2 grid on mobile, horizontal row on sm+ */}
        <div className="grid grid-cols-2 sm:flex sm:flex-row items-center gap-2 mt-3.5">
          <Link
            to="/markets"
            className="inline-flex items-center justify-center gap-1.5 h-9 sm:h-8 px-3 rounded-lg bg-[#D4AF37] text-[#0A0A0A] text-xs font-extrabold whitespace-nowrap shrink-0 w-full sm:w-auto"
          >
            <Calendar className="h-3.5 w-3.5" />
            Markets
          </Link>
          <button
            type="button"
            onClick={() => setAlertsDrawerOpen(true)}
            className="inline-flex items-center justify-center gap-1.5 h-9 sm:h-8 px-3 rounded-lg border border-[#333333]/25 dark:border-[#333333] bg-[#F5F5F5] dark:bg-[#161616] text-[#0A0A0A] dark:text-[#FFFFFF] text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer w-full sm:w-auto"
          >
            <Bell className="h-3.5 w-3.5 text-[#D4AF37]" />
            Set Alerts
          </button>
          <Link
            to="/vendor/dashboard"
            className="inline-flex items-center justify-center gap-1.5 h-9 sm:h-8 px-3 rounded-lg border border-[#333333]/25 dark:border-[#333333] bg-[#F5F5F5] dark:bg-[#161616] text-[#0A0A0A] dark:text-[#FFFFFF] text-xs font-bold whitespace-nowrap shrink-0 w-full sm:w-auto"
          >
            <Store className="h-3.5 w-3.5 text-[#D4AF37]" />
            My Stall
          </Link>
          <a
            href="#become-a-vendor"
            className="inline-flex items-center justify-center gap-1.5 h-9 sm:h-8 px-3 rounded-lg bg-gradient-to-r from-[#C9A227] to-[#16A34A] text-[#FFFFFF] text-xs font-extrabold whitespace-nowrap shrink-0 w-full sm:w-auto"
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
            <MapPin className="h-4 w-4 text-[#D4AF37] shrink-0" />
            <h2 className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-[#0A0A0A] dark:text-[#FFFFFF]">
              {selectedCity === 'All SE' ? 'Live Prices Across South East' : `${selectedCity} Markets & Live Prices`}
            </h2>
          </div>
          <Link
            to="/markets"
            className="text-xs font-extrabold text-[#D4AF37] hover:underline whitespace-nowrap shrink-0"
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
                    ? 'bg-[#D4AF37] text-[#0A0A0A] border-[#D4AF37] shadow-sm'
                    : 'bg-[#FFFFFF] dark:bg-[#111111] text-[#0A0A0A] dark:text-[#FFFFFF] border-[#333333]/25 dark:border-[#333333] hover:border-[#D4AF37]'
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
            className="h-9 rounded-xl border border-[#333333]/30 dark:border-[#D4AF37]/40 bg-[#FFFFFF] dark:bg-[#111111] px-3 text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF] focus:outline-none focus:border-[#D4AF37]"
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
            className="h-9 rounded-xl border border-[#333333]/30 dark:border-[#D4AF37]/40 bg-[#FFFFFF] dark:bg-[#111111] px-3 text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF] focus:outline-none focus:border-[#D4AF37]"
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
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D4AF37]/50 bg-[#F5F5F5] dark:bg-[#161616] text-[11px] font-bold text-[#0A0A0A] dark:text-[#FFFFFF] hover:border-[#D4AF37] hover:text-[#D4AF37] whitespace-nowrap shrink-0 transition-colors"
              >
                <span className="font-mono text-[10px] font-extrabold text-[#D4AF37]">
                  {mkt.marketDay.toUpperCase()}
                </span>
                <span>{mkt.name}</span>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* 2. Markets: Today's Market Day FIRST + 4-Day Cycle */}
      <section className="mx-auto max-w-7xl px-3 sm:px-6 space-y-2.5">
        {(() => {
          const orderedDays = getOrderedMarketDaysTodayFirst(now);

          return (
            <>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base sm:text-xl font-extrabold tracking-tight text-[#0A0A0A] dark:text-[#FFFFFF]">
                  Markets
                </h2>
                <Link
                  to="/markets"
                  className="text-xs font-extrabold text-[#D4AF37] hover:underline whitespace-nowrap shrink-0"
                >
                  See All →
                </Link>
              </div>

              <div className="flex overflow-x-auto snap-x snap-mandatory gap-2.5 pb-1 lg:grid lg:grid-cols-4 lg:gap-3 lg:overflow-visible">
                {orderedDays.map((day) => {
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
                      className={`relative overflow-hidden min-w-[186px] w-[52vw] max-w-[235px] lg:w-auto lg:min-w-0 lg:max-w-none shrink-0 snap-start min-h-[168px] sm:min-h-[186px] p-3 flex flex-col justify-between gap-2 bg-[#0A0A0A] transition-all ${
                        isToday
                          ? 'border-2 border-[#16A34A] shadow-[0_0_24px_rgba(22,163,74,0.45)] ring-2 ring-[#16A34A]/35'
                          : 'border border-[#333333]/70 opacity-75 hover:opacity-95 grayscale-[35%]'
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
                        className="absolute inset-0 bg-gradient-to-t from-[#0A0A0A]/95 via-[#0A0A0A]/70 to-[#0A0A0A]/30"
                      />

                      {/* Top Header: Market Day Name + SELLING TODAY or In X Days */}
                      <div className="relative z-10 flex items-center justify-between gap-1.5">
                        <span className="text-base sm:text-lg font-extrabold tracking-tight text-[#FFFFFF]">
                          {day}
                        </span>
                        {isToday ? (
                          <span className="rounded bg-[#16A34A] border border-[#D4AF37] px-1.5 py-0.5 text-[9px] font-mono font-extrabold text-[#FFFFFF] whitespace-nowrap">
                            ● SELLING TODAY
                          </span>
                        ) : (
                          <span className="rounded bg-[#1F2937]/90 border border-[#4B5563] px-1.5 py-0.5 text-[9px] font-mono font-bold text-[#D1D5DB] whitespace-nowrap">
                            {formatInDaysLabel(cd.daysUntil)}
                          </span>
                        )}
                      </div>

                      {/* Bottom Details + Actions */}
                      <div className="relative z-10 mt-auto pt-3 space-y-1.5">
                        <p className="text-[11px] font-semibold text-[#F5F5F5] truncate">
                          {dayMarketCount} {day} {dayMarketCount === 1 ? 'market' : 'markets'}{' '}
                          {selectedCity !== 'All SE'
                            ? `in ${selectedCity}`
                            : selectedState === 'All'
                              ? 'Across South East'
                              : `in ${selectedState}`}
                        </p>
                        {isToday ? (
                          <p className="text-[10px] sm:text-[11px] font-extrabold text-[#4ADE80] truncate">
                            Open Now - Traders are selling
                          </p>
                        ) : (
                          <p className="font-mono tabular-nums text-[10px] font-semibold text-[#9CA3AF] truncate">
                            Next: {String(cd.days).padStart(2, '0')}d : {String(cd.hours).padStart(2, '0')}h :{' '}
                            {String(cd.minutes).padStart(2, '0')}m : {String(cd.seconds).padStart(2, '0')}s
                          </p>
                        )}

                        <div className="flex items-center justify-between gap-1.5 pt-1.5 border-t border-[#FFFFFF]/20">
                          {isToday ? (
                            <Link
                              to={`/markets?day=${day}`}
                              className="inline-flex flex-1 items-center justify-center rounded-md h-7 px-2.5 text-[10px] font-extrabold bg-[#16A34A] text-[#FFFFFF] border border-[#D4AF37]/80 hover:bg-[#15803D] whitespace-nowrap"
                            >
                              Shop Now - Selling Today
                            </Link>
                          ) : (
                            <>
                              <Link
                                to={`/markets?day=${day}`}
                                className="inline-flex items-center justify-center rounded-md h-7 px-2 text-[10px] font-bold bg-[#1F2937] text-[#E5E7EB] border border-[#4B5563] hover:bg-[#374151] whitespace-nowrap"
                              >
                                See markets
                              </Link>
                              <button
                                type="button"
                                onClick={() => toggleMarketDaySubscription(day)}
                                className={`inline-flex items-center justify-center gap-1 rounded-md h-7 px-2 text-[10px] font-bold transition-colors cursor-pointer shrink-0 ${
                                  subscribed
                                    ? 'bg-[#25D366] text-[#0A0A0A]'
                                    : 'bg-[#374151] text-[#E5E7EB] border border-[#4B5563] hover:bg-[#4B5563]'
                                }`}
                              >
                                {subscribed ? <Check className="h-3 w-3" /> : 'Notify Me'}
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </Card>
                  );
                })}
              </div>
            </>
          );
        })()}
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
              className="text-xs font-extrabold text-[#D4AF37] hover:underline"
            >
              See All ({marketsOpenToday.length}) →
            </Link>
          </div>

          {(() => {
            const sched = getMarketScheduleSummary(featuredTodayMarket, now);
            const mTown = featuredTodayMarket.town || resolveMarketTown(featuredTodayMarket);
            const isNotifying = userNotificationPrefs.notifyMarketIds.includes(
              featuredTodayMarket.id
            );

            return (
              <Card
                className={`p-3 sm:p-4 flex flex-row items-stretch gap-3 sm:gap-5 ${
                  sched.isOpenToday
                    ? 'border-2 border-[#16A34A] shadow-[0_0_20px_rgba(22,163,74,0.28)]'
                    : 'border border-[#333333]/60 opacity-85'
                }`}
              >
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
                    {sched.isOpenToday ? (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center rounded-md bg-[#16A34A] border border-[#D4AF37] px-2 py-0.5 text-[10px] sm:text-xs font-extrabold text-white">
                          ● SELLING TODAY
                        </span>
                        <span className="text-[10px] sm:text-xs font-bold text-[#15803D] dark:text-[#4ADE80]">
                          {sched.isDaily ? 'EVERYDAY' : sched.todayDay.toUpperCase()} • {mTown} •{' '}
                          {featuredTodayMarket.state}
                        </span>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center rounded-md bg-[#374151] px-2 py-0.5 text-[10px] sm:text-xs font-extrabold text-[#E5E7EB]">
                          {sched.inDaysLabel} · Opens {sched.nextDay.toUpperCase()}
                        </span>
                        <span className="text-[10px] sm:text-xs font-bold text-[#666666] dark:text-neutral-400">
                          NEXT: {sched.nextDateFormatted}
                        </span>
                      </div>
                    )}

                    <Link
                      to={`/market/${featuredTodayMarket.id}`}
                      className="block text-base sm:text-xl font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] hover:text-[#16A34A] leading-snug line-clamp-2"
                    >
                      {featuredTodayMarket.name}
                    </Link>

                    {sched.isOpenToday && (
                      <p className="text-xs font-extrabold text-[#15803D] dark:text-[#4ADE80]">
                        Open Now - Traders are selling
                      </p>
                    )}

                    <p className="text-xs sm:text-sm text-[#666666] dark:text-neutral-400 flex items-center gap-1.5 min-w-0">
                      <MapPin className="h-3.5 w-3.5 text-[#D4AF37] shrink-0" />
                      <span className="truncate">
                        {mTown}, {featuredTodayMarket.lga} · {featuredTodayMarket.state}{featuredTodayMarket.address ? ` · ${featuredTodayMarket.address}` : ''}
                      </span>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {!sched.isOpenToday ? (
                      <>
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
                              : 'bg-[#374151] text-[#E5E7EB] border border-[#4B5563] hover:bg-[#4B5563]'
                          }`}
                        >
                          <Bell className="h-3.5 w-3.5" />
                          <span>{isNotifying ? 'Notifying' : 'Notify Me'}</span>
                        </button>
                        <Button asChild size="sm" variant="outline" className="h-9 px-3.5 text-xs font-extrabold">
                          <Link to={`/market/${featuredTodayMarket.id}`}>
                            See Market →
                          </Link>
                        </Button>
                      </>
                    ) : (
                      <Button
                        asChild
                        size="sm"
                        className="h-9 px-4 text-xs font-extrabold bg-[#16A34A] hover:bg-[#15803D] text-white border border-[#D4AF37]"
                      >
                        <Link to={`/market/${featuredTodayMarket.id}`}>
                          Shop Now - Selling Today →
                        </Link>
                      </Button>
                    )}
                  </div>
                </div>
              </Card>
            );
          })()}
        </section>
      )}

      {/* 5. Top Vendors: 6 Stalls (3x2 Desktop/Tablet, 2x3 Phone) - Compact Shorter Cards, Plan-Weighted Rotation */}
      <section className="mx-auto max-w-7xl px-3 sm:px-6 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base sm:text-xl font-extrabold tracking-tight text-[#0A0A0A] dark:text-[#FFFFFF]">
              {selectedCity !== 'All SE' ? `Vendors in ${selectedCity}` : 'Top Vendors Across South East'}
            </h2>
            <p className="text-[11px] sm:text-xs text-[#333333] dark:text-[#F5F5F5]">
              Featured stalls across South East · direct WhatsApp order
            </p>
          </div>
          <Button asChild size="sm" className="h-8 px-3 text-xs font-extrabold shrink-0">
            <Link to="/stalls">See All ({cityVisibleStalls.length})</Link>
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 pb-0.5">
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
                  ? 'bg-[#D4AF37] text-[#0A0A0A]'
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
          <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5 sm:gap-4">
            {topVendors.map((stall) => {
              const activeStallProducts = stallItems.filter(
                (si) => si.stallId === stall.id && si.status === 'active' && !si.hiddenByAdmin
              );
              const count = activeStallProducts.length;
              let startingPrice: number | null = null;
              for (const prod of activeStallProducts) {
                const bounds = getEffectivePriceBounds(prod);
                if (bounds.hasValidPrice && (startingPrice === null || bounds.minPrice < startingPrice)) {
                  startingPrice = bounds.minPrice;
                }
              }

              const safeCover = stall.pictureHidden ? '' : stall.image;

              return (
                <Card
                  key={stall.id}
                  className="w-full overflow-hidden flex flex-col justify-between border-2 border-[#D4AF37]/35 hover:border-[#D4AF37] bg-[#FFFFFF] dark:bg-[#111111] shadow-md transition-colors"
                >
                  <Link to={`/stall/${stall.slug || stall.id}`} className="block group">
                    <div className="relative w-full overflow-hidden bg-[#FFFFFF] flex items-center justify-center">
                      <MarketImage
                        src={safeCover}
                        alt={stall.stallName}
                        fallbackLabel="No Picture Yet"
                        className="w-full h-auto object-contain object-center"
                      />
                    </div>

                    <div className="p-2 sm:p-3 space-y-0.5">
                      {(() => {
                        const storeDisp = getStoreDisplayInfo({
                          realName: stall.vendorName,
                          brandName: stall.brandName || stall.stallName,
                          stallName: stall.stallName,
                        });
                        return (
                          <>
                            <h3 className="text-xs sm:text-sm font-extrabold leading-snug line-clamp-1 text-[#0A0A0A] dark:text-[#FFFFFF] group-hover:text-[#D4AF37] transition-colors">
                              {storeDisp.mainName}
                            </h3>
                            {storeDisp.byline && (
                              <p className="text-[10px] sm:text-[11px] font-semibold text-[#666666] dark:text-[#BBBBBB] truncate">
                                {storeDisp.byline}
                              </p>
                            )}
                          </>
                        );
                      })()}
                      {isOnlineStall(stall) ? (
                        <div className="space-y-0.5">
                          <span className="inline-block rounded bg-[#D4AF37] px-1.5 py-0.5 text-[9px] font-extrabold text-[#0A0A0A]">
                            {getStallLocationBadgeText(stall)}
                          </span>
                          <p className="text-[10px] sm:text-xs text-[#444444] dark:text-[#CCCCCC] truncate">
                            {getStallDisplayLocation(stall)}
                          </p>
                        </div>
                      ) : (
                        <p className="text-[10px] sm:text-xs text-[#444444] dark:text-[#CCCCCC] truncate">
                          {stall.marketName} · {stall.state}
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        <p className="text-xs sm:text-sm font-black font-mono text-[#D4AF37] truncate tabular-nums">
                          {startingPrice !== null
                            ? `From ${formatNaira(startingPrice)}`
                            : `${count} items`}
                        </p>
                        {stallOffersDelivery(stall) && (
                          <span className="inline-flex items-center gap-1 rounded bg-emerald-600 px-1.5 py-0.5 text-[9px] sm:text-[10px] font-extrabold text-white shrink-0">
                            <Truck className="h-2.5 w-2.5" />
                            Delivers
                          </span>
                        )}
                      </div>
                    </div>
                  </Link>

                  <div className="px-2 pb-2 sm:px-3 sm:pb-3">
                    <Button
                      asChild
                      size="sm"
                      className="h-8 w-full text-[11px] sm:text-xs font-extrabold bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 rounded-lg"
                    >
                      <Link to={`/stall/${stall.slug || stall.id}`}>Visit Stall →</Link>
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      {/* SE Highlights — Rotational Product Carousel Across ALL 5 South East States (Ignores Location Filter) */}
      <SEHighlightsCarousel stalls={visibleStalls} stallItems={stallItems} />

      {/* 4. Live Market Prices: Products ONLY (No Sponsored Ads), Matched Grid to Featured Stalls, Zero Mobile Overflow */}
      <section className="mx-auto w-full max-w-7xl px-3 sm:px-6 space-y-3 overflow-x-hidden box-border">
        <div className="flex items-start justify-between gap-2">
          <div className="space-y-0.5 min-w-0">
            <h2 className="text-base sm:text-xl font-extrabold tracking-tight text-[#0A0A0A] dark:text-[#FFFFFF]">
              {selectedCity !== 'All SE' ? `Live Market Prices in ${selectedCity}` : 'Live Market Prices Today'}
            </h2>
            <p className="text-xs font-bold text-[#8A6213] dark:text-[#D4AF37]">
              Swipe → to browse more live prices
            </p>
            <p className="text-[11px] sm:text-xs text-[#333333] dark:text-[#F5F5F5]/80">
              {selectedCity !== 'All SE'
                ? `Live vendor stall prices in ${selectedCity} · rotates every 5 mins`
                : 'Live vendor stall prices · rotates every 5 mins automatically'}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0 pt-0.5">
            <span className="inline-flex items-center rounded bg-[#0A0A0A] border border-[#D4AF37] px-2 py-0.5 text-[11px] font-extrabold text-[#D4AF37] whitespace-nowrap">
              Swipe →
            </span>
            <Link
              to="/prices"
              className="text-xs font-extrabold text-[#D4AF37] hover:underline whitespace-nowrap"
            >
              View All ({carouselPriceDeals.length}) →
            </Link>
          </div>
        </div>

        {carouselPriceDeals.length === 0 ? (
          <Card className="p-4 text-center text-xs font-semibold text-[#666666] dark:text-[#AAAAAA]">
            No live market prices available for this filter yet.
          </Card>
        ) : (
          <div className="space-y-3 w-full box-border">
            <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5 sm:gap-4 w-full box-border">
              {(showAllPriceDrops ? carouselPriceDeals : carouselPriceDeals.slice(0, 12)).map((prod, index) => {
                const stallLink = prod.stallSlug
                  ? `/stall/${prod.stallSlug}`
                  : `/stall/${prod.stallId}`;

                return (
                  <Card
                    key={`home-deal-${prod.key || index}`}
                    className="w-full h-full overflow-hidden flex flex-col justify-between border-2 border-[#333333]/25 dark:border-[#333333] hover:border-[#D4AF37] bg-[#FFFFFF] dark:bg-[#111111] transition-colors shadow-md box-border"
                  >
                    <Link to={stallLink} className="group flex-1 flex flex-col min-w-0">
                      <div className="relative w-full aspect-[3/4] overflow-hidden bg-[#FFFFFF]">
                        <MarketImage
                          src={prod.photo || ''}
                          fallbackSrc={getDefaultCategoryImage(prod.category)}
                          alt={prod.itemName}
                          fallbackLabel={prod.category}
                          className="w-full h-full object-cover object-top"
                        />
                      </div>

                      <div className="p-2.5 sm:p-3.5 flex-1 flex flex-col justify-between gap-2 min-w-0">
                        <div className="space-y-1 min-w-0">
                          <h3 className="text-xs sm:text-sm font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] leading-snug line-clamp-2 group-hover:text-[#D4AF37] transition-colors">
                            {prod.itemName.split(' (')[0]}
                          </h3>
                          <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                            <p className="font-mono tabular-nums text-sm sm:text-base font-black text-[#D4AF37] truncate">
                              {prod.priceDisplay.headline}
                            </p>
                            {prod.unit && (
                              <span className="text-[10px] sm:text-xs font-semibold text-[#555555] dark:text-[#CCCCCC] truncate">
                                / {prod.unit}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="pt-1.5 border-t border-[#333333]/15 dark:border-[#333333] min-w-0 space-y-0.5">
                          <p className="text-[10px] sm:text-[11px] font-semibold text-[#333333] dark:text-[#E5E5E5] truncate">
                            {prod.marketName}
                          </p>
                          <p className="text-[10px] font-mono text-[#666666] dark:text-[#9CA3AF] truncate">
                            Updated: {formatLastUpdatedTime(prod.updatedAtMs)}
                          </p>
                        </div>
                      </div>
                    </Link>

                    <div className="px-2.5 pb-2.5 sm:px-3.5 sm:pb-3.5">
                      <Button
                        asChild
                        size="sm"
                        className="h-8 w-full text-[11px] sm:text-xs font-extrabold bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 rounded-lg"
                      >
                        <Link to={stallLink}>Visit Stall →</Link>
                      </Button>
                    </div>
                  </Card>
                );
              })}
            </div>

            {carouselPriceDeals.length > 12 && (
              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setShowAllPriceDrops((v) => !v)}
                  className="h-9 px-4 text-xs font-extrabold border-[#D4AF37]/70 text-[#0A0A0A] dark:text-[#FFFFFF] hover:bg-[#D4AF37]/15"
                >
                  {showAllPriceDrops
                    ? 'Show Fewer Prices'
                    : `View All ${carouselPriceDeals.length} Live Prices`}
                </Button>
                <Button
                  asChild
                  size="sm"
                  className="h-9 px-4 text-xs font-extrabold bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90"
                >
                  <Link to="/prices">Open Full Prices Page →</Link>
                </Button>
              </div>
            )}
          </div>
        )}
      </section>


      {/* 5. Become a Vendor Onboarding Card */}
      <VendorOnboardingCard />
    </div>
  );
};