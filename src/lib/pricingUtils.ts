import { ProductPriceVariant, ProductPricingMode, StallItem } from '../types/market';

export const MISSING_PRICE_ERROR_MSG =
  'Please add price to help buyers find you. Buyers skip products without price.';

export const MISSING_PRICE_VENDOR_WARNING =
  'Add price to get more buyers - products without price get 70% less views';

export type PriceBracketFilter =
  | 'all'
  | 'under_2000'
  | '2000_5000'
  | '5000_15000'
  | 'above_15000';

export const PRICE_BRACKET_OPTIONS: Array<{
  value: PriceBracketFilter;
  label: string;
  min?: number;
  max?: number;
}> = [
  { value: 'all', label: 'All Prices' },
  { value: 'under_2000', label: 'Under ₦2,000', min: 1, max: 1999 },
  { value: '2000_5000', label: '₦2,000 - ₦5,000', min: 2000, max: 5000 },
  { value: '5000_15000', label: '₦5,000 - ₦15,000', min: 5000, max: 15000 },
  { value: 'above_15000', label: 'Above ₦15,000', min: 15001 },
];

export function formatNairaShort(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.max(0, Math.round(amount)) : 0;
  return `₦${safe.toLocaleString('en-NG')}`;
}

export interface ProductPriceLike {
  price: number;
  previousPrice?: number;
  priceVaries?: boolean;
  pricingMode?: ProductPricingMode;
  minPrice?: number;
  maxPrice?: number;
  priceRangeNote?: string;
  priceVariants?: ProductPriceVariant[];
  unit?: string;
}

export interface FormattedProductPrice {
  mode: ProductPricingMode;
  headline: string;
  tagLabel: string | null;
  noteLabel: string | null;
  fullText: string;
  minPrice: number;
  maxPrice: number;
  hasValidPrice: boolean;
  hasLegacyMissingPrice: boolean;
  variants: ProductPriceVariant[];
}

export function normalizeVariants(
  variants?: ProductPriceVariant[]
): ProductPriceVariant[] {
  if (!Array.isArray(variants)) return [];
  return variants
    .map((v) => ({
      label: String(v?.label || '').trim().slice(0, 48),
      price: Math.round(Number(v?.price) || 0),
    }))
    .filter((v) => v.label.length > 0 && Number.isFinite(v.price) && v.price > 0)
    .slice(0, 15);
}

export function getEffectivePriceBounds(item: ProductPriceLike): {
  mode: ProductPricingMode;
  minPrice: number;
  maxPrice: number;
  variants: ProductPriceVariant[];
  hasValidPrice: boolean;
} {
  const variants = normalizeVariants(item.priceVariants);
  const rawPrice = Number(item.price) || 0;
  const rawMin = Number(item.minPrice) || 0;
  const rawMax = Number(item.maxPrice) || 0;

  if (item.pricingMode === 'variants' || variants.length > 0) {
    if (variants.length > 0) {
      const prices = variants.map((v) => v.price);
      const min = Math.min(...prices);
      const max = Math.max(...prices);
      return {
        mode: 'variants',
        minPrice: min,
        maxPrice: max,
        variants,
        hasValidPrice: min > 0,
      };
    }
    if (rawPrice > 0) {
      return {
        mode: 'variants',
        minPrice: rawPrice,
        maxPrice: rawMax >= rawPrice ? rawMax : rawPrice,
        variants: [],
        hasValidPrice: true,
      };
    }
  }

  if (
    item.pricingMode === 'range' ||
    (rawMin > 0 && rawMax > rawMin)
  ) {
    const min = rawMin > 0 ? Math.round(rawMin) : Math.round(rawPrice);
    const max = rawMax >= min ? Math.round(rawMax) : min;
    if (min > 0) {
      return {
        mode: 'range',
        minPrice: min,
        maxPrice: max,
        variants: [],
        hasValidPrice: true,
      };
    }
  }

  if (rawPrice > 0) {
    return {
      mode: item.pricingMode === 'range' ? 'range' : 'single',
      minPrice: Math.round(rawPrice),
      maxPrice: Math.round(rawMax >= rawPrice ? rawMax : rawPrice),
      variants: [],
      hasValidPrice: true,
    };
  }

  return {
    mode: item.pricingMode || (item.priceVaries ? 'range' : 'single'),
    minPrice: 0,
    maxPrice: 0,
    variants: [],
    hasValidPrice: false,
  };
}

