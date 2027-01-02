import { describe, expect, it } from "vitest";

import { datesIn, place, recognise, taskIdea, unsubscribeIn, type Facts, type Incoming, type Knowledge } from "@/lib/post-regeln";
import { shieldOf } from "@/lib/post-schutz";

const DAY = "2027-01-05"; // ein Dienstag

const incoming = (from: string, subject: string, text: string, headers: Record<string, string> = {}): Incoming => {
  const [, name, address] = /^(.*?)\s*<(.*)>$/.exec(from) ?? [null, "", from];
  return { from: { name, address }, subject, text, headers, attachments: [], day: DAY };
};
const sort = (mail: Incoming, knowledge: Partial<Knowledge> = {}, answered = false) => {
  const facts = recognise(mail);
  return { ...place({ facts, shield: shieldOf({ ...mail, attachments: [] }), answered }, { known: false, rule: null, ...knowledge }), facts };
};
const LIST = { "list-unsubscribe": "<https://versand.example/ab?id=1>, <mailto:ab@versand.example>" };

describe("erkennen", () => {
  it.each<[string, Partial<Facts>]>([
    ["Bitte zahlen Sie den Rechnungsbetrag von 128,40 € bis zum 9. Januar.", { amount: 12840, due: "2027-01-09" }],
    ["Rechnung: Netto 1.000,00 €, MwSt 190,00 €, Gesamtbetrag 1.190,00 EUR, fällig am 15.01.2027", { amount: 119000, due: "2027-01-15" }],
    ["Invoice total EUR 45.00, due by January 20", { amount: 4500, due: "2027-01-20" }],
    ["Bitte innerhalb von 14 Tagen begleichen. Rechnung über 20 Euro", { amount: 2000, due: "2027-01-19" }],
    ["Kannst du das bis Freitag abgeben?", { due: "2027-01-08" }],
    ["Wir haben vom 3. bis 7. Mai noch ein Zimmer frei.", { due: null }],
    ["Alles klar.\nBis Samstag!", { due: null, appointment: null }],
    ["Die Frist endete am 9. Dezember.", { due: null }],
  ])("%s", (text, expected) => expect(recognise(incoming("x@y.example", "Hallo", text))).toMatchObject(expected));

  it("findet Termine samt Uhrzeit, aber nicht in Verteilern", () => {
    expect(recognise(incoming("a@b.example", "Besichtigung", "Der Termin ist am 12.01. um 10:30 Uhr.")).appointment).toEqual({ day: "2027-01-12", time: "10:30" });
    expect(recognise(incoming("a@b.example", "Treffen", "Morgen gegen 9 Uhr?")).appointment).toEqual({ day: "2027-01-06", time: "09:00" });
    expect(recognise(incoming("a@b.example", "Termin", "Am 12. Januar", LIST)).appointment).toBeNull();
  });

  it("versteht Tage ohne Jahr als die nächsten", () => {
    expect(datesIn("am 3. februar, am 28.12., am 30.2. und am 5.3.28", DAY).map(({ day }) => day)).toEqual(["2027-02-03", "2026-12-28", "2028-03-05"]);
  });

  it("unterscheidet Menschen von Verteilern und Automaten", () => {
    expect(recognise(incoming("Jule <jule@freunde.example>", "Hi", "Na?"))).toMatchObject({ person: true, bulk: false, question: true });
    expect(recognise(incoming("Radwerk <newsletter@radwerk.example>", "Hi", "Na?"))).toMatchObject({ person: false, bulk: true, question: false });
    expect(recognise(incoming("no-reply@radwerk.example", "Hi", "x"))).toMatchObject({ person: false, noReply: true });
    expect(recognise(incoming("Jule <jule@freunde.example>", "Abwesend", "x", { "auto-submitted": "auto-replied" })).person).toBe(false);
  });

  it("nennt beim Abbestellen das wirkliche Ziel und nimmt nichts Unsicheres", () => {
    expect(unsubscribeIn(LIST["list-unsubscribe"])).toEqual({ way: "seite", href: "https://versand.example/ab?id=1", target: "versand.example" });
    expect(unsubscribeIn("<mailto:ab@versand.example?subject=weg>")).toEqual({ way: "mail", href: "mailto:ab@versand.example", target: "ab@versand.example" });
    expect(unsubscribeIn("<http://versand.example/ab>, <javascript:alert(1)>, <mailto:a@b.example,c@d.example>")).toBeNull();
  });

  it("warnt, wenn Name und Adresse nicht zusammenpassen", () => {
    expect(recognise(incoming("Musterbank <x@blumen.example>", "Konto", "x")).warning).toContain("passt nicht");
    expect(recognise(incoming("service@musterbank.example <x@blumen.example>", "Konto", "x")).warning).toContain("andere Adresse");
    expect(recognise(incoming("Musterbank <info@musterbank.example>", "Konto", "x")).warning).toBeNull();
    expect(recognise(incoming("Jule Frank <jule@freunde.example>", "Hi", "x")).warning).toBeNull();
  });
});

