import "server-only";

import {
  routineDays,
  routineEntries,
  routineRate,
  routineWeek,
  tasksBetween,
  type DatedTask,
  type Routine,
  type RoutineDay,
} from "@/lib/aufgaben";
import { hasClaude } from "@/lib/claude";
import type { Habit } from "@/lib/gewohnheit";
import type { HouseholdState } from "@/lib/haushalt";
import type { Article } from "@/lib/haushalt-daten";
import { loadToday, type Today } from "@/lib/heute";
import { IDEA_YES } from "@/lib/ideen-regeln";
import { holiday } from "@/lib/kalender";
import { dueNow, isLate, type PlanItem } from "@/lib/plan";
import { isRoom } from "@/lib/raeume";
import { symbolFor, TONES } from "@/lib/symbol";
import { ASKED, helpWith, moreAbout, salute, type Line, type Way } from "@/lib/tipps";
import { shelves, wareFor } from "@/lib/ware";
import { addDays, dayNames, mondayOf, nowLocal, sinceDay, weekday, type Now } from "@/lib/zeit";
import type { HomeState, Remark, Reply, Slip } from "@/wohnung/vertrag";

/**
 * Der Stand des Tages, so wie ihn die gezeichnete Wohnung braucht
 * (`wohnung/vertrag.ts`): aus Aufgaben, Routinen und Waren werden Zettel, aus
 * Damons Tipps Sätze mit Antworten zum Antippen. Entschieden wird hier nichts
 * Neues; was ansteht und was Damon sagt, kommt aus `heute.ts`.
 */

export const CALENDAR_DAYS = 42;
const GRID_DAYS = 35;
/** So weit zurück zählt die Serie. */
const STREAK_DAYS = 365;
const MAX_USUAL = 10;

// --- Zettel ------------------------------------------------------------------

const look = (title: string) => {
  const name = symbolFor(title);
  return { picture: { kind: "aufgabe", name } as const, tone: TONES[name] };
};

const slipId = ({ source, id }: Pick<PlanItem, "source" | "id">) => `${source}:${id}`;

/** Was sich mit einer Aufgabe tun lässt. Dieselben Regeln wie im Aufgabenblatt der Liste. */
function options({ source, day, routine }: PlanItem, doneDay: string | null, today: string): Slip["can"] {
  // Zurücknehmen geht nur am selben Tag.
  if (doneDay !== null) return doneDay === today ? ["reopen"] : [];
  // Was im Haushalt erst kommt, ist nur zum Ansehen.
  if (source === "haushalt") return day && day > today ? [] : ["done", "later", "move", routine ? "skip" : "remove"];
  if (day === null || day > today) return ["done", "move", "remove"];
  return routine ? ["done", "later", "skip"] : ["done", "later", "move", "remove"];
}

/** Ein Zettel an der Tafel. Geschafftes hängt an dem Tag, an dem es geschafft wurde. */
export function taskSlip(item: PlanItem, doneDay: string | null, now: Now): Slip {
  const day = doneDay ?? item.day;
  // Die Uhrzeit von Montag sagt über den Mittwoch nichts, an dem es dann geschafft wurde.
  const time = item.day === day ? item.time : null;
  const waiting = doneDay === null && day !== null && day < now.day;
  return {
    id: slipId(item),
    title: item.title,
    head: waiting ? sinceDay(day, now.day) : (time ?? ""),
    note: item.source === "haushalt" ? "Haushalt" : item.routine ? "Routine" : "",
    ...look(item.title),
    day,
    time,
    done: doneDay !== null,
    late: doneDay === null && isLate(item, now),
    routine: item.routine,
    can: options(item, doneDay, now.day),
  };
}

/** Nach Uhrzeit. Ohne Uhrzeit ans Ende: erst was am längsten liegt, zuletzt, was geschafft ist. */
function byClock(slips: readonly Slip[], today: string): Slip[] {
  const rank = ({ day, time, done }: Slip) => (day === today && time ? time : done ? "99" : `98${day ?? "9"}`);
  return [...slips].sort((a, b) => rank(a).localeCompare(rank(b)) || a.title.localeCompare(b.title));
}

// --- Kalender ----------------------------------------------------------------

