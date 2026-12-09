import type { Metadata } from "next";
import Link from "next/link";
import { HeartIcon, StarIcon } from "lucide-react";

import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { PageContainer, PageHeader } from "@/components/common/page";
import { FavouriteButton } from "@/components/favourites/favourite-button";
import type { FavouritesResponse } from "@/components/favourites/types";
import { ItineraryCard } from "@/components/itineraries/itinerary-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { serverFetch } from "@/lib/api/server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "My Favourites",
};

export default async function FavouritesPage() {
  let data: FavouritesResponse | null = null;
  let loadError: unknown = null;

  try {
    data = await serverFetch<FavouritesResponse>("/favourites");
  } catch (err) {
    loadError = err;
  }

  const hotels = data?.hotels ?? [];
  const itineraries = data?.itineraries ?? [];
  const isEmpty = hotels.length === 0 && itineraries.length === 0;

  return (
    <PageContainer className="space-y-8">
      <PageHeader
        title="My favourites"
        description="Hotels and public itineraries you saved for later."
      />

      {loadError ? (
        <ErrorState title="Could not load favourites" error={loadError} />
      ) : isEmpty ? (
        <EmptyState
          icon={<HeartIcon />}
          title="No favourites yet"
          description="Tap the heart button on any hotel or public itinerary to save it here."
          action={
            <div className="flex flex-wrap gap-2">
              <Button asChild variant="outline">
                <Link href="/hotels">Explore hotels</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/explore/itineraries">Explore itineraries</Link>
              </Button>
            </div>
          }
        />
      ) : (
        <>
          {hotels.length > 0 && (
            <section className="space-y-4">
              <h2 className="text-xl font-semibold">Saved hotels</h2>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {hotels.map((hotel) => (
                  <Card key={hotel.id} className="flex flex-col justify-between">
                    <CardHeader>
                      <CardTitle className="text-lg">
                        <Link href={`/hotels/${hotel.id}`} className="hover:underline">
                          {hotel.name}
                        </Link>
                      </CardTitle>
                      <CardDescription>
                        {hotel.city}, {hotel.country}
                        {hotel.starClass ? ` · ${hotel.starClass}-star` : ""}
                      </CardDescription>
                    </CardHeader>
                    <CardContent>
                      {hotel.averageRating !== null && (
                        <Badge variant="secondary" className="gap-1">
                          <StarIcon className="size-3" />
                          {hotel.averageRating.toFixed(1)} ({hotel.ratingCount})
                        </Badge>
                      )}
                    </CardContent>
                    <CardFooter className="justify-between gap-2">
                      <Button asChild variant="outline" size="sm">
                        <Link href={`/hotels/${hotel.id}`}>View hotel</Link>
                      </Button>
                      <FavouriteButton
                        itemType="hotel"
                        itemId={hotel.id}
                        refreshOnToggle
                      />
                    </CardFooter>
                  </Card>
                ))}
              </div>
            </section>
          )}

          {itineraries.length > 0 && (
            <section className="space-y-4">
              <h2 className="text-xl font-semibold">Saved public itineraries</h2>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {itineraries.map((it) => (
                  <ItineraryCard
                    key={it.id}
                    href={`/explore/itineraries/${it.id}`}
                    itinerary={{
                      id: it.id,
                      title: it.title,
                      countries: it.countries,
                      startDate: it.startDate,
                    }}
                    actions={
                      <FavouriteButton
                        itemType="itinerary"
                        itemId={it.id}
                        refreshOnToggle
                      />
                    }
                  />
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </PageContainer>
  );
}
