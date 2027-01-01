import { GOLD, HOT, INK, RED, RED_DARK, SKIN, SKIN_DARK, SKIN_LIGHT } from "@/components/kopf";
import { ball, hoop, join, loft, paint, patch, pill, ring, tone, tube, turned, type Mesh, type Tone } from "@/figur3d/formen";
import { clamp, type V3 } from "@/figur3d/mathe";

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
  shoulder: [27, 75, -1] as V3,
  leg: [15, 33, 0] as V3,
  tail: [5, 33, -21] as V3,
};
/** Ober- und Unterarm, Ober- und Unterschenkel. */
export const BONES = { upperArm: 28, lowerArm: 27, thigh: 12.5, shin: 12.5 };

const PLUM = "#5b3164", PLUM_DARK = "#3c1c45", LILAC = "#a08ce6", LILAC_DARK = "#7a63c8";
const skin = tone(SKIN, SKIN_DARK, 0.022), red = tone(RED, RED_DARK), rib = tone("#d94327", "#a82912");
/** Kleine Striche in Tusche; sie bekommen keine eigene Kontur. */
const ink = tone(INK, INK, -1), rim = tone(INK, INK), white = tone("#ffffff", "#d6c4e0"), cream = tone(SKIN_LIGHT, "#dcc4bd"), gold = tone(GOLD, "#e0a021");
export const TONES = { red, plum: tone(PLUM, PLUM_DARK), white };

const around = (half: readonly [number, number], corner: number, y: number, z = 0, count = 32) =>
  ring(count, half, corner, (a, b): V3 => [a, y, z - b]);

/** Radien entlang einer Linie, gleichmässig zwischen den Stützwerten verteilt. */
const taper = (count: number, ...knots: number[]) => Array.from({ length: count }, (_, step) => {
  const at = (step / (count - 1)) * (knots.length - 1), low = Math.min(Math.floor(at), knots.length - 2);
  return knots[low] + (knots[low + 1] - knots[low]) * (at - low);
});

// --- Kopf ----------------------------------------------------------------------
export const HEAD = { x: 0, y: 135, half: [60.5, 48.5] as const };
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
    // Hinten Lüftungsschlitze und ein Kabelstutzen, vorn Lautsprecher und das Lämpchen.
    ...[-8, 0, 8].map((y) => paint(pill([-14, 138 + y, -56.4], [14, 138 + y, -56.4], 1.7), ink)),
    ...[-37, -29, -21].map((x) => paint(pill([x - 2.4, 91.6, 31.9], [x + 2.4, 91.6, 31.9], 1.2, 1.2, 8), ink)),
    paint(ball([37, 92.2, 31.4], [3.9, 3.7, 2], 14, 8), ink), paint(ball([37, 92.3, 32], [2.7, 2.6, 2.2], 14, 8), tone(HOT, "#c22f13", -1)),
  ];
}

/**
 * Ein Horn: Aussen geht es gerade nach oben, in einer Flucht mit dem Kopf, innen
 * läuft es im Bogen zur Stirn aus. Gebaut aus flachen Ringen, von unten nach oben.
 */
function horn(): Mesh {
  const outer = -58.2, top = 206.5, brow = 181, tip = 5.4, count = 30;
  const rings = Array.from({ length: count }, (_, step) => {
    const y = 158 + (top - 158) * (1 - (1 - step / (count - 1)) ** 1.9), down = top - y, high = clamp(down / (top - brow), 0, 1);
    const r = tip + 15.8 * high ** 2.5, round = down < tip ? Math.sqrt(Math.max(0.01, 1 - (1 - down / tip) ** 2)) : 1;
    return around([r * round, Math.min(r * 0.95, 12.5) * round], 2.1, y, -3 + 3 * (1 - high), 24).map(([x, h, z]): V3 => [x + outer + r, h, z]);
  });
  return paint(loft(rings), { ...red, gloss: 0.02 });
}
const mirrored = (mesh: Mesh): Mesh => {
  // Spiegeln kehrt auch den Umlauf der Dreiecke um.
  const data = mesh.data.slice(), index = mesh.index.slice();
  for (let at = 0; at < data.length; at += 16) { data[at] *= -1; data[at + 3] *= -1; data[at + 6] *= -1; }
  for (let at = 0; at < index.length; at += 3) [index[at + 1], index[at + 2]] = [index[at + 2], index[at + 1]];
  return { data, index };
};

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
  [26, 33, 23.5], [30, 36, 26], [37.6, 36.4, 26.4], [46, 35.8, 26], [56, 34.6, 25], [66, 32.4, 23.2], [75, 29, 20.6], [83, 23.5, 16.5], [90, 17, 12],
];
/** Wie weit der Pulli an dieser Stelle nach vorn reicht. */
export function torsoFront(x: number, y: number): number {
  const over = Math.max(1, TORSO.findIndex(([height]) => height >= y)), [low, high] = [TORSO[over - 1], TORSO[over]];
  const t = (y - low[0]) / (high[0] - low[0]), wide = low[1] + (high[1] - low[1]) * t, deep = low[2] + (high[2] - low[2]) * t;
  return deep * Math.max(0, 1 - Math.min(1, Math.abs(x) / wide) ** 2.4) ** (1 / 2.4);
}

