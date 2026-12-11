// Per-flight manage page (M2 Halla): FLT-04 cabins, FLT-05 edit schedule, FLT-06 cancel,
// FLT-08/09 the airline's policies as applied to this flight (edited on /dashboard/airline/policies), FLT-29 bookings, FLT-30 status, GEN-06 local times.
// Dynamic SSR (PDF section 9): the /dashboard/airline layout checks the airline_moderator role, and
// this server component loads the flight with the moderator's cookies on every request, so the
// page always shows current seats and bookings. Only the forms and buttons are client components.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { formatAirportDateTime } from "@/components/airline/airport-time";
import { CabinsSetupForm } from "@/components/airline/cabins-setup-form";
import { CabinsTable } from "@/components/airline/cabins-table";
import { CancelFlightButton } from "@/components/airline/cancel-flight-button";
import { describeTiers } from "@/components/airline/cancellation-tiers";
import { EditScheduleForm } from "@/components/airline/edit-schedule-form";
import { FlightBookings } from "@/components/airline/flight-bookings";
import { FlightStatusBadge } from "@/components/airline/flight-status-badge";
import { FlightTabs, type FlightTab } from "@/components/airline/flight-tabs";
import {
  formatMoney,
  isEditableFlight,
  type FlightBookingsPage,
  type FlightDetails,
} from "@/components/airline/flight-types";
import { getAirportMapServer } from "@/components/airline/reference-server";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { serverFetch } from "@/lib/api/server";
import { ApiError } from "@/lib/api/shared";

export const metadata: Metadata = { title: "Manage flight" };

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string; page?: string }>;
};

const TABS = ["overview", "cabins", "schedule", "policies", "bookings"] as const;

async function load(id: string, page: number) {
  try {
    // GET /flights/:id is public and has no airline id, so the bookings call (owning airline only,
    // 403 otherwise) is what proves this flight belongs to the logged-in moderator.
    return await Promise.all([
      serverFetch<FlightDetails>(`/flights/${id}`),
      serverFetch<FlightBookingsPage>(`/flights/${id}/bookings`, { query: { page } }),
      getAirportMapServer(),
    ]);
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 400)) notFound();
    if (error instanceof ApiError && error.status === 403) redirect("/forbidden");
    throw error; // anything else goes to app/error.tsx
  }
}

