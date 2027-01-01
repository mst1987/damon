import { addDays, dayChoices, dayNames, enumerateShort, nowLocal, relativeDay, weekday, type Now } from "@/lib/zeit";
import { beatOf, type Beat } from "@/wohnung/sinn";
import type { SpotName } from "@/wohnung/tagesablauf";
import type { Headline, HomeState, Remark, Reply, RoomName, Slip } from "@/wohnung/vertrag";

/**
 * Was Damon sagt, wenn man ihn, einen Zettel oder ein Ding antippt, und was
 * man darauf antworten kann. Jede Antwort führt irgendwohin: zu einer Handlung,
 * zu einem weiteren Satz oder einfach weiter. Alles hier ist rein.
 */
export type BoardName = "liste" | "fach" | "monatK" | "monatH" | "woche" | "schirm";
/** Was die Wohnung selbst kann, ohne die App zu fragen. */
export type Local =
  | { act: "back" } | { act: "board"; board: BoardName } | { act: "show"; id: string } | { act: "spot"; spot: SpotName }
  | { act: "say"; line: Talk } | { act: "type"; line: Talk; day?: string; text?: string } | { act: "news"; step: "next" | "more" | "aloud" | "quiet" | "stop" } | { act: "dance" } | { act: "picture" };
export type Answer = Reply | { label: string; then: Local };
/** Eine Meldung hat ihre eigene Blase: woher und wann, die Überschrift, ein Zeichen für ihr Fach. */
export type Story = { from: string; head: string; sign: Beat };
export type Talk = { text: string; answers: readonly Answer[]; story?: Story };

const FINE: Answer = { label: "Gut so", close: true };
export const BACK: Answer = { label: "Zurück", then: { act: "back" } };
const then = (label: string, line: Talk): Answer => ({ label, then: { act: "say", line } });
const upper = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
/** „heute“, „morgen“, „am Samstag“, „am 24. Februar“: mitten im Satz. */
export function spokenDay(day: string, today: string): string {
  const named = relativeDay(day, today);
  if (/^(Heute|Morgen|Gestern)$/.test(named)) return named.toLowerCase();
  const [name, date] = named.split(", ");
  return day > today && day < addDays(today, 7) ? `am ${name}` : `am ${date}`;
}
const at = (time: string | null) => (time ? ` um ${time}` : "");
const quoted = (title: string) => `„${title}“`;

/** Auf welchen Tag? */
const otherDay = ({ id, title, day }: Slip, today: string): Talk => ({
  text: `Wann soll ${quoted(title)} dran sein?`,
  answers: [...dayChoices(today).filter((choice) => choice.day !== day).map((choice): Answer => ({ label: choice.label, call: { do: "move", id, day: choice.day } })), { label: "Doch nicht", close: true }],
});
/** Um wie viel Uhr? Vorbei ist vorbei, das bietet er nicht an. */
function laterToday({ id, title }: Slip, { time }: Now): Talk {
  const hours = ["12:00", "15:00", "18:00", "20:00", "21:30"].filter((hour) => hour > time).slice(0, 2);
  return {
    text: `Wann passt ${quoted(title)} besser?`,
    answers: [{ label: "In 30 Minuten", call: { do: "later", id, minutes: 30 } }, { label: "In einer Stunde", call: { do: "later", id, minutes: 60 } }, ...hours.map((hour): Answer => ({ label: `Um ${hour}`, call: { do: "schedule", id, time: hour } }))],
  };
}

