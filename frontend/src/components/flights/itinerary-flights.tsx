"use client";

import { useState } from "react";
import { SearchIcon } from "lucide-react";

import { EmptyState } from "@/components/common/empty-state";
import { ErrorState, FormAlert } from "@/components/common/error-state";
import { ListSkeleton } from "@/components/common/loading";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { apiFetch } from "@/lib/api/client";
import { FlightResults } from "./flight-results";
import { RoundTripSelector } from "./round-trip-selector";
import type {
  AirportOption,
  FlightResultItem,
  PaginatedResponse,
  RoundTripSearchResponse,
} from "./types";

// The itinerary search loads one page of results for each direction, so it can
// reuse the shared selector by wrapping the arrays in a paginated response.
function toPage(
  flights: FlightResultItem[],
): PaginatedResponse<FlightResultItem> {
  return {
    data: flights,
    meta: { page: 1, limit: flights.length, total: flights.length, totalPages: 1 },
  };
}

export interface ItineraryFlightLeg {
  fromCity: string;
  toCity: string;
  fromDay: number;
  toDay: number;
  date: string;
  flights: FlightResultItem[];
  note?: string;
}

export function ItineraryFlights({
  firstCity,
  startDate,
  lastDayDate,
  airports,
  legs,
}: {
  firstCity?: string;
  startDate: string;
  lastDayDate: string;
  airports: AirportOption[];
  legs: ItineraryFlightLeg[];
}) {
  const destinationAirports = firstCity
    ? airports.filter(
        (a) => a.city.toLowerCase() === firstCity.toLowerCase(),
      )
    : [];

  const [originAirport, setOriginAirport] = useState("");
  const [destAirport, setDestAirport] = useState(
    destinationAirports[0]?.iataCode ?? "",
  );
  const [tripType, setTripType] = useState<"one-way" | "round-trip">("round-trip");
  const [departureDate, setDepartureDate] = useState(startDate.slice(0, 10));
  const [returnDate, setReturnDate] = useState(lastDayDate.slice(0, 10));
  const [adults, setAdults] = useState("1");

  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<unknown>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [outboundResults, setOutboundResults] = useState<FlightResultItem[] | null>(null);
  const [returnResults, setReturnResults] = useState<FlightResultItem[] | null>(null);
  // Remount the selector after each search so a stale outbound/return selection
  // can never be submitted against a new list of flights.
  const [searchSeq, setSearchSeq] = useState(0);

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    setValidationError(null);
    setSearchError(null);

    if (!originAirport || !destAirport) {
      setValidationError("Select both origin and destination airports.");
      return;
    }
    if (originAirport === destAirport) {
      setValidationError("Origin and destination airports must be different.");
      return;
    }

    setSearching(true);
    setOutboundResults(null);
    setReturnResults(null);
    try {
      const res = await apiFetch<
        PaginatedResponse<FlightResultItem> | RoundTripSearchResponse
      >("/flights/search", {
        query: {
          departureAirport: originAirport,
          arrivalAirport: destAirport,
          departureDate,
          returnDate: tripType === "round-trip" ? returnDate : undefined,
          adults: Math.max(1, Number(adults) || 1),
        },
      });

      if ("outbound" in res && "returnFlights" in res) {
        setOutboundResults(res.outbound.data);
        setReturnResults(res.returnFlights.data);
      } else {
        setOutboundResults(res.data);
        setReturnResults(null);
      }
      setSearchSeq((seq) => seq + 1);
    } catch (err) {
      setSearchError(err);
    } finally {
      setSearching(false);
    }
  }

  return (
    <div className="space-y-8">
      <Card>
        <CardHeader>
          <CardTitle>Fly to {firstCity || "your destination"}</CardTitle>
          <CardDescription>
            Search one-way or round-trip flights from your origin airport to{" "}
            {firstCity || "the itinerary's first city"}. Dates default to your
            itinerary&apos;s start and end dates.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {destinationAirports.length === 0 ? (
            <EmptyState
              title="No seeded airport for first city"
              description={
                firstCity
                  ? `No airport found in reference data for "${firstCity}".`
                  : "Add at least one day to your itinerary to search flights."
              }
            />
          ) : (
            <form onSubmit={handleSearch} className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={tripType === "round-trip" ? "default" : "outline"}
                  onClick={() => setTripType("round-trip")}
                >
                  Round-trip
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={tripType === "one-way" ? "default" : "outline"}
                  onClick={() => setTripType("one-way")}
                >
                  One-way
                </Button>
              </div>

              <FormAlert message={validationError} />

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                <div className="space-y-1.5">
                  <Label>Origin airport</Label>
                  <Select value={originAirport} onValueChange={setOriginAirport}>
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Choose origin" />
                    </SelectTrigger>
                    <SelectContent>
                      {airports.map((a) => (
                        <SelectItem key={a.iataCode} value={a.iataCode}>
                          {a.iataCode} — {a.city}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label>Destination airport ({firstCity})</Label>
                  <Select value={destAirport} onValueChange={setDestAirport}>
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Choose destination" />
                    </SelectTrigger>
                    <SelectContent>
                      {destinationAirports.map((a) => (
                        <SelectItem key={a.iataCode} value={a.iataCode}>
                          {a.iataCode} — {a.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label>Outbound date</Label>
                  <Input
                    type="date"
                    value={departureDate}
                    onChange={(e) => setDepartureDate(e.target.value)}
                    required
                  />
                </div>

                {tripType === "round-trip" && (
                  <div className="space-y-1.5">
                    <Label>Return date</Label>
                    <Input
                      type="date"
                      value={returnDate}
                      min={departureDate}
                      onChange={(e) => setReturnDate(e.target.value)}
                      required
                    />
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label>Adults</Label>
                  <Input
                    type="number"
                    min={1}
                    value={adults}
                    onChange={(e) => setAdults(e.target.value)}
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <Button type="submit" disabled={searching}>
                  <SearchIcon className="mr-2 size-4" />
                  Search flights
                </Button>
              </div>
            </form>
          )}
        </CardContent>
      </Card>

      {searching && <ListSkeleton rows={2} />}
      {Boolean(searchError) && (
        <ErrorState title="Could not search flights" error={searchError} />
      )}

      {outboundResults !== null && !searching && (
        tripType === "round-trip" && returnResults !== null ? (
          <RoundTripSelector
            key={searchSeq}
            outbound={toPage(outboundResults)}
            returnFlights={toPage(returnResults)}
            adults={Math.max(1, Number(adults) || 1)}
            childrenCount={0}
            infants={0}
          />
        ) : (
          <section className="space-y-4">
            <h2 className="text-xl font-semibold">Outbound flights</h2>
            <FlightResults
              flights={outboundResults}
              requiredSeats={Math.max(1, Number(adults) || 1)}
              bookHref={(f, cabin) =>
                `/flights/book?flightId=${f.id}&cabinClass=${encodeURIComponent(cabin)}&adults=${Math.max(1, Number(adults) || 1)}`
              }
            />
          </section>
        )
      )}

      {legs.length > 0 && (
        <section className="space-y-6">
          <h2 className="text-xl font-semibold">City-to-city itinerary legs</h2>
          {legs.map((leg, idx) => (
            <div key={idx} className="space-y-3">
              <h3 className="text-base font-medium">
                Day {leg.fromDay} → Day {leg.toDay}: {leg.fromCity} to {leg.toCity} ({leg.date})
              </h3>
              <FlightResults
                flights={leg.flights}
                emptyTitle={leg.note ?? "No flights found for this leg"}
                emptyDescription="Try searching manually on the Flights page."
                bookHref={(f, cabin) =>
                  `/flights/book?flightId=${f.id}&cabinClass=${encodeURIComponent(cabin)}`
                }
              />
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
