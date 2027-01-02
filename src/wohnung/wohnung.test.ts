import { describe, expect, it } from "vitest";

import { addDays, mondayOf, weekday } from "@/lib/zeit";
import { paletteAt } from "@/wohnung/welt";
import { Resident, SPOTS } from "@/wohnung/bewohner";
import { thingAt, THINGS } from "@/wohnung/dinge";
import { beforeBoard, cameraOf, loose, pinched, settles, trail, type View } from "@/wohnung/kamera";
import { catchUp, isPainted } from "@/wohnung/merken";
import { paintingTime } from "@/wohnung/gemaelde";
import { boxFromRoom, fromRoom, GROUPS, inRoom, middleOf, roomOf, STANDS } from "@/wohnung/lageplan";
import { SOLID, type RoomName } from "@/wohnung/moebel";
import { scarfOf } from "@/wohnung/schal";
import { arrange, hang, paintMonth, paintWeek, titleOf, type Field } from "@/wohnung/tafeln";
import type { SpotName } from "@/wohnung/tagesablauf";
import type { HomeState, Slip } from "@/wohnung/vertrag";
import { ahead } from "@/wohnung/vorgriff";
import { wayTo } from "@/wohnung/wege";
import { newRoutine, pages, readingTime } from "@/wohnung/worte";

const slip = (id: string, more: Partial<Slip> = {}): Slip => ({ id, title: id, head: more.time ?? "", note: "", picture: { kind: "aufgabe", name: "zettel" as never }, tone: "#fff", day: "2027-01-01", time: null, done: false, late: false, routine: false, can: ["done"], ...more });
const TODAY = "2027-01-01", TOMORROW = "2027-01-02";
function stateWith(today: Slip[], open: Slip[] = [], routines: Slip[] = []): HomeState {
  return {
    now: { day: TODAY, time: "12:00" }, closed: false, today, later: [], blocks: [], due: null, calendar: [{ day: TODAY, holiday: null, slips: today }, { day: TOMORROW, holiday: null, slips: routines.map((one) => ({ ...one, day: TOMORROW, can: [] })) }],
    shopping: { status: "da", reason: "", open, cart: [], usual: [] }, routines, streak: { weeks: 0, done: 0, due: 0, grid: [] }, remarks: [], talk: { ready: false, reason: "" }, focus: null, room: "heute",
  };
}

describe("Was man antippt, ist sofort zu sehen", () => {
  it("hakt ab und legt in den Wagen", () => {
    const state = ahead(stateWith([slip("damon:1")], [slip("ware:1"), slip("ware:2")]), [{ do: "complete", id: "damon:1" }, { do: "cart", id: "ware:1", cart: true }]);
    expect(state.today[0].done).toBe(true); expect(state.calendar[0].slips[0].done).toBe(true);
    expect(state.shopping.open.map(({ id }) => id)).toEqual(["ware:2"]); expect(state.shopping.cart.map(({ id }) => id)).toEqual(["ware:1"]);
  });
  it("sortiert nach der neuen Uhrzeit und zieht auf einen anderen Tag um", () => {
    const from = stateWith([slip("damon:1", { time: "13:00" }), slip("damon:2", { time: "15:00" })]);
    expect(ahead(from, [{ do: "schedule", id: "damon:1", time: "18:00" }]).today.map(({ id }) => id)).toEqual(["damon:2", "damon:1"]);
    const moved = ahead(from, [{ do: "move", id: "damon:1", day: TOMORROW }]);
    expect(moved.today.map(({ id }) => id)).toEqual(["damon:2"]); expect(moved.calendar[1].slips.map(({ id }) => id)).toEqual(["damon:1"]);
  });
  it("lässt künftige Tage einer Routine in Ruhe, und löscht nichts, bevor gefragt wurde", () => {
    const routine = slip("routine:1", { routine: true }), from = stateWith([routine], [], [routine]);
    expect(ahead(from, [{ do: "complete", id: "routine:1" }]).calendar[1].slips[0].done).toBe(false);
    expect(ahead(from, [{ do: "remove", id: "routine:1" }])).toEqual(from);
  });
});

