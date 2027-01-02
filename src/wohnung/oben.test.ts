import { describe, expect, it } from "vitest";
import { point, type V3 } from "@/figur3d/mathe";
import { cameraOf } from "@/wohnung/kamera";
import { HIGH, hullOf, ORDER, roomOf, STANDS, wallsOf } from "@/wohnung/lageplan";
import { aboveCamera, carried, heightsFrom, hitBox, rayOf, STANDS_AT, tuckAt } from "@/wohnung/oben";
import { lensOf, type Camera } from "@/wohnung/welt";

const him: V3 = [STANDS.heute.x, 0, STANDS.heute.z - 2], flat = { near: 0, him, whole: 0, x: 0, y: 0 };
const seen = (camera: Camera, aspect: number, [x, y, z]: V3) => { const { view: v } = lensOf(camera, aspect), w = v[3] * x + v[7] * y + v[11] * z + v[15]; return [(v[0] * x + v[4] * y + v[8] * z + v[12]) / w, (v[1] * x + v[5] * y + v[9] * z + v[13]) / w, w]; };

describe("Der Blick von schräg oben", () => {
  it("steht über der Decke und hat das Zimmer im Bild, am PC und am Handy", () => {
    for (const aspect of [1.92, 0.46]) for (const [place, name] of ORDER.entries()) {
      const { x: middle, z } = STANDS[name], camera = aboveCamera({ ...flat, place, him: [middle, 0, z - 2] }, { wide: aspect > 1, aspect });
      expect(camera.eye[1]).toBeGreaterThan(HIGH + 2);
      for (const at of [[middle, 0, z - 4.4], [middle, 0, z + 1.5], [middle - 2, 0, z - 2.5], [middle + 2, 1, z - 2.5]] as V3[]) { const [x, y] = seen(camera, aspect, at); expect(Math.abs(x), `${aspect} ${place} ${at}`).toBeLessThan(1); expect(Math.abs(y)).toBeLessThan(1); }
    }
  });
  it("zeigt auf Wunsch die ganze Wohnung, auch am Telefon", () => {
    const [x0, x1, z0, z1] = hullOf(0); for (const aspect of [1.92, 0.46]) { const camera = aboveCamera({ ...flat, place: 1, whole: 1 }, { wide: aspect > 1, aspect }); for (const x of [x0, x1]) for (const z of [z0, z1]) { const [a, b] = seen(camera, aspect, [x, 0, z]); expect(Math.abs(a)).toBeLessThan(1); expect(Math.abs(b)).toBeLessThan(0.92); } }
  });
  it("kommt ihm näher, und er bleibt in der Mitte", () => { const camera = aboveCamera({ ...flat, place: 1, near: 1 }, { wide: true, aspect: 1.92 }), [x, y] = seen(camera, 1.92, [him[0], 1, him[2]]); expect(Math.abs(x)).toBeLessThan(0.05); expect(Math.abs(y)).toBeLessThan(0.05); });
  it("lässt die Wand im Weg herunter und die dahinter stehen", () => {
    const walls = wallsOf(), { full, half, low } = STANDS_AT; for (const { id } of walls) expect(heightsFrom({ place: 1, whole: 0, open: 0 }, walls)(id)).toBe(1);
    // Wir schauen von links vorn: Hinten und rechts bleibt ganz, links und vorn geht herunter, innen steht sie halb, wenn es um alles geht.
    const open = heightsFrom({ place: ORDER.indexOf("arbeit"), whole: 0, open: 1 }, walls); expect(open("arbeit:N0")).toBeCloseTo(full); expect(open("arbeit:E0")).toBeCloseTo(full); expect(open("arbeit:S0")).toBeCloseTo(low); expect(open("arbeit:W0")).toBeCloseTo(low);
    const all = heightsFrom({ place: 1, whole: 1, open: 1 }, walls); expect(all("heute:N0")).toBeCloseTo(full); expect(all("projekte:W0")).toBeCloseTo(low); expect(all("gaming:W0")).toBeCloseTo(half);
  });
  it("nimmt mit, was vor uns hängt: im Bild rührt es sich nicht", () => {
    const aspect = 1.92, front = cameraOf({ place: 1, speed: 0, near: 0, him, head: 2, x: 0.3, y: -0.2, entered: 1 }, { wide: true, aspect }), now = aboveCamera({ ...flat, place: 1 }, { wide: true, aspect }), carry = carried(front, now);
    for (const at of [[0.4, 0.9, 2.5], [-1.2, 1.7, 3]] as V3[]) { const a = seen(front, aspect, at), b = seen(now, aspect, point(carry, at)); expect(b[0]).toBeCloseTo(a[0], 3); expect(b[1]).toBeCloseTo(a[1], 3); expect(b[2]).toBeGreaterThan(0.5); }
  });
  it("rückt die Zettel von oben klein an den Rand, und der Finger trifft sie dort", () => {
    const aspect = 1.92, front = cameraOf({ place: 1, speed: 0, near: 0, him, head: 2, x: 0, y: 0, entered: 1 }, { wide: true, aspect }), now = aboveCamera({ ...flat, place: 1 }, { wide: true, aspect }), tuck = tuckAt(1, true), at: V3 = [0.5, 0.6, STANDS.heute.z + 6.4];
    const a = seen(front, aspect, at), b = seen(now, aspect, point(carried(front, now, tuck), at)); expect(b[0]).toBeCloseTo(a[0] * tuck.size, 3); expect(b[1]).toBeCloseTo(a[1] * tuck.size - tuck.drop, 3);
    expect(tuckAt(1, false, 1).drop).toBeLessThan(tuckAt(1, false).drop - 0.15); expect(tuckAt(0, false, 1).drop).toBeCloseTo(0, 6);
    const { from, way } = rayOf(front, aspect, b[0], b[1], tuck), far = (at[2] - from[2]) / way[2]; expect(from[0] + way[0] * far).toBeCloseTo(at[0], 3); expect(from[1] + way[1] * far).toBeCloseTo(at[1], 3);
  });
  it("trifft beim Antippen das, was dort steht", () => {
    const camera = aboveCamera({ ...flat, place: 1 }, { wide: true, aspect: 1.92 }), [, , back] = roomOf("heute").rect, [x, y] = seen(camera, 1.92, [1, 0.5, back + 2]), ray = rayOf(camera, 1.92, x, y);
    expect(hitBox(ray, [0.5, 0, back + 1.5], [1.5, 1, back + 2.5])).not.toBeNull(); expect(hitBox(ray, [3, 0, back + 1.5], [3.5, 1, back + 2.5])).toBeNull();
  });
});
