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
      { id, title: "a", day: DO, time: "09:50", reminded: 0 },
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
