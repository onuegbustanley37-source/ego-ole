export type PushAudience =
  | 'all'
  | 'buyers'
  | 'vendors'
  | 'anambra'
  | 'imo'
  | 'enugu'
  | 'abia'
  | 'ebonyi';

export type PushCategoryKey =
  | 'launch_daily'
  | 'products_prices'
  | 'delivery_orders'
  | 'services_system'
  | 'christmas_seasonal';

export type PushRepeatFrequency = 'once' | 'daily' | 'weekly';

export type ScheduledPushStatus = 'Scheduled' | 'Sent' | 'Cancelled' | 'Failed';

export type TimeBasedPushPeriod = 'morning' | 'afternoon' | 'night';

export interface PushNotificationTemplate {
  id: string;
  number: number;
  category: PushCategoryKey;
  categoryLabel: string;
  title: string;
  message: string;
  defaultAudience: PushAudience;
  triggerType: 'manual' | 'auto_schedule' | 'auto_event';
  triggerLabel: string;
  scheduleDescription: string;
  enabled: boolean;
  imageUrl?: string;
}

export interface ScheduledPushRecord {
  id: string;
  templateId?: string;
  title: string;
  message: string;
  audience: PushAudience;
  targetState?: string;
  repeat?: PushRepeatFrequency;
  imageUrl?: string;
  targetUrl?: string;
  status: ScheduledPushStatus;
  scheduledFor: string;
  createdAt: string;
  sentAt?: string;
  openRate?: string;
  deliveredCount?: number;
  onesignalSent?: number;
  webPushSent?: number;
  error?: string;
  triggerKey?: string;
}

export interface AutoPushSettings {
  id: string;
  masterEnabled: boolean;
  newVendorEnabled: boolean;
  newProductEnabled: boolean;
  priceDropEnabled: boolean;
  newStallEnabled: boolean;
  vendorPromoEnabled: boolean;
  newServiceEnabled: boolean;
  morningEnabled: boolean;
  morningTime: string; // HH:mm (24h WAT)
  afternoonEnabled: boolean;
  afternoonTime: string; // HH:mm (24h WAT)
  nightEnabled: boolean;
  nightTime: string; // HH:mm (24h WAT)
  updatedAt?: string;
}

export const DEFAULT_AUTO_PUSH_SETTINGS: AutoPushSettings = {
  id: 'default',
  masterEnabled: true,
  newVendorEnabled: true,
  newProductEnabled: true,
  priceDropEnabled: true,
  newStallEnabled: true,
  vendorPromoEnabled: true,
  newServiceEnabled: true,
  morningEnabled: true,
  morningTime: '07:00',
  afternoonEnabled: true,
  afternoonTime: '13:00',
  nightEnabled: true,
  nightTime: '19:00',
};

export const SOUTH_EAST_STATES = ['Anambra', 'Imo', 'Enugu', 'Abia', 'Ebonyi'] as const;

export const PUSH_TARGET_STATE_OPTIONS: Array<{ id: PushAudience; label: string; stateValue: string }> = [
  { id: 'all', label: 'All South East', stateValue: 'South East' },
  { id: 'anambra', label: 'Anambra', stateValue: 'Anambra' },
  { id: 'imo', label: 'Imo', stateValue: 'Imo' },
  { id: 'enugu', label: 'Enugu', stateValue: 'Enugu' },
  { id: 'abia', label: 'Abia', stateValue: 'Abia' },
  { id: 'ebonyi', label: 'Ebonyi', stateValue: 'Ebonyi' },
];

export const PUSH_AUDIENCE_OPTIONS: Array<{ id: PushAudience; label: string }> = [
  { id: 'all', label: 'All South East' },
  { id: 'buyers', label: 'Buyers (All SE)' },
  { id: 'vendors', label: 'Vendors (All SE)' },
  { id: 'anambra', label: 'Anambra' },
  { id: 'imo', label: 'Imo' },
  { id: 'enugu', label: 'Enugu' },
  { id: 'abia', label: 'Abia' },
  { id: 'ebonyi', label: 'Ebonyi' },
];

export const PUSH_REPEAT_OPTIONS: Array<{ id: PushRepeatFrequency; label: string }> = [
  { id: 'once', label: 'Once' },
  { id: 'daily', label: 'Daily' },
  { id: 'weekly', label: 'Weekly' },
];

