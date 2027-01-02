import "@fontsource-variable/schibsted-grotesk";
import "@fontsource-variable/jetbrains-mono";
import "./stil/grund.css";
import "./stil/figur.css";
import "./stil/nummern.css";
import "./stil/buehne.css";
import "./stil/seiten.css";
import "./stil/einkauf.css";
import "./stil/chat.css";
import "./stil/wohnung.css";
import "./stil/zettel.css";
import "./stil/laden.css";
import "./stil/zeitung.css";
import "./stil/essen.css";

import type { Metadata, Viewport } from "next";

export const metadata: Metadata = {
  title: { default: "Damon", template: "%s · Damon" },
  description: "Dein Tag, von Damon geplant.",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icon.svg", apple: "/icons/apple-180.png" },
  appleWebApp: { capable: true, title: "Damon", statusBarStyle: "default" },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  // Die Tastatur schiebt das Schreibfeld hoch, statt es zu verdecken.
  interactiveWidget: "resizes-content",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f8f3f9" },
    { media: "(prefers-color-scheme: dark)", color: "#150b18" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="de">
      <body>{children}</body>
    </html>
  );
}
