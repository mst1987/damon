import type { Idea } from "@/lib/alltag";
import type { Meal } from "@/lib/haushalt-daten";
import { carnival, clockChange, fitsDay, holiday, nextShopDay, shopsOpen } from "@/lib/kalender";
import { firstFixed, missedToday, type PlanItem } from "@/lib/plan";
import type { Suggestion } from "@/lib/vorschlag";
import { dayWeather, morningWeather, type Hour, type WeatherLine } from "@/lib/wetter-regeln";
import { addDays, daysAgo, relativeDay, type Now } from "@/lib/zeit";

/**
 * Was Damon oben sagt, solange nichts ansteht: ein Tipp für den Tag, ein
 * Vorschlag, eine Idee, eine Nachfrage. Das Wichtigste steht vorn, der Rest
 * kommt beim Weiterblättern. Feste Regeln, kein Sprachmodell.
 *
 * Aus dem Haushalt taucht hier nur auf, was sich mit einem Ja erledigen lässt.
 * Aufzählen, was alles liegt, tut die Liste darunter.
 */

/** Das Bild neben einem Tipp. Gezeichnet sind sie in `components/bilder.ts`. */
export type Picture = WeatherLine["picture"] | "nacht" | "uhr" | "laden" | "tasche" | "topf" | "stern" | "kappe" | "birne";

/** Was ein Knopf ins Gespräch mitgibt (`/chat?frage=…`). Der Wortlaut kommt von hier, nie aus der Adresse. */
export const ASKED: Record<string, string> = { planen: "Plane meinen Tag", kochen: "Was koche ich heute?", ideen: "Was könnte ich heute angehen?" };
export const helpWith = (title: string) => `Hilf mir bei „${title}“.`;
export const moreAbout = (idea: Idea) => `Erzähl mir mehr zu deiner Idee: ${idea.text}`;

export type Way = { href: string; text: string };
export type Line = {
  key: string;
  label: string;
  text: string;
  /** Dasselbe in zwei, drei Wörtern: Auf dem Widget ist Damons Blase klein. */
  short: string;
} & (
  | { kind: "tipp"; picture: Picture; link?: Way }
  /** Etwas von heute, das noch offen ist: erledigt oder nicht mehr heute? */
  | { kind: "frage"; item: PlanItem }
  | { kind: "vorschlag"; suggestion: Suggestion; item: PlanItem | null }
  | { kind: "idee"; idea: Idea }
);

type Input = {
  now: Now;
  open: readonly PlanItem[];
  /** Alles ab morgen, auch aus dem Haushalt. */
  later: readonly PlanItem[];
  doneCount: number;
  /** Wie viel auf der Einkaufsliste steht. */
  shopping: number;
  /** Der Essensplan der nächsten Tage. */
  meals: readonly Meal[];
  weather: readonly Hour[] | null;
  suggestions: readonly Suggestion[];
  ideas: readonly Idea[];
  /** Lässt sich mit Claude darüber reden? */
  claude: boolean;
};

const DAWN = "05:00";
const LATE_MORNING = "11:00";
/** Ab hier zählt auch, was heute dran ist und keine Uhrzeit hat. */
const DUSK = "17:00";
const EVENING = "19:30";
/** Mehr Nachfragen auf einmal wären eine Liste, und die steht weiter unten. */
const MAX_QUESTIONS = 3;
/** Ab so vielen Artikeln geht man ohnehin los. */
const TRIP = 3;

/** Was draussen dran ist und im Trockenen leichter geht. */
const OUTSIDE = /altglas|rasen|garten|laub\b|\bhund\b|gassi|spazier|joggen|\blaufen\b|fahrrad|balkon/i;
/** Was auf dem Weg zum Einkaufen mitgeht. */
const ON_THE_WAY = /altglas|pfand|\bpost\b|paket|apotheke|reinigung|bücherei|abholen|zurückbringen/i;

