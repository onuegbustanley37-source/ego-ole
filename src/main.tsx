import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import {
  applyAppUpdateNow,
  checkForAppUpdate,
  markCurrentVersionActive,
  notifyAppUpdateAvailable,
  registerUpdateSW,
} from './lib/appVersion';
import './index.css';

if (typeof window !== 'undefined') {
  markCurrentVersionActive();

  if ('serviceWorker' in navigator) {
    const updateSW = registerSW({
      immediate: true,
      onNeedRefresh() {
        notifyAppUpdateAvailable();
      },
      onRegisteredSW(_url, r) {
        if (r) {
          void r.update();
          window.setInterval(() => {
            if (navigator.onLine) {
              void r.update();
              void checkForAppUpdate({ dispatchToast: true });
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

  // Check for new version immediately when app opens, returns online, or regains focus
  void checkForAppUpdate({ dispatchToast: true });

  window.addEventListener('online', () => {
    void checkForAppUpdate({ dispatchToast: true });
  });

  window.addEventListener('focus', () => {
    void checkForAppUpdate({ dispatchToast: true });
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      void checkForAppUpdate({ dispatchToast: true });
    }
  });

  // Expose manual check & apply helpers globally
  (window as unknown as Record<string, unknown>).__egoOleCheckForUpdate = () =>
    checkForAppUpdate({ dispatchToast: true });
  (window as unknown as Record<string, unknown>).__egoOleApplyUpdateNow = applyAppUpdateNow;
}

createRoot(document.getElementById('root')!).render(<App />);
