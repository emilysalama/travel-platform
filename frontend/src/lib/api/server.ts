// Server-side API helpers for server components, layouts and route handlers.
import "server-only";
import { cookies } from "next/headers";
import { encodeBody, parseResponse, withQuery } from "./shared";
import type { Query } from "./types";

export const BACKEND_URL = process.env.BACKEND_URL ?? "http://localhost:3000";

interface ServerOptions extends Omit<RequestInit, "body"> {
  body?: unknown;
  query?: Query;
}

// Authenticated request: forwards the browser's cookies to the backend.
// Reading cookies makes the page dynamic (SSR), so use this only on pages
// that are dynamic anyway (bookings, dashboards, admin, editors).
// Server components cannot set cookies, so this does not refresh on 401:
// proxy.ts and requireUser() send the browser through /api/auth/session.
export async function serverFetch<T = unknown>(path: string, options: ServerOptions = {}): Promise<T> {
  const { body, query, headers: init, ...rest } = options;
  const headers = new Headers(init);
  const cookieHeader = (await cookies()).toString();
  if (cookieHeader) headers.set("cookie", cookieHeader);
  const res = await fetch(`${BACKEND_URL}/api${withQuery(path, query)}`, {
    cache: "no-store",
    ...rest,
    headers,
    body: encodeBody(body, headers),
  });
  return parseResponse<T>(res);
}

// Anonymous request for public pages. It never reads cookies, so the page
// can stay static/ISR (PDF section 9): pass `revalidate` in seconds.
export async function publicFetch<T = unknown>(
  path: string,
  options: { query?: Query; revalidate?: number | false } = {},
): Promise<T> {
  const { query, revalidate = 60 } = options;
  const res = await fetch(`${BACKEND_URL}/api${withQuery(path, query)}`, {
    next: { revalidate },
  });
  return parseResponse<T>(res);
}
