import type { DatabaseSync } from "node:sqlite";

import { beforeEach, describe, expect, it, vi } from "vitest";

import { openDatabase } from "@/lib/db";
import { PROJECT_IDS, projectIn, PROJECTS } from "@/lib/projekte";
import { PROBE_PER_HOUR, probeMessenger, type Letter, type Messenger, type News, type Sent } from "@/lib/ticket-bote";
import { accept, answer, change, discard, loadBoard, recall, release, rest, restore, retry, rework, SECOND_THOUGHTS_MS, tend, undo, write } from "@/lib/tickets";
import { ageText, canUndo, checkTicket, countTickets, draftFrom, inOrder, linesOf, MAX_TITLE, missingFor, readableByAll, stateName, undoDraft, type Ticket, type TicketFields, type TicketState } from "@/lib/tickets-regeln";

const MINUTE = 60_000, TOLD = { told: true };
const fields = (more: Partial<TicketFields> = {}): TicketFields => ({ project: "tbc", title: "Aufstellung teilen", what: "Als Bild.", done: ["Alle Namen sind zu lesen"], size: "klein", ...more });

describe("aufschreiben", () => {
  it("macht aus einem Satz Titel und Text", () => {
    expect(draftFrom("Damon, im Kalender fehlt die Absage")).toEqual({ project: "event", title: "Im Kalender fehlt die Absage", what: "Im Kalender fehlt die Absage.", done: [], size: "klein" });
    expect(draftFrom("die Rangliste lädt zu langsam. Am Handy dauert es zehn Sekunden.")).toMatchObject({ project: "tbc", title: "Die Rangliste lädt zu langsam", what: "Die Rangliste lädt zu langsam. Am Handy dauert es zehn Sekunden." });
    expect(draftFrom("  ")).toBeNull();
    expect(draftFrom("Damon,  ")).not.toMatchObject({ title: "" });
  });
  it("kürzt lange Titel nach einem ganzen Wort und behält den ganzen Text", () => {
    const said = "Beim Anlegen eines neuen Eintrags soll das Feld für den Ort schon ausgefüllt sein, wenn es der gleiche ist";
    const draft = draftFrom(said)!;
    expect(draft.title).toBe("Beim Anlegen eines neuen Eintrags soll das Feld für den Ort schon …");
    expect(draft.what).toBe(`${said}.`);
  });
  it("erkennt das Projekt und rät nicht, wenn zwei passen oder keines", () => {
    expect(projectIn("Nach dem Raid fehlt die Beute")).toBe("tbc");
    expect(projectIn("Der Einkaufszettel soll größer sein")).toBe("damon");
    expect(projectIn("Der Boss kommt nicht in den Kalender")).toBeNull();
    expect(projectIn("Der Knopf ist zu klein")).toBeNull();
    expect(projectIn("Das ist simpel")).toBeNull();
  });
  it("liest die Punkte zeilenweise, ohne Striche, Nummern und Doppeltes", () => {
    expect(linesOf("- der Knopf ist da\n2) er geht\n\n• der Knopf ist da")).toEqual(["Der Knopf ist da", "Er geht"]);
  });
  it("prüft, was aus dem Formular kommt", () => {
    expect(checkTicket(fields({ what: " " }))).toMatchObject({ ok: true, value: { what: "Aufstellung teilen" } });
    expect(checkTicket({ ...fields(), done: "- eins\n- zwei" })).toMatchObject({ ok: true, value: { done: ["Eins", "Zwei"] } });
    for (const wrong of [{ title: "" }, { title: "x".repeat(91) }, { what: "x".repeat(1501) }, { done: Array.from({ length: 9 }, (_, n) => `Punkt ${n}`) }, { project: "toString" }, { size: "riesig" }]) expect(checkTicket({ ...fields(), ...wrong }).ok, JSON.stringify(wrong).slice(0, 40)).toBe(false);
  });
  it("fragt genau das nach, was fehlt", () => {
    expect(missingFor(fields({ project: null, done: [] }))).toBe("Für welches Projekt ist das?");
    expect(missingFor(fields({ done: [] }))).toBe("Woran sehen wir, dass es fertig ist?");
    expect(missingFor(fields())).toBeNull();
  });
});

