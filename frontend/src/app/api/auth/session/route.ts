// GET /api/auth/session?next=/path
// Page-level session refresh. The refresh cookie is scoped to /api/auth, so
// only a route under that path can see it. Next serves this route before the
// /api rewrite in next.config.ts. It calls the backend refresh, passes the new
// cookies to the browser, and returns to `next`; if there is no valid
// session it goes to login, which returns to `next` afterwards (ACC-10).
import { NextResponse, type NextRequest } from "next/server";
import { BACKEND_URL } from "@/lib/api/server";
import { loginUrl, safeNext } from "@/lib/auth/routes";

export async function GET(req: NextRequest) {
  const next = safeNext(req.nextUrl.searchParams.get("next"));
  let refresh: Response | null = null;
  try {
    refresh = await fetch(`${BACKEND_URL}/api/auth/refresh`, {
      method: "POST",
      headers: { cookie: req.headers.get("cookie") ?? "" },
      cache: "no-store",
    });
  } catch {
    refresh = null;
  }
  const target = refresh?.ok ? next : loginUrl(next);
  const res = NextResponse.redirect(new URL(target, req.url));
  // forwards new cookies on success, or the backend's cookie clearing on failure
  for (const cookie of refresh?.headers.getSetCookie() ?? []) res.headers.append("set-cookie", cookie);
  res.headers.set("Cache-Control", "no-store");
  return res;
}
