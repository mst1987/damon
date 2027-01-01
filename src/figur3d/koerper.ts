import { GOLD, HOT, INK, RED, RED_DARK, SKIN, SKIN_DARK, SKIN_LIGHT } from "@/figur3d/farben";
import { ball, hoop, join, loft, paint, patch, pill, rails, ring, tone, tube, turned, type Mesh, type Tone } from "@/figur3d/formen";
import { add, between, chain, clamp, move, point, stretch, times, type M4, type V3 } from "@/figur3d/mathe";

/**
 * Damons Körper, Teil für Teil. Maße in den Einheiten der Zeichnung
 * (`damon.tsx`): Der Boden liegt bei y = 0, er ist gut 210 hoch und schaut nach
 * +z. Jedes Teil steht schon an seinem Platz; die Gelenke unten sagen, worum es
 * sich dreht.
 */

export const JOINTS = {
  hip: [0, 36, 0] as V3,
  neck: [0, 88, 0] as V3,
  /** Um diesen Punkt überschlägt er sich. */
  middle: [0, 82, 0] as V3,
  shoulder: [25, 75, -1] as V3,
  leg: [13.5, 33, 0] as V3,
  tail: [5, 33, -21] as V3,
};
/** Ober- und Unterarm, Ober- und Unterschenkel. */
export const BONES = { upperArm: 28, lowerArm: 27, thigh: 15.5, shin: 15 };
/** So lang sind die Beine, wenn er sitzt oder liegt: Im Stehen steckt ein gutes Stück davon im Pulli. */
export const SEATED = { thigh: 29, shin: 22.5 };
/** So viel höher, als die Gelenke oben sagen, steht der Rumpf auf seinen Beinen: Dazwischen sieht man die Hose. */
export const RISE = 15.5;
/** Der Schuh unter dem Knöchel: wie hoch er sitzt, und wo Ballen und Ferse den Boden berühren. */
export const SHOE = { high: 18, ball: 12, toe: 26, spring: 4.5, heel: -13 };
/** Vor dem Ballen biegt sich die Sohle nach oben, damit er darauf abrollen kann. */
const toeUp = <T extends { points: readonly V3[] }>(shape: T): T => ({ ...shape, points: shape.points.map(([x, y, z]): V3 => [x, y + SHOE.spring * (Math.max(0, z - SHOE.ball) / (SHOE.toe - SHOE.ball)) ** 2, z]) });

const PLUM = "#4a4240", PLUM_DARK = "#2a2423", LILAC = "#a08ce6", LILAC_DARK = "#7a63c8";
const skin = tone(SKIN, SKIN_DARK, 0.022), red = tone(RED, RED_DARK), rib = tone("#d94327", "#a82912");
/** Kleine Striche in Tusche; sie bekommen keine eigene Kontur. */
const ink = tone(INK, INK, -1), rim = tone(INK, INK), white = tone("#fffaf0", "#cfc3b2"), cream = tone(SKIN_LIGHT, "#dcc4bd"), gold = tone(GOLD, "#e0a021");
/** Hörner, Schweif und Hände. */
export const DUSK = tone("#4b4341", "#1f1a19");
export const TONES = { red, plum: tone(PLUM, PLUM_DARK), white };

const around = (half: readonly [number, number], corner: number, y: number, z = 0, count = 32) =>
  ring(count, half, corner, (a, b): V3 => [a, y, z - b]);

/** Radien entlang einer Linie, gleichmässig zwischen den Stützwerten verteilt. */
const taper = (count: number, ...knots: number[]) => Array.from({ length: count }, (_, step) => {
  const at = (step / (count - 1)) * (knots.length - 1), low = Math.min(Math.floor(at), knots.length - 2);
  return knots[low] + (knots[low + 1] - knots[low]) * (at - low);
});

