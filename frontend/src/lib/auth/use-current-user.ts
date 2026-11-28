"use client";
// Client-side current user, for the header and per-user bits on public
// pages. Using this (not getCurrentUser) keeps public pages static/ISR.
import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api/client";
import { ApiError } from "@/lib/api/shared";
import type { CurrentUser } from "@/lib/api/types";

export const CURRENT_USER_KEY = ["auth", "me"] as const;

export function useCurrentUser() {
  return useQuery({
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
}
