import { describe, expect, it } from "vitest";

import { calmLeft, fits, hoursOf, kindOf, minutesOf, momentOf, nextWorkday, planOf, type Block, type DayKind, type Leave, type PlanStep, type WorkTimes } from "@/lib/arbeitstag";

/** Erfundene Zeiten. Die echten stehen nur in der Datenbank. */
const TIMES: WorkTimes = { from: "07:30", to: "15:45", lunch: { at: "11:00", minutes: 45 }, meeting: { at: "12:00", minutes: 30 }, days: "12345", leave: 28 };
const FULL: DayKind = { works: true, free: null };
const plan = (...steps: PlanStep[]) => planOf(TIMES, FULL, steps);
const short = (blocks: readonly Block[]) => blocks.map(({ kind, from, to }) => `${from} ${kind} ${minutesOf({ from, to })}`);
const reviews = (blocks: readonly Block[]) => blocks.filter(({ kind }) => kind === "reviews");
const at = (blocks: readonly Block[], kind: Block["kind"]) => blocks.filter((one) => one.kind === kind).map(({ from }) => from);

describe("Der Plan", () => {
  it("legt einen gewöhnlichen Tag", () => {
    expect(short(plan())).toEqual(["07:30 start 15", "07:45 focus 85", "09:10 pause 10", "09:20 focus 55", "10:15 reviews 45", "11:00 lunch 45", "11:45 buffer 15", "12:00 meeting 30", "12:30 focus 60", "13:30 pause 15", "13:45 focus 40", "14:25 reviews 30", "14:55 small 35", "15:30 close 15"]);
  });

  const DAYS: [string, WorkTimes, DayKind, PlanStep[]][] = [
    ["gewöhnlich", TIMES, FULL, []],
    ["15 Minuten länger", TIMES, FULL, [{ kind: "longer", at: "09:05", minutes: 15 }]],
    ["immer wieder länger", TIMES, FULL, ["09:05", "09:35", "09:50", "10:05", "10:20"].map((time) => ({ kind: "longer", at: time, minutes: 15 }))],
    ["nachmittags länger", TIMES, FULL, [{ kind: "longer", at: "13:10", minutes: 15 }, { kind: "longer", at: "14:20", minutes: 30 }]],
    ["Pause jetzt", TIMES, FULL, [{ kind: "pause", at: "09:07", minutes: 10 }]],
    ["Reviews vorgezogen", TIMES, FULL, [{ kind: "reviews", at: "13:10" }]],
    ["Termin am Morgen", TIMES, FULL, [{ kind: "appointment", at: "07:35", from: "08:00", to: "10:30" }]],
    ["Termin über den Mittag", TIMES, FULL, [{ kind: "appointment", at: "09:05", from: "10:30", to: "12:10" }]],
    ["Termin am Ende", TIMES, FULL, [{ kind: "appointment", at: "09:05", from: "14:00", to: "15:00" }]],
    ["Meeting dauert länger", TIMES, FULL, [{ kind: "meeting", minutes: 75 }]],
    ["später angefangen", TIMES, FULL, [{ kind: "begin", at: "09:40" }]],
    ["erst mittags angefangen", TIMES, FULL, [{ kind: "begin", at: "13:00" }]],
    ["Nachmittag frei", TIMES, { works: true, free: "nachmittag" }, []],
    ["Vormittag frei", TIMES, { works: true, free: "vormittag" }, []],
    ["ohne Mittag und Meeting", { ...TIMES, lunch: null, meeting: null }, FULL, []],
    ["Meeting am Morgen", { ...TIMES, meeting: { at: "09:00", minutes: 15 } }, FULL, []],
    ["kurzer Tag", { ...TIMES, to: "13:00" }, FULL, []],
    ["langer Tag", { ...TIMES, from: "06:30", to: "18:00", meeting: { at: "16:00", minutes: 60 } }, FULL, []],
  ];
  it.each(DAYS)("%s: lückenlos, pünktlich zu Ende, zwei Reviews", (_, times, kind, steps) => {
    const blocks = planOf(times, kind, steps);
    blocks.slice(1).forEach(({ from }, n) => expect(from).toBe(blocks[n].to));
    expect(blocks.every((one) => minutesOf(one) > 0)).toBe(true);
    expect(blocks.at(-1)!.to).toBe(hoursOf(times, kind)!.to);
    expect(reviews(blocks).length).toBe(2);
    expect(reviews(blocks).every((one) => minutesOf(one) >= 15)).toBe(true);
    expect(blocks.filter((one) => one.kind === "focus").every((one) => minutesOf(one) <= 120)).toBe(true);
  });

  it("die ersten Reviews sind vor dem Mittag durch", () => {
    expect(reviews(plan())[0].to <= "11:00").toBe(true);
  });
  it("wird etwas länger, schrumpft der Fokus danach und die Reviews bleiben", () => {
    const later = plan({ kind: "longer", at: "09:05", minutes: 15 });
    expect(short(later).slice(1, 5)).toEqual(["07:45 focus 100", "09:25 pause 10", "09:35 focus 40", "10:15 reviews 45"]);
    expect(at(later, "lunch")).toEqual(["11:00"]);
  });
  it("vor einem Meeting geht es nicht mehr länger", () => {
    expect(fits(TIMES, FULL, [], { kind: "longer", at: "11:50", minutes: 15 })).toBe(false);
    expect(fits(TIMES, FULL, [], { kind: "longer", at: "15:35", minutes: 15 })).toBe(false);
    expect(fits(TIMES, FULL, [], { kind: "longer", at: "09:05", minutes: 15 })).toBe(true);
  });
  it("ein Termin über dem Mittag schiebt den Mittag dahinter, das Meeting fällt aus", () => {
    const blocks = plan({ kind: "appointment", at: "09:05", from: "10:30", to: "12:10" });
    expect([at(blocks, "appointment"), at(blocks, "lunch"), at(blocks, "meeting")]).toEqual([["10:30"], ["12:10"], []]);
  });
  it("vorgezogene Reviews kommen nicht noch einmal", () => {
    expect(at(plan({ kind: "reviews", at: "13:10" }), "reviews")).toEqual(["10:15", "13:10"]);
    expect(fits(TIMES, FULL, [{ kind: "reviews", at: "13:10" }], { kind: "reviews", at: "13:50" })).toBe(false);
  });
  it("ein Schluss vor der Zeit beendet den Tag", () => {
    expect(plan({ kind: "finish", at: "15:00" }).at(-1)!.to).toBe("15:00");
  });
  it("ein halber Tag ist die halbe Arbeitszeit", () => {
    expect(hoursOf(TIMES, { works: true, free: "nachmittag" })).toEqual({ from: "07:30", to: "12:00" });
    expect(hoursOf(TIMES, { works: true, free: "vormittag" })).toEqual({ from: "12:00", to: "15:45" });
  });
  it("was nicht mehr passt, fällt weg, statt den Tag zu zerlegen", () => {
    expect(short(plan({ kind: "appointment", at: "09:00", from: "16:00", to: "17:00" }))).toEqual(short(plan()));
  });
});