export default async function ManageFlightPage({ params, searchParams }: Props) {
  const { id } = await params;
  const query = await searchParams;
  const page = Math.max(1, Number.parseInt(query.page ?? "1", 10) || 1);
  const tab = TABS.find((t) => t === query.tab) ?? "overview";
  const [flight, bookings, airports] = await load(id, page);

  const departureTz = airports.get(flight.departureAirport)?.timeZone ?? "UTC";
  const arrivalTz = airports.get(flight.arrivalAirport)?.timeZone ?? "UTC";
  const editable = isEditableFlight(flight);
  const hasCabins = flight.cabins.length > 0;
  const readOnlyNote = (
    <Alert>
      <AlertDescription>
        {flight.status === "Scheduled"
          ? "This flight has already departed, so it can no longer be changed."
          : `This flight is ${flight.status}, so it can no longer be changed.`}
      </AlertDescription>
    </Alert>
  );

  const overview = (
    <dl className="grid gap-4 sm:grid-cols-2">
      <div className="rounded-lg border border-border bg-card p-4">
        <dt className="text-sm text-muted-foreground">Departs {flight.departureAirport} · {flight.departureAirportName}</dt>
        <dd className="text-lg font-semibold">{formatAirportDateTime(flight.departureTimeUtc, departureTz)}</dd>
      </div>
      <div className="rounded-lg border border-border bg-card p-4">
        <dt className="text-sm text-muted-foreground">Arrives {flight.arrivalAirport} · {flight.arrivalAirportName}</dt>
        <dd className="text-lg font-semibold">{formatAirportDateTime(flight.arrivalTimeUtc, arrivalTz)}</dd>
      </div>
      <div className="rounded-lg border border-border bg-card p-4">
        <dt className="text-sm text-muted-foreground">Duration</dt>
        <dd className="text-lg font-semibold">{flight.duration}</dd>
      </div>
      <div className="rounded-lg border border-border bg-card p-4">
        <dt className="text-sm text-muted-foreground">Extra bags</dt>
        <dd className="text-lg font-semibold">
          {flight.extraBagPrice > 0
            ? `${formatMoney(flight.extraBagPrice)} each, up to ${flight.maxExtraBagsPerPassenger} per passenger`
            : "Not offered yet"}
        </dd>
      </div>
      {editable && !hasCabins && (
        <Alert className="sm:col-span-2">
          <AlertDescription>
            Next step: set up the cabins so passengers can book this flight.{" "}
            <Link href="?tab=cabins" className="font-medium text-primary underline underline-offset-4">
              Set up cabins
            </Link>
          </AlertDescription>
        </Alert>
      )}
    </dl>
  );

  const cabins = hasCabins ? (
    <div className="space-y-3">
      <CabinsTable cabins={flight.cabins} />
      {editable && (
        <p className="text-sm text-muted-foreground">Change prices and seat counts in the Edit schedule tab.</p>
      )}
    </div>
  ) : editable ? (
    <CabinsSetupForm flightId={flight.id} />
  ) : (
    <EmptyState title="No cabins" description="No cabins were set up for this flight." />
  );

  const schedule = editable ? (
    <EditScheduleForm
      flight={flight}
      departureTimeZone={departureTz}
      arrivalTimeZone={arrivalTz}
      hasBookings={bookings.meta.total > 0}
    />
  ) : (
    readOnlyNote
  );

  // FLT-08/09: policies belong to the airline; this tab shows what applies to this flight.
  const policies = (
    <div className="max-w-2xl space-y-6">
      <Alert>
        <AlertDescription>
          Baggage and cancellation policies are set for the whole airline and applied to every upcoming
          scheduled flight.{" "}
          <Link href="/dashboard/airline/policies" className="font-medium text-primary underline underline-offset-4">
            Edit airline policies
          </Link>
        </AlertDescription>
      </Alert>
      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Extra baggage</h2>
        <p className="text-sm text-muted-foreground">
          {flight.extraBagPrice > 0
            ? `${formatMoney(flight.extraBagPrice)} per extra bag, up to ${flight.maxExtraBagsPerPassenger} per passenger. Each extra bag has the free-baggage weight limit of the passenger's cabin.`
            : "Extra bags are not offered on this flight."}
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Cancellation refunds</h2>
        <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
          {describeTiers(flight.cancellationPolicy).map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </section>
    </div>
  );

  const tabs: FlightTab[] = [
    { value: "overview", label: "Overview", content: overview },
    { value: "cabins", label: "Cabins", content: cabins },
    { value: "schedule", label: "Edit schedule", content: schedule },
    { value: "policies", label: "Policies", content: policies },
    { value: "bookings", label: "Bookings", content: <FlightBookings flightId={flight.id} flightNumber={flight.flightNumber} bookings={bookings} /> },
  ];

  return (
    <>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-2">
            {flight.flightNumber} · {flight.departureAirport} → {flight.arrivalAirport}
            <FlightStatusBadge status={flight.status} />
          </span>
        }
        description={`Times are shown in each airport's local time.`}
        actions={
          <>
            <Link href="/dashboard/airline/flights" className={buttonVariants({ variant: "outline" })}>
              All flights
            </Link>
            {flight.status === "Scheduled" && (
              <CancelFlightButton flightId={flight.id} flightNumber={flight.flightNumber} />
            )}
          </>
        }
      />
      {/* key: switching ?tab= with a link remounts the tabs on the new default */}
      <FlightTabs key={tab} tabs={tabs} defaultTab={tab} />
    </>
  );
}
