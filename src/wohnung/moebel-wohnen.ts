import { ball, pill, tone, tube, type Mesh, type Tone } from "@/figur3d/formen";
import { chain, move, turn, type V3 } from "@/figur3d/mathe";
import { block, books, group, lathe, leaf, lit, many, mug, pot, placed, rug, slab, spun, stroke, type Shape } from "@/wohnung/bauen";
import { BLACK, cabinet, flat, plank, stack, type Front } from "@/wohnung/bauteile";
import { paint } from "@/wohnung/farbe";
import { inGroup } from "@/wohnung/lageplan";
import type { Game } from "@/wohnung/moebel-gaming";

/**
 * Das Wohnzimmer: eine Eckcouch mit dem Rücken zum Fenster, der Fernseher an
 * der rechten Wand, links die Leseecke, vorn seine Staffelei. Jede Gruppe ist
 * um ihren eigenen Punkt gebaut und steht dort, wo der Hausplan sie hinstellt
 * (`GROUPS`). Alles, was sich ein Platz, ein Weg oder ein Zeichen davon merkt,
 * wird von dort gerechnet. Dazu kommt, was im Eingang und im Flur steht.
 */
const OAK = tone("#e3b27a", "#bd8650"), SAGE = tone("#95c69b", "#669b74"), LINEN = tone("#ddd3c4", "#b3a795"), PALE = tone("#f5eee3", "#d0c5b5"), COAL = tone("#3a435c", "#252b40"), CLAY = tone("#f0a13c", "#c8781f"), LEAFY = tone("#4f8f6c", "#2f674c"), WHITE = tone("#f7f1e8", "#d5cabb"), SUN = tone("#ffc94a", "#e09a1f"), JOINT = tone("#8a6a4c", "#6b4f37"), RUNNER = tone("#d9c49c", "#b89e72"), DOORMAT = tone("#8a8f86", "#686e66");

