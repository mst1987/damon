"use client";

import { across, Sentence } from "@/components/zettel/bausteine";
import { Entry } from "@/components/zettel/eintrag";
import { Rim } from "@/components/zettel/papier";
import { classes, type Look } from "@/components/zettel/pult";
import { TABS, Tabs, useLeaf } from "@/components/zettel/reiter";
import { leavesOf, mostRows, weekOf, type Leaf, type WeekDay } from "@/lib/zettel";

const CARD = "#f7f2e4", TODAY = "#ffcf4d", LEFT = "#ffe3a1", QUIET = "#dfe9d8", /** Eine Zeile, und wie eng sie wird, wenn viel ansteht. */ ROW = 44, TIGHT_ROW = 37, /** Was der Rand des Blatts braucht, und was Reiter und Holz. */ EDGE = 9, HEAD = 67;
const colorOf = ({ today, past, open }: WeekDay, front: boolean) => (today ? TODAY : past && open > 0 ? LEFT : front ? CARD : QUIET);

/** So viele Buchstaben passen neben das Bild, wenn eine Spalte so breit ist. */
const lettersIn = (column: number) => Math.floor((column - 62) / 7.9);
function Card({ day: { slips, past }, wide, columns, letters, most, rows, tight }: { day: WeekDay; wide: boolean; columns: number; letters: number; /** So hoch darf die Liste werden. */ most?: number; /** So viele Reihen hält sie frei. */ rows?: number; tight?: boolean }) {
  return (
    <div className="zt-karte zt-blatt">
      <Rim seed={31 + slips.length} color={CARD} />
      {slips.length > 0 ? <div className={classes("zt-lauf", columns > 1 && "zt-zwei", tight && "zt-knapp")} style={{ maxHeight: most, ...(rows && { gridTemplateRows: `repeat(${rows}, ${TIGHT_ROW}px)` }), ...(columns > 2 && { gridTemplateColumns: `repeat(${columns}, 1fr)` }) }}>{slips.map((slip) => <Entry key={slip.id} slip={slip} size={(wide ? 34 : 30) - (tight ? 4 : 0)} className="zt-karteizeile"><Sentence slip={slip} dated letters={letters} /></Entry>)}</div> : <p className="zt-nichts">{past ? "Nichts übrig." : "Noch frei."}</p>}
    </div>
  );
}

/** Schmaler passen keine sieben Tage nebeneinander, ohne dass man die Namen kürzt. */
const ALL_DAYS = 1500, COLUMN = 280;

/** Ein Tag vorn, die anderen als Reiter darüber. Hat einer zu viel für ein Blatt, bekommt er zwei. */
function FrontDay({ week, wide, width, high, find }: Look & { week: WeekDay[] }) {
  const columns = wide ? Math.max(2, Math.min(4, Math.floor(width / COLUMN))) : 2, rowsIn = (row: number) => Math.max(1, Math.floor((high - TABS - EDGE) / row)), dayOf = ({ name }: Leaf) => week.find((day) => day.name === name)!;
  const leaves = week.flatMap(({ name, slips }): Leaf[] => (slips.length > 0 ? leavesOf([{ name, slips }], rowsIn(TIGHT_ROW) * columns) : [{ key: `${name} 0`, name, part: 0, slips }]));
  const { at, pick } = useLeaf(leaves, find, `${week.find(({ today }) => today)?.name} 0`), one = leaves[at], parts = leaves.filter(({ name }) => name === one.name), tight = parts.length > 1 || one.slips.length > rowsIn(ROW) * columns, row = tight ? TIGHT_ROW : ROW;
  return (
    <>
      <Tabs leaves={leaves} at={at} width={Math.min(1180, width)} colorOf={(leaf, on) => colorOf(dayOf(leaf), on)} long={(leaf) => dayOf(leaf).long} label="Tage dieser Woche" onPick={pick} />
      <Card key={one.key} day={{ ...dayOf(one), slips: one.slips }} wide={wide} columns={columns} letters={lettersIn(Math.min(1180, width) / columns)} most={rowsIn(row) * row} rows={parts.length > 1 ? mostRows(parts, columns) : undefined} tight={tight} />
    </>
  );
}

/** Arbeit: ein Kasten mit sieben Reitern, Montag bis Sonntag. Auf dem grossen Schirm stehen alle nebeneinander, solange jeder Tag ganz hinpasst, sonst liegt einer vorn. */
export function CardBox(look: Look) {
  const { state, kept, width, high } = look, week = weekOf(state, kept), fit = Math.max(2, Math.floor((high - HEAD) / ROW));
  if (width < ALL_DAYS || week.some(({ today, slips }) => slips.length > fit * (today ? 2 : 1))) return <FrontDay {...look} week={week} />;
  // Heute bekommt doppelt so viel Platz, ein leerer Tag gut die Hälfte (`zettel.css`).
  const sizes = week.map(({ today, slips }) => (today ? 2.05 : slips.length > 0 ? 1 : 0.56)), unit = (across(width) - 36) / sizes.reduce((sum, one) => sum + one, 0);
  // Angeschnittene Zeilen gibt es nicht: Es passen immer ganze hinein.
  const rows = Math.max(2, Math.min(fit, Math.max(...week.map(({ today, slips }) => Math.ceil(slips.length / (today ? 2 : 1))))));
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
