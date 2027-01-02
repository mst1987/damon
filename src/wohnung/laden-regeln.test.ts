import { describe, expect, it } from "vitest";

import { asksBack, asksDone, asksWhere, departments, headline, leftAt, nextStop, PER_STOP, seam, split, stopsOf, welcome, type Stop } from "@/wohnung/laden-regeln";
import type { Slip } from "@/wohnung/vertrag";

const good = (name: string, shelf?: string, done = false): Slip => ({ id: `ware:${name}`, title: name, head: "", note: "", picture: { kind: "ware", name: "tasche" }, tone: "#fff", day: null, time: null, done, late: false, routine: false, can: [done ? "reopen" : "done", "remove"], ...(shelf !== undefined && { shelf }) });
const SHELVES = ["Obst & Gemüse", "Kühlregal", "Getränke", "Sonstiges"];
const many = (count: number, shelf: string) => Array.from({ length: count }, (_, n) => good(`${shelf} ${n}`, shelf));
const ids = (slips: readonly Slip[]) => new Set(slips.map(({ id }) => id));
const names = (stops: readonly Stop[]) => stops.map(({ places }) => places.map((id) => id?.replace("ware:", "") ?? null));

describe("seam", () => {
  it("trennt am Bindestrich oder dort, wo zwei Wörter zusammenstossen", () => {
    expect(["Haferflocken", "Spülmaschinentabs", "Gartenhandschuhe", "Bio-Zitronen", "Tomatensoße"].map(seam)).toEqual([["Hafer-", "flocken"], ["Spülmaschinen-", "tabs"], ["Garten-", "handschuhe"], ["Bio-", "Zitronen"], ["Tomaten-", "soße"]]);
  });
  it("lässt ganz, was es nicht kennt oder was nur ein Wort ist", () => {
    expect(["Milch", "Mascarpone", "Eibrot", "E-"].map(seam)).toEqual([["Milch", ""], ["Mascarpone", ""], ["Eibrot", ""], ["E-", ""]]);
  });
});

describe("split", () => {
  it("teilt gleichmässig, nie eins allein", () => {
    expect([1, 4, 5, 9, 12].map((count) => split(Array(count).fill(0)).map((part) => part.length))).toEqual([[1], [4], [3, 2], [3, 3, 3], [4, 4, 4]]);
    expect(split([])).toEqual([]);
  });
});

describe("stopsOf", () => {
  it("macht aus jeder Abteilung einen Halt, in der Reihenfolge des Ladens", () => {
    const stops = stopsOf({ open: [good("Wasser", "Getränke"), good("Milch", "Kühlregal"), good("Apfel", "Obst & Gemüse")], cart: [], shelves: SHELVES });
    expect(stops.map(({ shelf }) => shelf)).toEqual(["Obst & Gemüse", "Kühlregal", "Getränke"]);
  });
  it("verteilt dreissig Sachen so, dass alle gross genug bleiben und keine fehlt", () => {
    const open = [...many(11, "Obst & Gemüse"), ...many(9, "Kühlregal"), ...many(6, "Getränke"), ...many(4, "Sonstiges")], stops = stopsOf({ open, cart: [], shelves: SHELVES });
    expect(stops.every(({ places }) => places.length >= 2 && places.length <= PER_STOP)).toBe(true);
    expect(stops.flatMap(({ places }) => places)).toEqual(open.map(({ id }) => id));
    expect(new Set(stops.map(({ key }) => key)).size).toBe(stops.length);
  });
  it("stellt Waren ohne Abteilung ans Ende, zu „Sonstiges“", () => {
    expect(stopsOf({ open: [good("Ding"), good("Apfel", "Obst & Gemüse"), good("Leer", " ")], cart: [], shelves: SHELVES }).map(({ shelf, places }) => [shelf, places.length])).toEqual([["Obst & Gemüse", 1], ["Sonstiges", 2]]);
  });
  it("lässt jeder Sache ihren Platz, auch wenn sie im Wagen liegt", () => {
    const list = many(3, "Kühlregal"), before = stopsOf({ open: list, cart: [], shelves: SHELVES });
    expect(stopsOf({ open: [list[1]], cart: [list[0], list[2]], shelves: SHELVES }, before)).toEqual(before);
  });
  it("füllt erst die Lücken, macht dann einen Halt dahinter auf und rührt sonst nichts an", () => {
    const list = many(3, "Kühlregal"), before = stopsOf({ open: [...list, good("Wasser", "Getränke")], cart: [], shelves: SHELVES });
    const after = stopsOf({ open: [list[0], list[2], good("Sahne", "Kühlregal"), good("Quark", "Kühlregal"), good("Butter", "Kühlregal"), good("Wasser", "Getränke")], cart: [], shelves: SHELVES }, before);
    expect(names(after)).toEqual([["Kühlregal 0", "Sahne", "Kühlregal 2", "Quark"], ["Butter"], ["Wasser"]]);
    expect(after[0].key).toBe(before[0].key); expect(after[2].key).toBe(before[1].key); expect(after[1].key).not.toBe(after[0].key);
  });
  it("schiebt eine neue Abteilung an ihre Stelle", () => {
    const apple = good("Apfel", "Obst & Gemüse"), water = good("Wasser", "Getränke"), before = stopsOf({ open: [apple, water], cart: [], shelves: SHELVES });
    expect(stopsOf({ open: [apple, water, good("Milch", "Kühlregal")], cart: [], shelves: SHELVES }, before).map(({ shelf }) => shelf)).toEqual(["Obst & Gemüse", "Kühlregal", "Getränke"]);
  });
  it("nimmt Gekauftes heraus, und wo nichts mehr steht, hält man nicht mehr", () => {
    const apple = good("Apfel", "Obst & Gemüse"), before = stopsOf({ open: [apple, good("Milch", "Kühlregal")], cart: [], shelves: SHELVES });
    expect(stopsOf({ open: [apple], cart: [], shelves: SHELVES }, before)).toEqual([before[0]]);
  });
  it("gibt auch dem einen Platz, was vor dem Losgehen schon im Wagen lag und wieder heraus kommt", () => {
    const bread = good("Brot", "Sonstiges", true), before = stopsOf({ open: [good("Apfel", "Obst & Gemüse")], cart: [bread], shelves: SHELVES });
    expect(before).toHaveLength(1);
    expect(stopsOf({ open: [good("Apfel", "Obst & Gemüse"), { ...bread, done: false }], cart: [], shelves: SHELVES }, before).map(({ shelf }) => shelf)).toEqual(["Obst & Gemüse", "Sonstiges"]);
  });
});