/** Die Tafel: sechs Wochen ab dem Montag, in dessen Woche der Monat beginnt. */
export const calendarStart = (today: string) => mondayOf(`${today.slice(0, 7)}-01`);

export function calendarOf(
  input: { own: readonly DatedTask[]; household: readonly DatedTask[]; routines: readonly Routine[] },
  now: Now
): HomeState["calendar"] {
  const slips = [...input.own, ...input.household].map((item) => taskSlip(item, item.doneDay, now));
  const start = calendarStart(now.day);
  return Array.from({ length: CALENDAR_DAYS }, (_, index) => {
    const day = addDays(start, index);
    // Heute hat jede Routine ihren echten Eintrag, danach steht sie nur als Aussicht da.
    const coming = input.routines
      .filter(({ days }) => day > now.day && days.includes(String(weekday(day))))
      .map(({ id, title, time }): Slip => ({
        id: `routine:${id}:${day}`, title, head: time ?? "", note: "Routine", ...look(title), day, time, done: false, late: false, routine: true, can: [],
      }));
    const there = [...slips.filter((slip) => slip.day === day), ...coming];
    return { day, holiday: holiday(day), slips: byClock(there, day) };
  });
}

// --- Einkauf -----------------------------------------------------------------

/** Die Fächer heissen in `ware.ts` nach ihrer Farbe; dieselben Töne stehen in `einkauf.css`. */
const SHELF_TONES: Record<string, string> = {
  gruen: "#5fae5a", kalt: "#5a9be0", eisig: "#46b3cc", warm: "#e89a3c", rosa: "#e8688a", lila: "#9a7be0", tuerkis: "#3bb29a", sand: "#c08358", grau: "#8a7f93",
};

/** Waren in der Reihenfolge, in der man durch den Laden geht. „done“ heisst: liegt im Wagen. */
function wareSlips(articles: readonly Article[], inCart: boolean, today: string): Slip[] {
  return shelves(articles)
    .flatMap(({ tone, articles: items }) => items.map((article) => ({ tone, article })))
    .map(({ tone, article: { id, name, amount, category, since } }, index): Slip => ({
      // Ohne Kennung ist die Gegenstelle zu alt: Dann ist der Zettel nur zum Lesen.
      id: id ? `ware:${id}` : `ware:?${index}${name}`,
      title: name,
      head: amount ?? "",
      note: since && since < today ? sinceDay(since, today) : "",
      picture: { kind: "ware", name: wareFor(name, category) },
      tone: SHELF_TONES[tone] ?? SHELF_TONES.grau,
      day: null,
      time: null,
      done: inCart,
      late: false,
      routine: false,
      can: id ? [inCart ? "reopen" : "done", "remove"] : [],
    }));
}

export function shoppingOf(household: HouseholdState, usual: readonly Habit[], today: string): HomeState["shopping"] {
  if (household.status !== "da") {
    const reason =
      household.status === "aus"
        ? "Die Einkaufsliste kommt aus dem Haushaltshilfer, und mit dem bin ich noch nicht verbunden."
        : `Vom Haushaltshilfer bekomme ich keine Einkaufsliste. ${household.reason}`;
    return { status: household.status, reason, open: [], cart: [], usual: [] };
  }
  return {
    status: "da",
    reason: "",
    open: wareSlips(household.data.shopping, false, today),
    cart: wareSlips(household.data.cart, true, today),
    usual: usual.slice(0, MAX_USUAL).map(({ name, amount }) => (amount ? `${amount} ${name}` : name)),
  };
}

// --- Routinen ----------------------------------------------------------------

/** Ein Zettel je Routine. Ist sie heute dran, meint Abhaken den heutigen Eintrag. */
export function routineSlips(
  input: {
    weeks: ReturnType<typeof routineWeek>;
    rates: ReturnType<typeof routineRate>;
    entries: ReturnType<typeof routineEntries>;
    open: readonly PlanItem[];
  },
  now: Now
): Slip[] {
  return input.weeks.map(({ routine: { id, title, time, days }, dots }) => {
    const entry = input.entries.get(id);
    const item = entry && input.open.find((open) => open.source === "damon" && open.id === entry.id);
    const rate = input.rates.get(id);
    return {
      id: `routine:${id}`,
      title,
      head: dayNames(days),
      note: [time && `${time} Uhr`, rate && `${rate.done} von ${rate.due} in vier Wochen`].filter(Boolean).join(", "),
      ...look(title),
      day: entry ? now.day : null,
      time: item?.time ?? time,
      done: entry?.done ?? false,
      late: item ? isLate(item, now) : false,
      routine: true,
      can: entry ? [entry.done ? "reopen" : "done", "remove"] : ["remove"],
      dots,
    };
  });
}

