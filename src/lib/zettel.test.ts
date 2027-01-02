import { describe, expect, it } from "vitest";

import { AREAS } from "@/lib/bereich";
import { addDays, mondayOf } from "@/lib/zeit";
import { amountLine, atHome, choresOf, cutReceipts, dotsOf, fits, gapFor, hangFlags, hobbiesOf, inColumns, inOrder, laterAtHome, laterAtWork, leadOf, lettersFor, linesOf, missingSince, NOTHING_KEPT, placesOf, progressOf, receiptsOf, remember, roomOfSlip, shareOf, shortLead, slipsIn, splitDay, stacked, tabbed, weekOf, widthsFor } from "@/lib/zettel";
import type { HomeState, Slip } from "@/wohnung/vertrag";

/** Ein Freitag. */
const NOW = { day: "2027-01-01", time: "14:00" };
const slip = (title: string, more: Partial<Slip> = {}): Slip => ({ id: `damon:${title}`, title, head: more.time ?? "", note: "", picture: { kind: "aufgabe", name: "zettel" as never }, tone: "#fff", day: NOW.day, time: null, done: false, late: false, routine: false, can: ["done"], ...more });
const titles = (slips: readonly Slip[]) => slips.map(({ title }) => title);
const lists = (today: Slip[] = [], more: Partial<HomeState> = {}) => ({ now: NOW, today, later: [], calendar: [], shopping: { status: "da", reason: "", open: [], cart: [], usual: [] }, routines: [], ...more }) as Pick<HomeState, "now" | "today" | "later" | "calendar" | "shopping" | "routines">;

const OLD = slip("Paket", { day: "2026-12-30", late: true }), LATE = slip("Rechnung", { time: "11:00", late: true }), SOON = slip("Zahnarzt", { time: "14:30" }), FREE = slip("Lampe"), DONE = slip("Altglas", { done: true });

describe("Was vorn auf einem Zettel steht", () => {
  it("nennt die Uhrzeit, oder seit wann er liegt", () => {
    expect(leadOf(SOON, NOW)).toEqual({ text: "14:30", loud: false });
    expect(leadOf(LATE, NOW)).toEqual({ text: "seit 11:00", loud: true });
    expect(leadOf(OLD, NOW)).toEqual({ text: "seit 2 Tagen", loud: true });
    expect(leadOf(FREE, NOW)).toBeNull();
  });
  it("nennt den Tag, wenn er nicht heute ist und nicht schon darüber steht", () => {
    const saturday = slip("Rechnung", { day: "2027-01-02", time: "11:00" });
    expect(leadOf(saturday, NOW)?.text).toBe("Sa 11:00");
    expect(leadOf(saturday, NOW, true)?.text).toBe("11:00");
    expect(leadOf(slip("TÜV", { day: "2027-02-14" }), NOW)?.text).toBe("14.2.");
  });
  it("macht eine Ware erst nach drei Tagen gelb", () => {
    expect(missingSince(slip("Milch", { since: "2026-12-31" }), NOW.day)).toEqual({ text: "seit gestern", loud: false });
    expect(missingSince(slip("Milch", { since: "2026-12-29" }), NOW.day)).toEqual({ text: "seit 3 Tagen", loud: true });
    expect(missingSince(slip("Milch", { since: NOW.day }), NOW.day)).toBeNull();
    expect(missingSince(slip("Milch"), NOW.day)).toBeNull();
  });
});

describe("Die Reihenfolge", () => {
  it("fängt mit dem an, was liegt, und hört mit dem auf, was erledigt ist", () => {
    expect(titles(inOrder([DONE, FREE, SOON, LATE, OLD], NOW))).toEqual(["Paket", "Rechnung", "Zahnarzt", "Lampe", "Altglas"]);
  });
  it("lässt liegen, was man gerade abgehakt hat, auch wenn der Server den Tag ändert", () => {
    const ticked = { ...OLD, done: true, late: false, day: NOW.day, head: "" }, kept = remember(NOTHING_KEPT, lists([OLD, SOON]), lists([SOON, ticked]));
    expect(titles(inOrder([SOON, ticked], NOW, kept))).toEqual(["Paket", "Zahnarzt"]);
    expect(leadOf(inOrder([ticked], NOW, kept)[0], NOW)?.text).toBe("seit 2 Tagen");
    expect(titles(inOrder([SOON, ticked], NOW))).toEqual(["Zahnarzt", "Paket"]);
  });
  it("vergisst, was wieder offen ist, und merkt sich nichts, was schon erledigt war", () => {
    const ticked = { ...SOON, done: true }, kept = remember(NOTHING_KEPT, lists([SOON, DONE]), lists([ticked, DONE]));
    expect([...kept.keys()]).toEqual([SOON.id]);
    expect(remember(kept, lists([ticked]), lists([SOON])).size).toBe(0);
    expect(remember(kept, lists([ticked, DONE]), lists([ticked, DONE]))).toBe(kept);
  });
});

