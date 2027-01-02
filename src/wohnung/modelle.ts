import { ball, pill, STRIDE, tone, tube, type Mesh, type Tone } from "@/figur3d/formen";
import type { V3 } from "@/figur3d/mathe";
import type { ProjectModel } from "@/lib/projekte";
import { block, lathe, many, slab, stroke, type Shape } from "@/wohnung/bauen";
import { BLACK, flat, plank } from "@/wohnung/bauteile";
import { paint } from "@/wohnung/farbe";

/**
 * Die Projekte als kleine Modelle, wie sie im Projektzimmer auf dem Schrank
 * stehen: eine Burg, ein Festzelt und Damons Wohnung im Kleinen. Jedes hat seine
 * Mitte im Ursprung und ist etwa 112 breit und 84 tief.
 */
const STONE = tone("#f7f1e8", "#d5cabb"), COAL = tone("#3a435c", "#252b40"), OAK = tone("#cf955c", "#a46c3a"), BIRCH = tone("#ecd3a8", "#c9a676"), PAPER = tone("#fffdf6", "#dcd6c8"), YELLOW = tone("#ffc94a", "#dc9c20"), RED = tone("#e2402f", "#ab2b20"), VIOLET = tone("#8a78cf", "#6353a6"), BLUE = tone("#5b9bd3", "#3b73a8"), GREY = tone("#c3bed0", "#948ea8");
/** Die Farbe jedes Projekts, dort wo es im Zimmer vorkommt. */
export const TONES: Record<ProjectModel, Tone> = { burg: VIOLET, zelt: BLUE, wohnung: RED, klotz: OAK };

/** Kleiner machen und hinstellen. Nur das Grundmass, die Richtungen bleiben. */
export function put(meshes: readonly Mesh[], [x, y, z]: V3, k = 1): Mesh[] {
  for (const { data } of meshes) for (let at = 0; at < data.length; at += STRIDE) { data[at] = x + data[at] * k; data[at + 1] = y + data[at + 1] * k; data[at + 2] = z + data[at + 2] * k; }
  return [...meshes];
}
/** Abwechselnd gefärbt, rund um die Achse. */
const striped = (shape: Shape, n: number, a: Tone, b: Tone): Mesh => paint(shape, (f) => { const [x, z] = [0, 2].map((axis) => shape.faces[f].reduce((sum, at) => sum + shape.points[at][axis], 0) / 3); return Math.floor(((Math.atan2(z, x) + Math.PI) / (2 * Math.PI)) * n + 0.001) % 2 ? a : b; });
const ledge = (color: Tone): Mesh[] => [paint(block(0, 0, 0, 112, 5, 84, 1.2, 7), color), stroke([[-54, 4.6, 41.6], [54, 4.6, 41.6]], 1)];
/** Ein Dreieck aus Stoff, von beiden Seiten zu sehen. */
const cloth = ([a, b, c]: readonly [V3, V3, V3], color: Tone): Mesh => paint({ points: [0.8, -0.8].flatMap((d) => [a, b, c].map(([x, y, z]): V3 => [x, y, z + d])), faces: [[0, 2, 1], [3, 4, 5], [0, 1, 4], [0, 4, 3], [1, 2, 5], [1, 5, 4], [2, 0, 3], [2, 3, 5]] }, color);
/** Ein Fähnchen am Mast. */
const pennant = (x: number, y: number, z: number, high: number, color: Tone): Mesh[] => [paint(pill([x, y, z], [x, y + high, z], 0.9, 0.9, 6), BLACK), cloth([[x, y + high, z], [x + 15, y + high - 5, z], [x, y + high - 10, z]], color)];

