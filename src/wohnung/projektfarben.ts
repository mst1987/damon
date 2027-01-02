import { PROJECTS, type ProjectId, type ProjectModel } from "@/lib/projekte";

const TONES: Record<ProjectModel, string> = { burg: "#b9aee6", zelt: "#8fc1ea", wohnung: "#f08a78", klotz: "#d9c08c" };
/** Die Projektfarben auf den Schirmen, gezeichnet und aus der Nähe: etwas satter als auf Papier, sie stehen auf dunklem Grund. */
export const SCREEN_TONES = Object.fromEntries(Object.entries(PROJECTS).map(([id, { model }]) => [id, TONES[model]])) as Record<ProjectId, string>;
