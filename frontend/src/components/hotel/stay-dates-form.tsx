"use client";
// Shown on the hotel page when no dates are chosen yet (HTL-02: rooms appear once dates are given).
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

const pad = (n: number) => String(n).padStart(2, "0");
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

export function StayDatesForm({ guests, rooms }: { guests: string; rooms: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");
  const [error, setError] = useState<string | null>(null);

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!checkIn || !checkOut) return setError("Choose both dates.");
    if (checkIn < today()) return setError("Check-in cannot be in the past.");
    if (checkOut <= checkIn) return setError("Check-out must be after check-in.");
    setError(null);
    router.push(`${pathname}?${new URLSearchParams({ checkIn, checkOut, guests, rooms })}`);
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4 sm:flex-row sm:items-end">
      <Field data-invalid={!!error}>
        <FieldLabel htmlFor="stay-in">Check-in</FieldLabel>
        <Input id="stay-in" type="date" min={today()} value={checkIn} onChange={(e) => setCheckIn(e.target.value)} />
      </Field>
      <Field data-invalid={!!error}>
        <FieldLabel htmlFor="stay-out">Check-out</FieldLabel>
        <Input id="stay-out" type="date" min={checkIn || today()} value={checkOut} onChange={(e) => setCheckOut(e.target.value)} />
        <FieldError errors={[error ? { message: error } : undefined]} />
      </Field>
      <Button type="submit">Show available rooms</Button>
    </form>
  );
}