import { describe, expect, it } from "vitest";

import { adviceFor, awayPiles, backNow, deskPiles, factOf, familyQuestion, fateOf, greeting, hasGap, inOrder, isUrgent, laterChoices, laterFor, marked, onDesk, opens, secondsLeft, shortDay, stays, whenWords } from "@/components/post-ablauf";
import type { PostCard, PostState } from "@/lib/post";
import { parseUndo } from "@/lib/zurueck";

/** Ein Mittwoch. Alle Namen sind erfunden. */
const now = { day: "2027-01-13", time: "09:00" };
const card = (more: Partial<PostCard> = {}): PostCard => ({
  id: "1", boxId: "b", from: { name: "Mika Sand", address: "mika.sand@nachbarn.example" }, subject: "Leiter", excerpt: "", day: now.day, time: "08:12", folder: "lesen", reason: "", byHand: false, seen: false, answered: false,
  shield: null, warning: null, amount: null, due: null, appointment: null, attachments: 0, hasDraft: false, hasTask: false, until: null, state: "da", ...more,
});
const names = (cards: readonly PostCard[]) => cards.map(({ id }) => id).join("");

describe("Damons Rat", () => {
  it("legt ohne Zutun nie eine Aufgabe oder Antwort an: Sie gehen nur auf", () => {
    expect(adviceFor(card({ folder: "erledigen", due: "2027-01-20" }), now).deed).toBe("aufgabe");
    expect(adviceFor(card({ folder: "antworten" }), now).deed).toBe("antwort");
    expect((["aufgabe", "antwort", "lesen"] as const).every(opens)).toBe(true);
    expect((["spaeter", "erledigt", "papierkorb"] as const).some(opens)).toBe(false);
  });

  it("wirft Ungelesenes nur weg, wenn es Werbung ist oder nur kurz gilt", () => {
    expect(adviceFor(card({ folder: "werbung" }), now).deed).toBe("papierkorb");
    expect(adviceFor(card({ shield: { kind: "code", reason: "" } }), now).deed).toBe("papierkorb");
    expect(adviceFor(card({ folder: "wichtig" }), now).deed).toBe("lesen");
    expect(adviceFor(card({ folder: "wichtig", seen: true }), now).deed).toBe("erledigt");
  });

  it("will Verdächtiges erst angesehen haben", () => {
    expect(adviceFor(card({ warning: "Name und Adresse passen nicht zusammen." }), now).deed).toBe("lesen");
    expect(adviceFor(card({ warning: "Name und Adresse passen nicht zusammen.", seen: true }), now).deed).toBe("papierkorb");
  });

  it("schlägt nichts zweimal vor", () => {
    expect(adviceFor(card({ folder: "erledigen", hasTask: true }), now)).toEqual({ deed: "erledigt", words: "Aufgabe steht schon" });
    expect(adviceFor(card({ folder: "antworten", answered: true }), now).deed).toBe("erledigt");
  });
});

it("legt Eiliges nach vorn, dann Fach für Fach", () => {
  const cards = [card({ id: "a", folder: "werbung" }), card({ id: "b", folder: "antworten" }), card({ id: "c", folder: "erledigen", due: "2027-01-14" }), card({ id: "d", folder: "wichtig" }), card({ id: "e", folder: "wichtig", appointment: { day: "2027-01-13", time: null } }), card({ id: "f", folder: "antworten" })];
  expect(names(inOrder(cards, now))).toBe("ecdbfa");
  expect(isUrgent(card({ due: "2027-01-12" }), now)).toBe(false);
  expect(isUrgent(card({ due: "2027-01-13", hasTask: true }), now)).toBe(false);
});

it("nennt die eine Angabe, auf die es ankommt", () => {
  expect(factOf(card({ appointment: { day: "2027-01-14", time: "10:00" } }), now)).toEqual({ strong: "morgen", rest: "10 Uhr" });
  expect(factOf(card({ due: "2027-01-22", amount: "128,40 €" }), now)).toEqual({ strong: "Fr 22.", rest: "fällig, 128,40 €" });
  expect(factOf(card({ attachments: 2 }), now).rest).toBe("2 Anhänge");
  expect(factOf(card(), now).rest).toBe("8:12 Uhr");
  expect(shortDay("2027-01-13", now)).toBe("heute");
});

