"use client";
// Client-side current user, for the header and per-user bits on public
// pages. Using this (not getCurrentUser) keeps public pages static/ISR.
import { useQuery } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import { apiFetch } from "@/lib/api/client";
import { ApiError } from "@/lib/api/shared";
import type { CurrentUser } from "@/lib/api/types";

export const CURRENT_USER_KEY = ["auth", "me"] as const;

const noSubscription = () => () => {};

export function useCurrentUser() {
  // The server never knows the user (public pages read no cookies), so the first
  // client render (hydration) must look "still loading" too, or React reports a
  // hydration mismatch when the user is already cached. After hydration the real
  // query result is used; client-side navigations get it immediately.
  const hydrated = useSyncExternalStore(noSubscription, () => true, () => false);
  const query = useQuery({
    queryKey: CURRENT_USER_KEY,
    queryFn: async (): Promise<CurrentUser | null> => {
      try {
        return (await apiFetch<{ user: CurrentUser }>("/auth/me")).user;
      } catch (e) {
        if (e instanceof ApiError && (e.status === 401 || e.status === 403)) return null;
        throw e;
      }
    },
    staleTime: 5 * 60_000,
  });
  if (hydrated) return query;
  return { ...query, data: undefined, error: null, status: "pending", isPending: true } as typeof query;
}