describe("Die Bons", () => {
  const ware = (title: string, shelf: string, more: Partial<Slip> = {}) => slip(title, { id: `ware:${title}`, shelf, day: null, tone: shelf === "Kühlregal" ? "#5a9be0" : "#5fae5a", ...more });
  const milk = ware("Milch", "Kühlregal"), apple = ware("Äpfel", "Obst & Gemüse"), eggs = ware("Eier", "Kühlregal", { done: true });
  const shopping = { status: "da" as const, reason: "", open: [milk, apple], cart: [eggs], usual: [], shelves: ["Obst & Gemüse", "Kühlregal"] };
  const read = (receipts: ReturnType<typeof receiptsOf>) => receipts.map(({ name, slips }) => [name, ...titles(slips)]);
  it("gehen in der Reihenfolge des Ladens, der Wagen kommt zuletzt", () => {
    expect(read(receiptsOf(shopping))).toEqual([["Obst & Gemüse", "Äpfel"], ["Kühlregal", "Milch"], ["Im Wagen", "Eier"]]);
    expect(receiptsOf({ ...shopping, open: [], cart: [] })).toEqual([]);
  });
  it("behalten, was man gerade in den Wagen legt", () => {
    const next = { ...shopping, open: [apple], cart: [eggs, { ...milk, done: true }] }, kept = remember(NOTHING_KEPT, lists([], { shopping }), lists([], { shopping: next }));
    expect(read(receiptsOf(next, kept))).toEqual(read(receiptsOf(shopping)));
  });
  it("werden geteilt und auf Spalten verteilt", () => {
    const long = { name: "Kühlregal", tone: "", slips: Array.from({ length: 9 }, (_, n) => ware(`Ware ${n}`, "Kühlregal")) }, parts = cutReceipts([long], 4);
    expect(parts.map(({ name, slips }) => [name, slips.length])).toEqual([["Kühlregal", 4], ["Kühlregal", 4], ["Kühlregal", 1]]);
    expect(inColumns(parts, 2).map((column) => column.map(({ slips }) => slips.length))).toEqual([[4, 1], [4]]);
  });
  it("hängen untereinander, wenn sie kurz sind", () => {
    expect(stacked([6, 1, 1, 1, 3], 4, 1)).toEqual([[0], [1, 2], [3], [4]]);
    expect(stacked([1, 1, 1], 5, 1)).toEqual([[0, 1, 2]]);
    expect(stacked([], 4, 1)).toEqual([]);
  });
  it("stehen am Telefon als Reiter da, und keiner ist zum Schieben", () => {
    const shelf = (name: string, count: number) => ({ name, tone: "", slips: Array.from({ length: count }, (_, n) => ware(`${name} ${n}`, name)) }), sizes = (all: ReturnType<typeof tabbed>) => all.map(({ name, slips }) => [name, slips.length]);
    const usual = [shelf("Obst", 6), shelf("Kühl", 3), shelf("Vorrat", 8)];
    expect(sizes(tabbed(usual, { most: 10, tabs: 8 }))).toEqual([["Obst", 6], ["Kühl", 3], ["Vorrat", 8]]);
    // Eine grosse wird gleichmässig geteilt, nicht voll und ein Rest.
    expect(sizes(tabbed([shelf("Vorrat", 14)], { most: 10, tabs: 8 }))).toEqual([["Vorrat", 7], ["Vorrat", 7]]);
    // Zu viele: Die kleinsten Nachbarn rücken zusammen, der Wagen bleibt für sich, und es geht nichts verloren.
    const many = [shelf("Obst", 6), shelf("Kühl", 2), shelf("Tiefkühl", 1), shelf("Vorrat", 9), shelf("Drogerie", 1), shelf("Im Wagen", 1)], few = tabbed(many, { most: 10, tabs: 4 });
    expect(sizes(few)).toEqual([["Obst, Kühl, Tiefkühl", 9], ["Vorrat", 9], ["Drogerie", 1], ["Im Wagen", 1]]);
    expect(few.flatMap(({ slips }) => slips)).toHaveLength(20);
    // Passt auch das nicht, gibt es lieber einen Reiter mehr als eine Liste zum Schieben.
    expect(tabbed([shelf("Obst", 9), shelf("Vorrat", 9)], { most: 10, tabs: 1 })).toHaveLength(2);
    expect(tabbed([], { most: 10, tabs: 4 })).toEqual([]);
  });
});

