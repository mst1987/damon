import { describe, expect, it } from "vitest";

import { shelves, wareFor } from "@/lib/ware";

describe("wareFor", () => {
  it("fällt nicht auf Wörter im Wort herein", () => {
    const expected: Record<string, string> = {
      Milch: "milch", Hafermilch: "hafermilch", Buttermilch: "milch", Milchreis: "reis", Sonnenmilch: "pumpe", Scheuermilch: "spray",
      Schweinefleisch: "fleisch", Weintrauben: "trauben", Weinessig: "oel", Rotwein: "wein",
      Rucola: "salat", Cola: "cola", Schokolade: "schokolade", Eisbergsalat: "salat", Eis: "eis", Eistee: "limo", Reis: "reis",
      Studentenfutter: "nuesse", Hundefutter: "tierfutter", Erdnussbutter: "glas", Butter: "butter", Muskatnuss: "gewuerz",
      Tomaten: "tomate", "Gehackte Tomaten": "konserve", Tomatensoße: "glas", Tomatenmark: "konserve",
      Kartoffelchips: "chips", Kartoffeln: "kartoffel", Salatgurke: "gurke", Gewürzgurken: "glas",
      Zitronen: "zitrone", Zitronenlimo: "limo", Limonen: "zitrone", Apfelsaft: "saft", Hustensaft: "tabletten", Apfelmus: "glas", Granatapfel: "orange",
      Glühbirnen: "lampe", Birnen: "birne", Blumenkohl: "brokkoli", Blumen: "blumen", Kaffeebohnen: "kaffee", "Kidneybohnen": "konserve",
      Spülmaschinentabs: "tabs", Spülmittel: "spueli", Klopapier: "papier", Mundwasser: "zahnpasta", Wassermelone: "orange", Wasser: "wasser",
      Leberkäse: "wurst", Frischkäse: "quark", Bergkäse: "kaese", Fischstäbchen: "fisch", Flammkuchen: "pizza", Hefezopf: "broetchen", Hefe: "gewuerz",
      Eier: "eier", "Bio-Eier": "eier", Hackfleisch: "fleisch", Olivenöl: "oel", Oliven: "glas", Wunderkerzen: "rakete", Kerzen: "kerze", Kölsch: "bier", Vollkornbrot: "brot",
    };
    expect(Object.fromEntries(Object.keys(expected).map((name) => [name, wareFor(name)]))).toEqual(expected);
  });

  it("nimmt sonst das Fach, und zuletzt die Tasche", () => {
    expect(wareFor("Xyz", "Kühlregal")).toBe("quark");
    expect(wareFor("Xyz")).toBe("tasche");
  });
});

it("ordnet die Fächer wie im Laden", () => {
  const article = (name: string, category: string) => ({ id: name, name, amount: null, category, since: null });
  const found = shelves([article("a", "Drogerie"), article("b", "Obst & Gemüse"), article("c", "Baumarkt"), article("d", "Drogerie")]);
  expect(found.map(({ name, articles }) => [name, articles.length])).toEqual([["Obst & Gemüse", 1], ["Drogerie", 2], ["Baumarkt", 1]]);
});
