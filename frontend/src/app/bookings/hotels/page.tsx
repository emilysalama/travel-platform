// My hotel reservations (HTL-20). Dynamic SSR (PDF section 9: user booking pages).
// The backend returns one page of 10 with meta, so the pagination is server-side.
import type { Metadata } from "next";
import Link from "next/link";
import { HotelIcon } from "lucide-react";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { PageContainer, PageHeader } from "@/components/common/page";
import { PaginationBar } from "@/components/common/pagination-bar";
import { formatStayDate } from "@/components/hotel/format";
import type { HotelReservationsResponse } from "@/components/hotel/reservation-types";
import { BookingStatusBadge } from "@/components/payments/booking-status-badge";
import { formatMoney } from "@/components/payments/money";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { serverFetch } from "@/lib/api/server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "My hotel reservations" };

type Group = "upcoming" | "past" | "cancelled";

function parseGroup(raw: string | string[] | undefined): Group {
  const val = Array.isArray(raw) ? raw[0] : raw;
  return val === "past" || val === "cancelled" ? val : "upcoming";
}

export default async function MyHotelReservationsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const group = parseGroup(sp.group);
  const pageRaw = Array.isArray(sp.page) ? sp.page[0] : sp.page;
  const page = Math.max(1, Number.parseInt(pageRaw ?? "1", 10) || 1);

  let result: HotelReservationsResponse | null = null;
  let loadError: unknown = null;
  try {
    result = await serverFetch<HotelReservationsResponse>("/hotel-bookings", { query: { group, page } });
  } catch (err) {
    loadError = err;
  }

  const tabs: { key: Group; label: string }[] = [
    { key: "upcoming", label: "Upcoming" },
    { key: "past", label: "Past" },
    { key: "cancelled", label: "Cancelled" },
  ];

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        title="My hotel reservations"
        description="View your upcoming, past, and cancelled hotel reservations."
        actions={
          <Button asChild>
            <Link href="/hotels">Search hotels</Link>
          </Button>
        }
      />

      <div className="flex flex-wrap gap-2">
        {tabs.map((tab) => (
          <Button key={tab.key} asChild size="sm" variant={group === tab.key ? "default" : "outline"}>
            <Link href={`/bookings/hotels?group=${tab.key}`}>{tab.label}</Link>
          </Button>
        ))}
      </div>

      {loadError || !result ? (
        <ErrorState title="Could not load hotel reservations" error={loadError} />
      ) : result.data.length === 0 ? (
        <EmptyState
          icon={<HotelIcon />}
          title={`No ${group} reservations`}
          description={
            group === "upcoming" ? "When you book a hotel, it will appear here." : `You have no ${group} hotel reservations.`
          }
          action={
            group === "upcoming" ? (
              <Button asChild variant="outline">
                <Link href="/hotels">Find a hotel</Link>
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          <div className="space-y-4">
            {result.data.map((b) => {
              const guests = b.rooms.reduce((sum, r) => sum + r.adults + r.children.length, 0);
              return (
                <Card key={b._id}>
                  <CardHeader>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <CardTitle className="flex flex-wrap items-center gap-2 text-lg">
                        <span>{b.hotel?.name ?? "Hotel reservation"}</span>
                        <BookingStatusBadge status={b.status} />
                      </CardTitle>
                      <span className="font-semibold">{formatMoney(b.totalPrice)}</span>
                    </div>
                    <CardDescription>
                      {b.hotel ? `${b.hotel.city}, ${b.hotel.country} · ` : ""}
                      {formatStayDate(b.checkIn)} to {formatStayDate(b.checkOut)} · {b.nights} night{b.nights === 1 ? "" : "s"}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="flex flex-wrap gap-4 text-sm text-muted-foreground">
                    <span>
                      Rooms: <strong className="text-foreground">{b.rooms.length}</strong>
                    </span>
                    <span>
                      Guests: <strong className="text-foreground">{guests}</strong>
                    </span>
                    {b.reference && (
                      <span>
                        Reference: <strong className="font-mono text-foreground">{b.reference}</strong>
                      </span>
                    )}
                  </CardContent>
                  <CardFooter className="flex flex-wrap gap-2">
                    <Button asChild variant="outline" size="sm">
                      <Link href={`/bookings/hotels/${b._id}`}>View details</Link>
                    </Button>
                    {b.status === "Pending Payment" && (
                      <Button asChild size="sm">
                        <Link href={`/checkout/hotel/${b._id}`}>Pay now</Link>
                      </Button>
                    )}
                  </CardFooter>
                </Card>
              );
            })}
          </div>
          <PaginationBar page={result.meta.page} totalPages={result.meta.totalPages} />
        </>
      )}
    </PageContainer>
  );
}