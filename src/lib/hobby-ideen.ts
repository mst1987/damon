import type { HobbyKind, Thing } from "@/lib/hobby-regeln";

/**
 * Was man mal ausprobieren könnte. Jede Anregung hat einen ersten Schritt, der
 * an einem Abend geht, und sagt vorher, wie lange er dauert und was er kostet.
 * Die Reihenfolge ist gemischt: So kommt jede Woche etwas aus einer anderen Ecke.
 */
export type Idea = {
  /** Bleibt für immer gleich, daran hängt, was man dazu gesagt hat. */
  id: string;
  title: string;
  /** Der erste Schritt. */
  step: string;
  long: string;
  cost: string;
  with: string;
  kind: HobbyKind;
  /** Was dafür im hellen Fach steht. Ohne Ding bleibt es leer. */
  thing?: Thing;
  /** Nur in diesen Monaten, von und bis. */
  months?: readonly [from: number, to: number];
};

export const IDEAS: readonly Idea[] = [
  { id: "bouldern", title: "Bouldern", step: "Eine Stunde in die Halle, Schuhe leihen.", long: "1½ Stunden", cost: "etwa 18 €", with: "allein", kind: "klettern", thing: "klettern" },
  { id: "schach", title: "Schach", step: "Eine Partie mit zehn Minuten, danach einen Fehler ansehen.", long: "30 Minuten", cost: "kostet nichts", with: "zu zweit", kind: "brett", thing: "brett" },
  { id: "figur", title: "Eine Figur bemalen", step: "Eine Miniatur, drei Farben, ein guter Pinsel.", long: "2 Stunden", cost: "etwa 25 €", with: "allein", kind: "handwerk", thing: "handwerk" },
  { id: "quiz", title: "Kneipenquiz", step: "Einen Tisch reservieren und einfach mitraten.", long: "2 Stunden", cost: "etwa 10 €", with: "zu viert", kind: "sonst" },
  { id: "tischtennis", title: "Tischtennis", step: "Eine Platte für eine Stunde, Schläger leihen.", long: "1 Stunde", cost: "etwa 10 €", with: "zu zweit", kind: "tischtennis", thing: "tischtennis" },
  { id: "nachtfoto", title: "Nachts fotografieren", step: "Mit dem Handy, nur ein Thema: Licht in Fenstern.", long: "1 Stunde", cost: "kostet nichts", with: "allein", kind: "foto", thing: "foto" },
  { id: "loeten", title: "Kleine Tastatur löten", step: "Ein Bausatz mit sechs Tasten, danach eigene Kürzel darauf legen.", long: "2 Stunden", cost: "etwa 35 €", with: "allein", kind: "handwerk", thing: "handwerk" },
  { id: "geocaching", title: "Geocaching", step: "Mit dem Handy die erste versteckte Dose suchen.", long: "1½ Stunden", cost: "kostet nichts", with: "zu zweit", kind: "draussen", thing: "draussen" },
  { id: "kicken", title: "Selbst kicken", step: "Kleines Feld in der Halle, fünf gegen fünf.", long: "1 Stunde", cost: "etwa 8 €", with: "zu zehnt", kind: "fussball" },
  { id: "ukulele", title: "Ukulele", step: "Eine leihen und drei Akkorde lernen.", long: "30 Minuten", cost: "etwa 15 €", with: "allein", kind: "musik", thing: "musik" },
  { id: "linoldruck", title: "Linoldruck", step: "Ein Motiv schneiden und fünf Karten drucken.", long: "2 Stunden", cost: "etwa 20 €", with: "allein", kind: "handwerk", thing: "handwerk" },
  { id: "rollenspiel", title: "Pen-and-Paper", step: "Ein Einsteigerheft, ein kurzes Abenteuer, ein Abend.", long: "3 Stunden", cost: "etwa 5 €", with: "zu viert", kind: "brett", thing: "brett" },
  { id: "discgolf", title: "Discgolf", step: "Eine Scheibe kaufen und einen freien Kurs ablaufen.", long: "2 Stunden", cost: "etwa 12 €", with: "zu zweit", kind: "draussen", thing: "draussen", months: [3, 10] },
  { id: "spielbau", title: "Ein winziges Spiel bauen", step: "Ein Bildschirm, eine Figur, ein Sprung. Mehr nicht.", long: "2 Stunden", cost: "kostet nichts", with: "allein", kind: "sonst" },
  { id: "schnitzen", title: "Löffel schnitzen", step: "Ein Rohling aus Lindenholz und ein Schnitzmesser.", long: "2 Stunden", cost: "etwa 30 €", with: "allein", kind: "handwerk", thing: "handwerk", months: [4, 10] },
  { id: "escape", title: "Escape-Room", step: "Ein leichter Raum zum Kennenlernen.", long: "1 Stunde", cost: "etwa 28 €", with: "zu viert", kind: "sonst" },
  { id: "paddeln", title: "Stand-up-Paddeln", step: "Ein Brett leihen, auf ruhigem Wasser.", long: "1 Stunde", cost: "etwa 15 €", with: "zu zweit", kind: "schwimmen", thing: "schwimmen", months: [5, 9] },
  { id: "beat", title: "Einen Beat bauen", step: "Vier Takte aus Schlagzeug und Bass, im Browser.", long: "1 Stunde", cost: "kostet nichts", with: "allein", kind: "musik", thing: "musik" },
  { id: "entwurf", title: "Ein Teil selbst entwerfen", step: "Einen Halter am Rechner zeichnen und in 3D drucken lassen.", long: "2 Stunden", cost: "etwa 10 €", with: "allein", kind: "handwerk", thing: "handwerk" },
  { id: "amateurspiel", title: "Ein Amateurspiel am Platz", step: "Sonntags ein Spiel im Ort, mit Wurst am Rand.", long: "2 Stunden", cost: "etwa 10 €", with: "zu zweit", kind: "sonst" },
];
