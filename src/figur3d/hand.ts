import { INK } from "@/components/kopf";
import { bendable, calmed, normals, soften, STRIDE, tone, type Mesh, type Quad } from "@/figur3d/formen";
import { add, between, cross, dot, ease, normal, sub, times, type V3 } from "@/figur3d/mathe";

/**
 * Damons Hand: eine einzige weiche Form wie ein Fäustling. Ein grobes Gitter
 * sagt, wo Handteller, Finger und Daumen sind; verfeinert laufen sie rund
 * ineinander. Im Ursprung sitzt das Handgelenk, +y zeigt zu den Fingern, +z ist
 * die Handfläche. Der Daumen liegt bei der linken Hand auf +x, bei der rechten
 * im Spiegel. Was sie tut, sagen allein die Winkel eines Griffs.
 */

/**
 * Die Finger beugen sich am Grundgelenk und in der Mitte; `index` ist, wie weit der
 * Zeigefinger dabei gestreckt bleibt. Der Daumen hat zwei Glieder, und jedes eine
 * Richtung: wie weit zur Seite und wie weit vor die Handfläche. `roll` beugt die
 * Seite des Zeigefingers stärker als die andere: So drückt nur ein Teil der Hand
 * eine Taste. In Bogenmass.
 */
export type Grip = readonly [base: number, middle: number, index: number, aside: number, over: number, tipAside: number, tipOver: number, roll?: number];

/** Mitten durch diesen Punkt geht, was die Hand hält: eine Stange (`haelt`, sie liegt längs der x-Achse) oder der Griff eines Controllers (`spielt`). */
export const HOLD: V3 = [0, 5.1, 5.3];
/** So gross wird gebaut, und so viel kleiner ist sie am Arm: klein und einfach, wie eine Faust mit runden Fingern. */
const SIZE = 0.8;

/** Die Ringe vom Ärmel bis zu den Fingerspitzen: wo auf der Mittellinie, halbe Breite, halbe Dicke. */
const RINGS: readonly (readonly [along: number, wide: number, thick: number])[] = [
  [-4.5, 3.9, 3.5], [-1.5, 4.1, 3.6], [1.4, 4.7, 3.8], [4.4, 5.9, 4.3], [7.2, 6.8, 4.5], [9.8, 7.1, 4.3], [12.2, 6.9, 3.8], [14.6, 6.6, 3.4], [17, 6.1, 3.2], [19.3, 5.2, 2.9], [20.9, 3.5, 2.1],
];
const SIDES = 8, LAST = RINGS.length - 1;
/** Zwischen diesen Ringen wächst der Daumen heraus, und hier sitzt sein Ballen. */
const ROOT = 2, BALL: V3 = [3, 4, 1];
/** So lang ist das erste Glied des Daumens. Danach seine Ringe: am Gelenk, dann auf dem zweiten Glied; wie weit und wie dick. */
const BONE = 5.4, THUMB: readonly (readonly [along: number, thick: number])[] = [[0, 3.25], [2.3, 3], [4.1, 2]];

const at = (ring: number, side: number) => ring * SIDES + (side % SIDES), thumbAt = (ring: number, side: number) => RINGS.length * SIDES + at(ring, side);
const CAP = (RINGS.length + 1 + THUMB.length) * SIDES;

/** Der Rand des Lochs, aus dem der Daumen wächst: unten, zur Handfläche, oben, zum Handrücken. */
const HOLE = [at(ROOT, 0), at(ROOT, 1), at(ROOT, 2), at(ROOT + 1, 2), at(ROOT + 2, 2), at(ROOT + 2, 1), at(ROOT + 2, 0), at(ROOT + 1, 0)];
/** Welche Ecken zusammen ein Viereck sind; das ist bei jedem Griff gleich. */
const QUADS: Quad[] = (() => {
  const quads: Quad[] = [];
  for (let ring = 0; ring < LAST; ring += 1) for (let side = 0; side < SIDES; side += 1) {
    if (ring >= ROOT && ring < ROOT + 2 && side < 2) continue;
    quads.push([at(ring, side), at(ring + 1, side), at(ring + 1, side + 1), at(ring, side + 1)]);
  }
  quads.push([at(0, 0), at(0, 1), at(0, 2), at(0, 7)], [at(0, 7), at(0, 2), at(0, 3), at(0, 6)], [at(0, 6), at(0, 3), at(0, 4), at(0, 5)]);
  quads.push([at(LAST, 7), at(LAST, 2), at(LAST, 1), at(LAST, 0)], [at(LAST, 6), at(LAST, 3), at(LAST, 2), at(LAST, 7)], [at(LAST, 5), at(LAST, 4), at(LAST, 3), at(LAST, 6)]);
  // Der Daumen: aus dem Loch an der Seite heraus, Ring für Ring, vorn geschlossen.
  const loops = [HOLE, ...Array.from({ length: THUMB.length + 1 }, (_, ring) => Array.from({ length: SIDES }, (__, side) => thumbAt(ring, side)))];
  for (let ring = 0; ring <= THUMB.length; ring += 1) for (let side = 0; side < SIDES; side += 1) {
    const next = (side + 1) % SIDES;
    quads.push([loops[ring][side], loops[ring + 1][side], loops[ring + 1][next], loops[ring][next]]);
  }
  const tip = loops[THUMB.length + 1];
  quads.push([tip[0], tip[7], CAP, tip[1]], [tip[1], CAP, tip[3], tip[2]], [CAP, tip[5], tip[4], tip[3]], [tip[7], tip[6], tip[5], CAP]);
  return quads;
})();

