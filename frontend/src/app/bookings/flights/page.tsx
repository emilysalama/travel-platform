import type { Metadata } from "next";
import Link from "next/link";
import { PlaneIcon } from "lucide-react";

import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { PageContainer, PageHeader } from "@/components/common/page";
import { PaginationBar } from "@/components/common/pagination-bar";
import {
  airportTimeZone,
  formatAirportDateTime,
} from "@/components/flights/format";
import type {
  AirportOption,
  FlightBookingResponse,
} from "@/components/flights/types";
import { BookingStatusBadge } from "@/components/payments/booking-status-badge";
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
import { publicFetch, serverFetch } from "@/lib/api/server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "My Flight Bookings",
};

const PAGE_SIZE = 10;

type Category = "upcoming" | "past" | "cancelled";

function parseCategory(raw: string | string[] | undefined): Category {
  const val = Array.isArray(raw) ? raw[0] : raw;
  if (val === "past" || val === "cancelled") return val;
  return "upcoming";
}

export default async function MyFlightBookingsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const category = parseCategory(sp.category);
  const pageRaw = Array.isArray(sp.page) ? sp.page[0] : sp.page;
  const page = Math.max(1, Number(pageRaw || "1") || 1);

  let bookings: FlightBookingResponse[] = [];
  let loadError: unknown = null;

  try {
    bookings = await serverFetch<FlightBookingResponse[]>("/flight-bookings", {
      query: { category },
    });
  } catch (err) {
    loadError = err;
  }

  // Airport time zones are used to show local flight times (GEN-06).
  let airports: AirportOption[] = [];
  try {
    airports = await publicFetch<AirportOption[]>("/airports", {
      revalidate: 3600,
    });
  } catch {
    // Non-fatal: times fall back to UTC if reference data is unavailable.
  }

  const totalPages = Math.max(1, Math.ceil(bookings.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paged = bookings.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const tabs: { key: Category; label: string }[] = [
    { key: "upcoming", label: "Upcoming" },
    { key: "past", label: "Past" },
    { key: "cancelled", label: "Cancelled / Expired" },
  ];

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        title="My flight bookings"
        description="View your upcoming, past, cancelled, and expired flight reservations."
        actions={
          <Button asChild>
            <Link href="/flights">Search flights</Link>
          </Button>
        }
      />

      <div className="flex flex-wrap gap-2">
        {tabs.map((tab) => (
          <Button
            key={tab.key}
            asChild
            size="sm"
            variant={category === tab.key ? "default" : "outline"}
          >
            <Link href={`/bookings/flights?category=${tab.key}`}>{tab.label}</Link>
          </Button>
        ))}
      </div>

      {loadError ? (
        <ErrorState title="Could not load flight bookings" error={loadError} />
      ) : paged.length === 0 ? (
        <EmptyState
          icon={<PlaneIcon />}
          title={
            category === "cancelled"
              ? "No cancelled or expired flight bookings"
              : `No ${category} flight bookings`
          }
          description={
            category === "upcoming"
              ? "When you book a flight, it will appear here."
              : category === "cancelled"
                ? "You have no cancelled or expired flight bookings."
                : `You have no ${category} flight bookings.`
          }
          action={
            category === "upcoming" ? (
              <Button asChild variant="outline">
                <Link href="/flights">Find a flight</Link>
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          <div className="space-y-4">
            {paged.map((booking) => {
              const outbound = booking.segments[0];
              const returnSeg = booking.segments[1];

              return (
                <Card key={booking.id}>
                  <CardHeader>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <CardTitle className="flex flex-wrap items-center gap-2 text-lg">
                        <span>{booking.bookingReference}</span>
                        <BookingStatusBadge status={booking.status} />
                        {booking.isRoundTrip && (
                          <Badge variant="outline">Round-trip</Badge>
                        )}
                      </CardTitle>
                      <span className="font-semibold">
                        {formatMoney(booking.totalAmount, booking.currency)}
                      </span>
                    </div>
                    {outbound && (
                      <CardDescription>
                        {outbound.airlineName} {outbound.flightNumber} ·{" "}
                        {outbound.departureAirport} → {outbound.arrivalAirport} ·{" "}
                        {formatAirportDateTime(
                          outbound.departureTime,
                          airportTimeZone(airports, outbound.departureAirport),
                        )}
                        {returnSeg &&
                          ` | Return: ${returnSeg.flightNumber} (${returnSeg.departureAirport} → ${returnSeg.arrivalAirport}) · ${formatAirportDateTime(
                            returnSeg.departureTime,
                            airportTimeZone(
                              airports,
                              returnSeg.departureAirport,
                            ),
                          )}`}
                      </CardDescription>
                    )}
                  </CardHeader>

                  <CardContent className="flex flex-wrap gap-4 text-sm text-muted-foreground">
                    <span>
                      Passengers: <strong className="text-foreground">{booking.passengers.length}</strong>
                    </span>
                    {outbound && (
                      <span>
                        Cabin: <strong className="text-foreground">{outbound.cabinClass}</strong>
                      </span>
                    )}
                  </CardContent>

                  <CardFooter>
                    <Button asChild variant="outline" size="sm">
                      <Link href={`/bookings/flights/${booking.id}`}>
                        View details
                      </Link>
                    </Button>
                  </CardFooter>
                </Card>
              );
            })}
          </div>

          <PaginationBar page={safePage} totalPages={totalPages} />
        </>
      )}
    </PageContainer>
  );
}
