// GEN-12 shared reference data types (Member 2, Halla).
// Imported by flights (Ziad), itineraries (Arwa), hotels (Mariam) and accounts (Emily).
import type { components } from "@/lib/api/schema";

/** One airport from GET /api/airports (FLT-02). Flight DTOs use `iataCode` as the airport value. */
export type Airport = components["schemas"]["AirportResponseDto"];

/** A seeded country (Countries.csv). Hotel and itinerary DTOs take the country `name`. */
export interface Country {
  /** ISO 3166-1 alpha-2, e.g. "EG". */
  code: string;
  /** e.g. "Egypt". */
  name: string;
  /** ISO 4217 code of the country's currency, e.g. "EGP". */
  currency: string;
}

/** A seeded city. Hotel and itinerary DTOs take the city `name`. */
export interface City {
  /** Lowercase slug, e.g. "cairo". */
  cityId: string;
  /** e.g. "Cairo". */
  name: string;
  /** ISO 3166-1 alpha-2 of the city's country, e.g. "EG". */
  countryCode: string;
}

/** ISO 4217 currency code supported by the backend, e.g. "EGP". */
export type CurrencyCode = string;
