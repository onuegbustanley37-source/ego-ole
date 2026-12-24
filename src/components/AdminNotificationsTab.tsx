import React, { useMemo, useState } from 'react';
import {
  Bell,
  Check,
  Eye,
  Megaphone,
  PauseCircle,
  Send,
  Smartphone,
  Users,
} from 'lucide-react';
import { useMarket } from '../context/MarketContext';
import {
  formatTimeAgo,
  getNotificationTypeLabel,
} from '../lib/notifications';
import { NotificationTargetAudience } from '../types/market';
import { Button } from './ui/button';
import { Card } from './ui/card';
import { Input } from './ui/input';
import { AdminCustomPushSystem } from './AdminCustomPushSystem';
import { AdminPushControlPanel } from './AdminPushControlPanel';

export const AdminNotificationsTab: React.FC = () => {
  const {
    notifications,
    sendAdminNotificationBroadcast,
    subscriberCountStats,
    markets,
    stalls,
  } = useMarket();

  const [targetAudience, setTargetAudience] = useState<NotificationTargetAudience>('all');
  const [selectedMarketId, setSelectedMarketId] = useState<string>(markets[0]?.id || '');
  const [selectedStallId, setSelectedStallId] = useState<string>(stalls[0]?.id || '');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [sendApp, setSendApp] = useState(true);
  const [sendPush, setSendPush] = useState(true);
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [activeSubTab, setActiveSubTab] = useState<'onesignal_push' | 'push_control' | 'in_app_broadcasts'>('push_control');
  const [pushLogsCount, setPushLogsCount] = useState<number>(0);

  const totals = useMemo(() => {
    let appSent = 0;
    for (const n of notifications) {
      appSent += Number(n.appSentCount) || 0;
    }
    return {
      totalNotifications: notifications.length + pushLogsCount,
      appSent,
    };
  }, [notifications, pushLogsCount]);

  const targetMarket = markets.find((m) => m.id === selectedMarketId);
  const targetStall = stalls.find((s) => s.id === selectedStallId);

  const liveAudienceLabel =
    targetAudience === 'all'
      ? 'All EGO OLE? Users'
      : targetAudience === 'market'
        ? `Users following ${targetMarket?.name || 'Selected Market'}`
        : `Followers of ${targetStall?.stallName || 'Selected Vendor'}`;

  const handleBroadcastSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!title.trim() || !message.trim()) {
      setFeedback({ type: 'err', text: 'Please enter a notification title and message.' });
      return;
    }
    if (!sendApp && !sendPush) {
      setFeedback({ type: 'err', text: 'Select at least one channel (In-App or Push Notification).' });
      return;
    }
    setSending(true);
    try {
      const created = await sendAdminNotificationBroadcast({
        targetAudience,
        marketId: targetAudience === 'market' ? selectedMarketId : undefined,
        stallId: targetAudience === 'vendor_followers' ? selectedStallId : undefined,
        title: title.trim(),
        message: message.trim(),
        sendApp,
        sendPush,
        sendWhatsapp: false,
      });
      setTitle('');
      setMessage('');
      setFeedback({
        type: 'ok',
        text: `Broadcast sent! In-App & Push Delivered: ${created.appSentCount}`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to send broadcast.',
      });
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="p-4 border-2 border-[#D4AF37] flex items-center justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-[#555555] dark:text-[#CCCCCC]">
              Total Alerts Logged
            </p>
            <p className="text-2xl font-mono font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] mt-1 tabular-nums">
              {totals.totalNotifications}
            </p>
          </div>
          <Bell className="h-7 w-7 text-[#D4AF37]" />
        </Card>

        <Card className="p-4 border-2 border-[#0A0A0A] dark:border-[#333333] flex items-center justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-[#555555] dark:text-[#CCCCCC]">
              In-App &amp; Push Sent
            </p>
            <p className="text-2xl font-mono font-extrabold text-[#D4AF37] mt-1 tabular-nums">
              {totals.appSent}
            </p>
          </div>
          <Smartphone className="h-7 w-7 text-[#D4AF37]" />
        </Card>

        <Card className="p-4 border-2 border-[#E5E5E5] dark:border-[#333333] flex items-center justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-[#555555] dark:text-[#CCCCCC]">
              Active Subscribers
            </p>
            <p className="text-2xl font-mono font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] mt-1 tabular-nums">
              {subscriberCountStats.total}
            </p>
          </div>
          <Users className="h-7 w-7 text-[#D4AF37]" />
        </Card>
      </div>

      {/* Subtab Switcher */}
      <div className="flex flex-wrap items-center gap-2 border-b-2 border-[#D4AF37]/30 pb-3">
        <button
          type="button"
          onClick={() => setActiveSubTab('onesignal_push')}
          className={`h-10 px-5 rounded-xl text-xs font-black cursor-pointer transition-all flex items-center gap-2 ${
            activeSubTab === 'onesignal_push'
              ? 'bg-[#D4AF37] text-[#0A0A0A] shadow-md scale-[1.01]'
              : 'bg-[#F5F5F5] dark:bg-[#1A1A1A] text-[#555555] dark:text-[#CCCCCC] hover:text-[#0A0A0A] dark:hover:text-[#FFFFFF]'
          }`}
        >
          <Smartphone className="h-4 w-4" />
          <span>OneSignal Push System (31 Templates &amp; 24/7 Auto Push)</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('push_control')}
          className={`h-10 px-5 rounded-xl text-xs font-black cursor-pointer transition-all flex items-center gap-2 ${
            activeSubTab === 'push_control'
              ? 'bg-[#D4AF37] text-[#0A0A0A] shadow-md scale-[1.01]'
              : 'bg-[#F5F5F5] dark:bg-[#1A1A1A] text-[#555555] dark:text-[#CCCCCC] hover:text-[#0A0A0A] dark:hover:text-[#FFFFFF]'
          }`}
        >
          <PauseCircle className="h-4 w-4" />
          <span>Push Control &amp; Queue (Pause / Resume / Stop)</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('in_app_broadcasts')}
          className={`h-10 px-5 rounded-xl text-xs font-black cursor-pointer transition-all flex items-center gap-2 ${
            activeSubTab === 'in_app_broadcasts'
              ? 'bg-[#D4AF37] text-[#0A0A0A] shadow-md scale-[1.01]'
              : 'bg-[#F5F5F5] dark:bg-[#1A1A1A] text-[#555555] dark:text-[#CCCCCC] hover:text-[#0A0A0A] dark:hover:text-[#FFFFFF]'
          }`}
        >
          <Megaphone className="h-4 w-4" />
          <span>Push &amp; In-App Broadcasts</span>
        </button>
      </div>

      {activeSubTab === 'onesignal_push' && (
        <AdminCustomPushSystem onHistoryCountChange={setPushLogsCount} />
      )}

      {activeSubTab === 'push_control' && <AdminPushControlPanel />}

      {activeSubTab === 'in_app_broadcasts' && (
        <div className="space-y-6">
      {/* Send Manual Broadcast + Live Preview */}
      <Card className="p-5 border-2 border-[#D4AF37] space-y-5">
        <div className="pb-3 border-b border-[#E5E5E5] dark:border-[#333333]">
          <h2 className="text-lg font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-2">
            <Megaphone className="h-5 w-5 text-[#D4AF37]" />
            Send Manual Notification Broadcast
          </h2>
          <p className="text-xs text-[#555555] dark:text-[#CCCCCC]">
            Target all users, one specific market, or followers of one vendor — with live In-App &amp; Push preview.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleBroadcastSubmit} className="lg:col-span-7 space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-extrabold uppercase tracking-wide text-[#333333] dark:text-[#F5F5F5]">
                Target Audience
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {[
                  { id: 'all', label: 'All Users' },
                  { id: 'market', label: 'One Market' },
                  { id: 'vendor_followers', label: 'Vendor Followers' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setTargetAudience(opt.id as NotificationTargetAudience)}
                    className={`h-10 px-3 rounded-lg text-xs font-extrabold cursor-pointer transition-colors ${
                      targetAudience === opt.id
                        ? 'bg-[#D4AF37] text-[#0A0A0A]'
                        : 'border border-[#E5E5E5] dark:border-[#333333] text-[#333333] dark:text-[#FFFFFF]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {targetAudience === 'market' && (
              <div className="space-y-1.5">
                <label className="text-xs font-extrabold text-[#333333] dark:text-[#F5F5F5]">
                  Select Market
                </label>
                <select
                  aria-label="Target Market"
                  value={selectedMarketId}
                  onChange={(e) => setSelectedMarketId(e.target.value)}
                  className="w-full h-11 rounded-lg border-2 border-[#E5E5E5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#0A0A0A] px-3 text-sm"
                >
                  {markets.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.state} · {m.marketDay})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {targetAudience === 'vendor_followers' && (
              <div className="space-y-1.5">
                <label className="text-xs font-extrabold text-[#333333] dark:text-[#F5F5F5]">
                  Select Vendor / Stall
                </label>
                <select
                  aria-label="Target Vendor Stall"
                  value={selectedStallId}
                  onChange={(e) => setSelectedStallId(e.target.value)}
                  className="w-full h-11 rounded-lg border-2 border-[#E5E5E5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#0A0A0A] px-3 text-sm"
                >
                  {stalls.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.stallName} ({s.marketName})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-extrabold text-[#333333] dark:text-[#F5F5F5]">
                Notification Title
              </label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Weekend Yam & Tomato Price Drop!"
                maxLength={140}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-extrabold text-[#333333] dark:text-[#F5F5F5]">
                Message (Nigerian English)
              </label>
              <textarea
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                maxLength={480}
                placeholder="e.g. Today is Afor Market Day! Fresh basket tomatoes don drop to N4,200 at Eke Awka. Tap to see vendors now."
                className="w-full rounded-xl border-2 border-[#E5E5E5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#0A0A0A] p-3 text-sm focus:border-[#D4AF37] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex items-center gap-2 text-sm font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={sendApp}
                  onChange={(e) => setSendApp(e.target.checked)}
                  className="h-4 w-4 accent-[#D4AF37]"
                />
                <span>Send Inside App</span>
              </label>
              <label className="inline-flex items-center gap-2 text-sm font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={sendPush}
                  onChange={(e) => setSendPush(e.target.checked)}
                  className="h-4 w-4 accent-[#D4AF37]"
                />
                <span>Send Outside-App Push (Phone Bar)</span>
              </label>
            </div>
            <p className="text-[11px] text-[#555555] dark:text-[#CCCCCC]">
              Configure OneSignal App ID, REST API Key &amp; FCM Web Push keys under <strong>Settings &gt; Notifications</strong>.
            </p>

            {feedback && (
              <div
                className={`rounded-xl border px-4 py-2.5 text-xs font-bold flex items-center gap-2 ${
                  feedback.type === 'ok'
                    ? 'border-[#25D366] bg-[#25D366]/10 text-[#14532D] dark:text-[#25D366]'
                    : 'border-[#DC2626] bg-[#DC2626]/10 text-[#DC2626]'
                }`}
              >
                {feedback.type === 'ok' && <Check className="h-4 w-4 shrink-0" />}
                <span>{feedback.text}</span>
              </div>
            )}

            <Button type="submit" disabled={sending} className="h-11 px-6 font-extrabold">
              <Send className="h-4 w-4" />
              <span>{sending ? 'Sending...' : 'Send Notification Now'}</span>
            </Button>
          </form>

          {/* Live Preview Panel */}
          <div className="lg:col-span-5 space-y-3">
            <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-[#8A6213] dark:text-[#D4AF37]">
              <Eye className="h-4 w-4" />
              <span>Live Preview ({liveAudienceLabel})</span>
            </div>

            {/* In-App Preview */}
            <div className="rounded-xl border-2 border-[#D4AF37] bg-[#FFFDF7] dark:bg-[#14120C] p-4 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-bold text-[#8A6213] dark:text-[#D4AF37]">
                <span>INSIDE APP CARD</span>
                <span>just now</span>
              </div>
              <p className="text-sm font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                {title.trim() || 'Market Price & Deal Alert'}
              </p>
              <p className="text-xs text-[#333333] dark:text-[#CCCCCC]">
                {message.trim() || 'Your notification message will appear here in friendly Nigerian English.'}
              </p>
            </div>

            {/* Push Notification Preview */}
            <div className="rounded-xl border border-[#0A0A0A] dark:border-[#333333] bg-[#0A0A0A] text-[#FFFFFF] p-4 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-extrabold uppercase tracking-wide text-[#D4AF37]">
                <span>PUSH NOTIFICATION PREVIEW</span>
                <span>now</span>
              </div>
              <p className="text-sm font-extrabold text-[#FFFFFF]">
                {title.trim() || 'Market Price & Deal Alert'}
              </p>
              <p className="text-xs text-[#F5F5F5]/90 leading-relaxed">
                {message.trim() || 'Fresh market updates just landed on EGO OLE?. Tap to check prices now.'}
              </p>
            </div>
          </div>
        </div>
      </Card>

      {/* Sent Notifications History */}
      <Card className="p-5 border-2 border-[#E5E5E5] dark:border-[#333333] space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
            Sent Notifications &amp; Delivery Stats ({notifications.length})
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#E5E5E5] dark:border-[#333333] text-[#555555] dark:text-[#CCCCCC]">
                <th className="py-2.5 pr-3 font-extrabold">Type</th>
                <th className="py-2.5 pr-3 font-extrabold">Vendor / Market</th>
                <th className="py-2.5 pr-3 font-extrabold">Message</th>
                <th className="py-2.5 pr-3 font-extrabold text-right">In-App &amp; Push</th>
                <th className="py-2.5 font-extrabold text-right">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E5E5] dark:divide-[#333333]">
              {notifications.slice(0, 40).map((n) => (
                <tr key={n.id} className="hover:bg-[#F5F5F5]/60 dark:hover:bg-[#171717]">
                  <td className="py-3 pr-3 whitespace-nowrap font-bold text-[#8A6213] dark:text-[#D4AF37]">
                    {getNotificationTypeLabel(n.type)}
                    {n.groupedUpdateCount > 1 && (
                      <span className="block text-[10px] text-[#555555] dark:text-[#AAAAAA]">
                        {n.groupedUpdateCount}x grouped
                      </span>
                    )}
                  </td>
                  <td className="py-3 pr-3 whitespace-nowrap">
                    <span className="font-bold text-[#0A0A0A] dark:text-[#FFFFFF] block">
                      {n.vendorName}
                    </span>
                    <span className="text-[11px] text-[#555555] dark:text-[#CCCCCC]">
                      {n.marketName}
                    </span>
                  </td>
                  <td className="py-3 pr-3">
                    <p className="text-[#0A0A0A] dark:text-[#FFFFFF] line-clamp-2">{n.message}</p>
                  </td>
                  <td className="py-3 pr-3 text-right font-mono font-bold tabular-nums">
                    {n.sendApp ? n.appSentCount : 0}
                  </td>
                  <td className="py-3 text-right whitespace-nowrap font-mono text-[#555555] dark:text-[#CCCCCC]">
                    {formatTimeAgo(n.createdAtMs)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )}
</div>
  );
};
