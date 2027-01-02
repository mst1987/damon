import type { PlanItem } from "@/lib/plan";
import { enumerateShort, toMinutes, type Now } from "@/lib/zeit";

/**
 * Wann Damon sich meldet – reine Regeln, der Versand steht in `wecker.ts`.
 *
 * Zwei Hinweise je Aufgabe, dann ist Ruhe: zur Uhrzeit und eine halbe Stunde
 * später. Was dann noch offen ist, kommt im Tagesabschluss zur Sprache. Ein
 * Agent, der dauernd klingelt, wird stummgeschaltet.
 */

export const FOLLOW_UP_MINUTES = 30;
/** Älter als das wird nicht nachgeholt, etwa nach einem Neustart des Servers. */
export const MAX_AGE_MINUTES = 120;
export const MORNING_TIME = "07:30";
export const EVENING_TIME = "20:30";

export type ReminderTask = {
  id: string;
  source: PlanItem["source"];
  title: string;
  day: string | null;
  time: string | null;
  /** Was der Nutzer dazu gesagt hat (`bereich.ts`). */
  area?: PlanItem["area"];
  /** Wie viele Hinweise schon raus sind. */
  reminded: number;
};

export type DueReminder = { task: ReminderTask; stage: 1 | 2; send: boolean };

export function dueReminders(tasks: readonly ReminderTask[], now: Now): DueReminder[] {
  return tasks.flatMap((task): DueReminder[] => {
    if (task.day !== now.day || !task.time || task.reminded >= 2) return [];
    const age = toMinutes(now.time) - toMinutes(task.time);
    if (age < 0) return [];
    // Verpasst: nur vermerken, sonst käme nach einem Ausfall alles auf einmal.
    if (age > MAX_AGE_MINUTES) return [{ task, stage: 2, send: false }];
    if (task.reminded === 0) return [{ task, stage: 1, send: true }];
    return age >= FOLLOW_UP_MINUTES ? [{ task, stage: 2, send: true }] : [];
  });
}

export function reminderText({ task, stage }: DueReminder): { title: string; text: string } {
  return stage === 1
    ? { title: task.title, text: `Jetzt dran, ${task.time} Uhr.` }
    : { title: `Noch offen: ${task.title}`, text: "Erledigt, oder lieber verschieben?" };
}

/** Ist eine Tagesmeldung fällig? Höchstens zwei Stunden nach ihrer Zeit. */
export function dailyDue(time: string, now: Now, alreadySent: boolean): boolean {
  const age = toMinutes(now.time) - toMinutes(time);
  return !alreadySent && age >= 0 && age <= MAX_AGE_MINUTES;
}

/** Was ansteht und dazu der Tipp für den Tag. Ohne Aufgaben bleibt es still. */
export function morningText(titles: readonly string[], tip?: string): { title: string; text: string } | null {
  if (titles.length === 0) return null;
  return {
    title: titles.length === 1 ? "Heute steht eine Sache an" : `Heute stehen ${titles.length} Dinge an`,
    text: `${enumerateShort(titles)}.${tip ? ` ${tip}` : ""}`,
  };
}

export function eveningText(openCount: number): { title: string; text: string } | null {
  if (openCount === 0) return null;
  return {
    title: "Feierabend?",
    text: `${openCount === 1 ? "Eine Sache ist" : `${openCount} Dinge sind`} offen. Kurz entscheiden, dann ist der Kopf frei.`,
  };
}
