// Server-side current user (ACC-19: always from /auth/me, never from the token).
import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { serverFetch } from "@/lib/api/server";
import { ApiError } from "@/lib/api/shared";
import type { CurrentUser, Role } from "@/lib/api/types";
import { PATH_HEADER, sessionUrl } from "./routes";

// null when not logged in (or suspended). Makes the page dynamic.
export async function getCurrentUser(): Promise<CurrentUser | null> {
  try {
    const { user } = await serverFetch<{ user: CurrentUser }>("/auth/me");
    return user;
  } catch (e) {
    if (e instanceof ApiError && (e.status === 401 || e.status === 403)) return null;
    throw e;
  }
}

// For layouts/pages of protected sections:
// - no valid session -> /api/auth/session (refresh, else login, then back here)
// - mustChangePassword -> /change-password (ACC-07a, ACC-13)
// - wrong role -> /forbidden
export async function requireUser(options: { roles?: Role[] } = {}): Promise<CurrentUser> {
  const path = (await headers()).get(PATH_HEADER) ?? "/";
  const user = await getCurrentUser();
  if (!user) redirect(sessionUrl(path));
  if (user.mustChangePassword && !path.startsWith("/change-password")) redirect("/change-password");
  if (options.roles && !options.roles.includes(user.role)) redirect("/forbidden");
  return user;
}
