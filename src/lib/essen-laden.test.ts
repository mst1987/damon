import type { DatabaseSync } from "node:sqlite";

import { beforeEach, describe, expect, it } from "vitest";

import { saveSetting, setting } from "@/lib/aufgaben";
import { openDatabase } from "@/lib/db";
import { knownDishes, mealIdeas, type MealBook } from "@/lib/essen";
import { ownMeals, storedAvoided } from "@/lib/essen-ablage";
import { MAX_PHOTO } from "@/lib/essen-daten";
import { avoidFood, declineMeals, planMeal, swapDays, takeBackMeal } from "@/lib/essen-handeln";
import { freshMemory, loadMeals, loadPhoto, mealsShown, withDishes, writeAvoided, writeIngredient, writeMeals, type Talk, type Tools } from "@/lib/essen-laden";
import { addDays, nowLocal } from "@/lib/zeit";

/** Zum Vorschlagen ein gewöhnlicher Montag: An einem Feiertag käme nur infrage, was schon da ist. */
const MONDAY = "2027-01-11";
const NOW = nowLocal(), TODAY = NOW.day, [YESTERDAY, NEXT, LATER] = [-1, 1, 2].map((count) => addDays(TODAY, count));
type Day = { tag: string; titel: string | null; gericht?: string | null; reste?: boolean; doppelt?: boolean; hinweis?: string | null; stand: string | null };
type Recipe = { id: string; titel: string; minuten: number | null; portionen: number | null; zutaten: { name: string; menge: string | null }[]; schritte: string[]; bild: boolean };

/** Eine Haushaltsapp im Kleinen, nach der Schnittstelle. `off` heisst: antwortet nicht, `old`: kennt die Aufrufe nicht. */
function household() {
  const at = { mode: "da" as "da" | "off" | "old", days: new Map<string, Day>(), recipes: [] as Recipe[], avoided: [] as { name: string; weglassbar?: boolean }[], calls: [] as string[], breaks: null as string | null };
  let clock = 0;
  const put = (day: Omit<Day, "stand">) => at.days.set(day.tag, { gericht: null, reste: false, doppelt: false, hinweis: null, ...day, stand: String((clock += 1)) });
  const free = (tag: string): Day => at.days.get(tag) ?? { tag, titel: null, stand: null };
  const talk: Talk = async (path, method = "GET", body) => {
    const what = `${method} ${path.split("?")[0].replace(/\/.*/, "/:id")}`, given = (body ?? {}) as Record<string, unknown>; at.calls.push(what);
    if (at.mode === "off" || at.breaks === what) return null;
    if (at.mode === "old") return { status: 404, body: {} };
    const ok = (value: unknown, status = 200) => ({ status, body: JSON.parse(JSON.stringify(value)) as unknown });
    switch (what) {
      case "GET essen": return ok({ personen: 2, tage: [...at.days.values()].sort((a, b) => a.tag.localeCompare(b.tag)) });
      case "GET gerichte": return ok({ gerichte: at.recipes });
      case "GET abneigungen": return ok({ abneigungen: at.avoided });
      case "PUT essen": {
        const days = given.tage as Day[];
        if (days.some((day) => free(day.tag).stand !== day.stand && free(day.tag).titel !== day.titel)) return ok({ fehler: "anders", tage: days.map(({ tag }) => free(tag)) }, 409);
        for (const day of days) if (day.titel === null) at.days.delete(day.tag); else put(day);
        return ok({ tage: days.map(({ tag }) => free(tag)) });
      }
      case "POST gerichte": {
        const there = at.recipes.find(({ titel }) => titel === given.titel); if (there) return ok(there);
        const made = { ...given, id: `r${at.recipes.length + 1}`, bild: false } as Recipe; at.recipes.push(made); return ok(made, 201);
      }
      case "PATCH gerichte/:id": {
        const one = at.recipes.find(({ id }) => id === path.split("/")[1]); if (!one) return ok({}, 404);
        if (given.aktion === "zutat-dazu") one.zutaten.push({ name: String(given.name), menge: null }); else one.zutaten = one.zutaten.filter(({ name }) => name !== given.name);
        return ok(one);
      }
      case "PATCH abneigungen": {
        const gone = (given.weg ?? []) as string[], more = (given.dazu ?? []) as typeof at.avoided;
        at.avoided = [...at.avoided.filter(({ name }) => !gone.includes(name) && !more.some((one) => one.name === name)), ...more]; return ok({ abneigungen: at.avoided });
      }
      default: return ok({}, 404);
    }
  };
  return { at, put, talk };
}

