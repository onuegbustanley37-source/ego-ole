import {
  ItemCategory,
  Market,
  MarketDay,
  PriceEntry,
  ProductPriceVariant,
  ProductPricingMode,
  SECity,
  SECityFilter,
  SEState,
  Stall,
  StallItem,
} from '../types/market';
import { resolveMarketCity } from '../data/igboMarkets';
import { normalizeCategoryKey } from './categoryUtils';
import { getEffectivePriceBounds } from './pricingUtils';

export interface RankedItemOffer {
  itemId: string;
  itemName: string;
  category: ItemCategory;
  unit: string;
  tags: string[];
  description?: string;
  cheapestPrice: number;
  cheapestMaxPrice: number;
  highestPrice: number;
  cheapestPricingMode: ProductPricingMode;
  cheapestPriceRangeNote?: string;
  cheapestPriceVariants?: ProductPriceVariant[];
  cheapestPriceVaries?: boolean;
  previousPrice: number;
  averagePrice: number;
  savingsPercent: number;
  trend: 'down' | 'up' | 'steady';
  trendPercent: number;
  cheapestMarketId: string;
  cheapestMarketName: string;
  cheapestState: SEState;
  cheapestLga: string;
  cheapestMarketDay: MarketDay;
  cheapestStallId: string;
  cheapestVendorName: string;
  lastUpdated?: string;
  updatedAtMs?: number;
  offers: Array<{
    stallItemId: string;
    stallId: string;
    stallName: string;
    vendorName: string;
    phone: string;
    marketId: string;
    marketName: string;
    city?: SECity;
    state: SEState | '';
    lga: string;
    marketDay: MarketDay | '';
    availableDays?: MarketDay[];
    price: number;
    minPrice?: number;
    maxPrice?: number;
    pricingMode?: ProductPricingMode;
    priceRangeNote?: string;
    priceVariants?: ProductPriceVariant[];
    priceVaries?: boolean;
    previousPrice: number;
    qty: number;
    photo: string;
    lastUpdated?: string;
    updatedAtMs?: number;
    tags?: string[];
    description?: string;
  }>;
}

