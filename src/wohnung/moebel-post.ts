import { pill, tone, tube, type Mesh, type Tone } from "@/figur3d/formen";
import { chain, move, turn, type V3 } from "@/figur3d/mathe";
import { block, books, leaf, many, mug, placed, pot, ROOM, rug, shift, stroke, type Fitting } from "@/wohnung/bauen";
import { BLACK, board, cabinet, grain, hung, plank, seat, stack, turned, type Front } from "@/wohnung/bauteile";
import { paint } from "@/wohnung/farbe";
import { chance } from "@/wohnung/pinsel";

/**
 * Das Postzimmer: eine Wand aus Fächern, in die Damon sortiert, davor ein Tritt,
 * links kommt die Post an, rechts warten Pakete. Vorn steht dein Tisch, an dem
 * wir sitzen; was darauf liegt, zeigt die Oberfläche (`post-zimmer.tsx`). Die
 * zwei offenen Durchgänge, links zum Eingang und rechts zu Gaming, bleiben frei.
 *
 * Gebaut ist es vom Fuss der Rückwand aus, so wie man die Masse liest: `fromWall`
 * und `post` rücken alles dorthin, wo das Zimmer seinen Ursprung hat.
 */
const fromWall = ([x, y, z]: V3): V3 => [x, y, z + ROOM.back];

const OAK = tone("#d9a468", "#ad7740"), DARK_OAK = tone("#8a6239", "#674524"), COAL = tone("#3a435c", "#252b40"), STONE = tone("#f7f1e8", "#d5cabb"), AMBER = tone("#f0a13c", "#c8781f"), LEAF = tone("#3f8f6c", "#24654c"), PINE = tone("#2f5f57", "#1f433d");
const WHITE = tone("#fffdf6", "#ded5c6"), CREAM = tone("#f6ecd8", "#d8c9ab"), SKY = tone("#c9dde6", "#9dbac8"), HONEY = tone("#f4dca6", "#d4b677"), KRAFT = tone("#d8b98c", "#b08f62"), JOINT = tone("#14161f", "#0e1018");
const PAPERS = [WHITE, CREAM, WHITE, SKY, HONEY, WHITE, KRAFT] as const;
const paperOf = (n: number) => PAPERS[Math.floor(chance(n) * PAPERS.length)];

/** Ein Ding, erst geneigt, dann gedreht, dann an seinen Platz. */
const set = (shape: Parameters<typeof placed>[0], at: V3, yaw = 0, nod = 0, roll = 0) => placed(shape, chain(move(...at), turn(nod, yaw, roll)));
const flat = (w: number, h: number, d: number) => ({ points: [[-w / 2, -h / 2, d / 2], [w / 2, -h / 2, d / 2], [w / 2, h / 2, d / 2], [-w / 2, h / 2, d / 2], [-w / 2, -h / 2, -d / 2], [w / 2, -h / 2, -d / 2], [w / 2, h / 2, -d / 2], [-w / 2, h / 2, -d / 2]] as V3[], faces: [[0, 1, 2], [0, 2, 3], [5, 4, 7], [5, 7, 6], [4, 0, 3], [4, 3, 7], [1, 5, 6], [1, 6, 2], [3, 2, 6], [3, 6, 7], [4, 5, 1], [4, 1, 0]] as [number, number, number][] });
/** Ein Umschlag: die Klappe zeigt nach vorn. Steht er um seine Mitte im Ursprung, ist er das, was Damon in der Hand hält. */
export function envelope(w = 27, h = 18, color: Tone = WHITE, { stamp = false, ink = 0.42, at = [0, 0, 0] as V3, yaw = 0, nod = 0, roll = 0 } = {}): Mesh[] {
  const m = chain(move(...at), turn(nod, yaw, roll)), line = (points: V3[]) => { const mesh = stroke(placed({ points, faces: [] }, m).points, ink); return mesh; };
  return [
    paint(placed(flat(w, h, 1.1), m), color), line([[-w / 2 + 0.8, h / 2 - 0.8, 0.7], [0, -h * 0.06, 0.7], [w / 2 - 0.8, h / 2 - 0.8, 0.7]]),
    // Auf der Rückseite steht, an wen er geht. Die sieht man nur, wenn er ihn in der Hand hat.
    ...(stamp ? [line([[-w * 0.05, -h * 0.02, -0.7], [w * 0.28, -h * 0.02, -0.7]]), line([[-w * 0.05, -h * 0.2, -0.7], [w * 0.2, -h * 0.2, -0.7]]), paint(placed(flat(4, 4.5, 0.5), chain(m, move(-w / 2 + 4, h / 2 - 4.2, -0.75))), AMBER)] : []),
  ];
}
/** Der Stoss, den er im linken Arm hat. */
export const bundle = (): Mesh[] => [HONEY, WHITE, SKY, CREAM, WHITE].flatMap((color, n) => envelope(26, 17, color, { ink: 0.4, at: [n * 0.6 - 1, n % 2 ? 0.5 : -0.4, -n * 1.5], roll: 0.05 * ((n * 3) % 4) - 0.07 }));

