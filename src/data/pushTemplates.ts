export type PushAudience =
  | 'all'
  | 'buyers'
  | 'vendors'
  | 'anambra'
  | 'enugu'
  | 'imo'
  | 'abia'
  | 'ebonyi';

export type PushCategoryKey = 'launch' | 'welcome' | 'price_market' | 'festive';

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
  imageUrl?: string;
  status: 'Sent' | 'Scheduled' | 'Failed';
  scheduledFor: string;
  createdAt: string;
  sentAt?: string;
  openRate?: string;
  deliveredCount?: number;
  onesignalSent?: number;
  webPushSent?: number;
  error?: string;
}

export const PUSH_AUDIENCE_OPTIONS: Array<{ id: PushAudience; label: string }> = [
  { id: 'all', label: 'All Users' },
  { id: 'buyers', label: 'Buyers' },
  { id: 'vendors', label: 'Vendors' },
  { id: 'anambra', label: 'Anambra' },
  { id: 'enugu', label: 'Enugu' },
  { id: 'imo', label: 'Imo' },
  { id: 'abia', label: 'Abia' },
  { id: 'ebonyi', label: 'Ebonyi' },
];

export const PRELOADED_PUSH_TEMPLATES: PushNotificationTemplate[] = [
  // A. LAUNCH
  {
    id: 'launch_01',
    number: 1,
    category: 'launch',
    categoryLabel: 'A. LAUNCH',
    title: 'EGO OLE Has Arrived! 📱',
    message:
      'The South East Market Don Enter Your Phone! Real prices, compare before you buy, sell 24/7. Download EGO OLE FREE now: www.egooleapp.com.ng — Know Before You Buy!',
    defaultAudience: 'all',
    triggerType: 'manual',
    triggerLabel: 'Manual Sender',
    scheduleDescription: 'Send on demand to announce EGO OLE launch',
    enabled: true,
  },
  {
    id: 'launch_02',
    number: 2,
    category: 'launch',
    categoryLabel: 'A. LAUNCH',
    title: 'New Market Don Join EGO OLE!',
    message:
      'Good news! [Market Name] don join EGO OLE. You fit now check real prices from that market before you buy. Open app now!',
    defaultAudience: 'all',
    triggerType: 'auto_event',
    triggerLabel: 'Auto when market added',
    scheduleDescription: 'Auto-dispatched immediately when new market joins',
    enabled: true,
  },
  {
    id: 'launch_03',
    number: 3,
    category: 'launch',
    categoryLabel: 'A. LAUNCH',
    title: 'EGO OLE Just Got Better!',
    message:
      'We don add new feature for you! Update your EGO OLE app now to enjoy faster prices, more markets, and better experience. Price Is Everything!',
    defaultAudience: 'all',
    triggerType: 'manual',
    triggerLabel: 'Manual / On Update',
    scheduleDescription: 'Manual broadcast when new app features roll out',
    enabled: true,
  },

  // B. WELCOME & ENGAGEMENT
  {
    id: 'welcome_04',
    number: 4,
    category: 'welcome',
    categoryLabel: 'B. WELCOME & ENGAGEMENT',
    title: 'Welcome To EGO OLE! 👋',
    message:
      'Welcome Nwanne! You don join the smart buyers of South East. Check real market prices before you buy. Start now!',
    defaultAudience: 'buyers',
    triggerType: 'auto_event',
    triggerLabel: 'Auto 10 mins after signup',
    scheduleDescription: 'Automatically sent 10 minutes following new buyer registration',
    enabled: true,
  },
  {
    id: 'welcome_05',
    number: 5,
    category: 'welcome',
    categoryLabel: 'B. WELCOME & ENGAGEMENT',
    title: 'We Miss You, Nwanne!',
    message:
      "You never check EGO OLE for 7 days. Prices don change o! Come check today's real price before you buy. Price Is Everything!",
    defaultAudience: 'all',
    triggerType: 'auto_schedule',
    triggerLabel: 'Auto after 7 days inactivity',
    scheduleDescription: 'Auto re-engagement sent after 7 days of inactivity',
    enabled: true,
  },
  {
    id: 'welcome_06',
    number: 6,
    category: 'welcome',
    categoryLabel: 'B. WELCOME & ENGAGEMENT',
    title: 'EGO OLE Still Dey For You!',
    message:
      'Long time! Markets don change plenty. Come back and see new prices, new markets, new vendors. Your money go thank you. Open EGO OLE now!',
    defaultAudience: 'all',
    triggerType: 'auto_schedule',
    triggerLabel: 'Auto after 30 days inactivity',
    scheduleDescription: 'Auto re-engagement sent after 30 days of inactivity',
    enabled: true,
  },

  // C. PRICE & MARKET
  {
    id: 'price_07',
    number: 7,
    category: 'price_market',
    categoryLabel: 'C. PRICE & MARKET',
    title: 'Price Don Drop! 📉',
    message:
      'Good news! [Product Name] don drop to [New Price] for [Market Name]. Check EGO OLE now before e go up again!',
    defaultAudience: 'all',
    triggerType: 'auto_event',
    triggerLabel: 'Auto when drop >10%',
    scheduleDescription: 'Auto-dispatched immediately when item drops by more than 10%',
    enabled: true,
  },
  {
    id: 'price_08',
    number: 8,
    category: 'price_market',
    categoryLabel: 'C. PRICE & MARKET',
    title: 'Price Don Rise! 📈',
    message:
      'Heads up! [Product Name] don rise to [New Price] for [Market Name]. Check EGO OLE to compare prices for other markets before you buy!',
    defaultAudience: 'all',
    triggerType: 'auto_event',
    triggerLabel: 'Auto when rise >15%',
    scheduleDescription: 'Auto alert when major commodity rises >15% across markets',
    enabled: true,
  },
  {
    id: 'price_09',
    number: 9,
    category: 'price_market',
    categoryLabel: 'C. PRICE & MARKET',
    title: "Good Morning! Today's Market Prices ☀️",
    message:
      "Good morning! Garri don drop for Onitsha, Rice don rise small for Enugu. Open EGO OLE now to see today's real prices in your state!",
    defaultAudience: 'all',
    triggerType: 'auto_schedule',
    triggerLabel: 'Auto Daily 6:30 AM',
    scheduleDescription: 'Dispatched automatically every morning at 6:30 AM',
    enabled: true,
  },
  {
    id: 'price_10',
    number: 10,
    category: 'price_market',
    categoryLabel: 'C. PRICE & MARKET',
    title: 'Happy Afor / Eke / Nkwo / Orie Market Day!',
    message:
      'Market Day don come! Before you enter market today, check EGO OLE for real prices across the South East. Know Before You Buy!',
    defaultAudience: 'all',
    triggerType: 'auto_schedule',
    triggerLabel: 'Auto 6:00 AM on Market Days',
    scheduleDescription: 'Auto morning alert at 6:00 AM synchronized with Igbo 4-day market cycle',
    enabled: true,
  },
  {
    id: 'price_11',
    number: 11,
    category: 'price_market',
    categoryLabel: 'C. PRICE & MARKET',
    title: 'Good Morning Vendor! Your Shop Is Open',
    message:
      "New week, new sales! Your stall on EGO OLE is open 24/7. Update your prices today to get more buyers. Let's sell!",
    defaultAudience: 'vendors',
    triggerType: 'auto_schedule',
    triggerLabel: 'Auto Every Monday 8 AM',
    scheduleDescription: 'Weekly vendor encouragement dispatched every Monday morning at 8:00 AM',
    enabled: true,
  },

  // D. FESTIVE - ALL AUTO AT 7:00 AM YEARLY
  {
    id: 'festive_12',
    number: 12,
    category: 'festive',
    categoryLabel: 'D. FESTIVE',
    title: 'Happy New Year 2027! 🎉',
    message:
      'Happy New Year from EGO OLE! This year, no more blind buying. Check price, compare, save money. Price Is Everything!',
    defaultAudience: 'all',
    triggerType: 'auto_schedule',
    triggerLabel: 'Auto Jan 1 @ 7:00 AM',
    scheduleDescription: 'Annual festive greeting dispatched automatically on January 1 at 7:00 AM',
    enabled: true,
  },
  {
    id: 'festive_13',
    number: 13,
    category: 'festive',
    categoryLabel: 'D. FESTIVE',
    title: "Happy Valentine's Day From EGO OLE ❤️",
    message:
      'Happy Valentine\'s Day! Love is sweet, but overpaying no sweet. Before you buy gift or food today, check EGO OLE for real prices!',
    defaultAudience: 'all',
    triggerType: 'auto_schedule',
    triggerLabel: 'Auto Feb 14 @ 7:00 AM',
    scheduleDescription: 'Annual Valentine greeting dispatched automatically on February 14 at 7:00 AM',
    enabled: true,
  },
  {
    id: 'festive_14',
    number: 14,
    category: 'festive',
    categoryLabel: 'D. FESTIVE',
    title: 'Happy Easter From EGO OLE 🕊️',
    message:
      'Happy Easter! As you prepare for celebration, check EGO OLE for real market prices near you. Know Before You Buy!',
    defaultAudience: 'all',
    triggerType: 'auto_schedule',
    triggerLabel: 'Auto Easter Sunday @ 7:00 AM',
    scheduleDescription: 'Annual Easter Sunday alert dispatched automatically at 7:00 AM',
    enabled: true,
  },
  {
    id: 'festive_15',
    number: 15,
    category: 'festive',
    categoryLabel: 'D. FESTIVE',
    title: 'Happy Workers Day! 💪',
    message:
      'Happy Workers Day to all our hardworking buyers and vendors across the South East. Your hustle deserves fair prices. EGO OLE dey for you!',
    defaultAudience: 'all',
    triggerType: 'auto_schedule',
    triggerLabel: 'Auto May 1 @ 7:00 AM',
    scheduleDescription: "Annual Workers' Day salute dispatched automatically on May 1 at 7:00 AM",
    enabled: true,
  },
  {
    id: 'festive_16',
    number: 16,
    category: 'festive',
    categoryLabel: 'D. FESTIVE',
    title: 'Happy Children\'s Day! 👧🏾👦🏾',
    message:
      'Happy Children\'s Day! As you buy for our children today, check EGO OLE first. Save money, buy more for them!',
    defaultAudience: 'all',
    triggerType: 'auto_schedule',
    triggerLabel: 'Auto May 27 @ 7:00 AM',
    scheduleDescription: 'Annual Children\'s Day celebration dispatched automatically on May 27 at 7:00 AM',
    enabled: true,
  },
  {
    id: 'festive_17',
    number: 17,
    category: 'festive',
    categoryLabel: 'D. FESTIVE',
    title: 'Happy Democracy Day Nigeria 🇳🇬',
    message:
      'Happy Democracy Day! True freedom na to know the real price before you buy. EGO OLE gives you that power!',
    defaultAudience: 'all',
    triggerType: 'auto_schedule',
    triggerLabel: 'Auto Jun 12 @ 7:00 AM',
    scheduleDescription: 'Annual Democracy Day alert dispatched automatically on June 12 at 7:00 AM',
    enabled: true,
  },
  {
    id: 'festive_18',
    number: 18,
    category: 'festive',
    categoryLabel: 'D. FESTIVE',
    title: 'Happy Independence Day Nigeria 🇳🇬',
    message:
      'Happy Independence Day from EGO OLE! Freedom also means freedom from overpaying. Check real prices before you buy today!',
    defaultAudience: 'all',
    triggerType: 'auto_schedule',
    triggerLabel: 'Auto Oct 1 @ 7:00 AM',
    scheduleDescription: 'Annual Independence Day celebration dispatched automatically on October 1 at 7:00 AM',
    enabled: true,
  },
  {
    id: 'festive_19',
    number: 19,
    category: 'festive',
    categoryLabel: 'D. FESTIVE',
    title: 'Merry Christmas From EGO OLE 🎄',
    message:
      'Merry Christmas Nwanne! Before you buy for Christmas rice, check EGO OLE first. Real prices across the South East. Enjoy the season, no overspend!',
    defaultAudience: 'all',
    triggerType: 'auto_schedule',
    triggerLabel: 'Auto Dec 25 @ 7:00 AM',
    scheduleDescription: 'Annual Christmas morning greeting dispatched automatically on December 25 at 7:00 AM',
    enabled: true,
  },
  {
    id: 'festive_20',
    number: 20,
    category: 'festive',
    categoryLabel: 'D. FESTIVE',
    title: 'Happy Boxing Day From EGO OLE 🎁',
    message:
      'Happy Boxing Day! Market still dey open. Check EGO OLE for today\'s real prices before you go out. Know Before You Buy!',
    defaultAudience: 'all',
    triggerType: 'auto_schedule',
    triggerLabel: 'Auto Dec 26 @ 7:00 AM',
    scheduleDescription: 'Annual Boxing Day alert dispatched automatically on December 26 at 7:00 AM',
    enabled: true,
  },
  {
    id: 'festive_21',
    number: 21,
    category: 'festive',
    categoryLabel: 'D. FESTIVE',
    title: 'Happy New Year In Advance From EGO OLE ✨',
    message:
      'Thank you for growing with EGO OLE this year! As we enter new year, we promise more markets, better prices, more savings. See you in the New Year!',
    defaultAudience: 'all',
    triggerType: 'auto_schedule',
    triggerLabel: 'Auto Dec 31 @ 7:00 AM',
    scheduleDescription: 'Annual New Year\'s Eve thank-you message dispatched automatically on December 31 at 7:00 AM',
    enabled: true,
  },
];
