// Web Push only. No page interception or offline cache.
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('push', event => {
  let payload = {};
  try { payload = event.data?.json() || {}; } catch {}
  const id = /^[a-zA-Z0-9_-]{1,80}$/.test(String(payload.id ?? '')) ? String(payload.id) : '';
  event.waitUntil(self.registration.showNotification('Naudmeklis · Jauna haltūra', {
    body: String(payload.body || 'Apskati jauno haltūru kartē.').slice(0,160),
    icon: '/naudmeklislogobezteksta.png', lang: 'lv', tag: 'haltura-' + id, data: {id}
  }));
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const url = new URL('/',self.location.origin);
  const id = event.notification.data?.id;
  if (id && /^[a-zA-Z0-9_-]{1,80}$/.test(id)) url.searchParams.set('sludinajums','haltura:' + id);
  event.waitUntil(self.clients.openWindow(url.href));
});
