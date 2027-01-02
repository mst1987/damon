import type { Ware } from "@/components/waren";
import type { Article } from "@/lib/haushalt-daten";

/** Welche Zeichnung ein Artikel bekommt und wo er im Laden steht. */

/**
 * Das erste Treffende gewinnt, deshalb steht das Besondere vor dem Allgemeinen:
 * „Schweinefleisch“ enthält „wein“, „Rucola“ „cola“ und „Studentenfutter“ „ente“.
 */
const WORDS: [Ware, RegExp][] = [
  // Bad und Putzschrank zuerst: „Sonnenmilch“, „Mundwasser“ und „Spülmaschinensalz“ sind keine Lebensmittel.
  ["zahnpasta", /zahn|mundwasser|mundspülung/],
  ["tabletten", /ibuprofen|paracetamol|aspirin|medikament|pflaster|vitamin|nasenspray|hustensaft|hustenbonbon|salbe|apotheke|verband|kopfschmerz/],
  ["tabs", /spülmaschine|geschirrspült|klarspüler|regeneriersalz|\btabs\b/],
  ["waschmittel", /waschmittel|waschpulver|weichspüler|flecken/],
  ["spueli", /spülmittel|spüli/],
  ["spray", /reiniger|putzmittel|entkalker|scheuermilch|essigessenz|bleiche|allzweck/],
  ["muellbeutel", /müll|gefrierbeutel|biobeutel|abfall/],
  ["schwamm", /schw[aä]mm|lappen|putzt[uü]ch|spült[uü]ch|wischmopp|bürste|handschuh/],
  ["papier", /klopapier|toilettenpapier|wc-papier|küchenrolle|küchenpapier|haushaltsrolle|backpapier|alufolie|frischhaltefolie/],
  ["taschentuch", /taschent[uü]ch|kosmetikt[uü]ch|servietten|feucht/],
  ["deo", /\bdeo|haarspray|parfüm|rasier/],
  ["pumpe", /shampoo|duschgel|dusch|spülung|seife|lotion|haargel|sonnen(?:creme|milch)|(?:hand|gesichts|tages|nacht|wund|körper)-?(?:creme|milch)|desinfektion|windel/],
  ["lampe", /glüh(?:birne|lampe)|leuchtmittel|\bled\b|lampe/],
  ["batterie", /batterie|akku|kabel/],
  ["kerze", /(?<!wunder)kerze|teelicht|streichh[oö]lz|feuerzeug|anzünder|holzkohle|räucher(?!lachs)/],
  ["rakete", /rakete|böller|feuerwerk|wunderkerze/],
  ["heft", /heft|stift|druckerpapier|\bblock\b|ordner|briefmarke|umschl[aä]g|kleb|schere/],
  ["geschenk", /geschenk|\bkarte\b|glückwunsch|luftballon|deko/],

  ["nuesse", /studentenfutter|(?<!kokos|muskat)n[uü]ss(?!butter|creme|nougat)|nüsse|mandel(?!milch|drink)|cashew|pistazie|kerne\b/],
  ["tierfutter", /hund|katze|futter|leckerli|kaustange|\bstreu/],
  ["blumen", /blume(?!nkohl)|blumenstrauß|pflanze|blumenerde|dünger|tulpen|\brosen\b/],

  ["glas", /marmelade|konfitüre|gelee|(?:apfel|pflaumen|kartoffel)?mus\b|nutella|aufstrich|erdnussbutter|nusscreme|nussnougat|pesto|oliven(?!ö)|kapern|gewürzgurke|saure gurke|cornichon|rotkohl|sauerkraut|so[sß]+e|sauce|hummus|salsa|sirup|dressing/],
  ["honig", /honig/],
  ["ketchup", /ketchup|barbecue|\bbbq\b|sriracha|tabasco/],
  ["senf", /senf|mayo|remoulade|meerrettich/],
  ["oel", /öl\b|essig|balsamico/],
  ["gewuerz", /gewürz|\bsalz\b|meersalz|speisesalz|pfeffer(?!minz)|curry|zimt|oregano|thymian|rosmarin|muskat|kümmel|brühe|brühwürfel|vanille|backpulver|hefe(?!zopf|weizen)|natron|chili(?:pulver|flocken)|paprikapulver/],
  ["kaffee", /kaffee|espresso|cappuccino|\bpads\b|kapseln/],
  ["konserve", /dose|konserve|tomatenmark|passiert|gehackte tomaten|stückige|\bmais\b|bohnen|linsen|erbsen|thunfisch|ravioli|suppe|eintopf|kokosmilch/],
  ["hafermilch", /(?:hafer|soja|mandel|reis|erbsen)-?(?:milch|drink)|barista/],
  ["muesli", /müsli|flocken|cornflakes|cerealien|granola/],
  ["reis", /reis\b|basmati|risotto|couscous|bulgur|quinoa|hirse|polenta/],
  ["nudeln", /nudel|spaghetti|pasta|penne|fusilli|lasagne|tortellini|makkaroni|spätzle|gnocchi|maultasche/],
  ["mehl", /mehl|zucker|grie[sß]|stärke|puddingpulver|semmelbrösel/],

  ["fisch", /fisch|lachs|forelle|garnele|shrimp|hering|matjes|kabeljau|sushi|krabbe/],
  ["wurst", /wurst|würst|salami|schinken|aufschnitt|\bmett\b|leberkäse|mortadella|chorizo|wiener/],
  ["fleisch", /fleisch|\bhack\b|gehacktes|steak|schnitzel|braten|filet|gulasch|\brind|schwein|hähnchen|huhn|\bpute|geflügel|\blamm|\bente\b|kotelett|bacon|speck|döner|frikadelle|burger|nuggets/],
  ["frost", /tiefkühl|\btk\b|gefroren|pommes|krokette|rösti|eiswürfel/],
  ["pizza", /pizza|flammkuchen/],

  ["chips", /chips|flips|salzstangen|brezeln?(?=.*pack)|cracker|popcorn|nachos|knabber/],
  ["keks", /keks|plätzchen|waffel|cookie|gebäck|kuchen|torte|zwieback|lebkuchen|spekulatius|muffin|donut|stollen/],
  ["schokolade", /schoko|praline|gummibär|bonbon|süßigkeit|süßes|lakritz|kaugummi|riegel/],
  ["broetchen", /brötchen|semmel|croissant|laugen|brezel|bagel|hefezopf/],
  ["brot", /brot|toast|baguette|ciabatta|knäcke|wraps?\b|tortilla|fladen/],
  ["eis", /\beis\b|eiscreme/],

  ["sekt", /sekt|champagner|prosecco|crémant/],
  ["trauben", /traube|rosine/],
  ["limo", /limo(?!ne)|eistee|energy|schorle|\bmate\b|tonic/],
  ["salat", /salat(?!gurke)|spinat|rucola|mangold|kräuter|petersilie|basilikum|schnittlauch|\bdill\b|minze\b/],
  ["cola", /cola|spezi/],
  ["bier", /bier|pils\b|pilsner|kölsch|radler|weizen/],
  ["wein", /wein|rosé|aperol|whisk|\brum\b|wodka|\bgin\b|likör|schnaps/],
  ["saft", /saft|smoothie|nektar\b/],
  ["wasser", /wasser(?!melone)|sprudel/],
  ["tee", /tee\b|teebeutel|kamille|pfefferminz/],

  ["quark", /quark|frischkäse|ricotta|mascarpone|tzatziki|hüttenkäse/],
  ["kaese", /käse|gouda|mozzarella|parmesan|\bfeta|camembert|emmentaler|raclette|halloumi/],
  ["joghurt", /jogh?urt|pudding|skyr|dessert|grütze/],
  ["sahne", /sahne|schmand|cr[eè]me fra/],
  ["milch", /milch|kakao|kefir/],
  ["butter", /butter|margarine|schmalz/],
  ["eier", /\bei\b|eier\b/],

  ["zwiebel", /zwiebel|knoblauch|schalotte|lauch|porree|ingwer/],
  ["paprika", /paprika|peperoni|chili/],
  ["tomate", /tomate/],
  ["gurke", /gurke|zucchini|aubergine/],
  ["karotte", /karotte|möhre|rübe|sellerie|pastinake/],
  ["kartoffel", /kartoffel/],
  ["brokkoli", /brokkoli|kohl|romanesco|spargel/],
  ["pilz", /pilz|champignon|pfifferling/],
  ["avocado", /avocado/],
  ["zitrone", /zitrone|limette|limone/],
  ["erdbeere", /beere|kirsche/],
  ["orange", /orange|mandarine|clementine|grapefruit|pfirsich|aprikose|nektarine|mango|\bkaki|melone|ananas|kiwi|granatapfel/],
  ["birne", /birne/],
  ["banane", /banane/],
  ["apfel", /apfel|äpfel|obst/],
];

