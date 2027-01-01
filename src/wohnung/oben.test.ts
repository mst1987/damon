import { describe, expect, it } from "vitest";
import { point, type V3 } from "@/figur3d/mathe";
import { cameraOf } from "@/wohnung/kamera";
import { ROOM } from "@/wohnung/moebel";
import { ABOVE, aboveCamera, carried, hitBox, rayOf, wallsFrom } from "@/wohnung/oben";
import { lensOf, type Camera } from "@/wohnung/welt";

const him: V3 = [0, 0, -2], flat = { near: 0, him, whole: 0, x: 0, y: 0 };
const seen = (camera: Camera, aspect: number, [x, y, z]: V3) => { const { view: v } = lensOf(camera, aspect), w = v[3] * x + v[7] * y + v[11] * z + v[15]; return [(v[0] * x + v[4] * y + v[8] * z + v[12]) / w, (v[1] * x + v[5] * y + v[9] * z + v[13]) / w, w]; };

describe("Der Blick von schräg oben", () => {
  it("steht über der Decke und hat das Zimmer im Bild, am PC und am Handy", () => {
    for (const aspect of [1.92, 0.46]) for (const place of [0, 1, 2, 3]) {
      const camera = aboveCamera({ ...flat, place, him: [place * 8 - 8, 0, -2] }, { wide: aspect > 1, aspect }), middle = place * 8 - 8;
      expect(camera.eye[1]).toBeGreaterThan(ROOM.high / 100 + 2);
      for (const at of [[middle, 0, -4.4], [middle, 0, -0.4], [middle - 2, 0, -2.5], [middle + 2, 1, -2.5]] as V3[]) { const [x, y] = seen(camera, aspect, at); expect(Math.abs(x), `${aspect} ${place} ${at}`).toBeLessThan(1); expect(Math.abs(y)).toBeLessThan(1); }
    }
  });
  it("zeigt auf Wunsch die ganze Wohnung", () => { const camera = aboveCamera({ ...flat, place: 1, whole: 1 }, { wide: true, aspect: 1.92 }); for (const x of [-12, 20]) for (const z of [-5, 0]) expect(Math.abs(seen(camera, 1.92, [x, 0, z])[0])).toBeLessThan(1.02); });
  it("kommt ihm näher, und er bleibt in der Mitte", () => { const camera = aboveCamera({ ...flat, place: 1, near: 1 }, { wide: true, aspect: 1.92 }), [x, y] = seen(camera, 1.92, [0, 1, -2]); expect(Math.abs(x)).toBeLessThan(0.05); expect(Math.abs(y)).toBeLessThan(0.05); });
  it("lässt die Wand im Weg herunter und die dahinter stehen", () => {
    expect(wallsFrom(1, 0, 0)).toEqual([1, 1, 1, 1, 1]); const open = wallsFrom(1, 0, 1); expect(open[1]).toBeCloseTo(ABOVE.low); expect(open[2]).toBeCloseTo(1); expect(wallsFrom(3, 0, 1)[4]).toBeCloseTo(1); expect(wallsFrom(1, 1, 1)[2]).toBeCloseTo(ABOVE.low);
  });
  it("nimmt mit, was vor uns hängt: im Bild rührt es sich nicht", () => {
    const aspect = 1.92, front = cameraOf({ place: 1, speed: 0, near: 0, him, head: 2, x: 0.3, y: -0.2, entered: 1 }, { wide: true, aspect }), now = aboveCamera({ ...flat, place: 1 }, { wide: true, aspect }), carry = carried(front, now);
    for (const at of [[0.4, 0.9, 6.5], [-1.2, 1.7, 7]] as V3[]) { const a = seen(front, aspect, at), b = seen(now, aspect, point(carry, at)); expect(b[0]).toBeCloseTo(a[0], 3); expect(b[1]).toBeCloseTo(a[1], 3); expect(b[2]).toBeGreaterThan(0.5); }
  });
  it("trifft beim Antippen das, was dort steht", () => {
    const camera = aboveCamera({ ...flat, place: 1 }, { wide: true, aspect: 1.92 }), [x, y] = seen(camera, 1.92, [1, 0.5, -3]), ray = rayOf(camera, 1.92, x, y);
    expect(hitBox(ray, [0.5, 0, -3.5], [1.5, 1, -2.5])).not.toBeNull(); expect(hitBox(ray, [3, 0, -3.5], [3.5, 1, -2.5])).toBeNull();
  });
});