function torso(): Mesh[] {
  const body = loft(TORSO.map(([y, x, z]) => around([x, z], 2.4, y)));
  const band = loft([around([33, 23.6], 2.4, 25.4), around([36.6, 26.8], 2.4, 27.4), around([37.6, 27.6], 2.4, 32), around([37, 27.2], 2.4, 36.6), around([35, 25.4], 2.4, 38)]);
  const ribs = Array.from({ length: 34 }, (_, step) => {
    const angle = (step / 34) * Math.PI * 2, [c, s] = [Math.cos(angle), Math.sin(angle)];
    const [x, z] = [Math.sign(c) * Math.abs(c) ** (2 / 2.4) * 37.5, Math.sign(s) * Math.abs(s) ** (2 / 2.4) * 27.5];
    return paint(pill([x, 28.8, z], [x, 35, z], 1, 1, 6), tone("#96230f", "#731606", -1));
  });
  const width = (v: number) => 24.5 - v * 10;
  const pocket = patch(14, 7,
    (u, v) => { const [x, y] = [u * width(v), 38.6 + v * 19]; return [x, y, torsoFront(x, y) + 3.4 + 6.4 * (1 - Math.abs(u) ** 4) * (0.5 + 0.5 * Math.sin(v * Math.PI))]; },
    (u, v) => { const [x, y] = [u * width(v), 38.6 + v * 19]; return [x, y, torsoFront(x, y) - 2]; });
  // Die Naht der Tasche: oben und an den beiden Eingriffen.
  const hem = (u: number, v: number): V3 => { const [x, y] = [u * width(v), 38.6 + v * 19]; return [x, y, torsoFront(x, y) + 3.2 + 6.4 * (1 - Math.abs(u) ** 4) * (0.5 + 0.5 * Math.sin(v * Math.PI))]; };
  const part = (count: number, at: (t: number) => V3) => { const line = Array.from({ length: count + 1 }, (_, step) => at(step / count)); return paint(tube(line, line.map(() => 1.15), 7), ink); };
  const seams = [part(14, (t) => hem(t * 2 - 1, 1)), part(8, (t) => hem(-1, t)), part(8, (t) => hem(1, t))];
  // Die Kapuze: vorn ein dicker Kragen, hinten hängt der Beutel.
  const collar = hoop([0, 84.5, 1], [26, 19], [10.5, 8.6], 0.2), bag = ball([0, 76, -19], [25, 16, 12.5], 20, 12);
  const lace = (x: number, low: number): Mesh[] => [
    paint(tube([[x * 0.9, 76, 27.5], [x, 70, torsoFront(x, 70) + 3], [x * 1.05, low, torsoFront(x, low) + 2.6]], [2.1, 2.1, 2.1], 8), cream),
    paint(pill([x * 1.05, low, torsoFront(x, low) + 2.6], [x * 1.05, low - 3.6, torsoFront(x, low - 3.6) + 2.6], 2.6, 2.6, 8), gold),
  ];
  return [
    paint(body, red), paint(band, rib), ...ribs, paint(pocket, red, 50), ...seams, paint(collar, red), paint(bag, red),
    // Darunter trägt er einen Rolli; man sieht ihn, wenn er den Kopf in den Nacken legt.
    paint(loft([around([17, 13], 2.2, 78, -2), around([15.5, 12], 2.2, 90, -2), around([15, 11.5], 2.2, 99, -3)]), TONES.plum), ...lace(-8.6, 62.5), ...lace(8.6, 65),
  ];
}

