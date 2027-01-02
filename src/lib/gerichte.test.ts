import { describe, expect, it } from "vitest";

import { addAmounts, BASICS, ingredient, kindOf, placeFor, scaleAmount } from "@/lib/gerichte";

describe("der Vorrat an Gerichten", () => {
  it("ist groß, einfach und vollständig", () => {
    expect(BASICS.length).toBeGreaterThanOrEqual(40);
    expect(new Set(BASICS.map(({ title }) => title)).size).toBe(BASICS.length);
    expect(BASICS.map(({ title }) => title)).toEqual(expect.arrayContaining(["Schupfnudeln mit Sauerkraut", "Kartoffeln mit Gurkensalat"]));
    for (const { title, minutes, ingredients, steps } of BASICS) {
      expect(ingredients.filter(({ pantry, optional }) => !pantry && !optional).length, title).toBeLessThanOrEqual(6);
      expect(steps.length, title).toBeGreaterThanOrEqual(3);
      expect(steps.length, title).toBeLessThanOrEqual(4);
      expect(steps.every((step) => step.length <= 125 && /[.?]$/.test(step)), title).toBe(true);
      expect(minutes).toBeLessThanOrEqual(70);
    }
    // „Meist unter 30 Minuten“.
    expect(BASICS.filter(({ minutes }) => minutes! <= 30).length).toBeGreaterThan(BASICS.length / 2);
  });
  it("trennt Menge und Name und kennt Vorrat und Weglassbares", () => {
    expect(BASICS.flatMap(({ ingredients }) => ingredients).filter(({ name }) => /[\d*~]/.test(name) || /^(g|ml|l|EL|Dose|Becher|Glas|Zehe)\b/.test(name))).toEqual([]);
    expect(ingredient("250 g Quark")).toEqual({ name: "Quark", amount: "250 g", pantry: false, optional: false });
    expect(ingredient("~*Oregano")).toEqual({ name: "Oregano", amount: null, pantry: true, optional: true });
    expect(ingredient("2 Karotten")).toMatchObject({ name: "Karotten", amount: "2" });
    expect(ingredient("1 Glas Pesto")).toMatchObject({ name: "Pesto", amount: "1 Glas" });
  });
  it("kennt zu jedem, woraus es besteht", () => {
    expect(BASICS.filter(({ title }) => kindOf(title) === null).map(({ title }) => title)).toEqual([]);
    expect(kindOf("Schupfnudeln mit Sauerkraut")).toBe("kartoffel");
  });
  it("weiß, wo man es sucht", () => {
    expect(["Thunfisch", "Gehackte Tomaten", "Saure Sahne", "Spätzle", "Salatgurke", "Mehl", "Lauch"].map(placeFor)).toEqual(["vorrat", "vorrat", "kuehl", "kuehl", "gemuese", "vorrat", "gemuese"]);
  });
});

describe("Mengen", () => {
  it("rechnet um, was eine Zahl ist", () => {
    expect(scaleAmount("250 g", 2)).toBe("500 g");
    expect(scaleAmount("600 g", 2)).toBe("1,2 kg");
    expect(scaleAmount("1 Dose", 2)).toBe("2 Dosen");
    expect(scaleAmount("1 Dose", 0.5)).toBe("½ Dose");
    expect(scaleAmount("3", 0.5)).toBe("1½");
    expect(scaleAmount("1 l", 0.5)).toBe("500 ml");
    expect(scaleAmount("½ Bund", 2)).toBe("1 Bund");
    expect(scaleAmount("1/2 TL", 2)).toBe("1 TL");
    expect(scaleAmount("etwas", 2)).toBe("etwas");
    expect(scaleAmount("2-3", 2)).toBe("2-3");
    expect(scaleAmount(null, 2)).toBeNull();
  });
  it("zählt zusammen, wo das geht", () => {
    expect(addAmounts(["500 g", "1 kg"])).toBe("1,5 kg");
    expect(addAmounts(["500 ml", "500 ml"])).toBe("1 l");
    expect(addAmounts(["1 Dose", "2 Dosen", null])).toBe("3 Dosen");
    expect(addAmounts(["2", "1"])).toBe("3");
    expect(addAmounts(["1 Packung", "200 g"])).toBe("1 Packung + 200 g");
    expect(addAmounts(["etwas", "etwas"])).toBe("etwas");
    expect(addAmounts([null, null])).toBeNull();
  });
});