/** Die Couch: links, rechts, hinten, Vorderkante der langen Seite, Ecke, Ende der kurzen Seite, Höhe des Polsters. */
export const COUCH = { l: -424, r: -58, back: -441, front: -347, inner: -318, end: -214, high: 43 };
/** Der flache Tisch davor: seine Mitte. Dahinter bleibt genug Platz zum Gehen. */
const TABLE = [-184, -204] as const;
function couch(): Mesh[] {
  const { l, r, back: b, front, inner, end, high } = COUCH, seatTop = high - 12, half = (inner + r - 18) / 2 + 2;
  const body = (x0: number, x1: number, z0: number, z1: number, y: number, h: number, soft = 4, color = LINEN) => paint(block((x0 + x1) / 2, y, (z0 + z1) / 2, x1 - x0, h, z1 - z0, soft, 9), color);
  return [
    ...[[l + 10, b + 8], [r - 10, b + 8], [l + 10, end - 10], [inner - 10, end - 10], [r - 10, front - 6]].map(([x, z]) => paint(pill([x, 0, z], [x, 9, z], 2.4, 2.8, 7), BLACK)),
    body(l, r, b, front + 1, 7, 24), body(l, inner, b + 30, end, 7, 24),
    // Lehnen: hinten lang, links kurz, rechts eine niedrige Armlehne
    body(l, r, b, b + 21, 20, 54, 6), body(l, l + 21, b + 12, end - 26, 20, 54, 6), body(r - 19, r, b + 4, front - 1, 20, 38, 6),
    // Polster: zwei lange, die Ecke, die Liegefläche
    body(inner, half, b + 19, front + 2, seatTop, 12, 4.6, PALE), body(half, r - 17, b + 19, front + 2, seatTop, 12, 4.6, PALE), body(l + 19, inner, b + 19, front + 2, seatTop, 12, 4.6, PALE), body(l + 19, inner + 2, front + 2, end + 2, seatTop, 12, 4.6, PALE),
    ...[(inner + half - 2) / 2, (half - 2 + r - 17) / 2].map((x) => paint(placed(block(0, 0, 0, 110, 36, 15, 6, 4), chain(move(x, high - 1, b + 27), turn(-0.16, 0, 0))), PALE)),
    paint(placed(block(0, 0, 0, 38, 33, 12, 5, 3.4), chain(move(-96, high, -397), turn(-0.24, -0.25, -0.08))), COAL), paint(placed(block(0, 0, 0, 38, 33, 12, 5, 3.4), chain(move(l + 42, high, end - 82), turn(-0.24, 1.5, -0.08))), CLAY),
    // Eine Decke über dem Ende der Liegefläche
    paint(slab(l + 26, inner + 3, high - 0.4, high + 1.4, end - 40, end + 3.4), flat(COAL)), paint(slab(l + 26, inner + 3.2, high - 17, high + 1.2, end + 2.4, end + 4), COAL), ...[0, 1].map((n) => stroke([[l + 28, high + 1.8, end - 34 + n * 7], [inner + 1, high + 1.8, end - 34 + n * 7]], 0.6)),
  ];
}
function table(x: number, z: number): Mesh[] {
  return [
    paint(block(x, 27, z, 128, 5, 70, 1.6, 5), OAK), paint(block(x, 11, z, 108, 2.6, 52, 1, 6), OAK), ...[[-52, -24], [52, -24], [-52, 24], [52, 24]].map(([a, c]) => paint(pill([x + a, 0, z + c], [x + a * 0.96, 27, z + c * 0.96], 2, 2.6, 8), BLACK)),
    paint(block(x - 30, 32, z + 4, 30, 3.4, 22, 0.8), COAL), paint(block(x - 29, 35.4, z + 4, 26, 3, 19, 0.8), WHITE), ...mug(x + 8, 32, z - 14, CLAY),
    paint(lathe(x + 38, 32, z + 6, [[0, 8], [2, 10], [7, 14], [9, 15], [9, 13], [4, 9]]), WHITE), ...many(3, (n) => paint(ball([x + 34 + n * 5, 41 + (n % 2) * 3, z + 3 + (n % 2) * 6], [5, 5, 5], 10, 7), n === 1 ? CLAY : SUN)),
  ];
}
/** Wo er auf der Couch sitzt, um fernzusehen, und von wo er sich setzt. */
export const TV_SEAT = { at: [-138, 0, -349] as V3, from: [-138, 0, -302] as V3, yaw: 0.68 };

/** Der Fernseher auf seinem Möbel, mit dem Rücken zur Wand bei z = 0: Breite, Höhe, Unterkante des Bilds, und wie weit es vor der Wand steht. */
export const TELLY = { wide: 150, high: 84, low: 50, front: 25 };
function telly(): Mesh[] {
  const { wide, high, low, front } = TELLY, fronts = [-104, -35, 35].map((l): Front => ({ l, r: l + 69, b: 10.4, t: 32.6, color: COAL, grip: "glatt" }));
  return [
    plank(-96, 96, 0, 8, 10, 38, BLACK), ...cabinet({ l: -106, r: 106, b: 8, t: 35, back: 4, front: 48 }, OAK, fronts, { joint: JOINT }), stroke([[-106, 35, 48.2], [106, 35, 48.2]], 1.1),
    plank(-26, 26, 35, 36.8, 10, 32, BLACK), plank(-5, 5, 36, 56, 16, 20, BLACK), plank(-wide / 2 - 3, wide / 2 + 3, low - 3, low + high + 3, 19, front - 1, BLACK), plank(-92, -58, 35, 40, 14, 34, WHITE), stroke([[-90, 37.4, 34.3], [-60, 37.4, 34.3]], 0.6), ...bush(92, 35, 26, SAGE),
  ];
}
const bush = (x: number, y: number, z: number, color: Tone): Mesh[] => [pot(x, y, z, 9, 15, color), ...many(7, (n) => paint(pill([x, y + 12, z], [x + Math.sin(n * 0.9) * 13, y + 30 + 9 * ((n * 5) % 7) / 7, z + Math.cos(n * 0.9) * 9], 2.6, 0.6, 6), LEAFY))];
/** Die Mitte unten auf dem Bild, im Zimmer gemessen, und was man davor spielt: Fussball, mit dem Controller. */
export const TELLY_PICTURE = inGroup("fernseher", [0, TELLY.low, TELLY.front + 0.5]);
export const TELLY_GAME: Game = { room: "heute", screen: [TELLY_PICTURE[0], TELLY.low + TELLY.high / 2, TELLY_PICTURE[2]], only: "pad" };

