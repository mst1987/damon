import { describe, expect, it } from "vitest";

import { symbolFor } from "@/lib/symbol";

const expectAll = (cases: Record<string, string>) => {
  for (const [title, symbol] of Object.entries(cases)) expect([title, symbolFor(title)]).toEqual([title, symbol]);
};

describe("symbolFor", () => {
  it("nimmt das Naheliegende", () => {
    expectAll({
      "Müll rausbringen": "muell",
      "Müllermilch kaufen": "einkauf",
      "Tierarzt anrufen": "pfote",
      "Zahnarzt anrufen": "arzt",
      "Mama anrufen": "telefon",
      "Rechnung prüfen": "geld",
      "Netzteil einbauen": "werkzeug",
      "Konzept fertigstellen": "arbeit",
      Irgendwas: "aufgabe",
    });
  });

  it("erkennt, was im Haushalt ansteht, an mehr als einem Putzeimer", () => {
    expectAll({
      "Arielle: Staubsaugen": "saugen",
      "Arielle: Putzen": "putzen",
      "Abflusssieb-Check": "abfluss",
      "Brötchen holen": "broetchen",
      "Pfandflaschen-Check": "pfand",
      "Kaffeeflecken-Check": "fleck",
      "Fettspritzer-Check": "herd",
      "Papiermüll-Check": "papier",
      "Glasmüll-Check": "glas",
      "Altglas wegbringen": "glas",
      "Paket abholen": "paket",
      "Bad putzen": "bad",
      "Fenster putzen": "fenster",
      "Betten beziehen": "bett",
      "Heizung entlüften": "heizung",
    });
  });

  it("lässt sich von Wortteilen nicht täuschen", () => {
    expectAll({ "Steuer bezahlen": "geld", "Vorsicht beim Siebdruck": "aufgabe", "Mit dem Rad zum Baden": "aufgabe" });
  });
});
