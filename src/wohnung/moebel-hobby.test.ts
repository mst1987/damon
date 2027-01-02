import { describe, expect, it } from "vitest";

import { STRIDE } from "@/figur3d/formen";
import { PLAIN } from "@/lib/hobby-regeln";
import { cellBox, COVERS, SHELF_AROUND, shelfParts, SLOTS } from "@/wohnung/moebel-hobby";
import { SCREEN } from "@/wohnung/moebel";

/** Wie weit ein Ding reicht, von der Mitte seines Fachbodens aus, in Einheiten der Figur. */
function reach(name: string) {
  const { data } = shelfParts()[name], from = [Infinity, Infinity, Infinity], to = [-Infinity, -Infinity, -Infinity];
  for (let n = 0; n < data.length; n += STRIDE) for (const axis of [0, 1, 2]) { from[axis] = Math.min(from[axis], data[n + axis] * 100); to[axis] = Math.max(to[axis], data[n + axis] * 100); }
  return { from, to };
}

describe("Das Regal", () => {
  it("hat für jedes Ding Platz, in jedem Fach", () => {
    for (const name of Object.keys(shelfParts())) { const { from, to } = reach(name); expect(from[0], name).toBeGreaterThan(-51); expect(to[0], name).toBeLessThan(51); expect(from[1], name).toBeGreaterThan(-1.2); expect(to[1], name).toBeLessThan(90.8); expect(from[2], name).toBeGreaterThan(-29.5); expect(to[2], name).toBeLessThan(26); }
  });
  it("stellt jedes Ding mitten in sein Fach", () => {
    for (const [slot, [x, y]] of Object.entries(SLOTS) as [keyof typeof SLOTS, readonly number[]][]) { const { l, r, b, t } = cellBox(slot); expect(x).toBe((l + r) / 2); expect(y).toBeGreaterThan(b); expect(y).toBeLessThan(t); }
    for (const thing of Object.values(PLAIN)) expect(shelfParts()[`ding-${thing}`]).toBeDefined();
  });
  it("bleibt über dem Schirm und lässt den Durchgang daneben frei", () => {
    expect(cellBox("spiele").b - 4).toBeGreaterThan(SCREEN.y + SCREEN.high); expect(SHELF_AROUND[1]).toBeLessThan(155);
    const box = cellBox("spiele"); for (const { at: [x, y], wide, high } of COVERS) { expect(x - wide / 2).toBeGreaterThan(box.l); expect(x + wide / 2).toBeLessThan(box.r); expect(y + high).toBeLessThan(box.t); }
  });
});
