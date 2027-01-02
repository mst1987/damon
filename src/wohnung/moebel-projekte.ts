import { pill, tone, type Mesh, type Tone } from "@/figur3d/formen";
import type { V3 } from "@/figur3d/mathe";
import { PROJECT_IDS, PROJECTS } from "@/lib/projekte";
import { block, books, chair, hull, lathe, leaf, lit, many, mug, pot, rug, stroke, type Fitting } from "@/wohnung/bauen";
import { board, cabinet, DEEP, flat, grain, mouse, plank, slats, turned, type Front } from "@/wohnung/bauteile";
import { paint } from "@/wohnung/farbe";
import { MODELS, put, TONES } from "@/wohnung/modelle";

/**
 * Das Zimmer für die eigenen Projekte: ein Arbeitsplatz, wie ihn jemand hat, der
 * viel programmiert. Ein breiter gebogener Schirm steht schräg im Raum, darüber
 * hängen zwei schmale, Damon sitzt davor. An der Wand Holzleisten, davor der
 * Serverschrank und ein niedriger Schrank mit einem Modell je Projekt. Was auf
 * den Schirmen steht, malt `projekt-schirme.ts`.
 *
 * Gebaut wird um den Punkt, der fünf Meter vor der Rückwand in der Mitte liegt,
 * in Einheiten der Figur: links -360, rechts 360, hinten -500, vorn 470. Hinten
 * rechts geht es in die Küche, rechts hinten in den Flur: Beides bleibt frei.
 */
const COAL = tone("#2b323e", "#1b212a"), SLATE = tone("#566274", "#3e4858"), WOOD = tone("#b07a4b", "#855733"), DARKWOOD = tone("#7d5436", "#593a24"), CREAM = tone("#efe6d4", "#cbbfa8"), AMBER = tone("#f0a13c", "#c8781f"), BLACK = tone("#20252e", "#14181f"), JOINT = tone("#11151b", "#0b0e13"), GREEN = tone("#4f8f6c", "#2f674c");

/** Ein Punkt an etwas, das gedreht im Zimmer steht. */
const at = ([x, y, z]: V3, yaw: number, [a, b, c]: V3): V3 => [x + a * Math.cos(yaw) + c * Math.sin(yaw), y + b, z - a * Math.sin(yaw) + c * Math.cos(yaw)];

/** Der Tisch: seine Mitte auf der Platte, und so weit ist er nach links gedreht. */
const DESK = { at: [-78, 68, -286] as V3, yaw: 0.66, half: 166, back: -40, front: 98 };
/** Der grosse Schirm darauf: halbe Breite, so weit wölben sich seine Enden nach vorn, Höhe, und wie hoch er über der Platte anfängt. */
const BIG = { half: 142, sag: 46, high: 106, low: 22, parts: 16 };
/** Ein Bild im Zimmer: die Mitte seiner Unterkante, gedreht, breit, hoch. `bend`: So weit liegt die Mitte hinter den Enden. */
export type Panel = { at: V3; yaw: number; wide: number; high: number; bend?: number };
/** Wo der grosse Schirm sein Bild hat. */
export const SCREEN_BIG: Panel = { at: at(DESK.at, DESK.yaw, [0, BIG.low + 2.8, 1.6]), yaw: DESK.yaw, wide: 2 * BIG.half - 5, high: BIG.high - 5.6, bend: -BIG.sag * 0.965 };
/** Die zwei schmalen darüber, links und rechts: Fuss, Drehung, Breite, Höhe, Unterkante. */
const UPPER = [-1, 1].map((side) => ({ foot: at(DESK.at, DESK.yaw, [69 * side, 0, -8]), yaw: DESK.yaw - 0.16 * side, wide: 132, high: 46, low: 134 }));
export const SCREENS_SIDE: readonly Panel[] = UPPER.map(({ foot, yaw, wide, high, low }) => ({ at: at(foot, yaw, [0, low + 2.2, 0.5]), yaw, wide: wide - 4.4, high: high - 4.4 }));
/** Der niedrige Schrank an der Wand, und wie weit die Modelle darauf auseinander stehen. */
const LOWBOARD = { l: -336, r: 40, b: 8, t: 84, back: -488, front: -440 }, FIRST = -274, STEP = 112;
/** Die Namen vorn am Schrank, je unter seinem Modell. */
export const NAMEPLATES: readonly Panel[] = PROJECT_IDS.map((_, n) => ({ at: [FIRST + n * STEP, 64, LOWBOARD.front + 1], yaw: 0, wide: 62, high: 14.8 }));

