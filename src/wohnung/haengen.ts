import { clamp, ease } from "@/figur3d/mathe";
import { SHEET } from "@/wohnung/bogen";
import { EYE, REACH } from "@/wohnung/kamera";
import type { Leaf } from "@/wohnung/stapel";
import type { Sheet } from "@/wohnung/welt";

/**
 * Wo ein Zettel schwebt: vorn der, um den es geht, dahinter, was noch kommt.
 * Was vorbei ist, kippt nach vorn weg. Die Zettel hängen vor uns, nicht im
 * Zimmer: Deshalb sind sie immer gleich gross, egal wie weit wir weg stehen.
 */
export type Hanging = {
  /** Der wievielte hinter dem vordersten, auch dazwischen. */ rank: number; /** Mitte des Zimmers, in Einheiten der Welt. */ x0: number; wide: boolean;
  /** Wird gesprochen, machen die Zettel Platz (0 bis 1). Nur der, um den es geht, bleibt. */ hush: number; chosen: boolean;
  /** Wie viele man dahinter noch sieht. */ deep: number; /** Zusätzlich verblassen, etwa vor einer Tafel. */ fade: number;
};
export function sheetOf(leaf: Leaf<HTMLCanvasElement>, { rank: r, x0, wide: across, hush, chosen, deep, fade }: Hanging): Sheet {
  const ahead = Math.max(0, r), past = Math.max(0, -r), t = ease(past), gone = ease(leaf.gone), fresh = 1 - ease(leaf.here), wide = across ? 1.2 : 1.24, high = (wide * SHEET.h) / SHEET.w, arc = 0.336 * r - 0.33;
  const [x, y, z, yaw] = across
    ? [3.85 * Math.sin(arc), EYE.high - 1.6 * Math.cos(arc), EYE.wide - 3.85 * Math.cos(arc), -arc]
    : [0.02 + 0.03 * ahead, 0.47 - 0.01 * ahead + 0.07 * Math.max(0, ahead - 1) - 0.62 * t, EYE.tall - REACH - 0.56 * ahead + 0.5 * t, -0.03 * ahead];
  const lift = ease(leaf.lift), up = chosen ? hush : 0;
  return {
    at: [x0 + x * (1 - 0.1 * lift) + gone * 1.6, y + 0.1 * lift + (across ? 0.1 : 0.4) * up - 0.5 * (hush - up) + gone * 0.5 + fresh * 1.2, z + 0.22 * lift - fresh * 1.6],
    yaw: yaw + gone * 0.9, tip: across ? 0 : 0.95 * t - 0.05, roll: 0.012 * Math.sin(leaf.seed) + gone * 0.3, wide, high, bend: 0.035, blow: 0.004 + 0.02 * gone, phase: leaf.seed,
    pop: 0.1, front: leaf.strike ? [0, 1] : [0.5, 1],
    fade: clamp(fade, 0, 1) * (1 - hush * (chosen ? 0 : 1)) * (across ? 1 - ease(Math.abs(r), 2.3, 3) : (1 - ease(past, 0.35, 0.95)) * (1 - ease(ahead, deep + 0.15, deep + 0.75))) * (1 - gone) * ease(leaf.here, 0, 0.3),
    picture: leaf.paper, version: leaf.version,
  };
}
/** Der untere Rand des Papiers auf seinem Blatt: Darunter ist nichts zu treffen. */
export const PAPER_TOP = (SHEET.h - SHEET.t) / SHEET.h + 0.02;
