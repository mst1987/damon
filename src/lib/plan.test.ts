import { describe, expect, it } from "vitest";

import { dailyDue, dueReminders, eveningText, morningText } from "@/lib/erinnerung";
import { checkRoutine, checkTask } from "@/lib/eingabe";
import { byDay, dayLine, dueNow, firstFixed, isLate, missedToday, moodFor, sortPlan, type PlanItem } from "@/lib/plan";
import { addDays, dayChoices, isDay, mondayOf, nextMonday, postponeTime, relativeDay, weekday } from "@/lib/zeit";

const NOW = { day: "2027-01-07", time: "10:00" };

const item = (title: string, time: string | null = null, day: string | null = NOW.day): PlanItem => ({
  id: title,
  source: "damon",
  title,
  day,
  time,
  routine: false,
});

describe("zeit", () => {
  it("rechnet über Monate und die Zeitumstellung hinweg", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-03-27", 1)).toBe("2027-03-28");
    expect(addDays("2027-03-28", 1)).toBe("2027-03-29");
  });

  it("kennt Wochentage und Montage", () => {
    expect(weekday("2027-01-03")).toBe(7);
    expect(mondayOf("2027-01-03")).toBe("2026-12-28");
    expect(nextMonday("2027-01-07")).toBe("2027-01-11");
    expect(nextMonday("2027-01-11")).toBe("2027-01-18");
  });

  it("lehnt Tage ab, die es nicht gibt", () => {
    expect(isDay("2027-02-30")).toBe(false);
    expect(isDay("2028-02-29")).toBe(true);
  });

  it("schiebt ab der späteren von Uhrzeit und jetzt auf, höchstens bis 23:55", () => {
    expect(postponeTime("09:00", "10:02", 15)).toBe("10:20");
    expect(postponeTime("14:00", "10:02", 15)).toBe("14:15");
    expect(postponeTime(null, "23:50", 30)).toBe("23:55");
  });

  it("nennt nahe Tage beim Namen", () => {
    expect(relativeDay("2027-01-08", NOW.day)).toBe("Morgen");
    expect(relativeDay("2027-01-11", NOW.day)).toBe("Montag, 11. Januar");
  });
});

describe("dueNow", () => {
  const due = (...items: PlanItem[]) => dueNow(items, NOW)?.title ?? null;

  it("zeigt etwas mit Uhrzeit von einer Viertelstunde vorher bis zwei Stunden danach", () => {
    expect(due(item("noch nicht", "10:16"))).toBeNull();
    expect(due(item("gleich", "10:15"))).toBe("gleich");
    expect(due(item("gerade", "08:00"))).toBe("gerade");
    expect(due(item("vorbei", "07:59"))).toBeNull();
  });

  it("lässt alles ohne Uhrzeit und alles von anderen Tagen unten", () => {
    expect(due(item("frei"), item("alt", null, "2027-01-05"), item("gestern", "10:00", "2027-01-06"))).toBeNull();
  });

  it("nimmt bei mehreren das, was jetzt am nächsten liegt", () => {
    expect(due(item("neun", "09:00"), item("zehn", "10:10"))).toBe("zehn");
    expect(due(item("viertel nach", "10:15"), item("kurz vor zehn", "09:50"))).toBe("kurz vor zehn");
  });
});

it("findet das Erste mit fester Uhrzeit und was sie längst hinter sich hat", () => {
  const items = [item("abends", "18:00"), item("mittags", "12:00"), item("früh", "07:00"), item("frei"), item("dann", "07:30", "2027-01-08")];
  expect(firstFixed(items, NOW)?.title).toBe("mittags");
  expect(firstFixed(items, { day: "2027-01-08", time: "00:00" })?.title).toBe("dann");
  expect(firstFixed([item("früh", "07:00")], NOW)).toBeNull();
  expect(missedToday(items, NOW).map(({ title }) => title)).toEqual(["früh"]);
});

