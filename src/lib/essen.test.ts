import { describe, expect, it } from "vitest";

import { agoText, answerFor, applied, asksWhy, changesBetween, clearMeal, cookedFrom, dishFor, freeDays, ingredientsFor, knowledgeOf, knowledgeText, knownDishes, lastShopDay, leftoverFrom, MEAL_ASKED, MEAL_LATER, MEAL_WHY, mealIdeas, mealName, mealToAsk, moveMeal, movedText, needsFor, planWeek, plannedText, readTitle, REST_DAYS, sameArticle, setLeftover, setMeal, stockFor, stockText, toBuy, weekIdeas, withoutIngredients, type MealBook, type Pantry, type Planned, type Said, type Sky } from "@/lib/essen";
import { BASICS, ingredient, kindOf, type Dish } from "@/lib/gerichte";
import { addDays } from "@/lib/zeit";

/** Ein Montag. */
const MO = "2027-01-11", [DI, MI, DO, FR, SA, SO] = [1, 2, 3, 4, 5, 6].map((count) => addDays(MO, count));
const own = (title: string, minutes: number | null, list: string): Dish => ({ id: title.toLowerCase(), title, minutes, portions: 2, suits: null, keeps: false, own: true, steps: [], photo: false, ingredients: list.split(", ").filter(Boolean).map(ingredient) });
const meal = (day: string, title: string, more: Partial<Planned> = {}): Planned => ({ day, title, dish: null, leftover: false, double: false, note: null, version: null, from: "haushalt", ...more });
const sky = (day: string, high: number, wet: Sky["wet"] = null): Sky[] => [{ day, high, wet }];
const book = (more: Partial<MealBook> = {}): MealBook => ({ now: { day: MO, time: "11:00" }, keeper: "damon", stuck: false, people: 2, plan: [meal(MO, "Gemüsecurry mit Reis")], past: [], dishes: [], avoid: [], shopping: [], cart: [], canShop: true, bought: [], said: [], dismissed: [], sky: [], ...more });
const titles = (more: Partial<MealBook>, day = DI) => mealIdeas(book(more), day).map(({ dish }) => dish.title);
const brief = (plan: readonly Planned[]) => plan.map(({ day, title, leftover, double }) => `${["MO", "DI", "MI", "DO", "FR", "SA", "SO"][[MO, DI, MI, DO, FR, SA, SO].indexOf(day)]} ${leftover ? "Reste " : ""}${title}${double ? " x2" : ""}`);

describe("die Woche", () => {
  it("umfasst heute und sechs weitere Tage und kennt Feiertage und Ladenschluss", () => {
    const week = planWeek([meal(MO, "Curry")], MO);
    expect(week).toHaveLength(7);
    expect(week[0]).toMatchObject({ day: MO, meal: { title: "Curry" }, holiday: null, shops: true });
    expect(week[6]).toMatchObject({ day: SO, meal: null, shops: false });
    expect(planWeek([], "2027-12-24")[1]).toMatchObject({ holiday: "Weihnachten", shops: false });
  });
  it("findet die Lücken, heute nur, solange noch Zeit zum Kochen ist", () => {
    const plan = [DI, DO, FR, SO].map((day) => meal(day, "Suppe"));
    expect(freeDays(plan, { day: MO, time: "18:29" })).toEqual([MO, MI, SA]);
    expect(freeDays(plan, { day: MO, time: "18:30" })).toEqual([MI, SA]);
  });
  it("weiß, wann man spätestens einkauft", () => {
    expect(lastShopDay(SO, { day: MO, time: "10:00" })).toBe(SA);
    expect(lastShopDay(SO, { day: SA, time: "20:30" })).toBeNull();
    expect(lastShopDay(MO, { day: MO, time: "12:00" })).toBe(MO);
  });
  it("liest, wie der Haushalt Reste aufschreibt", () => {
    expect(readTitle("Reste: Lasagne")).toEqual({ title: "Lasagne", leftover: true });
    expect(readTitle("Reste von gestern")).toEqual({ title: "Reste", leftover: true });
    expect(readTitle("Reste vom Dienstag")).toEqual({ title: "Reste", leftover: true });
    expect(readTitle("Reste")).toEqual({ title: "Reste", leftover: true });
    expect(readTitle("Restepfanne")).toEqual({ title: "Restepfanne", leftover: false });
  });
});