/** Ein Stoss Briefe, flach aufeinander. */
const pile = (x: number, y: number, z: number, count: number, seed: number, w = 30, d = 21): Mesh[] => many(count, (n) => {
  const r = (k: number) => chance(seed * 9.1 + n * 3.7 + k) - 0.5;
  return paint(set(flat(w, 1.9, d), [x + r(1) * 3, y + 1 + n * 2, z + r(2) * 2.4], r(3) * 0.16), paperOf(seed + n * 2.3));
});
/** Briefe stehen schräg in einem Fach und zeigen sich von vorn. */
const leaning = (x: number, y: number, z: number, count: number, seed: number): Mesh[] => many(count, (n) => {
  const r = (k: number) => chance(seed * 5.3 + n * 4.1 + k) - 0.5, w = 34, h = 23, color = paperOf(seed * 1.7 + n), at: V3 = [x + r(1) * 5, y + h / 2 + 0.6, z - n * 3.2], roll = r(3) * 0.05;
  // Von den hinteren sieht man nur einen Rand: Die brauchen keine Klappe.
  return n === 0 ? envelope(w, h, color, { at, yaw: r(2) * 0.1, nod: -0.16, roll }) : [paint(set(flat(w, h, 1.1), at, r(2) * 0.1, -0.16, roll), color)];
}).flat();
const parcel = (x: number, y: number, z: number, [w, h, d]: V3, yaw: number, tape: Tone = CREAM, color: Tone = KRAFT): Mesh[] => turned([paint(block(0, 0, 0, w, h, d, 1.1, 5), color), plank(-w * 0.065, w * 0.065, 0, h + 0.5, -d / 2 - 0.4, d / 2 + 0.4, tape)], [x, y, z], yaw);
/** Ein Korb aus dunklem Draht: Boden, Rand und Ecken. */
function basket(x: number, y: number, z: number, w: number, d: number, h: number): Mesh[] {
  const [l, r, b, f] = [x - w / 2, x + w / 2, z - d / 2, z + d / 2], round = [[l, b], [r, b], [r, f], [l, f], [l, b]];
  const rim = (up: number, thick: number) => many(4, (n) => paint(pill([round[n][0], up, round[n][1]], [round[n + 1][0], up, round[n + 1][1]], thick, thick, 6), BLACK));
  return [plank(l, r, y, y + 1, b, f, BLACK), ...rim(y + h, 0.9), ...rim(y + h * 0.5, 0.5), ...round.slice(0, 4).map(([u, v]) => paint(pill([u, y, v], [u, y + h, v], 0.9, 0.9, 6), BLACK))];
}

