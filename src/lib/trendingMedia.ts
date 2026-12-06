export interface TrendingImagePreset {
  id: string;
  label: string;
  keywords: string[];
  imageUrl: string;
}

export const TRENDING_IMAGE_PRESETS: TrendingImagePreset[] = [
  {
    id: 'tomatoes',
    label: 'Tomatoes (Basket)',
    keywords: ['tomato', 'tomatoes'],
    imageUrl: '/src/assets/images/trending_tomatoes_basket_1796464318151.jpg',
  },
  {
    id: 'garri',
    label: 'Garri (Bowl)',
    keywords: ['garri', 'ijebu'],
    imageUrl: '/src/assets/images/trending_garri_bowl_1796464317855.jpg',
  },
  {
    id: 'yam',
    label: 'Yam (Tubers)',
    keywords: ['yam', 'ji ocha', 'tuber'],
    imageUrl: '/src/assets/images/trending_yam_tubers_1796464318160.jpg',
  },
  {
    id: 'pepper',
    label: 'Pepper (Fresh)',
    keywords: ['pepper', 'ose', 'rodo', 'tatashe', 'chili'],
    imageUrl: '/src/assets/images/trending_fresh_pepper_1796464319127.jpg',
  },
  {
    id: 'rice',
    label: 'Rice (Bag)',
    keywords: ['rice', 'abakaliki', 'grain'],
    imageUrl: '/src/assets/images/trending_bag_of_rice_1796464320518.jpg',
  },
  {
    id: 'onions',
    label: 'Onions (Basket)',
    keywords: ['onion', 'onions', 'yabas'],
    imageUrl: '/src/assets/images/trending_red_onions_1796464849575.jpg',
  },
  {
    id: 'stockfish',
    label: 'Stockfish (Dried)',
    keywords: ['stockfish', 'okporoko', 'dried fish', 'fish'],
    imageUrl: '/src/assets/images/trending_dried_stockfish_1796464318326.jpg',
  },
];

export const DEFAULT_TRENDING_TOMATO_IMAGE =
  '/src/assets/images/trending_tomatoes_basket_1796464318151.jpg';
export const DEFAULT_TRENDING_MARKET_IMAGE =
  '/src/assets/images/hero_igbo_market_1796057904451.jpg';

export const DEFAULT_MARKET_DAY_PICTURES: Record<'Eke' | 'Orie' | 'Afor' | 'Nkwo', { src: string; alt: string }> = {
  Eke: {
    src: '/src/assets/images/market_day_eke_1796466421838.jpg',
    alt: 'Busy Eke market with yam tubers, garri basins, and traders',
  },
  Orie: {
    src: '/src/assets/images/market_day_orie_1796466421506.jpg',
    alt: 'Orie market with fresh green vegetables, tomatoes, and pepper sellers',
  },
  Afor: {
    src: '/src/assets/images/market_day_afor_1796466421685.jpg',
    alt: 'Afor market with red palm oil, baskets of foodstuff, and grain sellers',
  },
  Nkwo: {
    src: '/src/assets/images/market_day_nkwo_1796466421823.jpg',
    alt: 'Nkwo market with fresh fruits, stockfish, meat and fish sellers',
  },
};

export const MARKET_DAY_META_IDS: Record<'Eke' | 'Orie' | 'Afor' | 'Nkwo', string> = {
  Eke: 'market_day_eke',
  Orie: 'market_day_orie',
  Afor: 'market_day_afor',
  Nkwo: 'market_day_nkwo',
};

const GENERIC_SEED_PLACEHOLDER = '/src/assets/images/hero_igbo_market_1796057904451.jpg';
const GENERIC_SEED_PLACEHOLDERS = new Set<string>([
  '/src/assets/images/hero_igbo_market_1796057904451.jpg',
  '/src/assets/images/stall_foodstuff_grains_1796057905689.jpg',
  '/src/assets/images/stall_fresh_produce_1796057906091.jpg',
  '/src/assets/images/stall_provisions_spices_1796057905710.jpg',
  '/src/assets/images/stall_building_hardware_1796057907495.jpg',
]);

/**
 * Returns true if the photo URL/data URI is a real vendor-uploaded picture
 * rather than an empty string or one of the built-in generic seed placeholders.
 */
export function isVendorUploadedPhoto(photo?: string | null): boolean {
  const clean = (photo || '').trim();
  return Boolean(clean && !GENERIC_SEED_PLACEHOLDERS.has(clean));
}

/**
 * Resolves a default high-resolution category market picture when a vendor
 * or legacy product has not uploaded a custom product or stall photo.
 */