describe("ein Gericht am Tag", () => {
  it("für zwei Tage gekocht belegt den nächsten mit Resten", () => {
    const plan = setMeal([], DI, { title: "Lasagne", double: true }, MO);
    expect(brief(plan)).toEqual(["DI Lasagne x2", "MI Reste Lasagne"]);
    // Ein anderes Gericht am selben Tag nimmt auch dessen Reste mit.
    expect(brief(setMeal(plan, DI, { title: "Pfannkuchen" }, MO))).toEqual(["DI Pfannkuchen"]);
    expect(brief(clearMeal(plan, DI, MO))).toEqual([]);
    expect(brief(clearMeal(plan, MI, MO))).toEqual(["DI Lasagne"]);
  });
  it("„Reste von gestern“ macht aus gestern doppelt so viel, solange das noch geht", () => {
    expect(brief(setLeftover([meal(DI, "Linsen")], [], MI, MO))).toEqual(["DI Linsen x2", "MI Reste Linsen"]);
    const past = [meal(addDays(MO, -1), "Lasagne")];
    expect(setLeftover([], past, MO, MO)).toEqual([expect.objectContaining({ day: MO, title: "Lasagne", leftover: true, double: false })]);
    expect(leftoverFrom([meal(DI, "Linsen", { leftover: true })], MI)).toBeNull();
    expect(leftoverFrom([meal(DI, "Pizza bestellen")], MI)).toBeNull();
    expect(setLeftover([], [], MO, MO)).toEqual([]);
  });
  it("umhängen auf einen freien Tag macht den alten frei, auf einen vollen tauscht", () => {
    const plan = [meal(MI, "Wraps"), meal(SA, "Pizza")], free = moveMeal(plan, SA, FR, MO), swapped = moveMeal(plan, SA, MI, MO);
    expect(brief(free)).toEqual(["MI Wraps", "FR Pizza"]);
    expect(movedText(plan, free, SA, FR, MO)).toBe("Pizza gibt es jetzt am Freitag.");
    expect(brief(swapped)).toEqual(["MI Pizza", "SA Wraps"]);
    expect(movedText(plan, swapped, SA, MI, MO)).toBe("Getauscht: Am Mittwoch gibt es Pizza, am Samstag Wraps.");
    expect(moveMeal(swapped, MI, SA, MO)).toEqual(plan);
    expect(moveMeal(plan, MO, FR, MO)).toEqual(plan);
  });
  it("Reste ziehen mit um", () => {
    const pair = setMeal([meal(FR, "Pizza"), meal(SA, "Wraps")], DI, { title: "Lasagne", double: true }, MO);
    expect(brief(moveMeal(pair, DI, FR, MO))).toEqual(["DI Pizza", "MI Wraps", "FR Lasagne x2", "SA Reste Lasagne"]);
    expect(brief(moveMeal(pair, DI, MI, MO))).toEqual(["MI Lasagne x2", "DO Reste Lasagne", "FR Pizza", "SA Wraps"]);
    expect(brief(moveMeal(pair, FR, DI, MO))).toEqual(["DI Pizza", "FR Lasagne", "SA Wraps"]);
    expect(movedText(pair, moveMeal(pair, FR, DI, MO), FR, DI, MO)).toContain("Die Reste passten da nicht mehr hin.");
    // Reste allein lassen sich nicht verschieben.
    expect(moveMeal(pair, MI, SO, MO)).toEqual(pair);
    for (const from of [DI, FR, SA]) for (const to of [MO, DI, MI, DO, FR, SA]) { const days = moveMeal(pair, from, to, MO).map(({ day }) => day); expect(new Set(days).size, `${from} ${to}`).toBe(days.length); }
  });
  it("wird als Liste von Änderungen verschickt, mit dem Stand, den Damon kennt", () => {
    const before = [meal(DI, "Lasagne", { version: "17" }), meal(FR, "Pizza", { version: "18" })], after = setMeal(before, DI, { title: "Linsen", double: true }, MO), changes = changesBetween(before, after, MO);
    expect(changes).toEqual([{ day: DI, title: "Linsen", dish: null, leftover: false, double: true, note: null, before: "17" }, { day: MI, title: "Linsen", dish: null, leftover: true, double: false, note: null, before: null }]);
    expect(brief(applied(before, changes))).toEqual(brief(after));
    expect(changesBetween(before, clearMeal(before, FR, MO), MO)).toEqual([{ day: FR, title: null, dish: null, leftover: false, double: false, note: null, before: "18" }]);
    expect(changesBetween(before, before, MO)).toEqual([]);
  });
});

