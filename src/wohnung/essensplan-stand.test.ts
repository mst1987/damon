import { describe, expect, it } from "vitest";
import { mealAt, type MealBook, type Planned } from "@/lib/essen";
import { addDays } from "@/lib/zeit";
import { aboutAvoided, aboutStock, askAt, avoidedPicture, broken, canMove, canTake, foresee, haveStep, ideaCards, proposals, readField, recipeOf, restCard, shopTile, stockOf, stockTile, talkAt, weekCards, zonesOf } from "@/wohnung/essensplan-stand";

const MO = "2027-01-11", DI = addDays(MO, 1), MI = addDays(MO, 2), DO = addDays(MO, 3), FR = addDays(MO, 4), SA = addDays(MO, 5), SO = addDays(MO, 6);
const meal = (day: string, title: string, more: Partial<Planned> = {}): Planned => ({ day, title, dish: null, leftover: false, double: false, note: null, version: "1", from: "haushalt", ...more });
const book = (more: Partial<MealBook> = {}): MealBook => ({
  now: { day: MO, time: "11:00" }, keeper: "haushalt", stuck: false, people: 2, dishes: [], avoid: [], shopping: [], cart: [], canShop: true, bought: [], said: [], dismissed: [], sky: [],
  past: [meal(addDays(MO, -1), "Lasagne")], plan: [meal(DI, "Schupfnudeln mit Sauerkraut"), meal(DO, "Kartoffelsuppe mit Würstchen", { double: true }), meal(FR, "Kartoffelsuppe mit Würstchen", { leftover: true })], ...more,
});
const labels = (talk: { answers: readonly { label: string }[] }) => talk.answers.map(({ label }) => label);

describe("Die Karten der Woche", () => {
  it("zeigen sieben Tage, jeden mit dem Bild seines Gerichts", () => {
    const cards = weekCards(book(), { view: "woche" });
    expect(cards.map(({ name, label, look }) => `${name} ${label} ${look}`)).toEqual(["Heute noch frei frei", "Di Schupfnudeln mit Sauerkraut gericht", "Mi noch frei frei", "Do Kartoffelsuppe mit Würstchen gericht", "Fr Reste gericht", "Sa noch frei frei", "So noch frei frei"]);
    expect(cards[1].picture).toMatchObject({ kind: "gericht", name: "schupfnudeln" });
    expect(cards[3].double).toBe(true);
    expect(cards[4]).toMatchObject({ from: "Kartoffelsuppe mit Würstchen", picture: { rest: true } });
    expect(cards[6].note).toBe("Läden zu");
  });
  it("sagen beim Umhängen, wohin es geht, aber nicht auf Reste", () => {
    const looks = weekCards(book(), { view: "umhaengen", day: DI }).map(({ look }) => look);
    expect(looks).toEqual(["ziel", "gewaehlt", "ziel", "ziel", "gericht", "ziel", "ziel"]);
    expect([canMove(book(), DI), canMove(book(), FR), canMove(book(), MO), canTake(book(), FR), canTake(book(), MI)]).toEqual([true, false, false, false, true]);
  });
  it("lassen stehen, was im Haushalt feststeht, solange er Änderungen noch nicht annimmt", () => {
    const old = book({ keeper: "damon" });
    expect(weekCards(old, { view: "woche" })[1]).toMatchObject({ look: "fest", note: "aus dem Haushalt" });
    expect(canMove(old, DI)).toBe(false);
    expect(recipeOf(old, DI)).toMatchObject({ fixed: true, twice: null });
    expect(labels(talkAt(old, { view: "gericht", day: DI }))).toEqual(["Zurück"]);
  });
  it("trennen lange Namen dort, wo man sie trennt", () => {
    expect(broken("Kartoffelsuppe")).toBe("Kartoffel\u00ADsuppe");
    expect(broken("Schupfnudeln mit Sauerkraut")).toBe("Schupf\u00ADnudeln mit Sauer\u00ADkraut");
    expect(broken("Pizza")).toBe("Pizza");
  });
});

