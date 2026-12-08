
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

export default async function HotelReservationsPage() {
  const user = await requireUser({
    roles: ["hotel_moderator"],
  });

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
    reservations = await serverFetch<ReservationsResponse>(
      `/hotels/${hotelId}/reservations`,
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

      {bookings.length === 0 ? (
        <EmptyState
          title="No reservations yet"
          description="Reservations for this hotel will appear here once guests make bookings."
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
        <Card>
          <CardContent className="space-y-2 py-4">
            <p className="text-sm font-medium">
              Showing page 1 of {totalPages}
            </p>

            <p className="text-sm text-muted-foreground">
              The current hotel reservations API
              returns only the first page.
              Additional pages require backend
              pagination support.
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
