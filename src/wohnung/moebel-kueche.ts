import { loft, pill, ring, tone, tube, type Mesh, type Tone } from "@/figur3d/formen";
import type { V3 } from "@/figur3d/mathe";
import { hull, lathe, many, mug, ROOM, rug } from "@/wohnung/bauen";
import { BLACK, board, bowl, cabinet, cookware, cutlery, fridge, fridgeFront, grain, herbs, hob, hung, plank, plinth, roundTable, seat, stack, strip, tap, worktop, type Front } from "@/wohnung/bauteile";
import { paint } from "@/wohnung/farbe";
import { windowOf } from "@/wohnung/lageplan";

/** Die Küche: warmweisse Fronten ohne Griffe, Platte, Brett und Tritt aus Eiche, dazu ein Salbeiton. */
/** Die Einkaufstasche steht gepackt auf der Arbeitsplatte, gleich neben der Spüle. */
export const BAG: V3 = [-184, 72, -436], DINNER: V3 = [290, 0, -300];
export const FRIDGE = { x: 151, left: 88, right: 214, front: -386, /** Wo die Tür anfängt, und wie hoch sie ist. */ foot: 12, high: 135 };
/** Was er anfasst: der Topf auf dem Herd (Mitte des Rands) und der Griff am Kühlschrank, von dessen Scharnier aus. */
export const POT: V3 = [-53, 100, -425], POT_ROOM = 15, HANDLE: V3 = [-112, 78, 19];
/** Das Fenster über der Spüle: links, rechts, unten, oben. Wo es ist, sagt der Hausplan. */
export const SINK_WINDOW = windowOf("kueche");
/** Die Platte hinter der Zeile: unter dem Fenster durch bis `sill`, rechts daneben (ab `from`) hinauf bis unter das Brett. */
export const SPLASH = { left: -392, from: SINK_WINDOW[1] + 4, right: 84, low: 70, sill: SINK_WINDOW[2] - 4, high: 196, back: ROOM.back + 6.1, front: ROOM.back + 8.5 };

/** Die Zeile: Korpus von links nach rechts, Rückwand, Front; die Arbeitsplatte steht vorn ein wenig über. */
const LEFT = -386, RIGHT = 78, BACK = ROOM.back + 8, FRONT = -396.6, LOW = 7, HIGH = 64, TOP = 72;
/** Das Becken: links, rechts, hinten, vorn. Und die Mitte des Kochfelds. */
const SINK = [-319, -231, -467, -412] as const, HOB = [-71, -438] as const;
const SAGE = tone("#95c69b", "#669b74"), LEAF = tone("#4f8f6c", "#2f674c"), CLAY = tone("#dd7f5b", "#b65a3a"), CREAM = tone("#fffaf0", "#d9c7ae"), OAK = tone("#e3b27a", "#bd8650");

/** Die untere Kühlschranktür, um ihr Scharnier gebaut: rechts hängt sie, links ist der Griff. */
export const fridgeDoor = (): Mesh[] => fridgeFront(SAGE, BLACK);

/** Eine Stofftasche mit Streifen und zwei Henkeln, oben schauen Baguette und Lauch heraus. */
const bag = ([x, y, z]: V3, cloth: Tone, band: Tone): Mesh[] => {
  const wall = (rows: readonly (readonly number[])[]) => loft(rows.map(([up, a, b]) => ring(30, [a, b], 4, (p, q): V3 => [x + p, y + up, z - q])));
  return [
    paint(wall([[0, 21, 11], [2, 23, 13], [40, 25, 14], [42, 25, 14], [42, 22.5, 11.5], [30, 22, 11]]), cloth), paint(wall([[9, 23.9, 13.8], [10, 24.3, 14.2], [16, 24.7, 14.4], [17, 24.3, 14]]), band),
    ...[14.4, -14.4].map((side) => paint(tube([[x - 12, y + 34, z + side], [x - 10, y + 54, z + side * 0.8], [x, y + 60, z + side * 0.7], [x + 10, y + 54, z + side * 0.8], [x + 12, y + 34, z + side]], [1.7, 1.7, 1.7, 1.7, 1.7], 8), band)),
    paint(pill([x + 8, y + 24, z], [x + 17, y + 68, z - 3], 4.6, 4, 10), tone("#e0a257", "#b06f30")), paint(pill([x - 9, y + 24, z], [x - 12, y + 54, z], 3.2, 3.2, 10), CREAM), ...[-7, 0, 6].map((lean) => paint(pill([x - 12, y + 52, z], [x - 13 + lean, y + 72 - Math.abs(lean), z - 2], 2.8, 1.5, 8), LEAF)),
  ];
};
/** Der Tritt vor dem Herd: ein Hocker aus zwei Wangen und einer Platte. Oben ist 26, da steht er. */
const step = (): Mesh[] => [plank(-142, -137, 0, 22, -386, -346, OAK), plank(-83, -78, 0, 22, -386, -346, OAK), ...board(-143, -77, 22, 26, -388, -344, OAK, 1)];
/** Eine Vase mit Blättern auf dem Esstisch. Sie steht hinten rechts: Vorn verdeckte sie sein Gesicht. */
const vase = (x: number, y: number, z: number): Mesh[] => [
  paint(lathe(x, y, z, [[0, 7], [3, 9.5], [13, 9], [20, 4.4], [25, 4.2], [26, 5]]), CREAM),
  ...many(5, (n) => { const a = n * 1.3, top: V3 = [x + Math.sin(a) * 11, y + 38 + 5 * (n % 3), z + Math.cos(a) * 9]; return [paint(pill([x, y + 20, z], top, 0.9, 0.7, 6), LEAF), paint(lathe(top[0], top[1] - 4, top[2], [[0, 2], [5, 5.4], [11, 3.8], [14, 0.6]], 12), LEAF)]; }).flat(),
];
const jars = (y: number): Mesh[] => [
  ...[-118, -92, -66].flatMap((x, n) => mug(x, y, -472, [CREAM, SAGE, CLAY][n])),
  ...[-26, -2, 22].flatMap((x, n) => [paint(lathe(x, y, -472, [[0, 9], [1, 10], [24, 10], [25, 9]]), [tone("#fff0d2", "#e5c79a"), tone("#f0c9a4", "#d39f74"), tone("#d8e2c8", "#afc09c")][n]), paint(lathe(x, y + 25, -472, [[0, 10], [4, 10], [4.4, 9]]), OAK)]),
];

