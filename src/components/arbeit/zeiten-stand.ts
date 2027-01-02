"use client";

import { useState } from "react";

import { checkTimes, type WorkCall } from "@/lib/arbeit-daten";
import type { WorkTimes } from "@/lib/arbeitstag";

/** Womit das Blatt aufgeht, solange er nichts weiss. Die echten Zeiten stehen nur in der Datenbank. */
const START = { from: "08:00", to: "16:30", lunch: { at: "12:00", minutes: 30 }, meeting: null, days: "12345", leave: null } satisfies WorkTimes;
const FIRST_MEETING = { at: "10:00", minutes: 15 }, MOST_LEAVE = 60;
/** Diese Längen stehen zur Wahl. Was sonst gilt, kommt dazu. */
const LONG = { lunch: [30, 45, 60], meeting: [15, 30, 60] } as const;

/** Die festen Zeiten ohne ihr Aussehen: was eingestellt ist, was nicht geht, und was ein Tipp ändert. */
export function useTimes(times: WorkTimes | null, onRun: (call: WorkCall) => void, onSaved: () => void) {
  const [mine, setMine] = useState<WorkTimes>(times ?? START), [wrong, setWrong] = useState<string | null>(null);
  const change = (part: Partial<WorkTimes>) => { setMine((one) => ({ ...one, ...part })); setWrong(null); };
  return {
    mine, wrong, change,
    /** Der Wochentag als Ziffer, „1“ ist Montag. */
    toggle: (day: string) => change({ days: mine.days.includes(day) ? mine.days.replace(day, "") : [...mine.days, day].sort().join("") }),
    /** Mittag oder Meeting: ändern, neu eintragen oder (`null`) streichen. */
    set: (what: "lunch" | "meeting", part: Partial<{ at: string; minutes: number }> | null) => change({ [what]: part && { ...(mine[what] ?? (what === "lunch" ? START.lunch : FIRST_MEETING)), ...part } }),
    lengths: (what: "lunch" | "meeting") => [...new Set([...LONG[what], ...(mine[what] ? [mine[what].minutes] : [])])].sort((a, b) => a - b),
    setLeave: (text: string) => change({ leave: text.trim() === "" || Number.isNaN(Number(text)) ? null : Math.max(0, Math.min(MOST_LEAVE, Math.round(Number(text)))) }),
    save() { const checked = checkTimes(mine); if (!checked.ok) return setWrong(checked.error); onRun({ do: "times", times: checked.times }); onSaved(); },
  };
}
