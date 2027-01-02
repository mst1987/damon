import "server-only";

import { loadWork } from "@/lib/arbeit";
import { callNow, messageOf, taskMessage } from "@/lib/arbeit-ruf";
import {
  markHouseholdReminded,
  markNotice,
  markReminded,
  noticeSent,
  reminderTasks,
  saveSetting,
  setting,
} from "@/lib/aufgaben";
import {
  dailyDue,
  dueReminders,
  EVENING_TIME,
  eveningText,
  MORNING_TIME,
  morningText,
  reminderText,
} from "@/lib/erinnerung";
import { isWork } from "@/lib/bereich";
import { mealHint } from "@/lib/essen-auftrag";
import { loadToday, type Today } from "@/lib/heute";
import { findIdeas, IDEA_TIME, ideasOn } from "@/lib/ideen";
import { CARD_HOURS, CARD_TAG, dayCard } from "@/lib/karte";
import type { PlanItem } from "@/lib/plan";
import { postTick } from "@/lib/post-holen";
import { hasDevices, sendPush, type Message } from "@/lib/push";
import { symbolFor } from "@/lib/symbol";
import { tend } from "@/lib/tickets";
import { goodMoment, householdReminders, NUDGE_TIMES, parseFrequency } from "@/lib/vorschlag";
import { nowLocal, type Now } from "@/lib/zeit";

export const cardOn = () => setting("karte") !== "aus";
export const switchCard = (on: boolean) => saveSetting("karte", on ? "an" : "aus");
/** Früh genug, um noch einkaufen zu gehen. */
export const MEAL_TIME = "16:00";
export const mealHintOn = () => setting("essen-hinweis") !== "aus";
export const switchMealHint = (on: boolean) => saveSetting("essen-hinweis", on ? "an" : "aus");

const DO_IT = [
  { action: "erledigt", title: "Erledigt" },
  { action: "spaeter", title: "15 Min. später" },
] satisfies Message["actions"];

/** Der Gang zum Einkaufen führt zur Liste, alles andere in die Wohnung, und der Zettel liegt dort schon vorn. */
const pageFor = ({ id, title }: Pick<PlanItem, "id" | "title">) => (symbolFor(title) === "einkauf" ? "/einkauf" : `/?aufgabe=${encodeURIComponent(id)}`);

const firstTip = ({ lines }: Pick<Today, "lines">) => lines.find(({ kind }) => kind === "tipp")?.text;

/** Die Heute-Karte als Nachricht – oder `null`, wenn sich seit der letzten nichts geändert hat. */
export function nextCard(today: Pick<Today, "open" | "done" | "closed" | "now" | "lines">): Message | null {
  const { open, done, closed, now, lines } = today;
  if (!cardOn() || now.time < CARD_HOURS.from || now.time > CARD_HOURS.to) return null;
  const card = dayCard({ open, doneCount: done.length, closed, now, tip: firstTip({ lines }) });
  if (!card) return null;
  const mark = `${now.day} ${card.title} ${card.text}`;
  if (setting("karte-stand") === mark) return null;
  saveSetting("karte-stand", mark);
  return {
    title: card.title,
    text: card.text,
    url: "/",
    tag: CARD_TAG,
    quiet: true,
    ...(card.item && { actions: DO_IT, payload: { id: card.item.id, quelle: card.item.source } }),
  };
}

/** Tipps, für die es sich lohnt, das Handy anzustupsen. */
const WORTH_IT = new Set(["laden", "karneval", "uhr", "wetter"]);

/** Von selbst gemeldet: vormittags ein Tipp, wenn es etwas ändert, sonst abwechselnd Vorschlag und Idee. */
function nudge({ suggestions, ideas, lines }: Today, time: string): Message | null {
  const tip = time === "10:30" ? lines.find((line) => line.kind === "tipp" && WORTH_IT.has(line.key)) : undefined;
  if (tip?.kind === "tipp") return { title: tip.label, text: tip.text, url: tip.link?.href ?? "/", tag: "vorschlag" };
  const [top] = suggestions;
  const [idea] = ideas;
  const preferIdea = time === "14:00";
  if (idea && (preferIdea || !top)) {
    const talk = idea.action.kind === "tipp";
    return {
      title: "Damon hat eine Idee",
      text: idea.text,
      url: talk ? `/chat?idee=${idea.id}` : "/",
      tag: "vorschlag",
      ...(!talk && {
        actions: [
          { action: "ja" as const, title: "Gute Idee" },
          { action: "nein" as const, title: "Nichts für mich" },
        ],
        payload: { idee: String(idea.id) },
      }),
    };
  }
  if (!top) return null;
  return {
    title: "Ein Vorschlag von Damon",
    text: top.text,
    url: "/",
    tag: "vorschlag",
    actions: [
      { action: "ja", title: top.accept },
      { action: "nein", title: "Heute nicht" },
    ],
    payload: { key: top.key, zeit: "time" in top.action ? top.action.time : "" },
  };
}

