"use client";
// HTL-08: status of every room per date range, from GET /api/hotels/:id/room-status.
// Available, Booked (with the reservation reference; a hold that isn't paid yet shows
// "Pending payment"), Blocked, or Not available (no bookable range). End dates are exclusive.
import { useQuery } from "@tanstack/react-query";

import { ErrorState } from "@/components/common/error-state";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { apiFetch } from "@/lib/api";

type Period = {
  from: string;
  to: string;
  status: "Available" | "Booked" | "Blocked" | "Not available";
  reference?: string;
  reservationStatus?: string;
};

type RoomStatusResponse = {
  start: string;
  end: string;
  rooms: { roomId: string; roomName: string; type?: string; isActive: boolean; periods: Period[] }[];
};

const DAY = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const show = (iso: string) => DAY.format(new Date(`${iso}T00:00:00Z`));

/** "16 Dec 2026" for one night, otherwise "16 Dec 2026 – 18 Dec 2026" (last night shown, not the exclusive end). */
function range(p: Period) {
  const lastNight = new Date(`${p.to}T00:00:00Z`);
  lastNight.setUTCDate(lastNight.getUTCDate() - 1);
  const last = lastNight.toISOString().slice(0, 10);
  return last === p.from ? show(p.from) : `${show(p.from)} – ${show(last)}`;
}

function StatusBadge({ period }: { period: Period }) {
  if (period.status === "Booked") {
    const pending = period.reservationStatus === "Pending Payment" || !period.reference;
    return (
      <Badge variant="destructive">
        Booked · {pending ? "Pending payment" : period.reference}
      </Badge>
    );
  }
  if (period.status === "Available") return <Badge>Available</Badge>;
  if (period.status === "Blocked") return <Badge variant="secondary">Blocked</Badge>;
  return <Badge variant="outline">Not available</Badge>;
}

export function RoomStatusOverview({
  hotelId,
  start,
  end,
  version,
}: {
  hotelId: string;
  start: string;
  end: string;
  /** Changes after every availability edit, so the statuses are fetched again */
  version: number;
}) {
  const status = useQuery({
    queryKey: ["hotel-room-status", hotelId, start, end, version],
    queryFn: () => apiFetch<RoomStatusResponse>(`/hotels/${hotelId}/room-status`, { query: { start, end } }),
    retry: false,
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Room status</CardTitle>
        <CardDescription>
          Each room from {show(start)} until the night before {show(end)}: available, booked (with the
          reservation reference), blocked, or not available.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {status.isPending ? (
          <div className="space-y-2">
            <Skeleton className="h-6 w-full" />
            <Skeleton className="h-6 w-2/3" />
          </div>
        ) : status.isError ? (
          <ErrorState title="Could not load the room status" error={status.error} onRetry={() => status.refetch()} />
        ) : status.data.rooms.length === 0 ? (
          <p className="text-sm text-muted-foreground">This hotel has no rooms yet.</p>
        ) : (
          <ul className="divide-y">
            {status.data.rooms.map((room) => (
              <li key={room.roomId} className="grid gap-2 py-3 sm:grid-cols-[12rem_1fr]">
                <div>
                  <p className="font-medium">{room.roomName}</p>
                  <p className="text-xs text-muted-foreground">
                    {[room.type, room.isActive ? null : "Inactive"].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <ul className="flex flex-wrap gap-x-4 gap-y-2">
                  {room.periods.map((p) => (
                    <li key={p.from} className="flex items-center gap-2 text-sm">
                      <span className="tabular-nums text-muted-foreground">{range(p)}</span>
                      <StatusBadge period={p} />
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
