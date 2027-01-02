/** Die Postfächer, die Damon kennt. Welcher Server dazu gehört, steht fest in `post-verbindung.ts`. */

export type ProviderName = "webde" | "gmail" | "probe";

export const PROVIDER_LABELS: Record<ProviderName, string> = { webde: "WEB.DE", gmail: "Gmail", probe: "Probepostfach" };

const DOMAINS: Record<string, ProviderName> = { "web.de": "webde", "gmail.com": "gmail", "googlemail.com": "gmail" };

/**
 * Das Postfach zum Ausprobieren (`scripts/post-probe.mjs`): nur am eigenen
 * Rechner, mit Adressen, die es nicht gibt. In der fertigen App fehlt es.
 */
export const PROBE_DOMAIN = "post.example";
export const probeAllowed = () => process.env.NODE_ENV !== "production";

/** Der Anbieter ergibt sich aus der Adresse; frei wählen lässt sich kein Server. */
export function providerOf(address: string): ProviderName | null {
  const domain = address.slice(address.lastIndexOf("@") + 1).toLowerCase();
  if (domain === PROBE_DOMAIN) return probeAllowed() ? "probe" : null;
  return Object.hasOwn(DOMAINS, domain) ? DOMAINS[domain] : null;
}
