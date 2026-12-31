import { describe, expect, it } from "vitest";

import { parseReceipts, parseUndo, type Undo } from "@/lib/zurueck";

describe("parseUndo", () => {
  it("nimmt jede Art an, die es gibt", () => {
    const all: Undo[] = [
      { was: "aufgabe", id: "a", title: "Steuer", day: "2027-01-07", time: null },
      { was: "aufgabe-weg", id: "a" },
      { was: "haushalt-offen", id: "a" },
      { was: "haushalt-termin", id: "a", due: "2027-01-07T11:00:00.000Z" },
      { was: "haushalt-zeit", id: "a", time: "10:00" },
      { was: "artikel", items: [{ name: "Milch", amount: "2 l" }], cart: false },
      { was: "artikel-weg", names: ["Milch"] },
      { was: "wagen", ids: ["a"], cart: true },
      { was: "routine", id: "a", active: false },
    ];
    for (const undo of all) expect(parseUndo(JSON.parse(JSON.stringify(undo)))).toEqual(undo);
  });

  it("lehnt Fremdes und Halbes ab", () => {
    for (const value of [
      null, "aufgabe", {}, { was: "alles-loeschen" }, { was: "aufgabe", id: "a" },
      { was: "aufgabe", id: "a", title: "x", day: "2027-02-30", time: null },
      { was: "artikel", items: [], cart: false }, { was: "artikel", items: [{ name: 3 }], cart: false },
      { was: "wagen", ids: "a", cart: true }, { was: "haushalt-termin", id: "a", due: "gestern" },
    ]) {
      expect(parseUndo(value)).toBeNull();
    }
  });
});

it("liest Quittungen und übergeht Kaputtes", () => {
  expect(parseReceipts(null)).toEqual([]);
  expect(parseReceipts("{")).toEqual([]);
  expect(parseReceipts('[{"text":"Milch","undo":{"was":"x"}},{"n":1},{"text":"Brot","undone":true}]')).toEqual([
    { text: "Milch" },
    { text: "Brot", undone: true },
  ]);
});
