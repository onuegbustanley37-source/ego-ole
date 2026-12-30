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

export function stripRedundantPushBranding(raw?: string | null): string {
  return String(raw || '')
    .replace(/\b(?:on|at|from|in|via|visit|check)?\s*(?:https?:\/\/)?(?:www\.)?egooleapp\.com\.ng(?:\/[^\s.,!?;:]*)?/gi, '')
    .replace(/EGO OLE\?/gi, 'EGO OLE')
    .replace(/\bjust joined\s+(?:the\s+)?EGO OLE(?:\s+app)?\b/gi, 'just joined')
    .replace(/\bjoined\s+(?:the\s+)?EGO OLE(?:\s+app)?\b/gi, 'joined')
    .replace(/\b(?:on|from|at|in)\s+(?:the\s+)?EGO OLE\s+app\b/gi, '')
    .replace(/\bEGO OLE\s+app\b/gi, '')
    .replace(/\bcompare real prices and buy now(?:\s+on\s+EGO OLE(?:\s+app)?)?!?/gi, '')
    .replace(/\s+([,!.?;:])/g, '$1')
    .replace(/([.!?])\s*([.!?])+/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function formatPushNotificationTitle(raw?: string | null): string {
  let cleaned = stripRedundantPushBranding(raw);
  // Strip any leading repeated "EGO OLE:" / "EGO OLE -" / "EGO OLE" prefixes
  cleaned = cleaned.replace(/^(?:EGO\s*OLE\s*[:\-–—]?\s*)+/i, '').trim();
  // Remove stray leading punctuation left behind
  cleaned = cleaned.replace(/^[:\-–—•|,;.\s]+/, '').trim();
  if (!cleaned) {
    return `EGO OLE: ${getLagosGreeting()}, market don open!`;
  }
  const full = `EGO OLE: ${cleaned}`;
  return full.length > 72 ? `${full.slice(0, 69).trimEnd()}...` : full;
}

export function formatPushNotificationBody(raw?: string | null): string {
  let cleaned = stripRedundantPushBranding(raw);
  // Collapse leading greeting sentence when it duplicates the title pattern
  cleaned = cleaned
    .replace(/^(?:Good\s+(?:morning|afternoon|evening)[^.!?]*[.!?]\s*)?(?:Market don open[.!?]\s*)/i, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[,.\-–—\s]+/, '')
    .trim();
  if (!cleaned) {
    return 'Check new price before you buy!';
  }
  // Keep body concise so mobile notification banners do not cut it off
  if (cleaned.length > 120) {
    const clipped = cleaned.slice(0, 117);
    const lastSpace = clipped.lastIndexOf(' ');
    cleaned = `${(lastSpace > 70 ? clipped.slice(0, lastSpace) : clipped).trimEnd()}...`;
  }
  return cleaned;
}

export function isLegacyPushTemplateCopy(title?: string | null, message?: string | null): boolean {
  const t = String(title || '').trim();
  const m = String(message || '').trim();
  if (!t || !/^EGO OLE:\s+/i.test(t)) return true;
  const combined = `${t} ${m}`;
  return (
    /EGO OLE\?/i.test(combined) ||
    /EGO OLE app/i.test(combined) ||
    /egooleapp\.com\.ng/i.test(combined) ||
    /market dey close|market don close|before e close|buy before e close/i.test(combined) ||
    /compare real prices and buy now/i.test(combined) ||
    /just joined EGO OLE/i.test(combined)
  );
}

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
    title: 'EGO OLE: {{greeting}}, {{state}} market don open!',
    message: 'Fresh produce from {{vendor_name}} at {{market_name}}. Know price before you buy!',
    fallbackMessage: 'Fresh farm produce ready today. Know price before you buy!',
    defaultTime: '07:00',
    tagsLabel: 'Morning / Fresh / Breakfast / Farm Produce',
  },
  afternoon: {
    id: 'time_afternoon',
    title: 'EGO OLE: {{greeting}}, {{state}} lunch deals!',
    message: '{{product_name}} from {{vendor_name}} is live. Know price before you buy!',
    fallbackMessage: 'Lunch deals and fast delivery live now. Know price before you buy!',
    defaultTime: '13:00',
    tagsLabel: 'Lunch / Delivery / Promo / Price Drop',
  },
  night: {
    id: 'time_night',
    title: 'EGO OLE: {{greeting}}, {{state}} market don open!',
    message: 'Order {{product_name}} from {{vendor_name}} tonight. Know price before you buy!',
    fallbackMessage: 'Order tonight for morning delivery. Know price before you buy!',
    defaultTime: '19:00',
    tagsLabel: 'Dinner / Night Food / Night Order / Evening',
  },
};

