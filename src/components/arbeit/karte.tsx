"use client";

import { useState, type ReactNode } from "react";

import { BLUE, classes, CREAM, Press, Sign, YELLOW } from "@/components/arbeit/blatt";
import type { Talk } from "@/components/arbeit/gespraech";
import { PAPER, Rim } from "@/components/zettel/papier";
import type { Timed } from "@/lib/arbeit-blick";
import { toolsFor, type Card, type Field, type Reply, type Tool } from "@/lib/arbeit-reden";
import { spoken } from "@/lib/arbeitstag";

/** Die Karte: eine grosse Zahl, was gerade ist und was danach kommt. Oder ein Satz, den er sich selbst geschrieben hat. */
export function CardView({ card, due, undo, onOpen, onDone }: { card: Card; /** Seine eigene Aufgabe, die in diesen Block fällt. */ due: Timed | null; undo: (() => void) | null; onOpen: () => void; onDone?: (id: string) => void }) {
  const { big, unit, name, then, note, tone, opens } = card, word = big !== undefined && Number.isNaN(Number(big));
  const inner = note ? <span className="az-satz"><small>{note.by}</small><b className={note.text.length > 60 ? "az-lang" : undefined}>{note.text}</b></span> : (
    <span className={classes("az-rest", word && "az-wortgross")}>{big && <b>{big}</b>}<span>{unit && <em>{unit}</em>}<strong>{name}</strong>{then && <small>{then}</small>}</span></span>
  );
  return (
    <section className="az-karte az-blatt" data-ton={tone} aria-label={name || "Dein Zettel"}>
      <Rim seed={9} edge={5} color={tone === "jetzt" ? YELLOW : tone === "zettel" ? PAPER : CREAM} />
      {opens ? <button type="button" className="az-karte-knopf" aria-label={`${big ? `${big} ${unit ?? ""} ` : ""}${name}, ${then ?? ""}. Ändern`} onClick={onOpen}>{inner}</button> : inner}
      {undo ? <button type="button" className="az-zurueck" onClick={undo}><Sign meaning={{ sense: "undo" }} size={20} />Zurücknehmen</button> : opens && <span className="az-stift" aria-hidden="true"><Sign meaning={{ sense: "write" }} size={22} color={PAPER} /></span>}
      {due && <div className="az-faelliges"><button type="button" aria-label={`${due.title}: erledigt`} onClick={() => onDone?.(due.id)}><i /></button><span><b>{spoken(due.time)}</b> {due.title}</span></div>}
    </section>
  );
}

export const Replies = ({ replies, onChoose, small }: { replies: readonly Reply[]; onChoose: (reply: Reply) => void; small?: boolean }) => (
  <div className={classes("az-antworten", replies.length > 3 && "az-zweispaltig")} data-zahl={replies.length}>
    {replies.map((reply, n) => <Press key={reply.label} sign={reply.sign} main={reply.main} small={small} seed={n * 7 + 5} onClick={() => onChoose(reply)}>{reply.label}</Press>)}
  </div>
);

const LINE = { fill: "none", stroke: "currentColor", strokeWidth: 2.3, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const TOOLS: Record<Tool["key"], ReactNode> = {
  claude: <><path fill={YELLOW} d="M8 20.5C8 17.5 10 16.3 12 15.2C14 16.3 16 17.5 16 20.5Z" /><path {...LINE} d="M5.5 3.5H18.5M5.5 20.5H18.5M7.3 3.7C7.3 8.5 10.8 9.8 11.8 12C10.8 14.2 7.3 15.5 7.3 20.3M16.7 3.7C16.7 8.5 13.2 9.8 12.2 12C13.2 14.2 16.7 15.5 16.7 20.3" /></>,
  stuck: <><circle cx="12" cy="12" r="9" {...LINE} fill="#f0a891" /><circle cx="12" cy="12" r="3.7" {...LINE} fill={PAPER} /><path {...LINE} d="M5.7 5.7L9.4 9.4M18.3 5.7L14.6 9.4M5.7 18.3L9.4 14.6M18.3 18.3L14.6 14.6" /></>,
  needed: <><circle cx="9" cy="8" r="3.8" {...LINE} fill={BLUE} /><path {...LINE} fill={BLUE} d="M2.5 20.5C2.5 15.8 5.3 14 9 14C12.7 14 15.5 15.8 15.5 20.5Z" /><path {...LINE} d="M19.5 4V11.5M19.5 15.8V16" /></>,
};
/** Die drei Tasten für alles, was mitten im Block passiert. */
export const Tools = ({ talk, usual }: { talk: Talk; usual: readonly number[] }) => (
  <div className="az-tasten">
    {toolsFor({ usual }).map(({ key, label, call, turn }, n) => (
      <button key={key} type="button" className="az-taste az-blatt" onClick={() => (call ? talk.run(call) : talk.ask(turn ?? null))}>
        <Rim seed={n * 11 + 4} edge={4} /><svg width="30" height="30" viewBox="0 0 24 24" aria-hidden="true">{TOOLS[key]}</svg><span>{label}</span>
      </button>
    ))}
  </div>
);

/** Ein Satz von ihm. Wer schon etwas geschrieben hat, ändert es. */
export function Writing({ field: { what, max, label }, start, replies, onWrite, onChoose }: { field: Field; start: string; replies: readonly Reply[]; onWrite: (text: string) => void; onChoose: (reply: Reply) => void }) {
  const [text, setText] = useState(start);
  return (
    <form className="az-feld" onSubmit={(event) => { event.preventDefault(); if (text.trim()) onWrite(text); }}>
      <label className="az-blatt"><Rim seed={17} edge={4} /><span className="nur-vorlesen">{label}</span>
        {what === "meeting" ? <textarea autoFocus rows={2} maxLength={max} value={text} placeholder={label} onChange={(event) => setText(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }} />
          : <input autoFocus maxLength={max} value={text} placeholder={label} autoComplete="off" onChange={(event) => setText(event.target.value)} />}
      </label>
      <div className="az-antworten">
        <button type="submit" className="az-knopf az-blatt az-haupt" disabled={!text.trim()}><Rim seed={6} edge={4} color={YELLOW} /><span className="az-reiter"><Sign meaning={{ sense: "yes" }} /></span><span className="az-wort">{what === "word" ? "Passt" : "Hinlegen"}</span></button>
        {replies.map((reply) => <Press key={reply.label} sign={reply.sign} seed={12} onClick={() => onChoose(reply)}>{reply.label}</Press>)}
      </div>
    </form>
  );
}

