import { PROJECTS, type ProjectId, type ProjectModel } from "@/lib/projekte";
import type { TicketState } from "@/lib/tickets-regeln";

/** Die Zeichen auf Damons Bildschirm: je Projekt sein Modell im Kleinen, und was ein Knopf tut. */

const MODELS: Record<ProjectModel, React.ReactNode> = {
  burg: <><path d="M3 23V11H9V14H17V11H23V23Z" fill="#dcd7ea" /><path d="M2 11L6 4L10 11ZM16 11L20 4L24 11Z" fill="#8a78cf" /><path d="M10.5 23V19.5C10.5 17 15.5 17 15.5 19.5V23Z" fill="#0b0e13" /></>,
  zelt: <><path d="M4.5 13V23H21.5V13" fill="#fffefb" /><path d="M13 5L2.5 14H23.5Z" fill="#fffefb" /><path d="M13 5L9 14H2.5ZM13 5L17 14H23.5Z" fill="#5b9bd3" /><path d="M10.5 23V17H15.5V23Z" fill="#0b0e13" /><path d="M13 5V1.8L17 3.3L13 4.6" fill="#ffd04d" /></>,
  wohnung: <><path d="M6.5 9C3.5 7 3.5 3.5 5.2 1.8C5.6 4.2 8 5 9 7ZM19.5 9C22.5 7 22.5 3.5 20.8 1.8C20.4 4.2 18 5 17 7Z" fill="#0b0e13" /><rect x="3" y="6.5" width="20" height="17" rx="5.5" fill="#f6f1e6" /><rect x="6" y="10" width="14" height="10" rx="2.5" fill="#0b0e13" /><path d="M9 12.5L11.8 15L9 17.5" fill="none" stroke="#fff" strokeWidth="1.7" /><path d="M16.5 12.3V17.4" stroke="#ff5a46" strokeWidth="2.8" /></>,
  klotz: <><path d="M4 9L13 5L22 9V19L13 23L4 19Z" fill="#e8cf9f" /><path d="M4 9L13 13L22 9M13 13V23" fill="none" /></>,
};
export const Model = ({ of }: { of: ProjectId }) => <svg className="pj-modell" viewBox="0 0 26 26" aria-hidden="true"><g stroke="#0b0e13" strokeWidth="1.9" strokeLinejoin="round" strokeLinecap="round">{MODELS[PROJECTS[of].model]}</g></svg>;

const SIGNS = {
  hoch: "M12 20V5M5.5 11L12 4.5L18.5 11", haken: "M4 12.5L9.5 18.5L20 5", testen: "M4 4H20V20H4ZM8 12L11 15.5L16.5 8.5", kreuz: "M5.5 5.5L18.5 18.5M18.5 5.5L5.5 18.5", stift: "M4 20L5 15.5L16 4.5L19.5 8L8.5 19L4 20ZM13.5 7L17 10.5",
  frage: "M7.5 8.5C7.5 5.5 9.5 4 12 4C14.6 4 16.6 5.6 16.6 8C16.6 11 12 11.2 12 14.6M12 19.4V19.6", stapel: "M4 8L12 4L20 8L12 12L4 8ZM4 12.5L12 16.5L20 12.5M4 16.7L12 20.7L20 16.7", zurueck: "M9 5L4 10L9 15M4.5 10H14C17.5 10 20 12 20 15C20 18 17.5 20 14 20H10", nochmal: "M19.5 9.5A8 8 0 1 0 20 14M20 4.5V10H14.5",
  oeffnen: "M13 4H20V11M20 4L11 13M17 14V20H4V7H10", liegen: "M4 13V19H20V13M4 13H9L10.5 15.5H13.5L15 13H20M12 3.5V10.5M9 7.8L12 10.8L15 7.8", arbeit: "M8.5 7L3.5 12L8.5 17M15.5 7L20.5 12L15.5 17", zimmer: "M14 5L7 12L14 19", liste: "M4 6H20M4 12H20M4 18H14", senden: "M20 5V13H5M9.5 8L4.5 13L9.5 18",
  auf: "M5 15L12 8L19 15", ab: "M5 9L12 16L19 9", neu: "M5 3.5H14L19 8.5V20.5H5ZM12 10V17M8.5 13.5H15.5", muell: "M4 7H20M9 7V4H15V7M6 7L7 20H17L18 7", halt: "M8.5 5V19M15.5 5V19", probe: "M9.5 3.5H14.5M10.5 4V10L5 19.5C4.7 20.2 5 20.5 5.7 20.5H18.3C19 20.5 19.3 20.2 19 19.5L13.5 10V4M7.5 15.5H16.5",
  auge: "M2.5 12C5 7.5 8.3 5.5 12 5.5C15.7 5.5 19 7.5 21.5 12C19 16.5 15.7 18.5 12 18.5C8.3 18.5 5 16.5 2.5 12ZM12 9.2A2.8 2.8 0 1 0 12 14.8A2.8 2.8 0 1 0 12 9.2", welt: "M12 3.5A8.5 8.5 0 1 0 12 20.5A8.5 8.5 0 1 0 12 3.5M3.5 12H20.5M12 3.5C8 8 8 16 12 20.5C16 16 16 8 12 3.5", uhr: "M12 3.5A8.5 8.5 0 1 0 12 20.5A8.5 8.5 0 1 0 12 3.5M12 7V12.3L15.5 14.5",
} as const;
export type SignName = keyof typeof SIGNS;
export const Sign = ({ name }: { name: SignName }) => <svg className="pj-zeichen" viewBox="0 0 24 24" aria-hidden="true"><path d={SIGNS[name]} /></svg>;

const STATES: Record<TicketState, SignName> = { entwurf: "stift", wartet: "uhr", abgeschickt: "hoch", arbeit: "arbeit", frage: "frage", testen: "testen", gescheitert: "kreuz", uebergabe: "uhr", drin: "haken", haengt: "kreuz" };
/** Wie es steht, in einem Kästchen. Gelb heisst überall: Der Nutzer ist dran. */
export const StateSign = ({ state, yours }: { state: TicketState; yours: boolean }) => <i className={`pj-st${yours ? " pj-du" : ""}${state === "drin" ? " pj-gut" : ""}`}><Sign name={STATES[state]} /></i>;
