
import type { Metadata } from "next";
import Link from "next/link";

import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { PageHeader } from "@/components/common/page";
import { formatMoney } from "@/components/payments/money";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { requireUser } from "@/lib/auth/session";
import { serverFetch } from "@/lib/api/server";

export const metadata: Metadata = {
  title: "Hotel reservations",
  robots: { index: false },
};

interface ReservationRoom {
  roomId: string;
  name: string;
  type: string;
  adults: number;
  children: number[];
}

interface HotelReservation {
  id: string;
  reference?: string;
  guest: {
    id: string;
    name: string;
  };
  checkIn: string;
  checkOut: string;
  nights: number;
  totalPrice: number;
  status: string;
  rooms: ReservationRoom[];
  createdAt: string;
}

interface ReservationsResponse {
  data: HotelReservation[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

function formatDate(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Unknown date";
  }

  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function formatStatus(status: string): string {
  return status
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (character) =>
      character.toUpperCase(),
    );
}

function statusVariant(
  status: string,
): "default" | "secondary" | "destructive" | "outline" {
  switch (status.toLowerCase()) {
    case "confirmed":
    case "completed":
      return "default";
    case "cancelled":
    case "canceled":
      return "destructive";
    case "pending_payment":
    case "pending payment":
      return "secondary";
    default:
      return "outline";
  }
}

// Status filter options (values must match the backend BookingStatus).
const STATUS_FILTERS = [
  { label: "All", value: "" },
  { label: "Confirmed", value: "Confirmed" },
  { label: "Pending payment", value: "Pending Payment" },
  { label: "Completed", value: "Completed" },
  { label: "Cancelled", value: "Cancelled" },
  { label: "Expired", value: "Expired" },
] as const;

function firstParam(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

function reservationsHref(page: number, status: string): string {
  const params = new URLSearchParams();
  if (status) params.set("status", status);
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return query
    ? `/dashboard/hotel/reservations?${query}`
    : "/dashboard/hotel/reservations";
}

export default async function HotelReservationsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireUser({
    roles: ["hotel_moderator"],
  });

  const params = await searchParams;
  const requestedPage = Number(firstParam(params.page) || "1");
  const page =
    Number.isInteger(requestedPage) && requestedPage > 0
      ? requestedPage
      : 1;
  const requestedStatus = firstParam(params.status);
  const status = STATUS_FILTERS.some(
    (filter) => filter.value === requestedStatus,
  )
    ? requestedStatus
    : "";

  const hotelId = user.providerId;

  if (!hotelId || user.providerType !== "hotel") {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Hotel reservations"
          description="View bookings for your assigned hotel."
        />

        <EmptyState
          title="No hotel assigned"
          description="Contact the administrator to assign a hotel to your moderator account."
        />
      </div>
    );
  }

  let reservations: ReservationsResponse;

  try {
    const query = new URLSearchParams({ page: String(page) });
    if (status) query.set("status", status);
    reservations = await serverFetch<ReservationsResponse>(
      `/hotels/${hotelId}/reservations?${query.toString()}`,
    );
  } catch (error) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Hotel reservations"
          description="View bookings for your assigned hotel."
        />

        <ErrorState
          title="Unable to load reservations"
          error={error}
        />

        <p className="text-sm text-muted-foreground">
          Check that the backend is running and your hotel
          moderator account is assigned to this hotel.
        </p>

