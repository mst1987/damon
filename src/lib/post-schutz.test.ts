import { describe, expect, it } from "vitest";

import { contentShield, fold, isPrivate, NOBODY, shieldOf, shieldOfSender, type Checkable, type House, type ShieldKind } from "@/lib/post-schutz";

/** Erfundene Mails. Die Adressen enden auf `.example`, ausser wo es gerade auf die Endung ankommt. */
const mail = (from: string, subject = "Hallo", text = "Bis bald!", more: Partial<Checkable> = {}): Checkable => {
  const [, name, address] = /^(.*?)\s*<(.*)>$/.exec(from) ?? [null, "", from];
  return { from: { name, address }, subject, text, ...more };
};
const kind = (...given: Parameters<typeof mail>) => shieldOf(mail(...given))?.kind ?? null;
const house = (more: Partial<House>): House => ({ ...NOBODY, ...more });

describe("geschützt am Absender", () => {
  it.each<[string, ShieldKind]>([
    ["Musterbank <service@musterbank.example>", "bank"],
    ["Sparkasse Musterstadt <info@sparkasse-musterstadt.example>", "bank"],
    ["info@mail.volksbank-beispiel.example", "bank"],
    ["noreply@news.ing.de", "bank"],
    ["service@paypal.de", "bank"],
    ["kunden@hausrat-versicherung.example", "bank"],
    ["Praxis am Lindenplatz <termine@praxis-lindenplatz.example>", "gesundheit"],
    ["empfang@zahnaerzte-am-markt.example", "gesundheit"],
    ["info@klinikum-beispiel.example", "gesundheit"],
    ["service@tk.de", "gesundheit"],
    ["no-reply@doctolib.de", "gesundheit"],
    ["kontakt@dr-beispiel.example", "gesundheit"],
    ["post@uk-beispielstadt.example", "gesundheit"],
    ["poststelle@finanzamt-beispiel.nrw.de", "behoerde"],
    ["buergeramt@stadt-musterstadt.example", "behoerde"],
    ["noreply@elster.de", "behoerde"],
    ["kfz@landkreis-beispiel.example", "behoerde"],
    ["info@bva.bund.de", "behoerde"],
    ["office@example.gv.at", "behoerde"],
    ["help@agency.example.gov", "behoerde"],
    ["Sekretariat <post@grundschule-musterstadt.example>", "schule"],
    ["post@gymnasium-am-park.example", "schule"],
    ["leitung@kita-sonnenschein.example", "schule"],
    ["Hort Regenbogen <team@regenbogen.example>", "schule"],
    ["pruefungsamt@uni-musterstadt.example", "schule"],
    ["service@hs-musterstadt.example", "schule"],
    ["studium@hochschule-beispiel.example", "schule"],
    ["noreply@college.example.ac.uk", "schule"],
    ["noreply@musterschule.schulmanager.example", "schule"],
    ["noreply@iserv-musterstadt.example", "schule"],
    ["Elternbeirat 3b <beirat@verteiler.example>", "schule"],
    ["ausbildung@werk.example", "schule"],
    ["Personalabteilung <post@werk.example>", "arbeit"],
    ["hr@werk.example", "arbeit"],
    ["bewerbung@werk.example", "arbeit"],
    ["jobs@werk.example", "arbeit"],
    ["lohnbuero@werk.example", "arbeit"],
  ])("%s", (from, expected) => expect(kind(from)).toBe(expected));
});

