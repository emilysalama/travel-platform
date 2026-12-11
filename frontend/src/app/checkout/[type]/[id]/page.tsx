import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ErrorState } from "@/components/common/error-state";
import { PageContainer, PageHeader } from "@/components/common/page";
import { airportTimeZone, formatAirportDateTime } from "@/components/flights/format";
import type { AirportOption, FlightBookingResponse } from "@/components/flights/types";
import { BookingStatusBadge } from "@/components/payments/booking-status-badge";
import { CheckoutClient, type CheckoutBookingSummary } from "@/components/payments/checkout-client";
import { formatMoney, PLATFORM_CURRENCY } from "@/components/payments/money";
import type {
  BookingPoliciesResponse,
  HotelBookingCheckoutData,
  PaymentBookingType,
} from "@/components/payments/types";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { publicFetch, serverFetch } from "@/lib/api/server";
import { ApiError } from "@/lib/api/shared";

export const metadata: Metadata = {
  title: "Checkout",
};

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function buildFlightSummary(
  booking: FlightBookingResponse,
  airports: AirportOption[],
): CheckoutBookingSummary {
  return {
    bookingType: "flight",
    bookingId: booking.id,
    reference: booking.bookingReference,
    status: booking.status,
    expiresAt: booking.expiresAt,
    title: booking.isRoundTrip ? "Round-Trip Flight Booking" : "One-Way Flight Booking",
    subtitle: `${booking.passengers.length} passenger(s) · ${booking.totalSeats} seat(s)`,
    items: booking.segments.map((seg, i) => {
      const depLocal = formatAirportDateTime(
        seg.departureTime,
        airportTimeZone(airports, seg.departureAirport),
      );
      const arrLocal = formatAirportDateTime(
        seg.arrivalTime,
        airportTimeZone(airports, seg.arrivalAirport),
      );
      return {
        label: `${i === 0 ? "Outbound" : "Return"}: ${seg.departureAirport} → ${seg.arrivalAirport}`,
        detail: `${seg.airlineName} ${seg.flightNumber} · ${seg.cabinClass} · ${depLocal} → ${arrLocal}`,
      };
    }),
    breakdown: [
      { label: "Flight fares", amount: booking.fareTotal },
      ...(booking.baggageTotal > 0
        ? [{ label: "Extra baggage", amount: booking.baggageTotal }]
        : []),
    ],
    totalAmount: booking.totalAmount,
    currency: booking.currency || PLATFORM_CURRENCY,
  };
}

function buildHotelSummary(booking: HotelBookingCheckoutData): CheckoutBookingSummary {
  return {
    bookingType: "hotel",
    bookingId: booking._id,
    reference: booking.reference,
    status: booking.status,
    expiresAt: booking.holdExpiresAt,
    title: booking.hotel?.name ?? "Hotel Reservation",
    subtitle: booking.hotel
      ? `${booking.hotel.city}, ${booking.hotel.country} · ${booking.nights} night(s)`
      : `${booking.nights} night(s)`,
    items: [
      {
        label: "Stay dates",
        detail: `${formatDate(booking.checkIn)} → ${formatDate(booking.checkOut)}`,
      },
      ...booking.rooms.map((room) => ({
        label: `${room.name} (${room.type})`,
        detail: `${room.adults} adult(s)${
          room.children > 0 ? `, ${room.children} child(ren)` : ""
        } · ${formatMoney(room.pricePerNight, PLATFORM_CURRENCY)}/night`,
      })),
    ],
    breakdown: booking.rooms.map((room) => ({
      label: `${room.name} × ${booking.nights} night(s)`,
      amount: room.pricePerNight * booking.nights,
    })),
    totalAmount: booking.totalPrice,
    currency: PLATFORM_CURRENCY,
  };
}

export default async function CheckoutPage({
  params,
}: {
  params: Promise<{ type: string; id: string }>;
}) {
  const { type, id } = await params;

  if (type !== "flight" && type !== "hotel") {
    notFound();
  }
  const bookingType: PaymentBookingType = type;

  let summary: CheckoutBookingSummary;
  let policies: BookingPoliciesResponse;

  try {
    if (bookingType === "flight") {
      const [booking, pol, airports] = await Promise.all([
        serverFetch<FlightBookingResponse>(`/flight-bookings/${id}`),
        serverFetch<BookingPoliciesResponse>(`/bookings/flight/${id}/policies`),
        publicFetch<AirportOption[]>("/airports", { revalidate: 3600 }).catch(() => []),
      ]);
      summary = buildFlightSummary(booking, airports);
      policies = pol;
    } else {
      const [booking, pol] = await Promise.all([
        serverFetch<HotelBookingCheckoutData>(`/hotel-bookings/${id}`),
        serverFetch<BookingPoliciesResponse>(`/bookings/hotel/${id}/policies`),
      ]);
      summary = buildHotelSummary(booking);
      policies = pol;
    }
  } catch (err) {
    if (err instanceof ApiError) {
      if (err.status === 404) notFound();
      if (err.status === 403) redirect("/forbidden");
    }
    return (
      <PageContainer>
        <PageHeader title="Checkout" />
        <ErrorState title="Could not load checkout" error={err} />
      </PageContainer>
    );
  }

  if (summary.status === "Confirmed" || summary.status === "Completed") {
    redirect(`/checkout/success?type=${bookingType}&bookingId=${id}`);
  }

  if (summary.status === "Cancelled" || summary.status === "Expired") {
    const searchHref = bookingType === "flight" ? "/flights" : "/hotels";
    const listHref = bookingType === "flight" ? "/bookings/flights" : "/bookings/hotels";
    return (
      <PageContainer>
        <PageHeader
          title="Checkout unavailable"
          description="This booking is no longer awaiting payment."
        />
        <Card className="max-w-xl">
          <CardHeader className="flex flex-row items-center justify-between gap-4">
            <CardTitle>{summary.title}</CardTitle>
            <BookingStatusBadge status={summary.status} />
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <p className="text-muted-foreground">
              {summary.status === "Expired"
                ? "The 10-minute payment hold expired and the reserved inventory was released."
                : "This booking has been cancelled."}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button asChild>
                <Link href={searchHref}>Search {bookingType}s</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href={listHref}>My bookings</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <PageHeader
        title="Complete Your Booking"
        description="Review the provider policies and pay securely using Stripe."
      />
      <CheckoutClient summary={summary} initialPolicies={policies} />
    </PageContainer>
  );
}