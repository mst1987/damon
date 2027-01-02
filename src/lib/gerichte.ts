import type { ArticleInput } from "@/lib/artikel";
import { wareFor } from "@/lib/ware";

/**
 * Der Vorrat an Gerichten, aus dem Damon vorschlägt: einfache Alltagsküche für
 * zwei, wenige Zutaten, wenige Schritte. Die Namen sind dieselben wie in der
 * Basisliste der Haushaltsapp, damit ein Gericht dort nie doppelt steht. Jedes
 * hat sein eigenes Bild (`gerichtbild.ts`, der Test sagt es, wenn eines fehlt).
 */

export type Ingredient = ArticleInput & {
  /** Steht meistens im Schrank. Damon nennt es, setzt es aber nicht von selbst auf die Liste. */
  pantry: boolean;
  /** Das Gericht geht auch ohne. */
  optional: boolean;
};
export type Dish = {
  /** Kennung im Rezeptbuch des Haushalts; `null`, wenn es dort noch nicht steht. */
  id: string | null;
  title: string;
  /** Wie lange es dauert. `null` heisst: weiss Damon nicht. */
  minutes: number | null;
  /** Für wie viele die Mengen gelten. `null` heisst: weiss Damon nicht. */
  portions: number | null;
  /** Wärmt an kalten Tagen, oder der Herd bleibt an heissen aus. */
  suits: "kalt" | "heiss" | null;
  /** Schmeckt am nächsten Tag aufgewärmt. Nur dann bietet Damon „für zwei Tage“ an. */
  keeps: boolean;
  /** Leer heisst: Die Zutaten kennt Damon nicht. */
  ingredients: readonly Ingredient[];
  steps: readonly string[];
  /** Aus dem eigenen Haushalt, nicht aus diesem Vorrat. */
  own: boolean;
  /** Im Rezeptbuch liegt ein Foto dazu. */
  photo: boolean;
};

const MEASURES = "g|kg|ml|l|EL|TL|Prise|Dosen?|Packung(?:en)?|Becher|Bund|Glas|Gläser|Zehen?|Beutel|Köpfe|Kopf|Würfel";
const LINE = new RegExp(`^([*~]*)(?:(\\d+(?:,\\d+)?(?: (?:${MEASURES})(?= ))?) )?(.+)$`);
/** „500 g Kartoffeln“ oder „Milch“. Ein Stern heisst Vorrat, eine Tilde: geht auch ohne. */
export function ingredient(text: string): Ingredient {
  const [, marks, amount, name] = LINE.exec(text)!;
  return { name, amount: amount ?? null, pantry: marks.includes("*"), optional: marks.includes("~") };
}
const list = (text: string) => text.split(", ").map(ingredient);

type Extra = { suits?: Dish["suits"]; keeps?: boolean };
const dish = (title: string, minutes: number, ingredients: string, steps: string, { suits = null, keeps = false }: Extra = {}): Dish => ({
  id: null, title, minutes, portions: 2, suits, keeps, own: false, photo: false, ingredients: list(ingredients), steps: steps.split(" | "),
});
const cold = { suits: "kalt" } as const, hot = { suits: "heiss" } as const;

