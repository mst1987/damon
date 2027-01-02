import { fold, type Shield } from "@/lib/post-schutz";
import { addDays, isDay, isTime, weekday } from "@/lib/zeit";

/**
 * Wie Damon die Post sortiert: nach Absender, Betreff und dem, was er gelernt
 * hat. Rein und auf dem eigenen Server, kein Wort davon geht nach aussen.
 *
 * Zwei Schritte: `recognise` liest einmal heraus, was in der Mail steht, `place`
 * legt sie in ein Fach und sagt dazu, warum. Der zweite läuft nach jeder
 * Korrektur noch einmal, dafür genügt das Gemerkte.
 */

export const FOLDERS = ["wichtig", "antworten", "erledigen", "lesen", "werbung"] as const;
export type Folder = (typeof FOLDERS)[number];
export const FOLDER_NAMES: Record<Folder, string> = {
  wichtig: "Wichtig",
  antworten: "Antworten",
  erledigen: "Zu erledigen",
  lesen: "Lesen",
  werbung: "Werbung",
};
export const isFolder = (value: unknown): value is Folder => FOLDERS.some((folder) => folder === value);

export type Attachment = { name: string; kind: string; size: number };
/** Abbestellen ist immer nur ein Vorschlag. `target` ist, was der Nutzer davon sieht. */
export type Unsubscribe = { way: "seite" | "mail"; href: string; target: string };

/** Was Damon in einer Mail erkannt hat. Liegt als JSON bei ihr. */
export type Facts = {
  /** Ein Mensch, kein Verteiler und kein Automat. */
  person: boolean;
  /** Geht an viele. */
  bulk: boolean;
  promo: boolean;
  question: boolean;
  invoice: boolean;
  /** Bezahlt oder wird abgebucht: Es ist nichts zu tun. */
  settled: boolean;
  /** In Cent. */
  amount: number | null;
  due: string | null;
  appointment: { day: string; time: string | null } | null;
  unsubscribe: Unsubscribe | null;
  attachments: Attachment[];
  /** Auf diese Adresse nimmt niemand Antworten an. */
  noReply: boolean;
  /** Ein Satz, wenn Name und Adresse nicht zusammenpassen. */
  warning: string | null;
};

export type Incoming = {
  from: { name: string; address: string };
  subject: string;
  /** Nur das Neue, ohne alten Verlauf. */
  text: string;
  headers: Readonly<Record<string, string>>;
  attachments: readonly Attachment[];
  day: string;
};

// --- Datum -------------------------------------------------------------------

const MONTHS = ["jan", "feb", "mae", "apr", "mai", "jun", "jul", "aug", "sep", "okt", "nov", "dez"];
const ENGLISH = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const WEEKDAYS = ["montag", "dienstag", "mittwoch", "donnerstag", "freitag", "samstag", "sonntag"];
const DATE =
  /(?<![\d.,])(?:(\d{4})-(\d{2})-(\d{2})|(\d{1,2})\. ?(\d{1,2})\.(?: ?(\d{4}|\d{2})(?!\d|[.:]\d| ?uhr))?|(\d{1,2})\. ?(jan|feb|maerz|mrz|apr|mai|jun|jul|aug|sep|okt|nov|dez)[a-z]*\.?(?: (\d{4}))?|(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]* (\d{1,2})(?:st|nd|rd|th)?,?(?: (\d{4}))?|(montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)(?![a-z])|(heute|morgen|uebermorgen)(?![a-z]))/g;

const two = (value: number) => String(value).padStart(2, "0");

/** Ein Tag ohne Jahr meint den nächsten; ein paar Wochen zurück darf er liegen. */
function dayFrom(year: string | undefined, month: number, date: number, base: string): string | null {
  if (year) {
    const day = `${year.length === 2 ? `20${year}` : year}-${two(month)}-${two(date)}`;
    return isDay(day) ? day : null;
  }
  const own = Number(base.slice(0, 4));
  const day = [own - 1, own, own + 1].map((candidate) => `${candidate}-${two(month)}-${two(date)}`).find((candidate) => isDay(candidate) && candidate >= addDays(base, -45));
  return day ?? null;
}

