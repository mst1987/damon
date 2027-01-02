import type { PlanItem } from "@/lib/plan";

/**
 * Wozu etwas gehört: zur Arbeit beim Arbeitgeber (`work`), zum Alltag (`home`)
 * oder zu den Hobbys (`hobby`). Danach richtet sich, in welchem Zimmer es
 * liegt. Erst zählt, was der Nutzer gesagt hat (`area` an Aufgabe und Routine),
 * sonst wird aus dem Titel vermutet, im Zweifel `home`. Was aus dem
 * Haushaltsplaner kommt, ist immer `home`.
 *
 * Arbeit geht nie an Claude: nicht ins Gespräch, nicht in die Ideen, nicht in
 * die Claude-App. Jeder Weg dorthin nimmt `withoutWork`.
 */
export type Area = "work" | "home" | "hobby";
export const AREAS: readonly Area[] = ["work", "home", "hobby"];
export const AREA_NAMES: Record<Area, string> = { work: "Arbeit", home: "Zuhause", hobby: "Hobby" };
export const isArea = (value: unknown): value is Area => AREAS.some((area) => area === value);

/** Das erste Treffende gewinnt. `\b` kennt keine Umlaute; hier stehen sie nur im Wortinneren. */
const WORDS: readonly { area: Area; is: RegExp; not?: RegExp }[] = [
  // Das gibt es nur bei der Arbeit, auch wenn „Training“ dahinter steht.
  { area: "work", is: /\bjira\b|\bangular\b|\bjava\b|\breviews?\b|\b(merge|pull)[ -]?requests?\b/ },
  { area: "work", is: /\btickets?\b/, not: /kauf|buch|besorg|druck|verkauf|bahn|\bzug\b|flug|konzert|kino|theater|stadion|festival|museum/ },
  { area: "hobby", is: /training|trainieren|fitness|workout|\bgym\b|\bsport|yoga|dehnen|jogg|\blaufen\b|lauftreff|laufrunde|schwimmen|radfahren|radtour|wandern|klettern|bouldern/, not: /laufen lassen|sportschau|\bwasch/ },
  { area: "hobby", is: /fu(ß|ss)ball|\bkicken\b|bolzen|stadion|bundesliga|tennis|badminton|basketball|handball|volleyball|\bdarts?\b|billard|kegeln|bowling/ },
  { area: "hobby", is: /\bspiele?n?(abend|runde)?\b|brettspiel|videospiel|\bzocken\b|gaming|\braid\b|dungeon|hobby|gitarre|klavier|\bzeichnen\b|\bbasteln\b|modellbau/, not: /spielplatz/ },
  { area: "work", is: /\barbeit(?!s(zimmer|platte|lampe|hose|amt|losen))|\bbüro\b|kolleg|\bchef|meeting|besprechung|\bsprint|\bdaily\b|stand-?up|\bretro\b|refinement|präsentation|\bkonzept|protokoll/ },
];

export function guessArea(title: string): Area {
  const text = title.toLowerCase();
  return WORDS.find(({ is, not }) => is.test(text) && !not?.test(text))?.area ?? "home";
}

type Sorted = Pick<PlanItem, "title" | "area"> & Partial<Pick<PlanItem, "source">>;
export const areaOf = ({ source, title, area }: Sorted): Area => (source === "haushalt" ? "home" : (area ?? guessArea(title)));
export const isWork = (item: Sorted): boolean => areaOf(item) === "work";

type Lists = { open?: readonly PlanItem[]; upcoming?: readonly PlanItem[]; done?: readonly PlanItem[]; lines?: readonly { text: string }[] };
/** Der Stand, wie Claude ihn sehen darf: ohne Arbeit, und ohne einen Satz, in dem eine davon vorkommt. */
export function withoutWork<T extends Lists>(today: T): T {
  const lists = [today.open, today.upcoming, today.done].map((list) => list ?? []), hidden = lists.flat().filter(isWork).map(({ title }) => title);
  if (hidden.length === 0) return today;
  const [open, upcoming, done] = lists.map((list) => list.filter((item) => !isWork(item)));
  return { ...today, open, upcoming, done, ...(today.lines && { lines: today.lines.filter(({ text }) => !hidden.some((title) => text.includes(title))) }) };
}