type Shelf = { name: string; tone: string; ware: Ware };

/** Die Fächer in der Reihenfolge, in der man durch den Laden geht. */
const SHELVES: Shelf[] = [
  { name: "Obst & Gemüse", tone: "gruen", ware: "salat" },
  { name: "Kühlregal", tone: "kalt", ware: "quark" },
  { name: "Tiefkühl", tone: "eisig", ware: "frost" },
  { name: "Trocken & Vorrat", tone: "warm", ware: "konserve" },
  { name: "Getränke", tone: "rosa", ware: "limo" },
  { name: "Drogerie", tone: "lila", ware: "pumpe" },
  { name: "Haushalt", tone: "tuerkis", ware: "spray" },
  { name: "Hundi", tone: "sand", ware: "tierfutter" },
];
const OTHER: Shelf = { name: "Sonstiges", tone: "grau", ware: "tasche" };

const shelfOf = (category: string) => SHELVES.find(({ name }) => name === category) ?? { ...OTHER, name: category || OTHER.name };

/** In welchem Fach eine Ware liegt, so wie es der Haushaltshilfer auch einsortiert. */
const PLACES: Record<string, Ware[]> = {
  "Obst & Gemüse": ["trauben", "salat", "zwiebel", "paprika", "tomate", "gurke", "karotte", "kartoffel", "brokkoli", "pilz", "avocado", "zitrone", "erdbeere", "orange", "birne", "banane", "apfel"],
  "Kühlregal": ["quark", "kaese", "joghurt", "sahne", "milch", "butter", "eier", "fisch", "wurst", "fleisch"],
  "Tiefkühl": ["frost", "pizza", "eis"],
  "Trocken & Vorrat": ["nuesse", "glas", "honig", "ketchup", "senf", "oel", "gewuerz", "konserve", "hafermilch", "muesli", "reis", "nudeln", "mehl", "chips", "keks", "schokolade", "broetchen", "brot"],
  "Getränke": ["kaffee", "sekt", "limo", "cola", "bier", "wein", "saft", "wasser", "tee"],
  "Drogerie": ["zahnpasta", "tabletten", "papier", "taschentuch", "deo", "pumpe"],
  "Haushalt": ["tabs", "waschmittel", "spueli", "spray", "muellbeutel", "schwamm", "lampe", "batterie", "kerze", "rakete", "heft", "geschenk", "blumen"],
  "Hundi": ["tierfutter"],
};
const FROZEN = /tiefkühl|\btk\b|gefroren|fischstäbchen/;

