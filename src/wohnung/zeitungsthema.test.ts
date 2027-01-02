import { describe, expect, it } from "vitest";

import { storyTopic } from "@/wohnung/zeitungsthema";

const of = (title: string) => storyTopic({ title });

describe("Das Bild zu einer Meldung", () => {
  it.each([
    ["Sturmtief zieht über die Küste", "storm"], ["Wintereinbruch: Schneefall bis in die Täler", "snow"], ["Hochwasser an der Mosel", "water"], ["So wird das Wetter am Wochenende", "weather"],
    ["Straßenbahn bekommt neue Gleise", "train"], ["Flughafen öffnet drittes Terminal", "plane"], ["Benzin so teuer wie lange nicht", "fuel"],
    ["Mindestlohn steigt auf 15 Euro", "money"], ["DAX schließt im Plus", "stocks"], ["Landgericht weist Klage ab", "court"], ["Bundestag beschließt Gesetz zu Mieten in Städten", null],
    ["Forscher melden Fortschritt bei Krebs", "medicine"], ["NASA startet Sonde zum Jupiter", "space"], ["Hacker legen Stadtverwaltung lahm", "lock"], ["KI schreibt Wetterbericht", null],
    ["Skispringen: Erster Sieg seit Jahren", "ski"], ["Stürmer fällt mit Kreuzbandriss aus", "injury"], ["Wintertransfer: Neuer Torwart für die Hinrunde", "transfer"],
  ] as const)("%s", (title, topic) => expect(of(title)).toBe(topic));

  it("rät nicht: ohne eindeutiges Wort oder bei zweierlei gibt es keines", () => {
    expect(of("Was die Woche bringt")).toBeNull();
    expect(of("Verkehr, Kosten, Konzerte: Das bringt das Jahr")).toBeNull();
    expect(of("Fortschritte im All und beim Kampf gegen Krebs")).toBeNull();
  });

  it("verwechselt ähnliche Wörter nicht", () => {
    expect(of("Drei Gerichte für kalte Tage")).toBeNull();
    expect(of("Negativpreis für ein Bauprojekt")).toBeNull();
    expect(of("Autor liest aus neuem Roman")).toBeNull();
    expect(of("Skizzen eines Malers wiederentdeckt")).toBeNull();
    expect(of("Zoom stellt neue Funktion vor")).toBeNull();
    expect(of("Krebstiere in der Nordsee breiten sich aus")).toBeNull();
  });

  it("nimmt bei Gleichstand, was vor dem Doppelpunkt steht", () => {
    expect(of("Börse im Januar: Die KI gibt den Takt vor")).toBe("stocks");
    expect(of("Schnee und Sturm: So wird der Sonntag")).toBe("weather");
  });

  it("zeigt kein Bildchen, wo Menschen gestorben oder in Not sind", () => {
    expect(of("Drei Tote nach Sturm an der Küste")).toBeNull();
    expect(of("Auto stürzt in Fluss, zwei Verletzte")).toBeNull();
    expect(of("Flugzeugabsturz in den Bergen")).toBeNull();
    expect(of("Polizei sucht nach Vermissten")).toBeNull();
    expect(of("Schiffsunglück: Hochwasser erschwert die Suche")).toBeNull();
  });

  it("zündet zum Gedenken eine Kerze an", () => {
    expect(of("Gedenken an die Opfer der Flut")).toBe("memorial");
    expect(of("Stadt hält Schweigeminute")).toBe("memorial");
  });

  it("merkt sich nichts von der Meldung davor", () => {
    for (let n = 0; n < 3; n += 1) expect(of("Hacker legen Stadtverwaltung lahm")).toBe("lock");
  });
});
