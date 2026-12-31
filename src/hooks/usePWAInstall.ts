import { useCallback, useEffect, useState } from 'react';
import { isInstallAlreadyTrackedRecently, recordAppInstallApi } from '../lib/appInstalls';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

declare global {
  interface Window {
    deferredInstallPrompt?: BeforeInstallPromptEvent | null;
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

function detectIsIOS(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent.toLowerCase();
  const isIOSUA = /iphone|ipad|ipod/.test(ua);
  const isIPadOS =
    window.navigator.platform === 'MacIntel' && (window.navigator.maxTouchPoints || 0) > 1;
  return isIOSUA || isIPadOS;
}

function detectNativePromptSupport(): boolean {
  if (typeof window === 'undefined') return false;
  if (detectIsIOS()) return false;
  const ua = window.navigator.userAgent.toLowerCase();
  const isChromiumFamily = /chrome|crios|edg|samsungbrowser|opr|opera/.test(ua);
  return 'onbeforeinstallprompt' in window || isChromiumFamily;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(() =>
    typeof window !== 'undefined'
      ? window.deferredInstallPrompt ?? window.__egoOleDeferredPrompt ?? null
      : null
  );
  const [isInstalled, setIsInstalled] = useState<boolean>(() => getIsStandalone());
  const [justInstalled, setJustInstalled] = useState<boolean>(false);
  const [isIOS, setIsIOS] = useState<boolean>(() => detectIsIOS());
  const [isAndroid, setIsAndroid] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? /android/.test(window.navigator.userAgent.toLowerCase())
      : false
  );
  const [isNativePromptSupported, setIsNativePromptSupported] = useState<boolean>(() =>
    detectNativePromptSupport()
  );

  useEffect(() => {
    const mediaQuery = window.matchMedia('(display-mode: standalone)');
    const checkStandalone = () => getIsStandalone();

    setIsInstalled(checkStandalone());
    setIsIOS(detectIsIOS());
    setIsAndroid(/android/.test(window.navigator.userAgent.toLowerCase()));
    setIsNativePromptSupported(detectNativePromptSupport());

    const existingEarly = window.deferredInstallPrompt ?? window.__egoOleDeferredPrompt ?? null;
    if (existingEarly) {
      window.deferredInstallPrompt = existingEarly;
      window.__egoOleDeferredPrompt = existingEarly;
      setDeferredPrompt(existingEarly);
    }

    const handleDisplayModeChange = () => {
      setIsInstalled(checkStandalone());
    };

    const handleEarlyPromptReady = () => {
      const ready = window.deferredInstallPrompt ?? window.__egoOleDeferredPrompt ?? null;
      if (ready) {
        setDeferredPrompt(ready);
      }
    };

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      const promptEvent = e as BeforeInstallPromptEvent;
      window.deferredInstallPrompt = promptEvent;
      window.__egoOleDeferredPrompt = promptEvent;
      setDeferredPrompt(promptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setJustInstalled(false);
      setDeferredPrompt(null);
      window.deferredInstallPrompt = null;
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
    window.addEventListener('ego-ole-prompt-ready', handleEarlyPromptReady);
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      mediaQuery.removeEventListener?.('change', handleDisplayModeChange);
      window.removeEventListener('ego-ole-prompt-ready', handleEarlyPromptReady);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const triggerInstallPrompt = useCallback(async (): Promise<InstallPromptResult> => {
    const promptToUse =
      window.deferredInstallPrompt ?? window.__egoOleDeferredPrompt ?? deferredPrompt;
    if (!promptToUse) return 'unavailable';
    try {
      // Invoke prompt() synchronously inside the click handler gesture before any await
      const promptCall = promptToUse.prompt();
      window.deferredInstallPrompt = null;
      window.__egoOleDeferredPrompt = null;
      setDeferredPrompt(null);
      await promptCall;
      const { outcome } = await promptToUse.userChoice;
      if (outcome === 'accepted') {
        setIsInstalled(true);
        setJustInstalled(false);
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
      window.deferredInstallPrompt = null;
      window.__egoOleDeferredPrompt = null;
      setDeferredPrompt(null);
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
    justInstalled,
    isIOS,
    isAndroid,
    isNativePromptSupported,
    install,
    triggerInstallPrompt,
  };
}
