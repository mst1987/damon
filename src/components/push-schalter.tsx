"use client";

import { useCallback, useEffect, useState } from "react";

import { subscribe, testPush, unsubscribe } from "@/aktionen";
import { Icon } from "@/components/icon";
import { notify } from "@/components/laeuft";
import { PushFailure, within } from "@/lib/warten";

type Status = "prüft" | "fehlt" | "gesperrt" | "aus" | "an";

const TEXT: Record<Status, string> = {
  prüft: "Einen Moment …",
  fehlt: "Dieser Browser kann hier keine Hinweise empfangen. Auf dem iPhone geht es, sobald Damon auf dem Home-Bildschirm liegt.",
  gesperrt: "Im Browser gesperrt. Am PC geht es über das Schloss neben der Adresse, am Handy in den Einstellungen.",
  aus: "Hier meldet Damon sich noch nicht.",
  an: "Damon meldet sich auf diesem Gerät.",
};
const FAILED = "Der Push-Dienst des Browsers antwortet nicht. Bitte später noch einmal versuchen.";
const UNANSWERED = "Der Browser wartet noch auf deine Erlaubnis. Schau oben im Fenster nach der Glocke.";
const WAITING = "Einen Moment. Fragt der Browser nach Erlaubnis, bitte zustimmen. Manchmal wartet die Frage oben im Fenster hinter einer Glocke.";
const ASK_MS = 30_000;
const SERVICE_MS = 15_000;

/** base64url → Bytes, so will es der Browser haben. */
function keyBytes(key: string) {
  const text = atob(key.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(text, (char) => char.charCodeAt(0));
}

/** Ob und wie Damon sich auf diesem einen Gerät melden darf. */
function usePush(publicKey: string) {
  const [status, setStatus] = useState<Status>("prüft");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) return setStatus("fehlt");
      if (Notification.permission === "denied") return setStatus("gesperrt");
      const registration = await navigator.serviceWorker.register("/sw.js");
      setStatus((await registration.pushManager.getSubscription()) ? "an" : "aus");
    })().catch(() => setStatus("fehlt"));
  }, []);

  const change = useCallback(async (on: boolean) => {
    setBusy(true);
    try {
      if (on) {
        // Edge und Chrome fragen manchmal nur leise über die Glocke. Ohne Antwort endet das Warten sonst nie.
        const answer = await within(Notification.requestPermission(), ASK_MS, UNANSWERED);
        if (answer === "denied") return setStatus("gesperrt");
        if (answer !== "granted") throw new PushFailure(UNANSWERED);
      }
      const { pushManager } = await within(navigator.serviceWorker.ready, SERVICE_MS, FAILED);
      if (!on) {
        const existing = await pushManager.getSubscription();
        if (existing) await within(Promise.all([unsubscribe(existing.endpoint), existing.unsubscribe()]), SERVICE_MS, FAILED);
        return setStatus("aus");
      }
      const subscription = await within(pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) }), SERVICE_MS, FAILED);
      const { endpoint, keys } = subscription.toJSON();
      if (await subscribe({ endpoint: endpoint ?? "", keys: { p256dh: keys?.p256dh ?? "", auth: keys?.auth ?? "" } })) {
        setStatus("an");
        notify({ text: "Alles klar, ich melde mich hier" });
      } else {
        await subscription.unsubscribe();
        notify({ text: "Das hat nicht geklappt. Bitte noch einmal versuchen.", error: true });
      }
    } catch (error) {
      notify({ text: error instanceof PushFailure ? error.message : FAILED, error: true });
    } finally {
      setBusy(false);
    }
  }, [publicKey]);

  return { status, busy, change };
}

export function PushSwitch({ publicKey }: { publicKey: string }) {
  const { status, busy, change } = usePush(publicKey);
  return (
    <>
      <label className="schalter">
        <span>Hinweise auf diesem Gerät<small aria-live="polite">{busy ? WAITING : TEXT[status]}</small></span>
        <input type="checkbox" role="switch" checked={status === "an"} disabled={busy || !["an", "aus"].includes(status)} onChange={() => void change(status !== "an")} />
      </label>
      {status === "an" && (
        <button
          type="button"
          className="textknopf"
          onClick={async () => notify((await testPush()) > 0 ? { text: "Ist unterwegs" } : { text: FAILED, error: true })}
        >
          Probe schicken
        </button>
      )}
    </>
  );
}

const LATER = "damon-hinweis-spaeter";
const PAUSE = 4 * 86_400_000;

/** Fragt auf der Startseite, solange Damon hier noch stumm ist. „Später“ gilt ein paar Tage. */
export function PushHint({ publicKey }: { publicKey: string }) {
  const { status, busy, change } = usePush(publicKey);
  const [hidden, setHidden] = useState(true);
  useEffect(() => {
    try {
      setHidden(Date.now() - Number(localStorage.getItem(LATER) ?? 0) < PAUSE);
    } catch {
      setHidden(false);
    }
  }, []);
  if (status !== "aus" || hidden) return null;
  return (
    <aside className="melden">
      <Icon name="glocke" size={24} />
      <p><strong>Soll ich mich hier melden?</strong> Dann erinnere ich dich pünktlich, und das Nächste steht immer in deiner Benachrichtigungsleiste.</p>
      <div className="reihe">
        <button type="button" className="knopf klein" disabled={busy} onClick={() => void change(true)}>{busy ? "Warte auf den Browser …" : "Ja, melde dich"}</button>
        <button
          type="button"
          className="knopf klein leise"
          onClick={() => {
            setHidden(true);
            try {
              localStorage.setItem(LATER, String(Date.now()));
            } catch {
              // Ohne Speicher fragt er eben beim nächsten Mal wieder.
            }
          }}
        >
          Später
        </button>
      </div>
    </aside>
  );
}
