import { toMinutes, type Now } from "@/lib/zeit";

/** Ein Eintrag im Tagesplan, egal woher er kommt. */
export type PlanItem = {
  id: string;
  source: "damon" | "haushalt";
  title: string;
  day: string | null;
  time: string | null;
  routine: boolean;
  /** Der Haushaltshilfer klingelt zur Uhrzeit schon selbst. */
  notified?: boolean;
};

export type Mood = "bereit" | "arbeitet" | "erinnert" | "fertig" | "schlaeft";

/** So lange vor einer Uhrzeit geht sie Aufgaben ohne Uhrzeit vor. */
const LEAD_MINUTES = 15;

export function isLate(item: PlanItem, now: Now): boolean {
  if (!item.day) return false;
  if (item.day !== now.day) return item.day < now.day;
  return item.time !== null && item.time < now.time;
}

/** Liegengebliebenes zuerst, dann nach Uhrzeit, ohne Uhrzeit am Ende. */
export function sortPlan(items: readonly PlanItem[], today: string): PlanItem[] {
  const rank = (item: PlanItem) =>
    `${item.day && item.day < today ? "0" : "1"}${item.day ?? ""}${item.time ?? "99:99"}`;
  return [...items].sort((a, b) => rank(a).localeCompare(rank(b)) || a.title.localeCompare(b.title));
}

/**
 * Die eine Aufgabe, die jetzt dran ist.
 *
 * Reihenfolge: was seine Uhrzeit heute erreicht hat (oder gleich erreicht), dann
 * was von früher liegt, dann was heute irgendwann passt. Erst wenn davon nichts
 * da ist, kommt die nächste Uhrzeit – mit `waiting`, damit niemand glaubt, er
 * müsse um neun schon den Termin von achtzehn Uhr erledigen.
 */
export function pickNext(
  items: readonly PlanItem[],
  now: Now
): { item: PlanItem; waiting: boolean } | null {
  const sorted = sortPlan(items, now.day);
  const today = sorted.filter((item) => item.day === now.day);
  const reached = today.find(
    (item) => item.time && toMinutes(item.time) - LEAD_MINUTES <= toMinutes(now.time)
  );
  const next =
    reached ??
    sorted.find((item) => item.day !== null && item.day < now.day) ??
    today.find((item) => !item.time);
  if (next) return { item: next, waiting: false };

  const later = today.find((item) => item.time);
  return later ? { item: later, waiting: true } : null;
}

/** Was Damon gerade für ein Gesicht macht. */
export function moodFor(input: {
  open: readonly PlanItem[];
  doneCount: number;
  closed: boolean;
  now: Now;
}): Mood {
  if (input.closed) return "schlaeft";
  if (input.open.length === 0) return input.doneCount > 0 ? "fertig" : "bereit";
  return input.open.some((item) => isLate(item, input.now)) ? "erinnert" : "bereit";
}

/** Der Satz unter dem Datum. */
export function dayLine(open: readonly PlanItem[], doneCount: number, now: Now): string {
  const late = open.filter((item) => item.day !== null && item.day < now.day).length;
  if (open.length === 0) {
    return doneCount > 0 ? "Alles geschafft. Der Rest des Tages gehört dir." : "Heute steht nichts an.";
  }
  const count = open.length === 1 ? "Eine Sache steht" : `${open.length} Dinge stehen`;
  if (late === 0) return `${count} noch an.`;
  return `${count} noch an, ${late === 1 ? "eine davon" : `${late} davon`} von früher.`;
}