/** Der Sessel der Leseecke und der Schirm der Lampe darüber, um den Punkt ihrer Gruppe. */
export const NOOK = { seat: [198, 0, -336] as V3, yaw: -0.34, shade: [201, 246, -346] as V3 };
function armchair(at: V3, yaw: number, color: Tone, pillow: Tone): Mesh[] {
  const put = (shape: Shape) => spun(shape, at, yaw);
  return [paint(put(block(0, 9, 0, 92, 24, 78, 5, 5)), color), paint(put(placed(block(0, 0, 0, 84, 74, 18, 7, 4.4), chain(move(0, 26, -32), turn(-0.12, 0, 0)))), color), ...[-1, 1].map((side) => paint(put(block(side * 42, 9, 2, 18, 44, 80, 7, 4.4)), color)), paint(put(block(0, 31, 5, 64, 11, 62, 4.6, 5)), pillow), ...[[-34, 28], [34, 28], [-34, -28], [34, -28]].map(([x, z]) => paint(put(pill([x, 10, z], [x * 1.06, 0, z * 1.06], 3, 2.2, 8)), BLACK))];
}
function nook(): Mesh[] {
  const [x, y, z] = NOOK.shade;
  return [...armchair(NOOK.seat, NOOK.yaw, COAL, CLAY), paint(lathe(306, 0, -408, [[0, 24], [3, 24], [4, 22]]), BLACK), paint(tube([[306, 3, -408], [310, 150, -410], [302, 252, -403], [270, 300, -384], [228, 302, -362], [x + 3, y + 36, z - 2]], [1.9, 1.9, 1.9, 1.9, 1.9, 1.9], 8), BLACK), paint(lathe(x, y, z, [[0, 28], [2, 28.5], [16, 24], [29, 12], [34, 4]]), CLAY), paint(ball([x, y + 1, z], [12, 9, 12], 14, 9), lit("#fff3c4"))];
}
/** Die grosse Pflanze zum Giessen, um ihren eigenen Topf. */
export const TREE: V3 = [330, 0, -192];
const tree = (): Mesh[] => [pot(TREE[0], 0, TREE[2], 27, 46, WHITE), ...[[0.3, 124, 34, 46], [-0.8, 168, 26, 44], [2.6, 132, 22, 44], [2.0, 92, 40, 38], [0.9, 156, 14, 48], [0.9, 82, 46, 38], [-1.7, 182, 22, 42]].flatMap(([yaw, tall, reach, size]) => leaf([TREE[0], 40, TREE[2]], yaw, tall, reach, size, LEAFY))];
/** Die Anrichte unter dem Fenster: links, rechts, hinten, vorn, oben. Darauf steht der Kalender. */
export const DRESSER = { l: -90, r: 46, back: -484, front: -441, top: 48 };
const dresser = (): Mesh[] => { const { l, r, back, front, top } = DRESSER; return [plank(l + 6, r - 6, 0, 7, back + 4, front - 7, BLACK), ...cabinet({ l, r, b: 7, t: top, back, front }, OAK, [...stack(l + 2.4, -22, 9.4, top - 2.4, [1, 1.3], { color: COAL }), { l: -22, r: r - 2.4, b: 9.4, t: top - 2.4, color: COAL }], { joint: JOINT }), stroke([[l, top, front + 0.2], [r, top, front + 0.2]], 1), ...mug(32, top, -452, CLAY)]; };

