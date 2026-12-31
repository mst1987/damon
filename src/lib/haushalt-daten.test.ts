import { describe, expect, it } from "vitest";

import { parseHousehold } from "@/lib/haushalt-daten";

describe("parseHousehold", () => {
  it("übernimmt die Antwort der Schnittstelle", () => {
    expect(
      parseHousehold({
        tag: "2027-01-07",
        aufgaben: [
          { id: "a", titel: "Müll", faellig: "2027-01-07", uhrzeit: "18:30", wiederkehrend: true },
        ],
        einkauf: [{ name: "Milch", menge: "2 l" }],
        essen: "Lasagne",
      })
    ).toEqual({
      tasks: [
        { id: "a", source: "haushalt", title: "Müll", day: "2027-01-07", time: "18:30", routine: true },
      ],
      shopping: ["Milch"],
      meal: "Lasagne",
    });
  });

  it("lässt Unbrauchbares weg und lehnt Fremdes ab", () => {
    expect(parseHousehold({ aufgaben: [{ id: 1 }, null], einkauf: [{}], essen: 3 })).toEqual({
      tasks: [],
      shopping: [],
      meal: null,
    });
    expect(parseHousehold({ fehler: "nein" })).toBeNull();
    expect(parseHousehold(null)).toBeNull();
  });
});
