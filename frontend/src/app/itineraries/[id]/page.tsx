import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { EmptyState } from "@/components/common/empty-state";
import { PageContainer, PageHeader } from "@/components/common/page";
import { formatDate } from "@/components/itineraries/format";
import { CityRoute, ItineraryDays } from "@/components/itineraries/itinerary-days";
import type { DaysResponse, ItineraryDetail } from "@/components/itineraries/types";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { serverFetch } from "@/lib/api/server";
import { ApiError } from "@/lib/api/shared";

// Private page: not indexed, a tab title is enough.
export const metadata: Metadata = { title: "Itinerary" };

type Props = { params: Promise<{ id: string }> };

async function load(id: string) {
  try {
    return await Promise.all([
      serverFetch<ItineraryDetail>(`/itineraries/${id}`),
      serverFetch<DaysResponse>(`/itineraries/${id}/days`),
    ]);
  } catch (error) {
    // 404: missing or not yours. 400: malformed id. Both look like "not found".
    if (error instanceof ApiError && (error.status === 404 || error.status === 400)) notFound();
    throw error; // anything else goes to app/itineraries/error.tsx
  }
}

export default async function ItineraryPage({ params }: Props) {
  const { id } = await params;
  const [itinerary, { days, cityGroups }] = await load(id);

  const lastDay = days.at(-1);
  const summary = [
    itinerary.countries.join(", "),
    lastDay
      ? `${formatDate(itinerary.startDate)} – ${formatDate(lastDay.date)}`
      : `from ${formatDate(itinerary.startDate)}`,
    `${days.length} ${days.length === 1 ? "day" : "days"}`,
  ].join(" · ");

  const editLink = (
    <Link href={`/itineraries/${id}/edit`} className={buttonVariants()}>
      Edit itinerary
    </Link>
  );

  return (
    <PageContainer>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-2">
            {itinerary.title}
            <Badge variant={itinerary.isPublic ? "default" : "secondary"}>
              {itinerary.isPublic ? "Public" : "Private"}
            </Badge>
          </span>
        }
        description={summary}
        actions={
          <>
            <Link href="/itineraries" className={buttonVariants({ variant: "outline" })}>
              Back to my itineraries
            </Link>
            {/* ITN-26: Ziad's flight search for this itinerary */}
            <Link href={`/itineraries/${id}/flights`} className={buttonVariants({ variant: "outline" })}>
              Search flights
            </Link>
            {editLink}
          </>
        }
      />

      {itinerary.clonedFrom && (
        <p className="mb-6 text-sm text-muted-foreground">
          Copied from “{itinerary.clonedFrom.title}” by {itinerary.clonedFrom.ownerName}.
        </p>
      )}

      {days.length === 0 ? (
        <EmptyState
          title="No days yet"
          description="Open the editor to add the first day of your trip."
          action={editLink}
        />
      ) : (
        <div className="space-y-6">
          <CityRoute groups={cityGroups} />
          <ItineraryDays days={days} />
        </div>
      )}
    </PageContainer>
  );
}