/** Die Serie und das Raster darunter. Tage ohne Routine unterbrechen nichts, und heute zählt erst, wenn alles geschafft ist. */
export function streakOf(rows: readonly RoutineDay[], today: string): HomeState["streak"] {
  const share = new Map(rows.map(({ day, done, due }) => [day, done / due]));
  const first = rows[0]?.day ?? today;
  let days = 0;
  for (let day = today; day >= first; day = addDays(day, -1)) {
    const part = share.get(day);
    if (part === 1) days += 1;
    else if (part !== undefined && day !== today) break;
  }
  const start = addDays(mondayOf(today), 7 - GRID_DAYS);
  const shown = rows.filter(({ day }) => day >= start && day <= today);
  const sum = (key: "done" | "due") => shown.reduce((total, row) => total + row[key], 0);
  return {
    days,
    done: sum("done"),
    due: sum("due"),
    grid: Array.from({ length: GRID_DAYS }, (_, index) => share.get(addDays(start, index)) ?? null),
  };
}

// --- Was Damon sagt ----------------------------------------------------------

/** Ein Knopf, der in der Liste auf eine Seite führt. In der Wohnung ist das oft nur ein Zimmer weiter. */
function wayReplies({ href, text: label }: Way, claude: boolean): Reply[] {
  if (href === "/einkauf") return [{ label, room: "kueche" }];
  if (href === "/chat") return [{ label, room: "arbeit" }];
  const asked = /^\/chat\?frage=(\w+)$/.exec(href)?.[1];
  if (!asked) return [{ label, href }];
  return claude && Object.hasOwn(ASKED, asked) ? [{ label, ask: ASKED[asked] }] : [];
}

/** Dieselben Antworten wie unter der Sprechblase der Liste (`components/vorschlaege.tsx`). */
function repliesTo(line: Line, now: Now, claude: boolean): Reply[] {
  switch (line.kind) {
    case "tipp":
      return line.link ? wayReplies(line.link, claude) : [];
    case "frage": {
      const id = slipId(line.item);
      const own = line.item.source === "damon" && line.item.routine;
      return [
        { label: "Erledigt", call: { do: "complete", id } },
        own
          ? { label: "Heute nicht", call: { do: "skip", id } }
          : { label: "Auf morgen", call: { do: "move", id, day: addDays(now.day, 1) } },
      ];
    }
    case "vorschlag": {
      const { key, accept, action } = line.suggestion;
      const time = "time" in action ? action.time : "";
      return [
        { label: accept, call: { do: "suggestion", key, yes: true, time } },
        { label: "Nein", call: { do: "suggestion", key, yes: false, time } },
      ];
    }
    case "idee": {
      const { id, action } = line.idea;
      const no: Reply = { label: "Nein danke", call: { do: "idea", id, yes: false } };
      const label = IDEA_YES[action.kind];
      if (action.kind !== "tipp") return [{ label, call: { do: "idea", id, yes: true } }, no];
      return claude ? [{ label, ask: moreAbout(line.idea) }, no] : [no];
    }
  }
}

/** Was gerade ansteht, mit allem, was man sofort darauf antworten kann. */
function dueRemark(due: PlanItem, now: Now, claude: boolean): Remark {
  const id = slipId(due);
  const soon = due.time! > now.time;
  return {
    key: `dran:${id}`,
    label: soon ? "Gleich dran" : "Jetzt dran",
    text: soon ? `Gleich um ${due.time} steht „${due.title}“ an.` : `„${due.title}“ steht seit ${due.time} an.`,
    replies: [
      { label: "Erledigt", call: { do: "complete", id } },
      { label: "30 Min. später", call: { do: "later", id, minutes: 30 } },
      ...(claude ? [{ label: "Hilf mir dabei", ask: helpWith(due.title) }] : []),
    ],
  };
}

