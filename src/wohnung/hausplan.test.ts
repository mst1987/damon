import { beforeAll, describe, expect, it } from "vitest";
import type { V3 } from "@/figur3d/mathe";
import { barOf, boxFromRoom, climbs, floorsOf, footsOf, HIGH, HOUSE, hullOf, isPassage, middleOf, panesOf, roomAt, roomOf, STANDS, storeysOf, wallsOf, type House, type Room } from "@/wohnung/lageplan";
import { cameraOf, type View } from "@/wohnung/kamera";
import { SOLID } from "@/wohnung/moebel";
import { aboveCamera, heightsFrom, STANDS_AT } from "@/wohnung/oben";
import { glimpses } from "@/wohnung/sicht";
import { along, ways, Ways } from "@/wohnung/wege";
import { lensOf } from "@/wohnung/welt";
import { buildRooms } from "@/wohnung/zimmer";

const centre = ({ rect: [a, b, c, d] }: Room): V3 => [(a + b) / 2, 0, (c + d) / 2];
/** Durch welche Zimmer ein Weg führt. */
function through(house: House, way: ReturnType<Ways["to"]>): string[] { const names: string[] = []; for (let far = 0; far <= way.long; far += 0.05) { const { x, z, storey } = along(way, far), name = roomAt(x, z, storey, house)?.name; if (name && names.at(-1) !== name) names.push(name); } return names; }

describe("Der Hausplan, wie er steht", () => {
  const walls = wallsOf();
  it("lässt keine Lücke und legt keine zwei Zimmer übereinander", () => {
    const [x0, x1, z0, z1] = hullOf(0), area = HOUSE.rooms.reduce((sum, { rect: [a, b, c, d] }) => sum + (b - a) * (d - c), 0); expect(area).toBeCloseTo((x1 - x0) * (z1 - z0), 3);
    for (let x = x0 + 0.13; x < x1; x += 0.5) for (let z = z0 + 0.13; z < z1; z += 0.5) expect(HOUSE.rooms.filter(({ rect: [a, b, c, d] }) => x > a && x < b && z > c && z < d).length, `${x} ${z}`).toBe(1);
  });
  it("gibt jedem Zimmer mindestens zwei Zugänge, alle offen und breit genug", () => {
    for (const room of HOUSE.rooms) { const own = walls.filter((wall) => wall.room === room).flatMap(({ holes }) => holes.filter(isPassage)), open = HOUSE.rooms.filter((one) => one !== room && (one.joins?.includes(room.name) || room.joins?.includes(one.name))).length; expect(own.length + open, room.name).toBeGreaterThanOrEqual(2); for (const { kind, from, to } of own) { expect(kind).toBe("gang"); expect(to - from, room.name).toBeGreaterThanOrEqual(1.6); } }
  });
  it("schneidet beide Seiten einer Wand an derselben Stelle auf", () => {
    for (const wall of walls) for (const hole of wall.holes.filter(isPassage)) expect(walls.filter((one) => one !== wall && Math.abs(one.at - wall.at) < 0.01 && one.holes.some(({ from, to }) => Math.abs(from - hole.from) < 0.01 && Math.abs(to - hole.to) < 0.01)).length, wall.id).toBe(1);
  });
  it("führt von jedem Zimmer in jedes andere, auch in die leeren, und nie durch ein Möbel", () => {
    const boxes = HOUSE.rooms.flatMap(({ name }) => (SOLID[name as keyof typeof SOLID] ?? []).map((box) => boxFromRoom(name, box))), feet = walls.flatMap(footsOf);
    for (const a of HOUSE.rooms) for (const b of HOUSE.rooms) {
      if (a === b) continue; const from = ways().standing(centre(a)[0], centre(a)[2])!, to = ways().standing(centre(b)[0], centre(b)[2])!, way = ways().to([from[0], 0, from[1]], [to[0], 0, to[1]]), names = through(HOUSE, way); expect(names[0], `${a.name} ${b.name}`).toBe(a.name); expect(names.at(-1), `${a.name} ${b.name}`).toBe(b.name);
      for (let far = 0; far <= way.long; far += 0.1) { const { x, z } = along(way, far); expect(boxes.some(([l, r, c, d]) => x > l && x < r && z > c && z < d), `${a.name} ${b.name} ${x} ${z}`).toBe(false); expect(feet.some(([l, r, c, d]) => x > l - 0.3 && x < r + 0.3 && z > c - 0.3 && z < d + 0.3), `Wand, ${a.name} ${b.name} ${x} ${z}`).toBe(false); }
    }
  }, 60000);
  it("hält den Platz für die Treppe frei, zeigt sie aber erst, wenn es oben etwas gibt", () => {
    expect(climbs()).toBe(false); expect(storeysOf()).toEqual([0]); const [a, b, c, d] = HOUSE.stairs!.rect; expect(roomAt((a + b) / 2, (c + d) / 2)?.name).toBe("eingang");
    expect(ways().blocked((a + b) / 2, (c + d) / 2)).toBe(false);
  });
});

