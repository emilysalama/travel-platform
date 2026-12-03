import Link from "next/link";
import type { ReactNode } from "react";
import { PlaneIcon } from "lucide-react";

import { EmptyState } from "@/components/common/empty-state";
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
  /** Optional selection handler; when omitted, links to flight details. */
  onSelect?: (flight: FlightResultItem, cabinClass: CabinClass) => void;
  /** Custom builder for the flight details link (defaults to /flights/[id]). */
  detailsHref?: (flight: FlightResultItem) => string;
  /** Optional empty-state overrides. */
  emptyTitle?: ReactNode;
  emptyDescription?: ReactNode;
  emptyAction?: ReactNode;
}

/**
 * Shared FlightResults component (owned by Ziad, imported by Arwa for ITN-26).
 * Placeholder layout with final exported props; full interactive UI arrives in the /flights PR.
 */
export function FlightResults({
  flights,
  selectedFlightId,
  selectedCabinClass,
  onSelect,
  detailsHref = (f) => `/flights/${f.id}`,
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
        return (
          <Card key={flight.id} className={isSelected ? "border-primary" : undefined}>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="text-lg">
                  {flight.airlineName} · {flight.flightNumber}
                </CardTitle>
                <Badge variant="secondary">{flight.duration}</Badge>
              </div>
              <CardDescription>
                {flight.departureAirport} ({flight.departureTimeLocal}) →{" "}
                {flight.arrivalAirport} ({flight.arrivalTimeLocal})
              </CardDescription>
            </CardHeader>

            <CardContent className="flex flex-wrap gap-2">
              {flight.cabins.map((cabin) => {
                const cabinSelected =
                  isSelected && selectedCabinClass === cabin.cabinClass;
                return onSelect ? (
                  <Button
                    key={cabin.cabinClass}
                    type="button"
                    size="sm"
                    variant={cabinSelected ? "default" : "outline"}
                    disabled={cabin.availableSeats <= 0}
                    onClick={() => onSelect(flight, cabin.cabinClass)}
                  >
                    {cabin.cabinClass} · ${cabin.price} ({cabin.availableSeats} left)
                  </Button>
                ) : (
                  <Badge key={cabin.cabinClass} variant="outline">
                    {cabin.cabinClass} · ${cabin.price} ({cabin.availableSeats} left)
                  </Badge>
                );
              })}
            </CardContent>

            <CardFooter className="gap-2">
              <Button asChild variant="outline" size="sm">
                <Link href={detailsHref(flight)}>View details</Link>
              </Button>
            </CardFooter>
          </Card>
        );
      })}
    </div>
  );
}
