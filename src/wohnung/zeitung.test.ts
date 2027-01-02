import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { HOLD } from "@/figur3d/hand";
import { point, type M4, type V3 } from "@/figur3d/mathe";
import { handsOf } from "@/figur3d/rumpf";
import { Resident, SIZE } from "@/wohnung/bewohner";

// Ein Papier, auf dem nichts zu sehen ist: Hier zählt nur, wo sie ist.
const nothing: unknown = new Proxy(() => nothing, { get: (_, key) => (key === Symbol.toPrimitive ? () => 1 : key === "width" ? 10 : nothing), set: () => true, apply: () => nothing });
const sheet = () => ({ width: 1120, height: 400, getContext: () => nothing }) as unknown as HTMLCanvasElement;
beforeAll(() => vi.stubGlobal("document", { createElement: sheet }));
afterAll(() => vi.unstubAllGlobals());

type Shot = { model: M4; left: V3; right: V3; flies: boolean };
/** So lange braucht er, bis er sie vom Polster genommen und aufgeschlagen hat. */
const OPENED = 6;
/** Damon liest Zeitung. Je Bild: wo sie ist, wo seine Hände daran liegen, und ob gerade ein Blatt unterwegs ist. In seinen Massen. */
function reads(seconds: number, each: (damon: Resident, time: number) => void = () => {}) {
  const damon = new Resident(), news = { sheet: sheet(), version: 1 }, out: Shot[] = []; damon.put("heute", "zeitung");
  for (let n = 0; n < seconds * 20; n += 1) {
    each(damon, n / 20); damon.step(1 / 20); const { sheets: [paper], scene } = damon.show(news, []); if (n < OPENED * 20) continue;
    const model = (paper.model as M4).map((v, k) => (k < 12 ? v / SIZE : k < 15 ? (v - damon.at[k - 12]) / SIZE : v)) as unknown as M4, [left, right] = handsOf(scene).map((hand) => point(hand, HOLD));
    out.push({ model, left, right, flies: paper.leaves!.length > 4 });
  }
  return out;
}
const range = (list: readonly number[]) => Math.max(...list) - Math.min(...list);
/** Wie weit ein Punkt der Zeitung in jeder Richtung wandert. */
const wanders = (shots: readonly Shot[], at: V3) => [0, 1, 2].map((axis) => range(shots.map(({ model }) => point(model, at)[axis])));

describe("Die Zeitung in seinen Händen", () => {
  let shots: readonly Shot[] = []; beforeAll(() => { shots = reads(46); }, 60000);
  it("steht still, während er liest und umblättert", () => {
    expect(shots.filter(({ flies }) => flies).length).toBeGreaterThan(5);
    for (const at of [[0, 0, 0], [40, 60, 0], [-40, 60, 0]] as V3[]) for (const way of wanders(shots, at)) expect(way, at.join("/")).toBeLessThan(0.05);
  });

  it("und seine Hände liegen dabei ruhig an den Rändern", () => {
    const calm = shots.filter((_, n) => shots.slice(Math.max(0, n - 30), n + 30).every(({ flies }) => !flies)); expect(calm.length).toBeGreaterThan(200);
    const gone = [0, 1, 2].map((axis) => range(shots.map(({ left }) => left[axis]))), right = [0, 1, 2].map((axis) => range(calm.map((one) => one.right[axis])));
    for (const way of [...gone, ...right]) expect(way).toBeLessThan(1.5);
  });

  it("sinkt gerade nach unten, wenn man ihn anspricht, und die Hände bleiben dran", () => {
    const sinks = reads(13, (damon, time) => { damon.listens = time > 7 && time < 10; }), [x, y] = wanders(sinks, [0, 0, 0]); expect(y).toBeGreaterThan(5); expect(x).toBeLessThan(0.05);
    const off = sinks.map(({ model, left }) => { const edge = point(model, [-45, 0, 0]); return Math.hypot(...left.map((v, k) => v - edge[k])); });
    expect(range(off)).toBeLessThan(1.5);
  }, 30000);
});
