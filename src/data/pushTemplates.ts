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
  if (clean === 'anambra') return 'anambra';
  if (clean === 'imo') return 'imo';
  if (clean === 'enugu') return 'enugu';
  if (clean === 'abia') return 'abia';
  if (clean === 'ebonyi') return 'ebonyi';
  return 'all';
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
  state?: string | null;
}): string {
  const stateLabel = (input.state || '').trim() || 'South East';
  const isUnsafe = (value?: string | null): boolean => {
    const clean = (value || '').trim();
    if (!clean || clean.length < 2) return true;
    if (clean.includes('@')) return true;
    if (/^unnamed vendor/i.test(clean)) return true;
    if (/^vendor[\s_-]*\d*$/i.test(clean)) return true;
    if (/^\+?\d[\d\s-]{6,}$/.test(clean)) return true;
    return false;
  };

  const candidates = [input.stallName, input.brandName, input.businessName];
  for (const cand of candidates) {
    if (!isUnsafe(cand)) {
      return (cand || '').trim();
    }
  }
  return `A Vendor in ${stateLabel}`;
}

export interface PushTemplateVariables {
  state?: string | null;
  vendorName?: string | null;
  productName?: string | null;
}

export function renderPushTemplateText(
  text: string,
  vars: PushTemplateVariables = {}
): string {
  const stateVal = (vars.state || '').trim() || 'South East';
  const vendorVal = (vars.vendorName || '').trim() || `A Vendor in ${stateVal}`;
  const productVal = (vars.productName || '').trim() || 'Fresh Market Item';

  return (text || '')
    .replace(/\{\{\s*vendor_state\s*\}\}/gi, stateVal)
    .replace(/\{\{\s*state\s*\}\}/gi, stateVal)
    .replace(/\{\{\s*vendor_name\s*\}\}/gi, vendorVal)
    .replace(/\{\{\s*product_name\s*\}\}/gi, productVal)
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export const PRELOADED_PUSH_TEMPLATES: PushNotificationTemplate[] = [
  // =========================================================================
  // A. LAUNCH / DAILY (1 - 2)
  // =========================================================================
  {
    id: 'tpl_01',
    number: 1,
    category: 'launch_daily',
    categoryLabel: 'A. LAUNCH / DAILY',
    title: 'EGO OLE? - Market Don Open For {{state}}!',
    message:
      'Good morning {{state}}! EGO OLE? market don open. Check real prices before you go market today. Know Before You Buy!',
    defaultAudience: 'all',
    triggerType: 'auto_schedule',
    triggerLabel: 'Manual / Daily Schedule',
    scheduleDescription: 'Daily morning market opening reminder (e.g. 7:00 AM WAT)',
    enabled: true,
  },
  {
    id: 'tpl_02',
    number: 2,
    category: 'launch_daily',
    categoryLabel: 'A. LAUNCH / DAILY',
    title: 'EGO OLE? - Market Dey Close For {{state}}',
    message:
      'EGO OLE? {{state}} market dey close soon. Check wetin remain for vendor stalls before e close. www.egooleapp.com.ng',
    defaultAudience: 'all',
    triggerType: 'manual',
    triggerLabel: 'Manual / Schedule',
    scheduleDescription: 'Evening reminder before market stalls close',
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
    title: 'EGO OLE? - New Product For {{state}}!',
    message:
      'New {{product_name}} don enter EGO OLE? {{state}} from {{vendor_name}}. Check price now before e finish. Know Before You Buy!',
    defaultAudience: 'all',
    triggerType: 'auto_event',
    triggerLabel: 'Auto: New Product Added',
    scheduleDescription: 'Auto-sent once when a vendor adds a new product to their stall',
    enabled: true,
  },
  {
    id: 'tpl_04',
    number: 4,
    category: 'products_prices',
    categoryLabel: 'B. PRODUCTS & PRICES',
    title: 'EGO OLE? - Price Don Drop For {{state}}!',
    message:
      '{{product_name}} price don drop for EGO OLE? {{state}}! Open app check am now. Know Before You Buy!',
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
      '{{vendor_name}} don open new stall for EGO OLE? {{state}}. Go see their products now. Trusted vendor, real prices!',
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
      'Today na market day for {{state}}! Check EGO OLE? first, know real prices before you buy. Know Before You Buy!',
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
      'Weekend special don start for EGO OLE? {{state}}! Fresh products, good prices from trusted vendors. Check am now!',
    defaultAudience: 'all',
    triggerType: 'auto_schedule',
    triggerLabel: 'Manual / Fri 6:00 PM',
    scheduleDescription: 'Weekend special promo broadcast (recommended Friday 6:00 PM)',
    enabled: true,
  },
  {
    id: 'tpl_08',
    number: 8,
    category: 'products_prices',
    categoryLabel: 'B. PRODUCTS & PRICES',
    title: 'EGO OLE? - {{product_name}} Dey Finish For {{state}}!',
    message:
      '{{product_name}} from {{vendor_name}} for EGO OLE? {{state}} dey finish. Buy now before e finish!',
    defaultAudience: 'all',
    triggerType: 'manual',
    triggerLabel: 'Manual / Schedule',
    scheduleDescription: 'Urgency alert when popular product stock is running low',
    enabled: true,
  },
  {
    id: 'tpl_09',
    number: 9,
    category: 'products_prices',
    categoryLabel: 'B. PRODUCTS & PRICES',
    title: 'EGO OLE? - Vendor Promo Dey Run For {{state}}!',
    message:
      'EGO OLE? Vendor Promo dey run for {{state}}! {{vendor_name}} get promo for {{product_name}}. Check am for app now!',
    defaultAudience: 'all',
    triggerType: 'auto_event',
    triggerLabel: 'Auto: Vendor Promo Started',
    scheduleDescription: 'Auto-sent once when a vendor launches a promotion',
    enabled: true,
  },
  {
    id: 'tpl_10',
    number: 10,
    category: 'products_prices',
    categoryLabel: 'B. PRODUCTS & PRICES',
    title: 'EGO OLE? - Fresh Season Produce For {{state}}!',
    message:
      'Fresh seasonal {{product_name}} don enter EGO OLE? {{state}}. Buy fresh, buy safe, buy from trusted vendor!',
    defaultAudience: 'all',
    triggerType: 'manual',
    triggerLabel: 'Manual / Schedule',
    scheduleDescription: 'Highlight fresh seasonal produce arriving in market',
    enabled: true,
  },
  {
    id: 'tpl_11',
    number: 11,
    category: 'products_prices',
    categoryLabel: 'B. PRODUCTS & PRICES',
    title: 'EGO OLE? - Flash Sale For {{state}}!',
    message:
      'Flash Sale for EGO OLE? {{state}}! {{product_name}} for cheap price now. E go finish quick, open app now!',
    defaultAudience: 'all',
    triggerType: 'manual',
    triggerLabel: 'Manual / Schedule',
    scheduleDescription: 'Limited-time flash sale notification',
    enabled: true,
  },
  {
    id: 'tpl_12',
    number: 12,
    category: 'products_prices',
    categoryLabel: 'B. PRODUCTS & PRICES',
    title: 'EGO OLE? - New Vendor Join For {{state}}!',
    message:
      'New vendor {{vendor_name}} don join EGO OLE? {{state}}! Welcome am, check their stall and products now. Know Before You Buy!',
    defaultAudience: 'all',
    triggerType: 'auto_event',
    triggerLabel: 'Auto: New Vendor Joined',
    scheduleDescription: 'Auto-sent once to vendor state and all South East users on signup',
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
      'Good news {{state}}! {{vendor_name}} for EGO OLE? don get delivery now. Order and dem go bring am come!',
    defaultAudience: 'all',
    triggerType: 'manual',
    triggerLabel: 'Manual / Schedule',
    scheduleDescription: 'Announce vendor delivery availability to buyers',
    enabled: true,
  },
  {
    id: 'tpl_14',
    number: 14,
    category: 'delivery_orders',
    categoryLabel: 'C. DELIVERY & ORDERS',
    title: 'EGO OLE? - Small Delay For {{state}}',
    message:
      'Sorry, your EGO OLE? order from {{vendor_name}} for {{state}} get small delay. E dey come, thank you for patience.',
    defaultAudience: 'buyers',
    triggerType: 'manual',
    triggerLabel: 'Manual / Order Update',
    scheduleDescription: 'Inform buyer about a brief delivery delay',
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
    defaultAudience: 'buyers',
    triggerType: 'manual',
    triggerLabel: 'Manual / Order Update',
    scheduleDescription: 'Confirm buyer order has been placed and received',
    enabled: true,
  },
  {
    id: 'tpl_16',
    number: 16,
    category: 'delivery_orders',
    categoryLabel: 'C. DELIVERY & ORDERS',
    title: 'EGO OLE? - Your Order Don Ready For {{state}}!',
    message:
      'Your EGO OLE? order from {{vendor_name}} for {{state}} don ready! Come pick am or wait for delivery.',
    defaultAudience: 'buyers',
    triggerType: 'manual',
    triggerLabel: 'Manual / Order Update',
    scheduleDescription: 'Notify buyer order is packed and ready for pickup or dispatch',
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
    defaultAudience: 'buyers',
    triggerType: 'manual',
    triggerLabel: 'Manual / Order Update',
    scheduleDescription: 'Thank buyer after order delivery completes',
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
    defaultAudience: 'buyers',
    triggerType: 'manual',
    triggerLabel: 'Manual / Order Update',
    scheduleDescription: 'Confirm buyer payment received safely',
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
      'New service don enter EGO OLE? {{state}}! {{vendor_name}} dey offer {{product_name}}. Check price and book now. Know Before You Buy!',
    defaultAudience: 'all',
    triggerType: 'manual',
    triggerLabel: 'Manual / Schedule',
    scheduleDescription: 'Promote new vendor services available on EGO OLE?',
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
    triggerLabel: 'Manual / Schedule',
    scheduleDescription: 'General festive or holiday greeting for South East states',
    enabled: true,
  },
  {
    id: 'tpl_21',
    number: 21,
    category: 'services_system',
    categoryLabel: 'D. SERVICES & SYSTEM',
    title: 'EGO OLE? - Welcome To South East Market!',
    message:
      'Welcome to EGO OLE? — Anambra, Imo, Enugu, Abia, Ebonyi in one app. Find vendors, compare prices, buy with confidence!',
    defaultAudience: 'all',
    triggerType: 'manual',
    triggerLabel: 'Manual / Welcome',
    scheduleDescription: 'App welcome / feature update broadcast across all 5 states',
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
      'Merry Christmas from EGO OLE? {{state}}! Check Christmas prices for rice, chicken, tomatoes for all South East. Know Before You Buy!',
    defaultAudience: 'all',
    triggerType: 'auto_schedule',
    triggerLabel: 'Manual / Dec 24',
    scheduleDescription: 'Christmas Eve message (auto/scheduled Dec 24)',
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
    triggerLabel: 'Manual / Dec 25',
    scheduleDescription: 'Christmas Day message (auto/scheduled Dec 25)',
    enabled: true,
  },
  {
    id: 'tpl_24',
    number: 24,
    category: 'christmas_seasonal',
    categoryLabel: 'E. CHRISTMAS & SEASONAL',
    title: 'EGO OLE? - After Christmas Sale For {{state}}!',
    message:
      'After Christmas sale don start for EGO OLE? {{state}}! Prices don drop, check am now before e finish!',
    defaultAudience: 'all',
    triggerType: 'auto_schedule',
    triggerLabel: 'Manual / Dec 26',
    scheduleDescription: 'Boxing Day / After Christmas Sale (auto/scheduled Dec 26)',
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
    triggerLabel: 'Manual / Dec 31',
    scheduleDescription: 'New Year Eve message (auto/scheduled Dec 31)',
    enabled: true,
  },
  {
    id: 'tpl_26',
    number: 26,
    category: 'christmas_seasonal',
    categoryLabel: 'E. CHRISTMAS & SEASONAL',
    title: 'EGO OLE? - Happy New Year South East!',
    message:
      'Happy New Year from EGO OLE?! 2026 go sweet for Anambra, Imo, Enugu, Abia, Ebonyi. Start the year with real prices!',
    defaultAudience: 'all',
    triggerType: 'auto_schedule',
    triggerLabel: 'Manual / Jan 1',
    scheduleDescription: 'New Year Day message (auto/scheduled Jan 1)',
    enabled: true,
  },
  {
    id: 'tpl_27',
    number: 27,
    category: 'christmas_seasonal',
    categoryLabel: 'E. CHRISTMAS & SEASONAL',
    title: 'EGO OLE? - Happy Easter {{state}}!',
    message:
      'Happy Easter from EGO OLE? {{state}}! Check Easter food prices for all South East vendors now. Know Before You Buy!',
    defaultAudience: 'all',
    triggerType: 'manual',
    triggerLabel: 'Manual / Easter',
    scheduleDescription: 'Easter / Good Friday message (schedule ahead of Easter)',
    enabled: true,
  },
  {
    id: 'tpl_28',
    number: 28,
    category: 'christmas_seasonal',
    categoryLabel: 'E. CHRISTMAS & SEASONAL',
    title: 'EGO OLE? - Fresh Harvest For {{state}}!',
    message:
      'Harvest season don come for EGO OLE? {{state}}! Fresh yam, fresh corn, fresh vegetables don enter. Check am now!',
    defaultAudience: 'all',
    triggerType: 'manual',
    triggerLabel: 'Manual / Seasonal',
    scheduleDescription: 'Rainy season / harvest season fresh produce reminder',
    enabled: true,
  },
  {
    id: 'tpl_29',
    number: 29,
    category: 'christmas_seasonal',
    categoryLabel: 'E. CHRISTMAS & SEASONAL',
    title: 'EGO OLE? - Back To School For {{state}}!',
    message:
      'Back to school for EGO OLE? {{state}}! Check school foodstuff, provisions, and uniform prices from trusted vendors!',
    defaultAudience: 'all',
    triggerType: 'manual',
    triggerLabel: 'Manual / Seasonal',
    scheduleDescription: 'Back to school shopping alert for parents and students',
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
    triggerLabel: 'Manual / Month End',
    scheduleDescription: 'End-of-month salary market rush reminder',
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
    triggerLabel: 'Manual / Ramadan & Sallah',
    scheduleDescription: 'Ramadan / Sallah festive greeting for all South East users',
    enabled: true,
  },
];

export function getPushTemplateByNumber(num: number): PushNotificationTemplate | undefined {
  return PRELOADED_PUSH_TEMPLATES.find((t) => t.number === num);
}
