import { isDay, isTime } from "@/lib/zeit";

/** Prüft, was aus Formularen kommt. Fehler sind fertige Sätze für die Oberfläche. */

export type Checked<T> = { ok: true; value: T } | { ok: false; error: string };

const text = (form: FormData, name: string) => String(form.get(name) ?? "").trim();

function checkTitle(form: FormData): Checked<string> {
  const title = text(form, "titel");
  if (!title) return { ok: false, error: "Bitte sag kurz, was zu tun ist." };
  if (title.length > 120) return { ok: false, error: "Das ist zu lang, bitte höchstens 120 Zeichen." };
  return { ok: true, value: title };
}

export type TaskInput = { title: string; day: string | null; time: string | null };

export function parseTask(form: FormData): Checked<TaskInput> {
  const title = checkTitle(form);
  if (!title.ok) return title;

  const day = text(form, "tag") || null;
  const time = text(form, "uhrzeit") || null;
  if (day && !isDay(day)) return { ok: false, error: "Diesen Tag gibt es nicht." };
  if (time && !isTime(time)) return { ok: false, error: "Diese Uhrzeit gibt es nicht." };
  if (time && !day) return { ok: false, error: "Zur Uhrzeit fehlt noch der Tag." };
  return { ok: true, value: { title: title.value, day, time } };
}

/** `days` sind die Wochentage als Ziffern, "12345" heisst Montag bis Freitag. */
export type RoutineInput = { title: string; time: string | null; days: string };

export function parseRoutine(form: FormData): Checked<RoutineInput> {
  const title = checkTitle(form);
  if (!title.ok) return title;

  const time = text(form, "uhrzeit") || null;
  if (time && !isTime(time)) return { ok: false, error: "Diese Uhrzeit gibt es nicht." };

  const chosen = new Set(form.getAll("wochentag").map(String));
  const days = ["1", "2", "3", "4", "5", "6", "7"].filter((day) => chosen.has(day)).join("");
  if (!days) return { ok: false, error: "Bitte mindestens einen Wochentag wählen." };
  return { ok: true, value: { title: title.value, time, days } };
}
