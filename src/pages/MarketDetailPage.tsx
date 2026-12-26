import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  CalendarDays,
  Camera,
  Images,
  Lock,
  MapPin,
  PlusCircle,
  Store,
  Tag,
  Truck,
  X,
} from 'lucide-react';
import { useMarket } from '../context/MarketContext';
import { stallOffersDelivery } from '../lib/deliveryUtils';
import { ONLY_ADMIN_CAN_CHANGE_MSG } from '../lib/picturePermissions';
import { SECityFilter } from '../types/market';
import { resolveMarketCity, resolveMarketTown, SE_CITIES } from '../data/igboMarkets';
import {
  getLagosTodayParts,
  getMarketScheduleSummary,
  MARKET_DAY_DESCRIPTIONS,
} from '../lib/igboCalendar';
import { formatProductPriceDisplay, getEffectivePriceBounds } from '../lib/pricingUtils';
import { getDefaultCategoryImage, isVendorUploadedPhoto, resolveProductImage } from '../lib/trendingMedia';
import { formatNaira, isStallPubliclyVisible } from '../lib/utils';
import { computeVendorPlanStatus } from '../lib/vendorPlans';
import { MarketCoverVisual, MarketImage } from '../components/MarketImage';
import { LivePriceCarousel } from '../components/LivePriceCarousel';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';