// --- Kopf ----------------------------------------------------------------------
/** Das Gehäuse, so wie es gezeichnet ist. Auf dem Körper sitzt es kleiner: `SKULL` bringt alles am Kopf auf sein Mass, der untere Rand bleibt, wo er ist. */
export const HEAD = { x: 0, y: 135, half: [60.5, 48.5] as const };
const HEAD_SIZE = 0.84, CHIN = 86.5;
export const SKULL: M4 = chain(move(0, CHIN * (1 - HEAD_SIZE), 0), stretch(HEAD_SIZE));
/** Wie viel Platz der Kopf wirklich braucht: seine Mitte, und wie weit er nach jeder Seite reicht. */
export const HEADROOM = { at: point(SKULL, [HEAD.x, HEAD.y, -8]), half: [HEAD.half[0] * HEAD_SIZE, HEAD.half[1] * HEAD_SIZE, 42 * HEAD_SIZE] as const };
/** Der Schirm: seine Mitte in der Zeichnung ist 105/86. */
export const SCREEN = { half: [52.8, 39.2] as const, y: 135.6, z: 27.5, bulge: 7.5, corner: 4.2 };

const plate = (half: readonly [number, number], z: number, corner = 3.7, y = HEAD.y) => ring(44, half, corner, (a, b): V3 => [a, y + b, z]);

/** Das Gehäuse: hinten die Bildröhre, vorn der Rahmen, darin eine Stufe in Tusche bis zum Schirm. */
function casing(): Mesh[] {
  const shell = loft([
    plate([26, 19], -56, 3), plate([30, 23], -53, 3), plate([32, 25], -41, 3),
    plate([41, 31], -40), plate([48, 37.5], -36), plate([55, 43.5], -24), plate([59, 47.2], -8), plate([60.5, 48.5], 8), plate([60.5, 48.5], 20),
    plate([59.2, 47.3], 27.5), plate([57.4, 45.4], 31.6), plate([55.2, 42.4], 33.4), plate([53.4, 39.8], 33),
  ], { end: false });
  const step = loft([plate([53.4, 39.8], 33), plate([52.6, 39], 31), plate([52.2, 38.6], 24)], { start: false, end: false });
  return [
    paint(shell, skin, 70), paint(step, rim, 80),
    // Hinten Lüftungsschlitze und ein Kabelstutzen, vorn Lautsprecher.
    ...[-8, 0, 8].map((y) => paint(pill([-14, 138 + y, -56.4], [14, 138 + y, -56.4], 1.7), ink)),
    ...[-37, -29, -21].map((x) => paint(pill([x - 2.4, 91.6, 31.9], [x + 2.4, 91.6, 31.9], 1.2, 1.2, 8), ink)),
  ];
}

/**
 * Ein Horn: Es sitzt mit eigenem Fuss auf der Ecke des Gehäuses, geht aussen bündig
 * mit der Seitenwand hinauf und biegt sich zur Spitze nach innen. Schlank und überall glatt.
 */