describe("Tagesbild", () => {
  it("fasst nach Tagen zusammen, der früheste zuerst, ohne Tag am Ende", () => {
    const items = [item("irgendwann", null, null), item("heute"), item("alt", null, "2027-01-02"), item("auch heute", "09:00")];
    expect(byDay(items).map(([day, entries]) => [day, entries.map(({ title }) => title)])).toEqual([
      ["2027-01-02", ["alt"]],
      ["2027-01-07", ["heute", "auch heute"]],
      [null, ["irgendwann"]],
    ]);
    expect(byDay([])).toEqual([]);
  });

  it("sortiert Liegengebliebenes nach vorn und Uhrzeitloses nach hinten", () => {
    const sorted = sortPlan([item("frei"), item("b", "12:00"), item("a", "08:00"), item("alt", null, "2027-01-01")], NOW.day);
    expect(sorted.map((entry) => entry.title)).toEqual(["alt", "a", "b", "frei"]);
  });

  it("wählt Damons Stimmung", () => {
    const base = { due: false, openCount: 2, doneCount: 1, closed: false };
    expect(moodFor({ ...base, closed: true, due: true })).toBe("schlaeft");
    expect(moodFor({ ...base, due: true })).toBe("erinnert");
    expect(moodFor(base)).toBe("bereit");
    expect(moodFor({ ...base, openCount: 0 })).toBe("fertig");
    expect(moodFor({ ...base, openCount: 0, doneCount: 0 })).toBe("bereit");
  });

  it("nennt, was von früher liegt", () => {
    expect(dayLine([item("a"), item("b", null, "2027-01-01")], 0, NOW)).toBe(
      "2 Dinge stehen noch an, eine davon von früher."
    );
    expect(dayLine([], 2, NOW)).toContain("geschafft");
    expect(isLate(item("ohne Tag", null, null), NOW)).toBe(false);
  });
});

describe("Erinnerungen", () => {
  const task = (time: string, reminded: number, day = NOW.day) => ({ id: "a", source: "damon" as const, title: "A", day, time, reminded });

  it("meldet sich zur Uhrzeit, nach einer halben Stunde noch einmal, dann nicht mehr", () => {
    expect(dueReminders([task("10:01", 0)], NOW)).toEqual([]);
    expect(dueReminders([task("10:00", 0)], NOW)).toMatchObject([{ stage: 1, send: true }]);
    expect(dueReminders([task("09:45", 1)], NOW)).toEqual([]);
    expect(dueReminders([task("09:30", 1)], NOW)).toMatchObject([{ stage: 2, send: true }]);
    expect(dueReminders([task("09:00", 2)], NOW)).toEqual([]);
  });

  it("vermerkt lange Verpasstes nur und lässt andere Tage in Ruhe", () => {
    expect(dueReminders([task("07:00", 0)], NOW)).toMatchObject([{ stage: 2, send: false }]);
    expect(dueReminders([task("09:00", 0, "2027-01-06")], NOW)).toEqual([]);
  });

  it("schickt Tagesmeldungen einmal und nicht verspätet", () => {
    expect(dailyDue("07:30", { ...NOW, time: "07:29" }, false)).toBe(false);
    expect(dailyDue("07:30", { ...NOW, time: "07:31" }, false)).toBe(true);
    expect(dailyDue("07:30", { ...NOW, time: "07:31" }, true)).toBe(false);
    expect(dailyDue("07:30", NOW, false)).toBe(false);
  });

  it("schweigt, wenn nichts ansteht", () => {
    expect(morningText([])).toBeNull();
    expect(eveningText(0)).toBeNull();
    expect(morningText(["A", "B", "C", "D"])?.text).toBe("A, B und 2 weitere.");
    expect(morningText(["A"], "Ab etwa 15 Uhr regnet es.")).toEqual({ title: "Heute steht eine Sache an", text: "A. Ab etwa 15 Uhr regnet es." });
  });
});

describe("Eingaben", () => {
  const task = (title: string, day = "", time = "") => checkTask({ title, day, time });

  it("prüft Aufgaben", () => {
    expect(task(" Müll ", "2027-01-08", "07:00")).toEqual({
      ok: true,
      value: { title: "Müll", day: "2027-01-08", time: "07:00" },
    });
    expect(task(" ").ok).toBe(false);
    expect(task("a", "", "07:00").ok).toBe(false);
    expect(task("a", "2027-02-30").ok).toBe(false);
  });

  it("ordnet Wochentage und verlangt mindestens einen", () => {
    expect(checkRoutine({ title: "Sport", days: "519", time: "" })).toMatchObject({ value: { days: "15" } });
    expect(checkRoutine({ title: "Sport", days: "", time: "" }).ok).toBe(false);
  });

  it("verträgt, was gar kein Text ist", () => {
    expect(checkTask({ title: 3, day: null, time: {} }).ok).toBe(false);
    expect(checkRoutine({ title: "a", days: ["1"], time: null }).ok).toBe(false);
  });
});

it("bietet die Tage an, die man meistens meint, und keinen doppelt", () => {
  const labels = (day: string) => dayChoices(day).map(({ label }) => label);
  // Donnerstag, Freitag, Sonntag
  expect(labels("2027-01-07")).toEqual(["Heute", "Morgen", "Samstag", "Nächste Woche"]);
  expect(labels("2027-01-08")).toEqual(["Heute", "Morgen", "Nächste Woche"]);
  expect(labels("2027-01-10")).toEqual(["Heute", "Morgen"]);
});
