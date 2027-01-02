# Damon

Dein persönlicher Agent für den Tag. Der Name ist ein Daemon ohne e: ein Prozess, der im
Hintergrund läuft und seine Arbeit macht.

## Was er kann

- **Die Wohnung:** Die Startseite ist gezeichnet, und Damon wohnt darin. Sechs Zimmer: Küche (Einkauf, Haushalt und
  Essensplan), Heute (der Tag), Arbeit (Damon führt durch den Arbeitstag, Claude sieht ihn nie), Projekte (Tickets für eigene Apps),
  Post (Briefe aus dem Postfach), Hobby (Spiele, Sport und mehr). Er sagt, was ansteht, legt die Zettel zurecht,
  hakt ab und liest auf der Couch die Nachrichten vor. Kann ein Gerät das nicht zeichnen, führt er zur Liste.
- **Heute als Liste** (`/liste`): Oben steht nur, was wirklich ansteht: etwas mit Uhrzeit, von einer Viertelstunde vorher bis
  zwei Stunden danach. Sonst sagt Damon einen Tipp für den Tag (Wetter, Feiertage und Ladenschluss, das
  Nächste mit Uhrzeit, Essen) oder macht einen Vorschlag; wischen oder antippen blättert weiter. Darunter
  der ganze Tag: abhaken, aufschieben, auf morgen legen, streichen. Alles lässt sich zurücknehmen.
- **Haushalt:** Was im Haushaltshilfer offen ist, steht mit im Plan und trägt ein kleines Haus. Links
  sagt ein Kalenderblatt, von welchem Tag etwas ist; je länger es liegt, desto röter.
- **Einkauf:** die gemeinsame Liste als Kacheln, sortiert wie der Weg durch den Laden. Antippen legt in
  den Wagen, unter „Bearbeiten“ nimmt es weg. „Milch, 6 Eier, 500 g Hack“ versteht er in einem Rutsch.
- **Feierabend:** Was offen blieb, wird Karte für Karte entschieden: erledigt, morgen, nächste Woche
  oder streichen.
- **Routinen:** erscheinen an den gewählten Wochentagen von selbst im Plan.
- **Hinweise aufs Handy:** morgens der Plan, zur Uhrzeit die Aufgabe, nach 30 Minuten noch einmal,
  abends der Abschluss. Dazu die stille **Heute-Karte** mit dem, was ansteht, oder dem Tipp für den Tag.
  Abhaken geht direkt am Hinweis (Android und PC).
- **Vorschläge und Ideen:** Feste Regeln fragen etwa nach einer Uhrzeit für Liegengebliebenes. Einmal
  am Morgen sieht Claude die letzten drei Wochen an und schlägt höchstens drei Dinge vor.
- **Gespräch:** „Plane meinen Samstag“, „Nimm die Eier von der Liste“, „Hilf mir beim Bad“. Er trägt
  ein, streicht, sucht im Netz und schreibt fertige Texte zum Kopieren.
- **Claude-App:** Damon lässt sich dort als eigener Konnektor verbinden, siehe unten.

Damons Gesicht zeigt den Stand: bereit, arbeitet, ruft, jubelt, schläft. Ist nichts los, sucht er
sich etwas zu tun. In der Liste steht er auf der Tageslinie, wo es gerade ist; der Himmel über
Köln folgt der Uhrzeit. Er hat einen Körper in 3D: Neigt man das Handy, sieht man ihn und die Stadt
dahinter ein Stück von der Seite. Ohne WebGL oder mit „weniger Bewegung“ bleibt er gezeichnet.