function horn(hood: boolean): Mesh[] {
  // Mit Kapuze sitzt es höher, damit genug davon aus dem Stoff schaut.
  const count = 22, [a, b, c, d] = ([[-47, 166, 1], [-52.5, 181, 1], [-64, 192, 0], [-50.5, 204, -1]] as V3[]).map((at) => (hood ? add(at, [-3, 11, 0]) : at));
  const line = Array.from({ length: count }, (_, step): V3 => {
    const t = step / (count - 1), s = 1 - t;
    return [0, 1, 2].map((axis) => s ** 3 * a[axis] + 3 * s * s * t * b[axis] + 3 * s * t * t * c[axis] + t ** 3 * d[axis]) as unknown as V3;
  });
  const radius = line.map((_, step) => 1.2 + 7.5 * (1 - step / (count - 1)) ** 0.9), sides = rails(line);
  // Wo er aus dem Gehäuse kommt, läuft eine feine Naht herum. So hat das Horn aus jeder Richtung einen klaren Fuss.
  const foot = Array.from({ length: 24 }, (_, turn): V3 => {
    const angle = (turn / 24) * Math.PI * 2, skinAt = (step: number) => add(line[step], add(times(sides[step].across, Math.cos(angle) * radius[step]), times(sides[step].over, Math.sin(angle) * radius[step])));
    const over = ([x, y]: V3) => (hood ? (Math.abs(x) / HOOD.half[0]) ** HOOD.corner + ((y - HEAD.y) / (HOOD.half[1] * vault(x / HOOD.half[0]))) ** HOOD.corner : (Math.abs(x) / 60.4) ** 3.7 + (Math.abs(y - HEAD.y) / 48.4) ** 3.7) - 1, step = Math.max(1, line.findIndex((_, each) => over(skinAt(each)) > 0));
    const [low, high] = [skinAt(step - 1), skinAt(step)], [a0, b0] = [over(low), over(high)];
    return between(low, high, clamp(-a0 / (b0 - a0), 0, 1));
  });
  return [paint(tube(line, radius, 20), { ...DUSK, gloss: 0.02 }), paint(tube([...foot, foot[0]], [...foot, 0].map(() => 1.2), 6), ink)];
}
const mirrored = (mesh: Mesh): Mesh => {
  // Spiegeln kehrt auch den Umlauf der Dreiecke um.
  const data = mesh.data.slice(), index = mesh.index.slice();
  for (let at = 0; at < data.length; at += 16) { data[at] *= -1; data[at + 3] *= -1; data[at + 6] *= -1; }
  for (let at = 0; at < index.length; at += 3) [index[at + 1], index[at + 2]] = [index[at + 2], index[at + 1]];
  return { data, index };
};

const shifted = (x: number, { data, index }: Mesh): Mesh => ({ data: data.map((value, at) => (at % 16 ? value : value + x)), index });

const shade = tone("#43110d", "#43110d"), stitch = tone("#a82912", "#701708", -1);
/** Die Kapuze an ihrer weitesten Stelle, und wie hoch sie sich über der Mitte wölbt. */
const HOOD = { half: [70, 58] as const, corner: 2.7, dome: 0.13 };
const vault = (across: number, dome = HOOD.dome) => 1 + dome * (1 - across * across);

/**
 * Die Kapuze, über den Kopf gezogen: weicher Stoff rund um das Gehäuse. Vorn schaut der
 * Rahmen heraus, dazwischen ist es dunkel, unten läuft sie spitz in den Kragen, hinten
 * hängt ein Zipfel. Die Hörner stecken durch.
 */
function hoodUp(): Mesh[] {
  const count = 52;
  const cloth = (wide: number, high: number, z: number, corner = HOOD.corner, dome = HOOD.dome, dip = 0) => ring(count, [wide, high], corner, (a, b): V3 =>
    [a, HEAD.y + b * (b > 0 ? vault(a / wide, dome) : 1 + dip * (1 - Math.abs(a) / wide) ** 3), z]);
  const outside = [
    cloth(18, 17, -66), cloth(34, 30, -61), cloth(49, 42.5, -51), cloth(60, 51, -37), cloth(67.5, 56.5, -19), cloth(...HOOD.half, 0), cloth(69.5, 57.5, 15, 2.7, 0.13, 0.05),
    cloth(67.8, 55.8, 27, 2.75, 0.14, 0.1), cloth(66.6, 54.2, 31.6, 2.75, 0.15, 0.14), cloth(65, 52.4, 32.8, 2.8, 0.15, 0.16), cloth(63.8, 51, 30.8, 2.9, 0.15, 0.16),
  ];
  const inside = [cloth(63, 50.3, 24, 3.1, 0.13, 0.12), cloth(61.8, 49.6, 6, 3.5, 0.04)], rows = outside.length - 1;
  // Die Nähte: einmal rund um die Öffnung, und von der Stirn über den Scheitel bis in den Nacken.
  const edge = cloth(69.4, 57.4, 16.5, 2.7, 0.13, 0.06), middle = [...outside.slice(0, 7).map((row) => row[count / 4]).reverse(), ...outside.slice(0, 7).map((row) => row[(count / 4) * 3])];
  const thread = (line: readonly V3[]) => paint(tube(line, line.map(() => 0.75), 6), stitch);
  return [
    paint(loft([...outside, ...inside], { end: false }), (face) => (Math.floor(face / (count * 2)) < rows || face >= (rows + 2) * count * 2 ? red : shade), 70),
    thread([...edge, edge[0]]), thread(middle),
    paint(tube([[0, 166, -40], [0, 176, -54], [0, 179.5, -65], [0, 177, -75], [0, 169.5, -82], [0, 160, -84.5]], [26, 19.5, 14.5, 10.5, 7, 4], 20), red),
  ];
}

