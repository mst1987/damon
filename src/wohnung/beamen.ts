import { ease } from "@/figur3d/mathe";

/**
 * Wechseln wir das Zimmer, läuft Damon nicht hinterher, er beamt: Wie ein alter
 * Fernseher beim Ausschalten zieht er sich zu einem senkrechten Strich zusammen,
 * der Strich fährt nach oben weg, und drüben kommt er genauso wieder heraus.
 * Beides zusammen dauert so lange, wie wir selbst hinüber brauchen.
 */
const OUT = 0.3, GAP = 0.06, IN = 0.38;
/** Ab hier ist er weg, und ab hier wieder ganz da. */
export const GONE = OUT + GAP / 2, BACK = OUT + GAP + IN;
export type Beam = { /** So breit ist sein Bild noch, von 1 bis 0. */ wide: number; /** So hell ist es schon. */ white: number; /** Der Strich reicht von hier bis dort: 0 sind die Füsse, 1 ist oben. */ low: number; high: number };
export function beamAt(t: number): Beam | null {
  if (t <= 0 || t >= BACK) return null;
  if (t < OUT) { const u = t / OUT; return { wide: 1 - ease(u, 0, 0.62), white: ease(u, 0.02, 0.42), low: ease(u, 0.62, 1), high: 1 }; }
  if (t < OUT + GAP) return { wide: 0, white: 1, low: 1, high: 1 };
  const u = (t - OUT - GAP) / IN; return { wide: ease(u, 0.36, 1), white: 1 - ease(u, 0.56, 1), low: 1 - ease(u, 0, 0.36), high: 1 };
}
