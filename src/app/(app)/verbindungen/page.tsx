import type { Metadata } from "next";
import { headers } from "next/headers";
import NextLink from "next/link";

import { freshIdeas, logout, revokeAccess } from "@/aktionen";
import { Icon, type IconName } from "@/components/icon";
import { Install } from "@/components/installieren";
import { CopyField } from "@/components/kopieren";
import { PushSwitch } from "@/components/push-schalter";
import { FrequencyChoice, Toggle } from "@/components/schalter";
import { Act } from "@/components/tun";
import { setting } from "@/lib/aufgaben";
import { requireLogin } from "@/lib/auth";
import { hasClaude } from "@/lib/claude";
import { EVENING_TIME, FOLLOW_UP_MINUTES, MORNING_TIME } from "@/lib/erinnerung";
import { MESSAGES_PER_DAY } from "@/lib/gespraech";
import { loadHousehold } from "@/lib/haushalt";
import { ideasOn } from "@/lib/ideen";
import { postBoxes } from "@/lib/post";
import { pushKey } from "@/lib/push";
import { parseFrequency } from "@/lib/vorschlag";
import { cardOn, MEAL_TIME, mealHintOn } from "@/lib/wecker";
import { loadWeather } from "@/lib/wetter";
import { connectedClients, publicOrigin } from "@/lib/zugang";

export const metadata: Metadata = { title: "Mehr" };
export const dynamic = "force-dynamic";

function Group({ icon, title, children }: { icon: IconName; title: string; children: React.ReactNode }) {
  return (
    <section className="gruppe">
      <h2><Icon name={icon} />{title}</h2>
      <div>{children}</div>
    </section>
  );
}

function Link({ name, state, children }: { name: string; state: "an" | "aus" | "stoerung"; children: React.ReactNode }) {
  return (
    <div className="verbindung">
      <h3><i className={state} aria-hidden="true" />{name}<small>{{ an: "Verbunden", aus: "Nicht eingerichtet", stoerung: "Gestört" }[state]}</small></h3>
      <p>{children}</p>
    </div>
  );
}

const since = (time: number) => new Intl.DateTimeFormat("de-DE", { day: "numeric", month: "long" }).format(new Date(time));

export default async function MorePage() {
  await requireLogin();
  const [household, weather] = await Promise.all([loadHousehold(), loadWeather()]);
  const publicKey = pushKey();
  const claude = hasClaude();
  const clients = connectedClients();
  const mailboxes = postBoxes();
  return (
    <div className="seite mehr">
      <header className="seitenkopf"><h1>Mehr</h1></header>

      <Group icon="glocke" title="Hinweise">
        {publicKey ? <PushSwitch publicKey={publicKey} /> : <p className="gedaempft">Noch nicht eingerichtet: In der .env fehlen die VAPID-Schlüssel.</p>}
        <Toggle name="karte" on={cardOn()}>
          Heute-Karte
          <small>Das Nächste steht still in der Benachrichtigungsleiste</small>
        </Toggle>
        <Toggle name="essen" on={mealHintOn()}>
          Frage nach dem Essen
          <small>Um {MEAL_TIME}, wenn für heute noch nichts feststeht</small>
        </Toggle>
        <FrequencyChoice value={parseFrequency(setting("vorschlaege"))} />
        <dl className="zeiten">
          <div><dt>{MORNING_TIME}</dt><dd>Plan für den Tag</dd></div>
          <div><dt>{EVENING_TIME}</dt><dd>Feierabend</dd></div>
          <div><dt>Pünktlich</dt><dd>Aufgaben mit Uhrzeit, nach {FOLLOW_UP_MINUTES} Minuten noch einmal</dd></div>
        </dl>
      </Group>

      <Group icon="idee" title="Ideen für den Alltag">
        <Toggle name="ideen" on={ideasOn()}>
          Jeden Morgen neue Ideen
          <small>Claude sieht dafür deine letzten drei Wochen. Kostet ein paar Cent am Tag.</small>
        </Toggle>
        {claude && <Act action={freshIdeas} className="knopf klein leise">Jetzt nachdenken</Act>}
      </Group>

      <Group icon="handy" title="Auf dem Startbildschirm"><Install /></Group>

      <Group icon="stecker" title="Verbindungen">
        <Link name="Haushaltshilfer" state={household.status === "da" ? "an" : household.status === "aus" ? "aus" : "stoerung"}>
          {household.status === "fehler" && `${household.reason} `}
          Aufgaben, Einkaufsliste und Essensplan
        </Link>
        <Link name="Claude" state={claude ? "an" : "aus"}>
          Fürs Gespräch und die Ideen. Sieht deinen Tag, die Einkaufsliste und unser Gespräch, höchstens {MESSAGES_PER_DAY} Nachrichten am Tag.
        </Link>
        <Link name="Postfächer" state={mailboxes.length === 0 ? "aus" : mailboxes.some(({ trouble }) => trouble) ? "stoerung" : "an"}>
          Deine Mails, sortiert auf diesem Server. <NextLink href="/postfaecher">{mailboxes.length === 0 ? "Einrichten" : "Ansehen"}</NextLink>
        </Link>
        <Link name="Wetter" state={weather ? "an" : process.env.WETTER_ORT?.trim() === "aus" ? "aus" : "stoerung"}>
          Von <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">Open-Meteo</a>. Dorthin geht nur der Ort.
        </Link>
        <div className="verbindung">
          <h3><i className={clients.length > 0 ? "an" : "aus"} aria-hidden="true" />Claude-App und Widget<small>{clients.length > 0 ? "Verbunden" : "Noch offen"}</small></h3>
          <p>Kennen deinen Tag und haken für dich ab</p>
          <details open={clients.length === 0 || undefined}>
            <summary>{clients.length === 0 ? "So geht es" : "Noch eine verbinden"}</summary>
            <p>
              In <a href="https://claude.ai/customize/connectors" target="_blank" rel="noopener noreferrer">deinen Konnektoren</a>{" "}
              „Hinzufügen“ und „Eigener Konnektor“ wählen, dann diese Adresse eintragen:
            </p>
            <CopyField label="Adresse" value={`${publicOrigin(await headers())}/mcp`} />
          </details>
          {clients.map(({ id, name, since: time }) => (
            <p key={id} className="zugang">
              <span>{name}, seit {since(time)}</span>
              <Act action={revokeAccess.bind(null, id)} className="textknopf">Zugang entziehen</Act>
            </p>
          ))}
        </div>
      </Group>

      <form action={logout}><button className="textknopf abmelden"><Icon name="raus" size={20} />Abmelden</button></form>
    </div>
  );
}