describe("ordnen", () => {
  const at = (state: TicketState, since = "2027-01-07 12:00", until: string | null = null) => ({ state, since, until });
  it("was auf den Nutzer wartet, steht vorn, Fertiges hinten", () => {
    const mixed = [at("drin"), at("arbeit"), at("entwurf"), at("gescheitert", "2027-01-07 12:00", "2027-01-14"), at("testen", "2027-01-06 12:00"), at("testen"), at("wartet"), at("frage"), at("uebergabe"), at("haengt")];
    expect(inOrder(mixed, "2027-01-07").map(({ state, since }) => `${state} ${since.slice(8, 10)}`)).toEqual(["haengt 07", "testen 07", "testen 06", "frage 07", "entwurf 07", "uebergabe 07", "arbeit 07", "wartet 07", "gescheitert 07", "drin 07"]);
    expect(countTickets(mixed, "2027-01-07")).toEqual({ yours: 5, away: 3, done: 1 });
    expect(countTickets(mixed, "2027-01-14").yours).toBe(6);
  });
  it("„online“ steht nur da, wo es stimmt", () => {
    const named = (live: boolean) => (["uebergabe", "drin", "haengt"] as const).map((state) => stateName({ state, live }));
    expect(named(true)).toEqual(["geht online", "ist online", "Ging nicht online"]);
    expect(named(false)).toEqual(["wird übernommen", "übernommen", "Nicht übernommen"]);
    expect(PROJECT_IDS.filter((id) => PROJECTS[id].goesOnline)).toEqual(["tbc", "event"]);
  });
  it("zurücknehmen geht erst, wenn nichts mehr aufzuhalten ist, und der Titel bleibt kurz genug", () => {
    expect(canUndo({ state: "uebergabe", stoppable: true })).toBe(false);
    expect(canUndo({ state: "uebergabe", stoppable: false })).toBe(true);
    expect(canUndo({ state: "drin", stoppable: false })).toBe(true);
    expect(canUndo({ state: "arbeit", stoppable: false })).toBe(false);
    for (const title of ["Kurz", "x".repeat(MAX_TITLE)]) expect(checkTicket(undoDraft({ project: "tbc", title, size: "klein" })).ok).toBe(true);
  });
  it("sagt das Alter kurz", () => {
    const now = { day: "2027-01-07", time: "12:00" };
    expect(["2027-01-07 11:59", "2027-01-07 11:48", "2027-01-07 09:10", "2027-01-06 11:00", "2027-01-04 08:00", "2026-12-20 12:00"].map((since) => ageText(since, now))).toEqual(["eben", "12 Min.", "2 Std.", "1 Tag", "3 Tage", "2 Wochen"]);
  });
  it("zählt, was danach jeder lesen kann, ohne Projekt zur Sicherheit mit", () => {
    expect(PROJECT_IDS.filter((id) => PROJECTS[id].public)).toEqual(["event", "damon"]);
    expect(readableByAll([{ project: "tbc" }, { project: "event" }, { project: null }])).toBe(2);
  });
});

// --- Mit Datenbank und Bote ---------------------------------------------------

let db: DatabaseSync, clock: number, letters: Letter[], news: News[], reply: (letter: Letter) => Sent | Promise<Sent>;
const messenger: Messenger = {
  name: "attrappe", probe: false,
  async send(letter) { letters.push(letter); return reply(letter); },
  async look(refs) { return news.filter(({ ref }) => refs.includes(ref)); },
};
const tools = () => ({ db, messenger, clock });
const board = () => loadBoard(tools()).tickets;
const only = (): Ticket => { const list = board(); expect(list).toHaveLength(1); return list[0]; };
const add = (more: Partial<TicketFields> = {}) => { const id = write("Etwas fehlt", tools()).id!; expect(change(id, fields(more), tools()).ok).toBe(true); return id; };
const LIVE = { live: true };
/** Die Bedenkzeit ist um, und der Bote war da. */
const later = async (minutes = SECOND_THOUGHTS_MS / MINUTE) => { clock += minutes * MINUTE; await tend(tools()); };
/** Ein Ticket, das schon bei Claude war und nun so dasteht. */
async function back(state: News["state"], more: Partial<News> = {}, kind: Partial<TicketFields> = {}) { const id = add(kind); await release([id], TOLD, tools()); news = [{ ref: `nr-${id}`, state, ...more }]; await tend(tools()); return id; }