export function audienceToStateLabel(audience?: string | null): string {
  const clean = (audience || 'all').trim().toLowerCase();
  if (clean === 'anambra') return 'Anambra';
  if (clean === 'imo') return 'Imo';
  if (clean === 'enugu') return 'Enugu';
  if (clean === 'abia') return 'Abia';
  if (clean === 'ebonyi') return 'Ebonyi';
  return 'South East';
}

export function normalizeStateToAudience(state?: string | null): PushAudience {
  const clean = (state || '').trim().toLowerCase();
  if (clean.includes('anambra')) return 'anambra';
  if (clean.includes('imo')) return 'imo';
  if (clean.includes('enugu')) return 'enugu';
  if (clean.includes('abia')) return 'abia';
  if (clean.includes('ebonyi')) return 'ebonyi';
  return 'all';
}

export function normalizeMarketTypeLabel(rawType?: string | null): 'Online' | 'Physical Market' {
  const clean = (rawType || '').trim().toLowerCase();
  if (
    clean === 'online' ||
    clean.includes('online') ||
    clean.includes('home-based') ||
    clean.includes('home based') ||
    clean.includes('delivery only')
  ) {
    return 'Online';
  }
  return 'Physical Market';
}

/**
 * State + Online targeting rule:
 * - Online stall -> send to All South East ('all')
 * - Physical Market -> send to users in SAME STATE as vendor
 */
export function resolveTargetAudienceForEvent(input: {
  state?: string | null;
  marketType?: string | null;
}): PushAudience {
  if (normalizeMarketTypeLabel(input.marketType) === 'Online') {
    return 'all';
  }
  return normalizeStateToAudience(input.state);
}

/**
 * STRICT BRAND NAME RULE FOR PUBLIC PUSH NOTIFICATIONS:
 * Always maps {{vendor_name}} to stall_name / brand_name, then business_name.
 * Never uses full_name / real personal name, emails, or phone numbers.
 * Falls back to "A Vendor in {state}".
 */
export function resolveVendorBrandName(input: {
  stallName?: string | null;
  brandName?: string | null;
  businessName?: string | null;
  realName?: string | null;
  fullName?: string | null;
  state?: string | null;
}): string {
  const isUnsafe = (value?: string | null): boolean => {
    const clean = (value || '').trim();
    if (!clean || clean.length < 2) return true;
    if (clean.includes('@')) return true;
    if (/^unnamed vendor/i.test(clean)) return true;
    if (/^a vendor\b/i.test(clean)) return true;
    if (/^vendor[\s_-]*\d*$/i.test(clean)) return true;
    if (/^\+?\d[\d\s-]{6,}$/.test(clean)) return true;
    return false;
  };

  const candidates = [
    input.brandName,
    input.stallName,
    input.businessName,
    input.realName,
    input.fullName,
  ];
  for (const cand of candidates) {
    if (!isUnsafe(cand)) {
      return (cand || '').trim();
    }
  }
  return '';
}

export function buildVendorJoinPushCopy(params: {
  location: string;
  realName?: string | null;
  brandName?: string | null;
  stallName?: string | null;
}): { title: string; message: string } {
  const loc = (params.location || '').trim() || 'South East';
  const cleanUnsafe = (value?: string | null): string => {
    const clean = (value || '').trim();
    if (!clean || clean.length < 2) return '';
    if (clean.includes('@')) return '';
    if (/^unnamed vendor/i.test(clean)) return '';
    if (/^a vendor\b/i.test(clean)) return '';
    if (/^market vendor$/i.test(clean)) return '';
    if (/^\+?\d[\d\s-]{6,}$/.test(clean)) return '';
    return clean;
  };
  const real = cleanUnsafe(params.realName);
  const rawBrand = cleanUnsafe(params.brandName) || cleanUnsafe(params.stallName);
  const hasDistinctBrand = Boolean(
    rawBrand && real && rawBrand.toLowerCase() !== real.toLowerCase()
  );

  const who = hasDistinctBrand
    ? `${rawBrand} by ${real}`
    : real || rawBrand || 'New Vendor';
  const title = `New Vendor Join For ${loc}!`;
  const message = `New Vendor Join For ${loc}! ${who} don join EGO OLE for ${loc}. Welcome am, check their stall now.`;
  return { title, message };
}

