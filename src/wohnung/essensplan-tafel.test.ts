import { describe, expect, it } from "vitest";

import type { V3 } from "@/figur3d/mathe";
import { Resident, SPOTS } from "@/wohnung/bewohner";
import { inLines, MENU } from "@/wohnung/essensplan-tafel";
import { cameraOf } from "@/wohnung/kamera";
import { furniturePoint, ORDER } from "@/wohnung/lageplan";
import { FRIDGE } from "@/wohnung/moebel";
import type { SpotName } from "@/wohnung/tagesablauf";
import { lensOf } from "@/wohnung/welt";

describe("Die Tafel an der Küchenwand", () => {
  it("lässt kurze Namen auf einer Zeile", () => { expect(inLines("Lasagne")).toEqual(["Lasagne"]); expect(inLines("Kartoffelpuffer")).toEqual(["Kartoffelpuffer"]); });
  it("teilt lange Namen nahe der Mitte", () => { expect(inLines("Schupfnudeln mit Sauerkraut")).toEqual(["Schupfnudeln", "mit Sauerkraut"]); expect(inLines("Reste: Kartoffelsuppe")).toEqual(["Reste:", "Kartoffelsuppe"]); });
  it("hängt neben dem Kühlschrank, nicht dahinter", () => { const { at: [x], wide } = MENU; expect(x + wide / 2).toBeLessThan(FRIDGE.left - 4); });
  it("verdeckt Damon an keinem Platz der Küche", () => {
    const damon = new Resident(), place = ORDER.indexOf("kueche"), hidden: string[] = [];
    for (const [wide, aspect] of [[true, 1.92], [true, 1.6], [false, 390 / 844]] as const) {
      const { view } = lensOf(cameraOf({ speed: 0, near: 0, him: [0, 0, 0], head: 1.7, x: 0, y: 0, entered: 1, place }, { wide, aspect }), aspect);
      const seen = ([x, y, z]: V3) => { const w = view[3] * x + view[7] * y + view[11] * z + view[15]; return [(view[0] * x + view[4] * y + view[8] * z + view[12]) / w, (view[1] * x + view[5] * y + view[9] * z + view[13]) / w]; };
      const { at: [mx, my, mz], wide: w } = MENU, [l, foot] = seen(furniturePoint("kueche", [mx - w / 2, my, mz])), [r] = seen(furniturePoint("kueche", [mx + w / 2, my, mz])); expect(l).toBeGreaterThan(-1); expect(r).toBeLessThan(1);
      for (const spot of Object.keys(SPOTS.kueche) as SpotName[]) { damon.put("kueche", spot); const { at: [x, y, z] } = damon, [a, top] = seen([x - 0.5, y + damon.high + 0.04, z]), [b] = seen([x + 0.5, y, z]); if (a < r && b > l && top > foot) hidden.push(`${spot} bei ${aspect.toFixed(2)}`); }
    }
    expect(hidden).toEqual([]);
  });
});
