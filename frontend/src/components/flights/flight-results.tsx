import Link from "next/link";
import type { ReactNode } from "react";
import { LuggageIcon, PlaneIcon } from "lucide-react";

import { formatLocalStamp } from "@/components/airline/airport-time";
import { EmptyState } from "@/components/common/empty-state";
import { formatMoney } from "@/components/payments/money";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { CabinClass, FlightResultItem } from "./types";

export interface FlightResultsProps {
  flights: FlightResultItem[];
  /** Highlighted flight ID (e.g. when selecting outbound/return legs). */
  selectedFlightId?: string;
  /** Highlighted cabin class for the selected flight. */
  selectedCabinClass?: CabinClass;
  /** Optional selection handler; when omitted, links to flight details or booking. */
  onSelect?: (flight: FlightResultItem, cabinClass: CabinClass) => void;
  /** Custom builder for the flight details link (defaults to /flights/[id]). */
  detailsHref?: (flight: FlightResultItem) => string;
  /** Optional builder for direct booking links per cabin (used for one-way search). */
  bookHref?: (flight: FlightResultItem, cabinClass: CabinClass) => string;
  /** Seats needed on one flight (adults + children). Cabins below this are disabled. */
  requiredSeats?: number;
  /** Optional empty-state overrides. */
  emptyTitle?: ReactNode;
  emptyDescription?: ReactNode;
  emptyAction?: ReactNode;
}

/**
 * Shared FlightResults component (owned by Ziad, imported by Arwa for ITN-26).
 * Displays airline, flight number, local airport departure/arrival times (GEN-06),
 * duration, and selectable cabin categories with pricing and baggage allowance.
 */
export function FlightResults({
  flights,
  selectedFlightId,
  selectedCabinClass,
  onSelect,
  detailsHref = (f) => `/flights/${f.id}`,
  bookHref,
  requiredSeats = 1,
  emptyTitle = "No flights found",
  emptyDescription = "Try different dates, airports, or remove filters.",
  emptyAction,
}: FlightResultsProps) {
  if (flights.length === 0) {
    return (
      <EmptyState
        icon={<PlaneIcon />}
        title={emptyTitle}
        description={emptyDescription}
        action={emptyAction}
      />
    );
  }

  return (
    <div className="space-y-4">
      {flights.map((flight) => {
        const isSelected = flight.id === selectedFlightId;
        const lowestPrice =
          flight.cabins.length > 0
            ? Math.min(...flight.cabins.map((c) => c.price))
            : null;

        return (
          <Card
            key={flight.id}
            className={isSelected ? "border-primary ring-1 ring-primary" : undefined}
          >
            <CardHeader>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <CardTitle className="flex flex-wrap items-center gap-2 text-lg">
                    <span>{flight.airlineName}</span>
                    <Badge variant="outline">{flight.flightNumber}</Badge>
                  </CardTitle>
                  <CardDescription className="mt-1">
                    {flight.departureAirportName
                      ? `${flight.departureAirport} (${flight.departureAirportName})`
                      : flight.departureAirport}{" "}
                    →{" "}
                    {flight.arrivalAirportName
                      ? `${flight.arrivalAirport} (${flight.arrivalAirportName})`
                      : flight.arrivalAirport}
                  </CardDescription>
                </div>

                <div className="text-right">
                  {lowestPrice !== null && (
                    <p className="text-lg font-semibold">From {formatMoney(lowestPrice)}</p>
                  )}
                  <Badge variant="secondary">{flight.duration}</Badge>
                </div>
              </div>
            </CardHeader>

            <CardContent className="space-y-4">
              <div className="grid gap-2 rounded-md border bg-muted/30 p-3 text-sm sm:grid-cols-2">
                <div>
                  <span className="text-muted-foreground">Departure (local): </span>
                  <span className="font-medium">{formatLocalStamp(flight.departureTimeLocal)}</span>
                </div>
                <div>
                  <span className="text-muted-foreground">Arrival (local): </span>
                  <span className="font-medium">{formatLocalStamp(flight.arrivalTimeLocal)}</span>
                </div>
              </div>

              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {flight.cabins.map((cabin) => {
                  const cabinSelected =
                    isSelected && selectedCabinClass === cabin.cabinClass;
                  const soldOut = cabin.availableSeats <= 0;
                  // A flight can have some cabins with fewer seats than the party needs.
                  const notEnoughSeats =
                    !soldOut && cabin.availableSeats < requiredSeats;
                  const unavailable = soldOut || notEnoughSeats;

                  return (
                    <div
                      key={cabin.cabinClass}
                      className={`flex flex-col justify-between rounded-lg border p-3 ${
                        cabinSelected ? "border-primary bg-primary/5" : ""
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium">{cabin.cabinClass}</span>
                          <span className="font-semibold">{formatMoney(cabin.price)}</span>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {soldOut
                            ? "Sold out"
                            : notEnoughSeats
                              ? `Only ${cabin.availableSeats} seats left (need ${requiredSeats})`
                              : `${cabin.availableSeats} seats left`}
                        </p>
                        <p className="flex items-center gap-1 text-xs text-muted-foreground">
                          <LuggageIcon className="size-3.5" />
                          {cabin.freeBaggageCount} free bag(s) · {cabin.baggageMaxWeightKg}kg
                        </p>
                      </div>

                      {onSelect ? (
                        <Button
                          type="button"
                          size="sm"
                          className="mt-3 w-full"
                          variant={cabinSelected ? "default" : "outline"}
                          disabled={unavailable}
                          onClick={() => onSelect(flight, cabin.cabinClass)}
                        >
                          {cabinSelected
                            ? "Selected"
                            : notEnoughSeats
                              ? "Not enough seats"
                              : "Select"}
                        </Button>
                      ) : bookHref ? (
                        <Button
                          asChild={!unavailable}
                          size="sm"
                          className="mt-3 w-full"
                          variant="outline"
                          disabled={unavailable}
                        >
                          {soldOut ? (
                            <span>Sold out</span>
                          ) : notEnoughSeats ? (
                            <span>Not enough seats</span>
                          ) : (
                            <Link href={bookHref(flight, cabin.cabinClass)}>
                              Book {cabin.cabinClass}
                            </Link>
                          )}
                        </Button>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </CardContent>

            <CardFooter className="justify-between gap-2">
              <span className="text-xs text-muted-foreground">
                Extra bag: {formatMoney(flight.extraBagPrice)} (max {flight.maxExtraBagsPerPassenger}/pax)
              </span>
              <Button asChild variant="outline" size="sm">
                <Link href={detailsHref(flight)}>View flight details</Link>
              </Button>
            </CardFooter>
          </Card>
        );
      })}
    </div>
  );
}