export const BASICS: readonly Dish[] = [
  // Nudeln
  dish("Spaghetti mit Tomatensoße", 20, "250 g Spaghetti, 1 Dose Gehackte Tomaten, 1 Zwiebel, ~1 Zehe Knoblauch, ~Parmesan, *Olivenöl",
    "Spaghetti in Salzwasser nach Packung kochen. | Zwiebel und Knoblauch fein würfeln, in Öl glasig dünsten. | Tomaten dazu, 10 Minuten köcheln, mit Salz, Pfeffer und einer Prise Zucker abschmecken. | Mit den Spaghetti mischen, Parmesan darüber."),
  dish("Nudeln mit Käse-Sahne-Soße", 20, "250 g Nudeln, 1 Becher Sahne, 120 g Reibekäse, ~1 Zehe Knoblauch, ~Petersilie, *Butter",
    "Nudeln kochen, eine Tasse Kochwasser aufheben. | Knoblauch in Butter kurz andünsten, Sahne dazu und aufkochen. | Vom Herd nehmen, Käse einrühren, bis er schmilzt. Zu dick? Etwas Kochwasser dazu. | Nudeln untermischen, mit Pfeffer und Petersilie bestreuen."),
  dish("Spaghetti aglio e olio", 15, "250 g Spaghetti, 4 Zehen Knoblauch, ~1 Chilischote, ~1 Bund Petersilie, ~Parmesan, *Olivenöl",
    "Spaghetti in Salzwasser kochen, eine Tasse Kochwasser aufheben. | Knoblauch in Scheiben und Chili in 6 EL Öl bei kleiner Hitze hell werden lassen, nicht braun. | Spaghetti und etwas Kochwasser dazu, gut schwenken. | Gehackte Petersilie darüber."),
  dish("Nudeln mit Pesto und Tomaten", 15, "250 g Nudeln, 1 Glas Pesto, 250 g Kirschtomaten, ~Parmesan, *Olivenöl",
    "Nudeln kochen, etwas Kochwasser aufheben. | Tomaten halbieren, in wenig Öl 2 Minuten anbraten. | Nudeln mit Pesto und einem Schuss Kochwasser mischen, Tomaten und Parmesan darüber."),
  dish("Nudeln mit Gemüse-Sahne-Soße", 25, "250 g Nudeln, 1 Brokkoli, 2 Karotten, 1 Zwiebel, 1 Becher Sahne, *Gemüsebrühe",
    "Karotten in Scheiben und Zwiebel in Würfel schneiden, 5 Minuten anbraten. | Brokkoli in Röschen mit den Nudeln die letzten 5 Minuten mitkochen. | Sahne und einen halben TL Brühe zum Gemüse geben, kurz einkochen. | Alles mischen, mit Pfeffer abschmecken."),
  dish("Spaghetti Bolognese", 40, "250 g Spaghetti, 300 g Hackfleisch, 1 Dose Gehackte Tomaten, 1 Zwiebel, ~1 Karotte, ~Parmesan, *Tomatenmark, *Olivenöl",
    "Zwiebel und Karotte fein würfeln, in Öl anbraten. | Hackfleisch dazu, krümelig und braun braten. | 1 EL Tomatenmark kurz mitrösten, Tomaten dazu, 20 Minuten köcheln. | Spaghetti kochen, mit der Soße und Parmesan servieren.", { keeps: true }),
  dish("Schinkennudeln mit Ei", 20, "250 g Nudeln, 150 g Kochschinken, 3 Eier, 1 Zwiebel, ~Schnittlauch, *Butter",
    "Nudeln kochen und abtropfen lassen. | Zwiebel und Schinken würfeln, in Butter anbraten. | Nudeln dazu und leicht bräunen. | Eier verquirlen, salzen, darübergießen und stocken lassen. Schnittlauch darüber."),
  dish("Tortellini in Schinken-Sahne-Soße", 15, "500 g Tortellini, 100 g Kochschinken, 1 Becher Sahne, ~100 g Erbsen, ~Parmesan, *Butter",
    "Schinken würfeln, in Butter anbraten. | Sahne und Erbsen dazu, 5 Minuten einkochen. | Tortellini nach Packung garen und in die Soße geben. | Mit Pfeffer und Parmesan servieren."),
  dish("Nudelauflauf mit Käse", 45, "250 g Nudeln, 1 Dose Gehackte Tomaten, 1 Becher Sahne, 150 g Reibekäse, 1 Zwiebel, ~1 Paprika",
    "Ofen auf 200 Grad vorheizen, Nudeln 2 Minuten kürzer kochen als auf der Packung. | Zwiebel und Paprika würfeln und anbraten, Tomaten und Sahne dazu, kräftig würzen. | Mit den Nudeln in eine Form geben, Käse darüber. | 20 Minuten backen, bis der Käse braun wird.", { keeps: true }),
  dish("Käsespätzle mit Röstzwiebeln", 25, "500 g Spätzle, 200 g Bergkäse, 2 Zwiebeln, ~Schnittlauch, *Butter",
    "Zwiebeln in Ringe schneiden, in Butter langsam dunkelbraun braten, herausnehmen. | Spätzle in der Pfanne in Butter erhitzen. | Geriebenen Käse nach und nach unterheben, bis er Fäden zieht. | Röstzwiebeln und Schnittlauch darüber."),
  dish("Lasagne", 70, "150 g Lasagneplatten, 300 g Hackfleisch, 1 Dose Gehackte Tomaten, 1 Zwiebel, 400 ml Milch, 150 g Reibekäse, *Butter, *Mehl",
    "Zwiebel und Hackfleisch anbraten, Tomaten dazu, 15 Minuten köcheln, würzen. | 30 g Butter schmelzen, 30 g Mehl einrühren, Milch nach und nach dazu, unter Rühren aufkochen, salzen. | Im Wechsel in eine Form schichten: Hacksoße, Platten, helle Soße. Oben Soße und Käse. | Bei 180 Grad 35 Minuten backen, 5 Minuten ruhen lassen.", { keeps: true }),
  dish("Gemüselasagne", 70, "150 g Lasagneplatten, 1 Zucchini, 1 Paprika, 1 Dose Gehackte Tomaten, 400 ml Milch, 150 g Reibekäse, *Butter, *Mehl",
    "Zucchini und Paprika klein würfeln und anbraten, Tomaten dazu, 10 Minuten köcheln, würzen. | 30 g Butter schmelzen, 30 g Mehl einrühren, Milch nach und nach dazu, unter Rühren aufkochen, salzen. | Im Wechsel in eine Form schichten: Gemüse, Platten, helle Soße. Oben Soße und Käse. | Bei 180 Grad 35 Minuten backen, 5 Minuten ruhen lassen.", { keeps: true }),
  dish("Maultaschen gebraten mit Ei", 15, "1 Packung Maultaschen, 3 Eier, 1 Zwiebel, ~Schnittlauch, *Butter",
    "Maultaschen in Streifen und Zwiebel in Ringe schneiden. | Beides in Butter goldbraun braten. | Eier verquirlen, salzen, darübergeben und stocken lassen. | Mit Schnittlauch bestreuen."),
  dish("Maultaschen in Brühe", 15, "1 Packung Maultaschen, 2 Karotten, ~1 Lauch, ~Schnittlauch, *Gemüsebrühe",
    "Karotten und Lauch in feine Scheiben schneiden. | 1 l Brühe aufkochen, Gemüse darin 5 Minuten garen. | Maultaschen dazu, 8 Minuten ziehen lassen, nicht kochen. | Mit Schnittlauch servieren.", cold),
  // Reis
  dish("Gemüse-Reispfanne mit Ei", 25, "2 Eier, 2 Karotten, 1 Paprika, ~150 g Erbsen, *150 g Reis, *Sojasoße, *Öl",
    "Reis kochen und ausdampfen lassen. | Karotten und Paprika klein würfeln, 5 Minuten in Öl braten, Erbsen dazu. | Gemüse zur Seite schieben, Eier in die Lücke geben und verrühren. | Reis untermischen, mit Sojasoße würzen."),
  dish("Hähnchen-Reispfanne", 30, "300 g Hähnchenbrust, 1 Paprika, 1 Zwiebel, ~150 g Erbsen, *150 g Reis, *Sojasoße, *Öl",
    "Reis kochen. | Hähnchen in Würfel schneiden, in heißem Öl rundum durchbraten, herausnehmen. | Zwiebel und Paprika würfeln und 5 Minuten braten, Erbsen dazu. | Reis und Hähnchen untermischen, mit Sojasoße und Pfeffer würzen."),
  dish("Chili con Carne mit Reis", 40, "300 g Hackfleisch, 1 Dose Kidneybohnen, 1 Dose Gehackte Tomaten, 1 Zwiebel, ~1 Dose Mais, *150 g Reis, *Chilipulver, *Öl",
    "Zwiebel würfeln, mit dem Hackfleisch in Öl kräftig anbraten. | Tomaten und Chilipulver dazu, 20 Minuten köcheln. | Bohnen und Mais abgießen, dazugeben, 5 Minuten erhitzen, abschmecken. | Mit Reis servieren.", { keeps: true, suits: "kalt" }),
  dish("Gemüsecurry mit Reis", 30, "1 Dose Kokosmilch, 1 Brokkoli, 1 Paprika, 2 Karotten, *150 g Reis, *Currypulver, *Öl",
    "Reis kochen. | Karotten in Scheiben, Paprika in Streifen und Brokkoli in Röschen schneiden, 5 Minuten anbraten. | 1 EL Currypulver kurz mitrösten, Kokosmilch dazu. | 10 Minuten köcheln, mit Salz abschmecken.", { keeps: true, suits: "kalt" }),
  dish("Milchreis mit Zimt und Zucker", 35, "1 l Milch, 250 g Milchreis, ~1 Glas Apfelmus, *Zucker, *Zimt",
    "Milch mit einer Prise Salz und 2 EL Zucker aufkochen. | Milchreis einrühren, bei kleiner Hitze 30 Minuten quellen lassen, öfter umrühren. | Mit Zimt und Zucker bestreuen, Apfelmus dazu.", cold),
  // Kartoffeln
  dish("Bratkartoffeln mit Spiegelei", 35, "800 g Kartoffeln, 4 Eier, 1 Zwiebel, ~100 g Speckwürfel, *Öl",
    "Kartoffeln schälen und in dünne Scheiben schneiden. | In heißem Öl 20 Minuten braten, dabei nur selten wenden. | Zwiebel und Speck die letzten 5 Minuten mitbraten, salzen und pfeffern. | Eier in einer zweiten Pfanne braten und darauflegen."),
  dish("Kartoffeln mit Kräuterquark", 30, "800 g Kartoffeln, 500 g Quark, 1 Bund Schnittlauch, *Milch",
    "Kartoffeln mit Schale in Salzwasser 20 bis 25 Minuten kochen. | Quark mit einem Schuss Milch glatt rühren. | Schnittlauch fein schneiden, unterrühren, mit Salz und Pfeffer abschmecken. | Kartoffeln pellen und mit dem Quark essen."),
  dish("Kartoffeln mit Gurkensalat", 30, "800 g Kartoffeln, 1 Salatgurke, 1 Becher Saure Sahne, ~1 Bund Dill, *Essig, *Zucker, *Butter",
    "Kartoffeln schälen, in Salzwasser 20 Minuten kochen. | Gurke fein hobeln, salzen, 10 Minuten ziehen lassen und ausdrücken. | Saure Sahne mit 1 EL Essig, einer Prise Zucker und Dill verrühren, Gurke unterheben. | Kartoffeln mit etwas Butter dazu servieren."),
  dish("Kartoffelpüree mit Frikadellen", 45, "800 g Kartoffeln, 300 g Hackfleisch, 1 Ei, 1 Zwiebel, 200 ml Milch, *Semmelbrösel, *Butter, *Öl",
    "Kartoffeln schälen, würfeln, in Salzwasser 20 Minuten kochen. | Hackfleisch mit Ei, fein gewürfelter Zwiebel, 3 EL Semmelbröseln, Salz und Pfeffer verkneten. | Flache Frikadellen formen, in Öl je Seite 5 bis 6 Minuten durchbraten. | Kartoffeln mit heißer Milch und einem Stück Butter stampfen, salzen."),
  dish("Kartoffelpüree mit Fischstäbchen", 35, "800 g Kartoffeln, 1 Packung Fischstäbchen, 200 ml Milch, ~1 Zitrone, *Butter, *Öl",
    "Kartoffeln schälen, würfeln, in Salzwasser 20 Minuten kochen. | Fischstäbchen nach Packung in Öl goldbraun braten. | Kartoffeln mit heißer Milch und einem Stück Butter stampfen, salzen. | Mit Zitrone servieren."),
  dish("Ofen-Kartoffelspalten mit Dip", 45, "800 g Kartoffeln, 250 g Quark, 1 Becher Saure Sahne, ~Schnittlauch, *Olivenöl, *Paprikapulver",
    "Ofen auf 200 Grad vorheizen, Kartoffeln waschen und in Spalten schneiden. | Mit 3 EL Öl, Salz und Paprikapulver mischen, auf einem Blech verteilen. | 35 Minuten backen, einmal wenden. | Quark und Saure Sahne mit Schnittlauch, Salz und Pfeffer verrühren."),
  dish("Bauernfrühstück", 35, "600 g Kartoffeln, 4 Eier, 100 g Kochschinken, 1 Zwiebel, ~Gewürzgurken, *Butter, *Öl",
    "Kartoffeln in dünne Scheiben schneiden, in Öl 20 Minuten braten. | Zwiebel und Schinken würfeln, 5 Minuten mitbraten. | Eier verquirlen, würzen, darübergießen und bei kleiner Hitze stocken lassen. | Mit Gewürzgurken servieren."),
  dish("Reibekuchen mit Apfelmus", 35, "800 g Kartoffeln, 1 Zwiebel, 1 Ei, 1 Glas Apfelmus, *Mehl, *Öl",
    "Kartoffeln und Zwiebel fein reiben und gut ausdrücken. | Mit Ei, 2 EL Mehl und etwas Salz mischen. | Flache Küchlein in reichlich heißem Öl je Seite 3 bis 4 Minuten knusprig braten. | Auf Küchenpapier abtropfen lassen, mit Apfelmus essen."),
  dish("Kartoffelsuppe mit Würstchen", 40, "600 g Kartoffeln, 2 Karotten, 1 Zwiebel, 4 Würstchen, ~1 Lauch, ~1 Becher Sahne, *Gemüsebrühe",
    "Gemüse schälen und würfeln, kurz anbraten. | 800 ml Brühe dazu, 20 Minuten weich kochen. | Pürieren oder stampfen, Sahne einrühren, abschmecken. | Würstchen in Scheiben 5 Minuten darin warm werden lassen.", { keeps: true, suits: "kalt" }),
  dish("Kartoffelgratin", 65, "800 g Kartoffeln, 2 Becher Sahne, 120 g Reibekäse, 1 Zehe Knoblauch, ~1 Salat, *Butter",
    "Ofen auf 180 Grad vorheizen, Form mit Knoblauch und Butter einreiben. | Kartoffeln schälen, sehr dünn hobeln und einschichten. | Sahne mit Salz, Pfeffer und etwas Muskat würzen und darübergießen. | 50 Minuten backen, den Käse die letzten 20 Minuten darüber.", { keeps: true, suits: "kalt" }),
  dish("Schupfnudeln mit Sauerkraut", 20, "500 g Schupfnudeln, 1 Dose Sauerkraut, 1 Zwiebel, ~100 g Speckwürfel, *Butter",
    "Zwiebel würfeln, mit dem Speck in einer großen Pfanne anbraten und herausnehmen. | Schupfnudeln in Butter goldbraun braten. | Sauerkraut gut abtropfen lassen, mit Zwiebel und Speck untermischen. | 5 Minuten mitbraten, mit Salz und Pfeffer würzen.", cold),
  dish("Gnocchi in Tomatensoße mit Mozzarella", 20, "500 g Gnocchi, 1 Dose Gehackte Tomaten, 1 Mozzarella, ~1 Zehe Knoblauch, ~Basilikum, *Olivenöl",
    "Knoblauch in Öl andünsten, Tomaten dazu, 10 Minuten köcheln, würzen. | Gnocchi nach Packung kochen, bis sie oben schwimmen. | In die Soße geben, Mozzarella in Stücken darauf, kurz schmelzen lassen. | Mit Basilikum servieren."),
  dish("Gnocchi-Pfanne mit Spinat und Feta", 15, "500 g Gnocchi, 200 g Blattspinat, 1 Packung Feta, ~1 Zehe Knoblauch, *Olivenöl",
    "Gnocchi ungekocht in Öl 8 Minuten goldbraun braten. | Knoblauch kurz mitbraten, Spinat dazu und zusammenfallen lassen. | Feta darüberbröseln, mit Pfeffer würzen."),
  // Pfanne und Eier
  dish("Pfannkuchen", 25, "3 Eier, 400 ml Milch, ~1 Glas Apfelmus, *200 g Mehl, *Butter",
    "Mehl, Milch, Eier und eine Prise Salz glatt rühren, 10 Minuten stehen lassen. | In etwas Butter dünne Pfannkuchen backen, je Seite 1 bis 2 Minuten. | Mit Apfelmus oder Zucker essen."),
  dish("Kaiserschmarrn mit Apfelmus", 30, "4 Eier, 250 ml Milch, 1 Glas Apfelmus, ~Rosinen, *150 g Mehl, *Zucker, *Butter",
    "Eier trennen, Eiweiß steif schlagen. | Eigelb mit Milch, Mehl, 1 EL Zucker und einer Prise Salz verrühren, Eiweiß unterheben. | In Butter zugedeckt goldbraun backen, wenden und in Stücke reißen. | Mit 1 EL Zucker kurz karamellisieren, mit Apfelmus essen."),
  dish("Gemüse-Omelett", 20, "5 Eier, 1 Paprika, 1 Zucchini, ~100 g Champignons, ~Schnittlauch, *Butter",
    "Gemüse klein schneiden, in Butter 6 Minuten braten, herausnehmen. | Eier mit Salz und Pfeffer verquirlen, in die Pfanne geben, bei kleiner Hitze stocken lassen. | Gemüse auf eine Hälfte geben, zuklappen. | Mit Schnittlauch bestreuen."),
  // Brot und Teig
  dish("Flammkuchen mit Speck und Zwiebeln", 25, "1 Packung Flammkuchenteig, 1 Becher Schmand, 100 g Speckwürfel, 2 Zwiebeln, ~Schnittlauch",
    "Ofen auf 220 Grad vorheizen. | Teig ausrollen, mit Schmand bestreichen, salzen und pfeffern. | Zwiebeln in feine Ringe schneiden, mit dem Speck darauf verteilen. | 12 bis 15 Minuten backen, bis der Rand braun ist."),
  dish("Wrap mit Hähnchen", 20, "1 Packung Wraps, 300 g Hähnchenbrust, 1 Salat, 2 Tomaten, 1 Becher Schmand, *Paprikapulver, *Öl",
    "Hähnchen in Streifen schneiden, mit Salz und Paprikapulver würzen, in Öl durchbraten. | Salat und Tomaten klein schneiden. | Wraps kurz in der Pfanne erwärmen und mit Schmand bestreichen. | Füllen, unten einschlagen und aufrollen."),
  dish("Wrap mit Thunfisch", 10, "1 Packung Wraps, 1 Dose Thunfisch, 1 Packung Frischkäse, 1 Salat, ~1 Dose Mais, ~1 Salatgurke",
    "Thunfisch abtropfen lassen, mit Frischkäse verrühren, würzen. | Salat und Gurke klein schneiden, Mais abgießen. | Wraps mit der Creme bestreichen, Gemüse darauf. | Unten einschlagen und aufrollen.", hot),
  dish("Pizza Margherita", 30, "1 Packung Pizzateig, 1 Dose Gehackte Tomaten, 2 Mozzarella, ~Basilikum, *Oregano, *Olivenöl",
    "Ofen auf 220 Grad vorheizen, Teig auf einem Blech ausrollen. | Tomaten mit Oregano, Salz und etwas Öl verrühren und darauf verteilen. | Mozzarella in Scheiben darauflegen. | 15 Minuten backen, mit Basilikum belegen."),
  // Suppe, Ofen, Salat
  dish("Linseneintopf mit Würstchen", 50, "200 g Tellerlinsen, 2 Karotten, 300 g Kartoffeln, 1 Zwiebel, 4 Würstchen, *Gemüsebrühe, *Essig",
    "Zwiebel und Karotten würfeln und anbraten. | Linsen und 1 l Brühe dazu, 25 Minuten kochen. | Kartoffelwürfel dazu, weitere 15 Minuten, bis alles weich ist. | Würstchen darin erwärmen, mit einem Schuss Essig abschmecken.", { keeps: true, suits: "kalt" }),
  dish("Tomatensuppe mit Brot", 25, "2 Dosen Gehackte Tomaten, 1 Zwiebel, 1 Brot, ~1 Becher Sahne, ~Basilikum, *Gemüsebrühe, *Olivenöl",
    "Zwiebel würfeln, in Öl glasig dünsten. | Tomaten und 300 ml Brühe dazu, 15 Minuten köcheln. | Pürieren, mit Salz, Pfeffer und einer Prise Zucker abschmecken. | Mit einem Klecks Sahne und Brot servieren.", { keeps: true, suits: "kalt" }),
  dish("Ofengemüse mit Feta", 45, "400 g Kartoffeln, 1 Paprika, 1 Zucchini, 1 Packung Feta, ~1 Zwiebel, *Olivenöl",
    "Ofen auf 200 Grad vorheizen. | Gemüse in Stücke schneiden, die Kartoffeln kleiner als den Rest. | Mit 3 EL Öl, Salz und Pfeffer auf einem Blech mischen, 25 Minuten backen. | Feta darüberbröseln, weitere 10 Minuten backen.", cold),
  dish("Bauernsalat mit Brot", 15, "4 Tomaten, 1 Salatgurke, 1 Packung Feta, 1 Brot, ~1 Zwiebel, ~1 Glas Oliven, *Olivenöl, *Essig",
    "Tomaten und Gurke in Stücke, Zwiebel in feine Ringe schneiden. | Mit 3 EL Öl, 1 EL Essig, Salz und Pfeffer mischen. | Feta und Oliven darauf, mit Brot essen.", hot),
  dish("Couscoussalat", 20, "200 g Couscous, 1 Salatgurke, 3 Tomaten, 1 Zitrone, ~1 Bund Petersilie, *Olivenöl",
    "Couscous mit 250 ml kochendem Salzwasser übergießen, 5 Minuten quellen lassen, auflockern. | Gurke und Tomaten klein würfeln, Petersilie hacken. | Mit Zitronensaft und 4 EL Öl mischen, mit Salz und Pfeffer abschmecken.", hot),
];

