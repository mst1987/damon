import { NextResponse, type NextRequest } from "next/server";

import { SESSION_COOKIE, sessionEnv, sessionValid } from "@/lib/sitzung";

export async function middleware(request: NextRequest) {
  const loggedIn = await sessionValid(request.cookies.get(SESSION_COOKIE)?.value, sessionEnv());
  const onLogin = request.nextUrl.pathname === "/login";
  if (loggedIn === !onLogin) return NextResponse.next();

  const url = request.nextUrl.clone();
  url.pathname = loggedIn ? "/" : "/login";
  url.search = "";
  return NextResponse.redirect(url);
}

export const config = {
  // Was zur installierbaren App gehört, darf nicht hinter einer Weiterleitung liegen.
  matcher: ["/((?!api/gesund|_next/|icons/|sw\\.js|manifest\\.webmanifest|icon\\.svg).*)"],
};
