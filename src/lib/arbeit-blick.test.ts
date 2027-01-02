import { describe, expect, it } from "vitest";

import { atWork, dueTask, headOf, rowsOf, workSpan, type Timed } from "@/lib/arbeit-blick";
import { EMPTY_BOOK, type WorkBook } from "@/lib/arbeit-daten";
import { monthOf } from "@/lib/arbeit-jahr";
import { dayOf } from "@/lib/arbeit-schritte";
import type { Leave, WorkTimes } from "@/lib/arbeitstag";

/** Erfundene Zeiten. Der 12. Januar 2027 ist ein Dienstag. */
const TIMES: WorkTimes = { from: "07:30", to: "15:45", lunch: { at: "11:00", minutes: 45 }, meeting: { at: "12:00", minutes: 30 }, days: "12345", leave: 28 };
const book = (time: string, rest: Partial<WorkBook> = {}, day = "2027-01-12"): WorkBook => ({ ...EMPTY_BOOK, times: TIMES, now: { day, time }, ...rest });
const off = (from: string, to = from, part: Leave["part"] = "ganz"): Leave => ({ from, to, part, kind: "urlaub" });
const task = (id: string, time: string, done = false): Timed => ({ id, title: id, time, done });

describe("Was oben im Zimmer steht", () => {
  it("die Restzeit, der Block und was danach kommt", () => {
    expect(headOf(book("08:20"))).toEqual({ big: "50", unit: "Minuten", name: "Fokus", then: "Um 9:10 Pause", rest: false });
  });
  it("nie das Stichwort", () => {
    const steps = [{ kind: "hello", at: "07:31" }, { kind: "word", at: "07:31", text: "GEHEIM-1" }] as const;
    for (const time of ["07:45", "08:20", "12:10", "15:44", "18:00"]) expect(JSON.stringify(headOf(book(time, { steps })))).not.toContain("GEHEIM");
  });
  it("ausserhalb der Arbeitszeit nur, dass frei ist", () => {
    expect(headOf(book("18:00"))).toEqual({ name: "Feierabend", then: "Bis morgen.", rest: true });
    expect(headOf(book("09:00", {}, "2027-01-16"))).toMatchObject({ name: "Wochenende", rest: true });
    expect(headOf(book("09:00", { leave: [off("2027-01-11", "2027-01-15")] }))).toMatchObject({ name: "Urlaub", rest: true });
    expect(headOf(book("09:00", { times: null }))).toMatchObject({ rest: true });
  });
});

describe("Der Tag als Liste", () => {
  const rows = (time: string, tasks: readonly Timed[] = []) => rowsOf(dayOf(book(time))!, time, tasks);
  it("lückenlos vom Anfang bis Feierabend, und genau eine Zeile läuft", () => {
    const all = rows("08:20");
    expect([all[0].from, all.at(-1)!.to]).toEqual(["07:30", "15:45"]);
    expect(all.slice(1).every(({ from }, n) => from === all[n].to)).toBe(true);
    expect(all.filter(({ state }) => state === "jetzt")).toHaveLength(1);
    expect(all.map(({ state }) => state).join(" ")).toMatch(/^(war )*jetzt( kommt)*$/);
  });
  it("jede eigene Aufgabe steht in genau einer Zeile, auch die vor dem Anfang und nach Feierabend", () => {
    const tasks = [task("spät", "18:30"), task("früh", "06:00"), task("mitten", "09:12"), task("Ende", "15:45"), task("Mittag", "11:00", true)], all = rows("08:20", tasks);
    expect(all.flatMap(({ tasks: mine }) => mine.map(({ id }) => id)).sort()).toEqual(tasks.map(({ id }) => id).sort());
    expect(all[0].tasks.map(({ id }) => id)).toEqual(["früh"]);
    expect(all.at(-1)!.tasks.map(({ id }) => id)).toEqual(["Ende", "spät"]);
  });
  it("auf die Karte kommt die erste offene, die in diesem Block dran ist", () => {
    const day = dayOf(book("08:20"))!;
    expect(dueTask(day, [task("b", "09:00"), task("a", "08:00"), task("c", "07:40", true)])?.id).toBe("a");
    expect(dueTask(day, [task("später", "13:00")])).toBeNull();
    expect(dueTask(dayOf(book("18:00"))!, [task("a", "08:00")])).toBeNull();
  });
});

describe("Ein Stück „Arbeit“ für das Zimmer Heute", () => {
  it("an Arbeitstagen genau eines, auch davor und danach", () => {
    for (const time of ["06:00", "10:00", "20:00"]) expect(workSpan(book(time))).toEqual([{ from: "07:30", to: "15:45", name: "Arbeit" }]);
  });
  it("am halben Tag ist es kürzer", () => {
    const [half] = workSpan(book("06:00", { leave: [off("2027-01-12", "2027-01-12", "nachmittag")] }));
    expect(half.from).toBe("07:30"); expect(half.to < "13:00").toBe(true);
  });
  it("im Urlaub, am Wochenende, am Feiertag und ohne feste Zeiten keines", () => {
    expect(workSpan(book("10:00", { leave: [off("2027-01-12")] }))).toEqual([]);
    expect(workSpan(book("10:00", {}, "2027-01-16"))).toEqual([]);
    expect(workSpan(book("10:00", {}, "2027-05-06"))).toEqual([]);
    expect(workSpan(book("10:00", { times: null }))).toEqual([]);
  });
  it("Arbeitszeit ist nur zwischen Anfang und Feierabend", () => {
    expect(["07:29", "07:30", "15:44", "15:45"].map((time) => atWork(dayOf(book(time))))).toEqual([false, true, true, false]);
    expect(atWork(null)).toBe(false);
  });
});

describe("Ein Monat im Urlaubsjahr", () => {
  const may = monthOf("2027", 5, [off("2027-05-07", "2027-05-09"), off("2027-05-12", "2027-05-12", "vormittag"), { from: "2027-05-18", to: "2027-05-18", part: "ganz", kind: "krank" }], TIMES), on = (n: number) => may[n - 1];
  it("hat alle Tage, und jeder sagt, was er ist", () => {
    expect(may).toHaveLength(31); expect(monthOf("2028", 2, [], TIMES)).toHaveLength(29);
    expect([3, 6, 7, 12, 18].map((n) => on(n).kind)).toEqual(["arbeit", "feiertag", "urlaub", "vormittag", "krank"]);
    expect(on(6).label).toContain("Christi Himmelfahrt"); expect(on(12).label).toContain("Vormittag frei");
  });
  it("ein Wochenende mitten im Urlaub kostet nichts und sieht auch so aus", () => { expect([8, 9].map((n) => on(n).kind)).toEqual(["frei", "frei"]); });
});
