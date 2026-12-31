# Damon

Dein persönlicher Agent für den Tag. Der Name ist ein Daemon ohne e: ein Prozess, der im
Hintergrund läuft und seine Arbeit macht.

## Was er kann

- **Heute:** zeigt die eine Aufgabe, die jetzt dran ist, dazu den ganzen Tag. Abhaken, um 15
  Minuten aufschieben, auf morgen legen.
- **Tagesabschluss:** Was offen blieb, wird entschieden: morgen, nächste Woche oder streichen.
- **Routinen:** erscheinen an den gewählten Wochentagen von selbst im Plan.
- **Hinweise aufs Handy:** morgens der Plan, zur Uhrzeit die Aufgabe, nach 30 Minuten noch
  einmal, abends der Abschluss. Danach ist Ruhe.
- **Haushaltshilfer:** Aufgaben, Einkaufsliste und Essen von dort stehen mit im Plan. Damon
  erinnert daran und hakt dort ab, auch direkt aus dem Hinweis heraus (Android und PC).
- **Vorschläge:** Damon fragt von sich aus, etwa nach einer Uhrzeit für Liegengebliebenes, einem
  Einkauf bei voller Liste oder einer Routine für das, was sich wiederholt.
- **Chat:** „Plane meinen Samstag“. Läuft mit Claude und braucht einen eigenen API-Schlüssel.

Damons Gesicht zeigt den Stand: bereit, arbeitet, erinnert, geschafft, schläft. Auf der Startseite
steht er auf der Tageslinie, wo es gerade ist; der Himmel folgt der Uhrzeit.

Noch nicht dabei: Kalender und Mail. Erinnerungen und Vorschläge folgen festen Regeln, nur der Chat
nutzt ein Sprachmodell.

## Starten

Braucht Node 22.13 oder neuer.

```bash
npm install
cp .env.example .env     # DAMON_PASSWORT und AUTH_SECRET setzen
npm run dev              # http://localhost:3200
```

| Befehl              | Zweck                   |
| ------------------- | ----------------------- |
| `npm test`          | Tests                   |
| `npm run lint`      | ESLint                  |
| `npm run typecheck` | Typprüfung              |
| `npm run build`     | Produktions-Build       |

## Auf dem Server

```bash
git clone https://github.com/mst1987/damon /opt/damon && cd /opt/damon
DOMAIN=damon.example.org DAMON_PASSWORT='…' ./deploy.sh
```

Das Skript erzeugt alle Schlüssel, sichert die Datenbank, baut, startet und richtet Nginx samt
Zertifikat ein. Zum Aktualisieren: `git pull && DOMAIN=… ./deploy.sh`.

Damon lauscht nur auf `127.0.0.1:3200`. Davor gehört ein Proxy mit **HTTPS**: Ohne gibt es im
Browser keine Hinweise, und das Passwort ginge im Klartext über die Leitung. Der Proxy muss
`Host` durchreichen, sonst lehnt Next.js die Formulare ab.

Die Daten liegen im Volume `daten` in einer SQLite-Datei. Sicherung im laufenden Betrieb:

```bash
docker compose exec damon node -e "new (process.getBuiltinModule('node:sqlite').DatabaseSync)('/daten/damon.db').exec(\"VACUUM INTO '/daten/sicherung.db'\")"
docker compose cp damon:/daten/sicherung.db "./damon-$(date +%F).db"
docker compose exec damon rm /daten/sicherung.db
```

Ein neues `DAMON_PASSWORT` meldet nach dem Neustart alle Geräte ab.