/** Die Glasscheibe, leicht gewölbt. Zu jedem Punkt gehört sein Platz in der Zeichnung des Gesichts. */
export function screen(): { data: Float32Array; index: Uint16Array } {
  const rings = [1, 0.97, 0.9, 0.78, 0.62, 0.44, 0.24].map((size) =>
    ring(44, [SCREEN.half[0] * size, SCREEN.half[1] * size], SCREEN.corner, (a, b): V3 => [a, SCREEN.y + b, SCREEN.z + SCREEN.bulge * (1 - size * size)]));
  const { points, faces } = loft(rings, { start: false });
  return {
    data: new Float32Array(points.flatMap(([x, y, z]) => [x, y, z, x + 105, 222 - y])),
    index: new Uint16Array(faces.flat()),
  };
}

// --- Rumpf ---------------------------------------------------------------------
const TORSO: [number, number, number][] = [
  // Höhe, halbe Breite, halbe Tiefe
  [26, 30.4, 21.8], [30, 33, 24], [37.6, 33.5, 24.4], [46, 33, 24.2], [56, 31.9, 23.3], [66, 29.8, 21.6], [75, 26.6, 19.2], [83, 21.8, 15.4], [90, 16, 11.4],
];
/** Halbe Breite und halbe Tiefe des Pullis in dieser Höhe. */
export function torsoHalf(y: number): readonly [number, number] {
  const at = clamp(y, TORSO[0][0], TORSO[TORSO.length - 1][0]), over = Math.max(1, TORSO.findIndex(([height]) => height >= at)), [low, high] = [TORSO[over - 1], TORSO[over]];
  const t = (at - low[0]) / (high[0] - low[0]);
  return [low[1] + (high[1] - low[1]) * t, low[2] + (high[2] - low[2]) * t];
}
/** Wie weit der Pulli an dieser Stelle nach vorn reicht. */
export function torsoFront(x: number, y: number): number {
  const [wide, deep] = torsoHalf(y);
  return deep * Math.max(0, 1 - Math.min(1, Math.abs(x) / wide) ** 2.4) ** (1 / 2.4);
}

/** Die Bauchtasche: halbe Breite unten, wie schräg die Eingriffe stehen, Unterkante, Höhe und wie weit sie absteht. */
export const POCKET = { wide: 22.5, slant: 9.2, low: 38.6, high: 19, deep: 9.4 };
const lining = tone("#6e1a12", "#6e1a12");

