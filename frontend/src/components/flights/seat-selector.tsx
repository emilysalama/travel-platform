"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArmchairIcon } from "lucide-react";

import { FormAlert } from "@/components/common/error-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { apiFetch } from "@/lib/api/client";
import type { FlightBookingResponse } from "./types";

interface OccupiedSeatsResponse {
  totalSeats: number;
  occupiedSeats: string[];
  mySeats: Record<string, string>;
}

const COLUMNS = ["A", "B", "C", "D", "E", "F"] as const;

export function SeatSelector({ booking }: { booking: FlightBookingResponse }) {
  const router = useRouter();
  const queryClient = useQueryClient();

  const seatedPassengers = booking.passengers.filter((p) => p.type !== "infant");
  const [selectedPassport, setSelectedPassport] = useState(
    seatedPassengers[0]?.passportNumber ?? "",
  );
  const [savingSeat, setSavingSeat] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const seatsQuery = useQuery({
    queryKey: ["flight-booking-seats", booking.id],
    queryFn: () =>
      apiFetch<OccupiedSeatsResponse>(`/flight-bookings/${booking.id}/seats`),
    retry: false,
  });

  if (booking.status !== "Confirmed" || seatedPassengers.length === 0) {
    return null;
  }

  const totalSeats = seatsQuery.data?.totalSeats ?? 36;
  const rows = Math.max(1, Math.ceil(totalSeats / 6));
  const occupiedSet = new Set(seatsQuery.data?.occupiedSeats ?? []);
  const mySeats = seatsQuery.data?.mySeats ?? {};
  const myAssignedSeats = new Set(Object.values(mySeats));

  async function pickSeat(seatNumber: string) {
    if (!selectedPassport || savingSeat) return;
    setError(null);
    setSavingSeat(seatNumber);
    try {
      await apiFetch(`/flight-bookings/${booking.id}/seat`, {
        method: "PATCH",
        body: {
          passengerPassport: selectedPassport,
          seatNumber,
        },
      });
      toast.success(`Seat ${seatNumber} assigned.`);
      await queryClient.invalidateQueries({
        queryKey: ["flight-booking-seats", booking.id],
      });
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not assign seat.");
    } finally {
      setSavingSeat(null);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <ArmchairIcon className="size-4" />
          Seat Selection
        </CardTitle>
        <CardDescription>
          Choose a passenger below, then click any available seat on the cabin map.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <FormAlert message={error} />

        <div className="flex flex-wrap gap-2">
          {seatedPassengers.map((p) => {
            const seat = mySeats[p.passportNumber] ?? p.seatNumber;
            const active = selectedPassport === p.passportNumber;
            return (
              <Button
                key={p.passportNumber}
                type="button"
                size="sm"
                variant={active ? "default" : "outline"}
                onClick={() => setSelectedPassport(p.passportNumber)}
              >
                {p.fullName}
                {seat ? ` · ${seat}` : " · Unassigned"}
              </Button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
          <Badge variant="default">Your seat</Badge>
          <Badge variant="outline">Available</Badge>
          <Badge variant="secondary">Taken</Badge>
        </div>

        {seatsQuery.isPending ? (
          <Skeleton className="h-44 w-full" />
        ) : (
          <div className="overflow-x-auto">
            <div className="inline-grid gap-1.5">
              {Array.from({ length: rows }, (_, rIdx) => {
                const rowNum = rIdx + 1;
                return (
                  <div key={rowNum} className="flex items-center gap-1.5">
                    <span className="w-6 text-right text-xs tabular-nums text-muted-foreground">
                      {rowNum}
                    </span>
                    {COLUMNS.map((col, cIdx) => {
                      const seatIndex = (rowNum - 1) * 6 + cIdx + 1;
                      if (seatIndex > totalSeats) {
                        return (
                          <span
                            key={col}
                            aria-hidden
                            className={`inline-block h-8 w-10 ${cIdx === 3 ? "ml-3" : ""}`}
                          />
                        );
                      }
                      const seat = `${rowNum}${col}`;
                      const isMineForCurrent = mySeats[selectedPassport] === seat;
                      const isMineOther = !isMineForCurrent && myAssignedSeats.has(seat);
                      const isTakenOther = occupiedSet.has(seat) && !isMineForCurrent;
                      const disabled = Boolean(savingSeat) || isTakenOther || isMineOther;

                      return (
                        <Button
                          key={seat}
                          type="button"
                          size="sm"
                          variant={
                            isMineForCurrent
                              ? "default"
                              : isTakenOther || isMineOther
                                ? "secondary"
                                : "outline"
                          }
                          disabled={disabled}
                          className={`h-8 w-10 px-0 text-xs ${cIdx === 3 ? "ml-3" : ""}`}
                          onClick={() => pickSeat(seat)}
                        >
                          {seat}
                        </Button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
