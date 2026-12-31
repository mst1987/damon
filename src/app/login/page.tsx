import type { Metadata } from "next";

import { LoginForm } from "@/components/anmeldung";
import { Stage } from "@/components/buehne";
import { Paints } from "@/components/farben";
import { Wordmark } from "@/components/logo";
import { phaseOf } from "@/lib/buehne";
import { nowLocal } from "@/lib/zeit";

export const metadata: Metadata = { title: "Anmelden" };
export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ weiter?: string }> }) {
  const now = nowLocal();
  const { weiter } = await searchParams;
  return (
    <main className="anmelden">
      <Paints />
      <Stage mood="bereit" phase={phaseOf(now.time)} now={now} line={false}>
        <h1><Wordmark typed /></h1>
        <LoginForm next={typeof weiter === "string" ? weiter : ""} />
      </Stage>
    </main>
  );
}