const tip = (key: string, label: string, picture: Picture, short: string, text: string, link?: Way | false): Line => ({
  kind: "tipp", key, label, picture, short, text, ...(link && { link }),
});
const join = (...parts: (string | null | undefined | false)[]) => parts.filter(Boolean).join(" ");
/** Setzt die Zahl ein oder nimmt die Form für eins: `amount(2, "eine Sache", "# Sachen")`. */
const amount = (count: number, one: string, many: string) => (count === 1 ? one : many.replace("#", String(count)));

/** Womit Damon an besonderen Tagen und am Morgen anfängt. */
export function salute({ day, time }: Now): string | null {
  if (day.endsWith("-01-01")) return "Frohes neues Jahr!";
  if (day.endsWith("-12-31") && time >= "18:00") return "Guten Rutsch!";
  if (/-12-2[4-6]$/.test(day)) return "Frohe Weihnachten!";
  return time >= DAWN && time < "09:30" ? "Guten Morgen!" : null;
}

function goodNight({ now, open }: Input): Line | null {
  if (now.time >= DAWN) return null;
  const first = firstFixed(open, now);
  const plan = !first
    ? "Heute hast du keine festen Termine."
    : first.time! < "10:00" ? `Um ${first.time} geht es los.` : `Bis ${first.time} steht nichts Festes an.`;
  return tip("nacht", "Gute Nacht", "nacht", "Schlaf gut!", `${plan} Schlaf gut.`);
}

function allDone({ open, doneCount }: Input): Line | null {
  if (open.length > 0 || doneCount === 0) return null;
  const text = `${amount(doneCount, "Eine Sache ist", "# Dinge sind")} erledigt, offen ist nichts mehr. Der Rest des Tages gehört dir.`;
  return tip("geschafft", "Alles geschafft", "stern", "Alles geschafft!", text, { href: "/abend", text: "Tag abschließen" });
}

/** Nachfragen: was seine Uhrzeit längst hinter sich hat, und abends auch, was heute ohne Uhrzeit dran war. */
function questions({ now, open }: Input): Extract<Line, { kind: "frage" }>[] {
  const today = now.time >= DUSK ? open.filter(({ day, time }) => day === now.day && !time) : [];
  return [...missedToday(open, now), ...today].slice(0, MAX_QUESTIONS).map((item) => ({
    kind: "frage",
    key: `frage:${item.source}:${item.id}`,
    item,
    label: item.time ? "Kurze Frage" : "Heute noch",
    short: "Schon erledigt?",
    text: `„${item.title}“ ${item.time ? `war um ${item.time} dran` : "ist für heute geplant"}. Schon erledigt?`,
  }));
}

/** Heute ist Feiertag. Sonntags weiss das jeder selbst. */
function holidayToday({ now: { day, time }, shopping }: Input): Line | null {
  const name = holiday(day);
  if (!name || time < DAWN || time >= "18:00") return null;
  const opens = nextShopDay(day);
  const when = opens === addDays(day, 1) ? "morgen" : `am ${relativeDay(opens, day).split(",")[0]}`;
  const text = join(`Heute ist ${name}, die Läden haben zu.`, shopping > 0 && `Was auf der Liste steht, bekommst du erst ${when}.`);
  return tip("laden", "Läden", "laden", "Läden haben zu", text, shopping > 0 && { href: "/einkauf", text: "Zur Liste" });
}

/** Ab morgen ist zu, und auf der Liste steht noch etwas. */
function closingSoon({ now: { day, time }, shopping }: Input): Line | null {
  const tomorrow = addDays(day, 1);
  // Heiligabend und Silvester ist schon mittags Schluss.
  const early = /-12-(24|31)$/.test(day);
  if (shopping === 0 || !shopsOpen(day) || shopsOpen(tomorrow) || time < DAWN || time >= (early ? "14:00" : "21:00")) return null;
  const closed = daysAgo(tomorrow, nextShopDay(day));
  const text = join(
    early && "Heute schließen die Läden früher.",
    closed === 1 ? `Morgen ist ${holiday(tomorrow) ?? "Sonntag"}, da haben die Läden zu.` : `Ab morgen haben die Läden ${closed === 2 ? "zwei" : closed} Tage zu.`,
    amount(shopping, "Auf der Liste steht noch eine Sache.", "Auf der Liste stehen noch # Sachen.")
  );
  return tip("laden", "Läden", "laden", early ? "Läden schließen früh" : "Morgen ist zu", text, { href: "/einkauf", text: "Zur Liste" });
}

