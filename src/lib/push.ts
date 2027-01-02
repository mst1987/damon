import "server-only";

import webpush from "web-push";

import { database } from "@/lib/db";

export type Message = {
  title: string;
  text: string;
  url: string;
  tag: string;
  /** Knöpfe am Hinweis; das iPhone zeigt keine, dort öffnet das Antippen die App. */
  actions?: { action: "erledigt" | "spaeter" | "ja" | "nein"; title: string }[];
  /** Geht mit dem Knopfdruck an `/api/hinweis`. */
  payload?: Record<string, string>;
  /** Ohne Ton und Vibration, und sie bleibt liegen. Für die Heute-Karte. */
  quiet?: boolean;
  /** Ohne Ton und Vibration, bleibt aber nicht liegen. Für die Arbeit. */
  soft?: boolean;
  /** So viele Sekunden lohnt sie sich noch, wenn das Handy gerade nicht erreichbar ist. */
  keep?: number;
  /** Soll auch ein schlafendes Handy gleich erreichen. */
  urgent?: boolean;
};
export type Subscription = { endpoint: string; keys: { p256dh: string; auth: string } };

export function pushKey(): string | null {
  const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT } = process.env;
  return VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY && VAPID_SUBJECT ? VAPID_PUBLIC_KEY : null;
}

export function saveSubscription({ endpoint, keys }: Subscription): void {
  database()
    .prepare("INSERT OR REPLACE INTO push_subscription (endpoint, p256dh, auth) VALUES (?, ?, ?)")
    .run(endpoint, keys.p256dh, keys.auth);
}

export function removeSubscription(endpoint: string): void {
  database().prepare("DELETE FROM push_subscription WHERE endpoint = ?").run(endpoint);
}

function subscriptions(): Subscription[] {
  const rows = database().prepare("SELECT endpoint, p256dh, auth FROM push_subscription").all() as {
    endpoint: string;
    p256dh: string;
    auth: string;
  }[];
  return rows.map(({ endpoint, p256dh, auth }) => ({ endpoint, keys: { p256dh, auth } }));
}

export function hasDevices(): boolean {
  return pushKey() !== null && database().prepare("SELECT 1 FROM push_subscription LIMIT 1").get() !== undefined;
}

/** Schickt an alle Geräte. Rückgabe: wie viele die Nachricht angenommen haben. */
export async function sendPush({ keep, urgent, ...message }: Message): Promise<number> {
  const publicKey = pushKey();
  if (!publicKey) return 0;
  const vapidDetails = {
    subject: process.env.VAPID_SUBJECT!,
    publicKey,
    privateKey: process.env.VAPID_PRIVATE_KEY!,
  };

  const results = await Promise.all(
    subscriptions().map(async (subscription) => {
      try {
        await webpush.sendNotification(subscription, JSON.stringify(message), {
          vapidDetails,
          // Eine Erinnerung von gestern nützt niemandem.
          TTL: keep ?? 3600,
          ...(urgent && { urgency: "high" as const }),
          timeout: 10_000,
        });
        return true;
      } catch (error) {
        const status = (error as { statusCode?: number }).statusCode;
        // 404/410: Das Gerät hat das Abo beendet.
        if (status === 404 || status === 410) removeSubscription(subscription.endpoint);
        // Nur der Dienst, nie das Abo selbst – dessen Adresse ist ein Geheimnis.
        else console.error(`push: ${new URL(subscription.endpoint).host} antwortet mit ${status ?? "Netzfehler"}`);
        return false;
      }
    })
  );
  return results.filter(Boolean).length;
}
