// Runs before every page (Next.js 16 renamed middleware to proxy).
// Only checks "is there a session cookie"; roles are checked in layouts
// with requireUser(), and the backend enforces everything (GEN-13).
import { NextResponse, type NextRequest } from "next/server";
import { ACCESS_COOKIE, PATH_HEADER, isProtectedPath, sessionUrl } from "@/lib/auth/routes";

export function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const path = pathname + search;

  // Access cookie expired (15 min) or absent: try a refresh, else login
  if (isProtectedPath(pathname) && !req.cookies.has(ACCESS_COOKIE)) {
    return NextResponse.redirect(new URL(sessionUrl(path), req.url));
  }

  const headers = new Headers(req.headers);
  headers.set(PATH_HEADER, path);
  return NextResponse.next({ request: { headers } });
}

export const config = {
  // pages only: skip /api, Next internals and static files
  matcher: ["/((?!api/|_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|gif|svg|ico|webp|css|js)$).*)"],
};
