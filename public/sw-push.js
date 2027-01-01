/* EGO OLE Service Worker Push Notification Handler */
const SW_PUSH_VERSION = 'ego-ole-push-v1.3.4-20270101';

self.addEventListener('install', function () {
  self.skipWaiting();
});

self.addEventListener('message', function (event) {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    (async function () {
      try {
        if (self.caches && self.caches.keys) {
          const keys = await self.caches.keys();
          await Promise.all(
            keys
              .filter(function (k) {
                return (
                  (k.startsWith('ego-ole-push-') && k !== SW_PUSH_VERSION) ||
                  (k.startsWith('ego-ole-html-') && k !== 'ego-ole-html-v1.3.4') ||
                  (k.startsWith('ego-ole-manifest-') && k !== 'ego-ole-manifest-v1.3.4') ||
                  (k.startsWith('workbox-precache-') && !k.includes('ego-ole-v1.3.4'))
                );
              })
              .map(function (k) {
                return self.caches.delete(k);
              })
          );
        }
        if (self.clients && self.clients.claim) {
          await self.clients.claim();
        }
      } catch (_err) {
        // ignore cache cleanup errors
      }
    })()
  );
});

function getLagosGreetingSw() {
  const now = new Date();
  const lagosHour = (now.getUTCHours() + 1) % 24;
  if (lagosHour >= 5 && lagosHour < 12) return 'Good morning';
  if (lagosHour >= 12 && lagosHour < 17) return 'Good afternoon';
  return 'Good evening';
}

