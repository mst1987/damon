import { clamp } from "@/figur3d/mathe";
import type { P2 } from "@/wohnung/pinsel";
import { pinched, settles } from "@/wohnung/kamera";
import type { Leaf } from "@/wohnung/stapel";
import type { Dragged, Field } from "@/wohnung/tafeln";

/**
 * Was die Finger, die Maus und die Tasten tun. Ein Strich quer über einen
 * Zettel erledigt ihn, seitwärts geht es ins nächste Zimmer, hoch und runter
 * durch den Tag, halten hebt einen Zettel ab, zwei Finger holen uns näher zu
 * Damon. Hier wird nur verstanden; was dann geschieht, steht in `Flat`.
 */
export type Paper = Leaf<HTMLCanvasElement>;
export type Flat = {
  readonly size: { width: number; height: number; wide: boolean };
  /** Die Zettel dieses Zimmers: wo der Stapel gerade ist, und wie viele es sind. */
  readonly stack: { at: number; goal: number; readonly count: number; move: (by: number) => void };
  /** Wo wir stehen: 0 ist die Küche, 3 das Gaming-Zimmer. */
  readonly view: { place: number; goal: number };
  near: { at: number; goal: 0 | 1 };
  /** Steht man vor einer Tafel? Dann, ob sie sich schieben lässt (`slack`) oder blättern. */
  readonly board: { slack: number; turns: boolean } | null;
  pan: number;
  slipAt: (x: number, y: number) => Paper | null;
  /** Wo auf dem Zettel der Finger ist, auch ein Stück daneben. */
  onSlip: (leaf: Paper, x: number, y: number) => P2 | null;
  himAt: (x: number, y: number) => boolean;
  fieldAt: (x: number, y: number) => Field | null;
  onBoard: (x: number, y: number) => { u: number; v: number } | null;
  columnAt: (u: number) => string;
  /** Zeigt auf etwas, was man antippen kann. */
  hover: (x: number, y: number) => "zettel" | "ding" | "nichts"; unhover: () => void;
  repaint: (leaf: Paper) => void;
  drag: (to: Dragged | null) => void; readonly dragged: Dragged | null;
  // Was geschieht
  walk: (place: number) => void; finish: (leaf: Paper) => void; askAbout: (leaf: Paper) => void; touch: (x: number, y: number) => void; talk: () => void;
  /** Ein Zettel wurde durch den Tag gezogen: um so viele Viertelstunden, oder ganz losgelassen. */
  lift: (leaf: Paper, quarters: number) => void; settle: (leaf: Paper, quarters: number) => void;
  press: (field: Field) => void; drop: (dragged: Dragged) => void; page: (by: number) => void; leave: () => void; hush: () => void; look: (x: number, y: number, mouse: boolean) => void;
};
type Kind = "offen" | "gehen" | "zeit" | "strich" | "heben" | "schieben" | "zettel" | "blaettern" | "nichts";
export type Grip = { readonly kind: Kind | "zwei" | null; /** Wie schnell man gerade wischt, in Pixeln je Millisekunde. */ readonly speed: number; /** Hängt ein Zettel am Rand der Tafel, schiebt sie sich weiter: -1, 0 oder 1. */ readonly edge: number; redrag: () => void };
const SLOP = 9;