// --- Hände: im Ursprung sitzt das Handgelenk, +y zeigt zu den Fingern, +z ist der Handrücken ---
const cuff = (): Mesh[] => [paint(hoop([0, -1, 0], [6.4, 6.4], [2.7, 3.1], 0, 22), rib)];
/** Locker geschlossen, der Daumen liegt an. Für die linke Hand, vom Betrachter aus. */
function fist(): Mesh {
  return join(...cuff(),
    paint(ball([0, 9.4, 0], [9.2, 8.6, 8], 18, 12), skin),
    paint(pill([6.4, 5, 4], [6.8, 11.4, 7.2], 3.4, 3, 10), skin),
    ...[-3.6, 0.6].map((x) => paint(tube([[x, 12.8, 7.3], [x, 16.4, 4.8], [x, 18, 0.6], [x, 16.8, -3.4]], [0.75, 0.75, 0.75, 0.75], 6), ink)));
}
/** Drei Finger und ein Daumen, weit gespreizt: So liest man die Hand auch, wenn sie klein ist. */
function open(): Mesh {
  const fingers: [V3, V3][] = [[[-5.6, 12, 0], [-13.4, 24, 1]], [[0.2, 15, 0], [-0.6, 30.5, 1.4]], [[6, 13, 0], [12, 26, 1]], [[6.4, 5.6, 1.4], [18.4, 10.2, 3.2]]];
  return join(...cuff(), paint(ball([0, 10, 0], [10.2, 9.8, 5.8], 18, 12), skin), ...fingers.map(([from, to]) => paint(pill(from, to, 4.7, 4.3, 10), skin)));
}
function pointing(): Mesh {
  return join(...cuff(), paint(ball([0, 9.2, 0], [8.8, 8.2, 7.6], 18, 12), skin), paint(pill([-3.6, 13, 0.6], [-4.4, 30, 1.6], 4.5, 4, 10), skin),
    paint(pill([6.2, 5, 4], [3.4, 11.6, 7.4], 3.4, 3, 10), skin), ...[1.4, 5].map((x) => paint(pill([x, 13.4, 6], [x, 16, 3.4], 0.75, 0.75, 6), ink)));
}

// --- Turnschuh: im Ursprung sitzt der Knöchel -----------------------------------
function shoe(): Mesh {
  const level = (half: readonly [number, number], corner: number, y: number, z: number) => around(half, corner, y, z, 30);
  const sole = loft([level([15.4, 22], 2.5, -13.4, 7), level([17.2, 24], 2.5, -12.4, 7), level([17.4, 24.2], 2.5, -8.6, 7), level([16.4, 23], 2.5, -7, 7)]);
  const upper = loft([level([15.8, 22.2], 2.4, -8, 6.6), level([15.9, 21.8], 2.3, -4.6, 6), level([14.9, 19.4], 2.2, -0.6, 4), level([13, 15.6], 2.1, 2.8, 1.4), level([11.8, 12.6], 2, 5.6, -0.6), level([11.4, 12], 2, 8, -1)]);
  const cap = ball([0, -5.6, 17.4], [13.4, 7.2, 12.2], 20, 12);
  // Wer sitzt, zeigt die Sohle: Rillen und ein roter Fleck unter dem Ballen.
  const tread = [-7.5, -2.5, 2.5].map((z) => paint(pill([-9.5, -13.2, z], [9.5, -13.2, z], 1.1, 1.1, 6), tone("#e2c9b8", "#c9ab9b", -1)));
  const star: V3[] = Array.from({ length: 10 }, (_, step) => { const a = (step / 10) * Math.PI * 2 + Math.PI / 2, r = step % 2 ? 1.7 : 4; return [0, -1.6 + Math.sin(a) * r, 2 - Math.cos(a) * r]; });
  return join(
    paint(sole, cream, 50), ...tread, paint(ball([0, -12.6, 18], [8.4, 1.4, 6.4], 18, 6), tone(RED, RED_DARK, -1)), paint(upper, white), paint(cap, { ...red, gloss: 0.03 }),
    paint(loft([star.map(([, y, z]): V3 => [-13, y, z]), star.map(([, y, z]): V3 => [-15.9, y, z])].map((side) => [...side].reverse())), tone(RED, RED_DARK, -1)),
    ...[[6.6, 4.4], [2.4, 8.2], [-1.6, 11.6]].map(([y, z]) => paint(tube([[-7, y - 1.4, z], [0, y + 1.8, z + 1], [7, y - 1.4, z]], [1.3, 1.3, 1.3], 8), tone(INK, INK))),
  );
}