describe("Der Tagesstreifen", () => {
  it("geht von sechs bis Mitternacht, was davor ist, sitzt am Rand", () => {
    expect([shareOf("06:00"), shareOf("15:00"), shareOf("23:59") > 0.99, shareOf("04:30")]).toEqual([0, 0.5, true, 0]);
  });
  it("hat einen Punkt für alles mit Uhrzeit von heute", () => {
    expect(dotsOf([SOON, FREE, slip("Alt", { day: "2026-12-30", time: "09:00", late: true })], NOW).map(({ id }) => id)).toEqual([SOON.id]);
  });
  it("trennt, was an einer Uhrzeit hängt, vom Rest; früher Erledigtes ist nur noch ein Strich", () => {
    const { timed, loose } = splitDay([FREE, SOON, LATE, OLD, DONE, slip("Früh", { time: "08:00", done: true })], NOW);
    expect(titles(timed)).toEqual(["Rechnung", "Zahnarzt"]);
    expect(titles(loose)).toEqual(["Paket", "Lampe", "Altglas"]);
  });
  const day = (count: number) => Array.from({ length: count }, (_, n) => slip(`Nr ${n}`, { time: `${String(8 + Math.floor((n * 15) / count)).padStart(2, "0")}:00` })), size = { width: 1246, flag: 200, gap: 8, lanes: 3 };
  it("hängt nichts übereinander und nichts über den Rand", () => {
    const flags = hangFlags(day(11), size)!;
    expect(flags).toHaveLength(11);
    for (const a of flags) {
      expect(a.x).toBeGreaterThanOrEqual(0);
      expect(a.x + size.flag).toBeLessThanOrEqual(size.width + 1);
      for (const b of flags) if (a !== b && a.lane === b.lane) expect(Math.abs(a.x - b.x)).toBeGreaterThanOrEqual(size.flag + size.gap);
    }
  });
  it("gibt auf, wenn es zu viele sind", () => {
    expect(hangFlags(day(30), size)).toBeNull();
  });
});

