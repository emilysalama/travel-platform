"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeftRightIcon, SearchIcon } from "lucide-react";

import { FormAlert } from "@/components/common/error-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { AirportOption, CabinClass } from "./types";

export interface FlightSearchInitialValues {
  departureAirport: string;
  arrivalAirport: string;
  departureDate: string;
  returnDate: string;
  adults: number;
  children: number;
  infants: number;
  cabinClass: CabinClass | "";
  minPrice: string;
  maxPrice: string;
  sortBy: "price" | "duration" | "departureTime";
  sortOrder: "asc" | "desc";
}

const CABIN_OPTIONS: CabinClass[] = [
  "Economy",
  "Premium Economy",
  "Business",
  "First",
];

export function FlightSearchForm({
  airports,
  initial,
}: {
  airports: AirportOption[];
  initial: FlightSearchInitialValues;
}) {
  const router = useRouter();

  const [tripType, setTripType] = useState<"one-way" | "round-trip">(
    initial.returnDate ? "round-trip" : "one-way",
  );
  const [departureAirport, setDepartureAirport] = useState(initial.departureAirport);
  const [arrivalAirport, setArrivalAirport] = useState(initial.arrivalAirport);
  const [departureDate, setDepartureDate] = useState(initial.departureDate);
  const [returnDate, setReturnDate] = useState(initial.returnDate);
  const [adults, setAdults] = useState(String(initial.adults));
  const [children, setChildren] = useState(String(initial.children));
  const [infants, setInfants] = useState(String(initial.infants));
  const [cabinClass, setCabinClass] = useState<string>(initial.cabinClass || "all");
  const [minPrice, setMinPrice] = useState(initial.minPrice);
  const [maxPrice, setMaxPrice] = useState(initial.maxPrice);
  const [sortBy, setSortBy] = useState<"price" | "duration" | "departureTime">(
    initial.sortBy,
  );
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">(initial.sortOrder);
  const [error, setError] = useState<string | null>(null);

  function swapAirports() {
    setDepartureAirport(arrivalAirport);
    setArrivalAirport(departureAirport);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!departureAirport || !arrivalAirport) {
      setError("Please select both departure and arrival airports.");
      return;
    }
    if (departureAirport === arrivalAirport) {
      setError("Departure and arrival airports must be different.");
      return;
    }
    if (!departureDate) {
      setError("Please choose a departure date.");
      return;
    }
    if (tripType === "round-trip") {
      if (!returnDate) {
        setError("Please choose a return date for a round-trip search.");
        return;
      }
      if (returnDate < departureDate) {
        setError("Return date must be on or after the departure date.");
        return;
      }
    }

    const adultsNum = Number(adults) || 0;
    const childrenNum = Number(children) || 0;
    const infantsNum = Number(infants) || 0;
    if (adultsNum < 1) {
      setError("At least 1 adult passenger is required.");
      return;
    }
    if (infantsNum > adultsNum) {
      setError("Number of infants cannot exceed number of adults.");
      return;
    }

    const minNum = minPrice.trim() ? Number(minPrice) : undefined;
    const maxNum = maxPrice.trim() ? Number(maxPrice) : undefined;
    if (minNum !== undefined && minNum < 0) {
      setError("Minimum price cannot be negative.");
      return;
    }
    if (maxNum !== undefined && maxNum < 0) {
      setError("Maximum price cannot be negative.");
      return;
    }
    if (minNum !== undefined && maxNum !== undefined && minNum > maxNum) {
      setError("Minimum price cannot be greater than maximum price.");
      return;
    }

    const params = new URLSearchParams();
    params.set("from", departureAirport);
    params.set("to", arrivalAirport);
    params.set("date", departureDate);
    if (tripType === "round-trip" && returnDate) {
      params.set("returnDate", returnDate);
    }
    params.set("adults", String(adultsNum));
    if (childrenNum > 0) params.set("children", String(childrenNum));
    if (infantsNum > 0) params.set("infants", String(infantsNum));
    if (cabinClass && cabinClass !== "all") params.set("cabinClass", cabinClass);
    if (minNum !== undefined) params.set("minPrice", String(minNum));
    if (maxNum !== undefined) params.set("maxPrice", String(maxNum));
    params.set("sortBy", sortBy);
    params.set("sortOrder", sortOrder);
    params.set("page", "1");

    router.push(`/flights?${params.toString()}`);
  }

  return (
    <Card className="mb-6">
      <CardContent className="pt-6">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant={tripType === "one-way" ? "default" : "outline"}
              onClick={() => setTripType("one-way")}
            >
              One-way
            </Button>
            <Button
              type="button"
              size="sm"
              variant={tripType === "round-trip" ? "default" : "outline"}
              onClick={() => setTripType("round-trip")}
            >
              Round-trip
            </Button>
          </div>

          <FormAlert message={error} />

          <div className="grid gap-4 md:grid-cols-12">
            <div className="space-y-1.5 md:col-span-3">
              <Label htmlFor="from-airport">From</Label>
              <Select value={departureAirport} onValueChange={setDepartureAirport}>
                <SelectTrigger id="from-airport" className="w-full">
                  <SelectValue placeholder="Departure airport" />
                </SelectTrigger>
                <SelectContent>
                  {airports.map((a) => (
                    <SelectItem key={a.iataCode} value={a.iataCode}>
                      {a.iataCode} — {a.city} ({a.name})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-end justify-center md:col-span-1">
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="Swap airports"
                onClick={swapAirports}
              >
                <ArrowLeftRightIcon className="size-4" />
              </Button>
            </div>

            <div className="space-y-1.5 md:col-span-3">
              <Label htmlFor="to-airport">To</Label>
              <Select value={arrivalAirport} onValueChange={setArrivalAirport}>
                <SelectTrigger id="to-airport" className="w-full">
                  <SelectValue placeholder="Arrival airport" />
                </SelectTrigger>
                <SelectContent>
                  {airports.map((a) => (
                    <SelectItem key={a.iataCode} value={a.iataCode}>
                      {a.iataCode} — {a.city} ({a.name})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5 md:col-span-2">
              <Label htmlFor="departure-date">Departure date</Label>
              <Input
                id="departure-date"
                type="date"
                value={departureDate}
                onChange={(e) => setDepartureDate(e.target.value)}
                required
              />
            </div>

            {tripType === "round-trip" && (
              <div className="space-y-1.5 md:col-span-3">
                <Label htmlFor="return-date">Return date</Label>
                <Input
                  id="return-date"
                  type="date"
                  value={returnDate}
                  min={departureDate || undefined}
                  onChange={(e) => setReturnDate(e.target.value)}
                  required
                />
              </div>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-7">
            <div className="space-y-1.5">
              <Label htmlFor="adults">Adults (12+)</Label>
              <Input
                id="adults"
                type="number"
                min={1}
                value={adults}
                onChange={(e) => setAdults(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="children">Children (2–11)</Label>
              <Input
                id="children"
                type="number"
                min={0}
                value={children}
                onChange={(e) => setChildren(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="infants">Infants (&lt;2)</Label>
              <Input
                id="infants"
                type="number"
                min={0}
                value={infants}
                onChange={(e) => setInfants(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cabin-class">Cabin</Label>
              <Select value={cabinClass} onValueChange={setCabinClass}>
                <SelectTrigger id="cabin-class" className="w-full">
                  <SelectValue placeholder="All cabins" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All cabins</SelectItem>
                  {CABIN_OPTIONS.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="min-price">Min price ($)</Label>
              <Input
                id="min-price"
                type="number"
                min={0}
                placeholder="0"
                value={minPrice}
                onChange={(e) => setMinPrice(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="max-price">Max price ($)</Label>
              <Input
                id="max-price"
                type="number"
                min={0}
                placeholder="Any"
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sort-by">Sort by</Label>
              <div className="flex gap-1.5">
                <Select
                  value={sortBy}
                  onValueChange={(v) =>
                    setSortBy(v as "price" | "duration" | "departureTime")
                  }
                >
                  <SelectTrigger id="sort-by" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="price">Price</SelectItem>
                    <SelectItem value="duration">Duration</SelectItem>
                    <SelectItem value="departureTime">Departure</SelectItem>
                  </SelectContent>
                </Select>
                <Select
                  value={sortOrder}
                  onValueChange={(v) => setSortOrder(v as "asc" | "desc")}
                >
                  <SelectTrigger aria-label="Sort order" className="w-24">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="asc">Asc</SelectItem>
                    <SelectItem value="desc">Desc</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <Button type="submit">
              <SearchIcon className="mr-2 size-4" />
              Search flights
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
