// FLT-03 / FLT-30 the moderator's flights (M2 Halla). Dynamic SSR (PDF section 9): the layout checks
// the airline_moderator role and this server component loads GET /api/flights/mine with the
// moderator's cookies on every request, so statuses and seats are always current.
// One status at a time (?status=, default Scheduled), 10 per page (?page=).
import type { Metadata } from "next";
import Link from "next/link";
import { AirlineFlightsTable } from "@/components/airline/airline-flights-table";
import { FLIGHT_STATUSES, type AirlineFlightsPage, type FlightStatus } from "@/components/airline/flight-types";
import { getAirportMapServer } from "@/components/airline/reference-server";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page";
import { PaginationBar } from "@/components/common/pagination-bar";
import { buttonVariants } from "@/components/ui/button";
import { serverFetch } from "@/lib/api/server";
import { ApiError } from "@/lib/api/shared";

export const metadata: Metadata = { title: "Flights" };

type Props = { searchParams: Promise<{ status?: string; page?: string }> };

const EMPTY: Record<FlightStatus, { title: string; description: string }> = {
  Scheduled: { title: "No scheduled flights", description: "Create a flight to start selling seats." },
  Departed: { title: "No departed flights", description: "Flights move here automatically after they depart." },
  Cancelled: { title: "No cancelled flights", description: "Flights you cancel are listed here." },
};

export default async function FlightsPage({ searchParams }: Props) {
  const query = await searchParams;
  const status = FLIGHT_STATUSES.find((s) => s === query.status) ?? "Scheduled";
  const page = Math.max(1, Number.parseInt(query.page ?? "1", 10) || 1);

  const newFlight = (
    <Link href="/dashboard/airline/flights/new" className={buttonVariants()}>
      New flight
    </Link>
  );

  let result: AirlineFlightsPage;
  try {
    result = await serverFetch<AirlineFlightsPage>("/flights/mine", { query: { status, page } });
  } catch (error) {
    // 403: the moderator account is not linked to an airline.
    if (error instanceof ApiError && error.status === 403) {
      return (
        <>
          <PageHeader title="Flights" />
          <EmptyState title="No airline linked to your account" description="Ask an admin to link your moderator account to an airline." />
        </>
      );
    }
    throw error; // anything else goes to app/error.tsx
  }
  const airports = result.data.length > 0 ? await getAirportMapServer() : new Map();

  return (
    <>
      <PageHeader
        title="Flights"
        description="Times are shown in each airport's local time."
        actions={newFlight}
      />

      <nav aria-label="Flight status" className="mb-6 flex flex-wrap gap-2">
        {FLIGHT_STATUSES.map((s) => (
          <Link
            key={s}
            href={`?status=${s}`}
            aria-current={s === status ? "page" : undefined}
            className={buttonVariants({ variant: s === status ? "default" : "outline", size: "sm" })}
          >
            {s}
          </Link>
        ))}
      </nav>

      {result.data.length === 0 ? (
        <EmptyState {...EMPTY[status]} action={status === "Scheduled" ? newFlight : undefined} />
      ) : (
        <>
          <AirlineFlightsTable flights={result.data} airports={airports} />
          <PaginationBar page={result.meta.page} totalPages={result.meta.totalPages} />
        </>
      )}
    </>
  );
}
