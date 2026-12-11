import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftIcon } from "lucide-react";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { PageContainer, PageHeader } from "@/components/common/page";
import { PublicItineraryActions } from "@/components/explore/public-itinerary-actions";
import { FavouriteButton } from "@/components/favourites/favourite-button";
import type { PublicItineraryDetail } from "@/components/explore/types";
import { BudgetSummaryCard } from "@/components/itineraries/budget-summary";
import { formatDate } from "@/components/itineraries/format";
import { CityRoute, ItineraryDays } from "@/components/itineraries/itinerary-days";
import type { DayView } from "@/components/itineraries/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { publicFetch } from "@/lib/api/server";
import { ApiError } from "@/lib/api/shared";

// ISR (PDF section 9): never read cookies/getCurrentUser here; interactive
// per-user actions (Edit for author, Clone/Report for others) live in Client Components.
export const revalidate = 60;

export async function generateStaticParams() {
  return [];
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  try {
    const itinerary = await publicFetch<PublicItineraryDetail>(
      `/itineraries/public/${id}`,
      { revalidate: 60 },
    );
    return {
      title: itinerary.title,
      description: `Public travel itinerary covering ${itinerary.countries.join(", ")} by ${itinerary.author.name}.`,
    };
  } catch {
    return { title: "Public itinerary" };
  }
}

export default async function PublicItineraryDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  let itinerary: PublicItineraryDetail;
  try {
    itinerary = await publicFetch<PublicItineraryDetail>(`/itineraries/public/${id}`, {
      revalidate: 60,
    });
  } catch (err) {
    if (err instanceof ApiError && (err.status === 404 || err.status === 400)) {
      notFound();
    }
    return (
      <PageContainer>
        <PageHeader title="Public itinerary" />
        <ErrorState title="Could not load itinerary" error={err} />
      </PageContainer>
    );
  }

  const normalizedDays: DayView[] = itinerary.days.map((day) => ({
    _id: day._id,
    city: day.city,
    notes: day.notes ?? "",
    dayNumber: day.dayNumber,
    date: day.date,
    activities: day.activities.map((a, idx) => ({
      _id: a._id,
      day: day._id,
      title: a.title,
      description: a.description ?? null,
      startTime: a.startTime ?? null,
      endTime: a.endTime ?? null,
      order: idx + 1,
      images: a.images ?? [],
      cost: a.cost ?? null,
      currency: a.currency ?? null,
    })),
  }));

  return (
    <PageContainer>
      <div className="mb-4">
        <Button asChild variant="ghost" size="sm">
          <Link href="/explore/itineraries">
            <ArrowLeftIcon className="size-4" />
            Back to public itineraries
          </Link>
        </Button>
      </div>

      <PageHeader
        title={itinerary.title}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <span>{itinerary.countries.join(", ")}</span>
            <span>·</span>
            <span>Starts {formatDate(itinerary.startDate, true)}</span>
            <span>·</span>
            <span>
              {normalizedDays.length} {normalizedDays.length === 1 ? "day" : "days"}
            </span>
            <span>·</span>
            <span>
              by{" "}
              <Link
                href={`/blog/authors/${itinerary.author._id}`}
                className="font-medium text-foreground hover:underline"
              >
                {itinerary.author.name}
              </Link>
            </span>
          </span>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <FavouriteButton itemType="itinerary" itemId={itinerary._id} />
            <PublicItineraryActions
              itineraryId={itinerary._id}
              authorId={itinerary.author._id}
            />
          </div>
        }
      />

      {itinerary.clonedFrom?.title && (
        <div className="mb-6 flex flex-wrap items-center gap-2">
          <Badge variant="outline">
            Cloned from &ldquo;{itinerary.clonedFrom.title}&rdquo;
            {itinerary.clonedFrom.ownerName ? ` by ${itinerary.clonedFrom.ownerName}` : ""}
          </Badge>
        </div>
      )}

      {itinerary.cityGroups.length > 0 && (
        <div className="mb-6">
          <CityRoute groups={itinerary.cityGroups} />
        </div>
      )}

      {normalizedDays.length === 0 ? (
        <EmptyState
          title="No days added yet"
          description="This public itinerary does not have any planned days yet."
        />
      ) : (
        <div className="space-y-6">
          {/* ITN-21: read-only budget, fetched in the browser in the visitor's chosen currency */}
          <BudgetSummaryCard itineraryId={itinerary._id} isPublic />
          <ItineraryDays days={normalizedDays} />
        </div>
      )}
    </PageContainer>
  );
}