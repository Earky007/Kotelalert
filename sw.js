self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('push', e => {
  const d = e.data.json();
  e.waitUntil(self.registration.showNotification(d.title, { body: d.body, vibrate: [300, 100, 300] }));
});
self.addEventListener('notificationclick', e => { e.notification.close(); e.waitUntil(self.clients.openWindow('/')); });
// obsluha fetch kvůli instalaci; data se neukládají do mezipaměti
self.addEventListener('fetch', e => {
  if (e.request.mode === 'navigate') e.respondWith(fetch(e.request).catch(() =>
    new Response('<meta charset="utf-8"><h1>Bez připojení k internetu</h1>', { headers: { 'Content-Type': 'text/html; charset=utf-8' } })));
});
