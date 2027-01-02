import { describe, expect, it } from "vitest";

import { signOf } from "@/wohnung/antwortzeichen";
import { beatOf, leads, meaningOf, SENSES, shadeOf, topicOf } from "@/wohnung/sinn";
import type { Headline, HomeState, Slip } from "@/wohnung/vertrag";
import { aboutHeadline, aboutPinned, aboutSlip, BACK, gist, newRoutine, storyOf, type Answer, type Talk } from "@/wohnung/worte";

const NOW = { day: "2027-01-01", time: "12:00" };
const slip = (id: string, more: Partial<Slip> = {}): Slip => ({ id, title: id, head: "", note: "", picture: { kind: "aufgabe", name: "aufgabe" }, tone: "#fff", day: NOW.day, time: null, done: false, late: false, routine: false, can: ["done", "later", "move", "remove"], ...more });
const senses = ({ answers }: Talk) => answers.map((answer) => meaningOf(answer, answers).sense);
const line = (answers: readonly Answer[]): Talk => ({ text: "", answers });

describe("Was eine Antwort bedeutet", () => {
  it("liest an einem Zettel ab, was jede Antwort tut", () => {
    expect(senses(aboutSlip(slip("damon:1"), "heute", NOW))).toEqual(["done", "clock", "day", "remove"]);
    expect(senses(aboutSlip(slip("haushalt:1", { can: ["done", "later", "move", "skip"] }), "heute", NOW))).toEqual(["done", "clock", "day", "skip"]);
    expect(senses(aboutSlip(slip("ware:1", { can: ["done", "remove"] }), "kueche", NOW))).toEqual(["done", "no", "remove"]);
    expect(senses(aboutPinned(slip("damon:1"), NOW))).toEqual(["done", "clock", "day", "remove", "back"]);
  });
  it("hält „zu“ neben einer Handlung für ein Nein und sonst für „gut so“", () => {
    expect(senses(aboutSlip(slip("damon:1", { done: true, can: ["reopen"] }), "heute", NOW))).toEqual(["undo", "fine"]);
    expect(senses(aboutSlip(slip("routine:1", { can: ["remove"] }), "gaming", NOW))).toEqual(["fine", "remove"]);
    expect(senses(line([{ label: "Ja, fang an", then: { act: "picture" } }, { label: "Lass es stehen", close: true }]))).toEqual(["paint", "no"]);
    expect(senses(line([{ label: "Alles klar", close: true }]))).toEqual(["fine"]);
  });
  it("gibt der Uhr ihre Zeit und dem Kalenderblatt seinen Tag", () => {
    const [, later, other] = aboutSlip(slip("damon:1"), "heute", NOW).answers, inside = (answer: Answer) => ("then" in answer && answer.then.act === "say" ? answer.then.line.answers : []);
    expect(inside(later).map((answer) => meaningOf(answer))).toEqual([{ sense: "clock", minutes: 30 }, { sense: "clock", minutes: 60 }, { sense: "clock", time: "15:00" }, { sense: "clock", time: "18:00" }]);
    expect(meaningOf(inside(other)[0])).toEqual({ sense: "day", day: "2027-01-02" }); expect(senses(line(inside(other))).at(-1)).toBe("no");
  });
  it("kennt auch Vorschläge, Zeitung, Routinen und Wege", () => {
    expect(senses(line([{ label: "Ja", call: { do: "suggestion", key: "x", yes: true, time: "" } }, { label: "Nein", call: { do: "suggestion", key: "x", yes: false, time: "" } }]))).toEqual(["yes", "no"]);
    expect(senses(aboutHeadline({ id: "1", title: "a", text: "b", source: "c", href: "https://a.b", at: "" }, { aloud: false, canSpeak: true, today: NOW.day }))).toEqual(["next", "read", "paper", "aloud", "no"]);
    expect(new Set(senses(newRoutine("dehnen", NOW.day)))).toEqual(new Set(["routine", "write"]));
    expect(meaningOf({ label: "Routinen", href: "/routinen" }).sense).toBe("routine"); expect(meaningOf({ label: "Zur Liste", room: "kueche" }).sense).toBe("shop"); expect(meaningOf(BACK).sense).toBe("back");
    // „Was noch?“ führt zu Gemischtem, also verrät das Zeichen nichts Falsches.
    expect(meaningOf({ label: "Was noch?", then: { act: "say", line: aboutSlip(slip("damon:2"), "heute", NOW) } }).sense).toBe("more");
  });
  it("hebt nur hervor, was die Sache zu Ende bringt", () => {
    expect(leads(aboutSlip(slip("damon:1"), "heute", NOW).answers)).toBe(true);
    expect(leads(newRoutine("dehnen", NOW.day).answers)).toBe(false); expect(leads([])).toBe(false);
    expect(leads([{ label: "Gut so", close: true }])).toBe(false);
    const dish = (title: string): Answer => ({ label: title, picture: { kind: "gericht", name: "teller" }, call: { do: "meal", step: { kind: "set", day: NOW.day, title, note: null, double: false } } });
    expect(leads([dish("Lasagne"), { label: "Nein, so lassen", close: true }])).toBe(true); expect(leads([dish("Lasagne"), dish("Pizza")])).toBe(false);
  });
});

