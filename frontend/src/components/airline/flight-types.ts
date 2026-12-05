// Airline flight module types and constants (Member 2, Halla). Response and request shapes come
// from the generated Swagger types in schema.d.ts, so they follow the backend DTOs.
import type { components } from "@/lib/api/schema";

type Schemas = components["schemas"];

export type FlightDetails = Schemas["FlightDetailsResponseDto"];
export type FlightStatus = FlightDetails["status"];
export type CabinDetail = Schemas["CabinDetailDto"];
export type CabinClass = CabinDetail["cabinClass"];
export type CancellationTier = Schemas["CancellationTierDto"];

export type CreateFlightBody = Schemas["CreateFlightDto"];
export type SetCabinsBody = Schemas["SetFlightCabinsDto"];
export type SetBaggagePolicyBody = Schemas["SetFlightBaggagePolicyDto"];
export type SetCancellationPolicyBody = Schemas["SetFlightCancellationPolicyDto"];
export type UpdateScheduleBody = Schemas["UpdateScheduledFlightDto"];

// GET /api/flights/:id/bookings. Written by hand where the generated types are too loose:
// Swagger declares `meta` only by example and `seatNumber` without a type.
export interface FlightBookingPassenger {
  name: string;
  seatNumber: string | null;
}
export type FlightBookingItem = Omit<Schemas["AirlineFlightBookingItemDto"], "passengers"> & {
  passengers: FlightBookingPassenger[];
};
export interface FlightBookingsPage {
  data: FlightBookingItem[];
  meta: { page: number; limit: number; total: number; totalPages: number };
  remainingSeats: Schemas["RemainingCabinSeatsDto"][];
}

// GET /api/flights/mine?status=&page= (FLT-03, FLT-30). Hand-written until schema.d.ts is
// regenerated (gen:api writes into lib/, which is Emily's). Mirrors AirlineFlightListResponseDto.
export interface AirlineFlightListItem {
  id: string;
  flightNumber: string;
  departureAirport: string;
  departureAirportName: string;
  arrivalAirport: string;
  arrivalAirportName: string;
  departureTimeUtc: string;
  /** "YYYY-MM-DD HH:mm" at the departure airport, formatted by the backend. */
  departureTimeLocal: string;
  arrivalTimeUtc: string;
  arrivalTimeLocal: string;
  duration: string;
  status: FlightStatus;
  cabins: { cabinClass: CabinClass; totalSeats: number; availableSeats: number }[];
}
export interface AirlineFlightsPage {
  data: AirlineFlightListItem[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}

/** The list shows one status at a time; Scheduled first (soonest departure first). */
export const FLIGHT_STATUSES: readonly FlightStatus[] = ["Scheduled", "Departed", "Cancelled"];

/** POST /api/flights returns the stored flight document (its id is `_id`). */
export interface CreatedFlight {
  _id: string;
  flightNumber: string;
}

/** PATCH /api/flights/:id/cancel result. */
export interface CancelFlightResult {
  flightId: string;
  status: FlightStatus;
  alreadyCancelled: boolean;
  cancelledBookings: number;
  failedRefunds: number;
}

/** FLT-04: the four cabin classes, in display order. Each can appear at most once per flight. */
export const CABIN_CLASSES: readonly CabinClass[] = ["Economy", "Premium Economy", "Business", "First"];

/** Backend rule for schedule, cabin-price and policy edits: Scheduled and not yet departed. */
export function isEditableFlight(flight: Pick<FlightDetails, "status" | "departureTimeUtc">): boolean {
  return flight.status === "Scheduled" && new Date(flight.departureTimeUtc).getTime() > Date.now();
}

/** Prices are stored in the platform currency (PLATFORM_CURRENCY in the payments module). */
export const PLATFORM_CURRENCY = "USD";

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: PLATFORM_CURRENCY });

// TODO: swap to the shared money formatter (Abdelrahman) when it lands in develop.
export function formatMoney(amount: number): string {
  return money.format(amount);
}
