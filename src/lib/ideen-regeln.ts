import { isDay, isTime } from "@/lib/zeit";

/** Was hinter dem „Ja“ einer Idee steckt. Geprüft, weil es aus einem Sprachmodell kommt. */
export type IdeaAction =
  | { kind: "aufgabe"; title: string; day: string | null; time: string | null }
  | { kind: "routine"; title: string; days: string; time: string | null }
  | { kind: "einkauf"; names: string[] }
  /** Nur ein Gedanke; das „Ja“ öffnet das Gespräch darüber. */
  | { kind: "tipp" };

/** Was auf dem „Ja“ steht. */
export const IDEA_YES = { aufgabe: "Mach ich", routine: "Als Routine", einkauf: "Auf die Liste", tipp: "Erzähl mir mehr" } as const satisfies Record<IdeaAction["kind"], string>;

const title = (value: unknown): string | null =>
  typeof value === "string" && value.trim() !== "" && value.length <= 120 ? value.trim() : null;

export function parseIdeaAction(value: unknown): IdeaAction | null {
  if (typeof value !== "object" || value === null) return null;
  const entry = value as Record<string, unknown>;
  const time = typeof entry.time === "string" && isTime(entry.time) ? entry.time : null;
  switch (entry.kind) {
    case "aufgabe": {
      const name = title(entry.title);
      const day = typeof entry.day === "string" && isDay(entry.day) ? entry.day : null;
      return name ? { kind: "aufgabe", title: name, day, time: day ? time : null } : null;
    }
    case "routine": {
      const name = title(entry.title);
      const days = [...new Set(String(entry.days ?? ""))].filter((day) => /[1-7]/.test(day)).sort().join("");
      return name && days ? { kind: "routine", title: name, days, time } : null;
    }
    case "einkauf": {
      const names = (Array.isArray(entry.names) ? entry.names : [])
        .flatMap((name) => title(name) ?? [])
        .slice(0, 10);
      return names.length > 0 ? { kind: "einkauf", names } : null;
    }
    case "tipp":
      return { kind: "tipp" };
    default:
      return null;
  }
}
