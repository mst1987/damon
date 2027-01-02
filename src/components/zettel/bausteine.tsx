"use client";

import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";

import { RED, Rim, strokeOf } from "@/components/zettel/papier";
import { classes, style, useDesk } from "@/components/zettel/pult";
import { fits, leadOf, shortLead, softly, type Lead } from "@/lib/zettel";
import { signOf } from "@/wohnung/antwortzeichen";
import type { Meaning } from "@/wohnung/sinn";
import type { Slip, TrayView } from "@/wohnung/vertrag";

/** Woraus die Formen gebaut sind, und wie gross sie werden. Hier wird nur gezeichnet, nichts entschieden. */

/** So breit darf es werden: am Telefon fast ganz, auf einem hohen Tablet nicht. */
const MARGIN = 12, MOST = 560;
const between = (x: number, low: number, high: number) => Math.round(Math.max(low, Math.min(high, x)));
/** Unten liegt es nur so hoch, dass Damon und sein Zimmer frei bleiben: am PC ein Viertel, am Telefon so viel wie vier Zeilen, nie mehr als ein Drittel. */
export const spaceFor = ({ width, height, wide }: TrayView["size"]): { width: number; high: number } => (wide ? { width: width - 2 * MARGIN, high: between(height / 4, 146, 262) } : { width: Math.min(MOST, width - 2 * MARGIN), high: between(height * 0.263, Math.min(222, height / 3), 280) });
/** Küche und Heute haben die langen Listen, und vor ihren Möbeln liegt nur Boden: Dort darf es höher werden, damit man nicht schieben muss. */
export const tallSpace = (size: TrayView["size"]): { width: number; high: number } => ({ ...spaceFor(size), high: size.wide ? between(size.height * 0.29, 146, 290) : between(size.height * 0.385, 222, 325) });

/** In der Küche hängt noch der Essensplan darüber. Ein Stück davon gibt der Einkauf ab, sonst stünde Damon dahinter. */
export const kitchenSpace = (size: TrayView["size"]): { width: number; high: number } => { const { width, high } = tallSpace(size); return { width, high: high + (size.wide ? 60 : 30) }; };
/** Im Hobbyraum steht weiter vorn etwas: am Telefon etwas niedriger, aber zwei Reihen passen samt Reitern immer. */
export const hobbySpace = (size: TrayView["size"]): { width: number; high: number } => (size.wide ? spaceFor(size) : { ...spaceFor(size), high: between(size.height * 0.33, 242, 280) });

/** Am PC bleibt links und rechts überall derselbe Rand. */
export const across = (width: number) => Math.min(1700, Math.round(width * 0.92));

/** Dieselben Zeichen wie auf Damons Antworten. */
export function Sign({ meaning, color = "none" }: { meaning: Meaning; color?: string }) {
  const { fill, ink, number } = signOf(meaning);
  return <svg className="zt-zeichen" viewBox="0 0 25 25" aria-hidden="true">{fill && <path fill={color} d={fill} />}<path fill="currentColor" d={ink} />{number && <text x="12" y="17.6">{number}</text>}</svg>;
}
const HOUSE = "M1.6 8.2L8 2.2L14.4 8.2M3.6 7.4V14H12.4V7.4", AGAIN = "M13.4 6.4A5.8 5.8 0 0 0 3 5M2.6 9.6A5.8 5.8 0 0 0 13 11M13.8 2.4V6.6H9.8M2.2 13.6V9.4H6.2";

/** Das Bild der Sache, gemalt von der Wohnung. */
export function Motif({ slip: { picture: { kind, name }, title }, size }: { slip: Slip; size: number }) {
  const sheet = useRef<HTMLCanvasElement>(null), { tray } = useDesk();
  useLayoutEffect(() => {
    const one = sheet.current!, sharp = Math.min(3, devicePixelRatio || 1);
    one.width = one.height = Math.round(size * sharp);
    tray.paint(one, { kind, name } as Slip["picture"], title);
  }, [tray, kind, name, title, size]);
  return <canvas ref={sheet} className="zt-motiv" style={{ width: size, height: size }} aria-hidden="true" />;
}