describe("Vorschläge", () => {
  it("sind höchstens drei, für den gefragten Tag, jeder mit eigenem Grund und anderer Art", () => {
    const ideas = mealIdeas(book(), DI);
    expect(ideas).toHaveLength(3);
    expect(ideas.every(({ day, reason }) => day === DI && /[.!]$/.test(reason))).toBe(true);
    expect(new Set(ideas.map(({ reason }) => reason)).size).toBe(3);
    expect(new Set(ideas.map(({ dish }) => kindOf(dish.title))).size).toBe(3);
  });
  it("wiederholen nichts, was gerade erst dran war oder noch kommt", () => {
    for (let back = 1; back < REST_DAYS - 1; back += 1) expect(titles({ past: [meal(addDays(MO, -back), "Milchreis mit Zimt und Zucker")] })).not.toContain("Milchreis mit Zimt und Zucker");
    expect(titles({ plan: [meal(SA, "pfannkuchen ")], past: [meal(addDays(MO, -30), "Pfannkuchen")] })).not.toContain("Pfannkuchen");
  });
  it("bieten nach Nudeln nicht gleich wieder Nudeln an", () => {
    for (const { dish } of mealIdeas(book({ plan: [meal(MO, "Lasagne")] }), DI).slice(0, 2)) expect(kindOf(dish.title)).not.toBe("nudeln");
  });
  it("sind unter der Woche schnell; was lange dauert, kommt am freien Tag", () => {
    for (const { dish } of mealIdeas(book({ plan: [] }), DI)) expect(dish.minutes).toBeLessThanOrEqual(50);
    const dishes = [own("Schmorbraten", 150, "1 kg Rinderbraten")];
    expect(titles({ dishes })).not.toContain("Schmorbraten");
    expect(mealIdeas(book({ dishes }), SA)[0]).toMatchObject({ dish: { title: "Schmorbraten" }, reason: "Am Samstag ist Zeit, es braucht gut eine Stunde." });
  });
  it("nehmen zuerst, wofür schon viel da ist", () => {
    const said: Said[] = ["Gnocchi", "Blattspinat", "Feta"].map((name) => ({ name, day: MO, how: "gekauft" }));
    expect(mealIdeas(book({ said }), DI)[0]).toMatchObject({ dish: { title: "Gnocchi-Pfanne mit Spinat und Feta" }, reason: "Dafür müsste schon alles da sein." });
    expect(titles({ said: said.slice(0, 2) })).toContain("Gnocchi-Pfanne mit Spinat und Feta");
    expect(mealIdeas(book({ shopping: [{ name: "Schupfnudeln" }, { name: "Sauerkraut" }] }), DI).find(({ dish }) => dish.title === "Schupfnudeln mit Sauerkraut")?.reason).toBe("Dafür steht schon etwas auf der Liste: Schupfnudeln und Sauerkraut.");
  });
  it("richten sich nach dem Wetter", () => {
    const wet = mealIdeas(book({ sky: sky(DI, 4, "nass") }), DI);
    expect(wet[0].dish.suits).toBe("kalt");
    expect(wet.map(({ reason }) => reason)).toContain("Es wird nass bei höchstens 4 Grad, da passt etwas Warmes.");
    expect(wet.some(({ dish }) => dish.suits === "heiss")).toBe(false);
    expect(mealIdeas(book({ sky: sky(DI, 31) }), DI)[0]).toMatchObject({ dish: { suits: "heiss" }, reason: "Bei 31 Grad bleibt der Herd besser aus." });
  });
  it("gehen ohne offenen Laden nur mit dem, was wohl da ist", () => {
    const now = { day: SO, time: "11:00" }, dishes = [own("Milchsuppe", 30, "1 l Milch, *Grieß")];
    const milk = mealIdeas(book({ now, plan: [], dishes }), SO).find(({ dish }) => dish.title === "Milchsuppe");
    // Eine Sache hat man vielleicht trotzdem, danach fragt er. Was auf der Liste steht, hat man sicher nicht.
    expect(milk?.reason ?? "Heute haben die Läden zu. Habt ihr noch Milch?").toBe("Heute haben die Läden zu. Habt ihr noch Milch?");
    for (const { needs } of mealIdeas(book({ now, plan: [] }), SO)) expect(needs.filter(({ state, optional }) => state === "fehlt" && !optional).length).toBeLessThanOrEqual(2);
    expect(mealIdeas(book({ now, plan: [] }), SO)).toHaveLength(3);
    expect(mealIdeas(book({ now, plan: [], dishes, shopping: [{ name: "Milch" }] }), SO).map(({ dish }) => dish.title)).not.toContain("Milchsuppe");
    const only = mealIdeas(book({ now, plan: [], dishes, bought: [{ name: "Milch", amount: null, day: SA }] }), SO);
    expect(only[0]).toMatchObject({ dish: { title: "Milchsuppe" }, reason: "Heute haben die Läden zu, dafür müsste aber alles da sein." });
  });
  it("lassen weg, was für diesen Tag abgelehnt ist, und bleiben sonst gleich", () => {
    const [first] = mealIdeas(book(), DI), next = mealIdeas(book({ dismissed: [first.key] }), DI);
    expect(mealIdeas(book(), DI)[0]).toEqual(first);
    expect(next.map(({ key }) => key)).not.toContain(first.key);
    expect(next).toHaveLength(3);
  });
  it("halten sich an „essen wir nicht“, und lassen weg, was geht", () => {
    const avoid = [{ name: "Fleisch", strict: false }, { name: "Pilze", strict: false }];
    const all = [DI, MI, DO, FR, SA, SO].flatMap((day) => mealIdeas(book({ avoid }), day));
    expect(all.length).toBeGreaterThan(12);
    expect(all.some(({ needs }) => needs.some(({ name }) => /hack|schinken|speck|hähnchen|würst|champignon/i.test(name)))).toBe(false);
    const [idea] = mealIdeas(book({ avoid, said: ["Schupfnudeln", "Sauerkraut", "Zwiebel"].map((name) => ({ name, day: MO, how: "gekauft" })) }), DI);
    expect(idea).toMatchObject({ dish: { title: "Schupfnudeln mit Sauerkraut" }, note: "ohne Speckwürfel" });
  });
  it("bringen öfter, was es oft gibt, und trotzdem Abwechslung", () => {
    const past = [20, 41, 62, 83].map((back) => meal(addDays(MO, -back), "Pfannkuchen"));
    const often = mealIdeas(book({ past }), DI);
    expect(often.map(({ dish }) => dish.title)).toContain("Pfannkuchen");
    expect(often.find(({ dish }) => dish.title === "Pfannkuchen")?.reason).toBe("Das gibt es bei euch oft.");
    expect(often).toHaveLength(3);
  });
  it("füllen eine ganze Woche, ohne sich zu wiederholen", () => {
    const week = weekIdeas(book({ plan: [meal(MI, "Lasagne", { double: true }), meal(DO, "Lasagne", { leftover: true })] }));
    expect(week.map(({ day }) => day)).toEqual([MO, DI, FR, SA, SO]);
    expect(new Set(week.map(({ dish }) => dish.title)).size).toBe(5);
    const kinds = week.map(({ dish }) => kindOf(dish.title));
    expect(kinds.every((kind, index) => index === 0 || kind !== kinds[index - 1] || index === 2)).toBe(true);
    expect(weekIdeas(book({ plan: [MO, DI, MI, DO, FR, SA, SO].map((day) => meal(day, "Suppe")) }))).toEqual([]);
  });
  it("halten Lieferdienst und Restaurant nicht für Gerichte", () => {
    const past = ["Pizza bestellen", "Essen gehen", "Ratatouille"].map((title) => meal(addDays(MO, -20), title));
    expect(knownDishes([], [...past, meal(addDays(MO, -19), "Ratatouille", { leftover: true })]).filter((one) => one.own).map(({ title }) => title)).toEqual(["Ratatouille"]);
  });
});

