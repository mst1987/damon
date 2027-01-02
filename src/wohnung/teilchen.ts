import { rgb, type Rgb } from "@/figur3d/formen";
import { ease, type V3 } from "@/figur3d/mathe";
import { chance } from "@/wohnung/pinsel";
import type { Speck } from "@/wohnung/welt";

/** Was durch die Luft fliegt: Schnipsel, wenn etwas geschafft ist, und Staub im Sonnenlicht. */
type Scrap = { at: [number, number, number]; v: [number, number, number]; turn: number; spin: number; t: number; tone: Rgb; type: 0 | 1; size: number };
const COLORS = ["#ff4f33", "#4fb3f2", "#ffc94a", "#ffffff", "#8fdcc0"].map(rgb), LASTS = 1.6;

export class Scraps {
  private list: Scrap[] = [];
  burst(at: V3, count: number) {
    const r = Math.random;
    for (let n = 0; n < count; n += 1) { const a = r() * 6.28; this.list.push({ at: [...at], v: [Math.cos(a) * (0.4 + r() * 1.1), 1 + r() * 2, Math.sin(a) * 0.5 + 0.3], turn: r() * 6, spin: (r() - 0.5) * 12, t: 0, tone: COLORS[Math.floor(r() * COLORS.length)], type: 0, size: 0.026 + 0.014 * r() }); }
  }
  step(dt: number, into: Speck[]) {
    for (const s of this.list) {
      s.t += dt; s.v[1] -= 4.2 * dt; s.turn += s.spin * dt;
      for (const axis of [0, 1, 2]) { s.v[axis] *= 1 - 1.4 * dt; s.at[axis] += s.v[axis] * dt; }
      into.push({ x: s.at[0], y: s.at[1], z: s.at[2], size: s.size * (1 - ease(s.t, 1.1, LASTS)), spin: s.turn, tip: 0.3 + 0.7 * Math.abs(Math.cos(s.t * 9 + s.spin)), type: s.type, shade: 0.4, tone: s.tone });
    }
    this.list = this.list.filter(({ t }) => t < LASTS);
  }
}
/** Staub, der um uns herum durchs Licht treibt. */
export function dust(into: Speck[], x0: number, time: number, tone: Rgb) {
  for (let n = 0; n < 26; n += 1) into.push({ x: x0 + ((((chance(n * 3.1) * 7 + time * 0.03 * (n % 2 ? 1 : -1)) % 7) + 7) % 7) - 3.5, y: 0.5 + ((chance(n * 5.7) * 3 + time * 0.02) % 3), z: -3.4 + 5.5 * chance(n * 9.1), size: 0.012 + 0.012 * chance(n), spin: 0, tip: 1, type: 3, shade: 0.55 * (0.5 + 0.5 * Math.sin(time * 0.8 + n)), tone });
}
/** Der Schein einer Lampe steht in der Luft. */
export function glow(into: Speck[], [x, y, z]: V3, strength: number, wide = 1.5) { for (const [size, shade] of [[wide, 0.2], [0.55, 0.35]] as const) into.push({ x, y, z, size, spin: 0, tip: 1, type: 3, shade: shade * strength, tone: LAMP }); }
const LAMP = rgb("#ffd9a0");
