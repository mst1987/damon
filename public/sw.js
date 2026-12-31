/* Nur für Hinweise. Es wird nichts zwischengespeichert: Ein Plan von gestern
   ist schlimmer als eine Fehlermeldung. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data.json();
  } catch {
    // Ohne sichtbare Meldung kündigen Browser das Abo, deshalb unten ein Ersatztext.
  }
  event.waitUntil(
    self.registration.showNotification(data.title || "Damon", {
      body: data.text || "Es gibt etwas zu tun.",
      tag: data.tag,
      renotify: Boolean(data.tag),
      icon: "/icons/icon-192.png",
      badge: "/icons/badge-96.png",
      data: { url: data.url || "/" },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data.url, self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window" }).then(async (windows) => {
      if (windows.length === 0) return self.clients.openWindow(url);
      await windows[0].navigate(url);
      return windows[0].focus();
    })
  );
});
