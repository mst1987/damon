import { describe, expect, it } from "vitest";

import { IDEAS } from "@/lib/hobby-ideen";
import {
  askOf, belongs, FULL_DAY, howOften, ideaFor, ideaRemark, isSport, kindOf, knowsSport, nextEvening, NOTHING_KNOWN, parseHobbyStep, parseHobbyUndo, parseMemory, PLAIN, REST_DAYS, shelfOf, SPORT_QUESTION,
  streakOf, trialOf, verdictRemark, weeksInRow, weeksOf, type IdeaNote, type Memory, type Own, type Week,
} from "@/lib/hobby-regeln";
import { addDays, mondayOf } from "@/lib/zeit";
import type { Reply, Slip } from "@/wohnung/vertrag";

/** Ein Donnerstag. */
const TODAY = "2027-01-07", MONDAY = mondayOf(TODAY);
const back = (weeks: number) => addDays(MONDAY, -7 * weeks);
const own = (more: Partial<Own> = {}): Own => ({ id: "rad", kind: "rad", title: "Radfahren", weekly: 2, since: back(10), ...more });
const memory = (more: Partial<Memory> = {}): Memory => ({ ...NOTHING_KNOWN, ...more });
const steps = (replies: readonly Reply[]) => replies.flatMap((reply) => ("call" in reply && reply.call.do === "hobby" ? [reply.call.step] : []));

describe("Welches Hobby", () => {
  it("steht im Titel, und im Zweifel ist es keines", () => {
    expect(["Fußballtraining", "Ping-Pong im Keller", "Spieleabend", "Schachabend", "Laufen", "Yoga", "Bouldern", "Klavier üben", "Modellbau"].map(kindOf)).toEqual(["fussball", "tischtennis", "spiele", "brett", "laufen", "dehnen", "klettern", "musik", "handwerk"]);
    // Was für ein Training, hat niemand gesagt.
    for (const title of ["Training", "Waschmaschine laufen lassen", "Radio reparieren", "Kino"]) expect(kindOf(title), title).toBe("sonst");
    expect(isSport(kindOf("Training"))).toBe(false);
  });
});

describe("Das Regal", () => {
  it("lässt das Sportfach leer, solange er von keinem Sport weiss", () => {
    expect(shelfOf([], false, null)).toEqual(PLAIN);
    expect(shelfOf([], true, null)).toEqual({ ...PLAIN, oben: "kopfhoerer" });
  });
  it("gibt jedem Hobby sein Fach und der Idee das helle", () => {
    expect(shelfOf(["laufen", "kraft", "brett"], true, "foto")).toEqual({ oben: "laufen", unten: "kraft", mitte: "brett", daneben: "pflanze", frei: "foto" });
    // Ball und Spiele stehen fest im Regal und belegen kein Fach.
    expect(shelfOf(["fussball", "spiele"], true, null)).toEqual({ ...PLAIN, oben: "kopfhoerer" });
    expect(shelfOf(["musik", "rad", "rad"], true, null)).toMatchObject({ daneben: "musik", oben: "rad" });
    // Mehr als hineinpasst, bleibt draussen, und nichts steht doppelt.
    const full = Object.values(shelfOf(["musik", "rad", "foto", "klettern", "schwimmen"], true, null));
    expect(full).toHaveLength(4); expect(new Set(full).size).toBe(4);
  });
});

