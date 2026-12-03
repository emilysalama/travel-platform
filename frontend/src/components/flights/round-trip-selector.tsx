"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { PaginationBar } from "@/components/common/pagination-bar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { FlightResults } from "./flight-results";
import type { CabinClass, FlightResultItem, PaginatedResponse } from "./types";

export function RoundTripSelector({
  outbound,
  returnFlights,
  adults,
  childrenCount,
  infants,
}: {
  outbound: PaginatedResponse<FlightResultItem>;
  returnFlights: PaginatedResponse<FlightResultItem>;
  adults: number;
  childrenCount: number;
  infants: number;
}) {
  const router = useRouter();
  const [selectedOutbound, setSelectedOutbound] = useState<{
    flight: FlightResultItem;
    cabin: CabinClass;
  } | null>(null);
  const [selectedReturn, setSelectedReturn] = useState<{
    flight: FlightResultItem;
    cabin: CabinClass;
  } | null>(null);

  const cabinMismatch =
    selectedOutbound &&
    selectedReturn &&
    selectedOutbound.cabin !== selectedReturn.cabin;

  function continueToBooking() {
    if (!selectedOutbound || !selectedReturn || cabinMismatch) return;
    const params = new URLSearchParams({
      flightId: selectedOutbound.flight.id,
      returnFlightId: selectedReturn.flight.id,
      cabinClass: selectedOutbound.cabin,
      adults: String(adults),
      children: String(childrenCount),
      infants: String(infants),
    });
    router.push(`/flights/book?${params.toString()}`);
  }

  return (
    <div className="space-y-8">
      {(selectedOutbound || selectedReturn) && (
        <Card className="border-primary/40 bg-muted/30">
          <CardContent className="flex flex-col gap-3 pt-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1 text-sm">
              <p>
                <span className="font-medium">Outbound:</span>{" "}
                {selectedOutbound
                  ? `${selectedOutbound.flight.flightNumber} (${selectedOutbound.cabin})`
                  : "Select an outbound flight below"}
              </p>
              <p>
                <span className="font-medium">Return:</span>{" "}
                {selectedReturn
                  ? `${selectedReturn.flight.flightNumber} (${selectedReturn.cabin})`
                  : "Select a return flight below"}
              </p>
              {cabinMismatch && (
                <p className="text-destructive">
                  Please select the same cabin class for both outbound and return flights.
                </p>
              )}
            </div>
            <Button
              disabled={!selectedOutbound || !selectedReturn || Boolean(cabinMismatch)}
              onClick={continueToBooking}
            >
              Continue to booking
            </Button>
          </CardContent>
        </Card>
      )}

      <section className="space-y-4">
        <h2 className="text-xl font-semibold">Outbound flights</h2>
        <FlightResults
          flights={outbound.data}
          requiredSeats={adults + childrenCount}
          selectedFlightId={selectedOutbound?.flight.id}
          selectedCabinClass={selectedOutbound?.cabin}
          onSelect={(flight, cabin) => setSelectedOutbound({ flight, cabin })}
          emptyTitle="No outbound flights found"
        />
        <PaginationBar
          page={outbound.meta.page}
          totalPages={outbound.meta.totalPages}
        />
      </section>

      <section className="space-y-4">
        <h2 className="text-xl font-semibold">Return flights</h2>
        <FlightResults
          flights={returnFlights.data}
          requiredSeats={adults + childrenCount}
          selectedFlightId={selectedReturn?.flight.id}
          selectedCabinClass={selectedReturn?.cabin}
          onSelect={(flight, cabin) => setSelectedReturn({ flight, cabin })}
          emptyTitle="No return flights found"
        />
        <PaginationBar
          page={returnFlights.meta.page}
          totalPages={returnFlights.meta.totalPages}
        />
      </section>
    </div>
  );
}
