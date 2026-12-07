"use client";
// Guests per room, then the hold (HTL-16, HTL-18): POST /hotel-bookings, then Abdelrahman's checkout.
// The backend validates everything again (GEN-13): at least one adult, occupancy, child ages 0-17.
import { MinusIcon, PlusIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { FormAlert } from "@/components/common/error-state";
import { formatMoney } from "@/components/payments/money";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { ApiError, apiFetch } from "@/lib/api";
import { nightsBetween } from "./format";
import type { AvailableRoom, HotelPolicies } from "./types";

interface RoomGuests {
  adults: string;
  children: string[]; // ages as text, so the inputs can be empty while typing
}

export function BookingForm({
  hotelId,
  hotelName,
  rooms,
  checkIn,
  checkOut,
  policies,
}: {
  hotelId: string;
  hotelName: string;
  rooms: AvailableRoom[];
  checkIn: string;
  checkOut: string;
  policies: HotelPolicies | null;
}) {
  const router = useRouter();
  const nights = nightsBetween(checkIn, checkOut);
  const [guests, setGuests] = useState<Record<string, RoomGuests>>(
    Object.fromEntries(rooms.map((r) => [r.id, { adults: "1", children: [] }])),
  );
  const [roomErrors, setRoomErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const totalOf = (r: AvailableRoom) => r.totalPrice ?? r.pricePerNight * nights;
  const total = rooms.reduce((sum, r) => sum + totalOf(r), 0);

  const update = (id: string, next: Partial<RoomGuests>) =>
    setGuests((g) => ({ ...g, [id]: { ...g[id], ...next } }));

  function validate(): boolean {
    const errors: Record<string, string> = {};
    let adultsTotal = 0;
    for (const r of rooms) {
      const g = guests[r.id];
      const adults = Number(g.adults);
      if (g.adults === "" || !Number.isInteger(adults) || adults < 0) {
        errors[r.id] = "Enter a whole number of adults (0 or more).";
        continue;
      }
      const badAge = g.children.some((a) => a === "" || !Number.isInteger(Number(a)) || Number(a) < 0 || Number(a) > 17);
      if (badAge) {
        errors[r.id] = "Children's ages must be whole numbers from 0 to 17.";
        continue;
      }
      if (adults + g.children.length > r.maxOccupancy) {
        errors[r.id] = `This room fits at most ${r.maxOccupancy} guests.`;
      }
      adultsTotal += adults;
    }
    setRoomErrors(errors);
    if (Object.keys(errors).length === 0 && adultsTotal < 1) {
      setFormError("A reservation needs at least one adult.");
      return false;
    }
    setFormError(null);
    return Object.keys(errors).length === 0;
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!validate()) return;
    setSubmitting(true);
    try {
      const created = await apiFetch<{ _id: string }>("/hotel-bookings", {
        method: "POST",
        body: {
          hotelId,
          checkIn,
          checkOut,
          rooms: rooms.map((r) => ({
            roomId: r.id,
            adults: Number(guests[r.id].adults),
            children: guests[r.id].children.map(Number),
          })),
        },
      });
      router.push(`/checkout/hotel/${created._id}`);
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        setFormError("One of these rooms was just taken. Nothing was held. Go back and choose again.");
      } else {
        setFormError(error instanceof ApiError ? error.message : "Something went wrong. Please try again.");
      }
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-4 lg:col-span-2">
        <FormAlert message={formError} />
        {rooms.map((r) => {
          const g = guests[r.id];
          return (
            <Card key={r.id}>
              <CardHeader>
                <CardTitle>{r.name} <span className="text-sm font-normal text-muted-foreground">· up to {r.maxOccupancy} guests</span></CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <Field data-invalid={!!roomErrors[r.id]}>
                  <FieldLabel htmlFor={`adults-${r.id}`}>Adults</FieldLabel>
                  <Input id={`adults-${r.id}`} type="number" min={0} className="w-28" value={g.adults}
                    onChange={(e) => update(r.id, { adults: e.target.value })} aria-invalid={!!roomErrors[r.id]} />
                </Field>
                <div className="space-y-2">
                  <p className="text-sm font-medium">Children (ages 0 to 17)</p>
                  {g.children.map((age, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <Input aria-label={`Age of child ${i + 1}`} type="number" min={0} max={17} className="w-28" value={age}
                        onChange={(e) => update(r.id, { children: g.children.map((a, j) => (j === i ? e.target.value : a)) })} />
                      <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove child ${i + 1}`}
                        onClick={() => update(r.id, { children: g.children.filter((_, j) => j !== i) })}>
                        <MinusIcon />
                      </Button>
                    </div>
                  ))}
                  <Button type="button" variant="outline" size="sm" onClick={() => update(r.id, { children: [...g.children, ""] })}>
                    <PlusIcon /> Add a child
                  </Button>
                </div>
                <FieldError errors={[roomErrors[r.id] ? { message: roomErrors[r.id] } : undefined]} />
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Card className="h-fit">
        <CardHeader><CardTitle>Your stay</CardTitle></CardHeader>
        <CardContent className="space-y-3 text-sm">
          <p className="font-medium">{hotelName}</p>
          <p className="text-muted-foreground">{checkIn} to {checkOut} · {nights} night{nights === 1 ? "" : "s"}</p>
          <p className="text-muted-foreground">
            Check-in {policies?.checkInTime ?? "not set"} · Check-out {policies?.checkOutTime ?? "not set"}
          </p>
          <ul className="space-y-1">
            {rooms.map((r) => (
              <li key={r.id} className="flex justify-between"><span>{r.name}</span><span>{formatMoney(totalOf(r))}</span></li>
            ))}
          </ul>
          <p className="flex justify-between border-t pt-3 text-base font-medium"><span>Total</span><span>{formatMoney(total)}</span></p>
          <p className="text-muted-foreground">Your rooms are held for 10 minutes while you pay. You review the cancellation policy before paying.</p>
          <Button type="submit" size="lg" className="w-full" disabled={submitting}>
            {submitting ? "Holding your rooms…" : "Hold rooms and continue to payment"}
          </Button>
        </CardContent>
      </Card>
    </form>
  );
}