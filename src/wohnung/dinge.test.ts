import { describe, expect, it } from "vitest";
import type { V3 } from "@/figur3d/mathe";
import { Resident, SPOTS, TALL } from "@/wohnung/bewohner";
import { BOARDS, THINGS, thingAt, wayClear } from "@/wohnung/dinge";
import { beforeBoard, cameraOf } from "@/wohnung/kamera";
import { fromRoom, furniturePoint, inRoom, ORDER, roomAt, roomOf, sameRow, STANDS } from "@/wohnung/lageplan";
import type { SpotName } from "@/wohnung/tagesablauf";
import type { RoomName } from "@/wohnung/vertrag";
import { lensOf } from "@/wohnung/welt";
import type { BoardName } from "@/wohnung/worte";

/** Was man im Zimmer lesen will. Am Schirm im Gaming-Zimmer spielt er, und der Kühlschrank geht erst auf, wenn er davorsteht. */
const READ = ["liste", "monatK", "woche"] as const satisfies readonly BoardName[], FRAMES = [{ wide: true, aspect: 1.92 }, { wide: true, aspect: 1.6 }, { wide: false, aspect: 390 / 844 }];
type Box = { l: number; r: number; b: number; t: number };
function boxOf(view: Float32Array, points: readonly V3[]): Box {
  const seen = points.map(([x, y, z]) => { const w = view[3] * x + view[7] * y + view[11] * z + view[15]; return [(view[0] * x + view[4] * y + view[8] * z + view[12]) / w, (view[1] * x + view[5] * y + view[9] * z + view[13]) / w]; });
  const [x, y] = [0, 1].map((n) => seen.map((one) => one[n])); return { l: Math.max(-1, Math.min(...x)), r: Math.min(1, Math.max(...x)), b: Math.max(-1, Math.min(...y)), t: Math.min(1, Math.max(...y)) };
}
const boardBox = (view: Float32Array, name: BoardName) => { const { room, at: [x, y, z], wide, high } = BOARDS[name]; return boxOf(view, [-1, 1].flatMap((s) => [0, high].map((up) => furniturePoint(room, [x + (s * wide) / 2, y + up, z])))); };
/** Sein Umriss an diesem Platz, mit Hörnern und Ellbogen. */
function outline(view: Float32Array, damon: Resident): Box {
  const { at: [x, y, z], act } = damon, half = act === "schlaeft" ? 1.05 : 0.5, top = act === "schlaeft" ? 0.9 : damon.high + 0.04; return boxOf(view, [-half, half].flatMap((dx) => [0, top].map((up): V3 => [x + dx, y + up, z])));
}
const cuts = (a: Box, b: Box) => a.l < b.r && b.l < a.r && a.b < b.t && b.b < a.t;
const flat = { speed: 0, near: 0, him: [0, 0, 0] as V3, head: 1.7, x: 0, y: 0, entered: 1 };

