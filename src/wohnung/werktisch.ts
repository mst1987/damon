import type { ProjectId } from "@/lib/projekte";
import type { Box } from "@/wohnung/marken";

/**
 * Der Vertrag zwischen dem gezeichneten Projektzimmer und dem, was die App dort
 * zeigt (`components/projekte/`). Die Wohnung gibt den Platz, sagt, ob wir im
 * Zimmer stehen, und fährt vor den grossen Schirm, sobald er offen ist. Die App
 * sagt, was auf den Schirmen steht. Vom Ticket selbst kommt hier nur an, was man
 * aus der Ferne liest: sein Titel und wer dran ist.
 */
export type WorkSign = "entwurf" | "frage" | "testen" | "kaputt";
export type WorkProject = {
  id: ProjectId; /** So viele Tickets warten auf den Nutzer. */ waits: number;
  /** Das Ticket, das auf dem Schirm liegt. */ next: { title: string; state: string; /** Nur, wenn der Nutzer dran ist. */ sign: WorkSign | null } | null;
  /** Die Liste daneben, von oben nach unten: du bist dran, unterwegs, fertig. */ rows: readonly ("du" | "weg" | "fertig")[];
};
export type WorkScene = {
  projects: readonly WorkProject[]; active: ProjectId;
  /** Wir wollen vor dem Schirm sitzen. */ open: boolean;
  /** Der Schirm deckt alles zu: Das Zimmer dahinter muss niemand zeichnen. */ covers: boolean;
};
export type WorkView = {
  /** Stehen wir im Zimmer? Sonst ist dort nichts zu sehen. */ here: boolean;
  /** Sind wir nah genug am grossen Schirm, dass er aufgehen kann? */ near: boolean;
  /** So oft hat man einen Schirm angetippt, und welcher es zuletzt war: der grosse oder einer der zwei darüber. */ asked: number; which: WorkPlace;
};
export type WorkPlace = "gross" | 0 | 1;
export type WorkDesk = { host: HTMLElement; view: () => WorkView; watch: (show: () => void) => () => void; lay: (scene: WorkScene) => void };

const KEYS = ["here", "near", "asked", "which"] as const;
/** Ab hier blendet der Schirm ein: Der Rest der Fahrt läuft darunter weiter. */
export const NEAR = 0.82;

/** Die Zeile oben bei den Zimmern. */
export const waitingTitle = (count: number) => (count === 0 ? { big: "", top: "Projekte", low: "nichts wartet", spoken: "Projekte, nichts wartet auf dich" } : { big: String(count), top: count === 1 ? "Ticket" : "Tickets", low: count === 1 ? "wartet auf dich" : "warten auf dich", spoken: `${count} ${count === 1 ? "Ticket wartet" : "Tickets warten"} auf dich` });

export function createWorkDesk(root: HTMLElement) {
  const host = document.createElement("div"), shows = new Set<() => void>(); host.className = "wo-werktisch"; root.append(host);
  let scene: WorkScene | null = null, view: WorkView = { here: false, near: false, asked: 0, which: "gross" }, moved = "", looked = 0, boxes: Box[] = [];
  const open = () => view.here && scene !== null && scene.open;
  const marks = () => { root.classList.toggle("wo-vor-werk", view.here); root.classList.toggle("wo-am-schirm", open()); };
  const desk: WorkDesk = { host, view: () => view, watch(show) { shows.add(show); return () => void shows.delete(show); }, lay(next) { scene = next; looked = 0; marks(); } };
  return {
    desk, get scene() { return scene; }, get view() { return view; },
    /** So viele Tickets warten in allen Projekten zusammen. Solange nichts geholt ist, weiss es niemand. */ get waits() { return scene && scene.projects.reduce((sum, { waits }) => sum + waits, 0); },
    /** Sitzen wir vor dem Schirm, oder sind wir auf dem Weg dorthin? */ get open() { return open(); },
    /** Ist vom Zimmer gerade gar nichts zu sehen? */ get covers() { return open() && scene!.covers; },
    tells(next: Partial<WorkView>) { const now = { ...view, ...next }; if (KEYS.every((key) => now[key] === view[key])) return; view = now; looked = 0; marks(); shows.forEach((show) => show()); },
    asks(which: WorkPlace) { this.tells({ asked: view.asked + 1, which }); },
    /** Um so viele Pixel liegt das Zimmer gerade neben uns: Dann kommt und geht auch, was unten liegt. */
    moves(aside: number, wide: number) { const next = aside === 0 ? "" : `translateX(${Math.round(aside)}px)`; if (next === moved) return; moved = next; host.style.transform = next; host.style.opacity = next && String(Math.max(0, 1 - (Math.abs(aside) / wide) * 1.7).toFixed(2)); },
    /** Was unten liegt, in Pixeln: Dort bleibt für die Zeichen an den Dingen kein Platz. Gemessen wird nur ab und zu. */
    covered(now: number): readonly Box[] {
      if (!view.here) return []; if (now - looked < 250) return boxes; looked = now;
      const zero = host.getBoundingClientRect(); return (boxes = [...host.querySelectorAll("[data-deckt]")].map((one) => { const { left, right, top, bottom } = one.getBoundingClientRect(); return { l: left - zero.left, r: right - zero.left, t: top - zero.top, b: bottom - zero.top }; }));
    },
    stop() { shows.clear(); host.remove(); },
  };
}
