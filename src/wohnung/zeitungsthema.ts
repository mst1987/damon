import type { Headline } from "@/wohnung/vertrag";

/**
 * Welches kleine Bild zu einer Meldung passt. Gelesen wird nur die Überschrift,
 * und nur nach Wörtern, die keinen Zweifel lassen. Passt zweierlei gleich gut
 * oder gar nichts, gibt es kein Bild: Geraten wird nie. Alles hier ist rein.
 */
export type Topic =
  | "weather" | "storm" | "snow" | "heat" | "water" | "climate" | "sky"
  | "train" | "car" | "plane" | "fuel"
  | "money" | "stocks" | "court" | "law" | "vote" | "police" | "fire" | "fireworks" | "memorial"
  | "medicine" | "injury" | "space" | "power" | "school" | "animal" | "film" | "music"
  | "phone" | "robot" | "lock"
  | "ski" | "tennis" | "race" | "darts" | "bike" | "basketball" | "transfer" | "whistle" | "goal";

/** Am Wortanfang; was dahinter noch kommt, darf dranhängen. */
const starts = (words: string) => new RegExp(`(?<![\\p{L}\\d])(?:${words})\\p{L}*`, "gu");
/** Nur genau dieses Wort. */
const exact = (words: string) => new RegExp(`(?<![\\p{L}\\d])(?:${words})(?![\\p{L}\\d])`, "gu");
/** Auch hinten in einem zusammengesetzten Wort. */
const within = (words: string) => new RegExp(`\\p{L}*(?:${words})`, "giu");

const RULES: readonly (readonly [Topic, readonly RegExp[]])[] = [
  ["storm", [starts("Sturmtief|Sturmflut|Orkan|Unwetter|Gewitter|Tornado|Hurrikan"), exact("Sturm|Stürme|Sturmböen")]],
  ["snow", [starts("Schnee|Glatteis|Blitzeis|Eisregen|Frost")]],
  ["heat", [starts("Hitzewelle|Hitzerekord|Hitzewarnung|Dürre")]],
  ["water", [starts("Hochwasser|Niedrigwasser|Rekordniedrigwasser|Überschwemmung|Rheinpegel")]],
  ["weather", [starts("Wetter(?!sbach)")]],
  ["climate", [starts("Klima(?:wandel|krise|schutz|gipfel|konferenz|ziel|erwärmung)|Erderwärmung")]],
  ["sky", [starts("Supermond|Vollmond|Mondfinsternis|Sonnenfinsternis|Sternschnuppen|Polarlicht")]],
  ["train", [starts("Deutsche Bahn|Bahnstreik|Bahnverkehr|Bahnstrecke|Bahnhof|Straßenbahn|Stadtbahn|S-Bahn|U-Bahn|Zugverkehr|Zugausf"), exact("ICE-Züge|KVB")]],
  ["car", [starts("Autos|Autobahn|Autofahrer|Autobauer|Autoteile|Autoindustrie|E-Auto|Elektroauto|Führerschein"), exact("Auto|VW|Volkswagen")]],
  ["plane", [starts("Flughafen|Flughäfen|Flugverkehr|Flugausf|Lufthansa|Airline|Airbus|Boeing")]],
  ["fuel", [starts("Tankrabatt|Tankstelle|Benzin|Diesel|Spritpreis")]],
  ["money", [starts("Mindestlohn|Inflation|Preise|Lohn|Löhne|Rente(?!r)|Bürgergeld|Kindergeld|Währung|Steuer(?:n|entlastung|erhöhung|senkung|reform)|Mieten"), exact("Euro|Kosten")]],
  ["stocks", [starts("Börse|Aktien|Dax-"), exact("DAX|Dax|Dow Jones|Marktbericht")]],
  ["court", [starts("Gerichtshof|Bundesverfassungsgericht|Staatsanwaltschaft|Bundesanwaltschaft|Anklage|Haftbefehl|Haftstrafe|Urteil"), exact("Gericht|BGH|OVG|OLG|EuGH|Supreme Court|verurteilt"), /\p{L}+gericht(?![\p{L}\d])/gu]],
  ["law", [exact("Gesetz|Gesetze|Gesetzentwurf|Grundgesetz|Verbot in Kraft|verbietet|Kaufverbot|Importverbot|Neuregelung")]],
  ["vote", [starts("Bundestagswahl|Landtagswahl|Kommunalwahl|Präsidentschaftswahl|Präsidentenwahl|Europawahl|Stichwahl|Wahlkampf|Wahlergebnis|Neuwahl|Wahllokal")]],
  ["police", [starts("Polizei|Razzia|Festnahme"), exact("festgenommen")]],
  ["fire", [starts("Waldbrand|Waldbränd|Großbrand|Wohnungsbrand|Dachstuhlbrand")]],
  ["fireworks", [starts("Böller|Feuerwerk|Pyrotechnik|Silvesterrakete")]],
  ["medicine", [starts("Krebs(?!tier|gang)|Klinik|Krankenhaus|Krankenhäuser|Krankenkasse|Impf|Ärzt|Medikament|Atemwegs|Grippe|Corona|Masern|Patient")]],
  ["injury", [/\p{L}*(?:band|sehnen|faser|muskel|bänder)riss(?:es)?(?![\p{L}\d])/giu, starts("Verletzungspause|Verletzungspech")]],
  ["space", [starts("Raumfahrt|Raumstation|Raumsonde|Raumschiff|Astronaut|Mondlandung|Mondmission|Marsmission|Weltraum|Satellit"), exact("NASA|Nasa|ESA|ISS|SpaceX|im All|ins All|Starship|Ariane")]],
  ["power", [starts("Strompreis|Stromausf|Stromnetz|Energie|Windkraft|Windräder|Solar|Photovoltaik|Atomkraft|Wärmepumpe|Gaspreis|Flüssiggas|Erdgas")]],
  ["school", [starts("Schule|Schüler|Schulen|Lehrer|Lehrkräfte|Abitur|Kita|Pisa-")]],
  ["animal", [starts("Zoo(?!m)|Tierpark|Tierheim|Tierschutz|Artenschutz|Wölfe|Hunde|Katzen|Zugvögel|Vogelgrippe")]],
  ["film", [starts("Kino|Berlinale|Oscar-|Oscars|Spielfilm|Filmpreis|Filmfest")]],
  ["music", [within("konzerte?n?(?![\\p{L}\\d])"), starts("Musiker|Popstar|Orchester|Hitparade"), exact("ESC|Eurovision Song Contest")]],
  ["phone", [starts("Smartphone|iPhone|Handy")]],
  ["robot", [exact("KI|ChatGPT|Künstliche Intelligenz|künstliche Intelligenz|künstlicher Intelligenz"), starts("Roboter|Chatbot")]],
  ["lock", [starts("Cyberangriff|Cyberattacke|Hacker|Datenleck|Datenschutz|Datenpanne|Ransomware|Phishing|Sicherheitslücke|Sicherheitsvorfall|Spyware|Schadsoftware|verschlüsselt|Verschlüsselung"), exact("Daten abgegriffen")]],
  ["ski", [starts("Ski(?!zz)|Vierschanzentournee|Biathlon|Wintersport|Langlauf|Slalom")]],
  ["tennis", [starts("Tennis(?!hall)|Wimbledon"), exact("Australian Open|French Open|US Open")]],
  ["race", [exact("Formel 1|Formel-1|Grand Prix|DTM"), starts("Motorsport")]],
  ["darts", [starts("Darts")]],
  ["bike", [starts("Radsport|Radrennen|Radweg|Fahrrad|E-Bike"), exact("Tour de France|Giro d'Italia")]],
  ["basketball", [starts("Basketball|Telekom Baskets"), exact("BBL|NBA")]],
  ["transfer", [starts("Transfer|Wintertransfer|Sommertransfer")]],
  ["whistle", [starts("Trainer|Cheftrainer|Bundestrainer|Schiedsrichter|Videobeweis")]],
  ["goal", [exact("Tor des Monats|Tor des Jahres|Torjäger|Torschützenkönig")]],
];

