# Damon

Persönlicher Tagesplaner für eine Person. Überblick und Start: `README.md`.

## Stack

Next.js 15 (App Router, Server Actions), TypeScript, das SQLite von Node (`node:sqlite`), schlichtes
CSS in `src/app/stil/`. Bewusst kein ORM und kein Tailwind: Der Server ist klein.

## Aufbau

**Regeln (rein, getestet):** `zeit.ts`, `plan.ts`, `erinnerung.ts`, `eingabe.ts`, `haushalt-daten.ts`,
`verstehen.ts` („morgen um 11 Arzt“), `artikel.ts` („6 Eier, Milch“), `gewohnheit.ts`, `vorschlag.ts`,
`karte.ts`, `ware.ts`, `zurueck.ts`, `antwort.ts`, `buehne.ts`, `symbol.ts`, `kalender.ts` (Feiertage in NRW,
Ladenschluss), `wetter-regeln.ts`, `tipps.ts`, `raeume.ts` – alle in `src/lib/`.

**Was oben steht:** `dueNow` (`plan.ts`) entscheidet, ob etwas ansteht. Nur dann steht eine Aufgabe auf der
Bühne, auf der Heute-Karte und unter `jetzt` in der Claude-App. Sonst spricht Damon: `linesFor` (`tipps.ts`)
stellt Tipps, Nachfragen, Vorschläge und Ideen in ihre Reihenfolge. Haushaltsaufgaben drängen sich nicht vor.

**Mit Datenbank oder Netz:** `db.ts` (Schema, Migrationen), `aufgaben.ts`, `alltag.ts`, `haushalt.ts`
(die Schnittstelle `/api/damon/*` des Haushaltshilfers), `push.ts`, `wecker.ts` (die innere Uhr, einmal
je Minute, gestartet in `src/instrumentation.ts`), `wetter.ts` (Open-Meteo, zwischengespeichert),
`nachrichten.ts` (die Zeitung auf der Couch: Tagesschau und WDR, auch zwischengespeichert, Texte unverändert),
`claude.ts` (der Zugang zum Modell), `heute.ts` (der Stand des Tages für alle).

- `src/lib/handeln.ts`: **jede Handlung genau einmal.** Knöpfe (`src/aktionen.ts`), Hinweise
  (`api/hinweis`), Gespräch und Claude-App rufen dieselben Funktionen auf. Jede antwortet mit einem
  `Outcome`: ein Satz für die Meldung und, wenn es geht, der Weg zurück (`Undo`).
- **Die Startseite ist Damons Wohnung** (`src/app/page.tsx`), ohne Leiste; der Tag als Liste steht unter `/liste`.
  Zwischen App und Zeichnung (`src/wohnung/`) liegt ein Vertrag, `src/wohnung/vertrag.ts`, und keine Seite kennt
  die andere: `lib/wohnung.ts` macht aus `loadToday()` den Stand (Zettel, Wochentafel, Damons Sätze samt
  Antworten), `lib/auftrag.ts` prüft jeden Aufruf und gibt ihn an `handeln.ts` weiter, `components/wohnung.tsx`
  lädt die Zeichnung und verbindet beides. Meldungen gibt es dort keine, Damon sagt selbst, was war. „remove“
  antwortet erst mit einer Rückfrage, gelöscht wird mit ihrem „Ja“ (`sure`).
- `src/lib/gespraech.ts`: das Gespräch mit Claude samt Werkzeugen; `ideen.ts`: die Ideen am Morgen.
  Tests rufen Claude **nie** auf (`ask` wird hineingegeben).
- `src/lib/mcp.ts` + `src/app/mcp`: Damon für die Claude-App. `zugang.ts`: OAuth dafür. Hereingelassen
  werden nur Rückwege zu Claude. Die Feldnamen von `heute` benutzt auch das Widget, nicht umbenennen;
  seine Zeilen verweisen auf `/?aufgabe=<id>`, Hinweise auch: Der Zettel liegt dann in der Wohnung vorn.
  `/?zimmer=kueche|heute|arbeit|gaming` öffnet ein Zimmer.
- `deploy.sh`: Einrichten und Aktualisieren auf dem Server.
- Zum Ausprobieren ohne echten Haushalt: `scripts/haushalt-probe.mjs` spielt den Haushaltshilfer,
  `scripts/probe-daten.mjs` füllt eine Testdatenbank. Den echten Haushaltshilfer dafür nie benutzen.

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
- **Die Zeichnung** (`damon.tsx`, `figur.css`, `nummern.css`): das Bild bis zum Laden, ohne WebGL und bei
  „weniger Bewegung“. Ausrufezeichen, Noten und Strahlen kommen immer von hier. Die Klasse aussen nennt die
  Stimmung, `figur.css` stellt die Gelenke. **Haltung aussen, Bewegung innen (`.takt`)**: Chrome vergisst bei
  SVG die Haltung, solange am selben Element eine `transform`-Bewegung läuft.
