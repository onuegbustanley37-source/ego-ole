import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Bell, CalendarDays, Camera, Check, Lock, MapPin, Search } from 'lucide-react';
import { useMarket } from '../context/MarketContext';
import { ONLY_ADMIN_CAN_CHANGE_MSG } from '../lib/picturePermissions';
import { resolveMarketCity, resolveMarketTown, SE_CITY_FILTERS } from '../data/igboMarkets';
import {
  getLagosTodayParts,
  getMarketScheduleSummary,
  getNext30DaysCalendar,
  isMarketOpenOnDay,
  MARKET_DAY_DESCRIPTIONS,
  MARKET_DAYS,
} from '../lib/igboCalendar';
import { MarketDay, SECityFilter } from '../types/market';
import { isStallPubliclyVisible } from '../lib/utils';
import { MarketCoverVisual } from '../components/MarketImage';
import { OfflinePricesBadge } from '../components/OfflineIndicator';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { Input } from '../components/ui/input';

export const MarketsPage: React.FC = () => {
  const {
    markets,
    stalls,
    stallItems,
    todayMarketDay,
    isAdmin,
    selectedCity,
    setSelectedCity,
    selectedState,
    selectedLga,
    subscribedMarketDays,
    toggleMarketDaySubscription,
    userNotificationPrefs,
    toggleMarketNotifyMe,
  } = useMarket();

  const [searchParams, setSearchParams] = useSearchParams();
  const initialDayParam = searchParams.get('day');
  const [activeDay, setActiveDay] = useState<MarketDay | 'All'>(() => {
    if (initialDayParam === 'All') return 'All';
    if (initialDayParam && MARKET_DAYS.includes(initialDayParam as MarketDay)) {
      return initialDayParam as MarketDay;
    }
    return 'All';
  });
  const [sellingTodayOnly, setSellingTodayOnly] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const [queryText, setQueryText] = useState('');
  const [showFullCalendar, setShowFullCalendar] = useState(false);
  const [showAllMarkets, setShowAllMarkets] = useState(false);
  const [lockedMarketNoticeId, setLockedMarketNoticeId] = useState<string | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const cityParam = searchParams.get('city');
    if (cityParam && SE_CITY_FILTERS.includes(cityParam as SECityFilter)) {
      setSelectedCity(cityParam as SECityFilter);
    }
  }, [searchParams, setSelectedCity]);

  const lagosToday = getLagosTodayParts(now);
  const calendar30 = useMemo(() => getNext30DaysCalendar(now), [lagosToday.ymdKey]);

  const filteredMarkets = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    const matched = markets.filter((m) => {
      if (m.status !== 'active') return false;
      const mTown = m.town || resolveMarketTown(m);
      const mCity = resolveMarketCity(m) || mTown;
      if (selectedCity !== 'All SE' && mCity !== selectedCity && mTown !== selectedCity) return false;
      if (selectedState !== 'All' && m.state !== selectedState) return false;
      if (selectedLga !== 'All' && m.lga !== selectedLga) return false;
      if (activeDay !== 'All' && !isMarketOpenOnDay(m, activeDay)) return false;
      if (sellingTodayOnly && !getMarketScheduleSummary(m, now).isOpenToday) return false;
      if (
        q &&
        !m.name.toLowerCase().includes(q) &&
        !mTown.toLowerCase().includes(q) &&
        !mCity.toLowerCase().includes(q) &&
        !m.state.toLowerCase().includes(q) &&
        !m.lga.toLowerCase().includes(q) &&
        !(m.address || '').toLowerCase().includes(q) &&
        !m.location.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    return matched.sort((a, b) => {
      const sa = getMarketScheduleSummary(a, now);
      const sb = getMarketScheduleSummary(b, now);
      if (sa.isOpenToday !== sb.isOpenToday) {
        return sa.isOpenToday ? -1 : 1;
      }
      if (sa.daysUntil !== sb.daysUntil) {
        return sa.daysUntil - sb.daysUntil;
      }
      return a.name.localeCompare(b.name);
    });
  }, [markets, selectedCity, selectedState, selectedLga, activeDay, sellingTodayOnly, queryText, now]);

  const handleSelectDay = (day: MarketDay | 'All') => {
    setActiveDay(day);
    setSellingTodayOnly(false);
    const next = new URLSearchParams(searchParams);
    if (day === 'All') {
      next.delete('day');
    } else {
      next.set('day', day);
    }
    setSearchParams(next);
  };

  const handleSelectCity = (city: SECityFilter) => {
    setSelectedCity(city);
    const next = new URLSearchParams(searchParams);
    if (city === 'All SE') {
      next.delete('city');
    } else {
      next.set('city', city);
    }
    setSearchParams(next);
  };

  const visibleLimit = selectedCity !== 'All SE' || sellingTodayOnly ? filteredMarkets.length : 12;

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0A0A0A] dark:text-[#FFFFFF]">
            South East Markets & 4-Day Calendar
          </h1>
          <OfflinePricesBadge />
        </div>
        {activeDay !== 'All' && (
          <button
            type="button"
            onClick={() => toggleMarketDaySubscription(activeDay)}
            className={`inline-flex items-center justify-center gap-2 rounded-lg h-9 px-3.5 text-xs font-bold transition-colors cursor-pointer shrink-0 ${
              subscribedMarketDays.includes(activeDay)
                ? 'bg-[#0A0A0A] text-[#D4AF37] border border-[#D4AF37] dark:bg-[#D4AF37] dark:text-[#0A0A0A]'
                : 'bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#C9A227] shadow-xs'
            }`}
          >
            {subscribedMarketDays.includes(activeDay) ? (
              <>
                <Check className="h-4 w-4 shrink-0" />
                <span>{`Subscribed to ${activeDay} Alerts`}</span>
              </>
            ) : (
              <>
                <Bell className="h-4 w-4 shrink-0" />
                <span>{`Notify me every ${activeDay}`}</span>
              </>
            )}
          </button>
        )}
      </div>

      {/* South East City Filter Bar */}
      <div className="rounded-xl border border-[#333333]/20 dark:border-[#333333] bg-[#0A0A0A] text-[#FFFFFF] p-2.5 flex items-center gap-1.5 overflow-x-auto">
        {SE_CITY_FILTERS.map((city) => {
          const active = selectedCity === city;
          const count =
            city === 'All SE'
              ? markets.filter((m) => m.status === 'active').length
              : markets.filter((m) => m.status === 'active' && resolveMarketCity(m) === city).length;
          return (
            <button
              key={city}
              type="button"
              onClick={() => handleSelectCity(city)}
              className={`px-3 py-1.5 rounded-lg text-xs font-extrabold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                active
                  ? 'bg-[#D4AF37] text-[#0A0A0A]'
                  : 'bg-[#1A1A1A] text-[#F5F5F5] hover:text-[#D4AF37]'
              }`}
            >
              {city} ({count})
            </button>
          );
        })}
      </div>

      {/* 30-Day Auto-Calculated Igbo Calendar */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base sm:text-lg font-bold flex items-center gap-2 text-[#0A0A0A] dark:text-[#FFFFFF]">
            <CalendarDays className="h-4 w-4 sm:h-5 sm:w-5 text-[#D4AF37]" />
            {showFullCalendar ? 'Next 30 Days Market Cycle' : 'Next 8 Days Market Cycle'}
          </h2>
          <button
            type="button"
            onClick={() => setShowFullCalendar((prev) => !prev)}
            className="text-xs font-extrabold text-[#D4AF37] hover:underline cursor-pointer shrink-0"
          >
            {showFullCalendar ? 'Show Less' : 'See All (30 Days) →'}
          </button>
        </div>

        <div className="grid grid-cols-4 sm:grid-cols-5 md:grid-cols-8 lg:grid-cols-10 gap-2">
          {(showFullCalendar ? calendar30 : calendar30.slice(0, 8)).map((entry) => {
            const isSelected = activeDay === entry.marketDay && !sellingTodayOnly;
            return (
              <button
                key={entry.isoDate}
                type="button"
                onClick={() => handleSelectDay(entry.marketDay)}
                className={`rounded-xl border p-2.5 text-left transition-colors cursor-pointer ${
                  entry.isToday
                    ? 'border-2 border-[#16A34A] bg-[#16A34A] text-[#FFFFFF] shadow-[0_0_16px_rgba(22,163,74,0.35)]'
                    : isSelected
                      ? 'border-[#D4AF37] bg-[#FFFFFF] dark:bg-[#0A0A0A] text-[#0A0A0A] dark:text-[#FFFFFF]'
                      : 'border-[#F5F5F5] dark:border-[#333333] bg-[#F5F5F5] dark:bg-[#1E1E1E] text-[#666666] dark:text-[#A3A3A3] opacity-80 hover:opacity-100 hover:border-[#D4AF37]'
                }`}
              >
                <div className="flex items-center justify-between text-[11px]">
                  <span>{entry.weekday}</span>
                  {entry.isToday && (
                    <span className="font-mono font-extrabold text-[#D4AF37]">TODAY</span>
                  )}
                </div>
                <p className="text-xs font-mono font-semibold mt-0.5">{entry.label}</p>
                <p
                  className={`text-sm font-extrabold mt-1 ${
                    entry.isToday
                      ? 'text-[#FFFFFF]'
                      : entry.marketDay === todayMarketDay
                        ? 'text-[#16A34A] dark:text-[#4ADE80]'
                        : 'text-[#0A0A0A] dark:text-[#FFFFFF]'
                  }`}
                >
                  {entry.marketDay}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Market Directory Filters */}
      <section className="space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => {
                setSellingTodayOnly((prev) => !prev);
                if (activeDay !== 'All') {
                  setActiveDay('All');
                  const next = new URLSearchParams(searchParams);
                  next.delete('day');
                  setSearchParams(next);
                }
              }}
              className={`px-3.5 py-2 rounded-lg text-xs font-extrabold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                sellingTodayOnly
                  ? 'bg-[#16A34A] text-[#FFFFFF] border border-[#D4AF37] shadow-[0_0_14px_rgba(22,163,74,0.35)]'
                  : 'bg-[#16A34A]/15 text-[#15803D] dark:text-[#4ADE80] border border-[#16A34A]/60 hover:bg-[#16A34A]/25'
              }`}
            >
              ● Selling Today Only
            </button>
            <button
              type="button"
              onClick={() => handleSelectDay('All')}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                activeDay === 'All' && !sellingTodayOnly
                  ? 'bg-[#D4AF37] text-[#0A0A0A]'
                  : 'bg-[#F5F5F5] dark:bg-[#333333] text-[#333333] dark:text-[#F5F5F5]'
              }`}
            >
              All Days ({filteredMarkets.length})
            </button>
            {MARKET_DAYS.map((day) => (
              <button
                key={day}
                type="button"
                onClick={() => handleSelectDay(day)}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                  activeDay === day && !sellingTodayOnly
                    ? day === todayMarketDay
                      ? 'bg-[#16A34A] text-[#FFFFFF] border border-[#D4AF37]'
                      : 'bg-[#D4AF37] text-[#0A0A0A]'
                    : 'bg-[#F5F5F5] dark:bg-[#333333] text-[#333333] dark:text-[#F5F5F5]'
                }`}
              >
                {day} {day === todayMarketDay ? '(Selling Today)' : ''}
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-72">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#333333]" />
            <Input
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="Search market, city, or LGA..."
              className="pl-10"
            />
          </div>
        </div>

        {activeDay !== 'All' && (
          <p className="text-sm text-[#333333] dark:text-[#F5F5F5]">
            <strong className="text-[#0A0A0A] dark:text-[#FFFFFF]">{activeDay}:</strong>{' '}
            {MARKET_DAY_DESCRIPTIONS[activeDay]}
          </p>
        )}

        {filteredMarkets.length === 0 ? (
          <Card className="p-8 text-center space-y-3">
            <p className="text-base font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]">
              No markets matched this city / day filter
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              <Button onClick={() => handleSelectDay('All')}>
                View All Market Days
              </Button>
              {selectedCity !== 'All SE' && (
                <Button variant="outline" onClick={() => handleSelectCity('All SE')}>
                  Show All SE Cities
                </Button>
              )}
            </div>
          </Card>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
              {(showAllMarkets ? filteredMarkets : filteredMarkets.slice(0, visibleLimit)).map((mkt) => {
                const mTown = mkt.town || resolveMarketTown(mkt);
                const stallCount = stalls.filter(
                  (s) => s.marketId === mkt.id && isStallPubliclyVisible(s)
                ).length;
                const livePriceCount = stallItems.filter((si) => {
                  if (si.marketId !== mkt.id || si.status !== 'active' || si.hiddenByAdmin) return false;
                  const parent = stalls.find((s) => s.id === si.stallId);
                  return isStallPubliclyVisible(parent);
                }).length;
                const sched = getMarketScheduleSummary(mkt, now);
                const isNotifying = userNotificationPrefs.notifyMarketIds.includes(mkt.id);

                return (
                  <Card
                    key={mkt.id}
                    className={`overflow-hidden flex flex-col justify-between transition-all ${
                      sched.isOpenToday
                        ? 'border-2 border-[#16A34A] shadow-[0_0_20px_rgba(22,163,74,0.3)]'
                        : 'border border-[#E5E7EB] dark:border-[#2A2A2A] opacity-80 hover:opacity-100'
                    }`}
                  >
                    <Link
                      to={`/market/${mkt.id}`}
                      className="relative block h-40 w-full overflow-hidden"
                    >
                      <MarketCoverVisual market={mkt} />
                      <span className="absolute bottom-2 right-2 rounded bg-[#0A0A0A]/85 px-2 py-0.5 text-[10px] font-extrabold text-[#FFFFFF] border border-[#D4AF37]/50">
                        {mTown} · {mkt.state}
                      </span>
                    </Link>

                    <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5 text-xs">
                          {sched.isOpenToday ? (
                            <>
                              <span className="rounded bg-[#16A34A] border border-[#D4AF37] px-2 py-0.5 text-[10px] font-extrabold text-white">
                                ● SELLING TODAY
                              </span>
                              <span className="font-mono text-[10px] font-extrabold text-[#15803D] dark:text-[#4ADE80]">
                                {sched.isDaily ? 'EVERYDAY' : sched.todayDay.toUpperCase()}
                              </span>
                            </>
                          ) : (
                            <>
                              <span className="rounded px-2 py-0.5 text-[10px] font-extrabold bg-[#E5E7EB] dark:bg-[#262626] text-[#374151] dark:text-[#D1D5DB]">
                                {sched.inDaysLabel}
                              </span>
                              <span className="font-mono text-[10px] font-bold text-[#6B7280] dark:text-[#9CA3AF]">
                                Opens {sched.nextDay.toUpperCase()} · {sched.nextDateFormatted}
                              </span>
                            </>
                          )}
                        </div>

                        <Link
                          to={`/market/${mkt.id}`}
                          className="block text-base font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] hover:text-[#16A34A] transition-colors"
                        >
                          {mkt.name}
                        </Link>
                        {sched.isOpenToday && (
                          <p className="text-xs font-extrabold text-[#15803D] dark:text-[#4ADE80]">
                            Open Now - Traders are selling
                          </p>
                        )}
                        <p className="text-xs text-[#333333] dark:text-[#F5F5F5] flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5 text-[#D4AF37] shrink-0" />
                          <span>
                            {mTown}, {mkt.lga} · {mkt.state}
                            {mkt.address ? ` · ${mkt.address}` : mkt.location ? ` · ${mkt.location}` : ''}
                          </span>
                        </p>
                        <p className="text-[11px] font-semibold text-[#8A6213] dark:text-[#D4AF37]">
                          {livePriceCount > 0
                            ? `${livePriceCount} live price${livePriceCount === 1 ? '' : 's'} · ${stallCount} vendor${stallCount === 1 ? '' : 's'}`
                            : 'Price Coming Soon - Be First Vendor to Add Price'}
                        </p>
                      </div>

                      <div className="pt-3 border-t border-[#F5F5F5] dark:border-[#333333] space-y-2 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          {!sched.isOpenToday ? (
                            <button
                              type="button"
                              onClick={() => void toggleMarketNotifyMe(mkt.id, mkt.marketDay)}
                              className={`inline-flex items-center gap-1 h-8 px-2.5 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                                isNotifying
                                  ? 'bg-[#25D366] text-[#FFFFFF]'
                                  : 'bg-[#E5E7EB] dark:bg-[#262626] text-[#374151] dark:text-[#D1D5DB] border border-[#D1D5DB] dark:border-[#3F3F46] hover:bg-[#D1D5DB] dark:hover:bg-[#333333]'
                              }`}
                            >
                              <Bell className="h-3 w-3" />
                              <span>{isNotifying ? 'Notifying' : 'Notify Me'}</span>
                            </button>
                          ) : (
                            <Link
                              to={`/market/${mkt.id}`}
                              className="inline-flex items-center justify-center rounded-md h-8 px-3 text-[11px] font-extrabold bg-[#16A34A] text-[#FFFFFF] border border-[#D4AF37] hover:bg-[#15803D]"
                            >
                              Shop Now - Selling Today
                            </Link>
                          )}
                          <div className="flex items-center gap-2">
                            {isAdmin ? (
                              <Link
                                to="/ego-ole-owner-2026?tab=markets"
                                title="Edit Market Cover (Admin)"
                                className="inline-flex items-center gap-1 h-7 px-2 rounded-md border border-[#D4AF37]/60 text-[10px] font-extrabold text-[#8A6213] dark:text-[#D4AF37] hover:bg-[#D4AF37]/15"
                              >
                                <Camera className="h-3 w-3" />
                                Cover
                              </Link>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setLockedMarketNoticeId(mkt.id)}
                                title={ONLY_ADMIN_CAN_CHANGE_MSG}
                                aria-label={`Market cover lock for ${mkt.name}`}
                                className="inline-flex items-center gap-1 h-7 px-2 rounded-md border border-[#333333]/25 dark:border-[#333333] text-[10px] font-bold text-[#666666] dark:text-[#F5F5F5]/75 hover:border-[#D4AF37] cursor-pointer"
                              >
                                <Lock className="h-3 w-3 text-[#D4AF37]" />
                                Cover
                              </button>
                            )}
                            {!sched.isOpenToday && (
                              <Link
                                to={`/market/${mkt.id}`}
                                className="font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] hover:text-[#D4AF37]"
                              >
                                See Market →
                              </Link>
                            )}
                          </div>
                        </div>
                        {lockedMarketNoticeId === mkt.id && !isAdmin && (
                          <p
                            role="alert"
                            className="rounded-md border border-[#DC2626]/60 bg-[#DC2626]/10 px-2.5 py-1 text-[11px] font-extrabold text-[#DC2626] dark:text-[#F87171] flex items-center gap-1.5"
                          >
                            <Lock className="h-3 w-3 shrink-0" />
                            <span>{ONLY_ADMIN_CAN_CHANGE_MSG}</span>
                          </p>
                        )}
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
            {selectedCity === 'All SE' && !sellingTodayOnly && filteredMarkets.length > visibleLimit && (
              <div className="flex justify-center pt-1">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setShowAllMarkets((prev) => !prev)}
                  className="h-9 px-5 text-xs font-extrabold"
                >
                  {showAllMarkets ? 'Show Fewer Markets' : `See All (${filteredMarkets.length} markets)`}
                </Button>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
};

