import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2Icon, DownloadIcon } from "lucide-react";
import { ErrorState } from "@/components/common/error-state";
import { PageContainer, PageHeader } from "@/components/common/page";
import type { FlightBookingResponse } from "@/components/flights/types";
import { BookingStatusBadge } from "@/components/payments/booking-status-badge";
import { CheckoutSuccessPoller } from "@/components/payments/checkout-success-poller";
import { formatMoney, PLATFORM_CURRENCY } from "@/components/payments/money";
import type {
  BookingStatus,
  HotelBookingCheckoutData,
  PaymentBookingType,
} from "@/components/payments/types";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { serverFetch } from "@/lib/api/server";

export const metadata: Metadata = {
  title: "Booking confirmation",
};

function single(val: string | string[] | undefined): string | undefined {
  return Array.isArray(val) ? val[0] : val;
}

export default async function CheckoutSuccessPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const rawType = single(sp.type);
  const bookingId = single(sp.bookingId);
  const paymentId = single(sp.paymentId);

  if ((rawType !== "flight" && rawType !== "hotel") || !bookingId) {
    return (
      <PageContainer>
        <PageHeader title="Booking confirmation" />
        <ErrorState
          title="Missing booking details"
          error={new Error("Open your booking from My Bookings to see its confirmation.")}
        />
      </PageContainer>
    );
  }

  const bookingType: PaymentBookingType = rawType;

  let status: BookingStatus;
  let reference: string | undefined;
  let totalAmount = 0;
  let currency = PLATFORM_CURRENCY;
  let summaryTitle = "";

  try {
    if (bookingType === "flight") {
      const booking = await serverFetch<FlightBookingResponse>(`/flight-bookings/${bookingId}`);
      status = booking.status;
      reference = booking.bookingReference;
      totalAmount = booking.totalAmount;
      currency = booking.currency || PLATFORM_CURRENCY;
      const firstSeg = booking.segments[0];
      summaryTitle = firstSeg
        ? `${firstSeg.airlineName} ${firstSeg.flightNumber} (${firstSeg.departureAirport} → ${firstSeg.arrivalAirport})`
        : "Flight Booking";
    } else {
      const booking = await serverFetch<HotelBookingCheckoutData>(`/hotel-bookings/${bookingId}`);
      status = booking.status;
      reference = booking.reference;
      totalAmount = booking.totalPrice;
      summaryTitle = booking.hotel?.name ?? "Hotel Reservation";
    }
  } catch (err) {
    return (
      <PageContainer>
        <PageHeader title="Booking confirmation" />
        <ErrorState title="Could not load booking" error={err} />
      </PageContainer>
    );
  }

  const detailsHref =
    bookingType === "flight"
      ? `/bookings/flights/${bookingId}`
      : `/bookings/hotels/${bookingId}`;
  const listHref = bookingType === "flight" ? "/bookings/flights" : "/bookings/hotels";

  return (
    <PageContainer>
      <PageHeader
        title="Booking confirmation"
        description={
          status === "Confirmed"
            ? "Your payment has been verified and your booking is confirmed."
            : "Checking your payment status."
        }
      />

      {status === "Pending Payment" ? (
        <CheckoutSuccessPoller
          bookingType={bookingType}
          bookingId={bookingId}
          paymentId={paymentId}
        />
      ) : status === "Confirmed" || status === "Completed" ? (
        <Card className="max-w-2xl">
          <CardHeader className="flex flex-row items-start justify-between gap-4">
            <div className="space-y-1">
              <CardTitle className="flex items-center gap-2">
                <CheckCircle2Icon className="size-5 text-primary" />
                {summaryTitle}
              </CardTitle>
              <CardDescription>
                {bookingType === "flight" ? "Flight booking confirmed" : "Hotel reservation confirmed"}
              </CardDescription>
            </div>
            <BookingStatusBadge status={status} />
          </CardHeader>

          <CardContent className="space-y-4 text-sm">
            {reference && (
              <div className="flex justify-between gap-4">
                <span className="text-muted-foreground">Booking reference</span>
                <span className="font-mono font-semibold">{reference}</span>
              </div>
            )}
            <div className="flex justify-between gap-4">
              <span className="text-muted-foreground">Total paid</span>
              <span className="font-semibold">{formatMoney(totalAmount, currency)}</span>
            </div>

            <div className="flex flex-wrap gap-3 pt-2">
              <Button asChild>
                <Link href={detailsHref}>View booking details</Link>
              </Button>
              {bookingType === "flight" && (
                <Button asChild variant="outline">
                  <Link href={`/bookings/flights/${bookingId}/e-ticket`}>
                    <DownloadIcon className="size-4" />
                    Download E-Ticket
                  </Link>
                </Button>
              )}
              <Button asChild variant="ghost">
                <Link href={listHref}>All {bookingType} bookings</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card className="max-w-xl">
          <CardHeader className="flex flex-row items-center justify-between gap-4">
            <CardTitle>{summaryTitle}</CardTitle>
            <BookingStatusBadge status={status} />
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <p className="text-muted-foreground">
              This booking is currently in <strong>{status}</strong> status.
            </p>
            <Button asChild variant="outline">
              <Link href={listHref}>Go to my bookings</Link>
            </Button>
          </CardContent>
        </Card>
      )}
    </PageContainer>
  );
}
