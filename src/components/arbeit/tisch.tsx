"use client";

import "@/app/stil/arbeit.css";

import { useState } from "react";

import { classes, Press } from "@/components/arbeit/blatt";
import type { Talk } from "@/components/arbeit/gespraech";
import { LeaveYear } from "@/components/arbeit/jahr";
import { CardView, Replies, Tools, Writing } from "@/components/arbeit/karte";
import type { Work } from "@/components/arbeit/stand";
import { DayBand } from "@/components/arbeit/streifen";
import { DaySheet } from "@/components/arbeit/tag";
import { useAwake } from "@/components/arbeit/wach";
import { TimesSheet } from "@/components/arbeit/zeiten";
import { atWork, dueTask, type Timed } from "@/lib/arbeit-blick";
import { dayOf } from "@/lib/arbeit-schritte";

export type Page = "tag" | "jahr" | "zeiten";
export type TableProps = {
  work: Work; talk: Talk; /** Seine eigenen Arbeitsaufgaben von heute mit Uhrzeit. */ tasks: readonly Timed[];
  wide: boolean; width: number;
  /** Die Antworten stehen in Damons Blase und nicht hier. */ inBubble?: boolean;
  /** Man sieht das Zimmer gerade wirklich. */ here?: boolean;
  onTask?: (id: string) => void; onDone?: (id: string) => void; /** Der Karteikasten mit der Woche. */ onWeek?: () => void;
  /** Dieses Blatt soll aufgehen. `n` zählt jeden Wunsch. */ asked?: { n: number; page: "tag" | "zeiten" };
};

/**
 * Was im Arbeitszimmer unten liegt: das Band mit dem Tag, die Karte mit der
 * Restzeit und darunter entweder Damons Frage oder die drei Tasten. Ausserhalb
 * der Arbeitszeit bleibt ein kleines Schild.
 */
export function WorkTable({ work: { book, run, lost }, talk, tasks, wide, width, inBubble, here = true, onTask, onDone, onWeek, asked }: TableProps) {
  const [page, setPage] = useState<Page | null>(null), { scene, turn } = talk, day = dayOf(book), { now } = book, working = atWork(day), awake = useAwake(here && working);
  const [seen, setSeen] = useState(0);
  // Ohne Arbeit heute gibt es keinen Tag aufzuschlagen, dann das Jahr.
  if (asked && asked.n !== seen) { setSeen(asked.n); setPage(asked.page === "tag" && !(day?.kind.works && day.blocks.length > 0) ? "jahr" : asked.page); }
  const sheets = (
    <>
      {page === "tag" && day && <DaySheet book={book} day={day} tasks={tasks} awake={awake} onRun={run} onTurn={(next) => { setPage(null); talk.ask(next); }} onPage={setPage} onTask={onTask} onWeek={onWeek} onClose={() => setPage(null)} />}
      {page === "jahr" && book.times && <LeaveYear book={book} times={book.times} wide={wide} onRun={run} onClose={() => setPage(null)} />}
      {page === "zeiten" && <TimesSheet times={book.times} onRun={run} onClose={() => setPage(null)} />}
    </>
  );
  if (!scene) return (
    <div className={classes("az", wide ? "az-quer" : "az-hoch")}>
      <div className="az-tafel"><Press main sign={{ sense: "clock" }} onClick={() => setPage("zeiten")}>Zeiten eintragen</Press></div>
      {sheets}
    </div>
  );
  const { card, replies, field, tools } = scene, due = working && tools ? dueTask(day, tasks) : null, asks = !inBubble && (replies.length > 0 || field);
  return (
    <div className={classes("az", wide ? "az-quer" : "az-hoch")} data-fragt={(replies.length > 0 || field !== undefined) || undefined}>
      {working && <DayBand blocks={day.blocks} now={now.time} width={width} wide={wide} tasks={tasks} onOpen={() => setPage("tag")} onTask={onTask} />}
      <div className="az-tafel">
        {card && <CardView card={card} due={due} undo={talk.undo} onOpen={() => talk.ask(turn?.at === "more" ? null : { at: "more" })} onDone={onDone} />}
        {asks && (field ? <Writing key={field.what} field={field} start={field.what === "word" ? "" : (book.notes[field.what]?.text ?? "")} replies={replies} onWrite={(text) => talk.write(field.what, text)} onChoose={talk.choose} /> : <Replies replies={replies} onChoose={talk.choose} small={wide} />)}
        {tools && <Tools talk={talk} usual={book.usual} />}
        {!working && <div className="az-antworten az-ruhe"><Press small sign={{ sense: "day" }} seed={8} onClick={() => setPage("jahr")}>Urlaub</Press><Press small sign={{ sense: "clock" }} seed={15} onClick={() => setPage("zeiten")}>Zeiten</Press>{onWeek && <Press small sign={{ sense: "week" }} seed={22} onClick={onWeek}>Aufgaben</Press>}</div>}
      </div>
      {lost && <p className="az-verloren" role="status">Kein Netz. Der Plan läuft hier weiter.</p>}
      {sheets}
    </div>
  );
}
