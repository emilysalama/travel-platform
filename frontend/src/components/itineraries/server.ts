// Server-only loader shared by the itinerary page and the editor.
import "server-only";
import { notFound } from "next/navigation";

import { serverFetch } from "@/lib/api/server";
import { ApiError } from "@/lib/api/shared";

import type { DaysResponse, ItineraryDetail } from "./types";

export async function loadItinerary(id: string) {
  try {
    return await Promise.all([
      serverFetch<ItineraryDetail>(`/itineraries/${id}`),
      serverFetch<DaysResponse>(`/itineraries/${id}/days`),
    ]);
  } catch (error) {
    // 404: missing or not yours. 400: malformed id. Both look like "not found".
    if (error instanceof ApiError && (error.status === 404 || error.status === 400)) notFound();
    throw error; // anything else goes to app/itineraries/error.tsx
  }
}