describe("Die Stösse im Ständer", () => {
  const seen = (piles: ReturnType<typeof deskPiles>) => piles.map(({ name, slips }) => [name, names(slips.map(({ card: one }) => one))]);
  it("legen Eiliges nach vorn, egal aus welchem Fach, und lassen Leeres weg", () => {
    const desk = [card({ id: "a", folder: "lesen", due: now.day }), card({ id: "b", folder: "wichtig" }), card({ id: "c", folder: "antworten" }), card({ id: "d" }), card({ id: "e", folder: "werbung" }), card({ id: "f", folder: "erledigen", due: "2027-02-20" })];
    expect(seen(deskPiles(desk, now))).toEqual([["Eilig", "a"], ["Zu tun", "bcf"], ["Lesen", "d"], ["Werbung", "e"]]);
    expect(seen(deskPiles([desk[3]], now))).toEqual([["Lesen", "d"]]);
  });
  it("trennen in der Ablage, was wiederkommt, was fertig ist und was weg soll", () => {
    expect(seen(awayPiles([card({ id: "a", state: "archiv" }), card({ id: "b", until: "2027-01-14T08:00" }), card({ id: "c", state: "papierkorb" })]))).toEqual([["Später", "b"], ["Erledigt", "a"], ["Papierkorb", "c"]]);
  });
});

describe("Später", () => {
  it("kommt vor der Frist wieder, Lesestoff am Samstag", () => {
    expect(laterFor(card(), now)).toEqual({ day: "2027-01-16", time: "09:00" });
    expect(laterFor(card({ folder: "erledigen", due: "2027-01-13" }), now)).toEqual({ day: "2027-01-13", time: "18:00" });
    expect(laterFor(card({ folder: "wichtig" }), now)).toEqual({ day: "2027-01-14", time: "07:00" });
    expect(laterFor(card(), { day: "2027-01-16", time: "09:00" })).toEqual({ day: "2027-01-17", time: "07:00" });
  });

  it("bietet nichts an, was schon vorbei ist oder doppelt dasteht", () => {
    for (const day of ["11", "12", "13", "14", "15", "16", "17"]) for (const time of ["00:05", "12:00", "16:59", "17:00", "23:59"]) {
      const at = { day: `2027-01-${day}`, time };
      const choices = laterChoices(at).map(({ when }) => `${when.day} ${when.time}`);
      expect(new Set(choices).size).toBe(choices.length);
      expect(choices.every((one) => one > `${at.day} ${at.time}`)).toBe(true);
    }
  });

  it("sagt es in Worten", () => {
    expect(whenWords({ day: "2027-01-14", time: "07:00" }, now)).toBe("morgen um 7 Uhr");
    expect(whenWords({ day: "2027-01-16", time: "09:30" }, now)).toBe("am Samstag um 9:30 Uhr");
    expect(whenWords({ day: "2027-01-25", time: "07:00" }, now)).toBe("am Montag, 25. Januar, um 7 Uhr");
  });

  it("holt es mit einem Weg zurück, den der Server annimmt", () => {
    expect(parseUndo(backNow(card({ until: "2027-01-16 09:00", byHand: true, folder: "wichtig" })))).toEqual({ was: "post", id: "1", folder: "wichtig", until: null, off: [], on: [] });
    expect(fateOf(card({ until: "2027-01-16 09:00" }), now)).toBe("kommt am Samstag um 9 Uhr");
    expect(fateOf(card({ state: "archiv", hasTask: true }), now)).toBe("jetzt eine Aufgabe");
  });
});