/** Was man zu einem Zettel sagen kann. */
export function aboutSlip(slip: Slip, room: RoomName, now: Now): Talk {
  const { id, title, head, can, done } = slip, may = (what: Slip["can"][number]) => can.includes(what);
  if (done) return { text: `${quoted(title)} ${room === "kueche" ? "liegt im Wagen" : "ist erledigt"}.`, answers: [...(may("reopen") ? [{ label: room === "kueche" ? "Wieder auf die Liste" : "Doch noch offen", call: { do: "reopen", id } } satisfies Answer] : []), FINE] };
  const remove: Answer[] = may("remove") ? [{ label: room === "gaming" ? "Routine beenden" : room === "kueche" ? "Von der Liste" : "Streichen", call: { do: "remove", id } }] : [];
  if (room === "kueche") return { text: `${title}${head ? `, ${head}` : ""}. Schon im Wagen?`, answers: [...(may("done") ? [{ label: "Ja, liegt drin", call: { do: "complete", id } } satisfies Answer] : []), { label: "Noch nicht", close: true }, ...remove] };
  if (room === "gaming") return may("done") ? { text: `${quoted(title)} für heute geschafft?`, answers: [{ label: "Ja, geschafft", call: { do: "complete", id } }, { label: "Noch nicht", close: true }, ...remove] } : { text: `${quoted(title)} ist heute nicht dran.`, answers: [FINE, ...remove] };
  const today = slip.day === null || slip.day <= now.day, when = slip.day && slip.day !== now.day ? `, ${slip.day < now.day ? "liegt noch" : spokenDay(slip.day, now.day)}` : "";
  return {
    text: `${upper(title)}${when}${at(slip.time)}. Was machen wir damit?`,
    answers: [
      ...(may("done") ? [{ label: "Erledigt", call: { do: "complete", id } } satisfies Answer] : []), ...(may("later") && today ? [then("Später heute", laterToday(slip, now))] : []),
      ...(may("move") ? [then("Anderer Tag", otherDay(slip, now.day))] : []), ...(may("skip") ? [{ label: "Heute nicht", call: { do: "skip", id } } satisfies Answer] : []), ...(may("move") || may("skip") ? remove.slice(0, may("skip") ? 0 : 1) : remove),
      ...(can.length === 0 ? [FINE] : []),
    ],
  };
}

/** Eine seiner Bemerkungen, mit dem Weg zur nächsten. */
export function aboutRemark({ remarks }: Pick<HomeState, "remarks">, n: number): Talk | null {
  const remark: Remark | undefined = remarks[n];
  if (!remark) return null;
  const next = aboutRemark({ remarks }, n + 1);
  return { text: remark.text, answers: [...remark.replies, ...(next ? [then("Was noch?", next)] : remark.replies.length === 0 ? [FINE] : [])] };
}

const open = (slips: readonly Slip[]) => slips.filter(({ done }) => !done);
const missing = ({ shopping }: HomeState) => `Es fehlt noch: ${enumerateShort(shopping.open.map(({ title }) => title))}.`;

/** Was er sagt, wenn man ihn antippt. */
export function greeting(state: HomeState, room: RoomName): Talk {
  const { now, today, shopping, streak, talk, routines } = state;
  if (room === "kueche") {
    if (shopping.status !== "da") return { text: shopping.reason, answers: [FINE, { label: "Verbindungen", href: "/verbindungen" }] };
    return { text: shopping.open.length > 0 ? missing(state) : shopping.cart.length > 0 ? "Alles im Wagen." : "Wir haben alles da.", answers: [{ label: "Zeig die Liste", then: { act: "board", board: "liste" } }, { label: "Kühlschrank auf", then: { act: "board", board: "fach" } }, ...(shopping.cart.length > 0 ? [{ label: "Eingekauft", call: { do: "clearCart" } } satisfies Answer] : [])] };
  }
  if (room === "arbeit") {
    if (!talk.ready) return { text: talk.reason, answers: [{ label: "Zeig die Woche", then: { act: "board", board: "woche" } }, FINE] };
    return { text: "Worum geht's?", answers: [{ label: "Was ist heute wichtig?", ask: "Was ist heute wichtig?" }, { label: "Plan mir den Tag", ask: "Plane mir den Rest des Tages." }, { label: "Zeig die Woche", then: { act: "board", board: "woche" } }] };
  }
  if (room === "gaming") {
    const left = open(routines).filter(({ day }) => day === now.day);
    const days = streak.days === 0 ? "Heute fängt eine neue Serie an." : `${streak.days} ${streak.days === 1 ? "Tag" : "Tage"} in Folge.`;
    return { text: routines.length === 0 ? "Noch keine Routine. Was möchtest du regelmäßig tun?" : `${days} ${left.length > 0 ? `Heute fehlt noch: ${enumerateShort(left.map(({ title }) => title))}.` : "Für heute ist alles geschafft."}`, answers: [...(left.length > 0 ? [{ label: `${left[0].title} ist geschafft`, call: { do: "complete", id: left[0].id } } satisfies Answer] : []), { label: "Neue Routine", then: { act: "type", line: { text: "Was möchtest du regelmäßig tun?", answers: [] } } }, { label: "Zeig die Serie", then: { act: "board", board: "schirm" } }] };
  }
  const first = aboutRemark(state, 0);
  if (first) return { ...first, answers: first.answers.slice(0, 4) };
  const next = open(today)[0];
  return next ? { text: `Als Nächstes kommt ${quoted(next.title)}${at(next.time)}.`, answers: [{ label: "Zeig mal", then: { act: "show", id: next.id } }, FINE] } : { text: "Für heute ist alles geschafft. Und jetzt?", answers: [{ label: "Tanz mal", then: { act: "dance" } }, FINE] };
}

