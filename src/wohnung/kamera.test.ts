import { describe, expect, it } from "vitest";
import type { V3 } from "@/figur3d/mathe";
import { Resident, SPOTS } from "@/wohnung/bewohner";
import { cameraOf, shiftTo } from "@/wohnung/kamera";
import { barOf, DEEP, middleOf, ORDER, roomOf } from "@/wohnung/lageplan";
import { PLAY, TV, TV_PICTURE } from "@/wohnung/moebel";
import { aboveCamera, GAZES } from "@/wohnung/oben";
import { chunksOf, facing, gazesAt, PACK, packed, PACKED } from "@/wohnung/sicht";
import { lensOf, type Camera } from "@/wohnung/welt";
import { buildRooms } from "@/wohnung/zimmer";

const PC = { wide: true, aspect: 1.92 }, PHONE = { wide: false, aspect: 390 / 844 };
const seen = (camera: Camera, aspect: number, [x, y, z]: V3) => { const { view: v } = lensOf(camera, aspect), w = v[3] * x + v[7] * y + v[11] * z + v[15]; return { x: (v[0] * x + v[4] * y + v[8] * z + v[12]) / w, y: (v[1] * x + v[5] * y + v[9] * z + v[13]) / w, w }; };

describe("Bei Damon, wenn er spielt", () => {
  const damon = new Resident(), place = ORDER.indexOf("gaming"), at = (spot: "platz" | "sack", frame: typeof PC) => {
    damon.put("gaming", spot); const { wide, aside, deep = 0, low = 0, round = 0 } = damon.span;
    return { round, camera: cameraOf({ place, speed: 0, near: 1, him: [damon.at[0] + aside, damon.at[1] - low, damon.at[2] + deep], head: damon.high, span: wide, round, x: 0, y: 0, entered: 1 }, frame) };
  };
  it("stehen wir an seiner Seite, im Zimmer, und sehen Schirm und Gesicht", () => {
    for (const frame of [PC, PHONE]) for (const spot of ["platz", "sack"] as const) {
      const { camera, round } = at(spot, frame), { eye } = camera, [x0, x1, z0] = roomOf("gaming").rect, name = `${spot} ${frame.aspect}`; expect(Math.abs(round), name).toBeGreaterThan(0.3);
      expect(eye[0], name).toBeGreaterThan(x0 + 0.3); expect(eye[0], name).toBeLessThan(x1 - 0.3); expect(eye[2], name).toBeGreaterThan(z0 + 0.3);
      const head = seen(camera, frame.aspect, [damon.at[0], damon.at[1] + 1, damon.at[2]]); expect(head.w, name).toBeGreaterThan(1); expect(Math.abs(head.x), name).toBeLessThan(0.85); expect(Math.abs(head.y), name).toBeLessThan(0.7);
      // Sein Gesicht schaut eher zu uns als von uns weg, und auf den Schirm schauen wir von vorn.
      const { yaw } = SPOTS.gaming[spot], way = [eye[0] - damon.at[0], eye[2] - damon.at[2]], far = Math.hypot(...way); expect((Math.sin(yaw) * way[0] + Math.cos(yaw) * way[1]) / far, name).toBeGreaterThan(0);
      const { screen } = PLAY[spot]!, board: V3 = [middleOf(roomOf("gaming")) + screen[0] / 100, screen[1] / 100, z0 + DEEP + screen[2] / 100]; expect(Math.abs(seen(camera, 1.92, board).x), name).toBeLessThan(1);
    }
  });
  it("und steht er auf, stehen wir wieder vor ihm", () => { damon.put("gaming", "matte"); expect(damon.span.round ?? 0).toBe(0); });
});

