"use client";

import "@/app/stil/projekte.css";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

import { OFFLINE, perform } from "@/components/laeuft";
import { Slots } from "@/components/projekte/einschuebe";
import { Screen, type Notes } from "@/components/projekte/schirm";
import { backText, beside, cameBack, homeOf, sceneFrom, shownIn, startOf } from "@/components/projekte/stand";
import type { Outcome } from "@/lib/handeln";
import { PROJECT_IDS, type ProjectId } from "@/lib/projekte";
import type { Board } from "@/lib/tickets";
import { restoreTicket, tendTickets } from "@/projekt-aktionen";
import { createWayBack } from "@/wohnung/ruecktaste";
import type { WorkScene, WorkView } from "@/wohnung/werktisch";

/**
 * Das Projektzimmer über der gezeichneten Wohnung: unten je Projekt ein Einschub,
 * und vor dem grossen Schirm Damons Arbeitsumgebung mit den Tickets. Gelb heisst
 * überall: Der Nutzer ist dran.
 *
 * Hinaus geht nur, was hier angetippt wird. Kann es danach jeder lesen, steht das
 * direkt über dem Knopf, und nur dann geht `told` mit. Das OK nach dem Test gibt
 * es nur einzeln: Je nach Projekt geht es damit online.
 */

/** Was Damon gerade dazu sagt, mit höchstens einem Knopf. */
export type Said = { text: string; bad?: boolean; offer?: { label: string; run: () => void } };
/** Führt aus und holt den neuen Stand. `says`: Die Antwort steht auch da, wenn es geklappt hat. `after` bekommt, was neu entstand. */
export type Run = (action: () => Promise<Outcome & { id?: string }>, more?: { says?: boolean; offer?: Said["offer"]; after?: (id: string | undefined) => void }) => void;
/** `hin`: Die Wohnung fährt noch. `da`: Man sieht den Schirm. `weg`: Er blendet aus, dann fährt sie zurück. */
type Phase = "zimmer" | "hin" | "da" | "weg";

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
/** So lange blendet der Schirm ein und aus (`projekte.css`), in Millisekunden. */
const IN = 200, OUT = 160;

function useBoard(on: boolean) {
  const [board, setBoard] = useState<Board | null>(null), [failed, setFailed] = useState(false), turn = useRef(0);
  const load = useCallback(async () => {
    const mine = (turn.current += 1);
    try {
      const response = await fetch("/api/projekte", { cache: "no-store" });
      if (!response.ok) throw new Error(String(response.status));
      const next = (await response.json()) as Board;
      // Eine langsame ältere Antwort darf die neuere nicht überschreiben.
      if (mine === turn.current) { setBoard(next); setFailed(false); }
    } catch { if (mine === turn.current) setFailed(true); }
  }, []);
  useEffect(() => {
    if (!on) return;
    // Erst zeigen, was hier liegt, dann nachsehen, was von Claude zurück ist.
    const look = () => { if (document.visibilityState === "visible") void tendTickets().catch(() => {}).then(load); };
    void load().then(look);
    const timer = setInterval(look, 60_000);
    document.addEventListener("visibilitychange", look);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", look); };
  }, [load, on]);
  return { board, failed, load };
}

