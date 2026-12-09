import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ErrorState } from "@/components/common/error-state";
import { PageContainer, PageHeader } from "@/components/common/page";
import { FlightBookingActions } from "@/components/flights/booking-actions";
import { ChangeFlightPanel } from "@/components/flights/change-flight-panel";
import { SeatSelector } from "@/components/flights/seat-selector";
import {
  airportTimeZone,
  formatAirportDateTime,
} from "@/components/flights/format";
import type {
  AirportOption,
  CancellationTier,
  FlightBookingResponse,
  FlightResultItem,
} from "@/components/flights/types";
import {
  BookingStatusBadge,
  RefundStatusBadge,
} from "@/components/payments/booking-status-badge";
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
import { Separator } from "@/components/ui/separator";
import { publicFetch, serverFetch } from "@/lib/api/server";
import { ApiError } from "@/lib/api/shared";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Flight Booking Details",
};

async function loadCancellationPreview(booking: FlightBookingResponse) {
  let cancellationPolicy: CancellationTier[] = [];
  const outboundSegment = booking.segments[0];
  if (outboundSegment?.flightId) {
    try {
      const flight = await serverFetch<FlightResultItem>(
        `/flights/${outboundSegment.flightId}`,
      );
      cancellationPolicy = flight.cancellationPolicy ?? [];
    } catch {
      // Non-fatal: fallback to empty tiers if flight lookup fails
    }
  }

  const nowMs = Date.now();
  const depMs = outboundSegment
    ? new Date(outboundSegment.departureTime).getTime()
    : 0;
  const isBeforeDeparture = depMs > nowMs;
  const daysBefore = Math.max(0, Math.floor((depMs - nowMs) / (1000 * 60 * 60 * 24)));
  const applicableTier = cancellationPolicy
    .filter((t) => t.daysBeforeDeparture <= daysBefore)
    .sort((a, b) => b.daysBeforeDeparture - a.daysBeforeDeparture)[0];
  const refundPercentage = applicableTier ? applicableTier.refundPercentage : 0;
  const refundAmount = Math.round(booking.totalAmount * refundPercentage) / 100;

  return { isBeforeDeparture, refundPercentage, refundAmount };
}

export default async function FlightBookingDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  let booking: FlightBookingResponse | null = null;
  let loadError: unknown = null;

  try {
    booking = await serverFetch<FlightBookingResponse>(`/flight-bookings/${id}`);
  } catch (err) {
    if (err instanceof ApiError && (err.status === 404 || err.status === 400)) {
      notFound();
    }
    loadError = err;
  }

  if (loadError) {
    return (
      <PageContainer>
        <PageHeader title="Flight booking" />
        <ErrorState title="Could not load booking details" error={loadError} />
      </PageContainer>
    );
  }

  if (!booking) notFound();

  // Airport time zones are used to show local flight times (GEN-06).
  let airports: AirportOption[] = [];
  try {
    airports = await publicFetch<AirportOption[]>("/airports", {
      revalidate: 3600,
    });
  } catch {
    // Non-fatal: times fall back to UTC if reference data is unavailable.
  }

  const { isBeforeDeparture, refundPercentage, refundAmount } =
    await loadCancellationPreview(booking);

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-2">
            Booking {booking.bookingReference}
            <BookingStatusBadge status={booking.status} />
          </span>
        }
        actions={
          <Button asChild variant="outline">
            <Link href="/bookings/flights">Back to my bookings</Link>
          </Button>
        }
      />

      <FlightBookingActions
        booking={booking}
        isBeforeDeparture={isBeforeDeparture}
        refundPercentage={refundPercentage}
        refundAmount={refundAmount}
      />

      <Card>
        <CardHeader>
          <CardTitle>Flight Segments</CardTitle>
          <CardDescription>
            {booking.isRoundTrip ? "Round-trip itinerary" : "One-way itinerary"}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {booking.segments.map((seg, idx) => (
            <div
              key={`${seg.flightId}-${idx}`}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm"
            >
              <div>
                <p className="font-semibold">
                  {seg.airlineName} {seg.flightNumber} · {seg.cabinClass}
                </p>
                <p className="text-muted-foreground">
                  {seg.departureAirport} → {seg.arrivalAirport}
                </p>
              </div>
              <div className="text-right">
                <p>
                  {formatAirportDateTime(
                    seg.departureTime,
                    airportTimeZone(airports, seg.departureAirport),
                  )}
                </p>
                <p className="text-xs text-muted-foreground">
                  Arrives{" "}
                  {formatAirportDateTime(
                    seg.arrivalTime,
                    airportTimeZone(airports, seg.arrivalAirport),
                  )}
                </p>
                <p className="text-xs text-muted-foreground">
                  Seat price: {formatMoney(seg.seatPrice, booking.currency)}
                </p>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Passengers &amp; Baggage</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {booking.passengers.map((p, idx) => (
            <div
              key={idx}
              className="flex flex-wrap items-center justify-between gap-2 rounded border p-3 text-sm"
            >
              <div>
                <span className="font-medium">{p.fullName}</span>{" "}
                <Badge variant="outline" className="ml-1 capitalize">
                  {p.type}
                </Badge>
                {p.seatNumber && (
                  <Badge variant="secondary" className="ml-1">
                    Seat {p.seatNumber}
                  </Badge>
                )}
                <p className="text-xs text-muted-foreground">
                  Passport/ID: {p.passportNumber}
                </p>
              </div>
              <div className="text-right text-xs text-muted-foreground">
                <p>Extra bags: {p.extraBags}</p>
                <p>
                  Baggage fee: {formatMoney(p.extraBaggageFee, booking.currency)}
                </p>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {booking.status === "Confirmed" && isBeforeDeparture && (
        <ChangeFlightPanel booking={booking} airports={airports} />
      )}

      {booking.status === "Confirmed" && <SeatSelector booking={booking} />}

      <Card>
        <CardHeader>
          <CardTitle>Payment Summary</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <div className="flex justify-between">
            <span className="text-muted-foreground">Fare subtotal</span>
            <span>{formatMoney(booking.fareTotal, booking.currency)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Extra baggage subtotal</span>
            <span>{formatMoney(booking.baggageTotal, booking.currency)}</span>
          </div>
          <Separator />
          <div className="flex justify-between text-base font-semibold">
            <span>Total</span>
            <span>{formatMoney(booking.totalAmount, booking.currency)}</span>
          </div>

          {booking.cancellation && (
            <div className="mt-4 rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-medium">Cancellation Details</p>
                <RefundStatusBadge status={booking.cancellation.refundStatus} />
              </div>
              <p className="mt-1 text-muted-foreground">
                Refund: {booking.cancellation.refundPercentage}% (
                {formatMoney(booking.cancellation.refundAmount, booking.currency)})
              </p>
            </div>
          )}
        </CardContent>
      </Card>
    </PageContainer>
  );
}
