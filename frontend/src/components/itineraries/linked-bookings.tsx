"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { BedDoubleIcon, Link2Icon, PlaneIcon, Trash2Icon } from "lucide-react";

import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { FormAlert } from "@/components/common/error-state";
import type { FlightBookingResponse } from "@/components/flights/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { apiFetch } from "@/lib/api/client";
import { formatMoney } from "./money";
import type { DayView, LinkedBooking } from "./types";

type HotelBookingItem = {
  id?: string;
  _id?: string;
  reference?: string;
  status: string;
  totalPrice: number;
  nights: number;
  hotel?: { name?: string };
  hotelName?: string;
};

type HotelBookingsListResponse =
  | HotelBookingItem[]
  | {
      data?: HotelBookingItem[];
      reservations?: HotelBookingItem[];
      meta?: { page: number; totalPages: number };
    };

type FlightBookingsListResponse =
  | FlightBookingResponse[]
  | {
      data?: FlightBookingResponse[];
      upcoming?: FlightBookingResponse[];
      past?: FlightBookingResponse[];
      cancelled?: FlightBookingResponse[];
    };

function extractFlights(res: FlightBookingsListResponse): FlightBookingResponse[] {
  if (Array.isArray(res)) return res;
  if (Array.isArray(res.data)) return res.data;
  return [
    ...(Array.isArray(res.upcoming) ? res.upcoming : []),
    ...(Array.isArray(res.past) ? res.past : []),
  ];
}

async function fetchAllHotelGroup(group: "upcoming" | "past"): Promise<HotelBookingItem[]> {
  const first = await apiFetch<HotelBookingsListResponse>("/hotel-bookings", {
    query: { group, page: 1 },
  });
  if (Array.isArray(first)) return first;
  const items: HotelBookingItem[] = [...(first.data ?? first.reservations ?? [])];
  const totalPages = Math.min(first.meta?.totalPages ?? 1, 10);
  for (let p = 2; p <= totalPages; p++) {
    const next = await apiFetch<HotelBookingsListResponse>("/hotel-bookings", {
      query: { group, page: p },
    });
    if (Array.isArray(next)) items.push(...next);
    else items.push(...(next.data ?? next.reservations ?? []));
  }
  return items;
}

function bookingDetailHref(link: LinkedBooking): string {
  return link.bookingType === "flight"
    ? `/bookings/flights/${link.bookingId}`
    : `/bookings/hotels/${link.bookingId}`;
}

