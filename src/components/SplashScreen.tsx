import React, { useEffect, useState } from 'react';
import { useMarket } from '../context/MarketContext';
import { EgoOleSplashLockup } from './EgoOleSplashLockup';

const SPLASH_SESSION_KEY = 'ego_ole_splash_seen';

export const SplashScreen: React.FC = () => {
  const { authReady } = useMarket();
  const [shouldRender, setShouldRender] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(SPLASH_SESSION_KEY) !== '1';
    } catch {
      return true;
    }
  });
  const [isFading, setIsFading] = useState(false);
  const [minDelayDone, setMinDelayDone] = useState(false);

  useEffect(() => {
    if (!shouldRender) return;
    const minTimer = window.setTimeout(() => {
      setMinDelayDone(true);
    }, 550);
    // Safety fallback: fade out quickly and unconditionally unmount by 3 seconds even if data/plans/auth hang
    const maxFadeTimer = window.setTimeout(() => {
      setIsFading(true);
    }, 2200);
    const hardUnmountTimer = window.setTimeout(() => {
      try {
        sessionStorage.setItem(SPLASH_SESSION_KEY, '1');
      } catch {
        // ignore storage failure
      }
      setShouldRender(false);
    }, 3000);
    return () => {
      window.clearTimeout(minTimer);
      window.clearTimeout(maxFadeTimer);
      window.clearTimeout(hardUnmountTimer);
    };
  }, [shouldRender]);

  useEffect(() => {
    if (!shouldRender) return;
    if (authReady && minDelayDone) {
      setIsFading(true);
    }
  }, [shouldRender, authReady, minDelayDone]);

  useEffect(() => {
    if (!isFading) return;
    try {
      sessionStorage.setItem(SPLASH_SESSION_KEY, '1');
    } catch {
      // ignore storage failure
    }
    const hideTimer = window.setTimeout(() => {
      setShouldRender(false);
    }, 280);
    return () => window.clearTimeout(hideTimer);
  }, [isFading]);

  if (!shouldRender) return null;

  return (
    <div
      role="status"
      aria-label="Loading EGO OLE"
      className={`fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-[#0A1931] px-6 transition-opacity duration-300 ease-out ${
        isFading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className="flex flex-col items-center justify-center w-full max-w-xs">
        <EgoOleSplashLockup variant="splash" />
        <div
          aria-hidden="true"
          className="mt-7 h-1 w-28 overflow-hidden rounded-full bg-[#FFFFFF]/15"
        >
          <div className="h-full w-1/2 animate-pulse rounded-full bg-[#E5B84B]" />
        </div>
      </div>
    </div>
  );
};
