import type { Metadata } from "next";
import Link from "next/link";
import { PlaneIcon } from "lucide-react";

import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { PageContainer, PageHeader } from "@/components/common/page";
import { PaginationBar } from "@/components/common/pagination-bar";
import { FlightResults } from "@/components/flights/flight-results";
import { RoundTripSelector } from "@/components/flights/round-trip-selector";
import {
  FlightSearchForm,
  type FlightSearchInitialValues,
} from "@/components/flights/search-form";
import type {
  AirportOption,
  CabinClass,
  FlightResultItem,
  PaginatedResponse,
  RoundTripSearchResponse,
} from "@/components/flights/types";
import { Button } from "@/components/ui/button";
import { publicFetch } from "@/lib/api/server";

// Dynamic SSR (PDF Section 9): flight search results and seat counts depend on
// request query params and real-time inventory.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Search Flights",
  description:
    "Search one-way and round-trip scheduled flights by route, date, passengers, cabin class, and price.",
};

type SearchParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

function isRoundTrip(
  data: PaginatedResponse<FlightResultItem> | RoundTripSearchResponse,
): data is RoundTripSearchResponse {
  return "outbound" in data && "returnFlights" in data;
}

export default async function FlightsSearchPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const sp = await searchParams;

  // Support both Emily's home-page params (from, to, date, passengers) and full API params
  const departureAirport = (
    first(sp.from) || first(sp.departureAirport)
  ).toUpperCase();
  const arrivalAirport = (
    first(sp.to) || first(sp.arrivalAirport)
  ).toUpperCase();
  const departureDate = first(sp.date) || first(sp.departureDate);
  const returnDate = first(sp.returnDate);
  const adults = Math.max(
    1,
    Number(first(sp.adults) || first(sp.passengers) || "1") || 1,
  );
  const childrenCount = Math.max(0, Number(first(sp.children) || "0") || 0);
  const infants = Math.max(0, Number(first(sp.infants) || "0") || 0);
  const cabinClass = (first(sp.cabinClass) as CabinClass) || "";
  const minPrice = first(sp.minPrice);
  const maxPrice = first(sp.maxPrice);
  const sortByRaw = first(sp.sortBy);
  const sortBy: FlightSearchInitialValues["sortBy"] =
    sortByRaw === "duration" || sortByRaw === "departureTime" ? sortByRaw : "price";
  const sortOrder: "asc" | "desc" = first(sp.sortOrder) === "desc" ? "desc" : "asc";
  const page = Math.max(1, Number(first(sp.page) || "1") || 1);

  const initial: FlightSearchInitialValues = {
    departureAirport,
    arrivalAirport,
    departureDate,
    returnDate,
    adults,
    children: childrenCount,
    infants,
    cabinClass,
    minPrice,
    maxPrice,
    sortBy,
    sortOrder,
  };

  let airports: AirportOption[] = [];
  let airportsError: unknown = null;
  try {
    airports = await publicFetch<AirportOption[]>("/airports", { revalidate: 3600 });
  } catch (err) {
    airportsError = err;
  }

  const hasSearch = Boolean(departureAirport && arrivalAirport && departureDate);
  let searchResult:
    | PaginatedResponse<FlightResultItem>
    | RoundTripSearchResponse
    | null = null;
  let searchError: unknown = null;

  if (hasSearch) {
    try {
      searchResult = await publicFetch<
        PaginatedResponse<FlightResultItem> | RoundTripSearchResponse
      >("/flights/search", {
        revalidate: 0,
        query: {
          departureAirport,
          arrivalAirport,
          departureDate,
          returnDate: returnDate || undefined,
          adults,
          children: childrenCount,
          infants,
          cabinClass: cabinClass || undefined,
          minPrice: minPrice || undefined,
          maxPrice: maxPrice || undefined,
          sortBy,
          sortOrder,
          page,
        },
      });
    } catch (err) {
      searchError = err;
    }
  }

  const passengerQuery = `adults=${adults}&children=${childrenCount}&infants=${infants}`;

  return (
    <PageContainer>
      <PageHeader
        title="Search flights"
        description="Find one-way and round-trip flights with real-time seat availability."
      />

      {airportsError ? (
        <ErrorState title="Could not load airports" error={airportsError} />
      ) : (
        <FlightSearchForm airports={airports} initial={initial} />
      )}

      {!hasSearch ? (
        <EmptyState
          icon={<PlaneIcon />}
          title="Where would you like to fly?"
          description="Select your departure airport, arrival airport, and travel date above to see available flights."
        />
      ) : searchError ? (
        <ErrorState title="Flight search failed" error={searchError} />
      ) : searchResult && isRoundTrip(searchResult) ? (
        <RoundTripSelector
          outbound={searchResult.outbound}
          returnFlights={searchResult.returnFlights}
          adults={adults}
          childrenCount={childrenCount}
          infants={infants}
        />
      ) : searchResult ? (
        <>
          <FlightResults
            flights={searchResult.data}
            requiredSeats={adults + childrenCount}
            detailsHref={(f) => `/flights/${f.id}?${passengerQuery}`}
            bookHref={(f, cabin) =>
              `/flights/book?flightId=${f.id}&cabinClass=${encodeURIComponent(cabin)}&${passengerQuery}`
            }
            emptyAction={
              <Button asChild variant="outline">
                <Link href="/flights">Reset search</Link>
              </Button>
            }
          />
          <PaginationBar
            page={searchResult.meta.page}
            totalPages={searchResult.meta.totalPages}
          />
        </>
      ) : null}
    </PageContainer>
  );
}
