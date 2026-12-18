import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Calendar,
  Check,
  Clock,
  Copy,
  ExternalLink,
  Eye,
  Image as ImageIcon,
  Layers,
  Megaphone,
  Play,
  RefreshCw,
  Repeat,
  Send,
  Smartphone,
  Trash2,
  Users,
  Wifi,
} from 'lucide-react';
import {
  PUSH_AUDIENCE_OPTIONS,
  PushAudience,
  PushCategoryKey,
  PushNotificationTemplate,
  ScheduledPushRecord,
} from '../data/pushTemplates';
import {
  fetchPushSystemData,
  getOneSignalInitState,
  getThisDevicePushStatus,
  historyPushActionApi,
  sanitizePushErrorMessage,
  schedulePushNotification,
  sendCustomPushNotification,
  triggerPushCronCheckApi,
  updatePushTemplateApi,
} from '../lib/pushNotifications';
import { useMarket } from '../context/MarketContext';
import { Button } from './ui/button';
import { Card } from './ui/card';
import { Input } from './ui/input';

const PUSH_TARGET_PAGE_OPTIONS = [
  { value: '/markets', label: 'Markets Page (/markets)' },
  { value: '/prices', label: 'Market Prices (/prices)' },
  { value: '/stalls', label: 'Verified Stalls (/stalls)' },
  { value: '/', label: 'Home Page (/)' },
];

