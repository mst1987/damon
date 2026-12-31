import { ageOf, daysAgo, formatDay } from "@/lib/zeit";

const part = (day: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("de-DE", { ...options, timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`)).replace(".", "");

/**
 * Ein Blatt vom Abreisskalender: der Tag, an dem etwas dran ist oder war. Je
 * länger es liegt, desto dicker der Stapel und desto röter der Kopf. Beim
 * Abhaken reisst es ab (`seiten.css`).
 */
export function DaySheet({ day, today, size = "" }: { day: string; today: string; size?: "" | "mini" | "klein" | "gross" }) {
  // Ein Wochentag sagt nur innerhalb einer Woche etwas, danach hilft der Monat.
  const head = Math.abs(daysAgo(day, today)) < 7 ? part(day, { weekday: "short" }) : part(day, { month: "short" });
  return (
    <span className={`kalender ${ageOf(day, today)} ${size}`} role="img" aria-label={formatDay(day)}>
      <span className="vorn"><b>{head}</b>{Number(day.slice(8))}</span>
    </span>
  );
}
