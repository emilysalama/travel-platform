import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ErrorState } from "@/components/common/error-state";
import { PageContainer, PageHeader } from "@/components/common/page";
import {
  ItineraryFlights,
  type ItineraryFlightLeg,
} from "@/components/flights/itinerary-flights";
import type { AirportOption } from "@/components/flights/types";
import type { DaysResponse, ItineraryDetail } from "@/components/itineraries/types";
import { Button } from "@/components/ui/button";
import { publicFetch, serverFetch } from "@/lib/api/server";
import { ApiError } from "@/lib/api/shared";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Itinerary Flights | Travel Platform",
};

export default async function ItineraryFlightsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  let itinerary: ItineraryDetail;
  let daysData: DaysResponse;
  let flightsContext: { legs: ItineraryFlightLeg[] };
  let airports: AirportOption[];

  try {
    [itinerary, daysData, flightsContext, airports] = await Promise.all([
      serverFetch<ItineraryDetail>(`/itineraries/${id}`),
      serverFetch<DaysResponse>(`/itineraries/${id}/days`),
      serverFetch<{ legs: ItineraryFlightLeg[] }>(`/itineraries/${id}/flights`),
      publicFetch<AirportOption[]>("/airports", { revalidate: 3600 }),
    ]);
  } catch (err) {
    if (err instanceof ApiError && (err.status === 404 || err.status === 400)) {
      notFound();
    }
    return (
      <PageContainer>
        <PageHeader title="Itinerary flights" />
        <ErrorState title="Could not load itinerary flights" error={err} />
      </PageContainer>
    );
  }

  const firstCity = daysData.days[0]?.city;
  const lastDayDate = daysData.days.at(-1)?.date ?? itinerary.startDate;

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        title={`Flights for ${itinerary.title}`}
        description="Search flights matching your itinerary dates and city moves."
        actions={
          <Button asChild variant="outline">
            <Link href={`/itineraries/${id}`}>Back to itinerary</Link>
          </Button>
        }
      />

      <ItineraryFlights
        firstCity={firstCity}
        startDate={itinerary.startDate}
        lastDayDate={lastDayDate}
        airports={airports}
        legs={flightsContext.legs ?? []}
      />
    </PageContainer>
  );
}