describe("Ein freier Tag", () => {
  it("bekommt höchstens drei Gerichte zur Wahl und die Reste, wenn es welche gibt", () => {
    const cards = ideaCards(book(), MO);
    expect(cards).toHaveLength(3);
    for (const { call, reason } of cards) { expect(call).toMatchObject({ kind: "set", day: MO, seen: { [MO]: null } }); expect(reason).not.toBe(""); }
    expect(restCard(book(), MO)).toMatchObject({ label: "Reste von gestern", picture: { rest: true }, call: { kind: "leftover", day: MO } });
    expect(restCard(book({ past: [] }), MO)).toBeNull();
    expect(restCard(book(), MI)?.label).toBe("Reste von morgen");
  });
  it("„Andere zeigen“ bringt andere", () => {
    const talk = talkAt(book(), { view: "ideen", day: MO }), [other] = talk.answers, before = ideaCards(book(), MO).map(({ title }) => title);
    expect(labels(talk)).toEqual(["Andere zeigen", "Zur Woche"]);
    if (!("call" in other) || other.call.do !== "meal") throw new Error("keine Handlung");
    const after = ideaCards(foresee(book(), other.call.step), MO).map(({ title }) => title);
    expect(after).toHaveLength(3); expect(after.filter((title) => before.includes(title))).toEqual([]);
  });
  it("lässt sich für die ganze Woche füllen, und was man wegtippt, wird ersetzt", () => {
    const first = proposals(book(), []), next = proposals(book(), [first[0].key]);
    expect(first.map(({ day }) => day)).toEqual([MO, MI, SA, SO]);
    expect(next[0].dish.title).not.toBe(first[0].dish.title);
    const talk = talkAt(book(), { view: "vorschlag" }, { ideas: first });
    expect(talk.answers[0]).toMatchObject({ label: "So übernehmen", call: { do: "meal", step: { kind: "week", seen: { [MO]: null } } } });
  });
});

describe("Das Rezept", () => {
  it("nennt die Mengen für zwei, und für zwei Tage das Doppelte", () => {
    const one = recipeOf(book({ plan: [meal(DI, "Kartoffelsuppe mit Würstchen")] }), DI)!, two = recipeOf(book(), DO)!, amount = (rows: typeof one.rows) => rows.find(({ name }) => name === "Kartoffeln")?.amount;
    expect([amount(one.rows), amount(two.rows)]).toEqual(["600 g", "1,2 kg"]);
    expect([one.twice, two.twice?.on]).toMatchObject([{ on: false, why: "", call: { kind: "set", double: true } }, true]);
    expect(one.facts).toContain("40 Minuten");
  });
  it("kocht nicht für zwei Tage, wenn morgen schon etwas anderes steht", () => {
    const { twice } = recipeOf(book({ plan: [meal(DI, "Lasagne"), meal(MI, "Pfannkuchen")] }), DI)!;
    expect(twice).toMatchObject({ on: false, call: null, why: "Mittwoch ist schon belegt" });
  });
  it("hat für Reste keine Zutaten", () => {
    expect(recipeOf(book(), FR)).toMatchObject({ rows: [], missing: null, twice: null });
    expect(talkAt(book(), { view: "gericht", day: FR }).text).toBe("Das sind die Reste vom Donnerstag. Dafür braucht ihr nichts.");
  });
  it("setzt alles Fehlende auf die Liste, und hakt ab, was da ist", () => {
    const before = book(), { missing, count } = recipeOf(before, DI)!; if (!missing) throw new Error("nichts fehlt");
    const after = recipeOf(foresee(before, missing), DI)!;
    expect(count).toBeGreaterThan(0); expect(after.count).toBe(0);
    const row = recipeOf(before, DI)!.rows[0], had = foresee(before, haveStep(row)), mine = recipeOf(had, DI)!.rows[0];
    expect(mine.state).toBe("da");
    expect(recipeOf(foresee(had, haveStep(mine)), DI)!.rows[0].state).toBe(row.state);
  });
});

describe("Kühlschrank und Einkauf", () => {
  it("zeigen, was für die geplanten Tage fehlt, jedes Fach für sich", () => {
    const zones = zonesOf(stockOf(book())), tile = stockTile(book());
    expect(zones.map(({ name }) => name)).toEqual(["Kühlschrank", "Gemüsefach", "Vorratsschublade"]);
    for (const { items } of zones) { const lacks = items.map(({ state }) => state === "fehlt"); expect(lacks).toEqual([...lacks].sort((a, b) => Number(b) - Number(a))); }
    expect(tile.missing).toBe(zones.flatMap(({ items }) => items).filter(({ state }) => state === "fehlt").length);
    expect(stockTile(book({ plan: [] })).text).toBe("noch nichts geplant");
    const own = book({ plan: [meal(DI, "Omas Auflauf")] });
    expect(stockTile(own).text).toBe("Zutaten offen");
    expect(zonesOf(stockOf(own), true).every(({ note }) => note === "")).toBe(true);
    expect(talkAt(own, { view: "schrank" }).text).toContain("Ein Gericht ist noch ohne Zutaten.");
    expect(shopTile(book({ shopping: [{ name: "Milch" }] })).text).toBe("1 Sache");
  });
  it("fragen, statt zu behaupten", () => {
    const item = stockOf(book()).find(({ name }) => name === "Kartoffeln")!;
    expect(aboutStock(book(), item)).toMatchObject({ text: expect.stringMatching(/^Kartoffeln: .*Habt ihr das da\?$/) });
    expect(labels(aboutStock(book(), item))).toEqual(["Haben wir", "Auf die Liste", "Schon gut"]);
    expect(labels(aboutStock(book({ canShop: false }), item))).toEqual(["Haben wir", "Schon gut"]);
  });
});

