import type { Mesh } from "@/figur3d/formen";
import type { M4 } from "@/figur3d/mathe";

/**
 * Was im Bild ist. Ein Zimmer ist ein einziges Netz; damit wir nicht alles
 * malen, was seitlich oder hinter uns liegt, wird es in Häppchen geteilt, und
 * jedes kennt seine Schachtel. Gebaut wird der Reihe nach, deshalb liegt in
 * einem Häppchen auch im Raum Nachbarliches. Alles hier ist rein.
 */
export type Chunk = { from: number; count: number; box: readonly [number, number, number, number, number, number] };
/** Zahlen je Ecke im Netz; die ersten drei sind der Ort. */
const STRIDE = 16;

/** Von den Wänden zu den Dingen gebaut, andersherum gemalt: Was ein Möbel verdeckt, kostet dann nichts mehr. */
export function nearFirst({ data, index }: Mesh): Mesh {
  const turned = new Uint16Array(index.length);
  for (let n = 0; n < index.length; n += 3) for (let k = 0; k < 3; k += 1) turned[index.length - 3 - n + k] = index[n + k];
  return { data, index: turned };
}
export function chunksOf({ data, index }: Mesh, size = 400): Chunk[] {
  const list: Chunk[] = [];
  for (let from = 0; from < index.length; from += size * 3) {
    const count = Math.min(size * 3, index.length - from), low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
    for (let n = from; n < from + count; n += 1) for (let k = 0; k < 3; k += 1) { const value = data[index[n] * STRIDE + k]; low[k] = Math.min(low[k], value); high[k] = Math.max(high[k], value); }
    list.push({ from, count, box: [low[0], low[1], low[2], high[0], high[1], high[2]] });
  }
  return list;
}
/** Liegt die Schachtel ganz neben, über, unter oder hinter dem Bild? `rand` lässt Platz für die Kontur. */
export function inView(view: M4, [x0, y0, z0, x1, y1, z1]: Chunk["box"], edge = 0.03): boolean {
  let left = 0, right = 0, below = 0, above = 0, behind = 0;
  for (let n = 0; n < 8; n += 1) {
    const x = n & 1 ? x1 : x0, y = n & 2 ? y1 : y0, z = n & 4 ? z1 : z0, w = view[3] * x + view[7] * y + view[11] * z + view[15], a = view[0] * x + view[4] * y + view[8] * z + view[12], b = view[1] * x + view[5] * y + view[9] * z + view[13], far = w * (1 + edge);
    if (a < -far) left += 1; if (a > far) right += 1; if (b < -far) below += 1; if (b > far) above += 1; if (w <= 0) behind += 1;
  }
  return left < 8 && right < 8 && below < 8 && above < 8 && behind < 8;
}
/** Die Stücke, die zu sehen sind; was aneinanderliegt, wird eins. */
export function visible(view: M4, chunks: readonly Chunk[]): { from: number; count: number }[] {
  const list: { from: number; count: number }[] = [];
  for (const { from, count, box } of chunks) { if (!inView(view, box)) continue; const last = list.at(-1); if (last && last.from + last.count === from) last.count += count; else list.push({ from, count }); }
  return list;
}
