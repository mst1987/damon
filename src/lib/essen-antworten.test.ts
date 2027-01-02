import { describe, expect, it } from "vitest";

import { MEAL_WHY, type MealBook, type Planned } from "@/lib/essen";
import { afterNo, afterSet, afterWeek, answerReplies, choices, insteadOf, mealOn, mealRemark, mealWeek, missingFor, whichReplies, whyReplies } from "@/lib/essen-antworten";
import { parseMealStep } from "@/lib/essen-daten";
import { addDays } from "@/lib/zeit";
import type { Reply } from "@/wohnung/vertrag";

/** Ein Montag. */
const MO = "2027-01-11", [SO, DI, MI] = [-1, 1, 2].map((count) => addDays(MO, count));
const meal = (day: string, title: string, more: Partial<Planned> = {}): Planned => ({ day, title, dish: null, leftover: false, double: false, note: null, version: null, from: "haushalt", ...more });
const book = (more: Partial<MealBook> = {}): MealBook => ({ now: { day: MO, time: "11:00" }, keeper: "haushalt", stuck: false, people: 2, plan: [], past: [], dishes: [], avoid: [], shopping: [], cart: [], canShop: true, bought: [], said: [], dismissed: [], sky: [], ...more });
const labels = (replies: readonly Reply[]) => replies.map(({ label }) => label);
const stepOf = (reply: Reply | undefined) => (reply && "call" in reply && reply.call.do === "meal" ? reply.call.step : null);

describe("die Frage nach dem Essen", () => {
  it("bietet drei Gerichte mit Bild, die Reste von gestern und „Heute nicht“", () => {
    const { key, text, replies } = mealRemark(book({ past: [meal(SO, "Lasagne")] }), "heute");
    expect(key).toBe("essen"); expect(text).toBe("Für heute steht noch kein Essen fest. Worauf habt ihr Lust?");
    expect(replies).toHaveLength(5); expect(labels(replies).slice(3)).toEqual(["Reste von gestern", "Heute nicht"]);
    for (const reply of replies.slice(0, 3)) { expect(reply.picture).toMatchObject({ kind: "gericht" }); expect(stepOf(reply)).toMatchObject({ kind: "set", day: MO, title: reply.label, double: false, seen: { [MO]: null } }); }
    expect(replies[3].picture).toEqual({ kind: "gericht", name: "lasagne", rest: true }); expect(stepOf(replies[3])).toMatchObject({ kind: "leftover", day: MO }); expect(stepOf(replies[4])).toEqual({ kind: "later" });
  });
  it("fragt ohne gestriges Gericht nicht nach Resten, und nach Resten nicht nach noch mehr davon", () => {
    for (const past of [[], [meal(SO, "Lasagne", { leftover: true })], [meal(SO, "Essen gehen")]]) expect(labels(mealRemark(book({ past }), "heute").replies)).not.toContain("Reste von gestern");
  });
  it("schickt nur, was der Server auch versteht", () => {
    for (const reply of mealRemark(book({ past: [meal(SO, "Lasagne")] }), "heute").replies) expect(parseMealStep(stepOf(reply))).toEqual(stepOf(reply));
  });
  it("sonntags geht es um die Woche", () => {
    const { text, replies } = mealRemark(book(), "woche");
    expect(text).toContain("7 Tagen"); expect(replies[0]).toMatchObject({ label: "Ja, zeig mal", meals: { view: "vorschlag" } }); expect(stepOf(replies[1])).toEqual({ kind: "later" });
  });
  it("sagt für andere Tage, von wann die Reste wären", () => {
    expect(labels(choices(book({ plan: [meal(MO, "Linseneintopf")] }), DI))).toContain("Reste von heute");
    expect(labels(choices(book({ plan: [meal(DI, "Linseneintopf")] }), MI))).toContain("Reste von morgen");
  });
});

describe("nach dem Eintragen", () => {
  it("bietet an, was fehlt, auf die Liste zu setzen, und für zwei Tage zu kochen", () => {
    const after = afterSet(book({ plan: [meal(DI, "Linseneintopf mit Würstchen")] }), DI);
    expect(labels(after.replies)).toEqual(["Ja, auf die Liste", "Für zwei Tage kochen", "Nein, passt so"]);
    expect(stepOf(after.replies[1])).toMatchObject({ kind: "set", double: true, seen: { [MI]: null } });
  });
  it("fragt nicht nach zwei Tagen, wenn der nächste belegt ist, und bei Resten gar nicht", () => {
    expect(labels(afterSet(book({ plan: [meal(DI, "Linseneintopf mit Würstchen"), meal(MI, "Pizza")] }), DI).replies)).not.toContain("Für zwei Tage kochen");
    expect(afterSet(book({ plan: [meal(DI, "Linsen", { leftover: true })] }), DI).replies).toEqual([]);
    expect(afterSet(book({ plan: [meal(DI, "Essen gehen")] }), DI).replies).toEqual([]);
  });
  it("setzt nur auf die Liste, was wirklich fehlt, und jede Sache einmal", () => {
    const plan = [meal(MO, "Kartoffeln mit Gurkensalat"), meal(DI, "Kartoffeln mit Kräuterquark")], all = missingFor(book({ plan }), plan).map(({ name }) => name);
    expect(new Set(all).size).toBe(all.length); expect(all.filter((name) => /^Kartoffeln/.test(name))).toHaveLength(1);
    expect(missingFor(book({ plan, shopping: [{ name: "Kartoffeln" }] }), plan).map(({ name }) => name)).not.toContain("Kartoffeln");
    expect(labels(afterWeek(book({ plan }), [MO, DI]))).toEqual(["Ja, auf die Liste", "Nein, noch nicht"]);
    expect(afterWeek(book({ plan, canShop: false }), [MO, DI])).toEqual([]);
  });
});

