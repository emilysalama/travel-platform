import type { Metadata } from "next";
import Link from "next/link";

import { EmptyState } from "@/components/common/empty-state";
import { PageContainer, PageHeader } from "@/components/common/page";
import { BudgetSummaryCard } from "@/components/itineraries/budget-summary";
import { formatDate } from "@/components/itineraries/format";
import { CityRoute, ItineraryDays } from "@/components/itineraries/itinerary-days";
import { LinkedBookingsList } from "@/components/itineraries/linked-bookings";
import { PrintItineraryButton } from "@/components/itineraries/print-itinerary-button";
import { loadItinerary } from "@/components/itineraries/server";
import type { LinkedBookingsResponse } from "@/components/itineraries/types";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { serverFetch } from "@/lib/api/server";

// Private page: not indexed, a tab title is enough.
export const metadata: Metadata = { title: "Itinerary" };

type Props = { params: Promise<{ id: string }> };

export default async function ItineraryPage({ params }: Props) {
  const { id } = await params;
  // Shared loader: 404/400 from the backend shows the not-found page
  const [itinerary, { days, cityGroups }] = await loadItinerary(id);
  let linkedBookings: LinkedBookingsResponse["bookings"] = [];
  try {
    const res = await serverFetch<LinkedBookingsResponse>(`/itineraries/${id}/bookings`);
    linkedBookings = res.bookings ?? [];
  } catch {
    // Non-fatal
  }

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
    <PageContainer className="print:py-0">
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
          <div className="flex flex-wrap gap-2 print:hidden">
            <PrintItineraryButton />
            <Link href="/itineraries" className={buttonVariants({ variant: "outline" })}>
              Back to my itineraries
            </Link>
            {/* ITN-21: Abdelrahman's public detail page, only for public itineraries */}
            {itinerary.isPublic && (
              <Link
                href={`/explore/itineraries/${id}`}
                className={buttonVariants({ variant: "outline" })}
              >
                View public page
              </Link>
            )}
            {/* ITN-26: Ziad's flight search for this itinerary */}
            <Link href={`/itineraries/${id}/flights`} className={buttonVariants({ variant: "outline" })}>
              Search flights
            </Link>
            {/* ITN-25: Ahmed's hotel search for this itinerary */}
            <Link href={`/itineraries/${id}/hotels`} className={buttonVariants({ variant: "outline" })}>
              Search hotels
            </Link>
            {editLink}
          </div>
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
          <LinkedBookingsList links={linkedBookings} days={days} />
          {/* ITN-14 / ITN-18: budget by category, day and city in the chosen currency */}
          <BudgetSummaryCard itineraryId={id} />
          <ItineraryDays days={days} />
        </div>
      )}
    </PageContainer>
  );
}