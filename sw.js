self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
// vzhled oznámení: barevná ikona podle druhu události
const KINDS = [[/Porucha|Alarm/, 'alarm', '🚨'], [/Kritická/, 'alarm', '🔥'], [/Vysoká/, 'hot', '🌡️'], [/Nízká/, 'cold', '❄️'],
  [/palivo/, 'fuel', '⛽'], [/není dostupný/, 'offline', '📡'], [/pořádku/, 'ok', '✅'], [/dvířka|dvířek|otevřená dvířka/i, 'alarm', '🚪']];
self.addEventListener('push', e => {
  const d = e.data.json();
  const k = KINDS.find(x => x[0].test(d.title)) || [null, 'flame', '♨️'];
  const urgent = k[1] === 'alarm' || k[1] === 'offline';
  e.waitUntil(self.registration.showNotification(k[2] + ' ' + d.title, {
    body: d.body, icon: '/n-' + k[1] + '.png', badge: '/badge.png', timestamp: Date.now(),
    tag: d.title, renotify: true, requireInteraction: urgent,
    vibrate: urgent ? [500, 150, 500, 150, 500] : [200, 100, 200],
    actions: [{ action: 'open', title: 'Otevřít kotel' }, { action: 'close', title: 'Zavřít' }]
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  if (e.action === 'close') return;
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(w => w.length ? w[0].focus() : self.clients.openWindow('/')));
});
// obsluha fetch kvůli instalaci; data se neukládají do mezipaměti
self.addEventListener('fetch', e => {
  if (e.request.mode === 'navigate') e.respondWith(fetch(e.request).catch(() =>
    new Response('<meta charset="utf-8"><h1>Bez připojení k internetu</h1>', { headers: { 'Content-Type': 'text/html; charset=utf-8' } })));
});
