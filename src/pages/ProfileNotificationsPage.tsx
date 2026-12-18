import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  BellRing,
  Check,
  Clock,
  ExternalLink,
  Heart,
  MapPin,
  MessageCircle,
  Save,
  Send,
  ShieldCheck,
  Store,
  User,
} from 'lucide-react';
import { BuyerSafePayOrdersSection } from '../components/BuyerSafePayOrdersSection';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Input } from '../components/ui/input';
import { useMarket } from '../context/MarketContext';
import { MARKET_DAYS } from '../lib/igboCalendar';
import { SMART_WA_DAILY_LIMIT, getTodayIsoDate } from '../lib/notifications';
import { getOneSignalInitState } from '../lib/pushNotifications';
import { NotificationChannelPrefs, VENDOR_WHATSAPP_ONBOARDING_URL } from '../types/market';

const CHANNEL_ROWS: Array<{
  key: keyof NotificationChannelPrefs;
  label: string;
  desc: string;
}> = [
  {
    key: 'priceDrops',
    label: 'Price Drops & Price Updates',
    desc: 'Instant alert when a vendor lowers or updates product prices.',
  },
  {
    key: 'newItems',
    label: 'New Items Added',
    desc: 'When your followed vendors or local markets add fresh stock.',
  },
  {
    key: 'stockUpdates',
    label: 'Stock Updates',
    desc: 'Know immediately when an item goes out of stock or returns.',
  },
  {
    key: 'locationChanges',
    label: 'Vendor Location & Phone Updates',
    desc: 'Alert when a stall changes market, line number, or contact phone.',
  },
  {
    key: 'marketDayReminders',
    label: '6:00 AM Market Day Reminders',
    desc: 'Morning alert on Eke, Orie, Afor, and Nkwo days with active vendor deals.',
  },
];

