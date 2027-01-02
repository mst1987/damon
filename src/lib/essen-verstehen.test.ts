import { describe, expect, it } from "vitest";

import { mealWish } from "@/lib/essen-verstehen";

/** Ein Montag. */
const now = { day: "2027-01-11", time: "11:00" }, DI = "2027-01-12", DO = "2027-01-14";
const wish = (text: string) => mealWish(text, now);

describe("was jemand übers Essen tippt", () => {
  it.each([["Was gibt es heute?", now.day], ["was gibt's morgen", DI], ["Was essen wir am Donnerstag?", DO], ["Was kochen wir heute Abend?", now.day], ["Was gibt es heute zu essen?", now.day], ["Was gibt es?", now.day]])("„%s“ ist eine Frage nach dem Plan", (text, day) => expect(wish(text)).toEqual({ kind: "frage", day }));
  it.each([["Morgen Lasagne", DI, "Lasagne"], ["heute Schupfnudeln mit Sauerkraut", now.day, "Schupfnudeln mit Sauerkraut"], ["Am Donnerstag gibt es Omas Auflaufdings", DO, "Omas Auflaufdings"], ["Heute essen wir Pizza", now.day, "Pizza"], ["Donnerstag Schupfnudeln", DO, "Schupfnudeln"], ["Heute Abend Pizza", now.day, "Pizza"], ["Donnerstagabend gibt es Suppe", DO, "Suppe"], ["morgen gibt es essen gehen", DI, "Essen gehen"]])(
    "„%s“ trägt ein", (text, day, title) => expect(wish(text)).toEqual({ kind: "setzen", day, title, double: false }));
  it("kocht auf Wunsch gleich für zwei Tage und kennt Reste", () => {
    expect(wish("Morgen Lasagne für zwei Tage")).toEqual({ kind: "setzen", day: DI, title: "Lasagne", double: true });
    expect(wish("Morgen Reste")).toEqual({ kind: "reste", day: DI });
    expect(wish("Heute gibt es Reste von gestern")).toEqual({ kind: "reste", day: now.day });
  });
  it.each([["Wir essen keine Pilze", ["Pilze"], false], ["Ich mag keinen Fisch.", ["Fisch"], false], ["Pilze mögen wir nicht", ["Pilze"], false], ["wir essen kein Fleisch und keine Meeresfrüchte", ["Fleisch", "Meeresfrüchte"], false], ["Nüsse vertragen wir nicht", ["Nüsse"], true], ["Ich vertrage keine Milch", ["Milch"], true], ["Nie wieder Milchreis mehr", ["Milchreis"], false]])(
    "„%s“ merkt er sich", (text, names, strict) => expect(wish(text)).toEqual({ kind: "nicht", names, strict }));
  it.each([["Wir essen wieder Pilze", ["Pilze"]], ["Pilze mögen wir doch", ["Pilze"]], ["Fisch geht wieder", ["Fisch"]]])("„%s“ nimmt es zurück", (text, names) => expect(wish(text)).toEqual({ kind: "wieder", names }));
  it.each(["Essensplan", "Zeig mir den Essensplan", "Was sollen wir kochen?", "Was essen wir diese Woche?"])("„%s“ zeigt den Plan", (text) => expect(wish(text)).toEqual({ kind: "plan", view: "woche" }));
  it.each(["Was essen wir nicht?", "Was vertragen wir nicht", "Essen wir nicht"])("„%s“ zeigt, was nicht auf den Tisch kommt", (text) => expect(wish(text)).toEqual({ kind: "plan", view: "nicht" }));
  it.each(["Morgen Arzt", "Morgen um 11 Arzt anrufen", "Müll rausbringen", "Pizza bestellen", "morgen Pizza bestellen", "morgen Brot kaufen", "Lasagne", "Was steht heute an?", "Was gibt es Neues?", "Was gibt es heute Neues?", "Morgen um 12 Burger", "Heute Kuchen backen", "Was ist in Lasagne?", "Kannst du mir helfen?", "In drei Wochen Lasagne", "Salat waschen", "Ich habe keine Zeit", "Ich mag keine Montage", "Wir mögen keine Hunde", "Wir brauchen keine Milch"])(
    "„%s“ ist etwas anderes", (text) => expect(wish(text)).toBeNull());
});