export const AdminCustomPushSystem: React.FC = () => {
  const { enablePushNotifications } = useMarket();
  const [templates, setTemplates] = useState<PushNotificationTemplate[]>([]);
  const [scheduled, setScheduled] = useState<ScheduledPushRecord[]>([]);
  const [history, setHistory] = useState<ScheduledPushRecord[]>([]);
  const [serverConfig, setServerConfig] = useState<{
    pushEnabled: boolean;
    pushProvider: string;
    onesignalAppId: string;
    hasOneSignalRestApiKey: boolean;
    registeredCount?: number;
    webPushSubscriberCount?: number;
    vapidReady?: boolean;
  }>({
    pushEnabled: true,
    pushProvider: 'onesignal',
    onesignalAppId: '999470f4-2962-496c-b7d6-7bf3ccd5b6fc',
    hasOneSignalRestApiKey: false,
    registeredCount: 0,
    webPushSubscriberCount: 0,
    vapidReady: true,
  });
  const [deviceSubStatus, setDeviceSubStatus] = useState<{
    supported: boolean;
    permission: NotificationPermission | 'unsupported';
    hasSubscription: boolean;
  }>({ supported: true, permission: 'default', hasSubscription: false });
  const [subscribingDevice, setSubscribingDevice] = useState<boolean>(false);

  // Manual Sender Form State
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');
  const [title, setTitle] = useState<string>('');
  const [message, setMessage] = useState<string>('');
  const [audience, setAudience] = useState<PushAudience>('all');
  const [targetUrl, setTargetUrl] = useState<string>('/markets');
  const [imageUrl, setImageUrl] = useState<string>('');
  const [scheduleForLater, setScheduleForLater] = useState<boolean>(false);
  const [scheduleDateTime, setScheduleDateTime] = useState<string>(() => {
    const d = new Date(Date.now() + 60 * 60 * 1000);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  });

  // UI state
  const [loading, setLoading] = useState<boolean>(false);
  const [dispatching, setDispatching] = useState<boolean>(false);
  const [cronRunning, setCronRunning] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);

  // Template manager filter and inline edit
  const [activeCategoryTab, setActiveCategoryTab] = useState<'all' | PushCategoryKey>('all');
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState<string>('');
  const [editMessage, setEditMessage] = useState<string>('');
  const [editAudience, setEditAudience] = useState<PushAudience>('all');
  const [updatingTemplate, setUpdatingTemplate] = useState<boolean>(false);

  // Load push system state from Supabase
  const loadSystemData = async () => {
    setLoading(true);
    try {
      const [data, devStatus] = await Promise.all([
        fetchPushSystemData(),
        getThisDevicePushStatus(),
      ]);
      if (devStatus) {
        setDeviceSubStatus({
          supported: devStatus.supported,
          permission: devStatus.permission,
          hasSubscription: devStatus.hasSubscription,
        });
      }
      if (data) {
        if (Array.isArray(data.templates)) {
          setTemplates(data.templates);
          if (data.templates.length > 0 && !selectedTemplateId && !title && !message) {
            const first = data.templates.find((t) => t.id === 'launch_01') || data.templates[0];
            if (first) {
              setSelectedTemplateId(first.id);
              setTitle(first.title);
              setMessage(first.message);
              setAudience(first.defaultAudience);
            }
          }
        }
        if (Array.isArray(data.scheduled)) {
          setScheduled(data.scheduled);
        }
        if (Array.isArray(data.history)) {
          setHistory(data.history);
        }
        if (data.config) {
          setServerConfig(data.config);
        }
        if (data.error) {
          setStatusMessage((prev) => prev || { type: 'error', text: data.error! });
        }
      }
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: sanitizePushErrorMessage(err),
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadSystemData();
  }, []);

  const handleSubscribeThisDevice = async () => {
    setSubscribingDevice(true);
    setStatusMessage(null);
    try {
      const ok = await enablePushNotifications();
      await loadSystemData();
      if (ok) {
        setDeviceSubStatus((prev) => ({ ...prev, permission: 'granted', hasSubscription: true }));
        setStatusMessage({
          type: 'success',
          text: 'This device is now subscribed via OneSignal and saved to Supabase!',
        });
      } else {
        const initState = getOneSignalInitState();
        setStatusMessage({
          type: 'error',
          text: initState.initialized
            ? 'Please allow notifications in your browser prompt to subscribe this device.'
            : 'Push not ready, check network',
        });
      }
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: sanitizePushErrorMessage(err),
      });
    } finally {
      setSubscribingDevice(false);
    }
  };

  // Handle template selection in dropdown
  const handleTemplateSelect = (tmplId: string) => {
    setSelectedTemplateId(tmplId);
    if (!tmplId) {
      setTitle('');
      setMessage('');
      setImageUrl('');
      setTargetUrl('/markets');
      return;
    }
    const found = templates.find((t) => t.id === tmplId);
    if (found) {
      setTitle(found.title);
      setMessage(found.message);
      setAudience(found.defaultAudience);
      setTargetUrl(
        found.id === 'price_11'
          ? '/vendor/dashboard'
          : found.id === 'launch_01' || found.category === 'price_market' || found.id === 'launch_02'
          ? '/markets'
          : '/markets'
      );
      if (found.imageUrl) {
        setImageUrl(found.imageUrl);
      }
    }
  };

  // Immediate send
  const handleSendNow = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!title.trim() || !message.trim()) {
      setStatusMessage({ type: 'error', text: 'Please enter both a Title and Message.' });
      return;
    }

    setDispatching(true);
    setStatusMessage(null);
    try {
      const res = await sendCustomPushNotification({
        title: title.trim(),
        message: message.trim(),
        audience,
        imageUrl: imageUrl.trim() || undefined,
        templateId: selectedTemplateId || undefined,
        url: targetUrl,
      });

      if (res && res.ok) {
        const sentCount = Number(res.deliveredCount ?? (res.webPushSent || 0) + (res.onesignalSent || 0));
        setStatusMessage({
          type: 'success',
          text:
            sentCount > 0
              ? `Push sent successfully! Delivered to ${sentCount} subscribed device${sentCount === 1 ? '' : 's'} (taps open ${res.targetUrl || targetUrl}).`
              : `Push sent successfully! (0 subscribed devices registered yet — tap "Subscribe This Device" or allow notifications on your phone first).`,
        });
        await loadSystemData();
      } else {
        const rawErr = res?.error || 'Failed to dispatch notification.';
        const errText = typeof rawErr === 'string' ? rawErr : JSON.stringify(rawErr);
        setStatusMessage({
          type: 'error',
          text: sanitizePushErrorMessage(errText),
        });
      }
    } catch (err) {
      const errText = err instanceof Error ? err.message : typeof err === 'object' && err !== null ? JSON.stringify(err) : String(err);
      setStatusMessage({
        type: 'error',
        text: sanitizePushErrorMessage(errText),
      });
    } finally {
      setDispatching(false);
    }
  };

  // Schedule for later
  const handleScheduleForLater = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!title.trim() || !message.trim()) {
      setStatusMessage({ type: 'error', text: 'Please enter both a Title and Message.' });
      return;
    }
    if (!scheduleDateTime) {
      setStatusMessage({ type: 'error', text: 'Please select a scheduled Date and Time.' });
      return;
    }

    setDispatching(true);
    setStatusMessage(null);
    try {
      const res = await schedulePushNotification({
        title: title.trim(),
        message: message.trim(),
        audience,
        scheduledFor: new Date(scheduleDateTime).toISOString(),
        imageUrl: imageUrl.trim() || undefined,
        templateId: selectedTemplateId || undefined,
        url: targetUrl,
      });

      if (res.ok) {
        const alreadySent = res.record?.status === 'Sent';
        setStatusMessage({
          type: 'success',
          text: alreadySent
            ? `Scheduled time was immediate — dispatched now!`
            : `Push scheduled for ${new Date(scheduleDateTime).toLocaleString()} (taps open ${targetUrl}). Server will send automatically at that time!`,
        });
        setScheduleForLater(false);
        await loadSystemData();
      } else {
        setStatusMessage({
          type: 'error',
          text: sanitizePushErrorMessage(res.error || 'Failed to schedule push notification.'),
        });
      }
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: sanitizePushErrorMessage(err),
      });
    } finally {
      setDispatching(false);
    }
  };

  // Run Cron Check manually
  const handleTriggerCron = async () => {
    setCronRunning(true);
    try {
      const res = await triggerPushCronCheckApi();
      if (res.ok) {
        setStatusMessage({
          type: 'info',
          text: 'Cron check executed! Checked scheduled pushes and auto-dispatched any due alerts.',
        });
        await loadSystemData();
      } else {
        setStatusMessage({
          type: 'error',
          text: sanitizePushErrorMessage(res.error || 'Failed to run cron check.'),
        });
      }
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: sanitizePushErrorMessage(err),
      });
    } finally {
      setCronRunning(false);
    }
  };

  // Toggle category ON/OFF
  const handleCategoryToggle = async (cat: PushCategoryKey, currentAllEnabled: boolean) => {
    const nextState = !currentAllEnabled;
    setTemplates((prev) =>
      prev.map((t) => (t.category === cat ? { ...t, enabled: nextState } : t))
    );
    try {
      await updatePushTemplateApi({
        category: cat,
        enabled: nextState,
      });
    } catch {
      await loadSystemData();
    }
  };

  // Toggle single template ON/OFF
  const handleTemplateToggle = async (tmplId: string, currentEnabled: boolean) => {
    const nextState = !currentEnabled;
    setTemplates((prev) =>
      prev.map((t) => (t.id === tmplId ? { ...t, enabled: nextState } : t))
    );
    try {
      await updatePushTemplateApi({
        templateId: tmplId,
        enabled: nextState,
      });
    } catch {
      await loadSystemData();
    }
  };

  // Start inline editing
  const startEditTemplate = (tmpl: PushNotificationTemplate) => {
    setEditingTemplateId(tmpl.id);
    setEditTitle(tmpl.title);
    setEditMessage(tmpl.message);
    setEditAudience(tmpl.defaultAudience);
  };

  // Save template edit
  const handleSaveTemplateEdit = async (tmplId: string) => {
    if (!editTitle.trim() || !editMessage.trim()) return;
    setUpdatingTemplate(true);
    try {
      const res = await updatePushTemplateApi({
        templateId: tmplId,
        title: editTitle.trim(),
        message: editMessage.trim(),
        defaultAudience: editAudience,
      });
      if (res.ok && res.templates) {
        setTemplates(res.templates);
      }
      setEditingTemplateId(null);
    } catch {
      // ignore
    } finally {
      setUpdatingTemplate(false);
    }
  };

  // Load template into Manual Sender
  const loadTemplateIntoManualSender = (tmpl: PushNotificationTemplate) => {
    setSelectedTemplateId(tmpl.id);
    setTitle(tmpl.title);
    setMessage(tmpl.message);
    setAudience(tmpl.defaultAudience);
    setTargetUrl(tmpl.id === 'price_11' ? '/vendor/dashboard' : '/markets');
    if (tmpl.imageUrl) setImageUrl(tmpl.imageUrl);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setStatusMessage({
      type: 'info',
      text: `Loaded "${tmpl.title}" into the Manual Sender. Customize or send below!`,
    });
  };

  // History table actions: Duplicate, Resend, Delete
  const handleHistoryAction = async (
    action: 'duplicate' | 'resend' | 'delete',
    recordId: string
  ) => {
    try {
      const res = await historyPushActionApi({ action, recordId });
      if (res.ok) {
        if (action === 'resend') {
          setStatusMessage({ type: 'success', text: 'Push re-dispatched immediately to users!' });
        } else if (action === 'duplicate') {
          setStatusMessage({ type: 'info', text: 'Push duplicated into the scheduled queue!' });
        } else if (action === 'delete') {
          setStatusMessage({ type: 'info', text: 'Push record deleted.' });
        }
        await loadSystemData();
      } else {
        setStatusMessage({
          type: 'error',
          text: sanitizePushErrorMessage(res.error || 'Failed to run action.'),
        });
      }
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: sanitizePushErrorMessage(err),
      });
    }
  };

  // Filtered templates
  const filteredTemplates = useMemo(() => {
    if (activeCategoryTab === 'all') return templates;
    return templates.filter((t) => t.category === activeCategoryTab);
  }, [templates, activeCategoryTab]);

  return (
    <div className="space-y-6 pt-3">
      {/* Status banner */}
      {statusMessage && (
        <div
          role="alert"
          className={`rounded-xl border p-3.5 text-xs font-bold flex items-center justify-between gap-2 shadow-sm ${
            statusMessage.type === 'success'
              ? 'border-[#25D366] bg-[#25D366]/10 text-[#14532D] dark:text-[#25D366]'
              : statusMessage.type === 'error'
              ? 'border-[#DC2626] bg-[#DC2626]/10 text-[#DC2626]'
              : 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#8A6213] dark:text-[#D4AF37]'
          }`}
        >
          <div className="flex items-center gap-2">
            <Check className="h-4 w-4 shrink-0" />
            <span>{statusMessage.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            className="text-[11px] underline cursor-pointer ml-3 opacity-80 hover:opacity-100"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* =========================================================================
          PART 1: MANUAL SENDER ("Send Custom Push To All Users") + PHONE PREVIEW
          ========================================================================= */}
      <Card
        id="card-send-custom-push"
        className="p-4 sm:p-6 space-y-5 border-2 border-[#D4AF37] bg-[#FFFFFF] dark:bg-[#0A0A0A] shadow-md"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E5E5E5] dark:border-[#262626]">
          <div>
            <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-[#D4AF37]/15 text-[#8A6213] dark:text-[#D4AF37] mb-1">
              <Megaphone className="h-3 w-3" />
              <span>Manual Push Dispatcher</span>
            </div>
            <h2 className="text-xl font-black text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-2">
              Send Custom Push To All Users
            </h2>
            <p className="text-xs text-[#555555] dark:text-[#CCCCCC] mt-0.5">
              Broadcast outside-app notifications directly to buyers, vendors, or state-specific audiences via OneSignal &amp; Web Push.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-extrabold ${
                (serverConfig.webPushSubscriberCount || 0) > 0
                  ? 'bg-[#15803D]/10 text-[#15803D] dark:text-[#25D366] border border-[#25D366]/40'
                  : 'bg-[#D4AF37]/15 text-[#8A6213] dark:text-[#D4AF37]'
              }`}
            >
              <span className="h-2 w-2 rounded-full bg-current animate-pulse" />
              <span>
                Web Push Subscribers: {serverConfig.webPushSubscriberCount ?? serverConfig.registeredCount ?? 0}
              </span>
            </span>

            {deviceSubStatus.supported &&
            (!deviceSubStatus.hasSubscription ||
              (serverConfig.webPushSubscriberCount ?? serverConfig.registeredCount ?? 0) === 0) ? (
              <button
                type="button"
                disabled={subscribingDevice}
                onClick={() => void handleSubscribeThisDevice()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-extrabold bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#C29B27] cursor-pointer"
              >
                <Bell className="h-3 w-3" />
                <span>{subscribingDevice ? 'Subscribing...' : 'Subscribe This Device'}</span>
              </button>
            ) : deviceSubStatus.hasSubscription ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-extrabold bg-[#25D366]/15 text-[#15803D] dark:text-[#25D366]">
                <Check className="h-3 w-3" />
                <span>This Device Subscribed</span>
              </span>
            ) : null}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Form: 7 Cols */}
          <div className="lg:col-span-7 space-y-4">
            {/* Template Dropdown */}
            <div className="space-y-1.5">
              <label className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center justify-between">
                <span>Select Preloaded Template (Optional)</span>
                <span className="text-[10px] text-[#888888]">{templates.length} Preloaded</span>
              </label>
              <select
                value={selectedTemplateId}
                onChange={(e) => handleTemplateSelect(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-[#D4AF37]/40 bg-[#FFFDF7] dark:bg-[#141414] text-xs font-semibold text-[#0A0A0A] dark:text-[#FFFFFF] focus:outline-none focus:ring-2 focus:ring-[#D4AF37] cursor-pointer"
              >
                <option value="">-- Write Custom Push Message --</option>
                <optgroup label="A. LAUNCH">
                  {templates
                    .filter((t) => t.category === 'launch')
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.number}) {t.title}
                      </option>
                    ))}
                </optgroup>
                <optgroup label="B. WELCOME & ENGAGEMENT">
                  {templates
                    .filter((t) => t.category === 'welcome')
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.number}) {t.title}
                      </option>
                    ))}
                </optgroup>
                <optgroup label="C. PRICE & MARKET">
                  {templates
                    .filter((t) => t.category === 'price_market')
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.number}) {t.title}
                      </option>
                    ))}
                </optgroup>
                <optgroup label="D. FESTIVE (Yearly 7:00 AM)">
                  {templates
                    .filter((t) => t.category === 'festive')
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.number}) {t.title}
                      </option>
                    ))}
                </optgroup>
              </select>
            </div>

            {/* Title Input */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                  Notification Title <span className="text-[#DC2626]">*</span>
                </label>
                <span className="text-[10px] font-mono text-[#888888]">{title.length} / 140</span>
              </div>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={140}
                placeholder="e.g. EGO OLE Has Arrived! 📱"
                className="text-xs font-bold"
              />
            </div>

            {/* Message Textarea */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                  Notification Message <span className="text-[#DC2626]">*</span>
                </label>
                <span className="text-[10px] font-mono text-[#888888]">{message.length} / 500</span>
              </div>
              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                maxLength={500}
                rows={4}
                placeholder="Write your push notification message in friendly Nigerian English..."
                className="w-full p-3 rounded-lg border border-[#E5E5E5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#121212] text-xs text-[#0A0A0A] dark:text-[#FFFFFF] focus:outline-none focus:ring-2 focus:ring-[#D4AF37] resize-y"
              />
            </div>

            {/* Target Audience + Tap Target Page + Optional Image URL */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5 text-[#D4AF37]" />
                  <span>Target Audience</span>
                </label>
                <select
                  value={audience}
                  onChange={(e) => setAudience(e.target.value as PushAudience)}
                  className="w-full h-10 px-3 rounded-lg border border-[#E5E5E5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#121212] text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]"
                >
                  {PUSH_AUDIENCE_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-1.5">
                  <ExternalLink className="h-3.5 w-3.5 text-[#D4AF37]" />
                  <span>Page Opened On Tap</span>
                </label>
                <select
                  value={targetUrl}
                  onChange={(e) => setTargetUrl(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-[#E5E5E5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#121212] text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]"
                >
                  {PUSH_TARGET_PAGE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Optional Image URL */}
              <div className="space-y-1.5">
                <label className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-1.5">
                  <ImageIcon className="h-3.5 w-3.5 text-[#D4AF37]" />
                  <span>Image URL (Optional)</span>
                </label>
                <Input
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  placeholder="https://... (Optional banner photo)"
                  className="text-xs font-mono"
                />
              </div>
            </div>

            {/* Schedule Later Picker Collapsible */}
            {scheduleForLater && (
              <div className="p-3.5 rounded-xl border border-[#D4AF37]/50 bg-[#FFFDF7] dark:bg-[#16140D] space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-extrabold text-[#8A6213] dark:text-[#D4AF37] flex items-center gap-1.5">
                    <Calendar className="h-4 w-4" />
                    <span>Select Dispatch Date &amp; Time</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setScheduleForLater(false)}
                    className="text-[10px] text-[#DC2626] font-bold hover:underline"
                  >
                    Cancel Schedule
                  </button>
                </div>
                <Input
                  type="datetime-local"
                  value={scheduleDateTime}
                  onChange={(e) => setScheduleDateTime(e.target.value)}
                  className="text-xs font-bold"
                />
                <p className="text-[10px] text-[#666666] dark:text-[#AAAAAA]">
                  Real-time scheduler checks every 15 seconds (and arms an exact timer) to dispatch real Web Push alerts at the selected Date &amp; Time.
                </p>
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Button
                type="button"
                disabled={dispatching}
                onClick={() => void handleSendNow()}
                className="h-11 px-6 font-extrabold bg-[#D4AF37] hover:bg-[#C29B27] text-[#0A0A0A] shadow-md hover:scale-[1.01] transition-transform"
              >
                <Send className="h-4 w-4 mr-1.5" />
                <span>{dispatching && !scheduleForLater ? 'Dispatching Push...' : 'Send Now'}</span>
              </Button>

              <Button
                type="button"
                variant="outline"
                disabled={dispatching}
                onClick={() => {
                  if (!scheduleForLater) {
                    setScheduleForLater(true);
                  } else {
                    void handleScheduleForLater();
                  }
                }}
                className="h-11 px-5 font-bold border-[#D4AF37] text-[#0A0A0A] dark:text-[#FFFFFF] hover:bg-[#D4AF37]/10"
              >
                <Calendar className="h-4 w-4 mr-1.5 text-[#D4AF37]" />
                <span>
                  {scheduleForLater
                    ? dispatching
                      ? 'Scheduling...'
                      : 'Confirm Schedule For Later'
                    : 'Schedule For Later - Date & Time'}
                </span>
              </Button>
            </div>
          </div>

          {/* Right Preview: 5 Cols (Realistic Phone Mockup) */}
          <div className="lg:col-span-5 flex flex-col items-center">
            <div className="w-full flex items-center justify-between pb-2 text-xs font-extrabold uppercase tracking-wide text-[#8A6213] dark:text-[#D4AF37]">
              <span className="flex items-center gap-1.5">
                <Smartphone className="h-4 w-4" />
                <span>Live Phone Preview</span>
              </span>
              <span className="text-[10px] font-mono text-[#888888]">
                Audience: {PUSH_AUDIENCE_OPTIONS.find((o) => o.id === audience)?.label || 'All'}
              </span>
            </div>

            {/* Phone Screen Mockup */}
            <div className="w-full max-w-[320px] rounded-[32px] border-4 border-[#222222] bg-[#0F0F0F] text-[#FFFFFF] shadow-2xl overflow-hidden p-3 pt-2">
              {/* Phone Speaker & Camera Notch */}
              <div className="flex items-center justify-between px-3 pt-1 pb-3 text-[10px] text-[#A3A3A3]">
                <span className="font-bold">9:41</span>
                <div className="h-3.5 w-16 bg-[#222222] rounded-full mx-auto" />
                <div className="flex items-center gap-1">
                  <Wifi className="h-3 w-3" />
                  <span className="text-[9px]">5G</span>
                </div>
              </div>

              {/* Notification Banner Container */}
              <div className="space-y-2 mt-1">
                <div className="rounded-2xl bg-[#1F1F1F]/90 backdrop-blur-md border border-[#333333] p-3 shadow-lg space-y-2 transition-all">
                  {/* Notification App Header */}
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <div className="h-5 w-5 rounded-full border border-[#D4AF37] bg-[#0A0A0A] flex items-center justify-center p-0.5">
                        <img
                          src="/my-uploaded-logo.png"
                          alt="Logo"
                          className="h-full w-full object-contain"
                          onError={(e) => {
                            (e.currentTarget as HTMLElement).style.display = 'none';
                          }}
                        />
                      </div>
                      <span className="text-[11px] font-black tracking-tight text-[#D4AF37]">
                        EGO OLE
                      </span>
                      <span className="text-[9px] text-[#888888]">• now</span>
                    </div>

                    <span className="text-[9px] font-bold text-[#A3A3A3] uppercase tracking-wider bg-[#2B2B2B] px-1.5 py-0.5 rounded">
                      {audience}
                    </span>
                  </div>

                  {/* Notification Title & Body */}
                  <div className="space-y-1">
                    <p className="text-xs font-black text-[#FFFFFF] leading-snug">
                      {title.trim() || 'Notification Title'}
                    </p>
                    <p className="text-[11px] text-[#CCCCCC] leading-relaxed line-clamp-3">
                      {message.trim() || 'Your notification alert will appear in the phone bar like this.'}
                    </p>
                  </div>

                  {/* Optional Image attachment preview */}
                  {imageUrl.trim() && (
                    <div className="rounded-lg overflow-hidden border border-[#333333] max-h-32 bg-[#0A0A0A]">
                      <img
                        src={imageUrl.trim()}
                        alt="Push Attachment"
                        className="w-full h-28 object-cover"
                        onError={(e) => {
                          (e.currentTarget as HTMLElement).style.display = 'none';
                        }}
                      />
                    </div>
                  )}

                  {/* Action footer */}
                  <div className="pt-1 flex items-center justify-between text-[9px] text-[#888888] border-t border-[#2D2D2D]">
                    <span>Tap opens {targetUrl}</span>
                    <span className="text-[#D4AF37] font-bold">www.egooleapp.com.ng</span>
                  </div>
                </div>

                <div className="text-center pt-6 pb-2 text-[10px] text-[#666666]">
                  <span>Live lock screen preview (sends real Web Push)</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </Card>

      {/* =========================================================================
          PART 2: AUTOMATED SYSTEM (21 PRELOADED MESSAGES & SCHEDULED CRON)
          ========================================================================= */}
      <Card
        id="card-automated-push-system"
        className="p-4 sm:p-6 space-y-5 border-2 border-[#D4AF37] bg-[#FFFFFF] dark:bg-[#0A0A0A] shadow-md"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E5E5E5] dark:border-[#262626]">
          <div>
            <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-[#25D366]/15 text-[#15803D] dark:text-[#25D366] mb-1">
              <Clock className="h-3 w-3" />
              <span>Real-Time Push Scheduler (15s Check)</span>
            </div>
            <h2 className="text-xl font-black text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-2">
              Automated Push System (All 21 Preloaded Messages)
            </h2>
            <p className="text-xs text-[#555555] dark:text-[#CCCCCC] mt-0.5">
              Auto-checks every 15 seconds and dispatches scheduled alerts, market-day alerts, and festive messages to all subscribed phones via Web Push (+ OneSignal if configured).
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={cronRunning}
              onClick={() => void handleTriggerCron()}
              className="h-9 px-3 text-xs font-bold border-[#333333] hover:border-[#D4AF37]"
            >
              <Play className={`h-3.5 w-3.5 mr-1 text-[#D4AF37] ${cronRunning ? 'animate-spin' : ''}`} />
              <span>{cronRunning ? 'Checking...' : 'Run Cron Check Now'}</span>
            </Button>
          </div>
        </div>

        {/* Category Tabs */}
        <div className="flex flex-wrap items-center gap-2 border-b border-[#E5E5E5] dark:border-[#262626] pb-3">
          {(
            [
              { id: 'all', label: `All Messages (${templates.length})` },
              { id: 'launch', label: 'A. Launch (3)' },
              { id: 'welcome', label: 'B. Welcome & Engagement (3)' },
              { id: 'price_market', label: 'C. Price & Market (5)' },
              { id: 'festive', label: 'D. Festive (10 Yearly)' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveCategoryTab(tab.id as any)}
              className={`h-9 px-3.5 rounded-lg text-xs font-extrabold cursor-pointer transition-colors ${
                activeCategoryTab === tab.id
                  ? 'bg-[#D4AF37] text-[#0A0A0A] shadow-sm'
                  : 'bg-[#F5F5F5] dark:bg-[#1A1A1A] text-[#555555] dark:text-[#AAAAAA] hover:text-[#0A0A0A] dark:hover:text-[#FFFFFF]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Category Batch Toggles */}
        {activeCategoryTab !== 'all' && (
          <div className="flex items-center justify-between p-3 rounded-xl bg-[#F8F8F8] dark:bg-[#141414] border border-[#E5E5E5] dark:border-[#262626]">
            <div>
              <p className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                Master Category Switch: {activeCategoryTab.toUpperCase()}
              </p>
              <p className="text-[11px] text-[#666666] dark:text-[#999999]">
                Turn ON or OFF all messages inside this category together with one click.
              </p>
            </div>
            {(() => {
              const catTemplates = templates.filter((t) => t.category === activeCategoryTab);
              const allEnabled = catTemplates.every((t) => t.enabled);
              return (
                <button
                  type="button"
                  onClick={() => void handleCategoryToggle(activeCategoryTab, allEnabled)}
                  className={`h-8 px-3 rounded-lg text-xs font-extrabold cursor-pointer transition-colors ${
                    allEnabled
                      ? 'bg-[#25D366] text-[#FFFFFF]'
                      : 'bg-[#CCCCCC] dark:bg-[#333333] text-[#555555] dark:text-[#AAAAAA]'
                  }`}
                >
                  {allEnabled ? 'Category ON' : 'Category OFF'}
                </button>
              );
            })()}
          </div>
        )}

        {/* Templates Grid / Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredTemplates.map((tmpl) => {
            const isEditing = editingTemplateId === tmpl.id;
            return (
              <div
                key={tmpl.id}
                className={`rounded-2xl border p-4 space-y-3 transition-all ${
                  tmpl.enabled
                    ? 'border-[#D4AF37]/50 bg-[#FFFDF8] dark:bg-[#12110D]'
                    : 'border-[#E5E5E5] dark:border-[#262626] bg-[#FAFAFA] dark:bg-[#121212] opacity-75'
                }`}
              >
                {/* Header: Number, Title & Toggle Switch */}
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="inline-flex items-center justify-center h-5 w-5 rounded-full bg-[#D4AF37] text-[#0A0A0A] font-black text-[11px]">
                        {tmpl.number}
                      </span>
                      <span className="text-[10px] font-black uppercase tracking-wider text-[#8A6213] dark:text-[#D4AF37] bg-[#D4AF37]/15 px-2 py-0.5 rounded">
                        {tmpl.categoryLabel}
                      </span>
                      <span className="text-[10px] font-bold text-[#555555] dark:text-[#AAAAAA] bg-[#EEEEEE] dark:bg-[#222222] px-2 py-0.5 rounded">
                        {tmpl.triggerLabel}
                      </span>
                    </div>

                    {!isEditing ? (
                      <h3 className="text-sm font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] leading-snug pt-0.5">
                        {tmpl.title}
                      </h3>
                    ) : (
                      <Input
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        className="text-xs font-bold mt-1"
                        placeholder="Notification title..."
                      />
                    )}
                  </div>

                  {/* Individual ON / OFF Toggle Switch */}
                  <button
                    type="button"
                    role="switch"
                    aria-checked={tmpl.enabled}
                    onClick={() => void handleTemplateToggle(tmpl.id, tmpl.enabled)}
                    className={`h-7 px-2.5 rounded-lg text-[11px] font-extrabold cursor-pointer shrink-0 transition-colors ${
                      tmpl.enabled
                        ? 'bg-[#25D366] text-[#FFFFFF]'
                        : 'bg-[#CCCCCC] dark:bg-[#333333] text-[#555555] dark:text-[#888888]'
                    }`}
                  >
                    {tmpl.enabled ? 'ON' : 'OFF'}
                  </button>
                </div>

                {/* Message Body or Textarea */}
                {!isEditing ? (
                  <p className="text-xs text-[#333333] dark:text-[#DDDDDD] bg-[#FFFFFF] dark:bg-[#1A1A1A] p-2.5 rounded-xl border border-[#E5E5E5] dark:border-[#2D2D2D] leading-relaxed">
                    {tmpl.message}
                  </p>
                ) : (
                  <div className="space-y-2">
                    <textarea
                      value={editMessage}
                      onChange={(e) => setEditMessage(e.target.value)}
                      rows={3}
                      className="w-full p-2.5 rounded-xl border border-[#D4AF37] bg-[#FFFFFF] dark:bg-[#1A1A1A] text-xs text-[#0A0A0A] dark:text-[#FFFFFF]"
                      placeholder="Notification message..."
                    />
                    <div className="flex items-center gap-2">
                      <label className="text-[10px] font-bold text-[#555555]">Audience:</label>
                      <select
                        value={editAudience}
                        onChange={(e) => setEditAudience(e.target.value as PushAudience)}
                        className="h-7 px-2 text-[11px] rounded border bg-[#FFFFFF] dark:bg-[#141414]"
                      >
                        {PUSH_AUDIENCE_OPTIONS.map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}

                {/* Footer Controls: Target Audience, Schedule hint, Edit, and Load into Manual Sender */}
                <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#EAEAEA] dark:border-[#262626] text-[11px]">
                  <span className="text-[10px] font-bold text-[#666666] dark:text-[#AAAAAA]">
                    Audience: <strong className="text-[#0A0A0A] dark:text-[#FFFFFF] capitalize">{tmpl.defaultAudience}</strong>
                  </span>

                  <div className="flex items-center gap-2">
                    {!isEditing ? (
                      <>
                        <button
                          type="button"
                          onClick={() => startEditTemplate(tmpl)}
                          className="font-bold text-[#8A6213] dark:text-[#D4AF37] hover:underline cursor-pointer"
                        >
                          Edit Text
                        </button>
                        <span className="text-[#999999]">•</span>
                        <button
                          type="button"
                          onClick={() => loadTemplateIntoManualSender(tmpl)}
                          className="font-bold text-[#25D366] hover:underline cursor-pointer"
                        >
                          Send Now
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={updatingTemplate}
                          onClick={() => setEditingTemplateId(null)}
                          className="font-bold text-[#888888] hover:underline cursor-pointer"
                        >
                          Cancel
                        </button>
                        <Button
                          size="sm"
                          disabled={updatingTemplate}
                          onClick={() => void handleSaveTemplateEdit(tmpl.id)}
                          className="h-6 px-2.5 text-[10px] font-extrabold bg-[#D4AF37] text-[#0A0A0A]"
                        >
                          Save
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      {/* =========================================================================
          PART 3: HISTORY LOG TABLE (Sent / Scheduled / Failed)
          ========================================================================= */}
      <Card
        id="card-push-history-log"
        className="p-4 sm:p-6 space-y-4 border-2 border-[#D4AF37] bg-[#FFFFFF] dark:bg-[#0A0A0A] shadow-md"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E5E5E5] dark:border-[#262626]">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider bg-[#333333]/15 text-[#333333] dark:text-[#CCCCCC] mb-1">
              <Layers className="h-3 w-3" />
              <span>Broadcast &amp; Automation History</span>
            </div>
            <h2 className="text-xl font-black text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-2">
              Push Notification History Log ({history.length})
            </h2>
            <p className="text-xs text-[#555555] dark:text-[#CCCCCC] mt-0.5">
              Live delivery stats, open rates, and actions (Duplicate, Resend, or Delete) for manual broadcasts and automated cron triggers.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void loadSystemData()}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-[#333333] text-xs font-bold hover:border-[#D4AF37] cursor-pointer shrink-0"
          >
            <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh Log</span>
          </button>
        </div>

        {history.length === 0 ? (
          <div className="text-center py-10 text-xs text-[#777777]">
            No push notifications sent or scheduled yet. Use the Manual Sender above or wait for the next automated cron trigger.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E5E5E5] dark:border-[#262626] text-[#555555] dark:text-[#AAAAAA]">
                  <th className="py-2.5 pr-3 font-extrabold">Title &amp; Message</th>
                  <th className="py-2.5 pr-3 font-extrabold">Audience</th>
                  <th className="py-2.5 pr-3 font-extrabold">Status</th>
                  <th className="py-2.5 pr-3 font-extrabold">Sent At / Scheduled</th>
                  <th className="py-2.5 pr-3 font-extrabold text-right">Open Rate</th>
                  <th className="py-2.5 font-extrabold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E5E5] dark:divide-[#262626]">
                {history.map((record) => (
                  <tr
                    key={record.id}
                    className="hover:bg-[#F9F9F9] dark:hover:bg-[#151515] transition-colors"
                  >
                    {/* Message & Title */}
                    <td className="py-3 pr-3 max-w-sm">
                      <p className="font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] line-clamp-1">
                        {record.title}
                      </p>
                      <p className="text-[11px] text-[#555555] dark:text-[#AAAAAA] line-clamp-2 mt-0.5">
                        {record.message}
                      </p>
                      {record.deliveredCount !== undefined && record.deliveredCount > 0 && (
                        <span className="text-[10px] text-[#25D366] font-bold mt-0.5 inline-block">
                          Delivered to {record.deliveredCount} device{record.deliveredCount === 1 ? '' : 's'}
                        </span>
                      )}
                    </td>

                    {/* Audience */}
                    <td className="py-3 pr-3 whitespace-nowrap">
                      <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-[#F0F0F0] dark:bg-[#1E1E1E] text-[#0A0A0A] dark:text-[#FFFFFF]">
                        {record.audience}
                      </span>
                    </td>

                    {/* Status badge */}
                    <td className="py-3 pr-3 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                          record.status === 'Sent'
                            ? 'bg-[#25D366]/15 text-[#15803D] dark:text-[#25D366]'
                            : record.status === 'Scheduled'
                            ? 'bg-[#3B82F6]/15 text-[#2563EB] dark:text-[#60A5FA]'
                            : 'bg-[#DC2626]/15 text-[#DC2626]'
                        }`}
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-current" />
                        <span>{record.status}</span>
                      </span>
                    </td>

                    {/* Sent At / Scheduled For */}
                    <td className="py-3 pr-3 whitespace-nowrap font-mono text-[11px] text-[#555555] dark:text-[#AAAAAA]">
                      {record.status === 'Scheduled'
                        ? new Date(record.scheduledFor).toLocaleString([], {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : record.sentAt
                        ? new Date(record.sentAt).toLocaleString([], {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : new Date(record.createdAt).toLocaleString([], {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                    </td>

                    {/* Open Rate */}
                    <td className="py-3 pr-3 text-right whitespace-nowrap font-mono font-black text-xs tabular-nums text-[#8A6213] dark:text-[#D4AF37]">
                      {record.openRate || '—'}
                    </td>

                    {/* Actions: Duplicate, Resend, Delete */}
                    <td className="py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          title="Duplicate Push"
                          onClick={() => void handleHistoryAction('duplicate', record.id)}
                          className="p-1 rounded hover:bg-[#EAEAEA] dark:hover:bg-[#262626] text-[#555555] dark:text-[#AAAAAA] hover:text-[#0A0A0A] dark:hover:text-[#FFFFFF] cursor-pointer"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Resend Push Now"
                          onClick={() => void handleHistoryAction('resend', record.id)}
                          className="p-1 rounded hover:bg-[#EAEAEA] dark:hover:bg-[#262626] text-[#15803D] dark:text-[#25D366] cursor-pointer"
                        >
                          <Repeat className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Delete Record"
                          onClick={() => void handleHistoryAction('delete', record.id)}
                          className="p-1 rounded hover:bg-[#DC2626]/10 text-[#DC2626] cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
};
