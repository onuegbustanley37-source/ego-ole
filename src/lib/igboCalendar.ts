import { MarketDay } from '../types/market';

export const MARKET_DAYS: MarketDay[] = ['Eke', 'Orie', 'Afor', 'Nkwo'];

export const MARKET_DAY_DESCRIPTIONS: Record<MarketDay, string> = {
  Eke: 'First day of the Igbo 4-day week — major staple & bulk farm produce trading.',
  Orie: 'Second day — high-volume foodstuff, palm oil, and regional wholesale trade.',
  Afor: 'Third day — fresh vegetables, livestock, textiles, and mid-week bargains.',
  Nkwo: 'Fourth day — timber, hardware, electronics, grains, and weekend restocking.',
};

// Anchor specified: Saturday 19 Dec 2026 = Eke Day in the continuous 4-day cycle (Eke -> Orie -> Afor -> Nkwo -> Eke)
const ANCHOR_UTC_DAY = Math.floor(Date.UTC(2026, 11, 19) / 86400000);

const MONTH_SHORT_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
] as const;

const WEEKDAY_LONG_NAMES = [
  'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday',
] as const;

export interface LagosTodayParts {
  year: number;
  monthIndex: number;
  dayOfMonth: number;
  weekdayLong: string;
  monthShort: string;
  ymdKey: string;
  formattedDate: string;
  marketDay: MarketDay;
  fullBannerText: string;
  localTimeLabel: string;
}

function getTimeZoneYmd(
  date: Date,
  timeZone: string
): {
  year: number;
  monthIndex: number;
  dayOfMonth: number;
  hour: number;
  minute: number;
  second: number;
} {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).formatToParts(date);

    const lookup = (type: string) =>
      Number(parts.find((p) => p.type === type)?.value || '0');

    const year = lookup('year') || date.getFullYear();
    const monthIndex = Math.max(0, (lookup('month') || date.getMonth() + 1) - 1);
    const dayOfMonth = lookup('day') || date.getDate();
    const rawHour = lookup('hour');
    const hour = rawHour === 24 ? 0 : rawHour;
    const minute = lookup('minute');
    const second = lookup('second');
    return { year, monthIndex, dayOfMonth, hour, minute, second };
  } catch {
    return {
      year: date.getFullYear(),
      monthIndex: date.getMonth(),
      dayOfMonth: date.getDate(),
      hour: date.getHours(),
      minute: date.getMinutes(),
      second: date.getSeconds(),
    };
  }
}

export function getMarketDayFromYmd(year: number, monthIndex: number, dayOfMonth: number): MarketDay {
  const utcDay = Math.floor(Date.UTC(year, monthIndex, dayOfMonth) / 86400000);
  const diff = utcDay - ANCHOR_UTC_DAY;
  const idx = ((diff % 4) + 4) % 4;
  return MARKET_DAYS[idx];
}

export function getMarketDayForDate(date: Date = new Date()): MarketDay {
  const { year, monthIndex, dayOfMonth } = getTimeZoneYmd(date, 'Africa/Lagos');
  return getMarketDayFromYmd(year, monthIndex, dayOfMonth);
}

export function getLagosTodayParts(now: Date = new Date()): LagosTodayParts {
  const { year, monthIndex, dayOfMonth, hour, minute } = getTimeZoneYmd(now, 'Africa/Lagos');
  const utcDate = new Date(Date.UTC(year, monthIndex, dayOfMonth));
  const weekdayLong = WEEKDAY_LONG_NAMES[utcDate.getUTCDay()];
  const monthShort = MONTH_SHORT_NAMES[monthIndex] || 'Dec';
  const ymdKey = `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(dayOfMonth).padStart(2, '0')}`;
  const formattedDate = `${weekdayLong}, ${dayOfMonth} ${monthShort} ${year}`;
  const marketDay = getMarketDayFromYmd(year, monthIndex, dayOfMonth);
  const localTimeLabel = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')} WAT`;

  return {
    year,
    monthIndex,
    dayOfMonth,
    weekdayLong,
    monthShort,
    ymdKey,
    formattedDate,
    marketDay,
    fullBannerText: `Today: ${formattedDate} - ${marketDay} Day`,
    localTimeLabel,
  };
}

export function getMsUntilNextLagosMidnight(now: Date = new Date()): number {
  const { hour, minute, second } = getTimeZoneYmd(now, 'Africa/Lagos');
  const elapsedSeconds = hour * 3600 + minute * 60 + second;
  const secondsRemaining = Math.max(1, 86400 - elapsedSeconds);
  return secondsRemaining * 1000 + 250;
}

export function getDaysUntilMarketDay(targetDay: MarketDay, now: Date = new Date()): number {
  const todayDay = getMarketDayForDate(now);
  const todayIdx = MARKET_DAYS.indexOf(todayDay);
  const targetIdx = MARKET_DAYS.indexOf(targetDay);
  return (targetIdx - todayIdx + 4) % 4;
}

