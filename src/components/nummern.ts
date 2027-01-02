/** Was Damon zwischendurch tut. Wann, entscheidet `figur.tsx`; wie, steht in `figur3d/haltung.ts` und `nummern.css`. */
export type Trick =
  | "umsehen" | "gaehnen" | "kaugummi" | "musik" | "jojo" | "schoner" | "niesen" | "dom" // im Leerlauf
  | "klopfen" | "draengeln" | "salto" | "tanzen" | "platzt" // wenn er ruft, jubelt, schläft
  | "hopst" | "schwindlig" // beim Antippen
  | "winken" // zum ersten Gruss am Tag
  | "redet"; // zu jedem Satz in der Sprechblase

/** Wie lange eine Nummer dauert, in Millisekunden. */
export const TRICK_MS: Record<Trick, number> = {
  umsehen: 3800, gaehnen: 3400, kaugummi: 4600, musik: 6200, jojo: 4800, schoner: 6800, niesen: 3000, dom: 6200,
  klopfen: 3000, draengeln: 2000, winken: 2400, salto: 1620, tanzen: 6400, platzt: 3600, hopst: 1260, schwindlig: 2900, redet: 2600,
};
