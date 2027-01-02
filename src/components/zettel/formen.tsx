import type { ComponentType } from "react";

import { ActionBar } from "@/components/zettel/aktionsleiste";
import { hobbySpace, kitchenSpace, spaceFor, tallSpace } from "@/components/zettel/bausteine";
import { ReceiptRail } from "@/components/zettel/bonleiste";
import { mealHeight, MealStrip } from "@/components/zettel/essensstreifen";
import { CardBox } from "@/components/zettel/karteikasten";
import { PAPER } from "@/components/zettel/papier";
import type { Look } from "@/components/zettel/pult";
import { DayStrip } from "@/components/zettel/tagesstreifen";
import { atHome, choresOf, hobbiesOf, laterAtHome, laterAtWork, weekOf, type Kept } from "@/lib/zettel";
import type { HomeState, RoomName, Slip, TrayView } from "@/wohnung/vertrag";

/**
 * Welches Zimmer seine Zettel wie zeigt. Ein neues bekommt hier seine Form:
 * `Show` ordnet sie an und nimmt dafür `Entry` aus `eintrag.tsx`, alles andere
 * (abhaken, wischen, Einzelheiten, zurücknehmen, „noch 5“, „Später“) bringt die
 * Ablage mit. Was eine neue Form dafür einhalten muss, steht in `pult.ts`. Was in welches Zimmer gehört, entscheidet `lib/zettel.ts`.
 */
export type Form = {
  Show: ComponentType<Look>;
  /** So viel Platz nimmt sie sich höchstens, sonst gilt `spaceFor`. */ space?: (size: TrayView["size"]) => { width: number; high: number };
  /** Was vorn liegt. Liegt dort nichts, steht `empty` da. */ front: (state: HomeState) => readonly Slip[];
  empty: (state: HomeState) => { text: string; /** Was man gleich dazuschreiben kann. */ usual?: readonly string[] };
  /** Die Form steht auch da, wenn kein Zettel offen ist. */ stays?: boolean;
  /** Das Papier der Einzelheiten. */ color: string;
  /** Klein darunter. Vorn bleibt, worum es in diesem Zimmer geht. */ beside?: { name: string; slips: (state: HomeState, kept: Kept) => readonly Slip[] };
  /** Schmal darüber, auch wenn sonst nichts daliegt, und wie viel Höhe das kostet. */ above?: { Show: ComponentType<{ state: HomeState }>; high: (wide: boolean) => number };
  /** Was noch Zeit hat, liegt hinter einem Schildchen; `back` steht darauf, wenn es offen ist. */ later?: { back: string; slips: (state: HomeState, kept: Kept) => readonly Slip[] };
};

export const FORMS: Partial<Record<RoomName, Form>> = {
  kueche: {
    Show: ReceiptRail, space: kitchenSpace, above: { Show: MealStrip, high: mealHeight }, color: PAPER, front: ({ shopping }) => [...shopping.open, ...shopping.cart], beside: { name: "Haushalt", slips: choresOf },
    empty: ({ shopping }) => (shopping.status === "da" ? { text: "Wir haben alles da.", usual: shopping.usual } : { text: shopping.reason }),
  },
  // Am PC sitzt Damon dort weiter vorn, da bleibt es bei der Höhe für alle.
  heute: { Show: DayStrip, space: (size) => (size.wide ? spaceFor(size) : tallSpace(size)), color: PAPER, front: atHome, later: { back: "Heute", slips: laterAtHome }, empty: () => ({ text: "Heute steht nichts an." }) },
  arbeit: { Show: CardBox, space: tallSpace, color: "#f7f2e4", front: (state) => weekOf(state).flatMap(({ slips }) => slips), later: { back: "Diese Woche", slips: laterAtWork }, empty: () => ({ text: "Bei der Arbeit ist nichts offen." }) },
  gaming: { Show: ActionBar, space: hobbySpace, color: "#221a55", front: hobbiesOf, empty: () => ({ text: "Noch kein Hobby hier. Sag mir, was du gern machst." }) },
};
