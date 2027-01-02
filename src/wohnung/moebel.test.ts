import { describe, expect, it } from "vitest";
import { STRIDE, type Mesh } from "@/figur3d/formen";
import type { V3 } from "@/figur3d/mathe";
import { edgeOf, onLeaf, OPEN, PAGE } from "@/wohnung/blatt";
import { BEANBAG, BEANBAG_YAW, buildRoom, EASEL, EASEL_YAW, HELD, LAID, OFFICE_SEAT, onPicture, PC_PLACE, PC_YAW, PICTURE, POT, POT_ROOM, ROOM, SCREEN, SPLASH, TV, TV_PICTURE, type RoomName } from "@/wohnung/moebel";
import { GROUPS, HOUSE, inRoom, ORDER, STANDS, windowOf } from "@/wohnung/lageplan";
import { DESK, DRAWERS } from "@/wohnung/moebel-arbeit";
import { COUCH } from "@/wohnung/moebel-wohnen";
import { buildRooms } from "@/wohnung/zimmer";

const corner = ({ data }: Mesh, n: number): V3 => [data[n * STRIDE], data[n * STRIDE + 1], data[n * STRIDE + 2]];
/** Punkte auf allen Dreiecken in einem Kasten (je Achse von, bis), dicht genug, dass nichts dazwischen durchrutscht, in Einheiten der Möbel vom Zimmer aus. */
function* dots(room: RoomName, box: readonly (readonly [number, number])[]): Generator<V3> {
  const mesh = buildRoom(room), own = (at: V3): V3 => inRoom(room, at).map((v) => v * 100) as unknown as V3;
  for (let n = 0; n < mesh.index.length; n += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => own(corner(mesh, mesh.index[n + k]))); if (box.some(([from, to], axis) => Math.max(a[axis], b[axis], c[axis]) < from || Math.min(a[axis], b[axis], c[axis]) > to)) continue;
    const far = Math.max(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2])), cuts = Math.min(60, Math.ceil(far / 4) + 1);
    for (let i = 0; i <= cuts; i += 1) for (let k = 0; k <= cuts - i; k += 1) { const at = [0, 1, 2].map((axis) => a[axis] + ((b[axis] - a[axis]) * i + (c[axis] - a[axis]) * k) / cuts) as unknown as V3; if (box.every(([from, to], axis) => at[axis] >= from && at[axis] <= to)) yield at; }
  }
}

describe("Die Staffelei", () => {
  /** Von der Staffelei aus: x nach rechts, y nach oben, z zu dem, der davor steht. */
  const own = ([x, y, z]: V3): V3 => { const [dx, dz, s, c] = [x - EASEL[0], z - EASEL[2], Math.sin(EASEL_YAW), Math.cos(EASEL_YAW)]; return [dx * c - dz * s, y, dx * s + dz * c]; };
  it("hat vor dem Bild kein Holz und dahinter überall eine feste Platte", () => {
    const { low, wide, high } = PICTURE, covered = new Set<string>(); let ahead = 0;
    for (const at of dots("heute", [[EASEL[0] - 60, EASEL[0] + 60], [low + 0.2, low + high], [EASEL[2] - 60, EASEL[2] + 60]])) {
      const [x, y, z] = own(at); if (Math.abs(x) > wide / 2 || y > low + high) continue;
      if (z > 0.9 && z < 60) ahead += 1; if (z > -1 && z < 0.9) covered.add(`${Math.floor((x + wide / 2) / 10)},${Math.floor((y - low) / 10)}`);
    }
    expect(ahead).toBe(0); for (let col = 0; col < wide / 10; col += 1) for (let row = 0; row < Math.floor(high / 10); row += 1) expect(covered.has(`${col},${row}`), `${col} ${row}`).toBe(true);
  });
  it("trägt das Bild dort, wo der Pinsel hintippt", () => {
    for (const [u, v] of [[0, 0], [1, 0], [0.5, 0.5], [0, 1], [1, 1]]) { const [x, y, z] = onPicture(u, v, 1), at = own([x * 100, y * 100, z * 100]); expect(at[0]).toBeCloseTo((u - 0.5) * PICTURE.wide, 3); expect(at[1]).toBeCloseTo(PICTURE.low + (1 - v) * PICTURE.high, 3); expect(at[2]).toBeCloseTo(1, 3); }
  });
});

describe("Die Küche", () => {
  it("hat die Platte hinter der Zeile um das Fenster herum, aber nichts darin", () => {
    const [l, r, b, t] = windowOf("kueche");
    expect(SPLASH.from).toBeGreaterThanOrEqual(r); expect(SPLASH.sill).toBeLessThanOrEqual(b);
    let inside = 0; for (const at of dots("kueche", [[l + 8, r - 8], [b + 8, t - 8], [ROOM.back + 1, ROOM.back + 20]])) if (at) inside += 1;
    expect(inside).toBe(0);
  });
  it("lässt dem Löffel Platz im Topf", () => {
    let inside = 0; for (const [x, , z] of dots("kueche", [[POT[0] - POT_ROOM, POT[0] + POT_ROOM], [POT[1] - 6, POT[1] + 30], [POT[2] - POT_ROOM, POT[2] + POT_ROOM]])) if (Math.hypot(x - POT[0], z - POT[2]) < POT_ROOM) inside += 1;
    expect(inside).toBe(0);
  });
});

