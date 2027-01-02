"use client";

import { useState } from "react";

import { across, LeadText, Motif } from "@/components/zettel/bausteine";
import { Entry } from "@/components/zettel/eintrag";
import { PAPER, Rim, seedOf } from "@/components/zettel/papier";
import { classes, useDesk, type Look } from "@/components/zettel/pult";
import { amountLine, halved, inColumns, lettersFor, missingSince, receiptsOf, stacked, tabbed, widthsFor, type Receipt } from "@/lib/zettel";
import type { Slip } from "@/wohnung/vertrag";

const GAP = 10, NARROW = 158, WIDE = 252, /** Eine Zeile, und wie eng sie wird, wenn viel fehlt. */ ROW = 44, TIGHT_ROW = 35, /** Darunter rücken Bild und Worte zusammen. */ TIGHT = 196;
/** Was neben den Worten noch auf den Bon muss, und wie breit ein Buchstabe etwa ist. */
const BESIDE = { wide: 64, tall: 54 }, LETTER = { wide: 7, tall: 6.5 };
/** Was ausser den Zeilen Höhe braucht: am PC Schiene, Name und Rand, am Telefon auch die Reiter. Und so breit ist ein Reiter gern. */
const HEAD = 58, TABS_HEAD = 89, TAB = 58, /** Name und Rand eines Bons, und was ein weiterer darunter kostet. */ PAPER_EDGE = 37, NEXT = 49;

function Words({ slip, letters }: { slip: Slip; letters: number }) {
  const { now } = useDesk(), { amount, since, flows } = amountLine(slip, now.day, letters);
  if (flows) return <span className="zt-satz zt-fliesst"><strong>{slip.title}</strong>{since && <> {since.loud ? <LeadText lead={since} /> : <span className="zt-fest">{since.text}</span>}</>}{amount && <> <span className="zt-fest">{amount}</span></>}</span>;
  return (
    <>
      <span className="zt-name">{slip.title}</span>
      {(amount || since) && <span className="zt-zusatz">{amount && <span>{amount}</span>}{since && (since.loud ? <LeadText lead={since} /> : <span className="zt-fest">{amount && "· "}{since.text}</span>)}</span>}
    </>
  );
}
/** Die Sachen eines Bons, Spalte für Spalte von oben nach unten. */
function Goods({ slips, rows, columns, tight, wide, high }: { slips: readonly Slip[]; rows: number; /** So breit ist jede Spalte. */ columns: readonly number[]; tight: boolean; wide: boolean; high?: number }) {
  const { now } = useDesk(), form = wide ? "wide" : "tall";
  return (
    <div className={classes("zt-waren", tight && "zt-knapp", high !== undefined && "zt-lauf")} style={{ gridTemplateRows: `repeat(${rows}, auto)`, gridTemplateColumns: columns.map((one) => `minmax(0, ${Math.round(one)}fr)`).join(" "), maxHeight: high }}>
      {slips.map((slip, n) => <Entry key={slip.id} slip={slip} size={(wide ? 34 : 32) - (tight ? 7 : 0)} late={missingSince(slip, now.day)?.loud ?? false}><Words slip={slip} letters={Math.floor((columns[Math.floor(n / rows)] - BESIDE[form]) / LETTER[form])} /></Entry>)}
    </div>
  );
}
const Title = ({ receipt: { name, tone, slips }, count }: { receipt: Receipt; count?: boolean }) => <h4><i style={{ background: tone }} /><span>{name}</span>{count && <b>{slips.length}</b>}</h4>;
/** Ein Bon: eine Abteilung. Fehlt dort viel, wird er breiter und nicht länger. */
function Strip({ receipt, columns, rows, tight = false, width }: { receipt: Receipt; columns: readonly number[]; rows: number; tight?: boolean; width?: number }) {
  return (
    <section className={classes("zt-bon zt-blatt", Math.min(...columns) < TIGHT && "zt-schmal")} style={{ width }} aria-label={receipt.name}>
      <Rim seed={seedOf(receipt.name) + receipt.slips.length} torn />
      <Title receipt={receipt} count={columns.length > 1} />
      <Goods slips={receipt.slips} rows={rows} columns={columns} tight={tight} wide />
    </section>
  );
}
const Rail = ({ wide, width }: { wide: boolean; width?: number }) => <div className="zt-schiene zt-blatt" style={{ width }}><Rim seed={4} edge={wide ? 5 : 4} color="#6d7686" /></div>;

