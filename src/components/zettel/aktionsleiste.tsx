"use client";

import { useEffect } from "react";

import { Entry } from "@/components/zettel/eintrag";
import { INK, Rim } from "@/components/zettel/papier";
import { classes, tickable, useDesk, type Look } from "@/components/zettel/pult";
import { TABS, Tabs, useLeaf } from "@/components/zettel/reiter";
import { weekday } from "@/lib/zeit";
import { inWeeks } from "@/lib/hobby-regeln";
import { fits, hobbiesOf, leavesOf, mostRows, placePiles, placesOf, progressOf, softly, weekText, type Place } from "@/lib/zettel";

const LETTERS = ["M", "D", "M", "D", "F", "S", "S"], DECK = "#221a55", KEYS = 9, /** So viele Felder hat der Balken höchstens. */ STEPS = 20;
/** Ein Platz: so breit am liebsten, und so schmal darf er werden. */
const WIDE = 136, NARROW = 118, LEAST = 100;
/** So hoch ist ein Platz samt Abstand, und so viel braucht alles darum herum. */
const HIGH = { hoch: [96, 35], gross: [174, 58], eng: [99, 45] } as const, /** So breit ist ein Buchstabe etwa, und so hoch die Zeile mit der Serie. */ LETTER = { hoch: 7.3, gross: 8.2, eng: 7.8 } as const, STREAK = 24;

/** Die Woche einer Routine, ein Feld je Tag. */
export function Week({ dots = [], today, letters }: { dots?: Place["slip"]["dots"]; today: string; letters: boolean }) {
  const here = weekday(today) - 1, count = (name: string) => dots.filter((dot) => dot === name).length;
  return <span className={classes("zt-punkte", letters && "zt-mit-tag")} role="img" aria-label={`Diese Woche ${count("geschafft")} von ${count("geschafft") + count("offen")} geschafft`}>{dots.map((dot, n) => <i key={n} className={classes(`zt-p-${dot === "offen" && n < here ? "verpasst" : dot}`, n === here && "zt-p-jetzt")}>{letters && LETTERS[n]}</i>)}</span>;
}

/** Mit den Ziffern hakt man am PC ab, solange nirgends geschrieben wird. */
function useKeys(places: readonly Place[], on: boolean) {
  const { tray, tick } = useDesk();
  useEffect(() => {
    if (!on) return;
    const press = (event: KeyboardEvent) => {
      const n = "123456789".indexOf(event.key), { activeElement: here } = document;
      if (n < 0 || event.key.length !== 1 || event.repeat || event.ctrlKey || event.metaKey || event.altKey || tray.host.closest("[inert]")) return;
      if (here instanceof HTMLElement && (here.matches("input, textarea, select") || here.isContentEditable)) return;
      const place = places[n]; if (!place || !tickable(place.slip)) return;
      const tile = tray.host.querySelector<HTMLElement>(`[data-zettel="${CSS.escape(place.slip.id)}"] .zt-haken`); if (tile?.offsetParent) tick(place.slip, tile);
    };
    addEventListener("keydown", press);
    return () => removeEventListener("keydown", press);
  }, [places, on, tray, tick]);
}

/** Gaming: die Leiste aus einem Rollenspiel, ein Platz je Hobby, darüber die Serie. */
export function ActionBar({ state, kept, wide, width, high, find }: Look) {
  const { now, streak } = state, places = placesOf(hobbiesOf(state), now, kept), { done, due } = progressOf(places), steps = Math.min(due, STEPS), filled = due ? Math.round((done / due) * steps) : 0, room = width - 60;
  // Passt es gross in eine Reihe, gut; sonst kleiner und in mehreren.
  const big = wide && high >= 232 && places.length * NARROW <= room, columns = !wide ? 4 : big ? places.length : Math.min(Math.max(1, Math.floor(room / LEAST)), places.length * LEAST <= room ? places.length : Math.ceil(places.length / 2)), each = Math.min(big ? WIDE : NARROW, room / columns), tile = !wide ? 38 : big ? 72 : 40, form = !wide ? "hoch" : big ? "gross" : "eng", [row, around] = HIGH[form], rowsIn = (space: number) => Math.max(1, Math.floor((space - around + 5) / row)), all = rowsIn(high) * columns >= places.length;
  // Zu viele auf einmal: Dann liegt ein Teil vorn. Die Serie macht den Reitern Platz, sie steht ohnehin oben im Zimmer.
  const rows = rowsIn(all ? high : high - TABS + STREAK), leaves = leavesOf(all ? [{ name: "Heute", slips: places.map(({ slip }) => slip) }] : placePiles(places), rows * columns), { at, pick } = useLeaf(leaves, find), here = new Set(leaves[at]?.slips.map(({ id }) => id)), shown = places.filter(({ slip }) => here.has(slip.id)), letters = Math.floor((each - 6) / LETTER[form]);
  useKeys(shown, wide);
  return (<>
    {!all && <Tabs leaves={leaves} at={at} width={width} colorOf={(_, on) => (on ? DECK : "#54479b")} label="Hobbys" onPick={pick} />}
    <div className={classes("zt-pult zt-blatt", wide && !big && "zt-eng")} style={wide ? { width: Math.max(560, Math.min(width, columns * each + 34)) } : undefined}>
      <Rim seed={41} edge={5} color={DECK} />
      {all && <div className="zt-serie">
        <svg className="zt-zeichen" viewBox="0 0 24 24" aria-hidden="true"><path d="M12.6 1.6C13.4 6 19 8.4 19 14.6A7 7 0 0 1 5 14.8C5 11.6 6.8 10 7.8 7.6C9 8.6 9.6 9.6 9.8 10.8C11.6 8.6 12.6 5.4 12.6 1.6Z" fill="#ff7ad0" stroke={INK} strokeWidth="2.2" strokeLinejoin="round" /></svg>
        <b>{streak.weeks > 0 ? `${inWeeks(streak.weeks)} in Folge` : "Neue Serie"}</b>
        <span className="zt-balken" aria-hidden="true">{Array.from({ length: steps }, (_, n) => <i key={n} className={n < filled ? "zt-voll" : undefined} />)}</span>
        <span>{due > 0 ? `heute ${done} von ${due}` : "heute frei"}</span>
      </div>}
      <div key={leaves[at]?.key} className="zt-plaetze zt-lauf" style={{ maxHeight: rows * row, ...(!all && { gridTemplateRows: `repeat(${mostRows(leaves, columns)}, ${row - (wide ? 2 : 4)}px)` }), ...(wide && { gridTemplateColumns: `repeat(${columns}, ${Math.floor(each)}px)` }) }}>
        {shown.map(({ slip, due, when }, n) => { const on = due || !slip.routine; return (
          <Entry key={slip.id} slip={slip} size={tile} className={classes("zt-platz", !on && "zt-pause")} extra={<>{when && !slip.done && <small className={classes("zt-uhr", !on && "zt-frei")}>{when}</small>}{wide && tickable(slip) && n < KEYS && <kbd aria-hidden="true">{n + 1}</kbd>}</>}>
            {slip.dots && <Week dots={slip.dots} today={now.day} letters={big} />}
            <span className={classes("zt-name", (!fits(slip.title, letters, 2) || slip.title.split(" ").some(({ length }) => length >= letters)) && "zt-lang")}>{softly(slip.title, letters - 1)}</span>
            {slip.week && <span className="zt-zusatz">{weekText(slip.week)}</span>}
            {big && slip.rate && <span className="zt-zusatz">{slip.rate.done} von {slip.rate.due}</span>}
          </Entry>
        ); })}
      </div>
    </div>
  </>);
}