const NOTHING: Pantry = { shopping: [], cart: [], bought: [], said: [], cooked: [] };
const basic = (title: string) => BASICS.find((one) => one.title === title)!;

describe("Zutaten", () => {
  it("stehen für alle da, die mitessen, und doppelt, wenn es für zwei Tage reicht", () => {
    const entry = meal(DI, "Lasagne");
    expect(ingredientsFor(entry, basic("Lasagne"), 2).find(({ name }) => name === "Hackfleisch")?.amount).toBe("300 g");
    expect(ingredientsFor({ ...entry, double: true }, basic("Lasagne"), 2).find(({ name }) => name === "Hackfleisch")?.amount).toBe("600 g");
    expect(ingredientsFor({ ...entry, double: true }, { ...basic("Lasagne"), portions: 4 }, 2).find(({ name }) => name === "Milch")?.amount).toBe("400 ml");
    expect(ingredientsFor({ ...entry, leftover: true }, basic("Lasagne"), 2)).toEqual([]);
    expect(ingredientsFor({ ...entry, note: "ohne Speckwürfel" }, basic("Schupfnudeln mit Sauerkraut"), 2).map(({ name }) => name)).not.toContain("Speckwürfel");
  });
  it("kommen vom Vorrat, wenn der Haushalt nur den Namen kennt", () => {
    const dishes = knownDishes([{ ...own("Pfannkuchen", null, ""), id: "r1" }], []);
    expect(dishFor({ title: "Pfannkuchen", dish: "r1" }, dishes)).toMatchObject({ id: "r1", minutes: 25, steps: expect.arrayContaining([expect.stringContaining("Mehl")]) });
    expect(dishFor({ title: "Bratkartoffeln mit Spiegelei, dazu Gurkensalat", dish: null }, dishes).title).toBe("Bratkartoffeln mit Spiegelei");
    expect(dishFor({ title: "Irgendwas", dish: null }, dishes).ingredients).toEqual([]);
    // Den kurzen Namen versteht er, solange nur ein Gericht so anfängt.
    expect(dishFor({ title: "Kartoffelsuppe", dish: null }, dishes)).toMatchObject({ title: "Kartoffelsuppe", ingredients: expect.arrayContaining([expect.objectContaining({ name: "Kartoffeln" })]) });
    expect(dishFor({ title: "Nudeln", dish: null }, dishes).ingredients).toEqual([]);
  });
  it("sagen, woher Damon das weiß, und trennen Gesagtes von Vermutetem", () => {
    const list = "Lasagneplatten, Tomaten, Milch, Zwiebeln, *Mehl, Mozzarella".split(", ").map(ingredient);
    const pantry: Pantry = { ...NOTHING, shopping: [{ name: "Tomate" }], cart: [{ name: "Bio-Milch" }], bought: [{ name: "Zwiebel", amount: null, day: addDays(MO, -9) }, { name: "Lasagneplatten", amount: null, day: addDays(MO, -90) }], said: [{ name: "Mozzarella", day: MO, how: "abgehakt" }] };
    const needs = needsFor(list, pantry, MO);
    expect(needs.map(({ name, state, source }) => [name, state, source])).toEqual([["Lasagneplatten", "fehlt", null], ["Tomaten", "liste", null], ["Milch", "wagen", null], ["Zwiebeln", "vielleicht", "gelistet"], ["Mehl", "vielleicht", "vorrat"], ["Mozzarella", "da", "abgehakt"]]);
    expect(toBuy(needs).map(({ name }) => name)).toEqual(["Lasagneplatten"]);
  });
  it("glauben nur so lange daran, wie es sich hält, und richten sich nach dem letzten Wort", () => {
    const said: Said[] = [{ name: "Milch", day: MO, how: "gekauft" }, { name: "Reis", day: MO, how: "gekauft" }];
    expect(knowledgeOf("Milch", false, { ...NOTHING, said }, addDays(MO, 5)).state).toBe("da");
    expect(knowledgeOf("Milch", false, { ...NOTHING, said }, addDays(MO, 6)).state).toBe("fehlt");
    expect(knowledgeOf("Reis", true, { ...NOTHING, said }, addDays(MO, 30)).state).toBe("da");
    expect(knowledgeOf("Milch", false, { ...NOTHING, said: [...said, { name: "Milch", day: DI, how: "alle" }] }, DI)).toEqual({ state: "fehlt", source: "alle", since: DI });
  });
  it("sind nach dem Kochen wohl aufgebraucht, der Vorrat nicht, und Reste verbrauchen nichts", () => {
    const cooked = cookedFrom([meal(DI, "Pfannkuchen"), meal(MI, "Pfannkuchen", { leftover: true })], BASICS), said: Said[] = [{ name: "Eier", day: MO, how: "gekauft" }, { name: "Mehl", day: MO, how: "abgehakt" }];
    expect(cooked).toHaveLength(1);
    expect(knowledgeOf("Eier", false, { ...NOTHING, said, cooked }, MI)).toEqual({ state: "fehlt", source: "verbraucht", since: DI });
    expect(knowledgeOf("Mehl", true, { ...NOTHING, said, cooked }, MI).state).toBe("da");
  });
  it("erkennen Ein- und Mehrzahl, werfen aber nichts zusammen", () => {
    expect(sameArticle("Tomaten", "Tomate")).toBe(true);
    expect(sameArticle("Bio-Milch", "milch")).toBe(true);
    expect(sameArticle("Salatgurke", "Gurke")).toBe(true);
    expect(sameArticle("Kokosmilch", "Milch")).toBe(false);
    expect(sameArticle("Eis", "Ei")).toBe(false);
    expect(sameArticle("Gehackte Tomaten", "Tomaten")).toBe(false);
    expect(sameArticle("Ei", "Eier")).toBe(true);
    expect(sameArticle("Eier", "Eis")).toBe(false);
  });
});