beforeEach(() => {
  db = openDatabase(":memory:");
  clock = Date.parse("2027-01-07T12:00:00");
  letters = []; news = []; reply = ({ ticket }) => ({ ok: true, ref: `nr-${ticket.id}` });
  return () => db.close();
});

describe("freigeben", () => {
  it("vorher geht nichts hinaus", async () => {
    add();
    await tend(tools());
    expect(letters).toEqual([]);
    expect(only().state).toBe("entwurf");
  });
  it("schickt genau einmal ab, auch wenn zweimal getippt wird", async () => {
    const id = add();
    const [first] = await Promise.all([release([id], TOLD, tools()), release([id], TOLD, tools()), tend(tools())]);
    expect(first).toMatchObject({ ok: true, text: "Ist im Aufzug. Es dauert ein paar Minuten, manchmal länger." });
    await tend(tools());
    expect(letters).toHaveLength(1);
    expect(letters[0]).toMatchObject({ kind: "ticket", ref: null, text: null, ticket: { title: "Aufstellung teilen", done: ["Alle Namen sind zu lesen"] } });
    expect(only().state).toBe("abgeschickt");
  });
  it("was danach jeder lesen kann, geht nur mit Hinweis", async () => {
    const id = add({ project: "event" });
    expect(await release([id], { told: false }, tools())).toMatchObject({ ok: false, error: expect.stringContaining("jeder lesen") });
    expect(letters).toEqual([]);
    expect((await release([id], TOLD, tools())).ok).toBe(true);
    const own = add();
    expect((await release([own], { told: false }, tools())).ok).toBe(true);
  });
  it("ein unfertiges hält alle auf", async () => {
    const ready = add(), open = write("Der Raid endet zu früh", tools()).id!;
    expect(await release([ready, open], TOLD, tools())).toEqual({ ok: false, error: "„Der Raid endet zu früh“: Woran sehen wir, dass es fertig ist?" });
    expect(letters).toEqual([]);
  });
  it("mehrere auf einmal: Was keinen Platz hat, steht an und geht später von selbst", async () => {
    const ids = [add(), add(), add()];
    reply = ({ ticket }) => (letters.length > 2 ? { ok: false, why: "voll" } : { ok: true, ref: `nr-${ticket.id}` });
    expect(await release(ids, TOLD, tools())).toMatchObject({ text: "Zwei sind unterwegs. Eins steht noch an, bis Claude wieder etwas annimmt." });
    expect(board().map(({ state }) => state)).toEqual(["abgeschickt", "abgeschickt", "wartet"]);
    reply = ({ ticket }) => ({ ok: true, ref: `nr-${ticket.id}` });
    await tend(tools());
    expect(letters).toHaveLength(3);
    clock += 11 * MINUTE;
    await tend(tools());
    expect(board().every(({ state }) => state === "abgeschickt")).toBe(true);
  });
  it("lässt sich zurückholen, solange es noch ansteht, danach nicht mehr", async () => {
    const id = add();
    reply = () => ({ ok: false, why: "netz" });
    await release([id], TOLD, tools());
    expect(only().state).toBe("wartet");
    expect(recall(id, tools()).ok).toBe(true);
    expect(only().state).toBe("entwurf");
    clock += 10 * MINUTE;
    await tend(tools());
    expect(letters).toHaveLength(1);
    reply = () => ({ ok: true, ref: "x" });
    await release([id], TOLD, tools());
    expect(recall(id, tools()).ok).toBe(false);
  });
  it("während es gerade hinausgeht, hält es niemand mehr auf", async () => {
    const id = add();
    let tried = true;
    reply = () => { tried = recall(id, tools()).ok; return { ok: true, ref: "x" }; };
    await release([id], TOLD, tools());
    expect(tried).toBe(false);
    expect(only().state).toBe("abgeschickt");
  });
  it("sagt der Bote nein oder fällt er um, geht nichts verloren", async () => {
    const id = add();
    vi.spyOn(console, "error").mockImplementation(() => {});
    reply = () => { throw new Error("Leitung tot"); };
    expect((await release([id], TOLD, tools())).ok).toBe(true);
    expect(only().state).toBe("wartet");
    vi.restoreAllMocks();
    clock += 3 * MINUTE;
    reply = () => ({ ok: false, why: "nein", text: "Das Projekt ist gesperrt." });
    await tend(tools());
    expect(only()).toMatchObject({ state: "gescheitert", reason: "Das Projekt ist gesperrt." });
  });
});