let db: DatabaseSync, home: ReturnType<typeof household>, tools: Required<Tools>;
beforeEach(() => { db = openDatabase(":memory:"); home = household(); tools = { talk: home.talk, db, memory: freshMemory() }; });
const load = (more: Partial<Tools> = {}) => loadMeals(NOW, [], { ...tools, ...more });
const again = () => { tools = { ...tools, memory: freshMemory() }; };
const titles = (plan: readonly { day: string; title: string }[]) => plan.map(({ day, title }) => `${day === TODAY ? "heute" : day === NEXT ? "morgen" : "später"} ${title}`);
const bookWith = async (more: Partial<MealBook> = {}): Promise<MealBook> => ({ now: { day: MONDAY, time: "11:00" }, ...(await load()), shopping: [], cart: [], canShop: true, bought: [], said: [], dismissed: [], sky: [], ...more });

describe("solange der Haushalt den Plan nicht kennt", () => {
  beforeEach(() => { home.at.mode = "old"; });
  it("hält Damon ihn selbst vor und fragt nicht jedes Mal nach", async () => {
    expect(await load()).toMatchObject({ keeper: "damon", stuck: false, plan: [], avoid: [] });
    const asked = home.at.calls.length;
    expect(await planMeal(TODAY, { title: "Pfannkuchen", note: null, double: true }, undefined, tools)).toMatchObject({ ok: true });
    expect(titles((await load()).plan)).toEqual(["heute Pfannkuchen", "morgen Pfannkuchen"]);
    expect(home.at.calls).toHaveLength(asked);
  });
  it("lässt die Tage aus dem Haushalt stehen und ändert sie nicht", async () => {
    const meals = await loadMeals(NOW, [{ day: NEXT, title: "Reste: Lasagne" }], tools);
    expect(meals.plan).toMatchObject([{ day: NEXT, title: "Lasagne", leftover: true, from: "haushalt" }]);
    expect(await writeMeals([{ day: NEXT, title: "Suppe", dish: null, leftover: false, double: false, note: null, before: null }], meals, tools)).toMatchObject({ ok: false, why: "haushalt", days: [{ day: NEXT }] });
  });
  it("nennt beides, wenn jemand nach dem Essen fragt", async () => {
    await planMeal(TODAY, { title: "Linseneintopf", note: null, double: false }, undefined, tools);
    expect(mealsShown([{ day: NEXT, title: "Pizza" }], NOW, db)).toEqual([{ day: TODAY, title: "Linseneintopf" }, { day: NEXT, title: "Pizza" }]);
  });
  it("nimmt zurück, was er eingetragen hat", async () => {
    const outcome = await planMeal(TODAY, { title: "Pfannkuchen", note: null, double: false }, { [TODAY]: null }, tools);
    expect(outcome.ok && outcome.undo?.was).toBe("essen");
    if (outcome.ok && outcome.undo?.was === "essen") expect(await takeBackMeal(outcome.undo, tools)).toMatchObject({ ok: true });
    expect((await load()).plan).toEqual([]);
  });
});

