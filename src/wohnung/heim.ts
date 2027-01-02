import type { DayDesk } from "@/wohnung/arbeitstisch";
import type { PostDesk } from "@/wohnung/posttisch";
import type { Bridge, HomeState, RoomName, Tray } from "@/wohnung/vertrag";
import type { WorkDesk } from "@/wohnung/werktisch";

/** Was die gebaute Wohnung der App in die Hand gibt. Nicht in `vertrag.ts`: Den kennt auch, was an Claude geht, und dort hat die Arbeit nichts zu suchen. */
export type Home = { /** Der Platz unten, auf dem die App die Zettel zeigt. */ tray: Tray; update: (state: HomeState) => void; show: (room: RoomName) => void; /** Hält still, solange der Laden darüber liegt. */ pause: (on: boolean) => void; stop: () => void; /** Der Tisch im Postzimmer: Darauf legt die App die Post. */ post: PostDesk; /** Die Schirme im Projektzimmer, und der Platz davor. */ work: WorkDesk; /** Der Tisch im Arbeitszimmer: Darauf liegt der Tagesplan. */ day: DayDesk };
/** Baut die Wohnung in `host`. Wirft, wenn WebGL fehlt; dann zeigt die App die Liste. */
export type Mount = (host: HTMLElement, state: HomeState, bridge: Bridge) => Promise<Home>;
