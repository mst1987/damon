/** Der Kopf: Terminal mit Hörnern. Dieselbe Zeichnung wie `public/icon.svg`. */
export function Logo({ size = 38 }: { size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 100 100">
      <path d="M14 40C8 28 9 14 16 6C19 18 26 24 38 26Z" fill="#f0573a" />
      <path d="M86 40C92 28 91 14 84 6C81 18 74 24 62 26Z" fill="#f0573a" />
      <rect x="10" y="24" width="80" height="68" rx="20" fill="#ffc9a3" />
      <path d="M29 46L42 58L29 70" fill="none" stroke="#3a1d3f" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
      <rect className="cursor" x="54" y="42" width="17" height="33" rx="4" fill="#b52c14" />
    </svg>
  );
}

/** Der Schriftzug: Das e von Daemon ist gelöscht, der Cursor steht noch da. */
export function Wordmark() {
  return (
    <span className="wordmark" role="img" aria-label="Damon">
      Da
      <i className="cursor" />
      mon
    </span>
  );
}
