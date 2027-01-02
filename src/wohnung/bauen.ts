import { ball, loft, pill, ring, rgb, STRIDE, tone, tube, type Mesh, type Tone } from "@/figur3d/formen";
import { chain, move, point, turn, type M4, type V3 } from "@/figur3d/mathe";
import { paint } from "@/wohnung/farbe";
import type { Spot } from "@/wohnung/bewohner";
import type { Thing } from "@/wohnung/dinge";
import { GROUPS, HIGH, type GroupName, type Stand } from "@/wohnung/lageplan";
import { chance } from "@/wohnung/pinsel";
import type { SpotName, Wish } from "@/wohnung/tagesablauf";

/**
 * Das Werkzeug, mit dem die Zimmer eingerichtet werden: Kästen, Bretter,
 * gedrehte Körper, Tuschestriche auf den Kanten. Alles in Damons Massen (er ist
 * gut 200 Einheiten hoch), gerechnet vom Ursprung des Zimmers aus. Wände,
 * Fenster und Decken baut `huelle.ts` aus dem Hausplan.
 */

/** Was ein Zimmer ausser seinen Möbeln ausmacht, in einem Stück: So genügt für ein neues eine eigene Datei (`moebel-post.ts`). */
export type Fitting = { /** Worum er herumgeht: links, rechts, hinten, vorn. */ around: readonly (readonly [number, number, number, number])[]; /** Seine Plätze. */ spots: { platz: Spot } & Partial<Record<SpotName, Spot>>; /** Was man antippen kann. */ things: readonly Thing[]; /** Was er hier von sich aus tut. */ wishes: readonly Wish[] };

/** Wo die Rückwand eines Zimmers steht und wie hoch es ist, vom Ursprung seiner Möbel aus; `half` ist der Platz, mit dem sie nach beiden Seiten rechnen dürfen. */
export const ROOM = { half: 400, back: -500, high: HIGH * 100 };

export type Shape = Parameters<typeof paint>[0];
/** Leuchtet von selbst, egal wie dunkel es ist. */
export const lit = (hex: string): Tone => ({ base: rgb(hex), dark: rgb(hex), gloss: -2 });
/** Ein Tuschestrich auf einer Kante: bekommt keine eigene Kontur. */
export const INK: Tone = tone("#14131c", "#14131c", -1);

export const placed = ({ points, faces }: Shape, m: M4): Shape => ({ points: points.map((at) => point(m, at)), faces });
export const spun = (shape: Shape, at: V3, yaw: number, nod = 0, roll = 0) => placed(shape, chain(move(...at), turn(nod, yaw, roll)));

/** Ein Kasten mit weichen Kanten. `x` und `z` sind seine Mitte, `y` ist unten. */
export const block = (x: number, y: number, z: number, w: number, h: number, d: number, soft = 2.2, corner = 11): Shape =>
  loft(([[0, soft], [soft, 0], [h - soft, 0], [h, soft]] as const).map(([up, inset]) => ring(Math.max(w, d) < 14 ? 12 : Math.max(w, d) < 60 ? 20 : 28, [w / 2 - inset, d / 2 - inset], corner, (a, b): V3 => [x + a, y + up, z - b])));
/** Rund um eine senkrechte Achse gedreht: Topf, Tasse, Lampe. Jede Zeile ist Höhe und Radius. */
export const lathe = (x: number, y: number, z: number, rows: readonly (readonly [number, number])[], count = 24): Shape =>
  loft(rows.map(([up, r]) => ring(count, [r, r], 2, (a, b): V3 => [x + a, y + up, z - b])));

let seed = 1;
/** Ein lebendiger Strich durch diese Punkte: mal dicker, mal dünner. */
export function stroke(points: readonly V3[], r = 1.25): Mesh {
  const line: V3[] = [];
  for (let n = 1; n < points.length; n += 1) { const [a, b] = [points[n - 1], points[n]], far = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), cuts = Math.max(2, Math.ceil(far / 26)); for (let s = n === 1 ? 0 : 1; s <= cuts; s += 1) { const t = s / cuts; line.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]); } }
  seed += 1;
  return paint(tube(line, line.map((_, n) => r * (0.45 + 0.95 * chance(n * 1.7 + seed * 3.1)) * (n === 0 || n === line.length - 1 ? 0.5 : 1)), 6), INK);
}
/** Ein Kasten mit gezeichneten Vorderkanten. */
export function crate(x: number, y: number, z: number, w: number, h: number, d: number, color: Tone, { soft = 2.2, r = 1.25, sides = true } = {}): Mesh[] {
  const [l, e, t, f] = [x - w / 2 + 1, x + w / 2 - 1, y + h - 0.6, z + d / 2 - 0.4];
  return [paint(block(x, y, z, w, h, d, soft), color), stroke([[l + 1, t, f], [e - 1, t, f]], r), ...(sides ? [stroke([[l, y + 2, f], [l, t, f]], r), stroke([[e, y + 2, f], [e, t, f]], r)] : [])];
}
export const many = <T,>(count: number, make: (n: number) => T): T[] => Array.from({ length: count }, (_, n) => make(n));