export function remarksFor(
  { now, closed, due, lines, household }: Pick<Today, "now" | "closed" | "lines" | "household"> & { due: PlanItem | null },
  claude: boolean
): Remark[] {
  if (closed) {
    const replies: Reply[] = [{ label: "Tag wieder öffnen", call: { do: "closeDay", closed: false } }];
    return [{ key: "feierabend", label: "Feierabend", text: "Feierabend. Bis morgen melde ich mich nicht mehr.", replies }];
  }
  const hello = due ? null : salute(now);
  const said = lines
    // Steht etwas an, wäre „Bis 14:30 steht nichts Festes an“ daneben nur verwirrend.
    .filter(({ key }) => !due || key !== "tag")
    .map((line, index): Remark => ({
      key: line.key,
      label: line.label,
      text: [index === 0 && line.kind === "tipp" && hello, line.text, line.kind === "idee" && line.idea.reason].filter(Boolean).join(" "),
      replies: repliesTo(line, now, claude),
    }));
  const missing: Remark[] =
    household.status === "fehler"
      ? [{ key: "haushalt", label: "Haushalt", text: `Die Haushaltsaufgaben fehlen mir gerade. ${household.reason}`, replies: [] }]
      : [];
  return [...(due ? [dueRemark(due, now, claude)] : []), ...said, ...missing];
}

// --- Alles zusammen ----------------------------------------------------------

const talkOf = (ready: boolean): HomeState["talk"] => ({
  ready,
  reason: ready ? "" : "Zum Reden fehlt mir noch der Schlüssel für Claude. Alles andere geht schon.",
});

/** `task` und `room` kommen aus der Adresse: `/?aufgabe=<id>` und `/?zimmer=<name>`. */
export async function loadHome(wish: { task?: unknown; room?: unknown } = {}, at: Now = nowLocal()): Promise<HomeState> {
  const state = await loadToday(at);
  const { now, closed, open, done, upcoming, household } = state;
  const claude = hasClaude();
  const home = household.status === "da" ? household.data : null;
  const due = closed ? null : dueNow(open, now);

  const start = calendarStart(now.day);
  const weeks = routineWeek(now.day);
  const today = [...open.map((item) => taskSlip(item, null, now)), ...done.map((item) => taskSlip(item, now.day, now))];
  const calendar = calendarOf(
    {
      own: tasksBetween(start, addDays(start, CALENDAR_DAYS - 1)),
      household: [
        ...[...state.shared, ...state.ahead].map((item) => ({ ...item, doneDay: null })),
        ...(home?.done ?? []).map((item) => ({ ...item, doneDay: now.day })),
      ],
      routines: weeks.map(({ routine }) => routine),
    },
    now
  );

  // Hinweis und Widget nennen nur die Kennung, nicht woher sie kommt.
  const named = (slip: Slip) => typeof wish.task === "string" && (slip.id === `damon:${wish.task}` || slip.id === `haushalt:${wish.task}`);
  let focus = [...today, ...calendar.flatMap(({ slips }) => slips)].find(named)?.id ?? null;
  if (focus === null) {
    // Ohne Tag oder erst in ein paar Wochen: Gesucht ist er trotzdem, also liegt er mit dabei.
    const slip = upcoming.map((item) => taskSlip(item, null, now)).find(named);
    if (slip) today.push(slip);
    focus = slip?.id ?? null;
  }

  return {
    now,
    closed,
    today: byClock(today, now.day),
    due: due && slipId(due),
    calendar,
    shopping: shoppingOf(household, state.usual, now.day),
    routines: routineSlips({ weeks, rates: routineRate(now.day), entries: routineEntries(now.day), open }, now),
    streak: streakOf(routineDays(addDays(now.day, -STREAK_DAYS), now.day), now.day),
    remarks: remarksFor({ now, closed, due, lines: state.lines, household }, claude),
    talk: talkOf(claude),
    focus,
    room: isRoom(wish.room) ? wish.room : "heute",
  };
}