describe("Die Kamera", () => {
  const view: View = { place: 1, speed: 0, near: 0, him: [-2, 0, STANDS.heute.z - 3], head: 1.7, x: 0, y: 0, entered: 1 };
  it("hat zwei Plätze: im Raum und bei Damon", () => {
    for (const frame of [{ wide: false, aspect: 0.46 }, { wide: true, aspect: 1.78 }]) {
      const room = cameraOf(view, frame), close = cameraOf({ ...view, near: 1 }, frame);
      expect(room.eye[0]).toBeCloseTo(middleOf(roomOf("heute"))); expect(close.eye[0]).toBeCloseTo(-2); expect(close.eye[2]).toBeLessThan(room.eye[2] - 4);
      // Auch nah passt er ganz ins Bild.
      const far = close.eye[2] - view.him[2], tan = Math.tan(close.fov / 2); expect(2 * far * tan).toBeGreaterThan(1.7 * 1.3); expect(2 * far * tan * frame.aspect).toBeGreaterThan(1.4);
    }
  });
  it("rastet beim Ziehen mit zwei Fingern am anderen Platz ein", () => { expect(pinched(0, 1.6)).toBeGreaterThan(0.5); expect(settles(0.35, 0)).toBe(1); expect(settles(0.1, 0)).toBe(0); expect(settles(0.6, 1)).toBe(0); expect(pinched(1, 9)).toBe(1); });
  it("geht von oben auch weiter weg, bis zur ganzen Wohnung, aus dem Zimmer nicht", () => {
    expect(pinched(0, 0.5)).toBe(0); expect(pinched(0, 0.5, -1)).toBeLessThan(-0.5); expect(pinched(0, 0.1, -1)).toBe(-1);
    expect(settles(-0.4, 0)).toBe(-1); expect(settles(-0.9, -1)).toBe(-1); expect(settles(-0.5, -1)).toBe(0); expect(settles(-0.8, 1)).toBe(-1); expect(settles(-0.1, 0)).toBe(0);
  });
  it("lässt eine breite Tafel am Telefon schieben, am Rechner nicht", () => {
    const board = { at: [8, 1.68, -8.86] as [number, number, number], wide: 300, high: 176, slides: true };
    expect(beforeBoard(board, { wide: false, aspect: 0.46 }, 0, { x: 0, y: 0 }).slack).toBeGreaterThan(0.5);
    expect(beforeBoard(board, { wide: true, aspect: 1.78 }, 0, { x: 0, y: 0 }).slack).toBe(0);
  });
  it("stellt sich gerade vor eine Tafel, auch wenn das Zimmer gedreht ist", () => {
    const yaw = Math.PI / 2, { camera } = beforeBoard({ at: [2, 1, 3], yaw, wide: 100, high: 100, slides: false }, { wide: true, aspect: 1.78 }, 0, { x: 0, y: 0 });
    expect(camera.eye[2]).toBeCloseTo(3); expect(camera.eye[0]).toBeGreaterThan(3); expect(camera.yaw).toBeCloseTo(-yaw);
  });
});

describe("Dinge antippen", () => {
  const towards = (room: RoomName, x: number, y: number, z: number) => { const from = fromRoom(room, [0, 2.1, 9.5]), to = fromRoom(room, [x / 100, y / 100, z / 100]), d = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]); return { from, way: [(to[0] - from[0]) / d, (to[1] - from[1]) / d, (to[2] - from[2]) / d] as [number, number, number] }; };
  it("trifft jedes Ding in seiner Mitte oder etwas, das davor steht", () => {
    for (const room of Object.keys(THINGS) as RoomName[]) for (const one of THINGS[room]) { const hit = thingAt(room, towards(room, (one.l + one.r) / 2, (one.b + one.t) / 2, one.z)); expect(hit, `${room} ${one.word}`).not.toBeNull(); if (hit !== one) expect(hit!.z, `${one.word} hinter ${hit!.word}`).toBeGreaterThan(one.z - 20); }
  });
  it("nimmt am Kühlschrank den Zettel, wenn man ihn antippt", () => { const list = THINGS.kueche.find(({ word }) => word === "Einkaufszettel")!; expect(thingAt("kueche", towards("kueche", (list.l + list.r) / 2, (list.b + list.t) / 2, list.z))).toBe(list); });
});

