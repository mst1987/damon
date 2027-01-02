import { describe, expect, it } from "vitest";

import { bridgesIn, costOf, dayCount, leftIn, span, stretchOf, takenIn, withLeave, withoutDays } from "@/lib/arbeit-jahr";
import type { Leave, WorkTimes } from "@/lib/arbeitstag";

const TIMES: WorkTimes = { from: "07:30", to: "15:45", lunch: null, meeting: null, days: "12345", leave: 10 };
const off = (from: string, to = from, rest: Partial<Leave> = {}): Leave => ({ from, to, part: "ganz", kind: "urlaub", ...rest });

describe("Das Urlaubsjahr", () => {
  it("zählt nur Arbeitstage", () => {
    // 3. bis 9. Mai 2027: Montag bis Sonntag, darin Christi Himmelfahrt.
    expect(costOf(off("2027-05-03", "2027-05-09"), TIMES)).toBe(4);
    expect(costOf(off("2027-05-04", "2027-05-04", { part: "nachmittag" }), TIMES)).toBe(0.5);
    expect(costOf(off("2027-05-04", "2027-05-04", { kind: "krank" }), TIMES)).toBe(0);
  });
  it("über Silvester zählt jeder Tag in seinem Jahr", () => {
    const winter = [off("2026-12-28", "2027-01-05")];
    expect([takenIn("2026", winter, TIMES), takenIn("2027", winter, TIMES)]).toEqual([4, 2]);
    expect(leftIn("2027", winter, TIMES)).toBe(8);
    expect(leftIn("2027", winter, { ...TIMES, leave: null })).toBeNull();
  });
  it("teilt einen Urlaub, wenn man mittendrin doch arbeitet", () => {
    expect(withoutDays([off("2027-07-05", "2027-07-16")], "2027-07-08", "2027-07-09")).toEqual([off("2027-07-05", "2027-07-07"), off("2027-07-10", "2027-07-16")]);
  });
  it("was neu eingetragen wird, ersetzt, was dort stand", () => {
    expect(withLeave([off("2027-07-05", "2027-07-07")], off("2027-07-07", "2027-07-07", { kind: "krank" }))).toEqual([off("2027-07-05", "2027-07-06"), off("2027-07-07", "2027-07-07", { kind: "krank" })]);
  });
  it("findet Brückentage, die besten zuerst", () => {
    const [best] = bridgesIn("2027", "2027-04-01", [], TIMES);
    expect(best.cost).toBe(1);
    expect(best.free).toBeGreaterThanOrEqual(4);
    expect(bridgesIn("2027", "2027-04-01", [], TIMES)).toContainEqual({ from: "2027-05-07", to: "2027-05-07", cost: 1, free: 4 });
    // Wer dort schon frei hat, braucht den Tipp nicht.
    expect(bridgesIn("2027", "2027-04-01", [off("2027-05-07")], TIMES).some(({ from }) => from === "2027-05-07")).toBe(false);
  });
  it("sagt, wie lange man am Stück frei hätte", () => {
    expect(stretchOf("2027-05-07", "2027-05-07", [], TIMES)).toEqual({ from: "2027-05-06", to: "2027-05-09", days: 4 });
  });
  it("schreibt Tage aus", () => {
    expect([span("2027-05-03", "2027-05-07"), span("2027-04-28", "2027-05-02"), span("2027-05-03", "2027-05-03"), dayCount(1), dayCount(2.5)]).toEqual(["3. bis 7. Mai", "28. April bis 2. Mai", "3. Mai", "1 Tag", "2,5 Tage"]);
  });
});