it("begrüßt ohne Absender und ohne Betreff", () => {
  const two = [card(), card({ id: "2", due: "2027-01-13" })];
  expect(greeting(two, now)).toBe("Guten Morgen. Zwei Briefe liegen hier für dich. Einer ist eilig, der liegt vorn.");
  expect(greeting([card()], { ...now, time: "19:00" })).toBe("Guten Abend. Ein Brief liegt hier für dich.");
  expect(greeting(two, now)).not.toMatch(/Mika|Leiter/);
});

describe("Abschicken", () => {
  it("zählt von dreißig herunter, auch wenn die Uhr des Geräts falsch geht", () => {
    expect(secondsLeft(30_000, 0)).toBe(30);
    expect(secondsLeft(30_000, 29_100)).toBe(1);
    expect(secondsLeft(30_000, 90_000)).toBe(0);
    expect(secondsLeft(300_000, 0)).toBe(30);
  });

  it("erkennt die Lücke, die Claude lässt", () => {
    expect(hasGap("Ich komme um […] vorbei.")).toBe(true);
    expect(hasGap("Ich komme um [...] vorbei.")).toBe(true);
    expect(hasGap("Ich komme vorbei …")).toBe(false);
  });

  it("nimmt vom Tisch, was unterwegs ist, und legt es nach einem Fehler wieder hin", () => {
    const state = (out: PostState["outgoing"][number]["state"]): PostState => ({ boxes: [], mails: [card(), card({ id: "2" }), card({ id: "3" })], later: [], recent: [], claude: false, now, family: [], open: [], outgoing: [{ id: "o", mailId: "1", to: "", state: out, sendAt: 0, trouble: null }] });
    expect(names(onDesk(state("wartet"), new Set(["3"])))).toBe("2");
    expect(names(onDesk(state("netz"), new Set()))).toBe("123");
  });
});

it("streicht im Text an, was er erkannt hat, und ändert kein Zeichen daran", () => {
  const facts = { due: "2027-01-22", appointment: { day: "2027-01-14", time: "10:00" }, amount: "1.128,40 €" };
  const text = "Am 14. Januar 2027 um 10:00 Uhr kommen wir. Bitte 1.128,40 € bis 22.01.2027 zahlen, nicht 114. Januar.";
  const parts = marked(text, facts);
  expect(parts.map((part) => part.text).join("")).toBe(text);
  expect(parts.filter(({ mark }) => mark).map((part) => part.text)).toEqual(["14. Januar 2027", "10:00 Uhr", "1.128,40 €", "22.01.2027"]);
  expect(marked("Hallo", { due: null, appointment: null, amount: null })).toEqual([{ text: "Hallo", mark: false }]);
});

it("fragt nach der Familie und nennt immer die Adresse", () => {
  const from = { name: "Jule", address: "jule@privat.example" }, known = [{ address: "ole@privat.example", name: "Ole", mailId: "2" }];
  expect(familyQuestion(undefined, from, known)).toBeNull();
  expect(familyQuestion("jule@privat.example", from, known)).toEqual({ text: "Gehört Jule zur Familie?", who: "Jule", address: "jule@privat.example" });
  // Weitergeleitet: Gefragt wird nach dem, der darin schreibt, nicht nach dem Absender.
  expect(familyQuestion("ole@privat.example", from, known)?.text).toBe("Gehört Ole zur Familie?");
  expect(familyQuestion("wer@privat.example", from, known)).toEqual({ text: "Gehört diese Adresse zur Familie?", who: "wer@privat.example", address: "wer@privat.example" });
  expect(familyQuestion(from.address, { ...from, name: "x".repeat(300) }, known)!.text.length).toBeLessThan(70);
});

it("sagt bei einer Vermutung nicht „nie“", () => {
  expect(stays({ kind: "familie", reason: "Da geht es um Familie." }, " Diesen Brief zeige ich Claude nie.")).toBe("Da geht es um Familie. Diesen Brief zeige ich Claude nie.");
  expect(stays({ kind: "familie", reason: "Da geht es um Familie.", ask: "a@b.example" }, "")).not.toMatch(/nie/);
});
