import "server-only";

import {
  dismissedKeys,
  doneTasks,
  ensureRoutines,
  householdMarks,
  isClosed,
  openTasks,
  repeatedTasks,
  upcomingTasks,
} from "@/lib/aufgaben";
import { loadHousehold } from "@/lib/haushalt";
import { sortPlan } from "@/lib/plan";
import { applyMarks, suggest } from "@/lib/vorschlag";
import { nowLocal, type Now } from "@/lib/zeit";

/** Der Stand des Tages: für Startseite, Tagesabschluss, Wecker und Vorschläge derselbe. */
export async function loadToday(now: Now = nowLocal()) {
  ensureRoutines(now.day);
  const household = await loadHousehold();
  const marks = householdMarks(now.day);
  const shared = household.status === "da" ? applyMarks(household.data.tasks, marks, now.day) : [];
  const open = sortPlan([...openTasks(now.day), ...shared], now.day);
  const upcoming = upcomingTasks(now.day);
  const closed = isClosed(now.day);
  return {
    now,
    household,
    marks,
    shared,
    open,
    upcoming,
    done: doneTasks(now.day),
    closed,
    suggestions: closed
      ? []
      : suggest({
          open,
          someday: upcoming,
          shopping: household.status === "da" ? household.data.shopping.length : 0,
          repeated: repeatedTasks(now.day),
          dismissed: dismissedKeys(now.day),
          now,
        }),
  };
}