// --- Die Fächerwand ----------------------------------------------------------
/** Fünf Spalten, vier Reihen. Die Spalten heissen wie die Fächer in `post-regeln.ts`. */
export const SHELF = { l: -118, w: 74, cols: 5, rows: 4, b: 58, h: 37, back: 8, front: 46 };
/** Die Blende darüber ist so hoch, dass die Namen auch dann über seinen Hörnern stehen, wenn er auf dem Tritt steht. */
const TOP = SHELF.b + SHELF.h * SHELF.rows, RIGHT = SHELF.l + SHELF.w * SHELF.cols, LID = TOP + 37;
/** Hier schiebt er den Brief hinein: mittlere Spalte, zweite Reihe von unten. Dort liegt deshalb nur ein niedriger Stoss. */
export const SLOT: V3 = fromWall([54, SHELF.b + SHELF.h + 12, SHELF.front]);
/** Der Tritt, auf dem er dabei steht, und die grosse Pflanze, die er giesst: vom Fuss der Rückwand aus. */
const STEP_X = 4, STEP_Y = 22, STEP_Z = 84, PLANT_X = -300, PLANT_Z = 110;
/** Dorthin giesst er. */
export const POST_PLANT: V3 = fromWall([PLANT_X + 12, 48, PLANT_Z + 8]);
/** So steht die Kanne daneben, wenn er sie nicht braucht. */
export const POST_CAN = { at: fromWall([PLANT_X + 46, 31, PLANT_Z - 22]), turned: [0, 0.8, 0] as const };
/** Die Namen über den Spalten: unten in der Mitte, Breite und Höhe. „Wichtig“ ist farbig. */
export const SHELF_SIGNS: readonly { text: string; at: V3; wide: number; high: number; loud?: true }[] = [
  ...["Wichtig", "Antworten", "Zu erledigen", "Lesen", "Werbung"].map((text, n) => ({ text, at: fromWall([SHELF.l + SHELF.w * (n + 0.5), LID - 16.4, SHELF.front + 2.6]), wide: SHELF.w - 7, high: 13, ...(n === 0 && { loud: true as const }) })),
  { text: "Neu", at: fromWall([-204, 32, 62.6]), wide: 34, high: 12 },
];

