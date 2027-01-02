import { readFileSync } from "node:fs";

import { beforeEach, describe, expect, it, vi } from "vitest";

import { BLOCK_COLORS } from "@/lib/arbeit-farben";
import { createDayDesk, dayTitle, spotOf, timedOf, type DayScene } from "@/wohnung/arbeitstisch";
import { SPOTS } from "@/wohnung/bewohner";

const off = new Set<string>(), element = () => ({ className: "", style: {} as Record<string, string>, before: vi.fn(), remove: vi.fn(), querySelectorAll: () => [], getBoundingClientRect: () => ({ left: 0, top: 0 }), classList: { toggle: (name: string, on: boolean) => void (on ? off.add(name) : off.delete(name)) } });
const scene = (more: Partial<DayScene> = {}): DayScene => ({
  head: { big: "25", unit: "Minuten", name: "Fokus", then: "Danach Reviews", rest: false }, rows: [{ kind: "focus", name: "Fokus", from: "09:00", to: "09:50", minutes: 50, state: "jetzt", tasks: [] }],
  set: true, works: true, doing: "tippt", say: null, asks: false, hear: () => false, ...more,
});
const ways = { done: vi.fn(), show: vi.fn(), week: vi.fn(), pass: vi.fn() };

describe("der Tisch zwischen Arbeitszimmer und Tagesplan", () => {
  beforeEach(() => { off.clear(); vi.stubGlobal("document", { createElement: element }); });
  const make = () => createDayDesk(element() as unknown as HTMLElement, { width: 390, height: 844, wide: false }, ways);

  it("meldet sich nur, wenn sich etwas geändert hat", () => {
    const desk = make(), show = vi.fn(); desk.desk.watch(show);
    desk.tells({ here: false }); expect(show).not.toHaveBeenCalled();
    desk.tells({ here: true }); desk.tells({ here: true }); expect(show).toHaveBeenCalledTimes(1);
    const tasks = [{ id: "a", title: "Notizen", time: "10:00", done: false }];
    desk.brings(tasks); desk.brings(tasks.map((one) => ({ ...one }))); expect(show).toHaveBeenCalledTimes(2);
  });
  it("legt den Plan nur hin, wenn es Zeiten gibt und niemand die Woche sehen will", () => {
    const desk = make(); expect(desk.plans).toBe(false); expect(desk.lies).toBe(true);
    desk.desk.lay(scene({ set: false })); expect(desk.plans).toBe(false); expect(desk.lies).toBe(false);
    desk.desk.lay(scene()); expect(desk.plans).toBe(true); expect(desk.lies).toBe(true);
    desk.tells({ week: true }); expect(desk.plans).toBe(false); expect(desk.lies).toBe(false);
  });
  it("malt die Wand nur neu, wenn ein Block wechselt, und nicht jede Minute", () => {
    const desk = make(); desk.desk.lay(scene()); const before = desk.wall;
    desk.desk.lay(scene({ head: { ...scene().head, big: "20" } })); expect(desk.wall).toBe(before);
    desk.desk.lay(scene({ rows: [{ ...scene().rows[0], state: "war" }] })); expect(desk.wall).not.toBe(before);
  });
  it("zeigt nach Feierabend an der Wand keinen Block", () => {
    const desk = make(); desk.desk.lay(scene({ works: false, doing: "weg", head: { name: "Feierabend", rest: true } })); expect(desk.wall.trim()).toBe("Feierabend");
  });
  it("öffnet jedes Mal wieder", () => { const desk = make(); desk.opens("tag"); desk.opens("tag"); expect(desk.view.asked).toEqual({ n: 2, page: "tag" }); });
  it("gibt den Satz aus dem Feld weiter, sobald jemand zuhört", () => { const desk = make(); expect(desk.hears("Morgen habe ich Urlaub")).toBe(false); desk.desk.lay(scene({ hear: () => true })); expect(desk.hears("Morgen habe ich Urlaub")).toBe(true); });
  it("liegt, wo nichts zu sehen ist, ganz unten", () => { expect(make().top).toBe(844); });
});

describe("was der Plan im Zimmer auslöst", () => {
  it("schickt Damon nur an Plätze, die es dort gibt, und nach Feierabend an keinen", () => {
    for (const doing of ["zeigt", "tippt", "steht", "liest", "isst", "spricht", "hoert", "ordnet", "haelt"] as const) expect(Object.keys(SPOTS.arbeit)).toContain(spotOf(doing));
    expect(spotOf("weg")).toBeNull();
  });
  it("nimmt von den Zetteln nur, was eine Uhrzeit hat", () => {
    const slip = { title: "x", time: undefined } as never as Parameters<typeof timedOf>[0][number];
    expect(timedOf([{ ...slip, id: "a" }, { ...slip, id: "b", time: "10:00" }])).toEqual([{ id: "b", title: "x", time: "10:00", done: false }]);
  });
  it("sagt oben nur, wann Schluss ist, und im Ruhezustand nicht einmal das", () => {
    expect(dayTitle(scene())).toEqual({ big: "", top: "Bis 9:50", low: "", spoken: "Arbeit bis 9:50" });
    expect(dayTitle(scene({ works: false }))).toEqual({ big: "", top: "Arbeit", low: "", spoken: "Arbeit" });
  });
  it("hat für jeden Block eine Farbe", () => { for (const color of Object.values(BLOCK_COLORS)) expect(color).toMatch(/^(#[0-9a-f]{6}|none)$/); });
});

describe("die Arbeit bleibt im Haus", () => {
  it("hält das Arbeitszimmer von jedem Weg zu Claude fern", () => {
    for (const file of ["lib/gespraech.ts", "lib/ideen.ts", "lib/mcp.ts", "lib/claude.ts"]) expect(readFileSync(`src/${file}`, "utf8"), file).not.toMatch(/arbeit-daten|arbeit-blick|arbeit-reden|loadWork|lib\/arbeit"/);
    for (const file of ["components/arbeit/zimmer.tsx", "components/arbeit/platz.tsx", "wohnung/arbeitstisch.ts"]) expect(readFileSync(`src/${file}`, "utf8"), file).not.toMatch(/strom|claude"|bridge/);
  });
  it("versteht im Arbeitszimmer erst den Arbeitstag und fragt nie Claude", () => {
    const code = readFileSync("src/wohnung/wohnung.ts", "utf8"); expect(code.indexOf("pult.hears(text)")).toBeGreaterThan(0); expect(code.indexOf("pult.hears(text)")).toBeLessThan(code.indexOf("void asks(text)")); expect(code).toMatch(/name !== "arbeit" && \/\\\?/);
  });
});
