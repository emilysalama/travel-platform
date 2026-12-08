
import type { Metadata } from "next";
import Link from "next/link";

import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { PageHeader } from "@/components/common/page";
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
  title: "My hotel reviews",
  robots: { index: false },
};

interface Booking {
  _id: string;
  hotelId: string;
  status: string;
  checkIn: string;
  checkOut: string;
  hotel?: { name?: string } | null;
}

interface BookingResponse {
  data: Booking[];
  meta: {
    page: number;
    total: number;
    totalPages: number;
  };
}

type Props = {
  searchParams: Promise<{
    page?: string | string[];
  }>;
};

function formatDate(value: string) {
  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? "Unknown date"
    : date.toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      });
}

export default async function MyHotelReviewsPage({
  searchParams,
}: Props) {
  await requireUser({ roles: ["user"] });

  const params = await searchParams;
  const requestedPage = Array.isArray(params.page)
    ? params.page[0]
    : params.page;

  const number = Number(requestedPage ?? 1);

  const page =
    Number.isSafeInteger(number) && number > 0
      ? number
      : 1;

  let response: BookingResponse;

  try {
    response = await serverFetch<BookingResponse>(
      "/hotel-bookings",
      {
        query: {
          page: String(page),
        },
      },
    );
  } catch (error) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="My hotel reviews"
          description="Review your completed hotel stays."
        />

        <ErrorState
          title="Unable to load your hotel bookings"
          error={error}
        />
      </div>
    );
  }

  const bookings = response.data ?? [];

  const totalPages = Math.max(
    1,
    response.meta?.totalPages ?? 1,
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="My hotel reviews"
        description="Select a completed hotel reservation to write or manage your review."
      />

      <Card>
        <CardContent className="py-4 text-sm text-muted-foreground">
          Reviews are available only after your stay has
          been completed. Each completed reservation
          can have one review.
        </CardContent>
      </Card>

      {bookings.length === 0 ? (
        <EmptyState
          title="No hotel reservations found"
          description="Your hotel reservations will appear here after you make a booking."
          action={
            <Button asChild variant="outline">
              <Link href="/hotels">
                Browse hotels
              </Link>
            </Button>
          }
        />
      ) : (
        <div className="space-y-4">
          {bookings.map((booking) => {
            const completed =
              booking.status === "Completed";

            return (
              <Card key={booking._id}>
                <CardHeader>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <CardTitle>
                      {booking.hotel?.name ??
                        "Hotel reservation"}
                    </CardTitle>

                    <Badge
                      variant={
                        completed
                          ? "default"
                          : "secondary"
                      }
                    >
                      {booking.status}
                    </Badge>
                  </div>
                </CardHeader>

                <CardContent className="space-y-3">
                  <p className="text-sm text-muted-foreground">
                    {formatDate(booking.checkIn)}
                    {" — "}
                    {formatDate(booking.checkOut)}
                  </p>

                  {completed ? (
                    <Button asChild>
                      <Link
                        href={`/my-hotel-reviews/${booking._id}`}
                      >
                        Write or manage review
                      </Link>
                    </Button>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      Not eligible for reviewing yet.
                    </p>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            Page {response.meta.page} of {totalPages}
          </p>

          <div className="flex gap-2">
            {page > 1 && (
              <Button asChild variant="outline">
                <Link
                  href={`/my-hotel-reviews?page=${page - 1}`}
                >
                  Previous
                </Link>
              </Button>
            )}

            {page < totalPages && (
              <Button asChild variant="outline">
                <Link
                  href={`/my-hotel-reviews?page=${page + 1}`}
                >
                  Next
                </Link>
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
