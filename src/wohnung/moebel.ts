import { BRUSH, PAGES, SPOUT } from "@/figur3d/taetigkeit";
import { ball, join, loft, pill, ring, rgb, STRIDE, tone, tube, type Mesh, type Tone } from "@/figur3d/formen";
import { add, chain, move, point, turn, type M4, type V3 } from "@/figur3d/mathe";
import { paint } from "@/wohnung/farbe";
import { chance } from "@/wohnung/pinsel";
import { onLeaf, OPEN, PAGE } from "@/wohnung/blatt";

/**
 * Damons Wohnung, in seinen Massen gebaut: Er ist gut 200 Einheiten hoch. Vier
 * Zimmer liegen nebeneinander an einer Fensterfront. Jedes hat eine Farbfamilie;
 * Rot bleibt ihm vorbehalten. Alles besteht aus einfachen Körpern, dazu kommen
 * ein paar Tuschestriche auf den Kanten.
 */

export const ROOM = { half: 400, back: -500, high: 490, front: -40 };
export const ROOMS = { kueche: -800, heute: 0, arbeit: 800, gaming: 1600 } as const;
export type RoomName = keyof typeof ROOMS;

type Shape = Parameters<typeof paint>[0];
/** Leuchtet von selbst, egal wie dunkel es ist. */
const lit = (hex: string): Tone => ({ base: rgb(hex), dark: rgb(hex), gloss: -2 });
/** Ein Tuschestrich auf einer Kante: bekommt keine eigene Kontur. */
const INK: Tone = tone("#14131c", "#14131c", -1);

const placed = ({ points, faces }: Shape, m: M4): Shape => ({ points: points.map((at) => point(m, at)), faces });
const spun = (shape: Shape, at: V3, yaw: number, nod = 0, roll = 0) => placed(shape, chain(move(...at), turn(nod, yaw, roll)));

/** Ein Kasten mit weichen Kanten. `x` und `z` sind seine Mitte, `y` ist unten. */
const block = (x: number, y: number, z: number, w: number, h: number, d: number, soft = 2.2, corner = 11): Shape =>
  loft(([[0, soft], [soft, 0], [h - soft, 0], [h, soft]] as const).map(([up, inset]) => ring(Math.max(w, d) < 14 ? 12 : Math.max(w, d) < 60 ? 20 : 28, [w / 2 - inset, d / 2 - inset], corner, (a, b): V3 => [x + a, y + up, z - b])));
/** Rund um eine senkrechte Achse gedreht: Topf, Tasse, Lampe. Jede Zeile ist Höhe und Radius. */
const lathe = (x: number, y: number, z: number, rows: readonly (readonly [number, number])[], count = 24): Shape =>
  loft(rows.map(([up, r]) => ring(count, [r, r], 2, (a, b): V3 => [x + a, y + up, z - b])));

let seed = 1;
/** Ein lebendiger Strich durch diese Punkte: mal dicker, mal dünner. */
function stroke(points: readonly V3[], r = 1.25): Mesh {
  const line: V3[] = [];
  for (let n = 1; n < points.length; n += 1) { const [a, b] = [points[n - 1], points[n]], far = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), cuts = Math.max(2, Math.ceil(far / 26)); for (let s = n === 1 ? 0 : 1; s <= cuts; s += 1) { const t = s / cuts; line.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]); } }
  seed += 1;
  return paint(tube(line, line.map((_, n) => r * (0.45 + 0.95 * chance(n * 1.7 + seed * 3.1)) * (n === 0 || n === line.length - 1 ? 0.5 : 1)), 6), INK);
}
/** Ein Kasten mit gezeichneten Vorderkanten. */
function crate(x: number, y: number, z: number, w: number, h: number, d: number, color: Tone, { soft = 2.2, r = 1.25, sides = true } = {}): Mesh[] {
  const [l, e, t, f] = [x - w / 2 + 1, x + w / 2 - 1, y + h - 0.6, z + d / 2 - 0.4];
  return [paint(block(x, y, z, w, h, d, soft), color), stroke([[l + 1, t, f], [e - 1, t, f]], r), ...(sides ? [stroke([[l, y + 2, f], [l, t, f]], r), stroke([[e, y + 2, f], [e, t, f]], r)] : [])];
}
const many = <T,>(count: number, make: (n: number) => T): T[] => Array.from({ length: count }, (_, n) => make(n));