function torso(hood: boolean): Mesh[] {
  const body = loft(TORSO.map(([y, x, z]) => around([x, z], 2.4, y)));
  const band = loft([around([30.4, 21.8], 2.4, 25.4), around([33.7, 24.8], 2.4, 27.4), around([34.6, 25.5], 2.4, 32), around([34, 25.1], 2.4, 36.6), around([32.2, 23.5], 2.4, 38)]);
  const ribs = Array.from({ length: 34 }, (_, step) => {
    const angle = (step / 34) * Math.PI * 2, [c, s] = [Math.cos(angle), Math.sin(angle)];
    const [x, z] = [Math.sign(c) * Math.abs(c) ** (2 / 2.4) * 34.5, Math.sign(s) * Math.abs(s) ** (2 / 2.4) * 25.4];
    return paint(pill([x, 28.8, z], [x, 35, z], 1, 1, 6), tone("#96230f", "#731606", -1));
  });
  // Die Tasche ist ein Beutel: oben und unten angenäht, an den Seiten steht sie offen. Dort gehen die Hände hinein.
  const place = (u: number, v: number, off: number): V3 => { const [x, y] = [u * (POCKET.wide - v * POCKET.slant), POCKET.low + v * POCKET.high]; return [x, y, torsoFront(x, y) + off]; };
  const bulge = (u: number, v: number) => 1.8 + POCKET.deep * Math.sin(v * Math.PI) ** 0.5 * (1 - 0.14 * u * u);
  const columns = 14, rows = 12, pocket = patch(columns, rows, (u, v) => place(u, v, bulge(u, v)), (u, v) => place(u, v, -2));
  // Erst kommt das Vorderteil, dann die Säume, zuletzt die beiden offenen Seiten: Darin ist es dunkel.
  const open = 2 * columns * rows + 4 * columns, part = (count: number, at: (t: number) => V3, r = 1.15) => { const line = Array.from({ length: count + 1 }, (_, step) => at(step / count)); return paint(tube(line, line.map(() => r), 7), ink); };
  const hem = (u: number, v: number) => place(u, v, bulge(u, v) + 0.1);
  const seams = [part(14, (t) => hem(t * 2 - 1, 1)), part(12, (t) => hem(-1.05, t), 1.5), part(12, (t) => hem(1.05, t), 1.5)];
  // Die Kapuze: vorn ein dicker Kragen, hinten hängt der Beutel.
  const collar = hoop([0, 84, 1], [23.5, 17.4], [9.6, 8], 0.2), bag = ball([0, 76, -17.5], [23, 16, 11.6], 20, 12);
  const lace = (x: number, low: number): Mesh[] => [
    paint(tube([[x * 0.9, 76, 25.4], [x, 70, torsoFront(x, 70) + 3], [x * 1.05, low, torsoFront(x, low) + 2.6]], [2.1, 2.1, 2.1], 8), cream),
    paint(pill([x * 1.05, low, torsoFront(x, low) + 2.6], [x * 1.05, low - 3.6, torsoFront(x, low - 3.6) + 2.6], 2.6, 2.6, 8), gold),
  ];
  return [
    paint(body, red), paint(band, rib), ...ribs, paint(pocket, (face) => (face < open ? red : lining), 50), ...seams, paint(collar, red), ...(hood ? [] : [paint(bag, red)]),
    // Darunter trägt er einen Rolli; man sieht ihn, wenn er den Kopf in den Nacken legt.
    paint(loft([around([17, 13], 2.2, 78, -2), around([15.5, 12], 2.2, 90, -2), around([15, 11.5], 2.2, 99, -3)]), TONES.plum), ...lace(-8, 62.5), ...lace(8, 65),
  ];
}