/** Ein offenes Regal an der Wand bei z = 0, es schaut nach +z. */
export function shelf(wide: number, high: number, rows: number, seed: number): Mesh[] {
  const deep = 34, l = -wide / 2, r = wide / 2, cols = Math.max(1, Math.round(wide / 78)), w = (wide - 4) / cols, h = (high - 8) / rows, tones = [WHITE, SAGE, CLAY, COAL, tone("#f0cf9f", "#cfa06a")], base = (n: number) => n * h + (n ? 0 : 3);
  return [
    ...many(cols + 1, (n) => plank(l + n * w, l + n * w + 4, 0, high, 0, deep, OAK)), ...many(rows + 1, (n) => plank(l, r, base(n), base(n) + 4, 0, deep, OAK)), plank(l - 1, r + 1, high - 2, high + 2.4, -1, deep + 1, OAK), stroke([[l, high + 2.4, deep + 1.2], [r, high + 2.4, deep + 1.2]], 1.2),
    ...many(rows * cols, (n) => { const [c, q] = [n % cols, Math.floor(n / cols)], x = l + 8 + c * w, y = q * h + 7.4, kind = (n * 7 + seed) % 5; return kind === 0 ? [paint(block(x + w * 0.45, y, deep / 2, w * 0.62, Math.min(h - 14, 24), 24, 2.4, 7), tones[(n + seed) % 5])] : kind === 3 ? bush(x + w * 0.42, y, deep / 2, tones[(n + 1) % 3]) : books(x, y, deep / 2, 3 + ((n + seed) % 3), tones, kind === 2); }).flat(),
  ];
}
export const living = (): Mesh[] => [
  ...group("couch", [...couch(), ...table(...TABLE), ...rug(-178, -276, 222, 156, 8, tone("#8b95ae", "#69738d"), tone("#e8e2d4", "#c3bba8"))]),
  ...group("fernseher", telly()), ...group("leseecke", nook()), ...group("anrichte", dresser()), ...group("pflanze", tree()),
];

// --- Eingang und Flur -----------------------------------------------------------------------------------------
const mat = (x: number, z: number, w: number, d: number, color: Tone): Mesh => paint(block(x, 0.4, z, w, 2.4, d, 0.8, 9), color);
/** Zwei Läufer im Flur. Gerechnet wird auch hier fünf Meter von der Rückwand aus. */
export const hall = (): Mesh[] => [-260, 440].map((x) => mat(x, -405, 380, 90, RUNNER));
/** Die Fussmatte vor der Haustür. */
export const entrance = (): Mesh[] => [mat(75, 210, 120, 80, DOORMAT)];
/** Worum er im Wohnzimmer herumgeht, je Gruppe: links, rechts, hinten, vorn. */
export const AROUND = {
  couch: [[COUCH.l, COUCH.r, COUCH.back, COUCH.front], [COUCH.l, COUCH.inner, COUCH.front, COUCH.end], [TABLE[0] - 64, TABLE[0] + 64, TABLE[1] - 35, TABLE[1] + 35]],
  fernseher: [[-106, 106, 0, 48]], leseecke: [[NOOK.seat[0] - 52, NOOK.seat[0] + 52, NOOK.seat[2] - 50, NOOK.seat[2] + 44], [282, 330, -432, -384]], anrichte: [[DRESSER.l, DRESSER.r, DRESSER.back, DRESSER.front]], pflanze: [[TREE[0] - 28, TREE[0] + 28, TREE[2] - 28, TREE[2] + 28]],
} as const satisfies Record<string, readonly (readonly [number, number, number, number])[]>;
