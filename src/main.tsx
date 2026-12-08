import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

if (import.meta.env.DEV && typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  navigator.serviceWorker
    .getRegistrations()
    .then((registrations) => {
      for (const reg of registrations) {
        const scriptUrl = reg.active?.scriptURL || reg.installing?.scriptURL || reg.waiting?.scriptURL || '';
        // Preserve push service workers while removing any stale Workbox dev SW
        if (scriptUrl && !scriptUrl.includes('sw-push.js') && !scriptUrl.includes('OneSignalSDKWorker.js')) {
          void reg.unregister();
        }
      }
    })
    .catch(() => {
      // ignore
    });
}

createRoot(document.getElementById('root')!).render(<App />);
