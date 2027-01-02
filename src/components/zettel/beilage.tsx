"use client";

import { useState } from "react";

import { across, Sentence } from "@/components/zettel/bausteine";
import { Entry } from "@/components/zettel/eintrag";
import { Press } from "@/components/zettel/einzelheiten";
import { PAPER, Rim } from "@/components/zettel/papier";
import { classes, type Look } from "@/components/zettel/pult";
import type { RoomName, Slip } from "@/wohnung/vertrag";

const ROW = 40, FRAME = 8, GAP = 7, /** So viele Reihen höchstens, wenn man ihn aufklappt. */ MOST = 3, /** So breit wird ein Eintrag am PC, und so viel braucht das Wort davor. */ WIDE = 214, WORD = 92;
const columnsOf = ({ wide, width }: Pick<Look, "wide" | "width">) => (wide ? Math.max(1, Math.floor((width - 130 - WORD) / WIDE)) : 2);
/** So viel Höhe geht dafür von der Form darüber ab. */
export const sideHeight = (count: number, open: boolean, size: Pick<Look, "wide" | "width">): number => (count === 0 ? 0 : (open ? Math.min(MOST, Math.ceil(count / columnsOf(size))) : 1) * ROW + FRAME + GAP);

/** Ein schmaler Streifen unter dem, worum es im Zimmer geht: eine Reihe, und was nicht hineinpasst, hinter „+3“. */
export function SideStrip({ name, slips, open, onOpen, wide, width }: { name: string; slips: readonly Slip[]; open: boolean; onOpen: (open: boolean) => void } & Pick<Look, "wide" | "width">) {
  const columns = columnsOf({ wide, width }), left = slips.length - columns, shown = open ? slips : slips.slice(0, columns);
  return (
    <section className={classes("zt-beilage zt-blatt", open && "zt-offen")} aria-label={name}>
      <Rim seed={27} edge={3.4} color={PAPER} />
      {wide && <h4>{name}</h4>}
      <div className={open ? "zt-lauf" : undefined} style={{ gridTemplateColumns: wide ? `repeat(${Math.min(columns, slips.length)}, ${WIDE}px)` : "1fr 1fr", maxHeight: MOST * ROW }}>
        {shown.map((slip) => <Entry key={slip.id} slip={slip} size={wide ? 30 : 27}><Sentence slip={slip} plain /></Entry>)}
      </div>
      {left > 0 && <button type="button" className="zt-mehr" aria-expanded={open} aria-label={open ? `${name}: weniger zeigen` : `${name}: noch ${left}`} onClick={() => onOpen(!open)}>{open ? <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 7.4L10.2 13.4L16 7" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg> : `+${left}`}</button>}
    </section>
  );
}

/** Was noch Zeit hat: dieselben Zettel dicht an dicht, nach Tagen. Was keinen hat, kommt zuletzt. */
export function LaterList({ slips, wide, width, high }: { slips: readonly Slip[] } & Pick<Look, "wide" | "width" | "high">) {
  const row = wide ? 62 : 46, head = wide ? 46 : 32, columns = wide ? Math.max(1, Math.min(slips.length, Math.floor((across(width) + 8) / 228))) : 2;
  return (
    <>
      <h4 className="zt-titel zt-blatt"><Rim seed={23} edge={3.4} />Später</h4>
      <div className={classes("zt-fahnen zt-lauf", wide ? "zt-dicht" : "zt-zwei")} style={{ maxHeight: Math.max(1, Math.floor((high - head) / row)) * row + 2, ...(wide && { gridTemplateColumns: `repeat(${columns}, minmax(0, 300px))`, maxWidth: across(width) }) }}>
        {slips.map((slip) => <Entry key={slip.id} slip={slip} size={wide ? 36 : 30} paper={PAPER} className="zt-fahne"><Sentence slip={slip} /></Entry>)}
      </div>
    </>
  );
}

/** Liegt nichts da, steht hier warum. In der Küche kann man gleich dazuschreiben, was sonst oft fehlt. */
export function Empty({ text, usual = [], room, color, onWrite }: { text: string; usual?: readonly string[]; room: RoomName; color: string; onWrite: (text: string) => void }) {
  const [asked, setAsked] = useState<readonly string[]>([]), left = usual.filter((name) => !asked.includes(name)).slice(0, 6);
  return (
    <div className={classes("zt-leerzettel zt-blatt", color !== PAPER && `zt-in-${room}`)}>
      <Rim seed={3} color={color} torn={room === "kueche"} />
      <b>{text}</b>
      {left.length > 0 && <div><span>Sonst oft gekauft:</span>{left.map((name) => <Press key={name} small answer={{ label: name, call: { do: "write", room, text: name } }} onPress={() => { setAsked([...asked, name]); onWrite(name); }} />)}</div>}
    </div>
  );
}