export function buildNewProductPushCopy(params: {
  location: string;
  vendorDisplayName?: string | null;
  realName?: string | null;
  brandName?: string | null;
  stallName?: string | null;
  productName?: string | null;
  price?: number | string | null;
}): { title: string; message: string } {
  const loc = (params.location || '').trim() || 'South East';
  const cleanUnsafe = (value?: string | null): string => {
    const clean = (value || '').trim();
    if (!clean || clean.length < 2) return '';
    if (clean.includes('@')) return '';
    if (/^unnamed vendor/i.test(clean)) return '';
    if (/^a vendor\b/i.test(clean)) return '';
    if (/^\+?\d[\d\s-]{6,}$/.test(clean)) return '';
    return clean;
  };
  const vendorDisp =
    cleanUnsafe(params.vendorDisplayName) ||
    cleanUnsafe(params.brandName) ||
    cleanUnsafe(params.stallName) ||
    cleanUnsafe(params.realName) ||
    'Trusted Vendor';
  const product = (params.productName || '').trim() || 'Fresh Item';
  const priceText = formatPushPrice(params.price);
  const title = `New Product for ${loc}!`;
  const message = `New Product for ${loc}! ${vendorDisp} just add ${product} for ₦${priceText} for ${loc}. Check am now.`;
  return { title, message };
}

export interface PushTemplateVariables {
  state?: string | null;
  vendorName?: string | null;
  productName?: string | null;
  marketName?: string | null;
  marketType?: string | null;
  marketLocation?: string | null;
  price?: number | string | null;
}

export function formatPushPrice(price?: number | string | null): string {
  if (price === undefined || price === null || price === '') return '0';
  const num = Number(String(price).replace(/[^\d.]/g, ''));
  if (!Number.isFinite(num) || num <= 0) return String(price).trim() || '0';
  return Math.round(num).toLocaleString('en-NG');
}

