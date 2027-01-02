import { describe, expect, it } from "vitest";

import { areaOf, guessArea, withoutWork } from "@/lib/bereich";
import type { PlanItem } from "@/lib/plan";

const item = (title: string, more: Partial<PlanItem> = {}): PlanItem => ({ id: title, source: "damon", title, day: "2027-01-07", time: null, routine: false, ...more });
const expectAll = (area: string, titles: readonly string[]) => expect(titles.map((title) => [title, guessArea(title)])).toEqual(titles.map((title) => [title, area]));

describe("Bereich", () => {
  it("erkennt Arbeit am Titel", () => {
    expectAll("work", ["Jira-Ticket abschließen", "Ticket 4711 fertig machen", "Code-Review um zehn", "Reviews halten", "Angular-Fehler suchen", "Daily", "Sprint planen", "Meeting vorbereiten", "Konzept für Montag", "Chef anrufen", "Java-Training", "Im Büro anrufen", "Arbeitszeit eintragen"]);
  });
  it("erkennt Hobbys am Titel", () => {
    expectAll("hobby", ["Training", "Laufen gehen", "Joggen", "Spieleabend", "Fußball schauen", "Fussball mit Kollegen", "Tickets fürs Stadion kaufen", "Gitarre üben", "Eine Runde zocken", "Yoga"]);
  });
  it("bleibt im Zweifel beim Alltag", () => {
    expectAll("home", ["Küche wischen", "Bett machen", "Steuer", "Zahnarzt", "Lesen", "Vokabeln üben", "Arbeitszimmer aufräumen", "Bahnticket buchen", "Ticket für die Bahn kaufen", "Waschmaschine laufen lassen", "Mit den Kindern auf den Spielplatz", "JavaScript", "Irgendwas"]);
  });
  it("hört zuerst auf den Nutzer, und der Haushalt bleibt Alltag", () => {
    expect(areaOf(item("Training", { area: "work" }))).toBe("work");
    expect(areaOf(item("Review", { area: "home" }))).toBe("home");
    expect(areaOf(item("Review", { source: "haushalt" }))).toBe("home");
  });
  it("lässt für Claude alles weg, was zur Arbeit gehört, auch in Damons Sätzen", () => {
    const today = { open: [item("Review"), item("Müll")], upcoming: [item("Aufräumen", { area: "work" })], done: [item("Daily")], lines: [{ text: "„Review“ war um 9 dran." }, { text: "Draußen scheint die Sonne." }], rest: 1 };
    expect(withoutWork(today)).toEqual({ open: [item("Müll")], upcoming: [], done: [], lines: [{ text: "Draußen scheint die Sonne." }], rest: 1 });
    const calm = { open: [item("Müll")], upcoming: [], done: [] };
    expect(withoutWork(calm)).toBe(calm);
  });
});