describe("einordnen", () => {
  it("legt in Fächer und sagt, warum", () => {
    expect(sort(incoming("Jule <jule@freunde.example>", "Samstag", "Kommst du mit ins Kino?"))).toMatchObject({ folder: "antworten" });
    expect(sort(incoming("Jule <jule@freunde.example>", "Fotos", "Anbei die Bilder."), { known: true })).toMatchObject({ folder: "wichtig", reason: "Du hast dort schon geantwortet." });
    expect(sort(incoming("Radwerk <rechnung@radwerk.example>", "Rechnung 77", "Gesamt 128,40 €, fällig am 9. Januar."))).toMatchObject({ folder: "erledigen", reason: "Rechnung über 128,40 €, fällig am 9. Januar." });
    expect(sort(incoming("Radwerk <rechnung@radwerk.example>", "Rechnung 77", "128,40 € werden am 9. Januar abgebucht."))).toMatchObject({ folder: "lesen" });
    expect(sort(incoming("Verein <kim@verein.example>", "Trikots", "Melde dich bitte bis 9. Januar zurück."))).toMatchObject({ folder: "erledigen", reason: "Frist bis 9. Januar." });
    expect(sort(incoming("Radwerk <news@radwerk.example>", "20 % Rabatt", "Nur heute: jetzt sichern", LIST))).toMatchObject({ folder: "werbung" });
    expect(sort(incoming("Garten <news@garten.example>", "Januar im Garten", "Was jetzt zu tun ist.", LIST))).toMatchObject({ folder: "lesen" });
    expect(sort(incoming("Shop <no-reply@shop.example>", "Code", "Dein Code: 482913"))).toMatchObject({ folder: "lesen" });
    expect(sort(incoming("Musterbank <x@blumen.example>", "Dringend", "Ihre Rechnung über 900 € ist fällig am 7.1."))).toMatchObject({ folder: "lesen", reason: "Name und Adresse passen nicht zusammen." });
  });

  it("legt Arbeit, Schule und Familie nach vorn, eine bloße Vermutung behauptet es aber nicht", () => {
    expect(sort(incoming("Dienstplanung <dienstplan@werk.example>", "Woche 2", "Anbei."))).toMatchObject({ folder: "wichtig", reason: "Es geht um deine Arbeit." });
    expect(sort(incoming("Kita <leitung@kita-sonnenschein.example>", "Ausflug", "Am Montag geht es los."))).toMatchObject({ folder: "wichtig", reason: "Es geht um Schule oder Ausbildung." });
    expect(sort(incoming("Kim <kim@freunde.example>", "Sonntag", "Oma bringt Kuchen mit."))).toMatchObject({ folder: "wichtig", reason: "Es geht um Familie." });
    expect(sort(incoming("Kim <kim@privat.example>", "Sonntag", "Ich bringe Kuchen mit."))).toMatchObject({ folder: "wichtig", reason: "Da schreibt dir ein Mensch, kein Verteiler." });
  });

  it("lässt Beantwortetes ruhen", () => {
    expect(sort(incoming("Jule <jule@freunde.example>", "Samstag", "Kommst du?"), { known: true }, true)).toMatchObject({ folder: "lesen" });
  });

  it("folgt dem Gelernten, übergeht dabei aber keine Rechnung", () => {
    const question = incoming("Kim <kim@firma.example>", "Kurz", "Hast du Zeit?");
    expect(sort(question, { rule: "nie-wichtig" })).toMatchObject({ folder: "lesen" });
    expect(sort(question, { rule: "wichtig" })).toMatchObject({ folder: "wichtig" });
    expect(sort(question, { rule: "werbung" })).toMatchObject({ folder: "werbung" });
    expect(sort(incoming("Kim <kim@firma.example>", "Rechnung", "Gesamt 20 €"), { rule: "nie-wichtig" })).toMatchObject({ folder: "erledigen" });
  });
});

describe("Aufgabe daraus", () => {
  it("nennt den Absender, wenn das in Ordnung ist", () => {
    const mail = incoming("Radwerk <rechnung@radwerk.example>", "Rechnung 77", "Gesamt 128,40 €, fällig am 9. Januar.");
    expect(taskIdea({ facts: recognise(mail), subject: mail.subject, from: "Radwerk" }, false, DAY)).toEqual({ title: "Rechnung bezahlen: Radwerk", day: "2027-01-09", time: null, neutral: false });
  });

  it("verrät bei Geschütztem weder Absender noch Betreff", () => {
    const mail = incoming("Praxis Lindenplatz <termine@praxis-lindenplatz.example>", "Ihr Termin zur Darmspiegelung", "Termin am 12. Januar um 10:30 Uhr");
    const idea = taskIdea({ facts: recognise(mail), subject: mail.subject, from: mail.from.name }, shieldOf({ ...mail, attachments: [] }) !== null, DAY);
    expect(idea).toEqual({ title: "Termin aus der Post", day: "2027-01-12", time: "10:30", neutral: true });
  });
});

it("bleibt auch bei bösartig langen Texten schnell", () => {
  const begin = performance.now();
  for (const text of ["9. ".repeat(60_000), "bis ".repeat(60_000), "1.000 € ".repeat(25_000), "rechnung".repeat(25_000), "wird ".repeat(40_000), "?".repeat(200_000), "1".repeat(200_000)]) {
    recognise(incoming("x@y.example", "Hallo", text));
  }
  expect(performance.now() - begin).toBeLessThan(3000);
});