function shelf(full: boolean): Mesh[] {
  const { l, w, cols, rows, b, h, back, front } = SHELF, r = RIGHT;
  const drawers = many(4, (n) => { const wide = (r - l - 2) / 4; return stack(l + 1 + wide * n, l + 1 + wide * (n + 1), 9.4, b - 2.6, n % 2 ? [1] : [1, 1], { grip: "leiste" }); }).flat() as Front[];
  return [
    plank(l + 6, r - 6, 0, 7, back + 4, front - 6, BLACK), ...cabinet({ l: l - 2, r: r + 2, b: 7, t: b, back, front: front + 2 }, COAL, drawers, { joint: JOINT, metal: OAK }),
    plank(l - 2, r + 2, b, TOP, back, back + 2, DARK_OAK), ...many(cols + 1, (n) => plank(l + n * w - 1.6, l + n * w + 1.6, b, TOP, back + 1, front, OAK)),
    ...many(rows + 1, (n) => [plank(l - 2, r + 2, b + n * h - 1.5, b + n * h + 1.5, back + 1, front + 0.6, OAK), stroke([[l - 2, b + n * h + 1.5, front + 0.8], [r + 2, b + n * h + 1.5, front + 0.8]], 0.7)]).flat(),
    plank(l - 4, r + 4, TOP, LID, back, front + 2, COAL), stroke([[l - 4, LID, front + 2.2], [r + 4, LID, front + 2.2]], 1),
    ...many(cols * rows, (n) => filled(n % cols, Math.floor(n / cols), full)).flat(),
    // Obendrauf: ein Paket, Ordner, eine kleine Pflanze
    ...parcel(l + 40, LID, 30, [46, 26, 30], 0.1), ...books(r - 140, LID, 30, 6, [COAL, AMBER, STONE, PINE], true),
    pot(r - 30, LID, 30, 11, 17, WHITE), ...many(7, (n) => { const [s, c] = [Math.sin(n * 0.9), Math.cos(n * 0.9)]; return paint(tube([[r - 30, LID + 14, 30], [r - 30 + s * 8, LID + 27, 30 + c * 6], [r - 30 + s * 18, LID + 31, 30 + c * 13]], [2.4, 3.1, 0.7], 7), LEAF); }),
  ];
}
/** Was in einem Fach liegt: Briefe, ein Stoss oder nichts. Ist alles erledigt, sind „Wichtig“ und „Antworten“ leer. */
function filled(col: number, row: number, full: boolean): Mesh[] {
  const x = SHELF.l + SHELF.w * (col + 0.5), y = SHELF.b + row * SHELF.h + 1.6, z = SHELF.front, seed = col * 7 + row * 13 + 3, kind = chance(seed * 2.1);
  if (col === 2 && row === 1) return pile(x - 12, y, z - 18, 4, seed, 30, 20);
  if (col === 4) return [...pile(x - 14, y, z - 20, row === 3 ? 3 : 9 - row, seed, 30, 22), ...pile(x + 17, y, z - 20, 5 + row, seed + 2, 30, 22)];
  if (col < 2 && !full) return row === 1 ? pile(x, y, z - 20, 2, seed, 30, 20) : [];
  if (kind < 0.16) return [];
  return kind < 0.62 ? leaning(x + (chance(seed) - 0.5) * 16, y, z - 9, 2 + Math.floor(chance(seed * 3) * 3), seed) : pile(x - 12, y, z - 20, 2 + Math.floor(chance(seed * 4) * 6), seed, 32, 22);
}

// --- Was sonst noch da steht ---------------------------------------------------
/** Links kommt die Post an: ein Drahtkorb auf einem niedrigen Tisch. */
const incoming = (full: boolean): Mesh[] => [
  ...board(-256, -152, 44, 49, 10, 62, OAK), ...[-250, -162].flatMap((x) => [16, 52].map((z) => plank(x, x + 4, 0, 44, z, z + 4, BLACK))), ...basket(-204, 49, 36, 84, 42, 24),
  ...(full ? [...pile(-222, 50, 36, 6, 21, 32, 22), ...pile(-188, 50, 36, 9, 8, 30, 21), ...envelope(32, 21, SKY, { at: [-206, 74, 38], yaw: 0.2, nod: -1.1 }), ...envelope(32, 21, WHITE, { at: [-190, 75, 34], yaw: -0.3, nod: -1.25, roll: 0.2 })] : pile(-204, 50, 36, 1, 3, 30, 20)),
];
/** Dein Tisch: Hier sitzen wir, Damon arbeitet gegenüber an der Wand. Vom Fuss der Rückwand aus. */
export const YOUR_DESK = { l: -70, r: 228, back: 352, front: 462, t: 74 };
function yourDesk(): Mesh[] {
  const { l, r, back, front, t } = YOUR_DESK;
  return [
    ...rug(80, 400, 232, 118, 7, tone("#8b95ae", "#69738d"), STONE), ...board(l, r, t - 5, t, back, front, OAK, 1.5), ...grain(l + 10, r - 10, t, back + 4, front - 4, 3),
    ...[l + 8, r - 13].flatMap((x) => [back + 8, front - 13].map((z) => plank(x, x + 5, 0, t - 5, z, z + 5, COAL))), ...seat(85, 506, 46, AMBER, COAL), ...mug(204, t, 388, AMBER),
  ];
}
/** Ein ruhiges Bild: ein Umschlag aus wenigen Strichen. */
function picture(x: number, y: number, w: number, h: number): Mesh[] {
  const z = 7, m = y + h / 2;
  return [plank(x - w / 2, x + w / 2, y, y + h, z, z + 3, COAL), plank(x - w / 2 + 4, x + w / 2 - 4, y + 4, y + h - 4, z + 2, z + 3.6, WHITE), plank(x - 22, x + 22, m - 15, m + 15, z + 2, z + 6.5, AMBER), stroke([[x - 21, m + 14, z + 6.9], [x, m - 3, z + 6.9], [x + 21, m + 14, z + 6.9]], 0.9)];
}
const plant = (x: number, z: number): Mesh[] => [pot(x, 0, z, 25, 44, COAL), ...[[0.3, 124, 34, 44], [-0.8, 160, 26, 42], [2.6, 128, 22, 42], [2, 92, 38, 36], [0.9, 150, 14, 46], [-1.7, 172, 22, 40]].flatMap(([yaw, tall, reach, size]) => leaf([x, 38, z], yaw, tall, reach, size, LEAF))];
const step = (x: number, y: number, z: number): Mesh[] => [...board(x - 30, x + 30, y - 4, y, z - 20, z + 24, OAK, 1), ...[-27, 22].map((u) => plank(x + u, x + u + 5, 0, y - 4, z - 16, z + 20, BLACK))];

