import { describe, expect, it } from "vitest";

import { carnival, clockChange, easterOf, fitsDay, holiday, isDayOff, nextShopDay, shopsOpen } from "@/lib/kalender";

describe("Feiertage", () => {
  it("rechnet Ostern aus", () => {
    expect([2024, 2025, 2026, 2027, 2028, 2038].map(easterOf)).toEqual([
      "2024-03-31", "2025-04-20", "2026-04-05", "2027-03-28", "2028-04-16", "2038-04-25",
    ]);
  });

  it("kennt die festen und die beweglichen Tage in NRW", () => {
    expect(holiday("2027-01-01")).toBe("Neujahr");
    expect(holiday("2027-03-26")).toBe("Karfreitag");
    expect(holiday("2027-05-06")).toBe("Christi Himmelfahrt");
    expect(holiday("2027-05-27")).toBe("Fronleichnam");
    expect(holiday("2027-11-01")).toBe("Allerheiligen");
    // Heilige Drei Könige ist hier keiner.
    expect(holiday("2027-01-06")).toBeNull();
  });

  it("weiss, wann in Köln Karneval ist", () => {
    expect(carnival("2027-02-04")).toBe("Weiberfastnacht");
    expect(carnival("2027-02-08")).toBe("Rosenmontag");
    expect(carnival("2027-02-09")).toBeNull();
  });
});

describe("Läden", () => {
  it("haben sonntags und an Feiertagen zu", () => {
    expect(shopsOpen("2027-01-01")).toBe(false);
    expect(shopsOpen("2027-01-02")).toBe(true);
    expect(shopsOpen("2027-01-03")).toBe(false);
  });

  it("machen nach Karfreitag samstags auf und nach Ostersonntag erst dienstags", () => {
    expect(nextShopDay("2027-03-26")).toBe("2027-03-27");
    expect(nextShopDay("2027-03-27")).toBe("2027-03-30");
  });
});

it("weiss, was an Feiertagen nicht geht", () => {
  const today = ["Altglas wegbringen", "Rasen mähen", "Zahnarzt anrufen", "Bad putzen", "Müll rausbringen"];
  expect(today.filter((title) => fitsDay(title, "2027-01-01"))).toEqual(["Bad putzen", "Müll rausbringen"]);
  expect(today.every((title) => fitsDay(title, "2027-01-04"))).toBe(true);
});

it("unterscheidet freie Tage von Werktagen", () => {
  expect(["2027-01-01", "2027-01-02", "2027-01-04"].map(isDayOff)).toEqual([true, true, false]);
});

it("sagt am Samstag, dass nachts die Uhr umgestellt wird", () => {
  expect(clockChange("2027-03-27")).toBe("vor");
  expect(clockChange("2027-10-30")).toBe("zurück");
  expect(clockChange("2027-03-20")).toBeNull();
  expect(clockChange("2027-08-28")).toBeNull();
});
