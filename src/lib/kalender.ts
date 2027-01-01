import { addDays, weekday } from "@/lib/zeit";

/**
 * Was der Kalender über einen Tag weiss: Feiertage in Nordrhein-Westfalen,
 * Karneval, ob die Läden aufhaben und wann die Uhr umgestellt wird. Alles
 * gerechnet, nichts davon muss jemand pflegen.
 */

/** Ostersonntag nach Meeus. Daran hängen die beweglichen Tage. */
export function easterOf(year: number): string {
  const a = year % 19;
  const [b, c] = [Math.floor(year / 100), year % 100];
  const [d, e] = [Math.floor(b / 4), b % 4];
  const g = Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const l = (32 + 2 * e + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const sum = h + l - 7 * m + 114;
  return `${year}-${String(Math.floor(sum / 31)).padStart(2, "0")}-${String((sum % 31) + 1).padStart(2, "0")}`;
}

const FIXED: Record<string, string> = {
  "01-01": "Neujahr",
  "05-01": "Tag der Arbeit",
  "10-03": "Tag der Deutschen Einheit",
  "11-01": "Allerheiligen",
  "12-25": "Weihnachten",
  "12-26": "Weihnachten",
};
/** Tage nach Ostersonntag. */
const MOVING: [number, string][] = [
  [-2, "Karfreitag"],
  [1, "Ostermontag"],
  [39, "Christi Himmelfahrt"],
  [50, "Pfingstmontag"],
  [60, "Fronleichnam"],
];
const CARNIVAL: [number, string][] = [
  [-52, "Weiberfastnacht"],
  [-48, "Rosenmontag"],
];

const fromEaster = (day: string, table: [number, string][]) => {
  const easter = easterOf(Number(day.slice(0, 4)));
  return table.find(([offset]) => addDays(easter, offset) === day)?.[1] ?? null;
};

/** Der gesetzliche Feiertag, falls einer ist. Sonntage zählen hier nicht. */
export const holiday = (day: string): string | null => FIXED[day.slice(5)] ?? fromEaster(day, MOVING);

/** Die beiden Tage, an denen in Köln vieles zu hat, obwohl kein Feiertag ist. */
export const carnival = (day: string): string | null => fromEaster(day, CARNIVAL);

/** Haben die Läden an diesem Tag auf? */
export const shopsOpen = (day: string): boolean => weekday(day) !== 7 && holiday(day) === null;

/** Der nächste Tag nach `day`, an dem sie wieder aufhaben. */
export function nextShopDay(day: string): string {
  let next = addDays(day, 1);
  while (!shopsOpen(next)) next = addDays(next, 1);
  return next;
}

/** Was an Sonn- und Feiertagen nicht geht, weil zu ist, oder nicht soll, weil es Lärm macht. */
const WORKDAYS_ONLY = /altglas|wertstoff|rasen|laub\b|bohren|einkauf|kaufen|besorgen|baumarkt|\bpost\b|apotheke|reinigung|werkstatt|arzt|\bbank\b|amt\b/i;

/** Passt das, was in `title` steht, zu diesem Tag? */
export const fitsDay = (title: string, day: string): boolean => shopsOpen(day) || !WORKDAYS_ONLY.test(title);

/** Ein Tag, an dem man ausschlafen darf. */
export const isDayOff = (day: string): boolean => weekday(day) > 5 || holiday(day) !== null;

/** Wird die Uhr in der Nacht nach `day` umgestellt? Das ist am letzten Sonntag im März und im Oktober. */
export function clockChange(day: string): "vor" | "zurück" | null {
  const sunday = addDays(day, 1);
  const month = sunday.slice(5, 7);
  if (weekday(sunday) !== 7 || addDays(sunday, 7).slice(5, 7) === month) return null;
  return month === "03" ? "vor" : month === "10" ? "zurück" : null;
}
