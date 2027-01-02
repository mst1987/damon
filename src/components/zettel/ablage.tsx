"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

import { Label, spaceFor } from "@/components/zettel/bausteine";
import { Empty, LaterList, sideHeight, SideStrip } from "@/components/zettel/beilage";
import { Details, type Ask } from "@/components/zettel/einzelheiten";
import { FORMS, type Form } from "@/components/zettel/formen";
import { layStrokes } from "@/components/zettel/papier";
import { classes, DeskContext } from "@/components/zettel/pult";
import { listenSwipes } from "@/components/zettel/wischen";
import { NOTHING_KEPT, remember, slipsIn, type Kept } from "@/lib/zettel";
import type { Call, HomeState, RoomName, Slip, Tray } from "@/wohnung/vertrag";

/** So lange steht „Zurücknehmen“ da. */
const SECONDS = 7;
type Memory = { room: RoomName; state: HomeState; kept: Kept };
/** Was man gerade erledigt hat, bleibt liegen, bis man das Zimmer wechselt oder ein neuer Tag beginnt. */
function useKept(room: RoomName, state: HomeState): Kept {
  const [memory, setMemory] = useState<Memory>({ room, state, kept: NOTHING_KEPT });
  if (memory.room === room && memory.state === state) return memory.kept;
  const same = memory.room === room && memory.state.now.day === state.now.day, kept = same ? remember(memory.kept, memory.state, state) : NOTHING_KEPT;
  setMemory({ room, state, kept });
  return kept;
}

/** Was unten zum Abarbeiten liegt. Den Platz dafür gibt die Wohnung, jedes Zimmer hat seine eigene Form. */
export function TrayPlace({ tray }: { tray: Tray }) {
  const { room, state } = useSyncExternalStore(tray.watch, tray.view, tray.view), kept = useKept(room, state), form = FORMS[room];
  useLayoutEffect(() => layStrokes(tray.host), [tray]);
  return form ? createPortal(<Room key={room} tray={tray} form={form} kept={kept} />, tray.host) : null;
}

