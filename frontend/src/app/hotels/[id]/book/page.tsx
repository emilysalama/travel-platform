// Booking page (HTL-16, HTL-18). Dynamic SSR: reads the session and the dates in the URL.
// Registered users only. A guest goes to login and comes back here (ACC-10), via requireUser.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { PageContainer, PageHeader } from "@/components/common/page";
import { BookingForm } from "@/components/hotel/booking-form";
import type { AvailableRoom, HotelDetailsResponse } from "@/components/hotel/types";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api";
import { serverFetch } from "@/lib/api/server";
import { requireUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Book your stay", robots: { index: false } };

type Props = { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function BookHotelPage({ params, searchParams }: Props) {
  await requireUser({ roles: ["user"] });
  const { id } = await params;
  const sp = await searchParams;
  const checkIn = one(sp.checkIn);
  const checkOut = one(sp.checkOut);
  const roomIds = one(sp.rooms).split(",").filter(Boolean);
  if (!checkIn || !checkOut || roomIds.length === 0) redirect(`/hotels/${id}`);

  let details: HotelDetailsResponse;
  try {
    details = await serverFetch<HotelDetailsResponse>(`/hotels/${id}`);
  } catch (e) {
    if (e instanceof ApiError && (e.status === 404 || e.status === 400)) notFound();
    throw e;
  }
  const { hotel, policies } = details;

  let available: AvailableRoom[] = [];
  try {
    const res = await serverFetch<AvailableRoom[] | { data?: AvailableRoom[]; rooms?: AvailableRoom[] }>(
      `/hotels/${id}/rooms/available`,
      { query: { checkIn, checkOut } },
    );
    available = Array.isArray(res) ? res : (res.data ?? res.rooms ?? []);
  } catch (error) {
    return (
      <PageContainer>
        <PageHeader title="Book your stay" />
        <ErrorState title="Could not load the rooms" error={error} />
      </PageContainer>
    );
  }

  const chosen = available.filter((r) => roomIds.includes(r.id));
  const back = `/hotels/${id}?${new URLSearchParams({ checkIn, checkOut })}`;

  return (
    <PageContainer>
      <PageHeader title="Book your stay" description={`${hotel.name}, ${hotel.city}`} />
      {chosen.length !== roomIds.length ? (
        <EmptyState
          title="A room you chose is no longer available"
          description="Someone may have booked it, or the dates changed. Pick your rooms again."
          action={<Button asChild><Link href={back}>Back to the hotel</Link></Button>}
        />
      ) : (
        <BookingForm hotelId={id} hotelName={hotel.name} rooms={chosen} checkIn={checkIn} checkOut={checkOut} policies={policies} />
      )}
    </PageContainer>
  );
}