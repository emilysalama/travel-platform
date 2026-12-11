import type { Metadata } from "next";
import Link from "next/link";

import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { PageContainer, PageHeader } from "@/components/common/page";
import { FlightBookingFlow } from "@/components/flights/booking-flow";
import type { CabinClass, FlightResultItem } from "@/components/flights/types";
import { Button } from "@/components/ui/button";
import { serverFetch } from "@/lib/api/server";
import { requireUser } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Book flight",
  robots: { index: false, follow: false },
};

type SearchParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

export default async function BookFlightPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requireUser({ roles: ["user"] });

  const sp = await searchParams;
  const flightId = first(sp.flightId);
  const returnFlightId = first(sp.returnFlightId);
  const cabinClass = (first(sp.cabinClass) as CabinClass) || "Economy";
  const adults = Math.max(1, Number(first(sp.adults) || "1") || 1);
  const childrenCount = Math.max(0, Number(first(sp.children) || "0") || 0);
  const infants = Math.max(0, Number(first(sp.infants) || "0") || 0);

  if (!flightId) {
    return (
      <PageContainer>
        <PageHeader title="Book flight" />
        <EmptyState
          title="No flight selected"
          description="Search for a flight and select a cabin class to start booking."
          action={
            <Button asChild>
              <Link href="/flights">Search flights</Link>
            </Button>
          }
        />
      </PageContainer>
    );
  }

  let outbound: FlightResultItem | null = null;
  let returnFlight: FlightResultItem | null = null;
  let loadError: unknown = null;

  try {
    [outbound, returnFlight] = await Promise.all([
      serverFetch<FlightResultItem>(`/flights/${flightId}`),
      returnFlightId
        ? serverFetch<FlightResultItem>(`/flights/${returnFlightId}`)
        : Promise.resolve(null),
    ]);
  } catch (err) {
    loadError = err;
  }

  return (
    <PageContainer>
      <PageHeader
        title="Passenger details & booking"
        description="Enter passenger information and extra baggage, review your summary, and hold your seats."
        actions={
          <Button asChild variant="outline">
            <Link href="/flights">Back to flights</Link>
          </Button>
        }
      />

      {loadError || !outbound ? (
        <ErrorState title="Could not load selected flight" error={loadError} />
      ) : (
        <FlightBookingFlow
          outboundFlight={outbound}
          returnFlight={returnFlight}
          cabinClass={cabinClass}
          initialAdults={adults}
          initialChildren={childrenCount}
          initialInfants={infants}
        />
      )}
    </PageContainer>
  );
}
