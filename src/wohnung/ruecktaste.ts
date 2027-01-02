/**
 * Die Zurück-Taste (am Telefon, im Browser, an der Maus) schliesst, was gerade
 * über der Wohnung liegt, statt die App zu verlassen. Es ist derselbe Weg wie beim
 * Laden: Beim Öffnen kommt ein Eintrag in den Verlauf, `?ort=…`, und beim Schliessen
 * geht es einen zurück. Der Rest der Adresse bleibt, sonst wechselte das Zimmer.
 */
type View = {
  history: Pick<History, "pushState" | "replaceState" | "back">;
  location: Pick<Location, "pathname" | "search">;
  addEventListener: (name: "popstate", run: () => void, options: { signal: AbortSignal }) => void;
};
export type WayBack = {
  /** Steht der Ort in der Adresse? Dann wurde mit ihm neu geladen, oder jemand hat ihn so aufgerufen. */ readonly here: boolean;
  enter: () => void; leave: () => void;
};

/** `goes` meldet, wohin die Tasten des Browsers führen: hinein (vor) oder hinaus (zurück). */
export function createWayBack(place: string, goes: (inside: boolean) => void, signal: AbortSignal, view: View = window): WayBack {
  const { location } = view; let inside = false, mine = false, returning = false;
  const isHere = () => new URLSearchParams(location.search).get("ort") === place;
  const address = (to: string | null) => { const query = new URLSearchParams(location.search); if (to) query.set("ort", to); else query.delete("ort"); return `${location.pathname}${query.size > 0 ? `?${query}` : ""}`; };
  const enters = () => { if (isHere()) return; view.history.pushState(null, "", address(place)); mine = true; };
  view.addEventListener("popstate", () => {
    // Das war unser eigener Schritt zurück. Ist inzwischen wieder offen, kommt der neue Eintrag erst jetzt: Vorher nähme ihn der Schritt gleich mit.
    if (returning) { returning = false; if (inside) enters(); return; }
    if (isHere() === inside) return; inside = mine = !inside; goes(inside);
  }, { signal });
  return {
    get here() { return isHere(); },
    enter() { if (inside) return; inside = true; if (!returning) enters(); },
    leave() {
      if (!inside) return; inside = false; if (returning) return;
      if (mine) { mine = false; returning = true; view.history.back(); } else if (isHere()) view.history.replaceState(null, "", address(null));
    },
  };
}
