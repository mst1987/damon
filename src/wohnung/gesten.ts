import { clamp } from "@/figur3d/mathe";
import { pinched, settles, type Zoom } from "@/wohnung/kamera";
import type { Dragged, Field } from "@/wohnung/tafeln";

/**
 * Was die Finger, die Maus und die Tasten im Zimmer tun. Seitwärts geht es ins
 * nächste, zwei Finger holen uns näher zu Damon und von oben auch weg, bis die
 * ganze Wohnung im Bild ist. Hier wird nur verstanden; was dann geschieht, steht
 * in `Flat`. Die Zettel unten hören selbst zu (`components/zettel/wischen.ts`).
 */
export type Flat = {
  readonly size: { width: number; height: number; wide: boolean };
  /** Schiebt die Zettel unten ein Stück. */
  scroll: (step: number) => void;
  /** Wo wir stehen: das wievielte Zimmer der Leiste. */
  readonly view: { place: number; goal: number; /** So viele hat sie. */ readonly rooms: number };
  near: { at: number; goal: 0 | 1 };
  /** Wie nah wir sind: 1 bei Damon, 0 im Zimmer, und von oben -1 für die ganze Wohnung. `least` sagt, wie weit es gerade weg geht. */
  readonly zoom: { at: number; readonly goal: Zoom; readonly least: Zoom; to: (goal: Zoom) => void };
  /** Steht man vor einer Tafel? Dann, ob sie sich schieben lässt (`slack`) oder blättern. */
  readonly board: { slack: number; turns: boolean } | null;
  pan: number;
  himAt: (x: number, y: number) => boolean;
  fieldAt: (x: number, y: number) => Field | null;
  onBoard: (x: number, y: number) => { u: number; v: number } | null;
  columnAt: (u: number) => string;
  /** Zeigt auf etwas, was man antippen kann. */
  hover: (x: number, y: number) => "ding" | "nichts"; unhover: () => void;
  drag: (to: Dragged | null) => void; readonly dragged: Dragged | null;
  // Was geschieht
  walk: (place: number) => void; touch: (x: number, y: number) => void; talk: () => void;
  press: (field: Field) => void; drop: (dragged: Dragged) => void; page: (by: number) => void; leave: () => void; hush: () => void; look: (x: number, y: number, mouse: boolean) => void;
};
type Kind = "offen" | "gehen" | "schieben" | "zettel" | "blaettern" | "nichts";
export type Grip = { readonly kind: Kind | "zwei" | null; /** Wie schnell man gerade wischt, in Pixeln je Millisekunde. */ readonly speed: number; /** Hängt ein Zettel am Rand der Tafel, schiebt sie sich weiter: -1, 0 oder 1. */ readonly edge: number; redrag: () => void };
const SLOP = 9;

