import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { requireLogin } from "@/lib/auth";

import { Workshop } from "./werkstatt";

export const metadata: Metadata = { title: "Werkstatt" };

/** Nur beim Entwickeln (`npm run dev`): jedes Kostüm in jeder Nummer, von allen Seiten und Bild für Bild. */
export default async function Page() {
  await requireLogin();
  if (process.env.NODE_ENV === "production") notFound();
  return <Workshop />;
}
