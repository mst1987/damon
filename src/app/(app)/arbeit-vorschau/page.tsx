import { readFileSync } from "node:fs";
import { join } from "node:path";

import { notFound } from "next/navigation";

import { requireLogin } from "@/lib/auth";

import { Preview } from "./vorschau";

export const dynamic = "force-dynamic";

/** Vorübergehend, nur auf diesem Rechner: der Tagesplan über einem Standbild, bis er in der Wohnung hängt. Wird danach gelöscht. Alles bleibt im Browser. */
export default async function PreviewPage() {
  await requireLogin();
  if (process.env.NODE_ENV === "production") notFound();
  const folder = join(process.cwd(), "../damon-arbeitsstand/arbeit-bilder");
  const url = (name: string) => `data:image/webp;base64,${readFileSync(`${folder}/raum-${name}.webp`).toString("base64")}`;
  const pictures = Object.fromEntries(["tisch", "tafel", "hoert", "abend"].flatMap((name) => ["tel", "pc"].map((form) => [`${name}-${form}`, url(`${name}-${form}`)])));
  return <Preview pictures={pictures} />;
}
