import type { DishPicture } from "@/components/gerichtbilder";

/**
 * Welches Bild ein Gericht bekommt. Ein falsches Bild ist schlimmer als keins,
 * deshalb gilt ein Wort nur, wenn es das Gericht wirklich benennt: Im Deutschen
 * steht das am Ende („Kürbissuppe“ ist eine Suppe, „Suppengrün“ nicht), und was
 * nach „mit“ kommt, ist Beilage. Passt nichts sicher, bleibt der Teller leer.
 */

const PASTA = "(?:nudeln|spaghetti|pasta|penne|fusilli|rigatoni|tagliatelle)", MASH = "(?:kartoffel-?püree|kartoffelbrei|kartoffelstampf|stampfkartoffeln|püree)", CHICKEN = "(?:hähnchen|hühnchen|huhn|pute|puten|chicken)";
const OPEN = "(?: |,|$)";
/** Ganze Gerichte: Hier gehört das „mit“ zum Bild, weil man es darauf sieht. */
const WHOLE: readonly [DishPicture, RegExp][] = (
  [
    ["nudeln-oel", `^${PASTA} (?:aglio|mit knoblauch|in knoblauchöl)|^knoblauch-?${PASTA}`], ["nudeln-hack", `bolognese${OPEN}|^${PASTA} mit hack`], ["nudeln-tomaten", `^${PASTA} mit pesto und (?:kirsch|cocktail)?-?tomaten`],
    ["nudeln-gemuese", `^${PASTA} (?:mit|in) gemüse|^gemüse-?nudeln`], ["schinkennudeln", `^schinken-?nudeln`], ["tortellini", `^tortell(?:ini|oni)${OPEN}`], ["kaesespaetzle", `^(?:allgäuer )?käse-?spätzle|^spätzle mit käse`],
    ["maultaschen-bruehe", `^maultaschen?(?:-?suppe| in)`], ["maultaschen", `^(?:gebratene |geröstete )?maultaschen${OPEN}`], ["lasagne-gemuese", `^(?:gemüse|spinat|zucchini|vegetarische|veggie)[- ]?lasagne`], ["nudelauflauf", `^(?:nudel|makkaroni)-?auflauf`],
    ["reispfanne-haehnchen", `^${CHICKEN}-?reis-?pfanne|^reis-?pfanne mit ${CHICKEN}`], ["chili", `^chili.* (?:mit|und) reis${OPEN}`], ["milchreis", `^milchreis${OPEN}`],
    ["bratkartoffeln", `^bratkartoffeln (?:mit|und) (?:spiegel)?-?ei(?:er|ern)?${OPEN}`], ["kartoffeln-quark", `^(?:pell-?|salz-?|dämpf-?|dampf-?)?kartoffeln (?:mit|und) (?:kräuter-?)?quark`], ["kartoffeln-gurkensalat", `^(?:pell-?|salz-?|dämpf-?|dampf-?)?kartoffeln (?:mit|und) gurkensalat`],
    ["frikadellen", `^${MASH} (?:mit|und) (?:frikadelle|bulette)|^(?:frikadellen|buletten) (?:mit|und) ${MASH}`], ["fischstaebchen", `^${MASH} (?:mit|und) fischstäbchen|^fischstäbchen (?:mit|und) ${MASH}`], ["kartoffelspalten", `^(?:ofen-?)?(?:kartoffel-?(?:spalten|ecken|wedges)|wedges)${OPEN}`],
    ["bauernfruehstueck", `^bauernfrühstück${OPEN}`], ["suppe-wurst", `^kartoffelsuppe mit (?:wurst|würst|wiener)`], ["schupfnudeln", `^schupfnudeln(?:$|,| (?:mit|und) (?:sauer)?kraut)`], ["gnocchi-tomate", `^gnocchi.*tomate`], ["gnocchi-spinat", `^gnocchi.*spinat`],
    ["kaiserschmarrn", `^(?:kaiser)?schmarrn?${OPEN}`], ["flammkuchen", `^(?:elsässer )?flammkuchen(?:$|,| mit (?:speck|zwiebel|schinken))`], ["linsen", `^linsen(?:-?eintopf|-?suppe)? mit .*(?:würst|wiener|saiten)`],
    ["wrap-haehnchen", `^wraps? mit ${CHICKEN}|^${CHICKEN}-?wraps?${OPEN}`], ["wrap-thunfisch", `^wraps? mit thunfisch|^thunfisch-?wraps?${OPEN}`],
  ] as const
).map(([name, pattern]) => [name, new RegExp(pattern)]);

