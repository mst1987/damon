import { describe, expect, it } from "vitest";

import { besideOf } from "@/wohnung/rede";

describe("Neben welcher Seite des Kopfs die Blase steht", () => {
  const mouth = { x: 600, y: 400, top: 300, half: 60 }, size = [300, 120] as const, room = { width: 1400 };
  it("bleibt auf ihrer Seite, solange dort Platz ist", () => { expect(besideOf(mouth, size, room, 1)).toMatchObject({ side: 1, x: 692 }); expect(besideOf(mouth, size, room, -1)).toMatchObject({ side: -1, x: 208 }); });
  it("wechselt am Rand, und ist nirgends Platz, steht sie darüber", () => { expect(besideOf({ ...mouth, x: 1200 }, size, room, 1)?.side).toBe(-1); expect(besideOf({ ...mouth, x: 190 }, size, { width: 400 }, 1)).toBeNull(); });
  it("stellt sich nicht vor den Fernseher", () => {
    const free = { l: 800, r: 930, t: 330, b: 420 }; expect(besideOf(mouth, size, { ...room, free }, 1)?.side).toBe(-1);
    expect(besideOf(mouth, size, { ...room, free: { ...free, t: 600, b: 700 } }, 1)?.side).toBe(1); expect(besideOf({ ...mouth, x: 300 }, size, { ...room, free: { ...free, l: 500 } }, 1)).toBeNull();
  });
});
