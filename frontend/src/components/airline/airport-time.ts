// GEN-06 / FLT-03 airport local-time helpers (Member 2, Halla). STUB: final signatures, simple bodies.
// Pure functions (no "use client"), so server and client components can both use them.
// The backend stores flight times in UTC; each time is shown in its own airport's IANA time zone
// (Airport.timeZone, e.g. "Africa/Cairo"). Create/edit flight forms send the local
// "YYYY-MM-DDTHH:mm" string as typed; the backend converts it to UTC.
/* eslint-disable @typescript-eslint/no-unused-vars -- stub: parameters are final, bodies come in the implementation PR */

/** A UTC instant: an ISO string such as "2026-12-01T10:00:00Z", or a Date. */
export type UtcInput = string | Date;

export interface FormatAirportDateTimeOptions {
  /** Append the airport's UTC offset, e.g. "GMT+2". Default true. */
  showZone?: boolean;
}

function toIso(utc: UtcInput): string {
  return new Date(utc).toISOString();
}

/** Date and time at the airport, e.g. "Tue 1 Dec 2026, 12:00 GMT+2". */
export function formatAirportDateTime(
  utc: UtcInput,
  timeZone: string,
  options?: FormatAirportDateTimeOptions,
): string {
  return toIso(utc); // placeholder until GEN-12 implementation
}

/** Date at the airport, e.g. "Tue 1 Dec 2026". */
export function formatAirportDate(utc: UtcInput, timeZone: string): string {
  return toIso(utc).slice(0, 10); // placeholder until GEN-12 implementation
}

/** Time at the airport, e.g. "12:00". */
export function formatAirportTime(utc: UtcInput, timeZone: string): string {
  return toIso(utc).slice(11, 16); // placeholder until GEN-12 implementation
}

/** The airport's UTC offset at that instant (changes with daylight saving), e.g. "GMT+2". */
export function getAirportUtcOffset(utc: UtcInput, timeZone: string): string {
  return "GMT"; // placeholder until GEN-12 implementation
}

/** UTC instant → "YYYY-MM-DDTHH:mm" airport local time, to prefill <input type="datetime-local"> (FLT-05 edit). */
export function utcToAirportLocalInput(utc: UtcInput, timeZone: string): string {
  return toIso(utc).slice(0, 16); // placeholder until GEN-12 implementation
}

/**
 * "YYYY-MM-DDTHH:mm" airport local time → UTC ISO string, for previews and early client checks
 * (arrival after departure, departure not in the past). The request body still sends the local
 * string, and the backend's validation is the final word.
 */
export function airportLocalToUtc(local: string, timeZone: string): string {
  return new Date(`${local}:00Z`).toISOString(); // placeholder until GEN-12 implementation
}

/** Flight duration between two UTC instants, e.g. "5h 30m". */
export function formatFlightDuration(departureUtc: UtcInput, arrivalUtc: UtcInput): string {
  const minutes = Math.round((new Date(arrivalUtc).getTime() - new Date(departureUtc).getTime()) / 60_000);
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`; // placeholder until GEN-12 implementation
}