- `kopf.ts`: Umrisse und Farben von Damons Kopf für beide, Logo und App-Symbol. Wer sie ändert, ruft
  danach `node scripts/symbole.mjs` auf (zeichnet die Symbole und gibt ihnen im Manifest eine neue Adresse,
  sonst behält Chrome auf dem Startbildschirm das alte). Die Hörner sind klein und glatt, sitzen mit klarem Fuss oben auf
  dem Gehäuse, lehnen sich nach aussen und biegen sich zur Spitze wieder auf (am Körper: `horn()` in `koerper.ts`).
- **Augen und Hände bleiben immer dieselben.** Die Augen sind `>` und Cursor, zu gehen sie nur beim Blinzeln, Gähnen, Niesen
  und Schlafen; die Stimmung sagen Mund, Braue und Haltung. Die Hand ist eine einzige Form (`hand.ts`), nur die Finger
  beugen sich. Einen Zahn hat er nicht. Die Ärmel gehen aussen am Pulli entlang (`sleeveLine`), in die Bauchtasche kommt
  die Hand nur durch den Eingriff (`throughPocket`).
- **Was er mit den Händen tut** (sitzen, liegen, malen, giessen, tippen, lesen), steht in `taetigkeit.ts`: reine Haltungen,
  die sagen, wo Hände, Blick und Dinge sind. Die Wohnung ruft sie auf und stellt ihn so hin, dass das Ziel in Reichweite ist.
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

### Die Wohnung (`src/wohnung/`)

Eine Leinwand, WebGL2 ohne Bibliothek, Bild für Bild. `wohnung.ts` führt alles zusammen; alles ausser `wohnung.ts`, `welt.ts`
und `rede.ts` ist rein oder malt nur auf Papier.

- **Der Raum:** `moebel.ts` baut Zimmer und Dinge in Damons Massen (er ist gut 200 hoch, 100 davon sind eine Einheit der Welt),
  `welt.ts` zeichnet sie und kennt die Farben jeder Uhrzeit (`paletteAt`), `kamera.ts` die zwei Plätze: **im Raum** und **bei Damon**.
  Rot gehört ihm. Was man antippen kann, steht in `dinge.ts`, die Tafeln (Einkauf, Kalender, Woche, Schirm, Zeitung) in `tafeln.ts`.
- **Nichts flackert, und es läuft rund:** Der Raum wird nur neu gemalt, wenn sich etwas an ihm ändert; `guete.ts` sagt, wann und wie fein. Unterwegs malt eine
  leichte Fläche, im Stand eine scharfe, dazwischen wird einmal weich geblendet. Deshalb muss die Kamera am Ende **wirklich still** stehen (`trail`, `loose`
  in `kamera.ts`), und das Licht rückt in Stufen. Gemalt wird nur, was im Bild ist (`sicht.ts`); die Schatten am Boden stehen auf einer Karte je Zimmer.
  Über der laufenden Zeichnung nie CSS-Filter: Sie werden in jedem Bild neu gerechnet. Ränder malt `rimmed` (`bilder.ts`) fest hinein.
- **Damon darin:** `bewohner.ts` kennt seine Plätze (`SPOTS`), `wege.ts` den Weg um Möbel und Wände, `tagesablauf.ts` entscheidet,
  was er als Nächstes tut. Er bleibt **lange** bei einer Sache; das Bild auf der Staffelei (`gemaelde.ts`) wächst auch weiter,
  wenn die App zu ist (`merken.ts`). Ein neuer Platz braucht freien Weg; der Test geht alle ab.
- **Die Zettel:** `bogen.ts` malt sie, `haengen.ts` hängt sie auf, `stapel.ts` ordnet sie, `gesten.ts` liest die Finger.
  Was man antippt, ist sofort zu sehen (`vorgriff.ts`), auch wenn der Server noch arbeitet.
- **Was er sagt:** `worte.ts` die Sätze und Antworten, `rede.ts` die Sprechblase. Mit Knopf darin bleibt sie stehen, auch wenn er geht.
- Nie vor seinem Gesicht: Pinsel, Hände, Dinge, Sprechblase. Die Schrift oben richtet sich nach der Helligkeit der Decke.
- Im Entwicklungsmodus liegt alles unter `window.probe` (Uhrzeit stellen, Damon an einen Platz setzen, Zeit anhalten).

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