describe("die Übergabe", () => {
  const own = async () => {
    home.at.mode = "old";
    await planMeal(TODAY, { title: "Pfannkuchen", note: null, double: false }, undefined, tools);
    await planMeal(NEXT, { title: "Tante Helgas Topf", note: null, double: false }, undefined, tools);
    await writeAvoided([{ name: "Pilze", strict: false }, { name: "Nüsse", strict: true }], [], await load(), tools);
    home.at.mode = "da"; again();
  };
  it("bringt alles hinüber und überschreibt dort nichts", async () => {
    await own(); home.put({ tag: NEXT, titel: "Gulasch" }); home.at.avoided = [{ name: "Shakshuka", weglassbar: true }];
    const meals = await load();
    expect(meals).toMatchObject({ keeper: "haushalt", stuck: false });
    expect(titles(meals.plan)).toEqual(["heute Pfannkuchen", "morgen Gulasch"]);
    expect(meals.plan[0].dish).toBe(home.at.recipes.find(({ titel }) => titel === "Pfannkuchen")?.id);
    expect(home.at.avoided).toEqual([{ name: "Shakshuka", weglassbar: true }, { name: "Pilze", weglassbar: true }, { name: "Nüsse", weglassbar: false }]);
    // Selbst Angelegtes geht mit, auch wenn es gerade auf keinem freien Tag steht.
    expect(home.at.recipes.map(({ titel }) => titel).sort()).toEqual(["Pfannkuchen", "Tante Helgas Topf"]);
    expect(setting("essen-ort", db)).toBe("haushalt"); expect(ownMeals(TODAY, db)).toEqual([]);
  });
  it("geschieht nur einmal", async () => {
    await own(); await load(); const puts = () => home.at.calls.filter((call) => call === "PUT essen").length, before = puts();
    again(); await load(); await load(); expect(puts()).toBe(before);
  });
  it("behält alles und versucht es wieder, wenn etwas schiefgeht", async () => {
    await own(); home.at.breaks = "PUT essen";
    expect(await load()).toMatchObject({ keeper: "damon", plan: [{ title: "Pfannkuchen" }, { title: "Tante Helgas Topf" }] });
    home.at.breaks = null; again();
    expect(titles((await load()).plan)).toEqual(["heute Pfannkuchen", "morgen Tante Helgas Topf"]);
    // Der zweite Anlauf hat nichts doppelt angelegt.
    expect(home.at.recipes).toHaveLength(2); expect(home.at.avoided).toHaveLength(2);
  });
});

describe("wenn der Haushalt den Plan führt", () => {
  beforeEach(() => saveSetting("essen-ort", "haushalt", db));
  it("schreibt Damon dorthin und legt das Gericht im Rezeptbuch an, aber nur einmal", async () => {
    for (const day of [TODAY, LATER]) expect(await planMeal(day, { title: "Kartoffeln mit Gurkensalat", note: null, double: false }, undefined, tools)).toMatchObject({ ok: true });
    expect(home.at.recipes.map(({ titel }) => titel)).toEqual(["Kartoffeln mit Gurkensalat"]);
    expect([...home.at.days.values()].map(({ gericht }) => gericht)).toEqual(["r1", "r1"]);
  });
  it("überschreibt nicht, was inzwischen dort steht", async () => {
    const meals = await load(); home.put({ tag: TODAY, titel: "Pizza" });
    expect(await writeMeals([{ day: TODAY, title: "Suppe", dish: null, leftover: false, double: false, note: null, before: null }], meals, tools)).toMatchObject({ ok: false, why: "anders", days: [{ day: TODAY, meal: { title: "Pizza" } }] });
    expect(await planMeal(TODAY, { title: "Suppe", note: null, double: false }, { [TODAY]: null }, tools)).toMatchObject({ ok: false, error: "Heute steht inzwischen Pizza. Ich habe nichts geändert." });
  });
  it("tauscht zwei Tage in einem Aufruf", async () => {
    home.put({ tag: TODAY, titel: "Pizza" }); home.put({ tag: LATER, titel: "Suppe" });
    expect(await swapDays(TODAY, LATER, undefined, tools)).toMatchObject({ ok: true });
    expect(home.at.days.get(TODAY)?.titel).toBe("Suppe"); expect(home.at.days.get(LATER)?.titel).toBe("Pizza");
    expect(home.at.calls.filter((call) => call === "PUT essen")).toHaveLength(1);
  });
  it("ändert eine Zutat im Rezept des Haushalts", async () => {
    const meals = await load(); await withDishes([{ day: TODAY, title: "Pfannkuchen", dish: null, leftover: false, double: false, note: null, before: null }], meals, tools);
    expect(await writeIngredient("Pfannkuchen", { name: "Zimt", amount: null, add: true }, await load(), tools)).toMatchObject({ title: "Pfannkuchen" });
    expect(home.at.recipes[0].zutaten.map(({ name }) => name)).toContain("Zimt");
  });
  it("zeigt ohne Verbindung den letzten Stand und ändert nichts", async () => {
    home.put({ tag: TODAY, titel: "Pizza" }); home.put({ tag: YESTERDAY, titel: "Lasagne" }); await load();
    home.at.mode = "off"; again();
    expect(await load()).toMatchObject({ keeper: "haushalt", stuck: true, plan: [{ title: "Pizza" }], past: [{ title: "Lasagne" }] });
    expect(await planMeal(NEXT, { title: "Suppe", note: null, double: false }, undefined, tools)).toMatchObject({ ok: false });
    expect(mealsShown([], NOW, db)).toEqual([]);
  });
});