/**
 * Damons innere Uhr: einmal je Minute nachsehen, was fällig ist. Läuft im
 * Serverprozess selbst, ein Cron ist nicht nötig.
 *
 * Der Haushalt wird jedes Mal frisch geholt: Was dort inzwischen abgehakt ist,
 * soll hier nicht mehr klingeln.
 */
export async function tick(now: Now = nowLocal()): Promise<void> {
  // Kennt Damon die Arbeitszeiten, meldet sich die Arbeit nur noch über den Tagesplan: Auf dem Sperrbildschirm steht sonst nichts davon.
  const work = loadWork(now), planned = work.times !== null;
  const today = await loadToday(now, { work: !planned });
  const { closed, open, shared, marks, done } = today;

  // Auch nach dem Abschluss: Die Karte soll dann „Feierabend“ sagen.
  const card = hasDevices() ? nextCard(today) : null;
  if (card && (await sendPush(card)) === 0) saveSetting("karte-stand", "");
  if (closed) return;

  const call = callNow(work, (key) => noticeSent(`arbeit-${key}`, now.day));
  if (call && (await sendPush(messageOf(call))) > 0) markNotice(`arbeit-${call.key}`, now.day);

  const tasks = [...reminderTasks(now.day), ...householdReminders(shared, marks)];
  for (const due of dueReminders(tasks, now)) {
    const { id, source } = due.task;
    if (due.send) {
      const accepted = await sendPush({
        ...reminderText(due),
        url: pageFor(due.task),
        tag: id,
        ...(planned && isWork(due.task) && taskMessage(due.task.time!)),
        actions: DO_IT,
        payload: { id, quelle: source },
      });
      // Kam sie nirgends an, versucht es die nächste Minute erneut.
      if (accepted === 0) continue;
    }
    if (source === "haushalt") markHouseholdReminded(id, now.day, due.stage);
    else markReminded(id, due.stage);
  }

  const daily = async (kind: string, time: string, build: () => Message | null) => {
    if (!dailyDue(time, now, noticeSent(kind, now.day))) return;
    const message = build();
    if (message && (await sendPush(message)) === 0) return;
    markNotice(kind, now.day);
  };

  // Einmal am Tag, und schon vor dem Aufruf vermerkt: Ein Fehler soll nicht jede Minute Geld kosten.
  if (ideasOn() && dailyDue(IDEA_TIME, now, noticeSent("ideen", now.day))) {
    markNotice("ideen", now.day);
    await findIdeas(today).catch((error: Error) => console.error("ideen:", error.message));
  }

  // Wer morgens schon etwas abgehakt hat, kennt seinen Tag.
  if (done.length === 0) {
    await daily("morgen", MORNING_TIME, () => {
      const text = morningText(open.map((item) => item.title), firstTip(today));
      return text && { ...text, url: "/", tag: "morgen" };
    });
  }
  if (goodMoment(open, now)) {
    for (const time of NUDGE_TIMES[parseFrequency(setting("vorschlaege"))]) {
      await daily(`vorschlag-${time}`, time, () => nudge(today, time));
    }
  }
  // Steht für heute kein Essen fest, einmal am Nachmittag. Nach „Heute nicht“ bleibt er still.
  if (mealHintOn() && goodMoment(open, now) && dailyDue(MEAL_TIME, now, noticeSent("essen", now.day))) {
    const text = await mealHint(today).catch((error: Error) => { console.error("essen:", error.message); return null; });
    await daily("essen", MEAL_TIME, () => (text ? { title: "Was gibt es heute?", text, url: "/?ort=essen", tag: "essen" } : null));
  }
  await daily("abend", EVENING_TIME, () => {
    const text = eveningText(open.length);
    return text && { ...text, url: "/abend", tag: "abend" };
  });
}

const shared = globalThis as unknown as { damonWecker?: NodeJS.Timeout };

export function startWecker(): void {
  if (shared.damonWecker) return;
  let running = false;
  shared.damonWecker = setInterval(async () => {
    // Für sich: Ein träges Postfach soll keinen Hinweis aufhalten.
    void postTick();
    void tend().catch((error: Error) => console.error("tickets:", error.message));
    if (running) return;
    running = true;
    try {
      await tick();
    } catch (error) {
      console.error("wecker:", error);
    } finally {
      running = false;
    }
  }, 60_000);
}
