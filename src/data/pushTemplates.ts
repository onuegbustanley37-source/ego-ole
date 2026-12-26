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

export function resolveTargetAudienceForEvent(input: {
  state?: string | null;
  marketType?: string | null;
}): PushAudience {
  if (normalizeMarketTypeLabel(input.marketType) === 'Online') {
    return 'all';
  }
  return normalizeStateToAudience(input.state);
}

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

export function getLagosGreeting(): string {
  const now = new Date();
  const utcHours = now.getUTCHours();
  const lagosHour = (utcHours + 1) % 24;
  if (lagosHour >= 5 && lagosHour < 12) return 'Good morning';
  if (lagosHour >= 12 && lagosHour < 17) return 'Good afternoon';
  return 'Good evening';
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
  const greeting = getLagosGreeting();
  const stateVal = (vars.state || '').trim() || 'South East';
  const vendorVal = (vars.vendorName || '').trim() || `trusted vendor in ${stateVal}`;
  const productVal = (vars.productName || '').trim() || 'fresh items';
  const marketTypeVal = vars.marketType
    ? normalizeMarketTypeLabel(vars.marketType)
    : 'Online';
  const marketVal =
    (vars.marketName || '').trim() ||
    (marketTypeVal === 'Online' ? 'online stall' : `${stateVal} market`);
  const locationVal =
    (vars.marketLocation || '').trim() || `${marketVal}, ${stateVal}`;
  const priceVal = formatPushPrice(vars.price);

  return (text || '')
    .replace(/\{\{\s*greeting\s*\}\}/gi, greeting)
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

export interface PushTemplateVariables {
  state?: string | null;
  vendorName?: string | null;
  productName?: string | null;
  marketName?: string | null;
  marketType?: string | null;
  marketLocation?: string | null;
  price?: number | string | null;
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
    title: 'EGO OLE?',
    message: '{{greeting}} {{state}}! Market don open on EGO OLE app. Check fresh farm produce and breakfast deliveries from {{vendor_name}} for {{market_name}}. Compare real prices and buy now on EGO OLE app!',
    fallbackMessage: '{{greeting}} {{state}}! Market don open on EGO OLE app. Check fresh farm produce and breakfast deliveries. Compare real prices and buy now on EGO OLE app!',
    defaultTime: '07:00',
    tagsLabel: 'Morning / Fresh / Breakfast / Farm Produce',
  },
  afternoon: {
    id: 'time_afternoon',
    title: 'EGO OLE?',
    message: '{{greeting}} {{state}}! Market don open on EGO OLE app. Enjoy fast delivery and lunch deals for {{product_name}} from {{vendor_name}}. Compare real prices and buy now on EGO OLE app!',
    fallbackMessage: '{{greeting}} {{state}}! Market don open on EGO OLE app. Enjoy fast delivery, promos and price drops. Compare real prices and buy now on EGO OLE app!',
    defaultTime: '13:00',
    tagsLabel: 'Lunch / Delivery / Promo / Price Drop',
  },
  night: {
    id: 'time_night',
    title: 'EGO OLE?',
    message: '{{greeting}} {{state}}! Market don open on EGO OLE app. Order {{product_name}} tonight from {{vendor_name}} for morning delivery. Compare real prices and buy now on EGO OLE app!',
    fallbackMessage: '{{greeting}} {{state}}! Market don open on EGO OLE app. Order tonight from trusted vendors for morning delivery. Compare real prices and buy now on EGO OLE app!',
    defaultTime: '19:00',
    tagsLabel: 'Dinner / Night Food / Night Order / Evening',
  },
};

