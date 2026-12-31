import { describe, expect, it } from "vitest";

import type { PlanItem } from "@/lib/plan";
import {
  applyMarks,
  dismissedUntil,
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
const base = { open: [], someday: [], shopping: 0, repeated: [], dismissed: new Set<string>(), now };

describe("freeSlot", () => {
  it("nimmt die nächste freie halbe Stunde und lässt Belegtes aus", () => {
    expect(freeSlot([], now)).toBe("09:30");
    expect(freeSlot(["09:45"], now)).toBe("10:30");
    expect(freeSlot([], { day: DO, time: "05:00" })).toBe("08:00");
  });
  it("schlägt abends nichts mehr vor", () => {
    expect(freeSlot([], { day: DO, time: "20:01" })).toBeNull();
  });
});

describe("suggest", () => {
  it("fragt zuerst nach dem, was am längsten liegt, und vergibt keine Zeit doppelt", () => {
    const list = suggest({
      ...base,
      open: [
        item("neu"),
        item("gestern", { day: "2027-01-06" }),
        item("alt", { day: "2027-01-03", source: "haushalt" }),
      ],
    });
    expect(list.map((entry) => entry.text)).toEqual([
      "„alt“ liegt seit 4 Tagen. Heute um 09:30?",
      "„gestern“ liegt seit gestern. Heute um 10:00?",
      "„neu“ hat noch keine Zeit. Um 10:30?",
    ]);
    expect(list[0].action).toEqual({ kind: "planen", source: "haushalt", id: "alt", time: "09:30" });
  });

  it("schlägt den Einkauf erst bei voller Liste vor und nur, wenn er noch nicht geplant ist", () => {
    expect(suggest({ ...base, shopping: 4 })).toEqual([]);
    expect(suggest({ ...base, shopping: 5 })[0]).toMatchObject({ key: "einkaufen", accept: "Ja, um 16:00" });
    expect(suggest({ ...base, shopping: 5, open: [item("Einkaufen", { time: "17:00" })] })).toEqual([]);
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
    expect(dismissedUntil("planen:damon:a", DO)).toBe(DO);
    expect(dismissedUntil("routine:laufen", DO)).toBe("2027-02-04");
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
