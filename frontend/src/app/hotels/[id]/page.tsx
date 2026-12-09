
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { StarIcon } from "lucide-react";
import Image from "next/image";

import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import {
  PageContainer,
  PageHeader,
} from "@/components/common/page";
import { FavouriteButton } from "@/components/favourites/favourite-button";
import { HotelReviews } from "@/components/hotel/hotel-reviews";
import { RoomPicker } from "@/components/hotel/room-picker";
import { StayDatesForm } from "@/components/hotel/stay-dates-form";
import type {
  AvailableRoom,
  HotelDetailsResponse,
} from "@/components/hotel/types";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ApiError } from "@/lib/api";
import { serverFetch } from "@/lib/api/server";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<
    Record<string, string | string[] | undefined>
  >;
};

const one = (
  value: string | string[] | undefined,
) => (Array.isArray(value) ? value[0] : value) ?? "";

async function loadHotel(id: string) {
  try {
    return await serverFetch<HotelDetailsResponse>(
      `/hotels/${id}`,
    );
  } catch (error) {
    if (
      error instanceof ApiError &&
      (error.status === 404 || error.status === 400)
    ) {
      notFound();
    }

    throw error;
  }
}

export async function generateMetadata({
  params,
}: Props): Promise<Metadata> {
  const { id } = await params;

  try {
    const { hotel: h } =
      await serverFetch<HotelDetailsResponse>(
        `/hotels/${id}`,
      );

    return {
      title: h.name,
      description: (
        h.description ??
        `${h.name}, ${h.city}, ${h.country}`
      ).slice(0, 160),
    };
  } catch {
    return {
      title: "Hotel",
    };
  }
}

export default async function HotelPage({
  params,
  searchParams,
}: Props) {
  const { id } = await params;
  const sp = await searchParams;

  const stay = {
    checkIn: one(sp.checkIn),
    checkOut: one(sp.checkOut),
    guests: one(sp.guests) || "2",
    rooms: one(sp.rooms) || "1",
  };

  const hasDates = Boolean(
    stay.checkIn && stay.checkOut,
  );

  const parsedReviewsPage = Number.parseInt(
    one(sp.reviewsPage),
    10,
  );

  const reviewsPage =
    Number.isFinite(parsedReviewsPage) &&
    parsedReviewsPage > 0
      ? parsedReviewsPage
      : 1;

  const reviewQuery = new URLSearchParams();

  for (const [key, value] of Object.entries(sp)) {
    if (
      key === "reviewsPage" ||
      value === undefined
    ) {
      continue;
    }

    if (Array.isArray(value)) {
      for (const item of value) {
        reviewQuery.append(key, item);
      }
    } else {
      reviewQuery.set(key, value);
    }
  }

  // Hotel details also include policies.
  // Policies may be null if none have been configured.
  const { hotel, policies } = await loadHotel(id);

  let rooms: AvailableRoom[] = [];
  let roomsError: unknown = null;

  if (hasDates) {
    try {
      const res = await serverFetch<
        | AvailableRoom[]
        | {
            data?: AvailableRoom[];
            rooms?: AvailableRoom[];
          }
      >(
        `/hotels/${id}/rooms/available`,
        {
          query: {
            checkIn: stay.checkIn,
            checkOut: stay.checkOut,
          },
        },
      );

      rooms = Array.isArray(res)
        ? res
        : (res.data ?? res.rooms ?? []);
    } catch (error) {
      roomsError = error;
    }
  }

  return (
    <PageContainer className="space-y-8">
      <PageHeader
        title={hotel.name}
        description={`${hotel.address}, ${hotel.city}, ${hotel.country} · ${hotel.starClass}-star`}
        actions={<FavouriteButton itemType="hotel" itemId={id} />}
      />

      {hotel.photos && hotel.photos.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-3">
          {hotel.photos.slice(0, 3).map((url, i) => (
            <div
              key={url}
              className="relative aspect-video overflow-hidden rounded-xl bg-muted"
            >
              <Image
                src={url}
                alt={`${hotel.name} photo ${i + 1}`}
                fill
                unoptimized
                sizes="(max-width: 640px) 100vw, 33vw"
                className="object-cover"
              />
            </div>
          ))}
        </div>
      )}

      <div className="grid gap-6 md:grid-cols-3">
        <div className="space-y-4 md:col-span-2">
          {hotel.averageRating != null ? (
            <Badge
              variant="secondary"
              className="gap-1"
            >
              <StarIcon className="size-3" />
              {hotel.averageRating.toFixed(1)} (
              {hotel.ratingCount ?? 0} ratings)
            </Badge>
          ) : (
            <Badge variant="outline">
              No ratings yet
            </Badge>
          )}

          {hotel.description && (
            <p className="text-muted-foreground">
              {hotel.description}
            </p>
          )}

          {hotel.amenities &&
            hotel.amenities.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {hotel.amenities.map((amenity) => (
                  <Badge
                    key={amenity}
                    variant="outline"
                  >
                    {amenity}
                  </Badge>
                ))}
              </div>
            )}
        </div>

        <Card>
          <CardHeader>
            <CardTitle>
              Policies
            </CardTitle>
          </CardHeader>

          <CardContent className="space-y-3 text-sm">
            <p>
              Check-in{" "}
              {policies?.checkInTime ?? "not set"}
              {" · "}
              Check-out{" "}
              {policies?.checkOutTime ?? "not set"}
            </p>

            {policies?.cancellationTiers &&
            policies.cancellationTiers.length > 0 ? (
              <ul className="space-y-1 text-muted-foreground">
                {[...policies.cancellationTiers]
                  .sort(
                    (a, b) =>
                      (b.daysBefore ??
                        b.daysBeforeDeparture ??
                        0) -
                      (a.daysBefore ??
                        a.daysBeforeDeparture ??
                        0),
                  )
                  .map((tier, index) => (
                    <li key={index}>
                      {tier.daysBefore ??
                        tier.daysBeforeDeparture}
                      + days before check-in:{" "}
                      {tier.refundPercentage}% refund
                    </li>
                  ))}
              </ul>
            ) : (
              <p className="text-muted-foreground">
                No cancellation refund tiers are set,
                so cancellations get no refund.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      <section
        aria-labelledby="rooms-heading"
        className="space-y-4"
      >
        <h2
          id="rooms-heading"
          className="text-2xl font-medium"
        >
          Available rooms
        </h2>

        {!hasDates ? (
          <>
            <p className="text-muted-foreground">
              Choose your dates to see which rooms
              are free.
            </p>

            <StayDatesForm
              guests={stay.guests}
              rooms={stay.rooms}
            />
          </>
        ) : roomsError ? (
          <ErrorState
            title="Could not load rooms"
            error={roomsError}
          />
        ) : rooms.length === 0 ? (
          <EmptyState
            title="No rooms available"
            description="Every room is taken or blocked for these dates. Try other dates."
          />
        ) : (
          <RoomPicker
            hotelId={id}
            rooms={rooms}
            stay={stay}
          />
        )}
      </section>

      <section
        id="reviews"
        aria-labelledby="reviews-heading"
        className="space-y-4"
      >
        <h2
          id="reviews-heading"
          className="text-2xl font-medium"
        >
          Guest reviews
        </h2>

        <HotelReviews
          hotelId={id}
          page={reviewsPage}
          queryString={reviewQuery.toString()}
        />
      </section>
    </PageContainer>
  );
}
