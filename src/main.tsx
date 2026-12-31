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
        immediate: false,
        onNeedRefresh() {
          // Never force-reload open pages automatically; updates apply on next reload or manual click
        },
        onNeedReload() {
          // Explicitly block automatic window.location.reload() on SW activation/external updates
        },
        onRegisteredSW() {
          // Avoid aggressive update polling intervals that cause reload loops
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

  // Expose manual check & apply helpers globally (user-triggered only)
  (window as unknown as Record<string, unknown>).__egoOleCheckForUpdate = () =>
    checkForAppUpdate({ dispatchToast: false });
  (window as unknown as Record<string, unknown>).__egoOleApplyUpdateNow = applyAppUpdateNow;
}

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(<App />);
}
