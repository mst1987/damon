import { describe, expect, it } from "vitest";

import { nextPlan, planOnEntry, type SpotName } from "@/wohnung/tagesablauf";

/** Zufall, der sich wiederholen lässt. */
const dice = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

describe("Damons Tag", () => {
  it("malt ein angefangenes Bild lange weiter", () => {
    for (let seed = 1; seed < 40; seed += 1) {
      const plan = nextPlan({ room: "heute", hour: 11, painted: false, before: ["fenster"], random: dice(seed) });
      expect(plan.spot).toBe("staffelei");
      expect(plan.seconds).toBeGreaterThanOrEqual(5 * 60);
    }
  });

  it("macht beim Malen nur kurze Pausen", () => {
    for (let seed = 1; seed < 40; seed += 1) expect(nextPlan({ room: "heute", hour: 11, painted: false, before: ["staffelei"], random: dice(seed) }).seconds).toBeLessThan(60);
  });

  it("ruht sich nach dem fertigen Bild aus: Sessel, Nickerchen oder Zeitung", () => {
    const seen = new Set<SpotName>();
    for (let seed = 1; seed < 200; seed += 1) seen.add(nextPlan({ room: "heute", hour: 15, painted: true, before: ["staffelei"], random: dice(seed * 977) }).spot);
    expect([...seen].sort()).toEqual(["nickerchen", "sessel", "zeitung"]);
  });

  it("fängt danach wieder etwas Neues an", () => {
    const seen = new Set<SpotName>();
    for (let seed = 1; seed < 100; seed += 1) seen.add(nextPlan({ room: "heute", hour: 15, painted: true, before: ["sessel", "staffelei"], random: dice(seed * 977) }).spot);
    expect(seen.has("staffelei")).toBe(true);
    expect(seen.has("sessel")).toBe(false);
  });

  it("schläft nachts", () => {
    for (const hour of [23, 2, 6]) expect(nextPlan({ room: "heute", hour, painted: false, before: [], random: dice(3) }).spot).toBe("nickerchen");
  });

  it("wiederholt nie dasselbe direkt, solange es etwas anderes gibt", () => {
    for (const room of ["kueche", "arbeit", "gaming"] as const) {
      const random = dice(77), before: SpotName[] = [];
      for (let n = 0; n < 200; n += 1) { const { spot } = nextPlan({ room, hour: 14, painted: false, before, random }); expect(spot).not.toBe(before[0]); before.unshift(spot); }
    }
  });

  it("sitzt am Spieltag im Hobbyraum vor dem Fernseher, sonst nirgends und sonst nie", () => {
    for (let seed = 1; seed < 40; seed += 1) {
      const at = (room: "gaming" | "kueche", match: boolean) => nextPlan({ room, hour: 16, painted: false, match, before: [], random: dice(seed * 977) }).spot;
      expect(at("gaming", true)).toBe("anpfiff"); expect(at("gaming", false)).not.toBe("anpfiff"); expect(at("kueche", true)).not.toBe("anpfiff");
    }
  });

  it("ist beim Hereinkommen schon beschäftigt", () => {
    expect(planOnEntry({ room: "heute", hour: 10, painted: false, random: dice(5) }).spot).toBe("staffelei");
    expect(["sessel", "zeitung"]).toContain(planOnEntry({ room: "heute", hour: 10, painted: true, random: dice(5) }).spot);
  });
});
