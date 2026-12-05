"use client";
// GEN-12 shared reference data hooks (Member 2, Halla). STUB: final names and return types,
// placeholder data (empty lists, no network). The implementation PR fetches the real endpoints.
// Reference data never changes at runtime, so each list is fetched once per session and shared
// by every component through the React Query cache.
import { useQuery, type UseQueryResult } from "@tanstack/react-query";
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
    queryFn: async (): Promise<Airport[]> => [], // placeholder until GEN-12 implementation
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
    queryFn: async (): Promise<Country[]> => [], // placeholder until GEN-12 implementation
    ...CACHE_FOREVER,
  });
}

/** Seeded cities sorted by name; only those in `countryCode` (e.g. "EG") when it is given. */
export function useCities(countryCode?: string): UseQueryResult<City[]> {
  return useQuery({
    queryKey: REFERENCE_QUERY_KEYS.cities,
    queryFn: async (): Promise<City[]> => [], // placeholder until GEN-12 implementation
    select: (cities) =>
      countryCode ? cities.filter((city) => city.countryCode === countryCode) : cities,
    ...CACHE_FOREVER,
  });
}

/** Supported currency codes (distinct currencies of the seeded countries), sorted. */
export function useCurrencies(): UseQueryResult<CurrencyCode[]> {
  return useQuery({
    queryKey: REFERENCE_QUERY_KEYS.currencies,
    queryFn: async (): Promise<CurrencyCode[]> => [], // placeholder until GEN-12 implementation
    ...CACHE_FOREVER,
  });
}
