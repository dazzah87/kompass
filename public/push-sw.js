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

// Der Push-Dienst erneuert ein Abo (Schlüssel abgelaufen, Dienst gewechselt): neues Abo beim Kompass-Server anmelden –
// sonst kämen auf diesem Gerät still keine Erinnerungen mehr. Das alte Abo meldet der Server beim nächsten Versand
// selbst ab (410). Klappt es nicht (abgemeldet, offline), hilft „Erinnerungen“ in den Einstellungen aus- und einschalten.
self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil((async () => {
    let sub = event.newSubscription;
    if (!sub) {
      const r = await fetch('/api/push/key', { credentials: 'same-origin' });
      if (!r.ok) return;
      const { publicKey } = await r.json();
      const key = Uint8Array.from(atob(publicKey.replace(/-/g, '+').replace(/_/g, '/')), (ch) => ch.charCodeAt(0));
      sub = await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    }
    await fetch('/api/push/subscriptions', {
      method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(sub.toJSON()),
    });
  })());
});
