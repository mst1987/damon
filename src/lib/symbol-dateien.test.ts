import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { HORN, PLATE, SCREEN } from "@/components/kopf";

/** Die Symbole sind fertige Dateien. Ob sie noch zu Damons Kopf passen, sieht man ihnen sonst nicht an. */
describe("App-Symbole", () => {
  const icon = readFileSync("public/icon.svg", "utf8");

  it("zeigen denselben Kopf wie die App (sonst: node scripts/symbole.mjs)", () => {
    for (const line of [HORN, PLATE, SCREEN]) expect(icon).toContain(line);
  });

  it("haben eine Adresse, die sich mit dem Bild ändert, sonst bleibt auf dem Startbildschirm das alte", () => {
    const print = createHash("sha256").update(icon).digest("hex").slice(0, 8);
    const sources = [...readFileSync("public/manifest.webmanifest", "utf8").matchAll(/"src": "([^"]+)"/g)].map(([, src]) => src);
    expect(sources.length).toBeGreaterThan(2);
    for (const src of sources) expect(src).toMatch(new RegExp(`^/icons/[\\w-]+\\.png\\?v=${print}$`));
  });
});