        <Button asChild variant="outline">
          <Link href="/dashboard/hotel">
            Back to hotel dashboard
          </Link>
        </Button>
      </div>
    );
  }

  const bookings = reservations.data ?? [];

  const total =
    reservations.meta?.total ?? bookings.length;

  const totalPages =
    reservations.meta?.totalPages ?? 1;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Hotel reservations"
        description="Monitor reservations and guest stays for your hotel."
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium">
              Total reservations
            </CardTitle>
          </CardHeader>

          <CardContent>
            <p className="text-3xl font-semibold">
              {total}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium">
              Reservations displayed
            </CardTitle>
          </CardHeader>

          <CardContent>
            <p className="text-3xl font-semibold">
              {bookings.length}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium">
              Confirmed on this page
            </CardTitle>
          </CardHeader>

          <CardContent>
            <p className="text-3xl font-semibold">
              {
                bookings.filter(
                  (booking) =>
                    booking.status.toLowerCase() ===
                    "confirmed",
                ).length
              }
            </p>
          </CardContent>
        </Card>
      </div>

      <nav
        aria-label="Filter reservations by status"
        className="flex flex-wrap gap-2"
      >
        {STATUS_FILTERS.map((filter) => (
          <Button
            key={filter.label}
            asChild
            size="sm"
            variant={status === filter.value ? "default" : "outline"}
          >
            <Link
              href={reservationsHref(1, filter.value)}
              aria-current={status === filter.value ? "page" : undefined}
            >
              {filter.label}
            </Link>
          </Button>
        ))}
      </nav>

      {bookings.length === 0 ? (
        <EmptyState
          title={status ? "No matching reservations" : "No reservations yet"}
          description={
            status
              ? "No reservations of this hotel have this status."
              : "Reservations for this hotel will appear here once guests make bookings."
          }
        />
      ) : (
        <div className="space-y-4">
          {bookings.map((booking) => (
            <Card key={booking.id}>
              <CardHeader className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1">
                    <CardTitle className="text-lg">
                      {booking.guest?.name ||
                        "Deleted user"}
                    </CardTitle>

                    <p className="text-sm text-muted-foreground">
                      Reference:{" "}
                      {booking.reference ??
                        "Not assigned"}
                    </p>
                  </div>

                  <Badge
                    variant={statusVariant(
                      booking.status,
                    )}
                  >
                    {formatStatus(booking.status)}
                  </Badge>
                </div>
              </CardHeader>

              <CardContent className="space-y-5">
                <div className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <p className="text-muted-foreground">
                      Check-in
                    </p>
                    <p className="font-medium">
                      {formatDate(booking.checkIn)}
                    </p>
                  </div>

                  <div>
                    <p className="text-muted-foreground">
                      Check-out
                    </p>
                    <p className="font-medium">
                      {formatDate(booking.checkOut)}
                    </p>
                  </div>

                  <div>
                    <p className="text-muted-foreground">
                      Nights
                    </p>
                    <p className="font-medium">
                      {booking.nights}
                    </p>
                  </div>

                  <div>
                    <p className="text-muted-foreground">
                      Total price
                    </p>
                    <p className="font-medium">
                      {formatMoney(
                        booking.totalPrice,
                      )}
                    </p>
                  </div>
                </div>

                <div className="border-t pt-4">
                  <h3 className="mb-3 text-sm font-semibold">
                    Reserved rooms
                  </h3>

                  <div className="space-y-2">
                    {booking.rooms.map(
                      (room, index) => (
                        <div
                          key={`${room.roomId}-${index}`}
                          className="flex flex-wrap justify-between gap-2 rounded-lg border p-3 text-sm"
                        >
                          <div>
                            <p className="font-medium">
                              {room.name}
                            </p>
                            <p className="text-muted-foreground">
                              {room.type}
                            </p>
                          </div>

                          <p className="text-muted-foreground">
                            {room.adults} adult(s)
                            {room.children.length > 0
                              ? `, ${room.children.length} child(ren)`
                              : ""}
                          </p>
                        </div>
                      ),
                    )}
                  </div>
                </div>

                <p className="text-xs text-muted-foreground">
                  Booked on{" "}
                  {formatDate(booking.createdAt)}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {totalPages > 1 && (
        <nav
          aria-label="Reservations pages"
          className="flex flex-wrap items-center justify-between gap-3"
        >
          <p className="text-sm text-muted-foreground">
            Page {page} of {totalPages}
          </p>

          <div className="flex gap-2">
            {page > 1 ? (
              <Button asChild variant="outline" size="sm">
                <Link href={reservationsHref(page - 1, status)}>
                  Previous
                </Link>
              </Button>
            ) : (
              <Button variant="outline" size="sm" disabled>
                Previous
              </Button>
            )}

            {page < totalPages ? (
              <Button asChild variant="outline" size="sm">
                <Link href={reservationsHref(page + 1, status)}>
                  Next
                </Link>
              </Button>
            ) : (
              <Button variant="outline" size="sm" disabled>
                Next
              </Button>
            )}
          </div>
        </nav>
      )}
    </div>
  );
}
