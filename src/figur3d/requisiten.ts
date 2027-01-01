import { HOT, INK } from "@/components/kopf";
import { ball, join, loft, paint, pill, placed, ring, tone, tube, turned, type Mesh, type Tone } from "@/figur3d/formen";
import { ink, keyboard } from "@/figur3d/koerper";
import { chain, move, turn, type V3 } from "@/figur3d/mathe";

/**
 * Was Damon für eine Nummer in die Hand nimmt. Im Ursprung liegt jeweils die
 * Stelle, an der er es hält (bei Buch und Gitarre die Mitte); wo es gerade ist,
 * sagt `haltung.ts`.
 */

const white = tone("#ffffff", "#cfc2e2"), dark = tone("#4a4660", "#2b2739", 0.03), steel = tone("#dfe4f5", "#9aa4c8", 0.05), wood = tone("#f0a24a", "#bd6c22", 0.03), brown = tone("#7b4a2c", "#522d19");
const plain = (base: string, shade: string): Tone => tone(base, shade, -1);
const inked = tone(INK, INK);
/** Gedrechselt um die Hochachse: Becher, Pfanne, Kanne. */
const lathe = ([x, y, z]: V3, rows: readonly (readonly [height: number, r: number])[], count = 28) => loft(rows.map(([h, r]) => ring(count, [r, r], 2, (a, b): V3 => [x + a, y + h, z - b])));
function slab([x, y, z]: V3, [w, h, d]: V3, corner = 5) {
  const level = (size: number, up: number) => ring(24, [w * size, d * size], corner, (a, b): V3 => [x + a, y + up, z - b]);
  return loft([level(0.86, -h), level(1, -h * 0.84), level(1, h * 0.84), level(0.86, h)]);
}