describe("geschützt am Inhalt, auch von einer harmlosen Adresse", () => {
  const friend = "Jule <jule@freunde.example>";
  it.each<[ShieldKind, string, string]>([
    ["bank", "Dein Kontoauszug", "liegt bereit"],
    ["bank", "Urlaub", "Überweis es bitte auf DE89 3704 0044 0532 0130 00, danke!"],
    ["bank", "Urlaub", "Mein Konto in Wien: AT61 1904 3002 3457 3201"],
    ["bank", "Urlaub", "Karte 4111 1111 1111 1111, gültig bis 09/29"],
    ["bank", "Neue Bankverbindung", "Ab Januar gilt sie."],
    ["gesundheit", "WG: Ihr Befund", "Kannst du mal draufschauen?"],
    ["gesundheit", "Fwd: Termin", "---------- Weitergeleitete Nachricht ----------\nVon: Empfang <termine@lindenplatz.example>\nSehr geehrte Patientin, Ihre Laborwerte sind da."],
    ["gesundheit", "Frage", "Ich war gestern beim Zahnarzt."],
    ["gesundheit", "Krankmeldung", "Ich bin bis Freitag krankgeschrieben."],
    ["gesundheit", "Your appointment", "Your test results are ready at the clinic."],
    ["behoerde", "Bescheid", "Ihr Steuerbescheid für 2026 ist da."],
    ["behoerde", "Fwd: Anhörung", "Aktenzeichen 12 C 345/26, Bußgeldstelle"],
    ["behoerde", "Der Brief", "Anbei der Bescheid vom 3. Januar."],
    ["behoerde", "Termin", "Dein Termin beim Bürgeramt steht."],
    ["code", "Anmeldung", "Dein Bestätigungscode lautet 482913."],
    ["code", "482913 ist dein Code", "Gib ihn niemandem."],
    ["code", "Willkommen", "Code: 4F7K2Q"],
    ["code", "Willkommen", "Gib 482 913 ein, um dich anzumelden."],
    ["code", "Sign in", "Use 48-29-13 as your verification code"],
    ["code", "Sicherheit", "Setze hier dein Passwort zurück: https://konto.example/neu"],
    ["code", "Hinweis", "Ihre TAN für den Auftrag: 993817"],
    ["code", "Deine Wohnung", "PIN für die Haustür ist 4711"],
    ["code", "Zugang", "Hier ist dein Magic Link."],
    ["code", "Neue Anmeldung", "Warst du das?"],
    ["schule", "Elternabend", "Am Dienstag um 19 Uhr."],
    ["schule", "Dienstag", "Die Klassenlehrerin möchte mit uns reden."],
    ["schule", "Zeugnis", "Gibt es am Freitag."],
    ["schule", "Neuer Stundenplan", "Gilt ab Montag."],
    ["schule", "Ausflug", "Liebe Eltern, am Montag geht es in den Zoo."],
    ["schule", "Die 3b fährt weg", "Jede Klasse 3b braucht Gummistiefel."],
    ["schule", "Die Kitaplätze", "Sind vergeben."],
    ["schule", "Die Schulzeit", "Ist bald vorbei."],
    ["schule", "Schultüte", "Wer bastelt mit?"],
    ["schule", "Die Schüler", "Kommen um acht."],
    ["schule", "Klausur", "Ist verschoben."],
    ["schule", "Immatrikulation", "Bitte bis Mai."],
    ["schule", "Dein Berichtsheft", "Fehlt noch."],
    ["schule", "Hallo", "The teacher sent the homework."],
    ["arbeit", "Gehaltsabrechnung Januar", "Liegt bei."],
    ["arbeit", "Arbeitsvertrag", "Bitte unterschreiben."],
    ["arbeit", "Dienstplan", "Für die nächste Woche."],
    ["arbeit", "Neuer Schichtplan", "Hängt aus."],
    ["arbeit", "Frage", "Kannst du meine Schicht am Samstag übernehmen?"],
    ["arbeit", "Dein Urlaubsantrag", "Ist genehmigt."],
    ["arbeit", "Frage", "Was sagt dein Arbeitgeber dazu?"],
    ["arbeit", "Deine Bewerbung", "Danke dafür!"],
    ["arbeit", "Kündigung", "Zum 31. März."],
    ["arbeit", "Arbeitszeugnis", "Anbei."],
    ["arbeit", "Morgen", "Mein Chef hat gefragt, ob du kommst."],
    ["arbeit", "Morgen", "Ich bin noch auf der Arbeit."],
    ["arbeit", "Morgen", "Ich muss am Samstag leider arbeiten."],
    ["arbeit", "Your payslip", "Please see attached."],
    ["familie", "Sonntag", "Mama hat Geburtstag."],
    ["familie", "Sonntag", "Kommen deine Eltern auch?"],
    ["familie", "Sonntag", "Mein kleiner Bruder ist da."],
    ["familie", "Familientreffen", "Wer bringt Kuchen mit?"],
    ["familie", "Sunday", "My sister is in town."],
  ])("%s: %s", (expected, subject, text) => expect(kind(friend, subject, text)).toBe(expected));

  it("liest Namen von Anhängen und Ziele von Links", () => {
    expect(kind(friend, "Anbei", "Schau mal", { attachments: ["Scan_Arztbrief-2026.pdf"] })).toBe("gesundheit");
    expect(kind(friend, "Anbei", "Schau mal", { attachments: ["Kontoauszug_12.pdf"] })).toBe("bank");
    expect(kind(friend, "Anbei", "Schau mal hier", { hosts: ["www.sparkasse-beispiel.example"] })).toBe("bank");
    expect(kind(friend, "Anbei", "Schau mal", { attachments: ["Dienstplan_KW3.xlsx"] })).toBe("arbeit");
    expect(kind(friend, "Anbei", "Schau mal", { attachments: ["Elternbrief-Januar.pdf"] })).toBe("schule");
    expect(kind(friend, "Anbei", "Schau mal hier", { hosts: ["grundschule-musterstadt.example"] })).toBe("schule");
  });
});

