import { add, cross, dot, length, normal, point, sub, times, type M4, type V3 } from "@/figur3d/mathe";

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
export type Shape = { points: V3[]; faces: [number, number, number][] };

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

/** Dieselbe Form an anderer Stelle oder gedreht. */
export const placed = ({ points, faces }: Shape, at: M4): Shape => ({ points: points.map((one) => point(at, one)), faces });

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

/**
 * Ein Schlauch, der sich jedes Bild neu biegt: Ärmel, Beine, Schweif. Die
 * Dreiecke bleiben, `bend` schreibt nur die Orte neu.
 */
export function bendable(steps: number, around: number): Mesh & { bend: (line: readonly V3[], radius: readonly number[]) => void; dye: (toneAt: (step: number) => Tone) => void } {
  const levels = steps + 4, data = new Float32Array(levels * around * STRIDE), index: number[] = [];
  /** Färbt ihn, Ring für Ring: So kann ein Ärmel auf halbem Weg aufhören. */
  const dye = (toneAt: (step: number) => Tone) => {
    for (let level = 0; level < levels; level += 1) {
      const { base, dark, gloss = 0 } = toneAt(Math.min(Math.max(level - 2, 0), steps - 1));
      for (let side = 0; side < around; side += 1) data.set([...base, ...dark, gloss], (level * around + side) * STRIDE + 9);
    }
  };
  for (let level = 0; level < levels - 1; level += 1) {
    for (let side = 0; side < around; side += 1) {
      const [a, b] = [level * around + side, level * around + ((side + 1) % around)];
      index.push(a, b, b + around, a, b + around, a + around);
    }
  }
  const circle = Array.from({ length: around }, (_, side) => [Math.cos((side / around) * TAU), Math.sin((side / around) * TAU)] as const);
  const bend = (line: readonly V3[], radius: readonly number[]) => {
    const sides = rails(line), last = steps - 1;
    // Zwei Ringe an jedem Ende runden es ab.
    for (let level = 0; level < levels; level += 1) {
      const step = Math.min(Math.max(level - 2, 0), last), over = level < 2 ? (2 - level) / 2 : level > last + 2 ? (level - last - 2) / 2 : 0;
      // Wo er scharf abbiegt, ist innen weniger Platz als sein halber Umfang. Dort liegt der Stoff an, statt sich zu überschlagen.
      const inner = step > 0 && step < last ? sub(add(line[step - 1], line[step + 1]), times(line[step], 2)) : ([0, 0, 0] as V3), sharp = length(inner), toward = normal(inner), gap = step > 0 && step < last ? (length(sub(line[step + 1], line[step - 1])) / 2) ** 2 / Math.max(sharp, 1e-4) : 1e4;
      const { across, over: up } = sides[step], dir = cross(across, up), push = (level < 2 ? -1 : 1) * Math.sin(over * 1.5), width = Math.cos(over * 1.5), r = radius[step];
      for (let side = 0; side < around; side += 1) {
        const [c, s] = circle[side], at = (level * around + side) * STRIDE;
        const inside = ((across[0] * toward[0] + across[1] * toward[1] + across[2] * toward[2]) * c + (up[0] * toward[0] + up[1] * toward[1] + up[2] * toward[2]) * s) * width * r, back = Math.max(0, inside - Math.max(0.3 * gap, gap - 5));
        for (let axis = 0; axis < 3; axis += 1) {
          const n = (across[axis] * c + up[axis] * s) * width + dir[axis] * push;
          data[at + axis] = line[step][axis] + n * r - toward[axis] * back;
          data[at + 3 + axis] = n;
          data[at + 6 + axis] = n;
        }
      }
    }
  };
  return { data, index: new Uint16Array(index), bend, dye };
}
