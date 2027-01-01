import { describe, expect, it } from "vitest";

import { understand } from "@/lib/verstehen";

/** Donnerstag. */
const NOW = { day: "2027-01-07", time: "14:20" };
const read = (text: string) => {
  const { title, day, time } = understand(text, NOW);
  return [title, day, time];
};

describe("understand", () => {
  it("nimmt den vorgegebenen Tag nur, wenn im Satz keiner steht", () => {
    const on = (text: string) => Object.values(understand(text, NOW, "2027-01-20"));
    expect(on("Zahnarzt")).toEqual(["Zahnarzt", "2027-01-20", null]);
    expect(on("um 9 Zahnarzt")).toEqual(["Zahnarzt", "2027-01-20", "09:00"]);
    expect(on("morgen Zahnarzt")).toEqual(["Zahnarzt", "2027-01-08", null]);
    expect(Object.values(understand("Zahnarzt", NOW, NOW.day))).toEqual(["Zahnarzt", null, null]);
  });

  it("liest Tag und Uhrzeit heraus", () => {
    expect(read("morgen um 11 Arzt anrufen")).toEqual(["Arzt anrufen", "2027-01-08", "11:00"]);
    expect(read("Steuer übermorgen 9:30 Uhr")).toEqual(["Steuer", "2027-01-09", "09:30"]);
    expect(read("Müll rausbringen")).toEqual(["Müll rausbringen", null, null]);
    expect(read("Freitag Sport")).toEqual(["Sport", "2027-01-08", null]);
    expect(read("Donnerstag Müll")).toEqual(["Müll", "2027-01-14", null]);
    expect(read("am 5.2. Reifen wechseln")).toEqual(["Reifen wechseln", "2027-02-05", null]);
    expect(read("Oma gratulieren am 3. Januar")).toEqual(["Oma gratulieren", "2028-01-03", null]);
  });

  it("versteht gesprochene Uhrzeiten", () => {
    expect(read("um halb acht Fenster schließen")).toEqual(["Fenster schließen", "2027-01-07", "19:30"]);
    expect(read("viertel nach drei Pause")).toEqual(["Pause", "2027-01-07", "15:15"]);
    expect(read("heute Abend Wäsche")).toEqual(["Wäsche", "2027-01-07", "19:00"]);
    expect(read("morgen abend um 8 Kino")).toEqual(["Kino", "2027-01-08", "20:00"]);
    expect(read("morgen früh laufen")).toEqual(["Laufen", "2027-01-08", "08:00"]);
    expect(read("Freitagabend Essen gehen")).toEqual(["Essen gehen", "2027-01-08", "19:00"]);
  });

  it("rechnet Abstände", () => {
    expect(read("in 20 Minuten Pizza rausholen")).toEqual(["Pizza rausholen", "2027-01-07", "14:40"]);
    expect(read("in einer Stunde anrufen")).toEqual(["Anrufen", "2027-01-07", "15:20"]);
    expect(read("in 3 Tagen nachfragen")).toEqual(["Nachfragen", "2027-01-10", null]);
    expect(read("nächste Woche Zahnarzt")).toEqual(["Zahnarzt", "2027-01-11", null]);
    expect(read("am Wochenende Keller aufräumen")).toEqual(["Keller aufräumen", "2027-01-09", null]);
  });

  it("legt eine vergangene Uhrzeit auf morgen", () => {
    expect(read("um 9 Bank anrufen")).toEqual(["Bank anrufen", "2027-01-08", "09:00"]);
    expect(read("08:00 Bank anrufen")).toEqual(["Bank anrufen", "2027-01-08", "08:00"]);
  });

  it("lässt Zahlen im Titel stehen, die keine Uhrzeit sind", () => {
    expect(read("2 Hemden bügeln")).toEqual(["2 Hemden bügeln", null, null]);
    expect(read("Formular 1099 suchen")).toEqual(["Formular 1099 suchen", null, null]);
    expect(read("Morgenmantel waschen")).toEqual(["Morgenmantel waschen", null, null]);
    expect(read("Mittagessen vorbereiten")).toEqual(["Mittagessen vorbereiten", null, null]);
  });
});
