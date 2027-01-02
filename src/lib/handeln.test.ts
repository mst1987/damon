import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import * as aufgaben from "@/lib/aufgaben";
import { openDatabase } from "@/lib/db";
import * as handeln from "@/lib/handeln";
import type { Outcome } from "@/lib/handeln";
import { addDays, nowLocal } from "@/lib/zeit";

const { day: TODAY } = nowLocal();
const TOMORROW = addDays(TODAY, 1);

type Item = { id: string; name: string; menge: string | null; done: boolean };
let items: Item[];
let task: { faellig: string; offen: boolean };
let down: boolean;

/** Ein Haushaltshilfer im Kleinen, mit denselben Wegen wie der echte. */
async function household(input: string | URL | Request, init: RequestInit = {}): Promise<Response> {
  if (down) throw new Error("kein Netz");
  const [, path] = String(input).split("/api/damon/");
  const body: unknown = init.body ? JSON.parse(String(init.body)) : {};
  const id = decodeURIComponent(path.split("/")[1] ?? "");
  const key = `${init.method} ${path.split("/")[0]}${id ? "/id" : ""}${path.split("/")[2] ? "/erledigt" : ""}`;
  const missing = Response.json({}, { status: 404 });
  const view = ({ id: itemId, name, menge }: Item) => ({ id: itemId, name, menge, kategorie: "Sonstiges" });
  switch (key) {
    case "GET heute":
      return Response.json({
        tag: TODAY,
        aufgaben: task.offen && task.faellig <= TODAY ? [{ id: "t", titel: "Müll", faellig: task.faellig, uhrzeit: null, wiederkehrend: true }] : [],
        erledigt: task.offen ? [] : [{ id: "t", titel: "Müll", uhrzeit: null, wiederkehrend: true }],
        einkauf: items.filter(({ done }) => !done).map(view),
        imWagen: items.filter(({ done }) => done).map(view),
        essen: null,
      });
    case "POST aufgaben/id/erledigt":
      task.offen = false;
      return Response.json({});
    case "PATCH aufgaben/id": {
      const vorher = `${task.faellig}T11:00:00.000Z`;
      const { aktion, faellig } = body as { aktion: string; faellig?: string };
      if (aktion === "oeffnen") task.offen = true;
      else task.faellig = aktion === "zurueck" ? faellig!.slice(0, 10) : TOMORROW;
      return Response.json({ vorher });
    }
    case "POST einkauf": {
      const artikel = (body as { artikel: { name: string; menge?: string }[] }).artikel;
      const known = (name: string) => items.some((entry) => !entry.done && entry.name.toLowerCase() === name.toLowerCase());
      const [neu, schonDa] = [artikel.filter(({ name }) => !known(name)), artikel.filter(({ name }) => known(name))];
      items.push(...neu.map(({ name, menge }) => ({ id: `n${items.length}${name}`, name, menge: menge ?? null, done: false })));
      return Response.json({ hinzugefuegt: neu.map(({ name }) => name), schonDa: schonDa.map(({ name }) => name) });
    }
    case "PATCH einkauf/id": {
      const item = items.find((entry) => entry.id === id);
      if (!item) return missing;
      item.done = (body as { imWagen: boolean }).imWagen;
      return Response.json(view(item));
    }
    case "DELETE einkauf/id":
      if (!items.some((entry) => entry.id === id)) return missing;
      items = items.filter((entry) => entry.id !== id);
      return Response.json({});
    case "DELETE einkauf":
      items = items.filter(({ done }) => !done);
      return Response.json({});
    default:
      return missing;
  }
}

const list = () => items.filter(({ done }) => !done).map(({ name }) => name);
const cart = () => items.filter(({ done }) => done).map(({ name }) => name);
const good = (outcome: Outcome) => {
  if (!outcome.ok) throw new Error(outcome.error);
  return outcome;
};
const back = async (outcome: Outcome) => good(await handeln.takeBack(good(outcome).undo!));

beforeEach(() => {
  vi.stubEnv("HAUSHALT_URL", "https://haushalt.example");
  vi.stubEnv("HAUSHALT_SECRET", "geheim");
  vi.stubGlobal("fetch", vi.fn(household));
  (globalThis as { damonDb?: unknown }).damonDb = openDatabase(":memory:");
  down = false;
  task = { faellig: TODAY, offen: true };
  items = [
    { id: "m", name: "Milch", menge: "2 l", done: false },
    { id: "b", name: "Brot", menge: null, done: false },
    { id: "k", name: "Kaffee", menge: null, done: true },
  ];
});
afterEach(() => vi.unstubAllGlobals());

describe("Einkaufsliste", () => {
  it("entfernt Artikel und legt sie mit Menge zurück", async () => {
    const outcome = await handeln.removeArticles(["m"]);
    expect(good(outcome).text).toBe("Milch entfernt");
    expect(list()).toEqual(["Brot"]);
    await back(outcome);
    expect(items.find(({ name }) => name === "Milch")).toMatchObject({ menge: "2 l", done: false });
  });

  it("legt in den Wagen und wieder zurück", async () => {
    const outcome = await handeln.moveArticles(["m", "b"], true);
    expect(good(outcome).text).toBe("Milch und Brot im Wagen");
    expect(cart()).toEqual(["Milch", "Brot", "Kaffee"]);
    await back(outcome);
    expect(cart()).toEqual(["Kaffee"]);
  });

  it("räumt den Wagen aus und füllt ihn beim Zurücknehmen wieder", async () => {
    const outcome = await handeln.clearCart();
    expect(good(outcome).text).toBe("Kaffee eingekauft");
    expect(items).toHaveLength(2);
    await back(outcome);
    expect(cart()).toEqual(["Kaffee"]);
    expect((await handeln.clearCart()).ok).toBe(true);
    expect((await handeln.clearCart()).ok).toBe(false);
  });

  it("nimmt beim Zurücknehmen nur weg, was neu war", async () => {
    const outcome = await handeln.addArticles([{ name: "milch", amount: null }, { name: "Eier", amount: "6" }]);
    expect(good(outcome).text).toBe("6 Eier auf der Liste");
    await back(outcome);
    expect(list()).toEqual(["Milch", "Brot"]);
    expect(good(await handeln.addArticles([{ name: "Brot", amount: null }])).text).toBe("Brot steht schon drauf");
  });

  it("sagt, wenn etwas fehlt oder der Haushaltshilfer nicht antwortet", async () => {
    expect((await handeln.removeArticles(["fremd"])).ok).toBe(false);
    down = true;
    expect((await handeln.removeArticles(["m"])).ok).toBe(false);
    expect((await handeln.addArticles([{ name: "Eier", amount: null }])).ok).toBe(false);
  });
});