type Dated = { day: string; at: number; end: number };

/** Alle Tage, die in einem Text stehen. `text` kommt schon gefaltet herein. */
export function datesIn(text: string, base: string): Dated[] {
  return [...text.matchAll(DATE)].flatMap((match): Dated[] => {
    const [whole, isoYear, isoMonth, isoDay, date, month, year, date2, name, year2, english, date3, year3, weekName, near] = match;
    let day: string | null = null;
    if (isoYear) day = dayFrom(isoYear, Number(isoMonth), Number(isoDay), base);
    else if (date) day = dayFrom(year, Number(month), Number(date), base);
    else if (name) day = dayFrom(year2, MONTHS.indexOf(name === "maerz" || name === "mrz" ? "mae" : name) + 1, Number(date2), base);
    else if (english) day = dayFrom(year3, ENGLISH.indexOf(english) + 1, Number(date3), base);
    else if (weekName) day = addDays(base, ((WEEKDAYS.indexOf(weekName) + 1 - weekday(base) + 7) % 7) || 7);
    else if (near) day = addDays(base, near === "heute" ? 0 : near === "morgen" ? 1 : 2);
    return day ? [{ day, at: match.index, end: match.index + whole.length }] : [];
  });
}

// --- Erkennen ----------------------------------------------------------------

const DUE_BEFORE = /(?:faellig|zahlbar|frist|spaetestens|bis(?: zum| einschliesslich| spaetestens)?|zahlungsziel|einzahlung|deadline|due(?: by| on| date)?|until|no later than)[^.!?\n]{0,24}$/;
const DUE_WORDS = /faellig|zahlbar|frist|spaetestens|zahlungsziel|deadline|due (?:by|on|date)|zu zahlen|ueberweisen|begleichen|einreichen|abgeben|zurueck ?senden|rueckmeldung|antwort(?:en)? bis|anmelde(?:schluss|frist)|verlaengern|kuendig/;
const MEETING = /termin|treffen|besprechung|verabredung|reservierung|einladung|untersuchung|appointment|meeting|reservation|besichtigung|abholung/;
const INVOICE = /(?:^|[^a-z])(?:[a-z]*rechnung(?:snummer|sbetrag)?|zahlungserinnerung|mahnung|zahlungsaufforderung|beitragsrechnung|abschlag|invoice)(?![a-z])/;
const SETTLED = /(?:wird|werden|haben wir|wurde|wurden)[^!?\n]{0,80}(?:abgebucht|eingezogen|abbuchen|einziehen)|per (?:sepa-?)?lastschrift|bereits (?:bezahlt|beglichen)|zahlung[^.!?\n]{0,20}(?:eingegangen|erhalten)|(?:dank|danke) fuer (?:ihre|deine|die) zahlung|bezahlt mit|payment received|has been paid/;
const PROMO = /rabatt|gutschein|(?:^|[^a-z])sale(?![a-z])|\d ?% |\d ?%$|prozent auf|angebot|nur heute|nur noch|jetzt (?:sichern|bestellen|shoppen|entdecken|kaufen|zugreifen)|spar(?:en|e|preis)|deal|aktion(?![a-z])|gratis|kostenlos|black friday|versandkostenfrei|neu im shop|kollektion|gewinnspiel|% off|discount|shop now/g;
const NO_REPLY = /(?:^|[._-])(?:no-?_?reply|do-?not-?reply|nicht-?antworten|keine-?antwort|noreply|bounce|mailer-daemon|notifications?|automat(?:ic|isch)?)(?:[._@+-]|$)/;
const ROLE = /^(?:info|service|support|kontakt|contact|hello|hallo|team|news|newsletter|rechnung(?:en)?|billing|shop|bestellung(?:en)?|order|orders|kundenservice|kundendienst|marketing|post|mail|office|sales|vertrieb|buchhaltung|verwaltung|presse|jobs|admin|system|updates?|alerts?|mitglieder|community)(?:[._+-]|@)/;
const QUESTION = /[a-zäöüß0-9)"“] ?\?(?:\s|$|["“)])/i;
const MONEY = /(?:(?:€|eur) ?(\d{1,3}(?:[. ]\d{3})+|\d{1,7})(?:[,.](\d{2}))?(?!\d))|(?:(?<![\d.,])(\d{1,3}(?:[. ]\d{3})+|\d{1,7})(?:[,.](\d{2}))?(?:,-)? ?(?:€|euro?(?![a-z])))/g;
const TOTAL = /(?:gesamt|summe|betrag|zu zahlen|offen|faellig|total|amount)[^.!?\n]{0,40}$/;
const TIME = /(?:um|ab|gegen|von|at)? ?(?<![\d.:,])(\d{1,2})(?:[:.](\d{2}))? ?(?:uhr|h(?![a-z]))|(?:um|at) (\d{1,2}):(\d{2})/;