describe("Tricks", () => {
  it("lässt sich vom Anzeigenamen schützen, aber nie entlasten", () => {
    expect(kind("Sparkasse Service <x81@blumen.example>")).toBe("bank");
    expect(kind("Oma Erna <info@sparkasse-musterstadt.example>")).toBe("bank");
    expect(kind("Dr. med. Beispiel <praxispost@post.example>")).toBe("gesundheit");
    expect(kind("Stadt Musterstadt <antwort@versand.example>")).toBe("behoerde");
    expect(kind("ING <kunden@versand.example>")).toBe("bank");
  });

  it("sieht durch unsichtbare und nachgemachte Buchstaben", () => {
    expect(kind("Jule <jule@freunde.example>", "Hallo", "Dein Be\u00adstätigungs\u200bcode")).toBe("code");
    expect(kind("Ѕраrkasse <x@blumen.example>")).toBe("bank");
    expect(kind("Jule <jule@freunde.example>", "Hallo", "４８２９１３ ist dein Code")).toBe("code");
    expect(kind("Jule <jule@freunde.example>", "Hallo", "Beim A\u0308rztehaus")).toBe("gesundheit");
  });

  it("achtet auf eine andere Antwortadresse", () => {
    expect(kind("Service <mailer@versand.example>", "Hallo", "Gern", { replyTo: "info@musterbank.example" })).toBe("bank");
  });

  it("gibt im Zweifel nichts frei", () => {
    expect(kind("Jule <>")).toBe("unklar");
    expect(kind("Jule <jule@freunde.example>", "Hallo", "Bis bald", { complete: false })).toBe("unklar");
    expect(kind("Jule <jule@freunde.example>", "Hallo", "\ufffd\ufffd\ufffd\ufffd \ufffd")).toBe("unklar");
  });
});

describe("was der Nutzer selbst einträgt", () => {
  const own = house({ entries: [{ sender: "jule@freunde.example", kind: "eigene" }, { sender: "@firma.example", kind: "arbeit" }, { sender: "@lindenhof.example", kind: "schule" }, { sender: "kim@post.example", kind: "familie" }] });

  it("gilt für eine Adresse oder alles von dort", () => {
    expect(shieldOf(mail("Jule <JULE@freunde.example>"), own)?.kind).toBe("eigene");
    expect(shieldOf(mail("kim@post.firma.example"), own)).toEqual({ kind: "arbeit", reason: "Da geht es um deine Arbeit." });
    expect(shieldOf(mail("leitung@lindenhof.example"), own)?.kind).toBe("schule");
    expect(shieldOf(mail("kim@post.example"), own)).toEqual({ kind: "familie", reason: "Da geht es um Familie." });
    expect(shieldOf(mail("kim@andere-firma.example"), own)).toBeNull();
    expect(shieldOf(mail("x@y.example", "Hallo", "Gern", { replyTo: "jule@freunde.example" }), own)?.kind).toBe("eigene");
  });

  it("gilt auch für Weitergeleitetes, Erwähntes und Links von dort", () => {
    expect(shieldOf(mail("Ben <ben@turnverein.example>", "Fwd: Montag", "Von: Kim <kim@firma.example>\nBis neun!"), own)?.kind).toBe("arbeit");
    expect(shieldOf(mail("Ben <ben@turnverein.example>", "Montag", "Schreib an info@firma.example."), own)?.kind).toBe("arbeit");
    expect(shieldOf(mail("Ben <ben@turnverein.example>", "Montag", "Schau mal", { hosts: ["intern.firma.example:8443"] }), own)?.kind).toBe("arbeit");
    expect(shieldOf(mail("Ben <ben@turnverein.example>", "Montag", "Schreib an info@andere-firma.example."), own)).toBeNull();
  });
});