const FORMS: readonly [DishPicture, RegExp][] = [
  // Erst die Ausnahmen: Sie enden wie ein Gericht, sehen aber anders aus.
  ["teller", /(nudel|tortellini|kartoffel|reis|obst|wurst|fleisch|eier|ei|bohnen|linsen|thunfisch|herings|geflügel|kraut|krabben|farmer)-?salat$/],
  ["teller", /(brat|glas|reis|mie|udon|soba|ramen|asia|schupf|schinken)-?nudeln?$|(knäcke|marzipan|süßkartoffel)-?(brot|pommes)$|(leber|streich|mett|tee)-?wurst$|milchreis$/],
  ["couscous", /(couscous|bulgur|quinoa)(-?salat|-?pfanne)?$|^tab(b?ouleh?|oulé)$/],
  ["eintopf", /eintopf$|^chili$|gulasch$/], ["suppe", /suppe$|^minestrone$/],
  ["lasagne", /lasagne$/], ["auflauf", /(auflauf|gratin)$/], ["pizza", /pizz(a|en)$/],
  ["nudeln", /(nudeln?|spaghetti|pasta|penne|tagliatelle|linguine|fettuccine|fusilli|rigatoni|farfalle|makkaroni|carbonara)$/],
  ["curry", /curry$/], ["reispfanne", /reis-?pfanne$|^bratreis$|^eierreis$|^gemüse-?reis$|^reis mit gemüse$/], ["ofengemuese", /(ofen|blech|röst)-?gemüse$/],
  ["reibekuchen", /^(reibekuchen|reiberdatschi|rösti|röstis)$|(kartoffel|zucchini|gemüse)-?puffer$/], ["pfannkuchen", /(pfannkuchen|eierkuchen|pancakes?|palatschinken)$/],
  ["omelett", /omelett(e|es|s)?$/], ["spiegelei", /^spiegelei(er)?$/], ["wrap", /wraps?$|^burritos?$/], ["burger", /burger$/], ["salat", /salate?$|^salad$/],
  ["fisch", /(fisch|lachs|forellen?|kabeljau|dorade|scholle|zander)(-?filets?)?$/], ["pommes", /^(pommes|fritten)$/], ["wurst", /(brat|curry|bock|rost|grill)-?w(urst|ürste|ürstchen)$|^(würstchen|wurst)$/],
  ["schnitzel", /schnitzel$/], ["haehnchen", /(hähnchen|hühnchen|brathuhn|(hähnchen|hühner)-?(keulen?|schenkel))$/], ["brot", /(brot|brote|brotzeit|toast|toasts|sandwich|sandwiches|stullen?)$/],
];

/** Dasselbe Gericht in der Farbe, die der Name verrät. */
const TONES: readonly [of: DishPicture, as: DishPicture, RegExp][] = [
  ["nudeln", "nudeln-gruen", /pesto(?! rosso)|spinat|bärlauch|rucola|brokkoli|zucchini/], ["nudeln", "nudeln-hell", /carbonara|sahne|käse|alfredo|lachs|pilz|champignon|butter|pfeffer/],
  ["suppe", "suppe-rot", /tomate|gulasch|paprika|borschtsch|minestrone/], ["suppe", "suppe-orange", /kürbis|karotte|möhre|linse|süßkartoffel|chili/], ["suppe", "suppe-gruen", /brokkoli|erbse|spinat|zucchini|lauch|spargelcreme|bärlauch|kräuter/],
];
const SIDE = /\s(?:mit|ohne|in|im|an|auf|aus|vom|von|zu|zum|und|oder|dazu|nach)\s|[,;(/+&]/;

export function dishPicture(title: string): DishPicture {
  const text = title.toLowerCase().replace(/[„“"!?.]/g, "").replace(/\s+/g, " ").trim(), whole = WHOLE.find(([, pattern]) => pattern.test(text))?.[0];
  if (whole) return whole;
  for (const word of text.split(SIDE)[0].split(" ")) {
    const found = FORMS.find(([, form]) => form.test(word))?.[0];
    if (found) return TONES.find(([of, , tone]) => of === found && tone.test(text))?.[1] ?? found;
  }
  return "teller";
}