export const sameKey = (text: string) => text.trim().toLowerCase().replace(/[„“"]/g, "").replace(/\s+/g, " ");

/** Woraus ein Gericht vor allem besteht. Zwei Tage hintereinander Nudeln sind langweilig, auch wenn sie anders heissen. */
const KINDS: readonly [string, RegExp][] = [
  ["suppe", /suppe|eintopf|brühe|ramen/], ["pizza", /pizza|flammkuchen/], ["nudeln", /(?<!schupf)nudel|spaghetti|pasta|penne|lasagne|tortellini|carbonara|bolognese|spätzle|gnocchi|makkaroni|maultasche/],
  ["reis", /reis\b|reispfanne|risotto|curry|paella|sushi|bowl/], ["kartoffel", /kartoffel|gratin|pommes|püree|rösti|reibekuchen|schupfnudel|bauernfrühstück/], ["brot", /wrap|burger|sandwich|toast|fladen|döner|\bbrot/],
  ["ei", /\bei(?:er)?\b|omelett|pfannkuchen|rührei|kaiserschmarrn/], ["salat", /salat/], ["ofen", /ofen|auflauf/],
];
export const kindOf = (title: string): string | null => KINDS.find(([, pattern]) => pattern.test(title.toLowerCase()))?.[0] ?? null;

/** Was ein Gericht aus dem Haushalt ohne Weiteres entbehren kann. Bei den eigenen hier steht es dabei. */
const DISPENSABLE = /petersilie|schnittlauch|basilikum|\bdill\b|koriander|kräuter|parmesan|chili(?:schote|flocken)|\bmais\b|oliven(?!öl)|rosinen|kapern/i;
export const isDispensable = (name: string) => DISPENSABLE.test(name);
/** Wärmt sich gut auf. Für Gerichte aus dem Haushalt, die das nicht selbst sagen. */
const REHEATS = /eintopf|suppe|gulasch|chili|curry|lasagne|auflauf|gratin|bolognese|roulade|braten\b|schmor|ragout|frikassee|moussaka/i;
export const reheats = (title: string) => REHEATS.test(title);

/** So viele Tage liegt etwas meistens noch da, nachdem es auf der Liste stand. */
const KEEPS: readonly [number, RegExp][] = [
  [60, /^(nudeln|reis|mehl|konserve|gewuerz|oel|glas|ketchup|senf|honig|muesli|frost)$/], [14, /^(eier|butter|kaese|kartoffel|zwiebel|karotte)$/],
];
export const keepsFor = (name: string): number => KEEPS.find(([, wares]) => wares.test(wareFor(name)))?.[0] ?? 5;

/** Wo man es sucht: im Kühlschrank, im Gemüsefach oder im Vorrat. */
export type Place = "kuehl" | "gemuese" | "vorrat";
const PLACES: readonly [Place, RegExp][] = [
  ["kuehl", /^(milch|hafermilch|butter|kaese|joghurt|sahne|quark|eier|wurst|fleisch|fisch|frost)$/], ["gemuese", /^(salat|brokkoli|paprika|tomate|gurke|karotte|pilz|zitrone|avocado|apfel|birne|trauben)$/],
];
/** Was anders heisst, als es liegt: Thunfisch kommt aus der Dose, frische Spätzle aus dem Kühlregal. */
const MISPLACED: readonly [Place, RegExp][] = [["vorrat", /thunfisch|gehackte tomaten|chili|paprikapulver|kokosmilch|gewürzgurke|rosine|zitronensaft/i], ["gemuese", /lauch|porree/i], ["kuehl", /saure sahne|maultasche|spätzle|schupfnudel|tortellini|gnocchi|pizzateig|flammkuchenteig|fischstäbchen/i]];
export const placeFor = (name: string): Place => (MISPLACED.find(([, words]) => words.test(name)) ?? PLACES.find(([, wares]) => wares.test(wareFor(name))))?.[0] ?? "vorrat";

// --- Mengen ------------------------------------------------------------------

/** Was zählbar ist, samt Ein- und Mehrzahl. */
const UNITS: readonly (readonly [one: string, more: string])[] = [["Dose", "Dosen"], ["Packung", "Packungen"], ["Becher", "Becher"], ["Bund", "Bund"], ["Glas", "Gläser"], ["Flasche", "Flaschen"], ["Beutel", "Beutel"], ["Tüte", "Tüten"], ["Zehe", "Zehen"], ["Kopf", "Köpfe"], ["Scheibe", "Scheiben"], ["Prise", "Prisen"]];
const PARTS: readonly [number, string][] = [[0.25, "¼"], [0.5, "½"], [0.75, "¾"]];
const LARGE: Record<string, string> = { g: "kg", ml: "l" }, SMALL: Record<string, [string, number]> = { kg: ["g", 1000], l: ["ml", 1000] };

type Count = { value: number; unit: string };
/** „1 ½ Dosen“, „0,5 kg“, „1/2 Bund“. Was danach noch kommt („Dosen, abgetropft“), bleibt an der Einheit. `null`: keine Zahl, mit der sich rechnen lässt. */
function count(text: string): Count | null {
  const [, whole, glyph, over, under, rest] = /^(?:(\d+(?:[.,]\d+)?)?\s?([¼½¾])|(\d+)\/(\d+)|)\s*(.*)$/u.exec(text.trim()) ?? [];
  if (glyph) return { value: Number((whole ?? "0").replace(",", ".")) + PARTS.find(([, one]) => one === glyph)![0], unit: rest };
  if (over) return Number(under) > 0 ? { value: Number(over) / Number(under), unit: rest } : null;
  const [, number, unit] = /^(\d+(?:[.,]\d+)?)\s*(.*)$/u.exec(text.trim()) ?? [];
  return number && !/^[-–/\d]/.test(unit) ? { value: Number(number.replace(",", ".")), unit } : null;
}
function spoken({ value, unit }: Count): string {
  if (LARGE[unit] && value >= 1000) return `${String(Math.round(value / 10) / 100).replace(".", ",")} ${LARGE[unit]}`;
  if (unit === "g" || unit === "ml") return `${value >= 50 ? Math.round(value / 5) * 5 : Math.round(value)} ${unit}`;
  const rounded = Math.max(0.25, Math.round(value * 4) / 4), whole = Math.floor(rounded), part = PARTS.find(([size]) => size === rounded - whole)?.[1] ?? "";
  const pair = UNITS.find((names) => names.includes(unit));
  return `${whole || ""}${part} ${pair ? pair[rounded <= 1 ? 0 : 1] : unit}`.trim();
}
const smaller = ({ value, unit }: Count): Count => { const [name, times] = SMALL[unit.toLowerCase()] ?? [unit, 1]; return { value: value * times, unit: name }; };

/** Die Menge für mehr oder weniger Leute. „etwas“ bleibt „etwas“. */
export function scaleAmount(text: string | null, factor: number): string | null {
  if (!text || factor === 1) return text;
  const read = count(text);
  return read ? spoken(smaller({ value: read.value * factor, unit: read.unit })) : text;
}
/** „500 g“ und „1 kg“ sind „1,5 kg“. Was sich nicht zusammenzählen lässt, steht nebeneinander. */
export function addAmounts(amounts: readonly (string | null)[]): string | null {
  const sums = new Map<string, number>(), other: string[] = [];
  for (const text of amounts) {
    if (!text) continue;
    const read = count(text);
    if (!read) { if (!other.includes(text)) other.push(text); continue; }
    const { value, unit } = smaller(read), key = UNITS.find((pair) => pair.includes(unit))?.[0] ?? unit;
    sums.set(key, (sums.get(key) ?? 0) + value);
  }
  return [...[...sums].map(([unit, value]) => spoken({ value, unit })), ...other].join(" + ") || null;
}
