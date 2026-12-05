// Early client checks for flight times entered in each airport's local time (FLT-03, FLT-05).
// They mirror the backend's rules so the moderator sees problems before submitting; the backend
// still validates everything and its errors are always shown.
import { airportLocalToUtc } from "./airport-time";

export interface FlightTimeInput {
  departureLocal: string;
  arrivalLocal: string;
  departureTimeZone: string;
  arrivalTimeZone: string;
}

export interface FlightTimeErrors {
  departureLocal?: string;
  arrivalLocal?: string;
}

export function checkFlightTimes(input: FlightTimeInput, now = Date.now()): FlightTimeErrors {
  const errors: FlightTimeErrors = {};
  let departure: number | null = null;
  let arrival: number | null = null;
  try {
    departure = new Date(airportLocalToUtc(input.departureLocal, input.departureTimeZone)).getTime();
  } catch (e) {
    errors.departureLocal = (e as Error).message;
  }
  try {
    arrival = new Date(airportLocalToUtc(input.arrivalLocal, input.arrivalTimeZone)).getTime();
  } catch (e) {
    errors.arrivalLocal = (e as Error).message;
  }
  if (departure !== null && departure <= now) errors.departureLocal = "Departure time must be in the future";
  if (departure !== null && arrival !== null && arrival <= departure) {
    errors.arrivalLocal = "Arrival time must be after departure time (compared in UTC)";
  }
  return errors;
}
