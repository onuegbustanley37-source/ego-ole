import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Calendar,
  Check,
  Clock,
  Copy,
  ExternalLink,
  Image as ImageIcon,
  Layers,
  Megaphone,
  Moon,
  Pencil,
  Play,
  Power,
  RefreshCw,
  Repeat,
  Send,
  Smartphone,
  Sun,
  Sunset,
  Trash2,
  Users,
  Wifi,
  XCircle,
} from 'lucide-react';
import {
  audienceToStateLabel,
  type AutoPushSettings,
  DEFAULT_AUTO_PUSH_SETTINGS,
  PUSH_AUDIENCE_OPTIONS,
  PUSH_REPEAT_OPTIONS,
  PUSH_TARGET_STATE_OPTIONS,
  PushAudience,
  PushCategoryKey,
  PushNotificationTemplate,
  PushRepeatFrequency,
  renderPushTemplateText,
  ScheduledPushRecord,
} from '../data/pushTemplates';
import {
  cancelScheduledPushApi,
  clearPushLogsApi,
  fetchAutoPushSettings,
  fetchPushSystemData,
  getOneSignalInitState,
  getThisDevicePushStatus,
  historyPushActionApi,
  PublicPushConfig,
  sanitizePushErrorMessage,
  saveAutoPushSettings,
  schedulePushNotification,
  sendCustomPushNotification,
  triggerPushCronCheckApi,
  updatePushTemplateApi,
  updateScheduledPushApi,
} from '../lib/pushNotifications';
import { useMarket } from '../context/MarketContext';
import { Button } from './ui/button';
import { Card } from './ui/card';
import { Input } from './ui/input';

const PUSH_TARGET_PAGE_OPTIONS = [
  { value: '/markets', label: 'Markets Page (/markets)' },
  { value: '/prices', label: 'Market Prices (/prices)' },
  { value: '/stalls', label: 'Verified Stalls (/stalls)' },
  { value: '/vendor/dashboard', label: 'Vendor Dashboard (/vendor/dashboard)' },
  { value: '/', label: 'Home Page (/)' },
];

const CATEGORY_TABS: Array<{ id: 'all' | PushCategoryKey; label: string }> = [
  { id: 'all', label: 'All (31)' },
  { id: 'launch_daily', label: 'A. Launch / Daily (2)' },
  { id: 'products_prices', label: 'B. Products & Prices (10)' },
  { id: 'delivery_orders', label: 'C. Delivery & Orders (6)' },
  { id: 'services_system', label: 'D. Services & System (3)' },
  { id: 'christmas_seasonal', label: 'E. Christmas & Seasonal (10)' },
];

function getDefaultDateTimeParts(): { date: string; time: string } {
  const d = new Date(Date.now() + 60 * 60 * 1000);
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  const iso = local.toISOString();
  return { date: iso.slice(0, 10), time: iso.slice(11, 16) };
}

function isoToLocalDateTimeParts(isoStr?: string): { date: string; time: string } {
  const d = isoStr ? new Date(isoStr) : new Date(Date.now() + 60 * 60 * 1000);
  if (Number.isNaN(d.getTime())) return getDefaultDateTimeParts();
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  const iso = local.toISOString();
  return { date: iso.slice(0, 10), time: iso.slice(11, 16) };
}

export interface AdminCustomPushSystemProps {
  onHistoryCountChange?: (count: number) => void;
}

