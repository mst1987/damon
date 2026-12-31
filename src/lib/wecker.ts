import "server-only";

import {
  markHouseholdReminded,
  markNotice,
  markReminded,
  noticeSent,
  reminderTasks,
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
import { loadToday } from "@/lib/heute";
import { sendPush, type Message } from "@/lib/push";
import { goodMoment, householdReminders, NUDGE_TIMES, parseFrequency } from "@/lib/vorschlag";
import { nowLocal, type Now } from "@/lib/zeit";

/**
 * Damons innere Uhr: einmal je Minute nachsehen, was fällig ist. Läuft im
 * Serverprozess selbst, ein Cron ist nicht nötig.
 *
 * Der Haushalt wird jedes Mal frisch geholt: Was dort inzwischen abgehakt ist,
 * soll hier nicht mehr klingeln.
 */
export async function tick(now: Now = nowLocal()): Promise<void> {
  const { closed, open, shared, marks, done, suggestions } = await loadToday(now);
  if (closed) return;

  const tasks = [...reminderTasks(now.day), ...householdReminders(shared, marks)];
  for (const due of dueReminders(tasks, now)) {
    const { id, source } = due.task;
    if (due.send) {
      const accepted = await sendPush({
        ...reminderText(due),
        url: "/",
        tag: id,
        actions: [
          { action: "erledigt", title: "Erledigt" },
          { action: "spaeter", title: "15 Min. später" },
        ],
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

  // Wer morgens schon etwas abgehakt hat, kennt seinen Tag.
  if (done.length === 0) {
    await daily("morgen", MORNING_TIME, () => {
      const text = morningText(open.map((item) => item.title));
      return text && { ...text, url: "/", tag: "morgen" };
    });
  }
  if (goodMoment(open, now)) {
    for (const time of NUDGE_TIMES[parseFrequency(setting("vorschlaege"))]) {
      await daily(`vorschlag-${time}`, time, () => {
        const top = suggestions[0];
        return top
          ? {
              title: "Ein Vorschlag von Damon",
              text: top.text,
              url: "/",
              tag: "vorschlag",
              actions: [
                { action: "ja", title: top.accept },
                { action: "nein", title: "Heute nicht" },
              ],
              payload: { key: top.key, zeit: "time" in top.action ? top.action.time : "" },
            }
          : null;
      });
    }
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