export const NIGHT_ORDER_VENDOR_TEMPLATE = {
  title: 'EGO OLE?',
  message: '{{greeting}} {{state}}! Market don open on EGO OLE app. New order received for {{product_name}}. Confirm and prepare for morning delivery on EGO OLE app!',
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

// All 31 templates rewritten according to prompt instructions:
// Title = "EGO OLE?" for all.
// Body pattern: {{greeting}} [State/Area]! Market don open on EGO OLE app. [one benefit]. [call to action to buy/order/check prices on EGO OLE app]!
export const PRELOADED_PUSH_TEMPLATES: PushNotificationTemplate[] = [
  {
    id: 'tpl_01',
    number: 1,
    category: 'launch_daily',
    categoryLabel: 'A. LAUNCH / DAILY',
    title: 'EGO OLE?',
    message: '{{greeting}} {{state}}! Market don open on EGO OLE app. Check real prices before you buy today. Compare real prices and buy now on EGO OLE app!',
    defaultAudience: 'all',
    triggerType: 'auto_schedule',
    triggerLabel: 'Manual / Daily Schedule',
    scheduleDescription: 'Daily morning market opening reminder',
    enabled: true,
  },
  {
    id: 'tpl_02',
    number: 2,
    category: 'launch_daily',
    categoryLabel: 'A. LAUNCH / DAILY',
    title: 'EGO OLE?',
    message: '{{greeting}} {{state}}! Market don open on EGO OLE app. Shop anytime from {{vendor_name}} for morning delivery. Compare real prices and buy now on EGO OLE app!',
    defaultAudience: 'all',
    triggerType: 'manual',
    triggerLabel: 'Manual / Reminder',
    scheduleDescription: 'Reminds buyers market stays open for orders',
    enabled: true,
  },
  {
    id: 'tpl_03',
    number: 3,
    category: 'products_prices',
    categoryLabel: 'B. PRODUCTS & PRICES',
    title: 'EGO OLE?',
    message: '{{greeting}} {{state}}! Market don open on EGO OLE app. {{vendor_name}} just added {{product_name}} for ₦{{price}}. Compare real prices and buy now on EGO OLE app!',
    defaultAudience: 'all',
    triggerType: 'auto_event',
    triggerLabel: 'Auto: New Product Added',
    scheduleDescription: 'Auto-sent when a vendor adds a new product',
    enabled: true,
  },
  {
    id: 'tpl_04',
    number: 4,
    category: 'products_prices',
    categoryLabel: 'B. PRODUCTS & PRICES',
    title: 'EGO OLE?',
    message: '{{greeting}} {{state}}! Market don open on EGO OLE app. {{product_name}} price dropped to ₦{{price}} at {{vendor_name}} for {{market_name}}. Compare real prices and buy now on EGO OLE app!',
    defaultAudience: 'all',
    triggerType: 'auto_event',
    triggerLabel: 'Auto: Price Drop',
    scheduleDescription: 'Auto-sent when product price drops',
    enabled: true,
  },
  {
    id: 'tpl_05',
    number: 5,
    category: 'products_prices',
    categoryLabel: 'B. PRODUCTS & PRICES',
    title: 'EGO OLE?',
    message: '{{greeting}} {{state}}! Market don open on EGO OLE app. {{vendor_name}} opened a new stall at {{market_name}}. Compare real prices and buy now on EGO OLE app!',
    defaultAudience: 'all',
    triggerType: 'auto_event',
    triggerLabel: 'Auto: New Stall Opened',
    scheduleDescription: 'Auto-sent when new stall opens',
    enabled: true,
  },
  {
    id: 'tpl_06',
    number: 6,
    category: 'products_prices',
    categoryLabel: 'B. PRODUCTS & PRICES',
    title: 'EGO OLE?',
    message: '{{greeting}} {{state}}! Market don open on EGO OLE app. Today is traditional market day at {{market_name}}. Compare real prices and buy now on EGO OLE app!',
    defaultAudience: 'all',
    triggerType: 'auto_schedule',
    triggerLabel: 'Auto: Market Day',
    scheduleDescription: 'Market day synchronization reminder',
    enabled: true,
  },
  {
    id: 'tpl_07',
    number: 7,
    category: 'products_prices',
    categoryLabel: 'B. PRODUCTS & PRICES',
    title: 'EGO OLE?',
    message: '{{greeting}} {{state}}! Market don open on EGO OLE app. Discover fresh weekend specials and deals from trusted vendors. Compare real prices and buy now on EGO OLE app!',
    defaultAudience: 'all',
    triggerType: 'auto_schedule',
    triggerLabel: 'Auto: Weekend Special',
    scheduleDescription: 'Weekend special deals campaign',
    enabled: true,
  },
  {
    id: 'tpl_08',
    number: 8,
    category: 'products_prices',
    categoryLabel: 'B. PRODUCTS & PRICES',
    title: 'EGO OLE?',
    message: '{{greeting}} {{state}}! Market don open on EGO OLE app. {{product_name}} from {{vendor_name}} is running low in stock. Compare real prices and buy now on EGO OLE app!',
    defaultAudience: 'all',
    triggerType: 'manual',
    triggerLabel: 'Manual / Stock Alert',
    scheduleDescription: 'Urgent stock running low alert',
    enabled: true,
  },
  {
    id: 'tpl_09',
    number: 9,
    category: 'products_prices',
    categoryLabel: 'B. PRODUCTS & PRICES',
    title: 'EGO OLE?',
    message: '{{greeting}} {{state}}! Market don open on EGO OLE app. {{vendor_name}} launched a vendor promo for {{product_name}}. Compare real prices and buy now on EGO OLE app!',
    defaultAudience: 'all',
    triggerType: 'auto_event',
    triggerLabel: 'Auto: Vendor Promo',
    scheduleDescription: 'Vendor promotion announcement',
    enabled: true,
  },
  {
    id: 'tpl_10',
    number: 10,
    category: 'products_prices',
    categoryLabel: 'B. PRODUCTS & PRICES',
    title: 'EGO OLE?',
    message: '{{greeting}} {{state}}! Market don open on EGO OLE app. Fresh seasonal {{product_name}} arrived from {{vendor_name}}. Compare real prices and buy now on EGO OLE app!',
    defaultAudience: 'all',
    triggerType: 'manual',
    triggerLabel: 'Manual / Seasonal',
    scheduleDescription: 'Seasonal harvest arrival alert',
    enabled: true,
  },
  {
    id: 'tpl_11',
    number: 11,
    category: 'products_prices',
    categoryLabel: 'B. PRODUCTS & PRICES',
    title: 'EGO OLE?',
    message: '{{greeting}} {{state}}! Market don open on EGO OLE app. Grab fast flash sale discounts on {{product_name}} from {{vendor_name}}. Compare real prices and buy now on EGO OLE app!',
    defaultAudience: 'all',
    triggerType: 'manual',
    triggerLabel: 'Manual / Flash Sale',
    scheduleDescription: 'Flash discount sale campaign',
    enabled: true,
  },
  {
    id: 'tpl_12',
    number: 12,
    category: 'products_prices',
    categoryLabel: 'B. PRODUCTS & PRICES',
    title: 'EGO OLE?',
    message: '{{greeting}} {{state}}! Market don open on EGO OLE app. {{vendor_name}} joined EGO OLE app. Compare real prices and buy now on EGO OLE app!',
    defaultAudience: 'all',
    triggerType: 'auto_event',
    triggerLabel: 'Auto: New Vendor Joined',
    scheduleDescription: 'New vendor welcome announcement',
    enabled: true,
  },
  {
    id: 'tpl_13',
    number: 13,
    category: 'delivery_orders',
    categoryLabel: 'C. DELIVERY & ORDERS',
    title: 'EGO OLE?',
    message: '{{greeting}} {{state}}! Market don open on EGO OLE app. Fast home delivery is now active for {{vendor_name}} at {{market_name}}. Compare real prices and buy now on EGO OLE app!',
    defaultAudience: 'all',
    triggerType: 'manual',
    triggerLabel: 'Manual / Delivery',
    scheduleDescription: 'Delivery service ready update',
    enabled: true,
  },
  {
    id: 'tpl_14',
    number: 14,
    category: 'delivery_orders',
    categoryLabel: 'C. DELIVERY & ORDERS',
    title: 'EGO OLE?',
    message: '{{greeting}} {{state}}! Market don open on EGO OLE app. Your delivery from {{vendor_name}} has a minor update. Compare real prices and buy now on EGO OLE app!',
    defaultAudience: 'all',
    triggerType: 'manual',
    triggerLabel: 'Manual / Order Update',
    scheduleDescription: 'Honest delivery status update',
    enabled: true,
  },
  {
    id: 'tpl_15',
    number: 15,
    category: 'delivery_orders',
    categoryLabel: 'C. DELIVERY & ORDERS',
    title: 'EGO OLE?',
    message: '{{greeting}} {{state}}! Market don open on EGO OLE app. Your order for {{product_name}} with {{vendor_name}} is confirmed. Compare real prices and buy now on EGO OLE app!',
    defaultAudience: 'all',
    triggerType: 'manual',
    triggerLabel: 'Manual / Order Confirmed',
    scheduleDescription: 'Order confirmation notification',
    enabled: true,
  },
  {
    id: 'tpl_16',
    number: 16,
    category: 'delivery_orders',
    categoryLabel: 'C. DELIVERY & ORDERS',
    title: 'EGO OLE?',
    message: '{{greeting}} {{state}}! Market don open on EGO OLE app. Your order from {{vendor_name}} is ready for dispatch. Compare real prices and buy now on EGO OLE app!',
    defaultAudience: 'all',
    triggerType: 'manual',
    triggerLabel: 'Manual / Order Ready',
    scheduleDescription: 'Order ready for dispatch notice',
    enabled: true,
  },
  {
    id: 'tpl_17',
    number: 17,
    category: 'delivery_orders',
    categoryLabel: 'C. DELIVERY & ORDERS',
    title: 'EGO OLE?',
    message: '{{greeting}} {{state}}! Market don open on EGO OLE app. Your order for {{product_name}} has been successfully delivered. Compare real prices and buy now on EGO OLE app!',
    defaultAudience: 'all',
    triggerType: 'manual',
    triggerLabel: 'Manual / Order Delivered',
    scheduleDescription: 'Delivery completed confirmation',
    enabled: true,
  },
  {
    id: 'tpl_18',
    number: 18,
    category: 'delivery_orders',
    categoryLabel: 'C. DELIVERY & ORDERS',
    title: 'EGO OLE?',
    message: '{{greeting}} {{state}}! Market don open on EGO OLE app. Payment confirmed for {{product_name}} from {{vendor_name}}. Compare real prices and buy now on EGO OLE app!',
    defaultAudience: 'all',
    triggerType: 'manual',
    triggerLabel: 'Manual / Payment',
    scheduleDescription: 'Payment receipt verification confirmation',
    enabled: true,
  },
  {
    id: 'tpl_19',
    number: 19,
    category: 'services_system',
    categoryLabel: 'D. SERVICES & SYSTEM',
    title: 'EGO OLE?',
    message: '{{greeting}} {{state}}! Market don open on EGO OLE app. {{vendor_name}} added a new professional service for booking. Compare real prices and buy now on EGO OLE app!',
    defaultAudience: 'all',
    triggerType: 'auto_event',
    triggerLabel: 'Auto: New Service',
    scheduleDescription: 'New service listing notification',
    enabled: true,
  },
  {
    id: 'tpl_20',
    number: 20,
    category: 'services_system',
    categoryLabel: 'D. SERVICES & SYSTEM',
    title: 'EGO OLE?',
    message: '{{greeting}} {{state}}! Market don open on EGO OLE app. Happy festive celebration across all South East states. Compare real prices and buy now on EGO OLE app!',
    defaultAudience: 'all',
    triggerType: 'manual',
    triggerLabel: 'Manual / Holiday',
    scheduleDescription: 'Festive holiday greeting',
    enabled: true,
  },
  {
    id: 'tpl_21',
    number: 21,
    category: 'services_system',
    categoryLabel: 'D. SERVICES & SYSTEM',
    title: 'EGO OLE?',
    message: '{{greeting}} {{state}}! Market don open on EGO OLE app. Connect with verified vendors across Anambra, Imo, Enugu, Abia, and Ebonyi. Compare real prices and buy now on EGO OLE app!',
    defaultAudience: 'all',
    triggerType: 'manual',
    triggerLabel: 'Manual / Welcome',
    scheduleDescription: 'App welcome overview broadcast',
    enabled: true,
  },
  {
    id: 'tpl_22',
    number: 22,
    category: 'christmas_seasonal',
    categoryLabel: 'E. CHRISTMAS & SEASONAL',
    title: 'EGO OLE?',
    message: '{{greeting}} {{state}}! Market don open on EGO OLE app. Check Christmas food prices and supplies from trusted vendors. Compare real prices and buy now on EGO OLE app!',
    defaultAudience: 'all',
    triggerType: 'auto_schedule',
    triggerLabel: 'Seasonal: Christmas Eve',
    scheduleDescription: 'Christmas Eve holiday campaign',
    enabled: true,
  },
  {
    id: 'tpl_23',
    number: 23,
    category: 'christmas_seasonal',
    categoryLabel: 'E. CHRISTMAS & SEASONAL',
    title: 'EGO OLE?',
    message: '{{greeting}} {{state}}! Market don open on EGO OLE app. Wishing everyone a wonderful Christmas celebration. Compare real prices and buy now on EGO OLE app!',
    defaultAudience: 'all',
    triggerType: 'auto_schedule',
    triggerLabel: 'Seasonal: Christmas Day',
    scheduleDescription: 'Christmas Day celebration broadcast',
    enabled: true,
  },
  {
    id: 'tpl_24',
    number: 24,
    category: 'christmas_seasonal',
    categoryLabel: 'E. CHRISTMAS & SEASONAL',
    title: 'EGO OLE?',
    message: '{{greeting}} {{state}}! Market don open on EGO OLE app. Boxing Day price drop deals are live now. Compare real prices and buy now on EGO OLE app!',
    defaultAudience: 'all',
    triggerType: 'auto_schedule',
    triggerLabel: 'Seasonal: Boxing Day',
    scheduleDescription: 'Boxing Day price drop event',
    enabled: true,
  },
  {
    id: 'tpl_25',
    number: 25,
    category: 'christmas_seasonal',
    categoryLabel: 'E. CHRISTMAS & SEASONAL',
    title: 'EGO OLE?',
    message: '{{greeting}} {{state}}! Market don open on EGO OLE app. Welcome the New Year with verified vendor price lists. Compare real prices and buy now on EGO OLE app!',
    defaultAudience: 'all',
    triggerType: 'auto_schedule',
    triggerLabel: 'Seasonal: New Year Eve',
    scheduleDescription: 'New Year Eve preparation alert',
    enabled: true,
  },
  {
    id: 'tpl_26',
    number: 26,
    category: 'christmas_seasonal',
    categoryLabel: 'E. CHRISTMAS & SEASONAL',
    title: 'EGO OLE?',
    message: '{{greeting}} {{state}}! Market don open on EGO OLE app. Happy New Year from EGO OLE app. Compare real prices and buy now on EGO OLE app!',
    defaultAudience: 'all',
    triggerType: 'auto_schedule',
    triggerLabel: 'Seasonal: New Year Day',
    scheduleDescription: 'New Year Day greeting broadcast',
    enabled: true,
  },
  {
    id: 'tpl_27',
    number: 27,
    category: 'christmas_seasonal',
    categoryLabel: 'E. CHRISTMAS & SEASONAL',
    title: 'EGO OLE?',
    message: '{{greeting}} {{state}}! Market don open on EGO OLE app. Check Easter food prices and market deals today. Compare real prices and buy now on EGO OLE app!',
    defaultAudience: 'all',
    triggerType: 'manual',
    triggerLabel: 'Seasonal: Easter',
    scheduleDescription: 'Easter holiday food price check',
    enabled: true,
  },
  {
    id: 'tpl_28',
    number: 28,
    category: 'christmas_seasonal',
    categoryLabel: 'E. CHRISTMAS & SEASONAL',
    title: 'EGO OLE?',
    message: '{{greeting}} {{state}}! Market don open on EGO OLE app. Fresh harvest produce arrived from local farmers. Compare real prices and buy now on EGO OLE app!',
    defaultAudience: 'all',
    triggerType: 'manual',
    triggerLabel: 'Seasonal: Harvest Season',
    scheduleDescription: 'Harvest season produce update',
    enabled: true,
  },
  {
    id: 'tpl_29',
    number: 29,
    category: 'christmas_seasonal',
    categoryLabel: 'E. CHRISTMAS & SEASONAL',
    title: 'EGO OLE?',
    message: '{{greeting}} {{state}}! Market don open on EGO OLE app. Back to school foodstuffs and provision deals are available. Compare real prices and buy now on EGO OLE app!',
    defaultAudience: 'all',
    triggerType: 'manual',
    triggerLabel: 'Seasonal: Back To School',
    scheduleDescription: 'Back to school provisions campaign',
    enabled: true,
  },
  {
    id: 'tpl_30',
    number: 30,
    category: 'christmas_seasonal',
    categoryLabel: 'E. CHRISTMAS & SEASONAL',
    title: 'EGO OLE?',
    message: '{{greeting}} {{state}}! Market don open on EGO OLE app. Month-end household restocking market deals are live. Compare real prices and buy now on EGO OLE app!',
    defaultAudience: 'all',
    triggerType: 'manual',
    triggerLabel: 'Seasonal: Month End',
    scheduleDescription: 'Month-end salary market rush alert',
    enabled: true,
  },
  {
    id: 'tpl_31',
    number: 31,
    category: 'christmas_seasonal',
    categoryLabel: 'E. CHRISTMAS & SEASONAL',
    title: 'EGO OLE?',
    message: '{{greeting}} {{state}}! Market don open on EGO OLE app. Special Sallah food prices and supplies are listed. Compare real prices and buy now on EGO OLE app!',
    defaultAudience: 'all',
    triggerType: 'manual',
    triggerLabel: 'Seasonal: Sallah / Ramadan',
    scheduleDescription: 'Ramadan and Sallah food price check',
    enabled: true,
  },
];

export function getPushTemplateByNumber(num: number): PushNotificationTemplate | undefined {
  return PRELOADED_PUSH_TEMPLATES.find((t) => t.number === num);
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
  const title = 'EGO OLE?';
  const message = `${getLagosGreeting()} ${loc}! Market don open on EGO OLE app. ${who} just joined EGO OLE app for ${loc}. Compare real prices and buy now on EGO OLE app!`;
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
  const title = 'EGO OLE?';
  const message = `${getLagosGreeting()} ${loc}! Market don open on EGO OLE app. ${vendorDisp} added ${product} for ₦${priceText}. Compare real prices and buy now on EGO OLE app!`;
  return { title, message };
}