describe("Die Wochen", () => {
  const weeks = (...parts: readonly (readonly [done: number, due: number])[]): Week[] => parts.map(([done, due], index) => ({ monday: back(parts.length - 1 - index), done, due })).filter(({ due }) => due > 0);
  it("zählen ab der Hälfte, und die laufende macht nichts kaputt", () => {
    expect(weeksInRow(weeks([2, 2], [1, 2], [3, 4], [0, 3]), TODAY)).toEqual({ weeks: 3, waits: false });
    expect(weeksInRow(weeks([2, 2], [1, 2], [2, 3]), TODAY)).toEqual({ weeks: 3, waits: false });
    expect(weeksInRow([], TODAY)).toEqual({ weeks: 0, waits: false });
  });
  it("warten eine Woche und enden mit der zweiten; Wochen ohne Vorhaben zählen nicht mit", () => {
    expect(weeksInRow(weeks([1, 1], [1, 1], [0, 2], [0, 1]), TODAY)).toEqual({ weeks: 2, waits: true });
    expect(weeksInRow(weeks([1, 1], [0, 2], [2, 2], [1, 1]), TODAY)).toEqual({ weeks: 3, waits: false });
    expect(weeksInRow(weeks([1, 1], [0, 2], [1, 3], [0, 1]), TODAY)).toEqual({ weeks: 0, waits: false });
    expect(weeksInRow(weeks([1, 1], [0, 0], [0, 0], [1, 1]), TODAY)).toEqual({ weeks: 2, waits: false });
  });
  it("rechnen zusammen, was feste Tage hat und was nicht", () => {
    const feats = [{ title: "Radfahren", day: back(1) }, { title: "Radtour mit Freunden", day: addDays(back(1), 3) }, { title: "Radfahren", day: addDays(back(1), 3) }, { title: "Lesen", day: MONDAY }];
    const found = weeksOf({ days: [{ day: back(1), done: 1, due: 2 }, { day: MONDAY, done: 9, due: 9 }], now: { done: 0, due: 2 }, own: [own({ since: back(2) })], feats, today: TODAY });
    // In der ersten Woche war nichts: Sie zählt nicht gegen ihn. Zweimal am selben Tag ist einmal.
    expect(found).toEqual([{ monday: back(1), done: 3, due: 4 }, { monday: MONDAY, done: 0, due: 4 }]);
  });
  it("sind ohne Vorgabe neutral, wenn nichts war", () => {
    const loose = own({ weekly: 0, since: back(3) }), day = addDays(back(2), 1);
    expect(weeksOf({ days: [], now: { done: 0, due: 0 }, own: [loose], feats: [{ title: "Radfahren", day }], today: TODAY })).toEqual([{ monday: back(2), done: 1, due: 1 }]);
  });
  it("haben ein Raster aus fünf Wochen, das am Sonntag dieser Woche endet", () => {
    const streak = streakOf({ days: [{ day: MONDAY, done: 1, due: 2 }], now: { done: 1, due: 2 }, own: [own({ since: MONDAY })], feats: [{ title: "Radfahren", day: TODAY }], today: TODAY });
    expect(streak).toMatchObject({ weeks: 1, waits: false, done: 2, due: 3 });
    expect(streak.grid).toHaveLength(35); expect(streak.grid.slice(28)).toEqual([0.5, null, null, 1, null, null, null]);
  });
  it("erkennen beim Sport die Art, sonst den Namen", () => {
    expect(belongs(own(), "Radtour am See")).toBe(true); expect(belongs(own(), "Radio reparieren")).toBe(false);
    expect(belongs(own({ kind: "musik", title: "Ukulele" }), "Klavier")).toBe(false);
  });
});

describe("Was er fragt", () => {
  const ask = (more: Partial<Parameters<typeof askOf>[0]> = {}) => askOf({ memory: memory(), kinds: [], verdict: null, idea: IDEAS[0], today: TODAY, open: 0, closed: false, ...more });
  it("kommt der Reihe nach: wie es war, der Sport, die Idee", () => {
    const verdict = verdictRemark(IDEAS[1], true);
    expect(ask({ verdict })).toBe(verdict); expect(ask()).toBe(SPORT_QUESTION);
    expect(ask({ kinds: ["laufen"] })).toEqual(ideaRemark(IDEAS[0]));
    expect(ask({ closed: true, verdict })).toBeNull(); expect(ask({ kinds: ["laufen"], open: FULL_DAY })).toBeNull();
  });
  it("fragt nach dem Sport nur einmal", () => {
    expect(knowsSport(memory(), ["musik", "sonst"])).toBe(false); expect(knowsSport(memory({ own: [own()] }), [])).toBe(true);
    expect(knowsSport(memory({ own: [own({ id: "sonst", kind: "sonst", title: "Sport" })] }), [])).toBe(true);
    expect(ask({ memory: memory({ sport: { was: "keiner", day: "2026-01-01" } }), idea: null })).toBeNull();
    expect(ask({ memory: memory({ sport: { was: "spaeter", day: TODAY } }), idea: null })).toBeNull();
    expect(ask({ memory: memory({ sport: { was: "spaeter", day: addDays(TODAY, -REST_DAYS) } }), idea: null })).toBe(SPORT_QUESTION);
  });
  it("jede Antwort kommt durch die Prüfung", () => {
    const all = [SPORT_QUESTION.replies, howOften("Laufen", (weekly) => ({ kind: "sport", of: "laufen", weekly })).replies, ...IDEAS.flatMap((idea) => [ideaRemark(idea).replies, verdictRemark(idea, false).replies])].flatMap(steps);
    expect(all.length).toBeGreaterThan(100);
    for (const step of all) expect(parseHobbyStep(JSON.parse(JSON.stringify(step)))).toEqual(step);
    for (const step of [null, {}, { kind: "sport", of: "spiele" }, { kind: "sport", of: "rad", weekly: 9 }, { kind: "try", id: "nix" }, { kind: "try", id: "schach", day: "morgen" }, { kind: "pass", id: "schach" }, { kind: "verdict", id: "schach", word: "super" }]) expect(parseHobbyStep(step)).toBeNull();
  });
});

