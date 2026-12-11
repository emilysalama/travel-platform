// GEN-06 / FLT-03 airport local-time helpers (Member 2, Halla).
// Pure functions (no "use client"), so server and client components can both use them.
// The backend stores flight times in UTC; each time is shown in its own airport's IANA time zone
// (Airport.timeZone, e.g. "Africa/Cairo"). Create/edit flight forms send the local
// "YYYY-MM-DDTHH:mm" string as typed; the backend converts it to UTC.
// Everything uses the built-in Intl API: the browser/Node time-zone database handles daylight saving.

/** A UTC instant: an ISO string such as "2026-12-01T10:00:00Z", or a Date. */
export type UtcInput = string | Date;

export interface FormatAirportDateTimeOptions {
  /** Append the airport's UTC offset, e.g. "GMT+2". Default true. */
  showZone?: boolean;
}

const LOCALE = "en-GB"; // 24-hour clock, "Tue 1 Dec 2026"
const LOCAL_INPUT = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

// Creating an Intl.DateTimeFormat is slow, so keep one per (kind, time zone).
const formatters = new Map<string, Intl.DateTimeFormat>();
function formatter(kind: string, timeZone: string, options: Intl.DateTimeFormatOptions) {
  const key = `${kind}|${timeZone}`;
  let f = formatters.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat(LOCALE, { timeZone, ...options });
    formatters.set(key, f);
  }
  return f;
}

const DATE: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "short", year: "numeric" };
const TIME: Intl.DateTimeFormatOptions = { hour: "2-digit", minute: "2-digit", hourCycle: "h23" };
const PARTS: Intl.DateTimeFormatOptions = {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
};

function toDate(utc: UtcInput): Date {
  return utc instanceof Date ? utc : new Date(utc);
}

/** Wall-clock fields of `date` at `timeZone`. */
function wallClock(date: Date, timeZone: string) {
  const parts: Record<string, number> = {};
  for (const p of formatter("parts", timeZone, PARTS).formatToParts(date)) {
    if (p.type !== "literal") parts[p.type] = Number(p.value);
  }
  return parts as Record<"year" | "month" | "day" | "hour" | "minute" | "second", number>;
}

/** How far `timeZone` is ahead of UTC at `date`, in milliseconds (Cairo in winter: +2 h). */
function offsetMs(date: Date, timeZone: string): number {
  const w = wallClock(date, timeZone);
  const asUtc = Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute, w.second);
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Date and time at the airport, e.g. "Tue 1 Dec 2026, 12:00 GMT+2". */
export function formatAirportDateTime(
  utc: UtcInput,
  timeZone: string,
  options: FormatAirportDateTimeOptions = {},
): string {
  const { showZone = true } = options;
  const text = `${formatAirportDate(utc, timeZone)}, ${formatAirportTime(utc, timeZone)}`;
  return showZone ? `${text} ${getAirportUtcOffset(utc, timeZone)}` : text;
}

/** Date at the airport, e.g. "Tue 1 Dec 2026". */
export function formatAirportDate(utc: UtcInput, timeZone: string): string {
  return formatter("date", timeZone, DATE).format(toDate(utc));
}

/** Time at the airport, e.g. "12:00". */
export function formatAirportTime(utc: UtcInput, timeZone: string): string {
  return formatter("time", timeZone, TIME).format(toDate(utc));
}

/** The airport's UTC offset at that instant (changes with daylight saving), e.g. "GMT+2". */
export function getAirportUtcOffset(utc: UtcInput, timeZone: string): string {
  const parts = formatter("zone", timeZone, { timeZoneName: "shortOffset" }).formatToParts(toDate(utc));
  return parts.find((p) => p.type === "timeZoneName")?.value ?? "UTC";
}

/** UTC instant → "YYYY-MM-DDTHH:mm" airport local time, to prefill <input type="datetime-local"> (FLT-05 edit). */
export function utcToAirportLocalInput(utc: UtcInput, timeZone: string): string {
  const w = wallClock(toDate(utc), timeZone);
  return `${w.year}-${pad(w.month)}-${pad(w.day)}T${pad(w.hour)}:${pad(w.minute)}`;
}

/**
 * "YYYY-MM-DDTHH:mm" airport local time → UTC ISO string, for previews and early client checks
 * (arrival after departure, departure not in the past). The request body still sends the local
 * string, and the backend's validation is the final word.
 * Throws a RangeError, like the backend, when `local` is not in that format, does not exist at the
 * airport (skipped by a daylight-saving jump) or is ambiguous (repeated when the clocks go back).
 */
export function airportLocalToUtc(local: string, timeZone: string): string {
  const m = LOCAL_INPUT.exec(local);
  if (!m) throw new RangeError(`Expected local time as YYYY-MM-DDTHH:mm, got "${local}"`);
  const [, y, mo, d, h, mi] = m.map(Number);
  const wall = Date.UTC(y, mo - 1, d, h, mi);
  // The zone's offset a day before and a day after covers both sides of any daylight-saving
  // change. Keep the candidates that really show `local` on the airport's clock.
  const DAY = 86_400_000;
  const candidates = new Set([wall - offsetMs(new Date(wall - DAY), timeZone), wall - offsetMs(new Date(wall + DAY), timeZone)]);
  const matches = [...candidates].filter((utc) => utcToAirportLocalInput(new Date(utc), timeZone) === local);
  if (matches.length === 0) throw new RangeError(`Local date/time ${local} does not exist in ${timeZone}`);
  if (matches.length > 1) throw new RangeError(`Local date/time ${local} is ambiguous in ${timeZone}`);
  return new Date(matches[0]).toISOString();
}

const STAMP = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/;
const STAMP_DATE = new Intl.DateTimeFormat(LOCALE, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** Backend local-time text "2026-12-27 01:28" -> "27 Dec 2026, 01:28" (already in the airport's zone). */
export function formatLocalStamp(value: string): string {
  const m = STAMP.exec(value);
  if (!m) return value;
  const [, y, mo, d, h, mi] = m;
  return `${STAMP_DATE.format(new Date(Date.UTC(Number(y), Number(mo) - 1, Number(d))))}, ${h}:${mi}`;
}

/** Flight duration between two UTC instants, e.g. "5h 30m". */
export function formatFlightDuration(departureUtc: UtcInput, arrivalUtc: UtcInput): string {
  const minutes = Math.max(0, Math.round((toDate(arrivalUtc).getTime() - toDate(departureUtc).getTime()) / 60_000));
  return `${Math.floor(minutes / 60)}h ${pad(minutes % 60)}m`;
}
