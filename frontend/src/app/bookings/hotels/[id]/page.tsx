// Reservation details (HTL-20). Dynamic SSR (PDF section 9: user booking pages).
// Cancel with refund preview (HTL-21) is added in its own PR.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ErrorState } from "@/components/common/error-state";
import { PageContainer, PageHeader } from "@/components/common/page";
import { formatStayDate } from "@/components/hotel/format";
import type { HotelReservation } from "@/components/hotel/reservation-types";
import { BookingStatusBadge, RefundStatusBadge } from "@/components/payments/booking-status-badge";
import { formatMoney } from "@/components/payments/money";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { ApiError } from "@/lib/api";
import { serverFetch } from "@/lib/api/server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Hotel reservation" };

export default async function HotelReservationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  let booking: HotelReservation | null = null;
  let loadError: unknown = null;
  try {
    booking = await serverFetch<HotelReservation>(`/hotel-bookings/${id}`);
  } catch (err) {
    if (err instanceof ApiError) {
      if (err.status === 403) redirect("/forbidden");
      if (err.status === 404 || err.status === 400) notFound();
    }
    loadError = err;
  }

  if (loadError) {
    return (
      <PageContainer>
        <PageHeader title="Hotel reservation" />
        <ErrorState title="Could not load the reservation" error={loadError} />
      </PageContainer>
    );
  }
  if (!booking) notFound();

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-2">
            {booking.hotel?.name ?? "Hotel reservation"}
            <BookingStatusBadge status={booking.status} />
          </span>
        }
        description={booking.reference ? `Reference ${booking.reference}` : undefined}
        actions={
          <Button asChild variant="outline">
            <Link href="/bookings/hotels">Back to my reservations</Link>
          </Button>
        }
      />

      {booking.status === "Pending Payment" && (
        <Card>
          <CardContent className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">
              This reservation is held until you pay. If the hold runs out, the rooms are released.
            </p>
            <Button asChild>
              <Link href={`/checkout/hotel/${booking._id}`}>Pay now</Link>
            </Button>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Stay</CardTitle>
          {booking.hotel && (
            <CardDescription>
              {booking.hotel.city}, {booking.hotel.country}
            </CardDescription>
          )}
        </CardHeader>
        <CardContent className="grid gap-3 text-sm sm:grid-cols-3">
          <div>
            <p className="text-xs font-medium uppercase text-muted-foreground">Check-in</p>
            <p className="mt-1">{formatStayDate(booking.checkIn)}</p>
          </div>
          <div>
            <p className="text-xs font-medium uppercase text-muted-foreground">Check-out</p>
            <p className="mt-1">{formatStayDate(booking.checkOut)}</p>
          </div>
          <div>
            <p className="text-xs font-medium uppercase text-muted-foreground">Nights</p>
            <p className="mt-1">{booking.nights}</p>
          </div>
          {booking.hotel && (
            <Button asChild variant="outline" size="sm" className="w-fit">
              <Link href={`/hotels/${booking.hotel.id}`}>View hotel</Link>
            </Button>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Rooms and guests</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {booking.rooms.map((r) => (
            <div key={r.roomId} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm">
              <div>
                <p className="font-medium">
                  {r.name} <span className="font-normal text-muted-foreground">· {r.type}</span>
                </p>
                <p className="text-muted-foreground">
                  {r.adults} adult{r.adults === 1 ? "" : "s"}
                  {r.children.length > 0 &&
                    `, ${r.children.length} child${r.children.length === 1 ? "" : "ren"} (ages ${r.children.join(", ")})`}
                </p>
              </div>
              <p className="text-muted-foreground">{formatMoney(r.pricePerNight)} / night</p>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Payment summary</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <div className="flex justify-between text-base font-semibold">
            <span>Total</span>
            <span>{formatMoney(booking.totalPrice)}</span>
          </div>
          {booking.refund && (
            <>
              <Separator />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-medium">Refund</p>
                <RefundStatusBadge status={booking.refund.status} />
              </div>
              <p className="text-muted-foreground">{formatMoney(booking.refund.amount, booking.refund.currency)}</p>
            </>
          )}
        </CardContent>
      </Card>
    </PageContainer>
  );
}