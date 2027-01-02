import { describe, expect, it } from "vitest";

import { MAX_PHOTO, parseAvoided, parseDish, parseHouseholdDay, parseHouseholdDays, parseMealStep, parseMealUndo, parsePlan, photoType, toHouseholdDay, toRecipe } from "@/lib/essen-daten";

const DAY = "2027-01-05";

describe("aus dem Haushalt", () => {
  it("liest einen Tag so, wie er in der Schnittstelle steht", () => {
    expect(parseHouseholdDay({ tag: DAY, titel: "Lasagne", gericht: "clx1", reste: false, doppelt: true, hinweis: null, stand: "17" })).toEqual({ day: DAY, meal: { day: DAY, title: "Lasagne", dish: "clx1", leftover: false, double: true, note: null, version: "17", from: "haushalt" } });
    expect(parseHouseholdDay({ tag: DAY, titel: null, stand: null })).toEqual({ day: DAY, meal: null });
    expect(parseHouseholdDay({ tag: DAY, titel: "Lasagne", reste: true, doppelt: false, hinweis: "Vom Blech", stand: "3" })?.meal).toMatchObject({ leftover: true, note: "Vom Blech" });
    for (const wrong of [null, "x", {}, { tag: "5. Januar", titel: "Lasagne" }, { tag: "2027-02-30", titel: "Lasagne" }]) expect(parseHouseholdDay(wrong)).toBeNull();
  });
  it("nimmt lange Titel bis 160 Zeichen, wie der Wochenplaner sie schreibt", () => {
    expect(parseHouseholdDay({ tag: DAY, titel: "a".repeat(160) })?.meal?.title).toHaveLength(160);
    expect(parseHouseholdDay({ tag: DAY, titel: "a".repeat(161) })?.meal).toBeNull();
  });
  it("lässt weg, was nicht stimmt, und rechnet ohne Angabe mit zwei Personen", () => {
    expect(parsePlan({ tage: [{ tag: DAY, titel: "Suppe" }, 7, { tag: "morgen" }] })).toMatchObject({ people: 2, meals: [{ title: "Suppe" }] });
    expect(parsePlan({ personen: 4, tage: [] })).toEqual({ people: 4, meals: [] });
    expect(parsePlan({ fehler: "kaputt" })).toBeNull();
    expect(parseHouseholdDays({ fehler: "anders", tage: [{ tag: DAY, titel: null }] })).toEqual([{ day: DAY, meal: null }]);
  });
  it("liest ein Rezept, auch eines ohne alles", () => {
    expect(parseDish({ id: "a", titel: "Lasagne", minuten: 50, portionen: 4, zutaten: [{ name: "Mehl", menge: null, vorrat: true }, { menge: "1" }], schritte: ["Backen.", ""], bild: true })).toMatchObject({ id: "a", minutes: 50, portions: 4, ingredients: [{ name: "Mehl", amount: null, pantry: true }], steps: ["Backen."], photo: true, own: true });
    expect(parseDish({ id: "b", titel: "Irgendwas", minuten: null, portionen: null, zutaten: [], schritte: [], bild: false })).toMatchObject({ minutes: null, portions: null, ingredients: [], photo: false });
    expect(parseDish({ titel: "Ohne Kennung" })).toBeNull();
  });
  it("nimmt bei Abneigungen das Strengere an, wenn etwas fehlt", () => {
    expect(parseAvoided({ abneigungen: [{ name: "Pilze", weglassbar: true }, { name: "Nüsse", weglassbar: false }, { name: "Sellerie" }, {}] })).toEqual([{ name: "Pilze", strict: false }, { name: "Nüsse", strict: true }, { name: "Sellerie", strict: true }]);
    expect(parseAvoided({})).toBeNull();
  });
});