/** Hier liegt die Tastatur, und so sitzt er davor: Der Stuhl steht 47 dahinter, sein Sitz 35. */
const KEYS = at(DESK.at, DESK.yaw, [34, 0, 78]), FACE = DESK.yaw + Math.PI;
const behind = (far: number): V3 => [KEYS[0] - Math.sin(FACE) * far, 0, KEYS[2] - Math.cos(FACE) * far];
const CHAIR = behind(47), SEAT = behind(35.3);

/** Eine mechanische Tastatur: fünf Reihen einzelner Kappen, Esc und Eingabe in Bernstein. */
function keys(w: number): Mesh[] {
  const step = (w - 5) / 13, cap = (n: number, row: number, wide: number, color: Tone) => paint(block(-w / 2 + 2.5 + step * n, 3.2, -11.6 + row * 5.8, wide, 2.2, 4.7, 0.6, 6), flat(color));
  return [paint(block(0, 0, 0, w, 3.6, 31, 1.2, 14), COAL), cap(6, 4, step * 3.8, CREAM),
    ...many(65, (k) => [k % 13, Math.floor(k / 13)]).filter(([n, row]) => row < 4 || n < 4 || n > 7).map(([n, row]) => cap(n + 0.5, row, step * 0.82, (row === 0 && n === 0) || (row === 2 && n === 12) ? AMBER : (n + row) % 9 === 4 ? SLATE : CREAM))];
}
/** Der Serverschrank: Rahmen und Einschübe, je Projekt ein Streifen in seiner Farbe. */
function rack(w: number, h: number, tones: readonly Tone[], units = 9): Mesh[] {
  const step = (h - 16) / units, half = w / 2;
  return [
    plank(-half, half, 0, h, -32, 28, COAL), ...[[-half, -half + 3.4, 2, h], [half - 3.4, half, 2, h], [-half, half, h - 3.4, h], [-half, half, 2, 8]].map(([l, r, b, t]) => plank(l, r, b, t, 28, 32, BLACK)), stroke([[-half, h, 32.2], [half, h, 32.2]], 1.2), ...[-half, half].map((x) => stroke([[x, 2, 32.2], [x, h, 32.2]], 1.1)),
    ...many(units, (n): Mesh[] => {
      const b = 9 + n * step, wide = n % 3 === 1, front = plank(-half + 4.4, half - 4.4, b + 0.8, b + step - 0.8, 27, wide ? 31 : 30, wide ? SLATE : BLACK);
      if (wide) return [front, plank(-half + 7, -half + 10, b + 3, b + step - 3, 31, 32.4, flat(tones[Math.floor((n / units) * tones.length)])), ...many(5, (k) => plank(-half + 16 + k * 6, -half + 18.4 + k * 6, b + 3.4, b + step - 3.4, 31, 31.5, JOINT))];
      return [front, ...many(3, (k) => paint(block(half - 20 + k * 5, b + step / 2 - 1.2, 30.4, 2.4, 2.4, 0.8, 0.5, 5), lit(k === 0 && n % 2 ? "#f5ad45" : "#8fc6a4")))];
    }).flat(),
  ];
}
/** Eine Stehlampe: dünner Stab, schlichter Schirm, warmes Licht. */
function standing(x: number, z: number, high: number): Mesh[] {
  const ring = (y: number, r: number): V3[] => many(25, (n): V3 => [x + r * Math.cos((n / 24) * 2 * Math.PI), y, z + r * Math.sin((n / 24) * 2 * Math.PI)]);
  return [paint(lathe(x, 0, z, [[0, 17], [2.6, 17], [3.4, 15]]), BLACK), paint(pill([x, 2, z], [x, high, z], 1.5, 1.5, 9), BLACK), paint(lathe(x, high - 6, z, [[0, 23], [34, 15], [34.2, 0.1]], 24), lit("#f3c276")), stroke(ring(high - 6, 23), 1.1), stroke(ring(high + 28, 15), 1.1)];
}
const plant = (x: number, z: number): Mesh[] => [pot(x, 0, z, 22, 38, WOOD), ...[[0.3, 104, 28, 40], [-0.8, 138, 22, 38], [2.6, 112, 20, 38], [2.0, 82, 34, 34], [0.9, 128, 12, 40], [-1.7, 148, 18, 36]].flatMap(([yaw, tall, reach, size]) => leaf([x, 34, z], yaw, tall, reach, size, GREEN))];
/** Die Kabel laufen in einer Wanne unter der Platte und dann in einer Schiene zum Boden. */
const tray = (l: number, r: number, top: number, z: number, down: number): Mesh[] => [plank(l, r, top - 15, top - 13.4, z - 9, z + 9, BLACK), plank(l, r, top - 15, top - 8, z + 8, z + 9.2, BLACK), plank(down - 4, down + 4, 0, top - 14, z - 4, z + 2, BLACK), ...many(5, (n) => stroke([[down - 4, 10 + n * 10, z + 2.2], [down + 4, 10 + n * 10, z + 2.2]], 0.6))];