/** Wo Menschen gestorben oder in Not sind, steht kein Bildchen. Nur zum Gedenken brennt eine Kerze. */
const GRAVE = /(?<![\p{L}\d])(?:tote[nrs]?|tot|tod|todes(?:opfer|f[aä]ll\p{L}*|schütze\p{L}*)|getötet|starb(?:en)?|stirbt|sterben|gestorben|verstorben|leichen?|opfern?s?|ermordet|mord|verletzte[nr]?|überlebende[nr]?|überlebenden|vermisste[nr]?|hinterbliebene[nr]?|anschlag|amok\p{L}*|missbrauch\p{L}*|vergewaltig\p{L}*|terror\p{L}*|krieg\p{L}*)(?![\p{L}\d])|unglück|absturz|abgestürzt|unfall|unfälle|einsturz|eingestürzt/iu;
const MEMORIAL = /(?<![\p{L}\d])(?:gedenk\p{L}*|trauerfeier|schweigeminute|nachruf)/iu;
/** Kommt beim Wetter mehreres zusammen, ist es eben das Wetter. */
const WEATHER: ReadonlySet<Topic> = new Set<Topic>(["weather", "storm", "snow", "heat", "water"]);

function found(text: string): { topic: Topic; count: number }[] {
  return RULES.map(([topic, rules]) => ({ topic, count: rules.reduce((sum, rule) => sum + (text.match(rule)?.length ?? 0), 0) })).filter(({ count }) => count > 0);
}
/** Das eine, das am öftesten vorkommt; sonst keines. */
function clear(hits: readonly { topic: Topic; count: number }[]): Topic | null {
  if (hits.length === 0) return null;
  const most = Math.max(...hits.map(({ count }) => count)), best = hits.filter(({ count }) => count === most);
  if (best.length === 1) return best[0].topic;
  return hits.every(({ topic }) => WEATHER.has(topic)) ? "weather" : null;
}

export function storyTopic({ title }: Pick<Headline, "title">): Topic | null {
  if (MEMORIAL.test(title)) return "memorial";
  if (GRAVE.test(title)) return null;
  // Steht vor dem Doppelpunkt, worum es geht, entscheidet das bei Gleichstand.
  const [head, ...rest] = title.split(/: | [-–] /);
  return clear(found(title)) ?? (rest.length > 0 ? clear(found(head)) : null);
}
