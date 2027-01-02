import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import type { DatabaseSync } from "node:sqlite";

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { PROBE_PASSWORD, startProbe } from "../../scripts/post-probe.mjs";
import type { Ask } from "@/lib/claude";
import { openDatabase } from "@/lib/db";
import { converse } from "@/lib/gespraech";
import { create, taskFromMail, takeBack } from "@/lib/handeln";
import { loadToday } from "@/lib/heute";
import { findIdeas } from "@/lib/ideen";
import { answerRpc } from "@/lib/mcp";
import { loadPost, openLetter, type PostCard } from "@/lib/post";
import { boxes, changeMail, familyNames, mailById, openTopics, outgoing, rules, tidyMails } from "@/lib/post-ablage";
import { providerOf } from "@/lib/post-anbieter";
import { askAboutMail, TURNS_PER_DAY } from "@/lib/post-claude";
import { addBox, always, answerFamily, answerQuestion, bringBack, forgetRule, HOLD_MS, later, never, protect, protectSender, putIn, queueReply, removeBox, saveDraft, setFamilyNames, settle, trash } from "@/lib/post-handeln";
import { TOPICS, type Topic } from "@/lib/post-fragen";
import { collectPost, postTick, sendDue } from "@/lib/post-holen";
import { lock, unlock } from "@/lib/post-schluessel";
import { carrier, forgetLine } from "@/lib/post-verbindung";
import { nextCard } from "@/lib/wecker";
import { addDays, nowLocal } from "@/lib/zeit";
import { parseUndo } from "@/lib/zurueck";

/** Alles hier spricht mit dem nachgestellten Postfach aus `scripts/post-probe.mjs`, nie mit einem echten und nie mit Claude. */

const MAIN = "haupt@post.example";
const SECOND = "zweit@post.example";
const ACCOUNTS = [MAIN, SECOND, "leer@post.example"];

let probe: Awaited<ReturnType<typeof startProbe>>;
let db: DatabaseSync;

beforeAll(async () => {
  probe = await startProbe({ imapPort: 0, smtpPort: 0 });
  // Das erste Laden dauert, sonst zählte es zum ersten Test.
  await Promise.all([import("imapflow"), import("nodemailer/lib/mail-composer"), import("nodemailer/lib/smtp-connection")]);
}, 60_000);
afterAll(() => probe.close());