/** Küche: An einer Schiene hängt je Abteilung ein kleiner Bon, in der Reihenfolge, in der man durch den Laden geht. */
export function ReceiptRail(look: Look) {
  const { state: { shopping, now }, kept, wide, width, high } = look, receipts = receiptsOf(shopping, kept);
  if (!wide) return <FrontReceipt {...look} receipts={receipts} />;
  const full = across(width), room = full - 60;
  // Erst bequem, dann hängen kurze Bons untereinander, dann rücken die Zeilen zusammen: Hauptsache, alles ist ganz zu sehen.
  for (const [row, piles] of [[ROW, false], [ROW, true], [TIGHT_ROW, true]] as const) {
    const rows = Math.max(2, Math.floor((high - HEAD) / row)), cut = receipts.map((one) => halved(one, rows)), stacks = piles ? stacked(receipts.map(({ slips }) => slips.length), rows, NEXT / row) : receipts.map((_, at) => [at]);
    // Eine Spalte ist ein Stück eines langen Bons oder ein Stapel aus kurzen.
    const parts = stacks.flatMap((stack) => (stack.length > 1 ? [{ slips: stack.flatMap((at) => receipts[at].slips) }] : cut[stack[0]])), needs = parts.map(({ slips }) => Math.max(NARROW, lettersFor(slips, now.day) * LETTER.wide + BESIDE.wide));
    const widths = widthsFor(needs, room, GAP, WIDE) ?? widthsFor(parts.map(() => NARROW), room, GAP, WIDE);
    if (!widths) continue;
    let n = 0;
    const hung = stacks.map((stack) => { const from = n; n += stack.length > 1 ? 1 : cut[stack[0]].length; return { stack, columns: widths.slice(from, n) }; });
    return (
      <>
        <Rail wide width={Math.min(full, widths.reduce((sum, one) => sum + one + GAP, 50))} />
        <div className="zt-bons zt-lauf">
          {hung.map(({ stack, columns }) => <div key={receipts[stack[0]].name} className="zt-stapel">{stack.map((at) => <Strip key={receipts[at].name} receipt={receipts[at]} columns={columns} rows={cut[at][0].slips.length} tight={row < ROW} width={columns.reduce((sum, one) => sum + one + GAP, -GAP)} />)}</div>)}
        </div>
      </>
    );
  }
  // Passt auch das nicht nebeneinander, gibt es feste Spalten zum Schieben, in die immer ganze Zeilen passen.
  const count = Math.floor((room + GAP) / (176 + GAP)), column = (room + GAP) / count - GAP;
  return <><Rail wide width={full} /><div className="zt-bons zt-spalten zt-lauf" style={{ width: room, maxHeight: Math.max(2, Math.floor((high - 46) / ROW)) * ROW + 34 }}>{inColumns(receipts, count).map((ones, n) => <div key={n}>{ones.map((one) => <Strip key={one.name} receipt={one} columns={[column]} rows={one.slips.length} />)}</div>)}</div></>;
}

/** Am Telefon: ein Bon vorn, ganz zu sehen, und darüber je Abteilung ein Reiter mit Bild und Zahl. */
function FrontReceipt({ receipts, width, high, find }: Look & { receipts: Receipt[] }) {
  const space = Math.max(2 * ROW, high - TABS_HEAD), most = Math.max(3, Math.floor(space / TIGHT_ROW)) * 2, tabs = tabbed(receipts, { most, tabs: Math.floor(width / TAB) });
  // Gemerkt wird eine Sache darauf, nicht die Nummer: Kommt etwas dazu, bleibt derselbe Bon vorn.
  const [front, setFront] = useState(() => tabs.flatMap(({ slips }) => slips).find(({ done }) => !done)?.id), [seen, setSeen] = useState(0);
  if (find && find.n !== seen) { setSeen(find.n); if (tabs.some(({ slips }) => slips.some(({ id }) => id === find.id))) setFront(find.id); }
  const at = Math.max(0, tabs.findIndex(({ slips }) => slips.some(({ id }) => id === front))), one = tabs[at];
  if (!one) return null;
  // So hoch ist der längste. Die anderen hängen kürzer, aber die Schiene und die Reiter bleiben, wo sie sind.
  const longest = Math.ceil(Math.max(...tabs.map(({ slips }) => slips.length)) / 2), tall = Math.min(space, longest * (longest * ROW > space ? TIGHT_ROW : ROW)) + PAPER_EDGE;
  // Jeder Reiter zeigt etwas anderes, auch wenn eine lange Abteilung zwei hat.
  const faces = tabs.reduce<Slip[]>((seen, { slips }) => { const open = slips.filter(({ done }) => !done), from = open.length > 0 ? open : slips; return [...seen, from.find(({ picture }) => seen.every((one) => one.picture.name !== picture.name)) ?? from[0]]; }, []), dense = width / tabs.length < 52;
  const rows = Math.ceil(one.slips.length / 2), column = (width - 24) / 2, narrow = column < 165;
  return (
    <>
      <Rail wide={false} />
      <div className={classes("zt-reiter zt-regale", dense && "zt-dicht")} role="group" aria-label="Abteilungen">
        {tabs.map((tab, n) => {
          const open = tab.slips.filter(({ done }) => !done).length;
          return (
            <button key={`${tab.name} ${tab.slips[0].id}`} type="button" className={classes("zt-tab zt-blatt", n === at && "zt-an")} style={{ "--reiter": PAPER } as React.CSSProperties} aria-pressed={n === at} aria-label={`${tab.name}, ${open} offen`} onClick={() => setFront(tab.slips[0].id)}>
              <Rim seed={n * 7 + 2} edge={3.4} color={n === at ? PAPER : `color-mix(in srgb, ${tab.tone} 34%, #fffefb)`} /><Motif slip={faces[n]} size={dense ? 21 : 26} />
              {open > 0 ? <small>{open}</small> : <svg className="zt-geschafft" viewBox="0 0 20 20" aria-hidden="true"><path d="M3.4 9.6L8 15L17.6 2.6" /></svg>}
            </button>
          );
        })}
      </div>
      <div className="zt-haengt" style={{ minHeight: tall }}><section className={classes("zt-bon zt-blatt zt-vorn", narrow && "zt-schmal")} aria-label={one.name}>
        <Rim seed={seedOf(one.name) + one.slips.length} torn />
        <Title receipt={one} />
        <Goods key={one.slips[0].id} slips={one.slips} rows={rows} columns={one.slips.length > 1 ? Array<number>(2).fill(narrow ? column + 4 : column) : [column * 2]} tight={rows * ROW > space} wide={false} high={space} />
      </section></div>
    </>
  );
}