describe("Familie", () => {
  const unknown = "Jule <jule@privat.example>";

  it("vermutet sie hinter jeder privaten Adresse, bis der Nutzer etwas gesagt hat", () => {
    expect(shieldOf(mail(unknown))).toEqual({ kind: "familie", reason: "Das könnte Familie sein.", ask: "jule@privat.example" });
    expect(shieldOf(mail("Laden <mailer@versand.example>", "Hallo", "Gern", { replyTo: "Jule@Privat.example" }))?.ask).toBe("jule@privat.example");
    expect(shieldOf(mail(unknown), house({ strangers: ["jule@privat.example"] }))).toBeNull();
    expect(shieldOf(mail(unknown), house({ entries: [{ sender: "jule@privat.example", kind: "familie" }] }))).toEqual({ kind: "familie", reason: "Da geht es um Familie." });
  });

  it("hebt mit „Nein“ nur die Vermutung auf, sonst nichts", () => {
    const no = house({ strangers: ["jule@privat.example"], names: ["Beispiel"] });
    const judge = (subject: string, text: string, from = unknown) => shieldOf(mail(from, subject, text), no);
    expect(judge("Hallo", "Dein Code: 482913")?.kind).toBe("code");
    expect(judge("Befund", "Liegt bei")?.kind).toBe("gesundheit");
    expect(judge("Dienstplan", "Liegt bei")?.kind).toBe("arbeit");
    expect(judge("Hallo", "Mama kommt auch.")).toEqual({ kind: "familie", reason: "Da geht es um Familie." });
    expect(judge("Hallo", "Bis bald", "Jule Beispiel <jule@privat.example>")).toEqual({ kind: "familie", reason: "Da geht es um Familie." });
    expect(shieldOf(mail(unknown, "Hallo", "Gern", { replyTo: "kim@privat.example" }), no)?.ask).toBe("kim@privat.example");
  });

  it("achtet darauf, wer in Weitergeleitetem und im alten Verlauf schreibt", () => {
    const from = "Ben <ben@turnverein.example>";
    expect(shieldOf(mail(from, "Fwd: Sonntag", "Schau mal.\n\nVon: Kim <kim@privat.example>\nGesendet: Montag\nAn: ich@post.example\n\nIch komme später."))?.ask).toBe("kim@privat.example");
    expect(shieldOf(mail(from, "Re: Sonntag", "Gut!\n\nAm Montag, 4. Januar 2027 um 10:12 schrieb Kim Langername\n<kim@privat.example>:\n> Ich komme später."))?.ask).toBe("kim@privat.example");
    expect(shieldOf(mail(from, "Re: Sonntag", "Gut!\n\nAm Montag schrieb Kim Beispiel <kim@werk.example>:\n> Ich komme."), house({ names: ["Beispiel"] }))?.kind).toBe("familie");
    // Im Verlauf steht er auch selbst, mit seinem eigenen Namen.
    expect(shieldOf(mail(from, "Re: Sonntag", "Gut!\n\nAm Montag schrieb Max Beispiel <ich@privat.example>:\n> Ich komme."), house({ names: ["Beispiel"], me: ["ich@privat.example"] }))).toBeNull();
    expect(shieldOf(mail(from, "Fwd: Sonntag", "Von: Kim <kim@werk.example>\nAn: Max Beispiel <max@alt.example>\n\nBis dann"), house({ names: ["Beispiel"] }))).toBeNull();
  });

  it.each([
    ["Erika Beispiel <erika@blumen.example>", "Beispiel"],
    ["erika.beispiel@blumen.example", "beispiel"],
    ["erikabeispiel@blumen.example", "Beispiel"],
    ["hallo@familie-beispiel.example", "Beispiel"],
    ["Beispiel, Erika <e@blumen.example>", "Beispiel"],
    ["Erika Mueller <e@blumen.example>", "Müller"],
    ["Erika Müller <e@blumen.example>", "Mueller"],
    ["Erika Blum-Beispiel <e@blumen.example>", "Beispiel"],
    ["Erika Blum <e@garten.example>", "Blum-Beispiel"],
    ["Erika von der Au <e@garten.example>", "von der Au"],
  ])("erkennt den Familiennamen: %s", (from, name) => expect(shieldOf(mail(from), house({ names: [name] }))?.kind).toBe("familie"));

  it("verwechselt Familiennamen nicht mit etwas anderem", () => {
    expect(shieldOf(mail("Paula von der Heide <p@garten.example>"), house({ names: ["von der Au"] }))).toBeNull();
    expect(shieldOf(mail("Laura Blum <l@garten.example>"), house({ names: ["Au"] }))).toBeNull();
  });

  it("kennt die Anbieter, bei denen jeder wohnt", () => {
    for (const host of ["web.de", "gmx.net", "gmail.com", "googlemail.com", "t-online.de", "outlook.de", "hotmail.co.uk", "yahoo.com", "icloud.com", "me.com", "posteo.de", "proton.me", "bluewin.ch"]) expect(isPrivate(`x@${host}`), host).toBe(true);
    for (const host of ["firma.example", "web.de.example", "shop.web.de", "netz.example", "notweb.de"]) expect(isPrivate(`x@${host}`), host).toBe(false);
  });

  it("weiss auch ohne den Text Bescheid", () => {
    const from = { name: "Jule", address: "jule@privat.example" };
    expect(shieldOfSender({ from }, null, NOBODY)?.ask).toBe("jule@privat.example");
    expect(shieldOfSender({ from }, "bank", NOBODY)).toEqual({ kind: "bank", reason: "Da geht es um Bank oder Konto." });
    expect(shieldOfSender({ from }, null, house({ strangers: ["jule@privat.example"] }))).toBeNull();
    expect(shieldOfSender({ from }, "arbeit", house({ strangers: ["jule@privat.example"] }))?.kind).toBe("arbeit");
  });

  it("merkt sich eine Vermutung nie als Inhalt", () => expect(contentShield(mail(unknown))).toBeNull());
});

