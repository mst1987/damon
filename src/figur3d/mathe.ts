/** Ein paar Zeilen Vektoren und Matrizen. Matrizen liegen spaltenweise, wie WebGL sie liest. */

export type V3 = readonly [number, number, number];
export type M4 = Float32Array;

export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const times = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const length = (a: V3): number => Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]);
export const normal = (a: V3): V3 => times(a, 1 / (length(a) || 1));
export const between = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));
/** Weich von 0 nach 1, zwischen `from` und `to`. */
export const ease = (value: number, from = 0, to = 1): number => {
  const t = clamp((value - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
};

export const identity = (): M4 => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);

export function multiply(a: M4, b: M4): M4 {
  const out = new Float32Array(16);
  for (let column = 0; column < 16; column += 4) {
    const x = b[column], y = b[column + 1], z = b[column + 2], w = b[column + 3];
    for (let row = 0; row < 4; row += 1) out[column + row] = a[row] * x + a[row + 4] * y + a[row + 8] * z + a[row + 12] * w;
  }
  return out;
}
export const chain = (...list: M4[]): M4 => list.reduce(multiply);

export const move = (x: number, y: number, z: number): M4 => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
export const stretch = (x: number, y = x, z = x): M4 => new Float32Array([x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1]);

/** Erst rollen, dann nicken, dann drehen: so hält ein Kopf seine Achsen auseinander. Alles in Bogenmass. */
export function turn(nod: number, yaw: number, roll: number): M4 {
  const [cx, sx, cy, sy, cz, sz] = [Math.cos(nod), Math.sin(nod), Math.cos(yaw), Math.sin(yaw), Math.cos(roll), Math.sin(roll)];
  return new Float32Array([
    cy * cz + sy * sx * sz, cx * sz, -sy * cz + cy * sx * sz, 0,
    -cy * sz + sy * sx * cz, cx * cz, sy * sz + cy * sx * cz, 0,
    sy * cx, -sx, cy * cx, 0,
    0, 0, 0, 1,
  ]);
}

/** Ein Gelenk: drehen um den Punkt `at`. */
export const pivot = (at: V3, rotation: M4): M4 => chain(move(...at), rotation, move(-at[0], -at[1], -at[2]));

export const point = (m: M4, [x, y, z]: V3): V3 => [
  m[0] * x + m[4] * y + m[8] * z + m[12],
  m[1] * x + m[5] * y + m[9] * z + m[13],
  m[2] * x + m[6] * y + m[10] * z + m[14],
];
export const direction = (m: M4, [x, y, z]: V3): V3 => [m[0] * x + m[4] * y + m[8] * z, m[1] * x + m[5] * y + m[9] * z, m[2] * x + m[6] * y + m[10] * z];

/** Der Weg zurück für etwas, das nur gedreht und verschoben wurde. */
export const undo = (m: M4, [x, y, z]: V3): V3 => {
  const d: V3 = [x - m[12], y - m[13], z - m[14]];
  return [m[0] * d[0] + m[1] * d[1] + m[2] * d[2], m[4] * d[0] + m[5] * d[1] + m[6] * d[2], m[8] * d[0] + m[9] * d[1] + m[10] * d[2]];
};

/** Ein Ding an `at`, dessen Y-Achse nach `up` zeigt und dessen Vorderseite möglichst nach `front` schaut. */
export function frame(at: V3, up: V3, front: V3): M4 {
  const y = normal(up);
  let x = cross(y, front);
  if (length(x) < 1e-4) x = cross(y, [1, 0, 0.01]);
  x = normal(x);
  const z = cross(x, y);
  return new Float32Array([...x, 0, ...y, 0, ...z, 0, ...at, 1]);
}

export function perspective(height: number, distance: number, aspect: number): M4 {
  // So gewählt, dass in der Entfernung `distance` genau `height` Einheiten ins Bild passen.
  const f = (2 * distance) / height, near = distance * 0.4, far = distance * 1.8;
  return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0]);
}

export function look(eye: V3, target: V3): M4 {
  const z = normal(sub(eye, target)), x = normal(cross([0, 1, 0], z)), y = cross(z, x);
  return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1]);
}