export function ProjectsRoom({ view: { here, near, asked, which }, onScene }: { view: WorkView; onScene: (scene: WorkScene) => void }) {
  const { board, failed, load } = useBoard(here);
  const [active, setActive] = useState<ProjectId>(PROJECT_IDS[0]);
  const [picked, setPicked] = useState<Partial<Record<ProjectId, string>>>({});
  // `?ort=schirm`: Dann wurde vor dem Schirm neu geladen, oder jemand hat ihn so aufgerufen.
  const [phase, setPhase] = useState<Phase>(() => (new URLSearchParams(window.location.search).get("ort") === "schirm" ? "hin" : "zimmer"));
  const [covers, setCovers] = useState(false);
  const [said, setSaid] = useState<Said | null>(null);
  const [busy, setBusy] = useState(false);
  // Bleibt hier, auch wenn man zwischendurch ins Zimmer geht: was abgehakt und was halb getippt ist.
  const [notes, setNotes] = useState<Notes>({ ticks: {}, texts: {} });
  const open = phase !== "zimmer";

  const pick = useCallback((id: ProjectId, ticket?: string) => { setActive(id); setPicked((all) => ({ ...all, [id]: ticket })); setSaid(null); }, []);
  const enter = useCallback((id: ProjectId) => { pick(id); setPhase("hin"); }, [pick]);
  const leave = useCallback(() => setPhase((now) => (now === "da" ? "weg" : now === "hin" ? "zimmer" : now)), []);

  // Beim ersten Mal liegt das Projekt vorn, in dem etwas wartet. Kommt später etwas zurück, sagt Damon es.
  const [seen, setSeen] = useState<Board | null>(null);
  if (board !== seen) {
    setSeen(board);
    if (board && !seen && !open) setActive(startOf(board));
    const news = board && seen ? cameBack(seen, board).filter(({ id }) => id !== shownIn(board, active, picked[active])?.id) : [];
    if (news.length > 0) setSaid({ text: `${backText(news[0])}${news.length > 1 ? ` Und ${news.length - 1} mehr.` : ""}`, offer: { label: "Ansehen", run: () => pick(homeOf(news[0]), news[0].id) } });
  }
  const [heard, setHeard] = useState(asked);
  if (heard !== asked) { setHeard(asked); if (phase === "zimmer") { const next = which === "gross" ? active : (beside(active)[which] ?? active); setActive(next); setPicked((all) => ({ ...all, [next]: undefined })); setSaid(null); setPhase("hin"); } }
  if (phase === "hin" && near) setPhase("da");
  if (!here && phase !== "zimmer") setPhase("zimmer");

  // Deckt der Schirm alles zu, zeichnet die Wohnung dahinter nicht mehr. Bevor er ausblendet, fängt sie wieder an.
  useEffect(() => {
    if (phase !== "da" && phase !== "weg") return;
    const timer = setTimeout(() => (phase === "da" ? setCovers(true) : setPhase("zimmer")), calm() ? 30 : phase === "da" ? IN + 60 : OUT);
    return () => { clearTimeout(timer); setCovers(false); };
  }, [phase]);
  useLayoutEffect(() => { if (board) onScene(sceneFrom(board, active, picked[active], { open, covers: covers && phase === "da" })); }, [board, active, picked, open, covers, phase, onScene]);

  const way = useRef<ReturnType<typeof createWayBack> | null>(null);
  useEffect(() => {
    const end = new AbortController();
    way.current = createWayBack("schirm", (inside) => (inside ? setPhase("hin") : leave()), end.signal);
    return () => end.abort();
  }, [leave]);
  useEffect(() => { if (open && phase !== "weg") way.current?.enter(); else way.current?.leave(); }, [open, phase]);

  // Im Zimmer führen die Zahlen zu den Projekten. Am Schirm hört er selbst zu.
  const root = useRef<HTMLDivElement>(null), keys = useRef(false);
  useEffect(() => {
    if (!here) return;
    const end = new AbortController(), { signal } = end;
    addEventListener("keydown", (event) => {
      keys.current = true;
      if (open || !board || event.altKey || event.ctrlKey || event.metaKey || (event.target instanceof HTMLElement && event.target.matches("input, textarea, select"))) return;
      const id = PROJECT_IDS[Number(event.key) - 1]; if (id) { event.preventDefault(); enter(id); }
    }, { signal });
    addEventListener("pointerdown", () => { keys.current = false; }, { signal, capture: true });
    return () => end.abort();
  }, [here, open, board, enter]);
  // Wer mit der Tastatur da ist, steht danach wieder auf dem Einschub, von dem er kam.
  const was = useRef(phase);
  useEffect(() => { const from = was.current; was.current = phase; if (phase === "zimmer" && from !== "zimmer" && keys.current) root.current?.querySelector<HTMLElement>(`[data-projekt="${active}"]`)?.focus({ preventScroll: true }); }, [phase, active]);

  const run: Run = async (action, { says = false, offer, after } = {}) => {
    if (busy) return;
    setBusy(true); setSaid(null);
    let outcome = { ok: false, error: OFFLINE } as Outcome & { id?: string };
    await perform(async () => (outcome = await action()), { silent: true });
    await load();
    setBusy(false);
    if (!outcome.ok) return setSaid({ text: outcome.error, bad: true });
    if (says || offer) setSaid({ text: outcome.text, offer });
    after?.(outcome.id);
  };

  return (
    <div ref={root} className="pj">
      {/* Der Tisch steht in jedem Zimmer bereit, die Einschübe gehören nur in dieses. */}
      {here && !open && board && <Slots board={board} active={active} onOpen={enter} />}
      {here && !open && !board && failed && <p className="pj-fehlt" role="status" data-deckt="">Ich komme gerade nicht an die Tickets. <button type="button" onClick={() => void load()}>Noch einmal</button></p>}
      {open && board && (
        <Screen phase={phase === "da" ? "da" : "blass"} keys={keys} board={board} active={active} ticket={shownIn(board, active, picked[active])} said={said} busy={busy} run={run} notes={notes} onNotes={setNotes} onProject={(id) => { setActive(id); setSaid(null); }} onPick={pick} onLeave={leave}
          onGone={(id) => ({ label: "Zurückholen", run: () => run(() => restoreTicket(id), { says: true }) })} />
      )}
    </div>
  );
}