describe("nextStop", () => {
  const list = [good("Apfel", "Obst & Gemüse"), good("Milch", "Kühlregal"), good("Wasser", "Getränke")], stops = stopsOf({ open: list, cart: [], shelves: SHELVES });
  it("geht nach vorn und fängt am Ende von vorne an", () => {
    expect(nextStop(stops, ids(list), 0)).toBe(1);
    expect(nextStop(stops, ids([list[2]]), 0)).toBe(2);
    expect(nextStop(stops, ids([list[0]]), 2)).toBe(0);
  });
  it("findet auch den Halt, an dem man steht, und sonst nichts", () => {
    expect(nextStop(stops, ids([list[1]]), 1)).toBe(1);
    expect(nextStop(stops, new Set(), 1)).toBeNull();
    expect(nextStop([], new Set(), 0)).toBeNull();
  });
  it("zählt nur, was noch fehlt", () => {
    expect(leftAt(stops[0], ids(list))).toBe(1);
    expect(leftAt(stops[0], new Set())).toBe(0);
    expect(leftAt(undefined, ids(list))).toBe(0);
  });
});

describe("was er sagt", () => {
  const five = many(5, "Kühlregal"), stops = stopsOf({ open: [...five, good("Apfel", "Obst & Gemüse")], cart: [], shelves: SHELVES });
  it("fasst eine Abteilung mit mehreren Halten zusammen und führt dorthin, wo noch etwas fehlt", () => {
    const open = ids(five.slice(3));
    expect(departments(stops, open)).toEqual([{ shelf: "Obst & Gemüse", left: 0, key: stops[0].key }, { shelf: "Kühlregal", left: 2, key: stops[2].key }]);
    expect(asksWhere(stops, open).answers.map(({ label }) => label)).toEqual(["Kühlregal 2", "Obst & Gemüse", "Hier bleiben"]);
  });
  it("fragt bei „Fertig“ nach, solange etwas fehlt, und nennt es beim Namen", () => {
    expect(asksDone([good("Milch")], [good("Brot", undefined, true)])).toMatchObject({ text: "Eine Sache fehlt noch: Milch. Trotzdem fertig? Sie bleibt auf der Liste.", answers: [{ label: "Ja, fertig" }, { label: "Nein, weiter" }] });
    expect(asksDone(five, [good("Brot", undefined, true)]).text).toBe("5 Sachen fehlen noch. Trotzdem fertig? Sie bleiben auf der Liste.");
    expect(asksDone([], [good("Brot", undefined, true)]).text).toBe("Alles drin, eine Sache. Schon bezahlt?");
  });
  it("bietet ohne etwas im Wagen kein „Fertig“ an", () => {
    for (const open of [[], five]) expect(asksDone(open, []).answers.some((answer) => "then" in answer && answer.then.act === "pay")).toBe(false);
  });
  it("zeigt aus dem Wagen zuerst das Letzte, und nur, was sich ändern lässt", () => {
    const cart = [good("A", undefined, true), good("B", undefined, true), { ...good("Alt", undefined, true), can: [] as const }];
    expect(asksBack(cart, ["ware:B", "ware:A"]).answers.map(({ label }) => label)).toEqual(["A", "B", "Passt so"]);
    expect(asksBack([], []).text).toBe("Der Wagen ist noch leer.");
  });
  it("begrüsst passend zur Liste", () => {
    const at = (open: readonly Slip[], cart: readonly Slip[] = []) => welcome({ status: "da", reason: "", open, cart }).text;
    expect([at(five), at([five[0]]), at([]), at([], [five[0]])]).toEqual(["5 Sachen. Ich geh vor.", "Nur eine Sache. Das geht schnell.", "Auf der Liste steht nichts. Was brauchen wir?", "Es ist alles im Wagen. Fehlt noch was?"]);
    expect(welcome({ status: "fehler", reason: "Er ist nicht da.", open: [], cart: [] })).toMatchObject({ text: "Er ist nicht da.", answers: [{ label: "Zur Wohnung" }] });
  });
  it("sagt oben, was fehlt", () => {
    expect([headline(7, 3), headline(1, 0), headline(0, 4), headline(0, 0)].map(({ big, top, low }) => `${big} ${top} ${low}`)).toEqual(["7 Sachen fehlen noch", "1 Sache fehlt noch", "4 Alles drin ab zur Kasse", "0 Nichts auf der Liste"]);
  });
});
