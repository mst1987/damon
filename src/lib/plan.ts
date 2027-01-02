import type { Area } from "@/lib/bereich";
import { toMinutes, type Now } from "@/lib/zeit";

/** Ein Eintrag im Tagesplan, egal woher er kommt. */
export type PlanItem = {
  id: string;
  source: "damon" | "haushalt";
  title: string;
  day: string | null;
  time: string | null;
  routine: boolean;
  /** Wozu es gehört, wenn der Nutzer das gesagt hat. Sonst vermutet es `areaOf`. */
  area?: Area;
  /** Der Haushaltshilfer klingelt zur Uhrzeit schon selbst. */
  notified?: boolean;
};

export type Mood = "bereit" | "arbeitet" | "erinnert" | "fertig" | "schlaeft";

/** So lange vor seiner Uhrzeit rückt etwas nach oben, und so lange danach bleibt es dort. */
const BEFORE = 15;
const AFTER = 120;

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

/** Nach Tagen, der früheste zuerst, ohne Tag am Ende. In sich bleibt die Reihenfolge, wie sie kam. */
export function byDay(items: readonly PlanItem[]): [string | null, PlanItem[]][] {
  const days = [...new Set(items.map(({ day }) => day))].sort((a, b) => (a ?? "9").localeCompare(b ?? "9"));
  return days.map((day) => [day, items.filter((item) => item.day === day)]);
}

/** Wie viele Minuten die Uhrzeit her ist; was noch kommt, zählt negativ. */
const minutesSince = (item: PlanItem, now: Now) => toMinutes(now.time) - toMinutes(item.time!);
const fixedOn = (items: readonly PlanItem[], day: string) => items.filter((item) => item.day === day && item.time !== null);

/**
 * Was gerade ansteht – und sonst nichts: etwas mit Uhrzeit für heute, kurz davor
 * bis zwei Stunden danach. Stehen mehrere an, das, was „jetzt“ am nächsten liegt.
 * Ohne Uhrzeit und Liegengebliebenes drängen sich nicht vor; danach fragt Damon
 * in seinen Tipps (`tipps.ts`).
 */
export function dueNow(items: readonly PlanItem[], now: Now): PlanItem | null {
  const away = (item: PlanItem) => Math.abs(minutesSince(item, now));
  return (
    fixedOn(items, now.day)
      .filter((item) => minutesSince(item, now) >= -BEFORE && minutesSince(item, now) <= AFTER)
      .sort((a, b) => away(a) - away(b) || a.time!.localeCompare(b.time!) || a.title.localeCompare(b.title))[0] ?? null
  );
}

/** Was heute seine Uhrzeit längst hinter sich hat. */
export const missedToday = (items: readonly PlanItem[], now: Now): PlanItem[] =>
  fixedOn(items, now.day).filter((item) => minutesSince(item, now) > AFTER);

/** Das Erste mit fester Uhrzeit, heute ab `now` oder an einem anderen Tag. */
export function firstFixed(items: readonly PlanItem[], { day, time }: Now): PlanItem | null {
  return fixedOn(items, day).filter((item) => item.time! > time).sort((a, b) => a.time!.localeCompare(b.time!))[0] ?? null;
}

/** Was Damon gerade für ein Gesicht macht. Gerufen wird nur, wenn wirklich etwas ansteht. */
export function moodFor(input: { due: boolean; openCount: number; doneCount: number; closed: boolean }): Mood {
  if (input.closed) return "schlaeft";
  if (input.due) return "erinnert";
  return input.openCount === 0 && input.doneCount > 0 ? "fertig" : "bereit";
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
