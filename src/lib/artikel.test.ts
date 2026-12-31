import { describe, expect, it } from "vitest";

import { parseArticles } from "@/lib/artikel";

const read = (text: string) => parseArticles(text).map(({ name, amount }) => (amount ? `${name} | ${amount}` : name));

describe("parseArticles", () => {
  it("trennt an Komma, „und“ und Zeilen", () => {
    expect(read("milch, Brot und Eier")).toEqual(["Milch", "Brot", "Eier"]);
    expect(read("- Milch\n- Brot")).toEqual(["Milch", "Brot"]);
  });

  it("liest Mengen vor und hinter dem Artikel", () => {
    expect(read("6 Eier")).toEqual(["Eier | 6"]);
    expect(read("500g Hack, 1,5 l Milch")).toEqual(["Hack | 500 g", "Milch | 1,5 l"]);
    expect(read("Milch 2 Liter")).toEqual(["Milch | 2 l"]);
    expect(read("Tomaten (3 Dosen)")).toEqual(["Tomaten | 3 Dosen"]);
    expect(read("zwei Flaschen Wasser")).toEqual(["Wasser | 2 Flaschen"]);
    expect(read("2x Butter")).toEqual(["Butter | 2"]);
  });

  it("hält Namen zusammen, in denen eine Einheit oder Zahl nur vorkommt", () => {
    expect(read("Grießbrei")).toEqual(["Grießbrei"]);
    expect(read("Einweghandschuhe")).toEqual(["Einweghandschuhe"]);
    expect(read("Glasreiniger")).toEqual(["Glasreiniger"]);
    expect(read("5-Minuten-Terrine")).toEqual(["5-Minuten-Terrine"]);
  });

  it("nimmt Leeres nicht an", () => {
    expect(parseArticles(" , ")).toEqual([]);
  });
});
