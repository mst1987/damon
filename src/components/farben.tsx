/**
 * Was viele Zeichnungen teilen, einmal je Seite: der harte Schatten auf den
 * Waren. Er liegt wie im Anime als Sichel unten rechts, ohne weichen Übergang.
 */
export function Paints() {
  return (
    <svg aria-hidden="true" width="0" height="0" style={{ position: "absolute" }}>
      <defs>
        <radialGradient id="sichel" cx=".34" cy=".34" r=".68">
          <stop offset=".985" stopColor="#3a1043" stopOpacity="0" />
          <stop offset="1" stopColor="#3a1043" stopOpacity=".24" />
        </radialGradient>
      </defs>
    </svg>
  );
}
