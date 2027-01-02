import { add, clamp, cross, dot, length, normal, sub, times, type V3 } from "@/figur3d/mathe";

/**
 * Körper aus Zahlen: Ringe, Kugeln und Schläuche werden zu Dreiecken. Jede Ecke
 * trägt zwei Farben (Licht und Schatten), dazu zwei Richtungen: eine für das
 * Licht, eine für die Tuschekontur. An harten Kanten gehen die beiden
 * auseinander, sonst risse dort die Kontur auf.
 */

export type Rgb = readonly [number, number, number];
export type Tone = {
  /** Im Licht. */
  base: Rgb;
  /** Im Schatten. */
  dark: Rgb;
  /** Ab hier glänzt es, von 0 (gar nicht) bis etwa 0.1. Unter 0 bekommt das Teil keine Kontur. */
  gloss?: number;
};

/** Ort, Richtung, Kontur, Licht, Schatten, Glanz. */
export const STRIDE = 16;
export type Mesh = { data: Float32Array; index: Uint16Array };
type Shape = { points: V3[]; faces: [number, number, number][] };

export const rgb = (hex: string): Rgb => {
  const value = Number.parseInt(hex.slice(1), 16);
  return [((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255];
};
export const tone = (base: string, dark: string, gloss = 0): Tone => ({ base: rgb(base), dark: rgb(dark), gloss });

const TAU = Math.PI * 2;

/** Ein runder oder eckig-runder Ring. `corner` 2 ist eine Ellipse, 4 fast ein Rechteck. */
export function ring(count: number, half: readonly [number, number], corner: number, place: (a: number, b: number) => V3): V3[] {
  return Array.from({ length: count }, (_, step) => {
    const angle = (step / count) * TAU, c = Math.cos(angle), s = Math.sin(angle);
    return place(Math.sign(c) * Math.abs(c) ** (2 / corner) * half[0], Math.sign(s) * Math.abs(s) ** (2 / corner) * half[1]);
  });
}

/** Verbindet Ringe zu einer Haut. Alle haben gleich viele Punkte und laufen vom Ersten aus gesehen gegen den Uhrzeiger. */
export function loft(rings: readonly V3[][], { start = true, end = true } = {}): Shape {
  const count = rings[0].length, points = rings.flat(), faces: [number, number, number][] = [];
  for (let level = 0; level < rings.length - 1; level += 1) {
    for (let step = 0; step < count; step += 1) {
      const next = (step + 1) % count, a = level * count + step, b = level * count + next, c = a + count, d = b + count;
      faces.push([a, b, d], [a, d, c]);
    }
  }
  const cap = (level: number, flip: boolean) => {
    const center = points.length, from = level * count;
    points.push(times(rings[level].reduce(add), 1 / count));
    for (let step = 0; step < count; step += 1) {
      const [a, b] = [from + step, from + ((step + 1) % count)];
      faces.push(flip ? [center, b, a] : [center, a, b]);
    }
  };
  if (start) cap(0, true);
  if (end) cap(rings.length - 1, false);
  return { points, faces };
}

/** Gedrechselt um eine Achse nach rechts: Kopfhörer, Jo-Jo. Jede Zeile ist ein Ort auf der Achse und der Radius dort. */
export const turned = (center: V3, rows: readonly (readonly [number, number])[], count = 26): Shape =>
  loft(rows.map(([x, r]) => ring(count, [r, r], 2, (a, b) => [center[0] + x, center[1] - a, center[2] - b])));

/** Eine Kugel oder ein Ei. */
export function ball(center: V3, [rx, ry, rz]: V3, around = 18, high = 12): Shape {
  const rings = Array.from({ length: high - 1 }, (_, step) => {
    const angle = ((step + 1) / high) * Math.PI, y = -Math.cos(angle), r = Math.sin(angle);
    return ring(around, [1, 1], 2, (a, b) => [center[0] + a * r * rx, center[1] + y * ry, center[2] - b * r * rz]);
  });
  const shape = loft(rings);
  shape.points[shape.points.length - 2] = [center[0], center[1] - ry, center[2]];
  shape.points[shape.points.length - 1] = [center[0], center[1] + ry, center[2]];
  return shape;
}

/** Zwei Richtungen quer zu jedem Punkt einer Linie, ohne dass sie sich unterwegs verdrehen. */
export function rails(line: readonly V3[]): { across: V3; over: V3 }[] {
  const along = line.map((_, step) => normal(sub(line[Math.min(step + 1, line.length - 1)], line[Math.max(step - 1, 0)])));
  let across = cross(along[0], Math.abs(along[0][2]) < 0.9 ? [0, 0, 1] : [0, 1, 0]);
  return along.map((dir) => {
    across = normal(sub(across, times(dir, dot(across, dir))));
    return { across, over: cross(dir, across) };
  });
}

/** Ein Schlauch entlang einer Linie, an den Enden rund. */
export function tube(line: readonly V3[], radius: readonly number[], around = 12, round = { start: true, end: true }): Shape {
  const sides = rails(line);
  const at = (step: number, push: number, r: number): V3[] => {
    const { across, over } = sides[step], dir = cross(across, over);
    return ring(around, [r, r], 2, (a, b) => add(add(line[step], times(dir, push)), add(times(across, a), times(over, b))));
  };
  const caps = [0.34, 0.68, 0.94], last = line.length - 1;
  const rings = [
    ...(round.start ? [...caps].reverse().map((t) => at(0, -radius[0] * t, radius[0] * Math.sqrt(1 - t * t))) : []),
    ...line.map((_, step) => at(step, 0, radius[step])),
    ...(round.end ? caps.map((t) => at(last, radius[last] * t, radius[last] * Math.sqrt(1 - t * t))) : []),
  ];
  return loft(rings);
}
/** Ein gerades Stück davon: Finger, Schnürsenkel. */
export const pill = (from: V3, to: V3, r: number, end = r, around = 10): Shape => tube([from, to], [r, end], around);

/** Ein Reifen: Kapuze, Bündchen. `half` ist sein Umriss von oben, `r` seine Dicke. */
export function hoop(center: V3, half: readonly [number, number], r: readonly [number, number], tilt = 0, around = 36): Shape {
  const points: V3[] = [], faces: [number, number, number][] = [], thick = 12;
  for (let step = 0; step < around; step += 1) {
    const angle = (step / around) * TAU, c = Math.cos(angle), s = Math.sin(angle);
    for (let side = 0; side < thick; side += 1) {
      const turn = (side / thick) * TAU, out = Math.cos(turn) * r[0], up = Math.sin(turn) * r[1];
      const z = s * (half[1] + out);
      points.push([center[0] + c * (half[0] + out), center[1] + up - z * tilt, center[2] + z]);
      const [a, b] = [step * thick + side, step * thick + ((side + 1) % thick)], next = ((step + 1) % around) * thick - step * thick;
      faces.push([a, b, b + next], [a, b + next, a + next]);
    }
  }
  return { points, faces };
}

/** Ein gebogenes Stück Fläche mit Rand nach hinten: die Bauchtasche. */
export function patch(columns: number, rows: number, front: (u: number, v: number) => V3, back: (u: number, v: number) => V3): Shape {
  const points: V3[] = [], faces: [number, number, number][] = [], wide = columns + 1;
  for (const side of [front, back]) {
    for (let row = 0; row <= rows; row += 1) for (let column = 0; column <= columns; column += 1) points.push(side((column / columns) * 2 - 1, row / rows));
  }
  const behind = wide * (rows + 1);
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const a = row * wide + column;
      faces.push([a, a + 1, a + wide + 1], [a, a + wide + 1, a + wide]);
    }
  }
  const edge = (a: number, b: number) => faces.push([a, b + behind, b], [a, a + behind, b + behind]);
  for (let column = 0; column < columns; column += 1) { edge(column, column + 1); edge(rows * wide + column + 1, rows * wide + column); }
  for (let row = 0; row < rows; row += 1) { edge((row + 1) * wide, row * wide); edge(row * wide + columns, (row + 1) * wide + columns); }
  return { points, faces };
}

