import { describe, expect, it } from "vitest";

import { greetingFor, isNewYear, phaseOf, pinsFor, position } from "@/lib/buehne";
import type { PlanItem } from "@/lib/plan";
import { symbolFor } from "@/lib/symbol";

const item = (id: string, time: string | null, day = "2027-01-07"): PlanItem => ({
  id, source: "damon", title: id, day, time, routine: false,
});

describe("Bühne", () => {
  it("wechselt den Himmel mit der Uhrzeit", () => {
    expect(["04:59", "05:00", "12:00", "17:00", "21:00"].map(phaseOf)).toEqual([
      "nacht", "frueh", "tag", "abend", "nacht",
    ]);
  });
  it("legt den Tag von sechs bis Mitternacht auf die Linie", () => {
    expect(["03:00", "06:00", "15:00", "23:59"].map(position)).toEqual([0, 0, 50, 99.9]);
  });
  it("schiebt Dichtes in die zweite Reihe und lässt weg, was keine Uhrzeit hat", () => {
    const pins = pinsFor(
      [item("a", "09:00"), item("b", "09:30"), item("c", "12:00"), item("d", null), item("e", "09:00", "2027-01-06")],
      [],
      "2027-01-07"
    );
    expect(pins.map(({ title, row }) => [title, row])).toEqual([["a", 0], ["b", 1], ["c", 0]]);
  });
});

describe("symbolFor", () => {
  it("nimmt das Naheliegende", () => {
    const cases: Record<string, string> = {
      "Müll rausbringen": "muell",
      "Müllermilch kaufen": "einkauf",
      "Tierarzt anrufen": "pfote",
      "Zahnarzt anrufen": "arzt",
      "Mama anrufen": "telefon",
      "Rechnung prüfen": "geld",
      "Bad putzen": "putzen",
      "Netzteil einbauen": "werkzeug",
      "Konzept fertigstellen": "arbeit",
      Irgendwas: "aufgabe",
    };
    for (const [title, symbol] of Object.entries(cases)) expect([title, symbolFor(title)]).toEqual([title, symbol]);
  });
});

describe("Besondere Tage", () => {
  it("zünden das Feuerwerk nur um den Jahreswechsel", () => {
    expect(isNewYear({ day: "2026-12-31", time: "17:59" })).toBe(false);
    expect(isNewYear({ day: "2026-12-31", time: "23:50" })).toBe(true);
    expect(isNewYear({ day: "2027-01-01", time: "00:10" })).toBe(true);
    expect(isNewYear({ day: "2027-01-01", time: "12:00" })).toBe(false);
    expect(isNewYear({ day: "2027-01-02", time: "00:10" })).toBe(false);
  });

  it("bekommen ihren eigenen Gruß", () => {
    expect(greetingFor({ day: "2027-01-01", time: "10:00" }, 3)).toBe("Frohes neues Jahr 2027!");
    expect(greetingFor({ day: "2027-01-07", time: "07:00" }, 3)).toBe("Guten Morgen!");
    expect(greetingFor({ day: "2027-01-07", time: "18:00" }, 1)).toContain("Eins noch");
  });
});