describe("Am Spieltag", () => {
  const damon = new Resident(), place = ORDER.indexOf("gaming"), room = roomOf("gaming"), corners = [-1, 1].flatMap((u) => [0, TV.high].map((up): V3 => [middleOf(room) + (TV_PICTURE[0] + (u * TV.wide * Math.cos(TV.yaw)) / 2) / 100, (TV_PICTURE[1] + up) / 100, room.rect[2] + DEEP + (TV_PICTURE[2] - (u * TV.wide * Math.sin(TV.yaw)) / 2) / 100]));
  const head = (): V3 => [damon.at[0], damon.at[1] + 1, damon.at[2]], frames = [PHONE, { wide: false, aspect: 360 / 640 }, { wide: false, aspect: 412 / 915 }];
  it("ist der Fernseher am Telefon ganz im Bild, und Damon auch", () => {
    damon.put("gaming", "anpfiff");
    for (const frame of frames) {
      const shift = shiftTo((TV.at[0] + 0.5 * TV.wide * Math.cos(TV.yaw) + 12) / 100, TV.at[2] / 100, frame), camera = cameraOf({ place, speed: 0, near: 0, him: [0, 0, 0], head: 2, x: 0, y: 0, entered: 1, shift }, frame);
      for (const dot of [...corners, head()]) expect(Math.abs(seen(camera, frame.aspect, dot).x), String(frame.aspect)).toBeLessThan(0.97);
    }
  });
  it("und bei ihm sehen wir hochkant über seine Schulter auf das Bild", () => {
    damon.put("gaming", "anpfiff"); const { wide, aside, deep = 0, low = 0, round = 0 } = damon.spanTall;
    for (const frame of frames) {
      const camera = cameraOf({ place, speed: 0, near: 1, him: [damon.at[0] + aside, damon.at[1] - low, damon.at[2] + deep], head: damon.high, span: wide, round, x: 0, y: 0, entered: 1 }, frame);
      for (const dot of corners) { const { x, y, w } = seen(camera, frame.aspect, dot); expect(w).toBeGreaterThan(1); expect(Math.abs(x), String(frame.aspect)).toBeLessThan(0.97); expect(Math.abs(y)).toBeLessThan(0.7); }
      // Sein Kopf steht links daneben, nicht davor.
      const him = seen(camera, frame.aspect, head()), half = 0.5 / (him.w * Math.tan(camera.fov / 2) * frame.aspect); expect(him.x - half).toBeGreaterThan(-1); expect(him.x + half, String(frame.aspect)).toBeLessThan(Math.min(...corners.map((dot) => seen(camera, frame.aspect, dot).x)));
    }
  });
  it("am PC bleibt alles, wie es ist", () => { expect(shiftTo(4.1, -1.5, PC)).toBe(0); damon.put("gaming", "sack"); expect(damon.spanTall).toEqual(damon.span); });
});