describe("zurück von Claude", () => {
  it("eine Frage kommt mit Auswahl, die Antwort geht hinaus", async () => {
    const id = await back("frage", { text: "  Auch\nalte? ", choices: ["Ja", "", "Nein"] });
    expect(only()).toMatchObject({ state: "frage", question: "Auch alte?", choices: ["Ja", "Nein"] });
    expect((await answer(id, " ", TOLD, tools())).ok).toBe(false);
    expect((await answer(id, "Ja", TOLD, tools())).ok).toBe(true);
    expect(letters[1]).toMatchObject({ kind: "antwort", text: "Ja", ref: `nr-${id}` });
    expect(only()).toMatchObject({ state: "abgeschickt", question: null, choices: [] });
  });
  it("auch eine Antwort braucht den Hinweis, wenn sie jeder lesen kann", async () => {
    const id = await back("frage", { text: "Wirklich?" });
    db.prepare("UPDATE ticket SET project = 'damon' WHERE id = ?").run(id);
    expect((await answer(id, "Ja", { told: false }, tools())).ok).toBe(false);
    expect(only().state).toBe("frage");
  });
  it("nimmt nur sichere Verweise und keine leere Frage", async () => {
    await back("testen", { link: "javascript:alert(1)" });
    expect(only()).toMatchObject({ state: "testen", link: null });
    db.exec("DELETE FROM ticket");
    await back("testen", { link: "https://beispiel.de/probe" });
    expect(only().link).toBe("https://beispiel.de/probe");
    db.exec("DELETE FROM ticket");
    await back("frage", { text: " " });
    expect(only().state).toBe("abgeschickt");
  });

  it("passt es nicht, geht es mit Begründung zurück", async () => {
    const id = await back("testen");
    expect((await rework(id, "", TOLD, tools())).ok).toBe(false);
    await rework(id, "Am Handy abgeschnitten", TOLD, tools());
    expect(letters[1]).toMatchObject({ kind: "nacharbeit", text: "Am Handy abgeschnitten" });
  });
  it("Gescheitertes versucht er nochmal, ändert es oder lässt es eine Woche liegen", async () => {
    const id = await back("gescheitert", { text: "Zu groß." });
    expect(only().reason).toBe("Zu groß.");
    expect(rest(id, tools()).ok).toBe(true);
    expect(only()).toMatchObject({ state: "gescheitert", until: "2027-01-14" });
    await retry(id, TOLD, tools());
    expect(only()).toMatchObject({ state: "abgeschickt", until: null, reason: null });
    await tend(tools());
    expect(change(id, fields({ title: "Kleiner" }), tools()).ok).toBe(true);
    expect(only()).toMatchObject({ state: "entwurf", title: "Kleiner" });
    expect(change(id, fields({ project: "event" }), tools()).ok).toBe(false);
  });
});

