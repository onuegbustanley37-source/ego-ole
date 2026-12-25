import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Check,
  CheckCircle2,
  ListOrdered,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  ShieldAlert,
  Smartphone,
  Trash2,
} from 'lucide-react';
import { Button } from './ui/button';
import { Card } from './ui/card';
import { Input } from './ui/input';

interface PushQueueItem {
  id: string;
  type: 'new_product' | 'product_update' | 'scheduled' | 'general';
  title: string;
  message: string;
  audience: string;
  vendorId?: string;
  vendorName?: string;
  location?: string;
  status: 'waiting' | 'paused' | 'sent' | 'cancelled' | 'failed';
  scheduledFor: string;
  createdAtMs: number;
  reason?: string;
}

interface PushQueueLog {
  id: string;
  action: string;
  scope: string;
  reason?: string;
  adminName: string;
  createdAtMs: number;
}

interface PushQueueState {
  allProductPushPaused: boolean;
  newProductPushPaused: boolean;
  productUpdatePushPaused: boolean;
  scheduledPushPaused: boolean;
  emergencyStopped: boolean;
  pausedVendorIds: string[];
  pausedLocations: string[];
  queueLogs: PushQueueLog[];
  items: PushQueueItem[];
}

interface PushQueueApiResponse {
  ok?: boolean;
  error?: string;
  queueState?: PushQueueState;
}

async function readPushQueueJson(resp: Response): Promise<PushQueueApiResponse> {
  const raw = await resp.text();
  const trimmed = raw.trim();
  const contentType = (resp.headers.get('content-type') || '').toLowerCase();
  if (
    !trimmed ||
    (!contentType.includes('application/json') && !trimmed.startsWith('{') && !trimmed.startsWith('[')) ||
    trimmed.startsWith('<') ||
    trimmed.startsWith('The page')
  ) {
    throw new Error(
      `Push API returned HTTP ${resp.status} instead of JSON (${trimmed.slice(0, 60) || 'empty response'}). Check that /api/push/queue routes are deployed.`
    );
  }
  try {
    return JSON.parse(trimmed) as PushQueueApiResponse;
  } catch {
    throw new Error(`Push API returned invalid JSON (HTTP ${resp.status}).`);
  }
}

