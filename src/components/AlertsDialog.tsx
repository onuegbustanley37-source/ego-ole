import React, { useEffect, useState } from 'react';
import { BellRing, Check, Plus, Trash2 } from 'lucide-react';
import { useMarket } from '../context/MarketContext';
import { getCountdownToNextMarketDay, MARKET_DAYS } from '../lib/igboCalendar';
import { formatNaira } from '../lib/utils';
import { MarketDay } from '../types/market';
import { computeVendorPlanStatus } from '../lib/vendorPlans';
import { PlanExpiryBanner } from './PlanExpiryBanner';
import { Button } from './ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './ui/dialog';
import { Input } from './ui/input';

export const AlertsDialog: React.FC = () => {
  const {
    alertsDrawerOpen,
    setAlertsDrawerOpen,
    items,
    alerts,
    triggeredAlerts,
    vendorExpiryBanner,
    unreadExpiryAlertCount,
    markExpiryAlertRead,
    openPlanPaymentModal,
    currentVendor,
    vendorPlan,
    vendorPlanDefinitions,
    subscribedMarketDays,
    toggleMarketDaySubscription,
    notifyHour,
    setNotifyHour,
    createAlert,
    toggleAlert,
    removeAlert,
    notificationPermission,
    enablePushNotifications,
    disablePushNotifications,
    sendTestPushNotification,
    isPushEnabledForUser,
  } = useMarket();

  const [alertType, setAlertType] = useState<'price_drop' | 'market_day'>('price_drop');
  const [selectedItemId, setSelectedItemId] = useState<string>(items[0]?.id || 'item_garri_yellow');
  const [targetPrice, setTargetPrice] = useState<string>('1000');
  const [selectedDay, setSelectedDay] = useState<MarketDay>('Afor');
  const [hourInput, setHourInput] = useState<string>(String(notifyHour));
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    if (!alertsDrawerOpen) return;
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, [alertsDrawerOpen]);

  const handleAddAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (alertType === 'price_drop') {
      const item = items.find((i) => i.id === selectedItemId);
      if (!item) return;
      await createAlert({
        type: 'price_drop',
        itemId: item.id,
        itemName: item.name,
        targetPrice: Math.max(10, Number(targetPrice) || 1000),
        marketDay: 'Any',
        notifyHour: Number(hourInput) || 6,
        enabled: true,
      });
    } else {
      await createAlert({
        type: 'market_day',
        itemId: '',
        itemName: `${selectedDay} Morning Market`,
        targetPrice: 0,
        marketDay: selectedDay,
        notifyHour: Number(hourInput) || 6,
        enabled: true,
      });
    }
  };

  return (
    <Dialog open={alertsDrawerOpen} onOpenChange={setAlertsDrawerOpen}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-xl">
            <BellRing className="h-5 w-5 text-[#D4AF37]" />
            Market Day & Price Alerts
          </DialogTitle>
          <DialogDescription>
            Subscribe to Eke, Orie, Afor, Nkwo mornings or get notified when staple prices drop.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6 pt-2">
          {/* Browser Push Notification Controls */}
          <div className="rounded-xl border border-[#F5F5F5] dark:border-[#333333] bg-[#F5F5F5] dark:bg-[#0A0A0A] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]">
                Phone &amp; Browser Push Notifications ({isPushEnabledForUser ? 'ON' : 'OFF'})
              </p>
              <p className="text-xs text-[#333333] dark:text-[#F5F5F5]">
                {isPushEnabledForUser
                  ? 'Enabled — price drops, market day alerts, and orders appear even when app is closed.'
                  : notificationPermission === 'denied'
                    ? 'Blocked in browser settings — in-app alerts remain active.'
                    : 'Allow notifications for 6:00 AM market day reminders and instant price drops.'}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {notificationPermission !== 'unsupported' && (
                <Button
                  size="sm"
                  onClick={() =>
                    void (isPushEnabledForUser
                      ? disablePushNotifications()
                      : enablePushNotifications()
                    ).catch(() => undefined)
                  }
                >
                  {isPushEnabledForUser ? 'Turn OFF' : 'Enable Push'}
                </Button>
              )}
              {isPushEnabledForUser && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void sendTestPushNotification().catch(() => undefined)}
                >
                  Send Test Push
                </Button>
              )}
            </div>
          </div>

          {/* 4-Day Cycle Countdown & Quick Subscriptions */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]">
                Subscribe to Market Day Mornings
              </h4>
              <div className="flex items-center gap-2 text-xs text-[#333333] dark:text-[#F5F5F5]">
                <span>Morning hour:</span>
                <select
                  aria-label="Notification hour"
                  value={notifyHour}
                  onChange={(e) => setNotifyHour(Number(e.target.value))}
                  className="rounded-md border border-[#F5F5F5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#0A0A0A] px-2 py-1 text-xs font-mono text-[#0A0A0A] dark:text-[#FFFFFF] focus:border-[#D4AF37] focus:outline-none"
                >
                  {[5, 6, 7, 8, 9].map((h) => (
                    <option key={h} value={h}>
                      {String(h).padStart(2, '0')}:00 AM
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {MARKET_DAYS.map((day) => {
                const active = subscribedMarketDays.includes(day);
                const cd = getCountdownToNextMarketDay(day, now);
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => toggleMarketDaySubscription(day)}
                    className={`rounded-xl border p-3 text-left transition-all cursor-pointer min-h-[44px] ${
                      active
                        ? 'border-[#D4AF37] bg-[#D4AF37] text-[#0A0A0A]'
                        : 'border-[#F5F5F5] dark:border-[#333333] bg-[#F5F5F5] dark:bg-[#333333] text-[#333333] dark:text-[#FFFFFF] hover:border-[#D4AF37]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-sm">{day}</span>
                      {active && <Check className="h-4 w-4 text-[#0A0A0A]" />}
                    </div>
                    <p
                      className={`mt-1 font-mono text-[11px] ${
                        active ? 'text-[#0A0A0A]' : 'text-[#333333] dark:text-[#F5F5F5]'
                      }`}
                    >
                      {cd.isToday
                        ? 'Today Open'
                        : `${cd.days}d ${String(cd.hours).padStart(2, '0')}h ${String(cd.minutes).padStart(2, '0')}m`}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Vendor Plan Expiry Alert Section */}
          {vendorExpiryBanner.level !== 'none' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-sm font-extrabold text-[#D4AF37]">
                  Vendor Plan Alert {unreadExpiryAlertCount > 0 ? `(${unreadExpiryAlertCount} Unread)` : ''}
                </h4>
                {unreadExpiryAlertCount > 0 && (
                  <button
                    type="button"
                    onClick={markExpiryAlertRead}
                    className="text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF] underline hover:text-[#D4AF37] cursor-pointer"
                  >
                    Mark alert as read
                  </button>
                )}
              </div>
              <PlanExpiryBanner
                banner={vendorExpiryBanner}
                onRenew={() => {
                  const status = computeVendorPlanStatus(
                    currentVendor,
                    vendorPlan,
                    Date.now(),
                    vendorPlanDefinitions
                  );
                  markExpiryAlertRead();
                  setAlertsDrawerOpen(false);
                  const fallbackPaid =
                    vendorPlanDefinitions.find((p) => p.isActive !== false && p.amountNaira > 0)?.id ||
                    'weekly';
                  openPlanPaymentModal(status.plan.amountNaira <= 0 ? fallbackPaid : status.plan.id);
                }}
              />
            </div>
          )}

          {/* Active Triggered In-App Alerts */}
          {triggeredAlerts.filter((t) => t.kind !== 'plan_expiry').length > 0 && (
            <div className="space-y-2">
              <h4 className="text-sm font-semibold text-[#D4AF37]">
                Active Today ({triggeredAlerts.filter((t) => t.kind !== 'plan_expiry').length})
              </h4>
              <div className="space-y-2">
                {triggeredAlerts
                  .filter((t) => t.kind !== 'plan_expiry')
                  .map((t) => (
                    <div
                      key={t.id}
                      className="rounded-lg border border-[#D4AF37] bg-[#D4AF37]/10 p-3 text-xs space-y-0.5"
                    >
                      <p className="font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]">{t.title}</p>
                      <p className="text-[#333333] dark:text-[#F5F5F5]">{t.body}</p>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {/* Create Custom Alert Form */}
          <form onSubmit={handleAddAlert} className="space-y-3 border-t border-[#F5F5F5] dark:border-[#333333] pt-4">
            <h4 className="text-sm font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]">Create Custom Alert</h4>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setAlertType('price_drop')}
                className={`px-3 py-2 text-xs font-semibold rounded-lg cursor-pointer ${
                  alertType === 'price_drop'
                    ? 'bg-[#D4AF37] text-[#0A0A0A]'
                    : 'bg-[#F5F5F5] dark:bg-[#333333] text-[#333333] dark:text-[#F5F5F5]'
                }`}
              >
                Price Drop Alert
              </button>
              <button
                type="button"
                onClick={() => setAlertType('market_day')}
                className={`px-3 py-2 text-xs font-semibold rounded-lg cursor-pointer ${
                  alertType === 'market_day'
                    ? 'bg-[#D4AF37] text-[#0A0A0A]'
                    : 'bg-[#F5F5F5] dark:bg-[#333333] text-[#333333] dark:text-[#F5F5F5]'
                }`}
              >
                Market Day Reminder
              </button>
            </div>

            {alertType === 'price_drop' ? (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <select
                  aria-label="Select item for price alert"
                  value={selectedItemId}
                  onChange={(e) => setSelectedItemId(e.target.value)}
                  className="sm:col-span-2 h-11 rounded-lg border-2 border-[#F5F5F5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#0A0A0A] px-3 text-sm text-[#0A0A0A] dark:text-[#FFFFFF] focus:border-[#D4AF37] focus:outline-none"
                >
                  {items.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name} ({item.unit})
                    </option>
                  ))}
                </select>
                <Input
                  type="number"
                  min={50}
                  value={targetPrice}
                  onChange={(e) => setTargetPrice(e.target.value)}
                  placeholder="Target ₦"
                />
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5">
                <select
                  aria-label="Select market day"
                  value={selectedDay}
                  onChange={(e) => setSelectedDay(e.target.value as MarketDay)}
                  className="h-11 rounded-lg border-2 border-[#F5F5F5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#0A0A0A] px-3 text-sm text-[#0A0A0A] dark:text-[#FFFFFF] focus:border-[#D4AF37] focus:outline-none"
                >
                  {MARKET_DAYS.map((d) => (
                    <option key={d} value={d}>
                      Every {d} Day
                    </option>
                  ))}
                </select>
                <Input
                  type="number"
                  min={0}
                  max={23}
                  value={hourInput}
                  onChange={(e) => setHourInput(e.target.value)}
                  placeholder="Hour (0-23)"
                />
              </div>
            )}

            <Button type="submit" className="w-full">
              <Plus className="h-4 w-4" />
              Save Alert
            </Button>
          </form>

          {/* Saved Alerts List */}
          <div className="space-y-2">
            <h4 className="text-sm font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]">
              Saved Rules ({alerts.length})
            </h4>
            {alerts.length === 0 ? (
              <p className="text-xs text-[#333333] dark:text-[#F5F5F5] py-2">No custom alerts yet.</p>
            ) : (
              <div className="divide-y divide-[#F5F5F5] dark:divide-[#333333] rounded-xl border border-[#F5F5F5] dark:border-[#333333]">
                {alerts.map((al) => (
                  <div key={al.id} className="flex items-center justify-between gap-3 p-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate text-[#0A0A0A] dark:text-[#FFFFFF]">
                        {al.itemName}
                      </p>
                      <p className="text-xs text-[#333333] dark:text-[#F5F5F5] font-mono">
                        {al.type === 'price_drop'
                          ? `Alert when below ${formatNaira(al.targetPrice)}`
                          : `Every ${al.marketDay} at ${String(al.notifyHour).padStart(2, '0')}:00`}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => toggleAlert(al.id, !al.enabled)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                          al.enabled
                            ? 'bg-[#D4AF37] text-[#0A0A0A]'
                            : 'bg-[#F5F5F5] dark:bg-[#333333] text-[#333333] dark:text-[#F5F5F5]'
                        }`}
                      >
                        {al.enabled ? 'On' : 'Paused'}
                      </button>
                      <button
                        type="button"
                        onClick={() => removeAlert(al.id)}
                        aria-label="Delete alert"
                        className="p-2 rounded-lg bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
