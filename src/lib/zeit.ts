/**
 * Tage und Uhrzeiten als Text: "2027-01-07" und "14:30", immer Ortszeit.
 *
 * Ein Tagesplan kennt keine Zeitpunkte, sondern Tage und Uhrzeiten. Als Text
 * verschiebt sie keine Zeitzone, und sortieren lassen sie sich trotzdem. Welche
 * Ortszeit gilt, bestimmt `TZ` in der `.env`.
 */

const two = (value: number) => String(value).padStart(2, "0");

export type Now = { day: string; time: string };

export function nowLocal(date: Date = new Date()): Now {
  return {
    day: `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`,
    time: `${two(date.getHours())}:${two(date.getMinutes())}`,
  };
}

/** Rechnet in UTC, damit die Zeitumstellung keinen Tag verschluckt. */
export function addDays(day: string, count: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
}

/** 1 = Montag bis 7 = Sonntag. */
export function weekday(day: string): number {
  return new Date(`${day}T00:00:00Z`).getUTCDay() || 7;
}

export function mondayOf(day: string): string {
  return addDays(day, 1 - weekday(day));
}

export function nextMonday(day: string): string {
  return addDays(mondayOf(day), 7);
}

export function toMinutes(time: string): number {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

/** Auf fünf Minuten gerundet, höchstens 23:55 – ein Aufschub bleibt am selben Tag. */
export function postponeTime(time: string | null, now: string, minutes: number): string {
  const from = Math.max(time ? toMinutes(time) : 0, toMinutes(now));
  const target = Math.min(Math.ceil((from + minutes) / 5) * 5, 23 * 60 + 55);
  return `${two(Math.floor(target / 60))}:${two(target % 60)}`;
}

export function isDay(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function isTime(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

export function formatDay(day: string): string {
  return new Intl.DateTimeFormat("de-DE", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(new Date(`${day}T00:00:00Z`));
}

/** "Heute", "Morgen", "Gestern", sonst Wochentag und Datum. */
export function relativeDay(day: string, today: string): string {
  if (day === today) return "Heute";
  if (day === addDays(today, 1)) return "Morgen";
  if (day === addDays(today, -1)) return "Gestern";
  return formatDay(day);
}
