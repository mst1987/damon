"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { WorkBook, WorkCall } from "@/lib/arbeit-daten";
import { carry, tidy } from "@/lib/arbeit-schritte";
import { daysAgo, nowLocal, toMinutes, type Now } from "@/lib/zeit";

/**
 * Der Stand im Browser. Ein Tipp gilt sofort: Gerechnet wird mit denselben
 * Regeln wie auf dem Server (`arbeit-schritte.ts`), seine Antwort ersetzt das
 * danach. Die Uhr läuft hier weiter, ohne dass jemand nachfragt.
 */
export type Answered = { ok: boolean; text: string; undo?: boolean; book: WorkBook };
/** Woher der Stand kommt und wohin die Tipps gehen. Ohne `send` bleibt alles im Browser (Probeseite, Tests). */
export type WorkLine = { send?: (call: WorkCall) => Promise<Answered>; fresh?: () => Promise<WorkBook> };
type Tell = (said: Omit<Answered, "book">) => void;
export type Work = { book: WorkBook; /** `tell` hört sofort, was daraus wird, und noch einmal, wenn der Server es anders sieht. */ run: (call: WorkCall, tell?: Tell) => void; /** Der Server hat nicht geantwortet. */ lost: boolean };

const MINUTE = 60_000;
/** Die Uhr des Servers gilt; um so viele Minuten geht die hier anders. */
const drift = (now: Now) => { const here = nowLocal(); return daysAgo(here.day, now.day) * 1440 + toMinutes(now.time) - toMinutes(here.time); };
const clockWith = (late: number): Now => nowLocal(new Date(Date.now() + late * MINUTE));

/** `still` hält die Uhr an: Dann gilt genau diese Zeit. */
export function useWork(given: WorkBook, { send, fresh }: WorkLine = {}, still?: Now): Work {
  const [base, setBase] = useState(given), [seen, setSeen] = useState(given), [time, setTime] = useState(given.now), [lost, setLost] = useState(false), late = useRef<number | null>(null), turn = useRef(0);
  if (given !== seen) { setSeen(given); setBase(given); }
  useEffect(() => {
    if (still) return;
    // Eine Minute daneben ist nur das Runden.
    const off = drift(given.now); late.current = Math.abs(off) <= 1 ? 0 : off;
    let timer: ReturnType<typeof setTimeout>;
    const beat = () => { setTime(clockWith(late.current!)); timer = setTimeout(beat, MINUTE - (Date.now() % MINUTE) + 50); };
    const back = () => { if (document.visibilityState !== "visible") return; clearTimeout(timer); beat(); void fresh?.().then((book) => { setBase(book); setLost(false); }, () => setLost(true)); };
    beat(); document.addEventListener("visibilitychange", back);
    return () => { clearTimeout(timer); document.removeEventListener("visibilitychange", back); };
  }, [given, still, fresh]);

  const now = still ?? time, book = useMemo(() => tidy({ ...base, now, ...(base.now.day !== now.day && { steps: [] }) }), [base, now]), latest = useRef(book);
  useEffect(() => { latest.current = book; }, [book]);
  const run = useCallback(async (call: WorkCall, tell?: Tell): Promise<void> => {
    const before = latest.current, said = carry(before, call), next = said.ok ? said.book : before, mine = (turn.current += 1);
    if (said.ok) { latest.current = next; setBase(next); }
    tell?.(said);
    if (!send) return;
    try {
      const answer = await send(call); setLost(false);
      // Wer inzwischen weitergetippt hat, sieht weiter seinen eigenen Stand.
      if (mine === turn.current) { latest.current = answer.book; setBase(answer.book); }
      if (answer.ok !== said.ok || answer.text !== said.text) tell?.(answer);
    } catch {
      if (mine === turn.current) { latest.current = before; setBase(before); }
      setLost(true); tell?.({ ok: false, text: "Das ist nicht angekommen. Tipp noch einmal." });
    }
  }, [send]);
  return { book, run, lost };
}