// --- Turnschuh: im Ursprung sitzt der Knöchel -----------------------------------
/** Ein hoher Turnschuh: helle Sohle, rote Kappe, ein Schaft um den Knöchel, die Zunge und drei rote Bänder davor. */
function shoe(): Mesh {
  const level = (half: readonly [number, number], corner: number, y: number, z: number) => around(half, corner, y, z, 30), { high } = SHOE;
  const sole = toeUp(loft([level([12.4, 19.4], 2.5, -high, 7), level([13.9, 21], 2.5, -high + 1, 7), level([14, 21.1], 2.5, -high + 4.2, 7), level([13.2, 20.2], 2.5, -high + 5.6, 7)]));
  const upper = loft([level([12.9, 19.6], 2.4, -high + 4.6, 6.8), level([13, 19], 2.3, -10, 6.2), level([12.3, 16.8], 2.2, -6.8, 4.2), level([11.1, 13.4], 2.1, -3.6, 1.6), level([10.2, 11.4], 2, -0.4, 0), level([10, 10.9], 2, 2.6, -0.6), level([10.3, 11.2], 2, 5.4, -0.8), level([9.6, 10.4], 2, 6.4, -0.8)]);
  const cap = toeUp(ball([0, -10.9, 17.4], [12, 6.8, 9.9], 20, 12)), heel = ball([0, -7.8, -8.4], [8, 5.4, 5.2], 16, 10);
  const collar = hoop([0, 5.4, -0.8], [9.4, 10.3], [1.4, 1.6], 0, 28);
  // Die Zunge steht vorn aus dem Schaft heraus.
  const tongue = loft(([[-6.4, 6.8, 18.2], [-1.4, 6.6, 13.2], [3, 6.3, 11.2], [6.6, 6.2, 11.2], [9.4, 5.6, 11.9], [10.6, 4, 12.2]] as const).map(([y, wide, z]) => around([wide, 1.9], 3, y, z, 20)));
  const lace = (y: number, z: number) => paint(tube([[-7.6, y - 0.9, z - 2.6], [-4.6, y, z - 0.3], [0, y + 0.3, z + 0.3], [4.6, y, z - 0.3], [7.6, y - 0.9, z - 2.6]], [1.9, 2, 2, 2, 1.9], 8), { ...red, gloss: -1 });
  // Wer sitzt, zeigt die Sohle: Rillen und ein roter Fleck unter dem Ballen.
  const tread = [-5.5, -1, 3.5].map((z) => paint(pill([-8, -high + 0.8, z], [8, -high + 0.8, z], 1, 1, 6), tone("#e2c9b8", "#c9ab9b", -1)));
  const star: V3[] = Array.from({ length: 10 }, (_, step) => { const a = (step / 10) * Math.PI * 2 + Math.PI / 2, r = step % 2 ? 1.5 : 3.6; return [0, -3.4 + Math.sin(a) * r, 2.4 - Math.cos(a) * r]; });
  return join(
    paint(sole, cream, 50), ...tread, paint(toeUp(ball([0, -high + 1, 16], [7.2, 1.3, 5.6], 18, 6)), tone(RED, RED_DARK, -1)), paint(upper, white), paint(collar, white), paint(tongue, white, 60), paint(cap, { ...red, gloss: 0.03 }), paint(heel, red),
    paint(loft([star.map(([, y, z]): V3 => [-9.4, y, z]), star.map(([, y, z]): V3 => [-11.9 + 0.13 * (y + 3.4), y, z])].map((side) => [...side].reverse())), tone(RED, RED_DARK, -1)),
    lace(-5, 17), lace(-0.9, 13.6), lace(3.4, 11.9),
  );
}

// --- Beigaben --------------------------------------------------------------------
/** Die Spitze am Schweif; +y zeigt nach vorn hinaus. */
function spade(): Mesh {
  const rows: [number, number, number][] = [
    [-0.6, 2, 1.9], [0.8, 4, 2.3], [2, 6.2, 2.8], [3.6, 7.7, 3.2], [5.4, 8.1, 3.4], [7.4, 7.5, 3.4], [9.8, 6.1, 3.2], [12.4, 4.4, 2.8], [15, 2.8, 2.2], [17.4, 1.5, 1.4], [19, 0.6, 0.6],
  ];
  return paint(loft(rows.map(([y, x, z]) => around([x * 0.8, z * 0.8], 2, y * 0.84, 0, 22))), { ...DUSK, gloss: 0.02 });
}

/** Die Schlafmütze: hoch hinauf, dann fällt der Zipfel nach rechts. Gestreift, mit Bommel. */
function nightcap(): Mesh {
  const knots: [V3, number][] = [
    [[0, 174, -3], 36], [[0, 183, -3], 37], [[1, 189.5, -5], 35.5], [[5, 196, -9.5], 31.5], [[12, 205.5, -13], 27], [[22, 214.5, -16], 22], [[35, 221.5, -18], 18],
    [[49.5, 224, -18], 15], [[63, 221, -15], 12.6], [[74, 212.5, -10], 10.6], [[81, 200.5, -5], 9], [[84.5, 187.5, 0], 7.6], [[85.5, 176, 3], 6.6],
  ];
  const around = 26, tip = knots.length - 1;
  const cloth = tube(knots.map(([at]) => at), knots.map(([, r]) => r), around, { start: false, end: true });
  const stripe = (face: number) => { const level = Math.floor(face / (around * 2)); return level > tip ? 1 : Math.floor((level + 1) / 2) % 2; };
  const tones = [red, cream];
  // Der Bund liegt rund um die Stirn, vorn tief über dem Rahmen.
  const bund = ring(44, [38, 35], 2.2, (a, b): V3 => [a, 180.5 - 0.09 * b, -2 + b]);
  return join(paint(cloth, (face) => tones[stripe(face)], 80), paint(tube([...bund, bund[0], bund[1]], Array.from({ length: bund.length + 2 }, () => 6.6), 14), white), paint(ball([86, 166, 4], [11.5, 11.5, 11.5], 18, 12), white));
}

