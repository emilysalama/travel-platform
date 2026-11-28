// Browser-side API helper for client components.
// Calls go to /api on the frontend origin; next.config.ts forwards them to
// the backend, so the httpOnly auth cookies are sent automatically and no
// token is ever readable from JavaScript (ACC-19).
import { encodeBody, parseResponse, withQuery } from "./shared";
import type { Query } from "./types";

export interface ApiOptions extends Omit<RequestInit, "body"> {
  body?: unknown;
  query?: Query;
  // Set for background polling (e.g. unread-notification count) so it never
  // renews the session: ACC-06 requires expiry after 30 min of inactivity.
  noRefresh?: boolean;
}

// Auth routes that must never trigger a refresh-and-retry
const NO_REFRESH = ["/auth/login", "/auth/register", "/auth/refresh", "/auth/logout"];

let refreshing: Promise<boolean> | null = null;

// One refresh at a time, shared by all requests that got a 401 together
function refreshSession(): Promise<boolean> {
  refreshing ??= fetch("/api/auth/refresh", { method: "POST", credentials: "same-origin" })
    .then((r) => r.ok)
    .catch(() => false)
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

export async function apiFetch<T = unknown>(path: string, options: ApiOptions = {}): Promise<T> {
  const { body, query, noRefresh, headers: init, ...rest } = options;
  const url = `/api${withQuery(path, query)}`;

  const send = () => {
    const headers = new Headers(init);
    return fetch(url, {
      ...rest,
      headers,
      body: encodeBody(body, headers),
      credentials: "same-origin",
    });
  };

  let res = await send();
  if (res.status === 401 && !noRefresh && !NO_REFRESH.some((p) => path.startsWith(p))) {
    if (await refreshSession()) res = await send();
  }
  return parseResponse<T>(res);
}
