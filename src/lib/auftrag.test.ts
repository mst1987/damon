import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import * as aufgaben from "@/lib/aufgaben";
import { carryOut, parseCall } from "@/lib/auftrag";
import { openDatabase } from "@/lib/db";
import { addDays, nowLocal } from "@/lib/zeit";
import type { Call, Said } from "@/wohnung/vertrag";

const { day: TODAY } = nowLocal();
const TOMORROW = addDays(TODAY, 1);

/** Was beim Haushaltshilfer ankommt. Sein Verhalten prüft `handeln.test.ts`, hier zählt nur der Weg dorthin. */
let sent: string[];
const wares = [{ id: "m", name: "Milch", menge: "2 l", kategorie: "Kühlregal" }];
const cart = [{ id: "k", name: "Kaffee", menge: null, kategorie: "Sonstiges" }];

beforeEach(() => {
  sent = [];
  vi.stubEnv("HAUSHALT_URL", "https://haushalt.example");
  vi.stubEnv("HAUSHALT_SECRET", "geheim");
  vi.stubGlobal("fetch", vi.fn(async (input: string, init: RequestInit = {}) => {
    const path = input.split("/api/damon/")[1];
    if (path === "heute") {
      return Response.json({ tag: TODAY, aufgaben: [{ id: "t", titel: "Müll", faellig: TODAY, uhrzeit: null, wiederkehrend: false }], einkauf: wares, imWagen: cart });
    }
    sent.push(`${init.method} ${path} ${init.body ?? ""}`.trim());
    return Response.json(path === "einkauf" && init.method === "POST" ? { hinzugefuegt: ["Eier"], schonDa: [] } : { vorher: `${TODAY}T11:00:00.000Z` });
  }));
  (globalThis as { damonDb?: unknown }).damonDb = openDatabase(":memory:");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const add = (title = "Steuer", day: string | null = TODAY, time: string | null = null) => aufgaben.createTask({ title, day, time });
const open = () => aufgaben.openTasks(TODAY).map(({ title }) => title);
/** So wie im Browser: Die Antwort kommt als JSON an, und ihr Knopf schickt genau das zurück. */
const press = (said: Said, label: RegExp) => {
  const reply = (JSON.parse(JSON.stringify(said)) as Said).replies!.find((entry) => label.test(entry.label))!;
  return carryOut("call" in reply ? reply.call : null);
};
const back = (said: Said) => carryOut({ do: "undo", undo: said.undo });

describe("parseCall", () => {
  it("nimmt an, was der Vertrag kennt", () => {
    const calls: Call[] = [
      { do: "complete", id: "damon:1" }, { do: "later", id: "damon:1", minutes: 30 }, { do: "schedule", id: "damon:1", time: "18:00" },
      { do: "move", id: "damon:1", day: TOMORROW }, { do: "area", id: "damon:1", area: "work" }, { do: "write", room: "kueche", text: "Milch" }, { do: "write", room: "arbeit", text: "Arzt", day: TOMORROW },
      { do: "routine", fields: { title: "Lesen", days: "12", time: null } }, { do: "routine", fields: { title: "Lesen", days: "12", time: null }, area: "hobby" }, { do: "cart", id: "ware:1", cart: true }, { do: "clearCart" },
      { do: "suggestion", key: "einkaufen", yes: true, time: "16:00" }, { do: "idea", id: 3, yes: false }, { do: "closeDay", closed: true },
      { do: "undo", undo: { was: "aufgabe-weg", id: "1" } },
    ];
    for (const call of calls) expect(parseCall(JSON.parse(JSON.stringify(call)))).toEqual(call);
  });

  it("weist alles andere ab, statt es weiterzureichen", () => {
    for (const value of [
      null, 7, "complete", [], {}, { do: "löschen" }, { do: "complete" }, { do: "complete", id: 5 }, { do: "complete", id: "" }, { do: "complete", id: "x".repeat(201) },
      { do: "area", id: "damon:1" }, { do: "area", id: "damon:1", area: "garten" }, { do: "later", id: "damon:1", minutes: "30" }, { do: "later", id: "damon:1", minutes: NaN }, { do: "schedule", id: "damon:1", time: "25:00" },
      { do: "move", id: "damon:1", day: "2027-02-30" }, { do: "write", room: "keller", text: "x" }, { do: "write", room: "heute", text: " " },
      { do: "write", room: "heute", text: "x", day: "morgen" }, { do: "write", room: "heute", text: "x".repeat(2001) }, { do: "cart", id: "ware:1" },
      { do: "suggestion", key: "a", yes: "ja" }, { do: "idea", id: 1.5, yes: true }, { do: "closeDay" }, { do: "undo", undo: { was: "alles" } },
    ]) expect(parseCall(value)).toBeNull();
    expect(parseCall({ do: "later", id: "damon:1", minutes: 99999 })).toMatchObject({ minutes: 600 });
  });
});

describe("Löschen", () => {
  it("fragt erst, und nur das Ja der Rückfrage löscht", async () => {
    const id = `damon:${add()}`;
    for (let turn = 0; turn < 2; turn += 1) {
      const asked = await carryOut({ do: "remove", id });
      expect(asked).toMatchObject({ ok: true, text: "Soll „Steuer“ wirklich weg?", replies: [{ label: "Ja, streichen" }, { close: true }] });
      expect(asked.undo).toBeUndefined();
      expect(open()).toEqual(["Steuer"]);
    }
    const gone = await press(await carryOut({ do: "remove", id }), /^Ja/);
    expect(gone).toMatchObject({ ok: true, text: "„Steuer“ gestrichen." });
    expect(open()).toEqual([]);
    await back(gone);
    expect(open()).toEqual(["Steuer"]);
  });

  it("gilt für Waren, Haushalt und Routinen genauso", async () => {
    aufgaben.createRoutine({ title: "Lesen", days: "1234567", time: null }, TODAY);
    const [{ id }] = aufgaben.listRoutines();
    for (const [slip, text] of [["ware:m", "Milch entfernt."], ["haushalt:t", "„Müll“ gestrichen."], [`routine:${id}`, "Routine „Lesen“ beendet."]]) {
      const asked = await carryOut({ do: "remove", id: slip });
      expect(asked.replies).toHaveLength(2);
      expect(sent).toEqual([]);
      const gone = await press(asked, /^Ja/);
      expect(gone.text).toBe(text);
      expect(gone.undo).toBeDefined();
      sent = [];
    }
    expect(aufgaben.listRoutines()).toEqual([]);
  });

  it("fragt nicht nach etwas, das es nicht mehr gibt", async () => {
    for (const id of ["damon:fremd", "ware:fremd", "haushalt:fremd", "routine:fremd"]) {
      expect(await carryOut({ do: "remove", id })).toMatchObject({ ok: false });
    }
  });
});

describe("Schreiben", () => {
  it("macht in der Küche einen Einkauf daraus", async () => {
    const said = await carryOut({ do: "write", room: "kueche", text: "6 Eier" });
    expect(sent).toEqual(['POST einkauf {"artikel":[{"name":"Eier","menge":"6"}]}']);
    expect(said).toMatchObject({ ok: true, text: "Notiert: 6 Eier auf der Liste.", undo: { was: "artikel-weg", names: ["Eier"] } });
  });

  it("macht sonst eine Aufgabe daraus und sagt, wo sie steht", async () => {
    const said = await carryOut({ do: "write", room: "heute", text: "morgen um 11 Arzt anrufen" });
    expect(said.text).toBe("„Arzt anrufen“ steht jetzt für morgen um 11:00 im Plan.");
    expect(aufgaben.upcomingTasks(TODAY)).toMatchObject([{ title: "Arzt anrufen", day: TOMORROW, time: "11:00" }]);
    await back(said);
    expect(aufgaben.upcomingTasks(TODAY)).toEqual([]);
    expect((await carryOut({ do: "write", room: "gaming", text: "  Zocken " })).text).toBe("„Zocken“ steht jetzt für heute im Plan.");
  });

  it("nimmt den Tag vom Zettel, wenn im Satz keiner steht", async () => {
    const day = addDays(TODAY, 9);
    for (const text of ["Zahnarzt", "Kino um 20 Uhr", "morgen Brief einwerfen"]) await carryOut({ do: "write", room: "arbeit", text, day });
    expect(aufgaben.upcomingTasks(TODAY).map(({ title, day: on, time }) => [title, on, time])).toEqual([
      ["Brief einwerfen", TOMORROW, null], ["Kino", day, "20:00"], ["Zahnarzt", day, null],
    ]);
    expect(await carryOut({ do: "write", room: "arbeit", text: "Zu spät", day: addDays(TODAY, -1) })).toMatchObject({ ok: false });
    expect(await carryOut({ do: "write", room: "heute", text: "morgen" })).toMatchObject({ ok: false });
  });
});

describe("Der Bereich", () => {
  const areas = () => aufgaben.openTasks(TODAY).map(({ title, area }) => [title, area]);
  it("kommt vom Zimmer, in dem man schreibt; sonst wird vermutet", async () => {
    await carryOut({ do: "write", room: "arbeit", text: "Zahnarzt heute" });
    await carryOut({ do: "write", room: "gaming", text: "Keller heute" });
    await carryOut({ do: "write", room: "heute", text: "Lampe heute" });
    expect(areas()).toEqual(expect.arrayContaining([["Zahnarzt", "work"], ["Keller", "hobby"], ["Lampe", undefined]]));
  });
  it("lässt sich am Zettel umstellen, auch an dem einer Routine, und zurücknehmen", async () => {
    const id = add("Angebot"), said = await carryOut({ do: "area", id: `damon:${id}`, area: "work" });
    expect(said).toMatchObject({ ok: true, text: "„Angebot“ gehört jetzt zur Arbeit." });
    expect(areas()).toEqual([["Angebot", "work"]]);
    await back(said);
    expect(areas()).toEqual([["Angebot", undefined]]);
    await carryOut({ do: "routine", fields: { title: "Lesen", days: "1234567", time: null }, area: "hobby" });
    const [routine] = aufgaben.listRoutines();
    expect(routine.area).toBe("hobby");
    await carryOut({ do: "area", id: `routine:${routine.id}`, area: "home" });
    expect(aufgaben.listRoutines()[0].area).toBe("home");
    expect(await carryOut({ do: "area", id: "haushalt:t", area: "work" })).toMatchObject({ ok: false });
  });
});

describe("Zettel", () => {
  it("abhaken, wieder öffnen, verschieben und auslassen", async () => {
    const id = `damon:${add()}`;
    expect((await carryOut({ do: "complete", id })).text).toBe("„Steuer“ geschafft.");
    expect((await carryOut({ do: "reopen", id })).text).toBe("Wieder offen.");
    expect((await carryOut({ do: "move", id, day: TOMORROW })).text).toBe("Gut, „Steuer“ auf morgen.");
    expect((await carryOut({ do: "schedule", id, time: "23:00" })).text).toBe("Gut, „Steuer“ heute um 23:00.");
    expect(await carryOut({ do: "move", id, day: addDays(TODAY, -2) })).toMatchObject({ ok: false });
    expect(await carryOut({ do: "complete", id: "garage:1" })).toMatchObject({ ok: false });
  });

  it("einer Routine meinen den Eintrag von heute", async () => {
    aufgaben.createRoutine({ title: "Lesen", days: "1234567", time: null }, TODAY);
    const id = `routine:${aufgaben.listRoutines()[0].id}`;
    await carryOut({ do: "complete", id });
    expect(aufgaben.doneTasks(TODAY)).toMatchObject([{ title: "Lesen", routine: true }]);
    await carryOut({ do: "reopen", id });
    expect(open()).toEqual(["Lesen"]);
    await carryOut({ do: "skip", id });
    expect(await carryOut({ do: "complete", id })).toMatchObject({ ok: false, text: "Die Routine ist heute nicht dran." });
  });

  it("einer Ware wandern in den Wagen und zurück", async () => {
    expect((await carryOut({ do: "complete", id: "ware:m" })).text).toBe("Milch im Wagen.");
    expect((await carryOut({ do: "cart", id: "ware:k", cart: false })).text).toBe("Kaffee zurück auf der Liste.");
    expect(sent).toEqual(['PATCH einkauf/m {"imWagen":true}', 'PATCH einkauf/k {"imWagen":false}']);
    expect(await carryOut({ do: "skip", id: "ware:m" })).toMatchObject({ ok: false });
  });

  it("aus dem Haushalt lassen sich nur auf morgen legen, und genau das bietet er dann an", async () => {
    const said = await carryOut({ do: "move", id: "haushalt:t", day: addDays(TODAY, 4) });
    expect(said).toMatchObject({ ok: false, replies: [{ label: "Auf morgen" }, { close: true }] });
    expect((await press(said, /morgen/)).text).toBe("Gut, „Müll“ auf morgen.");
  });
});

it("Feierabend, Routine anlegen und Unsinn", async () => {
  expect((await carryOut({ do: "closeDay", closed: true })).text).toBe("Schönen Feierabend.");
  expect(aufgaben.isClosed(TODAY)).toBe(true);
  expect((await carryOut({ do: "routine", fields: { title: "Lesen", days: "12", time: null } })).text).toBe("Neue Routine: Lesen.");
  expect(await carryOut({ do: "routine", fields: { title: "Lesen", days: "" } })).toMatchObject({ ok: false, text: "Bitte mindestens einen Wochentag wählen." });
  expect(await carryOut({ do: "routine" })).toMatchObject({ ok: false });
  expect(await carryOut("alles löschen")).toEqual({ ok: false, text: "Das habe ich nicht verstanden." });
});
