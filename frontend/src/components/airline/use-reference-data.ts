"use client";
// GEN-12 shared reference data hooks (Member 2, Halla).
// Reference data never changes at runtime, so each list is fetched once per session and shared
// by every component through the React Query cache.
// Endpoints (all public): GET /api/airports, /api/countries, /api/cities, /api/currencies.
// Hotel and itinerary forms send the country/city `name`; currencies are ISO codes.
import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api";
import type { Airport, City, Country, CurrencyCode } from "./reference-types";

export const REFERENCE_QUERY_KEYS = {
  airports: ["reference", "airports"] as const,
  countries: ["reference", "countries"] as const,
  cities: ["reference", "cities"] as const,
  currencies: ["reference", "currencies"] as const,
};

const CACHE_FOREVER = { staleTime: Infinity, gcTime: Infinity } as const;

/** All airports (GET /api/airports), sorted by IATA code. */
export function useAirports(): UseQueryResult<Airport[]> {
  return useQuery({
    queryKey: REFERENCE_QUERY_KEYS.airports,
    queryFn: () => apiFetch<Airport[]>("/airports"),
    ...CACHE_FOREVER,
  });
}

/** One airport by IATA code, read from the useAirports cache (e.g. to get its timeZone). */
export function useAirport(iataCode?: string | null): Airport | undefined {
  const { data } = useAirports();
  return iataCode ? data?.find((airport) => airport.iataCode === iataCode) : undefined;
}

/** All seeded countries, sorted by name. */
export function useCountries(): UseQueryResult<Country[]> {
  return useQuery({
    queryKey: REFERENCE_QUERY_KEYS.countries,
    queryFn: () => apiFetch<Country[]>("/countries"),
    ...CACHE_FOREVER,
  });
}

/** Seeded cities sorted by name; only those in `countryCode` (e.g. "EG") when it is given. */
export function useCities(countryCode?: string): UseQueryResult<City[]> {
  return useQuery({
    queryKey: REFERENCE_QUERY_KEYS.cities,
    // One cached list for the whole session; the country filter runs on it in the browser.
    queryFn: () => apiFetch<City[]>("/cities"),
    select: (cities) =>
      countryCode ? cities.filter((city) => city.countryCode === countryCode) : cities,
    ...CACHE_FOREVER,
  });
}

/** Supported currency codes (distinct currencies of the seeded countries), sorted. */
export function useCurrencies(): UseQueryResult<CurrencyCode[]> {
  return useQuery({
    queryKey: REFERENCE_QUERY_KEYS.currencies,
    queryFn: () => apiFetch<CurrencyCode[]>("/currencies"),
    ...CACHE_FOREVER,
  });
}
