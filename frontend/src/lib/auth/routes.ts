import type { Role } from "@/lib/api/types";

export const ACCESS_COOKIE = "access_token";
// Request header proxy.ts sets so server layouts know the current path
export const PATH_HEADER = "x-pathname";

// Where each role lands after login (ACC-04)
export const ROLE_HOME: Record<Role, string> = {
  user: "/",
  admin: "/admin",
  airline_moderator: "/dashboard/airline",
  hotel_moderator: "/dashboard/hotel",
};

// Pages that need a logged-in user. Role checks happen in each section's
// layout via requireUser({ roles }); the backend enforces everything (GEN-13).
const PROTECTED: RegExp[] = [
  /^\/account(\/|$)/,
  /^\/change-password$/,
  /^\/bookings(\/|$)/,
  /^\/checkout(\/|$)/,
  /^\/flights\/book$/,
  /^\/hotels\/[^/]+\/book$/,
  /^\/notifications$/,
  /^\/favourites(\/|$)/,
  /^\/itineraries(\/|$)/,
  /^\/blog\/(new|mine)$/,
  /^\/blog\/[^/]+\/edit$/,
  /^\/admin(\/|$)/,
  /^\/dashboard(\/|$)/,
];

export function isProtectedPath(pathname: string): boolean {
  return PROTECTED.some((re) => re.test(pathname));
}

// Only same-site relative paths are allowed as redirect targets
export function safeNext(next: string | null | undefined, fallback = "/"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) {
    return fallback;
  }
  return next;
}

export const loginUrl = (next: string) => `/login?next=${encodeURIComponent(safeNext(next))}`;
export const sessionUrl = (next: string) =>
  `/api/auth/session?next=${encodeURIComponent(safeNext(next))}`;