// --- Beigaben --------------------------------------------------------------------
/** Die Spitze am Schweif; +y zeigt nach vorn hinaus. */
function spade(): Mesh {
  const rows: [number, number, number][] = [
    [-1, 3.2, 3], [1, 7, 3.8], [2.6, 11.5, 4.8], [4.8, 14.8, 5.7], [7.6, 16.8, 6.4], [10.8, 17.3, 6.8], [14, 16.4, 6.8], [17.4, 14.2, 6.5],
    [21, 11.4, 6], [25, 8.6, 5.2], [29, 6.2, 4.3], [33, 4.1, 3.3], [36.6, 2.5, 2.3], [39.4, 1.4, 1.4], [41, 0.6, 0.6],
  ];
  return paint(loft(rows.map(([y, x, z]) => around([x, z], 2, y, 0, 22))), { ...red, gloss: 0.02 });
}

/** Die Schlafmütze: hoch hinauf, dann fällt der Zipfel nach rechts. Gestreift, mit Bommel. */
function nightcap(): Mesh {
  const knots: [V3, number][] = [
    [[0, 174, -3], 39], [[0, 183, -3], 40], [[1, 189.5, -5], 38], [[5, 195.5, -10], 33], [[12, 205.5, -13], 27], [[22, 214.5, -16], 22], [[35, 221.5, -18], 18],
    [[49.5, 224, -18], 15], [[63, 221, -15], 12.6], [[74, 212.5, -10], 10.6], [[81, 200.5, -5], 9], [[84.5, 187.5, 0], 7.6], [[85.5, 176, 3], 6.6],
  ];
  const around = 26, tip = knots.length - 1;
  const cloth = tube(knots.map(([at]) => at), knots.map(([, r]) => r), around, { start: false, end: true });
  const stripe = (face: number) => { const level = Math.floor(face / (around * 2)); return level > tip ? 1 : Math.floor((level + 1) / 2) % 2; };
  const tones = [tone(LILAC, LILAC_DARK), tone("#ddd3fb", "#b3a2e8")];
  // Der Bund liegt rund um die Stirn, vorn tief über dem Rahmen.
  const bund = ring(44, [44, 37.5], 2.5, (a, b): V3 => [a, 180.5 - 0.09 * b, -2 + b]);
  return join(paint(cloth, (face) => tones[stripe(face)], 80), paint(tube([...bund, bund[0], bund[1]], Array.from({ length: bund.length + 2 }, () => 6.6), 14), white), paint(ball([86, 166, 4], [11.5, 11.5, 11.5], 18, 12), white));
}

function headphones(): Mesh {
  const arch: V3[] = Array.from({ length: 21 }, (_, step) => { const a = Math.PI * (step / 20); return [Math.cos(a) * 68, 136 + Math.sin(a) * 59, -4]; });
  const cup = join(
    paint(turned([0, 134, -4], [[57, 12], [58, 15.5], [60.4, 17], [63, 15.5]]), tone("#4a3a86", "#33265f")),
    paint(turned([0, 134, -4], [[62, 14], [63, 18.5], [65, 20.2], [70, 20.2], [73.4, 18.4], [75.6, 14], [76.4, 8]]), tone(LILAC_DARK, "#5644a0", 0.03), 50),
    paint(turned([0, 134, -4], [[75, 9], [77.6, 8.4], [78.2, 6]], 20), tone("#d9cffb", "#b3a2e8")),
  );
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

/** Alles, was starr ist, unter seinem Namen. */
export function buildParts() {
  const left = horn(), leftShoe = shoe();
  const hands = { fist: fist(), open: open(), pointing: pointing() };
  return {
    head: join(...casing(), left, mirrored(left)),
    torso: join(...torso()),
    shoeL: leftShoe, shoeR: mirrored(leftShoe),
    fistL: hands.fist, openL: hands.open, pointL: hands.pointing,
    fistR: mirrored(hands.fist), openR: mirrored(hands.open), pointR: mirrored(hands.pointing),
    spade: spade(), nightcap: nightcap(), headphones: headphones(), keyboard: keyboard(), yoyo: yoyo(), star: star(),
    gum: paint(ball([0, 0, 0], [1, 1, 1], 24, 16), tone("#ff9ec4", "#e8709f", 0.05)),
    drop: paint(ball([0, 0, 0], [1, 1, 1], 20, 14), tone("#dff3ff", "#b6dcf5", 0.06)),
  } satisfies Record<string, Mesh>;
}
export type PartName = keyof ReturnType<typeof buildParts>;

export const SLEEVE: { tone: Tone; radius: number[] } = { tone: red, radius: taper(13, 10, 10.2, 9.8, 9.1, 8) };
export const TROUSER: { tone: Tone; radius: number[] } = { tone: TONES.plum, radius: taper(7, 12.4, 11.4, 9.8) };
export const TAIL: { tone: Tone; radius: number[] } = { tone: red, radius: taper(22, 5, 4.4, 3.7) };
