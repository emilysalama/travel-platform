import type { Metadata } from "next";
import Link from "next/link";

import { PageContainer, PageHeader } from "@/components/common/page";
import { ActivitiesEditor, MAX_ACTIVITY_IMAGES } from "@/components/itineraries/activities-editor";
import { BudgetEntriesEditor, TransportCostsEditor } from "@/components/itineraries/budget-editor";
import { BudgetSummaryCard } from "@/components/itineraries/budget-summary";
import { DaysEditor } from "@/components/itineraries/days-editor";
import { ItineraryDetailsCard } from "@/components/itineraries/details-editor";
import { formatDate } from "@/components/itineraries/format";
import { CityRoute } from "@/components/itineraries/itinerary-days";
import { LinkedBookingsEditor } from "@/components/itineraries/linked-bookings";
import { mostUsedCurrency } from "@/components/itineraries/money";
import { loadItinerary } from "@/components/itineraries/server";
import type {
  BudgetsResponse,
  LinkedBookingsResponse,
} from "@/components/itineraries/types";
import { VisibilityToggle } from "@/components/itineraries/visibility-toggle";
import { buttonVariants } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { serverFetch } from "@/lib/api/server";

// Private editor: dynamic SSR for the data, client components for the editing.
export const metadata: Metadata = { title: "Edit itinerary" };

type Props = { params: Promise<{ id: string }> };

export default async function EditItineraryPage({ params }: Props) {
  const { id } = await params;
  // Load the itinerary first: a 404 shows the not-found page before anything else is fetched
  const [itinerary, { days, cityGroups }] = await loadItinerary(id);
  const { budgetEntries, transportCosts } = await serverFetch<BudgetsResponse>(
    `/itineraries/${id}/budgets`,
  );
  let linkedBookings: LinkedBookingsResponse["bookings"] = [];
  try {
    const res = await serverFetch<LinkedBookingsResponse>(
      `/itineraries/${id}/bookings`,
    );
    linkedBookings = res.bookings ?? [];
  } catch {
    // Non-fatal if linked bookings endpoint is unavailable
  }

  const activityCosts = days
    .flatMap((d) => d.activities)
    .filter((a) => a.cost != null && a.currency)
    .map((a) => ({ _id: a._id, amount: a.cost as number, currency: a.currency as string }));
  const allCosts = [...budgetEntries, ...transportCosts, ...linkedBookings, ...activityCosts];
  const defaultCurrency = mostUsedCurrency(allCosts);
  // Changes whenever a cost, day or linked booking changes, so the total re-fetches
  const budgetSignature = [
    ...allCosts.map((c) => `${c._id}:${c.amount}:${c.currency}`),
    ...transportCosts.map((t) => `${t._id}:${t.day ?? ""}`),
    ...days.map((d) => `${d._id}:${d.dayNumber}:${d.city}`),
  ].join("|");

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

      <div className="space-y-10">
        <div className="space-y-6">
          <ItineraryDetailsCard itinerary={itinerary} />
          <VisibilityToggle itineraryId={id} isPublic={itinerary.isPublic} />
        </div>

        <Separator />

        <section className="space-y-4">
          <div className="space-y-1">
            <h2 className="text-lg font-semibold">Days</h2>
            <p className="text-sm text-muted-foreground">
              Add one or several days in a city, change a day&apos;s city or notes, reorder or delete days.
              Dates follow the start date ({formatDate(itinerary.startDate)}).
            </p>
          </div>
          {cityGroups.length > 0 && <CityRoute groups={cityGroups} />}
          <DaysEditor itineraryId={id} days={days} countries={itinerary.countries} />
        </section>

        <Separator />

        <section className="space-y-4">
          <div className="space-y-1">
            <h2 className="text-lg font-semibold">Activities</h2>
            <p className="text-sm text-muted-foreground">
              Plan what you&apos;ll do each day, with optional times, notes, a cost and up to{" "}
              {MAX_ACTIVITY_IMAGES} images per activity.
            </p>
          </div>
          <ActivitiesEditor itineraryId={id} days={days} defaultCurrency={defaultCurrency} />
        </section>

        <Separator />

        <section className="space-y-4">
          <div className="space-y-1">
            <h2 className="text-lg font-semibold">Budget</h2>
            <p className="text-sm text-muted-foreground">
              Track costs per day and between cities, each in its own currency, and see the total by
              category, day and city in the currency you choose.
            </p>
          </div>
          <BudgetSummaryCard
            itineraryId={id}
            signature={budgetSignature}
            isEmpty={allCosts.length === 0}
          />
          <LinkedBookingsEditor
            itineraryId={id}
            days={days}
            links={linkedBookings}
          />
          <TransportCostsEditor
            itineraryId={id}
            costs={transportCosts}
            days={days}
            countries={itinerary.countries}
            defaultCurrency={defaultCurrency}
          />
          <BudgetEntriesEditor
            itineraryId={id}
            days={days}
            entries={budgetEntries}
            defaultCurrency={defaultCurrency}
          />
        </section>
      </div>
    </PageContainer>
  );
}