describe("Sein Bild", () => {
  it("malt weiter, wenn niemand zuschaut, und fängt nach einer Pause ein neues an", () => {
    expect(catchUp({ picture: 0, seconds: 10, seen: 0 }, 60_000)).toEqual({ picture: 0, seconds: 70 });
    const done = catchUp({ picture: 0, seconds: 10, seen: 0 }, (paintingTime(0) + 60) * 1000); expect(isPainted(done)).toBe(true); expect(done.picture).toBe(0);
    expect(catchUp({ picture: 0, seconds: 0, seen: 0 }, (paintingTime(0) + 31 * 60) * 1000).picture).toBe(1);
  });
  it("lässt sich von einer verstellten Uhr nicht stören", () => expect(catchUp({ picture: 2, seconds: 50, seen: 9e12 }, 0)).toEqual({ picture: 2, seconds: 50 }));
});

describe("Seine Worte", () => {
  it("passen in Blasen, ohne dass ein Wort fehlt", () => {
    const text = Array.from({ length: 40 }, (_, n) => `Das ist Satz ${n}.`).join(" "), parts = pages(text);
    expect(parts.length).toBeGreaterThan(1); expect(parts.join(" ")).toBe(text); for (const part of parts) expect(part.length).toBeLessThanOrEqual(170);
  });
  it("bleiben so lange stehen, wie man zum Lesen braucht", () => expect(readingTime("eins zwei drei vier fünf sechs sieben acht neun zehn")).toBeGreaterThan(readingTime("kurz")));
  it("fragen bei einer neuen Routine nach den Tagen", () => expect(newRoutine("Dehnen", TODAY).answers.length).toBeGreaterThan(2));
});

describe("Damon in der Wohnung", () => {
  const all = (Object.keys(SPOTS) as RoomName[]).flatMap((room) => (Object.keys(SPOTS[room]) as SpotName[]).map((name) => [room, name] as const));
  const floor = (room: RoomName, name: SpotName): [number, number] => { const spot = (SPOTS[room] as Partial<Record<SpotName, { at: readonly number[]; from?: readonly number[] }>>)[name]!, [x, y, z] = spot.from ?? spot.at, [a, , b] = fromRoom(room, [x, y, z]); return [a, b]; };
  const boxes = Object.entries(SOLID).flatMap(([room, list]) => list.map((box) => boxFromRoom(room, box))), through = (x: number, z: number) => boxes.some(([l, r, b, f]) => x > l + 0.04 && x < r - 0.04 && z > b + 0.04 && z < f - 0.04);
  it("findet von jedem Platz zu jedem anderen, ohne durch Möbel zu gehen", () => {
    // Hin und zurück ist dieselbe Strecke, einmal reicht.
    for (const [n, [roomA, a]] of all.entries()) for (const [roomB, b] of all.slice(n + 1)) {
      const [ax, az] = floor(roomA, a), [bx, bz] = floor(roomB, b), way = wayTo([ax, 0, az], [bx, 0, bz]), last = way.points.at(-1)!;
      expect(Math.hypot(last[0] - bx, last[1] - bz), `${roomA}.${a} nach ${roomB}.${b}`).toBeLessThan(0.05);
      for (const [x, z] of way.points) expect(through(x, z), `${roomA}.${a} nach ${roomB}.${b} bei ${x.toFixed(2)} ${z.toFixed(2)}`).toBe(false);
    }
  }, 60000);
  it("kommt an und tut dann, was er dort tut; die Dinge wachsen ihm in die Hand", () => {
    const damon = new Resident(), sheet = { sheet: {} as HTMLCanvasElement, version: 0 };
    damon.put("heute", "platz");
    for (const [room, name] of all.filter(([room]) => room === "heute")) {
      damon.go(room, name);
      let seconds = 0; while (damon.busy && seconds < 20) { damon.step(1 / 30); seconds += 1 / 30; }
      expect(seconds, name).toBeLessThan(12); expect(damon.name).toBe(name); expect(damon.act).not.toBe("geht");
      for (let n = 0; n < 30; n += 1) damon.step(1 / 30);
      const { props, sheets } = damon.show(sheet, []); expect(props.length > 0, name).toBe(["liest", "zeitung", "giesst", "malt", "spielt"].includes(damon.act)); expect(sheets.length, name).toBe(damon.act === "zeitung" ? 1 : 0);
      for (const { model, name: prop } of props) expect([...model].every(Number.isFinite), `${name} ${prop}`).toBe(true);
    }
  }, 60000);
  it("geht, wohin man tippt, auch durch die Durchgänge, und danach wieder an seinen Platz", () => {
    const damon = new Resident(), live = () => { for (let n = 0; n < 60 * 40 && damon.busy; n += 1) damon.step(1 / 60); };
    for (const start of ["platz", "nickerchen", "zeitung", "staffelei"] as const) for (const to of [[-9, 0, 5], [-1.7, 0, 7.2], [8, 0, 7.5]] as [number, number, number][]) {
      damon.put("heute", start); damon.stroll(to); expect(damon.busy, start).toBe(true); live(); expect(damon.act, start).toBe("steht"); expect(Math.hypot(damon.at[0] - to[0], damon.at[2] - to[2]), start).toBeLessThan(0.02); expect(damon.strays).toBe(true); expect(damon.at[1]).toBeLessThan(0.01);
    }
    damon.go("heute", "sessel"); live(); expect(damon.act).toBe("liest"); expect(damon.strays).toBe(false);
  }, 60000);
  it("sitzt zum Spielen vor dem Fernseher und hat ihn im Blick", () => {
    const damon = new Resident(); damon.put("heute", "fernseher"); expect(damon.act).toBe("spielt"); expect(damon.span.wide).toBeGreaterThan(2.5); expect(damon.span.aside).toBeGreaterThan(0);
    const [x] = inRoom("heute", damon.at); expect(x).toBeLessThan(GROUPS.fernseher.x - 2);
  });
  it("trägt den Schal nur, solange er am Spieltag vor dem Fernseher sitzt, und hat dann keinen Controller", () => {
    const damon = new Resident(), sheet = { sheet: {} as HTMLCanvasElement, version: 0 }, names = () => damon.show(sheet, []).props.map(({ name }) => name), scarf = scarfOf(["rot", "weiss"]);
    damon.scarf = scarf; damon.put("gaming", "anpfiff"); expect(damon.act).toBe("fiebert"); expect(names()).toEqual(expect.arrayContaining(scarf)); expect(names().length).toBe(scarf.length);
    damon.put("gaming", "sack"); for (const part of scarf) expect(names()).not.toContain(part);
  });
  it("setzt sich hin, ohne zu springen, und landet dort, wo der Sitz ist", () => {
    const damon = new Resident(); damon.put("heute", "platz"); damon.go("heute", "sofa");
    let high = 0; for (let n = 0; n < 60 * 12 && damon.busy; n += 1) { damon.step(1 / 60); high = Math.max(high, damon.at[1]); }
    expect(high).toBeLessThan(SPOTS.heute.sofa.at[1] + 0.05); expect(damon.at[1]).toBeCloseTo(SPOTS.heute.sofa.at[1]); expect(damon.sits).toBe(true);
  });
});

