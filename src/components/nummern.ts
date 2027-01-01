/** Was Damon zwischendurch tut. Wann, entscheidet `figur.tsx`; wie, steht in `figur3d/haltung.ts` und `nummern.css`. */
export type Trick =
  | "umsehen" | "gaehnen" | "kaugummi" | "musik" | "jojo" | "schoner" | "niesen" | "dom" // im Leerlauf
  | "klopfen" | "draengeln" | "salto" | "tanzen" | "platzt" // wenn er ruft, jubelt, schläft
  | "hopst" | "schwindlig" // beim Antippen
  | "winken" // zum ersten Gruss am Tag
  | "redet" // zu jedem Satz in der Sprechblase
  | "kaffee" | "tippt" | "hantel" | "laeuft" | "ball" | "zockt" | "gitarre" | "buch" | "foto" | "pfanne" | "giesst" // je nachdem, was er anhat (`kleider.ts`)
  | "umziehen"; // wenn er sein Kostüm wechselt

/** Wie lange eine Nummer dauert, in Millisekunden. */
export const TRICK_MS: Record<Trick, number> = {
  umsehen: 3800, gaehnen: 3400, kaugummi: 4600, musik: 6200, jojo: 4800, schoner: 6800, niesen: 3000, dom: 6200,
  klopfen: 3000, draengeln: 2000, winken: 2400, salto: 1340, tanzen: 3360, platzt: 3600, hopst: 960, schwindlig: 2900, redet: 2600,
  kaffee: 5200, tippt: 5400, hantel: 4800, laeuft: 3900, ball: 5600, zockt: 5800, gitarre: 6300, buch: 7200, foto: 4600, pfanne: 5600, giesst: 6000, umziehen: 1150,
};
