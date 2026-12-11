import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bell,
  BellOff,
  Check,
  CheckCheck,
  Clock,
  ExternalLink,
  Heart,
  MapPin,
  MessageCircle,
  Settings,
  SlidersHorizontal,
  Store,
  Trash2,
} from 'lucide-react';
import { MarketImage, StallProfileAvatar } from '../components/MarketImage';
import { Button } from '../components/ui/button';
import { Card, CardContent } from '../components/ui/card';
import { useMarket } from '../context/MarketContext';
import {
  formatNairaSymbol,
  formatTimeAgo,
  getNotificationTypeLabel,
} from '../lib/notifications';
import {
  DEFAULT_MARKET_DAY_PICTURES,
  getDefaultCategoryImage,
  getPriceItemImage,
} from '../lib/trendingMedia';
import { formatWhatsAppUrl } from '../lib/utils';
import { AppNotification } from '../types/market';

type FilterTab = 'all' | 'unread' | 'prices' | 'new_items' | 'stock_location' | 'reminders';

export const NotificationsPage: React.FC = () => {
  const {
    visibleNotifications,
    unreadNotificationCount,
    userNotificationPrefs,
    getNotificationPhotos,
    markNotificationRead,
    markAllNotificationsRead,
    clearAllNotifications,
    toggleFollowVendor,
    setAlertsDrawerOpen,
    marketDayPictures,
  } = useMarket();

  const [filterTab, setFilterTab] = useState<FilterTab>('all');
  const [expandedWaId, setExpandedWaId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const readSet = useMemo(
    () => new Set(userNotificationPrefs.readNotificationIds),
    [userNotificationPrefs.readNotificationIds]
  );

  const filtered = useMemo(() => {
    return visibleNotifications.filter((n) => {
      if (filterTab === 'unread') return !readSet.has(n.id);
      if (filterTab === 'prices') return n.type === 'price_drop' || n.type === 'price_change';
      if (filterTab === 'new_items') return n.type === 'new_item';
      if (filterTab === 'stock_location') {
        return (
          n.type === 'out_of_stock' ||
          n.type === 'back_in_stock' ||
          n.type === 'location_change' ||
          n.type === 'market_day_change'
        );
      }
      if (filterTab === 'reminders') {
        return n.type === 'market_reminder' || n.type === 'admin_broadcast';
      }
      return true;
    });
  }, [visibleNotifications, filterTab, readSet]);

  const handleMarkAll = async () => {
    await markAllNotificationsRead();
    setFeedback('All notifications marked as read.');
    window.setTimeout(() => setFeedback(null), 2500);
  };

  const handleClearAll = async () => {
    await clearAllNotifications();
    setFeedback('Notification feed cleared.');
    window.setTimeout(() => setFeedback(null), 2500);
  };

  const resolveThumb = (notif: AppNotification) => {
    const photos = getNotificationPhotos(notif);
    if (notif.type === 'market_reminder' && notif.marketDay !== 'All') {
      const custom = marketDayPictures[notif.marketDay];
      const fallback = DEFAULT_MARKET_DAY_PICTURES[notif.marketDay]?.src || '';
      return {
        vendorPhoto: custom || fallback,
        productPhoto: custom || fallback,
      };
    }
    const resolvedProduct = getPriceItemImage(
      notif.productName || notif.vendorName,
      '',
      photos.productPhoto
    );
    return {
      vendorPhoto: photos.vendorPhoto,
      productPhoto: resolvedProduct,
    };
  };

  const filterOptions: Array<{ id: FilterTab; label: string }> = [
    { id: 'all', label: `All (${visibleNotifications.length})` },
    { id: 'unread', label: `Unread (${unreadNotificationCount})` },
    { id: 'prices', label: 'Price Drops' },
    { id: 'new_items', label: 'New Items' },
    { id: 'stock_location', label: 'Stock & Location' },
    { id: 'reminders', label: '6AM Reminders' },
  ];

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 py-8 space-y-6">
      {/* Header */}
      <div className="rounded-2xl border-2 border-[#0A0A0A] dark:border-[#333333] bg-[#0A0A0A] text-[#FFFFFF] p-5 sm:p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2.5">
              <div className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-[#D4AF37] text-[#0A0A0A]">
                <Bell className="h-5 w-5" />
                {unreadNotificationCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 h-5 min-w-[20px] px-1 rounded-full bg-[#DC2626] text-[#FFFFFF] text-[11px] font-mono font-bold flex items-center justify-center">
                    {unreadNotificationCount}
                  </span>
                )}
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#FFFFFF]">
                Notification Center
              </h1>
            </div>
            <p className="text-sm text-[#F5F5F5]">
              Live price drops, new items, stock updates, stall location changes & 6:00 AM market reminders.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/profile"
              className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-xl bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 text-xs sm:text-sm font-extrabold transition-colors"
            >
              <Settings className="h-4 w-4" />
              <span>Notification Settings</span>
            </Link>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setAlertsDrawerOpen(true)}
              className="h-10 border-[#333333] bg-[#171717] text-[#FFFFFF] hover:bg-[#262626]"
            >
              <SlidersHorizontal className="h-4 w-4 text-[#D4AF37]" />
              <span>Price Rules</span>
            </Button>
          </div>
        </div>

        {/* WhatsApp Opt-In Callout if not enabled yet */}
        {!userNotificationPrefs.whatsappOptIn && (
          <div className="mt-4 rounded-xl border border-[#25D366]/40 bg-[#25D366]/10 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start sm:items-center gap-2.5 text-xs sm:text-sm text-[#FFFFFF]">
              <MessageCircle className="h-5 w-5 text-[#25D366] shrink-0 mt-0.5 sm:mt-0" />
              <span>
                Turn on <strong>WhatsApp Price Updates</strong> to get instant market alerts even when you are not inside the app.
              </span>
            </div>
            <Link
              to="/profile"
              className="inline-flex items-center justify-center gap-1.5 h-9 px-4 rounded-lg bg-[#25D366] text-[#FFFFFF] hover:bg-[#25D366]/90 text-xs font-extrabold shrink-0"
            >
              Enable WhatsApp Alerts
            </Link>
          </div>
        )}
      </div>

      {/* Controls & Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {filterOptions.map((tab) => {
            const active = filterTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterTab(tab.id)}
                className={`h-9 px-3.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#D4AF37] text-[#0A0A0A]'
                    : 'border border-[#E5E5E5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#111111] text-[#333333] dark:text-[#F5F5F5] hover:border-[#D4AF37]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={unreadNotificationCount === 0}
            onClick={handleMarkAll}
            className="h-9 text-xs font-bold"
          >
            <CheckCheck className="h-4 w-4 text-[#25D366]" />
            <span>Mark All Read</span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={visibleNotifications.length === 0}
            onClick={handleClearAll}
            className="h-9 text-xs font-bold text-[#DC2626] hover:text-[#DC2626]"
          >
            <Trash2 className="h-4 w-4" />
            <span>Clear All</span>
          </Button>
        </div>
      </div>

      {feedback && (
        <div className="rounded-xl border border-[#25D366] bg-[#25D366]/10 px-4 py-2.5 text-sm font-bold text-[#14532D] dark:text-[#25D366]">
          {feedback}
        </div>
      )}

      {/* Notification Feed */}
      {filtered.length === 0 ? (
        <Card className="border-2 border-[#E5E5E5] dark:border-[#333333]">
          <CardContent className="p-10 text-center space-y-4">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#F5F5F5] dark:bg-[#1F1F1F] text-[#D4AF37]">
              <BellOff className="h-7 w-7" />
            </div>
            <div className="space-y-1">
              <h2 className="text-lg font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                No notifications here right now
              </h2>
              <p className="text-sm text-[#555555] dark:text-[#CCCCCC] max-w-md mx-auto">
                Follow stalls or tap Notify Me on markets and prices so you get automatic updates whenever prices drop or new foodstuff arrives.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <Link
                to="/prices"
                className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl bg-[#D4AF37] text-[#0A0A0A] font-extrabold text-sm"
              >
                Browse Live Prices
              </Link>
              <Link
                to="/stalls"
                className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl border-2 border-[#0A0A0A] dark:border-[#D4AF37] text-[#0A0A0A] dark:text-[#D4AF37] font-extrabold text-sm"
              >
                Explore Stalls
              </Link>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {filtered.map((notif) => {
            const isUnread = !readSet.has(notif.id);
            const thumbs = resolveThumb(notif);
            const vendorKey = notif.vendorId || notif.stallId;
            const isFollowing = Boolean(
              vendorKey &&
                (userNotificationPrefs.followedVendorIds.includes(vendorKey) ||
                  (notif.stallId && userNotificationPrefs.followedVendorIds.includes(notif.stallId)))
            );
            const storePath = notif.stallSlug || notif.stallId
              ? `/stall/${notif.stallSlug || notif.stallId}`
              : '/prices';
            const showPriceDelta = notif.oldPrice > 0 && notif.newPrice > 0 && notif.oldPrice !== notif.newPrice;
            const isPriceDrop = showPriceDelta && notif.newPrice < notif.oldPrice;
            const typeBadgeClass =
              notif.type === 'price_drop' || notif.type === 'back_in_stock'
                ? 'bg-[#25D366]/15 text-[#14532D] dark:text-[#25D366] border-[#25D366]/40'
                : notif.type === 'out_of_stock'
                  ? 'bg-[#DC2626]/10 text-[#DC2626] border-[#DC2626]/30'
                  : 'bg-[#D4AF37]/15 text-[#8A6213] dark:text-[#D4AF37] border-[#D4AF37]/40';

            const waVendorUrl = notif.vendorPhone
              ? formatWhatsAppUrl(
                  notif.vendorPhone,
                  `Hello ${notif.vendorName}, I saw your EGO OLE update: ${notif.message}`
                )
              : null;

            const waSelfUrl =
              userNotificationPrefs.whatsappOptIn && userNotificationPrefs.whatsappNumber
                ? formatWhatsAppUrl(userNotificationPrefs.whatsappNumber, notif.whatsappMessage)
                : null;

            return (
              <Card
                key={notif.id}
                className={`overflow-hidden transition-colors border-2 ${
                  isUnread
                    ? 'border-[#D4AF37] bg-[#FFFDF7] dark:bg-[#14120C]'
                    : 'border-[#E5E5E5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#0A0A0A]'
                }`}
              >
                <CardContent className="p-4 sm:p-5">
                  <div className="flex flex-col sm:flex-row gap-4">
                    {/* Product Picture */}
                    <Link
                      to={storePath}
                      onClick={() => void markNotificationRead(notif.id)}
                      className="w-full sm:w-28 h-40 sm:h-28 rounded-xl overflow-hidden border border-[#E5E5E5] dark:border-[#333333] shrink-0 bg-[#111111]"
                    >
                      <MarketImage
                        src={thumbs.productPhoto}
                        fallbackSrc={getDefaultCategoryImage()}
                        alt={notif.productName || notif.vendorName}
                        className="w-full h-full object-cover"
                        fallbackLabel={notif.productName || 'EGO OLE?'}
                      />
                    </Link>

                    {/* Content */}
                    <div className="flex-1 min-w-0 space-y-2.5">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <StallProfileAvatar
                            src={thumbs.vendorPhoto}
                            alt={notif.vendorName}
                            sizeClass="h-9 w-9"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-extrabold text-sm text-[#0A0A0A] dark:text-[#FFFFFF] truncate">
                                {notif.vendorName}
                              </span>
                              {isUnread && (
                                <span
                                  className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-extrabold bg-[#DC2626] text-[#FFFFFF]"
                                >
                                  NEW
                                </span>
                              )}
                              <span
                                className={`inline-flex items-center rounded border px-2 py-0.5 text-[10px] font-bold ${typeBadgeClass}`}
                              >
                                {getNotificationTypeLabel(notif.type)}
                              </span>
                              {notif.groupedUpdateCount > 1 && (
                                <span className="inline-flex items-center rounded border border-[#D4AF37]/50 bg-[#D4AF37]/10 px-2 py-0.5 text-[10px] font-bold text-[#8A6213] dark:text-[#D4AF37]">
                                  {notif.groupedUpdateCount} updates combined (1hr anti-spam)
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-[#555555] dark:text-[#CCCCCC] mt-0.5">
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="h-3 w-3 text-[#D4AF37]" />
                                {notif.marketName}
                                {notif.stallLocation && notif.stallLocation !== notif.marketName
                                  ? ` • ${notif.stallLocation}`
                                  : ''}
                              </span>
                              <span className="inline-flex items-center gap-1 font-mono">
                                <Clock className="h-3 w-3 text-[#D4AF37]" />
                                {formatTimeAgo(notif.createdAtMs)}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Friendly Nigerian English Message */}
                      <p className="text-sm font-semibold text-[#0A0A0A] dark:text-[#FFFFFF] leading-snug">
                        {notif.message}
                      </p>

                      {/* Price Comparison Bar */}
                      {(showPriceDelta || notif.newPrice > 0) && (
                        <div className="inline-flex flex-wrap items-center gap-2.5 rounded-lg border border-[#E5E5E5] dark:border-[#333333] bg-[#F5F5F5] dark:bg-[#171717] px-3 py-1.5 tabular-nums">
                          {showPriceDelta && (
                            <span className="text-xs line-through text-[#666666] dark:text-[#999999] font-mono">
                              {formatNairaSymbol(notif.oldPrice)}
                            </span>
                          )}
                          {showPriceDelta && (
                            <span className="text-xs font-bold text-[#666666] dark:text-[#CCCCCC]">
                              →
                            </span>
                          )}
                          {notif.newPrice > 0 && (
                            <span
                              className={`text-sm font-extrabold font-mono ${
                                isPriceDrop
                                  ? 'text-[#15803D] dark:text-[#25D366]'
                                  : 'text-[#8A6213] dark:text-[#D4AF37]'
                              }`}
                            >
                              {formatNairaSymbol(notif.newPrice)}
                            </span>
                          )}
                          {isPriceDrop && (
                            <span className="text-[11px] font-bold text-[#15803D] dark:text-[#25D366]">
                              Save {formatNairaSymbol(notif.oldPrice - notif.newPrice)}!
                            </span>
                          )}
                        </div>
                      )}

                      {/* Action Buttons Row */}
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <Link
                          to={storePath}
                          onClick={() => void markNotificationRead(notif.id)}
                          className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 text-xs font-extrabold transition-colors"
                        >
                          <Store className="h-3.5 w-3.5" />
                          <span>{notif.stallId ? 'View Store' : 'Open in App'}</span>
                        </Link>

                        {vendorKey && (
                          <button
                            type="button"
                            onClick={() => void toggleFollowVendor(vendorKey)}
                            className={`inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                              isFollowing
                                ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#8A6213] dark:text-[#D4AF37]'
                                : 'border-[#E5E5E5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] text-[#0A0A0A] dark:text-[#FFFFFF] hover:border-[#D4AF37]'
                            }`}
                          >
                            <Heart
                              className={`h-3.5 w-3.5 ${isFollowing ? 'fill-current' : ''}`}
                            />
                            <span>{isFollowing ? 'Following Vendor' : 'Follow Vendor'}</span>
                          </button>
                        )}

                        {waVendorUrl && (
                          <a
                            href={waVendorUrl}
                            target="_blank"
                            rel="noreferrer"
                            onClick={() => void markNotificationRead(notif.id)}
                            className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#25D366] text-[#FFFFFF] hover:bg-[#25D366]/90 text-xs font-extrabold transition-colors"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                            <span>Chat Vendor on WhatsApp</span>
                          </a>
                        )}

                        {isUnread && (
                          <button
                            type="button"
                            onClick={() => void markNotificationRead(notif.id)}
                            className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg border border-[#E5E5E5] dark:border-[#333333] text-xs font-bold text-[#333333] dark:text-[#F5F5F5] hover:border-[#D4AF37] cursor-pointer"
                          >
                            <Check className="h-3.5 w-3.5 text-[#25D366]" />
                            <span>Mark as Read</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() =>
                            setExpandedWaId((prev) => (prev === notif.id ? null : notif.id))
                          }
                          className="inline-flex items-center justify-center gap-1 h-9 px-3 rounded-lg text-xs font-semibold text-[#555555] dark:text-[#CCCCCC] hover:text-[#D4AF37] cursor-pointer"
                        >
                          <span>{expandedWaId === notif.id ? 'Hide WhatsApp Card' : 'WhatsApp Copy'}</span>
                        </button>
                      </div>

                      {expandedWaId === notif.id && (
                        <div className="mt-2 rounded-xl border border-[#25D366]/40 bg-[#0A0A0A] text-[#FFFFFF] p-3.5 space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-extrabold uppercase tracking-wide text-[#25D366]">
                              WhatsApp Notification Message
                            </span>
                            {waSelfUrl && (
                              <a
                                href={waSelfUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-[11px] font-bold text-[#D4AF37] hover:underline"
                              >
                                <span>Send to My WhatsApp</span>
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            )}
                          </div>
                          <pre className="whitespace-pre-wrap font-sans text-xs text-[#F5F5F5] leading-relaxed">
                            {notif.whatsappMessage}
                          </pre>
                        </div>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
};