function amountIn(text: string): number | null {
  const found = [...text.matchAll(MONEY)].slice(0, 60).map((match) => ({
    cents: Number((match[1] ?? match[3]).replace(/[. ]/g, "")) * 100 + Number(match[2] ?? match[4] ?? 0),
    total: TOTAL.test(text.slice(Math.max(0, match.index - 60), match.index)),
  }));
  const totals = found.filter(({ total }) => total);
  const best = Math.max(0, ...(totals.length > 0 ? totals : found).map(({ cents }) => cents));
  return best > 0 && best < 100_000_000 ? best : null;
}

function dueIn(text: string, dates: readonly Dated[], base: string): string | null {
  const days = dates
    .filter(({ day, at, end }) => {
      const before = text.slice(Math.max(0, at - 50), at);
      if (day < base || !DUE_BEFORE.test(before)) return false;
      // „vom 3. bis 7. Mai“ ist ein Zeitraum, „Bis Samstag!“ ein Gruss.
      if (/(?:vom|von|zwischen) (?:\d{1,2}\.|[a-z]{4,10}tag)[^!?\n]{0,16}bis(?: zum)? ?$/.test(before)) return false;
      return !(/(?:^|[\n.!?,] ?)(?:also |dann )?bis (?:dann |am |zum )*$/.test(before) && /^ ?(?:[!.,\n]|$)/.test(text.slice(end, end + 2)));
    })
    .map(({ day }) => day);
  const within = /(?:innerhalb|binnen|in)(?: von)? (\d{1,2}|einer|zwei|drei|vier) (tagen?|wochen?)/.exec(text);
  if (within && DUE_WORDS.test(text)) {
    const count = { einer: 1, zwei: 2, drei: 3, vier: 4 }[within[1]] ?? Number(within[1]);
    days.push(addDays(base, count * (within[2].startsWith("woche") ? 7 : 1)));
  }
  return days.sort()[0] ?? null;
}

function appointmentIn(text: string, dates: readonly Dated[], base: string): Facts["appointment"] {
  for (const { day, at, end } of dates) {
    if (day < base || !MEETING.test(text.slice(Math.max(0, at - 70), end + 40))) continue;
    const match = TIME.exec(text.slice(end, end + 40));
    const time = match ? `${two(Number(match[1] ?? match[3]))}:${match[2] ?? match[4] ?? "00"}` : null;
    return { day, time: time && isTime(time) ? time : null };
  }
  return null;
}

const host = (address: string) => address.slice(address.lastIndexOf("@") + 1).toLowerCase();

/** Der Weg zum Abbestellen, so wie ihn die Mail selbst nennt. Damon geht ihn nie von allein. */
export function unsubscribeIn(header: string | undefined): Unsubscribe | null {
  const ways = [...(header ?? "").slice(0, 4000).matchAll(/<([^<>\s]{5,1500})>/g)].flatMap(([, raw]): Unsubscribe[] => {
    try {
      const url = new URL(raw);
      if (url.protocol === "https:") return [{ way: "seite", href: url.href, target: url.host }];
      const address = url.protocol === "mailto:" ? decodeURIComponent(url.pathname) : "";
      return /^[^\s@,<>"]+@[^\s@,<>"]+$/.test(address) ? [{ way: "mail", href: `mailto:${address}`, target: address }] : [];
    } catch {
      return [];
    }
  });
  return ways.find(({ way }) => way === "seite") ?? ways[0] ?? null;
}

