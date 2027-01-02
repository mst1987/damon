import type { Leave, PlanStep, WorkTimes } from "@/lib/arbeitstag";
import { isDay, isTime, toMinutes, type Now } from "@/lib/zeit";

/**
 * Was Damon über die Arbeit weiss, und die Prüfung von allem, was dazu aus dem
 * Browser oder aus der Datenbank kommt. Er kennt die Zeit, nicht den Inhalt:
 * Nummern und Stichworte tippt der Nutzer selbst. Nichts davon geht an Claude,
 * deshalb steht es auch nicht im Stand des Tages (`heute.ts`).
 */

/** Woran der Nutzer gerade war, als ihn jemand brauchte. */
export const PLACES = { bauen: "Beim Bauen", testen: "Beim Testen", suchen: "Beim Suchen" } as const;
export type Place = keyof typeof PLACES;

/** Was an einem Tag geschah. Die meisten Schritte ändern den Plan, die anderen merkt sich Damon nur. */
export type DayStep =
  | PlanStep
  /** Der Nutzer ist da. */
  | { kind: "hello"; at: string }
  /** Das Stichwort für das, woran er gerade arbeitet. */
  | { kind: "word"; at: string; text: string | null }
  /** Claude arbeitet: so lange etwa, dann länger, dann fertig. */
  | { kind: "claude"; at: string; minutes: number }
  | { kind: "more"; at: string; minutes: number }
  | { kind: "done"; at: string }
  /** Es hängt: noch so viele Minuten, dann fragt er jemanden. */
  | { kind: "try"; at: string; minutes: number }
  | { kind: "solved"; at: string }
  /** Er wird gebraucht, und wo er gerade war. */
  | { kind: "hold"; at: string; was: Place }
  | { kind: "back"; at: string }
  /** Um diese Uhrzeit sagt Damon, dass noch jemand etwas wollte. */
  | { kind: "remind"; at: string; due: string }
  | { kind: "reminded"; at: string };

export type NoteKind = "morgen" | "nachher" | "meeting";
/** Ein Satz, den der Nutzer sich hingelegt hat. `day` und `time` sagen, wann. */
export type Note = { day: string; time: string; text: string };

export type WorkBook = {
  now: Now;
  /** `null`, solange er die Zeiten noch nicht kennt. Dann fragt er einmal. */
  times: WorkTimes | null;
  leave: readonly Leave[];
  /** Was heute geschah. */
  steps: readonly DayStep[];
  /** Die Tage ab heute, an denen der Nutzer nicht zu Hause arbeitet. */
  away: readonly string[];
  notes: Readonly<Record<NoteKind, Note | null>>;
  /** Wie lange Claude die letzten Male gebraucht hat, in Minuten, das Neueste zuletzt. */
  usual: readonly number[];
  /** Was es heute und morgen zu essen gibt. */
  meals: readonly { day: string; title: string; leftover?: boolean }[];
};
export const NO_NOTES: WorkBook["notes"] = { morgen: null, nachher: null, meeting: null };
export const EMPTY_BOOK: Omit<WorkBook, "now"> = { times: null, leave: [], steps: [], away: [], notes: NO_NOTES, usual: [], meals: [] };

/** Ein Schritt, wie ihn der Browser schickt. Die Uhrzeit dazu kommt vom Server. */
type Wish<T> = T extends { at: string } ? Omit<T, "at"> : T;
export type StepWish = Wish<DayStep>;
export type WorkCall =
  | { do: "step"; step: StepWish }
  /** Nimmt die letzte Änderung am Plan zurück. */
  | { do: "undo" }
  | { do: "note"; what: NoteKind; text: string | null }
  | { do: "times"; times: WorkTimes }
  | { do: "leave"; leave: Leave }
  /** An diesen Tagen doch arbeiten. */
  | { do: "work"; from: string; to: string }
  | { do: "away"; day: string; on: boolean };

// --- Prüfen --------------------------------------------------------------------

export const MAX_WORD = 40, MAX_SENTENCE = 140;
const record = (value: unknown): Record<string, unknown> => (typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {});
const between = (value: unknown, low: number, high: number): value is number => typeof value === "number" && Number.isInteger(value) && value >= low && value <= high;
const aTime = (value: unknown): value is string => typeof value === "string" && isTime(value);
const aDay = (value: unknown): value is string => typeof value === "string" && isDay(value);
/** Ein kurzer Text in einer Zeile, oder `null`. */
export const shortText = (value: unknown, max: number): string | null => (typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max).trim() || null : null);

