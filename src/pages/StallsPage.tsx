import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart, Search, SlidersHorizontal, Store, Truck } from 'lucide-react';
import { useMarket } from '../context/MarketContext';
import { resolveMarketCity, SE_CITY_FILTERS } from '../data/igboMarkets';
import { normalizeCategoryKey } from '../lib/categoryUtils';
import { stallOffersDelivery } from '../lib/deliveryUtils';
import { MARKET_DAYS } from '../lib/igboCalendar';
import {
  getEffectivePriceBounds,
  matchesPriceFilter,
  PRICE_BRACKET_OPTIONS,
  PriceBracketFilter,
} from '../lib/pricingUtils';
import { getDefaultCategoryImage, isVendorUploadedPhoto } from '../lib/trendingMedia';
import {
  formatNaira,
  getEffectiveStallLocationType,
  getStallDisplayLocation,
  getStallLocationBadgeText,
  getStoreDisplayInfo,
  isOnlineStall,
  isStallPubliclyVisible,
} from '../lib/utils';
import { computeVendorPlanStatus } from '../lib/vendorPlans';
import { ItemCategory, MarketDay, StallLocationType } from '../types/market';
import { MarketImage, isCroppedStallCoverUrl } from '../components/MarketImage';
import { OfflinePricesBadge } from '../components/OfflineIndicator';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { Input } from '../components/ui/input';

const LOCATION_FILTER_OPTIONS: Array<{ value: 'all' | StallLocationType; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'in_market', label: 'In Market' },
  { value: 'home_shop', label: 'Home Shop' },
  { value: 'online_only', label: 'Online Only' },
];

