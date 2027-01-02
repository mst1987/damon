import { ball, join, pill, STRIDE, tone, tube, type Mesh, type Tone } from "@/figur3d/formen";
import { chain, move, point, turn, type M4, type V3 } from "@/figur3d/mathe";
import type { Slot, Thing } from "@/lib/hobby-regeln";
import { block, books, crate, lathe, many, placed, pot, stroke, toWorld } from "@/wohnung/bauen";
import { flat, plank, turned } from "@/wohnung/bauteile";
import { paint } from "@/wohnung/farbe";
import type { GameName } from "@/wohnung/spiele";

/**
 * Das Regal im Hobbyraum: offene Fächer, verschieden gross, eines je Hobby. Rahmen, Damons Spiele, der Ball und die Kiste
 * für später stehen fest. Was in den übrigen Fächern steht, ist je ein bewegliches Teil (`ding-<Art>`): So liegt dort nur,
 * was es wirklich gibt. Jedes Ding ist um die Mitte seines Fachbodens gebaut, vorn ist +z.
 */
const COAL = tone("#3b3f58", "#262940"), DARK = tone("#232536", "#171825"), GREY = tone("#7d86a8", "#596184"), TEAL = tone("#57d9ef", "#2f9fb9"), ROSE = tone("#ff8fd0", "#c95b9f"), LILA = tone("#8a7be0", "#6454b6"), SNOW = tone("#f6f4ee", "#c9c6d6"), BOARD = tone("#d9ad78", "#b28450"), LEAF = tone("#3fc79a", "#22806a"), BLACK = tone("#15151f", "#0b0b12");

/** Die Spalten von links nach rechts und die Böden von unten nach oben. Der obere Teil läuft über dem Schirm weiter. */
const X = [-398, -290, -181, -72, 37, 146] as const, LOW = 4, MID = 102, HIGH = 200, TOP = 318, FRONT = -438, REAR = -494, THICK = 3.6;
/** Ein Fach: links, rechts, Boden, Decke. */
type Cell = readonly [l: number, r: number, b: number, t: number];
const CELLS = { spiele: [X[0], X[2], HIGH, TOP], ball: [X[2], X[3], HIGH, TOP], oben: [X[3], X[4], HIGH, TOP], daneben: [X[4], X[5], HIGH, TOP], mitte: [X[3], X[4], MID, HIGH], frei: [X[4], X[5], MID, HIGH], unten: [X[3], X[4], LOW, MID], spaeter: [X[4], X[5], LOW, MID] } as const satisfies Record<string, Cell>;
const BACKS: Record<keyof typeof CELLS, Tone> = { spiele: tone("#6a58c4", "#5545a4"), ball: tone("#3f9a86", "#2f7969"), oben: tone("#4a86c4", "#396a9e"), daneben: tone("#6a58c4", "#5545a4"), mitte: tone("#b3619c", "#8d4a7b"), frei: tone("#e9e4f4", "#bdb6d6"), unten: tone("#6a58c4", "#5545a4"), spaeter: tone("#4a86c4", "#396a9e") };
/** Der Boden eines Fachs, vorn in der Mitte: Dort steht das Ding. */
const floorOf = (cell: keyof typeof CELLS): V3 => { const [l, r, b] = CELLS[cell]; return [(l + r) / 2, b + THICK, FRONT - 24]; };
export const SLOTS: Readonly<Record<Slot, V3>> = { oben: floorOf("oben"), daneben: floorOf("daneben"), mitte: floorOf("mitte"), unten: floorOf("unten"), frei: floorOf("frei") };
/** Was unten am Boden steht, darum geht er herum. */
export const SHELF_AROUND = [X[3] - 4, X[5] + 4, -500, FRONT + 4] as const;
/** Mitte und Grösse eines Fachs, vorn an der Kante. */
export const cellBox = (cell: keyof typeof CELLS) => { const [l, r, b, t] = CELLS[cell]; return { l, r, b, t, z: FRONT }; };

