import { beforeAll, describe, expect, it } from "vitest";
import { HOLD } from "@/figur3d/hand";
import { length as len, point, sub, type V3 } from "@/figur3d/mathe";
import { handsOf } from "@/figur3d/rumpf";
import { Resident } from "@/wohnung/bewohner";
import { backOf, edgeOf, FLIES, flying, guides, mixBend, OPEN, onLeaf, PAGE, patience, readOn, SHUT, startReading, swing, turnOf, type Bend, type Reading } from "@/wohnung/blatt";

const steps = (count: number) => Array.from({ length: count + 1 }, (_, n) => n / count);
const limp: Bend = { ...OPEN, limp: OPEN.limp + 0.3 };
/** Unterwegs, von links nach rechts durchgezählt, ohne die beiden Enden. */
const flight = (right: Bend = OPEN, left: Bend = OPEN) => steps(60).map((n) => flying(FLIES.from + n * (FLIES.to - FLIES.from), right, left)).filter((bend): bend is Bend => bend !== null);

describe("Papier", () => {
  it("wird beim Biegen weder länger noch kürzer", () => {
    for (const bend of [OPEN, limp, SHUT.left, SHUT.right, ...flight()]) for (const v of [0, 0.3]) {
      let along = 0; const row = steps(60).map((u) => onLeaf(bend, 1, u, v).at); for (let n = 1; n < row.length; n += 1) along += len(sub(row[n], row[n - 1]));
      expect(Math.abs(along - PAGE.wide)).toBeLessThan(1.2);
    }
    for (const bend of [OPEN, limp, ...flight()]) for (const u of [0, 0.5, 1]) {
      let along = 0; const column = steps(60).map((v) => onLeaf(bend, 1, u, v).at); for (let n = 1; n < column.length; n += 1) along += len(sub(column[n], column[n - 1]));
      expect(Math.abs(along - PAGE.high), `${u}`).toBeLessThan(2);
    }
  });
  it("hängt an einem gemeinsamen Falz, egal wie die Blätter stehen", () => {
    for (const bend of flight()) for (const v of steps(8)) { expect(len(sub(onLeaf(bend, 1, 0, v).at, onLeaf(OPEN, 1, 0, v).at))).toBeLessThan(0.3); expect(len(sub(onLeaf(OPEN, -1, 0, v).at, onLeaf(OPEN, 1, 0, v).at))).toBeLessThan(1e-9); }
  });
  it("ist von hinten dasselbe Blatt", () => {
    for (const u of steps(4)) for (const v of steps(4)) { const front = onLeaf(limp, 1, u, v), back = onLeaf(backOf(limp), -1, u, v); expect(len(sub(front.at, back.at))).toBeLessThan(1e-6); expect(len([front.facing[0] + back.facing[0], front.facing[1] + back.facing[1], front.facing[2] + back.facing[2]])).toBeLessThan(0.7); }
  });
  it("kippt oben nach vorn und wird dadurch nie höher", () => {
    for (const bend of [OPEN, limp]) for (const u of steps(4)) for (const v of steps(6)) expect(onLeaf(bend, 1, u, v).at[1]).toBeLessThanOrEqual(PAGE.high + 1e-9);
    expect(onLeaf(OPEN, 1, 1, 1).at[2]).toBeGreaterThan(onLeaf(OPEN, 1, 1, 0.3).at[2] + 3);
  });
  it("ist zu ihm hin aufgeschlagen: Der Falz zeigt zu uns, nach aussen kommen ihm die Seiten entgegen und werden flacher", () => {
    const { out, ahead } = edgeOf(OPEN); expect(out).toBeGreaterThan(PAGE.wide * 0.9); expect(ahead).toBeLessThan(-12);
    for (const v of [0, 0.5, 1]) for (const side of [-1, 1] as const) { const row = steps(10).map((u) => onLeaf(OPEN, side, u, v).at[2]), falls = row.slice(1).map((z, n) => row[n] - z); expect(Math.min(...falls)).toBeGreaterThan(-0.2); expect(falls[0]).toBeGreaterThan(falls.at(-1)! + 1); }
  });
});

