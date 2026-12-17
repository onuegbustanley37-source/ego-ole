import React, { useEffect, useState } from 'react';
import { BellRing, CheckCircle2, X } from 'lucide-react';
import { useMarket } from '../context/MarketContext';
import { BrandLogo } from './BrandLogo';
import { Button } from './ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './ui/dialog';

const PUSH_PROMPT_SEEN_KEY = 'ego_ole_push_prompt_seen_v1';

export const PushPermissionModal: React.FC = () => {
  const {
    activeActorId,
    authModalOpen,
    notificationPermission,
    userNotificationPrefs,
    enablePushNotifications,
  } = useMarket();

  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (notificationPermission !== 'default' || userNotificationPrefs.pushOptIn) {
      return;
    }

    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;

    const handleInstalled = () => {
      if (Notification.permission === 'default') {
        setOpen(true);
      }
    };
    window.addEventListener('ego-ole-app-installed', handleInstalled);

    let timer: number | undefined;
    const shouldAutoPrompt = Boolean((activeActorId && !authModalOpen) || isStandalone);
    if (shouldAutoPrompt) {
      let seen = false;
      try {
        seen = localStorage.getItem(PUSH_PROMPT_SEEN_KEY) === '1';
      } catch {
        // ignore
      }
      if (!seen) {
        timer = window.setTimeout(() => {
          setOpen(true);
        }, 900);
      }
    }

    return () => {
      window.removeEventListener('ego-ole-app-installed', handleInstalled);
      if (timer !== undefined) {
        window.clearTimeout(timer);
      }
    };
  }, [activeActorId, authModalOpen, notificationPermission, userNotificationPrefs.pushOptIn]);

  const markPromptSeen = () => {
    try {
      localStorage.setItem(PUSH_PROMPT_SEEN_KEY, '1');
    } catch {
      // ignore
    }
  };

  const handleAllow = async () => {
    setBusy(true);
    try {
      await enablePushNotifications();
      markPromptSeen();
      setOpen(false);
    } catch {
      markPromptSeen();
      setOpen(false);
    } finally {
      setBusy(false);
    }
  };

  const handleNotNow = () => {
    markPromptSeen();
    setOpen(false);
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
            disabled={busy}
            className="min-h-[44px] font-bold"
          >
            Not Now
          </Button>
          <Button
            type="button"
            onClick={handleAllow}
            disabled={busy}
            className="min-h-[44px] bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#D4AF37]/90 font-extrabold px-6"
          >
            <BellRing className="h-4 w-4" />
            <span>{busy ? 'Enabling...' : 'Allow'}</span>
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};