// --- Kleine Dinge, jedes um den Ursprung, der Boden ist y = 0 ---------------------------------------------
/** Alle Ecken und Richtungen mit dieser Matrix. */
function posed(list: Mesh[], m: M4): Mesh[] {
  const o = point(m, [0, 0, 0]);
  for (const { data } of list) for (let n = 0; n < data.length; n += STRIDE) { data.set(point(m, [data[n], data[n + 1], data[n + 2]]), n); for (const k of [3, 6]) { const q = point(m, [data[n + k], data[n + k + 1], data[n + k + 2]]); data.set([q[0] - o[0], q[1] - o[1], q[2] - o[2]], n + k); } }
  return list;
}
const grown = (list: Mesh[], k: number): Mesh[] => { for (const { data } of list) for (let n = 0; n < data.length; n += STRIDE) for (const axis of [0, 1, 2]) data[n + axis] *= k; return list; };
/** Die zwölf Fünfecke eines Balls: Kippung und Drehung. */
const PENTA = [[0, 0], ...many(5, (n) => [1.107, n * 1.2566]), ...many(5, (n) => [2.034, 0.628 + n * 1.2566]), [Math.PI, 0]];
const football = (r: number): Mesh[] => [paint(ball([0, r, 0], [r, r, r], 22, 14), SNOW), ...PENTA.map(([a, b]) => paint(placed(lathe(0, r * 0.93, 0, [[0, r * 0.36], [r * 0.09, r * 0.34], [r * 0.1, 0.1]], 5), chain(move(0, r, 0), turn(a + 0.35, b + 0.3, 0))), flat(BLACK)))];
const shoe = (color: Tone): Mesh[] => [paint(block(0, 0, 0, 13, 4.4, 36, 1.8, 3), SNOW), paint(ball([0, 9, -7], [6.3, 8.6, 10.5], 14, 9), color), paint(ball([0, 6.4, 7], [6.1, 5.6, 11], 14, 9), color), paint(block(0, 12, -12.5, 8.4, 7, 7, 2, 4), DARK), ...many(3, (n) => paint(pill([-4, 12.4 - n * 1.6, 0.5 + n * 3.4], [4, 12.4 - n * 1.6, 0.5 + n * 3.4], 0.9, 0.9, 5), SNOW))];
const pair = (color: Tone): Mesh[] => [...turned(shoe(color), [-9, 0, 0], 0.15), ...turned(shoe(color), [10, 0, 3], -0.12)];
const bottle = (color: Tone): Mesh[] => [paint(lathe(0, 0, 0, [[0, 6], [1, 7], [22, 7], [26, 4], [30, 4], [31, 3.4]]), color), paint(lathe(0, 29, 0, [[0, 4.6], [4, 4.6], [5, 3]]), DARK)];
const kettlebell = (k: number): Mesh[] => [paint(ball([0, 13 * k, 0], [13 * k, 13 * k, 13 * k], 18, 11), GREY), paint(tube([[-8, 21, 0], [-8, 32, 0], [0, 36, 0], [8, 32, 0], [8, 21, 0]].map(([x, y, z]): V3 => [x * k, y * k, z]), many(5, () => 2.6), 8), GREY)];
const weights = (k: number): Mesh[] => [paint(pill([-13 * k, 9 * k, 0], [13 * k, 9 * k, 0], 2.2, 2.2, 8), SNOW), ...[-1, 1].flatMap((s) => [paint(placed(lathe(0, 0, 0, [[0, 8 * k], [1, 9 * k], [8 * k, 9 * k], [9 * k, 8 * k]], 18), chain(move(s * 10 * k, 9 * k, 0), turn(0, 0, (-s * Math.PI) / 2))), COAL), paint(placed(lathe(0, 0, 0, [[0, 5 * k], [1, 6 * k], [4, 6 * k]], 18), chain(move(s * 18 * k, 9 * k, 0), turn(0, 0, (-s * Math.PI) / 2))), TEAL)])];
const pawn = (color: Tone, k: number): Mesh[] => [paint(lathe(0, 0, 0, [[0, 7 * k], [3 * k, 7.4 * k], [5 * k, 5 * k], [16 * k, 2.8 * k], [17 * k, 4 * k], [18 * k, 2.6 * k]], 18), color), paint(ball([0, 21 * k, 0], [4.8 * k, 4.8 * k, 4.8 * k], 14, 9), color)];
const die = (s: number): Mesh[] => [paint(block(0, 0, 0, s, s, s, 2.4, 6), SNOW), ...([[0, 0], [-1, 1], [1, -1]] as const).map(([a, b]) => paint(ball([a * s * 0.24, s / 2 + b * s * 0.24, s / 2], [1.9, 1.9, 0.6], 8, 5), BLACK)), ...([[-1, -1], [1, 1]] as const).map(([a, b]) => paint(ball([a * s * 0.24, s, b * s * 0.24], [1.9, 0.6, 1.9], 8, 5), BLACK))];
const paddle = (color: Tone): Mesh[] => [paint(placed(lathe(0, -1.6, 0, [[0, 15.4], [0.4, 16], [2.8, 16], [3.2, 15.4]], 30), turn(Math.PI / 2, 0, 0)), color), paint(placed(lathe(0, -0.6, 0, [[0, 16.5], [1.2, 16.5]], 30), turn(Math.PI / 2, 0, 0)), BOARD), paint(block(0, -32, 0, 6.4, 18, 4.6, 1.4, 5), BOARD)];
/** Ein Handtuch, gerollt: Man sieht auf die Stirnseite. */
const towel = (x: number, y: number, color: Tone): Mesh[] => [paint(placed(lathe(0, 0, 0, [[0, 11], [1.4, 12.6], [36, 12.6], [37.4, 11], [37.4, 0.1]], 20), chain(move(x, y + 12.6, -20), turn(Math.PI / 2, 0, 0))), color), stroke(many(22, (n): V3 => { const r = 9.4 - n * 0.4, a = n * 0.62; return [x + Math.cos(a) * r, y + 12.6 + Math.sin(a) * r, 17.8]; }), 0.7)];