describe("Was für ein Tag ist es?", () => {
  const holidays: Leave[] = [{ from: "2027-05-10", to: "2027-05-14", part: "ganz", kind: "urlaub" }, { from: "2027-06-02", to: "2027-06-02", part: "nachmittag", kind: "urlaub" }];
  it("Wochenende, Feiertag, Urlaub und halbe Tage", () => {
    expect(kindOf("2027-05-04", TIMES, [])).toEqual({ works: true, free: null });
    expect(kindOf("2027-05-08", TIMES, [])).toMatchObject({ works: false, why: "wochenende", until: "2027-05-09" });
    expect(kindOf("2027-05-06", TIMES, [])).toMatchObject({ works: false, why: "feiertag", name: "Christi Himmelfahrt" });
    expect(kindOf("2027-05-11", TIMES, holidays)).toMatchObject({ works: false, why: "urlaub", until: "2027-05-17" });
    expect(kindOf("2027-06-02", TIMES, holidays)).toEqual({ works: true, free: "nachmittag" });
  });
  it("der nächste Arbeitstag überspringt alles Freie", () => {
    expect(nextWorkday("2027-05-05", TIMES, [])).toBe("2027-05-07");
    // Der 17. Mai ist Pfingstmontag.
    expect(nextWorkday("2027-05-07", TIMES, holidays)).toBe("2027-05-18");
  });
  it("frei heisst: kein Plan", () => {
    expect(planOf(TIMES, kindOf("2027-05-08", TIMES, []))).toEqual([]);
  });
});

describe("Wo wir gerade stehen", () => {
  it("Block, Rest und was danach kommt", () => {
    expect(momentOf(plan(), "08:50")).toMatchObject({ phase: "arbeit", index: 1, left: 20, since: 65, next: { kind: "pause", from: "09:10" } });
    expect(momentOf(plan(), "07:00")).toMatchObject({ phase: "vorher", next: { kind: "start" } });
    expect(momentOf(plan(), "15:45")).toMatchObject({ phase: "feierabend", block: null });
  });
  it("die Restzeit steht in Fünferschritten da, erst am Ende genau", () => {
    expect([43, 40, 12, 10, 7, 1].map(calmLeft)).toEqual([45, 40, 15, 10, 7, 1]);
  });
});
