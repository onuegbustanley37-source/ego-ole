import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Check,
  CheckSquare,
  Clock,
  Eye,
  Megaphone,
  PauseCircle,
  Send,
  Smartphone,
  Square,
  Trash2,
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from './ui/dialog';
import { Input } from './ui/input';
import { AdminCustomPushSystem } from './AdminCustomPushSystem';
import { AdminPushControlPanel } from './AdminPushControlPanel';

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export const AdminNotificationsTab: React.FC = () => {
  const {
    isAdmin,
    isAppOwner,
    notifications,
    sendAdminNotificationBroadcast,
    deleteNotificationsBulk,
    subscriberCountStats,
    markets,
    stalls,
    trashedStalls,
  } = useMarket();

  const canManageCleanup = isAdmin || isAppOwner;

  const [targetAudience, setTargetAudience] = useState<NotificationTargetAudience>('all');
  const [selectedMarketId, setSelectedMarketId] = useState<string>(markets[0]?.id || '');
  const [selectedStallId, setSelectedStallId] = useState<string>(stalls[0]?.id || '');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [sendApp, setSendApp] = useState(true);
  const [sendPush, setSendPush] = useState(true);
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [activeSubTab, setActiveSubTab] = useState<
    'onesignal_push' | 'push_control' | 'in_app_broadcasts' | 'cleanup_history'
  >('push_control');
  const [pushLogsCount, setPushLogsCount] = useState<number>(0);

  // Bulk cleanup state for notifications
  const [selectedNotifIds, setSelectedNotifIds] = useState<string[]>([]);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [cleanupBusy, setCleanupBusy] = useState(false);
  const [cleanupNotice, setCleanupNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const activeStallIds = useMemo(() => new Set(stalls.map((s) => s.id)), [stalls]);
  const trashedStallIds = useMemo(() => new Set(trashedStalls.map((s) => s.id)), [trashedStalls]);

  const isNotifForDeletedStall = (stallId?: string) => {
    const sid = (stallId || '').trim();
    if (!sid) return false;
    return !activeStallIds.has(sid) && !trashedStallIds.has(sid);
  };

  const deletedStallNotifIds = useMemo(
    () => notifications.filter((n) => isNotifForDeletedStall(n.stallId)).map((n) => n.id),
    [notifications, activeStallIds, trashedStallIds]
  );

  const olderNotifIds = useMemo(() => {
    const cutoff = Date.now() - SEVEN_DAYS_MS;
    return notifications.filter((n) => (n.createdAtMs || 0) < cutoff).map((n) => n.id);
  }, [notifications]);

  const validSelectedIds = useMemo(
    () => selectedNotifIds.filter((id) => notifications.some((n) => n.id === id)),
    [selectedNotifIds, notifications]
  );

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

  const toggleNotifSelect = (id: string) => {
    setSelectedNotifIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleConfirmDeleteNotifications = async () => {
    if (validSelectedIds.length === 0) return;
    setCleanupBusy(true);
    setCleanupNotice(null);
    try {
      const res = await deleteNotificationsBulk(validSelectedIds);
      setSelectedNotifIds([]);
      setConfirmDeleteOpen(false);
      setCleanupNotice({
        type: 'ok',
        text: `Deleted ${res.deletedCount} notification record(s) from Supabase.`,
      });
    } catch (err) {
      setConfirmDeleteOpen(false);
      setCleanupNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to delete selected notifications.',
      });
    } finally {
      setCleanupBusy(false);
    }
  };

  const renderSentNotificationsCleanupCard = () => (
    <Card className="p-5 border-2 border-[#E5E5E5] dark:border-[#333333] space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
            Sent Notifications &amp; Cleanup ({notifications.length})
          </h2>
          <p className="text-xs text-[#666666] dark:text-[#AAAAAA]">
            Clean up old notifications or alerts linked to deleted stalls across all devices.
          </p>
        </div>
        {deletedStallNotifIds.length > 0 && (
          <span className="inline-flex items-center gap-1 rounded-md bg-[#DC2626]/10 border border-[#DC2626]/40 px-2.5 py-1 text-[11px] font-extrabold text-[#DC2626]">
            <AlertTriangle className="h-3.5 w-3.5" />
            {deletedStallNotifIds.length} from deleted stalls
          </span>
        )}
      </div>

      {cleanupNotice && (
        <div
          className={`rounded-xl border px-3.5 py-2.5 text-xs font-bold ${
            cleanupNotice.type === 'ok'
              ? 'border-[#16A34A]/50 bg-[#16A34A]/10 text-[#15803D] dark:text-[#4ADE80]'
              : 'border-[#DC2626]/50 bg-[#DC2626]/10 text-[#DC2626]'
          }`}
        >
          {cleanupNotice.text}
        </div>
      )}

      {canManageCleanup && notifications.length > 0 && (
        <div className="rounded-xl border border-[#E5E5E5] dark:border-[#333333] bg-[#FAFAFA] dark:bg-[#121212] p-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setSelectedNotifIds(notifications.map((n) => n.id))}
              className="h-8 text-xs font-bold"
            >
              <CheckSquare className="h-3.5 w-3.5" />
              Select all ({notifications.length})
            </Button>
            {deletedStallNotifIds.length > 0 && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setSelectedNotifIds(deletedStallNotifIds)}
                className="h-8 text-xs font-bold border-[#DC2626]/50 text-[#DC2626]"
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                Select deleted stalls ({deletedStallNotifIds.length})
              </Button>
            )}
            {olderNotifIds.length > 0 && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setSelectedNotifIds(olderNotifIds)}
                className="h-8 text-xs font-bold"
              >
                <Clock className="h-3.5 w-3.5" />
                Select 7d+ old ({olderNotifIds.length})
              </Button>
            )}
            {validSelectedIds.length > 0 && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setSelectedNotifIds([])}
                className="h-8 text-xs font-bold"
              >
                <Square className="h-3.5 w-3.5" />
                Clear selection ({validSelectedIds.length})
              </Button>
            )}
          </div>

          {validSelectedIds.length > 0 && (
            <Button
              type="button"
              size="sm"
              disabled={cleanupBusy}
              onClick={() => setConfirmDeleteOpen(true)}
              className="h-8 bg-[#DC2626] hover:bg-[#B91C1C] text-[#FFFFFF] font-extrabold text-xs"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete selected notifications ({validSelectedIds.length})
            </Button>
          )}
        </div>
      )}

      {notifications.length === 0 ? (
        <p className="text-xs text-[#777777] py-8 text-center">No notifications logged yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#E5E5E5] dark:border-[#333333] text-[#555555] dark:text-[#CCCCCC]">
                {canManageCleanup && <th className="py-2.5 pr-2 w-8">Select</th>}
                <th className="py-2.5 pr-3 font-extrabold">Type</th>
                <th className="py-2.5 pr-3 font-extrabold">Vendor / Market</th>
                <th className="py-2.5 pr-3 font-extrabold">Message</th>
                <th className="py-2.5 pr-3 font-extrabold text-right">In-App &amp; Push</th>
                <th className="py-2.5 font-extrabold text-right">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E5E5] dark:divide-[#333333]">
              {notifications.slice(0, 100).map((n) => {
                const checked = validSelectedIds.includes(n.id);
                const stallDeleted = isNotifForDeletedStall(n.stallId);
                const stallInTrash = Boolean(n.stallId && trashedStallIds.has(n.stallId));
                return (
                  <tr
                    key={n.id}
                    className={`transition-colors ${
                      checked
                        ? 'bg-[#FFFBEB] dark:bg-[#1A1506]'
                        : 'hover:bg-[#F5F5F5]/60 dark:hover:bg-[#171717]'
                    }`}
                  >
                    {canManageCleanup && (
                      <td className="py-3 pr-2 align-top">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleNotifSelect(n.id)}
                          aria-label={`Select notification ${n.title || n.id}`}
                          className="h-4 w-4 accent-[#D4AF37] cursor-pointer"
                        />
                      </td>
                    )}
                    <td className="py-3 pr-3 whitespace-nowrap font-bold text-[#8A6213] dark:text-[#D4AF37]">
                      {getNotificationTypeLabel(n.type)}
                      {n.groupedUpdateCount > 1 && (
                        <span className="block text-[10px] text-[#555555] dark:text-[#AAAAAA]">
                          {n.groupedUpdateCount}x grouped
                        </span>
                      )}
                      {stallDeleted && (
                        <span className="mt-1 inline-block rounded bg-[#DC2626] px-1.5 py-0.5 text-[9px] font-black uppercase text-[#FFFFFF]">
                          STALL DELETED
                        </span>
                      )}
                      {!stallDeleted && stallInTrash && (
                        <span className="mt-1 inline-block rounded bg-[#D97706] px-1.5 py-0.5 text-[9px] font-black uppercase text-[#FFFFFF]">
                          IN TRASH
                        </span>
                      )}
                    </td>
                    <td className="py-3 pr-3 whitespace-nowrap">
                      <span className="font-bold text-[#0A0A0A] dark:text-[#FFFFFF] block">
                        {n.vendorName || n.title}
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
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );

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

        <button
          type="button"
          onClick={() => setActiveSubTab('cleanup_history')}
          className={`h-10 px-5 rounded-xl text-xs font-black cursor-pointer transition-all flex items-center gap-2 ${
            activeSubTab === 'cleanup_history'
              ? 'bg-[#D4AF37] text-[#0A0A0A] shadow-md scale-[1.01]'
              : 'bg-[#F5F5F5] dark:bg-[#1A1A1A] text-[#555555] dark:text-[#CCCCCC] hover:text-[#0A0A0A] dark:hover:text-[#FFFFFF]'
          }`}
        >
          <Trash2 className="h-4 w-4" />
          <span>Notifications Cleanup ({notifications.length})</span>
        </button>
      </div>

      {activeSubTab === 'onesignal_push' && (
        <AdminCustomPushSystem onHistoryCountChange={setPushLogsCount} />
      )}

      {activeSubTab === 'push_control' && <AdminPushControlPanel />}

      {activeSubTab === 'cleanup_history' && renderSentNotificationsCleanupCard()}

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

          {renderSentNotificationsCleanupCard()}
        </div>
      )}

      {/* Confirmation Dialog for Deleting Notifications */}
      <Dialog open={confirmDeleteOpen} onOpenChange={setConfirmDeleteOpen}>
        <DialogContent className="p-0 overflow-hidden bg-[#FFFFFF] dark:bg-[#0A0A0A] border-2 border-[#DC2626] max-w-md">
          <div className="bg-[#0A0A0A] text-[#FFFFFF] px-6 py-4 border-b border-[#DC2626]">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-base font-extrabold text-[#FFFFFF]">
                <Trash2 className="h-5 w-5 text-[#DC2626]" />
                Delete {validSelectedIds.length} Notification(s)?
              </DialogTitle>
              <DialogDescription className="text-xs text-[#F5F5F5]/80">
                Confirm removing old/deleted-stall notification records
              </DialogDescription>
            </DialogHeader>
          </div>
          <div className="p-6 space-y-4">
            <p className="text-sm font-bold text-[#0A0A0A] dark:text-[#FFFFFF] leading-relaxed">
              Delete <strong>{validSelectedIds.length}</strong> selected notification record(s) from Supabase? Stalls, vendors, and user accounts are never touched.
            </p>
            <div className="flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setConfirmDeleteOpen(false)}
                className="font-bold"
              >
                Cancel
              </Button>
              <Button
                type="button"
                disabled={cleanupBusy}
                onClick={() => void handleConfirmDeleteNotifications()}
                className="bg-[#DC2626] hover:bg-[#B91C1C] text-[#FFFFFF] font-extrabold"
              >
                <Trash2 className="h-4 w-4" />
                {cleanupBusy ? 'Deleting...' : `Delete (${validSelectedIds.length})`}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};
