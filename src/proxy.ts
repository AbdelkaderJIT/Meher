import { NextResponse, type NextRequest } from "next/server";
import { COOKIE_SESSION } from "@/lib/cookie-session";

// First barrier only: it checks that a cookie exists. The real check, against
// the database, is done by exigerUtilisateur() / refuserSiAnonyme().
export function proxy(requete: NextRequest) {
  const { pathname } = requete.nextUrl;
  if (pathname === "/connexion" || requete.cookies.has(COOKIE_SESSION)) return NextResponse.next();
  if (pathname.startsWith("/api/")) return NextResponse.json({ erreur: "Connexion requise." }, { status: 401 });
  return NextResponse.redirect(new URL("/connexion", requete.url));
}

export const config = { matcher: ["/((?!_next/static|_next/image|icon.svg).*)"] };
