import type { RoomName } from "@/wohnung/vertrag";

/** Die vier Zimmer, so wie sie in der Adresse stehen (`/?zimmer=kueche`), und was es dort gibt. */
export const ROOMS: Record<RoomName, string> = {
  kueche: "Küche: dein Einkauf",
  heute: "Heute: dein Tag",
  arbeit: "Arbeit: Gespräch und Wochentafel",
  gaming: "Gaming: deine Routinen",
};

export const isRoom = (value: unknown): value is RoomName => typeof value === "string" && Object.hasOwn(ROOMS, value);
