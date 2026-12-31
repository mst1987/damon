import "server-only";

import {
  doneTasks,
  ensureRoutines,
  isClosed,
  markNotice,
  markReminded,
  noticeSent,
  openTasks,
  reminderTasks,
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
import { loadHousehold } from "@/lib/haushalt";
import { sortPlan } from "@/lib/plan";
import { sendPush } from "@/lib/push";
import { nowLocal, type Now } from "@/lib/zeit";

/**
 * Damons innere Uhr: einmal je Minute nachsehen, was fällig ist. Läuft im
 * Serverprozess selbst, ein Cron ist nicht nötig.
 *
 * An Haushaltsaufgaben erinnert Damon nicht einzeln – das tut der
 * Haushaltshilfer schon, und zweimal klingeln will niemand. In den beiden
 * Tagesmeldungen zählen sie mit.
 */
export async function tick(now: Now = nowLocal()): Promise<void> {
  ensureRoutines(now.day);
  if (isClosed(now.day)) return;

  for (const due of dueReminders(reminderTasks(now.day), now)) {
    if (due.send) {
      const accepted = await sendPush({ ...reminderText(due), url: "/", tag: due.task.id });
      // Kam sie nirgends an, versucht es die nächste Minute erneut.
      if (accepted === 0) continue;
    }
    markReminded(due.task.id, due.stage);
  }

  const daily = async (
    kind: string,
    time: string,
    url: string,
    text: (titles: string[]) => { title: string; text: string } | null
  ) => {
    if (!dailyDue(time, now, noticeSent(kind, now.day))) return;
    const household = await loadHousehold();
    const open = [...openTasks(now.day), ...(household.status === "da" ? household.data.tasks : [])];
    const message = text(sortPlan(open, now.day).map((item) => item.title));
    if (message && (await sendPush({ ...message, url, tag: kind })) === 0) return;
    markNotice(kind, now.day);
  };
  // Wer morgens schon etwas abgehakt hat, kennt seinen Tag.
  if (doneTasks(now.day).length === 0) await daily("morgen", MORNING_TIME, "/", morningText);
  await daily("abend", EVENING_TIME, "/abend", (titles) => eveningText(titles.length));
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
