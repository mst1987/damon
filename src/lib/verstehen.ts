import { addDays, isDay, isTime, mondayOf, toMinutes, weekday, type Now } from "@/lib/zeit";

/**
 * Liest Tag und Uhrzeit aus einem getippten Satz: „morgen um 11 Arzt anrufen“.
 * Feste Regeln statt Sprachmodell – die Vorschau ändert sich beim Tippen mit.
 */

export type Understood = { title: string; day: string | null; time: string | null };

const two = (value: number) => String(value).padStart(2, "0");
const WEEKDAYS = ["montag", "dienstag", "mittwoch", "donnerstag", "freitag", "samstag", "sonntag"];
const MONTHS = [
  "januar", "februar", "märz", "april", "mai", "juni", "juli", "august", "september", "oktober", "november", "dezember",
];
const HOURS: Record<string, number> = {
  eins: 1, ein: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, elf: 11, zwölf: 12,
};
const HOUR = `\\d{1,2}|${Object.keys(HOURS).join("|")}`;
const PARTS = "früh|morgens|vormittags?|mittags?|nachmittags?|abends?|nachts?";
const PART_TIME: [RegExp, string][] = [
  [/^(früh|morgens)$/, "08:00"], [/^vormittag/, "10:00"], [/^mittag/, "12:00"],
  [/^nachmittag/, "15:00"], [/^abend/, "19:00"], [/^nacht/, "22:00"],
];
// `\b` kennt keine Umlaute, deshalb eigene Wortgrenzen.
const word = (pattern: string) => new RegExp(`(?<![\\p{L}\\d])(?:${pattern})(?![\\p{L}\\d])`, "iu");