Das Wetter kommt von [Open-Meteo](https://open-meteo.com/) (CC BY 4.0), voreingestellt für Köln. Ein anderer
Ort steht in `WETTER_ORT`.

Die Nachrichten kommen aus den öffentlichen Feeds von [tagesschau.de](https://www.tagesschau.de/infoservices/rssfeeds)
und [WDR](https://www1.wdr.de/) (Rheinland), höchstens alle 15 Minuten, im Wortlaut und mit Verweis auf die Meldung.
Gefragt wird vom Server aus, ohne Angaben zu dir.

Noch nicht dabei: ein fremder Kalender. Die Tickets der Projekte gehen noch nirgends hin, das ist bisher nachgestellt.

## Starten

Braucht Node 22.18 oder neuer.

```bash
npm install
cp .env.example .env     # DAMON_PASSWORT und AUTH_SECRET setzen
npm run dev              # http://localhost:3200
```

| Befehl                     | Zweck                                   |
| -------------------------- | --------------------------------------- |
| `npm test`                 | Tests                                   |
| `npm run lint`             | ESLint                                  |
| `npm run typecheck`        | Typprüfung                              |
| `npm run build`            | Produktions-Build                       |
| `node scripts/symbole.mjs` | App-Symbole neu zeichnen                |

Zum Ausprobieren ohne echten Haushalt und ohne echte Daten:

```bash
# in der .env: DATEN_ORDNER=./daten/probe, HAUSHALT_URL=http://127.0.0.1:3212, HAUSHALT_SECRET=probe
node --conditions=react-server scripts/probe-daten.mjs   # Aufgaben, Routinen und Gewohnheiten, erfunden
node scripts/haushalt-probe.mjs                          # spielt den Haushaltshilfer, vergisst beim Beenden alles
```

## Claude

Gespräch und Ideen brauchen einen eigenen Schlüssel aus der Claude Console (`ANTHROPIC_API_KEY`),
am besten mit einem monatlichen Limit. Ohne ihn geht alles andere trotzdem. Kosten entstehen nur bei
Nachrichten (höchstens 100 am Tag) und bei den Ideen (einmal am Morgen, abschaltbar unter „Mehr“).

**Damon in der Claude-App:** auf [claude.ai/customize/connectors](https://claude.ai/customize/connectors)
einen eigenen Konnektor mit der Adresse `https://<deine-domain>/mcp` hinzufügen, bei Damon anmelden und
den Zugang erlauben.
Danach kennt auch Claude deinen Tag, und ein Widget für den Startbildschirm kann ihn lesen. Unter
„Mehr“ lässt sich der Zugang wieder entziehen.

## Auf dem Server

```bash
git clone https://github.com/mst1987/damon /opt/damon && cd /opt/damon
DOMAIN=damon.example.org DAMON_PASSWORT='…' ./deploy.sh
```

Das Skript erzeugt alle Schlüssel, sichert die Datenbank, baut, startet und richtet Nginx samt
Zertifikat ein. Zum Aktualisieren: `git pull && DOMAIN=… ./deploy.sh`.

Das geht auch von selbst nach jedem Merge, sobald Prüfung und Image grün sind. Einzutragen bei
GitHub unter Settings → Secrets and variables → Actions:

| Art | Name | Inhalt |
| --- | --- | --- |
| Secret | `DEPLOY_HOST`, `DEPLOY_USER` | Adresse des Servers und wer sich dort anmeldet |
| Secret | `DEPLOY_SSH_KEY` | privater SSH-Schlüssel, am besten ein eigener nur hierfür |
| Secret | `DEPLOY_PORT` | nur wenn es nicht 22 ist |
| Variable | `DEPLOY_DOMAIN` | die Adresse von Damon, wie oben bei `DOMAIN` |
| Variable | `DEPLOY_ORDNER` | nur wenn es nicht `/opt/damon` ist |
| Variable | `DEPLOY_AN` | `1` schaltet es ein, alles andere aus |

Damon lauscht nur auf `127.0.0.1:3200`. Davor gehört ein Proxy mit **HTTPS**: Ohne gibt es im
Browser keine Hinweise, und das Passwort ginge im Klartext über die Leitung. Der Proxy muss
`Host` und `X-Forwarded-Proto` durchreichen: Ohne `Host` lehnt Next.js die Formulare ab, und ohne
das Protokoll findet die Claude-App ihren Weg nicht.

Die Daten liegen im Volume `daten` in einer SQLite-Datei. Sicherung im laufenden Betrieb:

```bash
docker compose exec damon node -e "new (process.getBuiltinModule('node:sqlite').DatabaseSync)('/daten/damon.db').exec(\"VACUUM INTO '/daten/sicherung.db'\")"
docker compose cp damon:/daten/sicherung.db "./damon-$(date +%F).db"
docker compose exec damon rm /daten/sicherung.db
```

Ein neues `DAMON_PASSWORT` meldet nach dem Neustart alle Geräte ab.