export const ProfileNotificationsPage: React.FC = () => {
  const {
    activeActorId,
    currentVendor,
    userNotificationPrefs,
    updateUserNotificationPrefs,
    markets,
    stalls,
    stallItems,
    vendorRequests,
    subscribedMarketDays,
    toggleMarketDaySubscription,
    toggleMarketReminder,
    toggleFollowVendor,
    notificationPermission,
    enablePushNotifications,
    disablePushNotifications,
    sendTestPushNotification,
    isPushEnabledForUser,
  } = useMarket();

  const myStall = activeActorId
    ? stalls.find((s) => s.ownerId === activeActorId || s.vendorId === activeActorId)
    : undefined;
  const myRequest = activeActorId
    ? vendorRequests.find((vr) => vr.vendorId === activeActorId || vr.ownerId === activeActorId)
    : undefined;
  const myStallProductCount = myStall
    ? stallItems.filter((si) => si.stallId === myStall.id && si.status === 'active').length
    : 0;

  const [displayName, setDisplayName] = useState(
    userNotificationPrefs.displayName || currentVendor?.brandName || 'Market Shopper'
  );
  const [whatsappNumber, setWhatsappNumber] = useState(
    userNotificationPrefs.whatsappNumber || currentVendor?.phone || ''
  );
  const [whatsappOptIn, setWhatsappOptIn] = useState(userNotificationPrefs.whatsappOptIn);
  const [whatsappFrequency, setWhatsappFrequency] = useState<'smart_limit' | 'all'>(
    userNotificationPrefs.whatsappFrequency
  );
  const [scope, setScope] = useState<'followed_only' | 'all_markets'>(userNotificationPrefs.scope);
  const [marketSearch, setMarketSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [pushToggleBusy, setPushToggleBusy] = useState(false);
  const [pushFeedback, setPushFeedback] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleTogglePushSwitch = async () => {
    setPushToggleBusy(true);
    setPushFeedback(null);
    try {
      if (isPushEnabledForUser) {
        await disablePushNotifications();
        setPushFeedback('Outside-app Push Notifications turned OFF.');
      } else {
        const granted = await enablePushNotifications();
        if (granted) {
          setPushFeedback(
            'Push Notifications turned ON! Alerts will now arrive in your phone notification bar.'
          );
        } else {
          const initState = getOneSignalInitState();
          setPushFeedback(
            initState.initialized
              ? 'Please tap Allow on your browser prompt to turn ON phone notifications.'
              : 'Push not ready, check network'
          );
        }
      }
    } catch (err) {
      console.error('[Profile Push Toggle Error]', err);
      setPushFeedback(err instanceof Error ? err.message : 'Push not ready, check network');
    } finally {
      setPushToggleBusy(false);
    }
  };

  useEffect(() => {
    setDisplayName(userNotificationPrefs.displayName || currentVendor?.brandName || 'Market Shopper');
    setWhatsappNumber(userNotificationPrefs.whatsappNumber || currentVendor?.phone || '');
    setWhatsappOptIn(userNotificationPrefs.whatsappOptIn);
    setWhatsappFrequency(userNotificationPrefs.whatsappFrequency);
    setScope(userNotificationPrefs.scope);
  }, [userNotificationPrefs, currentVendor]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const cleanPhone = whatsappNumber.replace(/[^\d+]/g, '').trim();
    if (whatsappOptIn && cleanPhone.replace(/\D/g, '').length < 10) {
      setErrorMsg('Please enter a valid 10+ digit WhatsApp number to receive WhatsApp alerts.');
      return;
    }

    setSaving(true);
    try {
      await updateUserNotificationPrefs({
        displayName: displayName.trim() || 'Market Shopper',
        whatsappNumber: cleanPhone,
        whatsappOptIn,
        whatsappFrequency,
        scope,
      });
      setSavedNotice('Notification preferences saved across your profile.');
      window.setTimeout(() => setSavedNotice(null), 3000);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleChannelToggle = async (
    channel: 'app' | 'whatsapp',
    key: keyof NotificationChannelPrefs
  ) => {
    const current = userNotificationPrefs[channel][key];
    await updateUserNotificationPrefs({
      [channel]: {
        ...userNotificationPrefs[channel],
        [key]: !current,
      },
    });
  };

  const todayYmd = getTodayIsoDate();
  const waSentToday =
    userNotificationPrefs.waDailyDate === todayYmd ? userNotificationPrefs.waDailyCount : 0;

  const filteredMarkets = markets.filter((m) => {
    const q = marketSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      m.name.toLowerCase().includes(q) ||
      m.state.toLowerCase().includes(q) ||
      m.marketDay.toLowerCase().includes(q)
    );
  });

  const followedStalls = stalls.filter(
    (s) =>
      userNotificationPrefs.followedVendorIds.includes(s.id) ||
      userNotificationPrefs.followedVendorIds.includes(s.ownerId)
  );

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 py-5 sm:py-8 space-y-5">
      {/* Quick Profile / My Stall Switcher */}
      <div className="flex items-center gap-2 rounded-xl border border-[#E5E5E5] dark:border-[#333333] bg-[#F5F5F5] dark:bg-[#141414] p-1">
        <span className="flex-1 text-center rounded-lg bg-[#0A0A0A] text-[#D4AF37] py-2 px-3 text-xs font-extrabold">
          My Profile &amp; Alerts
        </span>
        <Link
          to="/vendor/dashboard"
          className="flex-1 text-center rounded-lg py-2 px-3 text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] hover:bg-[#D4AF37]/15 transition-colors"
        >
          {currentVendor ? 'My Stall Dashboard →' : 'My Stall / Vendor Login - For Sellers →'}
        </Link>
      </div>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <Link
            to="/notifications"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#8A6213] dark:text-[#D4AF37] hover:underline mb-2"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Notification Center</span>
          </Link>
          <h1 className="text-xl sm:text-3xl font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
            Profile &gt; Notifications
          </h1>
          <p className="text-xs sm:text-sm text-[#555555] dark:text-[#CCCCCC]">
            Control how EGO OLE? sends price drops, new items, and 6:00 AM market day reminders on App &amp; WhatsApp.
          </p>
        </div>
        {notificationPermission !== 'granted' && notificationPermission !== 'unsupported' && (
          <Button
            type="button"
            disabled={pushToggleBusy}
            onClick={() => void handleTogglePushSwitch()}
            className="shrink-0"
          >
            <Bell className="h-4 w-4" />
            <span>Allow Browser Alerts</span>
          </Button>
        )}
      </div>

      {/* Outside-App Push Notifications (Settings > Notifications ON/OFF Toggle) */}
      <Card
        data-testid="profile-push-notifications-card"
        className="border-2 border-[#D4AF37] bg-[#FFFFFF] dark:bg-[#111111]"
      >
        <CardContent className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2">
              <BellRing className="h-5 w-5 text-[#D4AF37] shrink-0" />
              <h2 className="text-base font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                Settings &gt; Notifications (Phone Notification Bar)
              </h2>
              <span
                className={`rounded-md px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                  isPushEnabledForUser
                    ? 'bg-[#25D366] text-[#FFFFFF]'
                    : 'bg-[#E5E5E5] dark:bg-[#262626] text-[#555555] dark:text-[#CCCCCC]'
                }`}
              >
                {isPushEnabledForUser ? 'ON' : 'OFF'}
              </span>
            </div>
            <p className="text-xs text-[#555555] dark:text-[#CCCCCC]">
              {isPushEnabledForUser
                ? 'Active — Price drops, Market Day reminders, New Vendors, and Order updates appear in your phone notification bar even when app is closed.'
                : notificationPermission === 'denied'
                  ? 'Blocked by your browser settings. Allow notifications in browser site settings to turn ON phone alerts.'
                  : 'Turn ON to get live price drop alerts and market reminders on your phone when the app is closed.'}
            </p>
            {pushFeedback && (
              <p className="text-xs font-bold text-[#8A6213] dark:text-[#D4AF37] pt-0.5">
                {pushFeedback}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              role="switch"
              aria-checked={isPushEnabledForUser}
              aria-label="Toggle Outside-App Push Notifications"
              disabled={pushToggleBusy || notificationPermission === 'unsupported'}
              onClick={() => void handleTogglePushSwitch()}
              className={`min-h-[42px] px-4 rounded-xl text-xs font-extrabold cursor-pointer transition-colors ${
                isPushEnabledForUser
                  ? 'bg-[#25D366] text-[#FFFFFF] hover:bg-[#25D366]/90'
                  : 'bg-[#0A0A0A] text-[#D4AF37] border border-[#D4AF37] hover:bg-[#1A1A1A]'
              }`}
            >
              {pushToggleBusy
                ? 'Updating...'
                : isPushEnabledForUser
                  ? 'Push ON (Turn OFF)'
                  : 'Push OFF (Turn ON)'}
            </button>
            {isPushEnabledForUser && (
              <Button
                type="button"
                variant="outline"
                onClick={() => void sendTestPushNotification()}
                className="min-h-[42px] text-xs font-bold"
              >
                <Send className="h-3.5 w-3.5" />
                <span>Test Push</span>
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* My Stall Section in Profile */}
      <Card
        data-testid="profile-my-stall-card"
        className="border-2 border-[#D4AF37] bg-[#FFFFFF] dark:bg-[#111111] overflow-hidden"
      >
        <CardHeader className="bg-[#0A0A0A] text-[#FFFFFF] py-4 px-5 flex flex-row items-center justify-between gap-3">
          <CardTitle className="flex items-center gap-2 text-base sm:text-lg font-extrabold">
            <Store className="h-5 w-5 text-[#D4AF37]" />
            <span>My Stall</span>
          </CardTitle>
          {myStall && (
            <span
              className={`rounded-md px-2.5 py-0.5 text-[11px] font-extrabold uppercase ${
                myStall.approvalStatus === 'pending' || myRequest?.status === 'pending'
                  ? 'bg-[#D4AF37] text-[#0A0A0A]'
                  : myStall.approvalStatus === 'rejected' || myRequest?.status === 'rejected'
                    ? 'bg-[#DC2626] text-[#FFFFFF]'
                    : 'bg-[#16A34A] text-[#FFFFFF]'
              }`}
            >
              {myStall.approvalStatus === 'pending' || myRequest?.status === 'pending'
                ? 'Review in 24hrs'
                : myStall.approvalStatus === 'rejected' || myRequest?.status === 'rejected'
                  ? 'Needs Attention'
                  : 'Live'}
            </span>
          )}
        </CardHeader>
        <CardContent className="p-4 sm:p-5">
          {myStall || currentVendor ? (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="h-16 w-20 rounded-xl border border-[#D4AF37]/50 bg-[#0A0A0A] overflow-hidden flex items-center justify-center shrink-0">
                  {myStall?.image ? (
                    <img
                      src={myStall.image}
                      alt={myStall.stallName}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <Store className="h-7 w-7 text-[#D4AF37]" />
                  )}
                </div>
                <div className="min-w-0 space-y-1">
                  <p className="text-base font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] truncate">
                    {myStall?.stallName || currentVendor?.brandName || 'My Stall'}
                  </p>
                  <p className="text-xs text-[#555555] dark:text-[#CCCCCC] truncate">
                    {myStall
                      ? `${myStall.marketName} (${myStall.state}) · ${myStallProductCount} product${
                          myStallProductCount === 1 ? '' : 's'
                        }`
                      : `Vendor Account: ${currentVendor?.phone || ''}`}
                  </p>
                  {(myStall?.approvalStatus === 'pending' || myRequest?.status === 'pending') && (
                    <p className="text-xs font-bold text-[#B45309] dark:text-[#D4AF37] flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 shrink-0" />
                      <span>Application Sent ✅ We go review in 24hrs</span>
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Button
                  asChild
                  className="min-h-[42px] bg-gradient-to-r from-[#C9A227] to-[#16A34A] hover:brightness-110 text-[#FFFFFF] font-extrabold px-5"
                >
                  <Link to="/vendor/dashboard">
                    <span>Open My Stall</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
                {myStall && myStall.approvalStatus !== 'rejected' && (
                  <Button asChild variant="outline" className="min-h-[42px] font-bold px-3.5">
                    <Link to={`/stall/${myStall.slug || myStall.id}`}>
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>Public View</span>
                    </Link>
                  </Button>
                )}
              </div>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="text-sm font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                  Sell on EGO OLE? Open your stall in 2 minutes
                </p>
                <p className="text-xs text-[#555555] dark:text-[#CCCCCC]">
                  Apply directly inside the app — your Vendor Account and My Stall page are created automatically.
                </p>
                <p className="text-xs text-[#777777] dark:text-[#9CA3AF] pt-0.5">
                  Need help to apply?{' '}
                  <a
                    href={VENDOR_WHATSAPP_ONBOARDING_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 underline underline-offset-2 hover:text-[#25D366]"
                  >
                    <MessageCircle className="h-3.5 w-3.5 text-[#25D366] shrink-0" />
                    <span>Chat with us on WhatsApp</span>
                  </a>
                </p>
              </div>
              <Button
                asChild
                className="min-h-[44px] bg-gradient-to-r from-[#C9A227] to-[#16A34A] hover:brightness-110 text-[#FFFFFF] font-extrabold px-5 shrink-0"
              >
                <Link to="/#become-a-vendor">
                  <span>APPLY NOW - Open My Stall →</span>
                </Link>
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Buyer Safe Pay Orders & Delivery Confirmation */}
      <BuyerSafePayOrdersSection />

      {/* WhatsApp & Profile Card */}
      <Card className="border-2 border-[#0A0A0A] dark:border-[#333333]">
        <CardHeader className="bg-[#0A0A0A] text-[#FFFFFF] rounded-t-xl">
          <CardTitle className="flex items-center gap-2 text-lg">
            <User className="h-5 w-5 text-[#D4AF37]" />
            <span>Shopper Profile & WhatsApp Updates</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-5 sm:p-6">
          <form onSubmit={handleSaveProfile} className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-extrabold uppercase tracking-wide text-[#333333] dark:text-[#F5F5F5]">
                  Your Name
                </label>
                <Input
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="e.g. Chinedu Okafor"
                  className="h-11"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-extrabold uppercase tracking-wide text-[#333333] dark:text-[#F5F5F5] flex items-center gap-1.5">
                  <MessageCircle className="h-3.5 w-3.5 text-[#25D366]" />
                  <span>WhatsApp Number</span>
                </label>
                <Input
                  type="tel"
                  inputMode="tel"
                  value={whatsappNumber}
                  onChange={(e) => setWhatsappNumber(e.target.value)}
                  placeholder="e.g. 0803 123 4567"
                  className="h-11 font-mono"
                />
              </div>
            </div>

            <label className="flex items-start gap-3 rounded-xl border-2 border-[#25D366]/40 bg-[#25D366]/10 p-3.5 cursor-pointer">
              <input
                type="checkbox"
                checked={whatsappOptIn}
                onChange={(e) => setWhatsappOptIn(e.target.checked)}
                className="mt-0.5 h-5 w-5 accent-[#25D366] rounded cursor-pointer"
              />
              <div>
                <p className="text-sm font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                  Send me price updates on WhatsApp
                </p>
                <p className="text-xs text-[#333333] dark:text-[#CCCCCC]">
                  Receive instant price drops, restocks, and 6:00 AM market reminders on your WhatsApp number.
                </p>
              </div>
            </label>

            {/* Anti-Spam & Scope Controls */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-xl border border-[#E5E5E5] dark:border-[#333333] p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold uppercase tracking-wide text-[#8A6213] dark:text-[#D4AF37] flex items-center gap-1.5">
                    <ShieldCheck className="h-4 w-4" />
                    Anti-Spam WhatsApp Limit
                  </span>
                  <span className="text-[11px] font-mono text-[#555555] dark:text-[#CCCCCC]">
                    Today: {waSentToday}/{whatsappFrequency === 'smart_limit' ? SMART_WA_DAILY_LIMIT : '∞'}
                  </span>
                </div>
                <label className="flex items-start gap-2.5 text-xs cursor-pointer">
                  <input
                    type="radio"
                    name="waFreq"
                    checked={whatsappFrequency === 'smart_limit'}
                    onChange={() => setWhatsappFrequency('smart_limit')}
                    className="mt-0.5 accent-[#D4AF37]"
                  />
                  <span>
                    <strong>Smart Limit (Max 3/day)</strong> — groups multiple updates from the same vendor within 1 hour into 1 clean message.
                  </span>
                </label>
                <label className="flex items-start gap-2.5 text-xs cursor-pointer">
                  <input
                    type="radio"
                    name="waFreq"
                    checked={whatsappFrequency === 'all'}
                    onChange={() => setWhatsappFrequency('all')}
                    className="mt-0.5 accent-[#D4AF37]"
                  />
                  <span>
                    <strong>All updates</strong> — receive every eligible price and stock alert without daily cap.
                  </span>
                </label>
              </div>

              <div className="rounded-xl border border-[#E5E5E5] dark:border-[#333333] p-4 space-y-2.5">
                <span className="text-xs font-extrabold uppercase tracking-wide text-[#8A6213] dark:text-[#D4AF37] block">
                  Who Can Notify You
                </span>
                <label className="flex items-start gap-2.5 text-xs cursor-pointer">
                  <input
                    type="radio"
                    name="notifScope"
                    checked={scope === 'all_markets'}
                    onChange={() => setScope('all_markets')}
                    className="mt-0.5 accent-[#D4AF37]"
                  />
                  <span>
                    <strong>All Markets & Vendors</strong> — get Southeast market price drops plus followed vendors.
                  </span>
                </label>
                <label className="flex items-start gap-2.5 text-xs cursor-pointer">
                  <input
                    type="radio"
                    name="notifScope"
                    checked={scope === 'followed_only'}
                    onChange={() => setScope('followed_only')}
                    className="mt-0.5 accent-[#D4AF37]"
                  />
                  <span>
                    <strong>Followed Vendors & Saved Items Only</strong> — strict alerts only from vendors, products, or markets you follow.
                  </span>
                </label>
              </div>
            </div>

            {errorMsg && (
              <div className="rounded-xl border border-[#DC2626] bg-[#DC2626]/10 px-4 py-2.5 text-xs font-bold text-[#DC2626]">
                {errorMsg}
              </div>
            )}

            {savedNotice && (
              <div className="rounded-xl border border-[#25D366] bg-[#25D366]/10 px-4 py-2.5 text-xs font-bold text-[#14532D] dark:text-[#25D366] flex items-center gap-2">
                <Check className="h-4 w-4" />
                <span>{savedNotice}</span>
              </div>
            )}

            <Button type="submit" disabled={saving} className="h-11 px-6 font-extrabold">
              <Save className="h-4 w-4" />
              <span>{saving ? 'Saving Preferences...' : 'Save Notification Settings'}</span>
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* App vs WhatsApp Separate Channel Toggles */}
      <Card className="border-2 border-[#E5E5E5] dark:border-[#333333]">
        <CardHeader>
          <CardTitle className="text-lg font-extrabold">
            App & WhatsApp Notification Types
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="divide-y divide-[#E5E5E5] dark:divide-[#333333]">
            {CHANNEL_ROWS.map((row) => {
              const appOn = userNotificationPrefs.app[row.key];
              const waOn = userNotificationPrefs.whatsapp[row.key];
              return (
                <div
                  key={row.key}
                  className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <p className="text-sm font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                      {row.label}
                    </p>
                    <p className="text-xs text-[#555555] dark:text-[#CCCCCC]">{row.desc}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleChannelToggle('app', row.key)}
                      className={`h-9 px-3.5 rounded-lg text-xs font-extrabold transition-colors cursor-pointer ${
                        appOn
                          ? 'bg-[#D4AF37] text-[#0A0A0A]'
                          : 'bg-[#F5F5F5] dark:bg-[#1F1F1F] text-[#555555] dark:text-[#AAAAAA]'
                      }`}
                    >
                      In-App: {appOn ? 'ON' : 'OFF'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleChannelToggle('whatsapp', row.key)}
                      className={`h-9 px-3.5 rounded-lg text-xs font-extrabold transition-colors cursor-pointer ${
                        waOn
                          ? 'bg-[#25D366] text-[#FFFFFF]'
                          : 'bg-[#F5F5F5] dark:bg-[#1F1F1F] text-[#555555] dark:text-[#AAAAAA]'
                      }`}
                    >
                      WhatsApp: {waOn ? 'ON' : 'OFF'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Market Day & Per-Market Reminder Toggles */}
      <Card className="border-2 border-[#E5E5E5] dark:border-[#333333]">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg font-extrabold">
            <MapPin className="h-5 w-5 text-[#D4AF37]" />
            <span>6:00 AM Market Day Reminders (Per Market)</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <p className="text-xs font-bold text-[#555555] dark:text-[#CCCCCC] mb-2">
              Quick toggle by Igbo Market Day:
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {MARKET_DAYS.map((day) => {
                const active = subscribedMarketDays.includes(day);
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => void toggleMarketDaySubscription(day)}
                    className={`h-11 rounded-xl border-2 px-3 text-sm font-extrabold flex items-center justify-between cursor-pointer ${
                      active
                        ? 'border-[#D4AF37] bg-[#D4AF37] text-[#0A0A0A]'
                        : 'border-[#E5E5E5] dark:border-[#333333] text-[#333333] dark:text-[#FFFFFF]'
                    }`}
                  >
                    <span>{day}</span>
                    <span className="text-[11px]">{active ? 'ON' : 'OFF'}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2.5 pt-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <p className="text-xs font-bold text-[#555555] dark:text-[#CCCCCC]">
                Turn reminders ON or OFF for individual markets:
              </p>
              <Input
                value={marketSearch}
                onChange={(e) => setMarketSearch(e.target.value)}
                placeholder="Filter market name or state..."
                className="h-9 sm:w-64 text-xs"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-72 overflow-y-auto pr-1">
              {filteredMarkets.map((mkt) => {
                const enabled =
                  userNotificationPrefs.marketRemindersByMarketId[mkt.id] !== false;
                return (
                  <div
                    key={mkt.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[#E5E5E5] dark:border-[#333333] px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#0A0A0A] dark:text-[#FFFFFF] truncate">
                        {mkt.name}
                      </p>
                      <p className="text-[11px] text-[#555555] dark:text-[#CCCCCC]">
                        {mkt.state} • {mkt.marketDay} Market Day
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void toggleMarketReminder(mkt.id, !enabled)}
                      className={`h-8 px-3 rounded-lg text-xs font-extrabold shrink-0 cursor-pointer ${
                        enabled
                          ? 'bg-[#25D366] text-[#FFFFFF]'
                          : 'bg-[#F5F5F5] dark:bg-[#1F1F1F] text-[#555555] dark:text-[#AAAAAA]'
                      }`}
                    >
                      {enabled ? 'ON' : 'OFF'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Followed Vendors */}
      <Card className="border-2 border-[#E5E5E5] dark:border-[#333333]">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg font-extrabold">
            <Heart className="h-5 w-5 text-[#D4AF37]" />
            <span>Followed Vendors ({followedStalls.length})</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {followedStalls.length === 0 ? (
            <p className="text-sm text-[#555555] dark:text-[#CCCCCC]">
              You have not followed any vendors yet. Visit Stalls and click Follow Vendor to receive priority updates.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {followedStalls.map((st) => (
                <div
                  key={st.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#E5E5E5] dark:border-[#333333] p-3"
                >
                  <div className="min-w-0">
                    <Link
                      to={`/stall/${st.slug || st.id}`}
                      className="text-sm font-bold text-[#0A0A0A] dark:text-[#FFFFFF] hover:text-[#D4AF37] truncate block"
                    >
                      {st.stallName}
                    </Link>
                    <p className="text-xs text-[#555555] dark:text-[#CCCCCC]">
                      {st.marketName} • {st.state}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void toggleFollowVendor(st.ownerId || st.id)}
                    className="h-8 px-3 rounded-lg border border-[#DC2626]/40 text-xs font-bold text-[#DC2626] hover:bg-[#DC2626]/10 cursor-pointer shrink-0"
                  >
                    Unfollow
                  </button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};
