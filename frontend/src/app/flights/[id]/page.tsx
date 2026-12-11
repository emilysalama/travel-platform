import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LuggageIcon, ShieldCheckIcon } from "lucide-react";

import { formatLocalStamp } from "@/components/airline/airport-time";
import { ErrorState } from "@/components/common/error-state";
import { PageContainer, PageHeader } from "@/components/common/page";
import type { FlightResultItem } from "@/components/flights/types";
import { formatMoney } from "@/components/payments/money";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { publicFetch } from "@/lib/api/server";
import { ApiError } from "@/lib/api/shared";

// Dynamic SSR (PDF Section 9): cabin seat counts and flight status change in real time.
export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function first(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

async function loadFlight(id: string): Promise<FlightResultItem> {
  return publicFetch<FlightResultItem>(`/flights/${id}`, { revalidate: 0 });
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  try {
    const flight = await publicFetch<FlightResultItem>(`/flights/${id}`, {
      revalidate: 60,
    });
    return {
      title: `${flight.airlineName} ${flight.flightNumber} (${flight.departureAirport} → ${flight.arrivalAirport})`,
      description: `Flight details, cabin pricing, baggage allowance, and cancellation policy for ${flight.airlineName} ${flight.flightNumber}.`,
    };
  } catch {
    return { title: "Flight details" };
  }
}

export default async function FlightDetailsPage({ params, searchParams }: Props) {
  const { id } = await params;
  const sp = await searchParams;

  const adults = Math.max(1, Number(first(sp.adults) || "1") || 1);
  const childrenCount = Math.max(0, Number(first(sp.children) || "0") || 0);
  const infants = Math.max(0, Number(first(sp.infants) || "0") || 0);
  const passengerQuery = `adults=${adults}&children=${childrenCount}&infants=${infants}`;

  let flight: FlightResultItem | null = null;
  let loadError: unknown = null;
  try {
    flight = await loadFlight(id);
  } catch (err) {
    // 404: unknown flight. 400: malformed id. Both are "not found" to the user.
    if (err instanceof ApiError && (err.status === 404 || err.status === 400)) {
      notFound();
    }
    loadError = err;
  }

  if (loadError) {
    return (
      <PageContainer>
        <PageHeader title="Flight details" />
        <ErrorState title="Could not load flight details" error={loadError} />
      </PageContainer>
    );
  }

  if (!flight) notFound();

  const sortedTiers = [...(flight.cancellationPolicy ?? [])].sort(
    (a, b) => b.daysBeforeDeparture - a.daysBeforeDeparture,
  );
  const isBookable = flight.status === "Scheduled";
  const requiredSeats = adults + childrenCount;

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-2">
            {flight.airlineName} · {flight.flightNumber}
            <Badge variant={isBookable ? "default" : "secondary"}>
              {flight.status}
            </Badge>
          </span>
        }
        description={`${flight.departureAirport} → ${flight.arrivalAirport} · Duration ${flight.duration}`}
        actions={
          <Button asChild variant="outline">
            <Link href="/flights">Back to flight search</Link>
          </Button>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>Schedule &amp; Route</CardTitle>
          <CardDescription>
            All departure and arrival times are shown in each airport&apos;s local time zone.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-lg border p-4">
            <p className="text-xs font-medium uppercase text-muted-foreground">
              Departure
            </p>
            <p className="mt-1 text-lg font-semibold">
              {flight.departureAirport}
              {flight.departureAirportName ? ` — ${flight.departureAirportName}` : ""}
            </p>
            <p className="mt-1 text-sm">{formatLocalStamp(flight.departureTimeLocal)}</p>
          </div>

          <div className="rounded-lg border p-4">
            <p className="text-xs font-medium uppercase text-muted-foreground">
              Arrival
            </p>
            <p className="mt-1 text-lg font-semibold">
              {flight.arrivalAirport}
              {flight.arrivalAirportName ? ` — ${flight.arrivalAirportName}` : ""}
            </p>
            <p className="mt-1 text-sm">{formatLocalStamp(flight.arrivalTimeLocal)}</p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Cabin Classes &amp; Baggage Allowance</CardTitle>
          <CardDescription>
            Select a cabin to enter passenger details and proceed to booking.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Cabin</TableHead>
                <TableHead>Price / Seat</TableHead>
                <TableHead>Seats Remaining</TableHead>
                <TableHead>Free Baggage</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {flight.cabins.map((cabin) => {
                const soldOut = cabin.availableSeats <= 0;
                const notEnoughSeats = !soldOut && cabin.availableSeats < requiredSeats;
                const canBook = isBookable && !soldOut && !notEnoughSeats;
                return (
                  <TableRow key={cabin.cabinClass}>
                    <TableCell className="font-medium">{cabin.cabinClass}</TableCell>
                    <TableCell>{formatMoney(cabin.price)}</TableCell>
                    <TableCell>
                      {cabin.availableSeats} / {cabin.totalSeats}
                    </TableCell>
                    <TableCell>
                      {cabin.freeBaggageCount} bag(s) up to {cabin.baggageMaxWeightKg} kg each
                    </TableCell>
                    <TableCell className="text-right">
                      {canBook ? (
                        <Button asChild size="sm">
                          <Link
                            href={`/flights/book?flightId=${flight.id}&cabinClass=${encodeURIComponent(cabin.cabinClass)}&${passengerQuery}`}
                          >
                            Book {cabin.cabinClass}
                          </Link>
                        </Button>
                      ) : (
                        <Button size="sm" disabled>
                          {!isBookable
                            ? flight.status
                            : soldOut
                              ? "Sold out"
                              : `Need ${requiredSeats} seats`}
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <LuggageIcon className="size-4" />
              Extra Baggage Policy
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p>
              <span className="text-muted-foreground">Price per extra bag: </span>
              <span className="font-medium">{formatMoney(flight.extraBagPrice)}</span>
            </p>
            <p>
              <span className="text-muted-foreground">Max extra bags per passenger: </span>
              <span className="font-medium">{flight.maxExtraBagsPerPassenger}</span>
            </p>
            <p className="text-xs text-muted-foreground">
              Each extra bag follows the selected cabin&apos;s maximum weight limit.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldCheckIcon className="size-4" />
              Cancellation &amp; Refund Policy
            </CardTitle>
          </CardHeader>
          <CardContent className="text-sm">
            {sortedTiers.length === 0 ? (
              <p className="text-muted-foreground">
                No refund tiers defined for this flight (0% refund upon user cancellation).
              </p>
            ) : (
              <ul className="space-y-1.5">
                {sortedTiers.map((tier) => (
                  <li
                    key={tier.daysBeforeDeparture}
                    className="flex items-center justify-between border-b pb-1 last:border-b-0"
                  >
                    <span>
                      {tier.daysBeforeDeparture}+ days before departure
                    </span>
                    <Badge variant="outline">{tier.refundPercentage}% refund</Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </PageContainer>
  );
}
