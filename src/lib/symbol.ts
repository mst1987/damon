/** Welches Zeichen eine Aufgabe trägt. Die Zeichnungen stehen in `components/icon.tsx`. */

export type TaskSymbol =
  | "muell" | "einkauf" | "putzen" | "telefon" | "brief" | "sport" | "geld" | "haus" | "pflanze"
  | "buch" | "arbeit" | "werkzeug" | "arzt" | "auto" | "essen" | "pfote" | "termin" | "geschenk"
  | "waesche" | "schlaf" | "schuh" | "aufgabe";

/**
 * Das erste Treffende gewinnt, deshalb steht das Besondere vor dem Allgemeinen:
 * „Tierarzt anrufen“ ist eine Pfote, „Müllermilch kaufen“ ein Einkauf.
 */
const WORDS: [TaskSymbol, RegExp][] = [
  ["pfote", /tierarzt|gassi|\b(hund|katze)|futter|leine/],
  ["muell", /\bmüll(?!er)|tonne|altglas|altpapier|pfand|wertstoff/],
  ["waesche", /wäsche|waschen|bügeln|trockner/],
  ["arzt", /arzt|ärzt|zahn|praxis|rezept abholen|medikament|tablette|apotheke|impf|physio/],
  ["einkauf", /einkauf|kaufen|besorgen|supermarkt|\b(rewe|edeka|aldi|lidl|dm)\b|bestellen/],
  ["geld", /rechnung|steuer|überweis|bezahl|konto|\bbank|versicherung|vertrag|kündig/],
  ["telefon", /anruf|telefon|zurückrufen/],
  ["brief", /\be?-?mail|brief|\bpost\b|paket|schreiben|antwort|formular|antrag/],
  ["schuh", /spazier|joggen|laufen gehen|\blaufen\b|wander|schritte/],
  ["sport", /sport|training|trainieren|fitness|yoga|schwimm|radfahren/],
  ["auto", /\bauto|tanken|reifen|tüv|werkstatt|bahn|fahren/],
  ["pflanze", /gießen|pflanz|garten|rasen|blumen|balkon/],
  ["essen", /kochen|essen|backen|frühstück|küche|spülmaschine|abwasch|geschirr/],
  ["putzen", /putz|saug|wisch|aufräum|sauber|\bbad\b|fenster|staub/],
  ["werkzeug", /reparier|bohr|montier|aufbau|einbau|netzteil|lampe|streichen/],
  ["geschenk", /geschenk|geburtstag|\bfeier|party/],
  ["schlaf", /schlaf|\bbett|pause|ausruhen/],
  ["buch", /lesen|lernen|buch|kurs|vokabel|üben/],
  ["arbeit", /konzept|projekt|präsentation|bericht|code|deploy|ticket|review|arbeit|büro|server/],
  ["termin", /termin|treffen|meeting|besprechung|besuch|verabred/],
  ["haus", /haus|wohnung|keller|zimmer|miete/],
];

/** Die Farbe zum Zeichen; daran erkennt man eine Aufgabe, bevor man sie liest. */
export const TONES: Record<TaskSymbol, string> = {
  muell: "#6f9a5d", einkauf: "#ef8a3c", putzen: "#3f9fd0", telefon: "#2fa38b", brief: "#8b74d8", sport: "#e8593f",
  geld: "#d19a1c", haus: "#b0704e", pflanze: "#4ea464", buch: "#5a7fd6", arbeit: "#7a5bb8", werkzeug: "#8a7f93",
  arzt: "#e0607c", auto: "#4a86d6", essen: "#e07a3a", pfote: "#a8714a", termin: "#d8506a", geschenk: "#c45bb0",
  waesche: "#3fa6be", schlaf: "#6c64c8", schuh: "#3d9c8c", aufgabe: "#8a6a92",
};

export function symbolFor(title: string): TaskSymbol {
  // `\b` kennt keine Umlaute; hier stehen sie nur im Wortinneren.
  const text = title.toLowerCase();
  return WORDS.find(([, pattern]) => pattern.test(text))?.[0] ?? "aufgabe";
}
