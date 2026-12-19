import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BellRing, CheckCircle2, Loader2, X } from 'lucide-react';
import { useMarket } from '../context/MarketContext';
import { BrandLogo } from './BrandLogo';
import { Button } from './ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './ui/dialog';

const PUSH_PROMPT_SEEN_KEY = 'ego_ole_push_prompt_seen_v1';
const PUSH_PROMPT_DISMISSED_UNTIL_KEY = 'ego_ole_push_prompt_dismissed_until';
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

function isDismissedWithin7Days(): boolean {
  try {
    const untilStr = localStorage.getItem(PUSH_PROMPT_DISMISSED_UNTIL_KEY);
    if (untilStr) {
      const until = Number(untilStr);
      if (!isNaN(until)) {
        return Date.now() < until;
      }
    }
    const legacySeen = localStorage.getItem(PUSH_PROMPT_SEEN_KEY);
    if (legacySeen === '1') {
      saveDismissedFor7Days();
      return true;
    }
  } catch {
    // ignore
  }
  return false;
}

function saveDismissedFor7Days(): void {
  try {
    const nextAllowed = Date.now() + SEVEN_DAYS_MS;
    localStorage.setItem(PUSH_PROMPT_DISMISSED_UNTIL_KEY, String(nextAllowed));
    localStorage.setItem(PUSH_PROMPT_SEEN_KEY, '1');
  } catch {
    // ignore
  }
}

export const PushPermissionModal: React.FC = () => {
  const navigate = useNavigate();
  const {
    activeActorId,
    authModalOpen,
    notificationPermission,
    userNotificationPrefs,
    enablePushNotifications,
  } = useMarket();

  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [clicked, setClicked] = useState(false);
  const timeoutRef = useRef<number | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (notificationPermission !== 'default' || userNotificationPrefs.pushOptIn) {
      return;
    }
    if (isDismissedWithin7Days()) {
      return;
    }

    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;

    const handleInstalled = () => {
      if (Notification.permission === 'default' && !isDismissedWithin7Days()) {
        setOpen(true);
      }
    };
    window.addEventListener('ego-ole-app-installed', handleInstalled);

    let timer: number | undefined;
    const shouldAutoPrompt = Boolean((activeActorId && !authModalOpen) || isStandalone);
    if (shouldAutoPrompt) {
      timer = window.setTimeout(() => {
        if (!isDismissedWithin7Days()) {
          setOpen(true);
        }
      }, 900);
    }

    return () => {
      window.removeEventListener('ego-ole-app-installed', handleInstalled);
      if (timer !== undefined) {
        window.clearTimeout(timer);
      }
      if (timeoutRef.current !== null) {
        window.clearTimeout(timeoutRef.current);
      }
    };
  }, [activeActorId, authModalOpen, notificationPermission, userNotificationPrefs.pushOptIn]);

  const handleNotNow = () => {
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    saveDismissedFor7Days();
    setBusy(false);
    setClicked(false);
    setOpen(false);
    navigate('/');
  };

  const handleAllow = async () => {
    if (busy || clicked) return;
    setClicked(true);
    setBusy(true);

    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      if (timeoutRef.current !== null) {
        window.clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
      saveDismissedFor7Days();
      setOpen(false);
      setBusy(false);
      setClicked(false);
      navigate('/');
    };

    // Absolute MAX 5 seconds loading timer - ALWAYS closes popup and goes to home page
    timeoutRef.current = window.setTimeout(() => {
      finish();
    }, 5000);

    try {
      // Race permission & push setup against a 4.5s deadline
      const task = (async () => {
        try {
          if ('Notification' in window && Notification.permission === 'default') {
            await Notification.requestPermission();
          }
          await enablePushNotifications();
        } catch (innerErr) {
          console.warn('[PriceAlerts] Permission setup handled safely:', innerErr);
        }
      })();

      await Promise.race([
        task,
        new Promise<void>((resolve) => window.setTimeout(resolve, 4500)),
      ]);
    } catch (err) {
      console.warn('[PriceAlerts] Push notification error caught:', err);
    } finally {
      finish();
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          handleNotNow();
        } else {
          setOpen(true);
        }
      }}
    >
      <DialogContent className="max-w-md border-2 border-[#D4AF37]">
        <DialogHeader>
          <div className="flex items-center justify-between gap-2 pb-1">
            <div className="flex items-center gap-2.5">
              <BrandLogo sizeClass="h-10 w-10 shrink-0" />
              <span className="inline-flex items-center gap-1 rounded-md bg-[#D4AF37]/15 px-2.5 py-1 text-[11px] font-extrabold text-[#8A6213] dark:text-[#D4AF37]">
                <BellRing className="h-3.5 w-3.5" />
                PRICE ALERTS
              </span>
            </div>
            <button
              type="button"
              onClick={handleNotNow}
              aria-label="Close alert prompt"
              className="rounded-lg p-1.5 text-[#555555] hover:bg-[#F5F5F5] dark:text-[#CCCCCC] dark:hover:bg-[#1F1F1F] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <DialogTitle className="text-lg sm:text-xl font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] pt-1">
            Allow EGO OLE to send you Price Alerts?
          </DialogTitle>
          <DialogDescription className="text-xs sm:text-sm text-[#333333] dark:text-[#CCCCCC]">
            Get instant notifications in your phone notification bar even when the EGO OLE app is closed:
          </DialogDescription>
        </DialogHeader>

        <ul className="space-y-2 rounded-xl border border-[#E5E5E5] dark:border-[#333333] bg-[#F8F8F8] dark:bg-[#121212] p-3.5 text-xs text-[#0A0A0A] dark:text-[#F5F5F5]">
          <li className="flex items-start gap-2">
            <CheckCircle2 className="h-4 w-4 text-[#16A34A] shrink-0 mt-0.5" />
            <span>Price drop alerts when tomatoes, yam, garri, or onions fall in price</span>
          </li>
          <li className="flex items-start gap-2">
            <CheckCircle2 className="h-4 w-4 text-[#16A34A] shrink-0 mt-0.5" />
            <span>Eke, Orie, Afor &amp; Nkwo market day morning reminders</span>
          </li>
          <li className="flex items-start gap-2">
            <CheckCircle2 className="h-4 w-4 text-[#16A34A] shrink-0 mt-0.5" />
            <span>Order confirmations &amp; new verified vendors in your market</span>
          </li>
        </ul>

        <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-2">
          <Button
            type="button"
            variant="outline"
            onClick={handleNotNow}
            className="min-h-[44px] font-bold"
          >
            Not Now
          </Button>
          <Button
            type="button"
            onClick={handleAllow}
            disabled={busy || clicked}
            className="min-h-[44px] bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 font-extrabold px-6 disabled:opacity-70 disabled:cursor-not-allowed"
          >
            {busy ? (
              <span className="flex items-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin text-[#0A0A0A]" />
                <span>Enabling...</span>
              </span>
            ) : (
              <span className="flex items-center gap-2">
                <BellRing className="h-4 w-4" />
                <span>Allow</span>
              </span>
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};
