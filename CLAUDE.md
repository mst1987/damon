# Damon

Persönlicher Tagesplaner für eine Person. Überblick und Start: `README.md`.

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
  werden nur Rückwege zu Claude. Die Feldnamen von `heute` benutzt auch das Widget, nicht umbenennen.
- `deploy.sh`: Einrichten und Aktualisieren auf dem Server.

**Oberfläche** (`src/components/`): `tun.tsx` (`Act`, der Knopf für jede Handlung) und `laeuft.ts`
(`perform`: ausführen, melden, jubeln) sind der einzige Weg, etwas auszulösen. `blatt.tsx` ist das
Blatt von unten, `kalenderblatt.tsx` der Tag, an dem etwas dran war, `tagesliste.tsx` die Zeilen,
`regal.tsx` der Einkauf. `sprechblase.tsx` ist Damons große Blase, `vorschlaege.tsx` ihr Inhalt, `reden.ts`
verbindet sie mit der Figur.

## Zeichenstil

Alles Gezeichnete sieht aus wie ein Anime-Bild: **Tuschekontur (`INK`), eine Grundfarbe, ein harter
Schatten, ein Glanzlicht, keine Verläufe.** Der Hintergrund (`szene.tsx`) ist gemalt und hat keine Tusche.

- **Zwei Figuren** zur Wahl unter „Mehr“: Damon (`damon.tsx`) und die Ameise (`ameise.tsx`). Beide nehmen `mood` und
  `trick`, gewählt wird mit `Body` (`figur.tsx`); welche es ist, sagt `useFigure()` (`haut.tsx`), gespeichert wird
  sie in `lib/figur.ts`. Gemeinsame Striche stehen in `tusche.tsx`.
- `kopf.ts`: Umrisse und Farben beider Köpfe für Figur, Logo und App-Symbol. Wer sie ändert, ruft
  danach `node scripts/symbole.mjs` auf. Damons Hörner bleiben kurz und glatt.
- **Die Ameise ist ein Tier, keine Technik:** Kopf, Brust, Hinterleib, sechs Beine, geknickte Fühler, Knopfaugen. Keine
  Kleidung, kein Schirm. Auf vier Beinen steht sie, links hält sie immer den Zauberstab – **neben** dem Kopf, nie davor.
  Breite Streifen am Hinterleib machen sie zur Biene, deshalb feine Nähte. Ihre Gelenke stehen in `ameise.css`.
- `damon.tsx`: Damon. Die Klasse aussen nennt die Stimmung, `figur.css` stellt die Gelenke. **Haltung
  aussen, Bewegung innen (`.takt`)**: Chrome vergisst bei SVG die Haltung, solange am selben Element
  eine `transform`-Bewegung läuft. Der Oberarm liegt hinter dem Pulli, der Unterarm davor.
- `nummern.css` + `figur.tsx`: was er im Leerlauf und beim Antippen tut. Eine neue Nummer braucht ihren
  Namen in `Trick`, ihre Dauer in `LENGTH` und einen Platz in `IDLE` oder, je Figur,
  in `READY`. Was den ganzen Körper bewegt (`.all`), gilt für beide.
- `waren.ts`: die Waren im Regal, `bilder.ts`: die Bilder neben den Tipps; Kontur und Schatten setzt `ware.tsx`.
- `icon.tsx`: der Zeichensatz der Oberfläche, feiner Strich, höchstens eine gefüllte Stelle.
- Farben stehen als `light-dark()` in `grund.css`. Bewegt werden nur `transform` und `opacity`; Langsames
  im Hintergrund läuft in Stufen (`steps`), das schont den Akku.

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
