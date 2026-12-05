// GEN-12 reference data for server components (Member 2, Halla).
// GET /api/airports is public and never changes at runtime, so it is cached for a day and never
// reads cookies (pages that use it stay as static as they otherwise would be).
import "server-only";
import { publicFetch } from "@/lib/api/server";
import type { Airport } from "./reference-types";

const ONE_DAY = 86_400;

export function getAirportsServer(): Promise<Airport[]> {
  return publicFetch<Airport[]>("/airports", { revalidate: ONE_DAY });
}

/** IATA code → airport, for looking up names and time zones while rendering. */
export async function getAirportMapServer(): Promise<Map<string, Airport>> {
  const airports = await getAirportsServer();
  return new Map(airports.map((airport) => [airport.iataCode, airport]));
}
