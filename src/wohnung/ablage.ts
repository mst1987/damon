import type { Box } from "@/wohnung/marken";
import type { Tray, TrayView } from "@/wohnung/vertrag";

/**
 * Der Platz unten, auf dem liegt, was man abarbeitet. Die Wohnung sagt, was
 * gerade gilt, wann der Platz frei bleibt und was ein Haken auslöst; wie es
 * dort aussieht, weiss die App (`components/zettel/`). Er liegt als HTML über
 * der laufenden Zeichnung. Deshalb ändert sich hier nur etwas, wenn es sein
 * muss: Steht das Zimmer, steht auch er, und gemessen wird selten.
 */
export type TrayPlace = Tray & {
  /** Ein neuer Stand, ein anderes Zimmer oder ein anderer Bildschirm. */ tells: (to: Partial<Pick<TrayView, "state" | "room" | "size" | "extra">>) => void;
  /** Dieser Zettel soll zu sehen sein, mit `open` gleich samt Einzelheiten. */ points: (id: string, open: boolean) => void;
  /** Um so viel liegt das Zimmer gerade neben uns, in Bildbreiten. */ moves: (aside: number) => void;
  /** Liegt er da, oder ist gerade etwas anderes wichtiger? */ shows: (on: boolean) => void;
  /** Schiebt die Liste ein Stück, so wie das Rad darüber. */ scroll: (step: number) => void;
  /** Wo dieser Zettel sein Bild hat, auf dem Bildschirm. */ tileOf: (id: string) => readonly [number, number] | null;
  /** Wo etwas liegt. Dort steht kein Zeichen. */ boxes: () => readonly Box[];
  /** Hier fängt er an, von oben gezählt. Liegt nichts da, ist es der untere Rand. */ readonly top: number;
};
/** So lange gilt, was zuletzt gemessen wurde. */
const FRESH = 300;

export function createTray(before: HTMLElement, first: TrayView, stage: HTMLElement, ways: Pick<Tray, "run" | "finish" | "paint" | "meals">): TrayPlace {
  const place = document.createElement("div"), host = document.createElement("div"), listeners = new Set<() => void>();
  place.className = "wo-ablage wo-weg"; place.inert = true; place.append(host); before.before(place);
  let view = first, shown = false, style = "", boxes: readonly Box[] = [], measured = -1e9;
  const tell = (to: Partial<TrayView>) => { view = { ...view, ...to }; measured = -1e9; listeners.forEach((listener) => listener()); };
  function measure() {
    if (performance.now() - measured < FRESH) return boxes;
    measured = performance.now(); const { top, bottom } = host.getBoundingClientRect();
    // Nur die Blätter selbst: Dazwischen sieht man das Zimmer, und dort darf auch ein Zeichen stehen.
    return (boxes = [...host.querySelectorAll(".zt-blatt")].filter((sheet) => !sheet.parentElement?.closest(".zt-blatt")).map((sheet) => sheet.getBoundingClientRect()).filter((box) => box.width > 0 && box.bottom > top && box.top < bottom).map((box) => ({ l: box.left, r: box.right, t: Math.max(top, box.top), b: Math.min(bottom, box.bottom) })));
  }
  return {
    ...ways, host, view: () => view, watch(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    pass(event) { stage.dispatchEvent(event instanceof WheelEvent ? new WheelEvent("wheel", event) : new PointerEvent(event.type, event)); },
    tells(to) { if (Object.entries(to).some(([key, value]) => view[key as keyof TrayView] !== value)) tell({ ...to, ...(to.room && to.room !== view.room && { focus: null }) }); },
    points(id, open) { tell({ focus: { id, open, n: (view.focus?.n ?? 0) + 1 } }); },
    moves(aside) {
      const next = aside === 0 ? "" : `translateX(${Math.round(aside * view.size.width)}px) ${Math.max(0, 1 - Math.abs(aside) * 1.7).toFixed(2)}`; if (next === style) return;
      const [move = "", fade = ""] = next.split(" "); style = next; host.style.transform = move; host.style.opacity = fade; measured = -1e9;
    },
    shows(on) { if (on === shown) return; shown = on; measured = -1e9; place.classList.toggle("wo-weg", !on); place.inert = !on; },
    scroll(step) { host.dispatchEvent(new CustomEvent("schieben", { detail: step })); },
    tileOf(id) { const box = host.querySelector(`[data-zettel="${CSS.escape(id)}"] .zt-kachel`)?.getBoundingClientRect(); return box && box.width > 0 ? [box.left + box.width / 2, box.top + box.height / 2] : null; },
    boxes: () => (shown && style === "" ? measure() : []),
    get top() { return shown && measure().length > 0 ? Math.min(...boxes.map(({ t }) => t)) : view.size.height; },
  };
}
