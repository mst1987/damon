# Damon

Persönlicher Tagesplaner für eine Person. Überblick und Start: `README.md`.

## Stack

Next.js 15 (App Router, Server Actions), TypeScript, das SQLite von Node (`node:sqlite`), schlichtes
CSS in `src/app/globals.css`. Bewusst kein ORM und kein Tailwind: Der Server ist klein.

## Aufbau

- `src/lib/zeit.ts`, `plan.ts`, `erinnerung.ts`, `eingabe.ts`, `haushalt-daten.ts`: reine Regeln, getestet
- `src/lib/aufgaben.ts`: alles, was die Datenbank anfasst; `db.ts`: Schema und Migrationen
- `src/lib/wecker.ts`: die innere Uhr (einmal je Minute, gestartet in `src/instrumentation.ts`)
- `src/lib/haushalt.ts`: die Schnittstelle `/api/damon/*` des Haushaltshilfers
- `src/lib/vorschlag.ts`: was Damon von sich aus vorschlägt (rein, getestet)
- `src/lib/handeln.ts`: abhaken, verschieben, annehmen; für App **und** Hinweis-Knöpfe (`api/hinweis`)
- `src/lib/gespraech.ts`: der Chat mit Claude samt Werkzeugen. Tests rufen Claude **nie** auf (`ask`)
- `deploy.sh`: Einrichten und Aktualisieren auf dem Server
- `src/aktionen.ts`: alle Server Actions
- `src/components/buehne.tsx` + `src/lib/buehne.ts`: Himmel, Tageslinie, Damons Platz darauf
- `src/components/icon.tsx`: der eigene Zeichensatz; welches Zeichen zu welcher Aufgabe passt, sagt
  `src/lib/symbol.ts`. Neue Zeichen: ein Strich, dazu genau eine gefüllte Stelle in Glut
- `src/components/damon.tsx`: die Figur; welche Teile sie zeigt, steuert die Klasse in `globals.css`

## Regeln

- UI-Texte, Kommentare und Commits auf Deutsch mit echten Umlauten, Bezeichner auf Englisch.
- Damon spricht in der Ich-Form und duzt. Kurz, ohne Vorwurf.
- **Jede Seite und jede Server Action beginnt mit `requireLogin()`**, ausser `login`/`logout`. Die
  Middleware ist nur Komfort.
- Tage und Uhrzeiten sind Text in Ortszeit (`"2027-01-07"`, `"14:30"`), nie `Date`.
- Schema-Änderungen ans Ende von `MIGRATIONS`, bestehende Einträge nie ändern.
- Was von aussen kommt, wird geprüft, bevor es in den Plan geht.
- Geld ausgeben, Nachrichten senden, Löschen: Damon fragt immer erst.
- Neue Logik bringt Tests mit. Vor dem Push: `npm test`, `npm run lint`, `npm run build`.