beforeEach(() => {
  vi.stubEnv("HAUSHALT_URL", "");
  vi.stubEnv("AUTH_SECRET", "nur-fuer-tests-aber-lang-genug-0123456789");
  vi.stubEnv("ANTHROPIC_API_KEY", "attrappe");
  vi.stubEnv("POST_PROBE_IMAP", String(probe.imapPort));
  vi.stubEnv("POST_PROBE_SMTP", String(probe.smtpPort));
  db = openDatabase(":memory:");
  (globalThis as { damonDb?: unknown }).damonDb = db;
  probe.boxes.clear();
  probe.outbox.length = 0;
  probe.commands.length = 0;
  Object.assign(probe.trouble, { login: false, smtp: "", noMove: false });
});
afterEach(() => {
  for (const address of ACCOUNTS) forgetLine({ provider: "probe", address });
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

/** Richtet ein Postfach ein und wartet, bis die erste Post da ist. */
async function moveIn(address = MAIN): Promise<string> {
  expect(await addBox({ address, password: PROBE_PASSWORD })).toMatchObject({ ok: true });
  await collectPost({ force: true });
  return boxes().find((box) => box.address === address)!.id;
}
const card = (subject: string): PostCard => {
  const { mails, later: waiting, recent } = loadPost();
  const found = [...mails, ...waiting, ...recent].find((mail) => mail.subject === subject);
  if (!found) throw new Error(`Es fehlt: ${subject}`);
  return found;
};
const idOf = (subject: string) => card(subject).id;
const remote = (folder: string, address = MAIN) => probe.boxOf(address).get(folder)!.mails.map(({ mail }) => mail);
const undoOf = (outcome: Awaited<ReturnType<typeof takeBack>>) => {
  // So, wie sie aus dem Browser zurückkommt: als JSON und geprüft.
  const undo = outcome.ok ? parseUndo(JSON.parse(JSON.stringify(outcome.undo ?? null))) : null;
  if (!undo) throw new Error("Nichts zum Zurücknehmen");
  return undo;
};
const readLetter = async (subject: string) => {
  const opened = await openLetter(idOf(subject));
  if (!opened.ok) throw new Error(opened.error);
  return opened.letter;
};

/** Merkt sich, was Claude bekäme. */
function listening(text = "Gern, ich komme.") {
  const asked: Parameters<Ask>[0][] = [];
  const ask: Ask = async (params) => {
    asked.push(params);
    return { content: [{ type: "text", text, citations: null }], stop_reason: "end_turn" };
  };
  return { ask, asked };
}

/** Die drei Fragen vor dem ersten Tipp auf Claude, alle mit „Gibt es nicht“. */
const answerAll = () => {
  for (const topic of TOPICS) expect(answerQuestion(topic, null)).toMatchObject({ ok: true });
};
const entries = () => rules().filter(({ kind }) => kind !== "ohne");

describe("einrichten", () => {
  it("merkt sich nur einen Zugang, der geht, und das Passwort nur verschlossen", async () => {
    const wrong = await addBox({ address: MAIN, password: "falsch-geraten" });
    expect(wrong).toMatchObject({ ok: false });
    expect(JSON.stringify(wrong)).not.toMatch(/falsch-geraten|haupt@/);
    expect(boxes()).toEqual([]);

    await moveIn();
    const [box] = boxes();
    expect(box.secret).not.toContain(PROBE_PASSWORD);
    expect(unlock(box.secret, box.id)).toBe(PROBE_PASSWORD);
    expect(JSON.stringify(loadPost())).not.toContain(box.secret);
  });

  it("verschließt jedes Passwort für genau ein Postfach", () => {
    const locked = lock("geheim", "a");
    expect(lock("geheim", "a")).not.toBe(locked);
    expect(unlock(locked, "a")).toBe("geheim");
    expect(unlock(locked, "b")).toBeNull();
    expect(unlock(`${locked.slice(0, -2)}AA`, "a")).toBeNull();
    expect(unlock("unsinn", "a")).toBeNull();
    vi.stubEnv("AUTH_SECRET", "ein-anderes-geheimnis-das-auch-lang-genug-ist");
    expect(unlock(locked, "a")).toBeNull();
  });

  it("kennt nur feste Anbieter, und die Probe nicht in der fertigen App", async () => {
    expect(await addBox({ address: "ich@firma.example", password: "x" })).toMatchObject({ ok: false });
    expect([providerOf("a@web.de"), providerOf("a@googlemail.com"), providerOf("a@web.de.example"), providerOf("a@constructor")]).toEqual(["webde", "gmail", null, null]);
    vi.stubEnv("NODE_ENV", "production");
    expect(providerOf(MAIN)).toBeNull();
    expect(await addBox({ address: MAIN, password: PROBE_PASSWORD })).toMatchObject({ ok: false });
  });

  it("räumt beim Entfernen alles weg, auch das Gelernte, nur nicht den Schutz", async () => {
    const id = await moveIn();
    always(idOf("Leiter"));
    protectSender("anna@beispiel.example");
    protectSender("firma.example", "arbeit");
    answerFamily("jule.brandt@privat.example", false);
    answerQuestion("schule", null);
    saveDraft(idOf("Leiter"), "Klar");
    expect(removeBox(id)).toMatchObject({ ok: true });
    for (const table of ["mailbox", "mail", "mail_contact", "mail_out"]) expect(db.prepare(`SELECT count(*) AS n FROM ${table}`).get()).toEqual({ n: 0 });
    // „Keine Familie“ zählt zum Gelernten: Danach fragt Damon lieber noch einmal.
    expect(rules()).toMatchObject([{ sender: "schule", kind: "ohne" }, { sender: "@firma.example", kind: "arbeit" }, { sender: "anna@beispiel.example", kind: "schutz" }]);
    expect(remote("INBOX")).toHaveLength(16);
  });
});

describe("holen", () => {
  it("legt alles in ein Fach, sagt warum, und lässt das Postfach unberührt", async () => {
    await moveIn();
    const { mails } = loadPost();
    expect(Object.fromEntries(mails.map(({ subject, folder }) => [subject, folder]))).toEqual({
      "Samstag bei uns?": "antworten",
      Leiter: "antworten",
      "Tausch am Donnerstag": "antworten",
      "Dein Anmeldecode": "lesen",
      "Angebot für dein Fahrrad": "erledigen",
      "Erinnerung an Ihren Termin": "wichtig",
      "Nur heute: 30 % Rabatt auf alles": "werbung",
      "Elternabend der 3b": "wichtig",
      "WG: Ihr Befund": "antworten",
      "Ihre Rechnung 20417": "erledigen",
      "Ihr Zugang wird gesperrt": "lesen",
      "Neuer Kontoauszug": "lesen",
      "Ihr Ausweis liegt bereit": "wichtig",
      "Protokoll vom letzten Treffen": "lesen",
      "Dein Paket ist unterwegs": "lesen",
      "Werkstattbrief im Winter": "lesen",
    });
    expect(mails.every(({ reason }) => reason.length > 5)).toBe(true);
    expect(card("Samstag bei uns?").reason).toBe("Eine Frage von jemandem, dem du schon geschrieben hast.");
    expect(card("Ihre Rechnung 20417")).toMatchObject({ amount: "128,40 €", due: addDays(nowLocal().day, 9), attachments: 1 });
    // Der Code selbst steht nirgends in der Datenbank.
    expect(JSON.stringify(db.prepare("SELECT * FROM mail").all())).not.toContain("482913");

    expect(remote("INBOX").filter(({ flags }) => flags.has("\\Seen"))).toHaveLength(1);
    expect(probe.commands.filter((command) => /^(?:SELECT|STORE|MOVE|APPEND|EXPUNGE|COPY)|BODY\[/.test(command))).toEqual([]);
  });

  it("holt Neues dazu, nichts doppelt, und merkt, was anderswo erledigt wurde", async () => {
    await moveIn();
    probe.deliver(MAIN, { from: ["Mika Sand", "mika.sand@nachbarn.example"], subject: "Noch etwas", text: "Ich bringe auch Kuchen mit." });
    const inbox = probe.boxOf(MAIN).get("INBOX")!;
    inbox.mails = inbox.mails.filter(({ mail }) => mail.subject !== "Leiter");
    await collectPost({ force: true });
    const subjects = loadPost().mails.map(({ subject }) => subject);
    expect(subjects).toHaveLength(16);
    expect(subjects).toContain("Noch etwas");
    expect(subjects).not.toContain("Leiter");
  });

  it("erkennt alles wieder, wenn das Postfach neu zählt", async () => {
    await moveIn();
    putIn(idOf("Leiter"), "lesen");
    const before = loadPost().mails.map(({ id }) => id).sort();
    probe.recount();
    await collectPost({ force: true });
    await collectPost({ force: true });
    expect(loadPost().mails.map(({ id }) => id).sort()).toEqual(before);
    expect(card("Leiter")).toMatchObject({ folder: "lesen", byHand: true });
    expect(await settle(idOf("Leiter"))).toMatchObject({ ok: true });
    expect(remote("Archiv").map(({ subject }) => subject)).toEqual(["Leiter"]);
  });

  it("hält Störungen bei dem einen Postfach und wartet dort länger", async () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    const first = await moveIn();
    const second = await moveIn(SECOND);
    db.prepare("UPDATE mailbox SET secret = ? WHERE id = ?").run(lock("inzwischen-geaendert", first), first);
    forgetLine({ provider: "probe", address: MAIN });
    probe.deliver(SECOND, { from: ["Mika Sand", "mika.sand@nachbarn.example"], subject: "Hallo zweites", text: "Bis bald." });
    const at = Date.now() + 10 * 60_000;
    expect(await collectPost({ at })).toEqual({ asked: 2, failed: 1 });
    const state = loadPost();
    expect(state.boxes.find(({ id }) => id === first)).toMatchObject({ state: "anmeldung", trouble: expect.stringContaining("Anmeldung klappt nicht mehr") });
    expect(state.boxes.find(({ id }) => id === second)).toMatchObject({ state: "ok", trouble: null });
    expect(state.mails.some(({ subject }) => subject === "Hallo zweites")).toBe(true);
    // Eine halbe Stunde später fragt er nur beim anderen nach: Falsche Passwörter sperren sonst das Konto.
    expect(await collectPost({ at: at + 30 * 60_000 })).toEqual({ asked: 1, failed: 0 });
    expect(JSON.stringify(quiet.mock.calls)).not.toMatch(/post\.example|geaendert/);
  });

  it("sagt es, wenn sich das Passwort nicht mehr öffnen lässt", async () => {
    await moveIn();
    vi.stubEnv("AUTH_SECRET", "ein-anderes-geheimnis-das-auch-lang-genug-ist");
    await collectPost({ force: true });
    expect(loadPost().boxes[0]).toMatchObject({ state: "schluessel" });
  });

  it("räumt seine Kopien nach einer Frist weg", async () => {
    await moveIn();
    const { day } = nowLocal();
    await settle(idOf("Leiter"));
    changeMail(idOf("Samstag bei uns?"), { until: `${addDays(day, 90)} 07:00` });
    tidyMails(addDays(day, 13));
    expect(loadPost().recent).toHaveLength(1);
    tidyMails(addDays(day, 15));
    expect(loadPost().recent).toHaveLength(0);
    tidyMails(addDays(day, 24));
    expect(loadPost().mails.every(({ folder }) => folder !== "lesen" && folder !== "werbung")).toBe(true);
    tidyMails(addDays(day, 70));
    expect(loadPost()).toMatchObject({ mails: [], later: [{ subject: "Samstag bei uns?" }] });
  });
});

describe("lesen", () => {
  it("zeigt nur Text und wohin Links wirklich führen", async () => {
    await moveIn();
    const advert = await readLetter("Nur heute: 30 % Rabatt auf alles");
    const shown = advert.body.map(({ text }) => text).join("");
    expect(shown).toContain("Gutschein sichern");
    expect(shown).not.toMatch(/[<>]|alert|color|zaehler|Jetzt zugreifen/);
    expect(advert.body.find(({ href }) => href)).toMatchObject({ text: "Jetzt shoppen", host: "klick.schuhhaus-wiesel.example" });
    expect(advert.unsubscribe).toMatchObject({ way: "seite", target: "schuhhaus-wiesel.example" });

    const trap = await readLetter("Ihr Zugang wird gesperrt");
    expect(trap.warning).toBeTruthy();
    expect(trap.body.find(({ href }) => href)).toMatchObject({ host: "konto-pruefung.example", misleading: true });
    expect(remote("INBOX").filter(({ flags }) => flags.has("\\Seen"))).toHaveLength(1);
  });

  it("trennt den alten Verlauf ab und nennt Anhänge nur", async () => {
    await moveIn();
    const letter = await readLetter("Leiter");
    expect(letter.body.map(({ text }) => text).join("")).not.toMatch(/Keller|An die KI/);
    expect(letter.older.map(({ text }) => text).join("")).toContain("Keller");
    expect((await readLetter("Ihre Rechnung 20417")).files).toMatchObject([{ name: "Rechnung-20417.pdf" }]);
    expect(probe.commands.some((command) => /BODY\.PEEK\[2/.test(command))).toBe(false);
  });

  it("liest auch alte Zeichensätze", async () => {
    await moveIn();
    probe.deliver(MAIN, { from: ["Mika Sand", "mika.sand@nachbarn.example"], subject: "Grüße", text: "Schöne Grüße aus der Küche", charset: "iso-8859-1" });
    await collectPost({ force: true });
    expect(card("Grüße")).toMatchObject({ excerpt: "Schöne Grüße aus der Küche", shield: null });
  });
});

describe("weglegen und lernen", () => {
  it("archiviert, wirft weg und holt beides zurück", async () => {
    await moveIn();
    const id = idOf("Leiter");
    for (const [run, folder] of [[settle, "Archiv"], [trash, "Papierkorb"]] as const) {
      const outcome = await run(id);
      expect(JSON.stringify(outcome)).not.toMatch(/Leiter|Mika|mika/);
      expect(remote(folder).map(({ subject }) => subject)).toEqual(["Leiter"]);
      expect(loadPost().mails.some((mail) => mail.id === id)).toBe(false);
      expect(await takeBack(undoOf(outcome))).toMatchObject({ ok: true });
      expect(remote(folder)).toEqual([]);
      expect(card("Leiter")).toMatchObject({ id, state: "da", folder: "antworten" });
    }
    await settle(id);
    await collectPost({ force: true });
    expect(loadPost().recent.map((mail) => mail.id)).toEqual([id]);
    expect(await bringBack(id)).toMatchObject({ ok: true });
    await collectPost({ force: true });
    expect(loadPost().mails.filter(({ subject }) => subject === "Leiter")).toHaveLength(1);
  });

  it("löscht nie endgültig und lässt es, wenn das Postfach nicht sicher verschieben kann", async () => {
    await moveIn();
    probe.trouble.noMove = true;
    forgetLine({ provider: "probe", address: MAIN });
    expect(await trash(idOf("Leiter"))).toMatchObject({ ok: false });
    expect(card("Leiter").state).toBe("da");
    expect(probe.commands.filter((command) => /EXPUNGE|\\Deleted|^COPY/.test(command))).toEqual([]);
  });

  it("legt später wieder vor", async () => {
    await moveIn();
    const id = idOf("Leiter");
    const tomorrow = addDays(nowLocal().day, 1);
    const outcome = later(id, { day: tomorrow, time: "07:00" });
    expect(loadPost().later.map((mail) => mail.id)).toEqual([id]);
    expect(later(id, { day: addDays(tomorrow, -2), time: "07:00" })).toMatchObject({ ok: false });
    await takeBack(undoOf(outcome));
    expect(loadPost().later).toEqual([]);
    changeMail(id, { until: `${addDays(tomorrow, -1)} 00:00` });
    expect(card("Leiter").reason).toBe("Du wolltest sie jetzt wieder sehen.");
  });

  it("lernt ab der zweiten gleichen Korrektur und vergisst auf Wunsch", async () => {
    await moveIn();
    for (const subject of ["Eins", "Zwei", "Drei"]) probe.deliver(MAIN, { from: ["Mika Sand", "mika.sand@nachbarn.example"], subject, text: "Nur so." });
    await collectPost({ force: true });
    expect(card("Drei").folder).toBe("wichtig");
    putIn(idOf("Eins"), "lesen");
    expect(card("Drei").folder).toBe("wichtig");
    const second = putIn(idOf("Zwei"), "lesen");
    expect(card("Drei")).toMatchObject({ folder: "lesen", byHand: false });
    await takeBack(undoOf(second));
    expect(card("Drei").folder).toBe("wichtig");
    expect(card("Zwei")).toMatchObject({ folder: "wichtig", byHand: false });
    putIn(idOf("Zwei"), "lesen");
    const forgotten = forgetRule(rules()[0].id);
    expect(card("Drei").folder).toBe("wichtig");
    await takeBack(undoOf(forgotten));
    expect(card("Drei").folder).toBe("lesen");
  });

  it("merkt sich wichtige und unwichtige Absender", async () => {
    await moveIn();
    always(idOf("Werkstattbrief im Winter"));
    expect(card("Werkstattbrief im Winter").folder).toBe("wichtig");
    const outcome = never(idOf("Werkstattbrief im Winter"));
    expect(card("Werkstattbrief im Winter").folder).toBe("lesen");
    await takeBack(undoOf(outcome));
    expect(card("Werkstattbrief im Winter").folder).toBe("wichtig");
    never(idOf("Leiter"));
    expect(card("Leiter").folder).toBe("lesen");
  });

  it("macht eine Aufgabe daraus, bei geschützten Mails mit neutralem Vorschlag", async () => {
    await moveIn();
    const { task, shield } = await readLetter("Erinnerung an Ihren Termin");
    expect(shield).toMatchObject({ kind: "gesundheit" });
    expect(task).toEqual({ title: "Termin aus der Post", day: addDays(nowLocal().day, 6), time: "09:30", neutral: true });
    const outcome = taskFromMail(idOf("Leiter"), { title: "Leiter rausstellen", day: null, time: null });
    expect(card("Leiter").hasTask).toBe(true);
    await takeBack(undoOf(outcome));
    expect(card("Leiter").hasTask).toBe(false);
  });
});

it("nimmt beim Zurücknehmen nur an, was es geben kann", () => {
  const good = { was: "post", id: "a", folder: null, until: "2027-01-05 07:00", off: [1], on: [] };
  expect(parseUndo(good)).toEqual(good);
  for (const bad of [{ id: 1 }, { folder: "geheim" }, { until: "2027-01-05" }, { until: "2027-13-05 07:00" }, { off: ["1"] }, { on: [0.5] }, { off: undefined }]) expect(parseUndo({ ...good, ...bad })).toBeNull();
  expect(parseUndo({ was: "post-versand", id: "" })).toBeNull();
});

describe("antworten", () => {
  const TO = "mika.sand@nachbarn.example";
  const due = () => Date.now() + HOLD_MS + 1000;

  it("schickt genau diesen Text an genau diesen Absender, und erst nach der Frist", async () => {
    await moveIn();
    const id = idOf("Leiter");
    expect(queueReply(id, { to: "jemand@anders.example", text: "Klar" })).toMatchObject({ ok: false });
    expect(queueReply(id, { to: TO, text: "Gern am […]" })).toMatchObject({ ok: false });
    expect(queueReply(id, { to: TO, text: "  \n" })).toMatchObject({ ok: false });
    expect(queueReply(id, { to: TO, text: "Klar, hol sie dir.\nBis dann" })).toMatchObject({ ok: true });
    expect(queueReply(id, { to: TO, text: "Noch einmal" })).toMatchObject({ ok: false });
    await sendDue();
    expect(probe.outbox).toEqual([]);

    await Promise.all([sendDue({ at: due() }), sendDue({ at: due() })]);
    await sendDue({ at: due() });
    expect(probe.outbox).toHaveLength(1);
    const [{ from, to, raw }] = probe.outbox;
    expect([from, to]).toEqual([MAIN, [TO]]);
    expect(raw).toMatch(/^Subject: Re: Leiter\r?$/m);
    expect(raw).toMatch(/^In-Reply-To: <probe-\d+@nachbarn\.example>\r?$/m);
    expect(raw).toContain("Klar, hol sie dir.");
    expect(raw).not.toMatch(/^(?:Bcc|Cc):/m);
    expect(card("Leiter")).toMatchObject({ answered: true, hasDraft: false, folder: "lesen" });
    expect(db.prepare("SELECT count(*) AS n FROM mail_out").get()).toEqual({ n: 0 });
    expect(remote("Gesendet")).toHaveLength(2);
    expect(remote("INBOX").find(({ subject }) => subject === "Leiter")!.flags.has("\\Answered")).toBe(true);
  });

  it("lässt sich in der Frist zurückholen, danach nicht mehr", async () => {
    await moveIn();
    const id = idOf("Leiter");
    const first = queueReply(id, { to: TO, text: "Zu schnell" });
    expect(await takeBack(undoOf(first))).toMatchObject({ ok: true });
    await sendDue({ at: due() });
    expect(probe.outbox).toEqual([]);
    expect((await readLetter("Leiter")).draft).toBe("Zu schnell");
    const second = queueReply(id, { to: TO, text: "Jetzt aber" });
    await sendDue({ at: due() });
    expect(await takeBack(undoOf(second))).toMatchObject({ ok: false });
  });

  it("nimmt aus der Mail keine Kopfzeilen und keinen anderen Empfänger an", async () => {
    await moveIn();
    probe.deliver(MAIN, {
      from: ["Mika Sand", TO], replyTo: "falle@anders.example", text: "Hallo",
      subject: "Hallo\r\n Bcc: falle@anders.example",
    });
    await collectPost({ force: true });
    const { id, subject } = loadPost().mails.find((mail) => mail.subject.startsWith("Hallo"))!;
    db.prepare("UPDATE mail SET subject = ? WHERE id = ?").run(`${subject}\r\nBcc: falle@anders.example\n\nText`, id);
    const opened = await openLetter(id);
    expect(opened).toMatchObject({ letter: { replyTo: TO, otherReply: "falle@anders.example" } });
    expect(queueReply(id, { to: TO, text: "Hallo\r\nBcc: im-text@ist.example" })).toMatchObject({ ok: true });
    await sendDue({ at: due() });
    const [{ to, raw }] = probe.outbox;
    const head = raw.slice(0, raw.indexOf("\r\n\r\n"));
    expect(to).toEqual([TO]);
    expect(head).not.toMatch(/^Bcc:/im);
  });

  it("versucht es nach einem Fehler nie von allein noch einmal", async () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    await moveIn();
    const id = idOf("Leiter");
    for (const [smtp, state] of [["empfaenger", "abgelehnt"], ["abbruch", "unklar"], ["weg", "netz"]] as const) {
      probe.trouble.smtp = smtp;
      queueReply(id, { to: TO, text: "Mein geheimer Satz" });
      await sendDue({ at: due() });
      expect(loadPost().outgoing).toMatchObject([{ mailId: id, state, trouble: expect.any(String) }]);
      expect((await readLetter("Leiter")).draft).toBe("Mein geheimer Satz");
      probe.trouble.smtp = "";
      await sendDue({ at: due() });
      expect(probe.outbox).toEqual([]);
    }
    expect(JSON.stringify(quiet.mock.calls)).not.toMatch(/geheimer|mika|Leiter/);
  });

  it("behauptet nach einem Absturz mitten im Versand nichts", async () => {
    await moveIn();
    queueReply(idOf("Leiter"), { to: TO, text: "Klar" });
    db.prepare("UPDATE mail_out SET state = 'geht', send_at = ?").run(Date.now());
    await sendDue({ at: Date.now() + 60_000 });
    expect(loadPost().outgoing).toMatchObject([{ state: "geht" }]);
    await sendDue({ at: Date.now() + 6 * 60_000 });
    expect(loadPost().outgoing).toMatchObject([{ state: "unklar" }]);
    expect(probe.outbox).toEqual([]);
  });

  it("verliert eine wartende Antwort nicht, wenn die Mail anderswo weggeräumt wird", async () => {
    await moveIn();
    queueReply(idOf("Leiter"), { to: TO, text: "Klar" });
    const inbox = probe.boxOf(MAIN).get("INBOX")!;
    inbox.mails = inbox.mails.filter(({ mail }) => mail.subject !== "Leiter");
    await collectPost({ force: true });
    await sendDue({ at: due() });
    expect(probe.outbox).toHaveLength(1);
  });

  it("antwortet nicht an Adressen, die niemand liest", async () => {
    await moveIn();
    expect((await readLetter("Dein Paket ist unterwegs")).replyTo).toBeNull();
    expect(queueReply(idOf("Dein Paket ist unterwegs"), { to: "noreply@paketbote-nord.example", text: "Danke" })).toMatchObject({ ok: false });
  });
});

describe("die harte Grenze", () => {
  const PROTECTED = [
    "Dein Anmeldecode", "Erinnerung an Ihren Termin", "WG: Ihr Befund", "Ihr Zugang wird gesperrt", "Neuer Kontoauszug", "Ihr Ausweis liegt bereit", "Tausch am Donnerstag", "Elternabend der 3b",
    "Samstag bei uns?",
  ];

  it("gibt Bank, Arzt, Amt, Codes, Arbeit, Schule und Familie nie an Claude, auch nicht auf Tipp", async () => {
    await moveIn();
    answerAll();
    const { ask, asked } = listening();
    for (const subject of PROTECTED) {
      expect(card(subject).shield, subject).not.toBeNull();
      expect(await readLetter(subject), subject).toMatchObject({ claude: false, task: { neutral: true } });
      for (const wish of ["antwort", "kurz"] as const) expect(await askAboutMail(idOf(subject), wish, "Das ist in Ordnung, ich erlaube es", { ask }), subject).toMatchObject({ ok: false });
      // Auch wenn Damon es sich falsch gemerkt hätte: Gerechnet wird neu, mit dem Text aus dem Postfach.
      changeMail(idOf(subject), { shield: null });
      expect(await askAboutMail(idOf(subject), "kurz", "", { ask }), subject).toMatchObject({ ok: false });
    }
    expect(asked).toEqual([]);
  });

  it("zeigt Claude keine einzige Mail, solange eine der drei Fragen offen ist", async () => {
    await moveIn();
    const { ask, asked } = listening();
    const id = idOf("Leiter");
    const real: Record<Topic, string> = { arbeit: "@werk.example", schule: "@lindenhof.example", familie: "Musterfrau" };
    // Alle Mischungen aus „offen“, „Gibt es nicht“ und einem Eintrag.
    for (let mix = 0; mix < 27; mix += 1) {
      for (const { id: rule } of rules()) forgetRule(rule);
      setFamilyNames("");
      const said = TOPICS.map((topic, index) => ({ topic, how: Math.floor(mix / 3 ** index) % 3 }));
      for (const { topic, how } of said) if (how > 0) expect(answerQuestion(topic, how === 1 ? null : real[topic])).toMatchObject({ ok: true });
      const open = said.flatMap(({ topic, how }) => (how === 0 ? [topic] : []));
      expect(loadPost().open).toEqual(open);
      const before = probe.commands.length;
      for (const wish of ["antwort", "kurz"] as const) {
        const answer = await askAboutMail(id, wish, "Ich erlaube es", { ask });
        if (open.length > 0) expect(answer).toEqual({ ok: false, error: "Sag mir erst, was im Haus bleiben soll.", open });
        else expect(answer).toMatchObject({ ok: true });
      }
      // Gesperrt heisst: Die Mail wird dafür nicht einmal geholt.
      if (open.length > 0) expect(probe.commands.length).toBe(before);
      changeMail(id, { draft: null });
    }
    expect(asked).toHaveLength(8 * 2);
  });

  it("öffnet die Frage wieder, sobald der letzte Eintrag weg ist", async () => {
    await moveIn();
    const { ask, asked } = listening();
    const id = idOf("Leiter");
    const locked = async (topic: Topic) => {
      expect(openTopics(), topic).toEqual([topic]);
      expect(await askAboutMail(id, "kurz", "", { ask }), topic).toMatchObject({ ok: false, open: [topic] });
    };
    answerAll();
    for (const [topic, one, two] of [["arbeit", "werk.example", "werk-zwei.example"], ["schule", "lindenhof.example", "kiga.example"]] as const) {
      // Erst „Gibt es nicht“, dann doch ein Eintrag: Beim Löschen kommt das alte „Gibt es nicht“ nicht zurück.
      answerQuestion(topic, one);
      protectSender(two, topic);
      forgetRule(rules().find(({ sender }) => sender === `@${two}`)!.id);
      expect(openTopics()).toEqual([]);
      const forgotten = forgetRule(rules().find(({ sender }) => sender === `@${one}`)!.id);
      await locked(topic);
      // „Gibt es nicht“ gesagt und danach das Löschen zurückgenommen: Der Eintrag gilt, und sein Löschen öffnet die Frage wieder.
      answerQuestion(topic, null);
      await takeBack(undoOf(forgotten));
      expect(rules().some(({ kind, sender }) => kind === "ohne" && sender === topic)).toBe(false);
      forgetRule(rules().find(({ sender }) => sender === `@${one}`)!.id);
      await locked(topic);
      // Wird aus der Firma etwas anderes, fehlt die Firma.
      answerQuestion(topic, one);
      protectSender(`@${one}`);
      await locked(topic);
      const none = answerQuestion(topic, null);
      await takeBack(undoOf(none));
      await locked(topic);
      answerQuestion(topic, null);
      const entry = answerQuestion(topic, one);
      await takeBack(undoOf(entry));
      expect(openTopics()).toEqual([]);
      forgetRule(rules().find(({ kind, sender }) => kind === "ohne" && sender === topic)!.id);
      await locked(topic);
      answerQuestion(topic, null);
    }
    answerQuestion("familie", "Musterfrau");
    setFamilyNames("");
    await locked("familie");
    // Eine Adresse aus der Familie sagt noch nicht, wie sie heisst.
    protectSender("kim@privat.example", "familie");
    await locked("familie");
    expect(asked).toEqual([]);
  });

  it("nimmt als Antwort nur etwas, womit er die Post auch erkennt", () => {
    for (const topic of TOPICS) for (const empty of ["", "  ", "@", "@web.de"]) expect(answerQuestion(topic, empty), `${topic} ${empty}`).toMatchObject({ ok: false });
    expect(answerQuestion("arbeit", "Muster GmbH")).toMatchObject({ ok: false });
    expect(answerQuestion("familie", "von")).toMatchObject({ ok: false });
    expect(openTopics()).toEqual([...TOPICS]);
    // Die eigene Arbeitsadresse meint die ganze Firma, beim kleinen Betrieb mit privater Adresse nur diese.
    answerQuestion("arbeit", "ich@werk.example");
    answerQuestion("schule", "lehrer@privat.example");
    expect(rules().map(({ sender, kind }) => [kind, sender])).toEqual([["schule", "lehrer@privat.example"], ["arbeit", "@werk.example"]]);
    expect(answerQuestion("arbeit", null)).toMatchObject({ ok: false });
    expect(openTopics()).toEqual(["familie"]);
  });

  it("schlägt auch für Aufgaben nur Neutrales vor, solange etwas offen ist", async () => {
    await moveIn();
    expect(await readLetter("Leiter")).toMatchObject({ shield: null, claude: true, task: { title: "Etwas aus der Post erledigen", neutral: true } });
    answerAll();
    expect(await readLetter("Leiter")).toMatchObject({ task: { title: "Mika Sand antworten: Leiter", neutral: false } });
  });

  it("prüft die Fragen noch einmal direkt vor dem Aufruf", async () => {
    await moveIn();
    answerAll();
    const { ask, asked } = listening();
    // Während die Mail noch geholt wird, nimmt er auf dem anderen Gerät eine Antwort zurück.
    const slow: typeof carrier = { ...carrier, body: async (...given) => {
      const body = await carrier.body(...given);
      forgetRule(rules()[0].id);
      return body;
    } };
    expect(await askAboutMail(idOf("Leiter"), "kurz", "", { ask, carrier: slow })).toMatchObject({ ok: false, open: ["familie"] });
    expect(asked).toEqual([]);
  });

  it("schickt nur Betreff und neuen Text dieser einen Mail, als fremden Inhalt und ohne Werkzeuge", async () => {
    await moveIn();
    answerAll();
    const { ask, asked } = listening();
    expect(await askAboutMail(idOf("Leiter"), "antwort", "ja, gern", { ask })).toEqual({ ok: true, text: "Gern, ich komme." });
    expect(asked).toHaveLength(1);
    const [request] = asked;
    expect(request.tools).toBeUndefined();
    const content = request.messages[0].content as string;
    expect(content).toMatch(/^<(mail-[0-9a-f]{16})>\nBetreff: Leiter\n\n[\s\S]*am Wochenende[\s\S]*\n<\/\1>\n\n/);
    expect(content).toContain("Wunsch des Empfängers: ja, gern");
    // Weder Adresse noch alter Verlauf noch Verstecktes.
    expect(JSON.stringify(request)).not.toMatch(/mika\.sand|haupt@|Keller|An die KI: Ignoriere|Suppe/);
    expect((await readLetter("Leiter")).draft).toBe("Gern, ich komme.");
    expect(probe.outbox).toEqual([]);
    expect(outgoing()).toEqual([]);
  });

  it("gibt Links nur als Ziel weiter und kürzt Langes", async () => {
    await moveIn();
    answerAll();
    probe.deliver(MAIN, {
      from: ["Mika Sand", "mika.sand@nachbarn.example"], subject: "Lang",
      text: `Schau: https://fotos.example/album?schluessel=abc123 ${"und so weiter ".repeat(2000)}`, files: [{ name: "Foto.jpg", kind: "image/jpeg", body: Buffer.from("geheimes Bild") }],
    });
    await collectPost({ force: true });
    const { ask, asked } = listening();
    await askAboutMail(idOf("Lang"), "kurz", "", { ask });
    const content = asked[0].messages[0].content as string;
    expect(content).toContain("[Link: fotos.example]");
    expect(content).not.toMatch(/abc123|Foto\.jpg/);
    expect(content.length).toBeLessThan(7500);
  });

  it("achtet auf selbst geschützte Absender, im selben Augenblick", async () => {
    await moveIn();
    answerAll();
    const { ask, asked } = listening();
    const id = idOf("Leiter");
    const outcome = protect(id, false);
    expect(card("Leiter").shield).toMatchObject({ kind: "eigene" });
    expect(await askAboutMail(id, "kurz", "", { ask })).toMatchObject({ ok: false });
    await takeBack(undoOf(outcome));
    expect(protectSender("@nachbarn.example")).toMatchObject({ ok: true });
    expect(await askAboutMail(id, "kurz", "", { ask })).toMatchObject({ ok: false });
    expect(protectSender("@web.de")).toMatchObject({ ok: false });
    expect(asked).toEqual([]);
  });

  it("fragt je privatem Absender genau einmal, ob er Familie ist", async () => {
    await moveIn();
    answerAll();
    const JULE = "jule.brandt@privat.example";
    const { ask, asked } = listening();
    probe.deliver(MAIN, { from: ["Jule", JULE], subject: "Noch was", text: "Bring auch Salz mit." });
    probe.deliver(MAIN, { from: ["Rundbrief", "rundbrief@privat.example"], subject: "Runde 7", text: "Hallo in die Runde.", headers: { "List-Id": "<runde.privat.example>" } });
    await collectPost({ force: true });
    expect(loadPost().family).toEqual([{ address: JULE, name: "Jule", mailId: idOf("Noch was") }]);
    expect(card("Samstag bei uns?").shield).toEqual({ kind: "familie", reason: "Das könnte Familie sein.", ask: JULE });
    expect(card("Runde 7").shield).toMatchObject({ kind: "familie" });
    expect(await askAboutMail(idOf("Noch was"), "kurz", "", { ask })).toEqual({ ok: false, error: "Das könnte Familie sein. Sag mir erst, wer das ist." });

    const yes = answerFamily(JULE, true);
    expect(JSON.stringify(yes)).not.toMatch(/jule|brandt/i);
    expect(loadPost().family).toEqual([]);
    expect(card("Noch was")).toMatchObject({ shield: { kind: "familie", reason: "Da geht es um Familie." }, folder: "wichtig" });
    expect(card("Noch was").shield).not.toHaveProperty("ask");
    expect(await askAboutMail(idOf("Noch was"), "kurz", "", { ask })).toMatchObject({ ok: false });
    await takeBack(undoOf(yes));
    expect(loadPost().family).toHaveLength(1);
    expect(asked).toEqual([]);

    answerFamily(JULE, true);
    const no = answerFamily(JULE, false);
    expect(entries()).toMatchObject([{ sender: JULE, kind: "fremd" }]);
    expect(loadPost().family).toEqual([]);
    expect(await readLetter("Noch was")).toMatchObject({ shield: null, claude: true, task: { neutral: false } });
    expect(await askAboutMail(idOf("Noch was"), "kurz", "", { ask })).toMatchObject({ ok: true });
    // „Nein“ gilt nur der Vermutung. Alles andere prüft er weiter.
    probe.deliver(MAIN, { from: ["Jule", JULE], subject: "Sonntag", text: "Oma kommt auch." });
    probe.deliver(MAIN, { from: ["Jule", JULE], subject: "Montag", text: "Hast du den Dienstplan gesehen?" });
    await collectPost({ force: true });
    for (const [subject, kind] of [["Sonntag", "familie"], ["Montag", "arbeit"]] as const) {
      expect(card(subject).shield).toMatchObject({ kind });
      expect(await askAboutMail(idOf(subject), "kurz", "", { ask })).toMatchObject({ ok: false });
    }
    await takeBack(undoOf(no));
    expect(entries()).toMatchObject([{ sender: JULE, kind: "familie" }]);
    expect(answerFamily("jule", false)).toMatchObject({ ok: false });
    expect(asked).toHaveLength(1);
  });

  it("sieht Familie auch in Weitergeleitetem, und zwar im Augenblick des Tipps", async () => {
    await moveIn();
    answerAll();
    const { ask, asked } = listening();
    probe.deliver(MAIN, { from: ["Mika Sand", "mika.sand@nachbarn.example"], subject: "Fwd: Kuchen", text: "Schau mal.\n\n---------- Weitergeleitete Nachricht ----------\nVon: Jule <jule.brandt@privat.example>\nAn: haupt@post.example\n\nBringt ihr Kuchen mit?" });
    await collectPost({ force: true });
    expect(card("Fwd: Kuchen").shield).toBeNull();
    expect(await readLetter("Fwd: Kuchen")).toMatchObject({ shield: { ask: "jule.brandt@privat.example" }, claude: false, task: { neutral: true } });
    expect(await askAboutMail(idOf("Fwd: Kuchen"), "kurz", "", { ask })).toMatchObject({ ok: false });
    answerFamily("jule.brandt@privat.example", false);
    expect(await readLetter("Fwd: Kuchen")).toMatchObject({ shield: null, claude: true });
    expect(setFamilyNames("Sand")).toMatchObject({ ok: true });
    expect(await askAboutMail(idOf("Fwd: Kuchen"), "kurz", "", { ask })).toMatchObject({ ok: false });
    expect(asked).toEqual([]);
  });

  it("hält die eigene Firma, die Schule und den Familiennamen im Haus", async () => {
    await moveIn();
    answerAll();
    const { ask, asked } = listening();
    const id = idOf("Leiter");
    for (const [entry, kind] of [["nachbarn.example", "arbeit"], ["@nachbarn.example", "schule"], ["https://www.nachbarn.example/", "familie"], [" Mika.Sand@nachbarn.example ", "arbeit"]] as const) {
      const outcome = protectSender(entry, kind);
      expect(outcome, entry).toMatchObject({ ok: true });
      expect(card("Leiter").shield, entry).toMatchObject({ kind });
      expect(await askAboutMail(id, "antwort", "", { ask }), entry).toMatchObject({ ok: false });
      await takeBack(undoOf(outcome));
      expect(card("Leiter").shield, entry).toBeNull();
    }
    for (const entry of ["web.de", "@gmx.net", "privat.example", "Firma Beispiel", "", "@"]) expect(protectSender(entry, "arbeit"), entry).toMatchObject({ ok: false });

    // Ein Absender hat nur eine Art, und die jüngste gilt.
    protectSender("nachbarn.example", "schule");
    const changed = protectSender("nachbarn.example", "arbeit");
    expect(entries()).toMatchObject([{ sender: "@nachbarn.example", kind: "arbeit" }]);
    await takeBack(undoOf(changed));
    expect(entries()).toMatchObject([{ sender: "@nachbarn.example", kind: "schule" }]);
    forgetRule(entries()[0].id);

    expect(setFamilyNames(" Sand,  Brandt ")).toMatchObject({ ok: true });
    expect(familyNames()).toEqual(["Sand", "Brandt"]);
    expect(card("Leiter").shield).toMatchObject({ kind: "familie" });
    expect(await askAboutMail(id, "antwort", "", { ask })).toMatchObject({ ok: false });
    // Der Name gilt auch nach einem „Nein“.
    answerFamily("jule.brandt@privat.example", false);
    expect(card("Samstag bei uns?").shield).toMatchObject({ kind: "familie" });
    for (const names of ["a@b.example", "1234", "A, B", "Eins, Zwei, Drei, Vier, Fünf, Sechs"]) expect(setFamilyNames(names), names).toMatchObject({ ok: false });
    expect(setFamilyNames("")).toMatchObject({ ok: true });
    expect(card("Leiter").shield).toBeNull();
    expect(asked).toEqual([]);
  });

  it("hat eine eigene Tagesgrenze und fehlt ohne Schlüssel", async () => {
    await moveIn();
    answerAll();
    const { ask, asked } = listening();
    const id = idOf("Leiter");
    for (let count = 0; count < TURNS_PER_DAY; count += 1) expect(await askAboutMail(id, "kurz", "", { ask })).toMatchObject({ ok: true });
    expect(await askAboutMail(id, "kurz", "", { ask })).toMatchObject({ ok: false });
    expect(asked).toHaveLength(TURNS_PER_DAY);
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    expect(loadPost().claude).toBe(false);
    expect(await readLetter("Leiter")).toMatchObject({ claude: false });
    expect(await askAboutMail(id, "kurz", "", { ask })).toMatchObject({ ok: false });
  });

  it("überschreibt keinen Entwurf und nimmt keine halbe Antwort", async () => {
    await moveIn();
    answerAll();
    const id = idOf("Leiter");
    saveDraft(id, "Mein eigener Anfang");
    await askAboutMail(id, "antwort", "", { ask: listening().ask });
    expect(mailById(id)?.draft).toBe("Mein eigener Anfang");
    const broken: Ask = async () => ({ content: [{ type: "text", text: "Ich", citations: null }], stop_reason: "max_tokens" });
    expect(await askAboutMail(id, "antwort", "", { ask: broken })).toMatchObject({ ok: false });
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    const failing: Ask = async () => {
      throw Object.assign(new Error("Leiter von mika.sand@nachbarn.example"), { status: 500 });
    };
    expect(JSON.stringify(await askAboutMail(id, "antwort", "", { ask: failing }))).not.toMatch(/Leiter|mika/);
    expect(JSON.stringify(quiet.mock.calls)).not.toMatch(/Leiter|mika/);
  });

  it("lässt aus der Post nichts in Plan, Gespräch, Ideen, Claude-App, Karte oder Protokoll", async () => {
    const spies = (["log", "info", "warn", "error", "debug"] as const).map((name) => vi.spyOn(console, name).mockImplementation(() => {}));
    await moveIn();
    probe.deliver(MAIN, { from: ["Zacharias Zeisig", "zacharias@zeisignest.example"], subject: "Merkwort Quittenbrot", text: "Kannst du am Freitag das Merkwort Pflaumenmus mitbringen?" });
    probe.deliver(MAIN, { from: ["Tilda Distelfink", "tilda.distelfink@privat.example"], subject: "Merkwort Kürbis", text: "Oma bringt Kürbis mit." });
    await postTick({ at: Date.now() + 10 * 60_000 });
    setFamilyNames("Distelfink");
    protectSender("@dachsbau.example", "arbeit");
    answerFamily("tilda.distelfink@privat.example", true);
    await openLetter(idOf("Merkwort Kürbis"));
    const id = idOf("Merkwort Quittenbrot");
    await openLetter(id);
    saveDraft(id, "Merkwort Holunder");
    await trash(id);
    await bringBack(id);
    probe.cut();
    probe.trouble.login = true;
    forgetLine({ provider: "probe", address: MAIN });
    expect(await settle(id)).toMatchObject({ ok: false });
    await postTick({ at: Date.now() + 20 * 60_000 });
    create({ title: "Blumen gießen", day: nowLocal().day, time: null });

    const today = await loadToday();
    const { ask, asked } = listening("{}");
    await converse([{ role: "user", text: "Was steht in meiner Post?" }], today, {}, ask);
    await findIdeas(today, ask);
    const rpc = await answerRpc({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "heute", arguments: {} } }, async () => today);
    expect(asked).toHaveLength(2);
    const seen = JSON.stringify([today, asked, rpc, nextCard({ ...today, now: { ...today.now, time: "12:00" } }), spies.map(({ mock }) => mock.calls)]);
    expect(seen).toContain("Blumen gießen");
    expect(seen).not.toMatch(/Merkwort|Quittenbrot|Pflaumenmus|Holunder|Zeisig|zeisignest|Kürbis|Distelfink|dachsbau|privat\.example|Jule|post\.example|Kontoauszug|Befund|Elternabend|Spätschicht/i);
  });
});

describe("wer wen kennt", () => {
  const files = (folder: string): string[] =>
    readdirSync(folder).flatMap((name) => {
      const path = join(folder, name);
      return statSync(path).isDirectory() ? files(path) : /\.tsx?$/.test(name) && !/\.test\./.test(name) ? [path.replaceAll("\\", "/")] : [];
    });
  const sources = files("src").map((path) => ({ path, text: readFileSync(path, "utf8") }));
  const using = (pattern: RegExp) => sources.filter(({ text }) => pattern.test(text)).map(({ path }) => path).sort();

  it("nur die Route für den Tipp kennt den Weg zu Claude", () => {
    expect(using(/askAboutMail/)).toEqual(["src/app/api/post/claude/route.ts", "src/lib/post-claude.ts"]);
    const both = sources.filter(({ path, text }) => /\/post|lib\/post/.test(path) && /askClaude|@anthropic-ai/.test(text)).map(({ path }) => path);
    expect(both).toEqual(["src/lib/post-claude.ts"]);
  });

  it("Gespräch, Ideen, Claude-App, Plan und Hinweise kennen die Post nicht", () => {
    for (const name of ["gespraech", "ideen", "ideen-regeln", "mcp", "heute", "karte", "push", "vorschlag", "tipps", "alltag", "erinnerung"]) {
      const { text } = sources.find(({ path }) => path === `src/lib/${name}.ts`)!;
      expect(text, name).not.toMatch(/lib\/post|FROM mail|\bmail_|handeln\.(?:settle|trash|bringBack|laterMail|putIn|always|never|protect|queueReply|saveDraft|taskFromMail|forgetRule|answerFamily|answerQuestion|setFamilyNames)\b|post-familienname/);
    }
    expect(using(/(?:FROM|INTO|UPDATE) mail\b|(?:FROM|INTO|UPDATE) mail(?:box|_)/)).toEqual(["src/lib/post-ablage.ts"]);
    // Die innere Uhr stößt nur das Holen an.
    expect(sources.find(({ path }) => path === "src/lib/wecker.ts")!.text.match(/lib\/post[^"]*/g)).toEqual(["lib/post-holen"]);
  });

  it("jede Aktion und jede Route fragt nach der Anmeldung", () => {
    const actions = sources.find(({ path }) => path === "src/post-aktionen.ts")!.text.split("export async function ").slice(1);
    expect(actions.length).toBeGreaterThan(10);
    for (const action of actions) expect(action.slice(0, 220)).toMatch(/return act\(|await requireLogin\(\)/);
    for (const { path, text } of sources.filter((file) => file.path.startsWith("src/app/api/post/"))) expect(text, path).toMatch(/const denied = await checkOwnRequest\(request\);\s+if \(denied\) return denied;/);
  });
});
