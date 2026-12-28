import React, { useEffect, useState } from 'react';
import { AlertTriangle, BellRing, Check, KeyRound, Radio, RefreshCw, Send, ShieldCheck } from 'lucide-react';
import { useMarket } from '../context/MarketContext';
import { fetchPublicPushConfig, PublicPushConfig, sanitizePushErrorMessage } from '../lib/pushNotifications';
import { PushProviderMode } from '../types/market';
import { Button } from './ui/button';
import { Card } from './ui/card';
import { Input } from './ui/input';
import { AdminCustomPushSystem } from './AdminCustomPushSystem';

export const AdminPushSettingsCard: React.FC = () => {
  const {
    isAdmin,
    pushSettings,
    updatePushSettings,
    sendTestPushNotification,
    enablePushNotifications,
    notificationPermission,
  } = useMarket();

  const [pushEnabled, setPushEnabled] = useState(pushSettings.pushEnabled);
  const [pushProvider, setPushProvider] = useState<PushProviderMode>(pushSettings.pushProvider);
  const [onesignalAppId, setOnesignalAppId] = useState(pushSettings.onesignalAppId);
  const [onesignalRestApiKey, setOnesignalRestApiKey] = useState('');
  const [fcmVapidKey, setFcmVapidKey] = useState(pushSettings.fcmVapidKey);
  const [serverInfo, setServerInfo] = useState<PublicPushConfig | null>(null);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setPushEnabled(pushSettings.pushEnabled);
    setPushProvider(pushSettings.pushProvider);
    setOnesignalAppId(pushSettings.onesignalAppId);
    setFcmVapidKey(pushSettings.fcmVapidKey);
  }, [pushSettings]);

  const refreshServerStatus = async () => {
    const cfg = await fetchPublicPushConfig(true);
    if (cfg) setServerInfo(cfg);
  };

  useEffect(() => {
    void refreshServerStatus();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      await updatePushSettings({
        pushEnabled,
        pushProvider,
        onesignalAppId: onesignalAppId.trim(),
        fcmVapidKey: fcmVapidKey.trim(),
        ...(onesignalRestApiKey.trim()
          ? { onesignalRestApiKey: onesignalRestApiKey.trim() }
          : {}),
      });
      setOnesignalRestApiKey('');
      await refreshServerStatus();
      setStatusMsg('Notifications push setup saved (OneSignal / FCM / PWA Web Push).');
      window.setTimeout(() => setStatusMsg(null), 4000);
    } catch (err) {
      setErrorMsg(sanitizePushErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleTestPush = async () => {
    setTesting(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      if (notificationPermission !== 'granted') {
        await enablePushNotifications();
      }
      await sendTestPushNotification();
      await refreshServerStatus();
      setStatusMsg('Test push notification dispatched! Check your phone/browser notification bar.');
    } catch (err) {
      setErrorMsg(sanitizePushErrorMessage(err));
    } finally {
      setTesting(false);
    }
  };

  if (!isAdmin) {
    return null;
  }

  return (
    <>
      <Card
        id="admin-settings-notifications"
        className="p-4 sm:p-6 space-y-5 border-2 border-[#D4AF37]"
      >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#F5F5F5] dark:border-[#333333]">
        <div>
          <h2 className="text-lg font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-2">
            <BellRing className="h-5 w-5 text-[#D4AF37]" />
            Settings &gt; Notifications (OneSignal / FCM / Web Push)
          </h2>
          <p className="text-xs text-[#333333] dark:text-[#F5F5F5] mt-0.5">
            Configure outside-app phone notification bar alerts for Price Drops, Market Days, New Vendors, Orders, and Broadcasts.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void refreshServerStatus()}
          className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-[#333333] text-xs font-bold text-[#0A0A0A] dark:text-[#FFFFFF] hover:border-[#D4AF37] cursor-pointer shrink-0"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Refresh Devices</span>
        </button>
      </div>

      {/* Live Push Gateway Diagnostics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-xl border border-[#E5E5E5] dark:border-[#333333] bg-[#F8F8F8] dark:bg-[#121212] p-3">
          <p className="text-[11px] font-bold uppercase text-[#555555] dark:text-[#AAAAAA]">
            Subscribed Push Devices
          </p>
          <p className="text-xl font-mono font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] mt-0.5 tabular-nums">
            {serverInfo?.webPushSubscriberCount ?? serverInfo?.registeredCount ?? 0}
          </p>
        </div>
        <div className="rounded-xl border border-[#E5E5E5] dark:border-[#333333] bg-[#F8F8F8] dark:bg-[#121212] p-3">
          <p className="text-[11px] font-bold uppercase text-[#555555] dark:text-[#AAAAAA]">
            OneSignal Web SDK
          </p>
          <p className="text-sm font-extrabold text-[#16A34A] dark:text-[#25D366] mt-1 flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4" />
            <span>
              {serverInfo?.onesignalAppId
                ? 'Active & Ready'
                : serverInfo?.vapidPublicKey
                ? 'Active & Ready'
                : 'Initializing...'}
            </span>
          </p>
        </div>
        <div className="rounded-xl border border-[#E5E5E5] dark:border-[#333333] bg-[#F8F8F8] dark:bg-[#121212] p-3">
          <p className="text-[11px] font-bold uppercase text-[#555555] dark:text-[#AAAAAA]">
            OneSignal REST API Key
          </p>
          <p
            className={`text-sm font-extrabold mt-1 flex items-center gap-1.5 ${
              serverInfo?.hasOneSignalRestApiKey
                ? 'text-[#16A34A] dark:text-[#25D366]'
                : 'text-[#DC2626]'
            }`}
          >
            {serverInfo?.hasOneSignalRestApiKey ? (
              <KeyRound className="h-4 w-4 text-[#16A34A] dark:text-[#25D366]" />
            ) : (
              <AlertTriangle className="h-4 w-4 text-[#DC2626]" />
            )}
            <span>
              {serverInfo?.hasOneSignalRestApiKey
                ? 'Configured on Server'
                : 'Push Not Connected (Key Missing)'}
            </span>
          </p>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-[#DC2626] bg-[#FEF2F2] dark:bg-[#2A1010] px-4 py-2.5 text-xs font-bold text-[#991B1B] dark:text-[#FCA5A5] flex items-center gap-2"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 text-[#DC2626]" />
          <span>{errorMsg}</span>
        </div>
      )}
      {statusMsg && (
        <div className="rounded-xl border border-[#25D366] bg-[#25D366]/10 px-4 py-2.5 text-xs font-bold text-[#14532D] dark:text-[#25D366] flex items-center gap-2">
          <Check className="h-4 w-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[#E5E5E5] dark:border-[#333333] p-3.5">
          <div>
            <p className="text-sm font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
              Outside-App PWA Push Notifications
            </p>
            <p className="text-xs text-[#555555] dark:text-[#CCCCCC]">
              Send alerts to users&apos; phone notification bar when the app is closed.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={pushEnabled}
            onClick={() => setPushEnabled((prev) => !prev)}
            className={`h-10 px-4 rounded-lg text-xs font-extrabold cursor-pointer transition-colors shrink-0 ${
              pushEnabled
                ? 'bg-[#25D366] text-[#FFFFFF]'
                : 'bg-[#F5F5F5] dark:bg-[#1F1F1F] text-[#555555] dark:text-[#AAAAAA]'
            }`}
          >
            {pushEnabled ? 'Push ON' : 'Push OFF'}
          </button>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] block">
            Push Delivery Provider
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {(
              [
                { id: 'auto', label: 'Auto (All Ready)' },
                { id: 'onesignal', label: 'OneSignal' },
                { id: 'fcm', label: 'Custom VAPID' },
                { id: 'webpush', label: 'Built-in Web Push' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPushProvider(opt.id)}
                className={`h-10 px-3 rounded-lg text-xs font-extrabold border cursor-pointer transition-colors ${
                  pushProvider === opt.id
                    ? 'bg-[#D4AF37] text-[#0A0A0A] border-[#D4AF37]'
                    : 'bg-[#FFFFFF] dark:bg-[#0A0A0A] text-[#0A0A0A] dark:text-[#FFFFFF] border-[#E5E5E5] dark:border-[#333333]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-1.5">
              <Radio className="h-3.5 w-3.5 text-[#D4AF37]" />
              <span>OneSignal App ID (Optional)</span>
            </label>
            <Input
              value={onesignalAppId}
              onChange={(e) => setOnesignalAppId(e.target.value)}
              placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
              className="font-mono text-xs"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-1.5">
              <KeyRound className="h-3.5 w-3.5 text-[#D4AF37]" />
              <span>OneSignal REST API Key (Server Secret)</span>
            </label>
            <Input
              type="password"
              value={onesignalRestApiKey}
              onChange={(e) => setOnesignalRestApiKey(e.target.value)}
              placeholder={
                serverInfo?.hasOneSignalRestApiKey
                  ? 'Saved on server (enter new key to replace)'
                  : 'os_v2_app_...'
              }
              className="font-mono text-xs"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] block">
            Custom Web Push Certificate / VAPID Public Key (Optional)
          </label>
          <Input
            value={fcmVapidKey}
            onChange={(e) => setFcmVapidKey(e.target.value)}
            placeholder="B... (Optional VAPID Public Key)"
            className="font-mono text-xs"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <Button type="submit" disabled={saving} className="h-11 px-6 font-extrabold">
            <Check className="h-4 w-4" />
            <span>{saving ? 'Saving Push Settings...' : 'Save Notification Settings'}</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={testing}
            onClick={handleTestPush}
            className="h-11 px-5 font-bold"
          >
            <Send className="h-4 w-4" />
            <span>{testing ? 'Sending Test...' : 'Send Test Push'}</span>
          </Button>
        </div>
      </form>
    </Card>

    {/* Complete EGO OLE Push Notification System: Manual Sender, 21 Automated Templates & History */}
    <AdminCustomPushSystem />
    </>
  );
};
