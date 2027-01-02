import type { Tray } from "@/wohnung/vertrag";

/** Ab hier ist es kein Tippen mehr. */
const MOVES = 8, /** So weit muss der Strich gehen, als Anteil am Zettel. */ FAR = 0.42, /** So schnell läuft er dem Finger voraus. */ AHEAD = 1.7;

/**
 * Quer über einen offenen Zettel wischen zieht den roten Strich, hoch und
 * runter schiebt die Liste. Alles andere gehört dem Zimmer: Wer neben einem
 * Zettel oder über einen erledigten wischt, geht ins nächste.
 */
export function listenSwipes(root: HTMLElement, tray: Pick<Tray, "pass">, strike: (id: string, entry: Element) => void): () => void {
  const off = new AbortController(), { signal } = off;
  let grip: { down: PointerEvent; entry: HTMLElement | null; line: HTMLElement | null; wide: number; on: boolean; far: number } | null = null, moved = 0;
  const loosen = () => { grip?.entry?.classList.remove("zt-zieht"); grip?.line?.style.removeProperty("--zug"); };

  root.addEventListener("pointerdown", (event) => {
    if (event.button > 0 || !event.isPrimary || (event.target as Element).closest("input")) return;
    const entry = (event.target as Element).closest<HTMLElement>("[data-offen]");
    grip = { down: event, entry, line: entry?.querySelector<HTMLElement>(".zt-strich") ?? null, wide: entry?.offsetWidth ?? 1, on: false, far: 0 };
  }, { signal });
  root.addEventListener("pointermove", (event) => {
    if (!grip || event.pointerId !== grip.down.pointerId) return;
    const dx = event.clientX - grip.down.clientX, dy = event.clientY - grip.down.clientY;
    if (!grip.on) {
      if (Math.hypot(dx, dy) < MOVES) return;
      // Mit der Maus schiebt man die Liste am Rad, ein Zug nach oben heisst dort nichts.
      if (Math.abs(dx) <= Math.abs(dy)) { grip = null; return; }
      moved = performance.now();
      if (!grip.entry) { const { down } = grip; grip = null; tray.pass(down); return; }
      grip.on = true; grip.entry.classList.add("zt-zieht"); root.setPointerCapture(event.pointerId);
    }
    grip.far = Math.abs(dx) / grip.wide; grip.line?.style.setProperty("--zug", String(Math.min(1, grip.far * AHEAD)));
  }, { signal });
  const ends = (event: PointerEvent) => {
    if (!grip || event.pointerId !== grip.down.pointerId) return;
    const { entry, on, far } = grip; if (on) moved = performance.now();
    loosen(); grip = null;
    if (on && entry && event.type === "pointerup" && far > FAR) strike(entry.dataset.zettel!, entry);
  };
  addEventListener("pointerup", ends, { signal }); addEventListener("pointercancel", ends, { signal });
  // Nach einem Wischen kommt noch ein Klick. Der war nicht gemeint.
  root.addEventListener("click", (event) => { if (performance.now() - moved < 120) { event.stopPropagation(); event.preventDefault(); } }, { signal, capture: true });
  // Das Rad schiebt die Liste unter der Maus. Gibt es nichts zu schieben, gehört es dem Zimmer.
  root.addEventListener("wheel", (event) => {
    const list = (event.target as Element).closest(".zt-lauf"), rolls = !!list && list.scrollHeight > list.clientHeight + 1 && Math.abs(event.deltaY) >= Math.abs(event.deltaX) && !event.ctrlKey;
    if (!rolls) { event.preventDefault(); tray.pass(event); }
  }, { signal, passive: false });
  return () => { loosen(); off.abort(); };
}