describe("Worum es geht", () => {
  const entry = (slips: Slip[]) => ({ day: NOW.day, holiday: null, slips });
  const state: Pick<HomeState, "today" | "calendar" | "shopping" | "routines"> = { today: [slip("damon:1"), slip("haushalt:1")], calendar: [entry([slip("damon:9")])], shopping: { status: "da", reason: "", open: [slip("ware:1")], cart: [slip("ware:2")], usual: [] }, routines: [slip("routine:1")] };
  it("findet den einen Zettel, auch im Kalender und nach dem Abhaken", () => {
    expect(topicOf(aboutSlip(state.today[0], "heute", NOW).answers, state)).toBe(state.today[0]);
    expect(topicOf(aboutPinned(slip("damon:9"), NOW).answers, state)).toBe(state.calendar[0].slips[0]);
    expect(topicOf([{ label: "Rückgängig", call: { do: "undo", undo: { was: "haushalt-offen", id: "1" } } }], state)).toBe(state.today[1]);
    expect(topicOf([{ label: "Rückgängig", call: { do: "undo", undo: { was: "wagen", ids: ["2"], cart: false } } }], state)).toBe(state.shopping.cart[0]);
  });
  it("zeigt nichts, wenn es um mehreres oder um nichts Bestimmtes geht", () => {
    expect(topicOf([{ label: "Rückgängig", call: { do: "undo", undo: { was: "wagen", ids: ["1", "2"], cart: false } } }], state)).toBeNull();
    expect(topicOf([BACK], state)).toBeNull(); expect(topicOf([], state)).toBeNull();
    expect(topicOf([{ label: "Ja", call: { do: "idea", id: 3, yes: true } }], state)).toBe("idea");
  });
});

describe("Eine Meldung", () => {
  const news = (more: Partial<Headline> = {}): Headline => ({ id: "1", title: "Rhein steigt weiter", text: "Der Pegel in Köln steigt. Am Sonntag soll er fallen.", source: "Tagesschau", href: "https://www.tagesschau.de/inland/rhein-100.html", at: new Date(2027, 0, 1, 11, 20).toISOString(), ...more });
  it("sagt, woher und von wann sie ist", () => {
    expect(storyOf(news(), NOW.day)).toEqual({ from: "Tagesschau · 11:20", head: "Rhein steigt weiter", sign: "paper" });
    expect(storyOf(news({ at: new Date(2026, 11, 31, 18, 5).toISOString() }), NOW.day).from).toBe("Tagesschau · gestern, 18:05");
    expect(storyOf(news({ at: "" }), NOW.day).from).toBe("Tagesschau");
  });
  it("nimmt den ersten Satz, ohne ihn zu verändern", () => {
    expect(gist(news())).toBe("Der Pegel in Köln steigt.");
    expect(gist(news({ text: "Am 3. Januar kommt Dr. Weber nach Köln. Danach nicht mehr." }))).toBe("Am 3. Januar kommt Dr. Weber nach Köln.");
    expect(gist(news({ text: "Die Bilanz fällt gemischt aus. Danach ist Ruhe." }))).toBe("Die Bilanz fällt gemischt aus.");
    const long = "Ein Satz, der nicht enden will, weil ".repeat(8), short = gist(news({ text: long })); expect(short.length).toBeLessThan(154); expect(long.startsWith(short.slice(0, -2))).toBe(true);
    expect(gist(news({ text: "Rhein steigt weiter" }))).toBe("");
  });
  it("trägt das Zeichen ihres Fachs", () => {
    expect(["ausland/a", "wirtschaft/b", "wissen/c", "inland/d"].map((way) => beatOf(`https://www.tagesschau.de/${way}.html`))).toEqual(["world", "money", "science", "paper"]); expect(beatOf("https://www1.wdr.de/nrw/rheinland/koeln-100.html")).toBe("near");
  });
});

describe("Die Zeichen", () => {
  it("gibt es für jede Bedeutung, sauber gezogen und in ihrem Raster", () => {
    for (const meaning of [...SENSES.map((sense) => ({ sense })), { sense: "clock" as const, minutes: 30 }, { sense: "clock" as const, minutes: 60 }, { sense: "clock" as const, time: "18:30" }]) {
      const { ink, fill } = signOf(meaning); expect(ink, meaning.sense).not.toMatch(/NaN|undefined|Infinity/); expect(fill).not.toMatch(/NaN|undefined/); expect(shadeOf(meaning)).toBeTruthy();
      for (const [, x, y] of ink.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)) { expect(Number(x), meaning.sense).toBeGreaterThan(-1); expect(Number(x)).toBeLessThan(25); expect(Number(y), meaning.sense).toBeGreaterThan(-1); expect(Number(y)).toBeLessThan(25); }
    }
    expect(signOf({ sense: "day", day: "2027-01-09" }).number).toBe("9"); expect(signOf({ sense: "clock", time: "15:00" }).ink).not.toBe(signOf({ sense: "clock", time: "18:00" }).ink);
  });
});