describe("nach dem OK", () => {
  it("geht erst nach einer Minute hinaus und lässt sich bis dahin aufhalten", async () => {
    const id = await back("testen");
    await later();
    expect(letters.map(({ kind }) => kind)).toEqual(["ticket"]);
    expect(accept(id, LIVE, tools())).toEqual({ ok: true, text: "„Aufstellung teilen“ geht gleich online." });
    expect(only()).toMatchObject({ state: "uebergabe", live: true, stoppable: true });
    await tend(tools());
    expect(letters).toHaveLength(1);
    expect(undo(id, tools()).ok).toBe(false);
    expect(recall(id, tools()).ok).toBe(true);
    expect(only()).toMatchObject({ state: "testen", stoppable: false });
    await later();
    expect(letters).toHaveLength(1);
  });
  it("ist erst online, wenn der Bote es sagt, nicht schon mit dem Abschicken", async () => {
    const id = await back("testen");
    accept(id, LIVE, tools());
    await later();
    expect(letters[1]).toMatchObject({ kind: "uebernehmen", ref: `nr-${id}`, ticket: { live: true } });
    // Ein alter Stand darf es nicht zurückwerfen.
    expect(only()).toMatchObject({ state: "uebergabe", stoppable: false });
    expect(recall(id, tools()).ok).toBe(false);
    expect(only().state).toBe("uebergabe");
    news = [{ ref: `nr-${id}`, state: "drin" }];
    await later(1);
    expect(only()).toMatchObject({ state: "drin", live: true });
    expect(letters).toHaveLength(2);
  });
  it("ging es nicht online, steht der Grund da, und er entscheidet neu", async () => {
    const id = await back("testen");
    accept(id, LIVE, tools());
    await later();
    news = [{ ref: `nr-${id}`, state: "haengt", text: "Der Server war voll." }];
    await later(1);
    expect(only()).toMatchObject({ state: "haengt", reason: "Der Server war voll." });
    accept(id, LIVE, tools());
    recall(id, tools());
    expect(only()).toMatchObject({ state: "haengt", reason: "Der Server war voll." });
    expect(rest(id, tools()).ok).toBe(true);
    accept(id, LIVE, tools());
    expect(only()).toMatchObject({ state: "uebergabe", until: null });
    news = [];
    await later();
    expect(only()).toMatchObject({ state: "uebergabe", reason: null });
    expect(letters.map(({ kind }) => kind)).toEqual(["ticket", "uebernehmen", "uebernehmen"]);
  });
  it("sagt der Bote nein, ist nichts übernommen, und ohne Netz bleibt es unterwegs", async () => {
    const id = await back("testen");
    accept(id, LIVE, tools());
    reply = () => ({ ok: false, why: "netz" });
    await later();
    expect(only()).toMatchObject({ state: "uebergabe", stoppable: true });
    reply = () => ({ ok: false, why: "nein", text: "Es passt nicht mehr dazu." });
    await later(3);
    expect(only()).toMatchObject({ state: "haengt", reason: "Es passt nicht mehr dazu." });
    reply = () => ({ ok: true, ref: `nr-${id}` });
    await rework(id, "Pass es bitte an", TOLD, tools());
    expect(letters.at(-1)).toMatchObject({ kind: "nacharbeit", text: "Pass es bitte an" });
  });
  it("der Knopf muss gesagt haben, was wirklich geschieht", async () => {
    const own = await back("testen");
    expect(accept(own, { live: false }, tools())).toMatchObject({ ok: false, error: expect.stringContaining("gleich online") });
    expect(only().state).toBe("testen");
    db.exec("DELETE FROM ticket");
    const damon = await back("testen", {}, { project: "damon" });
    expect(accept(damon, LIVE, tools())).toMatchObject({ ok: false, error: expect.stringContaining("noch nicht online") });
    expect(accept(damon, { live: false }, tools())).toMatchObject({ ok: true, text: expect.stringContaining("noch nicht online") });
    await later();
    expect(letters.at(-1)).toMatchObject({ kind: "uebernehmen", ticket: { live: false } });
    news = [{ ref: `nr-${damon}`, state: "drin" }];
    await later(1);
    expect(stateName(only())).toBe("übernommen");
  });
  it("ohne Test kein OK, und ohne OK ist nie etwas drin", async () => {
    const id = add();
    expect(accept(id, LIVE, tools()).ok).toBe(false);
    await release([id], TOLD, tools());
    expect(accept(id, LIVE, tools()).ok).toBe(false);
    for (const state of ["drin", "haengt"] as const) { news = [{ ref: `nr-${id}`, state }]; await tend(tools()); expect(only().state).toBe("abgeschickt"); }
  });
  it("zurück geht es danach nur mit einem neuen Ticket, und das wartet auf die Freigabe", async () => {
    const id = await back("testen");
    accept(id, LIVE, tools());
    await later();
    const first = undo(id, tools());
    expect(first).toMatchObject({ ok: true, id: expect.any(String) });
    expect(undo(id, tools())).toMatchObject({ ok: true, id: first.id });
    expect(board().find((ticket) => ticket.id === first.id)).toMatchObject({ state: "entwurf", project: "tbc", title: "Rückgängig: Aufstellung teilen" });
    await later();
    expect(letters).toHaveLength(2);
    expect((await release([first.id!], TOLD, tools())).ok).toBe(true);
    expect(letters[2]).toMatchObject({ kind: "ticket", ref: null, undoes: `nr-${id}` });
    expect(letters[0].undoes).toBeNull();
  });
});