export const NIGHT_ORDER_VENDOR_TEMPLATE = {
  title: 'EGO OLE: New order don enter!',
  message: 'Customer wan buy {{product_name}}. Tap to confirm.',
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

// All 31 templates follow:
// Title: "EGO OLE: [greeting/news]" (prefix once only)
// Body: short, mentions vendor/product, ends with benefit like "Know price before you buy!"
// No "on EGO OLE app", "just joined EGO OLE app", or website URLs.
export const PRELOADED_PUSH_TEMPLATES: PushNotificationTemplate[] = [
  {
    id: 'tpl_01',
    number: 1,
    category: 'launch_daily',
    categoryLabel: 'A. LAUNCH / DAILY',
    title: 'EGO OLE: {{greeting}}, {{state}} market don open!',
    message: 'Check today’s real market prices. Know price before you buy!',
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
    title: 'EGO OLE: {{greeting}}, order anytime!',
    message: '{{vendor_name}} is open for morning delivery. Know price before you buy!',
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
    title: 'EGO OLE: {{greeting}}, new item in {{state}}!',
    message: '{{vendor_name}} added {{product_name}} (₦{{price}}). Know price before you buy!',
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
    title: 'EGO OLE: Price don drop!',
    message: '{{product_name}} is now ₦{{price}} at {{vendor_name}}. Check new price before you buy!',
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
    title: 'EGO OLE: New stall open in {{state}}!',
    message: '{{vendor_name}} opened at {{market_name}}. Know price before you buy!',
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
    title: 'EGO OLE: Today na market day!',
    message: '{{market_name}} don open for {{state}}. Know price before you buy!',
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
    title: 'EGO OLE: Weekend deals don land!',
    message: 'Fresh weekend specials live in {{state}}. Know price before you buy!',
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
    title: 'EGO OLE: Low stock alert!',
    message: '{{product_name}} at {{vendor_name}} dey finish. Check price before you buy!',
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
    title: 'EGO OLE: Promo live now!',
    message: '{{vendor_name}} has a deal on {{product_name}}. Know price before you buy!',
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
    title: 'EGO OLE: Fresh harvest don enter!',
    message: 'Fresh {{product_name}} from {{vendor_name}}. Know price before you buy!',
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
    title: 'EGO OLE: Flash sale live!',
    message: 'Price cut on {{product_name}} from {{vendor_name}}. Check new price before you buy!',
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
    title: 'EGO OLE: {{greeting}}, {{state}} market don open!',
    message: '{{vendor_name}} just joined for {{state}}. Know price before you buy!',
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
    title: 'EGO OLE: Fast delivery active!',
    message: '{{vendor_name}} now delivers from {{market_name}}. Know price before you buy!',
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
    title: 'EGO OLE: Delivery update!',
    message: 'Your order from {{vendor_name}} has a new update. Tap to view.',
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
    title: 'EGO OLE: Order confirmed!',
    message: '{{vendor_name}} confirmed {{product_name}}. Tap to view.',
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
    title: 'EGO OLE: Order ready for dispatch!',
    message: '{{vendor_name}} is dispatching your order. Tap to track.',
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
    title: 'EGO OLE: Order delivered!',
    message: 'Your order for {{product_name}} has arrived. Tap to confirm.',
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
    title: 'EGO OLE: Payment confirmed!',
    message: 'Payment received for {{product_name}} from {{vendor_name}}. Tap to view.',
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
    title: 'EGO OLE: New service in {{state}}!',
    message: '{{vendor_name}} listed a new service. Know price before you buy!',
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
    title: 'EGO OLE: Season greetings, {{state}}!',
    message: 'Check festive deals near you. Know price before you buy!',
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
    title: 'EGO OLE: Welcome to live market prices!',
    message: 'Browse verified stalls across {{state}}. Know price before you buy!',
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
    title: 'EGO OLE: Christmas Eve market open!',
    message: 'Festive food prices updated in {{state}}. Know price before you buy!',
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
    title: 'EGO OLE: Merry Christmas, {{state}}!',
    message: 'Warm wishes and festive deals live today. Know price before you buy!',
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
    title: 'EGO OLE: Boxing Day price drop!',
    message: 'Holiday discounts live in {{state}}. Check new price before you buy!',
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
    title: 'EGO OLE: New Year Eve market deals!',
    message: 'Fresh prices from verified vendors in {{state}}. Know price before you buy!',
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
    title: 'EGO OLE: Happy New Year, {{state}}!',
    message: 'Start the year smart. Know price before you buy!',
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
    title: 'EGO OLE: Easter market deals!',
    message: 'Fresh food prices live in {{state}}. Know price before you buy!',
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
    title: 'EGO OLE: Harvest season deals!',
    message: 'Fresh farm produce in {{state}}. Know price before you buy!',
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
    title: 'EGO OLE: Back to school deals!',
    message: 'Provisions and food prices live in {{state}}. Know price before you buy!',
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
    title: 'EGO OLE: Month-end restock deals!',
    message: 'Compare household prices in {{state}}. Know price before you buy!',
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
    title: 'EGO OLE: Sallah market specials!',
    message: 'Festive food prices live in {{state}}. Know price before you buy!',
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
  const who = rawBrand || real || 'New Vendor';
  const title = formatPushNotificationTitle(`${getLagosGreeting()}, ${loc} market don open!`);
  const message = formatPushNotificationBody(`${who} just joined for ${loc}. Know price before you buy!`);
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
  const title = formatPushNotificationTitle(`${getLagosGreeting()}, new item in ${loc}!`);
  const message = formatPushNotificationBody(
    `${vendorDisp} added ${product} (₦${priceText}). Know price before you buy!`
  );
  return { title, message };
}