describe("Tageszeit", () => {
  it("bleibt nach Mitternacht dunkel und wird erst am Morgen hell", () => {
    const night = paletteAt(23);
    for (const hour of [0, 2, 4, 5.3, 23.9]) expect(paletteAt(hour)).toEqual(night);
    expect(paletteAt(7).lamp).toBeLessThan(night.lamp);
    expect(paletteAt(12.9).bright[0]).toBeGreaterThan(night.bright[0]);
  });
  it("wechselt ohne Sprung, auch um Mitternacht", () => {
    for (let hour = 0; hour < 24; hour += 0.05) { const a = paletteAt(hour).bright, b = paletteAt((hour + 0.05) % 24).bright; a.forEach((value, n) => expect(Math.abs(value - b[n])).toBeLessThan(0.06)); }
  });
});

describe("Was er anfasst, hat er auch in der Hand", () => {
  const live = (damon: Resident, seconds: number, each?: () => void) => { for (let n = Math.round(seconds * 60); n > 0; n -= 1) { damon.step(1 / 60); each?.(); } };
  it("öffnet den Kühlschrank erst mit der Hand am Griff", () => {
    const damon = new Resident(); damon.put("kueche", "platz"); damon.go("kueche", "kuehlschrank"); let opened = -1;
    live(damon, 12, () => { if (opened < 0 && damon.opens) opened = damon.since; });
    expect(opened).toBeGreaterThan(0.3); expect(opened).toBeLessThan(1.5);
  });
  it("setzt sich nach dem Schlafen erst auf, bevor er vom Sofa aufsteht", () => {
    const damon = new Resident(); damon.put("heute", "nickerchen"); live(damon, 3); expect(Math.abs(damon.body.now.lie)).toBeGreaterThan(0.9);
    damon.go("heute", "sessel"); let lay = 0; live(damon, 3, () => { if (damon.act === "geht") lay = Math.max(lay, Math.abs(damon.body.now.lie)); });
    expect(damon.act).toBe("geht"); expect(lay).toBeLessThan(0.2); live(damon, 11); expect(damon.act).toBe("liest");
  });
  it("rutscht zum Schlafen nur zurecht, statt aufzustehen", () => {
    const damon = new Resident(); damon.put("heute", "zeitung"); damon.go("heute", "nickerchen"); let high = 0; live(damon, 3, () => { high = Math.max(high, damon.at[1]); });
    expect(damon.act).toBe("schlaeft"); expect(high).toBeLessThan(0.44);
  });
});

