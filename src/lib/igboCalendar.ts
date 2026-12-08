import { MarketDay } from '../types/market';

export const MARKET_DAYS: MarketDay[] = ['Eke', 'Orie', 'Afor', 'Nkwo'];

export const MARKET_DAY_DESCRIPTIONS: Record<MarketDay, string> = {
  Eke: 'First day of the Igbo 4-day week — major staple & bulk farm produce trading.',
  Orie: 'Second day — high-volume foodstuff, palm oil, and regional wholesale trade.',
  Afor: 'Third day — fresh vegetables, livestock, textiles, and mid-week bargains.',
  Nkwo: 'Fourth day — timber, hardware, electronics, grains, and weekend restocking.',
};

// Reference anchor: November 30, 2026 corresponds to Eke in the continuous 4-day Igbo cycle
const ANCHOR_UTC_DAY = Math.floor(Date.UTC(2026, 10, 30) / 86400000);

function toLocalUtcDayNumber(date: Date): number {
  return Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);
}

export function getMarketDayForDate(date: Date = new Date()): MarketDay {
  const diff = toLocalUtcDayNumber(date) - ANCHOR_UTC_DAY;
  const idx = ((diff % 4) + 4) % 4;
  return MARKET_DAYS[idx];
}

export interface CalendarDayEntry {
  date: Date;
  isoDate: string;
  label: string;
  weekday: string;
  marketDay: MarketDay;
  isToday: boolean;
  offsetDays: number;
}

export function getNext30DaysCalendar(startDate: Date = new Date()): CalendarDayEntry[] {
  const days: CalendarDayEntry[] = [];
  for (let i = 0; i < 30; i++) {
    const d = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + i);
    const isoDate = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    days.push({
      date: d,
      isoDate,
      label: d.toLocaleDateString('en-NG', { month: 'short', day: 'numeric' }),
      weekday: d.toLocaleDateString('en-NG', { weekday: 'short' }),
      marketDay: getMarketDayForDate(d),
      isToday: i === 0,
      offsetDays: i,
    });
  }
  return days;
}

export interface MarketCountdown {
  targetDay: MarketDay;
  nextDate: Date;
  isToday: boolean;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

export function getCountdownToNextMarketDay(targetDay: MarketDay, now: Date = new Date()): MarketCountdown {
  const todayDay = getMarketDayForDate(now);
  const todayIdx = MARKET_DAYS.indexOf(todayDay);
  const targetIdx = MARKET_DAYS.indexOf(targetDay);

  let daysUntil = (targetIdx - todayIdx + 4) % 4;
  // Target market morning opening at 06:00 AM local time
  let nextDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + daysUntil, 6, 0, 0, 0);

  if (daysUntil === 0 && now.getTime() >= nextDate.getTime()) {
    // If today IS that market day and past 6am, next opening cycle is in 4 days
    daysUntil = 4;
    nextDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 4, 6, 0, 0, 0);
  }

  const diffMs = Math.max(0, nextDate.getTime() - now.getTime());
  const totalSeconds = Math.floor(diffMs / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return {
    targetDay,
    nextDate,
    isToday: todayDay === targetDay,
    days,
    hours,
    minutes,
    seconds,
  };
}

export function getEffectiveMarketDays(market: {
  marketDay: MarketDay;
  marketDays?: MarketDay[];
  isDaily?: boolean;
}): { isDaily: boolean; days: MarketDay[] } {
  const isDaily = Boolean(market.isDaily);
  if (isDaily) {
    return { isDaily: true, days: [...MARKET_DAYS] };
  }
  const cleanDays = Array.isArray(market.marketDays)
    ? Array.from(new Set(market.marketDays.filter((d): d is MarketDay => MARKET_DAYS.includes(d))))
    : [];
  if (cleanDays.length > 0) {
    return { isDaily: false, days: cleanDays };
  }
  const fallbackDay: MarketDay = MARKET_DAYS.includes(market.marketDay) ? market.marketDay : 'Eke';
  return { isDaily: false, days: [fallbackDay] };
}

export function isMarketOpenOnDay(
  market: { marketDay: MarketDay; marketDays?: MarketDay[]; isDaily?: boolean },
  day: MarketDay
): boolean {
  const { isDaily, days } = getEffectiveMarketDays(market);
  return isDaily || days.includes(day);
}

export function formatShortMarketDate(date: Date): string {
  const weekday = date.toLocaleDateString('en-GB', { weekday: 'short' });
  const dayNum = date.getDate();
  const month = date.toLocaleDateString('en-GB', { month: 'short' });
  return `${weekday} ${dayNum} ${month}`;
}

export interface MarketScheduleSummary {
  isDaily: boolean;
  days: MarketDay[];
  isOpenToday: boolean;
  todayDay: MarketDay;
  nextDay: MarketDay;
  nextDate: Date;
  nextDateFormatted: string;
  daysSummaryLabel: string;
}

export function getMarketScheduleSummary(
  market: { marketDay: MarketDay; marketDays?: MarketDay[]; isDaily?: boolean },
  now: Date = new Date()
): MarketScheduleSummary {
  const todayDay = getMarketDayForDate(now);
  const { isDaily, days } = getEffectiveMarketDays(market);
  const isOpenToday = isDaily || days.includes(todayDay);

  let nextOffset = 1;
  let nextDay: MarketDay = todayDay;
  if (!isDaily) {
    // Next upcoming trading date (start checking from offset 1 if open today, or offset 1..4 when closed today)
    for (let offset = 1; offset <= 4; offset++) {
      const candidateDate = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + offset
      );
      const candidateDay = getMarketDayForDate(candidateDate);
      if (days.includes(candidateDay)) {
        nextOffset = offset;
        nextDay = candidateDay;
        break;
      }
    }
  } else {
    nextOffset = 0;
    nextDay = todayDay;
  }

  const nextDate = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + nextOffset
  );

  return {
    isDaily,
    days,
    isOpenToday,
    todayDay,
    nextDay,
    nextDate,
    nextDateFormatted: formatShortMarketDate(nextDate),
    daysSummaryLabel: isDaily ? 'EVERYDAY' : days.join(', '),
  };
}