export function formatProductPriceDisplay(
  item: ProductPriceLike
): FormattedProductPrice {
  const { mode, minPrice, maxPrice, variants, hasValidPrice } =
    getEffectivePriceBounds(item);
  const cleanNote = (item.priceRangeNote || '').trim();

  if (!hasValidPrice) {
    return {
      mode,
      headline: 'Price not added yet',
      tagLabel: null,
      noteLabel: 'Vendor updating price',
      fullText: 'Price not added yet',
      minPrice: 0,
      maxPrice: 0,
      hasValidPrice: false,
      hasLegacyMissingPrice: true,
      variants: [],
    };
  }

  if (mode === 'variants') {
    const headline =
      variants.length > 1 && maxPrice > minPrice
        ? `From ${formatNairaShort(minPrice)}`
        : maxPrice > minPrice
          ? `${formatNairaShort(minPrice)} - ${formatNairaShort(maxPrice)}`
          : `From ${formatNairaShort(minPrice)}`;
    const tagLabel = 'Price Varies by Size';
    return {
      mode: 'variants',
      headline,
      tagLabel,
      noteLabel: cleanNote || `${variants.length} size${variants.length === 1 ? '' : 's'}`,
      fullText: `${headline} • ${tagLabel}`,
      minPrice,
      maxPrice,
      hasValidPrice: true,
      hasLegacyMissingPrice: false,
      variants,
    };
  }

  if (mode === 'range' || (item.priceVaries && maxPrice > minPrice)) {
    const headline =
      maxPrice > minPrice
        ? `${formatNairaShort(minPrice)} - ${formatNairaShort(maxPrice)}`
        : formatNairaShort(minPrice);
    const tagLabel = 'Price Varies by Size';
    const noteLabel = cleanNote || 'Depends on size';
    return {
      mode: 'range',
      headline,
      tagLabel,
      noteLabel,
      fullText: `${headline} • ${tagLabel}`,
      minPrice,
      maxPrice,
      hasValidPrice: true,
      hasLegacyMissingPrice: false,
      variants: [],
    };
  }

  const headline = formatNairaShort(minPrice);
  const tagLabel = item.priceVaries ? 'Price Varies by Size' : null;
  return {
    mode: 'single',
    headline,
    tagLabel,
    noteLabel: cleanNote || null,
    fullText: tagLabel ? `${headline} • ${tagLabel}` : headline,
    minPrice,
    maxPrice: minPrice,
    hasValidPrice: true,
    hasLegacyMissingPrice: false,
    variants: [],
  };
}

export function isLegacyUnpricedProduct(item: StallItem): boolean {
  return !getEffectivePriceBounds(item).hasValidPrice;
}

export function matchesPriceFilter(
  item: ProductPriceLike,
  bracket: PriceBracketFilter,
  customMin?: number,
  customMax?: number
): boolean {
  const { minPrice, maxPrice, hasValidPrice } = getEffectivePriceBounds(item);
  const hasCustomMin = typeof customMin === 'number' && Number.isFinite(customMin) && customMin > 0;
  const hasCustomMax = typeof customMax === 'number' && Number.isFinite(customMax) && customMax > 0;

  if (bracket === 'all' && !hasCustomMin && !hasCustomMax) {
    return true;
  }
  if (!hasValidPrice) {
    return false;
  }

  const preset = PRICE_BRACKET_OPTIONS.find((opt) => opt.value === bracket);
  const filterMin = hasCustomMin ? customMin! : preset?.min;
  const filterMax = hasCustomMax ? customMax! : preset?.max;

  if (typeof filterMin === 'number' && maxPrice < filterMin) return false;
  if (typeof filterMax === 'number' && minPrice > filterMax) return false;
  return true;
}