export function listen(canvas: HTMLCanvasElement, flat: Flat, signal: AbortSignal, isTyping: (event: KeyboardEvent) => boolean): Grip {
  type Hold = { id: number; x: number; y: number; x0: number; y0: number; kind: Kind; him: boolean; field: Field | null; v: number; last: number; place0: number; pan0: number; mouse: boolean; timer?: ReturnType<typeof setTimeout> };
  let hold: Hold | null = null, pinch: { a: PointerEvent; b: PointerEvent; far: number; from: number } | null = null, tap = { x: 0, y: 0, at: -1e9 }, wheel = 0;
  const on = <K extends keyof HTMLElementEventMap>(type: K, act: (event: HTMLElementEventMap[K]) => void, options: AddEventListenerOptions = {}) => canvas.addEventListener(type, act, { ...options, signal });
  const distance = (a: PointerEvent, b: PointerEvent) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
  let first: PointerEvent | null = null;

  function redrag() {
    if (!hold?.field || hold.field.kind !== "slip") return;
    const at = flat.onBoard(hold.x, hold.y); if (!at) return;
    flat.drag({ slip: hold.field.slip, from: hold.field.day, x: clamp(at.u, 0.04, 0.96), y: clamp(at.v - (hold.mouse ? 0 : 0.05), 0.08, 0.9), over: flat.columnAt(at.u) });
  }
  on("pointerdown", (event) => {
    if (event.button > 0) return;
    const { clientX: x, clientY: y } = event, mouse = event.pointerType === "mouse";
    if (hold && first && !pinch && !mouse) {
      // Ein zweiter Finger: Jetzt geht es um den Abstand.
      if (flat.board || hold.kind === "zettel") return;
      clearTimeout(hold.timer); hold.kind = "nichts";
      pinch = { a: first, b: event, far: Math.max(30, distance(first, event)), from: flat.zoom.at }; canvas.setPointerCapture(event.pointerId); return;
    }
    if (hold) return;
    flat.unhover(); canvas.setPointerCapture(event.pointerId); first = event;
    const field = flat.board ? flat.fieldAt(x, y) : null;
    const mine: Hold = hold = { id: event.pointerId, x, y, x0: x, y0: y, kind: "offen", him: !flat.board && flat.himAt(x, y), field, v: 0, last: performance.now(), place0: flat.view.place, pan0: flat.pan, mouse };
    const movable = field?.kind === "slip" && field.slip.can.includes("move") && !field.slip.done;
    if (movable) { if (mouse) mine.kind = "zettel"; else mine.timer = setTimeout(() => { if (hold === mine && mine.kind === "offen") { mine.kind = "zettel"; redrag(); navigator.vibrate?.(12); } }, 260); }
  });
  on("pointermove", (event) => {
    const { clientX: x, clientY: y } = event, mouse = event.pointerType === "mouse", { width, wide } = flat.size;
    flat.look(x, y, mouse);
    if (pinch) { if (event.pointerId === pinch.a.pointerId) pinch.a = event; else if (event.pointerId === pinch.b.pointerId) pinch.b = event; else return; flat.zoom.at = pinched(pinch.from, distance(pinch.a, pinch.b) / pinch.far, flat.zoom.least); return; }
    if (!hold || hold.id !== event.pointerId) {
      if (!mouse) return;
      const field = flat.board && flat.fieldAt(x, y);
      canvas.style.cursor = flat.board ? (!field ? "zoom-out" : field.kind === "slip" && field.slip.can.includes("move") ? "grab" : field.kind === "column" ? "default" : "pointer") : flat.hover(x, y) === "nichts" ? "grab" : "pointer";
      return;
    }
    first = event;
    const now = performance.now(), dx = x - hold.x0, dy = y - hold.y0, dt = Math.max(1, now - hold.last), { board } = flat;
    if (hold.kind === "offen" && Math.hypot(dx, dy) > SLOP) {
      const aside = Math.abs(dx) > Math.abs(dy); clearTimeout(hold.timer);
      if (board) hold.kind = board.slack > 0 && aside ? "schieben" : board.turns && !aside ? "blaettern" : "nichts";
      else hold.kind = aside ? "gehen" : "nichts";
    }
    if (hold.kind === "gehen") {
      if (flat.zoom.goal === 0) { const place = hold.place0 - dx / (width * (wide ? 0.9 : 1.15)), last = flat.view.rooms - 1; flat.view.place = place < 0 ? place * 0.3 : place > last ? last + (place - last) * 0.3 : place; }
      hold.v += (-(x - hold.x) / dt - hold.v) * 0.4;
    } else if (hold.kind === "schieben") flat.pan = clamp(hold.pan0 - (dx * board!.slack) / 300, -board!.slack, board!.slack);
    Object.assign(hold, { x, y, last: now });
    if (hold.kind === "zettel" && (flat.dragged || Math.hypot(dx, dy) > 6)) redrag();
  });
  function release(event: PointerEvent, broken = false) {
    if (pinch) { if (event.pointerId !== pinch.a.pointerId && event.pointerId !== pinch.b.pointerId) return; flat.zoom.to(Math.max(flat.zoom.least, settles(flat.zoom.at, pinch.from)) as Zoom); pinch = null; hold = null; first = null; return; }
    if (!hold || hold.id !== event.pointerId) return;
    const { kind, x, y, v, him, field, last, y0 } = hold, now = performance.now(), quick = now - last < 90, twice = now - tap.at < 320 && Math.hypot(x - tap.x, y - tap.y) < 34;
    clearTimeout(hold.timer); hold = null; first = null;
    if (flat.board) {
      if (kind === "zettel" && flat.dragged) { const { dragged } = flat; flat.drag(null); if (!broken && dragged.over !== dragged.from) flat.drop(dragged); return; }
      if (kind === "blaettern" && !broken && Math.abs(y - y0) > 46) return flat.page(y < y0 ? 1 : -1);
      if (broken || (kind !== "offen" && kind !== "zettel")) return;
      // Der zweite Klick eines Doppelklicks macht die Tafel nicht gleich wieder zu.
      return twice ? undefined : field ? flat.press(field) : flat.leave();
    }
    if (kind === "gehen") { const from = Math.round(flat.view.goal), moved = flat.zoom.goal === 0 ? flat.view.place - from : 0, push = quick && Math.abs(v) > 0.35 ? Math.sign(v) : 0; flat.walk(clamp(from + (push || (Math.abs(moved) > 0.24 ? Math.sign(moved) : 0)), 0, flat.view.rooms - 1)); }
    else if (kind === "offen" && !broken) {
      tap = { x, y, at: twice ? -1e9 : now };
      // Zweimal tippen holt uns zu Damon, und noch einmal wieder zurück.
      if (twice) { flat.hush(); flat.zoom.to(flat.zoom.goal === 1 ? 0 : 1); }
      else if (him) flat.talk(); else flat.touch(x, y);
    }
  }
  on("pointerleave", () => flat.unhover());
  on("pointerup", (event) => release(event)); on("pointercancel", (event) => release(event, true));
  on("wheel", (event) => {
    event.preventDefault();
    const now = performance.now(), { board } = flat, aside = Math.abs(event.deltaX) > Math.abs(event.deltaY) || event.shiftKey, amount = aside ? event.deltaX || event.deltaY : event.deltaY;
    if (now - wheel < 260 || Math.abs(amount) < (event.ctrlKey ? 1 : 8)) return; wheel = now;
    const step = Math.sign(amount);
    if (board) { if (board.slack > 0) flat.pan = clamp(flat.pan + step * 0.43, -board.slack, board.slack); else if (board.turns) flat.page(step); else if (step > 0) flat.leave(); return; }
    // Mit Strg, und auf dem Trackpad mit zwei Fingern auseinander: näher heran.
    const { zoom, view } = flat, closer = () => zoom.to(clamp(zoom.goal - step, zoom.least, 1) as Zoom);
    if (event.ctrlKey) return closer();
    // Von oben zoomt das Rad, wie auf einer Karte. Im Zimmer schiebt es die Zettel.
    if (aside) flat.walk(clamp(Math.round(view.goal) + step, 0, view.rooms - 1)); else if (zoom.least < 0) closer(); else if (zoom.goal === 0) flat.scroll(step);
  }, { passive: false });
  addEventListener("keydown", (event) => {
    if (isTyping(event) || event.altKey || event.metaKey || event.ctrlKey) return;
    if (event.key === "Escape") { if (flat.board) flat.leave(); else if (flat.zoom.goal) flat.zoom.to(0); else flat.hush(); return; }
    if (flat.board) return;
    const side = { ArrowLeft: -1, ArrowRight: 1 }[event.key], time = { ArrowUp: -1, ArrowDown: 1 }[event.key];
    if (side) flat.walk(clamp(Math.round(flat.view.goal) + side, 0, flat.view.rooms - 1)); else if (time) flat.scroll(time); else if (event.key === "+" || event.key === "-") flat.zoom.to(clamp(flat.zoom.goal + (event.key === "+" ? 1 : -1), flat.zoom.least, 1) as Zoom); else return;
    event.preventDefault();
  }, { signal });

  return {
    get kind() { return pinch ? "zwei" : (hold?.kind ?? null); }, get speed() { return hold?.v ?? 0; },
    get edge() { return hold?.kind === "zettel" && flat.dragged ? (hold.x < 54 ? -1 : hold.x > flat.size.width - 54 ? 1 : 0) : 0; }, redrag,
  };
}
