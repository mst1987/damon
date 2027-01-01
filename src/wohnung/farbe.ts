import { STRIDE, type Mesh, type Tone } from "@/figur3d/formen";
import type { V3 } from "@/figur3d/mathe";

/** Wie `paint` in `formen.ts`, nur schnell genug für eine ganze Wohnung: gleiche Ecken werden über ihren Platz verglichen, nicht über Text. */
export function paint({ points, faces }: { points: readonly V3[]; faces: readonly (readonly [number, number, number])[] }, color: Tone | ((face: number) => Tone), crease = 62): Mesh {
  const weld = new Map<string, number>(), same = new Int32Array(points.length), count = faces.length, normals = new Float64Array(count * 3), areas = new Float64Array(count), rim: number[] = [], around: number[][] = [];
  for (let n = 0; n < points.length; n += 1) { const [x, y, z] = points[n], key = `${Math.round(x * 50)},${Math.round(y * 50)},${Math.round(z * 50)}`; let at = weld.get(key); if (at === undefined) { at = around.length; weld.set(key, at); around.push([]); rim.push(0, 0, 0); } same[n] = at; }
  for (let f = 0; f < count; f += 1) {
    const [a, b, c] = faces[f], p = points[a], q = points[b], r = points[c], ux = q[0] - p[0], uy = q[1] - p[1], uz = q[2] - p[2], vx = r[0] - p[0], vy = r[1] - p[1], vz = r[2] - p[2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.sqrt(x * x + y * y + z * z);
    areas[f] = l; if (l < 1e-9) continue;
    normals[f * 3] = x / l; normals[f * 3 + 1] = y / l; normals[f * 3 + 2] = z / l;
    for (const corner of faces[f]) { const at = same[corner]; around[at].push(f); rim[at * 3] += x / l; rim[at * 3 + 1] += y / l; rim[at * 3 + 2] += z / l; }
  }
  const edge = Math.cos((crease * Math.PI) / 180), data: number[] = [], index: number[] = [], made: number[][] = around.map(() => []);
  for (let f = 0; f < count; f += 1) {
    if (areas[f] < 1e-9) continue;
    const own = typeof color === "function" ? color(f) : color, nx = normals[f * 3], ny = normals[f * 3 + 1], nz = normals[f * 3 + 2];
    for (const corner of faces[f]) {
      const at = same[corner]; let x = 0, y = 0, z = 0;
      for (const g of around[at]) { const ox = normals[g * 3], oy = normals[g * 3 + 1], oz = normals[g * 3 + 2]; if (ox * nx + oy * ny + oz * nz >= edge) { x += ox * areas[g]; y += oy * areas[g]; z += oz * areas[g]; } }
      const l = Math.sqrt(x * x + y * y + z * z) || 1; x /= l; y /= l; z /= l;
      let place = made[at].find((one) => { const o = one * STRIDE; return Math.abs(data[o + 3] - x) + Math.abs(data[o + 4] - y) + Math.abs(data[o + 5] - z) < 0.02 && data[o + 9] === own.base[0] && data[o + 10] === own.base[1] && data[o + 11] === own.base[2]; });
      if (place === undefined) {
        place = data.length / STRIDE; made[at].push(place);
        const rx = rim[at * 3], ry = rim[at * 3 + 1], rz = rim[at * 3 + 2], rl = Math.sqrt(rx * rx + ry * ry + rz * rz) || 1, p = points[corner];
        data.push(p[0], p[1], p[2], x, y, z, rx / rl, ry / rl, rz / rl, own.base[0], own.base[1], own.base[2], own.dark[0], own.dark[1], own.dark[2], own.gloss ?? 0);
      }
      index.push(place);
    }
  }
  return { data: new Float32Array(data), index: new Uint16Array(index) };
}