describe("das Gespräch zum Ticket", () => {
  const talk = () => only().log.map(({ by, text }) => `${by}: ${text}`);
  it("steht der Reihe nach da, mit dem, was der Nutzer selbst gesagt hat", async () => {
    const id = write("Der Raid endet zu früh", tools()).id!;
    change(id, fields(), tools());
    await release([id], TOLD, tools());
    news = [{ ref: `nr-${id}`, state: "frage", text: "Auch für ältere?" }]; await tend(tools());
    await answer(id, "Ja, alle", TOLD, tools());
    news = [{ ref: `nr-${id}`, state: "testen" }]; await tend(tools());
    accept(id, LIVE, tools());
    await later();
    news = [{ ref: `nr-${id}`, state: "drin" }]; await later(1);
    expect(talk()).toEqual([
      "du: Der Raid endet zu früh.", "damon: Ich habe ein Ticket daraus gemacht. Lies es und gib es frei. Vorher geht nichts hinaus.", "damon: Ist geändert. Lies es noch einmal und gib es dann frei.",
      "du: Freigegeben.", "damon: Liegt jetzt bei Claude.", "claude: Auch für ältere?", "du: Ja, alle", "damon: Liegt jetzt bei Claude.", "damon: Claude ist fertig. Probier es bitte aus.",
      "du: Passt.", "damon: Geht in einer Minute online. Bis dahin kannst du es dir anders überlegen.", "damon: Ist online.",
    ]);
    expect(only().log[0].at).toMatch(/^2027-01-07 \d\d:00$/);
  });
  it("sagt nicht zehnmal, dass gerade nichts durchkommt, und wird nicht endlos lang", async () => {
    const id = add(); reply = () => ({ ok: false, why: "netz" });
    await release([id], TOLD, tools());
    for (let n = 0; n < 5; n += 1) await later(5);
    expect(talk().filter((line) => line.includes("Gerade kommt nichts durch"))).toHaveLength(1);
    for (let n = 0; n < 80; n += 1) { recall(id, tools()); change(id, fields({ title: `Titel ${n}` }), tools()); await release([id], TOLD, tools()); }
    expect(only().log).toHaveLength(60);
  });
  it("die Probe sagt, dass sie eine ist", async () => {
    const probe = { ...tools(), messenger: probeMessenger(() => clock) }, id = add();
    await release([id], TOLD, probe);
    const spoken = () => loadBoard(probe).tickets[0].log.filter(({ by }) => by !== "du").slice(3);
    for (const minutes of [1.5, 3]) { clock += minutes * MINUTE; await tend({ ...probe, clock }); }
    await answer(id, "Ja, für alle", TOLD, { ...probe, clock });
    for (const minutes of [1.5, 3]) { clock += minutes * MINUTE; await tend({ ...probe, clock }); }
    expect(spoken().length).toBeGreaterThan(2);
    expect(spoken().every(({ text }) => text.startsWith("Nur zur Probe"))).toBe(true);
    expect(loadBoard(probe).tickets[0].changes.every(({ place }) => place.startsWith("Nur zur Probe"))).toBe(true);
  });
  it("was Claude geändert hat, wird geprüft und gekürzt", async () => {
    await back("testen", { changes: [
      { place: "Rangliste", before: ["Zehn  Sekunden"], after: ["Eine Sekunde", ""], code: [{ sign: "-", text: "  rechne()  " }, { sign: "!" as "+", text: "nein" }] },
      { place: "Leer", before: [], after: [], code: [] }, null as never, { place: "x".repeat(200), before: "falsch" as never, after: ["y".repeat(900)], code: undefined as never },
    ] });
    const [first, second, ...rest] = only().changes;
    expect(first).toEqual({ place: "Rangliste", before: ["Zehn Sekunden"], after: ["Eine Sekunde"], code: [{ sign: "-", text: "  rechne()" }] });
    expect([second.place.length, second.before.length, second.after[0].length, second.code.length, rest.length]).toEqual([80, 0, 300, 0, 0]);
  });
  it("vor dem Schirm eines Projekts gilt dieses, egal was im Satz vorkommt", () => {
    write("Der Kalender ist zu klein", tools(), "tbc");
    expect(only().project).toBe("tbc");
  });
});