export function getDefaultCategoryImage(category?: string | null): string {
  const cat = (category || '').trim().toLowerCase();
  if (
    cat.includes('vegetable') ||
    cat.includes('produce') ||
    cat.includes('fruit') ||
    cat.includes('tomato') ||
    cat.includes('pepper') ||
    cat.includes('onion')
  ) {
    return '/src/assets/images/stall_fresh_produce_1796057906091.jpg';
  }
  if (
    cat.includes('meat') ||
    cat.includes('fish') ||
    cat.includes('seafood') ||
    cat.includes('poultry') ||
    cat.includes('provision') ||
    cat.includes('spice') ||
    cat.includes('palm oil') ||
    cat.includes('drink') ||
    cat.includes('zobo') ||
    cat.includes('snack') ||
    cat.includes('chops') ||
    cat.includes('cake') ||
    cat.includes('bak') ||
    cat.includes('pastr')
  ) {
    return '/src/assets/images/stall_provisions_spices_1796057905710.jpg';
  }
  if (
    cat.includes('building') ||
    cat.includes('hardware') ||
    cat.includes('cement') ||
    cat.includes('iron') ||
    cat.includes('wood') ||
    cat.includes('plumb') ||
    cat.includes('paint') ||
    cat.includes('electronic') ||
    cat.includes('phone')
  ) {
    return '/src/assets/images/stall_building_hardware_1796057907495.jpg';
  }
  if (
    cat.includes('foodstuff') ||
    cat.includes('grain') ||
    cat.includes('rice') ||
    cat.includes('garri') ||
    cat.includes('beans') ||
    cat.includes('yam') ||
    cat.includes('tuber') ||
    cat.includes('flour')
  ) {
    return '/src/assets/images/stall_foodstuff_grains_1796057905689.jpg';
  }
  return DEFAULT_TRENDING_MARKET_IMAGE;
}

/**
 * Matches a trending item name, title, or ID to the vendor's uploaded photo FIRST,
 * then falls back to dedicated Nigerian market presets or default tomato basket photo.
 */
export function getTrendingItemImage(
  itemNameOrTitle?: string | null,
  fallbackPhoto?: string | null
): string {
  const cleanFallback = (fallbackPhoto || '').trim();
  if (isVendorUploadedPhoto(cleanFallback)) {
    return cleanFallback;
  }

  const text = (itemNameOrTitle || '').trim().toLowerCase();
  if (text) {
    for (const preset of TRENDING_IMAGE_PRESETS) {
      if (preset.keywords.some((kw) => text.includes(kw))) {
        return preset.imageUrl;
      }
    }
  }

  if (cleanFallback && cleanFallback !== GENERIC_SEED_PLACEHOLDER) {
    return cleanFallback;
  }

  return DEFAULT_TRENDING_TOMATO_IMAGE;
}

/**
 * Resolves a product picture with vendor photo strictly PRIMARY:
 * 1) Vendor-uploaded custom photo (non-empty and not one of the generic seed placeholders)
 * 2) Dedicated produce/product photo matching itemName (Tomatoes, Garri, Yam, Pepper, Rice, Onions, Stockfish)
 * 3) Default category picture (Foodstuff, Vegetables, Building Materials, Provisions, etc.)
 */
export function getPriceItemImage(
  itemName?: string | null,
  category?: string | null,
  uploadedPhoto?: string | null
): string {
  const cleanPhoto = (uploadedPhoto || '').trim();
  if (isVendorUploadedPhoto(cleanPhoto)) {
    return cleanPhoto;
  }

  const text = (itemName || '').trim().toLowerCase();
  if (text) {
    for (const preset of TRENDING_IMAGE_PRESETS) {
      if (preset.keywords.some((kw) => text.includes(kw))) {
        return preset.imageUrl;
      }
    }
  }

  return getDefaultCategoryImage(category);
}

/**
 * Resolves the primary display picture for a single StallItem:
 * Vendor-uploaded photo/gallery photo first, then preset/category fallback.
 */
export function resolveProductImage(params: {
  itemName?: string | null;
  category?: string | null;
  photo?: string | null;
  extraPhotos?: string[] | null;
}): string {
  const primary = (params.photo || '').trim();
  if (isVendorUploadedPhoto(primary)) {
    return primary;
  }
  if (Array.isArray(params.extraPhotos)) {
    const firstVendorExtra = params.extraPhotos.find((p) => isVendorUploadedPhoto(p));
    if (firstVendorExtra) {
      return firstVendorExtra.trim();
    }
  }
  if (primary) {
    return getPriceItemImage(params.itemName, params.category, primary);
  }
  return getPriceItemImage(params.itemName, params.category, null);
}

/**
 * Picks the primary picture across ranked offers for a product row:
 * 1) Cheapest offer's vendor-uploaded photo
 * 2) Any active offer's vendor-uploaded photo
 * 3) Name preset or category default
 */
export function pickOfferProductImage(
  itemName?: string | null,
  category?: string | null,
  offers?: Array<{ photo?: string | null }> | null
): string {
  const list = Array.isArray(offers) ? offers : [];
  if (list[0] && isVendorUploadedPhoto(list[0].photo)) {
    return (list[0].photo || '').trim();
  }
  const vendorOffer = list.find((o) => isVendorUploadedPhoto(o.photo));
  if (vendorOffer?.photo) {
    return vendorOffer.photo.trim();
  }
  return getPriceItemImage(itemName, category, list[0]?.photo);
}
