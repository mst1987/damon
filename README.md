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
- **Haushaltshilfer:** Aufgaben, Einkaufsliste und Essen von dort stehen mit im Plan.

Damons Gesicht zeigt den Stand: bereit, arbeitet, erinnert, geschafft, schläft.

Noch nicht dabei: Kalender, Mail und ein Sprachmodell. Die Planung folgt festen Regeln.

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
cp .env.example .env && nano .env
docker compose up -d --build
```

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
