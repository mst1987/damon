import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { saveIdeas } from "@/lib/alltag";
import * as aufgaben from "@/lib/aufgaben";
import { database, openDatabase } from "@/lib/db";
import type { Line } from "@/lib/tipps";
import { calendarStart, loadHome, remarksFor, shoppingOf, streakOf, taskSlip } from "@/lib/wohnung";
import { addDays } from "@/lib/zeit";
import type { HomeState } from "@/wohnung/vertrag";

/** Ein Donnerstag. Der Januar 2027 beginnt an einem Freitag. */
const TODAY = "2027-01-07";
const NOW = { day: TODAY, time: "14:00" };

const household = {
  tag: TODAY,
  aufgaben: [{ id: "bad", titel: "Bad putzen", faellig: "2027-01-05", uhrzeit: null, wiederkehrend: true }],
  erledigt: [{ id: "glas", titel: "Altglas", uhrzeit: null, wiederkehrend: false }],
  demnaechst: [{ id: "rest", titel: "Restmüll", faellig: "2027-01-09", uhrzeit: "18:30", wiederkehrend: true }],
  einkauf: [
    { id: "nudeln", name: "Spaghetti", menge: "2 Packungen", kategorie: "Trocken & Vorrat", seit: "2027-01-04" },
    { id: "milch", name: "Milch", menge: "2 l", kategorie: "Kühlregal", seit: TODAY },
    { name: "Alt", kategorie: "Sonstiges" },
  ],
  imWagen: [{ id: "brot", name: "Brot", menge: null, kategorie: "Sonstiges" }],
  essen: null,
};

