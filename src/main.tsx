import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import {
  applyAppUpdateNow,
  checkForAppUpdate,
  markCurrentVersionActive,
  registerUpdateSW,
} from './lib/appVersion';
import { bootstrapOneSignal } from './lib/pushNotifications';
import './index.css';

if (typeof window !== 'undefined') {
  markCurrentVersionActive();

  // Clear obsolete caches silently once per app version bump (never force-reload open tabs)
  try {
    const cacheVerKey = 'ego_ole_sw_cache_ver';
    const currentVer = '1.3.3';
    if (window.localStorage.getItem(cacheVerKey) !== currentVer) {
      window.localStorage.setItem(cacheVerKey, currentVer);
      if ('caches' in window && typeof window.caches.keys === 'function') {
        void window.caches
          .keys()
          .then((keys) =>
            Promise.all(
              keys
                .filter((k) => !k.includes('v1.3.3'))
                .map((k) => window.caches.delete(k))
            )
          )
          .catch(() => {});
      }
    }
  } catch {
    // Non-blocking in restricted storage contexts
  }

  // Register root PWA service worker FIRST so it owns '/' before OneSignal initializes on '/push/onesignal/'
  if ('serviceWorker' in navigator) {
    if (import.meta.env.PROD) {
      const updateSW = registerSW({
        immediate: true,
        onNeedRefresh() {
          // Never force-reload open pages automatically; skipWaiting + clientsClaim updates SW cleanly
        },
        onNeedReload() {
          // Explicitly block automatic window.location.reload() on SW activation/external updates
        },
        onRegisteredSW(_url, registration) {
          if (registration && typeof registration.update === 'function') {
            void registration.update().catch(() => {});
          }
        },
        onRegisterError() {
          // Non-blocking in restricted preview contexts
        },
      });

      registerUpdateSW(updateSW);
    } else {
      // Clear any stale Vite dev service worker once without forcing a reload loop
      navigator.serviceWorker
        .getRegistrations()
        .then((regs) => {
          regs.forEach((reg) => {
            const scriptUrl =
              reg.active?.scriptURL || reg.installing?.scriptURL || reg.waiting?.scriptURL || '';
            if (scriptUrl.includes('dev-sw') || scriptUrl.includes('sw.js')) {
              void reg.unregister().catch(() => {});
            }
          });
        })
        .catch(() => {});
    }
  }

  window.setTimeout(() => {
    try {
      void bootstrapOneSignal();
    } catch {
      // Non-blocking in preview/offline contexts
    }
  }, 500);

  // Expose manual check & apply helpers globally (user-triggered only)
  (window as unknown as Record<string, unknown>).__egoOleCheckForUpdate = () =>
    checkForAppUpdate({ dispatchToast: false });
  (window as unknown as Record<string, unknown>).__egoOleApplyUpdateNow = applyAppUpdateNow;
}

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(<App />);
}