describe("Wenn es eng wird", () => {
  it("zählt Zeilen nur an Wortgrenzen, und ein zu langes Wort braucht mehrere", () => {
    expect(fits("seit gestern Papiertonne rausstellen", 19, 2)).toBe(false);
    expect(fits("gestern Papiertonne rausstellen", 19, 2)).toBe(true);
    expect(fits("Donaudampfschifffahrt", 10, 2)).toBe(false);
    expect(fits("", 10, 1)).toBe(true);
    // Ohne Platz darf das Rechnen nicht hängen bleiben.
    expect(fits("Milch", 0, 1)).toBe(false);
  });
  it("sagt kürzer, seit wann etwas liegt", () => {
    expect(shortLead({ text: "seit 4 Tagen", loud: true })).toEqual({ text: "4 Tage", loud: true });
    expect(shortLead({ text: "seit gestern", loud: true }).text).toBe("gestern");
    expect(shortLead({ text: "seit 2 Monaten", loud: true }).text).toBe("2 Monate");
    expect(shortLead({ text: "seit 11:00", loud: true }).text).toBe("11:00");
  });
  it("schneidet die Dauer einer Ware nie ab", () => {
    const old = slip("Spaghetti", { head: "2 Packungen", since: "2026-12-28" }), fresh = slip("Milch", { head: "2 Packungen", since: "2026-12-31" });
    expect(amountLine(old, NOW.day, 26)).toEqual({ amount: "2 Packungen", since: { text: "seit 4 Tagen", loud: true }, flows: false });
    expect(amountLine(old, NOW.day, 18)).toEqual({ amount: "2 Packungen", since: { text: "4 Tage", loud: true }, flows: false });
    expect(amountLine(fresh, NOW.day, 18)).toEqual({ amount: "2 Packungen", since: null, flows: false });
    expect(amountLine({ ...fresh, head: "" }, NOW.day, 12).since?.text).toBe("seit gestern");
  });
  it("lässt es über beide Zeilen laufen, bevor Menge oder Name gekürzt werden", () => {
    expect(amountLine(slip("Salz", { head: "2 Packungen", since: "2026-12-28" }), NOW.day, 16).flows).toBe(true);
    // Drei Zeilen gibt es nicht.
    expect(amountLine(slip("Spaghetti", { head: "2 Packungen", since: "2026-12-28" }), NOW.day, 16).flows).toBe(false);
    expect(amountLine(slip("Gehackte Tomaten", { head: "1 Dose" }), NOW.day, 16).flows).toBe(true);
    expect(amountLine(slip("Gehackte Tomaten"), NOW.day, 16).flows).toBe(false);
    expect(amountLine(slip("Milch", { head: "2 l" }), NOW.day, 16).flows).toBe(false);
  });
  it("gibt dem Bon mehr Platz, der ihn braucht", () => {
    expect(lettersFor([slip("Milch", { head: "2 l" }), slip("Spaghetti", { head: "2 Packungen", since: "2026-12-28" })], NOW.day)).toBe(18);
    expect(widthsFor([100, 160], 300, 10, 250)).toEqual([115, 175]);
    expect(widthsFor([100, 160], 900, 10, 250)).toEqual([250, 250]);
    expect(widthsFor([100, 160], 260, 10, 250)).toBeNull();
  });
});

describe("Ein Name auf dem Tagesstreifen", () => {
  it("steht in der ersten Lücke, in die er passt", () => {
    expect(gapFor(10, 100, 30, [])).toBe(10);
    expect(gapFor(10, 100, 30, [[60, 70], [20, 30]])).toBe(30);
    expect(gapFor(10, 100, 30, [[45, 55]])).toBe(10);
  });
  it("steht gar nicht da, wenn es nirgends reicht", () => {
    expect(gapFor(10, 35, 30, [])).toBeNull();
    expect(gapFor(10, 60, 30, [[20, 35]])).toBeNull();
    expect(gapFor(10, 60, 30, [[35, 90]])).toBeNull();
  });
});

describe("Die Arbeitswoche", () => {
  const work = (one: Slip): Slip => ({ ...one, area: "work" }), [OLD_WORK, SOON_WORK] = [OLD, SOON].map(work);
  const calendar = [
    { day: "2026-12-30", holiday: null, slips: [OLD_WORK] },
    { day: NOW.day, holiday: null, slips: [SOON_WORK, work(DONE), slip("Dehnen", { routine: true, area: "hobby" }), slip("Lampe", { area: "home" })] },
    { day: "2027-01-02", holiday: null, slips: [work(slip("Review", { day: "2027-01-02" }))] },
    { day: "2027-01-04", holiday: null, slips: [work(slip("Nächste Woche", { day: "2027-01-04" }))] },
  ];
  it("hat sieben Tage mit Anzahl; nur Arbeit zählt, und nur aus dieser Woche", () => {
    const week = weekOf({ calendar, now: NOW, today: [] });
    expect(week.map(({ name, open }) => [name, open])).toEqual([["Mo", 0], ["Di", 0], ["Mi", 1], ["Do", 0], ["Fr", 1], ["Sa", 1], ["So", 0]]);
    expect(week[2]).toMatchObject({ past: true, today: false, date: "30." });
    expect(week[4]).toMatchObject({ past: false, today: true });
    expect(titles(week[4].slips)).toEqual(["Zahnarzt", "Altglas"]);
  });
  it("legt zu heute, was aus einer früheren Woche noch liegt", () => {
    const forgotten = work(slip("Angebot", { day: "2026-12-10", late: true })), today = [forgotten, OLD_WORK, SOON_WORK], week = weekOf({ calendar, now: NOW, today });
    expect(titles(week[4].slips)).toEqual(["Angebot", "Zahnarzt", "Altglas"]);
    const ticked = { ...forgotten, done: true, late: false, day: NOW.day }, after = calendar.map((entry) => (entry.day === NOW.day ? { ...entry, slips: [...entry.slips, ticked] } : entry));
    expect(titles(weekOf({ calendar: after, now: NOW, today: [ticked] }, remember(NOTHING_KEPT, lists(today), lists([ticked])))[4].slips)).toEqual(["Angebot", "Zahnarzt", "Altglas"]);
  });
  it("lässt Erledigtes an seinem Tag, solange man da ist", () => {
    const ticked = { ...OLD_WORK, done: true, late: false, day: NOW.day }, after = [{ ...calendar[0], slips: [] }, { ...calendar[1], slips: [SOON_WORK, ticked] }, calendar[2]];
    const week = weekOf({ calendar: after, now: NOW, today: [] }, remember(NOTHING_KEPT, lists([], { calendar }), lists([], { calendar: after })));
    expect(titles(week[2].slips)).toEqual(["Paket"]);
    expect(week[2].open).toBe(0);
    expect(titles(week[4].slips)).toEqual(["Zahnarzt"]);
  });
});