/** Karneval und die Zeitumstellung: kein Feiertag, aber der Tag läuft anders. */
function unusual({ now: { day, time } }: Input): Line | null {
  if (time < DAWN) return null;
  const today = carnival(day);
  if (today && time < "16:00") {
    return tip("karneval", "Karneval", "kappe", `${today}!`, `Heute ist ${today}. ${today === "Rosenmontag" ? "Viele Läden haben zu, und durch die Stadt kommt man kaum." : "Ab mittags haben viele Läden und Praxen zu."}`);
  }
  const next = carnival(addDays(day, 1));
  if (next) return tip("karneval", "Karneval", "kappe", `Morgen ${next}`, `Morgen ist ${next}. Viele Läden ${next === "Rosenmontag" ? "bleiben dann zu" : "machen dann mittags zu"}.`);
  const change = time >= "14:00" ? clockChange(day) : null;
  return change && tip("uhr", "Zeitumstellung", "uhr", `Uhr eine Stunde ${change}`, `Heute Nacht wird die Uhr eine Stunde ${change === "vor" ? "vorgestellt, die Nacht ist also kürzer." : "zurückgestellt, du darfst länger schlafen."}`);
}

type Sky = WeatherLine & { outside?: PlanItem };

/** Das Wetter in einem Satz, dazu was vor dem Regen noch hinaus könnte. */
function sky({ now, open, weather }: Input): Sky | null {
  const line = now.time < DAWN ? null : dayWeather(weather, now);
  const outside = line?.dryUntil
    ? open.find(({ title, time }) => !time && OUTSIDE.test(title) && fitsDay(title, now.day))
    : undefined;
  return line && { ...line, outside, text: join(line.text, outside && `Vorher passt noch „${outside.title}“.`) };
}

/** Der Tag in zwei, drei Sätzen: Wetter, das Nächste mit Uhrzeit, Essen. */
function overview({ now, open, doneCount, meals, claude }: Input, weather: Sky | null): Line | null {
  if (now.time < DAWN || now.time >= EVENING) return null;
  const next = firstFixed(open, now);
  const meal = now.time < "18:30" && meals.find(({ day }) => day === now.day)?.title;
  const free = open.length === 0 && doneCount === 0;
  const plan = next ? `Bis ${next.time} steht nichts Festes an.` : free ? "Heute steht nichts an." : open.length > 0 && "Feste Termine hast du heute keine.";
  const text = join(weather?.text, plan, meal && `Zu essen gibt es ${meal}.`);
  const talk = claude && open.length > 1 ? { href: "/chat?frage=planen", text: "Plane meinen Tag" } : free && { href: "/chat", text: "Mit mir planen" };
  const short = weather?.short ?? (next ? `Frei bis ${next.time}` : free ? "Heute ist frei" : "Nichts mit Uhrzeit");
  return text ? tip("tag", "Dein Tag", weather?.picture ?? "uhr", short, text, talk) : null;
}

/** Am Abend der Blick auf morgen. */
function outlook({ now, later, open, weather }: Input): Line | null {
  if (now.time < EVENING) return null;
  const tomorrow = addDays(now.day, 1);
  const planned = later.filter(({ day }) => day === tomorrow);
  const first = firstFixed(planned, { day: tomorrow, time: "00:00" });
  const plan = first
    ? first.time! < "12:00" ? `Morgen geht es um ${first.time} mit „${first.title}“ los.` : `Morgen steht bis ${first.time} nichts Festes an.`
    : planned.length === 0 ? "Für morgen ist noch nichts geplant." : `Für morgen ${amount(planned.length, "ist eine Sache", "sind # Dinge")} geplant, ohne feste Uhrzeit.`;
  const early = morningWeather(weather, now.day, tomorrow);
  return tip("morgen", "Für morgen", early?.picture ?? "nacht", early?.short ?? (first ? `Morgen ab ${first.time}` : planned.length > 0 ? `Morgen: ${amount(planned.length, "1 Sache", "# Dinge")}` : "Morgen ist frei"), join(plan, early?.text), open.length > 0 && { href: "/abend", text: "Tag abschließen" });
}

