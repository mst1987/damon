import { describe, expect, it } from "vitest";

import { GERICHTBILDER } from "@/components/gerichtbilder";
import { dishPicture } from "@/lib/gerichtbild";
import { BASICS } from "@/lib/gerichte";

describe("das Bild zum Gericht", () => {
  it("hat für jedes Gericht aus dem Vorrat ein eigenes", () => {
    const pictures = BASICS.map(({ title }) => dishPicture(title));
    expect(BASICS.filter((_, index) => pictures[index] === "teller").map(({ title }) => title)).toEqual([]);
    expect(pictures.filter((name, index) => pictures.indexOf(name) !== index)).toEqual([]);
    expect(pictures.every((name) => name in GERICHTBILDER)).toBe(true);
  });
  it.each([
    ["Lasagne", "lasagne"], ["Spinatlasagne", "lasagne-gemuese"], ["Spaghetti Bolognese", "nudeln-hack"], ["Hühnersuppe", "suppe"], ["Kürbissuppe", "suppe-orange"], ["Tomatensuppe mit Brot", "suppe-rot"], ["Kartoffelauflauf", "auflauf"], ["Griechischer Salat", "salat"],
    ["Lachsfilet mit Reis", "fisch"], ["Fischstäbchen und Püree", "fischstaebchen"], ["Cheeseburger", "burger"], ["Veggie-Burger mit Pommes", "burger"], ["Rotes Thai-Curry", "curry"], ["Currywurst", "wurst"], ["Pizza bestellen", "pizza"], ["Chili sin Carne", "eintopf"],
    ["Reibekuchen", "reibekuchen"], ["Spaghetti mit Pesto", "nudeln-gruen"], ["Spaghetti Carbonara", "nudeln-hell"], ["Spiegeleier mit Spinat", "spiegelei"], ["Abendbrot", "brot"], ["„Pizza“!", "pizza"],
    // So schreibt der Wochenplaner des Haushalts Basisgericht und Beilage.
    ["Bratkartoffeln mit Spiegelei, dazu Gurkensalat", "bratkartoffeln"], ["Kartoffelpüree mit Frikadellen, dazu Erbsen", "frikadellen"], ["Hähnchen-Wraps", "wrap-haehnchen"], ["Käsespätzle", "kaesespaetzle"],
  ])("erkennt %s", (title, picture) => expect(dishPicture(title)).toBe(picture));
  it.each(["Suppengrün", "Pizzabrötchen", "Kartoffelsalat", "Nudelsalat", "Obstsalat", "Reste", "Essen gehen", "Ratatouille", "Burgersoße", "Reis mit Fisch", "Kartoffeln mit Hering", "Leberwurst", "Gebratene Glasnudeln", "Gemüsepfanne", "Wurstgulaschtopf", "Bratkartoffeln mit Speck", "Flammkuchen mit Lachs", "Schupfnudeln mit Pilzen", "Gnocchi mit Salbei", "Tortellinisalat", ""])(
    "rät bei „%s“ nicht", (title) => expect(dishPicture(title)).toBe("teller"));
  it("lässt sich von der Beilage nicht täuschen", () => {
    expect(dishPicture("Schnitzel mit Salat")).toBe("schnitzel");
    expect(dishPicture("Schnitzel mit Bratkartoffeln und Ei")).toBe("schnitzel");
    expect(dishPicture("Salat mit Hähnchen")).toBe("salat");
    expect(dishPicture("Steak mit Pommes")).toBe("teller");
    expect(dishPicture("Dämpfkartoffeln mit Gurkensalat")).toBe("kartoffeln-gurkensalat");
    expect(dishPicture("Gemüsereis")).toBe("reispfanne");
  });
});