export const AdminCustomPushSystem: React.FC<AdminCustomPushSystemProps> = ({
  onHistoryCountChange,
}) => {
  const { enablePushNotifications } = useMarket();
  const [templates, setTemplates] = useState<PushNotificationTemplate[]>([]);
  const [scheduled, setScheduled] = useState<ScheduledPushRecord[]>([]);
  const [history, setHistory] = useState<ScheduledPushRecord[]>([]);
  const [clearConfirmMode, setClearConfirmMode] = useState<'failed' | 'all' | null>(null);
  const [clearBusy, setClearBusy] = useState<boolean>(false);

  useEffect(() => {
    onHistoryCountChange?.(history.length);
  }, [history.length, onHistoryCountChange]);
  const [serverConfig, setServerConfig] = useState<PublicPushConfig>({
    configured: false,
    appId: '',
    pushEnabled: true,
    pushProvider: 'onesignal',
    onesignalAppId: '999470f4-2962-496c-b7d6-7bf3ccd5b6fc',
    vapidPublicKey: '',
    fcmVapidKey: '',
    hasOneSignalRestApiKey: false,
    serverReachable: false,
    registeredCount: 0,
    webPushSubscriberCount: 0,
    vapidReady: true,
  });
  const [testingRealPush, setTestingRealPush] = useState<boolean>(false);
  const [hasLoadedPushStatus, setHasLoadedPushStatus] = useState<boolean>(false);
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
  const [varVendorName, setVarVendorName] = useState<string>('');
  const [varProductName, setVarProductName] = useState<string>('');
  const [varMarketName, setVarMarketName] = useState<string>('');
  const [varMarketType, setVarMarketType] = useState<'Online' | 'Physical Market'>('Online');
  const [varMarketLocation, setVarMarketLocation] = useState<string>('');
  const [varPrice, setVarPrice] = useState<string>('');
  const [targetUrl, setTargetUrl] = useState<string>('/markets');
  const [imageUrl, setImageUrl] = useState<string>('');

  // Auto Push Control Panel State (Part 5)
  const [autoSettings, setAutoSettings] = useState<AutoPushSettings>({
    ...DEFAULT_AUTO_PUSH_SETTINGS,
  });
  const [savingAutoSettings, setSavingAutoSettings] = useState<boolean>(false);
  const [autoSettingsSavedMsg, setAutoSettingsSavedMsg] = useState<string | null>(null);

  // Dedicated Scheduled Push Form State (Part 3 + Part 4)
  const initialDt = useMemo(() => getDefaultDateTimeParts(), []);
  const [editingScheduleId, setEditingScheduleId] = useState<string | null>(null);
  const [schedTemplateId, setSchedTemplateId] = useState<string>('tpl_01');
  const [schedTitle, setSchedTitle] = useState<string>('');
  const [schedMessage, setSchedMessage] = useState<string>('');
  const [schedAudience, setSchedAudience] = useState<PushAudience>('all');
  const [schedVendorName, setSchedVendorName] = useState<string>('');
  const [schedProductName, setSchedProductName] = useState<string>('');
  const [schedDate, setSchedDate] = useState<string>(initialDt.date);
  const [schedTime, setSchedTime] = useState<string>(initialDt.time);
  const [schedRepeat, setSchedRepeat] = useState<PushRepeatFrequency>('once');
  const [schedTargetUrl, setSchedTargetUrl] = useState<string>('/markets');
  const [schedBusy, setSchedBusy] = useState<boolean>(false);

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

  const loadSystemData = async () => {
    setLoading(true);
    try {
      const [data, devStatus, savedAuto] = await Promise.all([
        fetchPushSystemData(),
        getThisDevicePushStatus(),
        fetchAutoPushSettings().catch(() => ({ ...DEFAULT_AUTO_PUSH_SETTINGS })),
      ]);
      if (savedAuto) {
        setAutoSettings(savedAuto);
      }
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
            const first = data.templates.find((t) => t.id === 'tpl_01') || data.templates[0];
            if (first) {
              setSelectedTemplateId(first.id);
              setTitle(first.title);
              setMessage(first.message);
              setAudience(first.defaultAudience);
            }
          }
          if (data.templates.length > 0 && !schedTitle && !schedMessage) {
            const firstSch =
              data.templates.find((t) => t.id === schedTemplateId) || data.templates[0];
            if (firstSch) {
              setSchedTemplateId(firstSch.id);
              setSchedTitle(firstSch.title);
              setSchedMessage(firstSch.message);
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
        if (data.error && (!data.config?.hasOneSignalRestApiKey || data.config?.onesignalKeyVerified === false)) {
          setStatusMessage({ type: 'error', text: data.error });
        }
      } else {
        setStatusMessage({
          type: 'error',
          text: 'Server push config endpoint did not respond.',
        });
      }
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: sanitizePushErrorMessage(err),
      });
    } finally {
      setHasLoadedPushStatus(true);
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadSystemData();
  }, []);

  const isPushConnected = Boolean(
    hasLoadedPushStatus &&
      serverConfig.pushEnabled !== false &&
      (serverConfig.configured === true || serverConfig.hasOneSignalRestApiKey) &&
      serverConfig.onesignalKeyVerified !== false
  );

  const pushDisconnectReason = useMemo(() => {
    if (isPushConnected) return '';
    if (serverConfig.routeError) {
      return `Route/Endpoint error: ${serverConfig.routeError}.`;
    }
    if (serverConfig.serverReachable === false && !serverConfig.hasOneSignalRestApiKey && !serverConfig.configured) {
      return 'Route/Endpoint error: /api/push/public-config did not return valid JSON.';
    }
    if (serverConfig.onesignalStatusMessage && serverConfig.onesignalKeyVerified === false) {
      return serverConfig.onesignalStatusMessage;
    }
    if (!serverConfig.onesignalAppId && !serverConfig.appId) {
      return 'ENV_VAR_MISSING: Set ONESIGNAL_APP_ID / VITE_ONESIGNAL_APP_ID in Settings > Secrets or Vercel Environment Variables.';
    }
    if (!serverConfig.hasOneSignalRestApiKey && !serverConfig.configured) {
      return 'ENV_VAR_MISSING: Set ONESIGNAL_REST_API_KEY in Settings > Secrets or Vercel Environment Variables.';
    }
    if (serverConfig.onesignalKeyVerified === false) {
      return 'KEY_VERIFICATION_FAILED: OneSignal rejected the configured REST API key for this App ID.';
    }
    if (serverConfig.pushEnabled === false) {
      return 'Push notifications are currently disabled in server push settings.';
    }
    return serverConfig.onesignalStatusMessage || 'Push notification service is not connected.';
  }, [serverConfig, isPushConnected]);

  const handleSendRealTestPush = async () => {
    if (!isPushConnected) return;
    setTestingRealPush(true);
    setStatusMessage(null);
    try {
      const res = await sendCustomPushNotification({
        title: 'EGO OLE? - Push Connection Verified!',
        message: 'Live push test delivered via OneSignal. Your Auto Push and Broadcast alerts are active.',
        audience: 'all',
        url: '/markets',
      });
      if (res.ok) {
        const count = Number(res.deliveredCount ?? res.onesignalSent ?? 0);
        setStatusMessage({
          type: 'success',
          text: `Test push sent via OneSignal (${count} subscribed recipient${count === 1 ? '' : 's'} reached).`,
        });
        await loadSystemData();
      } else {
        setStatusMessage({
          type: 'error',
          text: sanitizePushErrorMessage(res.error || 'OneSignal test push failed.'),
        });
      }
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: sanitizePushErrorMessage(err),
      });
    } finally {
      setTestingRealPush(false);
    }
  };

  // Rendered preview for Manual Sender
  const manualStateLabel = audienceToStateLabel(audience);
  const renderedManualTitle = useMemo(
    () =>
      renderPushTemplateText(title, {
        state: manualStateLabel,
        vendorName: varVendorName,
        productName: varProductName,
        marketName: varMarketName,
        marketType: varMarketType,
        marketLocation: varMarketLocation,
        price: varPrice,
      }),
    [title, manualStateLabel, varVendorName, varProductName, varMarketName, varMarketType, varMarketLocation, varPrice]
  );
  const renderedManualMessage = useMemo(
    () =>
      renderPushTemplateText(message, {
        state: manualStateLabel,
        vendorName: varVendorName,
        productName: varProductName,
        marketName: varMarketName,
        marketType: varMarketType,
        marketLocation: varMarketLocation,
        price: varPrice,
      }),
    [message, manualStateLabel, varVendorName, varProductName, varMarketName, varMarketType, varMarketLocation, varPrice]
  );

  const handleSaveAutoSettingPatch = async (patch: Partial<AutoPushSettings>) => {
    if (!isPushConnected) {
      setStatusMessage({
        type: 'error',
        text: `Push Not Connected — ${pushDisconnectReason || 'Cannot change Auto Push toggles until OneSignal is connected.'}`,
      });
      return;
    }
    const next = { ...autoSettings, ...patch };
    setAutoSettings(next);
    setSavingAutoSettings(true);
    setAutoSettingsSavedMsg(null);
    try {
      const res = await saveAutoPushSettings(next);
      setAutoSettings(res.settings);
      setAutoSettingsSavedMsg(
        res.storedIn === 'supabase'
          ? 'Saved to auto_push_settings (Supabase) & 1-min scheduler.'
          : 'Saved to live 1-min scheduler (run migrations/auto_push_settings.sql to sync in Supabase).'
      );
      setTimeout(() => setAutoSettingsSavedMsg(null), 4000);
    } finally {
      setSavingAutoSettings(false);
    }
  };

  // Rendered preview for Scheduler
  const schedStateLabel = audienceToStateLabel(schedAudience);
  const renderedSchedTitle = useMemo(
    () =>
      renderPushTemplateText(schedTitle, {
        state: schedStateLabel,
        vendorName: schedVendorName,
        productName: schedProductName,
      }),
    [schedTitle, schedStateLabel, schedVendorName, schedProductName]
  );
  const renderedSchedMessage = useMemo(
    () =>
      renderPushTemplateText(schedMessage, {
        state: schedStateLabel,
        vendorName: schedVendorName,
        productName: schedProductName,
      }),
    [schedMessage, schedStateLabel, schedVendorName, schedProductName]
  );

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
      setTargetUrl(found.category === 'delivery_orders' ? '/prices' : '/markets');
      if (found.imageUrl) {
        setImageUrl(found.imageUrl);
      }
    }
  };

  const handleSchedTemplateSelect = (tmplId: string) => {
    setSchedTemplateId(tmplId);
    const found = templates.find((t) => t.id === tmplId);
    if (found) {
      setSchedTitle(found.title);
      setSchedMessage(found.message);
      if (found.id === 'tpl_01') setSchedRepeat('daily');
      else if (found.id === 'tpl_07') setSchedRepeat('weekly');
      else if (found.number >= 22 && found.number <= 31) setSchedRepeat('once');
    }
  };

  const handleSendNow = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!isPushConnected) {
      setStatusMessage({
        type: 'error',
        text: `Push Not Connected — ${pushDisconnectReason || 'OneSignal is not connected.'}`,
      });
      return;
    }
    if (!renderedManualTitle.trim() || !renderedManualMessage.trim()) {
      setStatusMessage({ type: 'error', text: 'Please enter both a Title and Message.' });
      return;
    }

    setDispatching(true);
    setStatusMessage(null);
    try {
      const res = await sendCustomPushNotification({
        title: renderedManualTitle,
        message: renderedManualMessage,
        audience,
        imageUrl: imageUrl.trim() || undefined,
        templateId: selectedTemplateId || undefined,
        url: targetUrl,
      });

      if (res && res.ok) {
        const sentCount = Number(
          res.deliveredCount ?? (res.webPushSent || 0) + (res.onesignalSent || 0)
        );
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
      setStatusMessage({
        type: 'error',
        text: sanitizePushErrorMessage(err),
      });
    } finally {
      setDispatching(false);
    }
  };

  const handleSaveSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isPushConnected) {
      setStatusMessage({
        type: 'error',
        text: `Push Not Connected — ${pushDisconnectReason || 'Cannot schedule push until OneSignal is connected.'}`,
      });
      return;
    }
    if (!renderedSchedTitle.trim() || !renderedSchedMessage.trim()) {
      setStatusMessage({ type: 'error', text: 'Please select a template or enter Title and Message.' });
      return;
    }
    if (!schedDate || !schedTime) {
      setStatusMessage({ type: 'error', text: 'Please select both Date and Time.' });
      return;
    }
    const isoTarget = new Date(`${schedDate}T${schedTime}`).toISOString();
    if (Number.isNaN(new Date(isoTarget).getTime())) {
      setStatusMessage({ type: 'error', text: 'Invalid Date or Time selected.' });
      return;
    }

    setSchedBusy(true);
    setStatusMessage(null);
    try {
      if (editingScheduleId) {
        const res = await updateScheduledPushApi({
          recordId: editingScheduleId,
          templateId: schedTemplateId || undefined,
          title: renderedSchedTitle,
          message: renderedSchedMessage,
          audience: schedAudience,
          scheduledFor: isoTarget,
          repeat: schedRepeat,
          url: schedTargetUrl,
        });
        if (res.ok) {
          setStatusMessage({
            type: 'success',
            text: `Scheduled push updated for ${new Date(isoTarget).toLocaleString()} (${schedStateLabel}, ${schedRepeat}).`,
          });
          setEditingScheduleId(null);
          await loadSystemData();
        } else {
          setStatusMessage({
            type: 'error',
            text: sanitizePushErrorMessage(res.error || 'Failed to update scheduled push.'),
          });
        }
      } else {
        const res = await schedulePushNotification({
          title: renderedSchedTitle,
          message: renderedSchedMessage,
          audience: schedAudience,
          targetState: schedStateLabel,
          repeat: schedRepeat,
          scheduledFor: isoTarget,
          templateId: schedTemplateId || undefined,
          url: schedTargetUrl,
        });
        if (res.ok) {
          const alreadySent = res.record?.status === 'Sent';
          setStatusMessage({
            type: 'success',
            text: alreadySent
              ? 'Scheduled time was immediate — dispatched now!'
              : `Push scheduled for ${new Date(isoTarget).toLocaleString()} · ${schedStateLabel} · Repeat: ${schedRepeat}.`,
          });
          await loadSystemData();
        } else {
          setStatusMessage({
            type: 'error',
            text: sanitizePushErrorMessage(res.error || 'Failed to schedule push notification.'),
          });
        }
      }
    } catch (err) {
      setStatusMessage({ type: 'error', text: sanitizePushErrorMessage(err) });
    } finally {
      setSchedBusy(false);
    }
  };

  const handleEditScheduledItem = (item: ScheduledPushRecord) => {
    setEditingScheduleId(item.id);
    if (item.templateId) setSchedTemplateId(item.templateId);
    setSchedTitle(item.title);
    setSchedMessage(item.message);
    setSchedAudience(item.audience);
    setSchedRepeat(item.repeat || 'once');
    setSchedTargetUrl(item.targetUrl || '/markets');
    const parts = isoToLocalDateTimeParts(item.scheduledFor);
    setSchedDate(parts.date);
    setSchedTime(parts.time);
    document.getElementById('card-scheduled-push-system')?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleCancelScheduledItem = async (recordId: string) => {
    setSchedBusy(true);
    setStatusMessage(null);
    try {
      const res = await cancelScheduledPushApi(recordId);
      if (res.ok) {
        if (editingScheduleId === recordId) setEditingScheduleId(null);
        setStatusMessage({ type: 'info', text: 'Scheduled push cancelled. It will NOT be sent.' });
        await loadSystemData();
      } else {
        setStatusMessage({
          type: 'error',
          text: sanitizePushErrorMessage(res.error || 'Failed to cancel scheduled push.'),
        });
      }
    } finally {
      setSchedBusy(false);
    }
  };

  const handleTriggerCron = async () => {
    if (!isPushConnected) {
      setStatusMessage({
        type: 'error',
        text: `Push Not Connected — ${pushDisconnectReason || 'OneSignal is not connected.'}`,
      });
      return;
    }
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

  const handleCategoryToggle = async (cat: PushCategoryKey, currentAllEnabled: boolean) => {
    if (!isPushConnected) {
      setStatusMessage({
        type: 'error',
        text: `Push Not Connected — ${pushDisconnectReason || 'OneSignal is not connected.'}`,
      });
      return;
    }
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

  const handleTemplateToggle = async (tmplId: string, currentEnabled: boolean) => {
    if (!isPushConnected) {
      setStatusMessage({
        type: 'error',
        text: `Push Not Connected — ${pushDisconnectReason || 'OneSignal is not connected.'}`,
      });
      return;
    }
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

  const startEditTemplate = (tmpl: PushNotificationTemplate) => {
    setEditingTemplateId(tmpl.id);
    setEditTitle(tmpl.title);
    setEditMessage(tmpl.message);
    setEditAudience(tmpl.defaultAudience);
  };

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
    } finally {
      setUpdatingTemplate(false);
    }
  };

  const loadTemplateIntoManualSender = (tmpl: PushNotificationTemplate) => {
    setSelectedTemplateId(tmpl.id);
    setTitle(tmpl.title);
    setMessage(tmpl.message);
    setAudience(tmpl.defaultAudience);
    setTargetUrl(tmpl.category === 'delivery_orders' ? '/prices' : '/markets');
    if (tmpl.imageUrl) setImageUrl(tmpl.imageUrl);
    document.getElementById('card-send-custom-push')?.scrollIntoView({ behavior: 'smooth' });
    setStatusMessage({
      type: 'info',
      text: `Loaded #${tmpl.number} "${tmpl.title}" into Manual Sender.`,
    });
  };

  const loadTemplateIntoScheduler = (tmpl: PushNotificationTemplate) => {
    setEditingScheduleId(null);
    setSchedTemplateId(tmpl.id);
    setSchedTitle(tmpl.title);
    setSchedMessage(tmpl.message);
    setSchedAudience(
      PUSH_TARGET_STATE_OPTIONS.some((s) => s.id === tmpl.defaultAudience)
        ? tmpl.defaultAudience
        : 'all'
    );
    document.getElementById('card-scheduled-push-system')?.scrollIntoView({ behavior: 'smooth' });
    setStatusMessage({
      type: 'info',
      text: `Loaded #${tmpl.number} into Scheduled Push System. Pick State, Date, Time, and Repeat!`,
    });
  };

  const handleHistoryAction = async (
    action: 'duplicate' | 'resend' | 'delete',
    recordId: string
  ) => {
    if (action === 'resend' && !isPushConnected) {
      setStatusMessage({
        type: 'error',
        text: `Push Not Connected — ${pushDisconnectReason || 'Cannot resend until OneSignal is connected.'}`,
      });
      return;
    }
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

  const handleConfirmClearHistory = async () => {
    if (!clearConfirmMode) return;
    setClearBusy(true);
    try {
      const res = await clearPushLogsApi(clearConfirmMode);
      if (res.ok) {
        const nextHistory = Array.isArray(res.history)
          ? res.history
          : clearConfirmMode === 'all'
            ? []
            : history.filter((h) => String(h.status || '').toLowerCase() !== 'failed');
        setHistory(nextHistory);
        onHistoryCountChange?.(nextHistory.length);
        setStatusMessage({
          type: 'info',
          text:
            clearConfirmMode === 'all'
              ? 'All push history logs cleared. Pushes already delivered to phones were NOT affected.'
              : `Cleared ${res.removed ?? 0} failed push log(s).`,
        });
        setClearConfirmMode(null);
      } else {
        setStatusMessage({
          type: 'error',
          text: sanitizePushErrorMessage(res.error || 'Failed to clear push history.'),
        });
      }
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: sanitizePushErrorMessage(err),
      });
    } finally {
      setClearBusy(false);
    }
  };

  const filteredTemplates = useMemo(() => {
    if (activeCategoryTab === 'all') return templates;
    return templates.filter((t) => t.category === activeCategoryTab);
  }, [templates, activeCategoryTab]);

  // Show Scheduled + Cancelled items in the Scheduled table
  const scheduledQueueRows = useMemo(() => {
    const map = new Map<string, ScheduledPushRecord>();
    for (const r of [...scheduled, ...history]) {
      if (r.status === 'Scheduled' || r.status === 'Cancelled') {
        map.set(r.id, r);
      }
    }
    return Array.from(map.values()).sort(
      (a, b) => new Date(a.scheduledFor).getTime() - new Date(b.scheduledFor).getTime()
    );
  }, [scheduled, history]);

  const renderTemplateOptgroups = () => (
    <>
      <optgroup label="A. LAUNCH / DAILY (1-2)">
        {templates
          .filter((t) => t.category === 'launch_daily')
          .map((t) => (
            <option key={t.id} value={t.id}>
              {t.number}) {t.title}
            </option>
          ))}
      </optgroup>
      <optgroup label="B. PRODUCTS & PRICES (3-12)">
        {templates
          .filter((t) => t.category === 'products_prices')
          .map((t) => (
            <option key={t.id} value={t.id}>
              {t.number}) {t.title}
            </option>
          ))}
      </optgroup>
      <optgroup label="C. DELIVERY & ORDERS (13-18)">
        {templates
          .filter((t) => t.category === 'delivery_orders')
          .map((t) => (
            <option key={t.id} value={t.id}>
              {t.number}) {t.title}
            </option>
          ))}
      </optgroup>
      <optgroup label="D. SERVICES & SYSTEM (19-21)">
        {templates
          .filter((t) => t.category === 'services_system')
          .map((t) => (
            <option key={t.id} value={t.id}>
              {t.number}) {t.title}
            </option>
          ))}
      </optgroup>
      <optgroup label="E. CHRISTMAS & SEASONAL (22-31)">
        {templates
          .filter((t) => t.category === 'christmas_seasonal')
          .map((t) => (
            <option key={t.id} value={t.id}>
              {t.number}) {t.title}
            </option>
          ))}
      </optgroup>
    </>
  );

  return (
    <div className="space-y-6 pt-3">
      {/* Honest OneSignal Push Service Connection Status Banner */}
      {hasLoadedPushStatus && !isPushConnected && (
        <div
          role="alert"
          data-testid="push-not-connected-banner"
          className="rounded-2xl border-2 border-[#DC2626] bg-[#FEF2F2] dark:bg-[#2A1010] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 shrink-0 text-[#DC2626] mt-0.5" />
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-black text-[#991B1B] dark:text-[#FCA5A5]">
                  Push Not Connected
                </h3>
                <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-black uppercase bg-[#DC2626] text-[#FFFFFF]">
                  OFFLINE / DISABLED
                </span>
              </div>
              <p className="text-xs font-semibold text-[#7F1D1D] dark:text-[#FECACA]">
                {pushDisconnectReason} All Auto Push toggles and Manual Push Dispatcher buttons are disabled until OneSignal is connected.
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={loading}
            onClick={() => void loadSystemData()}
            className="h-9 px-3 text-xs font-extrabold border-[#DC2626] text-[#991B1B] dark:text-[#FCA5A5] hover:bg-[#DC2626]/10 shrink-0"
          >
            <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{loading ? 'Checking...' : 'Retry Connection'}</span>
          </Button>
        </div>
      )}

      {isPushConnected && (
        <div className="rounded-2xl border border-[#25D366]/60 bg-[#25D366]/10 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs font-bold text-[#14532D] dark:text-[#25D366]">
          <div className="flex items-center gap-2">
            <Check className="h-4 w-4 shrink-0" />
            <span>
              OneSignal Push Connected · App ID {serverConfig.onesignalAppId} · {serverConfig.registeredCount ?? 0} subscribed device(s)
            </span>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              disabled={testingRealPush}
              onClick={() => void handleSendRealTestPush()}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#15803D] text-[#FFFFFF] text-[11px] font-extrabold hover:bg-[#166534] cursor-pointer disabled:opacity-50"
            >
              <Send className="h-3 w-3" />
              <span>{testingRealPush ? 'Sending Test...' : 'Send Real Test Push'}</span>
            </button>
            <button
              type="button"
              onClick={() => void loadSystemData()}
              className="text-[11px] font-extrabold underline cursor-pointer shrink-0"
            >
              Refresh Status
            </button>
          </div>
        </div>
      )}

      {/* Status banner */}
      {statusMessage && (
        <div
          role="alert"
          className={`rounded-xl border p-3.5 text-xs font-bold flex items-center justify-between gap-2 shadow-sm ${
            statusMessage.type === 'success'
              ? 'border-[#25D366] bg-[#25D366]/10 text-[#14532D] dark:text-[#25D366]'
              : statusMessage.type === 'error'
              ? 'border-[#DC2626] bg-[#FEF2F2] dark:bg-[#2A1010] text-[#991B1B] dark:text-[#FCA5A5]'
              : 'border-[#D97706] bg-[#FFFBEB] dark:bg-[#2A1F0A] text-[#92400E] dark:text-[#FCD34D]'
          }`}
        >
          <div className="flex items-center gap-2">
            {statusMessage.type === 'success' ? (
              <Check className="h-4 w-4 shrink-0" />
            ) : (
              <AlertTriangle
                className={`h-4 w-4 shrink-0 ${
                  statusMessage.type === 'error'
                    ? 'text-[#DC2626]'
                    : 'text-[#D97706] dark:text-[#FCD34D]'
                }`}
              />
            )}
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
          PART 5: EGO OLE? AUTO PUSH CONTROL (MASTER + 6 EVENTS + TIME-BASED 24/7)
          ========================================================================= */}
      <Card
        id="card-auto-push-control"
        className="p-4 sm:p-6 space-y-5 border-2 border-[#0A0A0A] dark:border-[#D4AF37]/60 bg-[#FFFFFF] dark:bg-[#0A0A0A] shadow-md"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E5E5E5] dark:border-[#262626]">
          <div>
            <div
              className={`inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider mb-1 ${
                isPushConnected
                  ? 'bg-[#15803D]/15 text-[#15803D] dark:text-[#25D366]'
                  : 'bg-[#DC2626]/15 text-[#DC2626]'
              }`}
            >
              {isPushConnected ? (
                <Power className="h-3 w-3" />
              ) : (
                <AlertTriangle className="h-3 w-3" />
              )}
              <span>
                {isPushConnected
                  ? '24/7 Automation · Never Closes'
                  : 'Push Not Connected · Auto Push Disabled'}
              </span>
            </div>
            <h2 className="text-xl font-black text-[#0A0A0A] dark:text-[#FFFFFF]">
              EGO OLE? Auto Push Control
            </h2>
            <p className="text-xs text-[#555555] dark:text-[#CCCCCC] mt-0.5">
              Master switch, event auto pushes (15s check), and Morning / Afternoon / Night time-based pushes (1-min check). Online stalls target All South East; Physical markets target their state.
            </p>
          </div>

          <button
            type="button"
            disabled={!isPushConnected || savingAutoSettings}
            onClick={() =>
              void handleSaveAutoSettingPatch({ masterEnabled: !autoSettings.masterEnabled })
            }
            className={`h-11 px-5 rounded-xl text-xs font-black flex items-center gap-2 transition-all shrink-0 ${
              !isPushConnected
                ? 'bg-[#E5E5E5] dark:bg-[#262626] text-[#666666] dark:text-[#999999] cursor-not-allowed opacity-75'
                : autoSettings.masterEnabled
                ? 'bg-[#15803D] text-[#FFFFFF] hover:bg-[#166534] shadow-md cursor-pointer'
                : 'bg-[#DC2626] text-[#FFFFFF] hover:bg-[#B91C1C] cursor-pointer'
            }`}
          >
            <Power className="h-4 w-4" />
            <span>
              {!isPushConnected
                ? 'Auto Push System: OFF (Not Connected)'
                : `Auto Push System: ${autoSettings.masterEnabled ? 'ON' : 'OFF'}`}
            </span>
          </button>
        </div>

        {!isPushConnected ? (
          <div className="p-3 rounded-lg bg-[#FEF2F2] dark:bg-[#2A1010] border border-[#DC2626]/40 text-xs font-bold text-[#991B1B] dark:text-[#FCA5A5] flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-[#DC2626]" />
            <span>
              Push Not Connected — Auto Push switches are OFF and locked because OneSignal cannot send yet.
            </span>
          </div>
        ) : !autoSettings.masterEnabled ? (
          <div className="p-3 rounded-lg bg-[#FEF2F2] dark:bg-[#2A1010] border border-[#DC2626]/40 text-xs font-bold text-[#991B1B] dark:text-[#FCA5A5]">
            Master Switch is OFF — No automated event or Morning/Afternoon/Night push notifications will send until turned back ON.
          </div>
        ) : null}

        {autoSettingsSavedMsg && (
          <div className="p-2.5 rounded-lg bg-[#15803D]/10 border border-[#15803D]/30 text-[11px] font-bold text-[#15803D] dark:text-[#25D366] flex items-center gap-2">
            <Check className="h-3.5 w-3.5 shrink-0" />
            <span>{autoSettingsSavedMsg}</span>
          </div>
        )}

        <div className={`grid grid-cols-1 lg:grid-cols-2 gap-5 ${!isPushConnected || !autoSettings.masterEnabled ? 'opacity-60' : ''}`}>
          {/* Left: 6 Individual Event Toggles */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-black uppercase tracking-wider text-[#555555] dark:text-[#CCCCCC]">
              Individual Auto Push Toggles
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {(
                [
                  { key: 'newVendorEnabled', label: 'New Vendor Joined Auto Push', hint: 'Template #12' },
                  { key: 'newProductEnabled', label: 'New Product Added Auto Push', hint: 'Template #3' },
                  { key: 'priceDropEnabled', label: 'Price Drop Auto Push', hint: 'Template #4' },
                  { key: 'newStallEnabled', label: 'New Stall Opened Auto Push', hint: 'Template #5' },
                  { key: 'vendorPromoEnabled', label: 'Vendor Promo Auto Push', hint: 'Template #9' },
                  { key: 'newServiceEnabled', label: 'New Service Added Auto Push', hint: 'Template #19' },
                ] as const
              ).map((item) => {
                const rawOn = Boolean(autoSettings[item.key]);
                const isOn = isPushConnected && rawOn;
                return (
                  <button
                    key={item.key}
                    type="button"
                    disabled={!isPushConnected || savingAutoSettings}
                    onClick={() =>
                      void handleSaveAutoSettingPatch({ [item.key]: !rawOn })
                    }
                    className={`p-3 rounded-xl border text-left transition-all flex items-center justify-between gap-2 ${
                      !isPushConnected ? 'cursor-not-allowed' : 'cursor-pointer'
                    } ${
                      isOn
                        ? 'border-[#15803D]/50 bg-[#15803D]/5 dark:bg-[#15803D]/15'
                        : 'border-[#E5E5E5] dark:border-[#262626] bg-[#F9F9F9] dark:bg-[#141414]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-[11px] font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] truncate">
                        {item.label}
                      </div>
                      <div className="text-[10px] text-[#777777] dark:text-[#AAAAAA]">
                        {item.hint}
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-black shrink-0 ${
                        isOn
                          ? 'bg-[#15803D] text-[#FFFFFF]'
                          : 'bg-[#D4D4D4] dark:bg-[#333333] text-[#444444] dark:text-[#BBBBBB]'
                      }`}
                    >
                      {isOn ? 'ON' : 'OFF'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Morning / Afternoon / Night Time-Based Auto Push + Time Picker */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-black uppercase tracking-wider text-[#555555] dark:text-[#CCCCCC]">
              Time-Based Auto Push (Daily · WAT)
            </h3>
            <div className="space-y-2">
              {(
                [
                  {
                    enabledKey: 'morningEnabled' as const,
                    timeKey: 'morningTime' as const,
                    label: 'Morning Auto Push',
                    desc: 'Fresh Produce, Breakfast, Farm Food, Morning Delivery of Night Orders',
                    Icon: Sun,
                    tint: 'text-[#D97706]',
                  },
                  {
                    enabledKey: 'afternoonEnabled' as const,
                    timeKey: 'afternoonTime' as const,
                    label: 'Afternoon Auto Push',
                    desc: 'Lunch, Delivery, Promo, Price Drop',
                    Icon: Sunset,
                    tint: 'text-[#EA580C]',
                  },
                  {
                    enabledKey: 'nightEnabled' as const,
                    timeKey: 'nightTime' as const,
                    label: 'Night Auto Push (24/7)',
                    desc: 'Dinner, Night Order, Order Tonight Deliver Morning — Never Closes',
                    Icon: Moon,
                    tint: 'text-[#4F46E5] dark:text-[#818CF8]',
                  },
                ]
              ).map(({ enabledKey, timeKey, label, desc, Icon, tint }) => {
                const rawOn = Boolean(autoSettings[enabledKey]);
                const isOn = isPushConnected && rawOn;
                return (
                  <div
                    key={enabledKey}
                    className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                      isOn
                        ? 'border-[#D4AF37]/60 bg-[#FFFDF7] dark:bg-[#17140D]'
                        : 'border-[#E5E5E5] dark:border-[#262626] bg-[#F9F9F9] dark:bg-[#141414]'
                    }`}
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <Icon className={`h-4 w-4 mt-0.5 shrink-0 ${tint}`} />
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                          {label}
                        </div>
                        <div className="text-[10px] text-[#666666] dark:text-[#AAAAAA]">
                          {desc}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <input
                        type="time"
                        disabled={!isPushConnected || savingAutoSettings}
                        value={autoSettings[timeKey]}
                        onChange={(e) =>
                          void handleSaveAutoSettingPatch({ [timeKey]: e.target.value })
                        }
                        className="h-8 px-2 rounded-md border border-[#D4AF37]/50 bg-[#FFFFFF] dark:bg-[#0A0A0A] text-xs font-mono font-bold text-[#0A0A0A] dark:text-[#FFFFFF] disabled:opacity-50 disabled:cursor-not-allowed"
                      />
                      <button
                        type="button"
                        disabled={!isPushConnected || savingAutoSettings}
                        onClick={() =>
                          void handleSaveAutoSettingPatch({ [enabledKey]: !rawOn })
                        }
                        className={`h-8 px-3 rounded-md text-[10px] font-black disabled:opacity-60 disabled:cursor-not-allowed ${
                          isOn
                            ? 'bg-[#15803D] text-[#FFFFFF]'
                            : 'bg-[#D4D4D4] dark:bg-[#333333] text-[#444444] dark:text-[#BBBBBB]'
                        } ${isPushConnected ? 'cursor-pointer' : ''}`}
                      >
                        {isOn ? 'ON' : 'OFF'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </Card>

      {/* =========================================================================
          PART 1: MANUAL PUSH DISPATCHER + LIVE PHONE PREVIEW
          ========================================================================= */}
      <Card
        id="card-send-custom-push"
        className="p-4 sm:p-6 space-y-5 border-2 border-[#D4AF37] bg-[#FFFFFF] dark:bg-[#0A0A0A] shadow-md"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E5E5E5] dark:border-[#262626]">
          <div>
            <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-[#D4AF37]/15 text-[#8A6213] dark:text-[#D4AF37] mb-1">
              <Megaphone className="h-3 w-3" />
              <span>Manual Push Dispatcher (All 31 Templates)</span>
            </div>
            <h2 className="text-xl font-black text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-2">
              Send Custom Push To All Users
            </h2>
            <p className="text-xs text-[#555555] dark:text-[#CCCCCC] mt-0.5">
              All templates start with <strong>&ldquo;EGO OLE? -&rdquo;</strong>, support dynamic <code>{'{{state}}'}</code>, <code>{'{{vendor_name}}'}</code> (Brand Name ONLY), and <code>{'{{product_name}}'}</code>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isPushConnected && hasLoadedPushStatus && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-extrabold bg-[#DC2626]/10 text-[#DC2626] border border-[#DC2626]/40">
                <AlertTriangle className="h-3 w-3" />
                <span>Push Not Connected</span>
              </span>
            )}
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-extrabold ${
                (serverConfig.webPushSubscriberCount || 0) > 0
                  ? 'bg-[#15803D]/10 text-[#15803D] dark:text-[#25D366] border border-[#25D366]/40'
                  : 'bg-[#D4AF37]/15 text-[#8A6213] dark:text-[#D4AF37]'
              }`}
            >
              <span className="h-2 w-2 rounded-full bg-current animate-pulse" />
              <span>
                Web Push Subscribers:{' '}
                {serverConfig.webPushSubscriberCount ?? serverConfig.registeredCount ?? 0}
              </span>
            </span>

            {deviceSubStatus.supported &&
            (!deviceSubStatus.hasSubscription ||
              (serverConfig.webPushSubscriberCount ?? serverConfig.registeredCount ?? 0) === 0) ? (
              <button
                type="button"
                disabled={subscribingDevice || !isPushConnected}
                onClick={() => void handleSubscribeThisDevice()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-extrabold bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#C29B27] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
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
          {/* Left Form */}
          <div className="lg:col-span-7 space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center justify-between">
                <span>Select Template (21 Manual + 10 Christmas / Seasonal)</span>
                <span className="text-[10px] text-[#888888]">{templates.length} Templates</span>
              </label>
              <select
                value={selectedTemplateId}
                onChange={(e) => handleTemplateSelect(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-[#D4AF37]/40 bg-[#FFFDF7] dark:bg-[#141414] text-xs font-semibold text-[#0A0A0A] dark:text-[#FFFFFF] focus:outline-none focus:ring-2 focus:ring-[#D4AF37] cursor-pointer"
              >
                <option value="">-- Write Custom Push Message --</option>
                {renderTemplateOptgroups()}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                  {'{{vendor_name}}'} (Brand / Stall Name Only)
                </label>
                <Input
                  value={varVendorName}
                  onChange={(e) => setVarVendorName(e.target.value)}
                  placeholder="e.g. Glory's Fresh Smoothie"
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                  {'{{product_name}}'} (Optional)
                </label>
                <Input
                  value={varProductName}
                  onChange={(e) => setVarProductName(e.target.value)}
                  placeholder="e.g. Fresh Smoothie"
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                  {'{{market_name}}'}
                </label>
                <Input
                  value={varMarketName}
                  onChange={(e) => setVarMarketName(e.target.value)}
                  placeholder="e.g. Onitsha Main Market / Online Stall"
                  className="h-9 text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                    {'{{market_type}}'}
                  </label>
                  <select
                    value={varMarketType}
                    onChange={(e) =>
                      setVarMarketType(
                        e.target.value === 'Physical Market' ? 'Physical Market' : 'Online'
                      )
                    }
                    className="w-full h-9 px-2 rounded-md border border-[#E5E5E5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#141414] text-xs font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]"
                  >
                    <option value="Online">Online</option>
                    <option value="Physical Market">Physical Market</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                    {'{{price}}'} (₦)
                  </label>
                  <Input
                    value={varPrice}
                    onChange={(e) => setVarPrice(e.target.value)}
                    placeholder="4000"
                    className="h-9 text-xs"
                  />
                </div>
              </div>
              <div className="space-y-1 sm:col-span-2">
                <label className="text-[11px] font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                  {'{{market_location}}'} (Optional)
                </label>
                <Input
                  value={varMarketLocation}
                  onChange={(e) => setVarMarketLocation(e.target.value)}
                  placeholder="e.g. Zik Avenue, Awka / Home Delivery"
                  className="h-9 text-xs"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                  Notification Title <span className="text-[#DC2626]">*</span>
                </label>
                <span
                  className={`text-[10px] font-mono ${
                    renderedManualTitle.length > 45 ? 'text-[#D97706] font-bold' : 'text-[#888888]'
                  }`}
                >
                  {renderedManualTitle.length} / 45 target
                </span>
              </div>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={140}
                placeholder="EGO OLE? - Market Don Open For {{state}}!"
                className="text-xs font-bold"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                  Notification Message <span className="text-[#DC2626]">*</span>
                </label>
                <span
                  className={`text-[10px] font-mono ${
                    renderedManualMessage.length > 120
                      ? 'text-[#D97706] font-bold'
                      : 'text-[#888888]'
                  }`}
                >
                  {renderedManualMessage.length} / 120 target
                </span>
              </div>
              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                maxLength={500}
                rows={4}
                placeholder="Good morning {{state}}! EGO OLE? market don open. Know Before You Buy!"
                className="w-full p-3 rounded-lg border border-[#E5E5E5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#121212] text-xs text-[#0A0A0A] dark:text-[#FFFFFF] focus:outline-none focus:ring-2 focus:ring-[#D4AF37] resize-y"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5 text-[#D4AF37]" />
                  <span>Target State / Audience</span>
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

              <div className="space-y-1.5">
                <label className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-1.5">
                  <ImageIcon className="h-3.5 w-3.5 text-[#D4AF37]" />
                  <span>Image URL (Optional)</span>
                </label>
                <Input
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  placeholder="https://..."
                  className="text-xs font-mono"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Button
                type="button"
                disabled={dispatching || !isPushConnected}
                onClick={() => void handleSendNow()}
                className="h-11 px-6 font-extrabold bg-[#D4AF37] hover:bg-[#C29B27] text-[#0A0A0A] shadow-md disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Send className="h-4 w-4 mr-1.5" />
                <span>
                  {!isPushConnected
                    ? 'Push Not Connected'
                    : dispatching
                    ? 'Dispatching Push...'
                    : 'Send Now'}
                </span>
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={!isPushConnected}
                onClick={() => {
                  const found = templates.find((t) => t.id === selectedTemplateId);
                  if (found) loadTemplateIntoScheduler(found);
                  else {
                    setSchedTitle(title);
                    setSchedMessage(message);
                    document
                      .getElementById('card-scheduled-push-system')
                      ?.scrollIntoView({ behavior: 'smooth' });
                  }
                }}
                className="h-11 px-5 font-bold border-[#D4AF37] text-[#0A0A0A] dark:text-[#FFFFFF] hover:bg-[#D4AF37]/10 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Calendar className="h-4 w-4 mr-1.5 text-[#D4AF37]" />
                <span>Schedule This Message</span>
              </Button>
            </div>
          </div>

          {/* Right Live Phone Preview */}
          <div className="lg:col-span-5 flex flex-col items-center">
            <div className="w-full flex items-center justify-between pb-2 text-xs font-extrabold uppercase tracking-wide text-[#8A6213] dark:text-[#D4AF37]">
              <span className="flex items-center gap-1.5">
                <Smartphone className="h-4 w-4" />
                <span>Live Phone Preview</span>
              </span>
              <span className="text-[10px] font-mono text-[#888888]">
                State: {manualStateLabel}
              </span>
            </div>

            <div className="w-full max-w-[320px] rounded-[32px] border-4 border-[#222222] bg-[#0F0F0F] text-[#FFFFFF] shadow-2xl overflow-hidden p-3 pt-2">
              <div className="flex items-center justify-between px-3 pt-1 pb-3 text-[10px] text-[#A3A3A3]">
                <span className="font-bold">9:41</span>
                <div className="h-3.5 w-16 bg-[#222222] rounded-full mx-auto" />
                <div className="flex items-center gap-1">
                  <Wifi className="h-3 w-3" />
                  <span className="text-[9px]">5G</span>
                </div>
              </div>

              <div className="space-y-2 mt-1">
                <div className="rounded-2xl bg-[#1F1F1F]/90 backdrop-blur-md border border-[#333333] p-3 shadow-lg space-y-2">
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
                        EGO OLE?
                      </span>
                      <span className="text-[9px] text-[#888888]">• now</span>
                    </div>
                    <span className="text-[9px] font-bold text-[#A3A3A3] uppercase tracking-wider bg-[#2B2B2B] px-1.5 py-0.5 rounded">
                      {manualStateLabel}
                    </span>
                  </div>

                  <div className="space-y-1">
                    <p className="text-xs font-black text-[#FFFFFF] leading-snug">
                      {renderedManualTitle || 'EGO OLE? - Notification Title'}
                    </p>
                    <p className="text-[11px] text-[#CCCCCC] leading-relaxed">
                      {renderedManualMessage ||
                        'Your rendered notification preview appears here before sending.'}
                    </p>
                  </div>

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

                  <div className="pt-1 flex items-center justify-between text-[9px] text-[#888888] border-t border-[#2D2D2D]">
                    <span>Tap opens {targetUrl}</span>
                    <span className="text-[#D4AF37] font-bold">www.egooleapp.com.ng</span>
                  </div>
                </div>
                <div className="text-center pt-4 pb-2 text-[10px] text-[#666666]">
                  <span>Preview shows exact Brand Name &amp; State</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </Card>

      {/* =========================================================================
          PART 3: SCHEDULED PUSH SYSTEM (Templates 1-31 incl. Christmas & Seasonal)
          ========================================================================= */}
      <Card
        id="card-scheduled-push-system"
        className="p-4 sm:p-6 space-y-5 border-2 border-[#D4AF37] bg-[#FFFFFF] dark:bg-[#0A0A0A] shadow-md"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E5E5E5] dark:border-[#262626]">
          <div>
            <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-[#3B82F6]/15 text-[#2563EB] dark:text-[#60A5FA] mb-1">
              <Calendar className="h-3 w-3" />
              <span>Scheduled Push System (Once / Daily / Weekly)</span>
            </div>
            <h2 className="text-xl font-black text-[#0A0A0A] dark:text-[#FFFFFF]">
              Schedule Any of the 31 Messages (incl. Christmas &amp; Seasonal)
            </h2>
            <p className="text-xs text-[#555555] dark:text-[#CCCCCC] mt-0.5">
              Schedule ahead for All South East or a specific state. Each message fires once at the due time and is marked <strong>Sent</strong> (never duplicates).
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={cronRunning || !isPushConnected}
            onClick={() => void handleTriggerCron()}
            className="h-9 px-3 text-xs font-bold border-[#333333] hover:border-[#D4AF37] shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Play className={`h-3.5 w-3.5 mr-1 text-[#D4AF37] ${cronRunning ? 'animate-spin' : ''}`} />
            <span>{cronRunning ? 'Checking...' : 'Run 15s Check Now'}</span>
          </Button>
        </div>

        <form
          onSubmit={handleSaveSchedule}
          className="rounded-xl border border-[#D4AF37]/50 bg-[#FFFDF7] dark:bg-[#14130E] p-4 space-y-4"
        >
          <div className="flex items-center justify-between">
            <p className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
              {editingScheduleId ? 'Edit Scheduled Push Message' : 'Create New Scheduled Push'}
            </p>
            {editingScheduleId && (
              <button
                type="button"
                onClick={() => setEditingScheduleId(null)}
                className="text-xs font-bold text-[#DC2626] hover:underline cursor-pointer"
              >
                Cancel Edit
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                Template (1-31) *
              </label>
              <select
                value={schedTemplateId}
                onChange={(e) => handleSchedTemplateSelect(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-[#D4AF37]/40 bg-[#FFFFFF] dark:bg-[#1A1A1A] text-xs font-semibold text-[#0A0A0A] dark:text-[#FFFFFF]"
              >
                {renderTemplateOptgroups()}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                Target State *
              </label>
              <select
                value={schedAudience}
                onChange={(e) => setSchedAudience(e.target.value as PushAudience)}
                className="w-full h-10 px-3 rounded-lg border border-[#D4AF37]/40 bg-[#FFFFFF] dark:bg-[#1A1A1A] text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF]"
              >
                {PUSH_TARGET_STATE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                Repeat *
              </label>
              <select
                value={schedRepeat}
                onChange={(e) => setSchedRepeat(e.target.value as PushRepeatFrequency)}
                className="w-full h-10 px-3 rounded-lg border border-[#D4AF37]/40 bg-[#FFFFFF] dark:bg-[#1A1A1A] text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF]"
              >
                {PUSH_REPEAT_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                Date *
              </label>
              <Input
                type="date"
                required
                value={schedDate}
                onChange={(e) => setSchedDate(e.target.value)}
                className="h-10 text-xs font-bold"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                Time *
              </label>
              <Input
                type="time"
                required
                value={schedTime}
                onChange={(e) => setSchedTime(e.target.value)}
                className="h-10 text-xs font-bold"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                Page On Tap
              </label>
              <select
                value={schedTargetUrl}
                onChange={(e) => setSchedTargetUrl(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-[#D4AF37]/40 bg-[#FFFFFF] dark:bg-[#1A1A1A] text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF]"
              >
                {PUSH_TARGET_PAGE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                Brand Name {'{{vendor_name}}'} (Optional)
              </label>
              <Input
                value={schedVendorName}
                onChange={(e) => setSchedVendorName(e.target.value)}
                placeholder="e.g. Glory's Fresh Smoothie"
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                Product Name {'{{product_name}}'} (Optional)
              </label>
              <Input
                value={schedProductName}
                onChange={(e) => setSchedProductName(e.target.value)}
                placeholder="e.g. Christmas Rice"
                className="h-9 text-xs"
              />
            </div>
          </div>

          <div className="rounded-lg bg-[#FFFFFF] dark:bg-[#0A0A0A] border border-[#E5E5E5] dark:border-[#262626] p-3 space-y-1 text-xs">
            <p className="text-[10px] font-extrabold uppercase text-[#8A6213] dark:text-[#D4AF37]">
              Rendered Preview ({schedStateLabel} · {schedRepeat})
            </p>
            <p className="font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
              {renderedSchedTitle || 'Select a template...'}
            </p>
            <p className="text-[#444444] dark:text-[#CCCCCC]">{renderedSchedMessage}</p>
          </div>

          <div className="flex justify-end">
            <Button
              type="submit"
              disabled={schedBusy || !isPushConnected}
              className="h-10 px-5 font-extrabold bg-[#D4AF37] hover:bg-[#C29B27] text-[#0A0A0A] disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Calendar className="h-4 w-4 mr-1.5" />
              <span>
                {!isPushConnected
                  ? 'Push Not Connected'
                  : schedBusy
                  ? 'Saving...'
                  : editingScheduleId
                  ? 'Save Schedule Changes'
                  : 'Schedule Push Notification'}
              </span>
            </Button>
          </div>
        </form>

        {/* List of Scheduled Messages */}
        <div className="space-y-2">
          <h3 className="text-sm font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
            Scheduled Queue ({scheduledQueueRows.length})
          </h3>
          {scheduledQueueRows.length === 0 ? (
            <p className="text-xs text-[#666666] dark:text-[#AAAAAA] py-4 text-center rounded-lg border border-dashed border-[#D4AF37]/40">
              No scheduled messages yet. Use the form above to schedule daily, weekly, or Christmas messages ahead of time.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E5E5E5] dark:border-[#262626] text-[#555555] dark:text-[#AAAAAA]">
                    <th className="py-2 pr-3 font-extrabold">Title &amp; Message</th>
                    <th className="py-2 pr-3 font-extrabold">Target State</th>
                    <th className="py-2 pr-3 font-extrabold">Date &amp; Time</th>
                    <th className="py-2 pr-3 font-extrabold">Repeat</th>
                    <th className="py-2 pr-3 font-extrabold">Status</th>
                    <th className="py-2 font-extrabold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E5E5] dark:divide-[#262626]">
                  {scheduledQueueRows.map((item) => (
                    <tr key={item.id}>
                      <td className="py-2.5 pr-3 max-w-xs">
                        <p className="font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] line-clamp-1">
                          {item.title}
                        </p>
                        <p className="text-[11px] text-[#555555] dark:text-[#AAAAAA] line-clamp-1">
                          {item.message}
                        </p>
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap font-bold">
                        {item.targetState || audienceToStateLabel(item.audience)}
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap font-mono text-[11px]">
                        {new Date(item.scheduledFor).toLocaleString([], {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap uppercase text-[10px] font-extrabold text-[#8A6213] dark:text-[#D4AF37]">
                        {item.repeat || 'once'}
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                            item.status === 'Scheduled'
                              ? 'bg-[#3B82F6]/15 text-[#2563EB] dark:text-[#60A5FA]'
                              : 'bg-[#DC2626]/15 text-[#DC2626]'
                          }`}
                        >
                          {item.status}
                        </span>
                      </td>
                      <td className="py-2.5 text-right whitespace-nowrap">
                        {item.status === 'Scheduled' ? (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleEditScheduledItem(item)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#D4AF37]/20 text-[#0A0A0A] dark:text-[#FFD84D] text-[11px] font-extrabold hover:bg-[#D4AF37]/40 cursor-pointer"
                            >
                              <Pencil className="h-3 w-3" />
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleCancelScheduledItem(item.id)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#DC2626]/15 text-[#DC2626] text-[11px] font-extrabold hover:bg-[#DC2626]/25 cursor-pointer"
                            >
                              <XCircle className="h-3 w-3" />
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] text-[#888888]">Cancelled</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </Card>

      {/* =========================================================================
          PART 2 & 4: ALL 31 TEMPLATES (21 MANUAL + 10 CHRISTMAS / SEASONAL)
          ========================================================================= */}
      <Card
        id="card-automated-push-system"
        className="p-4 sm:p-6 space-y-5 border-2 border-[#D4AF37] bg-[#FFFFFF] dark:bg-[#0A0A0A] shadow-md"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E5E5E5] dark:border-[#262626]">
          <div>
            <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-[#25D366]/15 text-[#15803D] dark:text-[#25D366] mb-1">
              <Clock className="h-3 w-3" />
              <span>Real-Time Auto Push System (15s Check Timer Preserved)</span>
            </div>
            <h2 className="text-xl font-black text-[#0A0A0A] dark:text-[#FFFFFF]">
              All 31 Push Templates (21 Manual + 10 Christmas &amp; Seasonal)
            </h2>
            <p className="text-xs text-[#555555] dark:text-[#CCCCCC] mt-0.5">
              Auto-triggers fire once per action for New Vendor (#12), New Product (#3), Price Drop (#4), New Stall (#5), and Vendor Promo (#9) using Brand Name ONLY.
            </p>
          </div>
        </div>

        {/* Category Tabs */}
        <div className="flex flex-wrap items-center gap-2 border-b border-[#E5E5E5] dark:border-[#262626] pb-3">
          {CATEGORY_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveCategoryTab(tab.id)}
              className={`h-9 px-3 rounded-lg text-xs font-extrabold cursor-pointer transition-colors ${
                activeCategoryTab === tab.id
                  ? 'bg-[#D4AF37] text-[#0A0A0A] shadow-sm'
                  : 'bg-[#F5F5F5] dark:bg-[#1A1A1A] text-[#555555] dark:text-[#AAAAAA] hover:text-[#0A0A0A] dark:hover:text-[#FFFFFF]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Category Batch Toggle */}
        {activeCategoryTab !== 'all' && (
          <div className="flex items-center justify-between p-3 rounded-xl bg-[#F8F8F8] dark:bg-[#141414] border border-[#E5E5E5] dark:border-[#262626]">
            <div>
              <p className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
                Master Category Switch: {activeCategoryTab.replace('_', ' ').toUpperCase()}
              </p>
              <p className="text-[11px] text-[#666666] dark:text-[#999999]">
                Turn ON or OFF all messages inside this category together.
              </p>
            </div>
            {(() => {
              const catTemplates = templates.filter((t) => t.category === activeCategoryTab);
              const allEnabled = catTemplates.every((t) => t.enabled);
              const effectiveCategoryOn = isPushConnected && allEnabled;
              return (
                <button
                  type="button"
                  disabled={!isPushConnected}
                  onClick={() => void handleCategoryToggle(activeCategoryTab, allEnabled)}
                  className={`h-8 px-3 rounded-lg text-xs font-extrabold transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                    isPushConnected ? 'cursor-pointer' : ''
                  } ${
                    effectiveCategoryOn
                      ? 'bg-[#25D366] text-[#FFFFFF]'
                      : 'bg-[#CCCCCC] dark:bg-[#333333] text-[#555555] dark:text-[#AAAAAA]'
                  }`}
                >
                  {effectiveCategoryOn ? 'Category ON' : 'Category OFF'}
                </button>
              );
            })()}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredTemplates.map((tmpl) => {
            const isEditing = editingTemplateId === tmpl.id;
            const effectiveTmplOn = isPushConnected && tmpl.enabled;
            return (
              <div
                key={tmpl.id}
                className={`rounded-2xl border p-4 space-y-3 transition-all ${
                  effectiveTmplOn
                    ? 'border-[#D4AF37]/50 bg-[#FFFDF8] dark:bg-[#12110D]'
                    : 'border-[#E5E5E5] dark:border-[#262626] bg-[#FAFAFA] dark:bg-[#121212] opacity-75'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="inline-flex items-center justify-center h-5 min-w-5 px-1 rounded-full bg-[#D4AF37] text-[#0A0A0A] font-black text-[11px]">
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

                  <button
                    type="button"
                    role="switch"
                    aria-checked={effectiveTmplOn}
                    disabled={!isPushConnected}
                    onClick={() => void handleTemplateToggle(tmpl.id, tmpl.enabled)}
                    className={`h-7 px-2.5 rounded-lg text-[11px] font-extrabold shrink-0 transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                      isPushConnected ? 'cursor-pointer' : ''
                    } ${
                      effectiveTmplOn
                        ? 'bg-[#25D366] text-[#FFFFFF]'
                        : 'bg-[#CCCCCC] dark:bg-[#333333] text-[#555555] dark:text-[#888888]'
                    }`}
                  >
                    {effectiveTmplOn ? 'ON' : 'OFF'}
                  </button>
                </div>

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

                <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#EAEAEA] dark:border-[#262626] text-[11px]">
                  <span className="text-[10px] font-bold text-[#666666] dark:text-[#AAAAAA]">
                    {tmpl.scheduleDescription}
                  </span>

                  <div className="flex items-center gap-2 shrink-0">
                    {!isEditing ? (
                      <>
                        <button
                          type="button"
                          onClick={() => startEditTemplate(tmpl)}
                          className="font-bold text-[#8A6213] dark:text-[#D4AF37] hover:underline cursor-pointer"
                        >
                          Edit
                        </button>
                        <span className="text-[#999999]">•</span>
                        <button
                          type="button"
                          disabled={!isPushConnected}
                          onClick={() => loadTemplateIntoScheduler(tmpl)}
                          className="font-bold text-[#2563EB] dark:text-[#60A5FA] hover:underline cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed disabled:no-underline"
                        >
                          Schedule
                        </button>
                        <span className="text-[#999999]">•</span>
                        <button
                          type="button"
                          disabled={!isPushConnected}
                          onClick={() => loadTemplateIntoManualSender(tmpl)}
                          className="font-bold text-[#15803D] dark:text-[#25D366] hover:underline cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed disabled:no-underline"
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
          HISTORY LOG TABLE (Sent / Scheduled / Cancelled / Failed)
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
            <h2 className="text-xl font-black text-[#0A0A0A] dark:text-[#FFFFFF]">
              Push Notification History Log ({history.length})
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={history.filter((h) => String(h.status || '').toLowerCase() === 'failed').length === 0 || clearBusy}
              onClick={() => setClearConfirmMode('failed')}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-[#DC2626]/60 text-[#DC2626] hover:bg-[#DC2626]/10 text-xs font-extrabold cursor-pointer disabled:opacity-40"
            >
              <Trash2 className="h-3 w-3" />
              <span>Clear All Failed</span>
            </button>
            <button
              type="button"
              disabled={history.length === 0 || clearBusy}
              onClick={() => setClearConfirmMode('all')}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#DC2626] hover:bg-[#DC2626]/90 text-[#FFFFFF] text-xs font-extrabold cursor-pointer disabled:opacity-40"
            >
              <Trash2 className="h-3 w-3" />
              <span>Clear All History</span>
            </button>
            <button
              type="button"
              onClick={() => void loadSystemData()}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-[#333333] text-xs font-bold hover:border-[#D4AF37] cursor-pointer shrink-0"
            >
              <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh Log</span>
            </button>
          </div>
        </div>

        {clearConfirmMode && (
          <div className="rounded-xl border-2 border-[#DC2626] bg-[#FEF2F2] dark:bg-[#2A0A0A] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs sm:text-sm font-bold text-[#991B1B] dark:text-[#FECACA]">
              {clearConfirmMode === 'all'
                ? 'Are you sure you want to clear all push history? This will NOT delete pushes already delivered to phones, only Admin log.'
                : 'Clear all failed push records from the Admin log? This will NOT delete pushes already delivered to phones.'}
            </p>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={clearBusy}
                onClick={() => setClearConfirmMode(null)}
                className="h-8 px-3 rounded-lg border border-[#333333] bg-[#FFFFFF] dark:bg-[#111111] text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={clearBusy}
                onClick={() => void handleConfirmClearHistory()}
                className="h-8 px-3 rounded-lg bg-[#DC2626] hover:bg-[#DC2626]/90 text-xs font-extrabold text-[#FFFFFF] cursor-pointer disabled:opacity-50"
              >
                {clearBusy
                  ? 'Clearing...'
                  : clearConfirmMode === 'all'
                    ? 'Yes, Clear All History'
                    : 'Yes, Clear Failed'}
              </button>
            </div>
          </div>
        )}

        {history.length === 0 ? (
          <div className="text-center py-10 text-xs text-[#777777]">
            No push notifications sent or scheduled yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E5E5E5] dark:border-[#262626] text-[#555555] dark:text-[#AAAAAA]">
                  <th className="py-2.5 pr-3 font-extrabold">Title &amp; Message</th>
                  <th className="py-2.5 pr-3 font-extrabold">State / Audience</th>
                  <th className="py-2.5 pr-3 font-extrabold">Status</th>
                  <th className="py-2.5 pr-3 font-extrabold">Sent At / Scheduled</th>
                  <th className="py-2.5 pr-3 font-extrabold text-right">Delivered</th>
                  <th className="py-2.5 font-extrabold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E5E5] dark:divide-[#262626]">
                {history.map((record) => (
                  <tr
                    key={record.id}
                    className="hover:bg-[#F9F9F9] dark:hover:bg-[#151515] transition-colors"
                  >
                    <td className="py-3 pr-3 max-w-sm">
                      <p className="font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] line-clamp-1">
                        {record.title}
                      </p>
                      <p className="text-[11px] text-[#555555] dark:text-[#AAAAAA] line-clamp-2 mt-0.5">
                        {record.message}
                      </p>
                    </td>
                    <td className="py-3 pr-3 whitespace-nowrap">
                      <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-[#F0F0F0] dark:bg-[#1E1E1E] text-[#0A0A0A] dark:text-[#FFFFFF]">
                        {record.targetState || audienceToStateLabel(record.audience)}
                      </span>
                    </td>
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
                    <td className="py-3 pr-3 whitespace-nowrap font-mono text-[11px] text-[#555555] dark:text-[#AAAAAA]">
                      {new Date(
                        record.status === 'Scheduled'
                          ? record.scheduledFor
                          : record.sentAt || record.createdAt
                      ).toLocaleString([], {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td className="py-3 pr-3 text-right whitespace-nowrap font-mono font-black text-xs tabular-nums text-[#8A6213] dark:text-[#D4AF37]">
                      {record.openRate || '—'}
                    </td>
                    <td className="py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          title="Duplicate Push"
                          onClick={() => void handleHistoryAction('duplicate', record.id)}
                          className="p-1 rounded hover:bg-[#EAEAEA] dark:hover:bg-[#262626] text-[#555555] dark:text-[#AAAAAA] cursor-pointer"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          title={isPushConnected ? 'Resend Push Now' : 'Push Not Connected'}
                          disabled={!isPushConnected}
                          onClick={() => void handleHistoryAction('resend', record.id)}
                          className="p-1 rounded hover:bg-[#EAEAEA] dark:hover:bg-[#262626] text-[#15803D] dark:text-[#25D366] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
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
