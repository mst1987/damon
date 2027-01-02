import type { FamilyQuestion, PostCard, PostOut, PostState } from "@/lib/post";
import { FOLDERS } from "@/lib/post-regeln";
import type { Shield } from "@/lib/post-schutz";
import { addDays, formatDay, mondayOf, nextMonday, relativeDay, type Now } from "@/lib/zeit";
import type { Undo } from "@/lib/zurueck";
import type { Pile } from "@/lib/zettel";

/**
 * Was Damon zu jedem Brief rät und wie er es sagt. Rein und getestet: Hier
 * geschieht nichts, es ist nur ein Vorschlag. Was dabei nicht ungesehen
 * geschehen darf (`opens`), geht beim Wischen nur auf, statt erledigt zu sein.
 */
export type Deed = "aufgabe" | "antwort" | "spaeter" | "erledigt" | "papierkorb" | "lesen";
export type When = { day: string; time: string };
export type Advice = { deed: Deed; /** Ein paar Worte für den Brief im Ständer. */ words: string };

/** Nach dem Wischen ist noch nichts getan: Eine Aufgabe braucht den bestätigten Titel, eine Antwort den Text. */
export const opens = (deed: Deed): boolean => deed === "aufgabe" || deed === "antwort" || deed === "lesen";

/** Der Tag, auf den es bei diesem Brief ankommt. */
const dayOf = ({ due, appointment }: PostCard): string | null => appointment?.day ?? due;

/** Heute oder morgen muss etwas geschehen. Erledigtes drängt nicht mehr. */
export function isUrgent(card: PostCard, { day: today }: Now): boolean {
  const day = dayOf(card);
  return day !== null && !card.hasTask && !card.answered && card.warning === null && day >= today && day <= addDays(today, 1);
}

export function adviceFor(card: PostCard, { day: today }: Now): Advice {
  const { folder, warning, shield } = card;
  const ahead = (dayOf(card) ?? "") >= today;
  if (warning) return card.seen ? { deed: "papierkorb", words: "lieber weg damit" } : { deed: "lesen", words: "sieh ihn dir genau an" };
  if (card.answered) return { deed: "erledigt", words: "schon beantwortet" };
  if (card.hasTask) return { deed: "erledigt", words: "Aufgabe steht schon" };
  if (folder === "werbung") return { deed: "papierkorb", words: "kann weg" };
  if (shield?.kind === "code") return { deed: "papierkorb", words: "gilt nur kurz" };
  if (folder === "erledigen" || (folder === "wichtig" && ahead)) return { deed: "aufgabe", words: "schlage Aufgabe vor" };
  if (folder === "antworten") return { deed: "antwort", words: "wartet auf Antwort" };
  if (folder === "wichtig") return card.seen ? { deed: "erledigt", words: "gelesen, kann weg" } : { deed: "lesen", words: "erst lesen" };
  return { deed: "spaeter", words: "für später" };
}

/** Eiliges nach vorn, sonst wie die Fächer an der Wand. Was im selben Fach liegt, bleibt in seiner Reihenfolge. */
export function inOrder(mails: readonly PostCard[], now: Now): PostCard[] {
  const rank = (card: PostCard) => (isUrgent(card, now) ? `0 ${dayOf(card)}` : `${1 + FOLDERS.indexOf(card.folder)}`);
  return mails.map((card, n) => ({ card, key: rank(card), n })).sort((a, b) => a.key.localeCompare(b.key) || a.n - b.n).map(({ card }) => card);
}