/** Dasselbe im Spiegel, für die andere Seite. */
export const mirror = ({ points, faces }: Shape): Shape => ({
  points: points.map(([x, y, z]): V3 => [-x, y, z]),
  faces: faces.map(([a, b, c]) => [a, c, b]),
});

/**
 * Färbt eine Form ein und rechnet die Richtungen aus. Flächen, die in einem
 * stärkeren Winkel als `crease` aneinanderstossen, bekommen eine harte Kante.
 * Streifen bekommen ihre Farbe je Dreieck.
 */
export function paint(shape: Shape, color: Tone | ((face: number) => Tone), crease = 62): Mesh {
  const { points, faces } = shape;
  const key = (p: V3) => `${Math.round(p[0] * 50)},${Math.round(p[1] * 50)},${Math.round(p[2] * 50)}`;
  const keys = points.map(key), around = new Map<string, V3[]>();
  const flat = faces.map(([a, b, c]) => cross(sub(points[b], points[a]), sub(points[c], points[a])));
  faces.forEach((face, number) => {
    if (length(flat[number]) > 1e-9) for (const corner of face) {
      const list = around.get(keys[corner]);
      if (list) list.push(flat[number]); else around.set(keys[corner], [flat[number]]);
    }
  });
  const edge = Math.cos((crease * Math.PI) / 180), data: number[] = [], index: number[] = [], known = new Map<string, number>();
  faces.forEach((face, number) => {
    if (length(flat[number]) <= 1e-9) return;
    const own = normal(flat[number]), { base, dark, gloss = 0 } = typeof color === "function" ? color(number) : color;
    for (const corner of face) {
      const list = around.get(keys[corner])!;
      const light = normal(list.filter((other) => dot(normal(other), own) >= edge).reduce(add));
      const id = `${keys[corner]}|${light.map((value) => value.toFixed(2)).join()}|${base.join()}`;
      let place = known.get(id);
      if (place === undefined) {
        place = data.length / STRIDE;
        known.set(id, place);
        data.push(...points[corner], ...light, ...normal(list.map(normal).reduce(add)), ...base, ...dark, gloss);
      }
      index.push(place);
    }
  });
  return { data: new Float32Array(data), index: new Uint16Array(index) };
}