describe("Umblättern", () => {
  const rim = (bend: Bend, v = 0.3) => onLeaf({ ...bend, rise: 0 }, 1, 1, v).at;
  it("hebt rechts ab und legt sich links hin", () => {
    const all = flight(), first = all[0], last = all.at(-1)!;
    expect(len(sub(rim(first), rim(OPEN)))).toBeLessThan(1.5); expect(len(sub(rim(last), onLeaf(OPEN, -1, 1, 0.3).at))).toBeLessThan(1.5);
    expect(all.filter((bend, n) => n > 0 && rim(bend)[0] > rim(all[n - 1])[0] + 0.1)).toEqual([]); expect(flying(0.05, OPEN, OPEN)).toBeNull(); expect(flying(0.9, OPEN, OPEN)).toBeNull();
  });
  it("bleibt auf seiner Seite: nie vor den äusseren Seiten, und nie so weit hinten, dass es durch ihn ginge", () => {
    /** So weit vorn liegt die äussere Seite an dieser Stelle, oder nichts, wenn sie dort nicht ist. */
    const before = (page: Bend, side: 1 | -1, [x, y]: V3) => {
      let best = Infinity, z = 0; for (const u of steps(36)) for (const v of steps(18)) { const { at } = onLeaf(page, side, u, v), far = Math.hypot(at[0] - x, at[1] - y); if (far < best) { best = far; z = at[2]; } } return best < 2 ? z : null;
    };
    let deep = 0;
    for (const own of [OPEN, limp]) for (const bend of flight(own, OPEN).filter((_, n) => n % 5 === 0)) for (const u of steps(5)) for (const v of [0, 0.6, 1]) {
      const { at } = onLeaf(bend, 1, u, v), outer = before(at[0] > 0 ? own : OPEN, at[0] > 0 ? 1 : -1, at); deep = Math.min(deep, at[2]); if (outer !== null) expect(at[2] - outer, `${bend.fold.toFixed(2)} ${u} ${v}`).toBeLessThan(0.9);
    }
    deep -= edgeOf(OPEN).ahead; expect(deep).toBeGreaterThan(-33); expect(deep).toBeLessThan(-15);
  });
  it("wird dabei nie höher als die Zeitung: Sein Gesicht bleibt frei", () => { for (const bend of flight()) for (const u of steps(6)) expect(onLeaf(bend, 1, u, 1).at[1]).toBeLessThanOrEqual(PAGE.high + 0.01); });
  it("hat die Hand, solange es hinübergeht, und lässt es dann los", () => { expect(guides(0)).toBe(0); expect(guides(FLIES.from)).toBe(1); expect(guides(0.5)).toBe(1); expect(guides(FLIES.to)).toBe(0); });
  it("klappt beim Weglegen zusammen: die linke Seite innen hinter die Titelseite", () => {
    const edge = (bend: Bend, side: 1 | -1) => onLeaf(bend, side, 1, 0.3).at;
    expect(edge(SHUT.left, -1)[0]).toBeGreaterThan(PAGE.wide * 0.9); expect(edge(SHUT.left, -1)[2]).toBeLessThan(edge(SHUT.right, 1)[2]); expect(edge(SHUT.right, 1)[2]).toBeCloseTo(0, 0);
    for (const t of steps(10)) expect(edge(mixBend(SHUT.left, OPEN, t), -1)[2]).toBeLessThan(0.5);
  });
});

describe("Lesen", () => {
  const until = (now: Reading, done: (now: Reading) => boolean, how: Parameters<typeof readOn>[2] = {}) => { let passed = 0; while (!done(now) && passed < 90) { now = readOn(now, 1 / 30, how); passed += 1 / 30; } return { now, passed }; };
  it("blättert alle 20 bis 40 Sekunden um, jedes Mal nach einer anderen Zeit", () => {
    let now = startReading(); const waits: number[] = [];
    for (let page = 0; page < 5; page += 1) { const start = until(now, (one) => turnOf(one) > 0); waits.push(start.passed); const end = until(start.now, (one) => turnOf(one) === 0); expect(end.passed).toBeGreaterThan(1); expect(end.passed).toBeLessThan(4); expect(end.now.page).toBe(page + 1); now = end.now; }
    for (const one of waits) { expect(one).toBeGreaterThan(19.9); expect(one).toBeLessThan(40.2); } expect(new Set(waits.map(Math.round)).size).toBeGreaterThan(2); expect(patience(3)).toBe(patience(3));
  });
  it("blättert sofort, wenn etwas Neues da ist, aber nie, während er mit uns redet", () => {
    expect(until(startReading(), (one) => turnOf(one) > 0, { fresh: true }).passed).toBeLessThan(0.1);
    expect(until(startReading(), (one) => turnOf(one) > 0, { fresh: true, waits: true }).passed).toBeGreaterThan(89);
  });
  it("hört nicht mitten in der Seite auf, wenn wir ihn ansprechen", () => { const mid = until(startReading(), (one) => turnOf(one) > 0.3, { fresh: true }).now; expect(until(mid, (one) => turnOf(one) === 0, { waits: true }).passed).toBeLessThan(3); });
});

