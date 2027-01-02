import "server-only";

import { completeTask, createTask, dismiss, doneTasks, dropTask, reopenTask, routineDays, saveSetting, setting, tasksBetween, type Routine, type WeekDot } from "@/lib/aufgaben";
import { areaOf } from "@/lib/bereich";
import type { Outcome } from "@/lib/handeln";
import {
  askOf, belongs, howOften, ideaById, ideaFor, kindOf, knowsSport, MOST_OWN, otherSports, parseMemory, REST_DAYS, shelfOf, shelfRemark, sportName, streakOf, trialOf, verdictRemark, whenToTry,
  type HobbyKind, type HobbyStep, type HobbyUndo, type IdeaNote, type Memory, type Own, type Verdict,
} from "@/lib/hobby-regeln";
import { addDays, mondayOf, nowLocal, relativeDay, weekday, type Now } from "@/lib/zeit";
import { paperChoice } from "@/lib/zeitung-wahl";
import type { HomeState, Said, Slip } from "@/wohnung/vertrag";

/**
 * Der Hobbyraum auf dem Server: was Damon über die Hobbys weiss, was davon im
 * Zimmer steht, und was sich daran ändern lässt. Gerechnet wird in
 * `hobby-regeln.ts`. Das Gedächtnis liegt als geprüftes JSON in `setting`; es
 * ist privat und geht nirgendwohin ausser in die Wohnung.
 */
const NAME = "hobby";
/** So weit zurück zählt die Serie. */
const STREAK_DAYS = 365;
export const loadMemory = (): Memory => parseMemory(setting(NAME));
const save = (memory: Memory) => saveSetting(NAME, JSON.stringify(memory));
const isHobby = (item: Pick<Routine, "title" | "area">) => areaOf(item) === "hobby";

// --- Was im Zimmer steht -----------------------------------------------------

/** Was es ohne feste Tage gibt. Gibt es dafür inzwischen eine Routine, steht es dort. */
const looseOf = ({ own }: Memory, routines: readonly Pick<Routine, "title">[]): Own[] => own.filter((one) => !routines.some(({ title }) => belongs(one, title)));

export function loadHobby({ now: { day: today }, closed, open, weeks, look }: { now: Now; closed: boolean; open: number; weeks: readonly { routine: Routine; dots: readonly WeekDot[] }[]; look: (title: string) => Pick<Slip, "picture" | "tone"> }): { hobby: NonNullable<HomeState["hobby"]>; slips: Slip[]; streak: HomeState["streak"] } {
  const memory = loadMemory(), mine = weeks.filter(({ routine }) => isHobby(routine)), own = looseOf(memory, mine.map(({ routine }) => routine));
  const tasks = tasksBetween(addDays(today, -STREAK_DAYS), "9999-12-31"), feats = tasks.flatMap((task) => (task.doneDay && !task.routine && isHobby(task) ? [{ title: task.title, day: task.doneDay }] : []));
  // Diese Woche: was bis heute dran war, und was bis Sonntag noch kommt. Was es am Montag noch nicht gab, fehlt auch nicht.
  const monday = mondayOf(today), days = routineDays(addDays(today, -STREAK_DAYS), today, undefined, isHobby), here = days.filter(({ day }) => day >= monday), sum = (key: "done" | "due") => here.reduce((total, one) => total + one[key], 0);
  const coming = mine.flatMap(({ dots }) => dots.slice(weekday(today))).filter((dot) => dot === "offen").length;
  const streak = streakOf({ days, now: { done: sum("done"), due: sum("due") + coming }, own, feats, today });

  const kinds: HobbyKind[] = [...mine.map(({ routine: { title } }) => kindOf(title)), ...own.map(({ kind }) => kind)];
  const trials = Object.entries(memory.ideas).flatMap(([id, note]) => { const idea = ideaById(id), task = tasks.find((one) => one.id === note.task) ?? null; return idea && task ? [{ idea, task, state: trialOf(note, task, today) }] : []; });
  const asked = trials.find(({ state }) => state === "fragen"), planned = trials.find(({ state }) => state === "geplant");
  const idea = ideaFor(memory, kinds, today, !!(asked ?? planned)), verdict = asked ? verdictRemark(asked.idea, asked.task.doneDay !== null) : null, known = knowsSport(memory, kinds);

  const slips = own.map((one): Slip => {
    const days = new Set(feats.filter(({ title, day }) => day >= monday && belongs(one, title)).map(({ day }) => day)), done = days.has(today), week = { done: days.size, goal: one.weekly };
    return { id: `hobby:${one.id}`, title: one.title, head: week.goal > 0 ? `${week.done} von ${week.goal}` : "", note: "", ...look(one.title), day: null, time: null, done, late: false, routine: false, area: "hobby", can: [done ? "reopen" : "done", "remove"], week };
  });
  return {
    hobby: {
      shelf: shelfOf(kinds, known, (asked ?? planned)?.idea.thing ?? idea?.thing ?? null),
      ask: askOf({ memory, kinds, verdict, idea, today, open, closed }),
      club: paperChoice().club,
      free: shelfRemark({ verdict, idea, planned: planned ? { title: planned.idea.title, day: planned.task.day } : null }, today),
    },
    slips, streak,
  };
}

