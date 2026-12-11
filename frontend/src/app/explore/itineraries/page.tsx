import type { Metadata } from "next";
import Link from "next/link";
import { CompassIcon } from "lucide-react";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { PageContainer, PageHeader } from "@/components/common/page";
import { PaginationBar } from "@/components/common/pagination-bar";
import { PublicItinerariesFilters } from "@/components/explore/public-itineraries-filters";
import type { PublicItinerarySearchResponse } from "@/components/explore/types";
import { ItineraryCard } from "@/components/itineraries/itinerary-card";
import { Button } from "@/components/ui/button";
import { publicFetch } from "@/lib/api/server";

export const metadata: Metadata = {
  title: "Explore itineraries",
  description: "Search and browse public day-by-day travel itineraries shared by travelers.",
};

function single(val: string | string[] | undefined): string {
  return (Array.isArray(val) ? val[0] : val) ?? "";
}

export default async function ExploreItinerariesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const q = single(sp.q).trim();
  const country = single(sp.country).trim();
  const city = single(sp.city).trim();
  // Only whole numbers 1-60 are sent; anything else in the URL is ignored
  const days = (v: string) => {
    const n = Number(v);
    return Number.isInteger(n) && n >= 1 && n <= 60 ? String(n) : "";
  };
  const minDays = days(single(sp.minDays).trim());
  const maxDays = days(single(sp.maxDays).trim());
  const page = Math.max(1, Number.parseInt(single(sp.page) || "1", 10) || 1);
  const filters = { q, country, city, minDays, maxDays };
  const hasFilters = Object.values(filters).some(Boolean);
  // Remount the filter form when the URL changes, so it shows the applied filters
  const filtersKey = JSON.stringify(filters);

  let result: PublicItinerarySearchResponse;
  try {
    result = await publicFetch<PublicItinerarySearchResponse>("/itineraries/public/search", {
      query: {
        q: q || undefined,
        country: country || undefined,
        city: city || undefined,
        minDays: minDays || undefined,
        maxDays: maxDays || undefined,
        page,
      },
      revalidate: 0,
    });
  } catch (err) {
    return (
      <PageContainer>
        <PageHeader
          title="Explore itineraries"
          description="Browse public trip plans and clone them into your own itinerary."
        />
        <PublicItinerariesFilters key={filtersKey} initial={filters} />
        <ErrorState title="Could not load public itineraries" error={err} />
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <PageHeader
        title="Explore itineraries"
        description="Browse public trip plans and clone them into your own itinerary."
      />

      <PublicItinerariesFilters key={filtersKey} initial={filters} />

      {result.data.length === 0 ? (
        <EmptyState
          icon={<CompassIcon />}
          title="No public itineraries found"
          description={
            hasFilters
              ? "Try another keyword or clear some filters."
              : "No public itineraries have been shared yet."
          }
          action={
            hasFilters ? (
              <Button asChild variant="outline">
                <Link href="/explore/itineraries">Show all itineraries</Link>
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-6">
          <p className="text-sm text-muted-foreground">
            {result.meta.total} public {result.meta.total === 1 ? "itinerary" : "itineraries"} found
          </p>

          <div className="grid gap-4 sm:grid-cols-2">
            {result.data.map((item) => (
              <ItineraryCard
                key={item._id}
                href={`/explore/itineraries/${item._id}`}
                itinerary={{
                  id: item._id,
                  title: item.title,
                  countries: item.countries,
                  startDate: item.startDate,
                  dayCount: item.dayCount,
                  author: { id: item.author._id, name: item.author.name },
                  clonedFromTitle: item.clonedFrom?.title,
                }}
              />
            ))}
          </div>

          <PaginationBar page={result.meta.page} totalPages={result.meta.totalPages} />
        </div>
      )}
    </PageContainer>
  );
}