describe("aufräumen", () => {
  it("weggeworfen ist erst einmal nur weg, und was bei Claude liegt, bleibt", async () => {
    const id = add();
    discard(id, tools());
    expect(board()).toEqual([]);
    expect((await release([id], TOLD, tools())).ok).toBe(false);
    expect(restore(id, tools()).ok).toBe(true);
    await release([id], TOLD, tools());
    expect(discard(id, tools()).ok).toBe(false);
    expect(change(id, fields(), tools()).ok).toBe(false);
  });
  it("Fertiges verschwindet nach zwei Wochen", async () => {
    const id = await back("testen");
    accept(id, LIVE, tools());
    await later();
    news = [{ ref: `nr-${id}`, state: "drin" }];
    await later(1);
    clock += 14 * 24 * 60 * MINUTE;
    expect(board()).toHaveLength(1);
    clock += 24 * 60 * MINUTE;
    expect(board()).toEqual([]);
  });
  it("gibt an die Oberfläche nichts vom Boten weiter", async () => {
    await back("arbeit");
    expect(Object.keys(only()).sort()).toEqual(["changes", "choices", "done", "id", "link", "live", "log", "project", "question", "reason", "since", "size", "state", "stoppable", "title", "until", "what"]);
  });
});

describe("der Probebote", () => {
  const walk = async (probe: Messenger, minutes: number) => { clock += minutes * MINUTE; await tend({ db, messenger: probe, clock }); return loadBoard({ db, messenger: probe, clock }).tickets[0]?.state; };
  it("geht nie ins Netz und sagt dazu, dass es eine Probe ist", async () => {
    const net = vi.spyOn(globalThis, "fetch"), probe = probeMessenger(() => clock), id = add();
    expect(loadBoard({ db, messenger: probe, clock }).probe).toBe(true);
    expect(await release([id], TOLD, { db, messenger: probe, clock })).toMatchObject({ text: expect.stringContaining("Nur zur Probe") });
    expect([await walk(probe, 0), await walk(probe, 1), await walk(probe, 2)]).toEqual(["abgeschickt", "arbeit", "frage"]);
    await answer(id, "Ja, für alle", TOLD, { db, messenger: probe, clock });
    expect([await walk(probe, 1), await walk(probe, 2)]).toEqual(["arbeit", "testen"]);
    expect(accept(id, LIVE, { db, messenger: probe, clock })).toMatchObject({ text: expect.stringContaining("Nur zur Probe") });
    expect([await walk(probe, 0), await walk(probe, 1), await walk(probe, 1)]).toEqual(["uebergabe", "uebergabe", "drin"]);
    expect(net).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });
  it("ein grosses scheitert einmal, und irgendwann ist die Stunde voll", async () => {
    const probe = probeMessenger(() => clock), big = add({ size: "groß" }), rest = Array.from({ length: PROBE_PER_HOUR }, () => add());
    await release([big], TOLD, { db, messenger: probe, clock });
    await release(rest, TOLD, { db, messenger: probe, clock });
    expect(loadBoard({ db, messenger: probe, clock }).tickets.filter(({ state }) => state === "wartet")).toHaveLength(1);
    clock += 3 * MINUTE;
    await tend({ db, messenger: probe, clock });
    const state = () => loadBoard({ db, messenger: probe, clock }).tickets.find(({ id }) => id === big)?.state;
    expect(state()).toBe("gescheitert");
    clock += 60 * MINUTE;
    await retry(big, TOLD, { db, messenger: probe, clock });
    await walk(probe, 3);
    for (const ends of ["haengt", "drin"]) {
      expect(accept(big, LIVE, { db, messenger: probe, clock }).ok).toBe(true);
      await walk(probe, 1);
      await walk(probe, 1);
      expect(state()).toBe(ends);
    }
  });
  it("kommt der echte Bote, liegt alles Geprobte wieder als Entwurf da und geht nicht von selbst hinaus", async () => {
    const probe = probeMessenger(() => clock), ids = Array.from({ length: PROBE_PER_HOUR + 1 }, () => add());
    await release(ids, TOLD, { db, messenger: probe, clock });
    await walk(probe, 3);
    await answer(ids[0], "Ja", TOLD, { db, messenger: probe, clock: clock += 60 * MINUTE });
    await walk(probe, 3);
    accept(ids[0], LIVE, { db, messenger: probe, clock });
    await walk(probe, 1);
    await walk(probe, 1);
    expect(undo(ids[0], { db, messenger: probe, clock }).ok).toBe(true);
    clock += 60 * MINUTE;
    await tend(tools());
    expect(letters).toEqual([]);
    expect(board().map(({ state, live }) => `${state} ${live}`)).toEqual(ids.map(() => "entwurf false"));
  });
});
