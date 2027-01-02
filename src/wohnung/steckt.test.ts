import { describe, expect, it } from "vitest";

import { around, stuckAt, stuckNow, type Limb } from "@/test/steckt";
import { Resident, SIZE, SPOTS } from "@/wohnung/bewohner";
import type { SpotName } from "@/wohnung/tagesablauf";
import type { RoomName } from "@/wohnung/vertrag";

/**
 * Nichts an ihm geht durch ein Möbel: nicht, während er dort ist, nicht beim
 * Aufstehen und Weggehen, nicht beim Wiederkommen und Hinsetzen. Jeder Platz in
 * `SPOTS` ist von selbst dabei. Steckt etwas zu tief, sagt die Meldung, was er da
 * gerade tut und wo das Möbel steht; meist hilft eine andere Stelle in `from`
 * oder, wenn er sich von der Seite setzen muss, `perch`.
 *
 * So tief darf es höchstens sein, in Einheiten der Figur (er ist 200 hoch): Ein
 * Polster gibt nach, und ein Ärmel auch. Wer ganz durch ein Brett hindurch ist,
 * hat sechs, das ist also immer zu viel.
 */
const SOFT = 5;
/** Was tiefer sein darf, und warum. Wird ein Platz besser, kommt er hier heraus; kommt etwas dazu, gehört erst der Platz verbessert. */
const KNOWN: Readonly<Record<string, Partial<Record<Limb, number>>>> = {
  // Beim Absteigen vom Tritt wischt der Schweif über die Kante der Arbeitsplatte, und die Hand hebt sich erst im Drehen darüber.
  "kueche.herd": { Schweif: 6.5, Hand: 6 },
  // Beim Aufsetzen schwingen die Fersen dicht an der weichen Kante herunter.
  "heute.nickerchen": { Schuh: 6.5 },
  // Er dreht sich auf dem Stuhl, und der Schweif streift dabei die Lehne.
  "gaming.platz": { Schweif: 6.5 },
  // Beim Hinaufsteigen kommt die Schuhspitze an die Kante des Tritts.
  "post.platz": { Schuh: 6.5 },
};
const ALL = (Object.keys(SPOTS) as RoomName[]).flatMap((room) => (Object.keys(SPOTS[room]) as SpotName[]).map((name) => [room, name] as const));

describe("Damon und die Möbel", () => {
  it.each(ALL)("%s.%s: nichts an ihm steckt im Möbel", (room, name) => {
    const most = KNOWN[`${room}.${name}`] ?? {}, deep = stuckAt(room, name).filter((one) => one.deep > (most[one.limb] ?? SOFT));
    expect(deep.map(({ limb, deep: far, when, part }) => `${limb} steckt ${far.toFixed(1)} tief, er ${when}, Möbel bei ${part}`)).toEqual([]);
  });

  it("merkt es, wenn er mitten im Möbel steht", () => {
    const damon = new Resident(); damon.put("heute", "sofa"); const parts = around("heute", damon.at.map((value) => value / SIZE) as [number, number, number]), before = Math.max(0, ...stuckNow(damon, parts).map(({ deep }) => deep));
    damon.at[2] -= 0.3; expect(before).toBeLessThan(SOFT); expect(Math.max(...stuckNow(damon, parts).map(({ deep }) => deep))).toBeGreaterThan(SOFT);
  });

  it("nimmt nur Plätze aus, die es gibt", () => { expect(Object.keys(KNOWN).filter((key) => !ALL.some(([room, name]) => key === `${room}.${name}`))).toEqual([]); });
});