/** Ein angetippter Tag im Kalender. */
export function aboutDay(day: string, slips: readonly Slip[], holiday: string | null, today: string): Talk {
  const when = spokenDay(day, today), list = slips.filter(({ routine }) => !routine), shown = list.slice(0, 3).map(({ title, time }) => `${title}${at(time)}`).join(", ");
  const text = `${upper(when)}${holiday ? ` ist ${holiday}` : ""}${list.length > 0 ? `${holiday ? ". Da steht" : ":"} ${shown}${list.length > 3 ? ` und ${list.length - 3} mehr` : ""}` : holiday ? " und sonst nichts" : day < today ? " war nichts Besonderes" : " ist noch frei"}.`;
  return { text, answers: [...(day === today ? [{ label: "Zeig den Tag", room: "heute" } satisfies Answer] : []), ...(day >= today ? [{ label: "Da soll was hin", then: { act: "type", day, line: { text: `Was und wann? Ich trag es ${when} ein.`, answers: [BACK] } } } satisfies Answer] : []), BACK] };
}

/** Was er zu einer Tafel sagt, vor der man steht. */
export function aboutBoard(board: BoardName, state: HomeState, mouse: boolean): Talk {
  const { shopping, streak } = state;
  switch (board) {
    case "liste":
      if (shopping.status !== "da") return { text: shopping.reason, answers: [BACK] };
      return { text: shopping.open.length > 0 ? `${shopping.open.length === 1 ? "Eins fehlt" : `${shopping.open.length} Sachen fehlen`} noch. Antippen hakt ab.` : shopping.cart.length > 0 ? "Alles im Wagen. Hast du schon bezahlt?" : "Die Liste ist leer. Was fehlt?", answers: [...(shopping.open.length === 0 && shopping.cart.length > 0 ? [{ label: "Ja, eingekauft", call: { do: "clearCart" } } satisfies Answer] : []), { label: "Kühlschrank auf", then: { act: "board", board: "fach" } }, BACK] };
    case "fach": {
      const shut: Answer = { label: "Tür zu", then: { act: "back" } };
      if (shopping.status !== "da") return { text: shopping.reason, answers: [shut] };
      const names = shopping.usual.slice(0, 2);
      return { text: names.length > 0 ? `Sonst kaufst du um diese Zeit ${enumerateShort(names)}. Soll das mit?` : "Sieht gut aus. Mir fällt gerade nichts ein, was fehlt.", answers: [...names.map((name): Answer => ({ label: upper(name), call: { do: "write", room: "kueche", text: name } })), { label: "Zeig die Liste", then: { act: "board", board: "liste" } }, shut] };
    }
    case "woche": return { text: mouse ? "Zieh einen Zettel auf einen anderen Tag." : "Halt einen Zettel fest und zieh ihn auf einen anderen Tag.", answers: [BACK] };
    case "schirm": return { text: streak.days > 0 ? `${streak.days} ${streak.days === 1 ? "Tag" : "Tage"} ohne Lücke. Jedes helle Feld ist ein Tag, an dem alles geschafft war.` : "Jedes helle Feld ist ein Tag, an dem alles geschafft war.", answers: [{ label: "Routinen ansehen", href: "/routinen" }, BACK] };
    default: return { text: "Tipp auf einen Tag.", answers: [BACK] };
  }
}
/** Ein Zettel an der Woche. */
export function aboutPinned(slip: Slip, now: Now): Talk { const { text, answers } = aboutSlip(slip, "heute", now); return { text, answers: [...answers.filter((answer) => !("close" in answer)).slice(0, 4), BACK] }; }

/** Hinter dem Zeichen oben rechts: was nicht in ein Zimmer passt. */
export const more = ({ closed }: HomeState): Talk => ({
  text: "Was brauchst du?",
  answers: [{ label: "Alles als Liste", href: "/liste" }, closed ? { label: "Tag wieder öffnen", call: { do: "closeDay", closed: false } } : { label: "Feierabend", href: "/abend" }, { label: "Routinen", href: "/routinen" }, { label: "Verbindungen", href: "/verbindungen" }],
});