/** Das Gehäuse des grossen Schirms: schmale Streifen auf einem Bogen, dahinter der Fuss. */
function curved(): Mesh[] {
  const { half, sag, high, low, parts } = BIG, deep = (x: number) => sag * (x / half) ** 2, x = (n: number) => -half + (2 * half * n) / parts, ring = (y: number): V3[] => many(parts + 1, (n): V3 => [x(n), y, deep(x(n)) + 0.4]);
  const strips = many(parts, (n) => { const [a, b] = [x(n), x(n + 1)], [za, zb] = [deep(a), deep(b)], wide = Math.hypot(b - a, zb - za) + 0.6; return turned([plank(-wide / 2, wide / 2, low, low + high, -7, -1.8, BLACK)], [(a + b) / 2, 0, (za + zb) / 2], -Math.atan2(zb - za, b - a)); }).flat();
  return [...strips, ...[low, low + high].map((y) => stroke(ring(y), 1.3)), ...[-half, half].map((side) => stroke([[side, low, sag + 0.4], [side, low + high, sag + 0.4]], 1.3)), plank(-16, 16, low + 30, low + 66, -14, -6, COAL), plank(-7, 7, 0, low + 60, -20, -14, COAL), paint(block(0, 0, -8, 84, 2.6, 34, 1, 14), COAL)];
}
const upper = ({ foot, yaw, wide: w, high: h, low }: (typeof UPPER)[number]): Mesh[] => turned([plank(-w / 2, w / 2, low, low + h, -4, 0, BLACK), ...[low, low + h].map((y) => stroke([[-w / 2, y, 0.2], [w / 2, y, 0.2]], 1.1)), ...[-w / 2, w / 2].map((x) => stroke([[x, low, 0.2], [x, low + h, 0.2]], 1.1)), plank(-8, 8, low + h / 2 - 8, low + h / 2 + 8, -22, -4, COAL)], foot, yaw);

function desk(): Mesh[] {
  const { at: [x, top, z], yaw, half, back, front } = DESK;
  return [
    ...turned([
      ...board(-half, half, top - 6, top, back, front, WOOD, 1.6), ...grain(-140, 140, top, 10, 94, 5), ...[-146, 132].flatMap((u) => [plank(u, u + 14, 0, 5, -26, 84, BLACK), plank(u + 3, u + 11, 5, top - 6, 18, 34, COAL), plank(u, u + 14, top - 11, top - 6, -24, 82, BLACK)]), ...tray(-150, 150, top, -18, -120),
      ...mug(110, top, 76, AMBER), plank(-112, -74, top, top + 3, 62, 88, SLATE), plank(-110, -77, top + 3, top + 6, 63, 86, CREAM), mouse(86, top, 80, COAL),
      // Die Stange, an der die zwei schmalen Schirme hängen
      plank(-5, 5, top, top + 158, -34, -28, COAL), plank(-92, 92, top + 150, top + 156, -36, -30, COAL),
    ], [x, 0, z], yaw),
    ...turned(keys(78), KEYS, yaw), ...turned(curved(), DESK.at, yaw), ...UPPER.flatMap(upper),
  ];
}

/** Vorn eine Werkbank mit dem, woraus das nächste Modell wird, und am Fenster ein Regal. Zu sehen sind sie von oben. */
const BENCH = { l: -60, r: 170, back: 318, front: 398, t: 74 }, SHELF = { from: 40, to: 240, t: 62 };
function workbench(): Mesh[] {
  const { l, r, back, front, t } = BENCH;
  return [
    ...board(l, r, t - 6, t, back, front, WOOD, 1.5), ...grain(l + 10, r - 10, t, back + 4, front - 4, 4), ...[l + 8, r - 15].flatMap((x) => [back + 8, front - 15].map((z) => plank(x, x + 7, 0, t - 6, z, z + 7, COAL))), plank(l + 8, r - 8, 16, 20, back + 12, front - 12, DARKWOOD),
    ...put(MODELS.klotz(), [70, t, 356], 0.6), plank(-44, 4, t, t + 1.4, 338, 384, SLATE), ...[[-34, 348, AMBER], [-22, 364, CREAM], [-10, 350, CREAM]].map(([x, z, color]) => paint(block(x as number, t + 1.4, z as number, 9, 7, 9, 0.8, 6), color as Tone)), ...mug(142, t, 340, CREAM),
  ];
}
/** Das Regal steht mit dem Rücken zum Fenster. */
const shelf = (): Mesh[] => { const long = (SHELF.to - SHELF.from) / 2; return turned([...board(-long, long, SHELF.t - 5, SHELF.t, 0, 36, WOOD), plank(-long, long, 0, 5, 0, 36, WOOD), plank(-long, long, 5, SHELF.t - 5, 0, 2, DARKWOOD), ...many(4, (n) => plank(-long + (n * (2 * long - 5)) / 3, -long + 5 + (n * (2 * long - 5)) / 3, 5, SHELF.t - 5, 0, 35, WOOD)), ...many(3, (n) => books(-long + 9 + n * 66, 5, 16, 5 + (n % 2), [[SLATE, CREAM, AMBER], [CREAM, GREEN, COAL], [AMBER, COAL, CREAM]][n], n === 1)).flat()], [-352, 0, (SHELF.from + SHELF.to) / 2], Math.PI / 2); };

