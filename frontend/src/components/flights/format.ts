import type { AirportOption } from "./types";

// GEN-06: flight times must be shown in each airport's local time zone.
// Booking responses only carry UTC timestamps, so the airport reference list
// supplies the IANA time zone for each segment's departure/arrival airport.

const FALLBACK_TIME_ZONE = "UTC";

function safeTimeZone(timeZone: string | undefined): string {
  if (!timeZone) return FALLBACK_TIME_ZONE;
  try {
    // Throws for an unknown IANA zone.
    new Intl.DateTimeFormat("en-GB", { timeZone });
    return timeZone;
  } catch {
    return FALLBACK_TIME_ZONE;
  }
}

export function airportTimeZone(
  airports: AirportOption[],
  iataCode: string,
): string {
  const airport = airports.find((a) => a.iataCode === iataCode);
  return safeTimeZone(airport?.timeZone);
}

export function formatAirportDateTime(
  iso: string,
  timeZone: string | undefined,
): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: safeTimeZone(timeZone),
    timeZoneName: "short",
  }).format(new Date(iso));
}
