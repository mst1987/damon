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
      actions: data.actions || [],
      data: { url: data.url || "/", payload: data.payload },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const { url: path, payload } = event.notification.data;
  if (event.action && payload) {
    event.waitUntil(answer(event.action, payload));
    return;
  }
  const url = new URL(path, self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window" }).then(async (windows) => {
      if (windows.length === 0) return self.clients.openWindow(url);
      await windows[0].navigate(url);
      return windows[0].focus();
    })
  );
});

/** Ein Knopf am Hinweis. Klappt es nicht, muss man das sehen. */
async function answer(aktion, payload) {
  try {
    const response = await fetch("/api/hinweis", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...payload, aktion }),
    });
    if (response.ok) return;
  } catch {
    // Kein Netz: dieselbe Meldung wie bei einer Absage.
  }
  await self.registration.showNotification("Das hat nicht geklappt", {
    body: "Tippe hier und erledige es in der App.",
    icon: "/icons/icon-192.png",
    badge: "/icons/badge-96.png",
    data: { url: "/" },
  });
}