describe("nach einem Nein", () => {
  it("fragt einmal am Tag nach dem Grund, mit „heute nicht“ als erstem Tipp", () => {
    const one = afterNo(book(), ["Gemüse-Omelett"])!;
    expect(labels(one.replies)).toEqual(["Nur heute nicht", "Das Gericht mögen wir nicht", "Eine Zutat mögen wir nicht"]); expect(one.replies[0]).toMatchObject({ close: true });
    expect(afterNo(book({ dismissed: [MEAL_WHY] }), ["Gemüse-Omelett"])).toBeNull();
    expect(labels(afterNo(book(), ["Pfannkuchen", "Kartoffelsuppe"])!.replies)).toEqual(["Pfannkuchen", "Kartoffelsuppe", "Nein, nur heute nicht"]);
  });
  it("nennt die Zutaten des Gerichts zum Antippen, das Übliche aus dem Schrank zuletzt", () => {
    const replies = whichReplies(book(), "Gemüse-Omelett");
    expect(labels(replies)).toContain("Champignons"); expect(labels(replies).at(-1)).toBe("Keine davon"); expect(replies[0].picture?.kind).toBe("ware");
    expect(stepOf(replies[0])).toMatchObject({ kind: "avoid", strict: false });
    // Von einem Gericht ohne Zutaten kann auch keine schuld sein.
    expect(labels(whyReplies(book(), "Tante Helgas Topf"))).toEqual(["Nur heute nicht", "Das Gericht mögen wir nicht"]);
  });
});

describe("was es an einem Tag gibt, zum Zeigen", () => {
  it("nennt Gericht, Bild und ob es Reste sind, aus beiden Quellen gleich", () => {
    const lasagne = { title: "Lasagne", name: "Reste: Lasagne", picture: { kind: "gericht", name: "lasagne", rest: true }, leftover: true };
    expect(mealOn([meal(MO, "Lasagne", { leftover: true })], MO)).toEqual(lasagne);
    expect(mealOn([{ day: MO, title: "Reste: Lasagne" }], MO)).toEqual(lasagne);
    expect(mealOn([{ day: MO, title: "Pfannkuchen" }], MO)).toMatchObject({ name: "Pfannkuchen", leftover: false });
    expect(mealOn([{ day: DI, title: "Pfannkuchen" }], MO)).toBeNull();
  });

  it("kennt heute und die nächsten sechs Tage, auch die freien", () => {
    const week = mealWeek([{ day: DI, title: "Pfannkuchen" }], MO);
    expect(week.map(({ name }) => name)).toEqual(["Heute", "Di", "Mi", "Do", "Fr", "Sa", "So"]);
    expect(week.map(({ meal: one }) => one?.name ?? null)).toEqual([null, "Pfannkuchen", null, null, null, null, null]);
    expect(week[1].day).toBe(DI);
  });
});
describe("„Was gibt es heute?“", () => {
  it("zeigt das Rezept, oder gleich drei Vorschläge", () => {
    expect(labels(answerReplies(book({ plan: [meal(MO, "Lasagne")] }), MO).replies)).toEqual(["Rezept zeigen", "Zum Essensplan"]);
    const free = answerReplies(book(), MO); expect(free.replies).toHaveLength(4); expect(free.text).toContain("Wie wäre es damit?");
    // Ohne Verbindung lässt sich nichts eintragen, also bietet er auch nichts an.
    expect(labels(answerReplies(book({ stuck: true }), MO).replies)).toEqual(["Zum Essensplan"]);
  });
  it("überschreibt nichts ohne Ja", () => {
    const { text, replies } = insteadOf(meal(DI, "Pizza"), "Lasagne", false, MO);
    expect(text).toBe("Morgen steht schon Pizza. Soll Lasagne stattdessen hin?"); expect(stepOf(replies[0])).toMatchObject({ kind: "set", title: "Lasagne", seen: { [DI]: "Pizza" } });
  });
});
