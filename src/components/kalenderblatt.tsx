import { daysAgo, formatDay } from "@/lib/zeit";

const part = (day: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("de-DE", { ...options, timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`)).replace(".", "");

/**
 * Das Blatt eines Tages, links neben allem, was an ihm dran ist oder war. Die
 * Farbe seines Kopfs sagt, wie alt es ist (`data-alter` in `seiten.css`). Ist das
 * Letzte von einem vergangenen Tag abgehakt, reisst es ab. Ohne Tag steht ein
 * Fragezeichen darauf.
 */
export function DaySheet({ day, today }: { day: string | null; today: string }) {
  // Ein Wochentag sagt nur innerhalb einer Woche etwas, danach hilft der Monat.
  const head = day && (Math.abs(daysAgo(day, today)) < 7 ? part(day, { weekday: "short" }) : part(day, { month: "short" }));
  return (
    <span className="kalender" role="img" aria-label={day ? formatDay(day) : "Ohne Tag"}>
      <b>{head}</b>{day ? Number(day.slice(8)) : "?"}
    </span>
  );
}
