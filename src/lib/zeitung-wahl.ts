import "server-only";

import { saveSetting, setting } from "@/lib/aufgaben";
import { parseChoice, type Choice } from "@/lib/zeitung-regeln";

/** Lieblingsrubriken, Verein und ob Damon Tore ansagt. Liegt auf dem Server, damit es auf allen Geräten gleich ist. */
export const paperChoice = (): Choice => parseChoice(setting("zeitung"));
export const savePaperChoice = (raw: unknown): void => saveSetting("zeitung", JSON.stringify(parseChoice(raw)));
