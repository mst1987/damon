import { describe, expect, it } from "vitest";

import { ageOf, daysAgo, dayChoices, dayNames, sinceDay } from "@/lib/zeit";

describe("wie alt etwas ist", () => {
  const today = "2027-01-05";

  it("zählt ganze Tage, auch über Jahr und Zeitumstellung hinweg", () => {
    expect(daysAgo("2026-12-31", today)).toBe(5);
    expect(daysAgo("2027-01-07", today)).toBe(-2);
    expect(daysAgo("2027-03-27", "2027-03-29")).toBe(2);
  });

  it("sagt es so, wie man es sagt", () => {
    const said = (day: string) => sinceDay(day, today);
    expect(said("2027-01-05")).toBe("heute");
    expect(said("2027-01-04")).toBe("seit gestern");
    expect(said("2027-01-02")).toBe("seit 3 Tagen");
    expect(said("2026-12-23")).toBe("seit 13 Tagen");
    expect(said("2026-12-20")).toBe("seit 2 Wochen");
    expect(said("2026-10-05")).toBe("seit 3 Monaten");
  });

  it("kennt fünf Stufen für das Kalenderblatt", () => {
    expect(["2027-01-06", "2027-01-05", "2027-01-04", "2027-01-03", "2026-12-30", "2026-12-29"].map((day) => ageOf(day, today))).toEqual([
      "kommt", "heute", "gestern", "tage", "tage", "woche",
    ]);
  });
});

it("bietet die Tage an, die man meistens meint, ohne Doppelte", () => {
  expect(dayChoices("2027-01-05").map(({ label }) => label)).toEqual(["Heute", "Morgen", "Samstag", "Nächste Woche"]);
  expect(dayChoices("2027-01-08").map(({ label }) => label)).toEqual(["Heute", "Morgen", "Nächste Woche"]);
  expect(dayChoices("2027-01-10").map(({ label }) => label)).toEqual(["Heute", "Morgen"]);
});

it("nennt die Tage einer Routine, wie man sie sagt", () => {
  expect(["1234567", "12345", "67", "135", "3"].map(dayNames)).toEqual(["Jeden Tag", "Montag bis Freitag", "Am Wochenende", "Mo, Mi, Fr", "Mittwochs"]);
});