/** Worum er herumgeht. Der Tisch steht schräg: Dafür liegen Stücke nebeneinander. */
const PARTS = 8, AROUND = [
  ...many(PARTS, (n) => { const { at: mid, yaw, half, back, front } = DESK, u = (k: number) => -half + (2 * half * k) / PARTS, ends = [u(n), u(n + 1)].flatMap((a) => [back, front].map((c) => at(mid, yaw, [a, 0, c]))), [xs, zs] = [0, 2].map((axis) => ends.map((one) => one[axis])); return [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)] as const; }),
  [CHAIR[0] - 32, CHAIR[0] + 32, CHAIR[2] - 32, CHAIR[2] + 32], [LOWBOARD.l, LOWBOARD.r, -500, LOWBOARD.front], [52, 120, -500, -424], [-342, -294, -354, -306], [-345, -305, 270, 310], [BENCH.l, BENCH.r, BENCH.back, BENCH.front], [-360, -312, SHELF.from, SHELF.to],
] as const;
export const PROJEKTE: Fitting = {
  around: AROUND,
  // In Einheiten der Welt (eine sind hundert der Möbel). `from`: Von dort hüpft er hinauf.
  spots: { platz: { at: [SEAT[0] / 100, 0.472, SEAT[2] / 100], yaw: FACE, act: "tippt", from: [1.3, 0, -1.6] } },
  // Was man antippen kann, und was er hier von sich aus tut.
  // Die zwei schmalen führen zu ihrem Projekt. Das Zeichen trägt der grosse, deshalb steht er zuletzt.
  things: [
    ...SCREENS_SIDE.map(({ at: [x, y, z], yaw, wide, high }, n): Fitting["things"][number] => { const half = (wide / 2) * Math.cos(yaw); return { word: n ? "Schirm oben rechts" : "Schirm oben links", l: x - half, r: x + half, b: y, t: y + high, z, deep: 30, deed: { work: n ? 1 : 0 } }; }),
    { word: "Schirm", l: SCREEN_BIG.at[0] - 108, r: SCREEN_BIG.at[0] + 134, b: DESK.at[1], t: SCREEN_BIG.at[1] + SCREEN_BIG.high, z: -262, deep: 90, deed: { work: "gross" } },
  ],
  wishes: [["platz", 4, 9, 1]],
};
export const projekte = (): Mesh[] => [
  ...rug(-20, -226, 330, 210, 9, tone("#3c4858", "#2a3441"), tone("#8a5a36", "#63402a")), ...desk(), ...chair(CHAIR, FACE, 44.5, SLATE, SLATE, false),
  // Holzleisten über die ganze Wand, bis zum Durchgang in die Küche
  ...hull("hangs", [...slats(-350, 136, 84, 300, -488, DARKWOOD, 9, 3), plank(-350, 136, 300, 306, -494, -480, WOOD)]),
  ...turned(rack(66, 200, PROJECT_IDS.map((id) => TONES[PROJECTS[id].model])), [86, 0, -456], 0),
  plank(LOWBOARD.l + 8, LOWBOARD.r - 8, 0, LOWBOARD.b, LOWBOARD.back + 6, LOWBOARD.front - 12, DEEP), ...cabinet(LOWBOARD, COAL, many(4, (n): Front => ({ l: -333.6 + n * 93, r: -241.6 + n * 93, b: 10.4, t: 81.6, grip: "leiste" })), { joint: JOINT, metal: WOOD }),
  ...PROJECT_IDS.flatMap((id, n) => put(MODELS[PROJECTS[id].model](), [FIRST + n * STEP, LOWBOARD.t, -464], 0.78)),
  ...plant(-318, -330), ...standing(-325, 290, 168), ...workbench(), ...shelf(),
];
