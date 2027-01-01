import { describe, expect, it } from "vitest";
import { buildRoom } from "@/wohnung/moebel";
import { chunksOf, inView, nearFirst, visible } from "@/wohnung/sicht";
import { lensOf } from "@/wohnung/welt";

describe("nur malen, was im Bild ist", () => {
  const mesh = buildRoom("heute"), turned = nearFirst(mesh), chunks = chunksOf(turned);
  const inside = (view: Float32Array, n: number) => { const [x, y, z] = [0, 1, 2].map((k) => turned.data[turned.index[n] * 16 + k]), w = view[3] * x + view[7] * y + view[11] * z + view[15]; return w > 0 && Math.abs(view[0] * x + view[4] * y + view[8] * z + view[12]) < w && Math.abs(view[1] * x + view[5] * y + view[9] * z + view[13]) < w; };
  it("dreht nur die Reihenfolge um, nicht die Dreiecke", () => { expect(turned.index.length).toBe(mesh.index.length); expect([...turned.index.slice(-3)]).toEqual([...mesh.index.slice(0, 3)]); });
  it("teilt lückenlos", () => { let at = 0; for (const { from, count } of chunks) { expect(from).toBe(at); at += count; } expect(at).toBe(turned.index.length); });
  it("lässt keine Ecke weg, die zu sehen ist", () => {
    for (const eye of [[0, 2.1, 9.5], [-1, 1.7, 1.5], [1.8, 1.6, 0.6]] as const) {
      const { view } = lensOf({ eye: [...eye], yaw: 0.1, pitch: -0.07, fov: 0.7 }, 1.92), shown = visible(view, chunks), drawn = new Set<number>();
      for (const { from, count } of shown) for (let n = from; n < from + count; n += 1) drawn.add(n);
      let lost = 0; for (let n = 0; n < turned.index.length; n += 1) if (!drawn.has(n) && inside(view, n)) lost += 1;
      expect(lost).toBe(0);
    }
  });
  it("malt vom Zimmer nebenan nur das Stück, das hereinschaut", () => {
    const next = nearFirst(buildRoom("arbeit")), { view } = lensOf({ eye: [0, 1.8, 3], yaw: 0, pitch: -0.07, fov: 0.7 }, 1.92);
    expect(visible(view, chunksOf(next)).reduce((sum, { count }) => sum + count, 0) / next.index.length).toBeLessThan(0.35);
  });
  it("lässt weg, was hinter uns liegt", () => { const { view } = lensOf({ eye: [0, 1, 0], yaw: 0, pitch: 0, fov: 0.7 }, 1); expect(inView(view, [-1, 0, 2, 1, 2, 4])).toBe(false); expect(inView(view, [-1, 0, -6, 1, 2, -4])).toBe(true); });
});