describe("Die Hälfte, auf die es von oben ankommt", () => {
  const frames = [PC, { wide: true, aspect: 1.5 }, { wide: true, aspect: 2.33 }, PHONE], half = (aspect: number) => Math.atan(Math.hypot(...lensOf({ eye: [0, 0, 0], yaw: 0, pitch: 0, fov: 0.34 }, aspect).field));
  const views = frames.flatMap((frame) => [0, 1].flatMap((whole) => [0, 1].flatMap((near) => barOf().flatMap((room, place) => [-1, 0, 1].map((x) => ({ frame, camera: aboveCamera({ place, near, him: [middleOf(room), 0, room.rect[3] - 2], whole, x, y: -x }, frame) }))))));
  it("gilt für jeden Blick von oben", () => { for (const { frame, camera } of views) expect(gazesAt(GAZES, lensOf(camera, frame.aspect).ahead, half(frame.aspect)), `${frame.aspect} ${camera.yaw.toFixed(2)}`).toBe(true); });
  it("und nicht, wenn wir im Zimmer stehen", () => { const camera = cameraOf({ place: 1, speed: 0, near: 0, him: [0, 0, 0], head: 2, x: 0, y: 0, entered: 1 }, PC); expect(gazesAt(GAZES, lensOf(camera, 1.92).ahead, 0.6)).toBe(false); });
  it("lässt kein Dreieck weg, das man sieht", () => {
    for (const { mesh, rect } of buildRooms()) {
      if (!mesh || !rect) continue; const { front, back } = facing(mesh, GAZES), key = (list: Uint16Array, n: number) => `${list[n]} ${list[n + 1]} ${list[n + 2]}`, kept = [front, back].map((list) => new Set(Array.from({ length: list.length / 3 }, (_, n) => key(list, n * 3))));
      expect(front.length).toBeLessThan(mesh.index.length * 0.75); expect(back.length).toBeLessThan(mesh.index.length * 0.75); const corner = (n: number) => { const at = mesh.index[n] * 16; return [mesh.data[at], mesh.data[at + 1], mesh.data[at + 2]] as V3; };
      for (const { camera: { eye }, frame, camera } of [views[1], views.at(-2)!]) for (let n = 0; n < mesh.index.length; n += 3) {
        const [a, b, c] = [corner(n), corner(n + 1), corner(n + 2)], { x, y, w } = seen(camera, frame.aspect, a); if (w < 0 || Math.abs(x) > 1 || Math.abs(y) > 1) continue;
        const u = b.map((v, k) => v - a[k]), v = c.map((value, k) => value - a[k]), turned = (u[1] * v[2] - u[2] * v[1]) * (eye[0] - a[0]) + (u[2] * v[0] - u[0] * v[2]) * (eye[1] - a[1]) + (u[0] * v[1] - u[1] * v[0]) * (eye[2] - a[2]);
        if (!kept[turned > 0 ? 0 : 1].has(key(mesh.index, n))) throw new Error(`fehlt: ${a}`);
      }
      expect(chunksOf({ data: mesh.data, index: front }).reduce((sum, { count }) => sum + count, 0)).toBe(front.length);
    }
  }, 60000);
  it("packt eine Ecke klein und verliert dabei nichts, was man sähe", () => {
    const data = new Float32Array([1.5, -2.25, 1000.125, 0, 0.6, -0.8, 1, 0, 0, 0, 0.5, 1, 0.25, 0.75, 0.1, -2]), view = new DataView(packed(data)); expect(view.byteLength).toBe(PACKED); let n = 0;
    for (const { size, kind, at } of PACK) for (let k = 0; k < size; k += 1, n += 1) expect(kind === "FLOAT" ? view.getFloat32(at + k * 4, true) : kind === "SHORT" ? view.getInt16(at + k * 2, true) / 32767 : view.getUint8(at + k) / 255).toBeCloseTo(data[n], kind === "FLOAT" ? 5 : kind === "SHORT" ? 4 : 2);
  });
});

describe("Von oben am PC", () => {
  it("liegt hinter der Kopfzeile nur Wand", () => {
    // Was an der hinteren Wand hängt, reicht bis gut drei Meter hinauf; darüber ist sie leer.
    for (const [place, name] of ORDER.entries()) { const [x0, x1, z0] = roomOf(name).rect, camera = aboveCamera({ place, near: 0, him: [(x0 + x1) / 2, 0, z0 + 4], whole: 0, x: 0, y: 0 }, PC); expect(seen(camera, 1.92, [(x0 + x1) / 2, 2.9, z0]).y, name).toBeLessThan(0.84); }
  });
});
describe("Läuft er von oben gesehen herum", () => {
  it("steht das Bild am PC still, am Telefon geht es erst mit, wenn er sich entfernt", () => {
    const [x0, x1, z0, z1] = roomOf("heute").rect, eye = (frame: typeof PC, x: number, z: number) => aboveCamera({ place: 1, near: 0, him: [x, 0, z], whole: 0, x: 0, y: 0 }, frame).eye, mid = [(x0 + x1) / 2, (z0 + z1) / 2] as const;
    expect(eye(PC, x0 + 1, z0 + 1)).toEqual(eye(PC, x1 - 1, z1 - 1)); expect(eye(PHONE, x1 - 0.5, mid[1])[0]).toBeGreaterThan(eye(PHONE, x0 + 0.5, mid[1])[0] + 1);
  });
});
