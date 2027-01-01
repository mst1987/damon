# Damon

Persönlicher Tagesplaner für eine Person. Überblick und Start: `README.md`.

**Gerade in Arbeit:** Damon stellt sich auf seinen Menschen ein (Kostüme, Hintergründe, Fragen, Wochenplan).
Stand, Entscheidungen und die nächsten Schritte stehen in `docs/persoenlich.md`. Vor dem Weiterarbeiten lesen,
danach aktuell halten.

## Stack

Next.js 15 (App Router, Server Actions), TypeScript, das SQLite von Node (`node:sqlite`), schlichtes
CSS in `src/app/stil/`. Bewusst kein ORM und kein Tailwind: Der Server ist klein.

## Aufbau

**Regeln (rein, getestet):** `zeit.ts`, `plan.ts`, `erinnerung.ts`, `eingabe.ts`, `haushalt-daten.ts`,
`verstehen.ts` („morgen um 11 Arzt“), `artikel.ts` („6 Eier, Milch“), `gewohnheit.ts`, `vorschlag.ts`,
`karte.ts`, `ware.ts`, `zurueck.ts`, `antwort.ts`, `buehne.ts`, `symbol.ts`, `kalender.ts` (Feiertage in NRW,
Ladenschluss), `wetter-regeln.ts`, `tipps.ts` – alle in `src/lib/`.

**Was oben steht:** `dueNow` (`plan.ts`) entscheidet, ob etwas ansteht. Nur dann steht eine Aufgabe auf der
Bühne, auf der Heute-Karte und unter `jetzt` in der Claude-App. Sonst spricht Damon: `linesFor` (`tipps.ts`)
stellt Tipps, Nachfragen, Vorschläge und Ideen in ihre Reihenfolge. Haushaltsaufgaben drängen sich nicht vor.

**Mit Datenbank oder Netz:** `db.ts` (Schema, Migrationen), `aufgaben.ts`, `alltag.ts`, `haushalt.ts`
(die Schnittstelle `/api/damon/*` des Haushaltshilfers), `push.ts`, `wecker.ts` (die innere Uhr, einmal
je Minute, gestartet in `src/instrumentation.ts`), `wetter.ts` (Open-Meteo, zwischengespeichert),
`claude.ts` (der Zugang zum Modell), `heute.ts` (der Stand des Tages für alle).

- `src/lib/handeln.ts`: **jede Handlung genau einmal.** Knöpfe (`src/aktionen.ts`), Hinweise
  (`api/hinweis`), Gespräch und Claude-App rufen dieselben Funktionen auf. Jede antwortet mit einem
  `Outcome`: ein Satz für die Meldung und, wenn es geht, der Weg zurück (`Undo`).
- `src/lib/gespraech.ts`: das Gespräch mit Claude samt Werkzeugen; `ideen.ts`: die Ideen am Morgen.
  Tests rufen Claude **nie** auf (`ask` wird hineingegeben).
- `src/lib/mcp.ts` + `src/app/mcp`: Damon für die Claude-App. `zugang.ts`: OAuth dafür. Hereingelassen
  werden nur Rückwege zu Claude. Die Feldnamen von `heute` benutzt auch das Widget, nicht umbenennen;
  seine Zeilen verweisen auf `/?aufgabe=<id>`.
- `deploy.sh`: Einrichten und Aktualisieren auf dem Server.

**Oberfläche** (`src/components/`): `tun.tsx` (`Act`, der Knopf für jede Handlung) und `laeuft.ts`
(`perform`: ausführen, melden, jubeln) sind der einzige Weg, etwas auszulösen. `blatt.tsx` ist das
Blatt von unten, `tagesliste.tsx` der Tag als Kalender, `einkauf.tsx` der Einkauf. Zwei Zeichen tragen
die Listen, überall gleich: Das Bild (`zeichen.tsx`) sagt, **was** etwas ist, das Kalenderblatt links
(`kalenderblatt.tsx`) **von wann**. Aus dem Haushalt kommt, was ein kleines Haus trägt. Kulisse ohne
Auskunft gehört nicht in die Listen: Dach, Schornstein und Regalbretter gab es und sind wieder draußen. `sprechblase.tsx` ist Damons große Blase, `vorschlaege.tsx` ihr Inhalt, `reden.ts`
verbindet sie mit der Figur.

## Zeichenstil

Alles Gezeichnete sieht aus wie ein Anime-Bild: **Tuschekontur (`INK`), eine Grundfarbe, ein harter
Schatten, ein Glanzlicht, keine Verläufe.** Der Hintergrund (`szene.tsx`) ist gemalt und hat keine Tusche.
Er steht in Ebenen (`--tiefe`), die sich beim Neigen und Scrollen gegeneinander verschieben.

Damon gibt es zweimal, und beide müssen zusammenpassen:

- **Der Körper** (`src/figur3d/`, eigenes kleines WebGL2 ohne Bibliothek, erst bei Bedarf geladen):
  `koerper.ts` baut die Teile, `haltung.ts` sagt, wie er zu Stimmung und Nummer stehen **will**, `bewegung.ts`
  bringt ihn dorthin, `zeichnen.ts` malt mit harter Schattenkante und Tusche, `gesicht.ts` zeichnet den Schirm,
  `leben.ts` hält alles am Laufen: **eine** Leinwand für die ganze App, sie wandert von Seite zu Seite. Maße sind
  die der Zeichnung, der Boden ist y = 0. Alles ausser `zeichnen.ts` und `leben.ts` ist rein und getestet.