/** Das Bild mit seinem Kästchen. Antippen hakt ab. */
export const Tile = ({ slip, size }: { slip: Slip; size: number }) => (
  <span className="zt-kachel" style={style({ "--ton": slip.tone, "--k": `${size}px` })}>
    <Motif slip={slip} size={Math.round(size * 1.06)} />
    <span className="zt-kasten"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3.4 9.6L8 15L17.6 2.6" fill="none" stroke={RED} strokeWidth="4.4" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
  </span>
);
/** Der rote Strich durch das Erledigte. */
export const Stroke = ({ seed }: { seed: number }) => <i className="zt-strich" style={{ backgroundImage: strokeOf(seed) }} />;

/** Ein Schildchen an der Ecke: „Später 3“, „Zurücknehmen“, „noch 5“. */
export function Label({ seed, sign, children, className, ...rest }: { seed: number; /** Ohne zeigt ein Pfeil nach unten. */ sign?: Meaning; children: ReactNode; className?: string; onClick: () => void; "aria-label"?: string; "aria-expanded"?: boolean }) {
  return (
    <button type="button" className={classes("zt-blatt", className)} {...rest}>
      <Rim seed={seed} edge={3.4} />
      {sign ? <Sign meaning={sign} /> : <svg className="zt-zeichen" viewBox="0 0 25 25" aria-hidden="true"><path d="M5 8.6L12.4 16.4L20 8.2" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" /></svg>}
      {children}
    </button>
  );
}

export const LeadText = ({ lead }: { lead: Lead }) => (lead.loud ? <mark>{lead.text}</mark> : <b>{lead.text}</b>);
/** Ein Satz wird nie gekürzt: Passt er nicht in zwei Zeilen, wird er kleiner, und reicht auch das nicht, werden es drei. Gemessen wird am echten Text, `data-eng` setzt darum nur diese Stelle. */
function useWhole() {
  const text = useRef<HTMLSpanElement>(null), fit = () => {
    const one = text.current; if (!one || one.clientHeight === 0) return;
    delete one.dataset.eng;
    for (const size of ["klein", "drei"]) { if (one.scrollHeight <= one.clientHeight + 2) return; one.dataset.eng = size; }
  };
  useLayoutEffect(fit);
  useEffect(() => { void document.fonts?.ready.then(fit); }, []);
  return text;
}
/** So viele Buchstaben hat eine Zeile auf dem schmalsten Zettel, etwa. */
const LETTERS = { wide: 18, tall: 17 };
/** Uhrzeit vorn, dann der Name, dahinter klein, woher er kommt. Das Zeichen bleibt beim letzten Wort. */
export function Sentence({ slip, dated, plain, letters }: { slip: Slip; dated?: boolean; /** Woher er kommt, steht schon daneben. */ plain?: boolean; /** Ist mehr Platz als auf dem schmalsten: so viele Buchstaben. */ letters?: number }) {
  const { now, wide } = useDesk(), known = leadOf(slip, now, dated), home = slip.note === "Haushalt", from = home ? "Haushalt" : slip.routine ? "Routine" : "";
  // Lieber kürzer sagen, seit wann, und dann etwas kleiner schreiben, als den Namen kürzen.
  const room = letters ?? LETTERS[wide ? "wide" : "tall"], whole = (one: Lead | null) => fits(`${one ? `${one.text} ` : ""}${slip.title}${from && !plain ? "  " : ""}`, room, 2), lead = known?.loud && !whole(known) ? shortLead(known) : known;
  const words = (whole(lead) ? slip.title : softly(slip.title, 8)).split(" "), last = words.pop() ?? "";
  return (
    <span ref={useWhole()} className="zt-satz">
      {lead && <><LeadText lead={lead} />{" "}</>}
      {words.length > 0 && `${words.join(" ")} `}
      {from && !plain ? <span className="zt-fest">{last}<svg className="zt-herkunft" viewBox="0 0 16 16" role="img" aria-label={from}><path d={home ? HOUSE : AGAIN} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg></span> : last}
    </span>
  );
}
