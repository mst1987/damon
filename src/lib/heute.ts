import "server-only";

import { openIdeas, purchases, rememberArticles } from "@/lib/alltag";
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
import { hasClaude } from "@/lib/claude";
import { HABIT_DAYS, habits } from "@/lib/gewohnheit";
import { loadHousehold } from "@/lib/haushalt";
import { sortPlan } from "@/lib/plan";
import { linesFor } from "@/lib/tipps";
import { applyMarks, suggest } from "@/lib/vorschlag";
import { loadWeather } from "@/lib/wetter";
import { addDays, nowLocal, type Now } from "@/lib/zeit";

/** Der Stand des Tages: für jede Seite, den Wecker, das Gespräch und die Claude-App derselbe. */
export async function loadToday(now: Now = nowLocal()) {
  ensureRoutines(now.day);
  const [household, weather] = await Promise.all([loadHousehold(), loadWeather()]);
  const home = household.status === "da" ? household.data : null;
  const marks = householdMarks(now.day);
  const shared = home ? applyMarks(home.tasks, marks, now.day) : [];
  const open = sortPlan([...openTasks(now.day), ...shared], now.day);
  const upcoming = upcomingTasks(now.day);
  const closed = isClosed(now.day);

  const listed = home ? [...home.shopping, ...home.cart] : [];
  rememberArticles(listed, now.day);
  const usual = home ? habits(purchases(addDays(now.day, -HABIT_DAYS)), listed, now.day) : [];

  const ahead = home?.upcoming ?? [];
  const done = [...doneTasks(now.day), ...(home?.done ?? [])];
  const shopping = home?.shopping.length ?? 0;
  const ideas = closed ? [] : openIdeas(now.day);
  const suggestions = closed
    ? []
    : suggest({
        open,
        someday: upcoming,
        shopping,
        usual,
        repeated: repeatedTasks(now.day),
        dismissed: dismissedKeys(now.day),
        now,
      });

  return {
    now,
    household,
    weather,
    marks,
    shared,
    open,
    /** Eigenes für später, mit und ohne Tag. */
    upcoming,
    /** Was im Haushalt in den nächsten Tagen kommt. Nur zum Ansehen. */
    ahead,
    done,
    closed,
    usual,
    ideas,
    suggestions,
    /** Was Damon sagt, solange nichts ansteht. */
    lines: closed
      ? []
      : linesFor({
          now,
          open,
          later: [...upcoming, ...ahead],
          doneCount: done.length,
          shopping,
          meals: home?.meals ?? [],
          weather,
          suggestions,
          ideas,
          claude: hasClaude(),
        }),
  };
}

export type Today = Awaited<ReturnType<typeof loadToday>>;
