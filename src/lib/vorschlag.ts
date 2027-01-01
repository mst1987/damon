import type { HouseholdMark } from "@/lib/aufgaben";
import type { ReminderTask } from "@/lib/erinnerung";
import { isDue, type Habit } from "@/lib/gewohnheit";
import { fitsDay, isDayOff, shopsOpen } from "@/lib/kalender";
import type { PlanItem } from "@/lib/plan";
import { addDays, enumerate, toMinutes, weekday, type Now, sinceDay } from "@/lib/zeit";

/**
 * Was Damon von sich aus vorschlägt – feste Regeln, kein Sprachmodell. Jeder
 * Vorschlag ist eine Frage mit einem fertigen „Ja“; ausgeführt wird erst danach.
 */

export type Suggestion = {
  key: string;
  text: string;
  accept: string;
  action:
    | { kind: "planen"; source: PlanItem["source"]; id: string; time: string }
    | { kind: "einkaufen"; time: string }
    | { kind: "artikel"; names: string[] }
    | { kind: "routine"; title: string; days: string };
};

export const MAX_SUGGESTIONS = 3;
/** Ab so vielen Artikeln lohnt sich der Weg. */
export const SHOPPING_THRESHOLD = 5;
const FIRST_SLOT = toMinutes("08:00");
/** An freien Tagen fängt niemand um acht an. */
const FIRST_SLOT_OFF = toMinutes("10:00");
const LAST_SLOT = toMinutes("20:00");
const SLOT = 30;

const clock = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

/** Die nächste halbe Stunde, in der noch nichts steht. Nach 20 Uhr ist Schluss. */
export function freeSlot(taken: readonly string[], now: Now, notBefore = 0): string | null {
  const start = Math.max(notBefore, isDayOff(now.day) ? FIRST_SLOT_OFF : FIRST_SLOT, Math.ceil((toMinutes(now.time) + 15) / SLOT) * SLOT);
  for (let slot = start; slot <= LAST_SLOT; slot += SLOT) {
    if (taken.every((time) => Math.abs(toMinutes(time) - slot) >= SLOT)) return clock(slot);
  }
  return null;
}

export function suggest(input: {
  open: readonly PlanItem[];
  someday: readonly PlanItem[];
  shopping: number;
  usual: readonly Habit[];
  repeated: readonly { title: string; days: readonly string[] }[];
  dismissed: ReadonlySet<string>;
  now: Now;
}): Suggestion[] {
  const { open, now } = input;
  const found: Suggestion[] = [];
  const taken = open.flatMap((item) => (item.time && item.day === now.day ? [item.time] : []));

  const add = (key: string, build: (time: string) => Omit<Suggestion, "key">, notBefore?: number) => {
    if (input.dismissed.has(key) || found.length >= MAX_SUGGESTIONS) return;
    const time = freeSlot(taken, now, notBefore);
    if (!time) return;
    found.push({ key, ...build(time) });
    taken.push(time);
  };
  /** Der erste aus der Reihe, zu dem noch nichts gesagt ist. Immer nur einer: Alles auf einmal wäre eine Mahnung. */
  const planFirst = (items: readonly PlanItem[], text: (item: PlanItem, time: string) => string) => {
    const item = items.find(({ source, id, title }) => !input.dismissed.has(`planen:${source}:${id}`) && fitsDay(title, now.day));
    if (!item) return;
    add(`planen:${item.source}:${item.id}`, (time) => ({
      text: text(item, time),
      accept: `Ja, um ${time}`,
      action: { kind: "planen", source: item.source, id: item.id, time },
    }));
  };

  // Das am längsten Liegende. Ist es geplant oder abgelehnt, kommt das nächste dran.
  const late = open.filter((item) => item.day && item.day < now.day).sort((a, b) => a.day!.localeCompare(b.day!));
  planFirst(late, (item, time) => `„${item.title}“ liegt ${sinceDay(item.day!, now.day)}. Heute um ${time}?`);

  if (input.shopping >= SHOPPING_THRESHOLD && shopsOpen(now.day) && !open.some((item) => /einkauf/i.test(item.title))) {
    add(
      "einkaufen",
      (time) => ({
        text: `Auf der Einkaufsliste stehen ${input.shopping} Dinge. Heute um ${time} einkaufen?`,
        accept: `Ja, um ${time}`,
        action: { kind: "einkaufen", time },
      }),
      toMinutes("16:00")
    );
  }

  const missing = input.usual
    .filter((habit) => isDue(habit) && !input.dismissed.has(`artikel:${habit.name.toLowerCase()}`))
    .slice(0, 3)
    .map(({ name }) => name);
  if (missing.length > 0 && found.length < MAX_SUGGESTIONS) {
    found.push({
      key: `artikel:${missing.join("+").toLowerCase()}`,
      text: `${enumerate(missing)} ${missing.length === 1 ? "wird" : "werden"} sonst um diese Zeit knapp. Auf die Liste?`,
      accept: "Ja, drauf",
      action: { kind: "artikel", names: missing },
    });
  }

  planFirst(open.filter(({ day, time }) => day === now.day && !time), (item, time) => `„${item.title}“ hat noch keine Zeit. Um ${time}?`);

  if (open.length <= 1) {
    planFirst(input.someday.filter(({ day }) => day === null), (item, time) => `Heute ist Luft. Wie wäre es um ${time} mit „${item.title}“?`);
  }

  for (const { title, days } of input.repeated) {
    const key = `routine:${title.toLowerCase()}`;
    if (input.dismissed.has(key) || found.length >= MAX_SUGGESTIONS) continue;
    found.push({
      key,
      text: `„${title}“ machst du immer wieder. Soll eine Routine daraus werden?`,
      accept: "Ja, als Routine",
      action: {
        kind: "routine",
        title,
        days: [...new Set(days.map((day) => String(weekday(day))))].sort().join(""),
      },
    });
  }
  return found;
}

