/** Welches Bild eine Aufgabe trägt. Die Zeichnungen stehen in `components/aufgabenbilder.ts`. */

export type TaskSymbol =
  | "muell" | "papier" | "glas" | "pfand" | "saugen" | "abfluss" | "herd" | "fleck" | "broetchen" | "paket" | "bad" | "fenster"
  | "bett" | "heizung" | "einkauf" | "putzen" | "telefon" | "brief" | "sport" | "geld" | "haus" | "pflanze" | "buch" | "arbeit"
  | "werkzeug" | "arzt" | "auto" | "essen" | "pfote" | "termin" | "geschenk" | "waesche" | "schlaf" | "schuh" | "aufgabe";

/**
 * Das erste Treffende gewinnt, deshalb steht das Besondere vor dem Allgemeinen:
 * „Tierarzt anrufen“ ist eine Pfote, „Müllermilch kaufen“ ein Einkauf.
 * Ein Ort sagt am wenigsten: „Küche wischen“ ist ein Putzeimer und kein Topf.
 */
const WORDS: [TaskSymbol, RegExp][] = [
  ["pfote", /tierarzt|gassi|\b(hund|katze)|futter|leine/],
  ["pfand", /pfand|leergut/],
  ["glas", /altglas|glasmüll|glascontainer/],
  ["papier", /altpapier|papiermüll|papiertonne|\bpappe|\bkarton/],
  ["muell", /\bmüll(?!er)|tonne|wertstoff|gelber sack|sperrmüll/],
  ["bett", /\bbett/],
  ["waesche", /wäsche|waschen|bügeln|trockner/],
  ["arzt", /arzt|ärzt|zahn|praxis|rezept abholen|medikament|tablette|apotheke|impf|physio/],
  ["broetchen", /brötchen|semmel|bäcker/],
  ["einkauf", /einkauf|kaufen|besorgen|supermarkt|\b(rewe|edeka|aldi|lidl|dm)\b|bestellen/],
  ["geld", /rechnung|steuer|überweis|bezahl|konto|\bbank|versicherung|vertrag|kündig/],
  ["telefon", /anruf|telefon|zurückrufen/],
  ["paket", /paket|päckchen|retoure|packstation|\bpost\b/],
  ["brief", /\be?-?mail|brief|schreiben|antwort|formular|antrag/],
  ["schuh", /spazier|joggen|laufen gehen|\blaufen\b|wander|schritte/],
  ["sport", /sport|training|trainieren|fitness|yoga|schwimm|radfahren|\bdehnen|fu(ß|ss)ball|klettern|bouldern|tennis/],
  ["auto", /\bauto|tanken|reifen|tüv|werkstatt|bahn|fahren/],
  ["pflanze", /gießen|pflanz|garten|rasen|blumen/],
  ["abfluss", /abfluss|sieb\b|\brohr|verstopf/],
  ["fleck", /fleck|kaffeemaschine|entkalk/],
  ["herd", /\bherd|backofen|\bofen|kochfeld|fettspritzer|dunstabzug/],
  ["heizung", /heizung|heizkörper|thermostat/],
  ["fenster", /fenster|spiegel/],
  ["essen", /kochen|essen|backen|frühstück|spülmaschine|abwasch|geschirr/],
  ["saugen", /saug/],
  ["bad", /\bbad\b|badezimmer|dusche|badewanne|\bwc\b|toilette|\bklo\b/],
  ["putzen", /putz|(?<!z)wisch|fegen|aufräum|sauber|staub/],
  ["essen", /küche/],
  ["pflanze", /balkon/],
  ["werkzeug", /reparier|bohr|montier|aufbau|einbau|netzteil|lampe|streichen/],
  ["geschenk", /geschenk|geburtstag|\bfeier|party/],
  ["schlaf", /schlaf|pause|ausruhen/],
  ["buch", /lesen|lernen|buch|kurs|vokabel|üben/],
  ["arbeit", /konzept|projekt|präsentation|bericht|code|deploy|ticket|review|arbeit|büro|server/],
  ["termin", /termin|treffen|meeting|besprechung|besuch|verabred/],
  ["haus", /haus|wohnung|keller|zimmer|miete|schlüssel/],
];

/** Die Farbe zum Zeichen; daran erkennt man eine Aufgabe, bevor man sie liest. */
export const TONES: Record<TaskSymbol, string> = {
  papier: "#4a8ad6", glas: "#4ea464", pfand: "#e0604a", saugen: "#8069ab", abfluss: "#4f9fd8", herd: "#e09a2a", fleck: "#c2784a",
  broetchen: "#d99a45", paket: "#c98d4f", bad: "#4fb0d6", fenster: "#6a9fe0", bett: "#6f8be0", heizung: "#e8784a",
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
