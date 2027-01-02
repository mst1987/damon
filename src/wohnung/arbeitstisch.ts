import type { Head, Row, Timed } from "@/lib/arbeit-blick";
import type { Doing } from "@/lib/arbeit-reden";
import { spoken } from "@/lib/arbeitstag";
import type { Box } from "@/wohnung/marken";
import type { SpotName } from "@/wohnung/tagesablauf";
import type { Title } from "@/wohnung/tafeln";
import type { Slip } from "@/wohnung/vertrag";

/**
 * Der Vertrag zwischen dem gezeichneten Arbeitszimmer und dem Tagesplan, den die
 * App dort hinlegt (`components/arbeit/platz.tsx`). Die Wohnung gibt den Platz und
 * sagt, ob wir davor stehen; die App sagt, was gerade dran ist. Davon geht nichts
 * an Claude: Was hier ankommt, sagt und zeigt Damon nur.
 */
export type DayScene = {
  /** Was gerade gilt: im Ruhezustand das Schild an der Wand. */ head: Head;
  /** Die Blöcke für die Wand. Leer, wenn heute nicht gearbeitet wird. */ rows: readonly Row[];
  /** Die festen Zeiten sind eingetragen. */ set: boolean; /** Gerade ist Arbeitszeit. */ works: boolean;
  /** Was Damon dabei tut. */ doing: Doing;
  /** Was er sagt, und ob er auf eine Antwort wartet: Dann bleibt es stehen. */ say: string | null; asks: boolean;
  /** Versteht den Satz aus dem Feld, etwa „Morgen habe ich Urlaub“. Sonst wird er eine Aufgabe. */ hear: (text: string) => boolean;
};
export type DayView = {
  /** Stehen wir vor dem Tisch, und ist nichts anderes wichtiger? */ here: boolean;
  /** Statt des Tages liegt der Karteikasten mit der Woche da. */ week: boolean;
  size: { width: number; height: number; wide: boolean };
  /** Seine eigenen Aufgaben von heute mit Uhrzeit. */ tasks: readonly Timed[];
  /** So oft hat man ihn angetippt. */ taps: number;
  /** Dieses Blatt soll aufgehen. `n` zählt jeden Wunsch. */ asked: { n: number; page: "tag" | "zeiten" };
};
/** Die Wege zurück: abhaken, einen Zettel zeigen, die Woche holen. */
export type DayWays = { done: (id: string) => void; show: (id: string) => void; week: () => void; /** Ein Finger, der wischt, gehört dem Zimmer. */ pass: (event: Event) => void };
export type DayDesk = DayWays & { host: HTMLElement; view: () => DayView; watch: (show: () => void) => () => void; lay: (scene: DayScene) => void };

/** Was von den Zetteln eines Tages in den Tagesplan gehört. */
export const timedOf = (slips: readonly Slip[]): Timed[] => slips.flatMap(({ id, title, time, done }) => (time ? [{ id, title, time, done: done === true }] : []));
const SPOT: Record<Exclude<Doing, "weg">, SpotName> = { zeigt: "tafel", ordnet: "tafel", tippt: "platz", liest: "platz", spricht: "platz", hoert: "platz", haelt: "platz", steht: "kaffee", isst: "kaffee" };
/** Wo er das tut. Ist Feierabend, lebt er sein eigenes Leben. */
export const spotOf = (doing: Doing): SpotName | null => (doing === "weg" ? null : SPOT[doing]);
/** Was oben links steht: nur, wann Schluss ist. Der Block, der läuft, steht schon auf der Karte und an der Wand. */
export const dayTitle = ({ works, rows }: Pick<DayScene, "works" | "rows">): Title => { const last = works && rows.at(-1); return { big: "", top: last ? `Bis ${spoken(last.to)}` : "Arbeit", low: "", spoken: last ? `Arbeit bis ${spoken(last.to)}` : "Arbeit" }; };
/** Was von der Wandtafel zu sehen ist. Gemalt wird nur, wenn sich das ändert. */
const wallOf = ({ head, rows, works }: DayScene) => (works ? rows.map(({ kind, from, to, state }) => `${kind} ${from} ${to} ${state}`).join() : `${head.name} ${head.then ?? ""}`);
/** So lange warten wir beim Hereinkommen auf den Plan, in Millisekunden. Danach liegt der Karteikasten da. */
const PATIENCE = 4000;

export function createDayDesk(before: HTMLElement, size: DayView["size"], ways: DayWays) {
  const host = document.createElement("div"), shows = new Set<() => void>(), born = performance.now(); host.className = "wo-tagestisch wo-weg"; before.before(host);
  let scene: DayScene | null = null, view: DayView = { here: false, week: false, size, tasks: [], taps: 0, asked: { n: 0, page: "tag" } }, looked = -1e9, boxes: Box[] = [], moved = "", wall = "";
  const tells = (next: Partial<DayView>) => {
    const now = { ...view, ...next }; if ((Object.keys(next) as (keyof DayView)[]).every((key) => now[key] === view[key])) return;
    view = now; looked = -1e9; host.classList.toggle("wo-weg", !view.here); shows.forEach((show) => show());
  };
  const desk: DayDesk = {
    ...ways, host, view: () => view, watch(show) { shows.add(show); return () => void shows.delete(show); },
    lay(next) { scene = next; wall = wallOf(next); looked = -1e9; },
  };
  const measure = (now: number) => {
    if (now - looked < 250) return boxes; looked = now;
    return (boxes = [...host.querySelectorAll(".az-blatt")].filter((one) => !one.closest("dialog")).map((one) => one.getBoundingClientRect()).filter(({ width }) => width > 0).map(({ left, right, top, bottom }) => ({ l: left, r: right, t: top, b: bottom })));
  };
  return {
    desk, tells,
    get scene() { return scene; }, get view() { return view; },
    /** Im Arbeitszimmer liegt der Tagesplan, nicht der Karteikasten. */
    get plans() { return scene !== null && scene.set && !view.week; },
    /** Liegt er da, oder kommt er gleich? So lange bleibt der Karteikasten weg. */
    get lies() { return !view.week && (scene ? scene.set : performance.now() - born < PATIENCE); },
    /** Ändert sich das, wird die Wandtafel neu gemalt. */
    get wall() { return this.plans ? wall : "woche"; },
    /** Die Aufgaben von heute. Meldet sich nur, wenn sich daran etwas geändert hat. */
    brings(tasks: readonly Timed[]) { if (JSON.stringify(tasks) !== JSON.stringify(view.tasks)) tells({ tasks }); },
    opens(page: DayView["asked"]["page"]) { tells({ asked: { n: view.asked.n + 1, page } }); },
    hears: (text: string) => scene !== null && scene.hear(text),
    /** Um so viele Pixel liegt das Zimmer gerade neben uns. */
    moves(aside: number, wide: number) { const next = aside === 0 ? "" : `translateX(${Math.round(aside)}px)`; if (next === moved) return; moved = next; looked = -1e9; host.style.transform = next; host.style.opacity = next && Math.max(0, 1 - (Math.abs(aside) / wide) * 1.7).toFixed(2); },
    /** Was unten liegt, in Pixeln: Dort bleibt für die Zeichen an den Dingen kein Platz. */
    covered: (now: number): readonly Box[] => (view.here && moved === "" ? measure(now) : []),
    /** Hier fängt er an, von oben gezählt. Liegt nichts da, ist es der untere Rand. */
    get top() { return view.here && measure(performance.now()).length > 0 ? Math.min(...boxes.map(({ t }) => t)) : view.size.height; },
    stop() { shows.clear(); host.remove(); },
  };
}