/** TBC Sim: eine kleine Burg, davor die Gilde als Spielfiguren. */
function castle(): Mesh[] {
  const wall = GREY, dark = tone("#2a2740", "#1b192b");
  const tower = (x: number, z: number, r: number, h: number): Mesh[] => [paint(lathe(x, 4, z, [[0, r], [h, r], [h + 1, r + 2.6], [h + 7, r + 2.6]], 16), wall), paint(lathe(x, h + 10.5, z, [[0, r + 3.4], [r * 1.9, 0.6]], 16), VIOLET), paint(slab(x - 1.6, x + 1.6, h * 0.55, h * 0.55 + 9, z + r - 1, z + r + 0.7), flat(dark))];
  const merlons = (l: number, r: number, y: number, z: number, n: number) => many(n, (k) => { const w = (r - l) / (n * 2 - 1); return plank(l + k * 2 * w, l + (k * 2 + 1) * w, y, y + 5, z - 3, z + 3, wall); });
  const arch = lathe(0, 0, 0, [[0, 9], [1.8, 9]], 18), men: [number, number, Tone][] = [[-30, 27, VIOLET], [-17, 33, YELLOW], [-3, 28, STONE], [12, 33, VIOLET], [26, 27, STONE]];
  return [...ledge(tone("#a9b98c", "#7f9163")),
    plank(-26, 26, 4, 46, -34, -6, wall), ...merlons(-26, 26, 46, -9, 5), plank(-9, 9, 24, 34, -6, -4.6, dark), ...pennant(-4, 46, -20, 32, VIOLET),
    plank(-34, 34, 4, 28, 4, 11, wall), ...merlons(-22, 22, 28, 7.5, 4), ...tower(-37, 6, 10.5, 36), ...tower(37, 6, 10.5, 36), ...tower(-34, -28, 8, 44), ...tower(34, -28, 8, 44),
    paint(slab(-9, 9, 4, 17, 10, 11.8), flat(dark)), paint({ ...arch, points: arch.points.map(([x, y, z]): V3 => [x, 17 - z, 10 + y]) }, flat(dark)),
    ...men.flatMap(([x, z, color]) => [paint(lathe(x, 5, z, [[0, 4.6], [1.5, 4.6], [9, 2.2], [10, 2.2]], 12), color), paint(ball([x, 17, z], [3.5, 3.5, 3.5], 10, 7), color)]),
  ];
}
/** Eventhelper: ein Festzelt mit Wimpeln und einer kleinen Bühne. */
function tent(): Mesh[] {
  const dark = tone("#24304a", "#182136"), line = many(9, (n): V3 => { const t = n / 8; return [12 + 38 * t, 62 - 30 * t - 7 * Math.sin(Math.PI * t), -8 + 34 * t]; });
  return [...ledge(tone("#b9c48f", "#8c9a66")),
    ...put([striped(lathe(0, 5, 0, [[0, 33], [24, 33]], 48), 12, BLUE, PAPER), striped(lathe(0, 28, 0, [[0, 39], [2, 39], [36, 3], [37, 2]], 48), 12, BLUE, PAPER), paint(ball([0, 67, 0], [3, 3, 3], 10, 7), YELLOW)], [-12, 0, -8]), ...pennant(-12, 66, -8, 18, BLUE), plank(-20, -4, 5, 24, 24, 26.4, dark),
    paint(pill([50, 4, 26], [50, 34, 26], 1.1, 1.1, 7), BLACK), paint(tube(line, line.map(() => 0.5), 5), BLACK), ...many(5, (n) => { const [x, y, z] = line[n + 2]; return cloth([[x - 3.4, y, z], [x + 3.4, y, z], [x, y - 8, z]], [YELLOW, BLUE, STONE][n % 3]); }),
    paint(block(32, 5, -18, 30, 7, 26, 1, 8), OAK), plank(19, 45, 12, 34, -31, -28.4, COAL), ...[-1, 1].map((s) => plank(32 + s * 11 - 3, 32 + s * 11 + 3, 12, 22, -26, -21, BLACK)),
  ];
}
/** Damon: seine Wohnung im Kleinen, und er steht darin. */
function home(): Mesh[] {
  const sand = tone("#fbd0a0", "#e0a873"), sky = tone("#9fcfe6", "#73aecb"), green = tone("#9ccf8c", "#73a865"), deep = tone("#6a59bd", "#4b3c97"), cream = tone("#f6f1e6", "#cbbfae");
  return [...ledge(STONE), plank(-50, -2, 5, 38, -38, -34, sand), plank(-2, 50, 5, 38, -38, -34, sky), plank(-50, -46, 5, 38, -38, 2, sand), plank(-50, -46, 5, 38, 2, 38, green), plank(-3, 1, 5, 24, -34, -8, PAPER), plank(-46, -18, 5, 24, 0, 4, PAPER), plank(46, 50, 5, 24, -34, 2, sky), plank(46, 50, 5, 24, 2, 38, deep), plank(18, 46, 5, 24, 0, 4, PAPER),
    plank(10, 34, 14, 31, -34, -33, tone("#e9f6fb", "#bcd8e4")), stroke([[22, 14, -32.8], [22, 31, -32.8]], 0.8), paint(block(-28, 5, -27, 32, 13, 12, 1, 9), COAL), paint(block(22, 5, -21, 30, 9, 13, 2.4, 5), STONE), paint(block(-32, 5, 20, 20, 11, 10, 1, 9), OAK), paint(block(32, 5, 24, 18, 11, 12, 1, 9), COAL), paint(lathe(-14, 5, 30, [[0, 4], [6, 5]], 10), OAK), paint(ball([-14, 15, 30], [6, 7, 6], 10, 7), tone("#3f8f6c", "#24654c")),
    // Er selbst, als Spielfigur
    paint(lathe(4, 5, 22, [[0, 7], [2, 7.4], [13, 5]], 14), RED), paint(block(4, 17, 22, 19, 15, 15, 3.4, 4.4), cream), paint(block(4, 19.6, 29.4, 14, 9.6, 1.4, 0.5, 6), flat(BLACK)), ...[-1, 1].map((s) => paint(tube([[4 + s * 6, 30.5, 22], [4 + s * 9.6, 35, 22], [4 + s * 8.6, 40, 22]], [2.4, 1.8, 0.4], 8), BLACK)),
  ];
}
/** Für ein Projekt, das noch kein eigenes Modell hat: ein Klotz aus hellem Holz. */
const blank = (): Mesh[] => [...ledge(BIRCH), paint(block(0, 5, -4, 52, 34, 40, 1.4, 12), BIRCH), stroke([[-25, 38.6, 15.8], [25, 38.6, 15.8]], 0.9), ...[-25.6, 25.6].map((x) => stroke([[x, 6, 15.8], [x, 38, 15.8]], 0.9))];
export const MODELS: Record<ProjectModel, () => Mesh[]> = { burg: castle, zelt: tent, wohnung: home, klotz: blank };
