import { existsSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { iconsOf, manifestFor, parseFigure, pushIcon } from "./figur";

describe("parseFigure", () => {
  it("kennt zwei Figuren und fällt sonst auf Damon zurück", () => {
    expect(parseFigure("ameise")).toBe("ameise");
    expect(["damon", "", null, undefined, "biene", 3].map(parseFigure)).toEqual(Array(6).fill("damon"));
  });
});

describe("App-Symbole", () => {
  it.each(["damon", "ameise"] as const)("sind für %s alle gezeichnet", (figure) => {
    const { icon, apple } = iconsOf(figure) as { icon: string; apple: string };
    const { icons, shortcuts } = manifestFor(figure);
    const paths = [icon, apple, pushIcon(figure), ...[...icons!, ...shortcuts!.flatMap((entry) => entry.icons!)].map(({ src }) => src)];
    for (const path of paths) expect(existsSync(`public${path}`), path).toBe(true);
  });

  it("unterscheiden sich je Figur, damit sie nicht im Zwischenspeicher hängen", () => {
    expect(pushIcon("damon")).not.toBe(pushIcon("ameise"));
  });
});
