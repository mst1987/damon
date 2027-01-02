"use client";

import { classes, Press, Sheet } from "@/components/arbeit/blatt";
import { useLeaveYear, type Cell, type RunWork, type YearAsk } from "@/components/arbeit/jahr-stand";
import type { WorkBook } from "@/lib/arbeit-daten";
import { monthName } from "@/lib/arbeit-jahr";
import type { WorkTimes } from "@/lib/arbeitstag";
import { weekday } from "@/lib/zeit";

/** Ein Monat als Blatt. Erst antippen ist der Anfang, dann das Ende. */
const Month = ({ month, cells, onPick }: { month: number; cells: readonly Cell[]; onPick: (day: string) => void }) => (
  <section className="az-monat" aria-label={monthName(month)}>
    <h3>{monthName(month)}</h3>
    <div className="az-monat-tage">
      {["M", "D", "M", "D", "F", "S", "S"].map((name, n) => <b key={n} aria-hidden="true">{name}</b>)}
      {cells.map(({ day, kind, feast, label, picked, past, today }, n) => (
        <button key={day} type="button" data-art={picked ? "gewaehlt" : kind} className={classes(past && "az-vergangen", today && "az-jetzt")} style={n === 0 ? { gridColumnStart: weekday(day) } : undefined} aria-pressed={picked} aria-label={label} title={feast ?? undefined} onClick={() => onPick(day)}>{Number(day.slice(8))}</button>
      ))}
    </div>
  </section>
);
const Ask = ({ ask: { title, text, replies } }: { ask: YearAsk }) => (
  <div className="az-frage" role="status">
    <p>{title && <b>{title}</b>} {text}</p>
    {replies.length > 0 && <div className="az-antworten">{replies.map(({ label, note, sign, main, press }, n) => <Press key={label} small main={main} sign={sign} seed={n * 5 + 6} onClick={press}>{label}{note && <small>{note}</small>}</Press>)}</div>}
  </div>
);

/** Das Jahr zum Eintragen: was übrig ist, was schon steht, und wo sich ein Brückentag lohnt. */
export function LeaveYear({ book, times, wide, onRun, onClose }: { book: WorkBook; times: WorkTimes; wide: boolean; onRun: RunWork; onClose: () => void }) {
  const { year, month, cells, pick, turn, left, taken, ask } = useLeaveYear({ book, times, onRun, bridges: wide ? 3 : 2 });
  const rest = <p className="az-uebrig"><b>{String(left ?? taken).replace(".", ",")}</b><span>{left !== null ? `von ${times.leave} Tagen übrig` : `${taken === 1 ? "Tag" : "Tage"} eingetragen`}</span></p>;
  const legend = <ul className="az-legende"><li data-art="urlaub">Urlaub</li><li data-art="feiertag">Feiertag</li><li data-art="krank">Krank</li></ul>;
  const go = (by: number, label: string) => <Press small sign={{ sense: by < 0 ? "back" : "next" }} seed={by < 0 ? 3 : 4} onClick={() => turn(by)}>{label}</Press>;
  return (
    <Sheet title={wide ? `Urlaub ${year}` : "Urlaub"} aside={rest} wide={wide} onClose={onClose}>
      {wide ? <><Ask ask={ask} /><div className="az-jahr">{Array.from({ length: 12 }, (_, n) => <Month key={n} month={n + 1} cells={cells(n + 1)} onPick={pick} />)}</div><footer>{legend}<div className="az-antworten">{go(-12, String(year - 1))}{go(12, String(year + 1))}</div></footer></>
        : <><div className="az-blaettern">{go(-1, monthName(month === 1 ? 12 : month - 1))}<span>{year}</span>{go(1, monthName(month === 12 ? 1 : month + 1))}</div><Month month={month} cells={cells(month)} onPick={pick} />{legend}<Ask ask={ask} /></>}
    </Sheet>
  );
}
