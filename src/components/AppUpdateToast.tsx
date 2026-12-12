import React, { useEffect, useRef, useState } from 'react';
import { RefreshCw, Sparkles } from 'lucide-react';
import { applyAppUpdateNow, getPendingAppUpdate } from '../lib/appVersion';
import { Button } from './ui/button';

export const AppUpdateToast: React.FC = () => {
  const [needRefresh, setNeedRefresh] = useState(false);
  const [nextVersion, setNextVersion] = useState<string | null>(null);
  const [countdown, setCountdown] = useState(5);
  const [applying, setApplying] = useState(false);
  const triggeredRef = useRef(false);

  useEffect(() => {
    const pending = getPendingAppUpdate();
    if (pending && !triggeredRef.current) {
      triggeredRef.current = true;
      setNextVersion(pending.version);
      setCountdown(5);
      setNeedRefresh(true);
    }

    const handleNeedRefresh = (ev: Event) => {
      const customEv = ev as CustomEvent<{ version?: string }>;
      if (customEv?.detail?.version) {
        setNextVersion(customEv.detail.version);
      }
      if (!triggeredRef.current) {
        triggeredRef.current = true;
        setCountdown(5);
        setNeedRefresh(true);
      }
    };

    window.addEventListener('sw-need-refresh', handleNeedRefresh);

    const handleControllerChange = () => {
      window.location.reload();
    };

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('controllerchange', handleControllerChange);
    }

    return () => {
      window.removeEventListener('sw-need-refresh', handleNeedRefresh);
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('controllerchange', handleControllerChange);
      }
    };
  }, []);

  useEffect(() => {
    if (!needRefresh || applying) return;
    const interval = window.setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          window.clearInterval(interval);
          setApplying(true);
          void applyAppUpdateNow();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [needRefresh, applying]);

  if (!needRefresh) return null;

  const handleRefreshClick = () => {
    if (applying) return;
    setApplying(true);
    void applyAppUpdateNow();
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-16 lg:bottom-4 right-3 sm:right-4 z-50 max-w-sm rounded-2xl border-2 border-[#D4AF37] bg-[#0A0A0A] text-[#FFFFFF] p-4 shadow-2xl flex flex-col gap-2.5"
    >
      <div className="flex items-start gap-3">
        <div className="h-10 w-10 rounded-xl bg-[#D4AF37]/20 border border-[#D4AF37] flex items-center justify-center text-[#D4AF37] shrink-0">
          <Sparkles className="h-5 w-5" />
        </div>
        <div className="space-y-0.5">
          <p className="text-sm font-extrabold text-[#FFFFFF]">
            New update available - Tap to Refresh
            {nextVersion ? ` (v${nextVersion})` : ''}
          </p>
          <p className="text-xs text-[#E5E7EB]">
            {applying
              ? 'Loading latest prices and stalls...'
              : `Auto-refreshing in ${countdown}s...`}
          </p>
        </div>
      </div>
      <div className="flex items-center justify-end gap-2 pt-0.5">
        <Button
          type="button"
          onClick={handleRefreshClick}
          disabled={applying}
          size="sm"
          className="w-full bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#E8C15A] font-extrabold text-xs h-9 rounded-xl flex items-center justify-center gap-1.5"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${applying ? 'animate-spin' : ''}`} />
          <span>{applying ? 'Refreshing...' : 'Tap to Refresh'}</span>
        </Button>
      </div>
    </div>
  );
};
