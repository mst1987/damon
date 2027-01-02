"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { Work } from "@/components/arbeit/stand";
import { sceneOf, written, type Field, type Reply, type Scene, type Turn } from "@/lib/arbeit-reden";

/**
 * Das Gespräch bei der Arbeit: welche Frage offen ist, was er eben gesagt hat
 * und was ein Tipp auslöst. Was er sagen kann, steht in `lib/arbeit-reden.ts`.
 */
export type Said = { text: string; ok: boolean; undo: boolean };
export type Talk = {
  /** `null`: Er kennt die festen Zeiten noch nicht. */ scene: Scene | null;
  /** Was in der Blase steht, oder nichts. */ say: string | null;
  /** Die letzte Änderung am Plan lässt sich gerade zurücknehmen. */ undo: (() => void) | null;
  choose: (reply: Reply) => void; ask: (turn: Turn | null) => void; write: (what: Field["what"], text: string) => void; run: (call: NonNullable<Reply["call"]>) => void;
  /** Worüber gerade gesprochen wird. */ turn: Turn | null;
};
/** So lange steht ein Satz da, und so lange bleibt eine Frage offen, auf die niemand antwortet. */
const STANDS = 7_000, WAITS = 90_000;

export function useTalk({ book, run: send }: Work): Talk {
  const [turn, setTurn] = useState<Turn | null>(null), [hushed, setHushed] = useState<readonly string[]>([]), [said, setSaid] = useState<Said | null>(null), home = useRef<string | null>(null);
  const scene = useMemo(() => sceneOf(book, turn, hushed), [book, turn, hushed]), place = scene?.card?.then ?? "";
  useEffect(() => { if (!said) return; const timer = setTimeout(() => setSaid(null), STANDS); return () => clearTimeout(timer); }, [said]);
  useEffect(() => { if (!turn || turn.at === "write") return; const timer = setTimeout(() => setTurn(null), WAITS); return () => clearTimeout(timer); }, [turn]);
  // Beginnt inzwischen der nächste Block, ist die Frage von vorher vorbei.
  useEffect(() => { if (home.current !== null && home.current !== place) setTurn((one) => (one?.at === "write" ? one : null)); home.current = place; }, [place]);

  const run = useCallback((call: NonNullable<Reply["call"]>) => { navigator.vibrate?.(10); send(call, ({ ok, text, undo }) => { setSaid(text ? { text, ok, undo: undo === true } : null); if (!ok) setTurn(null); }); }, [send]);
  const choose = useCallback(({ call, turn: next, hush }: Reply) => { setSaid(null); setTurn(next ?? null); if (hush) setHushed((all) => [...all, hush]); if (call) run(call); }, [run]);
  const write = useCallback((what: Field["what"], text: string) => { setTurn(null); run(written(what, text)); }, [run]);
  const undo = useMemo(() => (said?.undo ? () => run({ do: "undo" }) : null), [said, run]);
  return { scene, turn, say: said?.text || scene?.say || null, undo, choose, ask: setTurn, write, run };
}