describe("Ein Haus, das wächst", () => {
  const LOOK = roomOf("flur").look;
  /** Zwei erfundene Zimmer: eines am Ende des Flurs, eines auf der Etage darüber. Mehr als ihre zwei Einträge kommt nicht dazu. */
  const house: House = { ...HOUSE, rooms: [...HOUSE.rooms,
    { name: "werkstatt", title: "Werkstatt", storey: 0, rect: [13, 19, -0.2, 7], bar: 7, look: LOOK, openings: [{ kind: "gang", side: "W", from: 0.1, to: 1.8 }, { kind: "fenster", side: "S", from: 1, to: 4 }] },
    { name: "atelier", title: "Atelier", storey: 1, rect: [-13, 2, -3, 9.5], bar: 8, look: LOOK, openings: [{ kind: "fenster", side: "N", from: 2, to: 6 }] }] };
  const workshop = roomOf("werkstatt", house), studio = roomOf("atelier", house), walls = wallsOf(house), paths = new Ways(house), flat: View = { place: 0, speed: 0, near: 0, him: [0, 0, 0], head: 1.7, x: 0, y: 0, entered: 1 };
  /** Ihr Platz in der Leiste, egal wie viele Zimmer vor ihnen stehen. */
  const at = (room: Room) => barOf(house).indexOf(room);
  let looks: ReturnType<typeof buildRooms> = []; beforeAll(() => { looks = buildRooms(house); }, 60000);

  it("öffnet die Wand des Nachbarn und mauert sein Fenster zu", () => {
    const end = walls.find(({ id, holes }) => id.startsWith("flur:E") && holes.length)!; expect(end.outer).toBe(false); expect(end.holes.map(({ kind }) => kind)).toEqual(["gang"]);
    expect(panesOf(walls, roomOf("gaming")).some(({ axis }) => axis === 1)).toBe(false); expect(panesOf(wallsOf(), roomOf("gaming")).some(({ axis }) => axis === 1)).toBe(true);
    expect(walls.find(({ id }) => id.startsWith("werkstatt:E"))!.outer).toBe(true);
  });
  it("führt aus jedem Zimmer dorthin und zurück, immer durch den Flur", () => {
    for (const room of HOUSE.rooms) { const from = paths.standing(centre(room)[0], centre(room)[2])!, way = paths.to([from[0], 0, from[1]], centre(workshop)), names = through(house, way); expect(names.slice(-2), room.name).toEqual(["flur", "werkstatt"]); }
  }, 60000);
  it("steigt die Treppe hinauf und hinunter, ohne Sprung", () => {
    expect(climbs(house)).toBe(true); expect(storeysOf(house)).toEqual([0, 1]);
    for (const [start, goal] of [[0, 1], [1, 0]]) {
      const from = start ? centre(studio) : centre(workshop), to = goal ? centre(studio) : centre(workshop), way = paths.to(from, to, start, goal), names = through(house, way); expect(names[0]).toBe(start ? "atelier" : "werkstatt"); expect(names.at(-1)).toBe(goal ? "atelier" : "werkstatt");
      let last = along(way, 0), turns = 0; expect(last.storey).toBe(start);
      for (let far = 0.02; far <= way.long; far += 0.02) { const now = along(way, far), high = (at: typeof now) => at.y + at.storey * 5.2; expect(Math.hypot(now.x - last.x, now.z - last.z)).toBeLessThan(0.05); expect(Math.abs(high(now) - high(last)), `${far}`).toBeLessThan(0.06); if (now.storey !== last.storey) turns += 1; last = now; }
      expect(turns).toBe(1); expect(last.storey).toBe(goal); expect(last.y).toBeCloseTo(0);
    }
  });
  it("lässt oben das Loch für die Treppe im Boden, und niemand läuft hinein", () => {
    const [a, b, c, d] = house.stairs!.rect, floors = floorsOf(studio, house), x = (a + b) / 2, z = (c + d) / 2; expect(floors.length).toBeGreaterThan(1); expect(floors.some(([l, r, t, u]) => x > l && x < r && z > t && z < u)).toBe(false);
    expect(paths.blocked(x, z, 1)).toBe(true); expect(paths.blocked(x, z, 0)).toBe(true); const size = (list: typeof looks) => list.find(({ name }) => name === "eingang")!.mesh!.data.length; expect(size(looks)).toBeGreaterThan(size(buildRooms()));
  });
  it("stellt uns davor wie vor jedes andere Zimmer", () => {
    for (const [place, room] of [[at(workshop), workshop], [at(studio), studio]] as const) for (const aspect of [1.92, 0.46]) {
      const camera = cameraOf({ ...flat, place }, { wide: aspect > 1, aspect }, house), { view } = lensOf(camera, aspect); expect(camera.eye[0]).toBeCloseTo(middleOf(room)); expect(camera.eye[2]).toBeGreaterThan(room.rect[2] + 9);
      const [x, y, z] = [middleOf(room), 2, room.rect[2]], w = view[3] * x + view[7] * y + view[11] * z + view[15]; expect(Math.abs((view[0] * x + view[4] * y + view[8] * z + view[12]) / w)).toBeLessThan(0.05); expect(Math.abs((view[1] * x + view[5] * y + view[9] * z + view[13]) / w)).toBeLessThan(0.4);
      expect(glimpses(view, house.rooms, walls, room).has(room)).toBe(true); expect([...glimpses(view, house.rooms, walls, room).keys()].every(({ storey }) => storey === room.storey)).toBe(true);
    }
  });
  it("zeigt von oben die Etage, um die es geht, ganz", () => {
    for (const aspect of [1.92, 0.46]) for (const [place, storey] of [[at(workshop), 0], [at(studio), 1]] as const) {
      const camera = aboveCamera({ place, near: 0, him: [0, 0, 0], whole: 1, storey, x: 0, y: 0 }, { wide: aspect > 1, aspect }, house), { view } = lensOf(camera, aspect);
      for (const { rect: [x0, x1, z0, z1] } of house.rooms.filter((one) => one.storey === storey)) for (const x of [x0, x1]) for (const z of [z0, z1]) { const w = view[3] * x + view[11] * z + view[15]; expect(Math.abs((view[0] * x + view[8] * z + view[12]) / w), `${aspect} ${storey}`).toBeLessThan(1); expect(Math.abs((view[1] * x + view[9] * z + view[13]) / w)).toBeLessThan(0.95); }
      expect(camera.eye[1]).toBeGreaterThan(HIGH + 2);
    }
    const open = heightsFrom({ place: at(workshop), whole: 0, open: 1 }, walls, house), high = (start: string) => walls.filter(({ id }) => id.startsWith(start)).map(({ id }) => open(id)); expect(high("werkstatt:E")).toEqual([STANDS_AT.full]); expect(high("werkstatt:S")[0]).toBeCloseTo(STANDS_AT.low); expect(Math.max(...high("gaming:E"))).toBeLessThan(0.3);
  });
  it("baut für beide Boden, Wände und Decke, und jede Etage hat ihren Sockel", () => {
    for (const name of ["werkstatt", "atelier"]) { const one = looks.find((look) => look.name === name)!; expect(one.walls!.length).toBeGreaterThanOrEqual(4); expect(one.floors!.length).toBeGreaterThan(0); expect(one.lid!.data.length).toBeGreaterThan(0); expect(one.panes!.length).toBeGreaterThan(0); }
    expect(looks.filter(({ base }) => base).map(({ storey }) => storey)).toEqual([0, 1]);
  });
  it("rührt dabei kein anderes Zimmer an", () => { for (const room of HOUSE.rooms) expect(STANDS[room.name]).toEqual({ x: middleOf(room) + (room.off ?? 0), z: room.rect[2] + 5, yaw: 0 }); });
});
