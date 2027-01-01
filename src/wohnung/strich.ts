import { chance, type P2 } from "@/wohnung/pinsel";

/** Der Strich, der etwas abhakt, wenn kein Finger ihn gezogen hat. */
export function strikeOf(seed: number): P2[] {
  const y = 0.63 + 0.05 * (chance(seed) - 0.5);
  return Array.from({ length: 16 }, (_, n): P2 => { const t = n / 15; return [0.05 + 0.9 * t, y + 0.06 * Math.sin(t * 5 + seed) * (1 - t) - 0.05 * t]; });
}
