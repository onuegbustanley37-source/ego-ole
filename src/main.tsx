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
  try {
    void bootstrapOneSignal();
  } catch {
    // Non-blocking in preview/offline contexts
  }

  if ('serviceWorker' in navigator) {
    if (import.meta.env.PROD) {
      const updateSW = registerSW({
        immediate: true,
        onNeedRefresh() {
          // Force immediate activation so updated push notification worker takes over
          void updateSW(true);
        },
        onRegisteredSW(_url, r) {
          if (r) {
            if (navigator.onLine) {
              void r.update().catch(() => {});
            }
            window.setInterval(() => {
              if (navigator.onLine) {
                void r.update().catch(() => {});
                void checkForAppUpdate({ dispatchToast: false });
              }
            }, 30000);
          }
        },
        onRegisterError() {
          // Non-blocking in restricted preview contexts
        },
      });

      registerUpdateSW(updateSW);
    } else {
      // Clear any stale Vite dev service worker that can cache broken assets or stall splash
      navigator.serviceWorker
        .getRegistrations()
        .then((regs) => {
          regs.forEach((reg) => {
            const scriptUrl = reg.active?.scriptURL || reg.installing?.scriptURL || reg.waiting?.scriptURL || '';
            if (scriptUrl.includes('dev-sw') || scriptUrl.includes('sw.js')) {
              void reg.unregister().catch(() => {});
            }
          });
        })
        .catch(() => {});
    }
  }

  if (import.meta.env.PROD) {
    // Check for new version quietly in production without showing bottom-right refresh toast
    void checkForAppUpdate({ dispatchToast: false });

    window.addEventListener('online', () => {
      void checkForAppUpdate({ dispatchToast: false });
    });

    window.addEventListener('focus', () => {
      void checkForAppUpdate({ dispatchToast: false });
    });

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        void checkForAppUpdate({ dispatchToast: false });
      }
    });
  }

  // Expose manual check & apply helpers globally
  (window as unknown as Record<string, unknown>).__egoOleCheckForUpdate = () =>
    checkForAppUpdate({ dispatchToast: false });
  (window as unknown as Record<string, unknown>).__egoOleApplyUpdateNow = applyAppUpdateNow;
}

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(<App />);
}
