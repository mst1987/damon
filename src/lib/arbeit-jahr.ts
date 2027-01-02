import { isWorkday, leaveOn, type Leave, type WorkTimes } from "@/lib/arbeitstag";
import { holiday } from "@/lib/kalender";
import { addDays, daysAgo, formatDay, weekday } from "@/lib/zeit";

/**
 * Das Urlaubsjahr: eintragen, zählen, was übrig ist, und wo sich ein Brückentag
 * lohnt. Gezählt werden nur Arbeitstage; Feiertage und Wochenenden kosten
 * nichts. Alles rein.
 */
type Days = Pick<WorkTimes, "days">;
const MONTHS = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
export const monthName = (month: number): string => MONTHS[month - 1];
/** „7. Mai“ */
export const shortDate = (day: string): string => `${Number(day.slice(8))}. ${monthName(Number(day.slice(5, 7)))}`;
/** „7. Mai“ oder „3. bis 7. Mai“ */
export const span = (from: string, to: string): string => (from === to ? shortDate(from) : from.slice(0, 7) === to.slice(0, 7) ? `${Number(from.slice(8))}. bis ${shortDate(to)}` : `${shortDate(from)} bis ${shortDate(to)}`);
/** „1 Tag“, „2,5 Tage“ */
export const dayCount = (count: number): string => `${String(count).replace(".", ",")} ${count === 1 ? "Tag" : "Tage"}`;

export function workdaysIn(from: string, to: string, days: Days): string[] {
  const list: string[] = [];
  for (let day = from; day <= to; day = addDays(day, 1)) if (isWorkday(day, days)) list.push(day);
  return list;
}
/** So viele Urlaubstage kostet dieser Eintrag in diesem Jahr. Krank sein kostet keine. */
export const costOf = ({ from, to, part, kind }: Leave, days: Days, year?: string): number =>
  kind === "krank" ? 0 : workdaysIn(from, to, days).filter((day) => !year || day.startsWith(year)).length * (part === "ganz" ? 1 : 0.5);
export const takenIn = (year: string, leave: readonly Leave[], days: Days): number => leave.reduce((sum, one) => sum + costOf(one, days, year), 0);
/** Was noch übrig ist. `null`, solange niemand gesagt hat, wie viele es im Jahr sind. */
export const leftIn = (year: string, leave: readonly Leave[], times: WorkTimes): number | null => (times.leave === null ? null : times.leave - takenIn(year, leave, times));

/** Was ein Tag im Kalender ist. Ein Eintrag an einem freien Tag zählt nicht, dann ist er einfach frei. */
export type DayCell = { day: string; kind: "urlaub" | "vormittag" | "nachmittag" | "krank" | "feiertag" | "frei" | "arbeit"; /** Der Name des Feiertags. */ feast: string | null; /** Zum Vorlesen: „Freitag, 7. Mai, Urlaub“ */ label: string };
export function monthOf(year: string, month: number, leave: readonly Leave[], days: Days): DayCell[] {
  const list: DayCell[] = [], start = `${year}-${String(month).padStart(2, "0")}`;
  for (let day = `${start}-01`; day.startsWith(start); day = addDays(day, 1)) {
    const mine = leaveOn(day, leave), feast = holiday(day), works = isWorkday(day, days);
    const kind = mine && works ? (mine.kind === "krank" ? "krank" : mine.part === "ganz" ? "urlaub" : mine.part) : feast ? "feiertag" : works ? "arbeit" : "frei";
    const said = { urlaub: "Urlaub", vormittag: "Vormittag frei", nachmittag: "Nachmittag frei", krank: "krank", feiertag: feast, frei: null, arbeit: null }[kind];
    list.push({ day, kind, feast, label: [formatDay(day), said].filter(Boolean).join(", ") });
  }
  return list;
}

/** Nimmt diese Tage aus dem Kalender. Ein längerer Urlaub wird dabei geteilt. */
export function withoutDays(leave: readonly Leave[], from: string, to: string): Leave[] {
  return leave.flatMap((one) => (one.to < from || one.from > to ? [one] : [...(one.from < from ? [{ ...one, to: addDays(from, -1) }] : []), ...(one.to > to ? [{ ...one, from: addDays(to, 1) }] : [])]));
}
/** Trägt ein. Was an diesen Tagen schon stand, gilt nicht mehr. */
export const withLeave = (leave: readonly Leave[], one: Leave): Leave[] => [...withoutDays(leave, one.from, one.to), one].sort((a, b) => a.from.localeCompare(b.from));

const off = (day: string, leave: readonly Leave[], days: Days) => !isWorkday(day, days) || leaveOn(day, leave)?.part === "ganz";
/** So lange wäre man am Stück frei, wenn man `from` bis `to` frei hätte. */
export function stretchOf(from: string, to: string, leave: readonly Leave[], days: Days): { from: string; to: string; days: number } {
  let a = from, b = to;
  for (let n = 0; n < 60 && off(addDays(a, -1), leave, days); n += 1) a = addDays(a, -1);
  for (let n = 0; n < 60 && off(addDays(b, 1), leave, days); n += 1) b = addDays(b, 1);
  return { from: a, to: b, days: daysAgo(a, b) + 1 };
}

export type Bridge = { from: string; to: string; /** Urlaubstage, die er kostet. */ cost: number; /** Tage frei am Stück. */ free: number };
const LONGEST_BRIDGE = 4;
/** Wo sich wenig Urlaub lohnt: höchstens vier Arbeitstage zwischen freien Tagen, und ein Feiertag hängt daran. Die besten zuerst. */
export function bridgesIn(year: string, today: string, leave: readonly Leave[], days: Days): Bridge[] {
  const found: Bridge[] = [], first = `${year}-01-01` > today ? `${year}-01-01` : addDays(today, 1), last = `${year}-12-31`;
  for (let day = first; day <= last; day = addDays(day, 1)) {
    if (off(day, leave, days) || !off(addDays(day, -1), leave, days)) continue;
    let end = day;
    for (let n = 0; n < 30 && !off(addDays(end, 1), leave, days); n += 1) end = addDays(end, 1);
    const cost = workdaysIn(day, end, days).length, { from, to, days: free } = stretchOf(day, end, leave, days);
    const feast = Array.from({ length: free }, (_, n) => addDays(from, n)).some((one) => holiday(one) !== null && weekday(one) < 6);
    if (cost <= LONGEST_BRIDGE && end <= last && to >= end && feast && !leave.some((one) => one.from <= end && one.to >= day)) found.push({ from: day, to: end, cost, free });
    day = end;
  }
  return found.sort((a, b) => b.free / b.cost - a.free / a.cost || a.from.localeCompare(b.from));
}
