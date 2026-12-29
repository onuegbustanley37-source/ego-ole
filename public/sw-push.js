/* EGO OLE Service Worker Push Notification Handler */

function normalizePushTitle(rawTitle) {
  const cleaned = String(rawTitle || '')
    .replace(/EGO OLE\?/gi, 'EGO OLE')
    .trim();
  return cleaned || 'EGO OLE';
}

function normalizePushBody(rawBody) {
  const cleaned = String(rawBody || '')
    .replace(/EGO OLE\?/gi, 'EGO OLE')
    .trim();
  return cleaned || 'Fresh market prices just updated on EGO OLE. Tap to view.';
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
      'EGO OLE'
  );

  const body = normalizePushBody(
    payload.body ||
      payload.message ||
      notificationObj.body ||
      payload.alert ||
      'Fresh market prices just updated on EGO OLE. Tap to view.'
  );

  const icon = '/icon-512.png';
  const badge = '/icon-512.png';

  const image =
    payload.image ||
    notificationObj.image ||
    undefined;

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

  const options = {
    body: body,
    icon: icon,
    badge: badge,
    tag: tag,
    renotify: true,
    vibrate: [200, 100, 200],
    data: {
      path: targetPath,
      url: targetUrl,
      notificationId: payload.notificationId || dataObj.notificationId || '',
    },
  };

  if (image) {
    options.image = image;
  }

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