// --- Was sich ändern lässt ---------------------------------------------------

const done = (text: string, undo?: HobbyUndo): Outcome => ({ ok: true, text, ...(undo && { undo }) });
const failed = (error: string): Outcome => ({ ok: false, error });
const GONE = "Das steht nicht mehr im Regal.";
const OFTEN = ["mal so, mal so", "einmal die Woche", "zweimal die Woche", "dreimal die Woche"];
const often = (weekly: number) => OFTEN[weekly] ?? `${weekly}-mal die Woche`;

/** Stellt es dazu, oder ändert, wie oft. */
function put(memory: Memory, one: Omit<Own, "since">): Memory {
  const { day } = nowLocal(), old = memory.own.find(({ id }) => id === one.id);
  return { ...memory, own: [...memory.own.filter(({ id }) => id !== one.id), { ...one, since: old?.since ?? day }] };
}
const before = ({ own, sport }: Memory) => ({ own, sport });

export function startSport(kind: HobbyKind, weekly: number): Outcome {
  const memory = loadMemory(), title = sportName(kind);
  if (!title) return failed("Das kenne ich nicht.");
  if (memory.own.length >= MOST_OWN && !memory.own.some(({ id }) => id === kind)) return failed("Das Regal ist voll. Nimm erst etwas heraus.");
  save({ ...put(memory, { id: kind, kind, title, weekly }), sport: null });
  return done(`${title}, ${often(weekly)}. Das steht jetzt im Regal`, { was: "hobby", before: before(memory) });
}
/** Keinen Sport, oder erst einmal nicht danach fragen. */
export function declineSport(later: boolean): Outcome {
  const memory = loadMemory();
  save({ ...memory, sport: { was: later ? "spaeter" : "keiner", day: nowLocal().day } });
  return done(later ? "Gut, ich frage in ein paar Wochen noch einmal" : "Alles klar, dann frage ich nicht weiter", { was: "hobby", before: before(memory) });
}

const note = (memory: Memory, id: string, entry: IdeaNote): Memory => ({ ...memory, ideas: { ...memory.ideas, [id]: entry } });
/** Was vorher zu dieser Anregung galt. */
const old = (memory: Memory, id: string) => ({ id, note: memory.ideas[id] ?? null });

export function tryIdea(id: string, day: string): Outcome {
  const memory = loadMemory(), idea = ideaById(id), { day: today } = nowLocal();
  if (!idea) return failed("Die Idee ist nicht mehr da.");
  if (day < today) return failed("Der Tag ist schon vorbei.");
  const task = createTask({ title: idea.title, day, time: null, area: "hobby" });
  save(note(memory, id, { was: "ja", day: today, task }));
  return done(`${idea.title} steht jetzt für ${relativeDay(day, today).replace(/^(Heute|Morgen)$/, (word) => word.toLowerCase())} im Plan`, { was: "hobby", idea: old(memory, id), task });
}
export function passIdea(id: string, later: boolean): Outcome {
  const memory = loadMemory();
  if (!ideaById(id)) return failed("Die Idee ist nicht mehr da.");
  save(note(memory, id, { was: later ? "spaeter" : "nein", day: nowLocal().day }));
  return done(later ? "Kommt in die Kiste. In ein paar Wochen hole ich es wieder heraus" : "Gut, das schlage ich nicht wieder vor", { was: "hobby", idea: old(memory, id) });
}
/** Wie es war. Was gefallen hat, bekommt ein Fach. */
export function judgeIdea(id: string, word: Verdict, weekly = 0): Outcome {
  const memory = loadMemory(), idea = ideaById(id), { task } = memory.ideas[id] ?? {};
  if (!idea) return failed("Die Idee ist nicht mehr da.");
  const noted = note(memory, id, { was: word, day: nowLocal().day, ...(task && { task }) }), undo: HobbyUndo = { was: "hobby", idea: old(memory, id) };
  if (word === "gern" && memory.own.length < MOST_OWN) {
    save(put(noted, { id, kind: idea.kind, title: idea.title, weekly }));
    return done(`${idea.title}, ${often(weekly)}. Dafür ist jetzt ein Fach da`, { ...undo, before: before(memory) });
  }
  save(noted);
  return done({ gern: "Schön, das merke ich mir", okay: "Gut zu wissen", nichts: "Gut zu wissen. Das schlage ich nicht wieder vor", verpasst: "Macht nichts. Ich lege es in die Kiste" }[word], undo);
}