describe("Das Arbeitszimmer", () => {
  const [l, r] = [DRAWERS.l + 4, DRAWERS.r - 4];
  it("öffnet die Schubladen zu Damon hin, nicht zu uns", () => {
    // Auf seiner Seite ragt die offene Schublade unter der Platte heraus, auf unserer nichts über die Tischkante.
    let his = 0, ours = 0; for (const [, , z] of dots("arbeit", [[l, r], [8, DESK.top - 6], [DESK.back - 60, DESK.front + 60]])) { if (z < DESK.back - 10) his += 1; if (z > DESK.front) ours += 1; }
    expect(his).toBeGreaterThan(50); expect(ours).toBe(0);
  });
  it("lässt seinen Stuhl und seine Beine in Ruhe", () => {
    const legs = [OFFICE_SEAT[0] - 34, OFFICE_SEAT[0] + 34] as const; expect(DRAWERS.r).toBeLessThan(legs[0]);
    // Vor dem Polster und über den Rollen seines Stuhls.
    let inside = 0; for (const at of dots("arbeit", [legs, [14, DESK.top - 8], [OFFICE_SEAT[2] + 40, DRAWERS.front - 8]])) if (at) inside += 1;
    expect(inside).toBe(0);
  });
});

describe("Das Gaming-Zimmer", () => {
  it("dreht ihn am Rechner zum Schirm und auf dem Sitzsack zum Fernseher", () => {
    const off = (from: V3, yaw: number, to: V3) => { const [x, z] = [to[0] - from[0], to[2] - from[2]]; return Math.acos((x * Math.sin(yaw) + z * Math.cos(yaw)) / Math.hypot(x, z)); };
    expect(off(PC_PLACE, PC_YAW, [SCREEN.x, 0, SCREEN.z])).toBeLessThan(0.25); expect(off(BEANBAG, BEANBAG_YAW, TV.at)).toBeLessThan(0.25);
    expect(Math.cos(TV.yaw - BEANBAG_YAW)).toBeLessThan(-0.98);
  });
  it("hat vor dem Fernsehbild freie Sicht", () => {
    let ahead = 0; const [s, c] = [Math.sin(TV.yaw), Math.cos(TV.yaw)];
    for (const [x, , z] of dots("gaming", [[TV_PICTURE[0] - 90, TV_PICTURE[0] + 60], [TV.low + 1, TV.low + TV.high - 1], [TV_PICTURE[2] - 60, TV_PICTURE[2] + 90]])) { const [dx, dz] = [x - TV_PICTURE[0], z - TV_PICTURE[2]], far = dx * s + dz * c, aside = dx * c - dz * s; if (far > 0.05 && far < 36 && Math.abs(aside) < TV.wide / 2) ahead += 1; }
    expect(ahead).toBe(0);
  });
});

describe("Die Zeitung auf dem Sofa", () => {
  it("liegt flach auf dem Polster und ragt nicht in die Lehne", () => { const wide = PAGE.wide * 0.86, [x, y, z] = LAID.at; expect(y).toBeGreaterThan(44); expect(y).toBeLessThan(47); const { x: dx, z: dz } = GROUPS.couch; expect(x + wide).toBeLessThan(COUCH.r - 20 + dx * 100); expect(z - PAGE.high * 0.43).toBeGreaterThan(-402 + dz * 100); });
  it("hat aufgeschlagen innere Seiten, die hinter den äusseren bleiben", () => {
    const mesh = HELD.zeitungblatt(); let wide = 0;
    for (let n = 0; n < mesh.data.length / STRIDE; n += 1) { const [x, y, z] = corner(mesh, n), side = x < 0 ? -1 : 1; wide = Math.max(wide, Math.abs(x)); let best = Infinity, before = 0; for (let u = 0; u <= 24; u += 1) for (let v = 0; v <= 14; v += 1) { const { at } = onLeaf(OPEN, side, u / 24, v / 14), far = Math.hypot(at[0] - x, at[1] - y); if (far < best) { best = far; before = at[2]; } } if (best < 1.5) expect(z).toBeLessThan(before + 0.3); }
    const { out } = edgeOf(OPEN); expect(wide).toBeGreaterThan(out + 0.3); expect(wide).toBeLessThan(out + 2.5);
  });
});

it("Jedes Zimmer passt in einen Index aus 16 Bit, mit allem, was dazugehört", () => {
  for (const { name, mesh, lid, walls, balcony } of buildRooms()) for (const [part, one] of [["Möbel", mesh], ["Decke", lid], ["Balkon", balcony], ...(walls ?? []).flatMap(({ id, full, hangs }) => [[id, full], [`${id} hängt`, hangs]] as const)] as [string, Mesh | null][]) if (one) expect(one.data.length / STRIDE, `${name} ${part}`).toBeLessThan(65536);
});
it("Kein Möbel steht ausserhalb seines Zimmers", () => {
  for (const room of ORDER) { const { rect: [x0, x1, z0, z1] } = HOUSE.rooms.find(({ name }) => name === room)!, mesh = buildRoom(room); for (let n = 0; n < mesh.data.length / STRIDE; n += 7) { const [x, , z] = corner(mesh, n); expect(x > x0 - 0.2 && x < x1 + 0.2 && z > z0 - 0.2 && z < z1, `${room} bei ${inRoom(room, [x, 0, z])}, Ursprung ${STANDS[room].x}`).toBe(true); } }
});