describe("an den Haushalt", () => {
  it("schreibt einen Tag und macht ihn wieder frei", () => {
    const change = { day: DAY, title: "Lasagne", dish: "a", leftover: false, double: true, note: "ohne Pilze", before: null };
    expect(toHouseholdDay(change)).toEqual({ tag: DAY, titel: "Lasagne", gericht: "a", reste: false, doppelt: true, hinweis: "ohne Pilze", stand: null });
    expect(toHouseholdDay({ ...change, title: null, before: "9" })).toEqual({ tag: DAY, titel: null, gericht: null, reste: false, doppelt: false, hinweis: null, stand: "9" });
  });
  it("hält sich beim Rezept an die Grenzen", () => {
    const dish = parseDish({ id: "a", titel: "b".repeat(150), zutaten: Array.from({ length: 50 }, (_, n) => ({ name: `Zutat ${n}` })), schritte: Array.from({ length: 30 }, () => "Rühren.") })!, sent = toRecipe(dish);
    expect([sent.titel.length, sent.zutaten.length, sent.schritte.length]).toEqual([120, 40, 20]);
    expect(sent.zutaten[0]).toEqual({ name: "Zutat 0", menge: null });
  });
});

describe("aus dem Browser", () => {
  it("nimmt nur Schritte an, die vollständig sind", () => {
    expect(parseMealStep({ kind: "set", day: DAY, title: " Lasagne ", double: true, seen: { [DAY]: null, quatsch: "x" } })).toEqual({ kind: "set", day: DAY, title: "Lasagne", note: null, double: true, seen: { [DAY]: null } });
    expect(parseMealStep({ kind: "week", meals: [{ day: DAY, title: "Suppe" }] })).toMatchObject({ kind: "week", meals: [{ day: DAY, title: "Suppe", note: null }] });
    expect(parseMealStep({ kind: "stock", names: ["Milch"], how: "abgehakt" })).toEqual({ kind: "stock", names: ["Milch"], how: "abgehakt" });
    expect(parseMealStep({ kind: "list", items: [{ name: "Milch", amount: "1 l" }] })).toEqual({ kind: "list", items: [{ name: "Milch", amount: "1 l" }] });
    for (const wrong of [
      null, {}, { kind: "löschen" }, { kind: "set", day: DAY }, { kind: "set", day: "heute", title: "x" }, { kind: "swap", from: DAY, to: DAY }, { kind: "no", day: DAY, titles: [] }, { kind: "avoid", names: ["a", 3] }, { kind: "stock", names: ["Milch"], how: "weg" }, { kind: "list", items: [{}] },
      { kind: "week", meals: [{ day: DAY, title: "a" }, { day: DAY, title: "b" }] },
    ]) expect(parseMealStep(wrong)).toBeNull();
  });
  it("prüft auch den Weg zurück", () => {
    const undo = { was: "essen", plan: [{ day: DAY, title: null, dish: null, leftover: false, double: false, note: null, before: "4" }], free: ["essen:a"], stock: [{ name: "Milch", day: DAY, how: null }] };
    expect(parseMealUndo(undo)).toEqual(undo);
    for (const wrong of [{ was: "essen" }, { ...undo, plan: [{ day: DAY }] }, { ...undo, learn: [{ name: "Pilze" }] }, { was: "essen", ingredient: { title: "a" } }]) expect(parseMealUndo(wrong)).toBeNull();
  });
});

describe("Fotos", () => {
  const bytes = (...head: (number | string)[]) => { const all = new Uint8Array(64); all.set(head.flatMap((one) => (typeof one === "string" ? [...one].map((letter) => letter.charCodeAt(0)) : [one]))); return all; };
  it("erkennt echte Bilder an ihren ersten Bytes", () => {
    expect(photoType(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe("image/jpeg");
    expect(photoType(bytes(0x89, "PNG"))).toBe("image/png");
    expect(photoType(bytes("RIFF", 0, 0, 0, 0, "WEBP"))).toBe("image/webp");
    expect(photoType(bytes(0, 0, 0, 0x1c, "ftypavif"))).toBe("image/avif");
  });
  it("reicht kein SVG weiter, auch keins, das sich anders nennt", () => {
    for (const text of ['<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>', '<?xml version="1.0"?><svg onload="alert(1)"/>', " \n<svg/>               ", "<!DOCTYPE html><html></html>", "GIF89a und dann irgendetwas"]) expect(photoType(new TextEncoder().encode(text))).toBeNull();
  });
  it("lässt nichts durch, was zu gross oder leer ist", () => {
    const big = new Uint8Array(MAX_PHOTO + 1); big.set([0xff, 0xd8, 0xff]);
    expect(photoType(big)).toBeNull(); expect(photoType(big.subarray(0, MAX_PHOTO))).toBe("image/jpeg"); expect(photoType(new Uint8Array())).toBeNull();
  });
});
