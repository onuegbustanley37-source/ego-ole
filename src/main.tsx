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
  void bootstrapOneSignal();

  if ('serviceWorker' in navigator) {
    const updateSW = registerSW({
      immediate: true,
      onNeedRefresh() {
        // Silent background update; do not show bottom-right refresh pill
      },
      onRegisteredSW(_url, r) {
        if (r && import.meta.env.PROD) {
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

createRoot(document.getElementById('root')!).render(<App />);
