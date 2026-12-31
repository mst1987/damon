import type { WeekDot } from "@/lib/aufgaben";

export function WeekDots({ dots }: { dots: WeekDot[] }) {
  const done = dots.filter((dot) => dot === "geschafft").length;
  const planned = dots.filter((dot) => dot !== "frei").length;
  return (
    <span className="woche" role="img" aria-label={`${done} von ${planned} Tagen geschafft`}>
      {dots.map((dot, index) => (
        <i key={index} className={dot}>{"MDMDFSS"[index]}</i>
      ))}
    </span>
  );
}