export function renderPushTemplateText(
  text: string,
  vars: PushTemplateVariables = {}
): string {
  const stateVal = (vars.state || '').trim() || 'South East';
  const vendorVal = (vars.vendorName || '').trim() || `A Vendor in ${stateVal}`;
  const productVal = (vars.productName || '').trim() || 'Fresh Market Item';
  const marketTypeVal = vars.marketType
    ? normalizeMarketTypeLabel(vars.marketType)
    : 'Online';
  const marketVal =
    (vars.marketName || '').trim() ||
    (marketTypeVal === 'Online' ? 'Online Stall' : `${stateVal} Market`);
  const locationVal =
    (vars.marketLocation || '').trim() || `${marketVal}, ${stateVal}`;
  const priceVal = formatPushPrice(vars.price);

  return (text || '')
    .replace(/\{\{\s*vendor_state\s*\}\}/gi, stateVal)
    .replace(/\{\{\s*state\s*\}\}/gi, stateVal)
    .replace(/\{\{\s*vendor_name\s*\}\}/gi, vendorVal)
    .replace(/\{\{\s*product_name\s*\}\}/gi, productVal)
    .replace(/\{\{\s*market_name\s*\}\}/gi, marketVal)
    .replace(/\{\{\s*market_type\s*\}\}/gi, marketTypeVal)
    .replace(/\{\{\s*market_location\s*\}\}/gi, locationVal)
    .replace(/\{\{\s*price\s*\}\}/gi, priceVal)
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export const TIME_BASED_PUSH_TEMPLATES: Record<
  TimeBasedPushPeriod,
  {
    id: string;
    title: string;
    message: string;
    fallbackMessage: string;
    defaultTime: string;
    tagsLabel: string;
  }
> = {
  morning: {
    id: 'time_morning',
    title: 'EGO OLE? - Good Morning {{state}}! 24/7',
    message:
      'Good morning {{state}}! EGO OLE? dey open 24/7 for {{market_name}}. Your night orders from {{vendor_name}} go deliver this morning. Fresh {{product_name}} don enter. Know Before You Buy!',
    fallbackMessage:
      'Good morning {{state}}! EGO OLE? dey open 24/7 for {{market_name}}. Check fresh produce, breakfast & morning deliveries today. Know Before You Buy!',
    defaultTime: '07:00',
    tagsLabel: 'Morning / Fresh / Breakfast / Farm Produce',
  },
  afternoon: {
    id: 'time_afternoon',
    title: 'EGO OLE? - Lunch Time For {{state}}!',
    message:
      'Lunch time for {{state}}! {{vendor_name}} for {{market_name}} ({{market_type}}) get {{product_name}} with fast delivery. Order for EGO OLE? now, we dey open 24/7!',
    fallbackMessage:
      'Lunch time for {{state}}! Check fast delivery, promos & price drops on EGO OLE? {{market_name}}. Order anytime, we dey open 24/7!',
    defaultTime: '13:00',
    tagsLabel: 'Lunch / Delivery / Promo / Price Drop',
  },
  night: {
    id: 'time_night',
    title: 'EGO OLE? - We Dey Open 24/7 {{state}}!',
    message:
      'EGO OLE? {{state}} still dey open 24/7! Order {{product_name}} now from {{vendor_name}} for {{market_name}}. Vendor go see am and deliver for morning!',
    fallbackMessage:
      'EGO OLE? {{state}} still dey open 24/7! Order tonight from trusted vendors for {{market_name}}, vendor go deliver for morning! Know Before You Buy!',
    defaultTime: '19:00',
    tagsLabel: 'Dinner / Night Food / Night Order / Evening',
  },
};

export const NIGHT_ORDER_VENDOR_TEMPLATE = {
  title: 'EGO OLE? - New Night Order!',
  message:
    'New Order for {{product_name}} from EGO OLE? {{state}} — Deliver for morning',
};

const TIME_PERIOD_KEYWORDS: Record<TimeBasedPushPeriod, string[]> = {
  morning: [
    'morning',
    'fresh',
    'breakfast',
    'farm',
    'produce',
    'smoothie',
    'parfait',
    'milkshake',
    'juice',
    'fruit',
    'vegetable',
    'tomato',
    'pepper',
    'yam',
    'plantain',
    'egg',
    'bread',
    'pap',
    'akara',
    'tea',
    'coffee',
    'milk',
    'oat',
    'granola',
    'provision',
    'dairy',
    'agro',
  ],
  afternoon: [
    'lunch',
    'delivery',
    'deliver',
    'promo',
    'discount',
    'drop',
    'deal',
    'rice',
    'jollof',
    'stew',
    'soup',
    'swallow',
    'meal',
    'chicken',
    'meat',
    'fish',
    'shawarma',
    'burger',
    'drink',
    'snack',
    'combo',
    'fast food',
    'restaurant',
    'food',
  ],
  night: [
    'dinner',
    'night',
    'evening',
    'suya',
    'grill',
    'barbecue',
    'bbq',
    'pepper soup',
    'peppersoup',
    'shawarma',
    'sharwama',
    'pasta',
    'noodle',
    'rice',
    'small chops',
    'food',
    'meal',
    'fish',
    'chicken',
    'order',
    'night order',
    'catering',
  ],
};

export function matchesTimePeriodCategory(
  period: TimeBasedPushPeriod,
  searchableText: string
): boolean {
  const hay = (searchableText || '').toLowerCase();
  if (!hay.trim()) return false;
  return TIME_PERIOD_KEYWORDS[period].some((kw) => hay.includes(kw));
}

export const PRELOADED_PUSH_TEMPLATES: PushNotificationTemplate[] = [
  // =========================================================================
  // A. LAUNCH / DAILY (1 - 2) — 24/7 NEVER CLOSING
  // =========================================================================
  {
    id: 'tpl_01',
    number: 1,
    category: 'launch_daily',
    categoryLabel: 'A. LAUNCH / DAILY',
    title: 'EGO OLE? - Market Don Open For {{state}}! 24/7',
    message:
      'Good morning {{state}}! EGO OLE? market don open 24/7 for {{market_name}}. Check real prices before you buy today. Know Before You Buy!',
    defaultAudience: 'all',
    triggerType: 'auto_schedule',
    triggerLabel: 'Manual / Daily 24/7 Schedule',
    scheduleDescription: 'Daily morning market opening reminder (default 7:00 AM WAT)',
    enabled: true,
  },
  {
    id: 'tpl_02',
    number: 2,
    category: 'launch_daily',
    categoryLabel: 'A. LAUNCH / DAILY',
    title: 'EGO OLE? - We Dey Open 24/7 For {{state}}!',
    message:
      'EGO OLE? {{state}} no dey close! Order anytime from {{vendor_name}} for {{market_name}}. Vendor go deliver for morning. Know Before You Buy!',
    defaultAudience: 'all',
    triggerType: 'manual',
    triggerLabel: 'Manual / 24/7 Reminder',
    scheduleDescription: 'Reminds buyers EGO OLE? stays open 24/7 — order tonight, morning delivery',
    enabled: true,
  },

  // =========================================================================
  // B. PRODUCTS & PRICES (3 - 12)
  // =========================================================================
  {
    id: 'tpl_03',
    number: 3,
    category: 'products_prices',
    categoryLabel: 'B. PRODUCTS & PRICES',
    title: 'New Product for {{state}}!',
    message:
      'New Product for {{state}}! {{vendor_name}} just add {{product_name}} for ₦{{price}} for {{state}}. Check am now.',
    defaultAudience: 'all',
    triggerType: 'auto_event',
    triggerLabel: 'Auto: New Product Added',
    scheduleDescription: 'Auto-sent once when a vendor adds a new product (same state or All SE if Online)',
    enabled: true,
  },
  {
    id: 'tpl_04',
    number: 4,
    category: 'products_prices',
    categoryLabel: 'B. PRODUCTS & PRICES',
    title: 'EGO OLE? - Price Don Drop For {{state}}!',
    message:
      '{{product_name}} price don drop to ₦{{price}} for EGO OLE? {{state}} — {{vendor_name}} for {{market_name}}. Know Before You Buy!',
    defaultAudience: 'all',
    triggerType: 'auto_event',
    triggerLabel: 'Auto: Price Drop',
    scheduleDescription: 'Auto-sent once when a vendor lowers a product price',
    enabled: true,
  },
  {
    id: 'tpl_05',
    number: 5,
    category: 'products_prices',
    categoryLabel: 'B. PRODUCTS & PRICES',
    title: 'EGO OLE? - New Stall Open For {{state}}!',
    message:
      '{{vendor_name}} don open new stall for EGO OLE? {{state}} for {{market_name}} ({{market_type}}). Go see their products now!',
    defaultAudience: 'all',
    triggerType: 'auto_event',
    triggerLabel: 'Auto: New Stall Opened',
    scheduleDescription: 'Auto-sent once when a new vendor stall opens',
    enabled: true,
  },
  {
    id: 'tpl_06',
    number: 6,
    category: 'products_prices',
    categoryLabel: 'B. PRODUCTS & PRICES',
    title: 'EGO OLE? - Today Na Market Day For {{state}}',
    message:
      'Today na market day for {{state}}! Check EGO OLE? first for {{market_name}}, know real prices before you buy. Know Before You Buy!',
    defaultAudience: 'all',
    triggerType: 'auto_schedule',
    triggerLabel: 'Auto: Market Day 6:00 AM',
    scheduleDescription: 'Morning reminder synchronized with Igbo 4-day market cycle',
    enabled: true,
  },
  {
    id: 'tpl_07',
    number: 7,
    category: 'products_prices',
    categoryLabel: 'B. PRODUCTS & PRICES',
    title: 'EGO OLE? - Weekend Special For {{state}}!',
    message:
      'Weekend special don start for EGO OLE? {{state}}! Fresh products, good prices from trusted vendors for {{market_name}}. We dey open 24/7!',
    defaultAudience: 'all',
    triggerType: 'auto_schedule',
    triggerLabel: 'Auto: Friday 6:00 PM',
    scheduleDescription: 'Weekend special deals alert across all 5 South East states',
    enabled: true,
  },
  {
    id: 'tpl_08',
    number: 8,
    category: 'products_prices',
    categoryLabel: 'B. PRODUCTS & PRICES',
    title: 'EGO OLE? - {{product_name}} Dey Finish For {{state}}!',
    message:
      '{{product_name}} from {{vendor_name}} for EGO OLE? {{state}} for {{market_name}} dey finish. Order now, we dey open 24/7!',
    defaultAudience: 'all',
    triggerType: 'manual',
    triggerLabel: 'Manual / Stock Alert',
    scheduleDescription: 'Urgency alert when popular items are running low',
    enabled: true,
  },
  {
    id: 'tpl_09',
    number: 9,
    category: 'products_prices',
    categoryLabel: 'B. PRODUCTS & PRICES',
    title: 'EGO OLE? - Vendor Promo Dey Run For {{state}}!',
    message:
      'EGO OLE? Vendor Promo dey run for {{state}}! {{vendor_name}} for {{market_name}} get promo for {{product_name}}. Check am now!',
    defaultAudience: 'all',
    triggerType: 'auto_event',
    triggerLabel: 'Auto: Vendor Promo Started',
    scheduleDescription: 'Auto-sent once when a vendor launches a promo',
    enabled: true,
  },
  {
    id: 'tpl_10',
    number: 10,
    category: 'products_prices',
    categoryLabel: 'B. PRODUCTS & PRICES',
    title: 'EGO OLE? - Fresh Season Produce For {{state}}!',
    message:
      'Fresh seasonal {{product_name}} don enter EGO OLE? {{state}} from {{vendor_name}} for {{market_name}}. Buy fresh, buy safe!',
    defaultAudience: 'all',
    triggerType: 'manual',
    triggerLabel: 'Manual / Seasonal',
    scheduleDescription: 'Fresh seasonal produce & harvest update',
    enabled: true,
  },
  {
    id: 'tpl_11',
    number: 11,
    category: 'products_prices',
    categoryLabel: 'B. PRODUCTS & PRICES',
    title: 'EGO OLE? - Flash Sale For {{state}}!',
    message:
      'Flash Sale for EGO OLE? {{state}}! {{product_name}} for cheap price now from {{vendor_name}}. Order now, we dey open 24/7!',
    defaultAudience: 'all',
    triggerType: 'manual',
    triggerLabel: 'Manual / Flash Sale',
    scheduleDescription: '24/7 flash discount announcement',
    enabled: true,
  },
  {
    id: 'tpl_12',
    number: 12,
    category: 'products_prices',
    categoryLabel: 'B. PRODUCTS & PRICES',
    title: 'New Vendor Join For {{state}}!',
    message:
      'New Vendor Join For {{state}}! {{vendor_name}} don join EGO OLE for {{state}}. Welcome am, check their stall now.',
    defaultAudience: 'all',
    triggerType: 'auto_event',
    triggerLabel: 'Auto: New Vendor Joined',
    scheduleDescription: 'Auto-sent once when a new vendor joins (Brand by Real Name, or Real Name if no Brand)',
    enabled: true,
  },

  // =========================================================================
  // C. DELIVERY & ORDERS (13 - 18)
  // =========================================================================
  {
    id: 'tpl_13',
    number: 13,
    category: 'delivery_orders',
    categoryLabel: 'C. DELIVERY & ORDERS',
    title: 'EGO OLE? - Delivery Don Ready For {{state}}!',
    message:
      'Good news {{state}}! {{vendor_name}} for EGO OLE? for {{market_name}} don get delivery now. Order anytime, dem go bring am come!',
    defaultAudience: 'all',
    triggerType: 'manual',
    triggerLabel: 'Manual / Delivery',
    scheduleDescription: 'Delivery availability update for buyers',
    enabled: true,
  },
  {
    id: 'tpl_14',
    number: 14,
    category: 'delivery_orders',
    categoryLabel: 'C. DELIVERY & ORDERS',
    title: 'EGO OLE? - Small Delay For {{state}}',
    message:
      'Sorry, your EGO OLE? order from {{vendor_name}} for {{state}} for {{market_name}} get small delay. E dey come, thank you for patience.',
    defaultAudience: 'all',
    triggerType: 'manual',
    triggerLabel: 'Manual / Order Update',
    scheduleDescription: 'Honest delay notice to reassure waiting buyers',
    enabled: true,
  },
  {
    id: 'tpl_15',
    number: 15,
    category: 'delivery_orders',
    categoryLabel: 'C. DELIVERY & ORDERS',
    title: 'EGO OLE? - Order Don Enter!',
    message:
      'Thank you! Your EGO OLE? order for {{product_name}} from {{vendor_name}} for {{state}} don confirm. Vendor go contact you soon.',
    defaultAudience: 'all',
    triggerType: 'manual',
    triggerLabel: 'Manual / Order Confirmed',
    scheduleDescription: 'Order confirmation message after buyer submits order',
    enabled: true,
  },
  {
    id: 'tpl_16',
    number: 16,
    category: 'delivery_orders',
    categoryLabel: 'C. DELIVERY & ORDERS',
    title: 'EGO OLE? - Your Order Don Ready For {{state}}!',
    message:
      'Your EGO OLE? order from {{vendor_name}} for {{state}} don ready! Vendor go deliver for morning or you fit pick am.',
    defaultAudience: 'all',
    triggerType: 'manual',
    triggerLabel: 'Manual / Order Ready',
    scheduleDescription: 'Ready for morning delivery or pickup notification',
    enabled: true,
  },
  {
    id: 'tpl_17',
    number: 17,
    category: 'delivery_orders',
    categoryLabel: 'C. DELIVERY & ORDERS',
    title: 'EGO OLE? - Order Don Deliver!',
    message:
      'Your EGO OLE? order for {{product_name}} don deliver for {{state}}. Thank you for shopping safe with EGO OLE?!',
    defaultAudience: 'all',
    triggerType: 'manual',
    triggerLabel: 'Manual / Order Delivered',
    scheduleDescription: 'Confirmation after delivery completes',
    enabled: true,
  },
  {
    id: 'tpl_18',
    number: 18,
    category: 'delivery_orders',
    categoryLabel: 'C. DELIVERY & ORDERS',
    title: 'EGO OLE? - Payment Don Enter!',
    message:
      'EGO OLE? don confirm your payment for {{product_name}} from {{vendor_name}} for {{state}}. Your order dey process now.',
    defaultAudience: 'all',
    triggerType: 'manual',
    triggerLabel: 'Manual / Payment',
    scheduleDescription: 'Payment confirmation alert for orders',
    enabled: true,
  },

  // =========================================================================
  // D. SERVICES & SYSTEM (19 - 21)
  // =========================================================================
  {
    id: 'tpl_19',
    number: 19,
    category: 'services_system',
    categoryLabel: 'D. SERVICES & SYSTEM',
    title: 'EGO OLE? - New Service For {{state}}!',
    message:
      'New service don enter EGO OLE? {{state}}! {{vendor_name}} for {{market_name}} dey offer {{product_name}}. Book now, we dey open 24/7!',
    defaultAudience: 'all',
    triggerType: 'auto_event',
    triggerLabel: 'Auto: New Service Added',
    scheduleDescription: 'Auto-sent once when a vendor adds a new service listing',
    enabled: true,
  },
  {
    id: 'tpl_20',
    number: 20,
    category: 'services_system',
    categoryLabel: 'D. SERVICES & SYSTEM',
    title: 'EGO OLE? - Happy Celebration {{state}}!',
    message:
      'EGO OLE? dey wish {{state}} happy celebration! Check festive prices for Anambra, Imo, Enugu, Abia, Ebonyi. Know Before You Buy!',
    defaultAudience: 'all',
    triggerType: 'manual',
    triggerLabel: 'Manual / Holiday',
    scheduleDescription: 'General festive greeting across the 5 South East states',
    enabled: true,
  },
  {
    id: 'tpl_21',
    number: 21,
    category: 'services_system',
    categoryLabel: 'D. SERVICES & SYSTEM',
    title: 'EGO OLE? - Welcome To South East Market!',
    message:
      'Welcome to EGO OLE? — Anambra, Imo, Enugu, Abia, Ebonyi in one app. Find vendors, compare prices, buy with confidence! We dey open 24/7!',
    defaultAudience: 'all',
    triggerType: 'manual',
    triggerLabel: 'Manual / Welcome',
    scheduleDescription: 'Welcome / app update announcement for all users',
    enabled: true,
  },

  // =========================================================================
  // E. CHRISTMAS + SEASONAL + FESTIVE (22 - 31)
  // =========================================================================
  {
    id: 'tpl_22',
    number: 22,
    category: 'christmas_seasonal',
    categoryLabel: 'E. CHRISTMAS & SEASONAL',
    title: 'EGO OLE? - Merry Christmas {{state}}!',
    message:
      'Merry Christmas from EGO OLE? {{state}}! Check Christmas prices for rice, chicken, tomatoes for all South East. We dey open 24/7!',
    defaultAudience: 'all',
    triggerType: 'auto_schedule',
    triggerLabel: 'Seasonal: Dec 24 (Christmas Eve)',
    scheduleDescription: 'Christmas Eve message (auto/schedulable Dec 24 at 8:00 AM WAT)',
    enabled: true,
  },
  {
    id: 'tpl_23',
    number: 23,
    category: 'christmas_seasonal',
    categoryLabel: 'E. CHRISTMAS & SEASONAL',
    title: 'EGO OLE? - Merry Christmas South East!',
    message:
      'Merry Christmas from EGO OLE?! Anambra, Imo, Enugu, Abia, Ebonyi — Enjoy with trusted vendors, real prices. www.egooleapp.com.ng',
    defaultAudience: 'all',
    triggerType: 'auto_schedule',
    triggerLabel: 'Seasonal: Dec 25 (Christmas Day)',
    scheduleDescription: 'Christmas Day celebration across all 5 South East states',
    enabled: true,
  },
  {
    id: 'tpl_24',
    number: 24,
    category: 'christmas_seasonal',
    categoryLabel: 'E. CHRISTMAS & SEASONAL',
    title: 'EGO OLE? - After Christmas Sale For {{state}}!',
    message:
      'After Christmas sale don start for EGO OLE? {{state}}! Prices don drop, order now, we dey open 24/7!',
    defaultAudience: 'all',
    triggerType: 'auto_schedule',
    triggerLabel: 'Seasonal: Dec 26 (Boxing Day)',
    scheduleDescription: 'Boxing Day price drop & clearance campaign',
    enabled: true,
  },
  {
    id: 'tpl_25',
    number: 25,
    category: 'christmas_seasonal',
    categoryLabel: 'E. CHRISTMAS & SEASONAL',
    title: 'EGO OLE? - Happy New Year {{state}}!',
    message:
      'EGO OLE? dey wish {{state}} Happy New Year! New year, new prices, same trusted vendors. Know Before You Buy!',
    defaultAudience: 'all',
    triggerType: 'auto_schedule',
    triggerLabel: 'Seasonal: Dec 31 (New Year Eve)',
    scheduleDescription: 'New Year Eve wishes & fresh prices alert',
    enabled: true,
  },
  {
    id: 'tpl_26',
    number: 26,
    category: 'christmas_seasonal',
    categoryLabel: 'E. CHRISTMAS & SEASONAL',
    title: 'EGO OLE? - Happy New Year South East!',
    message:
      'Happy New Year from EGO OLE?! 2026 go sweet for Anambra, Imo, Enugu, Abia, Ebonyi. Start year with real prices!',
    defaultAudience: 'all',
    triggerType: 'auto_schedule',
    triggerLabel: 'Seasonal: Jan 1 (New Year Day)',
    scheduleDescription: 'New Year Day greeting for all 5 South East states',
    enabled: true,
  },
  {
    id: 'tpl_27',
    number: 27,
    category: 'christmas_seasonal',
    categoryLabel: 'E. CHRISTMAS & SEASONAL',
    title: 'EGO OLE? - Happy Easter {{state}}!',
    message:
      'Happy Easter from EGO OLE? {{state}}! Check Easter food prices for all South East vendors now. We dey open 24/7!',
    defaultAudience: 'all',
    triggerType: 'manual',
    triggerLabel: 'Seasonal: Easter / Good Friday',
    scheduleDescription: 'Easter food prices & celebration greeting',
    enabled: true,
  },
  {
    id: 'tpl_28',
    number: 28,
    category: 'christmas_seasonal',
    categoryLabel: 'E. CHRISTMAS & SEASONAL',
    title: 'EGO OLE? - Fresh Harvest For {{state}}!',
    message:
      'Harvest season don come for EGO OLE? {{state}}! Fresh yam, corn, vegetables don enter from {{vendor_name}}. Check am now!',
    defaultAudience: 'all',
    triggerType: 'manual',
    triggerLabel: 'Seasonal: Rainy / Harvest Season',
    scheduleDescription: 'Fresh harvest produce update from local vendors',
    enabled: true,
  },
  {
    id: 'tpl_29',
    number: 29,
    category: 'christmas_seasonal',
    categoryLabel: 'E. CHRISTMAS & SEASONAL',
    title: 'EGO OLE? - Back To School For {{state}}!',
    message:
      'Back to school for EGO OLE? {{state}}! Check school foodstuff, provisions prices from trusted vendors! We dey open 24/7!',
    defaultAudience: 'all',
    triggerType: 'manual',
    triggerLabel: 'Seasonal: Back To School',
    scheduleDescription: 'School resumption foodstuffs & provisions deals',
    enabled: true,
  },
  {
    id: 'tpl_30',
    number: 30,
    category: 'christmas_seasonal',
    categoryLabel: 'E. CHRISTMAS & SEASONAL',
    title: 'EGO OLE? - Month End Market For {{state}}!',
    message:
      'Month end don come for EGO OLE? {{state}}! Stock your house with real prices from {{vendor_name}} and other vendors!',
    defaultAudience: 'all',
    triggerType: 'manual',
    triggerLabel: 'Seasonal: End Of Month Salary Rush',
    scheduleDescription: 'Monthly salary market rush alert for household restocking',
    enabled: true,
  },
  {
    id: 'tpl_31',
    number: 31,
    category: 'christmas_seasonal',
    categoryLabel: 'E. CHRISTMAS & SEASONAL',
    title: 'EGO OLE? - Happy Celebration {{state}}!',
    message:
      'EGO OLE? dey celebrate with {{state}}! Check Sallah food prices for Anambra, Imo, Enugu, Abia, Ebonyi. Know Before You Buy!',
    defaultAudience: 'all',
    triggerType: 'manual',
    triggerLabel: 'Seasonal: Ramadan / Sallah',
    scheduleDescription: 'Ramadan / Sallah food price check across the South East',
    enabled: true,
  },
];

export function getPushTemplateByNumber(num: number): PushNotificationTemplate | undefined {
  return PRELOADED_PUSH_TEMPLATES.find((t) => t.number === num);
}
