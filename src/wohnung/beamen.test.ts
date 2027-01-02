import { describe, expect, it } from "vitest";
import { BACK, beamAt, GONE } from "@/wohnung/beamen";
import { Resident } from "@/wohnung/bewohner";
import { STANDS } from "@/wohnung/lageplan";

const run = (damon: Resident, seconds: number) => { for (let n = 0; n < Math.round(seconds * 60); n += 1) damon.step(1 / 60); };

describe("Beamen", () => {
  it("fängt ganz an, ist dazwischen weg und hört ganz auf, ohne zu springen", () => {
    expect(beamAt(0)).toBeNull(); expect(beamAt(BACK)).toBeNull();
    const gone = beamAt(GONE)!; expect(gone.low).toBeGreaterThanOrEqual(gone.high);
    const first = beamAt(0.001)!, last = beamAt(BACK - 0.001)!; for (const one of [first, last]) { expect(one.wide).toBeGreaterThan(0.99); expect(one.white).toBeLessThan(0.01); expect(one.low).toBeLessThan(0.01); }
    for (let t = 0.004; t < BACK - 0.004; t += 0.004) { const [a, b] = [beamAt(t)!, beamAt(t + 0.004)!]; for (const key of ["wide", "white", "low", "high"] as const) expect(Math.abs(a[key] - b[key]), `${key} bei ${t}`).toBeLessThan(0.08); }
  });
  it("bringt ihn in unter einer Sekunde an seinen Platz im anderen Zimmer", () => {
    const damon = new Resident(); damon.put("heute", "sessel"); damon.beamTo("arbeit"); expect(damon.busy).toBe(true);
    run(damon, GONE - 0.05); expect(damon.room).toBe("heute");
    run(damon, 1 - GONE); expect(damon.room).toBe("arbeit"); expect(damon.beam).toBeNull(); expect(damon.act).not.toBe("geht"); expect(Math.abs(damon.at[0] - STANDS.arbeit.x)).toBeLessThan(4);
  });
  it("kommt gleich am neuen Ziel heraus, wenn man schnell weiterwischt", () => {
    const damon = new Resident(); damon.put("kueche"); damon.beamTo("heute"); run(damon, 0.1); damon.beamTo("gaming"); run(damon, 0.8);
    expect(damon.room).toBe("gaming"); expect(damon.beam).toBeNull();
  });
  it("geht im selben Zimmer zu Fuss", () => { const damon = new Resident(); damon.put("heute"); damon.beamTo("heute", "sessel"); expect(damon.beam).toBeNull(); expect(damon.act).toBe("geht"); });
});