/** Was ein „Nein“ merkt und bis wann: ein Termin nur für heute, Artikel einzeln für vier Tage. */
export function dismissals(key: string, today: string): { key: string; until: string }[] {
  if (key.startsWith("artikel:")) {
    return key.slice(8).split("+").map((name) => ({ key: `artikel:${name}`, until: addDays(today, 4) }));
  }
  return [{ key, until: key.startsWith("routine:") ? addDays(today, 28) : today }];
}

// --- Haushalt ----------------------------------------------------------------

/** Setzt Damons eigene Uhrzeit ein. Damit gilt auch Liegengebliebenes für heute. */
export function applyMarks(
  items: readonly PlanItem[],
  marks: ReadonlyMap<string, HouseholdMark>,
  today: string
): PlanItem[] {
  return items.map((item) => {
    const time = marks.get(item.id)?.time;
    return time ? { ...item, day: today, time, notified: false } : item;
  });
}

/**
 * Haushaltsaufgaben für die Erinnerung. Klingelt der Haushaltshilfer zur selben
 * Uhrzeit schon selbst, übernimmt Damon nur das Nachhaken eine halbe Stunde später.
 */
export function householdReminders(
  items: readonly PlanItem[],
  marks: ReadonlyMap<string, HouseholdMark>
): ReminderTask[] {
  return items.map(({ id, source, title, day, time, notified }) => ({
    id,
    source,
    title,
    day,
    time,
    reminded: Math.max(marks.get(id)?.reminded ?? 0, notified ? 1 : 0),
  }));
}

// --- Von selbst melden -------------------------------------------------------

export const NUDGE_TIMES = {
  oft: ["10:30", "14:00", "17:30"],
  selten: ["14:00"],
  nie: [],
} as const satisfies Record<string, readonly string[]>;
export type Frequency = keyof typeof NUDGE_TIMES;

export const parseFrequency = (value: unknown): Frequency =>
  typeof value === "string" && Object.hasOwn(NUDGE_TIMES, value) ? (value as Frequency) : "oft";

/** Steht gleich oder gerade etwas mit Uhrzeit an, hält Damon sich zurück. */
export function goodMoment(open: readonly PlanItem[], now: Now): boolean {
  return !open.some(
    (item) =>
      item.day === now.day &&
      item.time !== null &&
      Math.abs(toMinutes(item.time) - toMinutes(now.time)) < 30
  );
}
