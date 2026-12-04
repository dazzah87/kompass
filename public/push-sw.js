// Erinnerungen im Service Worker: Nachricht anzeigen und beim Antippen Kompass oeffnen.
// Wird per workbox.importScripts in den erzeugten Service Worker geladen (vite.config.ts).
self.addEventListener('push', (event) => {
  let msg = { title: 'Kompass', body: '', url: '/', tag: 'kompass' };
  try {
    msg = { ...msg, ...event.data.json() };
  } catch {
    if (event.data) msg.body = event.data.text();
  }
  event.waitUntil(self.registration.showNotification(msg.title, {
    body: msg.body, tag: msg.tag, data: { url: msg.url }, icon: '/icon-192.png', badge: '/icon-192.png',
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || '/', self.location.origin).href;
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((wins) => {
    const open = wins.find((w) => w.url.startsWith(self.location.origin));
    if (!open) return self.clients.openWindow(url);
    // App laeuft schon: ihr sagen, welche Seite (z. B. #/chores), dann nach vorne holen
    open.postMessage({ type: 'kompass-open', url });
    return open.focus();
  }));
});
