import { useCallback, useEffect, useState } from 'react';
import { isInstallAlreadyTrackedRecently, recordAppInstallApi } from '../lib/appInstalls';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

declare global {
  interface Window {
    __egoOleDeferredPrompt?: BeforeInstallPromptEvent | null;
  }
}

export type InstallPromptResult = 'installed' | 'dismissed' | 'unavailable';

function getIsStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)').matches === true ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true ||
    (typeof document !== 'undefined' && document.referrer.startsWith('android-app://'))
  );
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(() =>
    typeof window !== 'undefined' ? window.__egoOleDeferredPrompt ?? null : null
  );
  const [isInstalled, setIsInstalled] = useState<boolean>(() => getIsStandalone());
  const [isIOS, setIsIOS] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? /iphone|ipad|ipod/.test(window.navigator.userAgent.toLowerCase())
      : false
  );
  const [isAndroid, setIsAndroid] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? /android/.test(window.navigator.userAgent.toLowerCase())
      : false
  );

  useEffect(() => {
    const mediaQuery = window.matchMedia('(display-mode: standalone)');
    const checkStandalone = () => getIsStandalone();

    setIsInstalled(checkStandalone());

    const userAgent = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(userAgent));
    setIsAndroid(/android/.test(userAgent));

    if (window.__egoOleDeferredPrompt) {
      setDeferredPrompt(window.__egoOleDeferredPrompt);
    }

    const handleDisplayModeChange = () => {
      setIsInstalled(checkStandalone());
    };

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      const promptEvent = e as BeforeInstallPromptEvent;
      window.__egoOleDeferredPrompt = promptEvent;
      setDeferredPrompt(promptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      window.__egoOleDeferredPrompt = null;
      if (!isInstallAlreadyTrackedRecently()) {
        void recordAppInstallApi({ source: 'appinstalled' }).then((res) => {
          window.dispatchEvent(
            new CustomEvent('ego-ole-app-installed', { detail: res?.install })
          );
        });
      } else {
        window.dispatchEvent(new CustomEvent('ego-ole-app-installed'));
      }
    };

    mediaQuery.addEventListener?.('change', handleDisplayModeChange);
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      mediaQuery.removeEventListener?.('change', handleDisplayModeChange);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const triggerInstallPrompt = useCallback(async (): Promise<InstallPromptResult> => {
    const promptToUse = deferredPrompt || window.__egoOleDeferredPrompt;
    if (!promptToUse) return 'unavailable';
    try {
      await promptToUse.prompt();
      const { outcome } = await promptToUse.userChoice;
      if (outcome === 'accepted') {
        setIsInstalled(true);
        setDeferredPrompt(null);
        window.__egoOleDeferredPrompt = null;
        if (!isInstallAlreadyTrackedRecently()) {
          void recordAppInstallApi({ source: 'pwa_prompt' }).then((res) => {
            window.dispatchEvent(
              new CustomEvent('ego-ole-app-installed', { detail: res?.install })
            );
          });
        } else {
          window.dispatchEvent(new CustomEvent('ego-ole-app-installed'));
        }
        return 'installed';
      }
      return 'dismissed';
    } catch {
      return 'unavailable';
    }
  }, [deferredPrompt]);

  const install = useCallback(async () => {
    const result = await triggerInstallPrompt();
    return result === 'installed';
  }, [triggerInstallPrompt]);

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isIOS,
    isAndroid,
    install,
    triggerInstallPrompt,
  };
}