describe("die Kamera bei ihm", () => {
  const at = (x: number) => ({ x, y: 0, z: 0, head: 2, span: 1.5, round: 0.1 * x });
  it("bleibt stehen, solange er nur von einem Fuss auf den anderen tritt", () => {
    for (let n = 0; n < 50; n += 1) expect(Math.abs(loose(0.25 * Math.sin(n)))).toBe(0);
    expect(loose(1)).toBeGreaterThan(0.6); expect(loose(-1)).toBeLessThan(-0.6);
  });
  it("kommt an und ist dann ganz still", () => {
    const camera = at(0); for (let n = 0; n < 240; n += 1) trail(camera, at(2), 0.06);
    expect(camera).toEqual(at(2));
  });
});

describe("Die Tafeln", () => {
  // Ein Papier, auf dem nichts zu sehen ist: Hier zählt nur, wo man hintippen kann.
  const sheetOf = (width: number, height: number) => {
    const context: object = new Proxy({}, { get: (_, key) => (key === "measureText" ? (text: string) => ({ width: text.length * 11 }) : () => undefined), set: () => true });
    return { width, height, getContext: () => context } as unknown as HTMLCanvasElement;
  };
  const atlas = { draw: () => undefined }, slips = (day: string, count: number) => Array.from({ length: count }, (_, n) => slip(`${day}:${n}`, { day, tone: "#4a8ad6", time: n % 2 ? "14:30" : null, done: n === 0 }));
  const inside = ({ l, t, r, b }: Field) => l >= 0 && t >= 0 && r <= 1 && b <= 1 && r > l && b > t, apart = (a: Field, b: Field) => a.r <= b.l + 1e-6 || b.r <= a.l + 1e-6 || a.b <= b.t + 1e-6 || b.b <= a.t + 1e-6;
  it("legen die Bilder eines Tages nebeneinander ins Feld und zählen, was nicht mehr passt", () => {
    for (let count = 0; count < 12; count += 1) {
      const { spots, rest } = arrange(count, 10, 20, 100, 105); expect(spots.length + rest).toBe(count); if (count <= 4) expect(rest).toBe(0);
      for (const [x, y, size] of spots) { expect(size, `${count} Bilder`).toBeGreaterThan(30); expect(x - size / 2).toBeGreaterThanOrEqual(10); expect(x + size / 2).toBeLessThanOrEqual(100); expect(y - size / 2).toBeGreaterThanOrEqual(20); expect(y + size / 2).toBeLessThanOrEqual(105); }
      for (const [n, a] of spots.entries()) for (const b of spots.slice(n + 1)) expect(Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])), `${count} Bilder`).toBeGreaterThan(a[2] * 0.7);
    }
  });
  it("hängen an einem vollen Tag alle Zettel in den Streifen", () => {
    for (let count = 1; count < 16; count += 1) for (const ticked of [0, Math.floor(count / 2), count]) {
      const word = `${count} Zettel, ${ticked} erledigt`, places = hang(Array.from({ length: count }, (_, n) => n < ticked), 604), last = places.at(-1)!; expect(places).toHaveLength(count); expect(last.at + last.high, word).toBeLessThanOrEqual(604.001);
      for (const [n, { at, high }] of places.entries()) { const next = places[n + 1]; if (!next) continue; expect(next.at - at, word).toBeGreaterThan(25); if (count < 11) expect(next.at - at, word).toBeGreaterThanOrEqual(high); }
    }
  });
  it("geben dem, was noch offen ist, mehr Platz als dem Erledigten", () => {
    const places = hang([true, true, false, false, false, true, true, true, true], 604); expect(places[2].high).toBeGreaterThan(95); expect(places[0].high).toBeLessThan(50);
    for (const { high } of hang([true, false, false], 604)) expect(high).toBe(112);
  });
  it("treffen im Monat jeden Tag, auch in einem mit vier oder sechs Wochen", () => {
    for (const month of ["2027-02", "2027-01", "2027-05"]) {
      const from = mondayOf(`${month}-01`), calendar = Array.from({ length: 42 }, (_, n) => ({ day: addDays(from, n), holiday: null, slips: [] })), count = calendar.filter(({ day }) => day.startsWith(month)).length;
      const fields = paintMonth(sheetOf(720, 850), { now: { day: `${month}-12`, time: "12:00" }, calendar }, (day) => slips(day, Number(day.slice(8)) % 8), { band: "#2f8fd8", chosen: `${month}-20`, atlas });
      expect(fields.map((field) => field.kind === "day" && field.day)).toEqual(Array.from({ length: count }, (_, n) => `${month}-${String(n + 1).padStart(2, "0")}`));
      expect(fields.every(inside)).toBe(true); for (const [n, a] of fields.entries()) for (const b of fields.slice(n + 1)) expect(apart(a, b)).toBe(true);
      for (const field of fields) if (field.kind === "day") expect(Math.floor(((field.l + field.r) / 2) * 7)).toBe(weekday(field.day) - 1);
    }
  });
  it("treffen in der Woche jeden Zettel in seinem Streifen", () => {
    const fields = paintWeek(sheetOf(1200, 704), TODAY, mondayOf(TODAY), (day) => slips(day, Number(day.slice(8)) % 13), atlas, null), columns = fields.filter((field) => field.kind === "column"), pinned = fields.filter((field) => field.kind === "slip");
    expect(columns).toHaveLength(7); expect(fields.every(inside)).toBe(true); expect(pinned).toHaveLength(columns.reduce((sum, { day }) => sum + (Number(day.slice(8)) % 13), 0));
    for (const one of pinned) { const own = columns.find(({ day }) => day === one.day)!; expect(one.l > own.l && one.r < own.r && one.b < own.b).toBe(true); }
    for (const [n, a] of pinned.entries()) for (const b of pinned.slice(n + 1)) expect(apart(a, b)).toBe(true);
  });
});

