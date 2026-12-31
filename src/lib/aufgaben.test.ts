import { beforeEach, describe, expect, it } from "vitest";
import type { DatabaseSync } from "node:sqlite";

import * as aufgaben from "@/lib/aufgaben";
import { openDatabase } from "@/lib/db";

const DO = "2027-01-07";
const FR = "2027-01-08";
let db: DatabaseSync;

beforeEach(() => {
  db = openDatabase(":memory:");
});

const titles = (items: { title: string }[]) => items.map((entry) => entry.title);

describe("Aufgaben", () => {
  it("trennt heute, später und erledigt", () => {
    const id = aufgaben.createTask({ title: "heute", day: DO, time: null }, db);
    aufgaben.createTask({ title: "morgen", day: FR, time: null }, db);
    aufgaben.createTask({ title: "irgendwann", day: null, time: null }, db);

    expect(titles(aufgaben.openTasks(DO, db))).toEqual(["heute"]);
    expect(titles(aufgaben.upcomingTasks(DO, db))).toEqual(["morgen", "irgendwann"]);

    aufgaben.completeTask(id, DO, db);
    expect(aufgaben.openTasks(DO, db)).toEqual([]);
    expect(titles(aufgaben.doneTasks(DO, db))).toEqual(["heute"]);

    aufgaben.reopenTask(id, DO, db);
    expect(titles(aufgaben.openTasks(DO, db))).toEqual(["heute"]);
  });

  it("erinnert nach dem Verschieben von vorn", () => {
    const id = aufgaben.createTask({ title: "a", day: DO, time: "09:00" }, db);
    aufgaben.markReminded(id, 2, db);
    aufgaben.postponeTask(id, { day: DO, time: "09:31" }, 15, db);
    expect(aufgaben.reminderTasks(DO, db)).toEqual([
      { id, source: "damon", title: "a", day: DO, time: "09:50", reminded: 0 },
    ]);
  });

  it("schiebt Liegengebliebenes ab jetzt auf, nicht ab der alten Uhrzeit", () => {
    const id = aufgaben.createTask({ title: "a", day: "2027-01-05", time: "18:00" }, db);
    aufgaben.postponeTask(id, { day: DO, time: "09:00" }, 15, db);
    expect(aufgaben.openTasks(DO, db)[0]).toMatchObject({ day: DO, time: "09:15" });
  });
});

describe("Routinen", () => {
  it("legt je passendem Tag genau eine Aufgabe an", () => {
    aufgaben.createRoutine({ title: "Sport", time: "18:00", days: "4" }, DO, db);
    aufgaben.ensureRoutines(DO, db);
    expect(titles(aufgaben.openTasks(DO, db))).toEqual(["Sport"]);
    aufgaben.ensureRoutines(FR, db);
    expect(aufgaben.openTasks(FR, db)).toEqual([]);
  });

  it("legt Ausgelassenes nicht noch einmal an und verschiebt Routinen nicht", () => {
    aufgaben.createRoutine({ title: "Sport", time: null, days: "1234567" }, DO, db);
    const [entry] = aufgaben.openTasks(DO, db);
    aufgaben.moveTask(entry.id, FR, db);
    expect(titles(aufgaben.openTasks(DO, db))).toEqual(["Sport"]);
    aufgaben.dropTask(entry.id, db);
    aufgaben.ensureRoutines(DO, db);
    expect(aufgaben.openTasks(DO, db)).toEqual([]);
  });

  it("zeigt die Woche und behält Geschafftes nach dem Beenden", () => {
    aufgaben.createRoutine({ title: "Sport", time: null, days: "45" }, DO, db);
    const [entry] = aufgaben.openTasks(DO, db);
    aufgaben.completeTask(entry.id, DO, db);
    const [week] = aufgaben.routineWeek(DO, db);
    expect(week.dots).toEqual(["frei", "frei", "frei", "geschafft", "offen", "frei", "frei"]);

    aufgaben.endRoutine(week.routine.id, db);
    expect(aufgaben.listRoutines(db)).toEqual([]);
    expect(titles(aufgaben.doneTasks(DO, db))).toEqual(["Sport"]);
  });
});

describe("Tagesabschluss", () => {
  it("lässt sich setzen und zurücknehmen", () => {
    aufgaben.setClosed(DO, true, db);
    expect(aufgaben.isClosed(DO, db)).toBe(true);
    aufgaben.setClosed(DO, false, db);
    expect(aufgaben.isClosed(DO, db)).toBe(false);
  });
});

describe("Haushalt und Vorschläge", () => {
  it("merkt sich Uhrzeit und Hinweise je Tag; eine neue Uhrzeit erinnert von vorn", () => {
    aufgaben.markHouseholdReminded("h", DO, 1, db);
    expect(aufgaben.householdMarks(DO, db).get("h")).toEqual({ time: null, reminded: 1 });
    aufgaben.scheduleHousehold("h", DO, "17:00", db);
    expect(aufgaben.householdMarks(DO, db).get("h")).toEqual({ time: "17:00", reminded: 0 });
    expect(aufgaben.householdMarks(FR, db).size).toBe(0);
  });

  it("erkennt Wiederholtes ab drei Tagen und nur ohne Routine", () => {
    for (const day of ["2027-01-04", "2027-01-05", "2027-01-05", "2027-01-06"]) {
      const id = aufgaben.createTask({ title: "Laufen", day, time: null }, db);
      aufgaben.completeTask(id, day, db);
    }
    expect(aufgaben.repeatedTasks(DO, db)).toHaveLength(1);
    expect(aufgaben.repeatedTasks(DO, db)[0].days).toHaveLength(3);
    aufgaben.createRoutine({ title: "laufen", time: null, days: "1" }, DO, db);
    expect(aufgaben.repeatedTasks(DO, db)).toEqual([]);
  });

  it("vergisst ein Nein, wenn seine Frist um ist", () => {
    aufgaben.dismiss("k", DO, db);
    expect(aufgaben.dismissedKeys(DO, db).has("k")).toBe(true);
    expect(aufgaben.dismissedKeys(FR, db).has("k")).toBe(false);
  });
});
