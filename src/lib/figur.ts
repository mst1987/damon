import "server-only";

import type { Metadata, MetadataRoute } from "next";

import type { FigureName } from "@/components/kopf";
import { saveSetting, setting } from "@/lib/aufgaben";

/**
 * Wer die App begleitet: Damon oder die Ameise. Gewählt wird unter „Mehr“; ohne
 * Wahl gilt `FIGUR` aus der .env. Zu jeder Figur gehört ihr App-Symbol.
 */
export const parseFigure = (value: unknown): FigureName => (value === "ameise" ? "ameise" : "damon");
export const currentFigure = () => parseFigure(setting("figur") ?? process.env.FIGUR?.trim());
export const chooseFigure = (figure: FigureName) => saveSetting("figur", figure);

/** Damons Symbole liegen, wo installierte Apps sie schon kennen; die der Ameise daneben. */
const folder = (figure: FigureName) => (figure === "ameise" ? "/icons/ameise" : "/icons");
export const pushIcon = (figure: FigureName) => `${folder(figure)}/icon-192.png`;

export const iconsOf = (figure: FigureName): Metadata["icons"] => ({
  icon: figure === "ameise" ? "/icons/ameise/icon.svg" : "/icon.svg",
  apple: `${folder(figure)}/apple-180.png`,
});

export function manifestFor(figure: FigureName): MetadataRoute.Manifest {
  const small = { src: pushIcon(figure), sizes: "192x192" };
  const shortcut = (name: string, url: string) => ({ name, url, icons: [small] });
  return {
    id: "/",
    name: "Damon",
    short_name: "Damon",
    description: "Dein Tag, von Damon geplant.",
    lang: "de",
    start_url: "/",
    display: "standalone",
    orientation: "portrait-primary",
    background_color: "#f8f3f9",
    theme_color: "#f8f3f9",
    icons: [
      { ...small, type: "image/png" },
      { src: `${folder(figure)}/icon-512.png`, sizes: "512x512", type: "image/png" },
      { src: `${folder(figure)}/maskable-512.png`, sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [shortcut("Einkaufsliste", "/einkauf"), shortcut("Mit Damon sprechen", "/chat"), shortcut("Tag abschließen", "/abend")],
  };
}
