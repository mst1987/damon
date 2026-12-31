"use client";

import { useEffect, useState } from "react";

import { subscribe, testPush, unsubscribe } from "@/aktionen";

type Status = "prüft" | "fehlt" | "gesperrt" | "aus" | "an";

const TEXT: Record<Status, string> = {
  prüft: "Einen Moment …",
  fehlt:
    "Dieser Browser kann hier keine Hinweise empfangen. Auf dem iPhone geht es, sobald Damon auf dem Home-Bildschirm liegt.",
  gesperrt: "Hinweise sind im Browser gesperrt. Das lässt sich nur in seinen Einstellungen ändern.",
  aus: "Auf diesem Gerät meldet sich Damon noch nicht.",
  an: "Damon meldet sich auf diesem Gerät.",
};

/** base64url → Bytes, so will es der Browser haben. */
function keyBytes(key: string) {
  const text = atob(key.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(text, (char) => char.charCodeAt(0));
}

export function PushSwitch({ publicKey }: { publicKey: string }) {
  const [status, setStatus] = useState<Status>("prüft");
  const [message, setMessage] = useState("");

  useEffect(() => {
    (async () => {
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) return setStatus("fehlt");
      if (Notification.permission === "denied") return setStatus("gesperrt");
      const registration = await navigator.serviceWorker.register("/sw.js");
      setStatus((await registration.pushManager.getSubscription()) ? "an" : "aus");
    })().catch(() => setStatus("fehlt"));
  }, []);

  async function turnOn() {
    setMessage("");
    try {
      if ((await Notification.requestPermission()) !== "granted") return setStatus("gesperrt");
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: keyBytes(publicKey),
      });
      const { endpoint, keys } = subscription.toJSON();
      const saved = await subscribe({
        endpoint: endpoint ?? "",
        keys: { p256dh: keys?.p256dh ?? "", auth: keys?.auth ?? "" },
      });
      if (saved) setStatus("an");
      else {
        await subscription.unsubscribe();
        setMessage("Das hat nicht geklappt. Bitte noch einmal versuchen.");
      }
    } catch {
      setMessage("Der Push-Dienst des Browsers antwortet nicht. Bitte später noch einmal versuchen.");
    }
  }

  async function turnOff() {
    const registration = await navigator.serviceWorker.ready;
    const subscription = await registration.pushManager.getSubscription();
    if (subscription) {
      await unsubscribe(subscription.endpoint);
      await subscription.unsubscribe();
    }
    setMessage("");
    setStatus("aus");
  }

  async function test() {
    const accepted = await testPush();
    setMessage(accepted > 0 ? "Ist unterwegs." : "Der Push-Dienst hat die Nachricht nicht angenommen.");
  }

  return (
    <div>
      <p>{TEXT[status]}</p>
      <div className="reihe">
        {status === "aus" && <button className="knopf" onClick={turnOn}>Hinweise einschalten</button>}
        {status === "an" && (
          <>
            <button className="knopf" onClick={test}>Probe schicken</button>
            <button className="knopf leise" onClick={turnOff}>Ausschalten</button>
          </>
        )}
      </div>
      <p role="status" className="gedaempft">{message}</p>
    </div>
  );
}