/** Nennt der Name eine andere Adresse oder ein Haus, zu dem die Adresse nicht passt? */
function mismatch({ name, address }: Incoming["from"]): string | null {
  const shown = fold(name);
  const real = fold(host(address));
  const named = /[a-z0-9._-]+@((?:[a-z0-9-]+\.)+[a-z]{2,})/.exec(shown)?.[1] ?? /(?:^|\s)(?:www\.)?((?:[a-z0-9-]+\.)+(?:de|com|net|org|eu|at|ch|info|example))(?:\s|$)/.exec(shown)?.[1];
  const base = (value: string) => value.split(".").slice(-2).join(".");
  if (named && base(named) !== base(real)) return "Der Name nennt eine andere Adresse als die, von der sie kommt.";
  const house = /sparkasse|volksbank|[a-z]*bank(?![a-z])|paypal|klarna|finanzamt|zoll(?![a-z])|polizei|elster|amazon|(?:^|\s)dhl(?![a-z])|telekom/.exec(shown)?.[0].trim();
  if (house && !real.replace(/[^a-z0-9]/g, "").includes(house)) return "Der Name passt nicht zur Adresse. Sei vorsichtig mit Links und Geld.";
  return null;
}

export function recognise(mail: Incoming): Facts {
  const { from, headers, day } = mail;
  const subject = fold(mail.subject);
  const text = fold(mail.text.slice(0, 30_000));
  const all = `${subject}\n${text}`;
  const address = from.address.toLowerCase();

  const unsubscribe = unsubscribeIn(headers["list-unsubscribe"]);
  const bulk = unsubscribe !== null || Boolean(headers["list-id"]) || /bulk|list|junk/i.test(headers.precedence ?? "") || /^(?:news|newsletter|mailing|marketing)[._@+-]/.test(address);
  const automatic = /^auto-(?!no)|generated|replied/i.test(headers["auto-submitted"] ?? "") || Boolean(headers["x-auto-response-suppress"]);
  const noReply = NO_REPLY.test(address);
  const person = !bulk && !automatic && !noReply && address !== "" && !ROLE.test(address);

  const dates = datesIn(all, day);
  const invoice = INVOICE.test(subject) || (INVOICE.test(text) && amountIn(text) !== null && !bulk);
  const due = dueIn(all, dates, day);
  const promos = (all.match(PROMO) ?? []).length + (subject.match(PROMO) ?? []).length;
  return {
    person,
    bulk,
    promo: bulk && promos >= 2,
    question: !bulk && QUESTION.test(mail.text.replace(/https?:\/\/\S+/g, "").slice(0, 30_000)),
    invoice,
    settled: SETTLED.test(all),
    amount: invoice || due ? amountIn(all) : null,
    due,
    appointment: bulk ? null : appointmentIn(all, dates, day),
    unsubscribe,
    attachments: mail.attachments.slice(0, 30).map((file) => ({ ...file })),
    noReply,
    warning: mismatch(from),
  };
}

/** Wenn sich eine Mail nicht lesen lässt: nichts behaupten. */
export const NOTHING: Facts = {
  person: false, bulk: false, promo: false, question: false, invoice: false, settled: false, amount: null, due: null,
  appointment: null, unsubscribe: null, attachments: [], noReply: false, warning: null,
};

// --- Einordnen ---------------------------------------------------------------

/** Was Damon über einen Absender weiss. */
export type Knowledge = {
  /** Der Nutzer hat dorthin schon geschrieben. */
  known: boolean;
  /** Was er aus Korrekturen gelernt hat. */
  rule: Folder | "nie-wichtig" | null;
};

const euro = (cents: number) => `${new Intl.NumberFormat("de-DE", { minimumFractionDigits: 2 }).format(cents / 100)} €`;
export const formatAmount = euro;
const dateText = (day: string) => new Intl.DateTimeFormat("de-DE", { day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));