- **Er bewegt sich wie ein Körper, nicht wie ein Drehteller** (`bewegung.ts`): Erst die Augen, dann der Kopf,
  dann Schultern und Becken. Ein Fuss, der steht, rutscht nie; es hebt immer nur einer ab, und der Körper kommt
  nur so weit, wie die Füsse mitgehen. Sprünge folgen der Schwerkraft (`leapAt`): in die Knie, abheben, abfedern.
  Wer eine Nummer schreibt, gibt deshalb nur Ziele an (`yaw`, `z`, Hände) und keine Schritte. Die Tests prüfen
  das, auch dass keine Hand im Kopf steckt und kein Bein zu kurz ist.
- **Was er anhat und in der Hand hält:** `components/kleider.ts` ist der Kleiderschrank (reine Daten), `figur3d/kleider.ts`
  näht, `figur3d/requisiten.ts` baut die Dinge. Ansehen unter `/werkstatt` (nur mit `npm run dev`).
- **Hände zuerst:** Der Daumen sitzt neben dem Zeigefinger, der Unterarm dreht sich nur so weit wie in echt (`handTurn`),
  Knöpfe und Seiten zeigen zu ihm. In Taschen geht es nur durch den Eingriff (`HOME`), Grosses kommt aus einem Wölkchen
  (`PUFFS`). `anatomie.test.ts` prüft jede Nummer auf beiden Bühnenseiten; ansehen muss man sie trotzdem.
- **Die Zeichnung** (`damon.tsx`, `figur.css`, `nummern.css`): das Bild bis zum Laden, ohne WebGL und bei
  „weniger Bewegung“. Ausrufezeichen, Noten und Strahlen kommen immer von hier. Die Klasse aussen nennt die
  Stimmung, `figur.css` stellt die Gelenke. **Haltung aussen, Bewegung innen (`.takt`)**: Chrome vergisst bei
  SVG die Haltung, solange am selben Element eine `transform`-Bewegung läuft.
- `kopf.ts`: Umrisse und Farben von Damons Kopf für beide, Logo und App-Symbol. Wer sie ändert, ruft
  danach `node scripts/symbole.mjs` auf (zeichnet die Symbole und gibt ihnen im Manifest eine neue Adresse,
  sonst behält Chrome auf dem Startbildschirm das alte). Die Hörner sind kurz und glatt, **aussen gehen sie gerade nach oben**,
  nur innen laufen sie im Bogen aus (am Körper: `horn()` in `koerper.ts`).
- Eine neue Nummer braucht ihren Namen und ihre Dauer in `nummern.ts`, ihre Haltung in `TRICKS`
  (`haltung.ts`), etwas Ähnliches in `nummern.css` und einen Platz in `IDLE` (`figur.tsx`).
- Wie das Licht der Tageszeit auf ihn fällt, steht an der Bühne: `--luft`, `--saum`, `--saumkraft`.
- `waren.ts`: die Waren, `aufgabenbilder.ts`: die Bilder der Aufgaben, `bilder.ts`: die neben den Tipps;
  Kontur und Schatten setzt `ware.tsx`. Ein neues Aufgabenbild braucht seine Wörter und seine Farbe in
  `lib/symbol.ts`.
- `icon.tsx`: der Zeichensatz der Oberfläche, feiner Strich, höchstens eine gefüllte Stelle.
- Farben stehen als `light-dark()` in `grund.css`. Bewegung geht in die Tiefe: Karten klappen, Münzen
  und die Sprechblase drehen sich (mit Schwung, und was sich wegdreht, wird dunkler), Blätter reissen nach vorn ab (`perspective`). Bewegt werden nur
  `transform` und `opacity`, dazu die Höhe einer Zeile, die geht; Langsames im Hintergrund läuft in
  Stufen (`steps`), das schont den Akku.
- Klassennamen gelten überall. `tag`, `heute`, `woche`, `tage`, `nacht` sind vergeben: Wie alt etwas ist,
  steht deshalb in `data-alter`.

## Regeln

- UI-Texte, Kommentare und Commits auf Deutsch mit echten Umlauten, Bezeichner auf Englisch.
- Damon spricht in der Ich-Form und duzt. Kurz, ohne Vorwurf.
- **Jede Seite und jede Server Action beginnt mit `requireLogin()`** (bei Aktionen über `act()`), ausser
  `login`/`logout`. Die Middleware ist nur Komfort. Eigene Routen prüfen mit `checkOwnRequest`.
- Tage und Uhrzeiten sind Text in Ortszeit (`"2027-01-07"`, `"14:30"`), nie `Date`.
- Schema-Änderungen ans Ende von `MIGRATIONS`, bestehende Einträge nie ändern.
- Was von aussen kommt, wird geprüft, bevor es in den Plan geht.
- Geld ausgeben, Nachrichten senden, Löschen: Damon fragt immer erst.
- Wer etwas verschwinden lässt, gibt `Act` `leaves` mit, sonst sieht man den Abgang nicht.
- Neue Logik bringt Tests mit. Vor dem Push: `npm test`, `npm run lint`, `npm run build`.
