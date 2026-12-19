// Shows missed-class notifications sent by the BSA Home Tutor server (Firebase Cloud Messaging, data messages).
self.addEventListener('push', (event) => {
  let msg = {};
  try { msg = event.data ? event.data.json() : {}; } catch (e) { msg = {}; }
  const d = msg.data || {};
  const title = d.title || (msg.notification && msg.notification.title) || 'BSA Home Tutor';
  const body = d.body || (msg.notification && msg.notification.body) || '';
  event.waitUntil(
    self.registration.showNotification(title, { body, icon: 'favicon.svg', badge: 'favicon.svg', data: { url: d.url || './' } }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || './';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) if ('focus' in c) { c.navigate(url); return c.focus(); }
      return self.clients.openWindow(url);
    }),
  );
});