/** Wie weit die Finger an dieser Stelle schon gebeugt sind. Die Beugung verteilt sich weich um beide Gelenke. */
const bentAt = (along: number, base: number, middle: number) => base * ease(along, 7, 12.6) + middle * ease(along, 12, 18.8);
/** Ein Punkt der Hand: `along` auf der Mittellinie, daneben, und davor oder dahinter. Die Mittellinie wird nie länger oder kürzer. */
function placed(along: number, x: number, off: number, base: number, middle: number): V3 {
  let [y, z] = [Math.min(along, 7), 0];
  const steps = Math.ceil(Math.max(0, along - 7) / 0.5), part = (along - 7) / (steps || 1);
  for (let step = 0; step < steps; step += 1) { const bent = bentAt(7 + (step + 0.5) * part, base, middle); y += Math.cos(bent) * part; z += Math.sin(bent) * part; }
  const bent = bentAt(along, base, middle);
  return [x, y - Math.sin(bent) * off, z + Math.cos(bent) * off];
}

/** Dreht `v` so, wie man drehen muss, um von `from` nach `to` zu kommen. */
function carried(v: V3, from: V3, to: V3): V3 {
  const axis = cross(from, to), c = dot(from, to);
  return add(add(times(v, c), cross(axis, v)), times(axis, dot(axis, v) / (1 + Math.max(c, -0.99))));
}
/** Der Querschnitt des Daumens: unten, zur Handfläche, oben, zum Handrücken. */
const OVAL = [[-0.74, -0.74], [-1.04, 0], [-0.74, 0.74], [0, 1.04], [0.74, 0.74], [1.04, 0], [0.74, -0.74], [0, -1.04]] as const;
const way = (aside: number, over: number): V3 => [Math.sin(aside) * Math.cos(over), Math.cos(aside) * Math.cos(over), Math.sin(over)];

/** Die Ecken des groben Gitters zu einem Griff, für die linke Hand. */
function cage([base, middle, index, aside, over, tipAside, tipOver, roll = 0]: Grip): V3[] {
  const points = RINGS.flatMap(([along, wide, thick]) => Array.from({ length: SIDES }, (_, side): V3 => {
    const angle = (side - 0.5) * (Math.PI / 4), x = Math.cos(angle) * wide;
    // Zeigt er, rücken die anderen Finger zusammen.
    // Die Mitte reicht am weitesten nach vorn, so wird die Spitze rund.
    return placed(along - 1.1 * ease(along, 15, 20) * (x / wide) ** 2, x > 0 ? x * (1 - 0.34 * index * ease(along, 9, 13)) : x, Math.sin(angle) * thick, base + roll * (x / 6), middle);
  }));
  const out: V3 = [Math.cos(Math.PI / 8), 0, Math.sin(Math.PI / 8)], first = way(aside, over), second = way(tipAside, tipOver), joint = add(BALL, times(first, BONE));
  const up = carried([0, 1, 0], out, first), pad = carried([-out[2], 0, out[0]], out, first), half = normal(add(first, second));
  const rings = THUMB.map(([along, thick], ring) => {
    const to = ring ? second : half, high = carried(up, first, to), flat = carried(pad, first, to);
    return OVAL.map(([a, b]) => add(add(joint, times(second, along)), add(times(high, a * thick), times(flat, b * thick))));
  });
  // Der Ballen liegt dazwischen und füllt den Winkel zur Hand weich aus.
  const ball = HOLE.map((corner, step) => add(between(points[corner], rings[0][step], 0.5), times(sub(rings[0][step], joint), 0.22)));
  return [...points, ...ball, ...rings.flat(), add(joint, times(second, 4.9))];
}

