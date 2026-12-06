import React, { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Bell, CalendarDays, Check, MapPin, Search } from 'lucide-react';
import { useMarket } from '../context/MarketContext';
import {
  getNext30DaysCalendar,
  MARKET_DAY_DESCRIPTIONS,
  MARKET_DAYS,
} from '../lib/igboCalendar';
import { MarketDay } from '../types/market';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { Input } from '../components/ui/input';

export const MarketsPage: React.FC = () => {
  const {
    markets,
    stalls,
    todayMarketDay,
    selectedState,
    selectedLga,
    subscribedMarketDays,
    toggleMarketDaySubscription,
    userNotificationPrefs,
    toggleMarketNotifyMe,
  } = useMarket();

  const [searchParams, setSearchParams] = useSearchParams();
  const initialDay = (searchParams.get('day') as MarketDay) || todayMarketDay;
  const [activeDay, setActiveDay] = useState<MarketDay | 'All'>(
    MARKET_DAYS.includes(initialDay) ? initialDay : todayMarketDay
  );
  const [queryText, setQueryText] = useState('');
  const [showFullCalendar, setShowFullCalendar] = useState(false);
  const [showAllMarkets, setShowAllMarkets] = useState(false);

  const calendar30 = useMemo(() => getNext30DaysCalendar(new Date()), []);

  const filteredMarkets = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return markets.filter((m) => {
      if (m.status !== 'active') return false;
      if (selectedState !== 'All' && m.state !== selectedState) return false;
      if (selectedLga !== 'All' && m.lga !== selectedLga) return false;
      if (activeDay !== 'All' && m.marketDay !== activeDay) return false;
      if (
        q &&
        !m.name.toLowerCase().includes(q) &&
        !m.lga.toLowerCase().includes(q) &&
        !m.location.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [markets, selectedState, selectedLga, activeDay, queryText]);

  const handleSelectDay = (day: MarketDay | 'All') => {
    setActiveDay(day);
    if (day === 'All') {
      setSearchParams({});
    } else {
      setSearchParams({ day });
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0A0A0A] dark:text-[#FFFFFF]">
            Igbo 4-Day Markets & 30-Day Calendar
          </h1>
          <p className="text-sm text-[#333333] dark:text-[#F5F5F5] mt-1">
            Today is <span className="font-bold text-[#D9A441]">{todayMarketDay}</span>. Explore physical markets across Abia, Anambra, Ebonyi, Enugu, and Imo.
          </p>
        </div>
        {activeDay !== 'All' && (
          <button
            type="button"
            onClick={() => toggleMarketDaySubscription(activeDay)}
            className={`inline-flex items-center justify-center gap-2 rounded-lg h-9 px-3.5 text-xs font-bold transition-colors cursor-pointer shrink-0 ${
              subscribedMarketDays.includes(activeDay)
                ? 'bg-[#0A0A0A] text-[#D9A441] border border-[#D9A441] dark:bg-[#D9A441] dark:text-[#0A0A0A]'
                : 'bg-[#F97316] text-[#FFFFFF] hover:bg-[#EA580C] shadow-xs'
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

      {/* 30-Day Auto-Calculated Igbo Calendar (collapsed to 8 days by default on compact view) */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base sm:text-lg font-bold flex items-center gap-2 text-[#0A0A0A] dark:text-[#FFFFFF]">
            <CalendarDays className="h-4 w-4 sm:h-5 sm:w-5 text-[#D9A441]" />
            {showFullCalendar ? 'Next 30 Days Market Cycle' : 'Next 8 Days Market Cycle'}
          </h2>
          <button
            type="button"
            onClick={() => setShowFullCalendar((prev) => !prev)}
            className="text-xs font-extrabold text-[#D9A441] hover:underline cursor-pointer shrink-0"
          >
            {showFullCalendar ? 'Show Less' : 'See All (30 Days) →'}
          </button>
        </div>

        <div className="grid grid-cols-4 sm:grid-cols-5 md:grid-cols-8 lg:grid-cols-10 gap-2">
          {(showFullCalendar ? calendar30 : calendar30.slice(0, 8)).map((entry) => {
            const isSelected = activeDay === entry.marketDay;
            return (
              <button
                key={entry.isoDate}
                type="button"
                onClick={() => handleSelectDay(entry.marketDay)}
                className={`rounded-xl border p-2.5 text-left transition-colors cursor-pointer ${
                  entry.isToday
                    ? 'border-[#D9A441] bg-[#D9A441] text-[#0A0A0A]'
                    : isSelected
                      ? 'border-[#D9A441] bg-[#FFFFFF] dark:bg-[#0A0A0A] text-[#0A0A0A] dark:text-[#FFFFFF]'
                      : 'border-[#F5F5F5] dark:border-[#333333] bg-[#F5F5F5] dark:bg-[#333333] text-[#333333] dark:text-[#F5F5F5] hover:border-[#D9A441]'
                }`}
              >
                <div className="flex items-center justify-between text-[11px]">
                  <span>{entry.weekday}</span>
                  {entry.isToday && (
                    <span className="font-mono font-bold text-[#0A0A0A]">NOW</span>
                  )}
                </div>
                <p className="text-xs font-mono font-semibold mt-0.5">{entry.label}</p>
                <p
                  className={`text-sm font-extrabold mt-1 ${
                    entry.isToday
                      ? 'text-[#0A0A0A]'
                      : entry.marketDay === todayMarketDay
                        ? 'text-[#D9A441]'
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
              onClick={() => handleSelectDay('All')}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                activeDay === 'All'
                  ? 'bg-[#D9A441] text-[#0A0A0A]'
                  : 'bg-[#F5F5F5] dark:bg-[#333333] text-[#333333] dark:text-[#F5F5F5]'
              }`}
            >
              All Days ({markets.length})
            </button>
            {MARKET_DAYS.map((day) => (
              <button
                key={day}
                type="button"
                onClick={() => handleSelectDay(day)}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                  activeDay === day
                    ? 'bg-[#D9A441] text-[#0A0A0A]'
                    : 'bg-[#F5F5F5] dark:bg-[#333333] text-[#333333] dark:text-[#F5F5F5]'
                }`}
              >
                {day} {day === todayMarketDay ? '(Today)' : ''}
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-72">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#333333]" />
            <Input
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="Search market or LGA..."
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
              No markets matched this state/LGA filter
            </p>
            <Button onClick={() => handleSelectDay('All')}>
              View All Market Days
            </Button>
          </Card>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
              {(showAllMarkets ? filteredMarkets : filteredMarkets.slice(0, 9)).map((mkt) => {
              const stallCount = stalls.filter((s) => s.marketId === mkt.id && s.status === 'active').length;
              const isOpenToday = mkt.marketDay === todayMarketDay;
              return (
                <Card
                  key={mkt.id}
                  className={`p-5 flex flex-col justify-between gap-3 ${
                    isOpenToday ? 'border-[#D9A441] border-2' : ''
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono font-bold text-[#D9A441]">
                        {mkt.marketDay.toUpperCase()} {isOpenToday ? '· OPEN TODAY' : ''}
                      </span>
                      <span className="text-[#333333] dark:text-[#F5F5F5]">{mkt.state}</span>
                    </div>
                    <h3 className="text-base font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">{mkt.name}</h3>
                    <p className="text-xs text-[#333333] dark:text-[#F5F5F5] flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 text-[#D9A441] shrink-0" />
                      {mkt.lga} · {mkt.location}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-[#F5F5F5] dark:border-[#333333] flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono text-[#333333] dark:text-[#F5F5F5]">
                      {stallCount} online stall{stallCount === 1 ? '' : 's'}
                    </span>
                    <div className="flex items-center gap-2.5">
                      {(() => {
                        const isNotifying = userNotificationPrefs.notifyMarketIds.includes(mkt.id);
                        return (
                          <button
                            type="button"
                            onClick={() => void toggleMarketNotifyMe(mkt.id, mkt.marketDay)}
                            className={`inline-flex items-center gap-1 h-7 px-2.5 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                              isNotifying
                                ? 'bg-[#25D366] text-[#FFFFFF]'
                                : 'border border-[#D9A441] text-[#8A6213] dark:text-[#D9A441] hover:bg-[#D9A441]/15'
                            }`}
                          >
                            <Bell className="h-3 w-3" />
                            <span>{isNotifying ? 'Notifying' : 'Notify Me'}</span>
                          </button>
                        );
                      })()}
                      <Link
                        to={`/prices?q=${encodeURIComponent(mkt.name)}`}
                        className="font-semibold text-[#0A0A0A] dark:text-[#FFFFFF] hover:text-[#D9A441]"
                      >
                        Check prices →
                      </Link>
                    </div>
                  </div>
                </Card>
              );
            })}
            </div>
            {filteredMarkets.length > 9 && (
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