/** „Do 14.“, und heute und morgen beim Namen. */
export function shortDay(day: string, { day: today }: Now): string {
  if (day === today) return "heute";
  if (day === addDays(today, 1)) return "morgen";
  return new Intl.DateTimeFormat("de-DE", { weekday: "short", day: "numeric", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`)).replace(/[.,]+ /, " ");
}
const hour = (time: string) => `${Number(time.slice(0, 2))}${time.endsWith(":00") ? "" : time.slice(2)} Uhr`;

/** Die eine Angabe, auf die es ankommt: wann, wie viel, oder wann sie kam. */
export function factOf(card: PostCard, now: Now): { strong: string; rest: string } {
  const { appointment, due, amount, attachments } = card;
  const files = attachments > 0 ? `${attachments} ${attachments === 1 ? "Anhang" : "Anhänge"}` : "";
  if (appointment) return { strong: shortDay(appointment.day, now), rest: appointment.time ? hour(appointment.time) : "Termin" };
  if (due) return { strong: shortDay(due, now), rest: amount ? `fällig, ${amount}` : "Frist" };
  if (amount) return { strong: "", rest: amount };
  return { strong: "", rest: files || (card.day >= addDays(now.day, -1) ? cameAt(card, now) : shortDay(card.day, now)) };
}
export const cameAt = ({ day, time }: Pick<PostCard, "day" | "time">, { day: today }: Now): string =>
  day === today ? hour(time) : day === addDays(today, -1) ? `gestern, ${hour(time)}` : `${formatDay(day)}, ${hour(time)}`;

// --- Später ------------------------------------------------------------------

/** Wann ein Brief wiederkommt, wenn man nur „Später“ sagt: vor der Frist, Lesestoff am Wochenende. */
export function laterFor(card: PostCard, { day: today, time }: Now): When {
  const saturday = addDays(mondayOf(today), 5);
  if (dayOf(card) === today && time < "17:00") return { day: today, time: "18:00" };
  if (!isUrgent(card, { day: today, time }) && card.folder === "lesen" && saturday > today) return { day: saturday, time: "09:00" };
  return { day: addDays(today, 1), time: "07:00" };
}

export function laterChoices({ day: today, time }: Now): { label: string; when: When }[] {
  const tomorrow = addDays(today, 1);
  const saturday = addDays(mondayOf(today), 5);
  return [
    ...(time < "17:00" ? [{ label: "Heute Abend", when: { day: today, time: "18:00" } }] : []),
    { label: "Morgen früh", when: { day: tomorrow, time: "07:00" } },
    ...(saturday > tomorrow ? [{ label: "Samstag", when: { day: saturday, time: "09:00" } }] : []),
    ...(nextMonday(today) > tomorrow ? [{ label: "Nächsten Montag", when: { day: nextMonday(today), time: "07:00" } }] : []),
  ];
}

/** „heute um 18 Uhr“, „am Samstag um 9 Uhr“. */
export function whenWords({ day, time }: When, { day: today }: Now): string {
  const name = relativeDay(day, today);
  const near = day === today || day === addDays(today, 1);
  const weekdayOnly = day > today && day < addDays(today, 7);
  return `${near ? name.toLowerCase() : `am ${weekdayOnly ? name.split(",")[0] : `${name},`}`} um ${hour(time)}`;
}

// --- Was er sagt -------------------------------------------------------------

const NUMBERS = ["Nichts", "Ein", "Zwei", "Drei", "Vier", "Fünf", "Sechs", "Sieben", "Acht", "Neun", "Zehn", "Elf", "Zwölf"];
const many = (count: number, one = "Ein") => (count === 1 ? one : (NUMBERS[count] ?? String(count)));

export function greeting(mails: readonly PostCard[], now: Now): string {
  const hello = now.time < "10:30" ? "Guten Morgen." : now.time < "18:00" ? "Hallo." : "Guten Abend.";
  const urgent = mails.filter((card) => isUrgent(card, now)).length;
  const lie = mails.length === 1 ? "Ein Brief liegt hier für dich." : `${many(mails.length)} Briefe liegen hier für dich.`;
  const hurry = urgent === 0 ? "" : urgent === 1 ? (mails.length === 1 ? " Er ist eilig." : " Einer ist eilig, der liegt vorn.") : ` ${many(urgent)} sind eilig, die liegen vorn.`;
  return `${hello} ${lie}${hurry}`;
}

/** Was aus einem weggelegten Brief geworden ist. */
export function fateOf({ state, until, hasTask, answered }: PostCard, now: Now): string {
  if (state === "papierkorb") return "im Papierkorb";
  if (state === "da") return until ? `kommt ${whenWords({ day: until.slice(0, 10), time: until.slice(11) }, now)}` : "liegt vorn";
  return hasTask ? "jetzt eine Aufgabe" : answered ? "beantwortet" : "erledigt";
}

/** Einen Brief, der erst später wiederkäme, gleich wieder nach vorn. */
export const backNow = ({ id, byHand, folder }: PostCard): Undo => ({ was: "post", id, folder: byHand ? folder : null, until: null, off: [], on: [] });

// --- Abschicken --------------------------------------------------------------

export const HOLD_SECONDS = 30;
/** So viele Sekunden lässt sich eine Antwort noch aufhalten. Geht die Uhr des Geräts falsch, steht da nie Unsinn. */
export const secondsLeft = (sendAt: number, at: number): number => Math.min(HOLD_SECONDS, Math.max(0, Math.ceil((sendAt - at) / 1000)));

const HOLDS = new Set<PostOut["state"]>(["wartet", "geht"]);
export const isOnItsWay = ({ state }: PostOut): boolean => HOLDS.has(state);

/** Dort hat Claude eine Lücke gelassen, die nur du füllen kannst. */
export const hasGap = (text: string): boolean => /\[\s*(?:…|\.{3})\s*\]/.test(text);

/** Was vorn im Ständer steht: ohne das, was gerade unterwegs oder eben weggelegt ist. */
export function onDesk({ mails, outgoing, now }: PostState, gone: ReadonlySet<string>): PostCard[] {
  const flying = new Set(outgoing.filter(isOnItsWay).map(({ mailId }) => mailId));
  return inOrder(mails.filter(({ id }) => !gone.has(id) && !flying.has(id)), now);
}

/** Ein Brief im Stoss. Erledigt ist hier keiner, wer fertig ist, liegt in der Ablage. */
export type Filed = { card: PostCard; done: false };
const inPiles = <Name extends string>(names: readonly Name[], cards: readonly PostCard[], nameOf: (card: PostCard) => Name): Pile<Filed>[] =>
  names.map((name) => ({ name, slips: cards.filter((card) => nameOf(card) === name).map((card): Filed => ({ card, done: false })) })).filter(({ slips }) => slips.length > 0);
/** Der Ständer in Stössen, wenn nicht alles nebeneinander passt. Eiliges liegt vorn, egal aus welchem Fach. */
export const deskPiles = (cards: readonly PostCard[], now: Now): Pile<Filed>[] =>
  inPiles(["Eilig", "Zu tun", "Lesen", "Werbung"], cards, (card) => (isUrgent(card, now) ? "Eilig" : card.folder === "werbung" ? "Werbung" : card.folder === "lesen" ? "Lesen" : "Zu tun"));
/** Dasselbe für die Ablage. */
export const awayPiles = (cards: readonly PostCard[]): Pile<Filed>[] =>
  inPiles(["Später", "Erledigt", "Papierkorb"], cards, ({ state }) => (state === "papierkorb" ? "Papierkorb" : state === "da" ? "Später" : "Erledigt"));

/** Warum der vorgeschlagene Titel so nichtssagend ist. Sonst sähe er nach einem Fehler aus. */
export const NEUTRAL_TITLE = "Der Titel bleibt mit Absicht allgemein: Aufgaben kann Claude lesen, diesen Brief nicht.";
/** Solange eine der drei Fragen offen ist, könnte jeder Brief einer sein, der im Haus bleibt. */
export const NEUTRAL_YET = "Der Titel bleibt erst einmal allgemein: Aufgaben kann Claude lesen, und ich weiß noch nicht, ob dieser Brief im Haus bleiben soll.";

/** Wie viele der drei Fragen noch kommen. */
export const questionsLeft = (open: number): string => (open === 1 ? "Letzte Frage" : `Noch ${open} Fragen`);

// --- Was er im Text erkannt hat ----------------------------------------------

/** Zerlegt ein Stück Text, damit Termin, Frist und Betrag gelb angestrichen sind. Zusammengesetzt ergibt es immer wieder genau den Text. */
export function marked(text: string, { due, appointment, amount }: Pick<PostCard, "due" | "appointment" | "amount">): { text: string; mark: boolean }[] {
  const wanted = [due, appointment?.day].flatMap((day) => {
    if (!day) return [];
    const date = new Date(`${day}T00:00:00Z`), [year, month, no] = day.split("-").map(Number);
    const name = new Intl.DateTimeFormat("de-DE", { month: "long", timeZone: "UTC" }).format(date);
    return [`${no}\\.\\s?${name}(?:\\s${year})?`, `0?${no}\\.\\s?0?${month}\\.(?:\\s?(?:${year}|${year % 100}))?(?!\\d)`];
  });
  if (appointment?.time) { const [hours, minutes] = appointment.time.split(":"); wanted.push(`0?${Number(hours)}(?:[:.]${minutes})${" ?"}(?:Uhr)?`, ...(minutes === "00" ? [`0?${Number(hours)} Uhr`] : [])); }
  if (amount) wanted.push(amount.replace(/[.\s]/g, (sign) => (sign === "." ? "\\." : "\\s?")));
  if (wanted.length === 0) return [{ text, mark: false }];
  return text.split(new RegExp(`((?<!\\d)(?:${wanted.join("|")}))`, "g")).flatMap((part, n) => (part ? [{ text: part, mark: n % 2 === 1 }] : []));
}

/** „Gehört … zur Familie?“ Die Adresse steht immer dabei, denn seinen Namen wählt jeder selbst. Ohne offene Frage `null`. */
export function familyQuestion(asked: string | undefined, from: PostCard["from"], known: readonly FamilyQuestion[]): { text: string; who: string; address: string } | null {
  if (!asked) return null;
  const name = ((from.address === asked ? from.name : known.find(({ address }) => address === asked)?.name) ?? "").trim(), who = name.length > 40 ? `${name.slice(0, 39).trimEnd()}…` : name;
  return { text: `Gehört ${who || "diese Adresse"} zur Familie?`, who: who || asked, address: asked };
}
/** Warum Claude diesen Brief nicht bekommt. Ist es nur eine Vermutung, steht kein „nie“ da. */
export const stays = ({ reason, ask }: Shield, then: string) => (ask ? `Das könnte Familie sein. Sag mir erst, wer das ist.${then}` : `${reason}${then}`);
