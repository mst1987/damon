import { describe, expect, it } from "vitest";

import type { PlanItem } from "@/lib/plan";
import {
  applyMarks,
  dismissals,
  freeSlot,
  goodMoment,
  householdReminders,
  parseFrequency,
  suggest,
} from "@/lib/vorschlag";

const DO = "2027-01-07";
const now = { day: DO, time: "09:10" };
const item = (id: string, over: Partial<PlanItem> = {}): PlanItem => ({
  id,
  source: "damon",
  title: id,
  day: DO,
  time: null,
  routine: false,
  ...over,
});
const base = { open: [], someday: [], shopping: 0, usual: [], repeated: [], dismissed: new Set<string>(), now };

describe("freeSlot", () => {
  it("nimmt die nächste freie halbe Stunde und lässt Belegtes aus", () => {
    expect(freeSlot([], now)).toBe("09:30");
    expect(freeSlot(["09:45"], now)).toBe("10:30");
    expect(freeSlot([], { day: DO, time: "05:00" })).toBe("08:00");
    expect(freeSlot([], { day: "2027-01-09", time: "05:00" })).toBe("10:00");
  });
  it("schlägt abends nichts mehr vor", () => {
    expect(freeSlot([], { day: DO, time: "20:01" })).toBeNull();
  });
});

describe("suggest", () => {
  it("fragt nach dem, was am längsten liegt, immer nur nach einem, und vergibt keine Zeit doppelt", () => {
    const open = [item("neu"), item("gestern", { day: "2027-01-06" }), item("alt", { day: "2027-01-03", source: "haushalt" })];
    const list = suggest({ ...base, open });
    expect(list.map((entry) => entry.text)).toEqual([
      "„alt“ liegt seit 4 Tagen. Heute um 09:30?",
      "„neu“ hat noch keine Zeit. Um 10:00?",
    ]);
    expect(suggest({ ...base, open, dismissed: new Set(["planen:haushalt:alt"]) })[0].text).toContain("„gestern“");
    expect(list[0].action).toEqual({ kind: "planen", source: "haushalt", id: "alt", time: "09:30" });
  });

  it("schlägt den Einkauf erst bei voller Liste vor und nur, wenn er noch nicht geplant ist", () => {
    expect(suggest({ ...base, shopping: 4 })).toEqual([]);
    expect(suggest({ ...base, shopping: 5 })[0]).toMatchObject({ key: "einkaufen", accept: "Ja, um 16:00" });
    expect(suggest({ ...base, shopping: 5, open: [item("Einkaufen", { time: "17:00" })] })).toEqual([]);
  });

  it("schlägt an Sonn- und Feiertagen nichts vor, was dann nicht geht", () => {
    const open = [item("Altglas wegbringen", { day: "2026-12-20" }), item("Bad putzen", { day: "2026-12-28" })];
    const list = suggest({ ...base, open, shopping: 9, now: { day: "2027-01-01", time: "09:10" } });
    expect(list.map(({ text }) => text)).toEqual(["„Bad putzen“ liegt seit 4 Tagen. Heute um 10:00?"]);
  });

  it("nutzt einen leeren Tag für Aufgaben ohne Tag", () => {
    expect(suggest({ ...base, someday: [item("Keller", { day: null })] })[0].text).toContain("Heute ist Luft");
  });

  it("macht aus Wiederholtem eine Routine an denselben Wochentagen", () => {
    const repeated = [{ title: "Laufen", days: ["2027-01-04", "2026-12-28", "2026-12-31"] }];
    expect(suggest({ ...base, repeated })[0].action).toEqual({ kind: "routine", title: "Laufen", days: "14" });
  });

  it("wiederholt nicht, was abgelehnt wurde", () => {
    const dismissed = new Set(["planen:damon:a"]);
    expect(suggest({ ...base, open: [item("a")], dismissed })).toEqual([]);
    expect(dismissals("planen:damon:a", DO)).toEqual([{ key: "planen:damon:a", until: DO }]);
    expect(dismissals("routine:laufen", DO)[0].until).toBe("2027-02-04");
  });

  it("fragt nach dem, was sonst längst wieder auf der Liste stünde, und merkt sich ein Nein je Artikel", () => {
    const habit = (name: string, since: number, times = 3) => ({ name, amount: null, times, every: 5, since });
    const usual = [habit("Milch", 7), habit("Eier", 5), habit("Kaffee", 2), habit("Sekt", 90, 2)];
    const [first] = suggest({ ...base, usual });
    expect(first).toMatchObject({ key: "artikel:milch+eier", action: { kind: "artikel", names: ["Milch", "Eier"] } });
    expect(first.text).toContain("Milch und Eier werden");

    const said = dismissals(first.key, DO);
    expect(said).toEqual([
      { key: "artikel:milch", until: "2027-01-11" },
      { key: "artikel:eier", until: "2027-01-11" },
    ]);
    expect(suggest({ ...base, usual, dismissed: new Set(said.map(({ key }) => key)) })).toEqual([]);
  });
});

describe("Haushaltsaufgaben", () => {
  const late = item("h", { source: "haushalt", day: "2027-01-05" });
  it("bekommen Damons Uhrzeit für heute", () => {
    const marks = new Map([["h", { time: "17:00", reminded: 0 }]]);
    expect(applyMarks([late], marks, DO)[0]).toMatchObject({ day: DO, time: "17:00" });
    expect(applyMarks([late], new Map(), DO)[0]).toEqual(late);
  });
  it("klingeln nicht doppelt, wenn der Haushaltshilfer selbst erinnert", () => {
    const own = item("h", { source: "haushalt", time: "18:00", notified: true });
    expect(householdReminders([own], new Map())[0].reminded).toBe(1);
    const marks = new Map([["h", { time: "19:00", reminded: 0 }]]);
    expect(householdReminders(applyMarks([own], marks, DO), marks)[0].reminded).toBe(0);
  });
});

describe("Von selbst melden", () => {
  it("wartet, solange etwas mit Uhrzeit ansteht", () => {
    expect(goodMoment([item("a", { time: "09:30" })], now)).toBe(false);
    expect(goodMoment([item("a", { time: "12:00" }), item("b")], now)).toBe(true);
  });
  it("fällt bei unbekannter Einstellung auf oft zurück", () => {
    expect(parseFrequency("selten")).toBe("selten");
    expect(parseFrequency("toString")).toBe("oft");
    expect(parseFrequency(null)).toBe("oft");
  });
});
