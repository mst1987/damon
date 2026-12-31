import { describe, expect, it } from "vitest";

import { habits, isDue } from "@/lib/gewohnheit";

const buy = (name: string, ...days: string[]) => days.map((day) => ({ name, amount: null, day }));

describe("habits", () => {
  it("setzt das Fälligste nach vorn und lässt weg, was auf der Liste steht", () => {
    const found = habits(
      [
        ...buy("Kaffee", "2027-01-01", "2027-01-15"),
        ...buy("Milch", "2027-01-10", "2027-01-14", "2027-01-18"),
        ...buy("Brot", "2027-01-10", "2027-01-20"),
        ...buy("Sekt", "2026-12-31"),
      ],
      [{ name: "brot" }],
      "2027-01-24"
    );
    expect(found.map(({ name, every, since }) => [name, every, since])).toEqual([
      ["Milch", 4, 6],
      ["Kaffee", 14, 9],
    ]);
    expect(found.map(isDue)).toEqual([true, false]);
  });

  it("zählt mehrere Zettel an einem Tag nur einmal", () => {
    expect(habits(buy("Milch", "2027-01-10", "2027-01-10"), [], "2027-01-12")).toEqual([]);
  });
});
