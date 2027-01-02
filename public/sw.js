/* Nur für Hinweise. Es wird nichts zwischengespeichert: Ein Plan von gestern
   ist schlimmer als eine Fehlermeldung. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

const LOOK = { icon: "/icons/icon-192.png", badge: "/icons/badge-96.png", lang: "de" };

function show(data) {
  const quiet = Boolean(data.quiet);
  const silent = quiet || Boolean(data.soft);
  return self.registration.showNotification(data.title || "Damon", {
    ...LOOK,
    body: data.text || "Es gibt etwas zu tun.",
    tag: data.tag,
    // Die Heute-Karte tauscht sich still aus und bleibt liegen.
    silent,
    requireInteraction: quiet,
    renotify: Boolean(data.tag) && !silent,
    actions: data.actions || [],
    data: { url: data.url || "/", payload: data.payload, tag: data.tag },
  });
}

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data.json();
  } catch {
    // Ohne sichtbare Meldung kündigen Browser das Abo, deshalb der Ersatztext in `show`.
  }
  event.waitUntil(show(data));
});

self.addEventListener("notificationclick", (event) => {
  const { url: path, payload, tag } = event.notification.data;
  event.notification.close();
  if (event.action && payload) {
    event.waitUntil(answer(event.action, { ...payload, tag: tag || "" }));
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
    if (response.ok) {
      const { karte } = await response.json();
      if (karte) await show(karte);
      return;
    }
  } catch {
    // Kein Netz: dieselbe Meldung wie bei einer Absage.
  }
  await self.registration.showNotification("Das hat nicht geklappt", {
    ...LOOK,
    body: "Tippe hier und erledige es in der App.",
    data: { url: "/" },
  });
}