describe("Was Damon dazu sagt", () => {
  it("fragt nach den freien Tagen, am Telefon mit höchstens drei Antworten", () => {
    expect(talkAt(book(), { view: "woche" }).text).toBe("Heute und an 3 weiteren Tagen ist noch nichts geplant. Soll ich etwas vorschlagen?");
    const full = book({ plan: [MO, DI, MI, DO, FR, SA, SO].map((day, n) => meal(day, `Gericht ${n}`)) });
    expect(talkAt(full, { view: "woche" }).text).toMatch(/^Die Woche ist voll/);
    expect(labels(talkAt(full, { view: "woche" }))).toContain("Essen wir nicht");
    for (const view of ["woche", "vorschlag", "schrank", "nicht"] as const) expect(talkAt(book(), { view }, { ideas: proposals(book(), []) }).answers.length).toBeLessThanOrEqual(3);
  });
  it("sagt, wenn der Haushalt nicht antwortet, und bietet dann nichts zum Ändern an", () => {
    const stuck = book({ stuck: true });
    expect(talkAt(stuck, { view: "woche" }).text).toMatch(/erreiche den Haushalt gerade nicht/);
    expect(labels(talkAt(stuck, { view: "gericht", day: DI }))).toEqual(["Zurück"]);
    expect(recipeOf(stuck, DI)?.missing).toBeNull();
  });
  it("bietet bei „vertragen wir nicht“ nichts Halbes an", () => {
    expect(labels(aboutAvoided("Nüsse", true))).toEqual(["Doch wieder", "Schon gut"]);
    expect(labels(aboutAvoided("Pilze", false))).toEqual(["Doch wieder", "Vertragen wir nicht", "Schon gut"]);
    expect([avoidedPicture("Pilze").kind, avoidedPicture("Lasagne").kind]).toEqual(["ware", "gericht"]);
    // Was niemand kennt, bekommt den leeren Teller und keine Einkaufstasche.
    expect(avoidedPicture("Shakshuka")).toEqual({ kind: "gericht", name: "teller" });
  });
});

describe("Das Feld", () => {
  it("versteht je nach Ansicht ein Gericht, eine Zutat oder eine Abneigung", () => {
    expect(readField("grießbrei", book(), { view: "ideen", day: MO })).toEqual([{ kind: "set", day: MO, title: "Grießbrei", note: null, double: false, seen: { [MO]: null } }]);
    expect(readField("200 g Speck", book(), { view: "gericht", day: DI })).toEqual([{ kind: "ingredient", title: "Schupfnudeln mit Sauerkraut", name: "Speck", amount: "200 g", add: true }]);
    expect(readField("Pilze, Rosenkohl", book(), { view: "nicht" })).toEqual([{ kind: "avoid", names: ["Pilze", "Rosenkohl"], strict: false }]);
    expect(readField("Morgen Lasagne", book(), { view: "gericht", day: DI })).toEqual([{ kind: "say", text: "Morgen Lasagne" }]);
    expect(readField("Ruf Anna an", book(), { view: "woche" })).toBeNull();
    expect(askAt({ view: "gericht", day: DI })).toBe("Zutat dazuschreiben");
  });
});

describe("Gleich sehen, was man getan hat", () => {
  it("trägt ein, tauscht und streicht wie der Server", () => {
    const set = foresee(book(), { kind: "set", day: MI, title: "Pfannkuchen", note: null, double: false });
    expect(mealAt(set.plan, MI)?.title).toBe("Pfannkuchen");
    const swapped = foresee(set, { kind: "swap", from: DI, to: MI });
    expect([mealAt(swapped.plan, DI)?.title, mealAt(swapped.plan, MI)?.title]).toEqual(["Pfannkuchen", "Schupfnudeln mit Sauerkraut"]);
    // Ohne das Gericht gibt es auch keine Reste davon.
    const cleared = foresee(book(), { kind: "clear", day: DO });
    expect([mealAt(cleared.plan, DO), mealAt(cleared.plan, FR)]).toEqual([null, null]);
    expect(mealAt(foresee(book(), { kind: "leftover", day: MO }).plan, MO)).toMatchObject({ title: "Lasagne", leftover: true });
  });
  it("lernt und vergisst", () => {
    const learned = foresee(book(), { kind: "avoid", names: ["Pilze"], strict: false });
    expect(learned.avoid).toEqual([{ name: "Pilze", strict: false }]);
    expect(foresee(learned, { kind: "allow", names: ["Pilze"] }).avoid).toEqual([]);
  });
});
