"use client";
// Available rooms of one hotel (HTL-15): select one or more rooms, then continue to the booking page (HTL-16).
import { BedDoubleIcon, UsersIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { money, nightsBetween } from "./format";
import type { AvailableRoom } from "./types";

export function RoomPicker({
  hotelId,
  rooms,
  stay,
}: {
  hotelId: string;
  rooms: AvailableRoom[];
  stay: { checkIn: string; checkOut: string; guests: string; rooms: string };
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const nights = nightsBetween(stay.checkIn, stay.checkOut);
  const totalOf = (r: AvailableRoom) => r.totalPrice ?? r.pricePerNight * nights;
  const chosen = rooms.filter((r) => selected.includes(r.id));
  const total = chosen.reduce((sum, r) => sum + totalOf(r), 0);
  const toggle = (id: string, on: boolean) => setSelected((s) => (on ? [...s, id] : s.filter((x) => x !== id)));

  const href = `/hotels/${hotelId}/book?${new URLSearchParams({
    checkIn: stay.checkIn,
    checkOut: stay.checkOut,
    rooms: selected.join(","),
  })}`;

  return (
    <div className="space-y-4">
      <ul className="grid gap-3">
        {rooms.map((r) => {
          const on = selected.includes(r.id);
          return (
            <li key={r.id}>
              <Card className={on ? "border-primary" : undefined}>
                <CardContent className="flex items-center gap-4">
                  <Checkbox id={`room-${r.id}`} checked={on} onCheckedChange={(v) => toggle(r.id, v === true)} />
                  <label htmlFor={`room-${r.id}`} className="flex-1 cursor-pointer space-y-1">
                    <span className="block font-medium">
                      {r.name} <span className="font-normal text-muted-foreground">· {r.type}</span>
                    </span>
                    <span className="flex flex-wrap gap-x-4 text-sm text-muted-foreground">
                      <span className="inline-flex items-center gap-1"><BedDoubleIcon className="size-4" />{r.numberOfBeds} bed{r.numberOfBeds === 1 ? "" : "s"}</span>
                      <span className="inline-flex items-center gap-1"><UsersIcon className="size-4" />up to {r.maxOccupancy}</span>
                    </span>
                  </label>
                  <div className="text-right">
                    <p className="font-medium">{money(totalOf(r))}</p>
                    <p className="text-xs text-muted-foreground">{money(r.pricePerNight)} / night · {nights} night{nights === 1 ? "" : "s"}</p>
                  </div>
                </CardContent>
              </Card>
            </li>
          );
        })}
      </ul>

      <div className="flex items-center justify-between gap-4 rounded-xl border bg-card p-4">
        <p className="text-sm text-muted-foreground">
          {chosen.length === 0 ? "Select at least one room." : `${chosen.length} room${chosen.length === 1 ? "" : "s"} selected`}
          {chosen.length > 0 && <span className="ml-2 text-base font-medium text-foreground">{money(total)}</span>}
        </p>
        {chosen.length === 0 ? (
          <Button disabled>Continue to booking</Button>
        ) : (
          <Button asChild><Link href={href}>Continue to booking</Link></Button>
        )}
      </div>
    </div>
  );
}