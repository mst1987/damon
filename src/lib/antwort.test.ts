import { describe, expect, it } from "vitest";

import { parseAnswer, pieces } from "@/lib/antwort";

describe("parseAnswer", () => {
  it("trennt Absätze und Listen", () => {
    expect(parseAnswer("Klar.\nGeht los.\n\nZuerst:\n- Milch\n- Brot\n1. eins\n2. zwei\n\nFertig.")).toEqual([
      { kind: "absatz", text: "Klar.\nGeht los." },
      { kind: "absatz", text: "Zuerst:" },
      { kind: "liste", ordered: false, items: ["Milch", "Brot"] },
      { kind: "liste", ordered: true, items: ["eins", "zwei"] },
      { kind: "absatz", text: "Fertig." },
    ]);
  });

  it("holt Entwürfe heraus, auch wenn sie noch entstehen", () => {
    expect(parseAnswer("Hier:\n<entwurf>\nHallo Frau Müller,\n- danke\n</entwurf>\nPasst das?")).toEqual([
      { kind: "absatz", text: "Hier:" },
      { kind: "entwurf", text: "Hallo Frau Müller,\n- danke", open: false },
      { kind: "absatz", text: "Passt das?" },
    ]);
    expect(parseAnswer("Hier: <entwurf>Hallo")).toMatchObject([{ kind: "absatz" }, { text: "Hallo", open: true }]);
    expect(parseAnswer("Hier <entw")).toEqual([{ kind: "absatz", text: "Hier " }]);
  });
});

describe("pieces", () => {
  it("macht nur echte Adressen anklickbar", () => {
    expect(pieces("Siehe https://www.example.org/a.")).toEqual([
      { text: "Siehe " },
      { text: "example.org/a", href: "https://www.example.org/a" },
      { text: "." },
    ]);
    expect(pieces("[Öffnungszeiten](https://example.org) heute")[0]).toEqual({ text: "Öffnungszeiten", href: "https://example.org" });
    expect(pieces("[x](javascript:alert(1))").some(({ href }) => href)).toBe(false);
    expect(pieces("**Wichtig** und 3 * 4")).toEqual([{ text: "Wichtig und 3 * 4" }]);
  });
});