function mug(): Mesh {
  const at: V3 = [-12, 0, 0];
  return join(
    paint(lathe(at, [[-8.6, 6.6], [-8, 8], [0, 8.8], [8.6, 9], [9.4, 8.4], [9, 7.6], [6.4, 7.4]]), white, 50), paint(lathe(at, [[5.6, 7.6], [6.6, 7.5], [6.7, 2]]), tone("#8a5230", "#5e331b", -1)),
    paint(tube([[-4.4, 5, 0], [0.6, 4.6, 0], [3, 0.6, 0], [0.4, -3.8, 0], [-4.8, -4.4, 0]], [1.9, 1.9, 1.9, 1.9, 1.9], 9), white),
    // Auf dem Becher steht sein Zeichen, vorn und hinten.
    ...[1, -1].flatMap((face) => [...[1, -1].map((side) => pill([-3 * face, side * 3.4 + 0.4, 8.2 * face], [0.6 * face, 0.4, 8.9 * face], 1.2, 1.2, 7)), pill([4 * face, 3, 8.2 * face], [4 * face, -2.4, 8.2 * face], 1.5, 1.5, 7)].map((mark) => paint(placed(mark, move(...at)), plain(HOT, "#c22f13")))),
  );
}
const steam = (): Mesh => join(...[[-3.4, 0, 1], [3.6, 2.6, -1]].map(([x, up, side]) => paint(tube([[x, up, 0], [x + side * 2.6, up + 5, 0.6], [x - side * 2.2, up + 11, 0], [x + side * 1.4, up + 17, 0]], [0.9, 1.7, 1.5, 0.5], 8), plain("#ffffff", "#e6ecff"))));
function dumbbell(): Mesh {
  const plate = (side: number, from: number, to: number, r: number, color: Tone) => paint(turned([0, 0, 0], ([[from, r - 1.6], [from + 0.9, r], [to - 0.9, r], [to, r - 1.6]] as const).map(([x, size]) => [x * side, size] as const).sort((a, b) => a[0] - b[0]), 24), color, 50);
  return join(paint(turned([0, 0, 0], [[-25, 2.4], [25, 2.4]], 14), steel), ...[-1, 1].flatMap((side) => [plate(side, 11, 15.4, 11.4, dark), plate(side, 15.4, 19, 9, tone("#f25538", "#c13219", 0.02)), plate(side, 20, 22, 4, steel)]));
}
function football(): Mesh {
  // Zwölf dunkle Flecken an den Ecken eines Zwanzigflächners.
  const g = (1 + Math.sqrt(5)) / 2, corners = ([[0, 1, g], [1, g, 0], [g, 0, 1]] as V3[]).flatMap(([x, y, z]) => [1, -1].flatMap((a) => [1, -1].map((b): V3 => (x === 0 ? [0, a * y, b * z] : z === 0 ? [a * x, b * y, 0] : [a * x, 0, b * z]))));
  return join(paint(ball([0, 0, 0], [12, 12, 12], 26, 18), white), ...corners.map(([x, y, z]) => { const k = 11.1 / Math.hypot(x, y, z); return paint(ball([x * k, y * k, z * k], [4, 4, 4], 12, 8), plain("#3a3247", "#1f1a28")); }));
}
/** Der Controller liegt, wie er ihn hält: Knöpfe oben unter seinen Daumen, die Schultertasten vorn, von ihm weg, und die Griffe zeigen zu ihm. */
function gamepad(): Mesh {
  const shell = tone("#ffffff", "#b9c0e4", 0.03), mint = tone("#5cf0c8", "#22ad92", 0.02), top = (x: number, y: number, z: number): V3 => [x, y + 7, z];
  return join(
    paint(loft([[-2.4, 19, 6.4], [-1, 24, 9.4], [4.4, 24.6, 9.8], [7.2, 21.6, 7.4]].map(([y, x, z]) => ring(36, [x, z], 2.9, (a, b): V3 => [a, y, 8 - b]))), shell, 50),
    ...[-1, 1].flatMap((side) => [
      paint(tube([[side * 17, 2, 7], [side * 21.4, 0.8, 0], [side * 24.4, -3.4, -10]], [6.6, 6.6, 5.2], 14), shell),
      paint(slab([side * 14, 4.8, 17], [7, 2.3, 2.6], 4), mint), paint(slab([side * 14, -0.2, 16.4], [5.4, 2, 2], 4), dark),
      paint(lathe(top(side * 7.6, 0, 4), [[-1, 2.4], [1.6, 2.4], [2, 4], [3.8, 4], [4.2, 2.8]], 18), dark, 50),
    ]),
    ...([[0, 3, "#57c9ae"], [3, 0, "#f25538"], [-3, 0, "#4f8fe0"], [0, -3, "#ffcf45"]] as const).map(([x, z, color]) => paint(ball(top(-15.4 + x, 0, 9.4 + z), [1.8, 1.6, 1.8], 10, 6), plain(color, color))),
    paint(pill(top(12.6, 0.3, 9.4), top(18.2, 0.3, 9.4), 1.5, 1.5, 7), ink), paint(pill(top(15.4, 0.3, 6.6), top(15.4, 0.3, 12.2), 1.5, 1.5, 7), ink),
    paint(slab([0, 2.4, 17.6], [4.4, 1.3, 1.3], 4), plain(HOT, "#c22f13")),
  );
}
function guitar(): Mesh {
  const outline = (size: number, z: number) => ring(56, [1, 1], 2, (a, b): V3 => { const up = Math.atan2(a, b), r = (15.6 + 3.6 * Math.cos(2 * up) - 2 * Math.cos(up) - 1.7 * Math.cos(4 * up)) * size; return [a * r, b * r, z]; });
  const along = (x: number, from: number, to: number, r: number, color: Tone) => paint(pill([x, from, 6.4], [x, to, 6.4], r, r, 6), color);
  return join(
    paint(loft([outline(0.92, -5), outline(1, -4), outline(1, 4), outline(0.92, 5)]), wood, 50), paint(loft([outline(0.84, 4.9), outline(0.8, 5.4)]), plain("#ffc070", "#e0913f"), 50),
    paint(placed(ball([0, 0, 0], [5.2, 5.2, 1], 18, 6), move(0, 4, 5.2)), inked), paint(slab([0, -9.6, 5.8], [6.4, 1.4, 1.2]), brown),
    paint(slab([0, 34, 3.6], [2.7, 23, 1.8]), brown), paint(slab([0, 61, 3], [4.2, 6.6, 1.8]), wood), ...[-1, 1].flatMap((side) => [57.4, 61, 64.6].map((y) => paint(ball([side * 5.6, y, 3], [1.7, 1.3, 1.3], 8, 6), steel))),
    ...[20, 27, 34, 41, 48].map((y) => paint(pill([-2.4, y, 5.6], [2.4, y, 5.6], 0.5, 0.5, 5), plain("#e8d3b8", "#c9ab88"))), ...[-1.8, -0.6, 0.6, 1.8].map((x) => along(x, -9, 58, 0.32, plain("#fff6e6", "#e6d3bd"))),
  );
}
function book(): Mesh {
  // Wir sehen es von aussen: zwei Deckel, in der Mitte der Rücken, oben schauen die Seiten heraus.
  const half = (side: number) => { const at = chain(move(side * 1.4, 0, 0), turn(0, side * 0.34, 0)); return [paint(placed(slab([side * 9.6, 0, 0], [9.6, 13.4, 1.2], 9), at), tone("#4f8fe0", "#2f62ab"), 40), paint(placed(slab([side * 9, 0.8, -2.4], [8.8, 13, 1.8], 9), at), tone("#fff8ea", "#dccdb6"), 40)]; };
  const mark = chain(move(1.4, 0, 0), turn(0, 0.34, 0));
  return join(...half(-1), ...half(1), paint(pill([0, -12.6, 1], [0, 12.6, 1], 2, 2, 10), tone("#3a74c4", "#234e8c")), paint(placed(ball([10, 3, 1.4], [4.4, 4.4, 0.8], 16, 6), mark), plain("#ffcf45", "#dd9a1c")), ...[-5, -8].map((y) => paint(placed(pill([5.6, y, 1.6], [14.4, y, 1.6], 0.8, 0.8, 6), mark), plain("#ffffff", "#d3e0f6"))));
}
const page = (): Mesh => paint(slab([8.6, 1, 0], [8.4, 12.6, 0.35], 9), tone("#fff8ea", "#dccdb6"), 40);
function camera(): Mesh {
  const c = 0, lens = (rows: readonly (readonly [number, number])[], color: Tone) => paint(placed(turned([0, 0, 0], rows, 24), chain(move(c, -1, 0), turn(0, -Math.PI / 2, 0))), color, 50);
  return join(
    paint(slab([c, 0, 0], [15.4, 10, 5.6], 5), dark), paint(slab([c, -4.6, 0.4], [15.6, 3.4, 5.8], 5), tone("#8a5a3b", "#5e3a26")), paint(slab([c, 11.4, -0.4], [6.4, 2.6, 4], 4), dark), paint(slab([c + 10.6, 11, 0], [2.8, 1.4, 2.8], 3), tone(HOT, "#c22f13")),
    lens([[4.6, 8], [5.4, 9.2], [9, 9.2], [10, 8.2], [14, 8.2], [15, 7.4], [14.4, 6.2]], steel), lens([[13.2, 6.6], [14, 5.6], [15, 3.4], [15.3, 1]], tone("#38184a", "#220c2e", 0.09)), paint(ball([c - 11, 6, 5.4], [2.4, 1.8, 1], 10, 6), plain("#fff3c9", "#e6cf8a")),
  );
}
/** Ein Lichtblitz: ein Stern ohne Kontur. */
function flash(): Mesh {
  const points = (size: number, z: number) => Array.from({ length: 24 }, (_, step): V3 => { const a = (step / 24) * Math.PI * 2, r = (step % 2 ? 0.36 : step % 4 ? 0.72 : 1) * size; return [Math.cos(a) * r, Math.sin(a) * r, z]; });
  return paint(loft([points(14, -1), points(34, 0), points(14, 1)]), plain("#ffffff", "#fff6d8"), 20);
}
function pan(): Mesh {
  return join(
    paint(lathe([-32, 0, 5], [[-4, 11.5], [-3.2, 13.4], [3, 17], [3.8, 16.6], [3.4, 15.8], [-2, 12.6], [-2.4, 2]], 32), dark, 46),
    paint(tube([[-16.4, 1.4, 3], [-8, 2.4, 1], [6, 2.4, 0]], [1.8, 2.3, 2.6], 10), brown),
  );
}
function pancake(): Mesh {
  return join(paint(lathe([0, 0, 0], [[-1.6, 11], [-0.9, 13], [0.9, 13.2], [1.7, 11.4]], 28), tone("#ffce73", "#dd9438"), 60), paint(lathe([0, 0, 0], [[1.3, 10.6], [2, 10], [2.1, 1]], 24), plain("#d98a3a", "#b0661f")), paint(slab([1, 3, 0], [3.2, 1.2, 2.8], 4), tone("#fff0a8", "#e6c45c")));
}
function can(): Mesh {
  const tin = tone("#57c9ae", "#2f9580", 0.03);
  return join(
    paint(lathe([-15, -8, 0], [[-9, 10.4], [-8.2, 11.6], [7, 10], [8, 9.2], [7.6, 8.2], [4, 8]], 28), tin, 50), paint(tube([[-23, -12, 0], [-33, -7, 1], [-43, 5, 2]], [3.6, 2.7, 2.2], 10), tin),
    paint(placed(loft([[-1.6, 2], [0, 5.4], [2.4, 6], [3, 5]].map(([y, r]) => ring(18, [r, r], 2, (a, b): V3 => [a, y, -b]))), chain(move(-44, 6.6, 2), turn(0, 0, 0.9))), tone("#8fe6d0", "#4fb39c")),
    paint(tube([[-22, 0, 0], [-15, 7.6, 0], [-4, 7, 0], [2, 0, 0], [-1, -11, 0], [-6, -14, 0]], [2, 2.2, 2.2, 2.2, 2.2, 2], 9), tin),
  );
}
function flower(): Mesh {
  const green = tone("#58a65c", "#367a41"), petal = tone("#ff8ab0", "#dd5c88"), [x, y] = [3, 38];
  return join(
    paint(tube([[0, 0, 0], [-2, 12, 0], [1.4, 25, 0], [x, y, 0]], [1.9, 1.8, 1.6, 1.5], 8), green), paint(placed(ball([8, 0, 0], [8.4, 3, 4], 14, 8), chain(move(-1.6, 11, 1), turn(0, 0, 0.5))), green), paint(placed(ball([-7.6, 0, 0], [7.8, 2.8, 3.8], 14, 8), chain(move(0, 18, 1), turn(0, 0, -0.5))), green),
    ...Array.from({ length: 6 }, (_, step) => { const a = (step / 6) * Math.PI * 2 + 0.3; return paint(placed(ball([0, 0, 0], [5.6, 4.6, 2.6], 14, 8), chain(move(x + Math.cos(a) * 7.6, y + Math.sin(a) * 7.6, 1), turn(0, 0, a))), petal); }), paint(ball([x, y, 2.6], [5, 5, 3.4], 16, 10), tone("#ffcf45", "#dd9a1c")),
  );
}