/** `standing` ist der Tag, der gilt, wenn im Satz keiner steht: der Zettel an der Wochentafel. */
export function understand(text: string, now: Now, standing: string = now.day): Understood {
  let rest = ` ${text.replace(/\s+/g, " ").trim()} `;
  let day: string | null = null;
  let time: string | null = null;
  let part: string | null = null;

  /** Schneidet das Gefundene heraus, wenn `accept` es brauchen kann. */
  const take = (pattern: RegExp, accept: (match: RegExpMatchArray) => boolean) => {
    const match = rest.match(pattern);
    if (match && accept(match)) rest = rest.replace(match[0], " ");
  };
  const setDay = (value: string) => (day === null && isDay(value) ? ((day = value), true) : false);
  const setTime = (hours: number, minutes: number) => {
    // „um 3“ meint fast nie die Nacht, „abends um 8“ erst recht nicht den Morgen.
    const late = part !== null && /^(nachmittag|abend|nacht)/.test(part);
    const shifted = hours < 12 && (late || (hours < 7 && part === null)) ? hours + 12 : hours;
    const value = `${two(shifted % 24)}:${two(minutes)}`;
    return time === null && isTime(value) ? ((time = value), true) : false;
  };
  const hour = (value: string) => HOURS[value.toLowerCase()] ?? Number(value);

  take(word(`in (?:(\\d{1,3}|einer|einem) )(minuten?|min|stunden?|std|tag(?:en)?|wochen?)`), ([, count, unit]) => {
    const amount = /^ein/i.test(count) ? 1 : Number(count);
    if (/^tag/i.test(unit)) return setDay(addDays(now.day, amount));
    if (/^woche/i.test(unit)) return setDay(addDays(now.day, amount * 7));
    const target = toMinutes(now.time) + amount * (/^(st)/i.test(unit) ? 60 : 1);
    if (target >= 24 * 60) return false;
    time = `${two(Math.floor(target / 60))}:${two(target % 60)}`;
    return setDay(now.day);
  });

  take(word("übermorgen"), () => setDay(addDays(now.day, 2)));
  take(word(`(heute|morgen)(?: (${PARTS}))?`), ([, which, when]) => {
    if (when) part = when.toLowerCase();
    return setDay(/heute/i.test(which) ? now.day : addDays(now.day, 1));
  });
  take(word(`(?:am |an diesem |diesen |kommenden |nächsten )?(${WEEKDAYS.join("|")})(${PARTS}| (?:${PARTS}))?`), ([, name, when]) => {
    if (when) part = when.trim().toLowerCase();
    const ahead = (WEEKDAYS.indexOf(name.toLowerCase()) + 1 - weekday(now.day) + 7) % 7 || 7;
    return setDay(addDays(now.day, ahead));
  });
  take(word("(?:am |dieses |kommendes |nächstes )?wochenende"), () => {
    const saturday = addDays(mondayOf(now.day), 5);
    return setDay(saturday > now.day ? saturday : weekday(now.day) === 6 ? now.day : addDays(saturday, 7));
  });
  take(word("(?:in der )?nächsten? woche"), () => setDay(addDays(mondayOf(now.day), 7)));
  take(
    new RegExp(`(?<![\\p{L}\\d])(?:am |den |bis )?(\\d{1,2})\\.\\s?(?:(\\d{1,2})\\.|(${MONTHS.join("|")})(?!\\p{L}))\\s?(\\d{4})?`, "iu"),
    ([, d, m, name, year]) => {
      const month = two(m ? Number(m) : MONTHS.indexOf(name.toLowerCase()) + 1);
      const date = (y: number) => `${y}-${month}-${two(Number(d))}`;
      const thisYear = Number(now.day.slice(0, 4));
      if (year) return setDay(date(Number(year)));
      return setDay(date(date(thisYear) >= now.day ? thisYear : thisYear + 1));
    }
  );

  if (part === null) take(word(`(?:am )?(${PARTS})`), ([, when]) => ((part = when.toLowerCase()), true));
  take(word(`(?:um |ab |gegen )?(\\d{1,2})[:.](\\d{2})(?: uhr)?`), ([, h, m]) => setTime(Number(h), Number(m)));
  take(word(`(?:um |ab |gegen )?halb (${HOUR})`), ([, h]) => setTime(hour(h) - 1, 30));
  take(word(`(?:um |ab |gegen )?viertel (nach|vor) (${HOUR})`), ([, side, h]) =>
    /nach/i.test(side) ? setTime(hour(h), 15) : setTime(hour(h) - 1, 45)
  );
  take(word(`(?:um |ab |gegen )?(${HOUR}) uhr(?: (\\d{2}))?`), ([, h, m]) => setTime(hour(h), Number(m ?? 0)));
  take(word(`(?:um|ab|gegen) (${HOUR})`), ([, h]) => setTime(hour(h), 0));

  if (part !== null && time === null) time = PART_TIME.find(([pattern]) => pattern.test(part!))?.[1] ?? null;
  if (day === null && standing !== now.day) day = standing;
  // Eine Uhrzeit ohne Tag meint heute. Ist sie vorbei, meint „halb acht“ den Abend
  // und „neun“ den nächsten Morgen – bis acht Uhr abends ist noch Tag.
  if (time !== null && day === null) {
    const minutes = toMinutes(time);
    const evening = minutes + 12 * 60;
    if (minutes > toMinutes(now.time)) day = now.day;
    else if (part === null && !/(?<!\d)0\d[:.]/.test(text) && evening > toMinutes(now.time) && evening <= 20 * 60 + 30) {
      day = now.day;
      time = `${two(Math.floor(evening / 60))}:${two(evening % 60)}`;
    } else day = addDays(now.day, 1);
  }

  const title = rest
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^(?:bitte|ich muss|ich soll|muss ich|erinner(?:e)? mich (?:an )?|dran denken,?|noch)\s+/i, "")
    .replace(/^[,;:–-]\s*|\s*[,;:–-]$/g, "")
    .trim();
  return { title: title.charAt(0).toUpperCase() + title.slice(1), day, time };
}
