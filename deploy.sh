#!/usr/bin/env bash
# Bringt Damon auf den Server und hält ihn dort aktuell. Beliebig oft aufrufbar.
#
#   DOMAIN=damon.example.org HAUSHALT_ORDNER=/opt/haushalt ./deploy.sh
#
# Alles ist optional. DAMON_PASSWORT und ANTHROPIC_API_KEY übernimmt das Skript aus
# der Umgebung in die .env, wenn sie gesetzt sind. Geheimnisse gibt es nie aus.
set -euo pipefail
cd "$(dirname "$0")"
umask 077

has() { grep -qE "^$1=.+" .env; }
# In einfachen Anführungszeichen, sonst liest Compose ein $ im Passwort als Variable.
put() {
  case "$2" in *"'"* | *$'\n'*) echo "❌ $1 darf kein ' und keinen Zeilenumbruch enthalten."; exit 1 ;; esac
  grep -vE "^$1=" .env > .env.neu || true
  printf "%s='%s'\n" "$1" "$2" >> .env.neu
  mv .env.neu .env
}

touch .env
has AUTH_SECRET || put AUTH_SECRET "$(openssl rand -hex 32)"
if [ -n "${DAMON_PASSWORT:-}" ]; then
  put DAMON_PASSWORT "$DAMON_PASSWORT"; echo "🔑 Passwort übernommen."
elif ! has DAMON_PASSWORT; then
  put DAMON_PASSWORT "$(openssl rand -hex 24)"
  echo "🔒 Noch kein Passwort: Bis eins gesetzt ist, kommt niemand hinein."
fi
if [ -n "${ANTHROPIC_API_KEY:-}" ]; then put ANTHROPIC_API_KEY "$ANTHROPIC_API_KEY"; echo "🔑 Claude-Schlüssel übernommen."; fi

# Compose zieht die Umgebung der .env vor, auch wenn sie dort leer ist.
unset DAMON_PASSWORT ANTHROPIC_API_KEY

if ! has VAPID_PRIVATE_KEY; then
  PAAR="$(docker run --rm node:22-alpine node -e '
    const { privateKey } = crypto.generateKeyPairSync("ec", { namedCurve: "prime256v1" });
    const { x, y, d } = privateKey.export({ format: "jwk" });
    const raw = Buffer.concat([Buffer.from([4]), Buffer.from(x, "base64url"), Buffer.from(y, "base64url")]);
    console.log(raw.toString("base64url"), d);')"
  put VAPID_PUBLIC_KEY "${PAAR% *}"
  put VAPID_PRIVATE_KEY "${PAAR#* }"
fi
[ -z "${DOMAIN:-}" ] || put VAPID_SUBJECT "https://$DOMAIN"

# Den Schlüssel des Haushaltshilfers vom selben Server übernehmen.
if [ -n "${HAUSHALT_ORDNER:-}" ] && [ -n "${HAUSHALT_URL:-}" ]; then
  SCHLUESSEL="$(sed -nE 's/^DAMON_SECRET="?([^"]+)"?$/\1/p' "$HAUSHALT_ORDNER/.env" | tail -1)"
  if [ -n "$SCHLUESSEL" ]; then
    put HAUSHALT_URL "$HAUSHALT_URL"; put HAUSHALT_SECRET "$SCHLUESSEL"; echo "🔗 Haushaltshilfer verbunden."
  else
    echo "⚠️  Im Haushaltshilfer ist kein DAMON_SECRET gesetzt."
  fi
fi

if docker compose ps --status running --quiet damon 2>/dev/null | grep -q .; then
  mkdir -p backups
  docker compose exec -T damon node -e \
    "require('fs').rmSync('/daten/sicherung.db',{force:true});new (process.getBuiltinModule('node:sqlite').DatabaseSync)('/daten/damon.db').exec(\"VACUUM INTO '/daten/sicherung.db'\")" 2>/dev/null
  docker compose cp damon:/daten/sicherung.db "backups/damon-$(date -u +%Y%m%d-%H%M%S).db" 2>/dev/null
  docker compose exec -T damon rm /daten/sicherung.db
  ls -1t backups/damon-*.db | tail -n +21 | xargs -r rm --
  echo "💾 Datenbank gesichert."
fi

docker compose up -d --build --wait --wait-timeout 120
docker image prune -f > /dev/null

if [ -n "${DOMAIN:-}" ]; then
  SEITE="/etc/nginx/sites-available/damon"
  if [ ! -e "$SEITE" ]; then
    umask 022
    cat > "$SEITE" <<NGINX
server {
    listen 80;
    listen [::]:80;
    server_name $DOMAIN;
    location / {
        proxy_pass http://127.0.0.1:3200;
        proxy_http_version 1.1;
        proxy_set_header Host              \$host;
        proxy_set_header X-Real-IP         \$remote_addr;
        proxy_set_header X-Forwarded-For   \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_read_timeout 300s;
    }
}
NGINX
    ln -s "$SEITE" /etc/nginx/sites-enabled/damon
    # Eine kaputte Seite träfe alle anderen auf diesem Server mit.
    if ! nginx -t 2>&1; then
      rm -f /etc/nginx/sites-enabled/damon "$SEITE"
      echo "❌ Nginx lehnt die Seite ab, sie ist wieder entfernt."; exit 1
    fi
    systemctl reload nginx
    echo "🌐 Nginx kennt $DOMAIN."
  fi
  if [ -d "/etc/letsencrypt/live/$DOMAIN" ]; then
    echo "🔐 Zertifikat vorhanden."
  elif getent hosts "$DOMAIN" > /dev/null; then
    certbot --nginx -d "$DOMAIN" --non-interactive --agree-tos --redirect
  else
    echo "⏳ $DOMAIN zeigt noch auf keinen Server. Sobald der DNS-Eintrag steht, noch einmal starten."
  fi
fi

free -m | head -2
echo "✅ Damon läuft."