export function listen(canvas: HTMLCanvasElement, flat: Flat, signal: AbortSignal, isTyping: (event: KeyboardEvent) => boolean): Grip {
  type Hold = { id: number; x: number; y: number; x0: number; y0: number; kind: Kind; leaf: Paper | null; him: boolean; field: Field | null; v: number; last: number; place0: number; stack0: number; pan0: number; quarters: number; mouse: boolean; timer?: ReturnType<typeof setTimeout> };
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
      if (flat.board || hold.kind === "heben" || hold.kind === "zettel") return;
      clearTimeout(hold.timer); if (hold.leaf && hold.kind === "strich") { hold.leaf.strike = null; flat.repaint(hold.leaf); } hold.kind = "nichts";
      pinch = { a: first, b: event, far: Math.max(30, distance(first, event)), from: flat.near.at }; canvas.setPointerCapture(event.pointerId); return;
    }
    if (hold) return;
    flat.unhover(); canvas.setPointerCapture(event.pointerId); first = event;
    const leaf = flat.board ? null : flat.slipAt(x, y), field = flat.board ? flat.fieldAt(x, y) : null;
    const mine: Hold = hold = { id: event.pointerId, x, y, x0: x, y0: y, kind: "offen", leaf, him: !leaf && !flat.board && flat.himAt(x, y), field, v: 0, last: performance.now(), place0: flat.view.place, stack0: flat.stack.at, pan0: flat.pan, quarters: 0, mouse };
    const movable = field?.kind === "slip" && field.slip.can.includes("move") && !field.slip.done;
    if (movable) { if (mouse) mine.kind = "zettel"; else mine.timer = setTimeout(() => { if (hold === mine && mine.kind === "offen") { mine.kind = "zettel"; redrag(); navigator.vibrate?.(12); } }, 260); }
    // Halten hebt den Zettel ab: Dann lässt er sich durch den Tag ziehen.
    if (leaf && leaf.slip.time && leaf.slip.can.includes("later")) mine.timer = setTimeout(() => { if (hold === mine && mine.kind === "offen") { mine.kind = "heben"; mine.y0 = mine.y; leaf.held = true; flat.lift(leaf, 0); navigator.vibrate?.(12); } }, 380);
  });
  on("pointermove", (event) => {
    const { clientX: x, clientY: y } = event, mouse = event.pointerType === "mouse", { width, wide } = flat.size;
    flat.look(x, y, mouse);
    if (pinch) { if (event.pointerId === pinch.a.pointerId) pinch.a = event; else if (event.pointerId === pinch.b.pointerId) pinch.b = event; else return; flat.near.at = pinched(pinch.from, distance(pinch.a, pinch.b) / pinch.far); return; }
    if (!hold || hold.id !== event.pointerId) {
      if (!mouse) return;
      const field = flat.board && flat.fieldAt(x, y);
      canvas.style.cursor = flat.board ? (!field ? "zoom-out" : field.kind === "slip" && field.slip.can.includes("move") ? "grab" : field.kind === "column" ? "default" : "pointer") : flat.hover(x, y) === "nichts" ? "grab" : "pointer";
      return;
    }
    first = event;
    const now = performance.now(), dx = x - hold.x0, dy = y - hold.y0, dt = Math.max(1, now - hold.last), { leaf } = hold, { board } = flat;
    if (hold.kind === "offen" && Math.hypot(dx, dy) > SLOP) {
      const aside = Math.abs(dx) > Math.abs(dy); clearTimeout(hold.timer);
      if (board) hold.kind = board.slack > 0 && aside ? "schieben" : board.turns && !aside ? "blaettern" : "nichts";
      else if (aside) hold.kind = leaf && !leaf.slip.done && leaf.slip.can.includes("done") ? "strich" : "gehen";
      else hold.kind = flat.stack.count > 0 && flat.near.goal === 0 ? "zeit" : "nichts";
      if (hold.kind === "strich") leaf!.strike = [];
    }
    if (hold.kind === "gehen") {
      if (flat.near.goal === 0) { const place = hold.place0 - dx / (width * (wide ? 0.9 : 1.15)); flat.view.place = place < 0 ? place * 0.3 : place > 3 ? 3 + (place - 3) * 0.3 : place; }
      hold.v += (-(x - hold.x) / dt - hold.v) * 0.4;
    } else if (hold.kind === "zeit") { flat.stack.at = clamp(hold.stack0 + dy / (wide ? 170 : 105), -0.3, flat.stack.count - 0.7); hold.v += ((y - hold.y) / dt - hold.v) * 0.4; }
    else if (hold.kind === "schieben") flat.pan = clamp(hold.pan0 - (dx * board!.slack) / 300, -board!.slack, board!.slack);
    else if (hold.kind === "strich") { const at = flat.onSlip(leaf!, x, y), line = leaf!.strike!, last = line[line.length - 1]; if (at && (!last || Math.hypot(at[0] - last[0], (at[1] - last[1]) * 0.5) > 0.012)) { line.push(at); flat.repaint(leaf!); } }
    else if (hold.kind === "heben") { const quarters = Math.round(-dy / 11.5); if (quarters !== hold.quarters) { hold.quarters = quarters; flat.lift(leaf!, quarters); } }
    Object.assign(hold, { x, y, last: now });
    if (hold.kind === "zettel" && (flat.dragged || Math.hypot(dx, dy) > 6)) redrag();
  });
  function release(event: PointerEvent, broken = false) {
    if (pinch) { if (event.pointerId !== pinch.a.pointerId && event.pointerId !== pinch.b.pointerId) return; flat.near.goal = settles(flat.near.at, pinch.from); pinch = null; hold = null; first = null; return; }
    if (!hold || hold.id !== event.pointerId) return;
    const { kind, leaf, x, y, v, him, field, last, y0, quarters } = hold, quick = performance.now() - last < 90;
    clearTimeout(hold.timer); hold = null; first = null;
    if (flat.board) {
      if (kind === "zettel" && flat.dragged) { const { dragged } = flat; flat.drag(null); if (!broken && dragged.over !== dragged.from) flat.drop(dragged); return; }
      if (kind === "blaettern" && !broken && Math.abs(y - y0) > 46) return flat.page(y < y0 ? 1 : -1);
      if (broken || (kind !== "offen" && kind !== "zettel")) return;
      return field ? flat.press(field) : flat.leave();
    }
    if (kind === "gehen") { const from = Math.round(flat.view.goal), moved = flat.near.goal === 0 ? flat.view.place - from : 0, push = quick && Math.abs(v) > 0.35 ? Math.sign(v) : 0; flat.walk(clamp(from + (push || (Math.abs(moved) > 0.24 ? Math.sign(moved) : 0)), 0, 3)); }
    else if (kind === "zeit") flat.stack.goal = clamp(Math.round(flat.stack.at + (quick ? v * 1.1 : 0)), 0, flat.stack.count - 1);
    else if (kind === "strich") { const line = leaf!.strike ?? [], us = line.map(([u]) => u), far = us.length > 1 ? Math.max(...us) - Math.min(...us) : 0; if (far > 0.42 && !broken) flat.finish(leaf!); else { leaf!.strike = null; flat.repaint(leaf!); } }
    else if (kind === "heben") { leaf!.held = false; flat.settle(leaf!, broken ? 0 : quarters); }
    else if (kind === "offen" && !broken) {
      const now = performance.now(), twice = now - tap.at < 320 && Math.hypot(x - tap.x, y - tap.y) < 34; tap = { x, y, at: twice ? -1e9 : now };
      if (leaf) flat.askAbout(leaf);
      // Zweimal tippen holt uns zu Damon, und noch einmal wieder zurück.
      else if (twice) { flat.hush(); flat.near.goal = flat.near.goal ? 0 : 1; }
      else if (him) flat.talk(); else flat.touch(x, y);
    }
  }
  on("pointerup", (event) => release(event)); on("pointercancel", (event) => release(event, true));
  on("wheel", (event) => {
    event.preventDefault();
    const now = performance.now(), { board } = flat, aside = Math.abs(event.deltaX) > Math.abs(event.deltaY) || event.shiftKey, amount = aside ? event.deltaX || event.deltaY : event.deltaY;
    if (now - wheel < 260 || Math.abs(amount) < (event.ctrlKey ? 1 : 8)) return; wheel = now;
    const step = Math.sign(amount);
    if (board) { if (board.slack > 0) flat.pan = clamp(flat.pan + step * 0.43, -board.slack, board.slack); else if (board.turns) flat.page(step); else if (step > 0) flat.leave(); return; }
    // Mit Strg, und auf dem Trackpad mit zwei Fingern auseinander: näher heran.
    if (event.ctrlKey) { flat.near.goal = step < 0 ? 1 : 0; return; }
    if (aside) flat.walk(clamp(Math.round(flat.view.goal) + step, 0, 3)); else if (flat.near.goal === 0) flat.stack.move(step);
  }, { passive: false });
  addEventListener("keydown", (event) => {
    if (isTyping(event) || event.altKey || event.metaKey || event.ctrlKey) return;
    if (event.key === "Escape") { if (flat.board) flat.leave(); else if (flat.near.goal) flat.near.goal = 0; else flat.hush(); return; }
    if (flat.board) return;
    const side = { ArrowLeft: -1, ArrowRight: 1 }[event.key], time = { ArrowUp: -1, ArrowDown: 1 }[event.key];
    if (side) flat.walk(clamp(Math.round(flat.view.goal) + side, 0, 3)); else if (time) flat.stack.move(time); else if (event.key === "+" || event.key === "-") flat.near.goal = event.key === "+" ? 1 : 0; else return;
    event.preventDefault();
  }, { signal });

  return {
    get kind() { return pinch ? "zwei" : (hold?.kind ?? null); }, get speed() { return hold?.v ?? 0; },
    get edge() { return hold?.kind === "zettel" && flat.dragged ? (hold.x < 54 ? -1 : hold.x > flat.size.width - 54 ? 1 : 0) : 0; }, redrag,
  };
}
