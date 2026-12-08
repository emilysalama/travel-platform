
import type { Metadata } from "next";
import Link from "next/link";

import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { PageHeader } from "@/components/common/page";
import { Button } from "@/components/ui/button";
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
  } catch (error) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Review your stay"
          description="Manage your hotel review."
        />

        <ErrorState
          title="Unable to load this reservation"
          error={error}
        />

        <Button asChild variant="outline">
          <Link href="/my-hotel-reviews">
            Back to my hotel reviews
          </Link>
        </Button>
      </div>
    );
  }

  const hotelId =
    typeof booking.hotelId === "string"
      ? booking.hotelId
      : "";

  if (booking.status !== "Completed" || !hotelId) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Review your stay"
          description={
            booking.hotel?.name ?? "Hotel reservation"
          }
        />

        <EmptyState
          title="This reservation is not eligible for reviewing"
          description="You can review a hotel only after your reservation is Completed."
          action={
            <Button asChild variant="outline">
              <Link href="/my-hotel-reviews">
                Back to reservations
              </Link>
            </Button>
          }
        />
      </div>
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
