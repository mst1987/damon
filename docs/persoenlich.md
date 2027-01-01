# Damon wird persönlich: Stand und Plan

Branch `persoenlich`, Stand 1. Januar 2027. Hier steht, was fertig ist, was fehlt und was dabei schon
entschieden wurde. Wer weitermacht, fängt beim ersten offenen Punkt an und hält diese Datei aktuell.

## Worum es geht

Damon stellt sich auf den Menschen ein, für den er plant. Er fragt nach, merkt sich die Antworten und
richtet sich danach: Kostüm und Hintergrund passen zu Beruf und Hobbys, die Arbeitszeiten stehen in einem
Wochenplan, er hilft durch den Tag und bei der Arbeit. Die Anbindung an ein Arbeits-Tool kommt später.

## Fertig

- **26 Kostüme** (`src/components/kleider.ts` der Katalog, `src/figur3d/kleider.ts` die Schnitte): Berufe,
  Hobbys, Wetter, Feste. Jedes sagt auch, wo die Hände in Ruhe sind und was ihm darin einfällt (`tricks`).
- **Dinge für die Hand** (`src/figur3d/requisiten.ts`) und **zwölf neue Nummern** in `haltung.ts`: kaffee,
  tippt, hantel, laeuft, ball, zockt, gitarre, buch, foto, pfanne, giesst, umziehen.
- **Hände, Arme und Taschen sind anatomisch richtig**, siehe unten.
- **Werkstatt** unter `/werkstatt` (nur mit `npm run dev`): jedes Kostüm in jeder Nummer, langsam, gedreht,
  vergrössert, auf beiden Bühnenseiten und als Bogen.
- Geprüft: Tests, Stil, Build, und die App im Browser hell und dunkel. In der App sieht man bisher nur die
  neuen Hände und Taschen am Kapuzenpulli. Live ist davon noch nichts.

## Worauf es bei der Figur ankommt

Der häufigste Grund, warum ein Bild falsch aussieht, sind Hände. Deshalb gilt:

- **Daumen:** Er sitzt neben dem Zeigefinger. In der Mittelstellung zeigt er dorthin, wohin sich der Ellbogen
  beugt (`handTurn`). Gedreht wird nur der Unterarm, mit `lp`/`rp`: über 0 nach innen (Fläche nach unten,
  beim Tippen etwa 1.4), unter 0 nach aussen (Fläche nach oben, bei der Hantel etwa −1.5).
- **Ellbogen:** `lElbow`/`rElbow`, 0 nach aussen, 1 nach unten, 2 nach hinten. Im Bauch landet keiner, dafür
  sorgt `armTo`.
- **Dinge zeigen zu ihm, nicht zu uns:** Knöpfe, Tasten und Buchseiten liegen auf seiner Seite (−z). Gitarre
  spielt er immer rechts herum, auch auf der anderen Bühnenseite (`handed`). Was ein Zeichen trägt, wird
  gedreht statt gespiegelt (`TWO_FACED`).
- **Taschen:** Hinein und heraus geht es nur durch den Eingriff (`HOME`: `door` davor, `seam` die Naht).
  Solange bleibt die Hand zu. Was hinter der Naht ist, schneidet `zeichnen.ts` ab.
- **Nichts wächst aus der Hand:** Grosses kommt und geht in einem Wölkchen (`PUFFS`). Die Nummer sagt nur
  `there`, den Rest macht `bewegung.ts`.
- Vor jedem Commit in der Werkstatt ansehen, langsam und auf **beiden** Bühnenseiten. `anatomie.test.ts`
  prüft jede Nummer, ersetzt aber das Hinsehen nicht.

## Offen, in dieser Reihenfolge

### 1. Kostüme in die App bringen

- `leben.ts`: `Wish` bekommt das Kostüm, `painter.dress()` zieht es an, `hands` geht in den `Moment`. Beim
  Wechsel läuft die Nummer `umziehen`, getauscht wird nach gut einer halben Sekunde, wenn er uns den Rücken
  zeigt.
