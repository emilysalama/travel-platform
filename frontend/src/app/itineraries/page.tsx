import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { EmptyState } from "@/components/common/empty-state";
import { ListSkeleton } from "@/components/common/loading";
import { PageContainer, PageHeader } from "@/components/common/page";
import { PaginationBar } from "@/components/common/pagination-bar";
import { DeleteItineraryButton } from "@/components/itineraries/delete-itinerary-button";
import { ItineraryCard } from "@/components/itineraries/itinerary-card";
import type { ItinerarySummary, Paginated } from "@/components/itineraries/types";
import { buttonVariants } from "@/components/ui/button";
import { serverFetch } from "@/lib/api/server";

// Private page: no SEO indexing needed, but a tab title helps.
export const metadata: Metadata = { title: "My itineraries" };

type Props = { searchParams: Promise<{ page?: string }> };

export default async function MyItinerariesPage({ searchParams }: Props) {
  const { page: pageParam } = await searchParams;
  const page = Math.max(1, Number(pageParam) || 1);

  return (
    <PageContainer>
      <PageHeader
        title="My itineraries"
        description="Plan your trips day by day, with activities and budgets."
        actions={
          <Link href="/itineraries/new" className={buttonVariants()}>
            New itinerary
          </Link>
        }
      />
      {/* key resets the skeleton when the page number changes */}
      <Suspense key={page} fallback={<ListSkeleton />}>
        <ItineraryList page={page} />
      </Suspense>
    </PageContainer>
  );
}

async function ItineraryList({ page }: { page: number }) {
  // Throws ApiError on failure; app/itineraries/error.tsx shows it.
  const result = await serverFetch<Paginated<ItinerarySummary>>("/itineraries", {
    query: { page },
  });

  if (result.data.length === 0) {
    return (
      <EmptyState
        title={page > 1 ? "No itineraries on this page" : "No itineraries yet"}
        description="Create your first itinerary to start planning a trip."
        action={
          <Link href="/itineraries/new" className={buttonVariants()}>
            New itinerary
          </Link>
        }
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {result.data.map((item) => (
          <ItineraryCard
            key={item._id}
            href={`/itineraries/${item._id}`}
            actions={<DeleteItineraryButton id={item._id} title={item.title} />}
            itinerary={{
              id: item._id,
              title: item.title,
               countries: item.countries,
              startDate: item.startDate,
              dayCount: item.dayCount,
              isPublic: item.isPublic,
              clonedFromTitle: item.clonedFrom?.title,
            }}
          />
        ))}
      </div>
      <PaginationBar page={result.meta.page} totalPages={result.meta.totalPages} />
    </div>
  );
}