/**
 * Das Fach eines Artikels. Steht er ohne Fach auf der Liste („Sonstiges“, zum Beispiel aus einem Rezept),
 * hilft sein Name; ein gesagtes Fach gilt immer. Was niemand kennt, bleibt bei „Sonstiges“.
 */
export function shelfFor(name: string, category = OTHER.name): string {
  const said = shelfOf(category).name;
  if (said !== OTHER.name) return said;
  if (FROZEN.test(name.toLowerCase())) return "Tiefkühl";
  const ware = wareFor(name);
  return Object.keys(PLACES).find((place) => PLACES[place].includes(ware)) ?? OTHER.name;
}

export function wareFor(name: string, category = OTHER.name): Ware {
  // `\b` kennt keine Umlaute; hier stehen sie nur dort, wo ein ASCII-Buchstabe an der Grenze steht.
  const text = name.toLowerCase();
  return WORDS.find(([, pattern]) => pattern.test(text))?.[0] ?? shelfOf(category).ware;
}

export function shelves(articles: readonly Article[]): (Omit<Shelf, "ware"> & { articles: Article[] })[] {
  const rank = (name: string) => {
    const index = SHELVES.findIndex((shelf) => shelf.name === name);
    return index < 0 ? SHELVES.length : index;
  };
  const names = [...new Set(articles.map(({ name, category }) => shelfFor(name, category)))];
  return names
    .sort((a, b) => rank(a) - rank(b) || a.localeCompare(b))
    .map((name) => ({
      name,
      tone: shelfOf(name).tone,
      articles: articles.filter((article) => shelfFor(article.name, article.category) === name),
    }));
}