- `figur.tsx`: `IDLE.bereit` um die `tricks` des Kostüms ergänzen, sie dürfen öfter drankommen als der Rest.
- Gezeichnete Fassung für den Moment vor dem Laden und für „weniger Bewegung“: Kleid und Hut als SVG in einer
  neuen `kostuem.tsx`, für die neuen Nummern ruhige Entsprechungen in `nummern.css`.
- `lib/garderobe.ts` (rein, mit Tests) entscheidet, was er trägt: eigene Wahl > Fest (Karneval, Weihnachten,
  Silvester) > Arbeitszeit > Hobby, das gerade ansteht > Regen oder Kälte > Hobby des Tages > Kapuzenpulli.
  Schläft er, kommt die Schlafmütze dazu.
- Kleiderschrank zum Auswählen, unter „Über dich“.

### 2. Hintergründe

- Baukasten aus `szene.tsx` herauslösen: Raster 800 × 330, Uferlinie bei 250. Am Handy sieht man nur x 226 bis
  574, und oben liegt die Sprechblase. Wichtiges gehört deshalb zwischen y 120 und 250.
- Farben nur über Variablen je Tageszeit (`buehne.css`), damit jede Szene Morgen, Tag, Abend und Nacht kann.
  Innenräume haben Fenster, hinter denen derselbe Himmel steht.
- Szenen: Köln (gibt es), Berge, Meer, Stadion, Festival, Garten, Landstrasse, Pixelwelt, Schreibtisch, Büro,
  Klinik, Werkstatt, Küche, Bücherei, Studio, Atelier, Laden. Welche zu welchem Kostüm gehört, steht neben dem
  Kostüm.
- Auch hier auf Logik achten: Was vorn steht, verdeckt, was hinten steht. Licht kommt überall von derselben
  Seite. Nichts Bekanntes nachzeichnen, also keine Marken und keine Spielfiguren.

### 3. Fragen und „Über dich“

- Neue Tabellen ans Ende von `MIGRATIONS`: Antworten, Notizen, Arbeitszeiten samt Ausnahmen, Erledigtes mit
  Uhrzeit, und wie oft welcher Vorschlag angenommen oder abgelehnt wurde.
- Fragenkatalog als reines Modul mit Tests. Immer nur **eine** Frage, in der Sprechblase, beantwortet mit
  einem Tipp oder einem Satz. Am Anfang eine kurze Kennenlernrunde, die sich überspringen lässt.
- Seite „Über dich“: alles, was er weiss und gelernt hat, lesbar, änderbar, löschbar.
- Freie Antworten („ich bin Gärtner“) ordnet erst eine Stichwortliste zu, sonst einmal Claude; das Ergebnis
  wird gespeichert. Im Gespräch ein Werkzeug zum Merken und Vergessen. Gesundheit, Geld und Politik merkt er
  sich nur, wenn man ihn ausdrücklich darum bittet.
- **Das Repo ist öffentlich:** Nichts Persönliches in Code, Tests oder Beispielen. Damon fragt selbst.

### 4. Wochenplan

- Arbeitszeiten je Wochentag mit Ort, Ausnahmen für einzelne Tage, Eingabe auch als Satz: „Mo–Do 8–16:30, Fr
  bis 14 Uhr“. Auf dem PC eine Woche mit sieben Spalten, am Handy ein Tag nach dem anderen.
- Der Plan wirkt überall mit: freie Zeiten, Hinweise, Morgen und Abend, Feiertage in NRW.

### 5. Tagesablauf und Lernen

- Vorschläge für freie Zeit und Hobbys, ein Tagesplan zum Übernehmen mit einem Tipp, mit Weg zurück.
- Er lernt aus dem, was man tut: übliche Uhrzeiten, was immer wieder verschoben wird, was man ablehnt.
  Feste Regeln zuerst, Claude nur sparsam.

### 6. Hilfe bei der Arbeit

- Je nach Beruf passende Einstiege im Gespräch. Entwürfe schreibt er vor, abgeschickt wird nichts von selbst.
- Die Anbindung an das Arbeits-Tool ist ein eigenes, späteres Vorhaben.

### 7. Abschluss

`npm test`, `npm run lint`, `npm run build`, die App hell und dunkel am Handy und am PC durchgehen, dann PR,
Merge und Ausrollen.