it("Was nachschwingt, kommt zur Ruhe, auch wenn ein Bild lange braucht", () => {
  for (const dt of [1 / 60, 0.05, 0.2]) { const one = { at: 0, v: 0 }; let top = 0; for (let t = 0; t < 4; t += dt) { swing(one, 1, dt, 9, 0.3); top = Math.max(top, one.at); } expect(one.at).toBeCloseTo(1, 2); expect(top).toBeGreaterThan(1.1); expect(top).toBeLessThan(1.6); }
});

describe("Damon hält sie", () => {
  const news = { sheet: {} as HTMLCanvasElement, version: 0 };
  type Shot = { at: (side: 1 | -1, u: number, v: number) => V3; hands: readonly V3[]; face: number; /** Das Blatt, das gerade unterwegs ist. */ moving: readonly V3[] };
  /** Eine gute halbe Minute Lesen, mit einmal Umblättern: immer wieder das Papier, wo er es hält. */
  const shots: Shot[] = []; beforeAll(() => {
    const damon = new Resident(); damon.put("heute", "zeitung");
    for (let n = 0; n < 45 * 20; n += 1) {
      damon.step(1 / 20); const { sheets: [paper], scene, at: [x, y, z], size } = damon.show(news, []), model = paper.model!, outer = paper.leaves!.filter(({ ink }) => !ink), [flies] = outer.slice(2); if (n < 40 || (!flies && n % 10)) continue;
      const page = (side: 1 | -1) => outer.find((one) => one.side === side)!, [right, left] = [page(1), page(-1)];
      shots.push({ at: (side, u, v) => point(model, onLeaf(side > 0 ? right : left, side, u, v).at), hands: handsOf(scene).map((hand) => { const [a, b, c] = point(hand, HOLD); return [x + a * size, y + b * size, z + c * size]; }), face: damon.mouth[2], moving: flies ? [0.25, 0.5, 0.75, 1].map((u) => point(model, onLeaf(flies, 1, u, 0.5).at)) : [] });
    }
  }, 30000);
  it("zu sich hin aufgeschlagen: Der Falz ist immer weiter von seinem Gesicht weg als beide Aussenkanten, auch beim Umblättern", () => {
    expect(shots.filter(({ moving }) => moving.length).length).toBeGreaterThan(10);
    for (const { at, face } of shots) for (const v of [0, 0.5, 1]) for (const side of [-1, 1] as const) { const [fold, edge] = [at(side, 0, v)[2] - face, at(side, 1, v)[2] - face]; expect(fold - edge, `${side} ${v}`).toBeGreaterThan(0.03); expect(edge).toBeGreaterThan(0); }
  });
  it("aussen an den Rändern, und was für uns links ist, steht links", () => {
    for (const { at, hands: [left, right], moving } of shots) {
      expect(at(-1, 1, 0.5)[0]).toBeLessThan(at(-1, 0, 0.5)[0] - 0.3); expect(at(1, 1, 0.5)[0]).toBeGreaterThan(at(1, 0, 0.5)[0] + 0.3);
      expect(len(sub(left, at(-1, 1, 0.37)))).toBeLessThan(0.06); if (!moving.length) expect(len(sub(right, at(1, 1, 0.37)))).toBeLessThan(0.45);
    }
  });
  it("und das Blatt schwingt auf seiner Seite über den Falz, im aufgeschlagenen V", () => {
    let most = 0; for (const { at, face, moving } of shots) for (const [, , z] of moving) { const fold = at(1, 0, 0.5)[2]; expect(z).toBeLessThan(fold + 0.02); expect(z).toBeGreaterThan(face - 0.1); most = Math.max(most, fold - z); }
    expect(most).toBeGreaterThan(0.25);
  });
});
