import type { WorkCall } from "@/lib/arbeit-daten";
import { understand } from "@/lib/verstehen";
import { addDays, type Now } from "@/lib/zeit";

/**
 * Was jemand über seine Arbeitstage tippt: „Morgen bin ich im Büro“, „Urlaub vom
 * 3. bis 7. Mai“, „Ich bin krank“. Nur ganze Sätze zählen; im Zweifel `null`,
 * dann wird daraus eine Aufgabe wie sonst auch: „Morgen Büro aufräumen“ heisst
 * nicht, dass jemand auswärts ist.
 */
const DAYS = "heute|morgen|übermorgen|(?:am |nächsten |kommenden )?(?:montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)|am \\d{1,2}\\. ?(?:\\d{1,2}\\.(?:\\d{4})?|\\p{L}+)";
const OUT = "auswärts|im büro|in der firma|vor ort|beim kunden|unterwegs|außer haus|ausser haus|nicht zu hause|nicht zuhause", HOME = "zu hause|zuhause|daheim|im homeoffice|im home office";
const SMALL = "(?:doch |wieder |nur |auch |mal |den ganzen tag )*";
const where = (places: string) => [
  new RegExp(`^(?:ich )?(?:bin|arbeite) (?<day>${DAYS}) ${SMALL}(?:${places})$`, "iu"),
  new RegExp(`^(?<day>${DAYS}) (?:(?:bin|arbeite) ich )?${SMALL}(?:${places})$`, "iu"),
  new RegExp(`^ich (?:bin|arbeite) ${SMALL}(?:${places}) (?<day>${DAYS})$`, "iu"),
];
const AWAY = where(OUT), BACK = where(HOME);

const PART = "(?: (?<part>vormittag|nachmittag)s?)?";
const OFF: readonly RegExp[] = [
  new RegExp(`^(?:ich )?(?:(?:habe?|hab|nehme?) )?(?:ich )?(?<from>${DAYS})${PART} (?:(?:habe?|hab|nehme?) ich )?(?:urlaub|frei)$`, "iu"),
  new RegExp(`^(?:ich (?:habe?|nehme?) )?urlaub (?<from>${DAYS})${PART}$`, "iu"),
];
const DATE = "\\d{1,2}\\. ?(?:\\d{1,2}\\.(?:\\d{4})?|\\p{L}+)?";
const RANGE: readonly RegExp[] = [
  new RegExp(`^(?:ich (?:habe?|nehme?) )?urlaub (?:vom |von )?(?<from>${DATE}) ?(?:bis|-|–) ?(?:zum )?(?<to>${DATE})$`, "iu"),
  new RegExp(`^(?:ich (?:habe?|hab|nehme?) )?(?:vom |von )?(?<from>${DATE}) ?(?:bis|-|–) ?(?:zum )?(?<to>${DATE}) (?:habe ich |hab ich )?urlaub$`, "iu"),
];
const SICK = new RegExp(`^(?:ich )?(?:bin |melde mich )?(?:(?:heute|leider) )*krank(?:gemeldet|geschrieben)?(?: heute)?(?: bis (?:zum |einschließlich )?(?<to>${DAYS}|${DATE}))?$`, "iu");

/** Erst der Tag des Satzes, dann auf die Zahl genau: „3.“ ohne Monat meint den Monat daneben. */
function dayIn(text: string, now: Now, month = ""): string | null {
  const said = text.trim(), full = /^(?:am )?\d{1,2}\.$/.test(said) ? `${said} ${month}`.trim() : said;
  const { day, title } = understand(full, now, "");
  return title === "" ? day || null : null;
}

export type WorkWish = WorkCall & { do: "away" | "leave" };
export function workWish(input: string, now: Now): WorkWish | null {
  const text = input.replace(/["„“]/g, "").replace(/\s+/g, " ").trim().replace(/[.!]+$/, (dots) => (/\d\.$/.test(input.trim()) ? dots : "")).replace(/,? bitte$/i, "").trim();
  if (text.length < 4 || text.length > 120 || text.endsWith("?")) return null;
  for (const [list, on] of [[AWAY, true], [BACK, false]] as const) for (const pattern of list) { const day = dayIn(pattern.exec(text)?.groups?.day ?? "", now); if (day && day >= now.day && day <= addDays(now.day, 60)) return { do: "away", day, on }; }
  for (const pattern of RANGE) {
    const { from, to } = pattern.exec(text)?.groups ?? {}; if (!from || !to) continue;
    const month = /\d{1,2}\. ?(.+)$/.exec(to)?.[1] ?? "", last = dayIn(to, now), first = last && dayIn(from, now, month);
    return first && last && first <= last ? { do: "leave", leave: { from: first, to: last, part: "ganz", kind: "urlaub" } } : null;
  }
  for (const pattern of OFF) {
    const { from, part } = pattern.exec(text)?.groups ?? {}, day = from && dayIn(from, now);
    if (day) return { do: "leave", leave: { from: day, to: day, part: part ? (part.toLowerCase() as "vormittag" | "nachmittag") : "ganz", kind: "urlaub" } };
  }
  const sick = SICK.exec(text); if (!sick) return null;
  const { to } = sick.groups!, last = to ? dayIn(to, now) : now.day;
  return last && last >= now.day ? { do: "leave", leave: { from: now.day, to: last, part: "ganz", kind: "krank" } } : null;
}