const THINGS: Record<Thing, () => Mesh[]> = {
  laufen: () => [...turned(grown(pair(ROSE), 1.38), [-12, 0, -1], 0.9), ...turned(grown(bottle(TEAL), 1.5), [38, 0, 0], 0)],
  kraft: () => [...turned(kettlebell(1.5), [-29, 0, 2], 0), ...turned(weights(1.36), [19, 0, 8], 0.2), ...turned(weights(1.36), [19, 24.2, 6], 0.1)],
  rad: () => [
    // Der Helm mit Lüftungsschlitzen, daneben eine Trinkflasche
    ...posed(grown([
      paint(lathe(0, 0, 0, [[0, 27], [5, 29], [16, 27], [27, 20], [34, 9], [35.5, 0.1]], 26), TEAL), paint(lathe(0, -1, 0, [[0, 29.6], [3.4, 29.6]], 26), DARK),
      ...[-0.95, -0.32, 0.32, 0.95].map((side) => paint(tube(([[9, 27.4], [16, 26], [24, 21], [30, 14.6]] as const).map(([y, r]): V3 => [r * Math.sin(side), y, r * Math.cos(side)]), [0.9, 2.7, 2.6, 0.9], 8), DARK)),
    ], 0.9), chain(move(-15, 3, -2), turn(0.06, 0.22, 0.05))), ...turned(grown(bottle(ROSE), 1.5), [34, 0, -2], 0),
  ],
  schwimmen: () => grown([...towel(-26, 0, TEAL), ...towel(0, 0, SNOW), ...towel(-13, 21.8, ROSE), ...[-1, 1].flatMap((s) => [paint(ball([33 + s * 9.4, 7, 14], [8.4, 6, 4.4], 14, 9), DARK), paint(ball([33 + s * 9.4, 7.6, 16.4], [6, 4, 3], 12, 8), TEAL)]), paint(tube([[17, 7, 12], [14, 9, -2], [33, 11, -14], [52, 9, -2], [49, 7, 12]], [1.6, 1.8, 1.8, 1.8, 1.6], 7), DARK)], 0.94),
  dehnen: () => [paint(lathe(-26, 0, -2, [[0, 15], [1, 16.4], [77, 16.4], [78, 15], [78, 0.1]], 26), TEAL), stroke(many(26, (n): V3 => { const r = 13.4 - n * 0.48, a = n * 0.55; return [-26 + Math.cos(a) * r, 78.6, -2 + Math.sin(a) * r]; }), 0.8), ...[22, 56].map((y) => paint(lathe(-26, y, -2, [[0, 17], [4, 17]], 26), DARK)), paint(block(20, 0, 2, 44, 17, 26, 2.6, 8), LILA), paint(placed(block(0, 0, 0, 44, 17, 26, 2.6, 8), chain(move(20, 17, 1), turn(0, 0.2, 0))), ROSE)],
  tischtennis: () => grown([...turned(posed(paddle(TEAL), chain(move(0, 32, 0), turn(-0.28, 0, 0.3))), [-16, 2, -4], 0), ...turned(posed(paddle(ROSE), chain(move(0, 32, 0), turn(-0.28, 0, -0.34))), [15, 2, -9], 0), paint(ball([4, 4.6, 13], [4.6, 4.6, 4.6], 14, 9), SNOW)], 1.32),
  klettern: () => [
    // Ein Seil, aufgeschossen, der Beutel mit Magnesia und die Schuhe davor
    ...many(4, (n) => paint(tube(many(22, (k): V3 => { const a = (k / 21) * Math.PI * 2; return [-26 + Math.cos(a) * (17 + (n % 2) * 2), 24 + Math.sin(a) * (21 - (n % 2) * 2), -16 + n * 4.4]; }), many(22, () => 2.5), 7), n % 2 ? TEAL : LILA)), paint(pill([-26, 46, -17], [-26, 46, 1], 3.6, 3.6, 8), LILA),
    paint(lathe(24, 0, -8, [[0, 12], [2, 14], [30, 15], [32, 16.4], [37, 16.4], [37, 13.4], [26, 12]]), ROSE), paint(ball([24, 35, -8], [12.4, 5, 12.4], 14, 8), SNOW), ...turned(grown(shoe(DARK), 1.1), [12, 0, 15], 1.25),
  ],
  brett: () => [...turned(pawn(ROSE, 2), [-32, 0, 6], 0), ...turned(pawn(TEAL, 2), [-6, 0, -4], 0), ...turned(die(25), [21, 0, 8], 0.5), paint(block(42, 0, -6, 11, 68, 38, 1, 12), LILA)],
  musik: () => grown(posed([
    // Eine Ukulele lehnt an der Rückwand
    paint(ball([0, 20, 0], [20, 19, 7.4], 24, 12), BOARD), paint(ball([0, 41, 0], [14.6, 14, 6.6], 22, 12), BOARD), paint(placed(lathe(0, 0, 0, [[0, 6], [0.8, 6], [0.9, 0.1]], 18), chain(move(0, 33, 6.4), turn(Math.PI / 2, 0, 0))), flat(DARK)), paint(block(0, 46, 4, 6, 34, 4, 1, 9), DARK), paint(block(0, 78, 3, 10, 13, 4, 1.4, 8), BOARD), paint(block(0, 14, 6, 15, 3.4, 3, 0.8, 8), DARK),
    ...[-1.8, 0, 1.8].map((x) => stroke([[x, 16, 9], [x, 48, 8.6], [x, 80, 7.4]], 0.34)), ...[-1, 1].flatMap((s) => [81, 86].map((y) => paint(ball([s * 6.4, y, 3], [1.9, 1.5, 1.5], 8, 5), SNOW))),
  ], chain(move(4, 1, 6), turn(-0.2, 0, -0.2))), 0.93),
  handwerk: () => [...crate(-8, 0, 0, 72, 32, 34, ROSE, { soft: 2.4 }), paint(block(-8, 32, 0, 74, 7, 36, 2, 9), DARK), paint(tube([[-28, 38, 0], [-28, 52, 0], [-8, 54, 0], [12, 52, 0], [12, 38, 0]], many(5, () => 2.6), 8), DARK), ...[-24, 8].map((x) => plank(x - 4, x + 4, 24, 33, 17.2, 18.8, SNOW)), paint(pill([43, 2, 8], [43, 34, 2], 1.6, 1.6, 7), SNOW), paint(pill([43, 32, 2.4], [43, 52, -1], 4.4, 4.8, 9), TEAL)],
  foto: () => grown(turned([
    paint(block(-10, 0, -2, 62, 40, 24, 3, 7), COAL), paint(block(-10, 38, -2, 26, 9, 20, 2.4, 7), GREY), paint(placed(lathe(0, 0, 0, [[0, 16], [3, 17], [13, 17], [14, 15.6], [23, 15], [24, 13.6], [22, 12]], 26), chain(move(-8, 20, 9), turn(Math.PI / 2, 0, 0))), DARK), paint(ball([-8, 20, 30], [12.4, 12.4, 4], 18, 9), TEAL), paint(lathe(-33, 40, -2, [[0, 4.4], [3.4, 4.4]], 14), ROSE), ...[10.6].map((x) => plank(x, x + 7, 29, 35, 10, 10.8, SNOW)),
    paint(lathe(38, 0, -4, [[0, 11], [1, 12.4], [30, 12.4], [31, 13], [38, 13], [39, 11.6]], 22), DARK), paint(lathe(38, 22, -4, [[0, 12.9], [3, 12.9]], 22), ROSE),
  ], [-4, 0, -7], 0), 0.94),
  draussen: () => [
    // Ein Rucksack und eine Flasche
    paint(block(-14, 0, -6, 50, 62, 26, 9, 4), TEAL), paint(block(-14, 46, -5, 53, 18, 29, 7, 4), COAL), paint(block(-14, 6, 9, 38, 26, 11, 4, 5), LILA), stroke([[-31, 27, 14.9], [-14, 28, 15], [3, 27, 14.9]], 0.9), paint(tube([[-20, 62, -8], [-19, 71, -8], [-9, 71, -8], [-8, 62, -8]], many(4, () => 2), 7), DARK), ...[-28, 0].map((x) => plank(x - 2.4, x + 2.4, 38, 54, 9.6, 10.8, SNOW)), ...turned(grown(bottle(ROSE), 1.4), [34, 0, 2], 0),
  ],
  sonst: () => [...crate(0, 0, 0, 76, 42, 36, LILA, { soft: 2 }), paint(block(0, 42, 0, 80, 9, 40, 1.8, 9), COAL), plank(-13, 13, 16, 30, 18.2, 19.4, SNOW)],
  // Was dort steht, solange das Fach keinem Hobby gehört
  pflanze: () => [pot(0, 0, 0, 17, 27, SNOW), ...many(8, (n) => paint(pill([0, 22, 0], [Math.sin(n * 0.8) * 30, 58 + (20 * ((n * 5) % 7)) / 7, Math.cos(n * 0.8) * 15], 4.6, 0.8, 7), LEAF))],
  buecher: () => [...grown(books(-34, 0, 0, 5, [TEAL, COAL, LILA, ROSE, GREY], true), 1.15)],
  kopfhoerer: () => [paint(lathe(0, 0, 0, [[0, 17], [2, 18], [4, 16]], 24), DARK), paint(pill([0, 3, 0], [0, 66, 0], 2.4, 2.4, 9), DARK), paint(tube(many(13, (n): V3 => { const a = (Math.PI * n) / 12; return [-Math.cos(a) * 24, 44 + Math.sin(a) * 27, 0]; }), many(13, () => 3.2), 9), GREY), ...[-1, 1].flatMap((s) => [paint(placed(lathe(0, 0, 0, [[0, 9], [1, 11.4], [7, 11.4], [8, 9]], 20), chain(move(s * 15, 38, 0), turn(0, 0, (-s * Math.PI) / 2))), ROSE), paint(placed(lathe(0, 0, 0, [[0, 12], [5, 12], [7, 9.6], [7.2, 0.1]], 20), chain(move(s * 22.6, 38, 0), turn(0, 0, (-s * Math.PI) / 2))), GREY)])],
  korb: () => [paint(block(0, 0, 0, 78, 40, 40, 5, 6), BOARD), ...many(3, (n) => stroke([[-36, 9 + n * 10, 20.2], [36, 9 + n * 10, 20.2]], 0.8)), paint(block(0, 36, 0, 70, 9, 33, 4, 6), SNOW)],
};
/** Die beweglichen Teile fürs Regal, in Einheiten der Welt. */
export const shelfParts = (): Record<string, Mesh> => Object.fromEntries(Object.entries(THINGS).map(([name, make]) => [`ding-${name}`, toWorld(join(...make()))]));

