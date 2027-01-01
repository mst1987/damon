import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { Paints } from "@/components/farben";
import { Icon } from "@/components/icon";
import { Logo } from "@/components/logo";
import { requireLogin } from "@/lib/auth";
import { currentFigure } from "@/lib/figur";
import { checkRequest, issueCode } from "@/lib/zugang";

export const metadata: Metadata = { title: "Zugang erlauben" };
export const dynamic = "force-dynamic";

type Params = Record<string, string | undefined>;

/** Schickt den Nutzer mit der Antwort zurück zu Claude. Der Weg dorthin ist in `checkRequest` geprüft. */
async function answer(params: Params, allowed: boolean) {
  "use server";
  await requireLogin();
  const request = checkRequest(params);
  if (!request.ok) redirect("/");
  const back = new URL(request.value.redirect);
  if (allowed) back.searchParams.set("code", issueCode(request.value));
  else back.searchParams.set("error", "access_denied");
  if (request.value.state) back.searchParams.set("state", request.value.state);
  redirect(back.href);
}

/** Hier landet, wer Damon in der Claude-App verbindet. */
export default async function ConsentPage({ searchParams }: { searchParams: Promise<Params> }) {
  await requireLogin();
  const params = await searchParams;
  const request = checkRequest(params);
  return (
    <main className="freigabe">
      <Paints />
      <Logo size={84} figure={currentFigure()} />
      {request.ok ? (
        <>
          <h1>{request.value.client.name} möchte zu Damon</h1>
          <p>Die Antwort geht an <strong>{new URL(request.value.redirect).host}</strong>. Erlaube es nur, wenn du das gerade selbst in Claude angestoßen hast.</p>
          <ul>
            <li><Icon name="haken" />Deinen Tag, deine Routinen und die Einkaufsliste sehen</li>
            <li><Icon name="haken" />Aufgaben und Artikel eintragen, abhaken, verschieben und streichen</li>
            <li className="nicht"><Icon name="zu" />Dein Passwort oder das Gespräch mit Damon lesen</li>
          </ul>
          <form action={answer.bind(null, params, true)}><button className="knopf breit">Erlauben</button></form>
          <form action={answer.bind(null, params, false)}><button className="knopf breit leise">Ablehnen</button></form>
          <small>Unter „Mehr“ kannst du den Zugang jederzeit wieder entziehen.</small>
        </>
      ) : (
        <>
          <h1>Das hat nicht geklappt</h1>
          <p>{request.error}</p>
        </>
      )}
    </main>
  );
}
