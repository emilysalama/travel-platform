"use client";
// Shows which clock a datetime-local field uses, e.g. "Local time at CAI (GMT+2)".
import { FieldDescription } from "@/components/ui/field";
import { airportLocalToUtc, getAirportUtcOffset } from "./airport-time";
import { useAirport } from "./use-reference-data";

export function LocalTimeHint({ iataCode, local }: { iataCode: string | null | undefined; local?: string }) {
  const airport = useAirport(iataCode);
  if (!airport) return <FieldDescription>Pick the airport first: the time is its local time.</FieldDescription>;
  let offset = "";
  try {
    // The offset depends on the date (daylight saving), so use the typed date when it is valid.
    offset = getAirportUtcOffset(local ? airportLocalToUtc(local, airport.timeZone) : new Date(), airport.timeZone);
  } catch {
    offset = getAirportUtcOffset(new Date(), airport.timeZone);
  }
  return (
    <FieldDescription>
      Local time at {airport.iataCode} ({offset}, {airport.timeZone}).
    </FieldDescription>
  );
}
