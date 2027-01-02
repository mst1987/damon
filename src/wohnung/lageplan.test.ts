import { describe, expect, it } from "vitest";
import type { V3 } from "@/figur3d/mathe";
import { boxFromRoom, fromRoom, furniturePoint, inRoom, rayInRoom, STANDS, type Stand } from "@/wohnung/lageplan";
import type { RoomName } from "@/wohnung/vertrag";

const TURNED: readonly Stand[] = [0, 1, 2, 3].map((n) => ({ x: 3 - 2 * n, z: n - 1.5, yaw: (n * Math.PI) / 2 }));
const near = (a: readonly number[], b: readonly number[]) => a.forEach((value, n) => expect(value).toBeCloseTo(b[n], 5));

describe("Der Lageplan", () => {
  it("führt hin und wieder zurück, egal wie das Zimmer steht", () => {
    for (const stand of TURNED) for (const at of [[1, 2, -3], [-3.5, 0, -4.9], [0, 1, 0]] as V3[]) near(inRoom("heute", fromRoom("heute", at, stand), stand), at);
  });
  it("dreht nach links: Die Fensterwand steht nach einer Vierteldrehung links", () => {
    near(fromRoom("heute", [0, 0, -5], { x: 2, z: 1, yaw: Math.PI / 2 }), [-3, 0, 1]);
  });
  it("sieht mit demselben Blick dasselbe Ding", () => {
    for (const stand of TURNED) {
      const eye: V3 = [0.4, 2.1, 9.5], goal: V3 = [-1.2, 1, -4.6], from = fromRoom("arbeit", eye, stand), to = fromRoom("arbeit", goal, stand), long = Math.hypot(...to.map((v, n) => v - from[n])), way = to.map((v, n) => (v - from[n]) / long) as unknown as V3;
      const own = rayInRoom("arbeit", { from, way }, stand); near(own.from, eye); near(own.from.map((v, n) => v + own.way[n] * long), goal); expect(Math.hypot(...own.way)).toBeCloseTo(1, 5);
    }
  });
  it("lässt ein Möbel am Boden ein Rechteck bleiben, richtig herum", () => {
    for (const stand of TURNED) {
      const [l, r, b, f] = boxFromRoom("gaming", [-384, -76, -500, -368], stand), turned = Math.round(stand.yaw / (Math.PI / 2)) % 2 === 1;
      expect(r - l).toBeCloseTo(turned ? 1.32 : 3.08, 5); expect(f - b).toBeCloseTo(turned ? 3.08 : 1.32, 5);
      const [x, , z] = furniturePoint("gaming", [-200, 0, -400], stand); expect(x > l && x < r && z > b && z < f).toBe(true);
    }
  });
  it("stellt keine zwei Zimmer an dieselbe Stelle", () => {
    const places = (Object.keys(STANDS) as RoomName[]).map((room) => `${STANDS[room].x} ${STANDS[room].z}`); expect(new Set(places).size).toBe(places.length);
  });
});
