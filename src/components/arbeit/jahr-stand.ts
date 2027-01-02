"use client";

import { useState } from "react";

import type { WorkBook, WorkCall } from "@/lib/arbeit-daten";
import { bridgesIn, costOf, dayCount, leftIn, monthOf, span, stretchOf, takenIn, type DayCell } from "@/lib/arbeit-jahr";
import type { Leave, WorkTimes } from "@/lib/arbeitstag";
import type { Meaning } from "@/wohnung/sinn";

/**
 * Das Urlaubsjahr ohne sein Aussehen: welcher Monat offen ist, was angetippt
 * wurde, was Damon dazu sagt und was man antworten kann.
 */
type Range = { from: string; to: string };
export type Cell = DayCell & { picked: boolean; past: boolean; today: boolean };
export type YearReply = { label: string; note?: string; sign: Meaning; main?: true; press: () => void };
export type YearAsk = { title?: string; text?: string; replies: readonly YearReply[] };
export type RunWork = (call: WorkCall, tell?: (said: { ok: boolean; text: string }) => void) => void;

/** `bridges`: So viele Brückentage schlägt er höchstens vor. */
export function useLeaveYear({ book: { now, leave }, times, onRun, bridges = 2 }: { book: WorkBook; times: WorkTimes; onRun: RunWork; bridges?: number }) {
  const [at, setAt] = useState({ year: Number(now.day.slice(0, 4)), month: Number(now.day.slice(5, 7)) }), [chosen, setChosen] = useState<Range | null>(null), [open, setOpen] = useState(false), [said, setSaid] = useState<string | null>(null);
  const year = String(at.year), left = leftIn(year, leave, times), taken = takenIn(year, leave, times);

  function drop() { setChosen(null); setOpen(false); }
  // Der zweite Tipp schliesst den Zeitraum, der dritte fängt neu an.
  function pick(day: string) { setSaid(null); if (open && chosen && day !== chosen.from) { setChosen(day < chosen.from ? { from: day, to: chosen.from } : { from: chosen.from, to: day }); setOpen(false); } else { setChosen({ from: day, to: day }); setOpen(true); } }
  const does = (call: WorkCall) => onRun(call, ({ ok, text }) => { setSaid(text); if (ok) drop(); });
  const turn = (months: number) => setAt((one) => { const all = one.year * 12 + one.month - 1 + months; return { year: Math.floor(all / 12), month: (all % 12) + 1 }; });
  const cells = (month: number): Cell[] => monthOf(year, month, leave, times).map((cell) => ({ ...cell, picked: chosen !== null && cell.day >= chosen.from && cell.day <= chosen.to, past: cell.day < now.day, today: cell.day === now.day }));

  function asks(): YearAsk {
    if (!chosen) {
      if (said) return { text: said, replies: [] };
      const good = bridgesIn(year, now.day, leave, times).filter(({ cost }) => left === null || cost <= left).slice(0, bridges);
      if (good.length === 0) return { text: "Tipp die Tage an, an denen du frei hast.", replies: [] };
      return { title: "Wenig Urlaub, viel frei", replies: good.map(({ from, to, cost, free }) => ({ label: span(from, to), note: `${dayCount(cost)} Urlaub, ${free} Tage frei`, sign: { sense: "day", day: from }, press: () => { setChosen({ from, to }); setOpen(false); setAt({ year: at.year, month: Number(from.slice(5, 7)) }); } })) };
    }
    const one = chosen.from === chosen.to, cost = costOf({ ...chosen, part: "ganz", kind: "urlaub" }, times), standing = leave.some(({ from, to }) => from <= chosen.to && to >= chosen.from);
    const take = (part: Leave["part"], kind: Leave["kind"] = "urlaub") => () => does({ do: "leave", leave: { ...chosen, part, kind } });
    const replies: YearReply[] = [{ label: "Doch nicht", sign: { sense: "no" }, press: drop }];
    if (cost > 0) replies.unshift({ label: "Krank", sign: { sense: "quiet" }, press: take("ganz", "krank") });
    if (cost > 0 && !standing) replies.unshift({ label: one ? "Ganzer Tag" : "Eintragen", sign: { sense: "yes" }, main: true, press: take("ganz") }, ...(one ? [{ label: "Vormittag frei", sign: { sense: "clock", time: "09:00" } as Meaning, press: take("vormittag") }, { label: "Nachmittag frei", sign: { sense: "clock", time: "15:00" } as Meaning, press: take("nachmittag") }] : []));
    if (standing) replies.unshift({ label: "Da arbeite ich", sign: { sense: "undo" }, press: () => does({ do: "work", ...chosen }) });
    return { title: span(chosen.from, chosen.to), text: cost === 0 ? "Da hast du ohnehin frei." : one && open ? "Tipp den letzten Tag an, oder nimm nur diesen." : `${dayCount(cost)} Urlaub, ${dayCount(stretchOf(chosen.from, chosen.to, leave, times).days)} frei.`, replies };
  }
  return { year: at.year, month: at.month, cells, pick, turn, left, taken, ask: asks() };
}
