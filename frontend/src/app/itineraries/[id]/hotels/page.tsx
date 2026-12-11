// Hotels for an itinerary (ITN-25). Dynamic SSR (PDF section 9: private itinerary pages).
// The guard in src/app/itineraries/layout.tsx requires role "user"; the backend checks ownership.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { HotelIcon } from "lucide-react";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { PageContainer, PageHeader } from "@/components/common/page";
import { formatStayDate } from "@/components/hotel/format";
import { HotelResults } from "@/components/hotel/hotel-results";
import type { ItineraryHotelsResponse } from "@/components/hotel/types";
import type { ItineraryDetail } from "@/components/itineraries/types";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { ApiError } from "@/lib/api";
import { serverFetch } from "@/lib/api/server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Itinerary hotels" };

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const positive = (v: string) => {
  const n = Number(v);
  return Number.isInteger(n) && n >= 1 ? n : undefined;
};

// The backend reports validation failures field by field (ApiError.fieldErrors).
// ErrorState only shows one message, so join them into it. Falls back to the plain error when there are none.
function withFieldErrors(err: unknown): unknown {
  if (!(err instanceof ApiError)) return err;
  const details = Object.entries(err.fieldErrors).map(([field, message]) => `${field}: ${message}`);
  return details.length > 0 ? new Error(`${err.message}. ${details.join(". ")}`) : err;
}

export default async function ItineraryHotelsPage({ params, searchParams }: Props) {
  const { id } = await params;
  const sp = await searchParams;
  const guestsRaw = one(sp.guests);
  const roomsRaw = one(sp.rooms);
  const guests = positive(guestsRaw);
  const rooms = positive(roomsRaw);

  let itinerary: ItineraryDetail;
  try {
    itinerary = await serverFetch<ItineraryDetail>(`/itineraries/${id}`);
  } catch (err) {
    if (err instanceof ApiError) {
      if (err.status === 403) redirect("/forbidden");
      if (err.status === 404 || err.status === 400) notFound();
    }
    return (
      <PageContainer>
        <PageHeader title="Itinerary hotels" />
        <ErrorState title="Could not load this itinerary" error={err} />
      </PageContainer>
    );
  }

  let data: ItineraryHotelsResponse;
  try {
    data = await serverFetch<ItineraryHotelsResponse>(`/itineraries/${id}/hotels`, { query: { guests, rooms } });
  } catch (err) {
    if (err instanceof ApiError) {
      if (err.status === 403) redirect("/forbidden");
      if (err.status === 404) notFound();
    }
    // Anything else, such as a guest count the backend rejects, shows the backend's message and its field errors
    return (
      <PageContainer>
        <PageHeader title="Itinerary hotels" />
        <ErrorState title="Could not load hotels for this itinerary" error={withFieldErrors(err)} />
      </PageContainer>
    );
  }

  return (
    <PageContainer className="space-y-8">
      <PageHeader
        title={`Hotels for ${itinerary.title}`}
        description="Hotels with free rooms for each stay of your itinerary."
        actions={
          <Button asChild variant="outline">
            <Link href={`/itineraries/${id}`}>Back to itinerary</Link>
          </Button>
        }
      />

      <form method="get" className="flex flex-wrap items-end gap-4 rounded-xl border bg-card p-4">
        <Field className="w-32">
          <FieldLabel htmlFor="guests">Guests</FieldLabel>
          <Input id="guests" name="guests" type="number" min={1} max={40} placeholder="2" defaultValue={guestsRaw} />
        </Field>
        <Field className="w-32">
          <FieldLabel htmlFor="rooms">Rooms</FieldLabel>
          <Input id="rooms" name="rooms" type="number" min={1} max={10} placeholder="1" defaultValue={roomsRaw} />
        </Field>
        <Button type="submit">Update</Button>
      </form>

      {data.stays.length === 0 ? (
        <EmptyState
          icon={<HotelIcon />}
          title="No stays yet"
          description="Add days with a city to your itinerary, then the hotels for each stay will appear here."
          action={
            <Button asChild variant="outline">
              <Link href={`/itineraries/${id}/edit`}>Edit itinerary</Link>
            </Button>
          }
        />
      ) : (
        data.stays.map((stay) => (
          <section key={`${stay.city}-${stay.fromDay}`} className="space-y-4">
            <div>
              <h2 className="text-2xl font-medium">{stay.city}</h2>
              <p className="text-sm text-muted-foreground">
                Day {stay.fromDay}
                {stay.toDay !== stay.fromDay ? ` to ${stay.toDay}` : ""} &middot; {formatStayDate(stay.checkIn)} to{" "}
                {formatStayDate(stay.checkOut)} &middot; {stay.nights} night{stay.nights === 1 ? "" : "s"}
              </p>
            </div>
            {stay.hotels.length === 0 ? (
              <EmptyState
                icon={<HotelIcon />}
                title={`No hotels available in ${stay.city}`}
                description="No hotel has free rooms for these dates. Try changing the dates of your itinerary."
              />
            ) : (
              <HotelResults
                hotels={stay.hotels}
                stay={{
                  checkIn: stay.checkIn,
                  checkOut: stay.checkOut,
                  guests: String(guests ?? 2),
                  rooms: String(rooms ?? 1),
                }}
              />
            )}
          </section>
        ))
      )}
    </PageContainer>
  );
}