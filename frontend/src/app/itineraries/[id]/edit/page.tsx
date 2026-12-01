import type { Metadata } from "next";
import Link from "next/link";

import { PageContainer, PageHeader } from "@/components/common/page";
import { DaysEditor } from "@/components/itineraries/days-editor";
import { formatDate } from "@/components/itineraries/format";
import { CityRoute } from "@/components/itineraries/itinerary-days";
import { loadItinerary } from "@/components/itineraries/server";
import { buttonVariants } from "@/components/ui/button";

// Private editor: dynamic SSR for the data, client components for the editing.
export const metadata: Metadata = { title: "Edit itinerary" };

type Props = { params: Promise<{ id: string }> };

export default async function EditItineraryPage({ params }: Props) {
  const { id } = await params;
  const [itinerary, { days, cityGroups }] = await loadItinerary(id);

  return (
    <PageContainer>
      <PageHeader
        title={`Edit: ${itinerary.title}`}
        description="Changes are saved as soon as you make them."
        actions={
          <Link href={`/itineraries/${id}`} className={buttonVariants({ variant: "outline" })}>
            View itinerary
          </Link>
        }
      />

      <section className="space-y-4">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold">Days</h2>
          <p className="text-sm text-muted-foreground">
            Add a city for each day, change a day&apos;s city, reorder or delete days. Dates follow the
            start date ({formatDate(itinerary.startDate)}).
          </p>
        </div>
        {cityGroups.length > 0 && <CityRoute groups={cityGroups} />}
        <DaysEditor itineraryId={id} days={days} />
      </section>
    </PageContainer>
  );
}