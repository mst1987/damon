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
import { isWork } from "@/lib/bereich";
import { hasClaude } from "@/lib/claude";
import { HABIT_DAYS, habits } from "@/lib/gewohnheit";
import { storedAvoided } from "@/lib/essen-ablage";
import { mealsShown, noteMeals } from "@/lib/essen-laden";
import { loadHousehold } from "@/lib/haushalt";
import { sortPlan } from "@/lib/plan";
import { linesFor } from "@/lib/tipps";
import { applyMarks, suggest } from "@/lib/vorschlag";
import { loadWeather } from "@/lib/wetter";
import { addDays, nowLocal, type Now } from "@/lib/zeit";

/** Der Stand des Tages: für jede Seite und den Wecker derselbe. Ohne `work` fehlt alles, was zur Arbeit gehört. */
export async function loadToday(now: Now = nowLocal(), { work = true } = {}) {
  const own = <T extends Parameters<typeof isWork>[0]>(items: T[]): T[] => (work ? items : items.filter((item) => !isWork(item)));
  ensureRoutines(now.day);
  const [household, weather] = await Promise.all([loadHousehold(), loadWeather()]);
  const home = household.status === "da" ? household.data : null;
  const marks = householdMarks(now.day);
  const shared = home ? applyMarks(home.tasks, marks, now.day) : [];
  const open = sortPlan([...own(openTasks(now.day)), ...shared], now.day);
  const upcoming = own(upcomingTasks(now.day));
  const closed = isClosed(now.day);

  const listed = home ? [...home.shopping, ...home.cart] : [];
  rememberArticles(listed, now.day);
  const usual = home ? habits(purchases(addDays(now.day, -HABIT_DAYS)), listed, now.day) : [];

  if (home) noteMeals(home.meals, now);
  const meals = mealsShown(home?.meals ?? [], now);

  const ahead = home?.upcoming ?? [];
  const done = [...own(doneTasks(now.day)), ...(home?.done ?? [])];
  const shopping = home?.shopping.length ?? 0;
  const ideas = closed ? [] : openIdeas(now.day);
  const suggestions = closed
    ? []
    : suggest({
        open,
        someday: upcoming,
        shopping,
        usual,
        repeated: own(repeatedTasks(now.day)),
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
    /** Was es in den nächsten Tagen zu essen gibt. */
    meals,
    /** Was nicht auf den Tisch kommt, so wie Damon es zuletzt gelesen oder gelernt hat. */
    avoid: storedAvoided(),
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
          meals,
          weather,
          suggestions,
          ideas,
          claude: hasClaude(),
        }),
  };
}

export type Today = Awaited<ReturnType<typeof loadToday>>;

/** Derselbe Stand für das Gespräch und die Claude-App: Arbeit kommt darin nicht vor (`bereich.ts`). */
export const loadForClaude = (now: Now = nowLocal()): Promise<Today> => loadToday(now, { work: false });