describe("der Kühlschrank", () => {
  const plan = [meal(SA, "Pizza Margherita"), meal(DO, "Pfannkuchen"), meal(MO, "Gemüsecurry mit Reis"), meal(DI, "Gemüsecurry mit Reis", { leftover: true }), meal(FR, "Gemüse-Omelett")];
  const stock = (pantry = NOTHING) => stockFor(plan, BASICS, 2, pantry, MO);
  it("fasst über die Tage zusammen: einmal, mit Menge und allen Tagen dafür, ohne die Reste", () => {
    expect(stock().filter(({ name }) => name === "Paprika")).toEqual([expect.objectContaining({ amount: "2", place: "gemuese", state: "fehlt", uses: [{ day: MO, title: "Gemüsecurry mit Reis" }, { day: FR, title: "Gemüse-Omelett" }] })]);
    expect(stock().find(({ name }) => name === "Eier")).toMatchObject({ amount: "8", place: "kuehl" });
    expect(stock().some(({ uses }) => uses.some(({ day }) => day === DI))).toBe(false);
  });
  it("sagt dazu, was sicher ist und was nicht", () => {
    const one = [meal(DO, "Pfannkuchen")];
    expect(stockText(stockFor(one, BASICS, 2, NOTHING, MO))).toBe("Drei Sachen fehlen wohl noch. Was blass ist, vermute ich nur.");
    expect(stockText([])).toContain("Noch ist nichts geplant.");
    const bare = withoutIngredients([...one, meal(FR, "Omas Auflauf"), meal(SA, "Omas Auflauf", { leftover: true }), meal(DI, "Essen gehen")], BASICS);
    expect(bare).toEqual(["Omas Auflauf"]);
    expect(stockText([], { planned: true, bare })).toBe("Ein Gericht ist noch ohne Zutaten. Schreibt sie in der Woche dazu.");
    expect(stockText(stockFor(one, BASICS, 2, NOTHING, MO), { planned: true, bare })).toBe("Drei Sachen fehlen wohl noch, und ein Gericht ist ohne Zutaten.");
    expect(stockText([], { planned: true })).toBe("Für die geplanten Tage muss nichts da sein.");
    expect(knowledgeText({ state: "da", source: "gekauft", since: addDays(MO, -1) }, MO)).toBe("gestern gekauft");
    expect(knowledgeText({ state: "vielleicht", source: "gelistet", since: addDays(MO, -3) }, MO)).toBe("war vor drei Tagen auf der Liste");
  });
});