/** Was nicht steht, sondern hängt: an der Decke (`lid`) oder an der Rückwand (`hangs`). Von oben gesehen verschwindet es mit ihr, deshalb ist es nicht im Netz des Zimmers. */
export type Shell = "lid" | "hangs";
const SHELL = new WeakMap<Mesh, Shell>();
export const hull = (part: Shell, list: Mesh[]): Mesh[] => { for (const mesh of list) SHELL.set(mesh, part); return list; };
// --- Einzelnes ----------------------------------------------------------------------------------
/** Ein Blatt am Stiel: breit und leicht gewölbt. */
export function leaf(root: V3, yaw: number, high: number, reach: number, size: number, color: Tone, slim = 0.62): Mesh[] {
  const top: V3 = [root[0] + Math.sin(yaw) * reach, root[1] + high, root[2] + Math.cos(yaw) * reach], mid: V3 = [root[0] + Math.sin(yaw) * reach * 0.25, root[1] + high * 0.62, root[2] + Math.cos(yaw) * reach * 0.25];
  const blade = spun(ball([0, size * 0.5, 0], [size * slim, size * 0.78, 2.4], 14, 8), top, yaw, 0.75 + 0.4 * chance(yaw * 7), (chance(yaw * 3) - 0.5) * 0.7);
  return [paint(tube([root, mid, top], [2.2, 1.8, 1.5], 6), tone("#1f5a4c", "#123a33")), paint(blade, color)];
}
export const pot = (x: number, y: number, z: number, r: number, h: number, color: Tone) => paint(lathe(x, y, z, [[0, r * 0.72], [2, r * 0.78], [h * 0.8, r], [h * 0.82, r * 1.08], [h, r * 1.08], [h, r * 0.9], [h * 0.9, r * 0.88]]), color);
export const mug = (x: number, y: number, z: number, color: Tone): Mesh[] => [paint(lathe(x, y, z, [[0, 7], [1, 8], [17, 8.4], [18, 8], [17, 7], [6, 6.6]]), color), paint(tube([[x + 7.5, y + 14, z], [x + 14, y + 12, z], [x + 13.5, y + 6, z], [x + 7.5, y + 4, z]], [1.9, 1.9, 1.9, 1.9], 7), color)];
/** Eine Reihe Bücher, jedes etwas anders. */
export function books(x: number, y: number, z: number, count: number, colors: readonly Tone[], lean = false): Mesh[] {
  let at = x;
  return many(count, (n) => { const w = 7 + 7 * chance(n * 3.3 + x), h = 30 + 16 * chance(n * 5.1 + x), shape = block(0, 0, 0, w, h, 24, 1); at += w + 0.8; const last = lean && n === count - 1; return paint(spun(shape, [at - w / 2 + (last ? 6 : 0), y, z], 0, 0, last ? 0.24 : 0), colors[Math.floor(chance(n * 7.7 + x) * colors.length)]); });
}
/** So weit nach links darf ein Blatt: Dahinter kommt die Trennwand. */
export const INSIDE = -ROOM.half + 11;
/** Bürostuhl oder Gaming-Stuhl; er schaut nach +z. */
export function chair(at: V3, yaw: number, seat: number, color: Tone, accent: Tone, tall: boolean): Mesh[] {
  const put = (shape: Shape) => spun(shape, at, yaw), dark = tone("#2b2a3d", "#171624");
  return [
    ...many(5, (n) => { const a = (n / 5) * Math.PI * 2 + 0.3, [s, c] = [Math.sin(a), Math.cos(a)]; return [paint(put(tube([[0, 9, 0], [s * 20, 8, c * 20], [s * 34, 6, c * 34]], [3.6, 3, 2.4], 8)), dark), paint(put(ball([s * 35, 3.6, c * 35], [3.8, 3.8, 3.8], 10, 7)), dark)]; }).flat(),
    paint(put(pill([0, 8, 0], [0, seat - 6, 0], 3.4, 3.4, 10)), dark),
    paint(put(block(0, seat - 9, 2, 66, 12, 62, 4.6, 5)), color),
    ...(tall ? [
      paint(put(placed(block(0, 0, 0, 62, 112, 13, 5, 4.2), chain(move(0, seat + 2, -31), turn(-0.16, 0, 0)))), color),
      paint(put(placed(block(0, 0, 0, 20, 108, 14.6, 4, 4), chain(move(0, seat + 4, -31), turn(-0.16, 0, 0)))), accent),
      ...[-1, 1].flatMap((side) => [paint(put(placed(block(side * 31, 0, 3, 13, 62, 17, 5, 3.4), chain(move(0, seat + 8, -31), turn(-0.16, 0, side * -0.05)))), color), paint(put(block(side * 40, seat + 17, 0, 10, 5, 36, 2, 5)), dark), paint(put(pill([side * 38, seat - 4, -4], [side * 40, seat + 17, -4], 2.6, 2.6, 8)), dark)]),
    ] : [paint(put(placed(block(0, 0, 0, 60, 54, 8, 4, 4), chain(move(0, seat + 16, -32), turn(-0.1, 0, 0)))), color), paint(put(tube([[0, seat - 4, -20], [0, seat + 2, -34], [0, seat + 24, -35]], [3, 3, 3], 8)), dark)]),
  ];
}
/** Ein Kasten mit geraden Kanten, für alles, was flach an der Wand liegt. */
export const slab = (l: number, r: number, b: number, t: number, back: number, front: number): Shape => ({
  points: [[l, b, front], [r, b, front], [r, t, front], [l, t, front], [l, b, back], [r, b, back], [r, t, back], [l, t, back]],
  faces: [[0, 1, 2], [0, 2, 3], [5, 4, 7], [5, 7, 6], [4, 0, 3], [4, 3, 7], [1, 5, 6], [1, 6, 2], [3, 2, 6], [3, 6, 7], [4, 5, 1], [4, 1, 0]],
});
export const OAK = tone("#e6bd8a", "#c08f5c"), WHITE = tone("#ffffff", "#c9d8e6"), CREAM = tone("#fff7ea", "#dccbb8"), CORAL = tone("#ff6f52", "#d1452c"), INKY = tone("#2b2f45", "#191b2c"), GREEN = tone("#2f9e7e", "#1c6b57"), SUN = tone("#ffc94a", "#e09a1f"), ROSE = tone("#ff9fb2", "#dc6c86"), MINT = tone("#8fdcc0", "#5fb397"), SKY = tone("#4f9bd6", "#2f74b0");
/** Dieselben Dinge an einem anderen Platz. */
export function shift(x: number, z: number, meshes: readonly Mesh[], y = 0): Mesh[] {
  for (const { data } of meshes) for (let at = 0; at < data.length; at += STRIDE) { data[at] += x; data[at + 1] += y; data[at + 2] += z; }
  return [...meshes];
}
/** Ein weicher Teppich mit einer helleren Borte. */
export const rug = (x: number, z: number, a: number, b: number, round: number, color: Tone, rim: Tone): Mesh[] => [
  paint(loft([[0.4, a, b], [2.2, a - 2, b - 2]].map(([y, p, q]) => ring(44, [p, q], round, (u, v): V3 => [x + u, y, z - v]))), { ...rim, gloss: -1 }),
  paint(loft([[2.4, a - 13, b - 12], [3.2, a - 14, b - 13]].map(([y, p, q]) => ring(44, [p, q], round, (u, v): V3 => [x + u, y, z - v]))), { ...color, gloss: -1 }),
  // Die Kontur ist gezogen, nicht aufgeblasen: So flach, wie er ist, würde sie sonst durchscheinen.
  ...([[a - 1, b - 1, 2.5, 1.1], [a - 13.4, b - 12.4, 3.4, 0.7]] as const).map(([p, q, y, thick]) => { const edge = ring(44, [p, q], round, (u, v): V3 => [x + u, y, z - v]); return stroke([...edge, edge[0]], thick); }),
];
/** Ein Netz in Einheiten der Welt: hundert der Figur sind eine. */
export const toWorld = (mesh: Mesh): Mesh => { for (let at = 0; at < mesh.data.length; at += STRIDE) { mesh.data[at] /= 100; mesh.data[at + 1] /= 100; mesh.data[at + 2] /= 100; } return mesh; };
/** Dieselben Dinge an ihrem Platz: erst drehen, dann schieben. Gedreht werden auch die beiden Richtungen, in die jede Fläche zeigt. Mit `inGroup` in `lageplan.ts` rechnet man genauso. */
export function settled(meshes: readonly Mesh[], { x, z, yaw }: Stand): Mesh[] {
  const s = Math.sin(yaw), c = Math.cos(yaw);
  if (yaw) for (const { data } of meshes) for (let at = 0; at < data.length; at += STRIDE) for (const n of [at, at + 3, at + 6]) { const [a, b] = [data[n], data[n + 2]]; data[n] = c * a + s * b; data[n + 2] = c * b - s * a; }
  return shift(x * 100, z * 100, meshes);
}
/** Eine Möbelgruppe an dem Platz, den der Hausplan ihr gibt. */
export const group = (name: GroupName, meshes: readonly Mesh[]): Mesh[] => settled(meshes, GROUPS[name]);
/** Was steht und was hängt? Ohne Antwort steht es. */
export const shellOf = (mesh: Mesh): Shell | undefined => SHELL.get(mesh);