describe("was jemand nicht verträgt", () => {
  const spoken = ({ avoid }: MealBook) => avoid.map(({ name, strict }) => `${name}${strict ? "!" : ""}`);
  /** Alles, was er je vorschlagen würde, über viele Tage und mit abgelehnten Vorschlägen. */
  const everything = (book: MealBook) => { const all = new Set<string>(), dismissed: string[] = []; for (;;) { const ideas = mealIdeas({ ...book, dismissed }, MONDAY); if (ideas.length === 0) return all; for (const { dish, key } of ideas) { all.add(dish.title); dismissed.push(key); } } };
  it("schlägt er nie vor, auch nicht ohne Verbindung: Dann gilt die zuletzt gelesene Liste", async () => {
    saveSetting("essen-ort", "haushalt", db); home.at.avoided = [{ name: "Eier", weglassbar: false }]; const before = everything(await bookWith({ avoid: [] }));
    expect(before.has("Pfannkuchen")).toBe(true);
    home.at.mode = "off"; again(); const book = await bookWith();
    expect(book.stuck).toBe(true); expect(spoken(book)).toEqual(["Eier!"]);
    const left = everything(book); expect(left.size).toBeGreaterThan(5); expect(left.has("Pfannkuchen")).toBe(false); expect(left.has("Bratkartoffeln mit Spiegelei")).toBe(false);
    for (const title of left) expect(knownDishes([], []).find((dish) => dish.title === title)!.ingredients.some(({ name }) => /\bei(er)?\b/i.test(name))).toBe(false);
  });
  it("gilt sofort, auch wenn vom Rest nichts kommt", async () => {
    saveSetting("essen-ort", "haushalt", db); home.at.avoided = [{ name: "Nüsse", weglassbar: false }]; home.at.breaks = "GET essen";
    expect(await load()).toMatchObject({ stuck: true, avoid: [{ name: "Nüsse", strict: true }] });
  });
  it("bleibt scharf, wenn die Angabe fehlt oder jemand dasselbe milder sagt", async () => {
    saveSetting("essen-ort", "haushalt", db); home.at.avoided = [{ name: "Nüsse" }];
    expect(storedAvoided(db)).toEqual([]); await load(); expect(storedAvoided(db)).toEqual([{ name: "Nüsse", strict: true }]);
    await writeAvoided([{ name: "Nüsse", strict: false }], [], await load(), tools);
    expect((await load()).avoid).toEqual([{ name: "Nüsse", strict: true }]);
  });
  it("wird bei der Übergabe nicht milder", async () => {
    home.at.mode = "old"; await writeAvoided([{ name: "Nüsse", strict: false }], [], await load(), tools);
    home.at.mode = "da"; home.at.avoided = [{ name: "Nüsse", weglassbar: false }]; again();
    expect((await load()).avoid).toEqual([{ name: "Nüsse", strict: true }]);
  });
});

describe("das Foto zum Rezept", () => {
  const from = (bytes: Uint8Array<ArrayBuffer> | null) => loadPhoto("a", async (_, limit) => { expect(limit).toBe(MAX_PHOTO); return bytes; });
  it("kommt nur durch, wenn es wirklich eines ist", async () => {
    const jpeg = new Uint8Array(40); jpeg.set([0xff, 0xd8, 0xff]);
    expect(await from(jpeg)).toMatchObject({ type: "image/jpeg" });
    expect(await from(new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>"))).toBeNull();
    expect(await from(null)).toBeNull();
  });
});

describe("ohne Netz ging es nur beim Plan nicht", () => {
  it("lernt er nichts, was er nicht weitergeben kann, und sagt das auch", async () => {
    saveSetting("essen-ort", "haushalt", db); home.at.mode = "off";
    expect(await writeAvoided([{ name: "Pilze", strict: false }], [], await load(), tools)).toBeNull();
    expect(await avoidFood(["Pilze"], false, tools)).toMatchObject({ ok: false });
  });
  it("merkt sich ein Nein trotzdem", () => {
    expect(declineMeals(TODAY, ["Lasagne"], tools)).toMatchObject({ ok: true, undo: { was: "essen", free: [`essen:${TODAY}:lasagne`] } });
  });
});