export const MarketDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const {
    markets,
    pendingMarkets,
    stalls,
    stallItems,
    prices,
    vendors,
    todayMarketDay,
    isAdmin,
    resolveCategory,
    vendorPlanDefinitions,
    userNotificationPrefs,
    toggleMarketNotifyMe,
    setSelectedCity,
  } = useMarket();

  const allMarkets = useMemo(
    () => [...markets, ...pendingMarkets],
    [markets, pendingMarkets]
  );

  const market = useMemo(
    () => allMarkets.find((m) => m.id === id) || allMarkets.find((m) => m.name.toLowerCase().replace(/\s+/g, '-') === id),
    [allMarkets, id]
  );

  const [now, setNow] = useState(() => new Date());
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const [coverLockMsg, setCoverLockMsg] = useState<string | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    setCoverLockMsg(null);
  }, [id]);

  const pageTown = market ? (market.town || resolveMarketTown(market)) : '';
  const pageLga = market?.lga || '';
  const pageState = market?.state || 'Anambra';
  const city = market ? (resolveMarketCity(market) || pageTown) : 'All SE';
  const lagosToday = getLagosTodayParts(now);
  const scheduleSummary = useMemo(
    () => (market ? getMarketScheduleSummary(market, now) : null),
    [market, now]
  );
  const galleryImages = useMemo(
    () =>
      Array.isArray(market?.gallery)
        ? market.gallery.map((g) => (g || '').trim()).filter(Boolean).slice(0, 4)
        : [],
    [market]
  );
  const isNotifying = Boolean(
    market && userNotificationPrefs.notifyMarketIds.includes(market.id)
  );

  const openStallUrl = market
    ? `/vendor/dashboard?marketId=${encodeURIComponent(market.id)}&city=${encodeURIComponent(city)}`
    : '/vendor/dashboard';

  const marketVendors = useMemo(() => {
    if (!market) return [];
    return stalls.filter((s) => {
      if (s.marketId !== market.id) return false;
      if (!isStallPubliclyVisible(s)) return false;
      const ownerVendor = vendors.find((v) => v.id === (s.vendorId || s.ownerId));
      if (
        ownerVendor &&
        computeVendorPlanStatus(ownerVendor, null, Date.now(), vendorPlanDefinitions).isExpired
      ) {
        return false;
      }
      return true;
    });
  }, [market, stalls, vendors, vendorPlanDefinitions]);

  const marketProducts = useMemo(() => {
    if (!market) return [];
    const activeStallMap = new Map(marketVendors.map((s) => [s.id, s]));

    const itemCards = stallItems
      .filter((si) => {
        if (si.marketId !== market.id) return false;
        if (si.status !== 'active' || si.hiddenByAdmin) return false;
        const stall = activeStallMap.get(si.stallId) || stalls.find((s) => s.id === si.stallId);
        if (!isStallPubliclyVisible(stall)) return false;
        const ownerVendor = vendors.find((v) => v.id === (stall.vendorId || stall.ownerId));
        if (
          ownerVendor &&
          computeVendorPlanStatus(ownerVendor, null, Date.now(), vendorPlanDefinitions).isExpired
        ) {
          return false;
        }
        return getEffectivePriceBounds(si).hasValidPrice;
      })
      .map((si) => {
        const stall = activeStallMap.get(si.stallId) || stalls.find((s) => s.id === si.stallId);
        const cat = resolveCategory(si.category) || si.category;
        const bounds = getEffectivePriceBounds(si);
        const pctChange =
          si.previousPrice > 0 && bounds.minPrice > 0 && si.previousPrice !== bounds.minPrice
            ? Math.round(((bounds.minPrice - si.previousPrice) / si.previousPrice) * 100)
            : 0;
        return {
          key: si.id,
          itemName: si.itemName,
          category: cat,
          unit: si.unit,
          stallId: si.stallId,
          stallSlug: stall?.slug || si.stallId,
          stallName: stall?.stallName || si.marketName,
          marketName: market.name,
          vendorName: stall?.vendorName || 'Vendor',
          photo: resolveProductImage({
            photo: si.photo,
            extraPhotos: si.extraPhotos,
            itemName: si.itemName,
            category: cat,
          }),
          priceDisplay: formatProductPriceDisplay({
            price: si.price,
            previousPrice: si.previousPrice,
            pricingMode: si.pricingMode,
            minPrice: si.minPrice,
            maxPrice: si.maxPrice,
            priceRangeNote: si.priceRangeNote,
            priceVariants: si.priceVariants,
            priceVaries: si.priceVaries,
            unit: si.unit,
          }),
          previousPrice: si.previousPrice,
          minPrice: bounds.minPrice,
          pctChange,
          availableDays: si.availableDays,
          inStock: si.inStock !== false,
          updatedAtMs: si.updatedAtMs,
        };
      });

    // Include any verified standalone market price entries not already backed by stallItems
    const coveredNames = new Set(itemCards.map((c) => c.itemName.trim().toLowerCase()));
    const extraPriceCards = prices
      .filter((p) => {
        if (p.marketId !== market.id || p.status !== 'active') return false;
        if (!(Number(p.price) > 0)) return false;
        const parentStall = stalls.find((s) => s.id === p.stallId);
        if (!isStallPubliclyVisible(parentStall)) return false;
        return !coveredNames.has(p.itemName.trim().toLowerCase());
      })
      .map((p) => {
        const stall = stalls.find((s) => s.id === p.stallId);
        const cat = resolveCategory(p.category) || p.category;
        const pctChange =
          p.previousPrice > 0 && p.price !== p.previousPrice
            ? Math.round(((p.price - p.previousPrice) / p.previousPrice) * 100)
            : 0;
        return {
          key: p.id,
          itemName: p.itemName,
          category: cat,
          unit: p.unit,
          stallId: p.stallId,
          stallSlug: stall?.slug || p.stallId,
          stallName: stall?.stallName || p.marketName,
          marketName: market.name,
          vendorName: stall?.vendorName || 'Market Report',
          photo: resolveProductImage({
            photo: '',
            itemName: p.itemName,
            category: cat,
          }),
          priceDisplay: formatProductPriceDisplay({
            price: p.price,
            previousPrice: p.previousPrice,
            unit: p.unit,
          }),
          previousPrice: p.previousPrice,
          minPrice: p.price,
          pctChange,
          availableDays: [p.marketDay],
          inStock: true,
          updatedAtMs: p.date && Number.isFinite(Date.parse(p.date)) ? Date.parse(p.date) : undefined,
        };
      });

    return [...itemCards, ...extraPriceCards].sort((a, b) => a.minPrice - b.minPrice);
  }, [market, marketVendors, stallItems, prices, stalls, vendors, vendorPlanDefinitions, resolveCategory]);

  // Rule 1 & Rule 5: "More Markets in [Town]" must ONLY show markets where town = pageTown.
  // Validation: if market.town != page.town, it cannot appear under "More Markets in [page.town]".
  const sameTownMarkets = useMemo(() => {
    if (!market || !pageTown) return [];
    return markets
      .filter((m) => {
        if (m.status !== 'active' || m.id === market.id) return false;
        const otherTown = m.town || resolveMarketTown(m);
        return otherTown.trim().toLowerCase() === pageTown.trim().toLowerCase();
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [market, markets, pageTown]);

  // Rule 2: If a town has only 1-2 markets, do NOT pull markets from other towns to fill it.
  // Show "More Markets in [LGA] LGA" with the correct town + LGA clearly shown under each market name.
  const sameLgaMarkets = useMemo(() => {
    if (!market || !pageLga) return [];
    return markets
      .filter((m) => {
        if (m.status !== 'active' || m.id === market.id) return false;
        const otherTown = m.town || resolveMarketTown(m);
        if (otherTown.trim().toLowerCase() === pageTown.trim().toLowerCase()) return false;
        return m.lga.trim().toLowerCase() === pageLga.trim().toLowerCase();
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [market, markets, pageTown, pageLga]);

  // Rule 2 alternative: "More Markets in [State] State"
  const nearbyStateMarkets = useMemo(() => {
    if (!market) return [];
    if (sameTownMarkets.length > 2) return [];
    const excludeIds = new Set([
      market.id,
      ...sameTownMarkets.map((m) => m.id),
      ...sameLgaMarkets.map((m) => m.id),
    ]);
    return markets
      .filter((m) => m.status === 'active' && !excludeIds.has(m.id) && m.state === pageState)
      .slice(0, 4);
  }, [market, markets, sameTownMarkets, sameLgaMarkets, pageState]);

  if (!market) {
    return (
      <div className="mx-auto max-w-4xl px-4 sm:px-6 py-12">
        <Card className="p-8 text-center space-y-4">
          <h1 className="text-xl font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
            Market not found
          </h1>
          <p className="text-sm text-[#333333] dark:text-[#F5F5F5]">
            This South East market page may have moved or is not active yet.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <Button asChild>
              <Link to="/markets">Browse All South East Markets</Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/">Back to Home</Link>
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-6 sm:py-8 space-y-7">
      {/* Top Breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
          <Link
            to="/markets"
            onClick={() => setSelectedCity(city === 'All SE' || SE_CITIES.includes(city as any) ? (city as SECityFilter) : 'All SE')}
            className="inline-flex items-center gap-1.5 text-[#0A0A0A] dark:text-[#FFFFFF] hover:text-[#D4AF37]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            All {city} Markets
          </Link>
          <span className="text-[#333333]/50 dark:text-[#F5F5F5]/40">/</span>
          <span className="text-[#D4AF37]">{market.name}</span>
        </div>

        <Link
          to="/markets"
          onClick={() => setSelectedCity('All SE')}
          className="text-xs font-bold text-[#333333] dark:text-[#F5F5F5] hover:text-[#D4AF37]"
        >
          View All South East Markets →
        </Link>
      </div>

      {/* Bold Green Banner when Market is Selling Today */}
      {scheduleSummary?.isOpenToday && (
        <div className="rounded-xl border-2 border-[#16A34A] bg-[#16A34A] text-[#FFFFFF] px-4 py-3 shadow-[0_0_20px_rgba(22,163,74,0.3)] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold">
            <span className="rounded bg-[#0A0A0A] border border-[#D4AF37] px-2 py-0.5 text-[10px] font-mono text-[#D4AF37]">
              ● SELLING TODAY
            </span>
            <span>This market is selling TODAY — Open Now - Traders are selling</span>
          </div>
          <span className="text-[11px] font-bold text-[#DCFCE7]">
            {lagosToday.fullBannerText}
          </span>
        </div>
      )}

      {/* Black #0A0A0A Market Header */}
      <section
        className={`rounded-2xl bg-[#0A0A0A] text-[#FFFFFF] p-5 sm:p-8 shadow-md space-y-6 ${
          scheduleSummary?.isOpenToday
            ? 'border-2 border-[#16A34A] shadow-[0_0_24px_rgba(22,163,74,0.3)]'
            : 'border-2 border-[#D4AF37]'
        }`}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex flex-col sm:flex-row sm:items-center gap-5 min-w-0 flex-1">
            {/* Market Cover Picture / Admin-Only Lock */}
            <div className="w-full sm:w-52 lg:w-64 shrink-0 space-y-2">
              <div className="relative w-full aspect-[4/3] rounded-xl overflow-hidden border-2 border-[#D4AF37]/50">
                <MarketCoverVisual market={market} />
                {isAdmin ? (
                  <Link
                    to="/ego-ole-owner-2026?tab=markets"
                    className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-md bg-[#D4AF37] px-2.5 py-1 text-[10px] font-extrabold text-[#0A0A0A] shadow hover:bg-[#D4AF37]/90"
                  >
                    <Camera className="h-3 w-3" />
                    Edit Cover
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={() => setCoverLockMsg(ONLY_ADMIN_CAN_CHANGE_MSG)}
                    title={ONLY_ADMIN_CAN_CHANGE_MSG}
                    className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-md bg-[#0A0A0A]/85 border border-[#D4AF37]/60 px-2 py-1 text-[10px] font-extrabold text-[#D4AF37] hover:bg-[#0A0A0A] cursor-pointer"
                  >
                    <Lock className="h-3 w-3" />
                    Change Cover
                  </button>
                )}
              </div>
              {coverLockMsg && !isAdmin && (
                <div
                  role="alert"
                  className="rounded-lg border border-[#DC2626] bg-[#DC2626]/20 px-2.5 py-1.5 text-[11px] font-extrabold text-[#FFFFFF] flex items-center gap-1.5"
                >
                  <Lock className="h-3.5 w-3.5 text-[#D4AF37] shrink-0" />
                  <span>{coverLockMsg}</span>
                </div>
              )}
            </div>

            <div className="space-y-2.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                {scheduleSummary?.isOpenToday ? (
                  <>
                    <span className="inline-flex items-center gap-1.5 rounded-md bg-[#16A34A] border border-[#D4AF37] px-2.5 py-1 text-xs font-extrabold uppercase tracking-wider text-white">
                      <CalendarDays className="h-3.5 w-3.5" />
                      ● SELLING TODAY • {scheduleSummary.isDaily ? 'EVERYDAY' : todayMarketDay.toUpperCase()}
                    </span>
                    <span className="rounded-md bg-[#16A34A]/20 border border-[#16A34A] px-2.5 py-1 text-xs font-extrabold text-[#4ADE80]">
                      Open Now - Traders are selling
                    </span>
                  </>
                ) : (
                  <>
                    <span className="inline-flex items-center gap-1.5 rounded-md bg-[#262626] border border-[#4B5563] px-2.5 py-1 text-xs font-extrabold uppercase tracking-wider text-[#E5E7EB]">
                      <CalendarDays className="h-3.5 w-3.5" />
                      {scheduleSummary?.inDaysLabel || 'Upcoming'} · Opens {(scheduleSummary?.nextDay || market.marketDay).toUpperCase()}
                    </span>
                    <span className="rounded-md bg-[#141414] border border-[#333333] px-2.5 py-1 text-xs font-extrabold text-[#9CA3AF]">
                      {scheduleSummary?.daysSummaryLabel.toUpperCase()} • NEXT: {scheduleSummary?.nextDateFormatted}
                    </span>
                  </>
                )}
                <span className="rounded-md border border-[#333333] bg-[#141414] px-2.5 py-1 text-xs font-bold text-[#F5F5F5]">
                  {pageTown}, {market.lga} · {market.state} State
                </span>
              </div>

              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#FFFFFF]">
                {market.name}
              </h1>

              <p className="text-sm text-[#F5F5F5]/90 flex flex-wrap items-center gap-1.5">
                <MapPin className="h-4 w-4 text-[#D4AF37] shrink-0" />
                <span className="font-semibold text-[#FFFFFF]">{pageTown}, {market.lga} · {market.state}</span>
                <span className="text-[#F5F5F5]/60">·</span>
                <span>{market.address || market.location}</span>
              </p>

              <p className="text-xs text-[#F5F5F5]/75 max-w-2xl">
                {scheduleSummary?.isDaily
                  ? `${market.name} trades daily across ${city} & South East Nigeria.`
                  : MARKET_DAY_DESCRIPTIONS[scheduleSummary?.nextDay || market.marketDay]}
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end gap-2.5 shrink-0">
            <Button
              asChild
              className="h-11 px-5 bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 font-extrabold text-sm rounded-xl"
            >
              <Link to={openStallUrl}>
                <PlusCircle className="h-4 w-4" />
                Add Price / Open Stall
              </Link>
            </Button>

            <button
              type="button"
              onClick={() => void toggleMarketNotifyMe(market.id, market.marketDay)}
              className={`inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                isNotifying
                  ? 'bg-[#25D366] text-[#FFFFFF]'
                  : 'border border-[#D4AF37] text-[#D4AF37] hover:bg-[#D4AF37]/15'
              }`}
            >
              <Bell className="h-4 w-4" />
              <span>
                {isNotifying
                  ? `Notifying on ${scheduleSummary?.daysSummaryLabel || market.marketDay}`
                  : `Notify Me (${scheduleSummary?.daysSummaryLabel || market.marketDay})`}
              </span>
            </button>
          </div>
        </div>

        {/* Market Gallery (Up to 4 pictures) */}
        {galleryImages.length > 0 && (
          <div className="space-y-2.5 pt-4 border-t border-[#333333]">
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#D4AF37] flex items-center gap-1.5">
              <Images className="h-3.5 w-3.5" />
              Market Gallery ({galleryImages.length})
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {galleryImages.map((imgUrl, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setLightboxImage(imgUrl)}
                  className="aspect-[4/3] rounded-xl overflow-hidden border border-[#333333] hover:border-[#D4AF37] transition-colors cursor-pointer"
                >
                  <img
                    src={imgUrl}
                    alt={`${market.name} photo ${idx + 1}`}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Market Quick Stats */}
        <div className="grid grid-cols-3 gap-2.5 sm:gap-4 pt-5 border-t border-[#333333]">
          <div className="rounded-xl bg-[#141414] border border-[#333333] p-3">
            <p className="text-[11px] font-semibold text-[#F5F5F5]/70">Live Prices</p>
            <p className="text-lg sm:text-xl font-extrabold font-mono text-[#D4AF37] mt-0.5">
              {marketProducts.length}
            </p>
          </div>
          <div className="rounded-xl bg-[#141414] border border-[#333333] p-3">
            <p className="text-[11px] font-semibold text-[#F5F5F5]/70">Active Vendors</p>
            <p className="text-lg sm:text-xl font-extrabold font-mono text-[#FFFFFF] mt-0.5">
              {marketVendors.length}
            </p>
          </div>
          <div className="rounded-xl bg-[#141414] border border-[#333333] p-3">
            <p className="text-[11px] font-semibold text-[#F5F5F5]/70">Market Schedule</p>
            <p className="text-sm sm:text-base font-extrabold text-[#FFFFFF] mt-0.5 truncate">
              {scheduleSummary?.daysSummaryLabel || market.marketDay}
            </p>
          </div>
        </div>
      </section>

      {lightboxImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
          onClick={() => setLightboxImage(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="relative max-w-3xl w-full rounded-2xl overflow-hidden border-2 border-[#D4AF37] bg-[#0A0A0A]"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setLightboxImage(null)}
              className="absolute top-3 right-3 z-10 h-9 w-9 rounded-full bg-black/75 border border-[#D4AF37] text-white flex items-center justify-center cursor-pointer"
              aria-label="Close gallery preview"
            >
              <X className="h-4 w-4" />
            </button>
            <img
              src={lightboxImage}
              alt={market.name}
              className="w-full max-h-[80vh] object-contain"
            />
          </div>
        </div>
      )}

      {/* Live Prices & Products Section - 6s Auto-scroll, 1s smooth slide, 10s pause on touch/hover */}
      <section className="space-y-4">
        <LivePriceCarousel
          idPrefix={`mkt-${market.id}`}
          items={marketProducts}
          title={`Live Prices & Products in ${market.name}`}
          subtitle={`Verified vendor prices updated across ${city} and South East Nigeria`}
          seeAllLink={`/prices?q=${encodeURIComponent(market.name)}`}
          emptyState={
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg sm:text-xl font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-2">
                    <Tag className="h-5 w-5 text-[#D4AF37]" />
                    Live Prices & Products in {market.name}
                  </h2>
                  <p className="text-xs text-[#333333] dark:text-[#F5F5F5]/80">
                    Verified vendor prices updated across South East Nigeria
                  </p>
                </div>
              </div>
              <Card className="p-6 sm:p-8 border-2 border-[#D4AF37] bg-[#FFFFFF] dark:bg-[#0A0A0A] text-center space-y-4">
                <div className="mx-auto h-12 w-12 rounded-full bg-[#D4AF37]/15 border border-[#D4AF37] flex items-center justify-center">
                  <Store className="h-6 w-6 text-[#D4AF37]" />
                </div>
                <div className="space-y-1.5">
                  <p className="text-base sm:text-lg font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                    Price Coming Soon - Be First Vendor to Add Price
                  </p>
                  <p className="text-xs sm:text-sm text-[#333333] dark:text-[#F5F5F5]/80 max-w-lg mx-auto">
                    Do you sell at {market.name} in {city}? Open your stall in minutes and let buyers across {city} and South East see your live prices.
                  </p>
                </div>
                <div className="pt-1">
                  <Button
                    asChild
                    className="h-11 px-6 bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 font-extrabold text-sm rounded-xl"
                  >
                    <Link to={openStallUrl}>
                      <PlusCircle className="h-4 w-4" />
                      Add Price / Open Stall
                    </Link>
                  </Button>
                </div>
              </Card>
            </div>
          }
        />
      </section>

      {/* Vendors Section */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg sm:text-xl font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-2">
              <Store className="h-5 w-5 text-[#D4AF37]" />
              Vendors at {market.name}
            </h2>
            <p className="text-xs text-[#333333] dark:text-[#F5F5F5]/80">
              {marketVendors.length} verified stall{marketVendors.length === 1 ? '' : 's'} serving {city}
            </p>
          </div>
          <Button asChild size="sm" className="h-8 px-3 text-xs font-extrabold">
            <Link to={openStallUrl}>Add Price / Open Stall</Link>
          </Button>
        </div>

        {marketVendors.length === 0 ? (
          <Card className="p-6 text-center space-y-3 border border-[#F5F5F5] dark:border-[#333333]">
            <p className="text-sm font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
              Price Coming Soon - Be First Vendor to Add Price
            </p>
            <p className="text-xs text-[#333333] dark:text-[#F5F5F5]/80">
              Open your stall at {market.name} to reach customers looking for prices in {city}.
            </p>
            <Button asChild size="sm" className="font-extrabold">
              <Link to={openStallUrl}>Add Price / Open Stall</Link>
            </Button>
          </Card>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
            {marketVendors.map((stall) => {
              const items = stallItems.filter(
                (si) => si.stallId === stall.id && si.status === 'active' && !si.hiddenByAdmin
              );
              const priced = items.filter(
                (i) => i.inStock !== false && getEffectivePriceBounds(i).hasValidPrice
              );
              const lowest =
                priced.length > 0
                  ? Math.min(...priced.map((i) => getEffectivePriceBounds(i).minPrice))
                  : null;
              const resolvedCats = Array.from(
                new Set([
                  ...stall.categories.map((c) => resolveCategory(c) || c),
                  ...items.map((i) => resolveCategory(i.category) || i.category),
                ])
              );
              const firstPhoto = items.find((i) => isVendorUploadedPhoto(i.photo))?.photo;
              const safeCover = stall.pictureHidden
                ? ''
                : stall.image?.trim() || firstPhoto || getDefaultCategoryImage(resolvedCats[0]);

              return (
                <Card
                  key={stall.id}
                  className="overflow-hidden flex flex-col justify-between border-[#F5F5F5] dark:border-[#333333] hover:border-[#D4AF37]/70 transition-colors"
                >
                  <div className="relative h-28 w-full overflow-hidden bg-[#0A0A0A]">
                    <MarketImage
                      src={safeCover}
                      fallbackSrc={getDefaultCategoryImage(resolvedCats[0])}
                      alt={stall.stallName}
                      fallbackLabel="No Picture Yet"
                      className="w-full h-full"
                    />
                  </div>

                  <div className="p-3.5 space-y-2">
                    <div className="space-y-0.5">
                      <div className="flex items-center justify-between gap-1.5">
                        <h3 className="text-sm font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] line-clamp-1">
                          {stall.stallName}
                        </h3>
                        {stallOffersDelivery(stall) && (
                          <span className="inline-flex items-center gap-1 rounded bg-emerald-600 px-1.5 py-0.5 text-[9px] font-extrabold text-white shrink-0">
                            <Truck className="h-2.5 w-2.5" />
                            Delivers
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#333333] dark:text-[#F5F5F5]/80 truncate">
                        {stall.marketName} · {stall.lga}, {stall.state}
                      </p>
                    </div>

                    <div className="pt-2 border-t border-[#F5F5F5] dark:border-[#333333] flex items-center justify-between gap-2">
                      <span className="text-xs font-mono font-bold text-[#D4AF37]">
                        {lowest !== null ? `From ${formatNaira(lowest)}` : `${items.length} item${items.length === 1 ? '' : 's'}`}
                      </span>
                      <Button asChild size="sm" className="h-8 px-3 text-xs font-bold">
                        <Link to={`/stall/${stall.slug || stall.id}`}>Visit Stall</Link>
                      </Button>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      {/* Rule 1 & Rule 5: More Markets in [Town] - strictly ONLY markets where town = pageTown */}
      {sameTownMarkets.length > 0 && (
        <section className="space-y-3 pt-2 border-t border-[#F5F5F5] dark:border-[#333333]">
          <div className="flex items-center justify-between">
            <h2 className="text-base sm:text-lg font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
              More Markets in {pageTown}
            </h2>
            <span className="text-xs font-semibold text-[#8A6213] dark:text-[#D4AF37]">
              {sameTownMarkets.length} {sameTownMarkets.length === 1 ? 'market' : 'markets'} in {pageTown}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {sameTownMarkets.map((other) => {
              const otherTown = other.town || resolveMarketTown(other);
              const otherCount = stallItems.filter((si) => {
                if (si.marketId !== other.id || si.status !== 'active' || si.hiddenByAdmin) return false;
                return isStallPubliclyVisible(stalls.find((s) => s.id === si.stallId));
              }).length;
              const otherSched = getMarketScheduleSummary(other);
              return (
                <Link
                  key={other.id}
                  to={`/market/${other.id}`}
                  className="rounded-xl border border-[#F5F5F5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#0A0A0A] overflow-hidden hover:border-[#D4AF37] transition-colors flex flex-col justify-between"
                >
                  <div className="h-28 w-full overflow-hidden">
                    <MarketCoverVisual market={other} compact />
                  </div>
                  <div className="p-3.5 flex-1 flex flex-col justify-between gap-2">
                    <div>
                      <div className="flex items-center justify-between text-[10px]">
                        {otherSched.isDaily ? (
                          <span className="font-extrabold text-[#16A34A] dark:text-emerald-400">
                            EVERYDAY
                          </span>
                        ) : (
                          <span className="font-mono font-bold text-[#D4AF37]">
                            {otherSched.daysSummaryLabel.toUpperCase()} • NEXT: {otherSched.nextDateFormatted}
                          </span>
                        )}
                        <span className="font-semibold text-[#333333] dark:text-[#F5F5F5]/75">{otherTown}</span>
                      </div>
                      <p className="text-sm font-bold text-[#0A0A0A] dark:text-[#FFFFFF] mt-1">
                        {other.name}
                      </p>
                      <p className="text-[11px] text-[#333333] dark:text-[#F5F5F5]/75 truncate flex items-center gap-1 mt-0.5">
                        <MapPin className="h-3 w-3 inline text-[#D4AF37] shrink-0" />
                        <span>{otherTown}, {other.lga} · {other.state}</span>
                      </p>
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-bold pt-2 border-t border-[#F5F5F5] dark:border-[#333333]">
                      <span className="text-[#333333] dark:text-[#F5F5F5]/80">
                        {otherCount > 0 ? `${otherCount} live price${otherCount === 1 ? '' : 's'}` : 'Price Coming Soon'}
                      </span>
                      <span className="text-[#D4AF37] inline-flex items-center gap-0.5">
                        See Market <ArrowRight className="h-3 w-3" />
                      </span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* Rule 2: If a town has only 1-2 markets, show More Markets in [LGA] LGA */}
      {sameLgaMarkets.length > 0 && sameTownMarkets.length <= 2 && (
        <section className="space-y-3 pt-2 border-t border-[#F5F5F5] dark:border-[#333333]">
          <div className="flex items-center justify-between">
            <h2 className="text-base sm:text-lg font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
              More Markets in {pageLga} LGA
            </h2>
            <span className="text-xs text-[#666666] dark:text-neutral-400">
              Nearby {pageTown}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {sameLgaMarkets.map((other) => {
              const otherTown = other.town || resolveMarketTown(other);
              const otherCount = stallItems.filter((si) => {
                if (si.marketId !== other.id || si.status !== 'active' || si.hiddenByAdmin) return false;
                return isStallPubliclyVisible(stalls.find((s) => s.id === si.stallId));
              }).length;
              const otherSched = getMarketScheduleSummary(other);
              return (
                <Link
                  key={other.id}
                  to={`/market/${other.id}`}
                  className="rounded-xl border border-[#F5F5F5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#0A0A0A] overflow-hidden hover:border-[#D4AF37] transition-colors flex flex-col justify-between"
                >
                  <div className="h-28 w-full overflow-hidden">
                    <MarketCoverVisual market={other} compact />
                  </div>
                  <div className="p-3.5 flex-1 flex flex-col justify-between gap-2">
                    <div>
                      <div className="flex items-center justify-between text-[10px]">
                        {otherSched.isDaily ? (
                          <span className="font-extrabold text-[#16A34A] dark:text-emerald-400">
                            EVERYDAY
                          </span>
                        ) : (
                          <span className="font-mono font-bold text-[#D4AF37]">
                            {otherSched.daysSummaryLabel.toUpperCase()} • NEXT: {otherSched.nextDateFormatted}
                          </span>
                        )}
                        <span className="font-semibold text-[#333333] dark:text-[#F5F5F5]/75">{otherTown}</span>
                      </div>
                      <p className="text-sm font-bold text-[#0A0A0A] dark:text-[#FFFFFF] mt-1">
                        {other.name}
                      </p>
                      <p className="text-[11px] text-[#333333] dark:text-[#F5F5F5]/75 truncate flex items-center gap-1 mt-0.5">
                        <MapPin className="h-3 w-3 inline text-[#D4AF37] shrink-0" />
                        <span>{otherTown}, {other.lga} · {other.state}</span>
                      </p>
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-bold pt-2 border-t border-[#F5F5F5] dark:border-[#333333]">
                      <span className="text-[#333333] dark:text-[#F5F5F5]/80">
                        {otherCount > 0 ? `${otherCount} live price${otherCount === 1 ? '' : 's'}` : 'Price Coming Soon'}
                      </span>
                      <span className="text-[#D4AF37] inline-flex items-center gap-0.5">
                        See Market <ArrowRight className="h-3 w-3" />
                      </span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* Rule 2: If a town has only 1-2 markets and no same-LGA markets, show More Markets in [State] State */}
      {nearbyStateMarkets.length > 0 && sameTownMarkets.length <= 2 && sameLgaMarkets.length === 0 && (
        <section className="space-y-3 pt-2 border-t border-[#F5F5F5] dark:border-[#333333]">
          <div className="flex items-center justify-between">
            <h2 className="text-base sm:text-lg font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
              More Markets in {pageState} State
            </h2>
            <span className="text-xs text-[#666666] dark:text-neutral-400">
              Markets across {pageState}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {nearbyStateMarkets.map((other) => {
              const otherTown = other.town || resolveMarketTown(other);
              const otherCount = stallItems.filter((si) => {
                if (si.marketId !== other.id || si.status !== 'active' || si.hiddenByAdmin) return false;
                return isStallPubliclyVisible(stalls.find((s) => s.id === si.stallId));
              }).length;
              const otherSched = getMarketScheduleSummary(other);
              return (
                <Link
                  key={other.id}
                  to={`/market/${other.id}`}
                  className="rounded-xl border border-[#F5F5F5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#0A0A0A] overflow-hidden hover:border-[#D4AF37] transition-colors flex flex-col justify-between"
                >
                  <div className="h-28 w-full overflow-hidden">
                    <MarketCoverVisual market={other} compact />
                  </div>
                  <div className="p-3.5 flex-1 flex flex-col justify-between gap-2">
                    <div>
                      <div className="flex items-center justify-between text-[10px]">
                        {otherSched.isDaily ? (
                          <span className="font-extrabold text-[#16A34A] dark:text-emerald-400">
                            EVERYDAY
                          </span>
                        ) : (
                          <span className="font-mono font-bold text-[#D4AF37]">
                            {otherSched.daysSummaryLabel.toUpperCase()} • NEXT: {otherSched.nextDateFormatted}
                          </span>
                        )}
                        <span className="font-semibold text-[#333333] dark:text-[#F5F5F5]/75">{otherTown}</span>
                      </div>
                      <p className="text-sm font-bold text-[#0A0A0A] dark:text-[#FFFFFF] mt-1">
                        {other.name}
                      </p>
                      <p className="text-[11px] text-[#333333] dark:text-[#F5F5F5]/75 truncate flex items-center gap-1 mt-0.5">
                        <MapPin className="h-3 w-3 inline text-[#D4AF37] shrink-0" />
                        <span>{otherTown}, {other.lga} · {other.state}</span>
                      </p>
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-bold pt-2 border-t border-[#F5F5F5] dark:border-[#333333]">
                      <span className="text-[#333333] dark:text-[#F5F5F5]/80">
                        {otherCount > 0 ? `${otherCount} live price${otherCount === 1 ? '' : 's'}` : 'Price Coming Soon'}
                      </span>
                      <span className="text-[#D4AF37] inline-flex items-center gap-0.5">
                        See Market <ArrowRight className="h-3 w-3" />
                      </span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};