function headphones(hood: boolean): Mesh {
  // Über der Kapuze sitzen sie weiter.
  const [wide, high] = hood ? [77, 72] : [68, 59];
  const arch: V3[] = Array.from({ length: 21 }, (_, step) => { const a = Math.PI * (step / 20); return [Math.cos(a) * wide, 136 + Math.sin(a) * high, -4]; });
  const cup = shifted(wide - 68, join(
    paint(turned([0, 134, -4], [[57, 12], [58, 15.5], [60.4, 17], [63, 15.5]]), tone("#4a3a86", "#33265f")),
    paint(turned([0, 134, -4], [[62, 14], [63, 18.5], [65, 20.2], [70, 20.2], [73.4, 18.4], [75.6, 14], [76.4, 8]]), tone(LILAC_DARK, "#5644a0", 0.03), 50),
    paint(turned([0, 134, -4], [[75, 9], [77.6, 8.4], [78.2, 6]], 20), tone("#d9cffb", "#b3a2e8")),
  ));
  return join(paint(tube(arch, arch.map(() => 4.8), 12), tone(LILAC, LILAC_DARK, 0.02)), cup, mirrored(cup));
}

/** Die Tastatur schwebt vor ihm, leicht zu ihm geneigt. */
function keyboard(): Mesh {
  const slab = (half: readonly [number, number], y: number) => around(half, 7, y, 0, 28);
  const keys = [-8, 0, 8].flatMap((z, row) => Array.from({ length: row === 2 ? 5 : 9 }, (_, step) => {
    const wide = row === 2 && step === 2 ? 15 : 2.1, x = row === 2 ? [-34, -25, 0, 25, 34][step] : -35 + step * 8.75;
    const hot = (row * 9 + step) % 11 === 3;
    return paint(loft([around([wide + 1.3, 3.1], 5, 3.4, 0, 12), around([wide + 0.6, 2.4], 5, 5.4, 0, 12)].map((side) => side.map(([a, b, c]): V3 => [a + x, b, c + z]))), hot ? tone(HOT, "#c22f13") : tone("#ffffff", "#9dbfe4"), 40);
  }));
  return join(paint(loft([slab([41, 14], -1.4), slab([43, 16], 0), slab([43, 16], 2.4), slab([41.4, 14.4], 3.6)]), tone("#dcefff", "#8fb2da"), 50), ...keys);
}

function yoyo(): Mesh {
  const half = join(
    paint(turned([0, 0, 0], [[1.1, 3.4], [1.6, 9.4], [3, 11.4], [5.6, 11.6], [7.6, 10], [8.8, 6.6], [9.2, 3]]), tone("#5b9bf0", "#3a74c4", 0.03)),
    // Zwei helle Punkte, damit man sieht, wie es sich dreht.
    ...[1, -1].map((side) => paint(ball([8.2, side * 5.6, 0], [1.4, 2.3, 2.3], 10, 8), tone("#ffffff", "#cfe0fa", -1))),
  );
  return join(half, mirrored(half), paint(turned([0, 0, 0], [[-2, 3], [2, 3]], 12), white));
}