export function place(
  { facts, shield, answered }: { facts: Facts; shield: Shield | null; answered: boolean },
  { known, rule }: Knowledge
): { folder: Folder; reason: string } {
  const put = (folder: Folder, reason: string) => ({ folder, reason });
  if (facts.warning) return put("lesen", "Name und Adresse passen nicht zusammen.");
  if (rule === "wichtig") return put("wichtig", "Diesen Absender willst du immer vorn haben.");
  if (rule && rule !== "nie-wichtig") return put(rule, "Solche hast du immer hierhin gelegt.");

  const { amount, due, settled, invoice, appointment } = facts;
  const calm = (folder: "wichtig" | "antworten", reason: string) =>
    rule === "nie-wichtig" ? put("lesen", "Von dort ist dir meist nichts wichtig.") : put(folder, reason);

  if (facts.promo && !invoice) return put("werbung", "Ein Verteiler, und er will etwas verkaufen.");
  if (shield?.kind === "code" && !facts.bulk) return put("lesen", "Darin steht etwas zum Anmelden, das gilt meist nur kurz.");
  if (invoice && settled) return put("lesen", amount ? `${euro(amount)}, da musst du nichts tun.` : "Schon bezahlt, da musst du nichts tun.");
  if (invoice) {
    const sum = amount ? `Rechnung über ${euro(amount)}` : "Eine Rechnung";
    return put("erledigen", due ? `${sum}, fällig am ${dateText(due)}.` : `${sum}.`);
  }
  if (due && !facts.bulk) return put("erledigen", `Frist bis ${dateText(due)}.`);
  if (facts.bulk) return put("lesen", "Geht an viele, nicht nur an dich.");
  if (answered) return put("lesen", "Darauf hast du schon geantwortet.");
  if (appointment) return calm("wichtig", `Ein Termin am ${dateText(appointment.day)}${appointment.time ? ` um ${appointment.time}` : ""}.`);
  if (facts.question && (facts.person || known)) return calm("antworten", known ? "Eine Frage von jemandem, dem du schon geschrieben hast." : "Da fragt dich jemand etwas.");
  if (known) return calm("wichtig", "Du hast dort schon geantwortet.");
  if (shield?.kind === "behoerde") return calm("wichtig", "Post vom Amt.");
  if (shield?.kind === "gesundheit") return calm("wichtig", "Es geht um Gesundheit.");
  if (shield?.kind === "schule") return calm("wichtig", "Es geht um Schule oder Ausbildung.");
  if (shield?.kind === "arbeit") return calm("wichtig", "Es geht um deine Arbeit.");
  if (shield?.kind === "familie" && !shield.ask) return calm("wichtig", "Es geht um Familie.");
  if (facts.person) return calm("wichtig", "Da schreibt dir ein Mensch, kein Verteiler.");
  return put("lesen", "Eine automatische Nachricht.");
}

// --- Aufgabe daraus ----------------------------------------------------------

export type TaskIdea = { title: string; day: string | null; time: string | null; /** Der Titel verrät weder Absender noch Betreff. */ neutral: boolean };

/**
 * Ein Vorschlag für den Titel einer Aufgabe. Aufgaben kann Claude lesen, deshalb
 * steht bei geschützten Mails (`secret`) nur das Nötigste darin. Der Nutzer bestätigt ihn immer.
 */
export function taskIdea({ facts, subject, from }: { facts: Facts; subject: string; from: string }, secret: boolean, today: string): TaskIdea {
  const { appointment, due, invoice } = facts;
  const day = appointment && !invoice ? appointment.day : due;
  const when = { day: day && day >= today ? day : null, time: appointment && !invoice && day && day >= today ? appointment.time : null };
  if (secret) return { title: invoice ? "Rechnung aus der Post bezahlen" : appointment ? "Termin aus der Post" : "Etwas aus der Post erledigen", ...when, neutral: true };
  const bare = subject.replace(/^(?:(?:re|aw|antw|wg|fw|fwd)\s*:\s*)+/i, "").trim();
  const title = invoice ? `Rechnung bezahlen: ${from}` : facts.question ? `${from} antworten${bare ? `: ${bare}` : ""}` : bare || `Mail von ${from}`;
  return { title: title.length > 120 ? `${title.slice(0, 119).trimEnd()}…` : title, ...when, neutral: false };
}