export const StallsPage: React.FC = () => {
  const {
    stalls,
    stallItems,
    markets,
    vendors,
    allCategories,
    resolveCategory,
    selectedCity,
    setSelectedCity,
    selectedState,
    selectedLga,
    vendorPlanDefinitions,
    userNotificationPrefs,
    toggleFollowVendor,
  } = useMarket();
  const [queryText, setQueryText] = useState('');
  const [marketDay, setMarketDay] = useState<MarketDay | 'All'>('All');
  const [selectedMarketId, setSelectedMarketId] = useState<string>('All');
  const [locationFilter, setLocationFilter] = useState<'all' | StallLocationType>('all');
  const [priceBracket, setPriceBracket] = useState<PriceBracketFilter>('all');
  const [category, setCategory] = useState<ItemCategory | 'All'>('All');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [showAll, setShowAll] = useState(false);

  const availableMarkets = useMemo(() => {
    return markets
      .filter((m) => {
        if (m.status !== 'active') return false;
        if (selectedCity !== 'All SE' && resolveMarketCity(m) !== selectedCity) return false;
        if (selectedState !== 'All' && m.state !== selectedState) return false;
        if (selectedLga !== 'All' && m.lga !== selectedLga) return false;
        if (marketDay !== 'All' && m.marketDay !== marketDay) return false;
        return true;
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [markets, selectedCity, selectedState, selectedLga, marketDay]);

  const filteredStalls = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    const targetCatKey = category === 'All' ? '' : normalizeCategoryKey(resolveCategory(category));

    const matched = stalls.filter((s) => {
      if (!isStallPubliclyVisible(s)) return false;
      const ownerVendor = vendors.find((v) => v.id === (s.vendorId || s.ownerId));
      if (ownerVendor && computeVendorPlanStatus(ownerVendor, null, Date.now(), vendorPlanDefinitions).isExpired) return false;
      if (selectedCity !== 'All SE' && resolveMarketCity(s) !== selectedCity) return false;
      if (selectedState !== 'All' && s.state !== selectedState) return false;
      if (selectedLga !== 'All' && s.lga !== selectedLga) return false;
      if (marketDay !== 'All' && s.marketDay !== marketDay) return false;
      if (selectedMarketId !== 'All' && s.marketId !== selectedMarketId) return false;
      if (locationFilter !== 'all' && getEffectiveStallLocationType(s) !== locationFilter) return false;

      const sItems = stallItems.filter(
        (si) => si.stallId === s.id && si.status === 'active' && !si.hiddenByAdmin
      );

      if (targetCatKey) {
        const stallHasCat = s.categories.some(
          (c) => normalizeCategoryKey(resolveCategory(c)) === targetCatKey
        );
        const itemHasCat = sItems.some(
          (si) => normalizeCategoryKey(resolveCategory(si.category)) === targetCatKey
        );
        if (!stallHasCat && !itemHasCat) return false;
      }

      if (q) {
        const matchesStall =
          s.stallName.toLowerCase().includes(q) ||
          s.vendorName.toLowerCase().includes(q) ||
          s.marketName.toLowerCase().includes(q) ||
          s.lga.toLowerCase().includes(q) ||
          s.state.toLowerCase().includes(q) ||
          (s.areaName && s.areaName.toLowerCase().includes(q)) ||
          (s.landmark && s.landmark.toLowerCase().includes(q)) ||
          s.categories.some((c) => resolveCategory(c).toLowerCase().includes(q));
        const matchesItems = sItems.some(
          (si) =>
            si.itemName.toLowerCase().includes(q) ||
            resolveCategory(si.category).toLowerCase().includes(q) ||
            (si.tags && si.tags.some((t) => t.toLowerCase().includes(q))) ||
            (si.description && si.description.toLowerCase().includes(q))
        );
        if (!matchesStall && !matchesItems) return false;
      }

      if (priceBracket !== 'all') {
        const hasPriceMatch = sItems.some((si) => matchesPriceFilter(si, priceBracket));
        if (!hasPriceMatch) return false;
      }

      return true;
    });

    const isPrem = (s: typeof matched[number]) => {
      const v = vendors.find((vn) => vn.id === (s.vendorId || s.ownerId));
      return Boolean(v && computeVendorPlanStatus(v, null, Date.now(), vendorPlanDefinitions).isVerifiedPremium);
    };
    return [...matched].sort((a, b) => {
      // Real stalls (not isSample) come before sample stalls
      const sampleDiff = Number(Boolean(a.isSample)) - Number(Boolean(b.isSample));
      if (sampleDiff !== 0) return sampleDiff;
      return Number(isPrem(b)) - Number(isPrem(a));
    });
  }, [
    stalls,
    stallItems,
    vendors,
    selectedCity,
    selectedState,
    selectedLga,
    marketDay,
    selectedMarketId,
    locationFilter,
    priceBracket,
    category,
    queryText,
    resolveCategory,
    vendorPlanDefinitions,
  ]);

  const INITIAL_LIMIT = 10;
  const visibleStallsList = showAll ? filteredStalls : filteredStalls.slice(0, INITIAL_LIMIT);

  return (
    <div className="mx-auto max-w-7xl px-3 sm:px-6 py-4 sm:py-6 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="space-y-1">
          <h1 className="text-lg sm:text-2xl font-extrabold tracking-tight text-[#0A0A0A] dark:text-[#FFFFFF]">
            Online Market Stalls
          </h1>
          <p className="text-xs text-[#333333] dark:text-[#F5F5F5]">
            {filteredStalls.length} verified stalls{' '}
            {selectedCity !== 'All SE' ? `in ${selectedCity}` : 'Across South East'} · Direct WhatsApp order
          </p>
          <OfflinePricesBadge />
        </div>
        <Button asChild size="sm" className="h-8 px-2.5 text-xs shrink-0">
          <Link to="/vendor/dashboard">
            <Store className="h-3.5 w-3.5" />
            Create Stall
          </Link>
        </Button>
      </div>

      {/* South East City Filter Bar */}
      <div className="rounded-xl border border-[#333333]/20 dark:border-[#333333] bg-[#0A0A0A] text-[#FFFFFF] p-2 flex items-center gap-1.5 overflow-x-auto">
        {SE_CITY_FILTERS.map((city) => {
          const active = selectedCity === city;
          return (
            <button
              key={city}
              type="button"
              onClick={() => {
                setSelectedCity(city);
                setSelectedMarketId('All');
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-extrabold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                active
                  ? 'bg-[#D4AF37] text-[#0A0A0A]'
                  : 'bg-[#1A1A1A] text-[#F5F5F5] hover:text-[#D4AF37]'
              }`}
            >
              {city}
            </button>
          );
        })}
      </div>

      <Card className="p-3 sm:p-4 space-y-2.5">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#333333]" />
            <Input
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="Search stall, vendor, or product..."
              className="pl-8 h-9 text-xs"
            />
          </div>
          <button
            type="button"
            onClick={() => setFiltersOpen((prev) => !prev)}
            className={`md:hidden inline-flex items-center gap-1 h-9 px-2.5 rounded-lg border text-xs font-bold shrink-0 cursor-pointer ${
              filtersOpen || marketDay !== 'All' || selectedMarketId !== 'All' || locationFilter !== 'all' || priceBracket !== 'all'
                ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#0A0A0A] dark:text-[#D4AF37]'
                : 'border-[#333333]/25 dark:border-[#333333] text-[#0A0A0A] dark:text-[#FFFFFF]'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Filter</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          <button
            type="button"
            onClick={() => setCategory('All')}
            className={`px-2.5 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
              category === 'All'
                ? 'bg-[#D4AF37] text-[#0A0A0A]'
                : 'bg-[#F5F5F5] dark:bg-[#333333] text-[#333333] dark:text-[#F5F5F5]'
            }`}
          >
            All Categories
          </button>
          {allCategories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                category === cat
                  ? 'bg-[#D4AF37] text-[#0A0A0A]'
                  : 'bg-[#F5F5F5] dark:bg-[#333333] text-[#333333] dark:text-[#F5F5F5]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className={`${filtersOpen ? 'block' : 'hidden'} md:block space-y-2.5 pt-2 border-t border-[#F5F5F5] dark:border-[#333333]`}>
          <div className="flex flex-col md:flex-row gap-2.5">
            <select
              aria-label="Filter by Market"
              value={selectedMarketId}
              onChange={(e) => setSelectedMarketId(e.target.value)}
              className="h-9 rounded-lg border border-[#333333]/25 dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#0A0A0A] px-2.5 text-xs font-semibold text-[#0A0A0A] dark:text-[#FFFFFF] focus:outline-none focus:ring-2 focus:ring-[#D4AF37] md:w-52"
            >
              <option value="All">All Markets ({availableMarkets.length})</option>
              {availableMarkets.map((mkt) => (
                <option key={mkt.id} value={mkt.id}>
                  {mkt.name} ({mkt.state})
                </option>
              ))}
            </select>

            <div className="flex items-center gap-1.5 overflow-x-auto">
              <button
                type="button"
                onClick={() => setMarketDay('All')}
                className={`px-2.5 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                  marketDay === 'All'
                    ? 'bg-[#D4AF37] text-[#0A0A0A]'
                    : 'bg-[#F5F5F5] dark:bg-[#333333] text-[#333333] dark:text-[#F5F5F5]'
                }`}
              >
                All Days
              </button>
              {MARKET_DAYS.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setMarketDay(d)}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                    marketDay === d
                      ? 'bg-[#D4AF37] text-[#0A0A0A]'
                      : 'bg-[#F5F5F5] dark:bg-[#333333] text-[#333333] dark:text-[#F5F5F5]'
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {LOCATION_FILTER_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setLocationFilter(opt.value)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    locationFilter === opt.value
                      ? 'bg-[#D4AF37] text-[#0A0A0A]'
                      : 'bg-[#F5F5F5] dark:bg-[#333333] text-[#333333] dark:text-[#F5F5F5]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <select
              aria-label="Filter Stalls by Price"
              value={priceBracket}
              onChange={(e) => setPriceBracket(e.target.value as PriceBracketFilter)}
              className="h-8 rounded-lg border border-[#333333]/25 dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#0A0A0A] px-2.5 text-xs font-semibold text-[#0A0A0A] dark:text-[#FFFFFF] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]"
            >
              {PRICE_BRACKET_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </Card>

      {filteredStalls.length === 0 ? (
        <Card className="p-6 text-center space-y-3">
          <p className="text-sm font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]">
            No stalls found in this filter
          </p>
          <Button
            size="sm"
            onClick={() => {
              setQueryText('');
              setMarketDay('All');
              setSelectedMarketId('All');
              setLocationFilter('all');
              setPriceBracket('all');
              setCategory('All');
            }}
          >
            Show All Stalls
          </Button>
        </Card>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-4">
            {visibleStallsList.map((stall) => {
              const items = stallItems.filter(
                (si) => si.stallId === stall.id && si.status === 'active' && !si.hiddenByAdmin
              );
              const pricedItems = items.filter(
                (i) => i.inStock !== false && getEffectivePriceBounds(i).hasValidPrice
              );
              const lowest =
                pricedItems.length > 0
                  ? Math.min(...pricedItems.map((i) => getEffectivePriceBounds(i).minPrice))
                  : null;
              const resolvedCats = Array.from(
                new Set([
                  ...stall.categories.map((c) => resolveCategory(c) || c),
                  ...items.map((i) => resolveCategory(i.category) || i.category),
                ])
              );
              const firstVendorProductPhoto = items.find((i) =>
                isVendorUploadedPhoto(i.photo)
              )?.photo;
              const safeCover = stall.pictureHidden
                ? ''
                : stall.image?.trim() ||
                  firstVendorProductPhoto ||
                  getDefaultCategoryImage(resolvedCats[0]);

              const vKey = stall.ownerId || stall.vendorId || stall.id;
              const following =
                userNotificationPrefs.followedVendorIds.includes(vKey) ||
                userNotificationPrefs.followedVendorIds.includes(stall.id);

              return (
                <Card
                  key={stall.id}
                  className="overflow-hidden flex flex-col justify-between border-[#F5F5F5] dark:border-[#333333] hover:border-[#D4AF37]/60 transition-colors"
                >
                  <div className="relative w-full aspect-[16/10] overflow-hidden bg-[#0A0A0A]">
                    <MarketImage
                      src={safeCover}
                      fallbackSrc={getDefaultCategoryImage(resolvedCats[0])}
                      alt={stall.stallName}
                      fallbackLabel="No Picture Yet"
                      fitMode={isCroppedStallCoverUrl(safeCover) ? 'cover' : 'contain-blur'}
                      className={
                        isCroppedStallCoverUrl(safeCover)
                          ? 'w-full h-full object-cover object-center'
                          : 'w-full h-full'
                      }
                    />
                  </div>

                  <div className="flex-1 p-2.5 sm:p-3.5 flex flex-col justify-between gap-2 min-w-0">
                    <div className="space-y-0.5 min-w-0">
                      {(() => {
                        const storeDisp = getStoreDisplayInfo({
                          realName: stall.vendorName,
                          brandName: stall.brandName || stall.stallName,
                          stallName: stall.stallName,
                        });
                        return (
                          <>
                            <h2 className="text-xs sm:text-base font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] line-clamp-1 leading-snug">
                              {storeDisp.mainName}
                            </h2>
                            {storeDisp.byline && (
                              <p className="text-[10px] sm:text-xs font-semibold text-[#666666] dark:text-[#BBBBBB] truncate">
                                {storeDisp.byline}
                              </p>
                            )}
                          </>
                        );
                      })()}
                      {isOnlineStall(stall) ? (
                        <div className="space-y-0.5">
                          <span className="inline-block rounded bg-[#D4AF37] px-1.5 py-0.5 text-[9px] sm:text-[10px] font-extrabold text-[#0A0A0A]">
                            {getStallLocationBadgeText(stall)}
                          </span>
                          <p className="text-[10px] sm:text-xs text-[#333333] dark:text-[#F5F5F5] truncate">
                            {getStallDisplayLocation(stall)}
                          </p>
                        </div>
                      ) : (
                        <p className="text-[10px] sm:text-xs text-[#333333] dark:text-[#F5F5F5] truncate">
                          {stall.marketName} · {stall.lga}, {stall.state}
                        </p>
                      )}

                      <div className="pt-0.5 flex flex-wrap items-center gap-1.5">
                        {lowest !== null ? (
                          <p className="text-[11px] sm:text-xs font-mono tabular-nums font-bold text-[#D4AF37] truncate">
                            From {formatNaira(lowest)}
                          </p>
                        ) : items.length > 0 ? (
                          <p className="text-[10px] font-semibold text-[#333333] dark:text-[#F5F5F5]/80">
                            Prices updating soon
                          </p>
                        ) : null}
                        {stallOffersDelivery(stall) && (
                          <span className="inline-flex items-center gap-1 rounded bg-emerald-600 px-1.5 py-0.5 text-[9px] sm:text-[10px] font-extrabold text-white shrink-0">
                            <Truck className="h-2.5 w-2.5" />
                            Delivers
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="pt-1.5 border-t border-[#F5F5F5] dark:border-[#333333] flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void toggleFollowVendor(vKey)}
                        aria-label={following ? `Unfollow ${stall.stallName}` : `Follow ${stall.stallName}`}
                        className={`inline-flex items-center justify-center h-7 w-7 rounded-md border transition-colors cursor-pointer shrink-0 ${
                          following
                            ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#8A6213] dark:text-[#D4AF37]'
                            : 'border-[#E5E5E5] dark:border-[#333333] text-[#333333] dark:text-[#F5F5F5] hover:border-[#D4AF37]'
                        }`}
                      >
                        <Heart className={`h-3.5 w-3.5 ${following ? 'fill-current' : ''}`} />
                      </button>
                      <Button asChild size="sm" className="h-7 flex-1 text-[11px] font-bold px-2">
                        <Link to={`/stall/${stall.slug || stall.id}`}>Visit Stall</Link>
                      </Button>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>

          {filteredStalls.length > INITIAL_LIMIT && (
            <div className="flex justify-center pt-1">
              <Button
                type="button"
                size="sm"
                onClick={() => setShowAll((prev) => !prev)}
                className="h-9 px-5 text-xs font-extrabold"
              >
                {showAll ? 'Show Fewer Stalls' : `See All (${filteredStalls.length} stalls)`}
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