const starRing = (size: number, z: number) => Array.from({ length: 10 }, (_, step): V3 => { const a = (step / 10) * Math.PI * 2 + Math.PI / 2, r = (step % 2 ? 0.48 : 1) * size; return [Math.cos(a) * r, Math.sin(a) * r, z]; });
const star = () => paint(loft([starRing(4, -3.4), starRing(9, 0), starRing(4, 3.4)]), gold, 30);

function brush(): Mesh {
  const row = (list: [number, number][]) => loft(list.map(([y, r]) => around([r, r], 2, y, 0, 16)));
  const hair: [number, number, number][] = [[56, 0, 6.2], [61, 0, 9.2], [66, 0.2, 11.4], [71, 0.4, 12.8], [76, 0.4, 13.2], [81, 0, 12.8], [86, -0.8, 11.6], [91, -1.8, 9.9], [96, -2.8, 7.9], [101, -3.4, 5.8], [106, -3.1, 3.8], [110.5, -1.8, 2.2], [115, 0.6, 1], [118, 2.8, 0.3]];
  const sides = 24, wet = tone("#26201e", "#120e0e"), dry = tone("#e4dccf", "#a0978c"), line = hair.map(([y, x]): V3 => [x, y, 0]);
  const tuft = paint(tube(line, hair.map(([, , r]) => r), sides, { start: false, end: false }), (face) => { const level = Math.floor(face / (sides * 2)), at = Math.floor((face % (sides * 2)) / 2); return level >= 3 + [0, 1, 2, 1, 0, 2, 3, 1][at % 8] ? wet : dry; }, 80);
  return join(paint(row([[-62, 1.6], [-60, 2.7], [42, 3.3], [44, 3.3]]), tone("#b98a55", "#7d5730")), paint(row([[40, 4.2], [41.5, 5.4], [50, 7.4], [57, 7.6], [58.5, 6.6]]), DUSK), tuft);
}

/** Alles, was starr ist, unter seinem Namen. */
/** Mit `hood` zieht er die Kapuze über den Kopf; sonst hängt sie im Nacken. */
export function buildParts({ hood = false } = {}) {
  const left = join(...horn(hood)), leftShoe = shoe();
  return {
    brush: brush(),
    head: join(...casing(), ...(hood ? hoodUp() : []), left, mirrored(left)),
    torso: join(...torso(hood)),
    shoeL: leftShoe, shoeR: mirrored(leftShoe),
    // Die feine Naht, wo die Hand aus dem Bündchen kommt.
    hem: paint(hoop([0, 0, 0], [4.5, 4.5], [0.5, 0.5], 0, 28), ink),
    spade: spade(), nightcap: nightcap(), headphones: headphones(hood), keyboard: keyboard(), yoyo: yoyo(), star: star(),
    gum: paint(ball([0, 0, 0], [1, 1, 1], 24, 16), tone("#ff9ec4", "#e8709f", 0.05)),
    drop: paint(ball([0, 0, 0], [1, 1, 1], 20, 14), tone("#dff3ff", "#b6dcf5", 0.06)),
  } satisfies Record<string, Mesh>;
}
export type PartName = keyof ReturnType<typeof buildParts>;

/** Der Ärmel. Ab Stück `CUFF` ist er Bündchen: Es ist so lang wie `WRIST`, liegt enger an und deckt den Ansatz der Hand. */
export const CUFF = 12, WRIST = 4.6;
export const SLEEVE: { tone: (step: number) => Tone; radius: number[] } = { tone: (step) => (step < CUFF ? red : rib), radius: [...taper(CUFF, 8.8, 8.8, 8.6, 8.2, 7), 5.5, 5.5, 5] };
/** Das Hosenbein: schmal, unten steckt es im Schaft des Schuhs. */
export const TROUSER: { tone: Tone; radius: number[] } = { tone: TONES.plum, radius: [...taper(11, 10.4, 9.6, 8.9, 8.5, 8.4), 8, 7.4] };
export const TAIL: { tone: Tone; radius: number[] } = { tone: DUSK, radius: taper(22, 2.2, 1.8, 1.3) };