describe("was Damon fragt und sagt", () => {
  const now = { day: MO, time: "11:00" };
  it("fragt am späten Vormittag nach heute, und nur einmal am Tag", () => {
    const base = { now, plan: [] as Planned[], dismissed: [] as string[] };
    expect(mealToAsk(base)).toBe("heute");
    expect(mealToAsk({ ...base, now: { day: MO, time: "10:29" } })).toBeNull();
    expect(mealToAsk({ ...base, now: { day: MO, time: "18:30" } })).toBeNull();
    expect(mealToAsk({ ...base, dismissed: [MEAL_LATER] })).toBeNull();
    expect(mealToAsk({ ...base, dismissed: [MEAL_ASKED] })).toBeNull();
    expect(mealToAsk({ ...base, plan: [meal(MO, "Suppe")] })).toBeNull();
  });
  it("fragt sonntags nach der Woche, wenn dort viel frei ist", () => {
    const sunday = { now: { day: SO, time: "11:00" }, plan: [meal(SO, "Suppe")], dismissed: [] as string[] };
    expect(mealToAsk(sunday)).toBe("woche");
    expect(mealToAsk({ ...sunday, plan: [] })).toBe("heute");
    expect(mealToAsk({ ...sunday, plan: [SO, ...[1, 2, 3, 4].map((n) => addDays(SO, n))].map((day) => meal(day, "Suppe")) })).toBeNull();
  });
  it("fragt nach dem Grund höchstens einmal am Tag, und nicht bei Lieblingsessen", () => {
    expect(asksWhy({ past: [], dismissed: [] }, "Lasagne")).toBe(true);
    expect(asksWhy({ past: [], dismissed: [MEAL_WHY] }, "Lasagne")).toBe(false);
    expect(asksWhy({ past: [meal(DI, "Lasagne"), meal(FR, "Lasagne")], dismissed: [] }, "Lasagne")).toBe(false);
  });
  it("nennt, was fehlt, und warnt vor geschlossenen Läden", () => {
    const needs = needsFor("Lasagneplatten, Mozzarella".split(", ").map(ingredient), NOTHING, MO);
    expect(plannedText(meal(DO, "Lasagne"), needs, now)).toBe("Am Donnerstag gibt es Lasagne. Dafür fehlt wohl noch: Lasagneplatten und Mozzarella. Soll das auf die Einkaufsliste?");
    expect(plannedText(meal(SO, "Lasagne"), needs, now)).toContain("Sonntag haben die Läden zu, kauf also spätestens am Samstag ein.");
    expect(plannedText(meal(DI, "Lasagne", { double: true }), [], now)).toBe("Morgen gibt es Lasagne, am Mittwoch dann die Reste.");
    expect(plannedText(meal(MO, "Lasagne", { leftover: true }), [], now)).toBe("Heute gibt es Reste: Lasagne. Dafür brauchst du nichts.");
    expect(plannedText(meal(DI, "Omelett", { note: "ohne Pilze" }), [], now)).toBe("Morgen gibt es Omelett, ohne Pilze.");
  });
  it("antwortet auf „Was gibt es heute?“", () => {
    expect(answerFor({ plan: [meal(MO, "Lasagne", { leftover: true })], now }, MO)).toBe("Heute gibt es Reste: Lasagne.");
    expect(answerFor({ plan: [], now }, DI)).toBe("Morgen ist noch nichts geplant.");
    expect(mealName({ title: "Reste", leftover: true })).toBe("Reste");
    expect([1, 7, 12, 21, 30, 90].map(agoText)).toEqual(["vor einem Tag", "vor einer Woche", "vor zwölf Tagen", "vor drei Wochen", "vor vier Wochen", "vor drei Monaten"]);
  });
});
