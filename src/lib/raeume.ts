import type { RoomName } from "@/wohnung/vertrag";

/** Die Zimmer der Leiste, so wie sie in der Adresse stehen (`/?zimmer=kueche`), und was es dort gibt. */
export const ROOMS: Partial<Record<RoomName, string>> = {
  kueche: "Küche: dein Einkauf",
  heute: "Heute: dein Tag",
  arbeit: "Arbeit: deine Arbeitswoche",
  projekte: "Projekte: deine Tickets",
  post: "Post: deine Briefe",
  gaming: "Hobby: Spiele, Sport und mehr",
};

export const isRoom = (value: unknown): value is RoomName => typeof value === "string" && Object.hasOwn(ROOMS, value);
