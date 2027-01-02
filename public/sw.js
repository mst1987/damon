/* Für Hinweise und das Widget in Windows. Es wird nichts zwischengespeichert: Ein Plan von gestern
   ist schlimmer als eine Fehlermeldung. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(Promise.all([self.clients.claim(), refreshBoard()])));

const LOOK = { icon: "/icons/icon-192.png", badge: "/icons/badge-96.png", lang: "de" };

function show(data) {
  const quiet = Boolean(data.quiet);
  return self.registration.showNotification(data.title || "Damon", {
    ...LOOK,
    body: data.text || "Es gibt etwas zu tun.",
    tag: data.tag,
    // Die Heute-Karte tauscht sich still aus und bleibt liegen.
    silent: quiet,
    requireInteraction: quiet,
    renotify: Boolean(data.tag) && !quiet,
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
  event.waitUntil(Promise.all([show(data), refreshBoard()]));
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

// --- Widget im Board von Windows (Edge). Andere Browser kennen `self.widgets` nicht. ---

const BOARD = "heute";

/** Was im Widget steht, wenn der Tag nicht zu haben ist. */
const blank = (titel, text) => ({
  kopf: "Damon", titel, text, knoepfe: false, erledigt: "", spaeter: "", offen: [], mehr: "", einkauf: "", stand: "Öffnen",
});

async function boardData() {
  try {
    const response = await fetch("/api/widget", { cache: "no-store" });
    if (response.ok) return await response.json();
    if (response.status === 401) return blank("Bitte einmal anmelden", "Öffne Damon, danach steht hier dein Tag.");
  } catch {
    // Kein Netz: dieselbe Auskunft wie bei einer Störung.
  }
  return blank("Ich komme gerade nicht durch", "Ich versuche es gleich noch einmal.");
}

/** Zeichnet das Widget neu. Scheitert das, dürfen Hinweise und Start nicht mit scheitern. */
async function refreshBoard(note) {
  if (!self.widgets) return;
  try {
    const widget = await self.widgets.getByTag(BOARD);
    if (!widget || widget.instances.length === 0) return;
    await drawBoard(note);
  } catch (error) {
    console.warn("Widget:", error);
  }
}

async function drawBoard(note) {
  const [template, data] = await Promise.all([fetch("/widgets/heute.json").then((response) => response.text()), boardData()]);
  await self.widgets.updateByTag(BOARD, { template, data: JSON.stringify(note ? { ...data, text: note } : data) });
}

self.addEventListener("widgetinstall", (event) => {
  event.waitUntil(
    (async () => {
      await drawBoard();
      // Ohne Erlaubnis bleibt das Auffrischen beim Öffnen des Boards.
      await self.registration.periodicSync?.register(BOARD, { minInterval: 15 * 60_000 }).catch(() => {});
    })()
  );
});

self.addEventListener("widgetuninstall", (event) => {
  if (event.widget.instances.length <= 1) event.waitUntil(Promise.resolve(self.registration.periodicSync?.unregister(BOARD)));
});

self.addEventListener("widgetresume", (event) => event.waitUntil(refreshBoard()));
self.addEventListener("periodicsync", (event) => {
  if (event.tag === BOARD) event.waitUntil(refreshBoard());
});

self.addEventListener("widgetclick", (event) => {
  const [what, ...rest] = event.action.split(":");
  if (what === "auf") {
    event.waitUntil(self.clients.openWindow(new URL(rest.join(":"), self.location.origin).href));
  } else if (what === "erledigt" || what === "spaeter") {
    event.waitUntil(act(what, rest[0], rest.slice(1).join(":")));
  }
});

async function act(aktion, quelle, id) {
  const response = await fetch("/api/hinweis", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ aktion, quelle, id }),
  }).catch(() => null);
  await refreshBoard(response?.ok ? undefined : "Das hat nicht geklappt. Erledige es bitte in der App.");
}