function stripRedundantBrandingSw(raw) {
  return String(raw || '')
    .replace(/\b(?:on|at|from|in|via|visit|check)?\s*(?:https?:\/\/)?(?:www\.)?egooleapp\.com\.ng(?:\/[^\s.,!?;:]*)?/gi, '')
    .replace(/EGO OLE\?/gi, 'EGO OLE')
    .replace(/\bjust joined\s+(?:the\s+)?EGO OLE(?:\s+app)?\b/gi, 'just joined')
    .replace(/\bjoined\s+(?:the\s+)?EGO OLE(?:\s+app)?\b/gi, 'joined')
    .replace(/\b(?:on|from|at|in)\s+(?:the\s+)?EGO OLE\s+app\b/gi, '')
    .replace(/\bEGO OLE\s+app\b/gi, '')
    .replace(/\bcompare real prices and buy now(?:\s+on\s+EGO OLE(?:\s+app)?)?!?/gi, '')
    .replace(/\s+([,!.?;:])/g, '$1')
    .replace(/([.!?])\s*([.!?])+/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function normalizePushTitle(rawTitle) {
  let cleaned = stripRedundantBrandingSw(rawTitle);
  cleaned = cleaned.replace(/^(?:EGO\s*OLE\s*[:\-–—]?\s*)+/i, '').trim();
  cleaned = cleaned.replace(/^[:\-–—•|,;.\s]+/, '').trim();
  if (!cleaned) {
    return 'EGO OLE: ' + getLagosGreetingSw() + ', market don open!';
  }
  const full = 'EGO OLE: ' + cleaned;
  return full.length > 72 ? full.slice(0, 69).trimEnd() + '...' : full;
}

function normalizePushBody(rawBody) {
  let cleaned = stripRedundantBrandingSw(rawBody);
  cleaned = cleaned
    .replace(/^(?:Good\s+(?:morning|afternoon|evening)[^.!?]*[.!?]\s*)?(?:Market don open[.!?]\s*)/i, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[,.\-–—\s]+/, '')
    .trim();
  if (!cleaned) {
    return 'Check new price before you buy!';
  }
  if (cleaned.length > 120) {
    const clipped = cleaned.slice(0, 117);
    const lastSpace = clipped.lastIndexOf(' ');
    cleaned = (lastSpace > 70 ? clipped.slice(0, lastSpace) : clipped).trimEnd() + '...';
  }
  return cleaned;
}

function urlBase64ToUint8ArraySw(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = self.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i++) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function resolveNotificationTargetUrl(data) {
  const rawPath = data && typeof data.path === 'string' ? data.path.trim() : '';
  const rawUrl = data && typeof data.url === 'string' ? data.url.trim() : '';

  if (rawPath && rawPath.startsWith('/') && !rawPath.startsWith('//')) {
    return new URL(rawPath, self.location.origin).href;
  }

  if (rawUrl) {
    try {
      const parsed = new URL(rawUrl, self.location.origin);
      if (parsed.origin === self.location.origin || parsed.hostname.endsWith('egooleapp.com.ng')) {
        return new URL(`${parsed.pathname}${parsed.search}${parsed.hash}`, self.location.origin).href;
      }
      return parsed.href;
    } catch (_err) {
      // fallback below
    }
  }

  return new URL('/markets', self.location.origin).href;
}

self.addEventListener('push', function (event) {
  let payload = {};
  if (event.data) {
    try {
      payload = event.data.json();
    } catch (_err) {
      payload = {
        title: 'EGO OLE',
        body: event.data.text(),
      };
    }
  }

  // Support standard Web Push, FCM HTTP v1/legacy, and OneSignal payloads
  const notificationObj = payload.notification || {};
  const dataObj = payload.data || {};
  const customObj = payload.custom || {};

  const title = normalizePushTitle(
    payload.title ||
      notificationObj.title ||
      payload.heading ||
      ''
  );

  const body = normalizePushBody(
    payload.body ||
      payload.message ||
      notificationObj.body ||
      payload.alert ||
      ''
  );

  const targetPath =
    payload.path ||
    dataObj.path ||
    undefined;

  const targetUrl =
    payload.url ||
    dataObj.url ||
    customObj.u ||
    notificationObj.click_action ||
    targetPath ||
    '/markets';

  const tag =
    payload.tag ||
    dataObj.tag ||
    'ego-ole-alert';

  // Official full-colour EGO OLE logo icon + white basket silhouette badge derived from same logo
  const options = {
    body: body,
    icon: '/notification-icon.png',
    badge: '/notification-badge.png',
    tag: tag,
    renotify: true,
    vibrate: [200, 100, 200],
    data: {
      path: targetPath,
      url: targetUrl,
      notificationId: payload.notificationId || dataObj.notificationId || '',
      swVersion: SW_PUSH_VERSION,
    },
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  const data = (event.notification && event.notification.data) || {};
  const targetHref = resolveNotificationTargetUrl(data);

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then(function (clientList) {
        for (let i = 0; i < clientList.length; i++) {
          const client = clientList[i];
          const sameOrigin = client.url && client.url.startsWith(self.location.origin);
          if (sameOrigin && 'focus' in client) {
            if ('navigate' in client && client.url !== targetHref) {
              return client
                .navigate(targetHref)
                .then(function (navigatedClient) {
                  return navigatedClient ? navigatedClient.focus() : client.focus();
                })
                .catch(function () {
                  return client.focus();
                });
            }
            return client.focus();
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetHref);
        }
        return undefined;
      })
  );
});

self.addEventListener('pushsubscriptionchange', function (event) {
  event.waitUntil(
    (async function () {
      try {
        let sub = await self.registration.pushManager.getSubscription();
        if (!sub) {
          let applicationServerKey =
            event.oldSubscription &&
            event.oldSubscription.options &&
            event.oldSubscription.options.applicationServerKey;

          if (!applicationServerKey) {
            const cfgResp = await fetch('/api/push/public-config', {
              headers: { Accept: 'application/json' },
            });
            if (cfgResp.ok) {
              const cfg = await cfgResp.json();
              if (cfg && cfg.vapidPublicKey) {
                applicationServerKey = urlBase64ToUint8ArraySw(cfg.vapidPublicKey);
              }
            }
          }

          if (applicationServerKey) {
            sub = await self.registration.pushManager.subscribe({
              userVisibleOnly: true,
              applicationServerKey: applicationServerKey,
            });
          }
        }

        if (!sub) return null;
        return await fetch('/api/push/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            provider: 'webpush',
            token: sub.endpoint,
            subscription: sub.toJSON(),
            enabled: true,
          }),
        });
      } catch (_err) {
        return null;
      }
    })()
  );
});