/** Ein Ballen von dem Wölkchen, in dem Grosses auftaucht und verschwindet. */
const puff = (): Mesh => paint(ball([0, 0, 0], [1, 1, 1], 16, 11), tone("#ffffff", "#d5cdf0"));

export const PROPS = {
  becher: mug, dampf: steam, hantel: dumbbell, ball: football, controller: gamepad, gitarre: guitar, buch: book, seite: page, kamera: camera, blitz: flash, pfanne: pan, fladen: pancake, kanne: can, blume: flower, tastatur: keyboard, wolke: puff,
  tropfen: () => join(paint(ball([0, 0, 0], [3, 4.4, 3], 12, 8), plain("#4f8fe0", "#2f62ab")), paint(ball([-0.9, 1.2, 1.6], [1.2, 1.6, 1.4], 8, 6), plain("#e6f6ff", "#bfe2f7"))),
} satisfies Record<string, () => Mesh>;
export type PropName = keyof typeof PROPS;

/** Was vorn und hinten gleich aussieht, wird für die andere Hand gedreht statt gespiegelt. Sonst stünde sein Zeichen verkehrt herum darauf. */
export const TWO_FACED: ReadonlySet<PropName> = new Set<PropName>(["becher"]);

/** Was in einem Wölkchen kommt und geht, und wie gross das sein muss: seine Mitte am Ding und sein Halbmesser. */
export const PUFFS: Partial<Record<PropName, readonly [at: V3, r: number]>> = {
  becher: [[-9, 0, 0], 15], hantel: [[0, 0, 0], 22], ball: [[0, 0, 0], 17], controller: [[0, 2, 4], 27], gitarre: [[0, 12, 0], 30], buch: [[0, 0, 0], 24], kamera: [[0, 0, 4], 20], pfanne: [[-24, 0, 4], 26], kanne: [[-19, -4, 0], 25], tastatur: [[0, 0, 0], 34],
};
