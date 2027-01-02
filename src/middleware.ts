import { NextResponse, type NextRequest } from "next/server";

import { SESSION_COOKIE, sessionEnv, sessionValid } from "@/lib/sitzung";

export async function middleware(request: NextRequest) {
  const loggedIn = await sessionValid(request.cookies.get(SESSION_COOKIE)?.value, sessionEnv());
  const { pathname, search } = request.nextUrl;
  if (loggedIn === (pathname !== "/login")) return NextResponse.next();

  const url = request.nextUrl.clone();
  url.pathname = loggedIn ? "/" : "/login";
  url.search = "";
  // Die Freigabe für Claude soll nach der Anmeldung weitergehen, sonst beginnt alles von vorn.
  if (!loggedIn && pathname === "/freigabe") url.searchParams.set("weiter", `${pathname}${search}`);
  return NextResponse.redirect(url);
}

export const config = {
  // Die Schnittstellen prüfen selbst und antworten ohne Umleitung. Was zur installierbaren App gehört, darf nicht hinter einer Weiterleitung liegen.
  matcher: ["/((?!api/|_next/|icons/|widgets/|mcp$|\\.well-known/|sw\\.js|manifest\\.webmanifest|icon\\.svg).*)"],
};
