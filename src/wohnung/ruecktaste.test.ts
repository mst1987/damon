import { describe, expect, it } from "vitest";

import { createWayBack } from "@/wohnung/ruecktaste";

/** Ein Verlauf wie im Browser: Der Schritt zurück kommt erst an, wenn `settles` läuft. */
function browser(start = "/") {
  const entries = ["/vorher", start], listeners: (() => void)[] = []; let n = 1, waiting: number[] = [];
  const split = () => { const [pathname, search = ""] = entries[n].split("?"); return { pathname, search: search && `?${search}` }; };
  const view = {
    location: { get pathname() { return split().pathname; }, get search() { return split().search; } },
    history: {
      pushState(_: unknown, __: string, url?: string | URL | null) { entries.splice(n + 1); entries.push(String(url)); n += 1; },
      replaceState(_: unknown, __: string, url?: string | URL | null) { entries[n] = String(url); },
      back() { waiting.push(-1); },
    },
    addEventListener(_: "popstate", run: () => void) { listeners.push(run); },
  };
  const settles = () => { const steps = waiting; waiting = []; for (const by of steps) { n += by; for (const run of listeners) run(); } };
  return { view, entries, settles, get at() { return entries[n]; }, press(by: -1 | 1) { waiting.push(by); settles(); } };
}
function paper(start?: string) {
  const page = browser(start), seen: boolean[] = [], way = createWayBack("zeitung", (inside) => seen.push(inside), new AbortController().signal, page.view);
  return { page, seen, way };
}

describe("Die Zurück-Taste", () => {
  it("schliesst, was offen liegt, und bleibt in der App", () => {
    const { page, seen, way } = paper("/?zimmer=kueche"); way.enter();
    expect(page.at).toBe("/?zimmer=kueche&ort=zeitung"); page.press(-1);
    expect(seen).toEqual([false]); expect(page.at).toBe("/?zimmer=kueche");
    // Das Schliessen selbst meldet sich danach auch noch ab: Das darf nicht noch einen Schritt kosten.
    way.leave(); page.settles(); expect(page.at).toBe("/?zimmer=kueche"); page.press(-1); expect(page.at).toBe("/vorher");
  });
  it("führt nach dem Zuklappen nicht ins Leere", () => {
    const { page, seen, way } = paper(); way.enter(); way.leave(); page.settles();
    expect(page.at).toBe("/"); expect(seen).toEqual([]); page.press(-1); expect(page.at).toBe("/vorher");
  });
  it("legt je Öffnen nur einen Eintrag an", () => {
    const { page, way } = paper(); way.enter(); way.enter(); expect(page.entries).toEqual(["/vorher", "/", "/?ort=zeitung"]);
    way.leave(); page.settles(); way.enter(); expect(page.entries).toEqual(["/vorher", "/", "/?ort=zeitung"]);
  });
  it("hält es aus, wenn man gleich wieder öffnet", () => {
    const { page, seen, way } = paper(); way.enter(); way.leave(); way.enter(); page.settles();
    expect(page.at).toBe("/?ort=zeitung"); expect(seen).toEqual([]); page.press(-1); expect(seen).toEqual([false]); expect(page.at).toBe("/");
    way.enter(); way.leave(); way.enter(); way.leave(); page.settles(); expect(page.at).toBe("/");
  });
  it("schlägt mit „Vor“ wieder auf", () => {
    const { page, seen, way } = paper(); way.enter(); page.press(-1); page.press(1); expect(seen).toEqual([false, true]);
    way.enter(); way.leave(); page.settles(); expect(page.at).toBe("/");
  });
  it("räumt die Adresse auf, wenn man mit ihr hereinkam", () => {
    const { page, way } = paper("/?ort=zeitung"); expect(way.here).toBe(true); way.enter(); expect(page.entries).toHaveLength(2);
    way.leave(); page.settles(); expect(page.at).toBe("/"); expect(way.here).toBe(false);
  });
  it("lässt andere Orte in Ruhe", () => {
    const { page, seen, way } = paper("/?zimmer=kueche"); page.view.history.pushState(null, "", "/?ort=laden"); page.press(-1); expect(seen).toEqual([]);
    way.leave(); page.settles(); expect(page.at).toBe("/?zimmer=kueche");
  });
});
