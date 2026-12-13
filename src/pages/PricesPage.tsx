import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowDownRight, ArrowUpRight, BellPlus, RotateCcw, Search, SlidersHorizontal } from 'lucide-react';
import { useMarket } from '../context/MarketContext';
import { SE_CITY_FILTERS, SE_STATES } from '../data/igboMarkets';
import { rankCheapestItems } from '../lib/cheapestEngine';
import { MARKET_DAYS } from '../lib/igboCalendar';
import {
  formatProductPriceDisplay,
  matchesPriceFilter,
  PRICE_BRACKET_OPTIONS,
  PriceBracketFilter,
} from '../lib/pricingUtils';
import { getDefaultCategoryImage, pickOfferProductImage } from '../lib/trendingMedia';
import { formatNaira, formatLastUpdatedTime } from '../lib/utils';
import { getVendorTrustSummary } from '../lib/trustAndWallet';
import { ItemCategory, MarketDay, SEState } from '../types/market';
import { BuyerProtectionNotice, VerifiedVendorBadge } from '../components/TrustSignals';
import { MarketImage } from '../components/MarketImage';
import { OfflinePricesBadge } from '../components/OfflineIndicator';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { Input } from '../components/ui/input';

export const PricesPage: React.FC = () => {
  const {
    stallItems,
    stalls,
    markets,
    prices,
    allCategories,
    resolveCategory,
    selectedCity,
    setSelectedCity,
    setSelectedState,
    setSelectedLga,
    createAlert,
    setAlertsDrawerOpen,
    toggleSaveProduct,
    vendors,
    orders,
    vendorKycRecords,
  } = useMarket();

  const [searchParams, setSearchParams] = useSearchParams();
  const [queryText, setQueryText] = useState(() => searchParams.get('q') || '');
  const [stateFilter, setStateFilter] = useState<SEState | 'All'>('All');
  const [category, setCategory] = useState<ItemCategory | 'All'>('All');
  const [marketDay, setMarketDay] = useState<MarketDay | 'All'>('All');
  const [priceBracket, setPriceBracket] = useState<PriceBracketFilter>('all');
  const [minPriceFilter, setMinPriceFilter] = useState('');
  const [maxPriceFilter, setMaxPriceFilter] = useState('');
  const [sortBy, setSortBy] = useState<'best_savings' | 'lowest_price' | 'highest_price'>('best_savings');
  const [alertSavedId, setAlertSavedId] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    setQueryText(searchParams.get('q') || '');
  }, [searchParams]);

  const hasActiveFilters =
    queryText.trim() !== '' ||
    selectedCity !== 'All SE' ||
    stateFilter !== 'All' ||
    marketDay !== 'All' ||
    category !== 'All' ||
    priceBracket !== 'all' ||
    minPriceFilter.trim() !== '' ||
    maxPriceFilter.trim() !== '' ||
    sortBy !== 'best_savings';

  const handleResetFilters = () => {
    setQueryText('');
    setSelectedCity('All SE');
    setStateFilter('All');
    setMarketDay('All');
    setCategory('All');
    setPriceBracket('all');
    setMinPriceFilter('');
    setMaxPriceFilter('');
    setSortBy('best_savings');
    setSelectedState('All');
    setSelectedLga('All');
    setSearchParams({});
  };

  const ranked = useMemo(() => {
    const base = rankCheapestItems(stallItems, stalls, markets, prices, {
      city: selectedCity,
      state: stateFilter,
      lga: 'All',
      marketDay,
      category,
      resolveCategory,
    });
    const q = queryText.trim().toLowerCase();
    const minVal = minPriceFilter.trim() ? Number(minPriceFilter) : undefined;
    const maxVal = maxPriceFilter.trim() ? Number(maxPriceFilter) : undefined;

    const filtered = base.filter((item) => {
      if (q) {
        const matchesQuery =
          item.itemName.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q) ||
          item.cheapestMarketName.toLowerCase().includes(q) ||
          item.cheapestVendorName.toLowerCase().includes(q) ||
          item.offers.some(
            (o) =>
              o.stallName.toLowerCase().includes(q) ||
              o.vendorName.toLowerCase().includes(q)
          ) ||
          (item.cheapestState && item.cheapestState.toLowerCase().includes(q)) ||
          item.tags.some((t) => t.toLowerCase().includes(q)) ||
          (item.description && item.description.toLowerCase().includes(q));
        if (!matchesQuery) return false;
      }

      return matchesPriceFilter(
        {
          price: item.cheapestPrice,
          minPrice: item.cheapestPrice,
          maxPrice: item.cheapestMaxPrice,
          pricingMode: item.cheapestPricingMode,
          priceRangeNote: item.cheapestPriceRangeNote,
          priceVariants: item.cheapestPriceVariants,
          priceVaries: item.cheapestPriceVaries,
        },
        priceBracket,
        minVal,
        maxVal
      );
    });

    if (sortBy === 'lowest_price') {
      return [...filtered].sort((a, b) => a.cheapestPrice - b.cheapestPrice);
    }
    if (sortBy === 'highest_price') {
      return [...filtered].sort(
        (a, b) =>
          (b.cheapestMaxPrice || b.cheapestPrice) - (a.cheapestMaxPrice || a.cheapestPrice)
      );
    }
    return filtered;
  }, [
    stallItems,
    stalls,
    markets,
    prices,
    selectedCity,
    stateFilter,
    marketDay,
    category,
    queryText,
    priceBracket,
    minPriceFilter,
    maxPriceFilter,
    sortBy,
    resolveCategory,
  ]);

  const INITIAL_LIMIT = 12;
  const visibleItems = showAll ? ranked : ranked.slice(0, INITIAL_LIMIT);

  const handleQuickAlert = async (
    itemId: string,
    itemName: string,
    currentPrice: number,
    stallItemId?: string
  ) => {
    const target = Math.max(50, Math.round(currentPrice * 0.95));
    await createAlert({
      type: 'price_drop',
      itemId,
      itemName,
      targetPrice: target,
      marketDay: 'Any',
      notifyHour: 6,
      enabled: true,
    });
    if (stallItemId) {
      await toggleSaveProduct(stallItemId);
    }
    setAlertSavedId(itemId);
    window.setTimeout(() => setAlertSavedId(null), 2000);
  };

  return (
    <div className="mx-auto max-w-7xl px-3 sm:px-6 py-4 sm:py-6 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="space-y-1">
          <h1 className="text-lg sm:text-2xl font-extrabold tracking-tight text-[#0A0A0A] dark:text-[#FFFFFF]">
            Live Market Prices
          </h1>
          <p className="text-xs text-[#333333] dark:text-[#F5F5F5]">
            {ranked.length} items{' '}
            {selectedCity !== 'All SE'
              ? `in ${selectedCity}`
              : stateFilter === 'All'
                ? 'Across South East markets'
                : `in ${stateFilter} State`}
          </p>
          <OfflinePricesBadge />
        </div>
        <Button size="sm" onClick={() => setAlertsDrawerOpen(true)} className="h-8 px-2.5 text-xs shrink-0">
          <BellPlus className="h-3.5 w-3.5" />
          <span>Alerts</span>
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
              onClick={() => setSelectedCity(city)}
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

      {/* Compact Search + Collapsible Filters on Mobile */}
      <Card className="p-3 sm:p-4 space-y-2.5">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#333333]" />
            <Input
              value={queryText}
              onChange={(e) => {
                setQueryText(e.target.value);
                if (e.target.value) setSearchParams({ q: e.target.value });
                else setSearchParams({});
              }}
              placeholder="Search item, category, or market..."
              className="pl-8 h-9 text-xs"
            />
          </div>
          <button
            type="button"
            onClick={() => setFiltersOpen((prev) => !prev)}
            className={`md:hidden inline-flex items-center gap-1 h-9 px-2.5 rounded-lg border text-xs font-bold shrink-0 cursor-pointer ${
              filtersOpen || hasActiveFilters
                ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#0A0A0A] dark:text-[#D4AF37]'
                : 'border-[#333333]/25 dark:border-[#333333] text-[#0A0A0A] dark:text-[#FFFFFF]'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Filter</span>
          </button>
        </div>

        {/* Category horizontal pills always 1 tap away */}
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
            All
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

        {/* Detailed Filters (Always open on md+, toggleable on mobile) */}
        <div className={`${filtersOpen ? 'block' : 'hidden'} md:block space-y-2.5 pt-2 border-t border-[#F5F5F5] dark:border-[#333333]`}>
          <div className="flex flex-col lg:flex-row gap-2.5">
            <select
              aria-label="Filter by State"
              value={stateFilter}
              onChange={(e) => setStateFilter(e.target.value as SEState | 'All')}
              className="h-9 rounded-lg border border-[#333333]/25 dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#0A0A0A] px-2.5 text-xs font-semibold text-[#0A0A0A] dark:text-[#FFFFFF] focus:outline-none focus:ring-2 focus:ring-[#D4AF37] lg:w-40"
            >
              <option value="All">All States</option>
              {SE_STATES.map((st) => (
                <option key={st} value={st}>
                  {st} State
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

          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-2.5">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {PRICE_BRACKET_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    setPriceBracket(opt.value);
                    setMinPriceFilter('');
                    setMaxPriceFilter('');
                  }}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                    priceBracket === opt.value && !minPriceFilter && !maxPriceFilter
                      ? 'bg-[#D4AF37] text-[#0A0A0A]'
                      : 'bg-[#F5F5F5] dark:bg-[#333333] text-[#333333] dark:text-[#F5F5F5]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Input
                type="number"
                min={1}
                aria-label="Min Price"
                value={minPriceFilter}
                onChange={(e) => setMinPriceFilter(e.target.value)}
                placeholder="Min ₦"
                className="w-20 h-8 text-xs"
              />
              <span className="text-xs font-bold">-</span>
              <Input
                type="number"
                min={1}
                aria-label="Max Price"
                value={maxPriceFilter}
                onChange={(e) => setMaxPriceFilter(e.target.value)}
                placeholder="Max ₦"
                className="w-20 h-8 text-xs"
              />
              <select
                aria-label="Sort Prices"
                value={sortBy}
                onChange={(e) =>
                  setSortBy(e.target.value as 'best_savings' | 'lowest_price' | 'highest_price')
                }
                className="h-8 rounded-lg border border-[#333333]/25 dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#0A0A0A] px-2 text-xs font-semibold text-[#0A0A0A] dark:text-[#FFFFFF] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]"
              >
                <option value="best_savings">Best Deals</option>
                <option value="lowest_price">Low to High</option>
                <option value="highest_price">High to Low</option>
              </select>
              {hasActiveFilters && (
                <Button type="button" size="sm" onClick={handleResetFilters} className="h-8 px-2.5 text-xs">
                  <RotateCcw className="h-3 w-3" />
                  Reset
                </Button>
              )}
            </div>
          </div>
        </div>
      </Card>

      {/* Compact 2-column Product Grid on Phone */}
      {ranked.length === 0 ? (
        <Card className="p-6 text-center space-y-3">
          <p className="text-sm font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]">
            No prices match those filters
          </p>
          <Button size="sm" onClick={handleResetFilters}>
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Filters
          </Button>
        </Card>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-4">
            {visibleItems.map((row) => {
              const productImage = pickOfferProductImage(row.itemName, row.category, row.offers);
              const priceDisplay = formatProductPriceDisplay({
                price: row.cheapestPrice,
                previousPrice: row.previousPrice,
                pricingMode: row.cheapestPricingMode,
                minPrice: row.cheapestPrice,
                maxPrice: row.cheapestMaxPrice,
                priceRangeNote: row.cheapestPriceRangeNote,
                priceVariants: row.cheapestPriceVariants,
                priceVaries: row.cheapestPriceVaries,
                unit: row.unit,
              });

              const cheapestStall = stalls.find((s) => s.id === row.cheapestStallId);
              const cheapestVendor = cheapestStall
                ? vendors.find((v) => v.id === (cheapestStall.vendorId || cheapestStall.ownerId))
                : undefined;
              const vendorTrust = cheapestStall
                ? getVendorTrustSummary({
                    stall: cheapestStall,
                    vendor: cheapestVendor,
                    kycRecord:
                      vendorKycRecords[cheapestStall.vendorId || cheapestStall.ownerId] ||
                      vendorKycRecords[cheapestStall.ownerId],
                    orders,
                  })
                : null;

              return (
                <Card
                  key={row.itemId}
                  className="overflow-hidden flex flex-col justify-between border-[#F5F5F5] dark:border-[#333333] hover:border-[#D4AF37]/60 transition-colors"
                >
                  <div className="relative h-24 sm:h-32 w-full overflow-hidden bg-[#0A0A0A]">
                    <MarketImage
                      src={productImage}
                      fallbackSrc={getDefaultCategoryImage(row.category)}
                      alt={row.itemName}
                      fallbackLabel={row.category}
                      className="w-full h-full"
                    />
                    {row.trend === 'down' && row.trendPercent > 0 ? (
                      <span className="absolute top-1.5 right-1.5 inline-flex items-center gap-0.5 rounded bg-[#0A0A0A]/85 border border-[#25D366] px-1.5 py-0.5 text-[10px] font-mono font-bold text-[#25D366]">
                        <ArrowDownRight className="h-3 w-3" />
                        -{row.trendPercent}%
                      </span>
                    ) : row.trend === 'up' && row.trendPercent > 0 ? (
                      <span className="absolute top-1.5 right-1.5 inline-flex items-center gap-0.5 rounded bg-[#0A0A0A]/85 border border-[#D4AF37] px-1.5 py-0.5 text-[10px] font-mono font-bold text-[#D4AF37]">
                        <ArrowUpRight className="h-3 w-3" />
                        +{row.trendPercent}%
                      </span>
                    ) : null}
                  </div>

                  <div className="flex-1 p-2.5 sm:p-3.5 flex flex-col justify-between gap-2 min-w-0">
                    <div className="space-y-0.5 min-w-0">
                      <p className="text-[10px] text-[#333333] dark:text-[#F5F5F5]/75 truncate">
                        {row.category} · {row.unit}
                      </p>
                      <h2 className="text-xs sm:text-sm font-bold text-[#0A0A0A] dark:text-[#FFFFFF] line-clamp-1 leading-snug">
                        {row.itemName}
                      </h2>

                      <div className="flex flex-wrap items-baseline gap-1 pt-0.5">
                        <span className="font-mono tabular-nums text-sm sm:text-base font-extrabold text-[#D4AF37]">
                          {priceDisplay.headline}
                        </span>
                        {row.previousPrice > 0 &&
                          row.previousPrice !== row.cheapestPrice &&
                          priceDisplay.mode === 'single' && (
                            <span className="font-mono tabular-nums text-[10px] line-through text-[#333333] dark:text-[#F5F5F5]/60">
                              {formatNaira(row.previousPrice)}
                            </span>
                          )}
                      </div>

                      {priceDisplay.tagLabel && (
                        <span className="inline-block rounded bg-[#0A0A0A] dark:bg-[#FFFFFF]/15 px-1 py-0.5 text-[9px] font-bold text-[#FFFFFF]">
                          {priceDisplay.tagLabel}
                        </span>
                      )}

                      {priceDisplay.variants.length > 0 && (
                        <p className="text-[10px] font-semibold text-[#333333] dark:text-[#F5F5F5]/85 truncate">
                          {priceDisplay.variants
                            .slice(0, 2)
                            .map((v) => `${v.label}: ${formatNaira(v.price)}`)
                            .join(' · ')}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-1 pt-0.5">
                        <p className="text-[10px] sm:text-xs font-semibold text-[#0A0A0A] dark:text-[#FFFFFF] truncate">
                          {row.cheapestMarketName} · {row.offers.length} stall{row.offers.length > 1 ? 's' : ''}
                        </p>
                        {vendorTrust?.isVerified && (
                          <VerifiedVendorBadge compact label="Verified" />
                        )}
                      </div>
                      {vendorTrust && (
                        <p className="text-[10px] font-semibold text-[#15803D] dark:text-[#4ADE80] truncate tabular-nums">
                          {vendorTrust.trustLine}
                        </p>
                      )}
                      <BuyerProtectionNotice compact />
                      <p className="text-[10px] font-mono text-[#666666] dark:text-[#F5F5F5]/65 truncate">
                        Last updated: {formatLastUpdatedTime(row.updatedAtMs)}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 pt-1.5 border-t border-[#F5F5F5] dark:border-[#333333]">
                      <Button
                        size="sm"
                        className="h-7 flex-1 text-[11px] px-2"
                        onClick={() =>
                          handleQuickAlert(
                            row.itemId,
                            row.itemName,
                            row.cheapestPrice,
                            row.offers[0]?.stallItemId
                          )
                        }
                      >
                        {alertSavedId === row.itemId ? 'Saved' : 'Alert'}
                      </Button>
                      <Button asChild size="sm" className="h-7 flex-1 text-[11px] px-2">
                        <Link to={`/stall/${row.cheapestStallId}`}>Stall</Link>
                      </Button>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>

          {ranked.length > INITIAL_LIMIT && (
            <div className="flex justify-center pt-1">
              <Button
                type="button"
                size="sm"
                onClick={() => setShowAll((prev) => !prev)}
                className="h-9 px-5 text-xs font-extrabold"
              >
                {showAll ? 'Show Fewer Items' : `See All (${ranked.length} items)`}
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