describe("Tafeln, die man lesen will", () => {
  it("verdeckt er an keinem seiner Plätze, weder am PC noch am Telefon", () => {
    const hidden: string[] = [], damon = new Resident(); let checked = 0;
    for (const frame of FRAMES) for (const [place, room] of ORDER.entries()) {
      const { view } = lensOf(cameraOf({ ...flat, place }, frame), frame.aspect);
      for (const spot of Object.keys(SPOTS[room]) as SpotName[]) { damon.put(room, spot); for (const name of READ) { if (!sameRow(roomOf(BOARDS[name].room), roomOf(room))) continue; const board = boardBox(view, name); if (board.r - board.l < 0.005) continue; checked += 1; if (cuts(outline(view, damon), board)) hidden.push(`${room}.${spot} vor ${name} bei ${frame.aspect.toFixed(2)}`); } }
    }
    expect(hidden).toEqual([]); expect(checked).toBeGreaterThan(40);
  }, 60000);
  it("verdeckt er auch nicht, wenn wir dicht davorstehen", () => {
    for (const frame of FRAMES) for (const name of READ) { const { room, at, wide, high, slides, spot } = BOARDS[name], { camera } = beforeBoard({ at: furniturePoint(room, at), wide, high, slides: !!slides }, frame, 0, { x: 0, y: 0 }), { view } = lensOf(camera, frame.aspect), damon = new Resident(); damon.put(room, spot); if (damon.at[2] < camera.eye[2] - 0.3) expect(cuts(outline(view, damon), boardBox(view, name)), `${name} bei ${frame.aspect.toFixed(2)}`).toBe(false); }
  });
  it("stehen in Heute und in der Küche für denselben Kalender, und er geht von beiden aus auf", () => {
    const of = (room: RoomName) => THINGS[room].filter(({ word }) => word === "Kalender"); expect(of("kueche").length).toBe(1); expect(of("heute").length).toBe(1);
    const { at: [x, y, z], high, room } = BOARDS.monatK, goal = fromRoom(room, [x / 100, (y + high / 2) / 100, z / 100]);
    for (const from of ["kueche", "heute"] as const) { const { x: a, z: b } = STANDS[from], eye: V3 = [a, 2.1, b + 9.5], way = goal.map((v, n) => v - eye[n]) as unknown as V3, hit = thingAt(from, { from: eye, way }); expect(hit?.deed, from).toEqual({ board: "monatK" }); }
  });
  it("ist am PC aus beiden Zimmern ganz im Bild und gross genug, am Telefon in der Küche", () => {
    for (const [aspect, rooms] of [[1.92, ["kueche", "heute"]], [1.6, ["kueche", "heute"]], [390 / 844, ["kueche"]]] as const) for (const room of rooms) { const { view } = lensOf(cameraOf({ ...flat, place: ORDER.indexOf(room) }, { wide: aspect > 1, aspect }), aspect), { l, r, b, t } = boardBox(view, "monatK"); expect(l, room).toBeGreaterThan(-0.98); expect(r, room).toBeLessThan(0.98); expect(((t - b) / 2) * (aspect > 1 ? 1000 : 844), room).toBeGreaterThan(aspect > 1 ? 135 : 60); }
  });
});

describe("Damon im Bild", () => {
  it("ist an jedem Platz ganz zu sehen, auch am Telefon", () => {
    const cut: string[] = [], damon = new Resident();
    for (const frame of FRAMES) for (const [place, room] of ORDER.entries()) { const { view } = lensOf(cameraOf({ ...flat, place }, frame), frame.aspect); for (const spot of Object.keys(SPOTS[room]) as SpotName[]) {
      damon.put(room, spot); const { at: [x, y, z], act } = damon, half = act === "schlaeft" ? 1 : 0.42, [l, r] = [-half, half].map((dx) => boxOf(view, [[x + dx, y + 1, z]]).l); if (l <= -1 || r >= 1) cut.push(`${room}.${spot} bei ${frame.aspect.toFixed(2)}: ${l.toFixed(2)} bis ${r.toFixed(2)}`);
    } }
    expect(cut).toEqual([]);
  }, 60000);
});

describe("Damon macht Platz", () => {
  const before = (dx: number, dz: number): V3 => { const { at: [x, , z] } = BOARDS.monatK; return fromRoom("kueche", [x / 100 + dx, 0, z / 100 + dz]); };
  it("geht zur näheren Seite, wenn er vor der Tafel steht", () => {
    const left = wayClear("monatK", before(-0.2, 2))!, right = wayClear("monatK", before(0.3, 2))!, [x] = before(0, 2); expect(left[0]).toBeLessThan(x - 1.1); expect(right[0]).toBeGreaterThan(x + 1.1);
    for (const to of [left, right]) { expect(wayClear("monatK", to)).toBeNull(); expect(roomAt(to[0], to[2])).not.toBeNull(); expect(inRoom("kueche", to)[2]).toBeCloseTo(BOARDS.monatK.at[2] / 100 + 2); }
  });
  it("bleibt, wo er ist, wenn er nicht im Weg steht", () => { expect(wayClear("monatK", before(2, 2))).toBeNull(); expect(wayClear("monatK", before(0, 7))).toBeNull(); });
});

/** Nur damit klar ist, womit gerechnet wird: Stehend ist er gut anderthalb Meter hoch. */
it("rechnet mit seiner echten Grösse", () => expect(TALL.stands).toBeGreaterThan(1.5));
