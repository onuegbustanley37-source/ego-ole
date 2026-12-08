/* EGO OLE? Service Worker Push Notification Handler */
self.addEventListener('push', function (event) {
  let payload = {};
  if (event.data) {
    try {
      payload = event.data.json();
    } catch (_err) {
      payload = {
        title: 'EGO OLE Market Alert',
        body: event.data.text(),
      };
    }
  }

  // Support standard Web Push, FCM HTTP v1/legacy, and OneSignal payloads
  const notificationObj = payload.notification || {};
  const dataObj = payload.data || {};
  const customObj = payload.custom || {};

  const title =
    payload.title ||
    notificationObj.title ||
    payload.heading ||
    'EGO OLE? Market Alert';

  const body =
    payload.body ||
    payload.message ||
    notificationObj.body ||
    payload.alert ||
    'Fresh market prices just updated on EGO OLE?. Tap to view.';

  const icon =
    payload.icon ||
    notificationObj.icon ||
    '/pwa-192x192.png';

  const badge =
    payload.badge ||
    notificationObj.badge ||
    '/pwa-192x192.png';

  const image =
    payload.image ||
    notificationObj.image ||
    undefined;

  const targetUrl =
    payload.url ||
    dataObj.url ||
    customObj.u ||
    notificationObj.click_action ||
    '/';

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
  const rawUrl =
    (event.notification && event.notification.data && event.notification.data.url) || '/';

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then(function (clientList) {
        for (let i = 0; i < clientList.length; i++) {
          const client = clientList[i];
          if ('focus' in client) {
            try {
              const target = new URL(rawUrl, self.location.origin).href;
              if ('navigate' in client && client.url !== target) {
                return client.navigate(target).then(function (c) {
                  return c ? c.focus() : client.focus();
                });
              }
            } catch (_e) {
              // ignore URL parse error
            }
            return client.focus();
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(rawUrl);
        }
        return undefined;
      })
  );
});

self.addEventListener('pushsubscriptionchange', function (event) {
  event.waitUntil(
    self.registration.pushManager
      .getSubscription()
      .then(function (existing) {
        if (!existing) return null;
        return fetch('/api/push/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            provider: 'webpush',
            token: existing.endpoint,
            subscription: existing.toJSON(),
            enabled: true,
          }),
        }).catch(function () {
          return null;
        });
      })
  );
});