export function kitchen(): Mesh[] {
  const front = tone("#fffaf0", "#e4d4bd"), splash = tone("#fff3df", "#e6cfae"), { left, from, right, low, sill, high, back, front: face } = SPLASH;
  const doors: Front[] = [
    { l: LEFT + 2.4, r: -322, b: LOW + 2.4, t: HIGH }, { l: -322, r: -228, b: LOW + 2.4, t: HIGH }, { l: -228, r: -121, b: LOW + 2.4, t: HIGH },
    ...stack(-121, -21, LOW + 2.4, HIGH, [1, 1.25, 1.25]), ...stack(-21, RIGHT - 2.4, LOW + 2.4, HIGH, [1, 2.5], (n) => (n === 0 ? { open: 24, inside: cutlery } : {})),
  ];
  return [
    plank(left, from, low, sill, back, face, splash), ...hull("hangs", [plank(from, right, low, high, back, face, splash)]),
    // Die Zeile mit Spüle und Herd
    plinth(LEFT, RIGHT, BACK, FRONT), ...cabinet({ l: LEFT, r: RIGHT, b: LOW, t: HIGH + 2, back: BACK, front: FRONT }, front, doors, { lid: false, joint: tone("#8a6a4c", "#6b4f37") }),
    ...worktop({ l: -391, r: 82, b: 66, t: TOP, back: BACK - 1, front: -390 }, OAK, SINK), ...grain(-225, -124, TOP, -480, -396, 4), ...grain(-12, 76, TOP, -480, -396, 4),
    ...tap(-275, TOP, -478, BLACK), ...herbs(-366, TOP, -470, CLAY, LEAF), ...hob(HOB[0], TOP, HOB[1], 92, 70), ...cookware(CLAY, SAGE), ...bowl(32, TOP, -438, CREAM),
    // Ein langes Brett aus Eiche, darunter Licht
    ...hull("hangs", [...board(-142, 82, 196, 202, BACK, -446, OAK, 1.3), strip([-136, 194.6, -456], [76, 194.6, -456], "#ffe9b0", 1.1), ...jars(202), ...herbs(58, 202, -472, SAGE, LEAF, 1.1)]),
    ...step(), ...fridge(FRIDGE, SAGE, BLACK),
    // Der Esstisch mit zwei Hockern
    ...roundTable(DINNER[0], DINNER[2] + 74, 60, 53, OAK, BLACK), ...seat(DINNER[0], DINNER[2], 38, CLAY, BLACK), ...seat(DINNER[0] - 78, DINNER[2] + 96, 38, SAGE, BLACK), ...vase(DINNER[0] + 38, 60, DINNER[2] + 52),
    ...hung("glocke", DINNER[0], DINNER[2] + 74, 324, SAGE), ...[-112, -31].flatMap((x) => hung("stab", x, -400, 366, BLACK)),
    ...rug(-60, -176, 190, 78, 9, tone("#bcdcb0", "#94bb8b"), tone("#f6ecd8", "#d8c7a8")), ...bag(BAG, tone("#fbf0d8", "#d6c19a"), SAGE),
  ];
}
