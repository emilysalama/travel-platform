
import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/common/page";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
} from "@/components/ui/card";
import { HotelReviewForm } from "@/components/hotel/hotel-review-form";
import { requireUser } from "@/lib/auth/session";
import { serverFetch } from "@/lib/api/server";

export const metadata: Metadata = {
  title: "Review hotel stay",
  robots: { index: false },
};

interface Booking {
  _id: string;
  hotelId: string;
  status: string;
  hotel?: {
    name?: string;
  } | null;
}

type Props = {
  params: Promise<{ bookingId: string }>;
};

export default async function ReviewBookingPage({
  params,
}: Props) {
  await requireUser({ roles: ["user"] });

  const { bookingId } = await params;
  let booking: Booking;

  try {
    booking = await serverFetch<Booking>(
      `/hotel-bookings/${bookingId}`,
    );
  } catch {
    return (
      <>
        <PageHeader
          title="Review your stay"
          description="Manage your hotel review."
        />
        <Card>
          <CardContent className="space-y-3 py-6">
            <p className="text-destructive">
              Unable to load this reservation.
            </p>
            <p className="text-sm text-muted-foreground">
              Make sure it belongs to your account.
            </p>
            <Button asChild variant="outline">
              <Link href="/my-hotel-reviews">
                Back to my hotel reviews
              </Link>
            </Button>
          </CardContent>
        </Card>
      </>
    );
  }

  const hotelId =
    typeof booking.hotelId === "string"
      ? booking.hotelId
      : "";

  if (booking.status !== "Completed" || !hotelId) {
    return (
      <>
        <PageHeader
          title="Review your stay"
          description={booking.hotel?.name ?? "Hotel reservation"}
        />
        <Card>
          <CardContent className="space-y-3 py-6">
            <p className="font-medium">
              This reservation is not eligible for reviewing.
            </p>
            <p className="text-sm text-muted-foreground">
              You can review a hotel only after
              your reservation is Completed.
            </p>
            <Button asChild variant="outline">
              <Link href="/my-hotel-reviews">
                Back to reservations
              </Link>
            </Button>
          </CardContent>
        </Card>
      </>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Review your hotel stay"
        description={
          booking.hotel?.name ??
          "Share your experience with this hotel."
        }
      />

      <HotelReviewForm
        bookingId={booking._id}
        hotelId={hotelId}
      />

      <Button asChild variant="outline">
        <Link href="/my-hotel-reviews">
          Back to my hotel reviews
        </Link>
      </Button>
    </div>
  );
}