describe("Haushaltsaufgaben", () => {
  it("abhaken und wieder öffnen", async () => {
    const outcome = await handeln.complete("haushalt", "t");
    expect(task.offen).toBe(false);
    await back(outcome);
    expect(task.offen).toBe(true);
  });

  it("auf morgen oder auslassen, und zurück", async () => {
    for (const step of [() => handeln.move("haushalt", "t", TOMORROW), () => handeln.skip("haushalt", "t")]) {
      const outcome = await step();
      expect(task.faellig).toBe(TOMORROW);
      await back(outcome);
      expect(task.faellig).toBe(TODAY);
    }
    expect((await handeln.move("haushalt", "t", addDays(TODAY, 5))).ok).toBe(false);
  });

  it("bekommen eine Uhrzeit nur bei Damon", async () => {
    const outcome = await handeln.schedule("haushalt", "t", "17:00");
    expect(aufgaben.householdMarks(TODAY).get("t")?.time).toBe("17:00");
    await back(outcome);
    expect(aufgaben.householdMarks(TODAY).get("t")?.time).toBeNull();
  });
});

describe("Eigene Aufgaben", () => {
  const add = (time: string | null = "09:00") => aufgaben.createTask({ title: "Steuer", day: TODAY, time });
  const now = () => aufgaben.openTasks(TODAY).map(({ title, time }) => [title, time]);

  it("kommen nach jedem Schritt so zurück, wie sie waren", async () => {
    const id = add();
    const steps: (() => Outcome | Promise<Outcome>)[] = [
      () => handeln.complete("damon", id),
      () => handeln.skip("damon", id),
      () => handeln.move("damon", id, TOMORROW),
      () => handeln.schedule("damon", id, "23:00"),
      () => handeln.edit(id, { title: "Anders", day: null, time: null }),
    ];
    for (const step of steps) {
      const outcome = await step();
      expect(now()).not.toEqual([["Steuer", "09:00"]]);
      await back(outcome);
      expect(now()).toEqual([["Steuer", "09:00"]]);
    }
  });

  it("Angelegtes verschwindet wieder", async () => {
    await back(handeln.create({ title: "Neu", day: TODAY, time: null }));
    expect(now()).toEqual([]);
  });

  it("Unbekanntes ergibt eine Meldung statt eines Absturzes", async () => {
    expect((await handeln.complete("damon", "fremd")).ok).toBe(false);
    expect((await handeln.move("damon", "fremd", TOMORROW)).ok).toBe(false);
  });
});

describe("Routinen", () => {
  it("beenden und fortsetzen, der Eintrag von heute kommt mit", async () => {
    handeln.startRoutine({ title: "Lesen", days: "1234567", time: null });
    const [{ id }] = aufgaben.listRoutines();
    const outcome = handeln.endRoutine(id);
    expect(aufgaben.openTasks(TODAY)).toEqual([]);
    await back(outcome);
    expect(aufgaben.openTasks(TODAY)).toMatchObject([{ title: "Lesen", routine: true }]);
  });
});

describe("Wozu etwas gehört", () => {
  it("lässt sich umstellen und zurücknehmen, auch zurück zur Vermutung", async () => {
    const id = aufgaben.createTask({ title: "Angebot prüfen", day: TODAY, time: null });
    const said = handeln.belong("damon", id, "work");
    expect(said).toMatchObject({ ok: true, text: "„Angebot prüfen“ gehört jetzt zur Arbeit", undo: { was: "bereich", of: "task", id, area: null } });
    expect(aufgaben.taskById(id)).toMatchObject({ area: "work" });
    await handeln.takeBack(said.ok ? said.undo! : null!);
    expect(aufgaben.taskById(id)).not.toHaveProperty("area");
  });
  it("gilt bei einer Routine für alle ihre Tage, auch wenn man den von heute umstellt", () => {
    aufgaben.createRoutine({ title: "Dehnen", days: "1234567", time: null }, TODAY);
    const [routine] = aufgaben.listRoutines(), [today] = aufgaben.openTasks(TODAY);
    expect(handeln.belong("damon", today.id, "home")).toMatchObject({ ok: true, text: "„Dehnen“ gehört jetzt nach Hause", undo: { of: "routine", id: routine.id } });
    expect([aufgaben.listRoutines()[0], aufgaben.openTasks(TODAY)[0]]).toMatchObject([{ area: "home" }, { area: "home" }]);
  });
  it("steht beim Haushalt fest, und was weg ist, lässt sich nicht umstellen", () => {
    expect(handeln.belong("haushalt", "t", "work")).toMatchObject({ ok: false });
    expect(handeln.belong("damon", "fremd", "work")).toMatchObject({ ok: false });
  });
});