type Open = { slip: Slip; ask: Ask | null; busy: boolean };
function Room({ tray, form, kept }: { tray: Tray; form: Form; kept: Kept }) {
  const { state, room, size, focus, extra } = useSyncExternalStore(tray.watch, tray.view, tray.view), { Show, color } = form, { wide } = size, { width, high } = (form.space ?? spaceFor)(size), { now } = state;
  const root = useRef<HTMLDivElement>(null), slips = useMemo(() => slipsIn(room, state), [room, state]);
  const [open, setOpen] = useState<Open | null>(null), [back, setBack] = useState<{ id: string; call: Call } | null>(null), [rest, setRest] = useState(0);
  const small = form.beside?.slips(state, kept) ?? [], [wider, setWider] = useState(false), later = form.later?.slips(state, kept) ?? [], [behind, setBehind] = useState(false), ahead = behind && later.length > 0;

  // --- Erledigen und zurücknehmen ---
  const does = useCallback(async (call: Call, id: string, way: Call, at?: readonly [number, number]) => {
    const mine = { id, call: way }; setBack(mine); navigator.vibrate?.(10);
    const said = await (at ? tray.finish(id, at) : tray.run(call));
    if (!said.ok) setBack((one) => (one === mine ? null : one));
  }, [tray]);
  const tick = useCallback(({ id, done }: Slip, tile: Element) => {
    if (done) return void does({ do: "reopen", id }, id, { do: "complete", id });
    const { left, top, width: w, height: h } = tile.getBoundingClientRect();
    void does({ do: "complete", id }, id, { do: "reopen", id }, [left + w / 2, top + h / 2]);
  }, [does]);
  useEffect(() => { if (!back) return; const timer = setTimeout(() => setBack(null), SECONDS * 1000); return () => clearTimeout(timer); }, [back]);

  // --- Einzelheiten ---
  const find = (id: string) => slips.find((slip) => slip.id === id), last = useRef<string | null>(null);
  const opens = useCallback((id: string) => { const slip = slipsIn(room, tray.view().state).find((one) => one.id === id); if (slip) { last.current = id; setOpen({ slip, ask: null, busy: false }); } }, [room, tray]);
  const closes = useCallback(() => setOpen(null), []);
  async function calls(call: Call, at: Element) {
    const { slip } = open!;
    if (call.do === "complete" || call.do === "reopen") { const now = find(slip.id) ?? slip; if (now.done === (call.do === "complete")) return closes(); tick(now, at); return closes(); }
    setOpen({ ...open!, busy: true });
    const said = await tray.run(call), { undo, replies } = said;
    setOpen((one) => (one?.slip.id !== slip.id ? one : replies?.length ? { slip, ask: { text: said.text, answers: replies }, busy: false } : said.ok ? null : { ...one, busy: false }));
    if (said.ok && undo) setBack({ id: slip.id, call: { do: "undo", undo } });
  }
  const shown = open && (find(open.slip.id) ?? (open.ask || open.busy ? open.slip : null));
  // Wer die Einzelheiten schliesst, steht wieder auf dem Zettel, von dem er kam.
  const inside = !!shown;
  useEffect(() => {
    if (inside || !last.current) return;
    root.current?.querySelector<HTMLElement>(`[data-zettel="${CSS.escape(last.current)}"] .zt-worte`)?.focus({ preventScroll: true }); last.current = null;
  }, [inside]);

  // --- Ein Hinweis meint einen bestimmten Zettel ---
  const [seen, setSeen] = useState(0);
  if (focus && focus.n !== seen) { setSeen(focus.n); setBehind(later.some(({ id }) => id === focus.id)); const slip = focus.open && find(focus.id); setOpen(slip ? { slip, ask: null, busy: false } : null); }
  useLayoutEffect(() => {
    const entry = focus && root.current?.querySelector<HTMLElement>(`[data-zettel="${CSS.escape(focus.id)}"]`), list = entry?.closest(".zt-lauf"); if (!entry || !list) return;
    const a = entry.getBoundingClientRect(), b = list.getBoundingClientRect(); if (a.bottom > b.bottom || a.top < b.top) list.scrollTop += a.top - b.top - 6;
  }, [focus, inside]);

  // --- Finger, und wie viele noch kommen ---
  useEffect(() => listenSwipes(root.current!, tray, (id, entry) => { const slip = slipsIn(room, tray.view().state).find((one) => one.id === id); if (slip && !slip.done) tick(slip, entry); }), [tray, room, tick]);
  const counts = useCallback(() => {
    const host = root.current; let more = 0; if (!host) return;
    for (const list of host.querySelectorAll(".zt-lauf")) { const { bottom } = list.getBoundingClientRect(); for (const entry of list.querySelectorAll("[data-zettel]")) { const { top, height } = entry.getBoundingClientRect(); if (top + height * 0.62 > bottom) more += 1; } }
    setRest(more);
    // Die Schildchen sitzen an der Ecke der Form, und die ist je nach Zimmer verschieden breit.
    const edge = Math.max(0, ...[...host.querySelectorAll(".zt-blatt:not(.zt-schildchen *)")].map((sheet) => sheet.getBoundingClientRect().right));
    host.style.setProperty("--rechts", `${edge > 0 ? Math.max(0, Math.round(host.getBoundingClientRect().right - edge)) : 0}px`);
  }, []);
  useLayoutEffect(counts);
  useEffect(() => {
    const host = root.current!; let asked = 0;
    const later = () => { cancelAnimationFrame(asked); asked = requestAnimationFrame(counts); };
    host.addEventListener("scroll", later, { capture: true, passive: true }); void document.fonts?.ready.then(later);
    return () => { cancelAnimationFrame(asked); host.removeEventListener("scroll", later, { capture: true }); };
  }, [counts]);
  const further = (way = 1) => { for (const list of root.current!.querySelectorAll(".zt-lauf")) list.scrollBy({ top: way * Math.max(44, list.clientHeight - 46), behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); };
  // Das Rad und die Pfeiltasten im Zimmer schieben hier mit.
  useEffect(() => { const push = (event: Event) => further((event as CustomEvent<number>).detail); tray.host.addEventListener("schieben", push); return () => tray.host.removeEventListener("schieben", push); }, [tray]);

  const desk = useMemo(() => ({ tray, now, wide, tick, open: opens }), [tray, now, wide, tick, opens]), none = !form.stays && form.front(state).length === 0 ? form.empty(state) : null, left = high - sideHeight(small.length, wider, { wide, width }) - (form.above?.high(wide) ?? 0), Above = form.above?.Show;
  return (
    <DeskContext.Provider value={desk}>
      <div ref={root} className={classes("zt", wide ? "zt-quer" : "zt-hoch")} data-form={room} style={{ maxHeight: shown ? undefined : high, width }}>
        {shown && <Details slip={shown} room={room} color={color} ask={open!.ask} busy={open!.busy} onAsk={(ask) => setOpen({ ...open!, ask })} onCall={calls} onClose={closes} />}
        {/* Darunter bleibt alles liegen, wie es war: der Tag im Karteikasten, und wie weit man geschoben hat. */}
        <div style={{ display: shown ? "none" : "contents" }}>
          {Above && !ahead && <Above state={state} />}
          {ahead ? <LaterList slips={later} wide={wide} width={width} high={high} /> : none ? <Empty color={color} room={room} {...none} onWrite={(text) => void tray.run({ do: "write", room, text })} /> : <Show state={state} kept={kept} wide={wide} width={width} high={left} find={focus} />}
          {small.length > 0 && !ahead && <SideStrip name={form.beside!.name} slips={small} open={wider} onOpen={setWider} wide={wide} width={width} />}
        </div>
        {!shown && (back || rest > 0 || later.length > 0 || extra) && (
          <div className="zt-schildchen">
            {extra && <Label seed={17} sign={extra.sign} onClick={extra.press}>{extra.label}</Label>}
            {later.length > 0 && <Label seed={12} sign={{ sense: ahead ? "back" : "day" }} className="zt-spaeter" aria-expanded={ahead} onClick={() => setBehind(!ahead)}>{ahead ? form.later!.back : <>Später <b>{later.length}</b></>}</Label>}
            {back && <Label seed={8} sign={{ sense: "undo" }} onClick={() => { setBack(null); void tray.run(back.call); }}>Zurücknehmen</Label>}
            {rest > 0 && <Label seed={5} aria-label={`Weiter, noch ${rest}`} onClick={() => further()}>noch {rest}</Label>}
          </div>
        )}
      </div>
    </DeskContext.Provider>
  );
}
