import { isAway, PLAN_DAYS, readTitle } from "@/lib/essen";
import { dishPicture } from "@/lib/gerichtbild";
import { BASICS, sameKey } from "@/lib/gerichte";
import { understand } from "@/lib/verstehen";
import { wareFor } from "@/lib/ware";
import { addDays, daysAgo, type Now } from "@/lib/zeit";

/**
 * Was jemand übers Essen tippt oder sagt: „Was gibt es heute?“, „Morgen
 * Lasagne“, „Wir essen keine Pilze“. Feste Regeln. Im Zweifel `null`, dann wird
 * daraus eine Aufgabe oder ein Gespräch wie bisher: „Morgen Arzt“ ist kein
 * Gericht, und „Reifen wechseln“ isst niemand.
 */

export type MealWish =
  | { kind: "frage"; day: string }
  /** Den Plan zeigen, oder was nicht auf den Tisch kommt. */
  | { kind: "plan"; view: "woche" | "nicht" }
  | { kind: "setzen"; day: string; title: string; double: boolean }
  | { kind: "reste"; day: string }
  | { kind: "nicht"; names: string[]; strict: boolean }
  | { kind: "wieder"; names: string[] };

const tidy = (text: string) => text.replace(/["„“]/g, "").replace(/\s+/g, " ").trim();
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const split = (text: string) => text.replace(/\b(?:mehr|bitte|eigentlich|überhaupt|so gern|gern|auch|nicht)\b/gi, " ").split(/,|\bund\b|\boder\b|\bnoch\b/i).map((one) => capital(tidy(one).replace(/^(?:kein(?:e|en|er)?|die|den|das|der)\s+/i, ""))).filter((one) => /^\p{L}[\p{L} -]{1,58}$/u.test(one));

const US = "(?:wir|ich)";
/** „Ich mag keine Montage“ und „keine Hunde“ meint nichts zum Essen. */
const NOT_FOOD = /^(?:zahnpasta|tabletten|tabs|waschmittel|spueli|spray|muellbeutel|schwamm|papier|taschentuch|deo|pumpe|lampe|batterie|kerze|rakete|heft|geschenk|tierfutter|blumen|tasche)$/;
const isFood = (name: string) => isDishName(name) || !NOT_FOOD.test(wareFor(name));
const NEVER: readonly [RegExp, strict: boolean][] = [
  [new RegExp(`^${US} (?:vertrage|vertragen|vertrag) (?:absolut |gar |leider )?(?:keine?n?|überhaupt keine?n?) (.+)$`, "i"), true], [new RegExp(`^(.+?) (?:vertrage|vertragen|vertrag) ${US} (?:gar |leider |überhaupt )*nicht(?: .*)?$`, "i"), true],
  [new RegExp(`^${US} (?:esse|essen|ess|mag|mögen) (?:einfach |gar |leider |überhaupt )*(?:keine?n?) (.+)$`, "i"), false], [new RegExp(`^(.+?) (?:esse|essen|ess|mag|mögen) ${US} (?:gar |leider |überhaupt |einfach )*nicht(?: mehr)?$`, "i"), false],
  [/^(?:bitte )?(?:koche?|plane?|schlag|schlage) (?:uns |mir )?(?:bitte )?(?:nie wieder|nichts? mehr mit|nichts mit|keine?n?) (.+?)(?: mehr)?(?: vor)?$/i, false], [/^(?:bitte )?(?:nie wieder|kein(?:e|en)?) (.+?) mehr(?: bitte)?$/i, false],
];
const AGAIN: readonly RegExp[] = [new RegExp(`^${US} (?:esse|essen|mag|mögen|vertrage|vertragen) (?:jetzt |nun )?(?:doch |wieder )+(?:gern )?(.+)$`, "i"), new RegExp(`^(.+?) (?:esse|essen|mag|mögen|vertrage|vertragen) ${US} (?:jetzt |nun )?(?:doch|wieder)(?: .*)?$`, "i"), /^(.+?) (?:darf|dürfen|geht|gehen) (?:jetzt |nun )?(?:doch|wieder)(?: .*)?$/i];

const ASKS = /^(?:und )?(?:was|wonach) (?:gibt(?:'|’)?s|gibt es|essen wir|esse ich|kochen wir|koche ich|steht)(?: denn)?\b(.*)$/i;
const SHOWS = /^(?:zeig(?:e)?(?: mir)? |öffne |mach )?(?:bitte )?(?:den |mal den )?(?:essensplan|speiseplan|wochenplan fürs essen)(?: bitte)?(?: auf)?$|^was (?:essen|kochen) wir (?:diese|nächste|die) woche|^(?:plan(?:e|en)?|lass uns) .*(?:essen|woche) .*(?:planen|essen)?$|^essen planen$|^was (?:soll|können|könnten|sollen) (?:ich|wir) (?:kochen|essen)/i;
const SHOWS_NEVER = /^was (?:essen|esse|mögen|mag|vertragen|vertrage) (?:wir|ich) (?:alles |denn |eigentlich )*(?:nicht|nie)$|^(?:die liste )?essen wir nicht$/i;
/** „Morgen gibt es …“ sagt klar, dass es ums Essen geht. Dann zählt auch ein Name, den Damon nicht kennt. */
const SAYS = /\b(?:gibt es|gibt(?:'|’)?s|essen wir|esse ich|kochen wir|koche ich|machen wir zum? essen|zu essen)\b/i;

/** „Heute Abend Pizza“ und „Donnerstagmittag“: Gegessen wird einmal am Tag, die Tageszeit sagt nichts dazu. */
const MEALTIME = /(?<=\b(?:heute|morgen|\p{L}+tag)) ?(?:abend|mittag)s?(?!\p{L})/iu;
const isDishName = (title: string) => { const key = sameKey(title); return dishPicture(title) !== "teller" || BASICS.some((one) => sameKey(one.title) === key || sameKey(one.title).split(" ")[0] === key); };

export function mealWish(input: string, now: Now): MealWish | null {
  const asked = /\?\s*$/.test(input), text = tidy(input).replace(/[.!?]+$/, "").trim();
  if (text.length < 4 || text.length > 200) return null;
  if (SHOWS_NEVER.test(text)) return { kind: "plan", view: "nicht" };
  for (const [pattern, strict] of NEVER) { const names = split(pattern.exec(text)?.[1] ?? ""); if (names.length > 0 && (!/\b(?:mag|mögen)\b/i.test(text) || names.every(isFood))) return { kind: "nicht", names, strict }; }
  for (const pattern of AGAIN) { const names = split(pattern.exec(text)?.[1] ?? ""); if (names.length > 0) return { kind: "wieder", names }; }
  if (SHOWS.test(text)) return { kind: "plan", view: "woche" };

  const within = (day: string) => { const ahead = -daysAgo(day, now.day); return ahead >= 0 && ahead < PLAN_DAYS; };
  const question = ASKS.exec(text);
  if (question) {
    const { title, day } = understand(question[1] || " heute", now), rest = title.replace(/\b(?:denn|eigentlich|noch|so|zu|zum|essen|mittag|abend|leckeres|auf dem|plan|essensplan)\b/gi, "").trim();
    // „Was steht heute an?“ fragt nach dem Tag, nicht nach dem Essen.
    if (/^was steht/i.test(text) && !/essensplan|speiseplan/i.test(text)) return null;
    return rest === "" && within(day ?? now.day) ? { kind: "frage", day: day ?? now.day } : null;
  }
  if (asked) return null;

  const clear = SAYS.test(text), double = /\bfür (?:zwei|2) tage\b/i.test(text), { title: raw, day, time } = understand(text.replace(MEALTIME, " ").replace(SAYS, " ").replace(/\bfür (?:zwei|2) tage\b/i, " "), now);
  const title = capital(tidy(raw).replace(/^(?:bitte|dann|mal|es|am|für)\s+/i, "").replace(/\s+(?:bitte|geplant|planen|essen|kochen|geben)$/i, "").replace(/^(?:ein(?:e|en)?|den|die|das)\s+/i, ""));
  if (time !== null || !title || title.length > 120 || (day === null && !clear)) return null;
  const at = day ?? now.day;
  if (!within(at)) return null;
  if (readTitle(title).leftover && readTitle(title).title === "Reste") return { kind: "reste", day: at };
  // Ein Tätigkeitswort am Ende („Pizza bestellen“, „Brot kaufen“) ist eine Aufgabe, außer man hat „gibt es“ gesagt.
  if (!clear && (!isDishName(title) || isAway(title) || /(?<!kuch)(?:en|ern|eln)$/.test(title.split(" ").at(-1)!) && /^\p{Ll}/u.test(title.split(" ").at(-1)!))) return null;
  return { kind: "setzen", day: at, title, double: double && addDays(at, 1) > at };
}