export function getOrderedMarketDaysTodayFirst(now: Date = new Date()): MarketDay[] {
  const todayDay = getMarketDayForDate(now);
  const idx = MARKET_DAYS.indexOf(todayDay);
  if (idx <= 0) return [...MARKET_DAYS];
  return [...MARKET_DAYS.slice(idx), ...MARKET_DAYS.slice(0, idx)];
}

export function formatInDaysLabel(daysUntil: number): string {
  if (daysUntil <= 0) return 'Today';
  return daysUntil === 1 ? 'In 1 Day' : `In ${daysUntil} Days`;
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
  const { year, monthIndex, dayOfMonth } = getTimeZoneYmd(startDate, 'Africa/Lagos');
  const days: CalendarDayEntry[] = [];
  for (let i = 0; i < 30; i++) {
    const utcCandidate = new Date(Date.UTC(year, monthIndex, dayOfMonth + i));
    const y = utcCandidate.getUTCFullYear();
    const m = utcCandidate.getUTCMonth();
    const d = utcCandidate.getUTCDate();
    const isoDate = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const weekdayShort = WEEKDAY_LONG_NAMES[utcCandidate.getUTCDay()].slice(0, 3);
    const monthShort = MONTH_SHORT_NAMES[m] || 'Dec';
    days.push({
      date: new Date(y, m, d),
      isoDate,
      label: `${d} ${monthShort}`,
      weekday: weekdayShort,
      marketDay: getMarketDayFromYmd(y, m, d),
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
  daysUntil: number;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

export function getCountdownToNextMarketDay(targetDay: MarketDay, now: Date = new Date()): MarketCountdown {
  const { year, monthIndex, dayOfMonth, hour, minute, second } = getTimeZoneYmd(now, 'Africa/Lagos');
  const todayDay = getMarketDayFromYmd(year, monthIndex, dayOfMonth);
  const daysUntil = getDaysUntilMarketDay(targetDay, now);

  // Target upcoming trading day start at 00:00 WAT (or next 4-day cycle at 06:00 WAT when today IS that day)
  const targetOffsetDays = daysUntil === 0 ? 4 : daysUntil;
  const secondsToday = hour * 3600 + minute * 60 + second;
  const totalSecondsRemaining =
    daysUntil === 0
      ? Math.max(0, 4 * 86400 - secondsToday + 6 * 3600)
      : Math.max(0, daysUntil * 86400 - secondsToday);

  const days = Math.floor(totalSecondsRemaining / 86400);
  const hours = Math.floor((totalSecondsRemaining % 86400) / 3600);
  const minutes = Math.floor((totalSecondsRemaining % 3600) / 60);
  const seconds = totalSecondsRemaining % 60;

  const nextUtc = new Date(Date.UTC(year, monthIndex, dayOfMonth + targetOffsetDays));
  const nextDate = new Date(
    nextUtc.getUTCFullYear(),
    nextUtc.getUTCMonth(),
    nextUtc.getUTCDate(),
    daysUntil === 0 ? 6 : 0,
    0,
    0,
    0
  );

  return {
    targetDay,
    nextDate,
    isToday: todayDay === targetDay,
    daysUntil,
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
  daysUntil: number;
  inDaysLabel: string;
  nextDate: Date;
  nextDateFormatted: string;
  daysSummaryLabel: string;
}

export function getMarketScheduleSummary(
  market: { marketDay: MarketDay; marketDays?: MarketDay[]; isDaily?: boolean },
  now: Date = new Date()
): MarketScheduleSummary {
  const { year, monthIndex, dayOfMonth } = getTimeZoneYmd(now, 'Africa/Lagos');
  const todayDay = getMarketDayFromYmd(year, monthIndex, dayOfMonth);
  const { isDaily, days } = getEffectiveMarketDays(market);
  const isOpenToday = isDaily || days.includes(todayDay);

  let nextOffset = 1;
  let nextDay: MarketDay = todayDay;
  if (!isDaily) {
    for (let offset = 1; offset <= 4; offset++) {
      const candidateUtc = new Date(Date.UTC(year, monthIndex, dayOfMonth + offset));
      const candidateDay = getMarketDayFromYmd(
        candidateUtc.getUTCFullYear(),
        candidateUtc.getUTCMonth(),
        candidateUtc.getUTCDate()
      );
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

  const nextUtc = new Date(Date.UTC(year, monthIndex, dayOfMonth + nextOffset));
  const nextDate = new Date(
    nextUtc.getUTCFullYear(),
    nextUtc.getUTCMonth(),
    nextUtc.getUTCDate()
  );
  const daysUntil = isOpenToday ? 0 : nextOffset;

  return {
    isDaily,
    days,
    isOpenToday,
    todayDay,
    nextDay,
    daysUntil,
    inDaysLabel: formatInDaysLabel(daysUntil),
    nextDate,
    nextDateFormatted: formatShortMarketDate(nextDate),
    daysSummaryLabel: isDaily ? 'EVERYDAY' : days.join(', '),
  };
}