export function parseWish(value: unknown): StepWish | null {
  const { kind, minutes, from, to, text, was, due } = record(value);
  switch (kind) {
    case "begin": case "resume": case "reviews": case "finish": case "hello": case "done": case "solved": case "back": case "reminded": return { kind };
    case "appointment": return aTime(from) && aTime(to) && from < to ? { kind, from, to } : null;
    case "longer": case "pause": return between(minutes, 5, 60) ? { kind, minutes } : null;
    case "meeting": return between(minutes, 5, 240) ? { kind, minutes } : null;
    case "claude": case "more": case "try": return between(minutes, 1, 60) ? { kind, minutes } : null;
    case "word": return { kind, text: shortText(text, MAX_WORD) };
    case "hold": return typeof was === "string" && Object.hasOwn(PLACES, was) ? { kind, was: was as Place } : null;
    case "remind": return aTime(due) ? { kind, due } : null;
    default: return null;
  }
}
/** Die Schritte eines Tages aus der Datenbank. Unlesbares fällt weg. */
export function parseSteps(json: string): DayStep[] {
  try {
    const list: unknown = JSON.parse(json);
    return Array.isArray(list) ? list.flatMap((one): DayStep[] => { const wish = parseWish(one), { at } = record(one); return !wish ? [] : wish.kind === "meeting" ? [wish] : aTime(at) ? [{ ...wish, at } as DayStep] : []; }) : [];
  } catch { return []; }
}

const SHORTEST_DAY = 120;
/** Die festen Zeiten. Was daran nicht stimmt, steht in einem Satz da. */
export function checkTimes(value: unknown): { ok: true; times: WorkTimes } | { ok: false; error: string } {
  const { from, to, lunch, meeting, days, leave } = record(value), no = (error: string) => ({ ok: false as const, error });
  if (!aTime(from) || !aTime(to)) return no("Diese Uhrzeit gibt es nicht.");
  if (toMinutes(to) - toMinutes(from) < SHORTEST_DAY) return no("Der Feierabend liegt zu nah am Anfang.");
  const workdays = ["1", "2", "3", "4", "5", "6", "7"].filter((day) => typeof days === "string" && days.includes(day)).join("");
  if (!workdays) return no("An welchen Tagen arbeitest du?");
  const inside = (one: unknown, longest: number) => { const { at, minutes } = record(one); return aTime(at) && between(minutes, 5, longest) && at >= from && toMinutes(at) + minutes < toMinutes(to) ? { at, minutes } : null; };
  const noon = lunch === null ? null : inside(lunch, 180), round = meeting === null ? null : inside(meeting, 240);
  if (lunch !== null && !noon) return no("Der Mittag passt so nicht in deinen Arbeitstag.");
  if (meeting !== null && !round) return no("Das Meeting passt so nicht in deinen Arbeitstag.");
  if (noon && round && toMinutes(noon.at) < toMinutes(round.at) + round.minutes && toMinutes(round.at) < toMinutes(noon.at) + noon.minutes) return no("Mittag und Meeting liegen übereinander.");
  return { ok: true, times: { from, to, lunch: noon, meeting: round, days: workdays, leave: between(leave, 0, 60) ? leave : null } };
}
export function parseTimes(json: string | null): WorkTimes | null {
  if (!json) return null;
  try { const checked = checkTimes(JSON.parse(json)); return checked.ok ? checked.times : null; } catch { return null; }
}
export function parseUsual(json: string | null): number[] {
  try { const list: unknown = JSON.parse(json ?? "[]"); return Array.isArray(list) ? list.filter((one) => between(one, 1, 60)) : []; } catch { return []; }
}

const PARTS: readonly Leave["part"][] = ["ganz", "vormittag", "nachmittag"];
/** Länger am Stück trägt niemand etwas ein. */
const LONGEST_LEAVE = 120;
const range = (from: unknown, to: unknown): { from: string; to: string } | null => (aDay(from) && aDay(to) && from <= to && (Date.parse(to) - Date.parse(from)) / 864e5 <= LONGEST_LEAVE ? { from, to } : null);

/** Der Aufruf kommt aus dem Browser; der Typ ist dort nur ein Versprechen. */
export function parseWorkCall(value: unknown): WorkCall | null {
  const call = record(value);
  switch (call.do) {
    case "step": { const step = parseWish(call.step); return step && { do: "step", step }; }
    case "undo": return { do: "undo" };
    case "note": { const { what } = call; return what === "morgen" || what === "nachher" || what === "meeting" ? { do: "note", what, text: shortText(call.text, MAX_SENTENCE) } : null; }
    // Was an den Zeiten nicht stimmt, sagt `checkTimes` beim Ausführen in einem Satz.
    case "times": return { do: "times", times: record(call.times) as WorkTimes };
    case "leave": {
      const { from, to, part, kind } = record(call.leave), days = range(from, to), which = PARTS.find((one) => one === part);
      return days && which && (kind === "urlaub" || kind === "krank") ? { do: "leave", leave: { ...days, part: which, kind } } : null;
    }
    case "work": { const days = range(call.from, call.to); return days && { do: "work", ...days }; }
    case "away": return aDay(call.day) && typeof call.on === "boolean" ? { do: "away", day: call.day, on: call.on } : null;
    default: return null;
  }
}