export function LinkedBookingsList({
  links,
  days,
}: {
  links: LinkedBooking[];
  days: DayView[];
}) {
  if (links.length === 0) return null;

  const dayMap = new Map(days.map((d) => [d._id, d]));

  return (
    <Card className="print:break-inside-avoid print:shadow-none">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Link2Icon className="size-4" />
          Linked Bookings
        </CardTitle>
        <CardDescription>
          Confirmed flights and hotels attached to this itinerary (included in total budget).
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="space-y-2.5 text-sm">
          {links.map((link) => {
            const day = dayMap.get(link.day);
            return (
              <li
                key={link._id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3"
              >
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    {link.bookingType === "flight" ? (
                      <PlaneIcon className="size-3.5 text-muted-foreground" />
                    ) : (
                      <BedDoubleIcon className="size-3.5 text-muted-foreground" />
                    )}
                    <Link href={bookingDetailHref(link)} className="font-medium hover:underline">
                      {link.title}
                    </Link>
                    <Badge variant="outline" className="capitalize">
                      {link.bookingType}
                    </Badge>
                    {day && (
                      <Badge variant="secondary">
                        Day {day.dayNumber} · {day.city}
                      </Badge>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">Ref: {link.reference}</p>
                </div>
                <span className="font-medium tabular-nums">
                  {formatMoney(link.amount, link.currency)}
                </span>
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}

export function LinkedBookingsEditor({
  itineraryId,
  days,
  links,
}: {
  itineraryId: string;
  days: DayView[];
  links: LinkedBooking[];
}) {
  const router = useRouter();
  const [selectedDayId, setSelectedDayId] = useState(days[0]?._id ?? "");
  const [selectedBookingKey, setSelectedBookingKey] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unlinkTarget, setUnlinkTarget] = useState<LinkedBooking | null>(null);

  const flightsQuery = useQuery({
    queryKey: ["my-confirmed-flight-bookings-for-itn27"],
    queryFn: async () => {
      const [upcomingRes, pastRes] = await Promise.all([
        apiFetch<FlightBookingsListResponse>("/flight-bookings", {
          query: { category: "upcoming" },
        }),
        apiFetch<FlightBookingsListResponse>("/flight-bookings", {
          query: { category: "past" },
        }),
      ]);
      const combined = [...extractFlights(upcomingRes), ...extractFlights(pastRes)];
      const seen = new Set<string>();
      return combined.filter((b) => {
        if (!b?.id || seen.has(b.id)) return false;
        seen.add(b.id);
        return true;
      });
    },
    retry: false,
  });

  const hotelsQuery = useQuery({
    queryKey: ["my-confirmed-hotel-bookings-for-itn27"],
    queryFn: async () => {
      const [upcoming, past] = await Promise.all([
        fetchAllHotelGroup("upcoming"),
        fetchAllHotelGroup("past"),
      ]);
      const combined = [...upcoming, ...past];
      const seen = new Set<string>();
      return combined.filter((b) => {
        const id = b.id ?? b._id ?? "";
        if (!id || seen.has(id)) return false;
        seen.add(id);
        return true;
      });
    },
    retry: false,
  });

  const linkedKeys = new Set(links.map((l) => `${l.bookingType}:${l.bookingId}`));

  const confirmedOptions = [
    ...(flightsQuery.data ?? [])
      .filter((b) => b.status === "Confirmed" && !linkedKeys.has(`flight:${b.id}`))
      .map((b) => ({
        key: `flight:${b.id}`,
        bookingType: "flight" as const,
        bookingId: b.id,
        label: `Flight · ${b.bookingReference} (${formatMoney(b.totalAmount, b.currency)})`,
      })),
    ...(hotelsQuery.data ?? [])
      .filter((b) => {
        const id = b.id ?? b._id ?? "";
        return id && b.status === "Confirmed" && !linkedKeys.has(`hotel:${id}`);
      })
      .map((b) => {
        const id = b.id ?? b._id ?? "";
        const name = b.hotel?.name ?? b.hotelName ?? "Hotel";
        return {
          key: `hotel:${id}`,
          bookingType: "hotel" as const,
          bookingId: id,
          label: `Hotel · ${name} (${b.reference ?? id.slice(-6)} · ${formatMoney(b.totalPrice, "USD")})`,
        };
      }),
  ];

  const dayMap = new Map(days.map((d) => [d._id, d]));

  async function handleLink(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!selectedDayId || !selectedBookingKey) {
      setError("Choose both a day and a confirmed booking to link.");
      return;
    }
    const [bookingType, bookingId] = selectedBookingKey.split(":") as [
      "flight" | "hotel",
      string,
    ];
    setSubmitting(true);
    try {
      await apiFetch(`/itineraries/${itineraryId}/bookings`, {
        method: "POST",
        body: { dayId: selectedDayId, bookingType, bookingId },
      });
      toast.success("Booking linked to itinerary.");
      setSelectedBookingKey("");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not link booking.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUnlink(linkId: string) {
    await apiFetch(`/itineraries/${itineraryId}/bookings/${linkId}`, {
      method: "DELETE",
    });
    toast.success("Booking unlinked.");
    router.refresh();
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Linked Confirmed Bookings</CardTitle>
        <CardDescription>
          Attach your confirmed flight or hotel bookings to itinerary days. Their amounts are
          automatically included in the itinerary&apos;s total budget.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <FormAlert message={error} />

        {days.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Add at least one day above before linking confirmed bookings.
          </p>
        ) : (
          <form onSubmit={handleLink} className="grid gap-3 sm:grid-cols-12">
            <div className="space-y-1.5 sm:col-span-4">
              <Label>Day</Label>
              <Select value={selectedDayId} onValueChange={setSelectedDayId}>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Choose day" />
                </SelectTrigger>
                <SelectContent>
                  {days.map((day) => (
                    <SelectItem key={day._id} value={day._id}>
                      Day {day.dayNumber} · {day.city}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5 sm:col-span-6">
              <Label>Confirmed booking</Label>
              <Select
                value={selectedBookingKey}
                onValueChange={setSelectedBookingKey}
                disabled={confirmedOptions.length === 0}
              >
                <SelectTrigger className="w-full">
                  <SelectValue
                    placeholder={
                      flightsQuery.isPending || hotelsQuery.isPending
                        ? "Loading bookings…"
                        : confirmedOptions.length === 0
                          ? "No unlinked confirmed bookings"
                          : "Choose a confirmed booking"
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  {confirmedOptions.map((opt) => (
                    <SelectItem key={opt.key} value={opt.key}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-end sm:col-span-2">
              <Button
                type="submit"
                className="w-full"
                disabled={submitting || confirmedOptions.length === 0}
              >
                {submitting && <Spinner />}
                Link
              </Button>
            </div>
          </form>
        )}

        {links.length > 0 && (
          <ul className="space-y-2 text-sm">
            {links.map((link) => {
              const day = dayMap.get(link.day);
              return (
                <li
                  key={link._id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3"
                >
                  <div>
                    <p className="font-medium">
                      {link.title}{" "}
                      <Badge variant="outline" className="ml-1 capitalize">
                        {link.bookingType}
                      </Badge>
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {day ? `Day ${day.dayNumber} (${day.city}) · ` : ""}
                      Ref: {link.reference} · {formatMoney(link.amount, link.currency)}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setUnlinkTarget(link)}
                  >
                    <Trash2Icon className="mr-1 size-4" />
                    Unlink
                  </Button>
                </li>
              );
            })}
          </ul>
        )}

        <ConfirmDialog
          open={unlinkTarget !== null}
          onOpenChange={(open) => {
            if (!open) setUnlinkTarget(null);
          }}
          title="Unlink booking?"
          description={
            unlinkTarget
              ? `Remove ${unlinkTarget.reference} from this itinerary's days and budget? Your booking itself will not be cancelled.`
              : ""
          }
          confirmLabel="Unlink"
          destructive
          onConfirm={async () => {
            if (!unlinkTarget) return;
            await handleUnlink(unlinkTarget._id);
          }}
        />
      </CardContent>
    </Card>
  );
}