export const AdminPushControlPanel: React.FC<{ adminName?: string }> = ({ adminName = 'Admin' }) => {
  const [queueState, setQueueState] = useState<PushQueueState | null>(null);
  const [loading, setLoading] = useState(false);
  const [reasonInput, setReasonInput] = useState('');
  const [locationInput, setLocationInput] = useState('Awka');
  const [vendorIdInput, setVendorIdInput] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fetchQueueState = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const resp = await fetch('/api/push/queue', {
        cache: 'no-store',
        headers: { Accept: 'application/json' },
      });
      const data = await readPushQueueJson(resp);
      if (!resp.ok || !data.ok || !data.queueState) {
        throw new Error(data.error || `Unable to fetch push queue state (HTTP ${resp.status}).`);
      }
      setQueueState(data.queueState);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load push queue.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchQueueState();
  }, [fetchQueueState]);

  const sendControlAction = async (action: string, extra?: Record<string, unknown>) => {
    setError(null);
    setNotice(null);
    try {
      const resp = await fetch('/api/push/queue/control', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          action,
          reason: reasonInput.trim() || undefined,
          adminName,
          ...extra,
        }),
      });
      const data = await readPushQueueJson(resp);
      if (!resp.ok || !data.ok || !data.queueState) {
        throw new Error(data.error || `Action failed (HTTP ${resp.status}).`);
      }
      setQueueState(data.queueState);
      setNotice(`Successfully executed: ${action.replace(/_/g, ' ')}`);
      setReasonInput('');
      await fetchQueueState();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to execute push action.');
    }
  };

  const handleClearQueue = async () => {
    setError(null);
    setNotice(null);
    try {
      const resp = await fetch('/api/push/queue/clear', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ adminName, reason: reasonInput.trim() || 'Queue cleared by admin' }),
      });
      const data = await readPushQueueJson(resp);
      if (!resp.ok || !data.ok || !data.queueState) {
        throw new Error(data.error || `Clear queue failed (HTTP ${resp.status}).`);
      }
      setQueueState(data.queueState);
      setNotice('Push queue cleared successfully.');
      setReasonInput('');
      await fetchQueueState();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to clear push queue.');
    }
  };

  const waitingCount =
    queueState?.items?.filter((i) => i.status === 'waiting' || i.status === 'paused').length || 0;

  const isPaused = Boolean(
    queueState &&
      (queueState.emergencyStopped ||
        queueState.allProductPushPaused ||
        queueState.newProductPushPaused ||
        queueState.productUpdatePushPaused ||
        queueState.scheduledPushPaused)
  );

  return (
    <div className="space-y-6">
      {/* Dynamic Status Banners — never claim PUSH RESUMED if queueState failed to load */}
      {!queueState ? (
        <div
          role="status"
          className={`rounded-2xl border p-4 text-xs sm:text-sm font-extrabold flex items-center gap-3 ${
            error
              ? 'border-red-300 bg-red-50 dark:bg-red-950/20 text-red-900 dark:text-red-200'
              : 'border-[#D4AF37]/40 bg-[#FFFBEB] dark:bg-[#1E1A0D] text-[#78350F] dark:text-[#FDE68A]'
          }`}
        >
          <AlertTriangle className="h-5 w-5 shrink-0" />
          <div>
            <p className="text-xs font-black uppercase tracking-wide">
              {loading
                ? 'Loading Push Queue Status...'
                : 'Push Queue Unavailable — Verify /api/push/queue Endpoint'}
            </p>
          </div>
        </div>
      ) : queueState.emergencyStopped ? (
        <div
          role="alert"
          className="rounded-2xl border-2 border-[#DC2626] bg-[#FEF2F2] dark:bg-[#2A1010] p-4 text-xs sm:text-sm font-extrabold text-[#991B1B] dark:text-[#FCA5A5] flex items-center justify-between gap-3 shadow-lg"
        >
          <div className="flex items-center gap-3">
            <ShieldAlert className="h-6 w-6 text-[#DC2626] shrink-0 animate-pulse" />
            <div>
              <p className="text-sm font-black uppercase tracking-wide">
                EMERGENCY STOP ACTIVE — ALL PUSH NOTIFICATIONS HALTED
              </p>
              <p className="text-xs font-semibold opacity-90">
                {waitingCount} messages holding in queue. No push is leaving the server.
              </p>
            </div>
          </div>
          <Button
            type="button"
            size="sm"
            onClick={() => void sendControlAction('resume_emergency')}
            className="bg-[#16A34A] hover:bg-[#15803D] text-[#FFFFFF] font-extrabold shrink-0"
          >
            Resume All Push
          </Button>
        </div>
      ) : isPaused ? (
        <div
          role="alert"
          className="rounded-2xl border-2 border-[#D4AF37] bg-[#FFFBEB] dark:bg-[#1E1A0D] p-4 text-xs sm:text-sm font-extrabold text-[#78350F] dark:text-[#FDE68A] flex items-center justify-between gap-3 shadow-md"
        >
          <div className="flex items-center gap-3">
            <PauseCircle className="h-6 w-6 text-[#D4AF37] shrink-0" />
            <div>
              <p className="text-sm font-black uppercase tracking-wide">
                PUSH PAUSED — No product push dey go now
              </p>
              <p className="text-xs font-semibold opacity-90">
                {waitingCount} messages dey for Queue, dey wait.
              </p>
            </div>
          </div>
          <Button
            type="button"
            size="sm"
            onClick={() => void sendControlAction('resume_all_product')}
            className="bg-[#16A34A] hover:bg-[#15803D] text-[#FFFFFF] font-extrabold shrink-0"
          >
            Resume All
          </Button>
        </div>
      ) : (
        <div
          role="alert"
          className="rounded-2xl border border-emerald-300 bg-emerald-50 dark:bg-emerald-950/20 p-4 text-xs sm:text-sm font-extrabold text-emerald-900 dark:text-emerald-200 flex items-center gap-3"
        >
          <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
          <div>
            <p className="text-xs font-black uppercase tracking-wide">
              PUSH RESUMED — Queue dey move again ({waitingCount} waiting)
            </p>
          </div>
        </div>
      )}

      {notice && (
        <div className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-900">
          {notice}
        </div>
      )}
      {error && (
        <div className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs font-bold text-red-900">
          {error}
        </div>
      )}

      {/* Admin Reason Input & Master Switches Card */}
      <Card className="p-4 sm:p-6 border-2 border-[#D4AF37] space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-[#E5E5E5] dark:border-[#333333]">
          <div>
            <h3 className="text-base sm:text-lg font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-2">
              <Smartphone className="h-5 w-5 text-[#D4AF37]" />
              Master Push Control &amp; Queue Switches
            </h3>
            <p className="text-xs text-[#666666] dark:text-[#AAAAAA]">
              Instantly pause or resume new product push, product updates, and scheduled broadcasts.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void fetchQueueState()}
              disabled={loading}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
          </div>
        </div>

        {/* Reason Input */}
        <div className="space-y-1.5 bg-[#F9F9F9] dark:bg-[#141414] p-3 rounded-xl border border-[#E5E5E5] dark:border-[#262626]">
          <label className="block text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
            Optional Pause / Resume Reason (logged for audit):
          </label>
          <Input
            type="text"
            value={reasonInput}
            onChange={(e) => setReasonInput(e.target.value)}
            placeholder="e.g. Pause because too many updates today / wrong price check"
            className="h-10 text-xs bg-white text-[#0A0A0A]"
          />
        </div>

        {/* Master Switches Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* All Product Push */}
          <div className="p-3 rounded-xl border border-[#E5E5E5] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#0A0A0A] space-y-2.5">
            <div className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
              All Product Push
            </div>
            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                disabled={Boolean(queueState?.allProductPushPaused)}
                onClick={() => void sendControlAction('pause_all_product')}
                className="flex-1 bg-red-600 hover:bg-red-700 text-white font-extrabold text-xs"
              >
                <PauseCircle className="h-3.5 w-3.5" /> Pause
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={!queueState?.allProductPushPaused}
                onClick={() => void sendControlAction('resume_all_product')}
                className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs"
              >
                <PlayCircle className="h-3.5 w-3.5" /> Resume
              </Button>
            </div>
          </div>

          {/* New Product Push */}
          <div className="p-3 rounded-xl border border-[#E5E5E5] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#0A0A0A] space-y-2.5">
            <div className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
              New Product Push
            </div>
            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                disabled={Boolean(queueState?.newProductPushPaused)}
                onClick={() => void sendControlAction('pause_new_product')}
                className="flex-1 bg-red-600 hover:bg-red-700 text-white font-extrabold text-xs"
              >
                <PauseCircle className="h-3.5 w-3.5" /> Pause
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={!queueState?.newProductPushPaused}
                onClick={() => void sendControlAction('resume_new_product')}
                className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs"
              >
                <PlayCircle className="h-3.5 w-3.5" /> Resume
              </Button>
            </div>
          </div>

          {/* Product Update Push */}
          <div className="p-3 rounded-xl border border-[#E5E5E5] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#0A0A0A] space-y-2.5">
            <div className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
              Product Update Push
            </div>
            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                disabled={Boolean(queueState?.productUpdatePushPaused)}
                onClick={() => void sendControlAction('pause_update_product')}
                className="flex-1 bg-red-600 hover:bg-red-700 text-white font-extrabold text-xs"
              >
                <PauseCircle className="h-3.5 w-3.5" /> Pause
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={!queueState?.productUpdatePushPaused}
                onClick={() => void sendControlAction('resume_update_product')}
                className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs"
              >
                <PlayCircle className="h-3.5 w-3.5" /> Resume
              </Button>
            </div>
          </div>

          {/* Scheduled Push */}
          <div className="p-3 rounded-xl border border-[#E5E5E5] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#0A0A0A] space-y-2.5">
            <div className="text-xs font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
              Scheduled Push
            </div>
            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                disabled={Boolean(queueState?.scheduledPushPaused)}
                onClick={() => void sendControlAction('pause_scheduled')}
                className="flex-1 bg-red-600 hover:bg-red-700 text-white font-extrabold text-xs"
              >
                <PauseCircle className="h-3.5 w-3.5" /> Pause
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={!queueState?.scheduledPushPaused}
                onClick={() => void sendControlAction('resume_scheduled')}
                className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs"
              >
                <PlayCircle className="h-3.5 w-3.5" /> Resume
              </Button>
            </div>
          </div>
        </div>

        {/* Emergency Stop + Location Pause Row */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
          <div className="p-4 rounded-xl border-2 border-red-400 bg-red-50/50 dark:bg-red-950/20 space-y-3">
            <div className="flex items-center gap-2 font-black text-red-900 dark:text-red-200 text-xs uppercase tracking-wider">
              <ShieldAlert className="h-4 w-4 text-red-600" />
              Emergency Stop
            </div>
            <p className="text-xs text-[#555555] dark:text-[#CCCCCC]">
              Stops everything including scheduled pushes immediately for urgent scam or wrong price case.
            </p>
            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                disabled={Boolean(queueState?.emergencyStopped)}
                onClick={() => void sendControlAction('emergency_stop')}
                className="bg-red-700 hover:bg-red-800 text-white font-extrabold text-xs"
              >
                Emergency Stop All Push
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={!queueState?.emergencyStopped}
                onClick={() => void sendControlAction('resume_emergency')}
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs"
              >
                Resume All
              </Button>
            </div>
          </div>

          <div className="p-4 rounded-xl border border-[#D4AF37]/50 bg-[#FFFDF7] dark:bg-[#17140D] space-y-3">
            <div className="flex items-center gap-2 font-black text-[#0A0A0A] dark:text-[#FFFFFF] text-xs uppercase tracking-wider">
              <Bell className="h-4 w-4 text-[#D4AF37]" />
              Location Push Pause
            </div>
            <p className="text-xs text-[#555555] dark:text-[#CCCCCC]">
              Pause push for one specific location (e.g. Awka, Onitsha) while other locations continue.
            </p>
            <div className="flex gap-2">
              <Input
                type="text"
                value={locationInput}
                onChange={(e) => setLocationInput(e.target.value)}
                placeholder="Location (e.g. Awka)"
                className="h-9 text-xs bg-white text-[#0A0A0A]"
              />
              <Button
                type="button"
                size="sm"
                onClick={() => void sendControlAction('pause_location', { location: locationInput.trim() })}
                className="bg-[#0A0A0A] text-[#D4AF37] hover:bg-[#1F1F1F] font-extrabold text-xs shrink-0"
              >
                Pause Location
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void sendControlAction('resume_location', { location: locationInput.trim() })}
                className="text-xs shrink-0"
              >
                Resume Location
              </Button>
            </div>
            {queueState?.pausedLocations && queueState.pausedLocations.length > 0 && (
              <p className="text-[11px] font-bold text-red-700">
                Paused Locations: {queueState.pausedLocations.join(', ')}
              </p>
            )}
          </div>
        </div>
      </Card>

      {/* Queue List & Management */}
      <Card className="p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E5E5E5] dark:border-[#333333]">
          <div>
            <h3 className="text-base font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-2">
              <ListOrdered className="h-4 w-4 text-[#D4AF37]" />
              Push Message Queue ({waitingCount} waiting)
            </h3>
            <p className="text-xs text-[#666666] dark:text-[#AAAAAA]">
              Messages waiting to be sent when queue is active. First Come First Serve (FIFO).
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              onClick={() => void sendControlAction('resume_all_product')}
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs"
            >
              Resume All Queue
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handleClearQueue()}
              className="border-red-300 text-red-700 hover:bg-red-50 font-extrabold text-xs"
            >
              <Trash2 className="h-3.5 w-3.5" /> Clear Queue
            </Button>
          </div>
        </div>

        {!queueState?.items || queueState.items.length === 0 ? (
          <p className="text-xs text-[#666666] dark:text-[#AAAAAA] py-4 text-center">
            Push Queue is currently empty.
          </p>
        ) : (
          <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
            {queueState.items.map((item) => (
              <div
                key={item.id}
                className="rounded-lg border border-[#E5E5E5] dark:border-[#262626] p-3 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-[#FAFAFA] dark:bg-[#141414]"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-2">
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-black uppercase bg-[#D4AF37]/20 text-[#8A6213] dark:text-[#D4AF37]">
                      {item.type}
                    </span>
                    <span className="truncate">{item.title}</span>
                  </div>
                  <p className="text-[#555555] dark:text-[#CCCCCC] line-clamp-1">{item.message}</p>
                  <p className="text-[10px] text-[#777777]">
                    Audience: {item.audience} {item.location ? `· Location: ${item.location}` : ''} · {new Date(item.createdAtMs).toLocaleString('en-NG')}
                  </p>
                </div>
                <span
                  className={`px-2 py-1 rounded text-[10px] font-extrabold uppercase shrink-0 ${
                    item.status === 'waiting' || item.status === 'paused'
                      ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
                      : 'bg-emerald-100 text-emerald-800'
                  }`}
                >
                  {item.status === 'paused' ? 'Paused / Waiting' : item.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Queue Audit Logs */}
      <Card className="p-4 sm:p-6 space-y-3">
        <h3 className="text-base font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">
          Push Control Audit Logs
        </h3>
        {!queueState?.queueLogs || queueState.queueLogs.length === 0 ? (
          <p className="text-xs text-[#666666] dark:text-[#AAAAAA]">No push control actions logged yet.</p>
        ) : (
          <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
            {queueState.queueLogs.map((log) => (
              <div
                key={log.id}
                className="rounded-md border border-[#EEEEEE] dark:border-[#242424] px-3 py-2 text-xs flex items-center justify-between gap-2"
              >
                <div>
                  <span className="font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF]">{log.adminName}</span>{' '}
                  executed <span className="font-bold text-[#D4AF37]">{log.action}</span> (Scope:{' '}
                  {log.scope}) {log.reason ? `— "${log.reason}"` : ''}
                </div>
                <span className="text-[11px] text-[#777777] whitespace-nowrap">
                  {new Date(log.createdAtMs).toLocaleString('en-NG')}
                </span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
};