/** Heute gemacht. Daraus wird eine erledigte Aufgabe, so zählt es überall. */
export function didHobby(id: string): Outcome {
  const one = loadMemory().own.find((entry) => entry.id === id), { day } = nowLocal();
  if (!one) return failed(GONE);
  const task = createTask({ title: one.title, day, time: null, area: "hobby" });
  completeTask(task, day);
  // Ob daraus eine Routine werden soll, hat er schon beantwortet: nicht an festen Tagen.
  dismiss(`routine:${one.title.toLowerCase()}`, addDays(day, REST_DAYS));
  return done(`„${one.title}“ geschafft`, { was: "hobby", task });
}
export function undoHobby(id: string): Outcome {
  const one = loadMemory().own.find((entry) => entry.id === id), { day } = nowLocal(), task = one && doneTasks(day).find((entry) => !entry.routine && isHobby(entry) && belongs(one, entry.title));
  if (!one || !task) return failed(GONE);
  takeAway(task.id, task.title === one.title);
  return done("Wieder offen");
}
export function dropHobby(id: string): Outcome {
  const memory = loadMemory(), one = memory.own.find((entry) => entry.id === id);
  if (!one) return failed(GONE);
  save({ ...memory, own: memory.own.filter((entry) => entry.id !== id) });
  return done(`„${one.title}“ steht nicht mehr im Regal`, { was: "hobby", before: before(memory) });
}

function takeAway(task: string, whole = true) {
  reopenTask(task, nowLocal().day);
  if (whole) dropTask(task);
}
export function takeBackHobby({ before: then, idea, task }: HobbyUndo): Outcome {
  const memory = loadMemory(), ideas = { ...memory.ideas };
  if (idea?.note) ideas[idea.id] = idea.note; else if (idea) delete ideas[idea.id];
  if (then || idea) save({ ...memory, ...then, ideas });
  if (task) takeAway(task);
  return done("Zurückgenommen");
}

// --- Was die Wohnung auslöst -------------------------------------------------

const say = (outcome: Outcome): Said => (outcome.ok ? { ok: true, text: `${outcome.text}.`, ...(outcome.undo && { undo: outcome.undo }) } : { ok: false, text: outcome.error });
/** Fehlt noch etwas, ist die Antwort die nächste Frage. */
export function carryOutHobby(step: HobbyStep): Said {
  switch (step.kind) {
    case "sport": {
      const { of, weekly } = step;
      if (!of) return { ok: true, ...otherSports() };
      return weekly === undefined ? { ok: true, ...howOften(sportName(of) ?? "Sport", (times) => ({ kind: "sport", of, weekly: times })) } : say(startSport(of, weekly));
    }
    case "nosport": return say(declineSport(step.later));
    case "try": { const idea = ideaById(step.id); return step.day || !idea ? say(tryIdea(step.id, step.day ?? "")) : { ok: true, ...whenToTry(idea, nowLocal().day) }; }
    case "pass": return say(passIdea(step.id, step.later));
    case "verdict": {
      const { id, word, weekly } = step, idea = ideaById(id);
      return word === "gern" && weekly === undefined && idea ? { ok: true, ...howOften(idea.title, (times) => ({ kind: "verdict", id, word, weekly: times })) } : say(judgeIdea(id, word, weekly));
    }
  }
}
export const hobbyTitle = (id: string): string | null => loadMemory().own.find((one) => one.id === id)?.title ?? null;
