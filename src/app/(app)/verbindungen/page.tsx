import type { Metadata } from "next";

import { logout } from "@/aktionen";
import { Submit } from "@/components/formular";
import { PushSwitch } from "@/components/push-schalter";
import { requireLogin } from "@/lib/auth";
import { EVENING_TIME, FOLLOW_UP_MINUTES, MORNING_TIME } from "@/lib/erinnerung";
import { loadHousehold } from "@/lib/haushalt";
import { pushKey } from "@/lib/push";

export const metadata: Metadata = { title: "Verbindungen" };
export const dynamic = "force-dynamic";

export default async function ConnectionsPage() {
  await requireLogin();
  const household = await loadHousehold();
  const publicKey = pushKey();
  return (
    <>
      <header>
        <h1>Verbindungen</h1>
        <p>Womit ich verbunden bin und was ich dort darf.</p>
      </header>
      <section>
        <h2>Hinweise auf diesem Gerät</h2>
        {publicKey ? (
          <PushSwitch publicKey={publicKey} />
        ) : (
          <p className="gedaempft">Noch nicht eingerichtet: In der .env fehlen die VAPID-Schlüssel.</p>
        )}
        <p>
          Morgens um {MORNING_TIME} Uhr kommt dein Tagesplan, um {EVENING_TIME} Uhr der Abschluss. An
          Aufgaben mit Uhrzeit erinnere ich pünktlich und nach {FOLLOW_UP_MINUTES} Minuten noch
          einmal. Danach ist Ruhe.
        </p>
      </section>
      <section>
        <h2>Haushaltshilfer</h2>
        <p>
          {household.status === "da" && "Verbunden. "}
          {household.status === "aus" && "Noch nicht eingerichtet: In der .env fehlen HAUSHALT_URL und HAUSHALT_SECRET. "}
          {household.status === "fehler" && `Eingerichtet, aber gestört. ${household.reason} `}
          Ich lese deine Aufgaben von heute, die Einkaufsliste und das Essen. Auf deinen Klick hake
          ich ab und setze Artikel auf die Liste.
        </p>
      </section>
      <section>
        <h2>Kalender und Mail</h2>
        <p className="gedaempft">Kommen als Nächstes, zuerst nur lesend.</p>
      </section>
      <form action={logout}>
        <Submit className="knopf leise">Abmelden</Submit>
      </form>
    </>
  );
}
