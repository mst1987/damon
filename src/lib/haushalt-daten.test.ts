import { describe, expect, it } from "vitest";

import { parseHistory, parseHousehold } from "@/lib/haushalt-daten";

describe("parseHousehold", () => {
  it("übernimmt die Antwort der Schnittstelle", () => {
    const data = parseHousehold({
      tag: "2027-01-07",
      aufgaben: [{ id: "a", titel: "Müll", faellig: "2027-01-07", uhrzeit: "18:30", wiederkehrend: true, erinnert: true }],
      erledigt: [{ id: "b", titel: "Bad", uhrzeit: null, wiederkehrend: false }],
      demnaechst: [{ id: "c", titel: "Blumen", faellig: "2027-01-09", uhrzeit: null, wiederkehrend: true }],
      einkauf: [{ id: "m", name: "Milch", menge: "2 l", kategorie: "Kühlregal", seit: "2027-01-04" }],
      imWagen: [{ id: "n", name: "Brot", menge: null, kategorie: "Trocken & Vorrat", seit: "neulich" }],
      essen: "Lasagne",
      essensplan: [{ tag: "2027-01-07", titel: "Lasagne" }],
    })!;
    expect(data.tasks).toEqual([
      { id: "a", source: "haushalt", title: "Müll", day: "2027-01-07", time: "18:30", routine: true, notified: true },
    ]);
    expect(data.done).toMatchObject([{ id: "b", day: "2027-01-07" }]);
    expect(data.upcoming).toMatchObject([{ title: "Blumen", day: "2027-01-09" }]);
    expect(data.shopping).toEqual([{ id: "m", name: "Milch", amount: "2 l", category: "Kühlregal", since: "2027-01-04" }]);
    expect(data.cart).toMatchObject([{ id: "n", name: "Brot", amount: null, since: null }]);
    expect(data).toMatchObject({ meal: "Lasagne", meals: [{ day: "2027-01-07", title: "Lasagne" }] });
  });

  it("versteht auch einen älteren Haushaltshilfer, der Artikel ohne Kennung und Datum nennt", () => {
    const data = parseHousehold({ aufgaben: [], einkauf: [{ name: "Milch", menge: null }], essen: null });
    expect(data).toMatchObject({ shopping: [{ id: null, name: "Milch", category: "Sonstiges", since: null }], cart: [], done: [], upcoming: [] });
  });

  it("lässt Unbrauchbares weg und lehnt Fremdes ab", () => {
    expect(
      parseHousehold({ aufgaben: [{ id: 1 }, null], einkauf: [{}], essen: 3, demnaechst: [{ id: "x", titel: "ohne Tag" }], essensplan: "x" })
    ).toEqual({ tasks: [], done: [], upcoming: [], shopping: [], cart: [], meal: null, meals: [] });
    expect(parseHousehold({ fehler: "nein" })).toBeNull();
    expect(parseHousehold(null)).toBeNull();
  });
});

it("liest den Verlauf und verträgt sein Fehlen", () => {
  expect(parseHistory({ erledigt: [{ tag: "2027-01-07", titel: "Müll" }, { tag: "gestern", titel: "x" }] })).toEqual([
    { day: "2027-01-07", title: "Müll" },
  ]);
  expect(parseHistory(null)).toEqual([]);
});