/** Die Hüllen von Damons Spielen: Das Bild hängt knapp davor. `at` ist die Mitte der Unterkante. */
const CASES = { left: -322, step: 38, wide: 34, high: 62, z: FRONT - 18 }, GAMES: readonly GameName[] = ["verlies", "taktik", "schlachtzug", "fussball"];
export const COVERS: readonly { game: GameName; at: V3; wide: number; high: number }[] = GAMES.map((game, n) => ({ game, at: [CASES.left + n * CASES.step, HIGH + THICK + 2, CASES.z + 3.2], wide: 31, high: 58 }));

/** Das Regal mit allem, was fest darin steht. */
export function shelf(): Mesh[] {
  const z = FRONT - 24, list: Mesh[] = (Object.keys(CELLS) as (keyof typeof CELLS)[]).map((key) => { const [l, r, b, t] = CELLS[key]; return plank(l, r, b, t, REAR, REAR + 3, flat(BACKS[key])); });
  const bar = (l: number, r: number, y: number) => list.push(plank(l - THICK, r + THICK, y - THICK, y + THICK, REAR, FRONT, COAL), stroke([[l - THICK, y + THICK, FRONT + 0.3], [r + THICK, y + THICK, FRONT + 0.3]], 1.2)), post = (x: number, b: number, t: number) => list.push(plank(x - THICK, x + THICK, b, t, REAR, FRONT - 0.2, COAL), stroke([[x + THICK, b, FRONT], [x + THICK, t, FRONT]], 0.8));
  bar(X[0], X[5], TOP); bar(X[0], X[5], HIGH); bar(X[3], X[5], MID); bar(X[3], X[5], LOW); post(X[0], HIGH, TOP); post(X[2], HIGH, TOP); for (const x of [X[3], X[4], X[5]]) post(x, 0, TOP);
  return [
    ...list, ...many(7, (n) => paint(block(-386 + n * 7.3, HIGH + THICK, z, 6.5, 53 - (n % 3), 31, 1, 12), [COAL, TEAL, LILA, ROSE, GREY, DARK][(n * 7) % 6])), ...GAMES.map((_, n) => paint(block(CASES.left + n * CASES.step, HIGH + THICK, CASES.z, CASES.wide, CASES.high, 5, 1, 12), [TEAL, ROSE, LILA, GREY][n])),
    ...turned(football(29), [-146, HIGH + THICK, z + 2], 0.4),
    // Was er für später aufhebt: eine flache Kiste
    ...crate(91, LOW + THICK, z + 4, 86, 54, 44, BOARD, { soft: 1.4 }), plank(76, 106, 40, 48, z + 25.6, z + 26.6, DARK),
  ];
}