// --- Einzelnes ----------------------------------------------------------------------------------
/** Ein Blatt am Stiel: breit und leicht gewölbt. */
function leaf(root: V3, yaw: number, high: number, reach: number, size: number, color: Tone, slim = 0.62): Mesh[] {
  const top: V3 = [root[0] + Math.sin(yaw) * reach, root[1] + high, root[2] + Math.cos(yaw) * reach], mid: V3 = [root[0] + Math.sin(yaw) * reach * 0.25, root[1] + high * 0.62, root[2] + Math.cos(yaw) * reach * 0.25];
  const blade = spun(ball([0, size * 0.5, 0], [size * slim, size * 0.78, 2.4], 14, 8), top, yaw, 0.75 + 0.4 * chance(yaw * 7), (chance(yaw * 3) - 0.5) * 0.7);
  return [paint(tube([root, mid, top], [2.2, 1.8, 1.5], 6), tone("#1f5a4c", "#123a33")), paint(blade, color)];
}
const pot = (x: number, y: number, z: number, r: number, h: number, color: Tone) => paint(lathe(x, y, z, [[0, r * 0.72], [2, r * 0.78], [h * 0.8, r], [h * 0.82, r * 1.08], [h, r * 1.08], [h, r * 0.9], [h * 0.9, r * 0.88]]), color);
const mug = (x: number, y: number, z: number, color: Tone): Mesh[] => [paint(lathe(x, y, z, [[0, 7], [1, 8], [17, 8.4], [18, 8], [17, 7], [6, 6.6]]), color), paint(tube([[x + 7.5, y + 14, z], [x + 14, y + 12, z], [x + 13.5, y + 6, z], [x + 7.5, y + 4, z]], [1.9, 1.9, 1.9, 1.9], 7), color)];
/** Eine Reihe Bücher, jedes etwas anders. */
function books(x: number, y: number, z: number, count: number, colors: readonly Tone[], lean = false): Mesh[] {
  let at = x;
  return many(count, (n) => { const w = 7 + 7 * chance(n * 3.3 + x), h = 30 + 16 * chance(n * 5.1 + x), shape = block(0, 0, 0, w, h, 24, 1); at += w + 0.8; const last = lean && n === count - 1; return paint(spun(shape, [at - w / 2 + (last ? 6 : 0), y, z], 0, 0, last ? 0.24 : 0), colors[Math.floor(chance(n * 7.7 + x) * colors.length)]); });
}
/** So weit nach links darf ein Blatt: Dahinter kommt die Trennwand. */
const INSIDE = -ROOM.half + 11;
/** Hängelampe. */
const pendant = (x: number, z: number, y: number, color: Tone): Mesh[] => [paint(pill([x, y + 30, z], [x, ROOM.high, z], 1.1, 1.1, 6), INK), paint(lathe(x, y, z, [[0, 30], [3, 30.5], [16, 24], [28, 10], [33, 5], [34, 2]]), color), paint(ball([x, y + 2, z], [11, 9, 11], 16, 10), lit("#fff0b8"))];
/** Bürostuhl oder Gaming-Stuhl; er schaut nach +z. */
function chair(at: V3, yaw: number, seat: number, color: Tone, accent: Tone, tall: boolean): Mesh[] {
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
const slab = (l: number, r: number, b: number, t: number, back: number, front: number): Shape => ({
  points: [[l, b, front], [r, b, front], [r, t, front], [l, t, front], [l, b, back], [r, b, back], [r, t, back], [l, t, back]],
  faces: [[0, 1, 2], [0, 2, 3], [5, 4, 7], [5, 7, 6], [4, 0, 3], [4, 3, 7], [1, 5, 6], [1, 6, 2], [3, 2, 6], [3, 6, 7], [4, 5, 1], [4, 1, 0]],
});
/** Eine Wand aus einem Stück mit einem Loch für das Fenster (links, rechts, unten, oben): keine Nähte, in denen etwas durchblitzt. Dazu der Rahmen. */
function wallWithWindow(color: Tone, frame: Tone, [l, r, b, t]: readonly [number, number, number, number], bars: readonly number[]): Mesh[] {
  const { half, back, high } = ROOM, at = (x: number, y: number, z = back + 6): V3 => [x, y, z], xs = [-half, l, r, half], ys = [0, b, t, high], points: V3[] = [], faces: [number, number, number][] = [];
  const face = (...corners: V3[]) => { const n = points.push(...corners) - 4; faces.push([n, n + 1, n + 2], [n, n + 2, n + 3]); };
  for (let i = 0; i < 3; i += 1) for (let j = 0; j < 3; j += 1) if (i !== 1 || j !== 1) face(at(xs[i], ys[j]), at(xs[i + 1], ys[j]), at(xs[i + 1], ys[j + 1]), at(xs[i], ys[j + 1]));
  // Die Laibung: die vier Innenseiten des Lochs.
  const hole = [[l, b], [r, b], [r, t], [l, t]] as const, deep = back - 6;
  hole.forEach(([x, y], n) => { const [u, v] = hole[(n + 1) % 4]; face(at(x, y, deep), at(u, v, deep), at(u, v), at(x, y)); });
  return [
    paint({ points, faces }, { ...color, gloss: -1 }),
    // Der Rahmen liegt auf der Wand auf: Steckte er darin, fehlte ihm ein Stück der Kontur.
    ...[l, r, ...bars].map((x) => paint(block(x, b, back + 8.6, 8, t - b, 5, 1.2), frame)), paint(block((l + r) / 2, t - 4, back + 8.6, r - l + 8, 8, 5, 1.2), frame), paint(block((l + r) / 2, b - 5, back + 7, r - l + 18, 8, 30, 1.6), frame),
  ];
}
/** Die Hülle eines Zimmers. Von oben gesehen geht sie auf: Die Decke fällt weg, und Wände fahren herunter. Deshalb ist sie nicht im Netz des Zimmers. */
export type Shell = "lid" | "left" | "right" | "outer" | "cut";
const SHELL = new WeakMap<Mesh, Shell>();
const hull = (part: Shell, list: Mesh[]): Mesh[] => { for (const mesh of list) SHELL.set(mesh, part); return list; };
/** Trennwand zum Nachbarn: zu jedem Zimmer hin in dessen Farbe. */
const divider = (x: number, side: -1 | 1, color: Tone): Mesh[] => { const { back, front, high } = ROOM, deep = front - back; return hull(side < 0 ? "left" : "right", [paint(block(x - side * 3.5, 0, back + deep / 2, 7, high, deep, 0.5, 24), color), stroke([[x, 2, front + 1], [x, high, front + 1]], 1.8)]); };
const ceiling = (color: Tone): Mesh => { const mix = ([r, g, b]: readonly [number, number, number] | readonly number[], k: number) => [r * k, g * k, b * k] as const, beam: Tone = { base: mix(color.base, 0.9), dark: mix(color.dark, 0.86), gloss: -1 }, deep = 1250 - ROOM.back; return hull("lid", [join(paint(block(0, ROOM.high, (ROOM.back + 1250) / 2, ROOM.half * 2, 14, deep, 0.6, 24), color), ...[-300, -150, 0, 150, 300].map((x) => paint(block(x, ROOM.high - 11, (ROOM.back + 1250) / 2, 15, 12, deep, 0.8, 16), beam)))])[0]; };
/** Die Hauswand neben dem ersten und dem letzten Zimmer: Dahinter geht es nicht weiter. */
const outside = (side: -1 | 1, color: Tone): Mesh[] => hull("outer", [paint(block(side * (ROOM.half + 403), -20, ROOM.front - 8, 800, ROOM.high + 60, 12, 0.6, 24), color), ...[0, 1, 2].map((n) => stroke([[side * (ROOM.half + 12), 110 + n * 118, ROOM.front - 1.4], [side * (ROOM.half + 760), 110 + n * 118, ROOM.front - 1.4]], 0.8))]);
/** Nur von oben zu sehen: die Stirn des Bodens vorn und die Oberkante der Fensterwand, dort, wo die Wohnung aufgeschnitten ist. */
const cutaway = (edge: number): Mesh[] => { const cap = tone("#f4ede2", "#cbbfb4"); return hull("cut", [paint(block(0, -34, edge + 5, ROOM.half * 2, 34, 10, 0.5, 24), cap), stroke([[-ROOM.half, -0.5, edge + 10.4], [ROOM.half, -0.5, edge + 10.4]], 1.6), paint(block(0, ROOM.high - 2, ROOM.back - 4, ROOM.half * 2, 7, 22, 0.5, 24), cap)]); };

// --- Die Zimmer ------------------------------------------------------------------------------------
const OAK = tone("#e6bd8a", "#c08f5c"), WHITE = tone("#ffffff", "#c9d8e6"), CREAM = tone("#fff7ea", "#dccbb8"), CORAL = tone("#ff6f52", "#d1452c"), INKY = tone("#2b2f45", "#191b2c"), GREEN = tone("#2f9e7e", "#1c6b57"), SUN = tone("#ffc94a", "#e09a1f"), ROSE = tone("#ff9fb2", "#dc6c86"), MINT = tone("#8fdcc0", "#5fb397"), SKY = tone("#4f9bd6", "#2f74b0");
/** Dieselben Dinge an einem anderen Platz. */
function shift(x: number, z: number, meshes: readonly Mesh[], y = 0): Mesh[] {
  for (const { data } of meshes) for (let at = 0; at < data.length; at += STRIDE) { data[at] += x; data[at + 1] += y; data[at + 2] += z; }
  return [...meshes];
}
/** Ein weicher Teppich mit einer helleren Borte. */
const rug = (x: number, z: number, a: number, b: number, round: number, color: Tone, rim: Tone): Mesh[] => [
  paint(loft([[0.4, a, b], [2.2, a - 2, b - 2]].map(([y, p, q]) => ring(44, [p, q], round, (u, v): V3 => [x + u, y, z - v]))), { ...rim, gloss: -1 }),
  paint(loft([[2.4, a - 13, b - 12], [3.2, a - 14, b - 13]].map(([y, p, q]) => ring(44, [p, q], round, (u, v): V3 => [x + u, y, z - v]))), { ...color, gloss: -1 }),
  // Die Kontur ist gezogen, nicht aufgeblasen: So flach, wie er ist, würde sie sonst durchscheinen.
  ...([[a - 1, b - 1, 2.5, 1.1], [a - 13.4, b - 12.4, 3.4, 0.7]] as const).map(([p, q, y, thick]) => { const edge = ring(44, [p, q], round, (u, v): V3 => [x + u, y, z - v]); return stroke([...edge, edge[0]], thick); }),
];
/** Ein runder Hocker. */
const stool = (x: number, z: number, high: number, color: Tone): Mesh[] => [paint(lathe(x, high - 8, z, [[0, 22], [2, 25], [6, 25], [8, 22]]), color), ...many(3, (n) => paint(pill([x + Math.sin(n * 2.1 + 0.5) * 12, high - 7, z + Math.cos(n * 2.1 + 0.5) * 12], [x + Math.sin(n * 2.1 + 0.5) * 22, 0, z + Math.cos(n * 2.1 + 0.5) * 22], 2.3, 1.9, 7), OAK))];

/** Das Geländer draussen. Es geht vor dem Arbeitszimmer weiter, sonst hörte es mitten in dessen Fenster auf. */
const railing = (l: number, r: number, first: number, posts: number): Mesh[] => [paint(pill([l, 92, ROOM.back - 90], [r, 92, ROOM.back - 90], 2.6, 2.6, 8), INKY), ...many(posts, (n) => paint(pill([first + n * 48.5, 0, ROOM.back - 90], [first + n * 48.5, 92, ROOM.back - 90], 1.3, 1.3, 6), INKY))];

function today(): Mesh[] {
  const frame = tone("#3a5f86", "#274463"), { half, back, high } = ROOM, cloth = tone("#e9eff5", "#b4c8da"), sky = tone("#8fcbee", "#6db3de");
  return [
    // Fenster vom Boden bis unter die Decke
    ...[-half + 6, -134, 134, half - 6].map((x) => paint(block(x, 0, back, 9, high - 30, 13, 1.4), frame)), paint(block(0, 0, back, half * 2, 9, 18, 1.4), frame), paint(block(0, high - 38, back, half * 2, 38, 15, 1), tone("#7cc0ea", "#5aa7d8")), paint(block(0, 332, back, half * 2, 6, 10, 1.2), frame),
    ceiling(tone("#9ad4f3", "#7cc3ea")), ...divider(-half, -1, sky), ...divider(half, 1, sky),
    ...railing(-half - 70, half + 70, -half - 36.5, 19),
    // Sofa vor dem Fenster, niedrig, damit Köln zu sehen bleibt
    ...shift(-68, -74, [
      ...crate(-176, 6, -318, 216, 26, 92, cloth, { soft: 5, sides: false }), paint(block(-176, 28, -356, 214, 48, 24, 7, 5), cloth), ...[-1, 1].map((side) => paint(block(-176 + side * 103, 8, -316, 26, 46, 94, 7, 5), cloth)),
      paint(block(-177, 31, -306, 172, 13, 66, 5, 5), WHITE), paint(block(-229, 43, -308, 40, 12.5, 46, 5, 3.4), SUN), paint(spun(block(0, 0, 0, 38, 34, 12, 5, 3.4), [-112, 43, -328], -0.25, -0.25, -0.1), SKY),
    ]),
    // Sesselecke zum Lesen, darüber die Bogenlampe
    ...shift(56, -76, [paint(lathe(262, 0, -330, [[0, 26], [4, 26], [5, 24]]), INKY), paint(tube([[262, 4, -330], [266, 150, -332], [258, 262, -325], [224, 316, -306], [176, 318, -282], [150, 296, -268]], [2.2, 2.2, 2.2, 2.2, 2.2, 2.2], 8), INKY), paint(lathe(146, 258, -266, [[0, 29], [2, 29.5], [18, 25], [32, 13], [38, 4]]), SUN), paint(ball([146, 259, -266], [12, 9, 12], 14, 9), lit("#fff3c4"))]),
    ...armchair(READING_SEAT, READING_YAW, tone("#ff9a6b", "#d96a3d"), tone("#ffe3cf", "#e0b493")),
    // Anrichte unter dem Fenster: darauf stehen der Kalender, Bücher, eine Tasse
    ...crate(-22, 10, -462, 134, 40, 42, OAK, { r: 1.2 }), ...[-74, 30].map((x) => paint(block(x, 0, -462, 8, 11, 30, 1), INKY)), stroke([[-22, 13, -440.4], [-22, 47, -440.4]], 1), ...[-32, -12].map((x) => paint(ball([x, 31, -440], [2.4, 2.4, 2.4], 8, 6), INKY)), ...mug(32, 50, -452, CORAL),
    // Staffelei: Hier malt er Köln
    ...easel(),
    // Die grosse Pflanze in der Ecke, eine kleine daneben
    ...shift(PLANT[0] - 236, PLANT[2] + 392, [pot(236, 0, -392, 27, 46, WHITE), ...[[0.3, 124, 34, 46], [-0.8, 168, 26, 44], [2.6, 132, 22, 44], [2.0, 92, 40, 38], [0.9, 156, 14, 48], [0.9, 82, 46, 38], [-1.7, 182, 22, 42]].flatMap(([yaw, tall, reach, size]) => leaf([236, 40, -392], yaw, tall, reach, size, GREEN))]),
    pot(-370, 0, -462, 18, 32, ROSE), ...many(9, (n) => { const a = n * 2.4, out = 16 + 14 * chance(n + 4), up = 50 + 50 * chance(n * 3 + 1); return paint(tube([[-370, 30, -462], [-370 + Math.sin(a) * out * 0.3, 30 + up * 0.6, -462 + Math.cos(a) * out * 0.3], [Math.max(INSIDE, -370 + Math.sin(a) * out), 30 + up, -462 + Math.cos(a) * out]], [2.4, 5.5, 0.7], 8), n % 3 ? GREEN : tone("#4bbf97", "#2b8468")); }),
    ...rug(-6, -176, 214, 112, 2.3, tone("#ffe09a", "#e9bd66"), tone("#fff3d6", "#e6cf9c")),
  ];
}
/** Mitte unten der Leinwand, wohin sie schaut, wie gross sie ist. Gemalt wird auf z = 1, davor ist nichts als der Pinsel. */
export const EASEL: V3 = [-108, 0, -222], EASEL_YAW = -0.8, PICTURE = { low: 56, wide: 70, high: 86 };
function easel(): Mesh[] {
  const put = (shape: Shape) => spun(shape, EASEL, EASEL_YAW), { low, wide, high } = PICTURE;
  return [// Die Beine lehnen hinter der Platte nach hinten, unten tragen sie die Leiste. So kann kein Holz durch das Bild kommen.
    ...[-1, 1].map((s) => paint(put(pill([s * 10, low + high + 22, -15], [s * 34, 0, -7], 2.6, 2.2, 8)), OAK)), paint(put(pill([0, low + high + 20, -17], [0, 0, -46], 2.4, 2, 8)), OAK), paint(put(block(0, low - 5, -1, wide + 14, 5, 17, 1.2, 9)), OAK), paint(put(block(0, low, -3, wide + 3, high + 3, 5, 0.8, 18)), CREAM),
    // Farbtöpfe am Boden
    ...([[30, 26, SKY], [48, 14, SUN], [20, 44, CORAL]] as const).flatMap(([x, z, color]) => [paint(put(lathe(x, 0, z, [[0, 8], [1, 9], [14, 9], [15, 9.6], [16, 8]])), WHITE), paint(put(lathe(x, 14.6, z, [[0, 7.8], [0.6, 2]])), { ...color, gloss: -1 })])];
}
/** Ein Punkt auf der Leinwand, von 0 bis 1 von oben links, in Einheiten der Welt (ohne das Zimmer). */
export function onPicture(u: number, v: number, before = 3): V3 {
  const x = (u - 0.5) * PICTURE.wide, [s, c] = [Math.sin(EASEL_YAW), Math.cos(EASEL_YAW)];
  return [(EASEL[0] + x * c + before * s) / 100, (PICTURE.low + (1 - v) * PICTURE.high) / 100, (EASEL[2] - x * s + before * c) / 100];
}
/** Ein tiefer Sessel; er schaut nach +z. */
function armchair(at: V3, yaw: number, color: Tone, pillow: Tone): Mesh[] {
  const put = (shape: Shape) => spun(shape, at, yaw);
  return [paint(put(block(0, 9, 0, 92, 24, 78, 5, 5)), color), paint(put(placed(block(0, 0, 0, 84, 74, 18, 7, 4.4), chain(move(0, 26, -32), turn(-0.12, 0, 0)))), color), ...[-1, 1].map((side) => paint(put(block(side * 42, 9, 2, 18, 44, 80, 7, 4.4)), color)), paint(put(block(0, 31, 5, 64, 11, 62, 4.6, 5)), pillow), ...[[-34, 28], [34, 28], [-34, -28], [34, -28]].map(([x, z]) => paint(put(pill([x, 10, z], [x * 1.06, 0, z * 1.06], 3, 2.2, 8)), INKY))];
}
/** Die grosse Pflanze, die er giesst. */
export const PLANT: V3 = [330, 0, -192];
export const READING_SEAT: V3 = [198, 0, -336], READING_YAW = -0.34;

function office(): Mesh[] {
  const wall = tone("#b5e69f", "#86c673"), trim = tone("#1f6650", "#124236"), metal = tone("#3b9b78", "#256c53"), paper = tone("#fffdf6", "#dbdfcf"), side = tone("#9bda88", "#71b763"), back = ROOM.back;
  const desk = 62;
  return [
    ...wallWithWindow(wall, trim, [-370, -52, 104, 404], [-211]), ...railing(-ROOM.half, 0, -ROOM.half + 36.5, 8), ceiling(tone("#2f9a73", "#1f7355")), ...divider(-ROOM.half, -1, side), ...divider(ROOM.half, 1, side),
    ...rug(-112, -200, 214, 128, 2.6, tone("#ffd98f", "#e6b25b"), tone("#fff2d4", "#e2cc9c")),
    ...shift(OFFICE_SEAT[0] - 16, OFFICE_SEAT[2] + 250, [
      // Schreibtisch aus hellem Holz
      ...crate(6, desk + 2, -176, 296, 4, 104, OAK, { r: 1.5 }), paint(block(-108, 2, -178, 60, desk - 2, 90, 1.6), CORAL), ...[20, 37].map((y) => stroke([[-136, y, -132.6], [-80, y, -132.6]], 1)), ...many(3, (n) => stroke([[-113, 11 + n * 17, -132.2], [-103, 11 + n * 17, -132.2]], 1.7)),
      ...[[146, -132], [146, -220]].map(([x, z]) => paint(block(x, 0, z, 8, desk, 8, 1), OAK)),
      // Bildschirm von hinten, Tastatur, Maus
      paint(spun(block(0, 20, 0, 124, 74, 7, 2.6, 9), [-78, desk + 6, -182], Math.PI - 0.55), metal), paint(spun(block(0, 0, -6, 20, 40, 5, 1.6), [-78, desk + 6, -182], -0.55 + Math.PI), trim), paint(spun(block(0, 0, -4, 46, 3, 30, 1.2, 5), [-78, desk + 6, -182], -0.55), trim),
      paint(block(16, desk + 6, -203, 88, 4.4, 30, 1.4, 9), paper), ...many(3, (row) => many(9, (n) => paint(block(-19 + n * 8.8, desk + 10, -211 + row * 8, 6.8, 1.8, 6, 0.6, 7), (n * 3 + row) % 11 === 0 ? tone("#ff9d86", "#e0705a", -1) : tone("#e6efdf", "#a9c0a0", -1)))).flat(),
      paint(ball([80, desk + 8.4, -196], [7, 4, 10], 14, 8), paper), ...mug(116, desk + 6, -152, SKY), paint(block(70, desk + 6, -150, 34, 5, 26, 1), SUN), paint(block(72, desk + 11, -151, 29, 5, 23, 1), ROSE),
      // Lampe
      paint(lathe(-122, desk + 6, -176, [[0, 17], [4, 17], [5, 14]]), trim), paint(tube([[-122, desk + 9, -176], [-142, desk + 58, -182], [-142, desk + 62, -182]], [2.1, 2.1, 2.1], 8), trim), paint(tube([[-142, desk + 60, -182], [-96, desk + 100, -174]], [2.1, 2.1], 8), trim), paint(spun(lathe(0, -22, 0, [[0, 20], [2, 20.5], [16, 12], [24, 7], [26, 3]]), [-88, desk + 98, -172], 0, 0.15, 0.5), SUN),
      ...chair(OFFICE_SEAT_BUILT, 0, 44.5, SKY, SKY, false),
    ]),
    // Die Wochentafel: ein grosser Korkrahmen, die Woche selbst ist ein Bild
    ...crate(BOARD.x, BOARD.y - 9, back + 9, BOARD.wide + 20, BOARD.high + 18, 7, tone("#dcb98d", "#b98f60"), { soft: 1.2, r: 1.5 }),
    // Brett darüber: Bücher, Globus
    ...crate(BOARD.x, 388, back + 28, 300, 6, 44, OAK), ...books(BOARD.x - 140, 394, back + 28, 11, [trim, CORAL, paper, SUN, SKY, ROSE], true), paint(ball([BOARD.x + 62, 420, back + 28], [20, 20, 20], 20, 14), SKY), paint(ball([BOARD.x + 58, 424, back + 40], [9, 7, 9], 10, 8), GREEN), paint(lathe(BOARD.x + 62, 394, back + 28, [[0, 12], [3, 12], [7, 3]]), INKY), pot(BOARD.x + 116, 394, back + 28, 13, 20, WHITE), ...many(7, (n) => paint(tube([[BOARD.x + 116, 412, back + 28], [BOARD.x + 116 + Math.sin(n * 0.9) * 9, 426, back + 28 + Math.cos(n * 0.9) * 7], [BOARD.x + 116 + Math.sin(n * 0.9) * 21, 431, back + 28 + Math.cos(n * 0.9) * 15]], [2.6, 3.4, 0.7], 7), GREEN)),
    // Schrank darunter mit der Kaffeemaschine
    ...crate(256, 10, back + 38, 226, 58, 52, tone("#fff6e6", "#dfceb2"), { r: 1.3 }), ...[181, 256, 331].map((x) => stroke([[x, 14, back + 64.6], [x, 64, back + 64.6]], 1)), ...[172, 190, 322].map((x) => paint(ball([x, 42, back + 65], [2.6, 2.6, 2.6], 8, 6), INKY)), ...[150, 362].map((x) => paint(block(x, 0, back + 38, 8, 11, 36, 1), INKY)),
    ...crate(186, 68, back + 38, 40, 46, 34, CORAL, { soft: 4 }), paint(block(186, 72, back + 56, 26, 22, 4, 1), INKY), ...mug(184, 72, back + 62, WHITE), ...mug(222, 68, back + 44, SUN), ...books(300, 68, back + 38, 5, [SKY, ROSE, SUN, GREEN]),
    // Hohe Pflanze am Fenster
    pot(-366, 0, -440, 25, 48, SUN), ...many(9, (n) => { const a = n * 2.4, out = 22 + 20 * chance(n + 4), up = 110 + 100 * chance(n * 3 + 1); return paint(tube([[-366, 44, -440], [-366 + Math.sin(a) * out * 0.3, 44 + up * 0.6, -440 + Math.cos(a) * out * 0.3], [Math.max(INSIDE, -366 + Math.sin(a) * out), 44 + up, -440 + Math.cos(a) * out]], [3.4, 8.5, 0.8], 8), n % 3 ? GREEN : tone("#4bbf97", "#2b8468")); }),
    // Papierkorb, in dem schon etwas liegt
    paint(lathe(74, 0, -150, [[0, 15], [2, 17], [36, 21], [38, 21], [38, 18], [6, 14]]), SKY), paint(ball([72, 36, -150], [11, 9, 11], 9, 6), paper), paint(ball([82, 33, -144], [9, 8, 9], 8, 6), paper),
  ];
}
/** Die Mitte unten, Breite und Höhe der Woche an der Wand. */
export const BOARD = { x: 196, y: 168, z: ROOM.back + 14, wide: 300, high: 176 };

function gaming(): Mesh[] {
  const wall = tone("#5a46b8", "#44349a"), deep = tone("#33256f", "#241a54"), trim = tone("#241a54", "#181139"), cyan = lit("#4fe6ff"), pink = lit("#ff5fc0"), gold = lit("#ffd24a"), shelf = tone("#7a63d6", "#5843ad"), side = tone("#4c3aa6", "#392b85");
  const back = ROOM.back + 8, desk = 54;
  return [
    ...wallWithWindow(wall, trim, [128, 372, 66, 404], [250]), ceiling(deep), ...divider(-ROOM.half, -1, side), ...divider(ROOM.half, 1, side), ...outside(1, side),
    // Lichtleisten: an der Decke entlang und um das Fenster
    paint(pill([-390, 464, back + 3], [110, 464, back + 3], 3, 3, 8), cyan), paint(tube([[122, 72, back + 5], [122, 412, back + 5], [378, 412, back + 5], [378, 72, back + 5]], [2.4, 2.4, 2.4, 2.4], 8), pink),
    ...shift(-82, -70, [
      // Langer Tisch mit Lichtkante
      ...crate(-148, desk, -352, 300, 6, 104, deep, { r: 1.4 }), paint(pill([-294, desk - 1.5, -300], [-2, desk - 1.5, -300], 1.9, 1.9, 8), pink), paint(block(-270, 2, -352, 46, desk - 2, 92, 1.6), deep), paint(block(-22, 0, -318, 9, desk, 9, 1), deep), paint(block(-22, 0, -392, 9, desk, 9, 1), deep),
      // Fuss des breiten Bildschirms; der Schirm selbst ist ein Bild
      paint(block(-176, desk + 6, -376, 60, 3, 34, 1.2, 5), trim), paint(block(-176, desk + 6, -386, 12, 34, 6, 1.4), trim),
      paint(patchScreen(-176, desk + 30, -382, 194, 92, 15, -4), trim),
      // Tastatur und Maus
      paint(block(-184, desk + 6, -322, 96, 4, 28, 1.4, 9), trim), ...many(3, (row) => many(10, (n) => paint(block(-224 + n * 8.9, desk + 9.6, -329.5 + row * 7.6, 6.8, 1.6, 5.6, 0.5, 7), (n + row) % 4 === 0 ? pink : (n + row) % 3 === 0 ? cyan : tone("#6d59c9", "#4d3ca0", -1)))).flat(), paint(ball([-116, desk + 8, -318], [6.4, 4, 9.6], 14, 8), shelf),
      // Rechner mit drei Lüftern
      ...crate(-38, desk + 6, -362, 46, 94, 82, trim, { r: 1.2 }), ...[0, 1, 2].flatMap((n) => { const y = desk + 24 + n * 28; return [paint(tube(many(25, (s): V3 => [-38 + Math.cos(s / 24 * 6.2832) * 11, y + Math.sin(s / 24 * 6.2832) * 11, -320.4]), many(25, () => 1.9), 6, { start: false, end: false }), n === 1 ? pink : cyan), ...[0, 1, 2].map((k) => stroke([[-38, y, -320.2], [-38 + Math.cos(k * 2.09 + n) * 8.5, y + Math.sin(k * 2.09 + n) * 8.5, -320.2]], 1.5))]; }),
    ]),
    // Regal mit Spielen
    ...shift(-82, -70, [...crate(-170, 276, -402, 250, 6, 42, shelf), ...books(-286, 282, -402, 8, [tone("#ff8fd0", "#c95b9f"), tone("#57d9ef", "#2f9fb9"), trim, SUN], true), paint(block(-148, 282, -402, 44, 52, 26, 1.4), tone("#57d9ef", "#2f9fb9")), paint(block(-98, 282, -400, 30, 30, 26, 1.4), SUN), pot(-58, 282, -402, 12, 20, tone("#ff8fd0", "#c95b9f")), ...many(8, (n) => paint(pill([-58, 298, -402], [-58 + Math.sin(n * 0.8) * 19, 318 + 12 * chance(n), -402 + Math.cos(n * 0.8) * 13], 3.4, 0.7, 7), tone("#3fc79a", "#22806a")))]),
    // Leuchtschrift an der Wand: sein Blick, > und der Cursor
    ...shift(-20, 0, [paint(tube([[-46, 434, back + 6], [-16, 410, back + 6], [-46, 386, back + 6]], [3.4, 3.4, 3.4], 10), cyan), paint(tube([[4, 434, back + 6], [26, 434, back + 6], [26, 386, back + 6], [4, 386, back + 6], [4, 434, back + 6]], [3.2, 3.2, 3.2, 3.2, 3.2], 10), pink)]),
    // Der Spielautomat: eine Silhouette von der Seite, in die Breite gezogen
    ...arcade(ARCADE, ARCADE_YAW, tone("#ff7a59", "#d24a2e"), trim, cyan, pink, gold),
    // Ein Podest davor: So kommt er an Hebel und Knöpfe
    paint(spun(block(0, 0, 66, 66, 22, 44, 3, 9), ARCADE, ARCADE_YAW), shelf),
    // Teppich
    ...rug(-10, -186, 176, 112, 3, tone("#3f2f8c", "#2c2068"), deep), paint(tube(many(45, (n): V3 => { const a = (n / 44) * 6.2832; return [-10 + Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** (2 / 3) * 170, 3.4, -186 + Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** (2 / 3) * 106]; }), many(45, () => 1.5), 6, { start: false, end: false }), pink),
    // Sitzsack unter dem Fenster
    paint(loft([[0, 40], [6, 55], [20, 61], [36, 55], [44, 44], [48, 30], [47, 12]].map(([y, r], n) => ring(28, [r, r * 0.94], 2.2, (a, b): V3 => [BEANBAG[0] + a, y, BEANBAG[2] - b - n * 1.5]))), tone("#ff8fd0", "#c95b9f")), paint(loft([[0, 20], [14, 34], [34, 34], [54, 24], [66, 8]].map(([y, r]) => ring(24, [r, r * 0.55], 2.2, (a, b): V3 => [BEANBAG[0] + a, 22 + y, BEANBAG[2] - 34 - b - y * 0.1]))), tone("#ff8fd0", "#c95b9f")),
    // Matte und Hanteln
    paint(block(208, 0.4, -112, 190, 3, 84, 1, 9), MINT),
    ...chair(GAMING_SEAT, GAMING_YAW, 37, tone("#3a2c86", "#271c60"), tone("#57d9ef", "#2f9fb9"), true),
  ];
}
/** Der Automat steht quer: So sieht man ihn von der Seite, und wer davor steht, auch. */
export const ARCADE: V3 = [38, 0, -412], ARCADE_YAW = 1.9;
/** Ein Punkt am Automaten, von seiner Mitte aus. */
export const atArcade = (x: number, y: number, z: number): V3 => add(point(turn(0, ARCADE_YAW, 0), [x, y, z]), ARCADE);
export const BEANBAG: V3 = [290, 0, -344];
function arcade(at: V3, yaw: number, body: Tone, dark: Tone, cyan: Tone, pink: Tone, gold: Tone): Mesh[] {
  const put = (shape: Shape) => spun(shape, at, yaw);
  return [
    paint(put(block(0, 0, -6, 92, 84, 70, 3, 9)), body), paint(put(block(0, 84, -18, 92, 112, 46, 3, 9)), body), ...[-1, 1].flatMap((side) => [paint(put(block(side * 46, 0, -2, 6, 100, 80, 2, 9)), dark), paint(put(block(side * 46, 96, -17, 6, 108, 50, 2, 9)), dark)]),
    paint(put(block(0, 178, 2, 86, 24, 22, 2, 9)), gold), paint(put(placed(block(0, 0, 0, 74, 58, 3, 1, 14), chain(move(0, 112, 6), turn(-0.16, 0, 0)))), INKY),
    // Auf dem Schirm: kleine Klötze
    ...([[-22, 42, pink], [-10, 42, pink], [2, 42, pink], [14, 42, pink], [26, 42, pink], [-16, 32, cyan], [8, 32, cyan], [20, 32, cyan], [-4, 8, gold], [-4, 20, gold]] as const).map(([x, y, color]) => paint(put(placed(block(x, y, 0, 8, 6, 2, 0.4, 12), chain(move(0, 112, 8.4), turn(-0.16, 0, 0)))), color)),
    paint(put(placed(block(0, 0, 0, 86, 6, 34, 1.6, 9), chain(move(0, 88, 22), turn(0.2, 0, 0)))), dark), paint(put(pill([-22, 94, 20], [-22, 106, 20], 1.8, 1.8, 8)), INKY), paint(put(ball([-22, 109, 20], [5, 5, 5], 12, 8)), pink), ...[[8, cyan], [20, gold], [32, pink]].map(([x, color]) => paint(put(ball([x as number, 94, 22], [4.4, 2.6, 4.4], 10, 6)), color as Tone)),
    // Auf der Seite, die man sieht: sein Blick
    paint(put(tube([[-50.4, 158, -33], [-50.4, 143, -18], [-50.4, 128, -33]], [3, 3, 3], 8)), cyan), paint(put(block(-50, 128, -7, 2, 30, 9, 0.6, 9)), pink), paint(put(block(-50, 62, -2, 2, 7, 66, 0.6, 9)), gold),
    paint(put(block(0, 22, 29.4, 30, 36, 2, 0.6, 9)), dark), ...[-6, 8].map((x) => paint(put(block(x, 36, 30.6, 2.4, 10, 1, 0.3, 9)), { ...pink, gloss: -1 })),
  ];
}
/** Der gebogene Rahmen des breiten Bildschirms. */
function patchScreen(x: number, y: number, z: number, w: number, h: number, curve: number, thick: number): Shape {
  const cols = 14, at = (u: number, v: number, off: number): V3 => [x + u * (w / 2 + 4), y - 4 + v * (h + 8), z + curve * u * u + off];
  const rows = [[0, 0], [1, 0], [1, thick * 2], [0, thick * 2]] as const, points: V3[] = [], faces: [number, number, number][] = [];
  for (let c = 0; c <= cols; c += 1) for (const [v, off] of rows) points.push(at((c / cols) * 2 - 1, v, off));
  for (let c = 0; c < cols; c += 1) for (let k = 0; k < 4; k += 1) { const a = c * 4 + k, b = c * 4 + ((k + 1) % 4), d = a + 4, e = b + 4; faces.push([a, e, b], [a, d, e]); }
  faces.push([0, 1, 2], [0, 2, 3]); const l = cols * 4; faces.push([l, l + 2, l + 1], [l, l + 3, l + 2]);
  return { points, faces };
}
export const OFFICE_SEAT: V3 = [-104, 0, -286], OFFICE_SEAT_BUILT: V3 = [16, 0, -250];
/** Wo der Spielstuhl steht und wohin er schaut. */
export const GAMING_SEAT: V3 = [-24, 0, -190], GAMING_YAW = -0.3;
/** Der Schirm im Gaming-Zimmer: Mitte unten, Breite, Höhe, Wölbung (in Einheiten der Figur). */
export const SCREEN = { x: -258, y: 84, z: -451, wide: 194, high: 92, bend: -15 };

/** Das Küchenfenster: links, rechts, unten, oben. Die Fensterbank ragt unten 5 tief und an den Seiten 9 weit vor. */
const SINK_WINDOW = [-372, -150, 142, 404] as const;
/**
 * Der Fliesenspiegel läuft unter der Fensterbank durch und rechts am Rahmen hinauf
 * bis unter das Regal. Das Raster fängt am Rahmen an: Drei Reihen passen genau
 * zwischen Platte und Fensterbank, zehn Spalten zwischen Rahmen und Kühlschrank.
 */
export const TILES = { left: -ROOM.half + 7, from: SINK_WINDOW[1] + 4, right: 80, low: 72, sill: SINK_WINDOW[2] - 5, rows: 7, front: ROOM.back + 8.5 };
/** Gerade so vor der Wand, dass beide Flächen sich nicht in die Quere kommen. */
const WALL = ROOM.back + 6.1;
function tiles(colors: readonly Tone[]): Mesh[] {
  const { left, from, right, low, sill, rows, front } = TILES, w = (right - from) / 10, h = (sill - low) / 3, top = low + rows * h, face = front + 0.45, clay = tone("#fffaf0", "#ecd9bd");
  const columns = many(Math.ceil((right - left) / w) - 1, (n) => right - (n + 1) * w);
  return [
    // Zwei Platten; die Naht zwischen ihnen liegt unter einer Fuge. Oben stecken sie in der Fensterbank und hinter dem Rahmen.
    paint(slab(left - 2, from, low - 2, sill + 1, WALL, front), clay), paint(slab(from, right, low - 2, top, WALL, front), clay),
    ...many(rows - 1, (n) => { const y = low + (n + 1) * h; return stroke([[n < 2 ? left : from + 2, y, face], [right - 1, y, face]], 0.55); }),
    ...columns.map((x) => stroke([[x, low + 1, face], [x, x < from + 1 ? sill : top - 1, face]], 0.5)),
    ...([[1, 4, 2], [3, 1, 0], [5, 5, 1], [8, 3, 2], [7, 1, 1], [-2, 2, 1], [-9, 1, 0], [-6, 0, 2]] as const).map(([c, r, kind]) => paint(slab(from + c * w + 1.1, from + (c + 1) * w - 1.1, low + r * h + 1.1, low + (r + 1) * h - 1.1, front - 1, front + 0.9), { ...colors[kind], gloss: -1 })),
  ];
}
function kitchen(): Mesh[] {
  const wall = tone("#ffcb8a", "#f7ab5c"), trim = tone("#8a4b2c", "#5f311c"), front = tone("#fff3e0", "#e3c39c"), steel = tone("#dfe7ec", "#a9b8c4"), side = tone("#ffbd78", "#f2a052"), ceil = tone("#ff9d57", "#ec7f38"), teal = tone("#4fb3a5", "#2f7f74");
  const top = 66, face = -326.6, inside = tone("#eefaff", "#c5e2ee", -1), { x: fx, left, right, front: fz } = FRIDGE;
  return [
    ...wallWithWindow(wall, trim, SINK_WINDOW, [-261]), ceiling(ceil), ...divider(-ROOM.half, -1, side), ...divider(ROOM.half, 1, side), ...outside(-1, side),
    ...tiles([ROSE, teal, SUN]),
    ...shift(-85, -70, [
      // Zeile mit Holzplatte
      paint(block(-70, 6, -374, 462, top - 8, 96, 1.4), front), ...crate(-70, top, -372, 470, 6, 104, OAK, { r: 1.5 }), paint(block(-70, 0, -380, 454, 7, 84, 1), trim), ...[-208, -116, -24, 68].map((x) => stroke([[x, 9, face], [x, top - 3, face]], 1)), ...[-190, -134, -6, 50, 88].map((x) => paint(pill([x, 44, face + 2.4], [x, 56, face + 2.4], 1.9, 1.9, 8), trim)),
      // Spüle unter dem Fenster, daneben Kräuter
      paint(block(-190, top + 3.4, -368, 92, 3.4, 60, 1, 6), steel), paint(tube([[-190, top + 6, -402], [-190, top + 46, -402], [-190, top + 54, -392], [-190, top + 48, -380]], [2.6, 2.6, 2.6, 2.4], 9), steel), ...[-272, -112].flatMap((x, k) => [pot(x, top + 6, -396, 12, 18, k ? SUN : ROSE), ...many(8, (n) => paint(ball([x + Math.sin(n * 2.4) * 10, top + 30 + 11 * chance(n + k), -396 + Math.cos(n * 2.4) * 8], [7, 6, 6], 10, 7), GREEN))]),
      // Herd, Topf, Kessel
      paint(block(14, top + 5.4, -368, 92, 2, 72, 0.8, 8), INKY), paint(lathe(-10, top + 7.4, -386, [[0, 13], [3, 16], [14, 14], [21, 9], [24, 4], [27, 3], [29, 1]]), teal), paint(tube([[-20, top + 24, -386], [-15, top + 39, -386], [-5, top + 39, -386], [0, top + 24, -386]], [1.5, 1.5, 1.5, 1.5], 7), INKY),
      paint(lathe(32, top + 7.4, -355, [[0, 20], [2, 23], [24, 24], [27, 25], [27, 21.5], [20, 21]]), CORAL), paint(lathe(32, top + 26, -355, [[0, 21.5], [1, 3]]), tone("#ffb24a", "#e0872a", -1)), ...[-1, 1].map((s) => paint(tube([[32 + s * 23, top + 28, -359], [32 + s * 31, top + 28, -355], [32 + s * 23, top + 28, -351]], [2, 2, 2], 7), INKY)),
      // Obstschale
      paint(lathe(112, top + 6, -366, [[0, 12], [2, 14], [10, 26], [14, 29], [14, 27], [6, 18]]), WHITE), ...[[104, 18, -366, 0], [119, 18, -370, 1], [113, 20, -358, 2], [111, 29, -366, 0]].map(([x, y, z, kind]) => paint(ball([x, top + y, z], [9, 8.6, 9], 14, 10), kind === 0 ? SUN : kind === 1 ? tone("#7fc25b", "#54903a") : tone("#ff9a4d", "#dd6d22"))),
      // Regal mit Tassen und Gläsern
      ...crate(56, 242, -403, 214, 6, 42, OAK), ...mug(-34, 248, -402, WHITE), ...mug(-6, 248, -402, teal), ...mug(22, 248, -402, ROSE), ...[55, 80, 105].flatMap((x, n) => [paint(lathe(x, 248, -402, [[0, 9], [1, 10.5], [26, 10.5], [29, 8.5]]), tone(["#ffe3b8", "#ffb7a0", "#d5f0c0"][n], ["#e9bd84", "#e28968", "#a5c98f"][n])), paint(lathe(x, 277, -402, [[0, 8.6], [5, 8.6], [6, 7]]), trim)]), pot(138, 248, -402, 13, 20, SUN), ...many(9, (n) => paint(ball([138 + Math.sin(n * 2.4) * 10, 272 + 9 * chance(n), -402 + Math.cos(n * 2.4) * 8], [7, 6, 6], 10, 7), GREEN)),
    ]),
    // Tritt vor dem Herd: Er ist zu klein für die Platte
    ...crate(-110, 0, -366, 64, 26, 42, SUN, { soft: 3 }),
    // Kühlschrank: oben zu, da hängt der Zettel; unten ein offenes Fach, an dessen Griff er kommt. Die Tür davor ist ein eigenes Teil
    paint(block(fx, 149, fz - 46, right - left, 155, 116, 7, 7), teal), paint(block(fx, 3, fz - 52, right - left, 9, 104, 3, 7), teal), ...[left + 6, right - 6].map((x) => paint(block(x, 4, fz - 52, 12, 146, 102, 2, 8), teal)), paint(block(fx, 4, fz - 97, right - left - 16, 146, 8, 1, 9), inside),
    ...[11, 59, 105].map((y) => paint(block(fx, y, fz - 50, right - left - 24, 3, 88, 0.6, 9), tone("#ffffff", "#bcd8e4"))), paint(pill([left + 15, 170, fz + 16], [left + 15, 198, fz + 16], 2.7, 2.7, 9), steel),
    paint(block(fx - 32, 14, fz - 40, 20, 36, 20, 1.2), WHITE), paint(block(fx - 32, 31, fz - 29.6, 18, 12, 1, 0.3), SKY), paint(lathe(fx - 6, 14, fz - 40, [[0, 9], [24, 9], [32, 4], [42, 4]]), GREEN), ...[18, 35, 27].map((x, n) => paint(ball([fx + x, 23 + (n === 2 ? 13 : 0), fz - 36], [9, 8.6, 9], 12, 8), n ? CORAL : tone("#7fc25b", "#54903a"))),
    paint(placed(block(0, 0, 0, 40, 18, 26, 1.4, 3), move(fx - 22, 62, fz - 40)), SUN), paint(lathe(fx + 22, 62, fz - 40, [[0, 15], [22, 17], [24, 15]]), ROSE), paint(lathe(fx - 10, 108, fz - 40, [[0, 22], [10, 30], [12, 28]]), WHITE), paint(ball([fx - 10, 123, fz - 40], [20, 12, 18], 14, 8), GREEN),
    // Kleiner Esstisch mit zwei Hockern
    paint(lathe(DINNER[0], 54, DINNER[2] + 74, [[0, 50], [1, 53], [5, 53], [6, 50]]), WHITE), paint(pill([DINNER[0], 4, DINNER[2] + 74], [DINNER[0], 55, DINNER[2] + 74], 4, 4, 10), INKY), paint(lathe(DINNER[0], 0, DINNER[2] + 74, [[0, 28], [3, 27], [6, 6]]), INKY), ...stool(DINNER[0], DINNER[2], 38, CORAL), ...stool(DINNER[0] - 78, DINNER[2] + 96, 38, teal),
    paint(lathe(DINNER[0] + 26, 60, DINNER[2] + 66, [[0, 8], [14, 11], [20, 7], [24, 7]]), SKY), ...many(5, (n) => [paint(pill([DINNER[0] + 26, 78, DINNER[2] + 66], [DINNER[0] + 26 + Math.sin(n * 1.3) * 12, 104 + 8 * chance(n), DINNER[2] + 66 + Math.cos(n * 1.3) * 9], 1, 1, 6), GREEN), paint(ball([DINNER[0] + 26 + Math.sin(n * 1.3) * 12, 106 + 8 * chance(n), DINNER[2] + 66 + Math.cos(n * 1.3) * 9], [6, 6, 6], 10, 7), n % 2 ? ROSE : SUN)]).flat(),
    ...pendant(DINNER[0], DINNER[2] + 74, 300, CORAL), ...pendant(-82, -330, 340, teal), ...pendant(22, -330, 340, teal),
    ...rug(-60, -176, 190, 84, 3.2, tone("#ffb59c", "#e38568"), tone("#fff0dc", "#e5c7a2")),
    // Einkaufskorb am Boden
    paint(loft([[0, 34, 22], [2, 36, 24], [32, 42, 28], [35, 43, 29], [35, 39, 25], [8, 33, 21]].map(([y, a, b]) => ring(30, [a, b], 3.4, (p, q): V3 => [BASKET[0] + p, y, BASKET[2] - q]))), tone("#e8b56f", "#bd8443")), paint(tube([[BASKET[0] - 38, 32, BASKET[2]], [BASKET[0] - 31, 62, BASKET[2]], [BASKET[0], 74, BASKET[2]], [BASKET[0] + 31, 62, BASKET[2]], [BASKET[0] + 38, 32, BASKET[2]]], [2.6, 2.6, 2.6, 2.6, 2.6], 8), tone("#c98f4d", "#935f2a")),
  ];
}
export const BASKET: V3 = [-296, 0, -262], DINNER: V3 = [290, 0, -300];
export const FRIDGE = { x: 151, left: 88, right: 214, front: -386, /** Wo die Tür anfängt, und wie hoch sie ist. */ foot: 12, high: 135 };
/** Die Kühlschranktür, um ihr Scharnier gebaut: rechts hängt sie, links ist der Griff. */
export const fridgeDoor = (): Mesh => join(paint(block(-62, 0, 6, 126, FRIDGE.high, 12, 4, 9), tone("#4fb3a5", "#2f7f74")), paint(pill([-112, 62, 16], [-112, 94, 16], 2.7, 2.7, 9), tone("#dfe7ec", "#a9b8c4")), paint(block(-62, 14, -2.5, 96, 20, 9, 1.4, 7), WHITE));

/** Was er anfasst, vom Zimmer aus: der Topf auf dem Herd (Mitte des Rands), Hebel und Knöpfe am Automaten, der Griff am Kühlschrank, die Schirmmitte über dem Tisch. */
export const POT: V3 = [-53, 100, -425], POT_ROOM = 15;
export const LEVER = atArcade(-22, 109, 20), KNOBS = atArcade(20, 97, 22);
export const HANDLE: V3 = [-112, 78, 19];

// --- Was er in die Hand nimmt, jeweils um den Griff gebaut ----------------------------------------------
/** Was er beim Spielen in den Händen hält, um seine eigene Mitte gebaut. */
export function controller(): Mesh {
  const shell = tone("#f4f6ff", "#b9bfe6"), dark = tone("#2b2a3d", "#171624");
  return join(
    paint(placed(block(0, -4, 0, 30, 8, 16, 3, 3.4), turn(0.5, 0, 0)), shell),
    ...[-1, 1].flatMap((side) => [paint(tube([[side * 11, 0, 1], [side * 15, -1.5, 3], [side * 17, -6, 8]], [5.4, 5, 3.8], 12), shell), paint(pill([side * 7, 4, 0], [side * 7, 7.4, -1], 1.6, 2.6, 10), dark)]),
    paint(ball([12.5, 5.2, -2.5], [1.5, 1.2, 1.5], 8, 6), lit("#ff5fc0")), paint(ball([15.4, 4.6, 0], [1.5, 1.2, 1.5], 8, 6), lit("#4fe6ff")), paint(placed(block(-13.5, 3.8, -2.4, 5.4, 1.6, 1.8, 0.4), turn(0.3, 0, 0)), dark), paint(placed(block(-13.5, 3.8, -2.4, 1.8, 1.6, 5.4, 0.4), turn(0.3, 0, 0)), dark),
  );
}
function dumbbell(): Mesh { const dark = tone("#3d3a63", "#26233f"); return join(paint(pill([-15, 0, 0], [15, 0, 0], 2.6, 2.6, 10), tone("#dfe7ec", "#a9b8c4")), ...[-1, 1].flatMap((s) => [paint(spun(lathe(0, 0, 0, [[0, 9], [1, 10.5], [7, 10.5], [8, 9]], 18), [s * 11, 0, 0], 0, 0, -s * Math.PI / 2), dark), paint(spun(lathe(0, 0, 0, [[0, 6], [1, 7.5], [5, 7.5], [6, 6]], 16), [s * 19, 0, 0], 0, 0, -s * Math.PI / 2), CORAL)])); }
/** Ein Stück dickes Papier, gebogen wie eine Seite der Zeitung und knapp dahinter. */
function bent(side: -1 | 1): Shape {
  const [cols, rows] = [8, 7], points: V3[] = [], faces: [number, number, number][] = [], place = (layer: number, col: number, row: number) => layer * (cols + 1) * (rows + 1) + row * (cols + 1) + col, four = (a: number, b: number, c: number, d: number) => void (side > 0 ? faces.push([a, b, c], [a, c, d]) : faces.push([a, c, b], [a, d, c]));
  for (const back of [1.4, 2.3]) for (let row = 0; row <= rows; row += 1) for (let col = 0; col <= cols; col += 1) { const { at, facing } = onLeaf(OPEN, side, (col / cols) * 1.022, (row / rows) * 1.005 - 0.018); points.push([at[0] - facing[0] * back, at[1] - facing[1] * back, at[2] - facing[2] * back]); }
  for (let row = 0; row < rows; row += 1) for (let col = 0; col < cols; col += 1) { four(place(0, col, row), place(0, col + 1, row), place(0, col + 1, row + 1), place(0, col, row + 1)); four(place(1, col, row), place(1, col, row + 1), place(1, col + 1, row + 1), place(1, col + 1, row)); }
  for (let col = 0; col < cols; col += 1) { four(place(1, col, 0), place(1, col + 1, 0), place(0, col + 1, 0), place(0, col, 0)); four(place(0, col, rows), place(0, col + 1, rows), place(1, col + 1, rows), place(1, col, rows)); }
  for (let row = 0; row < rows; row += 1) { four(place(0, cols, row), place(1, cols, row), place(1, cols, row + 1), place(0, cols, row + 1)); four(place(1, 0, row), place(0, 0, row), place(0, 0, row + 1), place(1, 0, row + 1)); }
  return { points, faces };
}
const print = PAGES.buch, NEWS = tone("#f4f0e4", "#cfc8b4");
export const HELD = {
  controller, hantel: dumbbell,
  /** Aufgeschlagen, die Mitte im Ursprung, die Seiten schauen zu ihm (-z). Gebaut nach `PAGES`. */
  buch: () => join(...[-1, 1].flatMap((s) => [
    paint(placed(block((s * print.wide) / 4, -print.high / 2, 0.4, print.wide / 2 + 0.6, print.high + 1.4, 1.8, 0.6, 9), turn(0, s * 0.1, 0)), SKY), paint(placed(block((s * print.wide) / 4, -print.high / 2 + 0.8, -1.5, print.wide / 2 - 1, print.high - 1, 2.4, 0.5, 9), turn(0, s * 0.1, 0)), CREAM),
    ...many(5, (n) => stroke([[s * 5, 11 - n * 5.2, -3.1 - 0.4 * Math.sign(s) * s], [s * 22, 11 - n * 5.2, -4.6]], 0.35)),
  ])),
  buchblatt: () => paint(block(print.wide / 4, -print.high / 2 + 1, 0, print.wide / 2 - 1, print.high - 2, 0.5, 0.2, 9), CREAM),
  /** Zusammengeklappt: der Falz bei x = 0, die Titelseite schaut nach +z. So liegt sie auf dem Sofa. */
  zeitung: () => join(paint(block(PAGE.wide / 2, -PAGE.high / 2, -1.1, PAGE.wide, PAGE.high, 2.2, 0.5, 14), NEWS), stroke([[5, 22, 0.2], [34, 22, 0.2]], 1.9), stroke([[4, 16, 0.2], [42, 16, 0.2]], 0.7), stroke([[5, 9, 0.2], [30, 9, 0.2]], 1.3), ...many(6, (n) => stroke([[5, 1 - n * 5, 0.2], [n % 2 ? 40 : 37, 1 - n * 5, 0.2]], 0.35))),
  /** Die inneren Seiten der aufgeschlagenen Zeitung: Sie schauen ringsum ein wenig heraus. Gebogen wie `OPEN`, der Ursprung ist unten am Falz. */
  zeitungblatt: () => join(...([-1, 1] as const).map((side) => paint(bent(side), NEWS))),
  becher: () => join(...shift(0, 0, mug(0, -9, 0, tone("#eafaf6", "#8fc9bd")))),
  /** Der Henkel im Ursprung, die Spitze der Tülle bei `SPOUT`. */
  kanne: () => { const tin = tone("#4f9bd6", "#2f74b0"), dark = tone("#2f74b0", "#1f5488"); return join(paint(lathe(0, -36, 9, [[0, 14], [2, 15.5], [22, 13.5], [24, 11.5]]), tin), paint(tube([[0, -28, 22], [0, -18, 36], [0, -6, 47], SPOUT], [4, 3.2, 2.6, 2.6], 10), tin), paint(spun(lathe(0, 0, 0, [[0, 2.6], [4, 5.4], [5, 5.4]], 14), SPOUT, 0, 0.9, 0), dark), paint(tube([[0, -14, 22], [0, -3, 15], [0, 0, 4], [0, -2, -6], [0, -14, -6], [0, -26, -5]], [2, 2.2, 2.4, 2.4, 2.2, 2], 9), dark)); },
  /** Der Pinsel liegt längs der z-Achse: Die Spitze ist bei `BRUSH`, gehalten wird er im Ursprung. */
  pinsel: () => join(paint(pill([0, 0, -20], [0, 0, BRUSH - 15], 1.3, 1.9, 9), OAK), paint(pill([0, 0, BRUSH - 16], [0, 0, BRUSH - 12], 2.3, 2.5, 10), tone("#dfe7ec", "#a9b8c4")), paint(tube([[0, 0, BRUSH - 12.5], [0, 0, BRUSH - 9], [0, 0, BRUSH - 5], [0, 0, BRUSH]], [2.6, 3.3, 2.6, 0.5], 12), SKY)),
  /** Die Palette liegt auf seiner Hand, die Farben oben. */
  palette: () => join(paint(loft([[-0.9, 18, 13], [0, 19, 14], [0.9, 18.4, 13.4]].map(([y, a, b]) => ring(30, [a, b], 2.1, (u, v): V3 => [u, y, v]))), OAK), ...([[-11, 5, SKY], [-4, 9, SUN], [5, 9, CORAL], [12, 4, WHITE], [-12, -4, GREEN]] as const).map(([x, z, color]) => paint(ball([x, 1.3, z], [3.4, 1.2, 3], 10, 6), { ...color, gloss: -1 }))),
  /** Der Kochlöffel ist nach unten gebaut, gehalten im Ursprung. */
  kelle: () => join(paint(pill([0, 16, 0], [0, -36, 0], 1.9, 1.7, 8), OAK), paint(ball([0, -40, 0], [6, 5, 4], 12, 8), OAK)),
} as const satisfies Record<string, () => Mesh>;

/** Fenster in der Rückwand: links, rechts, unten, oben. Durch sie fällt die Sonne. */
export const WINDOWS: readonly (readonly [number, number, number, number])[] = [
  ...([[-389, -139], [-129, 129], [139, 389]] as const).flatMap(([l, r]) => [[l, r, 9, 332], [l, r, 338, 452]] as const),
  [800 - 366, 800 - 215, 108, 400], [800 - 207, 800 - 56, 108, 400], [1600 + 132, 1600 + 246, 70, 400], [1600 + 254, 1600 + 368, 70, 400], [-800 - 368, -800 - 265, 146, 400], [-800 - 257, -800 - 154, 146, 400],
];
/** Worum er herumgehen muss: links, rechts, hinten, vorn, im Zimmer gemessen. */
export const SOLID: Record<RoomName, readonly (readonly [number, number, number, number])[]> = {
  kueche: [[-400, 90, -500, -392], [84, 218, -500, -380], [DINNER[0] - 46, DINNER[0] + 46, DINNER[2] + 30, DINNER[2] + 118], [DINNER[0] - 22, DINNER[0] + 22, DINNER[2] - 22, DINNER[2] + 22], [DINNER[0] - 98, DINNER[0] - 58, DINNER[2] + 76, DINNER[2] + 116], [-118, -50, -380, -336], [BASKET[0] - 42, BASKET[0] + 42, BASKET[2] - 28, BASKET[2] + 28]],
  heute: [[-376, -116, -500, -342], [-90, 48, -500, -440], [READING_SEAT[0] - 52, READING_SEAT[0] + 52, READING_SEAT[2] - 50, READING_SEAT[2] + 44], [PLANT[0] - 28, PLANT[0] + 28, PLANT[2] - 28, PLANT[2] + 28], [292, 344, -432, -380], [EASEL[0] - 36, EASEL[0] + 36, EASEL[2] - 30, EASEL[2] + 22], [-400, -350, -500, -440]],
  arbeit: [[-262, 42, -268, -158], [-136, -72, -322, -268], [140, 372, -500, -432], [-400, -338, -500, -412], [54, 96, -170, -130]],
  gaming: [[-384, -76, -500, -368], [-8, 84, -470, -354], [-62, 14, -226, -152], [BEANBAG[0] - 58, BEANBAG[0] + 58, BEANBAG[2] - 60, BEANBAG[2] + 54], [118, 190, -180, -156]],
};

const inWorld = (mesh: Mesh): Mesh => { for (let at = 0; at < mesh.data.length; at += STRIDE) { mesh.data[at] /= 100; mesh.data[at + 1] /= 100; mesh.data[at + 2] /= 100; } return mesh; };
/** Ein Zimmer, fertig an seinem Platz. Eine Einheit der Welt sind hundert der Figur. */
export function buildRoom(name: RoomName): Mesh { return inWorld(join(...shift(ROOMS[name], 0, { heute: today, arbeit: office, gaming, kueche: kitchen }[name]()))); }
/** Dasselbe in Stücken: was im Zimmer bleibt, und seine Hülle. `edge` sagt, wo der Boden von oben gesehen aufhört. */
export function buildHome(name: RoomName, edge: number): { mesh: Mesh; shell: Partial<Record<Shell, Mesh>> } {
  const all = shift(ROOMS[name], 0, [...{ heute: today, arbeit: office, gaming, kueche: kitchen }[name](), ...cutaway(edge)]), parts = ["lid", "left", "right", "outer", "cut"] as const;
  return { mesh: inWorld(join(...all.filter((one) => !SHELL.has(one)))), shell: Object.fromEntries(parts.flatMap((part) => { const mine = all.filter((one) => SHELL.get(one) === part); return mine.length ? [[part, inWorld(join(...mine))]] : []; })) };
}
/** Teile, die sich bewegen, in Einheiten der Welt. */
export const buildParts = (): Record<string, Mesh> => ({ tuer: inWorld(fridgeDoor()) });
export const roomPoint = (name: RoomName, at: V3): V3 => { const [x, y, z] = add(at, [ROOMS[name], 0, 0]); return [x / 100, y / 100, z / 100]; };

/** Die Zeitung auf dem Polster, rechts neben ihm: Ihr Falz, und flach gelegt, oben ist hinten. */
export const LAID = { at: [-226, 45.9, -370] as V3, turned: [-Math.PI / 2, -0.1, 0] as const };
/** Was auf ihn wartet, solange er es nicht in der Hand hat: die Kanne neben der Pflanze, das Buch auf der Lehne, die Zeitung neben ihm auf dem Sofa, die Hanteln an der Matte. Wo es liegt, in Einheiten der Figur, und wobei er es nimmt. */
export const RESTS: readonly { name: keyof typeof HELD; act: "giesst" | "liest" | "trainiert" | "zeitung"; room: RoomName; at: V3; turned: readonly [number, number, number] }[] = [
  { name: "kanne", act: "giesst", room: "heute", at: [PLANT[0] - 52, 31, PLANT[2] - 6], turned: [0, -0.7, 0] },
  { name: "buch", act: "liest", room: "heute", at: [READING_SEAT[0] - 40, 56.5, READING_SEAT[2] + 16], turned: [Math.PI / 2, READING_YAW, 0.2] }, { name: "zeitung", act: "zeitung", room: "heute", ...LAID },
  { name: "hantel", act: "trainiert", room: "gaming", at: [136, 11, -166], turned: [0, 0.1, 0] }, { name: "hantel", act: "trainiert", room: "gaming", at: [172, 11, -169], turned: [0, -0.15, 0] },
];
