"use client";

import { useState } from "react";

import { across, Sentence } from "@/components/zettel/bausteine";
import { Entry } from "@/components/zettel/eintrag";
import { Rim } from "@/components/zettel/papier";
import { classes, type Look } from "@/components/zettel/pult";
import { weekOf, type WeekDay } from "@/lib/zettel";

const CARD = "#f7f2e4", TODAY = "#ffcf4d", LEFT = "#ffe3a1", QUIET = "#dfe9d8", ROW = 44, /** Was die Reiter brauchen, und was Reiter und Holz. */ TABS = 46, HEAD = 67;
const colorOf = ({ today, past, open }: WeekDay, front: boolean) => (today ? TODAY : past && open > 0 ? LEFT : front ? CARD : QUIET);

/** So viele Buchstaben passen neben das Bild, wenn eine Spalte so breit ist. */
const lettersIn = (column: number) => Math.floor((column - 62) / 7.9);
function Card({ day: { slips, past }, wide, columns, letters, most }: { day: WeekDay; wide: boolean; columns: number; letters: number; /** So hoch darf die Liste werden. */ most?: number }) {
  return (
    <div className="zt-karte zt-blatt">
      <Rim seed={31 + slips.length} color={CARD} />
      {slips.length > 0 ? <div className={classes("zt-lauf", columns > 1 && "zt-zwei")} style={{ maxHeight: most, ...(columns > 2 && { gridTemplateColumns: `repeat(${columns}, 1fr)` }) }}>{slips.map((slip) => <Entry key={slip.id} slip={slip} size={wide ? 34 : 30} className="zt-karteizeile"><Sentence slip={slip} dated letters={letters} /></Entry>)}</div> : <p className="zt-nichts">{past ? "Nichts übrig." : "Noch frei."}</p>}
    </div>
  );
}

/** Schmaler passen keine sieben Tage nebeneinander, ohne dass man die Namen kürzt. */
const ALL_DAYS = 1500, COLUMN = 280;

/** Arbeit: ein Kasten mit sieben Reitern, Montag bis Sonntag. Auf dem grossen Schirm stehen alle nebeneinander, sonst ein Tag vorn. */
export function CardBox({ state, kept, wide, width, high, find }: Look) {
  const week = weekOf(state, kept), [front, setFront] = useState(() => week.findIndex(({ today }) => today)), [seen, setSeen] = useState(0);
  if (find && find.n !== seen) { setSeen(find.n); const n = week.findIndex(({ slips }) => slips.some(({ id }) => id === find.id)); if (n >= 0) setFront(n); }
  const columns = wide ? Math.max(2, Math.min(4, Math.floor(width / COLUMN))) : 2;
  if (width < ALL_DAYS) return (
    <>
      <div className="zt-reiter" role="group" aria-label="Tage dieser Woche">
        {week.map((day, n) => (
          <button key={day.day} type="button" className={classes("zt-tab zt-blatt", n === front && "zt-an")} style={{ "--reiter": colorOf(day, n === front) } as React.CSSProperties} aria-pressed={n === front} aria-label={`${day.long}, ${day.open} offen`} onClick={() => setFront(n)}>
            <Rim seed={n * 7 + 2} edge={3.4} color={colorOf(day, n === front)} /><b>{day.name}</b>{day.open > 0 && <small>{day.open}</small>}
          </button>
        ))}
      </div>
      <Card key={front} day={week[front]} wide={wide} columns={columns} letters={lettersIn(Math.min(1180, width) / columns)} most={Math.max(1, Math.floor((high - TABS) / ROW)) * ROW} />
    </>
  );
  // Heute bekommt doppelt so viel Platz, ein leerer Tag gut die Hälfte (`zettel.css`).
  const sizes = week.map(({ today, slips }) => (today ? 2.05 : slips.length > 0 ? 1 : 0.56)), unit = (across(width) - 36) / sizes.reduce((sum, one) => sum + one, 0);
  // Angeschnittene Zeilen gibt es nicht: Es passen immer ganze hinein.
  const rows = Math.max(2, Math.min(Math.floor((high - HEAD) / ROW), Math.max(...week.map(({ today, slips }) => Math.ceil(slips.length / (today ? 2 : 1))))));
  return (
    <div className="zt-kasten-breit" style={{ width: across(width), height: rows * ROW + HEAD }}>
      {week.map((day, n) => (
        <section key={day.day} className={classes("zt-fach", day.today && "zt-vorn", day.slips.length === 0 && "zt-leer")} aria-label={day.long}>
          <h4 className="zt-blatt"><Rim seed={n * 7 + 2} color={colorOf(day, true)} /><span><b>{day.name}</b> {day.date}</span>{day.open > 0 && <small>{day.open} offen</small>}</h4>
          <Card day={day} wide columns={day.today ? 2 : 1} letters={lettersIn((unit * sizes[n] - 10) / (day.today ? 2 : 1))} most={rows * ROW} />
        </section>
      ))}
      <div className="zt-leiste zt-blatt"><Rim seed={17} edge={5} color="#a87443" /></div>
    </div>
  );
}
