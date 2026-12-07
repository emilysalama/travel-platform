// Hotel search (HTL-11, HTL-12). Dynamic SSR (PDF section 9): results depend on the URL query,
// so every search is shareable and the back button works. Public: guests can search too.
import type { Metadata } from "next";
import { SearchXIcon } from "lucide-react";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { PageContainer, PageHeader } from "@/components/common/page";
import { PaginationBar } from "@/components/common/pagination-bar";
import { HotelResults } from "@/components/hotel/hotel-results";
import { HotelSearchForm } from "@/components/hotel/hotel-search-form";
import type { HotelSearchResponse } from "@/components/hotel/types";
import { serverFetch } from "@/lib/api/server";

export const metadata: Metadata = {
  title: "Find hotels",
  description: "Search hotels by destination and dates, then filter by price and rating.",
};

type SearchParams = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const num = (v: string) => (v === "" ? undefined : Number(v));

export default async function HotelsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const values = {
    destination: one(sp.destination).trim(),
    checkIn: one(sp.checkIn),
    checkOut: one(sp.checkOut),
    guests: one(sp.guests) || "2",
    rooms: one(sp.rooms) || "1",
    minPrice: one(sp.minPrice),
    maxPrice: one(sp.maxPrice),
    minRating: one(sp.minRating),
    sortBy: one(sp.sortBy),
    order: one(sp.order) || "asc",
  };
  const page = Math.max(1, Number.parseInt(one(sp.page), 10) || 1);
  const searched = Boolean(values.destination && values.checkIn && values.checkOut);

  let result: HotelSearchResponse | null = null;
  let error: unknown = null;
  if (searched) {
    try {
      result = await serverFetch<HotelSearchResponse>("/hotels/search", {
        query: {
          destination: values.destination,
          checkIn: values.checkIn,
          checkOut: values.checkOut,
          guests: Number(values.guests),
          rooms: Number(values.rooms),
          minPrice: num(values.minPrice),
          maxPrice: num(values.maxPrice),
          minRating: num(values.minRating),
          sortBy: values.sortBy || undefined,
          order: values.sortBy ? values.order : undefined,
          page,
        },
      });
    } catch (e) {
      error = e;
    }
  }

  return (
    <PageContainer>
      <PageHeader title="Find hotels" description="Search by destination and dates. Book one or more rooms in a single reservation." />
      <HotelSearchForm key={JSON.stringify(values)} values={values} />

      {!searched ? (
        <p className="text-muted-foreground">Enter a destination and your dates to see available hotels.</p>
      ) : error || !result ? (
        <ErrorState title="Could not load hotels" error={error} />
      ) : result.data.length === 0 ? (
        <EmptyState
          icon={<SearchXIcon />}
          title="No hotels found"
          description="No hotel has enough free rooms for these dates and guests. Try other dates or loosen the filters."
        />
      ) : (
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            {result.meta.total} hotel{result.meta.total === 1 ? "" : "s"} found
          </p>
          <HotelResults
            hotels={result.data}
            stay={{ checkIn: values.checkIn, checkOut: values.checkOut, guests: values.guests, rooms: values.rooms }}
          />
          <PaginationBar page={result.meta.page} totalPages={result.meta.totalPages} />
        </div>
      )}
    </PageContainer>
  );
}