describe("Was oben steht", () => {
  it("ist im Wohnzimmer das Datum, mit der Zahl für sich", () => expect(titleOf("heute", stateWith([]))).toEqual({ big: "1", top: "Freitag", low: "Januar", spoken: "Freitag, 1. Januar" }));
  it("zählt in der Küche, was fehlt", () => {
    expect(titleOf("kueche", stateWith([], [slip("a"), slip("b")])).spoken).toBe("2 Sachen fehlen"); expect(titleOf("kueche", stateWith([], [slip("a")])).spoken).toBe("1 Sache fehlt");
    expect(titleOf("kueche", stateWith([]))).toEqual({ big: "", top: "Alles da", low: "", spoken: "Alles da" });
  });
  it("zählt im Arbeitszimmer die offene Arbeit dieser Woche, ohne Erledigtes und ohne den Alltag", () => {
    const state = stateWith([slip("a", { area: "work" }), slip("b", { area: "work", done: true }), slip("c", { area: "home" })]);
    expect(titleOf("arbeit", state).spoken).toBe("1 Zettel offen diese Woche"); expect(titleOf("arbeit", { ...state, calendar: [...state.calendar, { day: "2027-01-04", holiday: null, slips: [slip("d", { area: "work", day: "2027-01-04" })] }] }).big).toBe("1");
    expect(titleOf("arbeit", stateWith([])).spoken).toBe("Nichts offen diese Woche");
  });
  it("sagt im Gaming-Zimmer, wie lange die Serie hält", () => {
    const state = stateWith([]); expect(titleOf("gaming", state).spoken).toBe("Hobbys");
    expect(titleOf("gaming", { ...state, streak: { ...state.streak, weeks: 1 } }).spoken).toBe("1 Woche in Folge"); expect(titleOf("gaming", { ...state, streak: { ...state.streak, weeks: 12 } })).toMatchObject({ big: "12", top: "Wochen", low: "in Folge" });
  });
});