export function rankCheapestItems(
  stallItems: StallItem[],
  stalls: Stall[],
  markets: Market[],
  prices: PriceEntry[],
  filters?: {
    city?: SECityFilter;
    state?: SEState | 'All';
    lga?: string;
    marketId?: string;
    marketDay?: MarketDay | 'All';
    category?: ItemCategory | 'All';
    resolveCategory?: (raw: string) => string;
  }
): RankedItemOffer[] {
  const stallById = new Map(stalls.map((s) => [s.id, s]));
  const marketById = new Map(markets.map((m) => [m.id, m]));
  const resolveCat = filters?.resolveCategory || ((c: string) => c.trim());

  // Track latest price entry date per itemId and per itemId+stallId
  const latestPriceDateByKey = new Map<string, string>();
  for (const pr of prices) {
    if (pr.status !== 'active' || !pr.date) continue;
    const stallKey = `${pr.itemId}::${pr.stallId}`;
    const prevStallDate = latestPriceDateByKey.get(stallKey);
    if (!prevStallDate || pr.date > prevStallDate) {
      latestPriceDateByKey.set(stallKey, pr.date);
    }
    const prevItemDate = latestPriceDateByKey.get(pr.itemId);
    if (!prevItemDate || pr.date > prevItemDate) {
      latestPriceDateByKey.set(pr.itemId, pr.date);
    }
  }

  // Merge stallItems + any standalone prices into unified offer list
  const offerMap = new Map<string, RankedItemOffer['offers']>();
  const metaMap = new Map<
    string,
    { itemName: string; category: ItemCategory; unit: string; tags: Set<string>; description?: string }
  >();

  const pushOffer = (
    itemId: string,
    itemName: string,
    rawCategory: ItemCategory,
    unit: string,
    offer: RankedItemOffer['offers'][number]
  ) => {
    const effectiveCategory = resolveCat(rawCategory || 'Foodstuff') || 'Foodstuff';
    const offerCity =
      offer.city ||
      resolveMarketCity({
        id: offer.marketId,
        marketName: offer.marketName,
        lga: offer.lga,
        state: offer.state,
      });
    offer.city = offerCity;
    if (filters?.city && filters.city !== 'All SE' && offerCity !== filters.city) return;
    if (filters?.state && filters.state !== 'All' && offer.state !== filters.state) return;
    if (filters?.lga && filters.lga !== 'All' && offer.lga !== filters.lga) return;
    if (filters?.marketId && filters.marketId !== 'All' && offer.marketId !== filters.marketId) return;
    if (filters?.marketDay && filters.marketDay !== 'All') {
      const days =
        offer.availableDays && offer.availableDays.length > 0
          ? offer.availableDays
          : offer.marketDay
            ? [offer.marketDay]
            : [];
      if (!days.includes(filters.marketDay)) return;
    }
    if (
      filters?.category &&
      filters.category !== 'All' &&
      normalizeCategoryKey(effectiveCategory) !== normalizeCategoryKey(filters.category)
    ) {
      return;
    }

    const existingMeta = metaMap.get(itemId) || {
      itemName,
      category: effectiveCategory,
      unit: unit || 'unit',
      tags: new Set<string>(),
      description: undefined,
    };
    if (offer.tags) {
      for (const t of offer.tags) existingMeta.tags.add(t);
    }
    if (!existingMeta.description && offer.description) {
      existingMeta.description = offer.description;
    }
    metaMap.set(itemId, existingMeta);

    const list = offerMap.get(itemId) || [];
    if (!list.some((existing) => existing.stallId === offer.stallId)) {
      list.push(offer);
      offerMap.set(itemId, list);
    }
  };

  for (const si of stallItems) {
    if (si.status !== 'active' || si.hiddenByAdmin || si.inStock === false) continue;
    const bounds = getEffectivePriceBounds(si);
    if (!bounds.hasValidPrice || bounds.minPrice <= 0) {
      continue;
    }
    const stall = stallById.get(si.stallId);
    if (!stall || stall.status !== 'active' || stall.approvalStatus === 'rejected') continue;
    const mkt = si.marketId ? marketById.get(si.marketId) : undefined;
    const resolvedItemId = si.itemId || `item_${si.id}`;
    const resolvedState = (si.state || stall.state || mkt?.state || '') as SEState | '';
    const resolvedDays = Array.isArray(si.availableDays)
      ? si.availableDays.filter(Boolean)
      : [];
    const resolvedMarketDay = (resolvedDays[0] || mkt?.marketDay || stall.marketDay || '') as
      | MarketDay
      | '';
    const resolvedMarketName = si.marketName || mkt?.name || stall.marketName || stall.stallName;

    pushOffer(resolvedItemId, si.itemName, si.category, si.unit, {
      stallItemId: si.id,
      stallId: si.stallId,
      stallName: stall.stallName || resolvedMarketName,
      vendorName: stall.vendorName || 'Verified Vendor',
      phone: stall.phone || '+2348000000000',
      marketId: si.marketId || stall.marketId || '',
      marketName: resolvedMarketName,
      state: resolvedState,
      lga: mkt?.lga || stall.lga || '',
      marketDay: resolvedMarketDay,
      availableDays: resolvedDays.length > 0 ? resolvedDays : undefined,
      price: bounds.minPrice,
      minPrice: bounds.minPrice,
      maxPrice: bounds.maxPrice,
      pricingMode: bounds.mode,
      priceRangeNote: si.priceRangeNote,
      priceVariants: bounds.variants.length > 0 ? bounds.variants : undefined,
      priceVaries: bounds.mode !== 'single' || Boolean(si.priceVaries),
      previousPrice: Number(si.previousPrice) || bounds.minPrice,
      qty: Number(si.qty) || 1,
      photo: si.photo || '',
      lastUpdated:
        latestPriceDateByKey.get(`${resolvedItemId}::${si.stallId}`) ||
        latestPriceDateByKey.get(resolvedItemId),
      updatedAtMs: si.updatedAtMs,
      tags: si.tags,
      description: si.description,
    });
  }

  for (const pr of prices) {
    if (pr.status !== 'active') continue;
    const numericPrice = Number(pr.price);
    if (!Number.isFinite(numericPrice) || numericPrice <= 0) continue;
    const stall = stallById.get(pr.stallId);
    if (!stall || stall.status !== 'active' || stall.approvalStatus === 'rejected') continue;
    const mkt = pr.marketId ? marketById.get(pr.marketId) : undefined;
    const resolvedItemId = pr.itemId || `item_${pr.id}`;
    pushOffer(resolvedItemId, pr.itemName, pr.category, pr.unit, {
      stallItemId: pr.id,
      stallId: pr.stallId,
      stallName: stall.stallName || pr.marketName || stall.marketName,
      vendorName: stall.vendorName || 'Market Reporter',
      phone: stall.phone || '+2348000000000',
      marketId: pr.marketId || stall.marketId || '',
      marketName: pr.marketName || mkt?.name || stall.marketName || stall.stallName,
      state: (pr.state || stall.state || mkt?.state || '') as SEState | '',
      lga: pr.lga || mkt?.lga || stall.lga || '',
      marketDay: (pr.marketDay || mkt?.marketDay || stall.marketDay || '') as MarketDay | '',
      price: numericPrice,
      minPrice: numericPrice,
      maxPrice: numericPrice,
      pricingMode: 'single',
      previousPrice: Number(pr.previousPrice) || numericPrice,
      qty: 10,
      photo: stall.image || '/src/assets/images/stall_foodstuff_grains_1796057905689.jpg',
      lastUpdated: pr.date,
    });
  }

  const ranked: RankedItemOffer[] = [];
  for (const [itemId, offers] of offerMap.entries()) {
    if (offers.length === 0) continue;
    const sorted = [...offers].sort((a, b) => a.price - b.price);
    const cheapest = sorted[0];
    const meta = metaMap.get(itemId)!;
    const avg = Math.round(sorted.reduce((sum, o) => sum + o.price, 0) / sorted.length);
    const savingsPercent = avg > cheapest.price ? Math.round(((avg - cheapest.price) / avg) * 100) : 0;
    const delta = cheapest.price - cheapest.previousPrice;
    const trend: 'down' | 'up' | 'steady' = delta < 0 ? 'down' : delta > 0 ? 'up' : 'steady';
    const trendPercent =
      cheapest.previousPrice > 0
        ? Math.round((Math.abs(delta) / cheapest.previousPrice) * 100)
        : 0;
    const highestPrice = Math.max(...sorted.map((o) => o.maxPrice ?? o.price));

    ranked.push({
      itemId,
      itemName: meta.itemName,
      category: meta.category,
      unit: meta.unit,
      tags: Array.from(meta.tags),
      description: meta.description,
      cheapestPrice: cheapest.price,
      cheapestMaxPrice: cheapest.maxPrice ?? cheapest.price,
      highestPrice,
      cheapestPricingMode: cheapest.pricingMode || 'single',
      cheapestPriceRangeNote: cheapest.priceRangeNote,
      cheapestPriceVariants: cheapest.priceVariants,
      cheapestPriceVaries: cheapest.priceVaries,
      previousPrice: cheapest.previousPrice,
      averagePrice: avg,
      savingsPercent,
      trend,
      trendPercent,
      cheapestMarketId: cheapest.marketId,
      cheapestMarketName: cheapest.marketName,
      cheapestState: (cheapest.state || '') as SEState,
      cheapestLga: cheapest.lga,
      cheapestMarketDay: (cheapest.marketDay || '') as MarketDay,
      cheapestStallId: cheapest.stallId,
      cheapestVendorName: cheapest.vendorName,
      lastUpdated: cheapest.lastUpdated || latestPriceDateByKey.get(itemId),
      updatedAtMs: cheapest.updatedAtMs ?? sorted.reduce<number | undefined>((max, o) => {
        if (!o.updatedAtMs) return max;
        return !max || o.updatedAtMs > max ? o.updatedAtMs : max;
      }, undefined),
      offers: sorted,
    });
  }

  return ranked.sort((a, b) => b.savingsPercent - a.savingsPercent || a.cheapestPrice - b.cheapestPrice);
}
