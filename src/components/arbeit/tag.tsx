"use client";

import { classes, PALE, Press, Sheet, Sign, YELLOW } from "@/components/arbeit/blatt";
import { BLOCK_COLORS, isDark } from "@/components/arbeit/streifen";
import type { Page } from "@/components/arbeit/tisch";
import type { useAwake } from "@/components/arbeit/wach";
import { Rim } from "@/components/zettel/papier";
import { rowsOf, type Timed } from "@/lib/arbeit-blick";
import type { WorkBook, WorkCall } from "@/lib/arbeit-daten";
import type { Turn } from "@/lib/arbeit-reden";
import { packing, type Day } from "@/lib/arbeit-schritte";
import { shortDate } from "@/lib/arbeit-jahr";
import { spoken } from "@/lib/arbeitstag";
import { addDays, formatDay, toMinutes } from "@/lib/zeit";

/** Ein Schalter, der sagt, was gilt. */
function Switch({ on, label, note, onPress }: { on: boolean; label: string; note?: string; onPress: () => void }) {
  return <button type="button" className={classes("az-schalter", "az-blatt", on && "az-an")} aria-pressed={on} onClick={onPress}><Rim seed={label.length * 3} edge={3.4} color={on ? YELLOW : undefined} /><i>{on && <Sign meaning={{ sense: "yes" }} size={22} />}</i><span><b>{label}</b>{note && <small>{note}</small>}</span></button>;
}

/** Der ganze Tag zum Lesen, und alles, was man selten braucht. */
export function DaySheet({ book, day, tasks, awake, onRun, onTurn, onPage, onTask, onWeek, onClose }: { book: WorkBook; day: Day; tasks: readonly Timed[]; awake: ReturnType<typeof useAwake>; onRun: (call: WorkCall) => void; onTurn: (turn: Turn) => void; onPage: (page: Page) => void; onTask?: (id: string) => void; onWeek?: () => void; onClose: () => void }) {
  const { now, away } = book, tomorrow = addDays(now.day, 1), out = (day: string) => away.includes(day), pack = packing(book);
  return (
    <Sheet title={formatDay(now.day).split(",")[0]} aside={<span>{shortDate(now.day)}</span>} onClose={onClose}>
      <ol className="az-liste">
        {rowsOf(day, now.time, tasks).map(({ kind, name, from, minutes, state, tasks: mine }) => {
          const runs = state === "jetzt", past = state === "war";
          return (
            <li key={from} className={classes(runs && "az-laeuft", past && "az-vorbei")} aria-current={runs ? "time" : undefined}>
              <time>{spoken(from)}</time>
              <span className={classes("az-stueckchen", "az-blatt", isDark(kind) && !past && !runs && "az-dunkel")}><Rim seed={toMinutes(from) % 97} edge={3} color={runs ? YELLOW : past ? PALE : kind === "pause" ? "#fffefb" : BLOCK_COLORS[kind]} /><b>{name}</b><small>{minutes} Min.</small></span>
              {mine.map(({ id, title, time, done }) => <button key={id} type="button" className={classes("az-eigene", done && "az-erledigt")} onClick={() => { onClose(); onTask?.(id); }}><b>{spoken(time)}</b> {title}</button>)}
            </li>
          );
        })}
      </ol>
      <div className="az-seltenes">
        <Press sign={{ sense: "day" }} seed={4} onClick={() => onTurn({ at: "when" })}>Termin eintragen</Press>
        <Switch on={out(now.day)} label="Heute auswärts" onPress={() => onRun({ do: "away", day: now.day, on: !out(now.day) })} />
        <Switch on={out(tomorrow)} label="Morgen auswärts" note={pack ? pack.replace("Morgen bist du auswärts. ", "") : undefined} onPress={() => onRun({ do: "away", day: tomorrow, on: !out(tomorrow) })} />
        {awake.can && <Switch on={awake.on} label="Bildschirm anlassen" note={awake.on ? (awake.holds ? "Er bleibt an, solange du hier bist." : "Geht gerade nur am Ladekabel.") : "Solange das Ladekabel steckt."} onPress={() => awake.set(!awake.on)} />}
        {onWeek && <Press sign={{ sense: "week" }} seed={9} onClick={() => { onClose(); onWeek(); }}>Aufgaben der Woche</Press>}
        <Press sign={{ sense: "day", day: now.day }} seed={14} onClick={() => onPage("jahr")}>Urlaub</Press>
        <Press sign={{ sense: "clock", time: now.time }} seed={19} onClick={() => onPage("zeiten")}>Feste Zeiten</Press>
      </div>
    </Sheet>
  );
}