/** Ein Weg, zwei Dinge. `known` sind die, über die Damon schon spricht. */
function onTheWay({ now, open, shopping }: Input, known: readonly (PlanItem | undefined)[]): PlanItem | undefined {
  if (shopping < TRIP || !shopsOpen(now.day) || now.time < "08:00" || now.time >= "18:30") return undefined;
  return open.find((item) => !item.time && ON_THE_WAY.test(item.title) && !known.includes(item));
}

/** Nur wer den Essensplan benutzt, vermisst darin etwas. */
function noMeal({ now: { day, time }, meals, claude }: Input): Line | null {
  if (meals.length === 0 || meals.some((meal) => meal.day === day) || time < "10:00" || time >= "18:30") return null;
  return tip("essen", "Essen", "topf", "Was gibt es heute?", "Fürs Essen heute steht noch nichts im Plan.", claude && { href: "/chat?frage=kochen", text: "Was koche ich?" });
}

/** Vorschläge und Ideen im Wechsel. Worüber Damon schon spricht, das schlägt er nicht noch einmal vor. */
function offers({ open, later, suggestions, ideas }: Input, said: readonly (PlanItem | undefined)[]): Line[] {
  const known = [...open, ...later];
  const list = suggestions.flatMap((suggestion): Line[] => {
    const { key, text, action } = suggestion;
    const item = action.kind === "planen" ? known.find(({ id, source }) => id === action.id && source === action.source) : undefined;
    return item && said.includes(item) ? [] : [{ kind: "vorschlag", key, label: "Vorschlag", short: "Ein Vorschlag", text, suggestion, item: item ?? null }];
  });
  const more = ideas.map((idea): Line => ({ kind: "idee", key: `idee:${idea.id}`, label: "Idee", short: "Ich hab eine Idee", text: idea.text, idea }));
  return Array.from({ length: Math.max(list.length, more.length) }, (_, index) => [list[index], more[index]]).flat().filter(Boolean);
}

export function linesFor(input: Input): Line[] {
  const { now, ideas, claude } = input;
  const weather = sky(input);
  // Morgens steckt das Wetter im Überblick. Später steht es für sich, sobald es etwas ändert.
  const morning = now.time < LATE_MORNING;
  const alone = !morning && weather?.urgent === true;
  const asked = questions(input);
  const taken = asked.map(({ item }) => item);
  const errand = onTheWay(input, [...taken, weather?.outside]);
  return [
    goodNight(input) ?? allDone(input),
    morning && overview(input, weather),
    holidayToday(input),
    ...asked,
    closingSoon(input),
    unusual(input),
    alone && tip("wetter", "Wetter", weather.picture, weather.short, weather.text),
    outlook(input),
    errand && tip("weg", "Ein Weg weniger", "tasche", "Ein Weg, zwei Dinge", `Wenn du einkaufen gehst, nimm „${errand.title}“ gleich mit auf den Weg.`, { href: "/einkauf", text: "Zur Liste" }),
    ...offers(input, [...taken, errand]),
    noMeal(input),
    !morning && overview(input, alone ? null : weather),
    claude && ideas.length === 0 && now.time >= DAWN && tip("mehr", "Noch etwas?", "birne", "Brauchst du Ideen?", "Soll ich mir etwas für deinen Tag überlegen?", { href: "/chat?frage=ideen", text: "Ja, bitte" }),
  ].filter((line) => Boolean(line)) as Line[];
}