describe("Was in welchem Zimmer liegt", () => {
  const monday = mondayOf(NOW.day), DAYS = [null, "2026-11-20", monday, NOW.day, "2027-01-02", addDays(monday, 8), "2027-03-30"];
  /** Jede Aufgabe, die es geben kann: jeder Bereich, jeder Tag, dazu der Haushaltsplaner. So verteilt sie auch `lib/wohnung.ts`. */
  const tasks = [...AREAS.flatMap((area) => DAYS.map((day) => slip(`${area} ${day}`, { area, day, can: ["done", "move"] }))), ...["2026-12-31", NOW.day, "2027-01-02", "2027-03-30"].map((day) => slip(`Haushalt ${day}`, { id: `haushalt:${day}`, area: "home", day, can: day > NOW.day ? [] : ["done"] }))];
  const routine = slip("Training", { id: "routine:1", routine: true, area: "hobby" }), wash = slip("Küche wischen", { id: "routine:2", routine: true, area: "home" }), its = [slip("Training", { id: "damon:r1", routine: true, area: "hobby" }), slip("Küche wischen", { id: "damon:r2", routine: true, area: "home" })];
  const start = mondayOf(`${NOW.day.slice(0, 7)}-01`), end = addDays(start, 41), coming = slip("Training", { id: "routine:1:2027-01-02", routine: true, area: "hobby", day: "2027-01-02", can: [] });
  const state = lists([...tasks.filter(({ day }) => day !== null && day <= NOW.day), ...its], {
    later: tasks.filter(({ day }) => day === null || day > end), routines: [routine, wash],
    calendar: Array.from({ length: 42 }, (_, n) => addDays(start, n)).map((day) => ({ day, holiday: null, slips: [...[...tasks, ...its].filter((one) => one.day === day), ...(day === "2027-01-02" ? [coming] : [])] })),
  });
  const ids = (slips: readonly Slip[]) => slips.map(({ id }) => id).sort();

  it("lässt keine offene Aufgabe verschwinden", () => {
    for (const { id } of [...tasks, ...its]) expect(roomOfSlip(id, state), id).not.toBeNull();
    for (const room of ["kueche", "heute", "arbeit", "gaming"] as const) { const all = ids(slipsIn(room, state)); expect(new Set(all).size, room).toBe(all.length); }
  });
  it("zeigt bei Heute alles von heute, aber keine Arbeit", () => {
    expect(atHome(state).some(({ area }) => area === "work")).toBe(false);
    expect(titles(atHome(state))).toEqual(expect.arrayContaining(["Training", "Küche wischen", `hobby ${NOW.day}`, `Haushalt ${NOW.day}`]));
    expect(titles(laterAtHome(state))).toEqual(["Haushalt 2027-01-02", "home 2027-01-02", `home ${addDays(monday, 8)}`, "Haushalt 2027-03-30", "home 2027-03-30", "home null"]);
  });
  it("zeigt bei der Arbeit nur Arbeit: diese Woche vorn, den Rest hinter „Später“", () => {
    expect(slipsIn("arbeit", state).every(({ area }) => area === "work")).toBe(true);
    expect(titles(laterAtWork(state))).toEqual([`work ${addDays(monday, 8)}`, "work 2027-03-30", "work null"]);
  });
  it("zeigt im Hobbyraum nur Hobbys, und jede Routine einmal", () => {
    const hobbies = hobbiesOf(state);
    expect(titles(hobbies).filter((title) => title === "Training")).toHaveLength(1);
    expect(titles(hobbies)).not.toContain("Küche wischen");
    expect(hobbies).toHaveLength(1 + DAYS.length);
  });
  it("legt in der Küche den Haushalt von heute daneben, ohne das schon Erledigte", () => {
    expect(titles(choresOf(state))).toEqual(["Haushalt 2026-12-31", `Haushalt ${NOW.day}`]);
    const done = { ...state.today.find(({ id }) => id === `haushalt:${NOW.day}`)!, done: true };
    expect(titles(choresOf({ now: NOW, today: [done] }))).toEqual([]);
  });
  it("findet das Zimmer eines gesuchten Zettels", () => {
    expect([`damon:home ${NOW.day}`, `damon:work ${NOW.day}`, "damon:hobby 2027-01-02", "routine:1", "damon:gibt es nicht"].map((id) => roomOfSlip(id, state))).toEqual(["heute", "arbeit", "gaming", "gaming", null]);
  });
});