beforeEach(() => {
  vi.stubEnv("HAUSHALT_URL", "https://haushalt.example");
  vi.stubEnv("HAUSHALT_SECRET", "geheim");
  vi.stubEnv("ANTHROPIC_API_KEY", "");
  vi.stubGlobal("fetch", vi.fn(async () => Response.json(household)));
  (globalThis as { damonDb?: unknown }).damonDb = openDatabase(":memory:");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const add = (title: string, day: string | null = TODAY, time: string | null = null) => aufgaben.createTask({ title, day, time });
const find = (home: HomeState, title: string) => home.today.find((slip) => slip.title === title)!;
const on = (home: HomeState, day: string) => home.calendar.find((entry) => entry.day === day)!;

describe("Zettel für heute", () => {
  it("hängen nach Uhrzeit, ohne Uhrzeit das Älteste zuerst und Geschafftes zuletzt", async () => {
    add("Später", TODAY, "18:00");
    add("Früh", TODAY, "09:00");
    add("Ohne Zeit");
    add("Liegt", "2026-12-30", "08:00");
    aufgaben.completeTask(add("Fertig"), TODAY);
    const home = await loadHome({}, NOW);
    expect(home.today.map(({ title, head }) => [title, head])).toEqual([
      ["Früh", "09:00"], ["Später", "18:00"], ["Liegt", "seit 8 Tagen"], ["Bad putzen", "seit 2 Tagen"], ["Ohne Zeit", ""], ["Altglas", ""], ["Fertig", ""],
    ]);
    expect(home.today.filter(({ late }) => late).map(({ title }) => title)).toEqual(["Früh", "Liegt", "Bad putzen"]);
  });

  it("bieten nur an, was auch geht", async () => {
    add("Eigene");
    add("Irgendwann", null);
    aufgaben.createRoutine({ title: "Dehnen", days: "4", time: null }, TODAY);
    const home = await loadHome({ task: aufgaben.upcomingTasks(TODAY)[0].id }, NOW);
    expect(find(home, "Eigene").can).toEqual(["done", "later", "move", "remove"]);
    expect(find(home, "Dehnen")).toMatchObject({ can: ["done", "later", "skip"], routine: true, note: "Routine" });
    expect(find(home, "Bad putzen")).toMatchObject({ can: ["done", "later", "move", "skip"], note: "Haushalt", picture: { kind: "aufgabe", name: "bad" } });
    expect(find(home, "Altglas").can).toEqual(["reopen"]);
    expect(find(home, "Irgendwann").can).toEqual(["done", "move", "remove"]);
  });

  it("zeigen für Geschafftes nur eine Uhrzeit, die an dem Tag galt", () => {
    const item = { id: "a", source: "damon", title: "A", day: "2027-01-04", time: "09:00", routine: false } as const;
    expect(taskSlip(item, "2027-01-04", NOW)).toMatchObject({ head: "09:00", day: "2027-01-04", done: true, can: [] });
    expect(taskSlip(item, TODAY, NOW)).toMatchObject({ head: "", day: TODAY, time: null, can: ["reopen"] });
  });
});

describe("Wochentafel", () => {
  it("umfasst 42 Tage ab dem Montag, in dessen Woche der Monat beginnt", async () => {
    expect(calendarStart(TODAY)).toBe("2026-12-28");
    const { calendar } = await loadHome({}, NOW);
    expect(calendar).toHaveLength(42);
    expect([calendar[0].day, calendar.at(-1)!.day]).toEqual(["2026-12-28", "2027-02-07"]);
    expect(calendar.filter(({ holiday }) => holiday).map(({ day }) => day)).toEqual(["2027-01-01"]);
  });

  it("zeigt Geschafftes, Liegengebliebenes, Kommendes und die Aussicht auf Routinen", async () => {
    aufgaben.completeTask(add("Alt", "2026-12-29"), "2026-12-30");
    add("Zu lange her", "2026-11-01");
    add("Liegt", "2027-01-04");
    add("Zahnarzt", "2027-01-12", "11:00");
    aufgaben.createRoutine({ title: "Laufen", days: "24", time: "18:00" }, TODAY);
    const home = await loadHome({}, NOW);
    expect(on(home, "2026-12-29").slips).toEqual([]);
    expect(on(home, "2026-12-30").slips).toMatchObject([{ title: "Alt", done: true, can: [] }]);
    expect(on(home, "2027-01-04").slips).toMatchObject([{ title: "Liegt", late: true }]);
    expect(on(home, "2027-01-09").slips).toMatchObject([{ title: "Restmüll", id: "haushalt:rest", can: [] }]);
    expect(on(home, "2027-01-12").slips.map(({ title, routine, can }) => [title, routine, can.length])).toEqual([["Zahnarzt", false, 3], ["Laufen", true, 0]]);
    // Heute steht der echte Eintrag da, nicht die Aussicht, und an vergangenen Tagen gar nichts.
    expect(on(home, TODAY).slips.find(({ title }) => title === "Laufen")?.id).toMatch(/^damon:/);
    expect(on(home, "2027-01-05").slips.map(({ title }) => title)).toEqual(["Bad putzen"]);
    const ids = home.calendar.flatMap(({ slips }) => slips.map(({ id }) => id));
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("Einkauf", () => {
  it("steht in der Reihenfolge des Ladens, der Wagen daneben", async () => {
    const { shopping } = await loadHome({}, NOW);
    expect(shopping.open.map(({ id, title, head, note }) => [id, title, head, note])).toEqual([
      ["ware:milch", "Milch", "2 l", ""], ["ware:nudeln", "Spaghetti", "2 Packungen", "seit 3 Tagen"], ["ware:?2Alt", "Alt", "", ""],
    ]);
    expect(shopping.open.map(({ can }) => can)).toEqual([["done", "remove"], ["done", "remove"], []]);
    expect(shopping.cart).toMatchObject([{ id: "ware:brot", done: true, can: ["reopen", "remove"], picture: { kind: "ware", name: "brot" } }]);
  });

  it("sagt in einem Satz, warum er fehlt", () => {
    expect(shoppingOf({ status: "aus" }, [], TODAY).reason).toBe("Die Einkaufsliste kommt aus dem Haushaltshilfer, und mit dem bin ich noch nicht verbunden.");
    expect(shoppingOf({ status: "fehler", reason: "Er ist gerade nicht erreichbar." }, [], TODAY)).toMatchObject({ status: "fehler", open: [], reason: expect.stringMatching(/nicht erreichbar\.$/) });
  });
});

describe("Routinen", () => {
  it("meinen mit Abhaken den heutigen Eintrag", async () => {
    aufgaben.createRoutine({ title: "Dehnen", days: "1234567", time: "08:00" }, TODAY);
    aufgaben.createRoutine({ title: "Putzen", days: "6", time: null }, TODAY);
    let home = await loadHome({}, NOW);
    expect(home.routines).toMatchObject([
      { title: "Dehnen", head: "Jeden Tag", note: "08:00 Uhr", done: false, late: true, can: ["done", "remove"], day: TODAY },
      { title: "Putzen", head: "Samstags", note: "", can: ["remove"], day: null, dots: ["frei", "frei", "frei", "frei", "frei", "offen", "frei"] },
    ]);
    aufgaben.completeTask(find(home, "Dehnen").id.slice(6), TODAY);
    home = await loadHome({}, NOW);
    expect(home.routines[0]).toMatchObject({ done: true, late: false, can: ["reopen", "remove"] });
    expect(home.streak).toMatchObject({ days: 1, done: 1, due: 1 });
  });

  it("zählen Tage in Folge; heute unterbricht nicht, und freie Tage auch nicht", () => {
    const rows = [
      { day: "2027-01-02", done: 1, due: 2 }, { day: "2027-01-04", done: 2, due: 2 }, { day: "2027-01-06", done: 1, due: 1 }, { day: TODAY, done: 0, due: 2 },
    ];
    const streak = streakOf(rows, TODAY);
    expect(streak).toMatchObject({ days: 2, done: 4, due: 7 });
    expect(streak.grid).toHaveLength(35);
    // Das Raster endet mit dem Sonntag dieser Woche: Mo bis Do sind die Plätze 28 bis 31.
    expect(streak.grid.slice(26)).toEqual([0.5, null, 1, null, 1, 0, null, null, null]);
    expect(streakOf([...rows.slice(0, 3), { day: TODAY, done: 2, due: 2 }], TODAY).days).toBe(3);
    expect(streakOf([], TODAY)).toMatchObject({ days: 0, done: 0, due: 0 });
  });

  it("kennen Serien, die länger sind als das Raster", () => {
    const rows = Array.from({ length: 60 }, (_, index) => ({ day: addDays(TODAY, index - 60), done: 1, due: 1 }));
    expect(streakOf(rows, TODAY).days).toBe(60);
  });
});

describe("Was Damon sagt", () => {
  const quiet = { now: NOW, closed: false, due: null, household: { status: "aus" } } as const;
  const tip = (key: string, link?: { href: string; text: string }): Line => ({ kind: "tipp", key, label: key, short: key, picture: "uhr", text: "Ein Tipp.", ...(link && { link }) });

  it("beginnt mit dem, was ansteht, und bietet Hilfe nur mit Claude an", async () => {
    const id = add("Zahnarzt", TODAY, "14:10");
    let home = await loadHome({}, NOW);
    expect(home.due).toBe(`damon:${id}`);
    expect(home.remarks[0]).toEqual({
      key: `dran:damon:${id}`,
      label: "Gleich dran",
      text: "Gleich um 14:10 steht „Zahnarzt“ an.",
      replies: [
        { label: "Erledigt", call: { do: "complete", id: `damon:${id}` } },
        { label: "30 Min. später", call: { do: "later", id: `damon:${id}`, minutes: 30 } },
      ],
    });
    expect(home.remarks.some(({ key }) => key === "tag")).toBe(false);
    expect(home.talk).toMatchObject({ ready: false, reason: expect.stringMatching(/Claude/) });
    vi.stubEnv("ANTHROPIC_API_KEY", "probe");
    home = await loadHome({}, NOW);
    expect(home.remarks[0].replies.at(-1)).toEqual({ label: "Hilf mir dabei", ask: "Hilf mir bei „Zahnarzt“." });
    expect(home.talk).toEqual({ ready: true, reason: "" });
  });

  it("führt in ein Zimmer oder ins Gespräch statt auf eine andere Seite", () => {
    const lines = [
      tip("laden", { href: "/einkauf", text: "Zur Liste" }), tip("frei", { href: "/chat", text: "Mit mir planen" }),
      tip("mehr", { href: "/chat?frage=ideen", text: "Ja, bitte" }), tip("abend", { href: "/abend", text: "Tag abschließen" }),
    ];
    expect(remarksFor({ ...quiet, lines }, true).map(({ replies }) => replies)).toEqual([
      [{ label: "Zur Liste", room: "kueche" }], [{ label: "Mit mir planen", room: "arbeit" }],
      [{ label: "Ja, bitte", ask: "Was könnte ich heute angehen?" }], [{ label: "Tag abschließen", href: "/abend" }],
    ]);
    expect(remarksFor({ ...quiet, lines }, false)[2].replies).toEqual([]);
  });

  it("hängt an Vorschläge und Ideen dieselben Antworten wie die Liste", async () => {
    add("Liegt", "2027-01-03");
    saveIdeas([{ text: "Koch vor.", reason: "Morgen wird es spät.", action: { kind: "einkauf", names: ["Reis"] } }], TODAY);
    const { remarks } = await loadHome({}, NOW);
    const { key, replies } = remarks.find(({ text }) => text.startsWith("„Liegt“"))!;
    expect(replies).toMatchObject([
      { label: expect.stringMatching(/^Ja, um/), call: { do: "suggestion", key, yes: true, time: expect.stringMatching(/^\d\d:\d\d$/) } },
      { label: "Nein", call: { do: "suggestion", key, yes: false } },
    ]);
    expect(remarks.find(({ label }) => label === "Idee")).toMatchObject({
      text: "Koch vor. Morgen wird es spät.",
      replies: [{ label: "Auf die Liste", call: { do: "idea", yes: true } }, { label: "Nein danke", call: { do: "idea", yes: false } }],
    });
  });

  it("fragt nach Verpasstem, bei Routinen mit „Heute nicht“", async () => {
    add("Anruf", TODAY, "09:00");
    aufgaben.createRoutine({ title: "Dehnen", days: "4", time: "08:00" }, TODAY);
    const asked = (await loadHome({}, NOW)).remarks.filter(({ key }) => key.startsWith("frage:"));
    expect(asked.map(({ replies }) => replies.map(({ label }) => label)).sort()).toEqual([["Erledigt", "Auf morgen"], ["Erledigt", "Heute nicht"]]);
  });

  it("grüßt zum ersten Tipp, schweigt nach Feierabend und sagt, wenn der Haushalt fehlt", async () => {
    expect(remarksFor({ ...quiet, now: { day: TODAY, time: "08:00" }, lines: [tip("tag")] }, false)[0].text).toBe("Guten Morgen! Ein Tipp.");
    expect(remarksFor({ ...quiet, lines: [], household: { status: "fehler", reason: "Er ist weg." } }, false)[0].text).toMatch(/Er ist weg\.$/);
    aufgaben.setClosed(TODAY, true);
    const home = await loadHome({}, NOW);
    expect(home).toMatchObject({ closed: true, due: null, remarks: [{ key: "feierabend", replies: [{ call: { do: "closeDay", closed: false } }] }] });
  });
});

describe("Adresse", () => {
  it("legt den gesuchten Zettel nach vorn, auch wenn er nicht zu heute gehört", async () => {
    const [near, far, never] = [add("Nah", "2027-01-20"), add("Fern", "2027-05-01"), add("Irgendwann", null)];
    expect((await loadHome({ task: near }, NOW)).focus).toBe(`damon:${near}`);
    expect((await loadHome({ task: "bad" }, NOW)).focus).toBe("haushalt:bad");
    for (const id of [far, never]) {
      const home = await loadHome({ task: id }, NOW);
      expect(home.focus).toBe(`damon:${id}`);
      expect(home.today.some((slip) => slip.id === home.focus)).toBe(true);
    }
    expect(await loadHome({ task: "fremd" }, NOW)).toMatchObject({ focus: null });
    expect(await loadHome({ task: ["a"] }, NOW)).toMatchObject({ focus: null });
  });

  it("kennt die vier Zimmer und sonst keins", async () => {
    expect((await loadHome({ room: "kueche" }, NOW)).room).toBe("kueche");
    for (const room of [undefined, "keller", "toString", ["kueche"]]) expect((await loadHome({ room }, NOW)).room).toBe("heute");
  });
});

it("lässt sich so, wie es ist, an den Browser geben", async () => {
  aufgaben.createRoutine({ title: "Dehnen", days: "4", time: null }, TODAY);
  const home = await loadHome({}, NOW);
  expect(JSON.parse(JSON.stringify(home))).toEqual(home);
  expect(database().prepare("SELECT count(*) AS n FROM task").get()).toMatchObject({ n: 1 });
});
