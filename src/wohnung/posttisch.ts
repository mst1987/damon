import type { Box } from "@/wohnung/marken";

/**
 * Der Vertrag zwischen dem gezeichneten Postzimmer und dem, was die App dort
 * hinlegt (`components/post-zimmer.tsx`). Die Wohnung gibt den Platz und sagt, ob
 * wir davor stehen; die App sagt, was zu sehen ist. Von den Briefen selbst kommt
 * hier nichts an: nur wie viele es sind und was Damon dazu tut.
 */
export type PostScene = {
  /** Die Zeile oben. Ohne Postfach gibt es keine Zahl. */ count: number | null; note: string;
  /** Alles weggelegt: Dann giesst er die Blumen. */ empty: boolean;
  /** Ein Brief liegt offen: Wir rücken heran, und das Zimmer dahinter wartet. */ open: boolean;
  /** Zählt mit, wenn er etwas Neues sagt, und wie lang das ist. So bewegt er den Mund. */ says: { n: number; long: number };
};
export type PostView = {
  /** Stehen wir vor dem Tisch? Sonst liegt dort nichts. */ here: boolean;
  /** Steht er da, wo die Blase auf ihn zeigt? */ stands: boolean; /** Giesst er gerade? Dann schauen wir zur Pflanze. */ plant: boolean;
  /** Er sagt gerade etwas anderes, in seiner eigenen Blase. */ talks: boolean;
  /** So oft hat man die Fächer angetippt, und so oft ihn. */ shelves: number; taps: number;
};
export type PostDesk = { host: HTMLElement; view: () => PostView; watch: (show: () => void) => () => void; lay: (scene: PostScene) => void };

const KEYS = ["here", "stands", "plant", "talks", "shelves", "taps"] as const;
/** So schnell redet er, in Sekunden je Zeichen, und nie länger als ein paar Sätze. */
export const mouthing = (long: number) => (long === 0 ? 0 : Math.min(4.2, 0.5 + long * 0.045));

export function createPostDesk(root: HTMLElement) {
  const host = document.createElement("div"), shows = new Set<() => void>(); host.className = "wo-posttisch"; root.append(host);
  let scene: PostScene | null = null, view: PostView = { here: false, stands: false, plant: false, talks: false, shelves: 0, taps: 0 }, speaking = 0, looked = 0, boxes: Box[] = [];
  const desk: PostDesk = {
    host, view: () => view, watch(show) { shows.add(show); return () => void shows.delete(show); },
    lay(next) { if (next.says.n !== scene?.says.n) speaking = mouthing(next.says.long); scene = next; looked = 0; },
  };
  let held = "", moved = "";
  return {
    desk, /** Wo sein Kopf ist und wie weit herunter seine Blase darf, in Pixeln. Gerechnet für den Blick, zu dem wir fahren, sonst wanderte sie mit. */
    air(x: number, y: number) { const key = `${Math.round(x)}px ${Math.round(y)}px`; if (key === held) return; held = key; const [a, b] = key.split(" "); host.style.setProperty("--kopf", a); host.style.setProperty("--schild", b); },
    /** Um so viele Pixel liegt das Zimmer gerade neben uns: Dann kommt und geht auch, was auf dem Tisch liegt. */
    moves(aside: number, wide: number) { const next = aside === 0 ? "" : `translateX(${Math.round(aside)}px)`; if (next === moved) return; moved = next; host.style.transform = next; host.style.opacity = next && String(Math.max(0, 1 - (Math.abs(aside) / wide) * 1.7).toFixed(2)); },
    get scene() { return scene; }, get view() { return view; },
    /** Liegt gerade ein Brief offen vor uns? */
    get open() { return view.here && scene !== null && scene.open; },
    tells(next: Partial<PostView>) {
      const now = { ...view, ...next }; if (KEYS.every((key) => now[key] === view[key])) return;
      view = now; root.classList.toggle("wo-vor-post", view.here); shows.forEach((show) => show());
    },
    /** Läuft in jedem Bild mit. Sagt, ob er gerade spricht. */
    speaks(dt: number) { root.classList.toggle("wo-brief-offen", this.open); if (!view.here) speaking = 0; speaking = Math.max(0, speaking - dt); return speaking > 0; },
    /** Was er sagt und was unten liegt, in Pixeln: Dort bleibt für die Zeichen an den Dingen kein Platz. Gemessen wird nur ab und zu. */
    covered(now: number): readonly Box[] {
      if (!view.here) return []; if (now - looked < 250) return boxes; looked = now;
      const zero = host.getBoundingClientRect();
      return (boxes = [...host.querySelectorAll("[data-deckt]")].map((one) => { const { left, right, top, bottom } = one.getBoundingClientRect(); return { l: left - zero.left, r: right - zero.left, t: top - zero.top, b: bottom - zero.top }; }));
    },
    stop() { shows.clear(); host.remove(); },
  };
}