describe("Die Plätze der Hobbys", () => {
  const routine = (title: string, more: Partial<Slip> = {}) => slip(title, { id: `routine:${title}`, routine: true, dots: ["frei", "frei", "frei", "frei", "offen", "frei", "frei"], ...more });
  const later = routine("Putzen", { day: null, dots: ["geschafft", "frei", "frei", "frei", "frei", "offen", "frei"] }), over = routine("Staubsaugen", { day: null, dots: ["frei", "offen", "frei", "frei", "frei", "frei", "frei"] });
  it("stehen nach Uhrzeit, was heute frei hat, am Ende", () => {
    const places = placesOf([later, over, routine("Lesen", { time: "21:30" }), routine("Dehnen", { time: "08:00", late: true }), routine("Bett", { done: true })], NOW);
    expect(places.map(({ slip: { title }, due, when }) => [title, due, when])).toEqual([["Dehnen", true, "08:00"], ["Lesen", true, "21:30"], ["Bett", true, ""], ["Putzen", false, "Sa"], ["Staubsaugen", false, "Di"]]);
    expect(progressOf(places)).toEqual({ done: 1, due: 3 });
  });
  it("nehmen auch auf, was man sich einmal vorgenommen hat", () => {
    const once = [slip("Angeln", { day: null }), slip("Spieleabend", { day: "2027-01-02", time: "19:00" }), slip("Kicken", { time: "18:00" })], places = placesOf([later, ...once], NOW);
    expect(places.map(({ slip: { title }, due, when }) => [title, due, when])).toEqual([["Kicken", true, "18:00"], ["Spieleabend", false, "Sa 19:00"], ["Angeln", false, ""], ["Putzen", false, "Sa"]]);
  });
});

describe("Die Einzelheiten", () => {
  it("nennen nur, was wir wissen", () => {
    expect(linesOf(slip("Milch", { head: "2 Liter", shelf: "Kühlregal", since: "2026-12-31" }), "ware", NOW)).toEqual(["Menge: 2 Liter", "Abteilung: Kühlregal", "Auf der Liste seit gestern"]);
    expect(linesOf(OLD, "aufgabe", NOW)).toEqual(["Vom Mittwoch, 30.12.", "Liegt seit 2 Tagen"]);
    expect(linesOf(slip("Müll", { note: "Haushalt" }), "aufgabe", NOW)).toEqual(["Heute, ohne Uhrzeit", "Aus: Haushalt"]);
    expect(linesOf(slip("Keller", { day: null }), "aufgabe", NOW)).toEqual(["Ohne Tag"]);
    expect(linesOf(slip("Training", { head: "Mo, Fr", time: "17:00", rate: { done: 9, due: 12 } }), "routine", NOW)).toEqual(["Mo, Fr, 17:00 Uhr", "9 von 12 in vier Wochen", "Heute dran"]);
  });
});