/** Mehrere Teile, die sich gemeinsam bewegen, als eins. */
export function join(...parts: readonly Mesh[]): Mesh {
  const data = new Float32Array(parts.reduce((sum, { data: one }) => sum + one.length, 0));
  const index = new Uint16Array(parts.reduce((sum, { index: one }) => sum + one.length, 0));
  let [at, from] = [0, 0];
  for (const part of parts) {
    data.set(part.data, at);
    part.index.forEach((value, step) => { index[from + step] = value + at / STRIDE; });
    at += part.data.length;
    from += part.index.length;
  }
  return { data, index };
}

export type Quad = readonly [number, number, number, number];
/**
 * Verfeinert ein grobes Gitter aus Vierecken, bis es rundum weich ist (nach
 * Catmull und Clark). Jede neue Ecke ist eine Mischung der alten; welche,
 * steht einmal fest, danach rechnet `mix` sie aus, sooft die alten sich bewegen.
 */
export function soften(count: number, coarse: readonly Quad[], rounds: number): { count: number; quads: Uint16Array; mix: (points: readonly V3[], into: Float32Array) => void; path: (corners: readonly number[]) => number[] } {
  type Mix = Map<number, number>;
  const blend = (list: readonly (readonly [Mix, number])[]) => { const out: Mix = new Map(); for (const [one, share] of list) for (const [from, part] of one) out.set(from, (out.get(from) ?? 0) + part * share); return out; };
  const key = (a: number, b: number) => (a < b ? `${a},${b}` : `${b},${a}`), between: ((a: number, b: number) => number)[] = [];
  let mixes: Mix[] = Array.from({ length: count }, (_, one) => new Map([[one, 1]])), quads = [...coarse];
  for (let round = 0; round < rounds; round += 1) {
    const before = mixes, edges = new Map<string, { ends: readonly [number, number]; sides: number[]; place: number }>();
    const middles = quads.map((quad) => blend(quad.map((corner) => [before[corner], 0.25] as const)));
    quads.forEach((quad, face) => quad.forEach((a, step) => {
      const b = quad[(step + 1) % 4], known = edges.get(key(a, b));
      if (known) known.sides.push(face); else edges.set(key(a, b), { ends: [a, b], sides: [face], place: before.length + edges.size });
    }));
    // Eine Ecke rückt dorthin, wo ihre Nachbarn sie hinziehen: die Flächen einfach, die Kanten doppelt.
    const pulls = before.map((): { faces: Mix[]; edges: Mix[] } => ({ faces: [], edges: [] }));
    quads.forEach((quad, face) => { for (const corner of quad) pulls[corner].faces.push(middles[face]); });
    for (const { ends } of edges.values()) { const half = blend(ends.map((end) => [before[end], 0.5] as const)); for (const end of ends) pulls[end].edges.push(half); }
    const corners = before.map((one, corner) => { const { faces, edges: near } = pulls[corner], n = faces.length; return n === 0 ? one : blend([...faces.map((face) => [face, 1 / n ** 2] as const), ...near.map((edge) => [edge, 2 / n ** 2] as const), [one, (n - 3) / n]]); });
    const halves = [...edges.values()].map(({ ends, sides }) => blend([...ends.map((end) => [before[end], 0.25] as const), ...sides.map((face) => [middles[face], 0.25] as const)]));
    const place = (a: number, b: number) => edges.get(key(a, b))!.place, first = before.length + edges.size;
    quads = quads.flatMap((quad, face) => quad.map((corner, step): Quad => [corner, place(corner, quad[(step + 1) % 4]), first + face, place(quad[(step + 3) % 4], corner)]));
    mixes = [...corners, ...halves, ...middles];
    between.push(place);
  }
  // Flach abgelegt, denn gemischt wird beim Tippen in jedem Bild.
  const starts = new Uint32Array(mixes.length + 1), from = Uint16Array.from(mixes.flatMap((one) => [...one.keys()])), share = Float32Array.from(mixes.flatMap((one) => [...one.values()]));
  mixes.forEach((one, each) => { starts[each + 1] = starts[each] + one.size; });
  return {
    count: mixes.length, quads: Uint16Array.from(quads.flat()),
    mix(points, into) {
      for (let one = 0; one < mixes.length; one += 1) {
        let x = 0, y = 0, z = 0;
        for (let at = starts[one]; at < starts[one + 1]; at += 1) { const point = points[from[at]], part = share[at]; x += point[0] * part; y += point[1] * part; z += point[2] * part; }
        into[one * 3] = x; into[one * 3 + 1] = y; into[one * 3 + 2] = z;
      }
    },
    // Aus einer Kette von Ecken des groben Gitters wird die feine Linie, die dort verläuft.
    path: (corners) => between.reduce((chain: readonly number[], place) => chain.flatMap((corner, step) => (step ? [place(chain[step - 1], corner), corner] : [corner])), corners) as number[],
  };
}
/** Wohin jede Ecke schaut, wenn die Haut überall glatt ist. Orte und Richtungen liegen flach hintereinander. */
export function normals(points: Float32Array, quads: Uint16Array, into: Float32Array) {
  into.fill(0);
  for (let at = 0; at < quads.length; at += 4) {
    const a = quads[at] * 3, b = quads[at + 1] * 3, c = quads[at + 2] * 3, d = quads[at + 3] * 3;
    const ux = points[c] - points[a], uy = points[c + 1] - points[a + 1], uz = points[c + 2] - points[a + 2], vx = points[d] - points[b], vy = points[d + 1] - points[b + 1], vz = points[d + 2] - points[b + 2];
    spill(into, a, b, c, d, uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
  }
  even(into);
}
/** Gleicht Richtungen mit den Nachbarn ab, `rounds` Mal: für die Kontur, damit sie sich in einer Falte nicht selbst in die Quere kommt. */
export function calmed(facing: Float32Array, quads: Uint16Array, rounds: number, into: Float32Array, spare: Float32Array) {
  into.set(facing);
  for (let round = 0; round < rounds; round += 1) {
    spare.set(into); into.fill(0);
    for (let at = 0; at < quads.length; at += 4) {
      const a = quads[at] * 3, b = quads[at + 1] * 3, c = quads[at + 2] * 3, d = quads[at + 3] * 3;
      spill(into, a, b, c, d, spare[a] + spare[b] + spare[c] + spare[d], spare[a + 1] + spare[b + 1] + spare[c + 1] + spare[d + 1], spare[a + 2] + spare[b + 2] + spare[c + 2] + spare[d + 2]);
    }
    even(into);
  }
}
function spill(into: Float32Array, a: number, b: number, c: number, d: number, x: number, y: number, z: number) {
  into[a] += x; into[a + 1] += y; into[a + 2] += z; into[b] += x; into[b + 1] += y; into[b + 2] += z;
  into[c] += x; into[c + 1] += y; into[c + 2] += z; into[d] += x; into[d + 1] += y; into[d + 2] += z;
}
/** Bringt alle auf die Länge eins. */
function even(list: Float32Array) {
  for (let at = 0; at < list.length; at += 3) { const long = Math.sqrt(list[at] ** 2 + list[at + 1] ** 2 + list[at + 2] ** 2) || 1; list[at] /= long; list[at + 1] /= long; list[at + 2] /= long; if (long === 1 && list[at] === 0 && list[at + 1] === 0 && list[at + 2] === 0) list[at + 1] = 1; }
}

/** Aus so vielen Ringen besteht die Rundung am Ende eines biegsamen Schlauchs. */
const ROUND = 6;
/**
 * Ein Schlauch, der sich jedes Bild neu biegt: Ärmel, Beine, Schweif. Die
 * Dreiecke bleiben, `bend` schreibt nur die Orte neu. `blunt` sagt, wie rund er
 * aufhört: 1 ist eine Halbkugel, 0.1 fast glatt abgeschnitten.
 */
export function bendable(steps: number, around: number, color: Tone | ((step: number) => Tone), blunt = 1): Mesh & { bend: (line: readonly V3[], radius: readonly number[]) => void } {
  const levels = steps + 2 * ROUND, data = new Float32Array(levels * around * STRIDE), index: number[] = [];
  for (let level = 0; level < levels; level += 1) {
    const { base, dark, gloss = 0 } = typeof color === "function" ? color(clamp(level - ROUND, 0, steps - 1)) : color;
    for (let side = 0; side < around; side += 1) {
      data.set([...base, ...dark, gloss], (level * around + side) * STRIDE + 9);
      if (level === levels - 1) continue;
      const [a, b] = [level * around + side, level * around + ((side + 1) % around)];
      index.push(a, b, b + around, a, b + around, a + around);
    }
  }
  const circle = Array.from({ length: around }, (_, side) => [Math.cos((side / around) * TAU), Math.sin((side / around) * TAU)] as const);
  const bend = (line: readonly V3[], radius: readonly number[]) => {
    const sides = rails(line), last = steps - 1;
    // Ein paar Ringe an jedem Ende runden es ab.
    for (let level = 0; level < levels; level += 1) {
      const step = clamp(level - ROUND, 0, last), over = Math.max(ROUND - level, level - last - ROUND, 0) / ROUND;
      const { across, over: up } = sides[step], dir = cross(across, up), push = (level < ROUND ? -1 : 1) * Math.sin((over * Math.PI) / 2), width = Math.cos((over * Math.PI) / 2), r = radius[step], long = Math.hypot(width, push / blunt);
      for (let side = 0; side < around; side += 1) {
        const [c, s] = circle[side], at = (level * around + side) * STRIDE;
        for (let axis = 0; axis < 3; axis += 1) {
          const out = (across[axis] * c + up[axis] * s) * width, ahead = dir[axis] * push, n = (out + ahead / blunt) / long;
          data[at + axis] = line[step][axis] + (out + ahead * blunt) * r;
          data[at + 3 + axis] = n;
          data[at + 6 + axis] = n;
        }
      }
    }
  };
  return { data, index: new Uint16Array(index), bend };
}
