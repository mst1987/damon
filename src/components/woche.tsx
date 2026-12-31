import type { WeekDot } from "@/lib/aufgaben";

const NAMES = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"];

/** Die laufende Woche einer Routine: ein Punkt je Tag, heute mit Ring. */
export function WeekDots({ dots, today }: { dots: WeekDot[]; today?: number }) {
  const done = dots.filter((dot) => dot === "geschafft").length;
  const planned = dots.filter((dot) => dot !== "frei").length;
  return (
    <span className="woche" role="img" aria-label={`${done} von ${planned} Tagen geschafft`}>
      {dots.map((dot, index) => (
        <i key={NAMES[index]} title={NAMES[index]} className={`${dot}${index + 1 === today ? " heute" : ""}`}>{NAMES[index][0]}</i>
      ))}
    </span>
  );
}
