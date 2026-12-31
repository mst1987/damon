import "server-only";

import { doneTasks, ensureRoutines, isClosed, openTasks } from "@/lib/aufgaben";
import { loadHousehold } from "@/lib/haushalt";
import { sortPlan } from "@/lib/plan";
import { nowLocal } from "@/lib/zeit";

/** Der Stand des Tages, wie ihn Startseite und Tagesabschluss brauchen. */
export async function loadToday() {
  const now = nowLocal();
  ensureRoutines(now.day);
  const household = await loadHousehold();
  const shared = household.status === "da" ? household.data.tasks : [];
  return {
    now,
    household,
    open: sortPlan([...openTasks(now.day), ...shared], now.day),
    done: doneTasks(now.day),
    closed: isClosed(now.day),
  };
}