/** Worum er herumgeht, vom Fuss der Rückwand aus: links, rechts, hinten, vorn. */
const AROUND = [
  [SHELF.l - 4, RIGHT + 4, 0, SHELF.front + 4], [STEP_X - 30, STEP_X + 30, 64, 108], [-258, -150, 0, 64], [PLANT_X - 24, PLANT_X + 24, 86, 134],
  [YOUR_DESK.l, YOUR_DESK.r, YOUR_DESK.back, YOUR_DESK.front], [60, 110, 481, 531], [270, 346, 30, 86],
] as const;
/** Ein Platz, vom Fuss der Rückwand aus, in Einheiten der Welt. */
const spot = (x: number, y: number, z: number): V3 => { const [a, b, c] = fromWall([x, y, z]); return [a / 100, b / 100, c / 100]; };
/** Was das Zimmer ausser seinen Möbeln ausmacht. */
export const POST: Fitting = {
  around: AROUND.map(([l, r, b, f]) => [l, r, b + ROOM.back, f + ROOM.back] as const),
  spots: {
    platz: { at: spot(STEP_X, STEP_Y, STEP_Z), yaw: 0.9, act: "sortiert", from: spot(STEP_X, 0, STEP_Z + 74) },
    pflanze: { at: spot(PLANT_X + 66, 0, PLANT_Z + 44), yaw: -1.05, act: "giesst" },
  },
  things: [
    { word: "Fächer", l: SHELF.l - 4, r: RIGHT + 4, b: 0, t: TOP + 19, z: SHELF.front + ROOM.back, deep: SHELF.front, deed: { post: true } },
    { word: "Pflanze", l: PLANT_X - 50, r: PLANT_X + 50, b: 0, t: 200, z: PLANT_Z + ROOM.back, deed: { plant: true } },
  ],
  // Er sortiert lange am Stück und giesst zwischendurch.
  wishes: [["platz", 4, 9, 5], ["pflanze", 0.4, 0.6, 1]],
};
/** Alle Möbel, ohne Wände: Die baut das Haus. `full` ist `false`, wenn nichts mehr zu tun ist. */
export const post = (full = true): Mesh[] => shift(0, ROOM.back, [
  ...shelf(full), ...incoming(full), ...step(STEP_X, STEP_Y, STEP_Z), ...yourDesk(), ...picture(-204, 150, 76, 92), ...plant(PLANT_X, PLANT_Z),
  // Rechts Pakete, die hinaus sollen
  ...parcel(308, 0, 56, [62, 40, 46], -0.12), ...parcel(302, 40.6, 56, [40, 24, 32], 0.16, CREAM, tone("#c9a676", "#a07f50")),
  ...hung("glocke", 84, 406, 300, COAL),
]);
