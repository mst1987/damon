"use client";

import { useEffect, useRef, useState } from "react";

import { Week } from "@/components/zettel/aktionsleiste";
import { Motif, Sign } from "@/components/zettel/bausteine";
import { PAPER, Rim } from "@/components/zettel/papier";
import { classes, style, useDesk } from "@/components/zettel/pult";
import { AREA_NAMES, AREAS } from "@/lib/bereich";
import { addDays } from "@/lib/zeit";
import { linesOf } from "@/lib/zettel";
import { meaningOf, shadeOf, type Shade } from "@/wohnung/sinn";
import type { Call, RoomName, Slip } from "@/wohnung/vertrag";
import { aboutSlip, type Answer } from "@/wohnung/worte";

/** Eine Frage dazu: „Wann passt es besser?“ oder „Soll das wirklich weg?“ */
export type Ask = { text: string; answers: readonly Answer[] };

const COLORS: Record<Shade, string> = { gut: "#7fcf8e", zeit: "#ffd23f", kueche: "#ffb765", reden: "#a9dbf7", weg: "#ffb3a5", still: "none" };
const DONE: Partial<Record<RoomName, string>> = { kueche: "Liegt im Wagen", gaming: "Geschafft" };
const kindOf = ({ id }: Slip) => (id.startsWith("ware:") ? "ware" : id.startsWith("routine:") || id.startsWith("hobby:") ? "routine" : "aufgabe");

export function Press({ answer, beside, label, small, disabled, onPress }: { answer: Answer; beside?: readonly Answer[]; label?: string; small?: boolean; disabled?: boolean; onPress: () => void }) {
  const meaning = meaningOf(answer, beside), text = label ?? answer.label;
  return <button type="button" className={classes("zt-knopf zt-blatt", small && "zt-kurz")} disabled={disabled} onClick={onPress}><Rim seed={text.length * 3} edge={3.4} /><Sign meaning={meaning} color={COLORS[shadeOf(meaning)]} /><span>{text}</span></button>;
}

/** Keine der Antworten passt: eine eigene Uhrzeit oder ein eigener Tag. */
function Own({ kind, min, disabled, onSet }: { kind: "time" | "date"; min: string; disabled: boolean; onSet: (value: string) => void }) {
  const [value, setValue] = useState(""), fits = value >= min && value.length === min.length;
  return (
    <form className="zt-knopf zt-blatt zt-eigen" onSubmit={(event) => { event.preventDefault(); if (fits) onSet(value); }}>
      <Rim seed={19} edge={3.4} />
      <label>{kind === "time" ? "Um" : "Am"}<input type={kind} value={value} min={min} onChange={(event) => setValue(event.target.value)} aria-label={kind === "time" ? "Eigene Uhrzeit" : "Eigenes Datum"} /></label>
      <button type="submit" disabled={disabled || !fits}>Gilt</button>
    </form>
  );
}

/** Ein Zettel liegt offen da: was wir darüber wissen und was damit geht. Mit `ask` steht dort die Frage. */
export function Details({ slip, room, color, ask, busy, onAsk, onCall, onClose }: { slip: Slip; room: RoomName; color: string; ask: Ask | null; busy: boolean; onAsk: (ask: Ask | null) => void; onCall: (call: Call, at: Element) => void; onClose: () => void }) {
  // Eine Aufgabe bleibt eine, auch wenn sie in der Küche oder beim Hobby liegt.
  const { now } = useDesk(), kind = kindOf(slip), words = kind === "aufgabe" ? "heute" : room, head = useRef<HTMLHeadingElement>(null), picture = useRef<HTMLSpanElement>(null);
  const answers = ask?.answers ?? aboutSlip(slip, words, now).answers.filter((answer) => !("close" in answer)), asks = (what: Call["do"]) => !!ask && !answers.some((answer) => "close" in answer) && answers.some((answer) => "call" in answer && answer.call.do === what);
  // Wer mit der Tastatur oder dem Vorleser da ist, steht gleich richtig.
  useEffect(() => { head.current?.focus({ preventScroll: true }); }, [ask]);

  const press = (answer: Answer) => {
    if ("call" in answer) return onCall(answer.call, picture.current!);
    // Zurück geht es oben rechts, ein zweiter Knopf dafür wäre einer zu viel.
    if ("then" in answer && answer.then.act === "say") return onAsk({ ...answer.then.line, answers: answer.then.line.answers.filter((one) => !("close" in one)) });
    onAsk(null);
  };
  return (
    <section className={classes("zt-einzeln zt-blatt", color !== PAPER && `zt-in-${room}`, !!ask && "zt-frage")} aria-label={`Einzelheiten zu ${slip.title}`} aria-busy={busy} onKeyDown={(event) => { if (event.key !== "Escape") return; event.stopPropagation(); if (ask) onAsk(null); else onClose(); }}>
      <Rim seed={9} edge={5} color={color} />
      <div className="zt-oben">
        <span ref={picture} className="zt-gross" style={style({ "--ton": slip.tone })}><Motif slip={slip} size={62} /></span>
        <div>
          <h4 ref={head} tabIndex={-1}>{ask ? ask.text : slip.title}</h4>
          {!ask && <p>{linesOf(slip, kind, now).map((line) => <span key={line}>{line}</span>)}</p>}
          {!ask && slip.dots && <Week dots={slip.dots} today={now.day} letters />}
        </div>
        <button type="button" className="zt-heim" onClick={() => (ask ? onAsk(null) : onClose())}><Sign meaning={{ sense: "back" }} /><span>Zurück</span></button>
      </div>
      <div className="zt-knoepfe">
        {answers.map((answer) => <Press key={answer.label} answer={answer} beside={answers} label={!ask && "call" in answer && answer.call.do === "complete" ? (DONE[words] ?? "Erledigt") : undefined} disabled={busy} onPress={() => press(answer)} />)}
        {asks("later") && <Own kind="time" min={now.time} disabled={busy} onSet={(time) => onCall({ do: "schedule", id: slip.id, time }, picture.current!)} />}
        {/* Der Haushalt kennt nur morgen. */}
        {asks("move") && !slip.id.startsWith("haushalt:") && <Own kind="date" min={slip.day === now.day ? addDays(now.day, 1) : now.day} disabled={busy} onSet={(day) => onCall({ do: "move", id: slip.id, day }, picture.current!)} />}
      </div>
      {/* Wozu es gehört, sagt auch, in welchem Zimmer es liegt. Der Haushaltsplaner gehört immer nach Hause. */}
      {!ask && slip.area && !slip.done && !slip.week && !slip.id.startsWith("haushalt:") && (
        <div className="zt-gehoert" role="group" aria-label="Gehört zu">
          <span aria-hidden="true">Gehört zu</span>
          {AREAS.map((area) => <button key={area} type="button" aria-pressed={area === slip.area} disabled={busy} onClick={() => { if (area !== slip.area) onCall({ do: "area", id: slip.id, area }, picture.current!); }}>{AREA_NAMES[area]}</button>)}
        </div>
      )}
    </section>
  );
}