describe("frei bleibt, was nichts davon ist", () => {
  it.each([
    ["Jule <jule@freunde.example>", "Samstag", "Kommst du zum Grillen? Gib mir kurz Bescheid, ich bringe Schwarztee mit."],
    ["Jule <jule@freunde.example>", "Kino", "Wir sehen uns am 12.01.2027 um 18:30 Uhr, Saal 4. Kannst du mir die 20 € später überweisen?"],
    ["Ben Franke <ben@turnverein.example>", "Trikots", "Insgesamt 14 Stück, zusammen 280,00 €. Welche Größe brauchst du?"],
    ["Fahrradladen <hallo@radwerk.example>", "Dein Rad ist fertig", "Du kannst es bis Freitag abholen. Auftragsnummer 482913."],
    ["Lena Ingenhoven <lena@agentur.example>", "Entwurf", "Magst du bis Mittwoch draufschauen? Bundesliga läuft ja erst am Samstag."],
    ["Stadtwerke Beispiel <info@stadtwerke-beispiel.example>", "Ablesung", "Bitte lies deinen Zähler ab."],
    ["Nikita Schulz <nikita@schulz-garten.example>", "Entschuldigung", "Der Wettbewerb war am Dienstag. Meine Schulter tut weh, und die Schulden zahle ich bald."],
    ["Mia Schulte <mia@freunde.example>", "Ankündigung", "Wir ziehen um, der Arbeitsspeicher kommt mit."],
    ["Sommerhof <hallo@sommerhof.example>", "Zimmer", "Wir haben vom 3. bis 7. Mai noch etwas frei. Sag mir Bescheid zu welcher Uhrzeit du ankommst."],
  ])("%s: %s", (from, subject, text) => expect(kind(from, subject, text)).toBeNull());
});

it("bleibt auch bei bösartig langen Texten schnell", () => {
  const begin = performance.now();
  for (const text of ["a".repeat(250_000), "code ".repeat(50_000), "1 ".repeat(120_000), "de12 ".repeat(50_000), "bestellung ".repeat(22_000) + "anmelden 1", "arz".repeat(80_000), "-".repeat(200_000), "schul".repeat(50_000), "muss ".repeat(50_000), "von: a@".repeat(35_000), "von: a\n".repeat(35_000), "a@b.".repeat(60_000)]) {
    shieldOf(mail("x@y.example", "Hallo", text), house({ names: ["Beispiel"], entries: [{ sender: "@firma.example", kind: "arbeit" }] }));
  }
  expect(performance.now() - begin).toBeLessThan(4000);
});

it("macht gleich, was gleich aussieht", () => {
  expect(fold("Ärztehaus ＧＲÖẞE é")).toBe("aerztehaus groesse e");
});