const FINE = soften(CAP + 1, QUADS, 2);
/** Zwei feine Striche zwischen den Fingern, von der Handfläche über die Spitze auf den Handrücken. */
const STROKES = ([[2, 7], [3, 6]] as const).map(([palm, back]) => FINE.path([...[7, 8, 9, 10].map((ring) => at(ring, palm)), ...[10, 9, 8].map((ring) => at(ring, back))]));

/** Der Zeigefinger: wo auf der Mittellinie, wie dick. */
const TIP: readonly (readonly [along: number, thick: number])[] = [[5.5, 2.7], [7.5, 2.75], [9.5, 2.75], [11.5, 2.7], [13.5, 2.65], [15.2, 2.6], [16.8, 2.55]];
const SKIN_TONE = tone("#544b48", "#262020"), FINGER = { steps: TIP.length, sides: 14 }, STROKE = { steps: STROKES[0].length, sides: 5 };

/** Die Hand einer Seite. `hold` formt sie zu einem Griff und sagt, ob sich etwas geändert hat. */
export function createHand(side: -1 | 1): Mesh & { hold: (grip: Grip) => boolean } {
  const finger = bendable(FINGER.steps, FINGER.sides, SKIN_TONE), strokes = STROKES.map(() => bendable(STROKE.steps, STROKE.sides, tone(INK, INK, -1)));
  const mitten = new Float32Array(FINE.count * STRIDE), parts = [{ data: mitten, index: Uint16Array.from({ length: (FINE.quads.length / 4) * 6 }, (_, each) => FINE.quads[Math.floor(each / 6) * 4 + [0, 1, 2, 0, 2, 3][each % 6]]) }, finger, ...strokes];
  for (let one = 0; one < FINE.count; one += 1) mitten.set([...SKIN_TONE.base, ...SKIN_TONE.dark, 0], one * STRIDE + 9);
  const data = new Float32Array(parts.reduce((sum, part) => sum + part.data.length, 0)), index = new Uint16Array(parts.reduce((sum, part) => sum + part.index.length, 0));
  let [from, first] = [0, 0];
  for (const part of parts) {
    for (let step = 0; step < part.index.length; step += 3) index.set((side < 0 ? [0, 1, 2] : [0, 2, 1]).map((turn) => part.index[step + turn] + from), first + step);
    from += part.data.length / STRIDE; first += part.index.length;
  }

  const [points, turned, rim, spare] = Array.from({ length: 4 }, () => new Float32Array(FINE.count * 3));
  let held: Grip | null = null;
  const hold = (grip: Grip) => {
    if (held && held.every((value, step) => Math.abs((value ?? 0) - (grip[step] ?? 0)) < 1e-3) && Math.abs((grip[7] ?? 0) - (held[7] ?? 0)) < 1e-3) return false;
    held = grip;
    FINE.mix(cage(grip), points); normals(points, FINE.quads, turned); calmed(turned, FINE.quads, 6, rim, spare);
    const [base, middle, straight] = grip, roll = grip[7] ?? 0;
    for (let one = 0; one < FINE.count; one += 1) for (let axis = 0; axis < 3; axis += 1) { const at = one * STRIDE + axis, from = one * 3 + axis; mitten[at] = points[from]; mitten[at + 3] = turned[from]; mitten[at + 6] = rim[from]; }
    // Der Zeigefinger steckt im Fingerblock und kommt erst heraus, wenn er sich anders beugt als der Rest.
    const line = TIP.map(([along]) => placed(along, 3.1, -0.3, (base + 0.5 * roll) * (1 - straight), middle * (1 - straight) + 0.12 * straight));
    finger.bend(line, TIP.map(([, thick]) => thick * (0.01 + 0.99 * ease(straight, 0, 0.5))));
    const open = 1 - ease(base + middle, 1.3, 1.75);
    strokes.forEach((stroke, one) => stroke.bend(STROKES[one].map((each): V3 => { const deep = 0.6 * (1 - open), at = each * 3; return [points[at] - deep * turned[at], points[at + 1] - deep * turned[at + 1], points[at + 2] - deep * turned[at + 2]]; }), STROKES[one].map((_, step) => 0.02 + 0.38 * open * Math.sin((Math.PI * step) / (STROKE.steps - 1)) ** 0.7)));
    let to = 0;
    for (const part of parts) { data.set(part.data, to); to += part.data.length; }
    const flip = side > 0 ? -1 : 1;
    for (let each = 0; each < data.length; each += STRIDE) { data[each] *= flip * SIZE; data[each + 1] *= SIZE; data[each + 2] *= SIZE; data[each + 3] *= flip; data[each + 6] *= flip; }
    return true;
  };
  hold([0, 0, 0, 0.8, 0.2, 0.6, 0.2]);
  return { data, index, hold };
}