/** Eine neue Routine: erst was, dann an welchen Tagen, dann um wie viel Uhr. */
export function newRoutine(title: string, today: string): Talk {
  const name = upper(title), choices = ["1234567", "12345", "67", String(weekday(today))];
  return { text: `${name}. An welchen Tagen?`, answers: choices.map((days): Answer => then(dayNames(days), { text: `${dayNames(days)}. Und um wie viel Uhr?`, answers: [...["07:30", "12:30", "18:00"].map((time): Answer => ({ label: time.replace(/^0/, ""), call: { do: "routine", fields: { title: name, days, time } } })), { label: "Egal wann", call: { do: "routine", fields: { title: name, days, time: null } } }] })) };
}

/** Eine Meldung, die er aus der Zeitung vorliest. */
export const reading = ({ title, source }: Headline, first: boolean): string => `${first && source ? `${source} schreibt: ` : ""}${title}${/[.!?…]$/.test(title) ? "" : "."}`;
/** Wie sie in der Blase steht. Die Worte der Redaktion bleiben, wie sie sind. */
export function storyOf({ title, source, href, at }: Headline, today: string): Story {
  const { day, time } = Number.isNaN(Date.parse(at)) ? { day: "", time: "" } : nowLocal(new Date(at));
  const when = !day || day === today ? time : day === addDays(today, -1) ? `gestern, ${time}` : relativeDay(day, today).split(",")[0];
  return { from: [source, when].filter(Boolean).join(" · "), head: title, sign: beatOf(href) };
}
/** Der erste Satz. Ist er lang, endet er an einem Wort mit „…“; der Rest steht hinter „Ganz lesen“. */
export function gist({ title, text }: Headline, most = 150): string {
  if (text.trim() === title.trim()) return "";
  // Hinter „3.“ oder „Dr.“ hört kein Satz auf.
  const end = [...text.matchAll(/(?<!\d|(?<!\p{L})(?:\p{L}|Dr|Prof|St|Nr|ca|bzw|etc|usw|Mio|Mrd|Abs|Art))[.!?…]+[“"]?(?=\s|$)/gu)][0], first = end ? text.slice(0, end.index + end[0].length) : text;
  if (first.length <= most) return first;
  return `${first.slice(0, first.lastIndexOf(" ", most)).replace(/[\s,;:–-]+$/, "")} …`;
}
export const aboutHeadline = (headline: Headline, { aloud, canSpeak, today }: { aloud: boolean; canSpeak: boolean; today: string }): Talk => ({
  text: gist(headline), story: storyOf(headline, today),
  answers: [{ label: "Nächste", then: { act: "news", step: "next" } }, { label: "Ganz lesen", href: headline.href }, ...(canSpeak ? [aloud ? ({ label: "Lies leise", then: { act: "news", step: "quiet" } } satisfies Answer) : ({ label: "Lies laut vor", then: { act: "news", step: "aloud" } } satisfies Answer)] : []), { label: "Reicht", then: { act: "news", step: "stop" } }],
});

/** Was er sagt, wenn man ihn irgendwo hinschickt. */
export const AT_SPOT: Partial<Record<SpotName, string>> = { tisch: "Erst mal einen Kaffee.", herd: "Ich fang schon mal an.", sessel: "Ein Kapitel geht noch.", sofa: "Kurz mal sitzen.", fenster: "Der Dom steht noch.", kaffee: "Fünf Minuten Pause.", automat: "Eine Runde. Wirklich nur eine.", sack: "Hier ist es am besten.", matte: "Machst du mit?", zeitung: "Mal sehen, was los ist." };

/** Zerlegt einen langen Text in Blasen: höchstens so viele Zeichen, möglichst an Satzenden. */
export function pages(text: string, most = 170): string[] {
  const clean = text.replace(/\*\*|__|^#+\s*/gm, "").replace(/^\s*[-*]\s+/gm, "· ").trim(), out: string[] = [];
  for (const part of clean.split(/\n{2,}/).flatMap((block) => block.split(/(?<=[.!?…])\s+(?=[A-ZÄÖÜ„·\d])/))) {
    let rest = part.trim();
    if (!rest) continue;
    const last = out[out.length - 1];
    if (last !== undefined && last.length + rest.length + 1 <= most) { out[out.length - 1] = `${last} ${rest}`; continue; }
    while (rest.length > most) { const cut = rest.lastIndexOf(" ", most), end = cut > most / 2 ? cut : most; out.push(rest.slice(0, end).trim()); rest = rest.slice(end).trim(); }
    out.push(rest);
  }
  return out.length > 0 ? out : [""];
}
/** So viele Sekunden braucht man zum Lesen. */
export const readingTime = (text: string) => Math.max(2.4, 1.2 + text.split(/\s+/).length * 0.36);