describe("Die Anregung der Woche", () => {
  const notes = (was: IdeaNote["was"], day: string) => memory({ ideas: { [ideaFor(NOTHING_KNOWN, [], TODAY)!.id]: { was, day } } });
  const first = ideaFor(NOTHING_KNOWN, [], TODAY)!;
  it("steht die ganze Woche fest und wechselt am Montag", () => {
    const days = Array.from({ length: 7 }, (_, index) => ideaFor(NOTHING_KNOWN, [], addDays(MONDAY, index))!.id);
    expect(new Set(days).size).toBe(1);
    expect(ideaFor(NOTHING_KNOWN, [], addDays(MONDAY, 7))!.id).not.toBe(days[0]);
    expect(new Set(IDEAS.map(({ id }) => id)).size).toBe(20);
  });
  it("kommt höchstens einmal je Woche und nicht, solange noch eine im Plan steht", () => {
    expect(ideaFor(notes("nein", TODAY), [], TODAY)).toBeNull();
    expect(ideaFor(NOTHING_KNOWN, [], TODAY, true)).toBeNull();
    expect(ideaFor(notes("nein", addDays(MONDAY, -1)), [], TODAY)).not.toBeNull();
  });
  it("lässt weg, was er nicht mag, schon macht oder was nicht zur Jahreszeit passt", () => {
    const year = (from: Memory, kinds: Parameters<typeof ideaFor>[1] = []) => Array.from({ length: 52 }, (_, week) => { const day = addDays(MONDAY, week * 7); return { day, idea: ideaFor(from, kinds, day) }; });
    for (const was of ["nein", "nichts"] as const) expect(year(notes(was, addDays(MONDAY, -7))).some(({ idea }) => idea?.id === first.id)).toBe(false);
    expect(year(notes("spaeter", addDays(MONDAY, -7))).filter(({ idea }) => idea?.id === first.id).every(({ day }) => day >= addDays(MONDAY, REST_DAYS - 7))).toBe(true);
    expect(year(NOTHING_KNOWN, ["klettern"]).some(({ idea }) => idea?.kind === "klettern")).toBe(false);
    expect(year(NOTHING_KNOWN).filter(({ idea }) => idea?.id === "paddeln").every(({ day }) => day.slice(5, 7) >= "05" && day.slice(5, 7) <= "09")).toBe(true);
  });
  it("fragt danach einmal, wie es war", () => {
    const note: IdeaNote = { was: "ja", day: addDays(TODAY, -3), task: "1" };
    expect(trialOf(note, { day: TODAY, doneDay: null }, TODAY)).toBe("geplant");
    expect(trialOf(note, { day: TODAY, doneDay: TODAY }, TODAY)).toBe("fragen");
    expect(trialOf(note, { day: addDays(TODAY, -1), doneDay: null }, TODAY)).toBe("fragen");
    expect(trialOf(note, { day: addDays(TODAY, -20), doneDay: null }, TODAY)).toBe("vorbei");
    expect(trialOf(note, null, TODAY)).toBe("vorbei"); expect(trialOf({ ...note, was: "okay" }, { day: TODAY, doneDay: TODAY }, TODAY)).toBe("vorbei");
  });
});

describe("Das Gedächtnis", () => {
  it("übersteht Hin und Zurück und wirft weg, was es nicht kennt", () => {
    const known = memory({ own: [own()], sport: { was: "spaeter", day: TODAY }, ideas: { schach: { was: "ja", day: TODAY, task: "1" } } });
    expect(parseMemory(JSON.stringify(known))).toEqual(known);
    for (const json of [null, "", "kaputt", "7", "[]", "null"]) expect(parseMemory(json)).toEqual(NOTHING_KNOWN);
    expect(parseMemory(JSON.stringify({ own: [own(), own(), { id: "x" }], sport: { was: "nie" }, ideas: { schach: { was: "ja" }, fremd: { was: "ja", day: TODAY } } }))).toEqual(memory({ own: [own()] }));
  });
  it("prüft auch den Weg zurück", () => {
    const undo = { was: "hobby", before: { own: [own()], sport: null }, idea: { id: "schach", note: null }, task: "1" };
    expect(parseHobbyUndo(JSON.parse(JSON.stringify(undo)))).toEqual(undo);
    expect(parseHobbyUndo({ was: "hobby" })).toBeNull(); expect(parseHobbyUndo({ was: "hobby", idea: { id: "fremd" } })).toBeNull();
  });
});

describe("Der nächste Spieleabend", () => {
  const slip = (title: string, day: string | null, more: Partial<Slip> = {}): Slip => ({ id: `${title}${day}`, title, head: "", note: "", picture: { kind: "aufgabe", name: "aufgabe" }, tone: "#fff", day, time: null, done: false, late: false, routine: false, can: [], ...more });
  it("ist der erste, der noch kommt", () => {
    const slips = [slip("Spieleabend", "2027-01-20"), slip("Schachabend", "2027-01-09", { time: "19:00" }), slip("Spieleabend", "2027-01-02"), slip("Kino", TODAY), slip("Spieleabend", null), slip("Zocken", TODAY, { done: true })];
    expect(nextEvening(slips, TODAY)?.title).toBe("Schachabend"); expect(nextEvening([], TODAY)).toBeNull();
  });
});
