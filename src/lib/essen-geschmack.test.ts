import { describe, expect, it } from "vitest";

import { avoidedAs, fits, isLeftOut, learn, learnedText, unlearn, withoutText, type Avoided } from "@/lib/essen-geschmack";
import { BASICS } from "@/lib/gerichte";

const dish = (title: string) => BASICS.find((one) => one.title === title)!;
const no = (...names: string[]): Avoided[] => names.map((name) => ({ name, strict: false }));
const never = (...names: string[]): Avoided[] => names.map((name) => ({ name, strict: true }));
const left = (avoid: readonly Avoided[]) => BASICS.filter((one) => fits(one, avoid).because === null);

describe("vertragen wir nicht", () => {
  it("geht auch nicht „ohne“, und auch nicht, wenn es nur in einem Schritt vorkommt", () => {
    expect(fits(dish("Gemüse-Omelett"), never("Champignons")).because?.strict).toBe(true);
    const own = { title: "Omas Auflauf", ingredients: [{ name: "Kartoffeln", amount: null, pantry: false, optional: false }], own: true };
    expect(fits({ ...own, steps: ["Mit gehackten Walnüssen bestreuen."] }, never("Nüsse")).because).not.toBeNull();
    expect(fits({ ...own, steps: ["Mit Muskatnuss würzen."] }, never("Nüsse")).because).toBeNull();
  });
  it("schliesst aus, wovon niemand weiss, was drin ist", () => {
    const unknown = { title: "Tante Helgas Topf", ingredients: [], own: true, steps: [] };
    expect(fits(unknown, never("Nüsse")).because).not.toBeNull();
    expect(fits(unknown, no("Nüsse")).because).toBeNull();
  });
});

describe("essen wir nicht", () => {
  it("gilt auch, wenn es nur als Zutat drin ist", () => {
    expect(fits(dish("Ofengemüse mit Feta"), no("Zucchini")).because?.name).toBe("Zucchini");
    expect(fits(dish("Spaghetti Bolognese"), no("Hackfleisch")).because).not.toBeNull();
    expect(fits(dish("Pfannkuchen"), no("Zucchini"))).toEqual({ because: null, without: [] });
  });
  it("lässt weg, was sich weglassen lässt, und sagt es dazu", () => {
    const fit = fits(dish("Gemüse-Omelett"), no("Pilze"));
    expect(fit).toEqual({ because: null, without: ["Champignons"] });
    expect(withoutText(fit.without)).toBe("ohne Champignons");
    expect(isLeftOut("ohne Champignons und Schnittlauch", "Schnittlauch")).toBe(true);
    expect(isLeftOut("ohne Champignons", "Eier")).toBe(false);
    expect(isLeftOut(null, "Eier")).toBe(false);
  });
  it("bietet bei „vertragen wir nicht“ auch keine Fassung ohne an", () => {
    expect(fits(dish("Gemüse-Omelett"), never("Pilze")).because?.name).toBe("Pilze");
  });
  it("versteht Oberbegriffe", () => {
    const meatless = left(no("Fleisch"));
    expect(meatless.length).toBeGreaterThan(20);
    expect(meatless.some(({ ingredients }) => ingredients.some(({ name, optional }) => !optional && /Hack|Schinken|Hähnchen|Würst|Maultaschen/.test(name)))).toBe(false);
    expect(fits(dish("Schupfnudeln mit Sauerkraut"), no("Fleisch"))).toEqual({ because: null, without: ["Speckwürfel"] });
    expect(fits(dish("Wrap mit Thunfisch"), no("Fisch")).because).not.toBeNull();
    expect(fits(dish("Nudeln mit Pesto und Tomaten"), never("Nüsse")).because).not.toBeNull();
    expect(left(no("Käse")).some(({ title }) => /Käse|Lasagne|Feta/.test(title))).toBe(false);
  });
  it("trifft nicht, was nur ähnlich klingt", () => {
    expect(fits(dish("Gemüsecurry mit Reis"), no("Milch")).because).toBeNull();
    expect(fits(dish("Kartoffelgratin"), no("Nüsse")).because).toBeNull();
    expect(fits(dish("Bratkartoffeln mit Spiegelei"), no("Eis")).because).toBeNull();
    expect(fits(dish("Bratkartoffeln mit Spiegelei"), no("Ei")).because).not.toBeNull();
    expect(fits(dish("Kartoffeln mit Kräuterquark"), no("Apfel")).because).toBeNull();
  });
  it("nimmt auch ganze Gerichte und mehrere Wörter", () => {
    expect(fits(dish("Lasagne"), no("Lasagne")).because).not.toBeNull();
    expect(fits(dish("Gnocchi in Tomatensoße mit Mozzarella"), no("Gnocchi selbstgemacht")).because).toBeNull();
    expect(fits(dish("Spaghetti mit Tomatensoße"), no("Gehackte Tomaten")).because).not.toBeNull();
    expect(fits(dish("Bauernsalat mit Brot"), no("Gehackte Tomaten")).because).toBeNull();
  });
  it("bleibt eine Liste ohne Doppeltes, die man ändern kann", () => {
    const one = learn(learn([], "pilze", false), "Pilz", true);
    expect(one).toEqual([{ name: "Pilze", strict: true }]);
    expect(learn(one, "Pilze", false)).toEqual(one);
    expect(avoidedAs(one, "Pilzen")).toEqual(one[0]);
    expect(unlearn(one, "Pilze")).toEqual([]);
    expect(learnedText(["pilze"], false)).toBe("Gemerkt: Pilze schlage ich nicht mehr vor.");
    expect(learnedText(["Nüsse"], true)).toContain("Was in Fertigem steckt, sehe ich nicht.");
  });
});
