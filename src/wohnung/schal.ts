import { tone, tube, join, type Mesh, type Tone } from "@/figur3d/formen";
import { chain, move, turn, type V3 } from "@/figur3d/mathe";
import { DYES, type Dye } from "@/lib/spieltag";
import { block, many, placed } from "@/wohnung/bauen";
import { paint } from "@/wohnung/farbe";

/**
 * Der Schal am Spieltag: gestreift um den Hals, vorn hängen zwei Enden. Er ist
 * in drei Teile zerlegt, je eines für die Streifen einer Farbe, und jedes gibt
 * es in jeder Farbe: So passt er zu jedem Verein. Der Ursprung ist die Mitte des
 * Halses, gebaut ist er in Damons Massen.
 */
export const DYE: Record<Dye, string> = { rot: "#e8452f", blau: "#3b78d8", gruen: "#2fa56c", gelb: "#ffd23f", schwarz: "#24242f", weiss: "#f6f4ee" };
const SHADE: Record<Dye, string> = { rot: "#b32f20", blau: "#2a569e", gruen: "#1f774c", gelb: "#d1a520", schwarz: "#15151f", weiss: "#c9c6d6" };
const STRIPES = 14, TAIL = 5;
/** Die Reihenfolge der Streifen: erste, zweite, dritte, zweite Farbe. */
const PATTERN = [0, 1, 2, 1] as const, part = (n: number) => PATTERN[n % PATTERN.length];

function stripes(which: number, colour: Tone): Mesh[] {
  const ringAt = (a: number): V3 => [37 * Math.sin(a), 2.5 * Math.cos(a), 31 * Math.cos(a)];
  return [
    ...many(STRIPES, (n) => n).filter((n) => part(n) === which).map((n) => { const from = (n / STRIPES) * 2 * Math.PI, to = ((n + 1) / STRIPES) * 2 * Math.PI; return paint(tube([ringAt(from), ringAt((from + to) / 2), ringAt(to)], [8.4, 8.4, 8.4], 10), colour); }),
    ...([0, 1] as const).flatMap((end) => many(TAIL - end, (n) => n).filter((n) => part(n + end) === which).map((n) => paint(placed(block(0, 0, 0, 17, 10.4, 5, 1, 8), chain(move(end ? 12 : -10, -12 - n * 10, 36 - n * 0.6), turn(0, end ? 0.1 : -0.1, end ? -0.08 : 0.06))), colour))),
  ];
}
const nameOf = (which: number, dye: Dye) => `schal-${which}-${dye}`;
export const scarfParts = (): Record<string, Mesh> => Object.fromEntries([0, 1, 2].flatMap((which) => DYES.map((dye) => [nameOf(which, dye), join(...stripes(which, tone(DYE[dye], SHADE[dye])))])));
/** Die Teile für diese Farben. Bei zweien kommt die erste auch an die dritte Stelle. */
export const scarfOf = (dyes: readonly Dye[]): string[] => [0, 1, 2].map((which) => nameOf(which, dyes[which] ?? dyes[0]));
